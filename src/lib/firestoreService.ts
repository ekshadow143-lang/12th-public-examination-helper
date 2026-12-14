import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  enableOfflineMode,
  isCloudUnavailableError,
  isLegacyQuestionsHidden,
  isOfflineMode,
  isQuestionEffectivelyHidden,
  offlineAutosaveAttemptAnswer,
  offlineCreateQuizAndAttempt,
  offlineCreateStudyPlanWithTasks,
  offlineDeleteStudyTask,
  offlineGetAcademicSessions,
  offlineGetActiveStudyPlan,
  offlineGetAppConfig,
  offlineGetChapters,
  offlineGetFlashcardsAndProgress,
  offlineGetQuestionBankStats,
  offlineGetQuestionSolution,
  offlineGetQuestionsByIds,
  offlineGetQuizAndAttempt,
  offlineGetStudentDashboardData,
  offlineGetSubjects,
  offlineGetTextbooks,
  offlineGetUnits,
  offlineQueryQuestions,
  offlineRecordFlashcardReview,
  offlineSetQuestionHidden,
  offlineSubmitQuizAttemptAndRecordAnalytics,
  offlineToggleBookmark,
  offlineUpdateMistakeEntry,
  offlineUpdateStudyTaskStatus,
  setLegacyQuestionsHidden,
} from './offlineStore';
import { isLegacyBankQuestion, isOfficialVerifiedQuestion } from './seedData';
import {
  clampString,
  computeFastHash,
  extractTokenSignature,
  generateStableId,
  normalizeStemText,
  sanitizeId,
  validateGeneratedQuestion,
  type GeneratedQuestionCandidate,
} from './validation';
import type {
  AcademicSession,
  AdminLog,
  AiGenerationJob,
  AnswerEvaluation,
  AppConfig,
  Bookmark,
  Chapter,
  ChapterProgress,
  Difficulty,
  ExaminationActivity,
  Flashcard,
  MistakeCategory,
  MistakeEntry,
  Paper,
  PublicationStatus,
  Question,
  QuestionBankStat,
  QuestionReport,
  QuestionSolution,
  QuestionType,
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizMode,
  QuizResult,
  Resource,
  SharedMaterial,
  SourceType,
  StudentFlashcardProgress,
  StudentProfile,
  StudentSubjectProgress,
  StudyPlan,
  StudyTask,
  Subject,
  Textbook,
  Topic,
  Unit,
  UserAccount,
} from '../types/database';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

// ==================== GLOBAL & CURRICULUM READS ====================

export async function getAppConfig(): Promise<AppConfig | null> {
  if (isOfflineMode()) return offlineGetAppConfig();
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'global'));
    return snap.exists() ? (snap.data() as AppConfig) : null;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetAppConfig();
    }
    handleFirestoreError(err, OperationType.GET, 'appConfig/global');
  }
}

export async function getAcademicSessions(): Promise<AcademicSession[]> {
  if (isOfflineMode()) return offlineGetAcademicSessions();
  try {
    const snap = await getDocs(query(collection(db, 'academicSessions'), limit(20)));
    const list = snap.docs.map((d) => d.data() as AcademicSession);
    if (list.length === 0) {
      return offlineGetAcademicSessions();
    }
    return list;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetAcademicSessions();
    }
    handleFirestoreError(err, OperationType.LIST, 'academicSessions');
  }
}

const CANONICAL_SUBJECT_IDS = new Set([
  'sub_tamil_106',
  'sub_english_301',
  'sub_maths_041',
  'sub_physics_042',
  'sub_chemistry_043',
  'sub_cs_083',
]);

export async function getSubjects(sessionId = '2026_27', includeInactive = false): Promise<Subject[]> {
  if (isOfflineMode()) return offlineGetSubjects();
  try {
    const constraints: QueryConstraint[] = [where('academicSessionId', '==', sessionId)];
    if (!includeInactive) {
      constraints.push(where('isActive', '==', true));
    }
    constraints.push(limit(50));
    const snap = await getDocs(query(collection(db, 'subjects'), ...constraints));
    const raw = snap.docs.map((d) => d.data() as Subject);

    // Fail-safe: if cloud returns zero subjects for a student view, activate offline bank automatically
    if (raw.length === 0 && !includeInactive) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetSubjects();
    }

    // Deduplicate any legacy duplicate subject docs sharing the same subjectCode,
    // preferring the canonical seeded subjectId (e.g., sub_maths_041 over stale duplicates).
    const byCode = new Map<string, Subject>();
    for (const s of raw) {
      const key = (s.subjectCode || s.subjectId).trim();
      const prev = byCode.get(key);
      if (!prev) {
        byCode.set(key, s);
      } else if (CANONICAL_SUBJECT_IDS.has(s.subjectId) && !CANONICAL_SUBJECT_IDS.has(prev.subjectId)) {
        byCode.set(key, s);
      }
    }

    return Array.from(byCode.values()).sort(
      (a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99)
    );
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetSubjects();
    }
    handleFirestoreError(err, OperationType.LIST, 'subjects');
  }
}

export async function getUnits(subjectId: string, includeInactive = false): Promise<Unit[]> {
  if (isOfflineMode()) return offlineGetUnits(subjectId);
  try {
    const constraints: QueryConstraint[] = [where('subjectId', '==', subjectId)];
    if (!includeInactive) constraints.push(where('isActive', '==', true));
    constraints.push(limit(50));
    const snap = await getDocs(query(collection(db, 'units'), ...constraints));
    const list = snap.docs
      .map((d) => d.data() as Unit)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    return list.length === 0 && !includeInactive ? offlineGetUnits(subjectId) : list;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetUnits(subjectId);
    }
    handleFirestoreError(err, OperationType.LIST, 'units');
  }
}

export async function getTextbooks(subjectId: string): Promise<Textbook[]> {
  if (isOfflineMode()) return offlineGetTextbooks(subjectId);
  try {
    const snap = await getDocs(
      query(
        collection(db, 'textbooks'),
        where('subjectId', '==', subjectId),
        where('isActive', '==', true),
        limit(20)
      )
    );
    const list = snap.docs
      .map((d) => d.data() as Textbook)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    return list.length === 0 ? offlineGetTextbooks(subjectId) : list;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetTextbooks(subjectId);
    }
    handleFirestoreError(err, OperationType.LIST, 'textbooks');
  }
}

export async function getChapters(
  subjectId?: string,
  sessionId = '2026_27',
  includeInactive = false
): Promise<Chapter[]> {
  if (isOfflineMode()) return offlineGetChapters(subjectId);
  try {
    const constraints: QueryConstraint[] = [where('academicSessionId', '==', sessionId)];
    if (subjectId) constraints.push(where('subjectId', '==', subjectId));
    if (!includeInactive) constraints.push(where('isActive', '==', true));
    constraints.push(limit(200));
    const snap = await getDocs(query(collection(db, 'chapters'), ...constraints));
    const list = snap.docs
      .map((d) => d.data() as Chapter)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    if (list.length === 0 && !includeInactive) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetChapters(subjectId);
    }
    return list;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetChapters(subjectId);
    }
    handleFirestoreError(err, OperationType.LIST, 'chapters');
  }
}

export async function getTopics(chapterId: string, includeInactive = false): Promise<Topic[]> {
  if (isOfflineMode()) return [];
  try {
    const constraints: QueryConstraint[] = [where('chapterId', '==', chapterId)];
    if (!includeInactive) constraints.push(where('isActive', '==', true));
    constraints.push(limit(100));
    const snap = await getDocs(query(collection(db, 'topics'), ...constraints));
    return snap.docs
      .map((d) => d.data() as Topic)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'topics');
  }
}

export async function getQuestionBankStats(subjectId?: string): Promise<QuestionBankStat[]> {
  if (isOfflineMode()) return offlineGetQuestionBankStats(subjectId);
  try {
    const constraints: QueryConstraint[] = [];
    if (subjectId) {
      constraints.push(where('subjectId', '==', subjectId));
    }
    constraints.push(where('totalQuestions', '>=', 0), limit(300));
    const snap = await getDocs(query(collection(db, 'questionBankStats'), ...constraints));
    const stats = snap.docs.map((d) => d.data() as QuestionBankStat);
    if (stats.length === 0) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetQuestionBankStats(subjectId);
    }
    return stats;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetQuestionBankStats(subjectId);
    }
    handleFirestoreError(err, OperationType.LIST, 'questionBankStats');
  }
}

export async function getSharedMaterials(subjectId: string): Promise<SharedMaterial[]> {
  if (isOfflineMode()) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'sharedMaterials'),
        where('subjectId', '==', subjectId),
        where('isPublished', '==', true),
        limit(100)
      )
    );
    return snap.docs.map((d) => d.data() as SharedMaterial);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'sharedMaterials');
  }
}

// ==================== QUESTION BANK QUERIES ====================

export interface QuestionQueryFilters {
  subjectId?: string;
  chapterIds?: string[];
  difficulty?: Difficulty | 'all';
  questionType?: QuestionType | 'all';
  sourceType?: SourceType | 'all';
  textbookCategory?: string;
  publicationStatus?: PublicationStatus | 'all';
  pageSize?: number;
  includeUnpublished?: boolean;
  bankTier?: 'all' | 'official_verified' | 'legacy_bank';
}

export async function queryQuestions(filters: QuestionQueryFilters): Promise<Question[]> {
  if (isOfflineMode()) return offlineQueryQuestions(filters);
  try {
    const constraints: QueryConstraint[] = [];
    if (filters.subjectId) {
      constraints.push(where('subjectId', '==', filters.subjectId));
    }
    if (!filters.includeUnpublished) {
      constraints.push(where('publicationStatus', '==', 'published'));
    } else if (filters.publicationStatus && filters.publicationStatus !== 'all') {
      constraints.push(where('publicationStatus', '==', filters.publicationStatus));
    }
    if (filters.chapterIds && filters.chapterIds.length === 1) {
      constraints.push(where('chapterId', '==', filters.chapterIds[0]));
    }
    constraints.push(limit(Math.min(filters.pageSize ?? 250, 3000)));

    const snap = await getDocs(query(collection(db, 'questions'), ...constraints));
    let items = snap.docs.map((d) => d.data() as Question);

    if (!filters.includeUnpublished) {
      // Respect Hide Legacy Questions toggle and individually hidden items
      items = items.filter((q) => !isQuestionEffectivelyHidden(q));
    }

    if (filters.bankTier === 'official_verified') {
      items = items.filter((q) => isOfficialVerifiedQuestion(q));
    } else if (filters.bankTier === 'legacy_bank') {
      items = items.filter((q) => isLegacyBankQuestion(q));
    }

    if (filters.chapterIds && filters.chapterIds.length > 1) {
      const set = new Set(filters.chapterIds);
      items = items.filter((q) => set.has(q.chapterId));
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      items = items.filter((q) => q.difficulty === filters.difficulty);
    }
    if (filters.questionType && filters.questionType !== 'all') {
      items = items.filter((q) => q.questionType === filters.questionType);
    }
    if (filters.sourceType && filters.sourceType !== 'all') {
      items = items.filter((q) => q.sourceType === filters.sourceType);
    }
    if (filters.textbookCategory && filters.textbookCategory !== 'all') {
      items = items.filter((q) => q.textbookCategory === filters.textbookCategory);
    }

    // If cloud has not yet synced the new Official Verified NCERT/PYQ bank
    // (e.g. legacy hide is ON and cloud only held legacy docs), transparently
    // serve the verified official questions from the built-in bank without forcing offline mode.
    if (items.length === 0 && !filters.includeUnpublished) {
      const localMatches = offlineQueryQuestions(filters);
      if (localMatches.length > 0) {
        return localMatches;
      }
    }

    // For Admin Review, if official verified items haven't been synced to cloud yet,
    // prepend the built-in verified official items so admin can inspect/manage them immediately.
    if (filters.includeUnpublished && filters.bankTier !== 'legacy_bank') {
      const existingIds = new Set(items.map((q) => q.questionId));
      const localOfficial = offlineQueryQuestions({
        ...filters,
        bankTier: 'official_verified',
      }).filter((q) => !existingIds.has(q.questionId));
      if (localOfficial.length > 0) {
        items = [...localOfficial, ...items];
      }
    }

    return items;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineQueryQuestions(filters);
    }
    handleFirestoreError(err, OperationType.LIST, 'questions');
  }
}

export async function getQuestionsByIds(questionIds: string[]): Promise<Question[]> {
  if (questionIds.length === 0) return [];
  if (isOfflineMode()) return offlineGetQuestionsByIds(questionIds);
  try {
    const requested = questionIds.slice(0, 100);
    const docs = await Promise.all(requested.map((qid) => getDoc(doc(db, 'questions', qid))));
    const foundMap = new Map<string, Question>();
    for (const d of docs) {
      if (d.exists()) {
        const q = d.data() as Question;
        foundMap.set(q.questionId || d.id, q);
      }
    }
    const missing = requested.filter((id) => !foundMap.has(id));
    if (missing.length > 0) {
      for (const localQ of offlineGetQuestionsByIds(missing)) {
        foundMap.set(localQ.questionId, localQ);
      }
    }
    return requested.map((id) => foundMap.get(id)).filter((q): q is Question => Boolean(q));
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetQuestionsByIds(questionIds);
    }
    handleFirestoreError(err, OperationType.GET, 'questions');
  }
}

export async function getPapers(subjectId?: string, includeDrafts = false): Promise<Paper[]> {
  if (isOfflineMode()) return [];
  try {
    const constraints: QueryConstraint[] = [];
    if (subjectId) constraints.push(where('subjectId', '==', subjectId));
    if (!includeDrafts) constraints.push(where('isPublished', '==', true));
    constraints.push(limit(50));
    const snap = await getDocs(query(collection(db, 'papers'), ...constraints));
    return snap.docs.map((d) => d.data() as Paper);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'papers');
  }
}

export async function getResources(subjectId?: string): Promise<Resource[]> {
  if (isOfflineMode()) return [];
  try {
    const constraints: QueryConstraint[] = [where('verificationStatus', '==', 'verified')];
    if (subjectId) constraints.push(where('subjectId', '==', subjectId));
    constraints.push(limit(100));
    const snap = await getDocs(query(collection(db, 'resources'), ...constraints));
    return snap.docs.map((d) => d.data() as Resource);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, 'resources');
  }
}

// ==================== PROTECTED SOLUTION UNLOCKING ====================

export async function unlockQuestionSolution(
  userId: string,
  questionId: string,
  attemptId: string
): Promise<QuestionSolution | null> {
  if (isOfflineMode()) return offlineGetQuestionSolution(questionId);
  const unlockRef = doc(db, 'users', userId, 'unlockedQuestions', questionId);
  try {
    const existingUnlock = await getDoc(unlockRef);
    if (!existingUnlock.exists()) {
      await setDoc(unlockRef, {
        questionId,
        attemptId,
        unlockedAt: serverTimestamp(),
      });
    }
    const solSnap = await getDoc(doc(db, 'questionSolutions', questionId));
    return solSnap.exists()
      ? (solSnap.data() as QuestionSolution)
      : offlineGetQuestionSolution(questionId);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetQuestionSolution(questionId);
    }
    handleFirestoreError(err, OperationType.GET, `questionSolutions/${questionId}`);
  }
}

export async function getAdminQuestionSolution(questionId: string): Promise<QuestionSolution | null> {
  if (isOfflineMode()) return offlineGetQuestionSolution(questionId);
  try {
    const snap = await getDoc(doc(db, 'questionSolutions', questionId));
    return snap.exists()
      ? (snap.data() as QuestionSolution)
      : offlineGetQuestionSolution(questionId);
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      return offlineGetQuestionSolution(questionId);
    }
    handleFirestoreError(err, OperationType.GET, `questionSolutions/${questionId}`);
  }
}

// ==================== QUIZ & ATTEMPT ENGINE ====================

export interface StartQuizInput {
  userId: string;
  title: string;
  quizType: QuizMode;
  feedbackMode: 'immediate' | 'end_of_quiz';
  subjectId: string;
  academicSessionId: string;
  chapterIds: string[];
  questionIds: string[];
  customQuestions?: Question[];
  durationMinutes: number;
  totalMarks: number;
  negativeMarking?: boolean;
  negativePenaltyFraction?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  serverDeadlineMs: number;
  sessionReceipt?: string;
}

export async function createQuizAndAttempt(input: StartQuizInput): Promise<{
  quiz: Quiz;
  attempt: QuizAttempt;
}> {
  if (isOfflineMode()) {
    return offlineCreateQuizAndAttempt(input);
  }
  const quizId = generateStableId('quiz');
  const attemptId = generateStableId('att');
  const nowTs = serverTimestamp();
  const serverDeadline = Timestamp.fromMillis(input.serverDeadlineMs);

  const quizPayload = stripUndefined({
    quizId,
    userId: input.userId,
    title: clampString(input.title, 200, 'CBSE Practice Quiz'),
    quizType: input.quizType,
    feedbackMode: input.feedbackMode,
    subjectId: input.subjectId,
    academicSessionId: input.academicSessionId,
    chapterIds: input.chapterIds,
    questionIds: input.questionIds,
    customQuestions: input.customQuestions,
    questionCount: input.questionIds.length,
    duration: Math.max(1, Math.min(300, Math.round(input.durationMinutes))),
    totalMarks: Math.max(1, input.totalMarks),
    markingConfiguration: {
      negativeMarking: Boolean(input.negativeMarking),
      negativePenaltyFraction: input.negativePenaltyFraction ?? 0.25,
    },
    randomisationSettings: {
      shuffleQuestions: Boolean(input.shuffleQuestions),
      shuffleOptions: Boolean(input.shuffleOptions),
    },
    createdAt: nowTs,
    status: 'active' as const,
  });

  const attemptPayload = stripUndefined({
    attemptId,
    quizId,
    userId: input.userId,
    quizType: input.quizType,
    feedbackMode: input.feedbackMode,
    questionIds: input.questionIds,
    answeredQuestionIds: [] as string[],
    startTime: nowTs,
    serverDeadline,
    questionStatus: {},
    markedForReview: [] as string[],
    maximumScore: Math.max(1, input.totalMarks),
    timeSpent: 0,
    suspiciousActivitySummary: {
      violationCount: 0,
      tabSwitches: 0,
      focusLosses: 0,
      fullscreenExits: 0,
      copyAttempts: 0,
      ...(input.sessionReceipt ? { sessionReceipt: input.sessionReceipt } : {}),
    },
    submissionStatus: 'in_progress' as const,
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'quizzes', quizId), quizPayload);
    batch.set(doc(db, 'quizAttempts', attemptId), attemptPayload);
    await batch.commit();

    const [quizSnap, attemptSnap] = await Promise.all([
      getDoc(doc(db, 'quizzes', quizId)),
      getDoc(doc(db, 'quizAttempts', attemptId)),
    ]);

    return {
      quiz: quizSnap.data() as Quiz,
      attempt: attemptSnap.data() as QuizAttempt,
    };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineCreateQuizAndAttempt(input);
    }
    handleFirestoreError(err, OperationType.CREATE, `quizAttempts/${attemptId}`);
  }
}

export async function getQuizAndAttempt(attemptId: string): Promise<{
  attempt: QuizAttempt;
  quiz: Quiz;
  answers: Record<string, QuizAttemptAnswer>;
} | null> {
  if (isOfflineMode() || attemptId.startsWith('oatt_')) {
    return offlineGetQuizAndAttempt(attemptId);
  }
  try {
    const attemptSnap = await getDoc(doc(db, 'quizAttempts', attemptId));
    if (!attemptSnap.exists()) return null;
    const attempt = attemptSnap.data() as QuizAttempt;
    const quizSnap = await getDoc(doc(db, 'quizzes', attempt.quizId));
    if (!quizSnap.exists()) return null;
    const quiz = quizSnap.data() as Quiz;

    const ansSnap = await getDocs(
      query(collection(db, 'quizAttempts', attemptId, 'answers'), limit(120))
    );
    const answers: Record<string, QuizAttemptAnswer> = {};
    for (const d of ansSnap.docs) {
      const a = d.data() as QuizAttemptAnswer;
      answers[a.questionId] = a;
    }
    return { attempt, quiz, answers };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetQuizAndAttempt(attemptId);
    }
    handleFirestoreError(err, OperationType.GET, `quizAttempts/${attemptId}`);
  }
}

export async function autosaveAttemptAnswer(
  attemptId: string,
  userId: string,
  questionId: string,
  selectedAnswer: string,
  selectedOptions: string[],
  markedForReview: boolean,
  answeredQuestionIds: string[],
  markedList: string[],
  timeSpentSeconds: number
): Promise<void> {
  if (isOfflineMode() || attemptId.startsWith('oatt_')) {
    offlineAutosaveAttemptAnswer(
      attemptId,
      userId,
      questionId,
      selectedAnswer,
      selectedOptions,
      markedForReview,
      answeredQuestionIds,
      markedList,
      timeSpentSeconds
    );
    return;
  }
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'quizAttempts', attemptId, 'answers', questionId),
      stripUndefined({
        questionId,
        userId,
        selectedAnswer: clampString(selectedAnswer, 6000),
        selectedOptions,
        markedForReview,
        timeSpentSeconds,
        updatedAt: serverTimestamp(),
      })
    );
    batch.update(doc(db, 'quizAttempts', attemptId), {
      answeredQuestionIds,
      markedForReview: markedList,
      timeSpent: Math.max(0, Math.round(timeSpentSeconds)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      offlineAutosaveAttemptAnswer(
        attemptId,
        userId,
        questionId,
        selectedAnswer,
        selectedOptions,
        markedForReview,
        answeredQuestionIds,
        markedList,
        timeSpentSeconds
      );
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `quizAttempts/${attemptId}/answers/${questionId}`);
  }
}

export async function logExaminationActivity(
  examinationId: string,
  userId: string,
  activityType: ExaminationActivity['activityType'],
  severity: ExaminationActivity['severity'],
  metadata?: Record<string, unknown>
): Promise<void> {
  if (isOfflineMode() || examinationId.startsWith('oatt_')) return;
  const activityId = generateStableId('act');
  try {
    await setDoc(
      doc(db, 'examinationActivity', activityId),
      stripUndefined({
        activityId,
        examinationId,
        userId,
        activityType,
        timestamp: serverTimestamp(),
        metadata,
        severity,
      })
    );
  } catch (err) {
    console.warn('Activity log failed:', err instanceof Error ? err.message : String(err));
  }
}

export interface SubmitQuizPayload {
  attempt: QuizAttempt;
  quiz: Quiz;
  submissionStatus: 'submitted' | 'auto_submitted';
  answeredQuestionIds: string[];
  markedForReview: string[];
  score: number;
  maximumScore: number;
  accuracy: number;
  timeSpent: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  chapterBreakdown: { chapterId: string; chapterName: string; total: number; correct: number; accuracy: number }[];
  improvementSuggestions: string[];
  suspiciousActivitySummary: QuizAttempt['suspiciousActivitySummary'];
  mistakesToLog: {
    questionId: string;
    chapterId: string;
    selectedAnswer: string;
    correctAnswer: string;
  }[];
}

export async function submitQuizAttemptAndRecordAnalytics(
  payload: SubmitQuizPayload
): Promise<QuizResult> {
  if (isOfflineMode() || payload.attempt.attemptId.startsWith('oatt_')) {
    return offlineSubmitQuizAttemptAndRecordAnalytics(payload);
  }
  const { attempt, quiz } = payload;
  const resultId = generateStableId('res');
  const clampedMax = Math.max(1, payload.maximumScore);
  const clampedScore = Math.max(0, Math.min(clampedMax, Number(payload.score.toFixed(2))));
  const clampedAccuracy = Math.max(0, Math.min(100, Number(payload.accuracy.toFixed(1))));
  const clampedPercentage = Math.max(
    0,
    Math.min(100, Number(((clampedScore / clampedMax) * 100).toFixed(1)))
  );

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'quizAttempts', attempt.attemptId), {
      answeredQuestionIds: payload.answeredQuestionIds,
      markedForReview: payload.markedForReview,
      endTime: serverTimestamp(),
      score: clampedScore,
      maximumScore: clampedMax,
      accuracy: clampedAccuracy,
      timeSpent: Math.max(0, Math.round(payload.timeSpent)),
      suspiciousActivitySummary: payload.suspiciousActivitySummary,
      submissionStatus: payload.submissionStatus,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'quizzes', quiz.quizId), {
      status: 'completed',
    });

    batch.set(doc(db, 'quizResults', resultId), {
      resultId,
      attemptId: attempt.attemptId,
      userId: attempt.userId,
      subjectId: quiz.subjectId,
      chapterBreakdown: payload.chapterBreakdown,
      correctCount: payload.correctCount,
      incorrectCount: payload.incorrectCount,
      skippedCount: payload.skippedCount,
      score: clampedScore,
      maximumScore: clampedMax,
      percentage: clampedPercentage,
      timeSpent: Math.max(0, Math.round(payload.timeSpent)),
      improvementSuggestions: payload.improvementSuggestions,
      completedAt: serverTimestamp(),
    });

    await batch.commit();

    // Update aggregated subject progress & chapter progress + auto-log mistakes
    const subjProgId = sanitizeId(`${attempt.userId}_${quiz.subjectId}`, 'sp', 120);
    const subjRef = doc(db, 'studentSubjectProgress', subjProgId);
    const existingSubj = await getDoc(subjRef);
    const prev = existingSubj.exists() ? (existingSubj.data() as StudentSubjectProgress) : null;
    const newTotalQ = (prev?.totalQuestionsAttempted ?? 0) + payload.correctCount + payload.incorrectCount;
    const newCorrect = (prev?.correctAnswers ?? 0) + payload.correctCount;
    const newIncorrect = (prev?.incorrectAnswers ?? 0) + payload.incorrectCount;
    const newQuizzes = (prev?.totalQuizzes ?? 0) + 1;
    const newAcc = newTotalQ > 0 ? Number(((newCorrect / newTotalQ) * 100).toFixed(1)) : clampedAccuracy;

    await setDoc(subjRef, {
      progressId: subjProgId,
      userId: attempt.userId,
      subjectId: quiz.subjectId,
      academicSessionId: quiz.academicSessionId || '2026_27',
      totalQuizzes: newQuizzes,
      totalQuestionsAttempted: newTotalQ,
      correctAnswers: newCorrect,
      incorrectAnswers: newIncorrect,
      accuracy: newAcc,
      averageScore: clampedPercentage,
      lastPractisedAt: serverTimestamp(),
    });

    for (const cb of payload.chapterBreakdown) {
      if (!cb.chapterId) continue;
      const chProgId = sanitizeId(`${attempt.userId}_${cb.chapterId}`, 'cp', 120);
      const chRef = doc(db, 'chapterProgress', chProgId);
      const existingCh = await getDoc(chRef);
      const prevCh = existingCh.exists() ? (existingCh.data() as ChapterProgress) : null;
      const attemptsCount = (prevCh?.questionsAttempted ?? 0) + cb.total;
      const blendedAcc = prevCh
        ? Number(((prevCh.accuracy + cb.accuracy) / 2).toFixed(1))
        : cb.accuracy;
      const status: ChapterProgress['status'] =
        blendedAcc >= 80 && attemptsCount >= 5
          ? 'mastered'
          : blendedAcc < 60
          ? 'needs_revision'
          : 'in_progress';

      await setDoc(chRef, {
        progressId: chProgId,
        userId: attempt.userId,
        subjectId: quiz.subjectId,
        chapterId: cb.chapterId,
        completionPercentage: Math.min(100, attemptsCount * 10),
        masteryScore: blendedAcc,
        questionsAttempted: attemptsCount,
        accuracy: blendedAcc,
        revisionCount: (prevCh?.revisionCount ?? 0) + 1,
        status,
        lastPractisedAt: serverTimestamp(),
      });
    }

    // Log mistakes (up to 15 per attempt)
    const nextReview = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    for (const m of payload.mistakesToLog.slice(0, 15)) {
      const mistakeId = sanitizeId(`ms_${attempt.userId}_${m.questionId}`, 'ms', 120);
      const existingMistake = await getDoc(doc(db, 'mistakeNotebook', mistakeId));
      if (!existingMistake.exists()) {
        await setDoc(doc(db, 'mistakeNotebook', mistakeId), {
          mistakeId,
          userId: attempt.userId,
          questionId: m.questionId,
          subjectId: quiz.subjectId,
          chapterId: m.chapterId,
          selectedAnswer: clampString(m.selectedAnswer, 2000),
          correctAnswer: clampString(m.correctAnswer, 2000),
          mistakeCategory: 'conceptual_gap',
          notes: '',
          revisionStatus: 'pending',
          nextRevisionDate: nextReview,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const resSnap = await getDoc(doc(db, 'quizResults', resultId));
    return resSnap.data() as QuizResult;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineSubmitQuizAttemptAndRecordAnalytics(payload);
    }
    handleFirestoreError(err, OperationType.WRITE, `quizAttempts/${attempt.attemptId}`);
  }
}

export async function saveAnswerEvaluation(
  evaluation: Omit<AnswerEvaluation, 'evaluationId' | 'createdAt' | 'evaluationStatus'>
): Promise<AnswerEvaluation> {
  const evaluationId = generateStableId('eval');
  try {
    await setDoc(
      doc(db, 'answerEvaluations', evaluationId),
      stripUndefined({
        ...evaluation,
        evaluationId,
        submittedAnswer: clampString(evaluation.submittedAnswer, 6000),
        feedback: clampString(evaluation.feedback, 3000, 'Estimated AI feedback generated.'),
        suggestedAnswer: evaluation.suggestedAnswer
          ? clampString(evaluation.suggestedAnswer, 4000)
          : undefined,
        evaluationStatus: 'ai_estimated' as const,
        createdAt: serverTimestamp(),
      })
    );
    const snap = await getDoc(doc(db, 'answerEvaluations', evaluationId));
    return snap.data() as AnswerEvaluation;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `answerEvaluations/${evaluationId}`);
  }
}

// ==================== STUDENT DATA READS & MUTATIONS ====================

export async function getStudentDashboardData(userId: string): Promise<{
  results: QuizResult[];
  attempts: QuizAttempt[];
  subjectProgress: StudentSubjectProgress[];
  chapterProgress: ChapterProgress[];
  mistakes: MistakeEntry[];
  bookmarks: Bookmark[];
  tasks: StudyTask[];
}> {
  if (isOfflineMode()) return offlineGetStudentDashboardData();
  try {
    const [resSnap, attSnap, spSnap, cpSnap, msSnap, bmSnap, taskSnap] = await Promise.all([
      getDocs(query(collection(db, 'quizResults'), where('userId', '==', userId), limit(40))),
      getDocs(query(collection(db, 'quizAttempts'), where('userId', '==', userId), limit(40))),
      getDocs(query(collection(db, 'studentSubjectProgress'), where('userId', '==', userId), limit(20))),
      getDocs(query(collection(db, 'chapterProgress'), where('userId', '==', userId), limit(150))),
      getDocs(query(collection(db, 'mistakeNotebook'), where('userId', '==', userId), limit(100))),
      getDocs(query(collection(db, 'bookmarks'), where('userId', '==', userId), limit(100))),
      getDocs(query(collection(db, 'studyTasks'), where('userId', '==', userId), limit(100))),
    ]);

    const toMillis = (t: unknown): number => {
      if (!t) return 0;
      if (typeof t === 'object' && 'toMillis' in t && typeof (t as Timestamp).toMillis === 'function') {
        return (t as Timestamp).toMillis();
      }
      return new Date(String(t)).getTime() || 0;
    };

    const results = resSnap.docs
      .map((d) => d.data() as QuizResult)
      .sort((a, b) => toMillis(b.completedAt) - toMillis(a.completedAt));
    const attempts = attSnap.docs
      .map((d) => d.data() as QuizAttempt)
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

    return {
      results,
      attempts,
      subjectProgress: spSnap.docs.map((d) => d.data() as StudentSubjectProgress),
      chapterProgress: cpSnap.docs.map((d) => d.data() as ChapterProgress),
      mistakes: msSnap.docs.map((d) => d.data() as MistakeEntry),
      bookmarks: bmSnap.docs.map((d) => d.data() as Bookmark),
      tasks: taskSnap.docs
        .map((d) => d.data() as StudyTask)
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetStudentDashboardData();
    }
    handleFirestoreError(err, OperationType.LIST, 'student_dashboard');
  }
}

export async function toggleBookmark(
  userId: string,
  questionId: string,
  subjectId: string,
  chapterId: string,
  notes = ''
): Promise<boolean> {
  if (isOfflineMode()) {
    return offlineToggleBookmark(userId, questionId, subjectId, chapterId, notes);
  }
  const bookmarkId = sanitizeId(`${userId}_${questionId}`, 'bm', 120);
  const ref = doc(db, 'bookmarks', bookmarkId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      bookmarkId,
      userId,
      questionId,
      subjectId,
      chapterId,
      notes: clampString(notes, 1500),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineToggleBookmark(userId, questionId, subjectId, chapterId, notes);
    }
    handleFirestoreError(err, OperationType.WRITE, `bookmarks/${bookmarkId}`);
  }
}

export async function updateMistakeEntry(
  mistakeId: string,
  updates: {
    mistakeCategory?: MistakeCategory;
    notes?: string;
    revisionStatus?: 'pending' | 'reviewed' | 'resolved';
    nextRevisionDate?: string;
  }
): Promise<void> {
  if (isOfflineMode()) {
    offlineUpdateMistakeEntry(mistakeId, updates);
    return;
  }
  try {
    await updateDoc(
      doc(db, 'mistakeNotebook', mistakeId),
      stripUndefined({
        ...updates,
        notes: updates.notes !== undefined ? clampString(updates.notes, 1500) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      offlineUpdateMistakeEntry(mistakeId, updates);
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `mistakeNotebook/${mistakeId}`);
  }
}

export async function getFlashcardsAndProgress(
  userId: string,
  subjectId?: string
): Promise<{ flashcards: Flashcard[]; progress: Record<string, StudentFlashcardProgress> }> {
  if (isOfflineMode()) return offlineGetFlashcardsAndProgress(subjectId);
  try {
    const constraints: QueryConstraint[] = [];
    if (subjectId) constraints.push(where('subjectId', '==', subjectId));
    constraints.push(limit(150));

    const [fcSnap, progSnap] = await Promise.all([
      getDocs(query(collection(db, 'flashcards'), ...constraints)),
      getDocs(
        query(collection(db, 'studentFlashcardProgress'), where('userId', '==', userId), limit(200))
      ),
    ]);

    const progress: Record<string, StudentFlashcardProgress> = {};
    for (const d of progSnap.docs) {
      const p = d.data() as StudentFlashcardProgress;
      progress[p.flashcardId] = p;
    }

    const cloudCards = fcSnap.docs.map((d) => d.data() as Flashcard);
    if (cloudCards.length === 0) {
      const fallback = offlineGetFlashcardsAndProgress(subjectId);
      return { flashcards: fallback.flashcards, progress };
    }

    return {
      flashcards: cloudCards,
      progress,
    };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetFlashcardsAndProgress(subjectId);
    }
    handleFirestoreError(err, OperationType.LIST, 'flashcards');
  }
}

export async function saveAiFlashcards(
  userId: string,
  subjectId: string,
  chapterId: string,
  cards: { front: string; back: string; explanation?: string; difficulty?: Difficulty }[]
): Promise<Flashcard[]> {
  if (isOfflineMode()) return [];
  try {
    const saved: Flashcard[] = [];
    for (const card of cards.slice(0, 10)) {
      const flashcardId = generateStableId('fc');
      const payload = stripUndefined({
        flashcardId,
        subjectId,
        chapterId,
        front: clampString(card.front, 1500, 'Concept prompt'),
        back: clampString(card.back, 2000, 'Concept summary'),
        explanation: card.explanation ? clampString(card.explanation, 2000) : undefined,
        sourceType: 'ai_generated' as const,
        difficulty: card.difficulty ?? 'medium',
        verificationStatus: 'pending_review' as const,
        createdBy: userId,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'flashcards', flashcardId), payload);
      saved.push(payload as unknown as Flashcard);
    }
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'flashcards');
  }
}

export async function recordFlashcardReview(
  userId: string,
  flashcardId: string,
  confidenceLevel: number,
  currentRepetitionCount: number
): Promise<StudentFlashcardProgress> {
  if (isOfflineMode()) {
    return offlineRecordFlashcardReview(userId, flashcardId, confidenceLevel, currentRepetitionCount);
  }
  const progressId = sanitizeId(`${userId}_${flashcardId}`, 'fcp', 120);
  const clampedConfidence = Math.max(1, Math.min(5, Math.round(confidenceLevel)));
  const intervalDays =
    clampedConfidence <= 2 ? 1 : clampedConfidence === 3 ? 3 : clampedConfidence === 4 ? 7 : 14;
  const nextReviewDate = new Date(Date.now() + intervalDays * 86400000).toISOString().slice(0, 10);

  try {
    await setDoc(doc(db, 'studentFlashcardProgress', progressId), {
      progressId,
      userId,
      flashcardId,
      confidenceLevel: clampedConfidence,
      nextReviewDate,
      repetitionCount: currentRepetitionCount + 1,
      lastReviewedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'studentFlashcardProgress', progressId));
    return snap.data() as StudentFlashcardProgress;
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineRecordFlashcardReview(userId, flashcardId, confidenceLevel, currentRepetitionCount);
    }
    handleFirestoreError(err, OperationType.WRITE, `studentFlashcardProgress/${progressId}`);
  }
}

export async function submitQuestionReport(
  userId: string,
  questionId: string,
  issueType: QuestionReport['issueType'],
  description: string
): Promise<void> {
  if (isOfflineMode()) return;
  const reportId = generateStableId('rep');
  try {
    await setDoc(doc(db, 'questionReports', reportId), {
      reportId,
      questionId,
      reportedBy: userId,
      issueType,
      description: clampString(description, 1500, 'Question issue reported'),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return;
    }
    handleFirestoreError(err, OperationType.CREATE, `questionReports/${reportId}`);
  }
}

// ==================== STUDY PLANNER ====================

export async function getActiveStudyPlan(userId: string): Promise<{
  plan: StudyPlan | null;
  tasks: StudyTask[];
}> {
  if (isOfflineMode()) return offlineGetActiveStudyPlan();
  try {
    const [planSnap, taskSnap] = await Promise.all([
      getDocs(query(collection(db, 'studyPlans'), where('userId', '==', userId), limit(10))),
      getDocs(query(collection(db, 'studyTasks'), where('userId', '==', userId), limit(150))),
    ]);
    const plans = planSnap.docs.map((d) => d.data() as StudyPlan);
    const active = plans.find((p) => p.status === 'active') || plans[0] || null;
    const tasks = taskSnap.docs
      .map((d) => d.data() as StudyTask)
      .filter((t) => (!active ? true : t.planId === active.planId))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    return { plan: active, tasks };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineGetActiveStudyPlan();
    }
    handleFirestoreError(err, OperationType.LIST, 'studyPlans');
  }
}

export async function createStudyPlanWithTasks(
  userId: string,
  academicSessionId: string,
  examinationDate: string,
  dailyStudyTarget: number,
  selectedSubjects: string[],
  tasksInput: Omit<StudyTask, 'taskId' | 'userId' | 'planId'>[]
): Promise<{ plan: StudyPlan; tasks: StudyTask[] }> {
  if (isOfflineMode()) {
    return offlineCreateStudyPlanWithTasks(
      userId,
      academicSessionId,
      examinationDate,
      dailyStudyTarget,
      selectedSubjects,
      tasksInput
    );
  }
  const planId = generateStableId('plan');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'studyPlans', planId), {
      planId,
      userId,
      academicSessionId,
      examinationDate,
      dailyStudyTarget: Math.max(15, Math.min(720, Math.round(dailyStudyTarget))),
      selectedSubjects: selectedSubjects.slice(0, 12),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdTasks: StudyTask[] = [];
    for (const t of tasksInput.slice(0, 42)) {
      const taskId = generateStableId('task');
      const taskObj: StudyTask = stripUndefined({
        ...t,
        taskId,
        userId,
        planId,
        taskName: clampString(t.taskName, 200, 'Study Session'),
        estimatedDuration: Math.max(10, Math.min(600, Math.round(t.estimatedDuration))),
      });
      batch.set(doc(db, 'studyTasks', taskId), taskObj);
      createdTasks.push(taskObj);
    }

    await batch.commit();
    const planSnap = await getDoc(doc(db, 'studyPlans', planId));
    return { plan: planSnap.data() as StudyPlan, tasks: createdTasks };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      return offlineCreateStudyPlanWithTasks(
        userId,
        academicSessionId,
        examinationDate,
        dailyStudyTarget,
        selectedSubjects,
        tasksInput
      );
    }
    handleFirestoreError(err, OperationType.CREATE, `studyPlans/${planId}`);
  }
}

export async function updateStudyTaskStatus(
  taskId: string,
  completionStatus: StudyTask['completionStatus']
): Promise<void> {
  if (isOfflineMode() || taskId.startsWith('otask_')) {
    offlineUpdateStudyTaskStatus(taskId, completionStatus);
    return;
  }
  try {
    await updateDoc(doc(db, 'studyTasks', taskId), {
      completionStatus,
      ...(completionStatus === 'completed' ? { completedAt: serverTimestamp() } : {}),
    });
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      offlineUpdateStudyTaskStatus(taskId, completionStatus);
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `studyTasks/${taskId}`);
  }
}

export async function deleteStudyTask(taskId: string): Promise<void> {
  if (isOfflineMode() || taskId.startsWith('otask_')) {
    offlineDeleteStudyTask(taskId);
    return;
  }
  try {
    await deleteDoc(doc(db, 'studyTasks', taskId));
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      enableOfflineMode('quota_or_network_fallback');
      offlineDeleteStudyTask(taskId);
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, `studyTasks/${taskId}`);
  }
}

// ==================== ADMIN OPERATIONS ====================

export async function logAdminAction(
  actorUserId: string,
  actorEmail: string,
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string
): Promise<void> {
  const logId = generateStableId('log');
  try {
    await setDoc(doc(db, 'adminLogs', logId), {
      logId,
      actorUserId,
      actorEmail,
      action: clampString(action, 120),
      targetCollection: clampString(targetCollection, 64),
      targetId: clampString(targetId, 128),
      summary: clampString(summary, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Admin log failed:', err instanceof Error ? err.message : String(err));
  }
}

export async function upsertAcademicSession(
  adminUid: string,
  adminEmail: string,
  session: {
    sessionId: string;
    displayName: string;
    boardExamYear: number;
    curriculumVersion: string;
    status: 'active' | 'archived' | 'upcoming';
    isDefault: boolean;
  }
): Promise<void> {
  const sid = sanitizeId(session.sessionId, 'sess', 64);
  try {
    const ref = doc(db, 'academicSessions', sid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: clampString(session.displayName, 80),
        boardExamYear: session.boardExamYear,
        curriculumVersion: clampString(session.curriculumVersion, 64),
        status: session.status,
        isDefault: session.isDefault,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        sessionId: sid,
        displayName: clampString(session.displayName, 80),
        boardExamYear: session.boardExamYear,
        curriculumVersion: clampString(session.curriculumVersion, 64),
        status: session.status,
        isDefault: session.isDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAction(adminUid, adminEmail, 'upsert_session', 'academicSessions', sid, session.displayName);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `academicSessions/${sid}`);
  }
}

export async function upsertSubject(
  adminUid: string,
  adminEmail: string,
  subject: Omit<Subject, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const sid = sanitizeId(subject.subjectId, 'sub', 64);
  try {
    const ref = doc(db, 'subjects', sid);
    const snap = await getDoc(ref);
    const clean = stripUndefined({
      ...subject,
      subjectId: sid,
      subjectCode: clampString(subject.subjectCode, 16),
      subjectName: clampString(subject.subjectName, 120),
    });
    if (snap.exists()) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...clean, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    await logAdminAction(adminUid, adminEmail, 'upsert_subject', 'subjects', sid, subject.subjectName);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subjects/${sid}`);
  }
}

export async function upsertChapter(
  adminUid: string,
  adminEmail: string,
  chapter: Omit<Chapter, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const cid = sanitizeId(chapter.chapterId, 'ch', 64);
  try {
    const ref = doc(db, 'chapters', cid);
    const snap = await getDoc(ref);
    const clean = stripUndefined({
      ...chapter,
      chapterId: cid,
      chapterName: clampString(chapter.chapterName, 200),
    });
    if (snap.exists()) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...clean, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    await logAdminAction(adminUid, adminEmail, 'upsert_chapter', 'chapters', cid, chapter.chapterName);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chapters/${cid}`);
  }
}

export async function createQuestionWithSolution(
  adminUid: string,
  adminEmail: string,
  questionInput: Omit<Question, 'questionId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'isActive' | 'stemHash' | 'fingerprint' | 'tokenSignature'>,
  solutionInput: Omit<QuestionSolution, 'questionId' | 'updatedAt' | 'updatedBy'>
): Promise<string> {
  const questionId = generateStableId('q');
  const stemHash = computeFastHash(normalizeStemText(questionInput.questionText));
  const tokens = extractTokenSignature(questionInput.questionText);

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'questions', questionId),
      stripUndefined({
        ...questionInput,
        questionId,
        questionText: clampString(questionInput.questionText, 8000),
        stemHash,
        fingerprint: stemHash,
        tokenSignature: tokens,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: adminUid,
        version: 1,
        isActive: true,
      })
    );

    batch.set(
      doc(db, 'questionSolutions', questionId),
      stripUndefined({
        ...solutionInput,
        questionId,
        correctAnswer: clampString(solutionInput.correctAnswer, 4000),
        explanation: clampString(solutionInput.explanation, 8000),
        updatedAt: serverTimestamp(),
        updatedBy: adminUid,
      })
    );

    batch.set(doc(db, 'questionFingerprints', `fp_${questionId}`), {
      fingerprintId: `fp_${questionId}`,
      subjectId: questionInput.subjectId,
      chapterId: questionInput.chapterId,
      questionId,
      stemHash,
      normalizedTokens: tokens,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await logAdminAction(adminUid, adminEmail, 'create_question', 'questions', questionId, questionInput.questionText.slice(0, 90));
    return questionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `questions/${questionId}`);
  }
}

export async function updateQuestionVerification(
  adminUid: string,
  adminEmail: string,
  questionId: string,
  verificationStatus: Question['verificationStatus'],
  publicationStatus: PublicationStatus,
  qualityStatus?: Question['qualityStatus']
): Promise<void> {
  offlineSetQuestionHidden(questionId, publicationStatus === 'archived');
  if (isOfflineMode()) return;
  try {
    await updateDoc(
      doc(db, 'questions', questionId),
      stripUndefined({
        verificationStatus,
        publicationStatus,
        qualityStatus,
        verifiedBy: adminUid,
        updatedAt: serverTimestamp(),
      })
    );
    await logAdminAction(
      adminUid,
      adminEmail,
      'review_question',
      'questions',
      questionId,
      `Set verification=${verificationStatus}, publication=${publicationStatus}`
    );
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `questions/${questionId}`);
  }
}

/**
 * Hides (archives) or unhides (publishes) all previous/legacy questions across
 * both the local fail-safe bank and Cloud Firestore (when online).
 */
export async function bulkSetLegacyQuestionsVisibility(
  adminUid: string,
  adminEmail: string,
  hide: boolean,
  onProgress?: (msg: string) => void
): Promise<{ updatedCloud: number; mode: 'cloud' | 'offline'; legacyHidden: boolean }> {
  setLegacyQuestionsHidden(hide);
  const targetStatus: PublicationStatus = hide ? 'archived' : 'published';

  if (isOfflineMode()) {
    onProgress?.(
      hide
        ? 'All previous/legacy questions are now hidden in Offline Mode. Only verified NCERT & CBSE PYQ questions are active.'
        : 'Previous/legacy questions are now visible again alongside verified NCERT & CBSE PYQ questions.'
    );
    return { updatedCloud: 0, mode: 'offline', legacyHidden: isLegacyQuestionsHidden() };
  }

  let updatedCloud = 0;
  try {
    onProgress?.(hide ? 'Scanning cloud question bank to hide legacy questions...' : 'Scanning cloud question bank to restore legacy questions...');
    const snap = await getDocs(query(collection(db, 'questions'), limit(3000)));
    const targetDocs = snap.docs.filter((d) => {
      const data = d.data() as Question;
      return isLegacyBankQuestion(data) && data.publicationStatus !== targetStatus;
    });

    for (let i = 0; i < targetDocs.length; i += 200) {
      const slice = targetDocs.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const d of slice) {
        batch.update(d.ref, {
          publicationStatus: targetStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      updatedCloud += slice.length;
      onProgress?.(
        `${hide ? 'Hid' : 'Restored'} ${updatedCloud}/${targetDocs.length} legacy questions in Cloud Firestore...`
      );
    }

    await logAdminAction(
      adminUid,
      adminEmail,
      hide ? 'hide_legacy_questions' : 'unhide_legacy_questions',
      'questions',
      'legacy_bank',
      `${hide ? 'Archived' : 'Published'} ${updatedCloud} legacy questions in cloud + updated local preference`
    ).catch(() => {
      // Non-fatal if audit write hits quota
    });

    return { updatedCloud, mode: 'cloud', legacyHidden: isLegacyQuestionsHidden() };
  } catch (err) {
    if (isCloudUnavailableError(err)) {
      return { updatedCloud, mode: 'offline', legacyHidden: isLegacyQuestionsHidden() };
    }
    throw err;
  }
}

export async function updateQuestionAndSolution(
  adminUid: string,
  adminEmail: string,
  questionId: string,
  questionUpdates: {
    questionText: string;
    answerOptions?: Question['answerOptions'];
    difficulty: Difficulty;
    marks: number;
    sourceType?: SourceType;
    textbookCategory?: Question['textbookCategory'];
    codeSnippet?: string;
    tags?: string[];
  },
  solutionUpdates: {
    correctAnswer: string;
    explanation: string;
    whyCorrect?: string;
    revisionNote?: string;
  }
): Promise<void> {
  try {
    const qRef = doc(db, 'questions', questionId);
    const qSnap = await getDoc(qRef);
    if (!qSnap.exists()) {
      throw new Error('Question not found in Firestore.');
    }
    const stemHash = computeFastHash(normalizeStemText(questionUpdates.questionText));
    const tokens = extractTokenSignature(questionUpdates.questionText);
    const now = serverTimestamp();

    const batch = writeBatch(db);
    batch.update(
      qRef,
      stripUndefined({
        questionText: clampString(questionUpdates.questionText, 8000),
        answerOptions: questionUpdates.answerOptions,
        difficulty: questionUpdates.difficulty,
        marks: Math.max(1, Math.min(20, Number(questionUpdates.marks) || 1)),
        sourceType: questionUpdates.sourceType,
        textbookCategory: questionUpdates.textbookCategory,
        codeSnippet: questionUpdates.codeSnippet?.trim() || undefined,
        tags: questionUpdates.tags,
        stemHash,
        fingerprint: stemHash,
        tokenSignature: tokens,
        verifiedBy: adminUid,
        updatedAt: now,
      })
    );

    batch.set(
      doc(db, 'questionSolutions', questionId),
      stripUndefined({
        questionId,
        correctAnswer: clampString(solutionUpdates.correctAnswer, 4000),
        explanation: clampString(solutionUpdates.explanation, 8000),
        whyCorrect: solutionUpdates.whyCorrect
          ? clampString(solutionUpdates.whyCorrect, 4000)
          : undefined,
        revisionNote: solutionUpdates.revisionNote
          ? clampString(solutionUpdates.revisionNote, 1000)
          : undefined,
        updatedAt: now,
        updatedBy: adminUid,
      }),
      { merge: true }
    );

    await batch.commit();
    await logAdminAction(
      adminUid,
      adminEmail,
      'edit_question',
      'questions',
      questionId,
      `Edited question/answer key: ${questionUpdates.questionText.slice(0, 80)}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `questions/${questionId}`);
  }
}

export async function bulkSaveValidatedQuestions(params: {
  adminUid: string;
  subjectId: string;
  chapterId: string;
  chapterName: string;
  unitId?: string;
  textbookId?: string;
  textbookTitle?: string;
  academicSessionId: string;
  jobId: string;
  batchIndex: number;
  candidates: GeneratedQuestionCandidate[];
  existingHashes: Set<string>;
  existingSignatures: string[][];
  autoPublishValidated?: boolean;
}): Promise<{
  savedCount: number;
  autoValidatedCount: number;
  needsReviewCount: number;
  duplicateBlockedCount: number;
  rejectedCount: number;
  savedIds: string[];
}> {
  let savedCount = 0;
  let autoValidatedCount = 0;
  let needsReviewCount = 0;
  let duplicateBlockedCount = 0;
  let rejectedCount = 0;
  const savedIds: string[] = [];

  try {
    const batch = writeBatch(db);
    const batchId = generateStableId('bat');
    const now = serverTimestamp();

    for (const c of params.candidates) {
      const check = validateGeneratedQuestion(c, params.existingHashes, params.existingSignatures);
      if (check.isDuplicate) {
        duplicateBlockedCount++;
        continue;
      }
      if (check.qualityStatus === 'REJECTED') {
        rejectedCount++;
        continue;
      }

      params.existingHashes.add(check.stemHash);
      params.existingSignatures.push(check.tokens);

      const questionId = generateStableId('qai');
      const isAutoValid = check.qualityStatus === 'AUTO_VALIDATED';
      if (isAutoValid) autoValidatedCount++;
      else needsReviewCount++;

      const publicationStatus: PublicationStatus =
        isAutoValid && params.autoPublishValidated !== false ? 'published' : 'pending_review';

      batch.set(
        doc(db, 'questions', questionId),
        stripUndefined({
          questionId,
          questionType: c.questionType,
          subjectId: params.subjectId,
          academicSessionId: params.academicSessionId,
          chapterId: params.chapterId,
          chapterName: params.chapterName,
          unitId: params.unitId,
          textbookId: params.textbookId,
          textbookTitle: params.textbookTitle,
          textbookCategory: c.textbookCategory ?? 'textbook_concept',
          textbookInspired: true,
          tags: c.tags && c.tags.length > 0 ? c.tags : ['book_inside'],
          concept: c.concept ? clampString(c.concept, 240) : undefined,
          hint: c.hint ? clampString(c.hint, 1000) : undefined,
          questionText: clampString(c.questionText, 8000),
          questionTextFormat: 'markdown_latex',
          codeSnippet: c.codeSnippet ? clampString(c.codeSnippet, 4000) : undefined,
          expectedOutput: c.expectedOutput ? clampString(c.expectedOutput, 2000) : undefined,
          formulasUsed: c.formulasOrReactions,
          answerOptions: c.answerOptions,
          sourceType: 'ai_generated' as const,
          sourceCategory: 'AI_GENERATED' as const,
          difficulty: c.difficulty,
          marks: Math.max(1, Math.min(20, Number(c.marks) || 1)),
          estimatedTime: (Number(c.marks) || 1) * 75,
          verificationStatus: isAutoValid ? ('verified' as const) : ('pending_review' as const),
          qualityStatus: check.qualityStatus,
          stemHash: check.stemHash,
          fingerprint: check.stemHash,
          tokenSignature: check.tokens,
          aiGenerated: true,
          aiConfidence: check.report.score / 100,
          publicationStatus,
          validationReport: check.report,
          generationJobId: params.jobId,
          generationBatchId: batchId,
          createdAt: now,
          updatedAt: now,
          createdBy: params.adminUid,
          version: 1,
          isActive: true,
        })
      );

      batch.set(
        doc(db, 'questionSolutions', questionId),
        stripUndefined({
          questionId,
          correctAnswer: clampString(c.correctAnswer, 4000),
          acceptedAnswers: c.acceptedAnswers,
          explanation: clampString(c.explanation, 8000),
          whyCorrect: c.whyCorrect ? clampString(c.whyCorrect, 4000) : undefined,
          distractorExplanations: c.distractorExplanations,
          revisionNote: c.revisionNote ? clampString(c.revisionNote, 1000) : undefined,
          formulasOrReactions: c.formulasOrReactions,
          solutionSteps: c.solutionSteps,
          updatedAt: now,
          updatedBy: params.adminUid,
        })
      );

      batch.set(doc(db, 'questionFingerprints', `fp_${questionId}`), {
        fingerprintId: `fp_${questionId}`,
        subjectId: params.subjectId,
        chapterId: params.chapterId,
        questionId,
        stemHash: check.stemHash,
        normalizedTokens: check.tokens,
        createdAt: now,
      });

      savedIds.push(questionId);
      savedCount++;
    }

    batch.set(doc(db, 'generationBatches', batchId), {
      batchId,
      jobId: params.jobId,
      subjectId: params.subjectId,
      chapterId: params.chapterId,
      batchIndex: params.batchIndex,
      requestedCount: Math.max(1, params.candidates.length),
      generatedCount: params.candidates.length,
      savedCount,
      duplicateBlockedCount,
      rejectedCount,
      status: 'completed',
      questionIds: savedIds,
      createdBy: params.adminUid,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();

    return {
      savedCount,
      autoValidatedCount,
      needsReviewCount,
      duplicateBlockedCount,
      rejectedCount,
      savedIds,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'bulk_questions');
  }
}

export async function recomputeQuestionBankStats(
  subjectId: string,
  academicSessionId = '2026_27'
): Promise<{ subjectStat: QuestionBankStat; chapterStats: QuestionBankStat[] }> {
  try {
    const [subSnap, chSnap, qSnap] = await Promise.all([
      getDoc(doc(db, 'subjects', subjectId)),
      getDocs(query(collection(db, 'chapters'), where('subjectId', '==', subjectId), limit(100))),
      getDocs(query(collection(db, 'questions'), where('subjectId', '==', subjectId), limit(2500))),
    ]);

    const subject = subSnap.data() as Subject | undefined;
    const chapters = chSnap.docs.map((d) => d.data() as Chapter);
    const questions = qSnap.docs.map((d) => d.data() as Question);

    const tally = (list: Question[]) => {
      let publishedCount = 0;
      let autoValidatedCount = 0;
      let officialVerifiedCount = 0;
      let needsReviewCount = 0;
      let rejectedCount = 0;
      let aiGeneratedCount = 0;
      const bySource: Record<string, number> = {};
      const byType: Record<string, number> = {};
      const byDifficulty: Record<string, number> = {};

      for (const q of list) {
        if (q.publicationStatus === 'published') publishedCount++;
        if (q.qualityStatus === 'AUTO_VALIDATED') autoValidatedCount++;
        if (q.qualityStatus === 'OFFICIAL_VERIFIED') officialVerifiedCount++;
        if (q.qualityStatus === 'NEEDS_REVIEW' || q.verificationStatus === 'pending_review') needsReviewCount++;
        if (q.qualityStatus === 'REJECTED' || q.verificationStatus === 'rejected') rejectedCount++;
        if (q.aiGenerated) aiGeneratedCount++;
        bySource[q.sourceType] = (bySource[q.sourceType] || 0) + 1;
        byType[q.questionType] = (byType[q.questionType] || 0) + 1;
        byDifficulty[q.difficulty] = (byDifficulty[q.difficulty] || 0) + 1;
      }

      return {
        totalQuestions: list.length,
        publishedCount,
        autoValidatedCount,
        officialVerifiedCount,
        needsReviewCount,
        rejectedCount,
        aiGeneratedCount,
        bySource,
        byType,
        byDifficulty,
      };
    };

    const batch = writeBatch(db);
    const now = serverTimestamp();

    const subMetrics = tally(questions);
    const subjectStatData = {
      statId: `stat_sub_${subjectId}`,
      scope: 'subject' as const,
      subjectId,
      academicSessionId,
      targetQuota: subject?.targetQuestionQuota ?? 1000,
      ...subMetrics,
      updatedAt: now,
    };
    batch.set(doc(db, 'questionBankStats', subjectStatData.statId), subjectStatData);

    const chapterStats: QuestionBankStat[] = [];
    for (const ch of chapters) {
      const chQs = questions.filter((q) => q.chapterId === ch.chapterId);
      const chMetrics = tally(chQs);
      const chStatData = {
        statId: `stat_ch_${ch.chapterId}`,
        scope: 'chapter' as const,
        subjectId,
        chapterId: ch.chapterId,
        academicSessionId,
        targetQuota: ch.targetQuestionQuota ?? 100,
        ...chMetrics,
        updatedAt: now,
      };
      batch.set(doc(db, 'questionBankStats', chStatData.statId), chStatData);
      chapterStats.push(chStatData as unknown as QuestionBankStat);
    }

    await batch.commit();
    return {
      subjectStat: subjectStatData as unknown as QuestionBankStat,
      chapterStats,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `questionBankStats/${subjectId}`);
  }
}

export async function getAdminOverviewData(): Promise<{
  users: UserAccount[];
  reports: QuestionReport[];
  logs: AdminLog[];
  jobs: AiGenerationJob[];
}> {
  try {
    const [uSnap, rSnap, lSnap, jSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'questionReports'), limit(100))),
      getDocs(query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(60))),
      getDocs(query(collection(db, 'aiGenerationJobs'), limit(50))),
    ]);
    return {
      users: uSnap.docs.map((d) => d.data() as UserAccount),
      reports: rSnap.docs.map((d) => d.data() as QuestionReport),
      logs: lSnap.docs.map((d) => d.data() as AdminLog),
      jobs: jSnap.docs.map((d) => d.data() as AiGenerationJob),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_overview');
  }
}

export async function grantOrRevokeAdminRole(
  actorUid: string,
  actorEmail: string,
  targetUser: UserAccount,
  makeAdmin: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.userId), {
      role: makeAdmin ? 'administrator' : 'student',
      updatedAt: serverTimestamp(),
    });
    if (makeAdmin) {
      batch.set(doc(db, 'admins', targetUser.userId), {
        userId: targetUser.userId,
        email: targetUser.email,
        grantedBy: actorUid,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', targetUser.userId));
    }
    await batch.commit();
    await logAdminAction(
      actorUid,
      actorEmail,
      makeAdmin ? 'grant_admin' : 'revoke_admin',
      'users',
      targetUser.userId,
      `${makeAdmin ? 'Granted' : 'Revoked'} administrator privileges for ${targetUser.email}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.userId}`);
  }
}

export async function updateAppConfigSettings(
  actorUid: string,
  actorEmail: string,
  config: Omit<AppConfig, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'appConfig', 'global'), {
      ...config,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(actorUid, actorEmail, 'update_app_config', 'appConfig', 'global', 'Updated platform & exam settings');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'appConfig/global');
  }
}

export async function resolveQuestionReport(
  actorUid: string,
  actorEmail: string,
  reportId: string,
  status: QuestionReport['status'],
  resolutionNotes: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'questionReports', reportId), {
      status,
      resolutionNotes: clampString(resolutionNotes, 1000),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(actorUid, actorEmail, 'resolve_report', 'questionReports', reportId, `Marked ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `questionReports/${reportId}`);
  }
}
