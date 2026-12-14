/**
 * Complete Offline Fail-Safe Engine for CBSE Class XII Prep (2026–27).
 *
 * Powers every non-AI study workflow (all 6 subjects, 55 chapters, 7,108 verified MCQs,
 * instant & timed live tests, full step-by-step explanations, score analytics, bookmarks,
 * mistake notebook, flashcards, and study planner) entirely inside the browser without
 * needing Firestore reads/writes.
 *
 * Activates automatically whenever Firestore hits daily quota limits or is unreachable,
 * or manually whenever a student chooses Offline Mode.
 */
import {
  DEFAULT_SESSION_ID,
  isLegacyBankQuestion,
  isOfficialVerifiedQuestion,
  LEGACY_BANK_COUNT,
  OFFICIAL_VERIFIED_COUNT,
  SEED_BANK_VERSION,
  SEED_CHAPTERS,
  SEED_FLASHCARDS,
  SEED_QUESTIONS,
  SEED_SUBJECTS,
  SEED_TEXTBOOKS,
  SEED_UNITS,
} from './seedData';
import {
  clampString,
  computeFastHash,
  extractTokenSignature,
  generateStableId,
  normalizeStemText,
  sanitizeId,
} from './validation';
import type {
  AcademicSession,
  AppConfig,
  Bookmark,
  Chapter,
  ChapterProgress,
  Difficulty,
  Flashcard,
  MistakeCategory,
  MistakeEntry,
  PublicationStatus,
  Question,
  QuestionBankStat,
  QuestionSolution,
  QuestionType,
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizMode,
  QuizResult,
  SourceType,
  StudentFlashcardProgress,
  StudentProfile,
  StudentSubjectProgress,
  StudyPlan,
  StudyTask,
  Subject,
  Textbook,
  Unit,
  UserAccount,
} from '../types/database';

export type OfflineModeReason = 'manual' | 'quota_or_network_fallback' | null;

export interface OfflineModeState {
  active: boolean;
  reason: OfflineModeReason;
  guestMode: boolean;
}

const OFFLINE_PREF_KEY = 'cbse_offline_mode_pref';

let modeState: OfflineModeState = (() => {
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(OFFLINE_PREF_KEY) === 'manual') {
      return { active: true, reason: 'manual', guestMode: false };
    }
  } catch {
    // Ignore storage read error
  }
  return { active: false, reason: null, guestMode: false };
})();

const listeners = new Set<(state: OfflineModeState) => void>();

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb({ ...modeState });
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function getOfflineModeState(): OfflineModeState {
  return { ...modeState };
}

export function isOfflineMode(): boolean {
  return modeState.active;
}

export function enableOfflineMode(
  reason: Exclude<OfflineModeReason, null> = 'manual',
  guestMode = false
): void {
  const nextGuest = guestMode || modeState.guestMode;
  if (modeState.active && modeState.reason === reason && modeState.guestMode === nextGuest) {
    return;
  }
  modeState = { active: true, reason, guestMode: nextGuest };
  if (reason === 'manual') {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(OFFLINE_PREF_KEY, 'manual');
      }
    } catch {
      // Ignore storage error
    }
  }
  notifyListeners();
}

export function disableOfflineMode(): void {
  modeState = { active: false, reason: null, guestMode: false };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(OFFLINE_PREF_KEY);
    }
  } catch {
    // Ignore storage error
  }
  notifyListeners();
}

export function subscribeOfflineMode(cb: (state: OfflineModeState) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// ==================== LEGACY BANK HIDE / UNHIDE & PER-QUESTION VISIBILITY ====================

const HIDE_LEGACY_PREF_KEY = 'cbse_hide_legacy_questions';
const HIDDEN_QIDS_KEY = 'cbse_hidden_question_ids';

// Default TRUE so previous/legacy generated questions are hidden immediately
// and students see ONLY verified NCERT, NCERT Exemplar & CBSE Board PYQ questions.
let hideLegacyState: boolean = (() => {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(HIDE_LEGACY_PREF_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    }
  } catch {
    // Ignore storage read error
  }
  return true;
})();

const individuallyHiddenQids = new Set<string>(
  (() => {
    try {
      if (typeof window !== 'undefined') {
        const raw = window.localStorage.getItem(HIDDEN_QIDS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
        }
      }
    } catch {
      // Ignore storage parse error
    }
    return [];
  })()
);

const legacyVisibilityListeners = new Set<(hidden: boolean) => void>();

function persistHiddenQids() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(HIDDEN_QIDS_KEY, JSON.stringify(Array.from(individuallyHiddenQids)));
    }
  } catch {
    // Ignore storage write error
  }
}

function notifyLegacyVisibilityListeners() {
  for (const cb of legacyVisibilityListeners) {
    try {
      cb(hideLegacyState);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function isLegacyQuestionsHidden(): boolean {
  return hideLegacyState;
}

export function setLegacyQuestionsHidden(hidden: boolean): void {
  hideLegacyState = hidden;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(HIDE_LEGACY_PREF_KEY, hidden ? 'true' : 'false');
    }
  } catch {
    // Ignore storage error
  }
  notifyLegacyVisibilityListeners();
}

export function subscribeLegacyVisibility(cb: (hidden: boolean) => void): () => void {
  legacyVisibilityListeners.add(cb);
  return () => {
    legacyVisibilityListeners.delete(cb);
  };
}

export function offlineIsQuestionHidden(questionId: string): boolean {
  return individuallyHiddenQids.has(questionId);
}

export function offlineSetQuestionHidden(questionId: string, hidden: boolean): void {
  if (hidden) {
    individuallyHiddenQids.add(questionId);
  } else {
    individuallyHiddenQids.delete(questionId);
  }
  persistHiddenQids();
  notifyLegacyVisibilityListeners();
}

export function isQuestionEffectivelyHidden(q: {
  questionId?: string;
  tags?: string[];
  aiGenerated?: boolean;
  sourceType?: string;
}): boolean {
  if (q.questionId && individuallyHiddenQids.has(q.questionId)) return true;
  if (hideLegacyState && isLegacyBankQuestion(q)) return true;
  return false;
}

export function offlineGetBankVisibilitySummary(): {
  officialCount: number;
  legacyCount: number;
  legacyHidden: boolean;
  individuallyHiddenCount: number;
  activeVisibleCount: number;
} {
  const all = buildOfflineBankCache().questions;
  let activeVisibleCount = 0;
  for (const q of all) {
    if (!isQuestionEffectivelyHidden(q)) activeVisibleCount++;
  }
  return {
    officialCount: OFFICIAL_VERIFIED_COUNT,
    legacyCount: LEGACY_BANK_COUNT,
    legacyHidden: hideLegacyState,
    individuallyHiddenCount: individuallyHiddenQids.size,
    activeVisibleCount,
  };
}

export function isCloudUnavailableError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const msg = raw.toLowerCase();
  return (
    msg.includes('resource-exhausted') ||
    msg.includes('quota') ||
    msg.includes('exceeded') ||
    msg.includes('unavailable') ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to get document') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('deadline-exceeded')
  );
}

// ==================== LAZY IN-MEMORY CURRICULUM & 7,108 QUESTION CACHE ====================

interface OfflineBankCache {
  appConfig: AppConfig;
  sessions: AcademicSession[];
  subjects: Subject[];
  units: Unit[];
  textbooks: Textbook[];
  chapters: Chapter[];
  questions: Question[];
  questionById: Map<string, Question>;
  solutionById: Map<string, QuestionSolution>;
  stats: QuestionBankStat[];
  flashcards: Flashcard[];
}

let bankCache: OfflineBankCache | null = null;

function buildOfflineBankCache(): OfflineBankCache {
  if (bankCache) return bankCache;

  const nowIso = new Date().toISOString();

  const appConfig: AppConfig = {
    appName: 'CBSE XII Prep (2026–27)',
    appVersion: SEED_BANK_VERSION,
    schemaVersion: 2,
    currentAcademicSessionId: DEFAULT_SESSION_ID,
    maintenanceMode: false,
    registrationEnabled: true,
    announcementBanner: `Offline Fail-Safe Mode active — ${OFFICIAL_VERIFIED_COUNT} source-verified NCERT, Exemplar & CBSE PYQ questions loaded locally (legacy bank hidden by default; AI tools paused while offline).`,
    supportedLanguages: ['en', 'ta'],
    defaultQuizSettings: {
      defaultDurationMinutes: 30,
      defaultQuestionCount: 20,
      allowImmediateFeedback: true,
    },
    examSecurityDefaults: {
      maxViolationsBeforeAutoSubmit: 5,
      enforceFullscreenPrompt: false,
      disableCopyPaste: false,
      randomizeQuestionOrder: true,
      randomizeOptionOrder: true,
    },
    aiSettings: {
      enabled: false,
      defaultModel: 'offline-local-bank',
      requireManualApprovalForOfficial: true,
      maxBatchSize: 10,
    },
    updatedAt: nowIso,
  };

  const sessions: AcademicSession[] = [
    {
      sessionId: DEFAULT_SESSION_ID,
      displayName: '2026–27 Academic Session (2027 Board Exam)',
      startDate: '2026-04-01',
      endDate: '2027-03-31',
      boardExamYear: 2027,
      curriculumVersion: 'CBSE-2026-27-Provisional',
      status: 'active',
      isDefault: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const subjects: Subject[] = SEED_SUBJECTS.map((s) => ({
    ...s,
    academicSessionId: DEFAULT_SESSION_ID,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  })).sort((a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99));

  const units: Unit[] = SEED_UNITS.map((u) => ({
    ...u,
    academicSessionId: DEFAULT_SESSION_ID,
    isActive: true,
  }));

  const textbooks: Textbook[] = SEED_TEXTBOOKS.map((t) => ({
    ...t,
    academicSessionId: DEFAULT_SESSION_ID,
    isOfficial: true,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const chapters: Chapter[] = SEED_CHAPTERS.map((c) => ({
    ...c,
    academicSessionId: DEFAULT_SESSION_ID,
    displayOrder: c.chapterNumber,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  })).sort((a, b) => a.displayOrder - b.displayOrder);

  const questions: Question[] = [];
  const questionById = new Map<string, Question>();
  const solutionById = new Map<string, QuestionSolution>();
  const subCounts = new Map<string, number>();
  const chCounts = new Map<string, number>();

  for (const item of SEED_QUESTIONS) {
    const stemHash = computeFastHash(normalizeStemText(item.questionText));
    const tokens = extractTokenSignature(item.questionText);
    const resolvedTags =
      Array.isArray(item.tags) && item.tags.length > 0
        ? item.tags
        : [item.textbookCategory === 'competency_textbook' ? 'outside_application' : 'book_inside'];

    const q: Question = {
      questionId: item.questionId,
      questionType: item.questionType,
      subjectId: item.subjectId,
      academicSessionId: DEFAULT_SESSION_ID,
      chapterId: item.chapterId,
      chapterName: item.chapterName,
      unitId: item.unitId,
      textbookId: item.textbookId,
      textbookTitle: item.textbookTitle,
      textbookCategory: item.textbookCategory,
      concept: item.concept,
      hint: item.hint,
      questionText: item.questionText,
      questionTextFormat: 'markdown_latex',
      answerOptions: item.answerOptions,
      codeSnippet: item.codeSnippet,
      expectedOutput: item.expectedOutput,
      formulasUsed: item.formulasOrReactions,
      sourceType: item.sourceType,
      sourceCategory: item.sourceCategory,
      sourceReference: item.sourceReference,
      sourceYear: item.sourceYear,
      difficulty: item.difficulty,
      marks: item.marks,
      estimatedTime: item.marks <= 1 ? 60 : item.marks * 90,
      cognitiveSkill: item.cognitiveSkill,
      tags: resolvedTags,
      verificationStatus: 'verified',
      qualityStatus: 'OFFICIAL_VERIFIED',
      stemHash,
      fingerprint: stemHash,
      tokenSignature: tokens,
      aiGenerated: false,
      publicationStatus: 'published',
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: 'offline_built_in',
      version: 1,
      isActive: true,
    };

    const sol: QuestionSolution = {
      questionId: item.questionId,
      correctAnswer: item.correctAnswer,
      acceptedAnswers: item.acceptedAnswers,
      explanation: item.explanation,
      whyCorrect: item.whyCorrect,
      distractorExplanations: item.distractorExplanations,
      solutionSteps: item.solutionSteps,
      formulasOrReactions: item.formulasOrReactions,
      markingScheme: item.markingScheme,
      keyPoints: item.keyPoints,
      revisionNote: item.revisionNote,
      updatedAt: nowIso,
      updatedBy: 'offline_built_in',
    };

    questions.push(q);
    questionById.set(q.questionId, q);
    solutionById.set(q.questionId, sol);
    subCounts.set(q.subjectId, (subCounts.get(q.subjectId) || 0) + 1);
    chCounts.set(q.chapterId, (chCounts.get(q.chapterId) || 0) + 1);
  }

  const stats: QuestionBankStat[] = [];
  for (const s of subjects) {
    const count = subCounts.get(s.subjectId) || 0;
    stats.push({
      statId: `stat_sub_${s.subjectId}`,
      scope: 'subject',
      subjectId: s.subjectId,
      academicSessionId: DEFAULT_SESSION_ID,
      targetQuota: s.targetQuestionQuota ?? 1000,
      totalQuestions: count,
      publishedCount: count,
      autoValidatedCount: count,
      officialVerifiedCount: count,
      needsReviewCount: 0,
      rejectedCount: 0,
      aiGeneratedCount: 0,
      duplicateBlockedCount: 0,
      updatedAt: nowIso,
    });
  }
  for (const c of chapters) {
    const count = chCounts.get(c.chapterId) || 0;
    stats.push({
      statId: `stat_ch_${c.chapterId}`,
      scope: 'chapter',
      subjectId: c.subjectId,
      chapterId: c.chapterId,
      academicSessionId: DEFAULT_SESSION_ID,
      targetQuota: c.targetQuestionQuota ?? 75,
      totalQuestions: count,
      publishedCount: count,
      autoValidatedCount: count,
      officialVerifiedCount: count,
      needsReviewCount: 0,
      rejectedCount: 0,
      aiGeneratedCount: 0,
      duplicateBlockedCount: 0,
      updatedAt: nowIso,
    });
  }

  const flashcards: Flashcard[] = SEED_FLASHCARDS.map((f) => ({
    flashcardId: f.flashcardId,
    subjectId: f.subjectId,
    chapterId: f.chapterId,
    front: f.front,
    back: f.back,
    explanation: f.explanation,
    sourceType: f.sourceType,
    difficulty: f.difficulty,
    verificationStatus: 'verified',
    createdBy: 'offline_built_in',
    createdAt: nowIso,
  }));

  bankCache = {
    appConfig,
    sessions,
    subjects,
    units,
    textbooks,
    chapters,
    questions,
    questionById,
    solutionById,
    stats,
    flashcards,
  };
  return bankCache;
}

// ==================== SESSION-SCOPED IN-MEMORY STUDENT STORE ====================
// Resets cleanly on page reload in Offline Mode as an intentional fail-safe.

interface OfflineUserSessionStore {
  quizzes: Map<string, Quiz>;
  attempts: Map<string, QuizAttempt>;
  answersByAttempt: Map<string, Record<string, QuizAttemptAnswer>>;
  results: QuizResult[];
  subjectProgress: Map<string, StudentSubjectProgress>;
  chapterProgress: Map<string, ChapterProgress>;
  mistakes: Map<string, MistakeEntry>;
  bookmarks: Map<string, Bookmark>;
  flashcardProgress: Map<string, StudentFlashcardProgress>;
  studyPlans: StudyPlan[];
  studyTasks: Map<string, StudyTask>;
}

const sessionStore: OfflineUserSessionStore = {
  quizzes: new Map(),
  attempts: new Map(),
  answersByAttempt: new Map(),
  results: [],
  subjectProgress: new Map(),
  chapterProgress: new Map(),
  mistakes: new Map(),
  bookmarks: new Map(),
  flashcardProgress: new Map(),
  studyPlans: [],
  studyTasks: new Map(),
};

// ==================== PUBLIC OFFLINE DATA API ====================

export function offlineGetDefaultUserAccount(uid = 'offline_student', displayName = 'Offline Student', email = 'offline@local.study'): UserAccount {
  const nowIso = new Date().toISOString();
  return {
    userId: uid,
    displayName,
    email,
    role: 'student',
    accountStatus: 'active',
    selectedAcademicSession: DEFAULT_SESSION_ID,
    selectedSubjectIds: SEED_SUBJECTS.map((s) => s.subjectId),
    examDate: '2027-02-15',
    dailyStudyGoal: 120,
    preferredStudyTime: 'evening',
    createdAt: nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
  };
}

export function offlineGetDefaultStudentProfile(uid = 'offline_student'): StudentProfile {
  const nowIso = new Date().toISOString();
  return {
    userId: uid,
    academicSessionId: DEFAULT_SESSION_ID,
    subjectIds: SEED_SUBJECTS.map((s) => s.subjectId),
    examinationGoals: {
      targetPercentage: 90,
      examDate: '2027-02-15',
    },
    studyPreferences: {
      preferredStudyTime: 'evening',
      dailyStudyGoalMinutes: 120,
    },
    completedOnboarding: true,
    streakDays: 1,
    lastStudyDate: nowIso.slice(0, 10),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function offlineGetAppConfig(): AppConfig {
  return buildOfflineBankCache().appConfig;
}

export function offlineGetAcademicSessions(): AcademicSession[] {
  return buildOfflineBankCache().sessions;
}

export function offlineGetSubjects(): Subject[] {
  return buildOfflineBankCache().subjects;
}

export function offlineGetUnits(subjectId: string): Unit[] {
  return buildOfflineBankCache().units.filter((u) => u.subjectId === subjectId);
}

export function offlineGetTextbooks(subjectId: string): Textbook[] {
  return buildOfflineBankCache().textbooks.filter((t) => t.subjectId === subjectId);
}

export function offlineGetChapters(subjectId?: string): Chapter[] {
  const all = buildOfflineBankCache().chapters;
  return subjectId ? all.filter((c) => c.subjectId === subjectId) : all;
}

export function offlineGetQuestionBankStats(subjectId?: string): QuestionBankStat[] {
  const cache = buildOfflineBankCache();
  const nowIso = new Date().toISOString();
  const subCounts = new Map<string, number>();
  const chCounts = new Map<string, number>();
  const subOfficialCounts = new Map<string, number>();
  const chOfficialCounts = new Map<string, number>();

  for (const q of cache.questions) {
    if (isQuestionEffectivelyHidden(q)) continue;
    subCounts.set(q.subjectId, (subCounts.get(q.subjectId) || 0) + 1);
    chCounts.set(q.chapterId, (chCounts.get(q.chapterId) || 0) + 1);
    if (isOfficialVerifiedQuestion(q)) {
      subOfficialCounts.set(q.subjectId, (subOfficialCounts.get(q.subjectId) || 0) + 1);
      chOfficialCounts.set(q.chapterId, (chOfficialCounts.get(q.chapterId) || 0) + 1);
    }
  }

  const out: QuestionBankStat[] = [];
  const targetSubjects = subjectId
    ? cache.subjects.filter((s) => s.subjectId === subjectId)
    : cache.subjects;
  const targetChapters = subjectId
    ? cache.chapters.filter((c) => c.subjectId === subjectId)
    : cache.chapters;

  for (const s of targetSubjects) {
    const count = subCounts.get(s.subjectId) || 0;
    const offCount = subOfficialCounts.get(s.subjectId) || 0;
    out.push({
      statId: `stat_sub_${s.subjectId}`,
      scope: 'subject',
      subjectId: s.subjectId,
      academicSessionId: DEFAULT_SESSION_ID,
      targetQuota: s.targetQuestionQuota ?? 1000,
      totalQuestions: count,
      publishedCount: count,
      autoValidatedCount: count,
      officialVerifiedCount: offCount,
      needsReviewCount: 0,
      rejectedCount: 0,
      aiGeneratedCount: 0,
      duplicateBlockedCount: 0,
      updatedAt: nowIso,
    });
  }
  for (const c of targetChapters) {
    const count = chCounts.get(c.chapterId) || 0;
    const offCount = chOfficialCounts.get(c.chapterId) || 0;
    out.push({
      statId: `stat_ch_${c.chapterId}`,
      scope: 'chapter',
      subjectId: c.subjectId,
      chapterId: c.chapterId,
      academicSessionId: DEFAULT_SESSION_ID,
      targetQuota: c.targetQuestionQuota ?? 75,
      totalQuestions: count,
      publishedCount: count,
      autoValidatedCount: count,
      officialVerifiedCount: offCount,
      needsReviewCount: 0,
      rejectedCount: 0,
      aiGeneratedCount: 0,
      duplicateBlockedCount: 0,
      updatedAt: nowIso,
    });
  }
  return out;
}

export interface OfflineQuestionFilters {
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

export function offlineQueryQuestions(filters: OfflineQuestionFilters): Question[] {
  let items: Question[] = buildOfflineBankCache().questions.map((q) => {
    const hidden = isQuestionEffectivelyHidden(q);
    return hidden && q.publicationStatus !== 'archived'
      ? { ...q, publicationStatus: 'archived' as PublicationStatus }
      : q;
  });

  if (!filters.includeUnpublished) {
    items = items.filter((q) => q.publicationStatus === 'published');
  } else if (filters.publicationStatus && filters.publicationStatus !== 'all') {
    items = items.filter((q) => q.publicationStatus === filters.publicationStatus);
  }

  if (filters.bankTier === 'official_verified') {
    items = items.filter((q) => isOfficialVerifiedQuestion(q));
  } else if (filters.bankTier === 'legacy_bank') {
    items = items.filter((q) => isLegacyBankQuestion(q));
  }

  if (filters.subjectId) {
    items = items.filter((q) => q.subjectId === filters.subjectId);
  }
  if (filters.chapterIds && filters.chapterIds.length > 0) {
    const chSet = new Set(filters.chapterIds);
    items = items.filter((q) => chSet.has(q.chapterId));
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

  const cap = Math.min(filters.pageSize ?? 2500, 3000);
  return items.slice(0, cap);
}

export function offlineGetQuestionsByIds(questionIds: string[]): Question[] {
  const map = buildOfflineBankCache().questionById;
  const out: Question[] = [];
  for (const id of questionIds) {
    const q = map.get(id);
    if (q) out.push(q);
  }
  return out;
}

export function offlineGetQuestionSolution(questionId: string): QuestionSolution | null {
  return buildOfflineBankCache().solutionById.get(questionId) ?? null;
}

export function offlineCreateQuizAndAttempt(input: {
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
}): { quiz: Quiz; attempt: QuizAttempt } {
  const quizId = generateStableId('oquiz');
  const attemptId = generateStableId('oatt');
  const nowIso = new Date().toISOString();

  const quiz: Quiz = {
    quizId,
    userId: input.userId,
    title: clampString(input.title, 200, 'CBSE Practice Quiz'),
    quizType: input.quizType,
    feedbackMode: input.feedbackMode,
    subjectId: input.subjectId,
    academicSessionId: input.academicSessionId || DEFAULT_SESSION_ID,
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
    createdAt: nowIso,
    status: 'active',
  };

  const attempt: QuizAttempt = {
    attemptId,
    quizId,
    userId: input.userId,
    quizType: input.quizType,
    feedbackMode: input.feedbackMode,
    questionIds: input.questionIds,
    answeredQuestionIds: [],
    startTime: nowIso,
    serverDeadline: new Date(input.serverDeadlineMs).toISOString(),
    questionStatus: {},
    markedForReview: [],
    maximumScore: Math.max(1, input.totalMarks),
    timeSpent: 0,
    suspiciousActivitySummary: {
      violationCount: 0,
      tabSwitches: 0,
      focusLosses: 0,
      fullscreenExits: 0,
      copyAttempts: 0,
    },
    submissionStatus: 'in_progress',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  sessionStore.quizzes.set(quizId, quiz);
  sessionStore.attempts.set(attemptId, attempt);
  sessionStore.answersByAttempt.set(attemptId, {});
  return { quiz, attempt };
}

export function offlineGetQuizAndAttempt(attemptId: string): {
  attempt: QuizAttempt;
  quiz: Quiz;
  answers: Record<string, QuizAttemptAnswer>;
} | null {
  const attempt = sessionStore.attempts.get(attemptId);
  if (!attempt) return null;
  const quiz = sessionStore.quizzes.get(attempt.quizId);
  if (!quiz) return null;
  const answers = sessionStore.answersByAttempt.get(attemptId) || {};
  return { attempt, quiz, answers: { ...answers } };
}

export function offlineAutosaveAttemptAnswer(
  attemptId: string,
  userId: string,
  questionId: string,
  selectedAnswer: string,
  selectedOptions: string[],
  markedForReview: boolean,
  answeredQuestionIds: string[],
  markedList: string[],
  timeSpentSeconds: number
): void {
  const nowIso = new Date().toISOString();
  const ansMap = sessionStore.answersByAttempt.get(attemptId) || {};
  ansMap[questionId] = {
    questionId,
    userId,
    selectedAnswer: clampString(selectedAnswer, 6000),
    selectedOptions,
    markedForReview,
    timeSpentSeconds,
    updatedAt: nowIso,
  };
  sessionStore.answersByAttempt.set(attemptId, ansMap);

  const attempt = sessionStore.attempts.get(attemptId);
  if (attempt) {
    sessionStore.attempts.set(attemptId, {
      ...attempt,
      answeredQuestionIds,
      markedForReview: markedList,
      timeSpent: Math.max(0, Math.round(timeSpentSeconds)),
      updatedAt: nowIso,
    });
  }
}

export function offlineSubmitQuizAttemptAndRecordAnalytics(payload: {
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
}): QuizResult {
  const { attempt, quiz } = payload;
  const nowIso = new Date().toISOString();
  const resultId = generateStableId('ores');
  const clampedMax = Math.max(1, payload.maximumScore);
  const clampedScore = Math.max(0, Math.min(clampedMax, Number(payload.score.toFixed(2))));
  const clampedAccuracy = Math.max(0, Math.min(100, Number(payload.accuracy.toFixed(1))));
  const clampedPercentage = Math.max(
    0,
    Math.min(100, Number(((clampedScore / clampedMax) * 100).toFixed(1)))
  );

  sessionStore.attempts.set(attempt.attemptId, {
    ...attempt,
    answeredQuestionIds: payload.answeredQuestionIds,
    markedForReview: payload.markedForReview,
    endTime: nowIso,
    score: clampedScore,
    maximumScore: clampedMax,
    accuracy: clampedAccuracy,
    timeSpent: Math.max(0, Math.round(payload.timeSpent)),
    suspiciousActivitySummary: payload.suspiciousActivitySummary,
    submissionStatus: payload.submissionStatus,
    updatedAt: nowIso,
  });

  sessionStore.quizzes.set(quiz.quizId, { ...quiz, status: 'completed' });

  const result: QuizResult = {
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
    completedAt: nowIso,
  };
  sessionStore.results = [result, ...sessionStore.results];

  // Update subject progress
  const subjProgId = sanitizeId(`${attempt.userId}_${quiz.subjectId}`, 'sp', 120);
  const prev = sessionStore.subjectProgress.get(subjProgId);
  const newTotalQ = (prev?.totalQuestionsAttempted ?? 0) + payload.correctCount + payload.incorrectCount;
  const newCorrect = (prev?.correctAnswers ?? 0) + payload.correctCount;
  const newIncorrect = (prev?.incorrectAnswers ?? 0) + payload.incorrectCount;
  const newQuizzes = (prev?.totalQuizzes ?? 0) + 1;
  const newAcc = newTotalQ > 0 ? Number(((newCorrect / newTotalQ) * 100).toFixed(1)) : clampedAccuracy;

  sessionStore.subjectProgress.set(subjProgId, {
    progressId: subjProgId,
    userId: attempt.userId,
    subjectId: quiz.subjectId,
    academicSessionId: quiz.academicSessionId || DEFAULT_SESSION_ID,
    totalQuizzes: newQuizzes,
    totalQuestionsAttempted: newTotalQ,
    correctAnswers: newCorrect,
    incorrectAnswers: newIncorrect,
    accuracy: newAcc,
    averageScore: clampedPercentage,
    lastPractisedAt: nowIso,
  });

  // Update chapter progress
  for (const cb of payload.chapterBreakdown) {
    if (!cb.chapterId) continue;
    const chProgId = sanitizeId(`${attempt.userId}_${cb.chapterId}`, 'cp', 120);
    const prevCh = sessionStore.chapterProgress.get(chProgId);
    const attemptsCount = (prevCh?.questionsAttempted ?? 0) + cb.total;
    const blendedAcc = prevCh ? Number(((prevCh.accuracy + cb.accuracy) / 2).toFixed(1)) : cb.accuracy;
    const status: ChapterProgress['status'] =
      blendedAcc >= 80 && attemptsCount >= 5
        ? 'mastered'
        : blendedAcc < 60
        ? 'needs_revision'
        : 'in_progress';

    sessionStore.chapterProgress.set(chProgId, {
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
      lastPractisedAt: nowIso,
    });
  }

  // Log mistakes
  const nextReview = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  for (const m of payload.mistakesToLog.slice(0, 25)) {
    const mistakeId = sanitizeId(`ms_${attempt.userId}_${m.questionId}`, 'ms', 120);
    if (!sessionStore.mistakes.has(mistakeId)) {
      sessionStore.mistakes.set(mistakeId, {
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
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return result;
}

export function offlineGetStudentDashboardData(): {
  results: QuizResult[];
  attempts: QuizAttempt[];
  subjectProgress: StudentSubjectProgress[];
  chapterProgress: ChapterProgress[];
  mistakes: MistakeEntry[];
  bookmarks: Bookmark[];
  tasks: StudyTask[];
} {
  return {
    results: [...sessionStore.results],
    attempts: Array.from(sessionStore.attempts.values()),
    subjectProgress: Array.from(sessionStore.subjectProgress.values()),
    chapterProgress: Array.from(sessionStore.chapterProgress.values()),
    mistakes: Array.from(sessionStore.mistakes.values()),
    bookmarks: Array.from(sessionStore.bookmarks.values()),
    tasks: Array.from(sessionStore.studyTasks.values()).sort((a, b) =>
      a.scheduledDate.localeCompare(b.scheduledDate)
    ),
  };
}

export function offlineToggleBookmark(
  userId: string,
  questionId: string,
  subjectId: string,
  chapterId: string,
  notes = ''
): boolean {
  const bookmarkId = sanitizeId(`${userId}_${questionId}`, 'bm', 120);
  if (sessionStore.bookmarks.has(bookmarkId)) {
    sessionStore.bookmarks.delete(bookmarkId);
    return false;
  }
  sessionStore.bookmarks.set(bookmarkId, {
    bookmarkId,
    userId,
    questionId,
    subjectId,
    chapterId,
    notes: clampString(notes, 1500),
    createdAt: new Date().toISOString(),
  });
  return true;
}

export function offlineUpdateMistakeEntry(
  mistakeId: string,
  updates: {
    mistakeCategory?: MistakeCategory;
    notes?: string;
    revisionStatus?: 'pending' | 'reviewed' | 'resolved';
    nextRevisionDate?: string;
  }
): void {
  const existing = sessionStore.mistakes.get(mistakeId);
  if (!existing) return;
  sessionStore.mistakes.set(mistakeId, {
    ...existing,
    ...updates,
    notes: updates.notes !== undefined ? clampString(updates.notes, 1500) : existing.notes,
    updatedAt: new Date().toISOString(),
  });
}

export function offlineGetFlashcardsAndProgress(
  subjectId?: string
): { flashcards: Flashcard[]; progress: Record<string, StudentFlashcardProgress> } {
  const all = buildOfflineBankCache().flashcards;
  const flashcards = subjectId ? all.filter((f) => f.subjectId === subjectId) : all;
  const progress: Record<string, StudentFlashcardProgress> = {};
  for (const p of sessionStore.flashcardProgress.values()) {
    progress[p.flashcardId] = p;
  }
  return { flashcards, progress };
}

export function offlineRecordFlashcardReview(
  userId: string,
  flashcardId: string,
  confidenceLevel: number,
  currentRepetitionCount: number
): StudentFlashcardProgress {
  const progressId = sanitizeId(`${userId}_${flashcardId}`, 'fcp', 120);
  const clampedConfidence = Math.max(1, Math.min(5, Math.round(confidenceLevel)));
  const intervalDays =
    clampedConfidence <= 2 ? 1 : clampedConfidence === 3 ? 3 : clampedConfidence === 4 ? 7 : 14;
  const nextReviewDate = new Date(Date.now() + intervalDays * 86400000).toISOString().slice(0, 10);
  const record: StudentFlashcardProgress = {
    progressId,
    userId,
    flashcardId,
    confidenceLevel: clampedConfidence,
    nextReviewDate,
    repetitionCount: currentRepetitionCount + 1,
    lastReviewedAt: new Date().toISOString(),
  };
  sessionStore.flashcardProgress.set(progressId, record);
  return record;
}

export function offlineGetActiveStudyPlan(): {
  plan: StudyPlan | null;
  tasks: StudyTask[];
} {
  const active =
    sessionStore.studyPlans.find((p) => p.status === 'active') || sessionStore.studyPlans[0] || null;
  const tasks = Array.from(sessionStore.studyTasks.values())
    .filter((t) => (!active ? true : t.planId === active.planId))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  return { plan: active, tasks };
}

export function offlineCreateStudyPlanWithTasks(
  userId: string,
  academicSessionId: string,
  examinationDate: string,
  dailyStudyTarget: number,
  selectedSubjects: string[],
  tasksInput: Omit<StudyTask, 'taskId' | 'userId' | 'planId'>[]
): { plan: StudyPlan; tasks: StudyTask[] } {
  const planId = generateStableId('oplan');
  const nowIso = new Date().toISOString();
  const plan: StudyPlan = {
    planId,
    userId,
    academicSessionId: academicSessionId || DEFAULT_SESSION_ID,
    examinationDate,
    dailyStudyTarget: Math.max(15, Math.min(720, Math.round(dailyStudyTarget))),
    selectedSubjects: selectedSubjects.slice(0, 12),
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  sessionStore.studyPlans = [
    plan,
    ...sessionStore.studyPlans.map((p) => ({ ...p, status: 'archived' as const })),
  ];

  const createdTasks: StudyTask[] = [];
  for (const t of tasksInput.slice(0, 42)) {
    const taskId = generateStableId('otask');
    const taskObj: StudyTask = {
      ...t,
      taskId,
      userId,
      planId,
      taskName: clampString(t.taskName, 200, 'Study Session'),
      estimatedDuration: Math.max(10, Math.min(600, Math.round(t.estimatedDuration))),
    };
    sessionStore.studyTasks.set(taskId, taskObj);
    createdTasks.push(taskObj);
  }
  return { plan, tasks: createdTasks };
}

export function offlineUpdateStudyTaskStatus(
  taskId: string,
  completionStatus: StudyTask['completionStatus']
): void {
  const existing = sessionStore.studyTasks.get(taskId);
  if (!existing) return;
  sessionStore.studyTasks.set(taskId, {
    ...existing,
    completionStatus,
    ...(completionStatus === 'completed' ? { completedAt: new Date().toISOString() } : {}),
  });
}

export function offlineDeleteStudyTask(taskId: string): void {
  sessionStore.studyTasks.delete(taskId);
}
