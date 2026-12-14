import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, isPrimaryAdminEmail } from '../lib/firebase';
import { getAppConfig, getQuestionBankStats, getSubjects } from '../lib/firestoreService';
import {
  disableOfflineMode,
  enableOfflineMode,
  getOfflineModeState,
  isCloudUnavailableError,
  isOfflineMode,
  offlineGetDefaultStudentProfile,
  offlineGetDefaultUserAccount,
  subscribeOfflineMode,
  type OfflineModeState,
} from '../lib/offlineStore';
import {
  DEFAULT_SESSION_ID,
  runSeedDatabase,
  SEED_BANK_VERSION,
  SEED_QUESTIONS,
} from '../lib/seedData';
import type { StudentProfile, UserAccount } from '../types/database';

interface OnboardingInput {
  selectedSubjectIds: string[];
  schoolName: string;
  examDate: string;
  dailyStudyGoal: number;
  targetPercentage: number;
  preferredStudyTime: 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible';
}

interface AuthContextValue {
  firebaseUser: User | null;
  userAccount: UserAccount | null;
  studentProfile: StudentProfile | null;
  isAdmin: boolean;
  loading: boolean;
  seedingBaseline: boolean;
  seedingMessage: string;
  emailVerificationRequired: boolean;
  offlineMode: OfflineModeState;
  enterOfflineGuestMode: () => void;
  toggleOfflineMode: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  completeOnboarding: (data: OnboardingInput) => Promise<void>;
  refreshUserRecords: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [seedingBaseline, setSeedingBaseline] = useState(false);
  const [seedingMessage, setSeedingMessage] = useState(
    'Syncing 2026–27 CBSE Class XII curriculum and curated NCERT question bank...'
  );
  const [offlineMode, setOfflineMode] = useState<OfflineModeState>(() => getOfflineModeState());

  useEffect(() => {
    return subscribeOfflineMode((next) => {
      setOfflineMode(next);
    });
  }, []);

  const hydrateOfflineProfileForUser = useCallback((user: User | null, adminFlag = false) => {
    if (!user) {
      setUserAccount(offlineGetDefaultUserAccount());
      setStudentProfile(offlineGetDefaultStudentProfile());
      setIsAdmin(false);
      return;
    }
    const displayName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Class XII Student'
    ).slice(0, 120);
    const email = (user.email || '').toLowerCase();
    const acct = offlineGetDefaultUserAccount(user.uid, displayName, email);
    acct.role = adminFlag ? 'administrator' : 'student';
    setUserAccount(acct);
    setStudentProfile(offlineGetDefaultStudentProfile(user.uid));
    setIsAdmin(adminFlag);
  }, []);

  const hydrateUserProfile = useCallback(async (user: User) => {
    const primaryAdmin = isPrimaryAdminEmail(user.email) && user.emailVerified;
    let adminFlag = primaryAdmin;

    // If user explicitly enabled Offline Mode, bypass Firestore profile reads completely
    if (isOfflineMode()) {
      hydrateOfflineProfileForUser(user, adminFlag);
      return;
    }

    try {
      if (!adminFlag) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', user.uid));
          if (adminDoc.exists()) {
            adminFlag = true;
          }
        } catch (adminErr) {
          // Only trigger offline fallback if this is a quota/network failure (not normal permission-denied on /admins)
          const rawMsg = adminErr instanceof Error ? adminErr.message.toLowerCase() : '';
          if (
            rawMsg.includes('resource-exhausted') ||
            rawMsg.includes('quota') ||
            rawMsg.includes('exceeded') ||
            rawMsg.includes('unavailable') ||
            rawMsg.includes('client is offline')
          ) {
            throw adminErr;
          }
        }
      }
      setIsAdmin(adminFlag);

      // Ensure /users/{uid} exists
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      let accountData: UserAccount;

      if (!userSnap.exists()) {
        const initialAccount = {
          userId: user.uid,
          displayName: (user.displayName || user.email?.split('@')[0] || 'Class XII Student').slice(
            0,
            120
          ),
          email: (user.email || '').toLowerCase(),
          role: adminFlag ? ('administrator' as const) : ('student' as const),
          accountStatus: 'active' as const,
          selectedAcademicSession: DEFAULT_SESSION_ID,
          selectedSubjectIds: [] as string[],
          examDate: '2027-02-15',
          dailyStudyGoal: 120,
          preferredStudyTime: 'evening' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(userRef, initialAccount);
        const freshSnap = await getDoc(userRef);
        accountData = freshSnap.data() as UserAccount;
      } else {
        accountData = userSnap.data() as UserAccount;
        if (accountData.role === 'administrator' && user.emailVerified) {
          adminFlag = true;
          setIsAdmin(true);
        }
      }
      setUserAccount(accountData);

      // Ensure /studentProfiles/{uid} exists
      const profileRef = doc(db, 'studentProfiles', user.uid);
      const profileSnap = await getDoc(profileRef);
      if (!profileSnap.exists()) {
        await setDoc(profileRef, {
          userId: user.uid,
          academicSessionId: DEFAULT_SESSION_ID,
          subjectIds: accountData.selectedSubjectIds || [],
          examinationGoals: {
            targetPercentage: 90,
            examDate: accountData.examDate || '2027-02-15',
          },
          studyPreferences: {
            preferredStudyTime: accountData.preferredStudyTime || 'evening',
            dailyStudyGoalMinutes: accountData.dailyStudyGoal || 120,
          },
          completedOnboarding: false,
          streakDays: 1,
          lastStudyDate: new Date().toISOString().slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const freshProfile = await getDoc(profileRef);
        setStudentProfile(freshProfile.data() as StudentProfile);
      } else {
        setStudentProfile(profileSnap.data() as StudentProfile);
      }

      // If admin signs in on an empty or outdated database, automatically sync the full 2026-27 bank
      if (adminFlag && !isOfflineMode()) {
        try {
          const [existingSubjects, existingConfig, existingStats] = await Promise.all([
            getSubjects(DEFAULT_SESSION_ID, true),
            getAppConfig().catch(() => null),
            getQuestionBankStats().catch(() => []),
          ]);

          if (isOfflineMode()) return;

          const totalSyncedSubjectQuestions = existingStats
            .filter((st) => st.scope === 'subject')
            .reduce((sum, st) => sum + (st.totalQuestions || 0), 0);

          const needsBankSync =
            existingSubjects.length === 0 ||
            existingConfig?.appVersion !== SEED_BANK_VERSION ||
            totalSyncedSubjectQuestions < SEED_QUESTIONS.length;

          if (needsBankSync) {
            setSeedingBaseline(true);
            setSeedingMessage(
              `Incrementally syncing ${SEED_QUESTIONS.length.toLocaleString()} verified CBSE Class XII MCQs (equally distributed across all 55 chapters) into Cloud Firestore...`
            );
            await runSeedDatabase(user.uid, (_pct, message) => {
              setSeedingMessage(message);
            });
          }
        } catch (err) {
          console.warn('Auto-seed sync skipped:', err instanceof Error ? err.message : String(err));
        } finally {
          setSeedingBaseline(false);
        }
      }
    } catch (err) {
      if (isCloudUnavailableError(err)) {
        enableOfflineMode('quota_or_network_fallback');
        hydrateOfflineProfileForUser(user, adminFlag);
        return;
      }
      throw err;
    }
  }, [hydrateOfflineProfileForUser]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        if (!getOfflineModeState().guestMode) {
          setUserAccount(null);
          setStudentProfile(null);
          setIsAdmin(false);
        }
        setLoading(false);
        return;
      }

      const needsVerification =
        !user.emailVerified && user.providerData.some((p) => p.providerId === 'password');
      if (needsVerification) {
        setUserAccount(null);
        setStudentProfile(null);
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      try {
        await hydrateUserProfile(user);
      } catch (err) {
        console.error('Failed to hydrate user profile:', err);
        enableOfflineMode('quota_or_network_fallback');
        hydrateOfflineProfileForUser(user, isPrimaryAdminEmail(user.email) && user.emailVerified);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [hydrateUserProfile, hydrateOfflineProfileForUser]);

  const enterOfflineGuestMode = useCallback(() => {
    enableOfflineMode('manual', true);
    hydrateOfflineProfileForUser(auth.currentUser, false);
    setLoading(false);
  }, [hydrateOfflineProfileForUser]);

  const toggleOfflineMode = useCallback(() => {
    const current = getOfflineModeState();
    if (current.active) {
      disableOfflineMode();
      if (auth.currentUser) {
        void hydrateUserProfile(auth.currentUser).catch(() => {
          enableOfflineMode('quota_or_network_fallback');
          hydrateOfflineProfileForUser(
            auth.currentUser,
            isPrimaryAdminEmail(auth.currentUser?.email) && Boolean(auth.currentUser?.emailVerified)
          );
        });
      } else {
        setUserAccount(null);
        setStudentProfile(null);
        setIsAdmin(false);
      }
    } else {
      enableOfflineMode('manual', !auth.currentUser);
      hydrateOfflineProfileForUser(
        auth.currentUser,
        Boolean(auth.currentUser && isPrimaryAdminEmail(auth.currentUser.email) && auth.currentUser.emailVerified)
      );
    }
  }, [hydrateUserProfile, hydrateOfflineProfileForUser]);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUpWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Non-fatal if verification email rate-limited
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshEmailVerification = async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const verified = Boolean(auth.currentUser.emailVerified);
    if (verified) {
      setFirebaseUser({ ...auth.currentUser } as User);
      await hydrateUserProfile(auth.currentUser);
    }
    return verified;
  };

  const completeOnboarding = async (data: OnboardingInput) => {
    const applyLocalOnboarding = () => {
      const uid = auth.currentUser?.uid || 'offline_student';
      setUserAccount((prev) => ({
        ...(prev || offlineGetDefaultUserAccount(uid)),
        selectedSubjectIds: data.selectedSubjectIds,
        schoolName: data.schoolName.slice(0, 120),
        examDate: data.examDate,
        dailyStudyGoal: data.dailyStudyGoal,
        preferredStudyTime: data.preferredStudyTime,
      }));
      setStudentProfile((prev) => ({
        ...(prev || offlineGetDefaultStudentProfile(uid)),
        subjectIds: data.selectedSubjectIds,
        examinationGoals: {
          targetPercentage: data.targetPercentage,
          examDate: data.examDate,
        },
        studyPreferences: {
          preferredStudyTime: data.preferredStudyTime,
          dailyStudyGoalMinutes: data.dailyStudyGoal,
        },
        completedOnboarding: true,
      }));
    };

    if (!auth.currentUser || isOfflineMode()) {
      applyLocalOnboarding();
      return;
    }

    const uid = auth.currentUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid), {
        selectedSubjectIds: data.selectedSubjectIds,
        schoolName: data.schoolName.slice(0, 120),
        examDate: data.examDate,
        dailyStudyGoal: data.dailyStudyGoal,
        preferredStudyTime: data.preferredStudyTime,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'studentProfiles', uid), {
        subjectIds: data.selectedSubjectIds,
        examinationGoals: {
          targetPercentage: data.targetPercentage,
          examDate: data.examDate,
        },
        studyPreferences: {
          preferredStudyTime: data.preferredStudyTime,
          dailyStudyGoalMinutes: data.dailyStudyGoal,
        },
        completedOnboarding: true,
        updatedAt: serverTimestamp(),
      });

      await hydrateUserProfile(auth.currentUser);
    } catch (err) {
      if (isCloudUnavailableError(err)) {
        enableOfflineMode('quota_or_network_fallback');
        applyLocalOnboarding();
        return;
      }
      throw err;
    }
  };

  const refreshUserRecords = async () => {
    if (auth.currentUser) {
      await hydrateUserProfile(auth.currentUser);
    }
  };

  const logout = async () => {
    if (getOfflineModeState().guestMode) {
      disableOfflineMode();
      setUserAccount(null);
      setStudentProfile(null);
      setIsAdmin(false);
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const emailVerificationRequired = Boolean(
    firebaseUser &&
      !firebaseUser.emailVerified &&
      firebaseUser.providerData.some((p) => p.providerId === 'password')
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userAccount,
        studentProfile,
        isAdmin,
        loading,
        seedingBaseline,
        seedingMessage,
        emailVerificationRequired,
        offlineMode,
        enterOfflineGuestMode,
        toggleOfflineMode,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshEmailVerification,
        completeOnboarding,
        refreshUserRecords,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
