import type { Timestamp } from 'firebase/firestore';

export type FirestoreTimestamp = Timestamp | string | Date;

export type QuestionType =
  | 'single_choice_mcq'
  | 'multiple_select_mcq'
  | 'assertion_reason'
  | 'true_false'
  | 'fill_blanks'
  | 'match_following'
  | 'numerical'
  | 'short_answer'
  | 'long_answer'
  | 'case_study'
  | 'passage_based'
  | 'diagram_based'
  | 'coding'
  | 'output_prediction'
  | 'mathematical_proof';

export type SourceType =
  | 'cbse_pyq'
  | 'cbse_sample_paper'
  | 'ncert_textbook'
  | 'ncert_exercise'
  | 'cbse_question_bank'
  | 'teacher_added'
  | 'ai_generated'
  | 'predicted_board'
  | 'verified_resource';

export type SourceCategory =
  | 'OFFICIAL_PYQ'
  | 'OFFICIAL_SAMPLE_PAPER'
  | 'NCERT_TEXTBOOK'
  | 'NCERT_EXERCISE'
  | 'CBSE_QUESTION_BANK'
  | 'AI_GENERATED'
  | 'TEACHER_ADDED';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type VerificationStatus = 'verified' | 'pending_review' | 'flagged' | 'rejected';

export type QualityStatus =
  | 'AI_GENERATED'
  | 'AUTO_VALIDATED'
  | 'NEEDS_REVIEW'
  | 'REJECTED'
  | 'OFFICIAL_VERIFIED';

export type PublicationStatus = 'published' | 'draft' | 'pending_review' | 'archived';

export type CognitiveSkill =
  | 'remembering'
  | 'understanding'
  | 'applying'
  | 'analysing'
  | 'evaluating'
  | 'creating';

export type TextbookCategory =
  | 'textbook_concept'
  | 'chapter_wise'
  | 'exercise'
  | 'in_text'
  | 'important_concept'
  | 'worked_example'
  | 'diagram_table'
  | 'definition_formula_reaction'
  | 'multi_concept'
  | 'competency_textbook';

export type QuizMode =
  | 'quick_quiz'
  | 'topic_practice'
  | 'chapter_practice'
  | 'chapter_quiz'
  | 'full_chapter_test'
  | 'unit_test'
  | 'subject_test'
  | 'long_quiz'
  | 'important_questions'
  | 'pyq_mode'
  | 'ncert_mode'
  | 'sample_paper_mode'
  | 'full_board_mock'
  | 'mixed_revision_quiz'
  | 'predicted_mode';

export interface AppConfig {
  appName: string;
  appVersion: string;
  schemaVersion: number;
  currentAcademicSessionId: string;
  maintenanceMode: boolean;
  registrationEnabled?: boolean;
  announcementBanner?: string;
  supportedLanguages?: string[];
  defaultQuizSettings?: {
    defaultDurationMinutes: number;
    defaultQuestionCount: number;
    allowImmediateFeedback: boolean;
  };
  examSecurityDefaults?: {
    maxViolationsBeforeAutoSubmit: number;
    enforceFullscreenPrompt: boolean;
    disableCopyPaste: boolean;
    randomizeQuestionOrder: boolean;
    randomizeOptionOrder: boolean;
  };
  aiSettings?: {
    enabled: boolean;
    defaultModel: string;
    requireManualApprovalForOfficial: boolean;
    maxBatchSize: number;
  };
  updatedAt: FirestoreTimestamp;
}

export interface AcademicSession {
  sessionId: string;
  displayName: string;
  startDate?: string;
  endDate?: string;
  boardExamYear: number;
  curriculumVersion?: string;
  status: 'active' | 'archived' | 'upcoming';
  isDefault: boolean;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface Subject {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectType: 'core' | 'language' | 'elective';
  language?: string;
  academicSessionId: string;
  description?: string;
  syllabusReference?: string;
  syllabusStatus?: 'verified' | 'pending_verification' | 'draft';
  assessmentStructure?: string;
  prescribedTextbooks?: string[];
  questionPaperPattern?: string;
  deletedPortions?: string[];
  officialSyllabusUrl?: string;
  targetQuestionQuota?: number;
  totalMarks: number;
  theoryMarks: number;
  practicalMarks: number;
  examinationDuration: number;
  negativeMarkingRules?: string;
  displayOrder?: number;
  isActive: boolean;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface Unit {
  unitId: string;
  subjectId: string;
  academicSessionId: string;
  unitName: string;
  description?: string;
  marksWeightage?: number;
  deletedPortions?: string[];
  displayOrder: number;
  isActive: boolean;
}

export interface Textbook {
  textbookId: string;
  subjectId: string;
  academicSessionId: string;
  title: string;
  publisher: string;
  edition: string;
  partNumber?: number;
  unitIds?: string[];
  chapterIds?: string[];
  isOfficial: boolean;
  displayOrder: number;
  isActive: boolean;
  createdAt?: FirestoreTimestamp;
  updatedAt?: FirestoreTimestamp;
}

export interface SharedMaterial {
  materialId: string;
  subjectId: string;
  chapterId?: string;
  academicSessionId: string;
  materialType: 'passage' | 'extract' | 'case_study' | 'table' | 'diagram_note';
  title: string;
  content: string;
  tableRows?: string[][];
  sourceReference?: string;
  isPublished: boolean;
  createdAt?: FirestoreTimestamp;
  updatedAt?: FirestoreTimestamp;
}

export interface Chapter {
  chapterId: string;
  subjectId: string;
  academicSessionId: string;
  unitId?: string;
  textbookId?: string;
  textbookTitle?: string;
  chapterNumber: number;
  chapterName: string;
  description?: string;
  syllabusStatus: 'included' | 'deleted' | 'partial' | 'pending_verification';
  totalTopics?: number;
  displayOrder: number;
  estimatedStudyTime?: number;
  learningObjectives?: string[];
  subtopics?: string[];
  deletedPortions?: string[];
  weightageMarks?: number;
  complexityScore?: number;
  examRelevanceScore?: number;
  targetQuestionQuota?: number;
  isActive: boolean;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface Topic {
  topicId: string;
  subjectId: string;
  chapterId: string;
  academicSessionId?: string;
  topicName: string;
  description?: string;
  subtopics?: string[];
  deletedPortions?: string[];
  learningObjectives?: string[];
  difficulty?: 'foundation' | 'standard' | 'advanced';
  displayOrder: number;
  syllabusStatus: 'included' | 'deleted' | 'optional' | 'excluded' | 'pendingVerification';
  isActive: boolean;
}

export interface SyllabusVersion {
  versionId: string;
  academicSessionId: string;
  subjectId: string;
  versionName: string;
  officialSource?: string;
  sourceUrl?: string;
  publicationDate?: string;
  effectiveDate?: string;
  verifiedStatus: 'verified' | 'pending_verification' | 'archived';
  uploadedBy: string;
  createdAt: FirestoreTimestamp;
}

export interface SyllabusPortion {
  portionId: string;
  syllabusVersionId: string;
  subjectId: string;
  chapterId: string;
  topicId?: string;
  status: 'included' | 'deleted' | 'optional' | 'excluded' | 'pendingVerification';
  officialReference?: string;
  notes?: string;
  effectiveDate?: string;
}

export interface AnswerOption {
  id: string;
  label: string;
  text: string;
}

export interface MatchPair {
  left: string;
  right: string;
}

export interface QuestionValidationReport {
  passed: boolean;
  score: number;
  issues: string[];
  checkedAt: string;
}

export interface Question {
  questionId: string;
  questionType: QuestionType;
  subjectId: string;
  academicSessionId: string;
  chapterId: string;
  chapterName?: string;
  topicIds?: string[];
  topicNames?: string[];
  unitId?: string;
  textbookId?: string;
  textbookTitle?: string;
  textbookEdition?: string;
  textbookCategory?: TextbookCategory;
  textbookInspired?: boolean;
  subtopic?: string;
  concept?: string;
  hint?: string;
  materialId?: string;
  relatedQuestionIds?: string[];
  statementItems?: string[];
  matchPairs?: MatchPair[];
  questionText: string;
  questionTextFormat?: 'plain' | 'markdown_latex';
  questionImages?: string[];
  diagrams?: string[];
  tables?: string[][];
  mathematicalExpressions?: string[];
  chemicalEquations?: string[];
  codeSnippet?: string;
  expectedOutput?: string;
  formulasUsed?: string[];
  alternativeMethods?: string[];
  commonMistakes?: string[];
  answerOptions?: AnswerOption[];
  sourceType: SourceType;
  sourceCategory?: SourceCategory;
  sourceYear?: number;
  sourcePaperId?: string;
  questionNumber?: string;
  difficulty: Difficulty;
  marks: number;
  estimatedTime?: number;
  cognitiveSkill?: CognitiveSkill;
  competencyType?: string;
  tags?: string[];
  verificationStatus: VerificationStatus;
  qualityStatus?: QualityStatus;
  verifiedBy?: string;
  verifiedAt?: FirestoreTimestamp;
  sourceDocument?: string;
  sourcePage?: number;
  sourceReference?: string;
  stemHash?: string;
  fingerprint?: string;
  tokenSignature?: string[];
  variantGroupId?: string;
  variantOfQuestionId?: string;
  aiGenerated: boolean;
  aiConfidence?: number;
  publicationStatus: PublicationStatus;
  validationReport?: QuestionValidationReport;
  generationJobId?: string;
  generationBatchId?: string;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
  createdBy: string;
  version?: number;
  isActive: boolean;
}

export interface QuestionSolution {
  questionId: string;
  correctAnswer: string;
  acceptedAnswers?: string[];
  explanation: string;
  whyCorrect?: string;
  distractorExplanations?: Record<string, string>;
  revisionNote?: string;
  formulasOrReactions?: string[];
  conceptSummary?: string;
  solutionSteps?: string[];
  markingScheme?: string;
  keyPoints?: string[];
  answerImages?: string[];
  updatedAt: FirestoreTimestamp;
  updatedBy?: string;
}

export interface QuestionSource {
  sourceId: string;
  sourceType: string;
  sourceName: string;
  sourceYear?: number;
  sourceUrl?: string;
  documentId?: string;
  publicationDate?: string;
  officialStatus: 'official' | 'community' | 'ai_assisted';
  copyrightInformation?: string;
  verificationStatus: 'verified' | 'pending_review';
}

export interface QuestionCollection {
  collectionId: string;
  title: string;
  description?: string;
  collectionType:
    | 'important'
    | 'chapter_wise'
    | 'revision'
    | 'competency'
    | 'predicted'
    | 'custom_exam'
    | 'textbook_practice';
  subjectId: string;
  academicSessionId: string;
  questionIds: string[];
  isPublished: boolean;
  createdBy?: string;
  createdAt: FirestoreTimestamp;
}

export interface QuestionReport {
  reportId: string;
  questionId: string;
  reportedBy: string;
  issueType:
    | 'incorrect_answer'
    | 'incorrect_explanation'
    | 'duplicate'
    | 'wrong_syllabus'
    | 'missing_diagram'
    | 'source_attribution';
  description: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolutionNotes?: string;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface Resource {
  resourceId: string;
  title: string;
  description?: string;
  resourceType: 'pdf' | 'image' | 'document' | 'syllabus' | 'marking_scheme' | 'ncert_reference';
  subjectId: string;
  chapterId?: string;
  academicSessionId: string;
  storagePath?: string;
  sourceUrl?: string;
  uploadedBy: string;
  verificationStatus: 'verified' | 'pending_review';
  createdAt: FirestoreTimestamp;
}

export interface PaperSectionSpec {
  sectionName: string;
  instructions: string;
  questionIds: string[];
  marksPerQuestion: number;
}

export interface Paper {
  paperId: string;
  title: string;
  subjectId: string;
  academicSessionId: string;
  paperType: 'cbse_pyq' | 'cbse_sample_paper' | 'predicted_mock' | 'practice_paper';
  examinationYear?: number;
  totalMarks: number;
  duration: number;
  questionIds: string[];
  sections?: PaperSectionSpec[];
  instructions?: string;
  markingSchemeResourceId?: string;
  sourceId?: string;
  verificationStatus: 'verified' | 'pending_review' | 'draft';
  isPublished: boolean;
  createdAt: FirestoreTimestamp;
}

export interface UserAccount {
  userId: string;
  displayName: string;
  email: string;
  profileImage?: string;
  role: 'student' | 'administrator';
  accountStatus: 'active' | 'suspended' | 'pending';
  selectedAcademicSession: string;
  selectedSubjectIds: string[];
  schoolName?: string;
  examDate?: string;
  dailyStudyGoal: number;
  preferredStudyTime?: 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible';
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
  lastLoginAt?: FirestoreTimestamp;
}

export interface AdminMember {
  userId: string;
  email: string;
  grantedBy: string;
  createdAt: FirestoreTimestamp;
}

export interface StudentProfile {
  userId: string;
  academicSessionId: string;
  subjectIds: string[];
  examinationGoals?: {
    targetPercentage: number;
    examDate: string;
  };
  studyPreferences?: {
    preferredStudyTime: string;
    dailyStudyGoalMinutes: number;
  };
  completedOnboarding: boolean;
  streakDays?: number;
  lastStudyDate?: string;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface StudentSubjectProgress {
  progressId: string;
  userId: string;
  subjectId: string;
  academicSessionId: string;
  totalQuizzes: number;
  totalQuestionsAttempted: number;
  correctAnswers: number;
  incorrectAnswers: number;
  accuracy: number;
  averageScore?: number;
  completedChapters?: number;
  weakTopics?: string[];
  lastPractisedAt?: FirestoreTimestamp;
}

export interface ChapterProgress {
  progressId: string;
  userId: string;
  subjectId: string;
  chapterId: string;
  completionPercentage: number;
  masteryScore: number;
  questionsAttempted: number;
  accuracy: number;
  revisionCount?: number;
  status: 'not_started' | 'in_progress' | 'needs_revision' | 'mastered';
  lastPractisedAt?: FirestoreTimestamp;
}

export interface Bookmark {
  bookmarkId: string;
  userId: string;
  questionId: string;
  subjectId: string;
  chapterId: string;
  notes?: string;
  createdAt: FirestoreTimestamp;
}

export type MistakeCategory =
  | 'conceptual_gap'
  | 'calculation_error'
  | 'misread_question'
  | 'formula_forgot'
  | 'time_pressure';

export interface MistakeEntry {
  mistakeId: string;
  userId: string;
  questionId: string;
  subjectId: string;
  chapterId: string;
  selectedAnswer?: string;
  correctAnswer?: string;
  mistakeCategory: MistakeCategory;
  notes?: string;
  revisionStatus: 'pending' | 'reviewed' | 'resolved';
  nextRevisionDate?: string;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface Flashcard {
  flashcardId: string;
  subjectId: string;
  chapterId: string;
  topicId?: string;
  front: string;
  back: string;
  explanation?: string;
  sourceType: 'curated' | 'ncert' | 'ai_generated';
  difficulty: Difficulty;
  verificationStatus: 'verified' | 'pending_review';
  createdBy?: string;
  createdAt: FirestoreTimestamp;
}

export interface StudentFlashcardProgress {
  progressId: string;
  userId: string;
  flashcardId: string;
  confidenceLevel: number;
  nextReviewDate: string;
  repetitionCount: number;
  lastReviewedAt: FirestoreTimestamp;
}

export interface QuizTemplate {
  templateId: string;
  templateName: string;
  quizType: QuizMode;
  subjectId: string;
  academicSessionId: string;
  chapterIds?: string[];
  questionTypes?: QuestionType[];
  questionSources?: SourceType[];
  difficultyDistribution?: Record<Difficulty, number>;
  defaultQuestionCount: number;
  defaultDuration: number;
  markingConfiguration?: {
    negativeMarking: boolean;
    negativePenaltyFraction: number;
  };
  isActive: boolean;
}

export interface CustomQuizQuestionItem {
  question: Question;
  solution?: QuestionSolution;
}

export interface Quiz {
  quizId: string;
  userId: string;
  title: string;
  quizType: QuizMode;
  feedbackMode?: 'immediate' | 'end_of_quiz';
  subjectId: string;
  academicSessionId?: string;
  unitId?: string;
  textbookId?: string;
  textbookCategory?: string;
  paperId?: string;
  sealedSolutionsToken?: string;
  chapterIds?: string[];
  topicIds?: string[];
  questionIds: string[];
  customQuestions?: Question[];
  questionCount: number;
  duration: number;
  totalMarks: number;
  markingConfiguration?: {
    negativeMarking: boolean;
    negativePenaltyFraction: number;
  };
  randomisationSettings?: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
  };
  createdAt: FirestoreTimestamp;
  expiresAt?: FirestoreTimestamp;
  status: 'ready' | 'active' | 'completed' | 'expired';
}

export interface QuizAttempt {
  attemptId: string;
  quizId: string;
  userId: string;
  quizType: QuizMode;
  feedbackMode?: 'immediate' | 'end_of_quiz';
  questionIds: string[];
  answeredQuestionIds?: string[];
  startTime: FirestoreTimestamp;
  endTime?: FirestoreTimestamp;
  serverDeadline: FirestoreTimestamp;
  questionStatus?: Record<string, 'not_visited' | 'answered' | 'marked' | 'skipped'>;
  markedForReview?: string[];
  score?: number;
  maximumScore?: number;
  accuracy?: number;
  timeSpent?: number;
  suspiciousActivitySummary?: {
    violationCount: number;
    tabSwitches: number;
    focusLosses: number;
    fullscreenExits: number;
    copyAttempts: number;
    sessionReceipt?: string;
  };
  submissionStatus: 'in_progress' | 'submitted' | 'auto_submitted';
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface QuizAttemptAnswer {
  questionId: string;
  userId: string;
  selectedAnswer?: string;
  selectedOptions?: string[];
  markedForReview?: boolean;
  timeSpentSeconds?: number;
  updatedAt: FirestoreTimestamp;
}

export interface ChapterBreakdownItem {
  chapterId: string;
  chapterName: string;
  total: number;
  correct: number;
  accuracy: number;
}

export interface QuizResult {
  resultId: string;
  attemptId: string;
  userId: string;
  subjectId: string;
  chapterBreakdown?: ChapterBreakdownItem[];
  topicBreakdown?: { topicName: string; total: number; correct: number; accuracy: number }[];
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  score: number;
  maximumScore: number;
  percentage: number;
  timeSpent: number;
  improvementSuggestions?: string[];
  completedAt: FirestoreTimestamp;
}

export interface ExaminationSession {
  examinationId: string;
  userId: string;
  paperId?: string;
  attemptId: string;
  startTime: FirestoreTimestamp;
  serverDeadline: FirestoreTimestamp;
  endTime?: FirestoreTimestamp;
  examinationStatus: 'active' | 'completed' | 'terminated';
  violationCount: number;
  submissionStatus: 'in_progress' | 'submitted' | 'auto_submitted';
}

export interface ExaminationActivity {
  activityId: string;
  examinationId: string;
  userId: string;
  activityType:
    | 'tab_switch'
    | 'focus_loss'
    | 'fullscreen_exit'
    | 'copy_attempt'
    | 'paste_attempt'
    | 'shortcut_attempt'
    | 'exam_started'
    | 'exam_submitted';
  timestamp: FirestoreTimestamp;
  metadata?: Record<string, unknown>;
  severity: 'info' | 'warning' | 'high';
}

export interface AnswerEvaluation {
  evaluationId: string;
  userId: string;
  attemptId: string;
  questionId: string;
  submittedAnswer: string;
  awardedMarks: number;
  maximumMarks: number;
  feedback: string;
  missingPoints?: string[];
  suggestedAnswer?: string;
  evaluationStatus: 'ai_estimated' | 'admin_verified' | 'pending';
  createdAt: FirestoreTimestamp;
}

export interface StudyPlan {
  planId: string;
  userId: string;
  academicSessionId: string;
  examinationDate: string;
  dailyStudyTarget: number;
  selectedSubjects: string[];
  generatedSchedule?: {
    date: string;
    focus: string;
    durationMinutes: number;
  }[];
  status: 'active' | 'archived';
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface StudyTask {
  taskId: string;
  userId: string;
  planId: string;
  subjectId: string;
  chapterId?: string;
  taskType: 'concept_study' | 'ncert_practice' | 'pyq_drill' | 'revision' | 'mock_exam';
  taskName: string;
  scheduledDate: string;
  estimatedDuration: number;
  completionStatus: 'pending' | 'in_progress' | 'completed' | 'skipped';
  completedAt?: FirestoreTimestamp;
}

export interface StudySession {
  sessionId: string;
  userId: string;
  subjectId: string;
  chapterId?: string;
  activityType: string;
  durationMinutes: number;
  recordedAt: FirestoreTimestamp;
}

export interface Achievement {
  achievementId: string;
  title: string;
  description: string;
  criteriaType: string;
  targetValue: number;
}

export interface StudentAchievement {
  recordId: string;
  userId: string;
  achievementId: string;
  progressValue: number;
  unlocked: boolean;
  unlockedAt?: FirestoreTimestamp;
}

export interface Notification {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  notificationType: 'revision_reminder' | 'exam_alert' | 'system' | 'feedback';
  readStatus: boolean;
  createdAt: FirestoreTimestamp;
}

export interface AdminLog {
  logId: string;
  actorUserId: string;
  actorEmail?: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary?: string;
  createdAt: FirestoreTimestamp;
}

export interface ImportJob {
  importId: string;
  uploadedBy: string;
  fileName: string;
  fileFormat: 'pdf' | 'csv' | 'json';
  subjectId?: string;
  academicSessionId?: string;
  status: 'processing' | 'review_required' | 'completed' | 'failed';
  extractedCount?: number;
  publishedCount?: number;
  flaggedCount?: number;
  errorMessage?: string;
  createdAt: FirestoreTimestamp;
}

export interface AiGenerationJob {
  jobId: string;
  userId: string;
  generationType: 'questions' | 'flashcards' | 'predicted_paper' | 'evaluation' | 'study_plan';
  subjectId: string;
  academicSessionId?: string;
  targetSubjectIds?: string[];
  chapterIds?: string[];
  completedChapterIds?: string[];
  currentSubjectId?: string;
  currentChapterId?: string;
  requestedQuestionCount?: number;
  completedBatches?: number;
  totalPlannedBatches?: number;
  generatedCount?: number;
  savedCount?: number;
  duplicateBlockedCount?: number;
  rejectedCount?: number;
  needsReviewCount?: number;
  autoValidatedCount?: number;
  model: string;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  outputReferences?: string[];
  validationStatus: 'validated' | 'pending_review' | 'rejected';
  lastError?: string;
  checkpoint?: Record<string, unknown>;
  createdAt: FirestoreTimestamp;
  updatedAt?: FirestoreTimestamp;
}

export interface QuestionFingerprint {
  fingerprintId: string;
  subjectId: string;
  chapterId: string;
  questionId: string;
  stemHash: string;
  normalizedTokens: string[];
  answerHash?: string;
  variantGroupId?: string;
  createdAt: FirestoreTimestamp;
}

export interface QuestionBankStat {
  statId: string;
  scope: 'subject' | 'chapter';
  subjectId: string;
  chapterId?: string;
  academicSessionId: string;
  targetQuota: number;
  totalQuestions: number;
  publishedCount?: number;
  autoValidatedCount?: number;
  officialVerifiedCount?: number;
  needsReviewCount?: number;
  rejectedCount?: number;
  aiGeneratedCount?: number;
  duplicateBlockedCount?: number;
  bySource?: Record<string, number>;
  byType?: Record<string, number>;
  byDifficulty?: Record<string, number>;
  updatedAt: FirestoreTimestamp;
}

export interface GenerationBatch {
  batchId: string;
  jobId: string;
  subjectId: string;
  chapterId: string;
  batchIndex: number;
  questionType?: string;
  difficulty?: string;
  requestedCount: number;
  generatedCount?: number;
  savedCount: number;
  duplicateBlockedCount?: number;
  rejectedCount?: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  errorMessage?: string;
  questionIds?: string[];
  createdBy: string;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface SystemReport {
  reportId: string;
  reportType: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  createdBy?: string;
  createdAt: FirestoreTimestamp;
}
