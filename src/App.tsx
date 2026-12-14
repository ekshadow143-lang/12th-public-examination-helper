import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AnalyticsView } from './components/AnalyticsView';
import { AppShell, type AppRoute } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamInterfaceView } from './components/ExamInterfaceView';
import { LandingPage } from './components/LandingPage';
import { OnboardingView } from './components/OnboardingView';
import { QuizGeneratorView, type QueuedLiveTestMeta } from './components/QuizGeneratorView';
import { ResultsView } from './components/ResultsView';
import { RevisionCenterView } from './components/RevisionCenterView';
import { StudyPlannerView } from './components/StudyPlannerView';
import { SubjectLibraryView } from './components/SubjectLibraryView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { apiRequest } from './lib/apiClient';
import {
  createQuizAndAttempt,
  getAppConfig,
  getChapters,
  getQuestionBankStats,
  getQuestionsByIds,
  getQuizAndAttempt,
  getStudentDashboardData,
  getSubjects,
  unlockQuestionSolution,
} from './lib/firestoreService';
import { DEFAULT_SESSION_ID } from './lib/seedData';
import { generateStableId } from './lib/validation';
import type {
  AppConfig,
  Bookmark,
  Chapter,
  ChapterProgress,
  MistakeEntry,
  Question,
  QuestionBankStat,
  QuestionSolution,
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizResult,
  StudentSubjectProgress,
  StudyTask,
  Subject,
} from './types/database';

const ACTIVE_ATTEMPT_STORAGE_KEY = 'cbse_active_attempt_id';

const WorkspaceApp: React.FC = () => {
  const {
    firebaseUser,
    userAccount,
    studentProfile,
    isAdmin,
    loading,
    seedingBaseline,
    seedingMessage,
    emailVerificationRequired,
    resendVerificationEmail,
    refreshEmailVerification,
    completeOnboarding,
    logout,
  } = useAuth();

  const [authScreen, setAuthScreen] = useState<'landing' | 'login' | 'signup'>('landing');
  const [route, setRoute] = useState<AppRoute>('dashboard');

  // Shared Firestore Curriculum & Student Data
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [bankStats, setBankStats] = useState<QuestionBankStat[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [results, setResults] = useState<QuizResult[]>([]);
  const [subjectProgress, setSubjectProgress] = useState<StudentSubjectProgress[]>([]);
  const [chapterProgress, setChapterProgress] = useState<ChapterProgress[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  // Navigation Presets
  const [librarySubjectId, setLibrarySubjectId] = useState<string | null>(null);
  const [quizPreset, setQuizPreset] = useState<{
    subjectId?: string;
    chapterIds?: string[];
    mode?: string;
  }>({});

  // Active Exam State (persisted across page refresh)
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [activeExam, setActiveExam] = useState<{
    quiz: Quiz;
    attempt: QuizAttempt;
    questions: Question[];
    initialAnswers?: Record<string, QuizAttemptAnswer>;
    inlineSolutions?: Record<string, QuestionSolution>;
  } | null>(null);

  // Results Review State
  const [reviewBundle, setReviewBundle] = useState<{
    result: QuizResult;
    quiz: Quiz | null;
    questions: Question[];
    answers: Record<string, QuizAttemptAnswer>;
    solutions: Record<string, QuestionSolution>;
  } | null>(null);

  // Multi-set Live Test Queue (for "Attend All" > 100 questions)
  const [queuedLiveTest, setQueuedLiveTest] = useState<QueuedLiveTestMeta | null>(null);
  const [launchingNextSet, setLaunchingNextSet] = useState(false);

  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingWorkspace(true);
    try {
      const [subs, chs, stats, cfg, dash] = await Promise.all([
        getSubjects(DEFAULT_SESSION_ID),
        getChapters(undefined, DEFAULT_SESSION_ID),
        getQuestionBankStats(),
        getAppConfig(),
        getStudentDashboardData(firebaseUser.uid),
      ]);
      setSubjects(subs);
      setChapters(chs);
      setBankStats(stats);
      setAppConfig(cfg);
      setResults(dash.results);
      setSubjectProgress(dash.subjectProgress);
      setChapterProgress(dash.chapterProgress);
      setMistakes(dash.mistakes);
      setBookmarks(dash.bookmarks);
      setTasks(dash.tasks);

      // Check for active in-progress attempt in localStorage or latest attempts
      const storedAttemptId = window.localStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY);
      const inProgress =
        dash.attempts.find(
          (a) => a.attemptId === storedAttemptId && a.submissionStatus === 'in_progress'
        ) || dash.attempts.find((a) => a.submissionStatus === 'in_progress');

      if (inProgress) {
        setActiveAttemptId(inProgress.attemptId);
        window.localStorage.setItem(ACTIVE_ATTEMPT_STORAGE_KEY, inProgress.attemptId);
      } else {
        setActiveAttemptId(null);
        window.localStorage.removeItem(ACTIVE_ATTEMPT_STORAGE_KEY);
      }
    } catch (err) {
      console.error('Workspace hydration error:', err);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser && !emailVerificationRequired) {
      void loadWorkspaceData();
    }
  }, [firebaseUser, emailVerificationRequired, seedingBaseline, loadWorkspaceData]);

  const resumeExamById = useCallback(
    async (attemptId: string) => {
      const bundle = await getQuizAndAttempt(attemptId);
      if (!bundle || bundle.attempt.submissionStatus !== 'in_progress') {
        setActiveAttemptId(null);
        window.localStorage.removeItem(ACTIVE_ATTEMPT_STORAGE_KEY);
        return;
      }
      const qs =
        bundle.quiz.customQuestions && bundle.quiz.customQuestions.length > 0
          ? bundle.quiz.customQuestions
          : await getQuestionsByIds(bundle.quiz.questionIds);
      setActiveExam({
        quiz: bundle.quiz,
        attempt: bundle.attempt,
        questions: qs,
        initialAnswers: bundle.answers,
      });
      setRoute('exam');
    },
    []
  );

  // Auto-restore active exam on page refresh if localStorage held an in-progress attemptId
  useEffect(() => {
    if (
      firebaseUser &&
      !emailVerificationRequired &&
      activeAttemptId &&
      !activeExam &&
      route === 'dashboard'
    ) {
      // Keep recovery banner visible so user is never trapped, or resume immediately when they click Resume
    }
  }, [firebaseUser, emailVerificationRequired, activeAttemptId, activeExam, route]);

  const openResultByAttemptId = async (attemptId: string) => {
    if (!firebaseUser) return;
    const matchedRes = results.find((r) => r.attemptId === attemptId);
    const bundle = await getQuizAndAttempt(attemptId);
    if (!bundle || !matchedRes) return;
    const qs =
      bundle.quiz.customQuestions && bundle.quiz.customQuestions.length > 0
        ? bundle.quiz.customQuestions
        : await getQuestionsByIds(bundle.quiz.questionIds);

    const sols: Record<string, QuestionSolution> = {};
    await Promise.all(
      qs.map(async (q) => {
        try {
          const s = await unlockQuestionSolution(firebaseUser.uid, q.questionId, attemptId);
          if (s) sols[q.questionId] = s;
        } catch {
          // Ignore missing solution
        }
      })
    );

    setReviewBundle({
      result: matchedRes,
      quiz: bundle.quiz,
      questions: qs,
      answers: bundle.answers,
      solutions: sols,
    });
    setQueuedLiveTest(null);
    setRoute('results');
  };

  const handleStartNextQueuedSet = async () => {
    if (!firebaseUser || !queuedLiveTest || queuedLiveTest.remainingQuestions.length === 0) return;
    setLaunchingNextSet(true);
    try {
      const nextBatchRaw = queuedLiveTest.remainingQuestions.slice(0, 100);
      const stillRemaining = queuedLiveTest.remainingQuestions.slice(100);
      const nextSetIndex = queuedLiveTest.currentSetIndex + 1;
      const nextQuestions = queuedLiveTest.shuffleOptions
        ? nextBatchRaw.map((q) =>
            q.answerOptions && q.answerOptions.length > 1
              ? { ...q, answerOptions: [...q.answerOptions].sort(() => Math.random() - 0.5) }
              : q
          )
        : nextBatchRaw;

      const durationMinutes = Math.min(
        300,
        Math.max(5, Math.ceil(nextQuestions.length * queuedLiveTest.paceMinutesPerQuestion))
      );
      const totalMarks = nextQuestions.reduce((sum, q) => sum + (q.marks || 1), 0);
      const provisionalAttemptId = generateStableId('att');

      let serverDeadlineMs = Date.now() + durationMinutes * 60 * 1000;
      let sessionReceipt: string | undefined;
      try {
        const signed = await apiRequest<{ deadlineAtMs: number; signature: string }>(
          '/api/exam/sign-session',
          {
            method: 'POST',
            body: {
              attemptId: provisionalAttemptId,
              durationMinutes,
              questionCount: nextQuestions.length,
            },
          }
        );
        serverDeadlineMs = signed.deadlineAtMs;
        sessionReceipt = signed.signature;
      } catch {
        // Fallback safely to computed deadline
      }

      const { quiz, attempt } = await createQuizAndAttempt({
        userId: firebaseUser.uid,
        title: `${queuedLiveTest.baseTitle} (Set ${nextSetIndex} of ${queuedLiveTest.totalSets})`,
        quizType: queuedLiveTest.quizType,
        feedbackMode: queuedLiveTest.feedbackMode,
        subjectId: queuedLiveTest.subjectId,
        academicSessionId: queuedLiveTest.academicSessionId,
        chapterIds: queuedLiveTest.chapterIds,
        questionIds: nextQuestions.map((q) => q.questionId),
        durationMinutes,
        totalMarks,
        negativeMarking: queuedLiveTest.negativeMarking,
        negativePenaltyFraction: 0.25,
        shuffleQuestions: queuedLiveTest.shuffleQuestions,
        shuffleOptions: queuedLiveTest.shuffleOptions,
        serverDeadlineMs,
        sessionReceipt,
      });

      window.localStorage.setItem(ACTIVE_ATTEMPT_STORAGE_KEY, attempt.attemptId);
      setActiveAttemptId(attempt.attemptId);
      setActiveExam({ quiz, attempt, questions: nextQuestions });
      setQueuedLiveTest(
        stillRemaining.length > 0
          ? {
              ...queuedLiveTest,
              remainingQuestions: stillRemaining,
              currentSetIndex: nextSetIndex,
            }
          : null
      );
      setRoute('exam');
    } catch (err) {
      console.error('Failed to launch next queued live test set:', err);
    } finally {
      setLaunchingNextSet(false);
    }
  };

  if (loading || seedingBaseline) {
    return (
      <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 animate-spin text-[#8B5CF6]" />
        <p className="text-sm text-[#A79BBF] text-center max-w-md">
          {seedingBaseline
            ? seedingMessage || 'Syncing 2026–27 CBSE Class XII curriculum and curated NCERT question bank...'
            : 'Loading CBSE Class XII workspace...'}
        </p>
      </div>
    );
  }

  // Unauthenticated views
  if (!firebaseUser) {
    if (authScreen === 'landing') {
      return (
        <LandingPage onOpenAuth={(mode = 'login') => setAuthScreen(mode)} />
      );
    }
    return (
      <AuthView
        initialMode={authScreen === 'signup' ? 'signup' : 'login'}
        onBack={() => setAuthScreen('landing')}
      />
    );
  }

  // Email verification gate for password sign-ups
  if (emailVerificationRequired) {
    return (
      <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 space-y-5 text-center">
          <MailCheck className="w-10 h-10 text-[#8B5CF6] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#F5F3FF]">
            Verify Your Email Address
          </h1>
          <p className="text-sm text-[#A79BBF] leading-relaxed">
            We sent a verification link to{' '}
            <span className="text-[#F5F3FF] font-medium">{firebaseUser.email}</span>. Confirm your
            inbox to unlock your CBSE Class XII workspace.
          </p>
          {verificationMsg && <p className="text-xs text-[#C4B5FD]">{verificationMsg}</p>}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              disabled={verifyingEmail}
              onClick={async () => {
                setVerifyingEmail(true);
                const ok = await refreshEmailVerification();
                setVerifyingEmail(false);
                if (!ok) setVerificationMsg('Not verified yet. Check your spam folder or resend.');
              }}
              className="btn-primary rounded-xl py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${verifyingEmail ? 'animate-spin' : ''}`} />
              I Verified My Email
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setVerificationMsg('Fresh verification email sent.');
              }}
              className="btn-secondary rounded-xl py-2.5 text-xs font-medium"
            >
              Resend Verification Link
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="text-xs text-[#A79BBF] hover:text-[#F5F3FF] pt-1"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // First-time onboarding gate for students
  if (studentProfile && !studentProfile.completedOnboarding && !isAdmin) {
    return (
      <OnboardingView
        subjects={subjects}
        initialSelectedIds={studentProfile.subjectIds || []}
        userName={userAccount?.displayName || firebaseUser.displayName || 'Student'}
        onComplete={async (data) => {
          await completeOnboarding(data);
          await loadWorkspaceData();
        }}
      />
    );
  }

  // Fullscreen distraction-free Exam Route
  if (route === 'exam' && activeExam) {
    return (
      <ExamInterfaceView
        userId={firebaseUser.uid}
        isAdmin={isAdmin}
        adminEmail={firebaseUser.email || ''}
        quiz={activeExam.quiz}
        attempt={activeExam.attempt}
        questions={activeExam.questions}
        chapters={chapters}
        initialAnswers={activeExam.initialAnswers}
        inlineSolutions={activeExam.inlineSolutions}
        maxViolationsBeforeAutoSubmit={
          appConfig?.examSecurityDefaults?.maxViolationsBeforeAutoSubmit ?? 5
        }
        onQuestionUpdated={(updatedQ, updatedSol) => {
          setActiveExam((prev) =>
            prev
              ? {
                  ...prev,
                  questions: prev.questions.map((item) =>
                    item.questionId === updatedQ.questionId ? updatedQ : item
                  ),
                  inlineSolutions: prev.inlineSolutions
                    ? { ...prev.inlineSolutions, [updatedQ.questionId]: updatedSol }
                    : prev.inlineSolutions,
                }
              : prev
          );
        }}
        onCompleted={async (res, unlockedSols) => {
          window.localStorage.removeItem(ACTIVE_ATTEMPT_STORAGE_KEY);
          setActiveAttemptId(null);
          const refreshedBundle = await getQuizAndAttempt(activeExam.attempt.attemptId);
          setReviewBundle({
            result: res,
            quiz: activeExam.quiz,
            questions: activeExam.questions,
            answers: refreshedBundle?.answers || {},
            solutions: unlockedSols,
          });
          setActiveExam(null);
          setRoute('results');
          void loadWorkspaceData();
        }}
        onExitWithoutSubmit={() => {
          setRoute('dashboard');
        }}
      />
    );
  }

  return (
    <AppShell
      activeRoute={route}
      onNavigate={(next) => {
        if (next === 'admin' && !isAdmin) return;
        setRoute(next);
      }}
      userName={userAccount?.displayName || firebaseUser.displayName || 'Class XII Student'}
      userEmail={firebaseUser.email || ''}
      isAdmin={isAdmin}
      activeAttemptId={activeAttemptId}
      onResumeAttempt={() => {
        if (activeAttemptId) void resumeExamById(activeAttemptId);
      }}
      onLogout={() => void logout()}
      announcementBanner={appConfig?.announcementBanner}
    >
      {loadingWorkspace && subjects.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#8B5CF6]" />
          <p className="text-xs text-[#A79BBF]">Syncing curriculum & progress from Firestore...</p>
        </div>
      ) : (
        <>
          {route === 'dashboard' && (
            <DashboardView
              userName={userAccount?.displayName || firebaseUser.displayName || 'Student'}
              subjects={subjects}
              chapters={chapters}
              bankStats={bankStats}
              studentProfile={studentProfile}
              subjectProgress={subjectProgress}
              chapterProgress={chapterProgress}
              results={results}
              mistakes={mistakes}
              bookmarks={bookmarks}
              tasks={tasks}
              onNavigate={setRoute}
              onSelectSubjectForLibrary={(sid) => {
                setLibrarySubjectId(sid);
                setRoute('subjects');
              }}
              onQuickStartQuiz={(preset) => {
                setQuizPreset({ subjectId: preset.subjectId, mode: preset.mode, chapterIds: [] });
                setRoute('quiz');
              }}
              onOpenResult={(aid) => void openResultByAttemptId(aid)}
            />
          )}

          {route === 'subjects' && (
            <SubjectLibraryView
              subjects={subjects}
              chapters={chapters}
              bankStats={bankStats}
              chapterProgress={chapterProgress}
              initialSubjectId={librarySubjectId}
              onStartChapterPractice={(params) => {
                setQuizPreset(params);
                setRoute('quiz');
              }}
            />
          )}

          {route === 'quiz' && (
            <QuizGeneratorView
              userId={firebaseUser.uid}
              subjects={subjects}
              chapters={chapters}
              initialSubjectId={quizPreset.subjectId}
              initialChapterIds={quizPreset.chapterIds}
              initialMode={quizPreset.mode}
              onStartExam={({ quiz, attempt, questions, inlineSolutions, queuedSets }) => {
                window.localStorage.setItem(ACTIVE_ATTEMPT_STORAGE_KEY, attempt.attemptId);
                setActiveAttemptId(attempt.attemptId);
                setQueuedLiveTest(queuedSets ?? null);
                setActiveExam({ quiz, attempt, questions, inlineSolutions });
                setRoute('exam');
              }}
            />
          )}

          {route === 'results' && reviewBundle && (
            <ResultsView
              userId={firebaseUser.uid}
              isAdmin={isAdmin}
              adminEmail={firebaseUser.email || ''}
              result={reviewBundle.result}
              quiz={reviewBundle.quiz}
              questions={reviewBundle.questions}
              answers={reviewBundle.answers}
              solutions={reviewBundle.solutions}
              subjects={subjects}
              nextSetInfo={
                queuedLiveTest && queuedLiveTest.remainingQuestions.length > 0
                  ? {
                      nextSetIndex: queuedLiveTest.currentSetIndex + 1,
                      totalSets: queuedLiveTest.totalSets,
                      nextCount: Math.min(100, queuedLiveTest.remainingQuestions.length),
                      durationMinutes: Math.min(
                        300,
                        Math.max(
                          5,
                          Math.ceil(
                            Math.min(100, queuedLiveTest.remainingQuestions.length) *
                              queuedLiveTest.paceMinutesPerQuestion
                          )
                        )
                      ),
                    }
                  : null
              }
              launchingNextSet={launchingNextSet}
              onStartNextSet={() => void handleStartNextQueuedSet()}
              onQuestionUpdated={(updatedQ, updatedSol) => {
                setReviewBundle((prev) =>
                  prev
                    ? {
                        ...prev,
                        questions: prev.questions.map((item) =>
                          item.questionId === updatedQ.questionId ? updatedQ : item
                        ),
                        solutions: {
                          ...prev.solutions,
                          [updatedQ.questionId]: updatedSol,
                        },
                      }
                    : prev
                );
              }}
              onBackDashboard={() => {
                setQueuedLiveTest(null);
                setRoute('dashboard');
              }}
              onPracticeWeakChapters={(sid, cids) => {
                setQueuedLiveTest(null);
                setQuizPreset({ subjectId: sid, chapterIds: cids, mode: 'mixed_revision_quiz' });
                setRoute('quiz');
              }}
            />
          )}

          {route === 'analytics' && (
            <AnalyticsView
              subjects={subjects}
              chapters={chapters}
              studentProfile={studentProfile}
              subjectProgress={subjectProgress}
              chapterProgress={chapterProgress}
              results={results}
              mistakes={mistakes}
              onDrillChapter={(sid, cid) => {
                setQuizPreset({ subjectId: sid, chapterIds: [cid], mode: 'chapter_practice' });
                setRoute('quiz');
              }}
            />
          )}

          {route === 'revision' && (
            <RevisionCenterView
              userId={firebaseUser.uid}
              subjects={subjects}
              chapters={chapters}
              mistakes={mistakes}
              bookmarks={bookmarks}
              onDataChanged={() => void loadWorkspaceData()}
            />
          )}

          {route === 'planner' && (
            <StudyPlannerView
              userId={firebaseUser.uid}
              subjects={subjects}
              chapters={chapters}
              studentProfile={studentProfile}
              chapterProgress={chapterProgress}
              onDataChanged={() => void loadWorkspaceData()}
            />
          )}

          {route === 'admin' && isAdmin && (
            <AdminConsoleView
              adminUid={firebaseUser.uid}
              adminEmail={firebaseUser.email || ''}
              subjects={subjects}
              chapters={chapters}
              bankStats={bankStats}
              appConfig={appConfig}
              onRefreshAll={loadWorkspaceData}
            />
          )}
        </>
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
