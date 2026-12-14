import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../lib/apiClient';
import { normalizeGeminiQuestionCandidate } from '../lib/aiNormalizer';
import { createQuizAndAttempt, queryQuestions } from '../lib/firestoreService';
import {
  isLegacyQuestionsHidden,
  setLegacyQuestionsHidden,
  subscribeLegacyVisibility,
} from '../lib/offlineStore';
import { LEGACY_BANK_COUNT, OFFICIAL_VERIFIED_COUNT } from '../lib/seedData';
import { generateStableId } from '../lib/validation';
import type {
  Chapter,
  Difficulty,
  Question,
  QuestionSolution,
  QuestionType,
  Quiz,
  QuizAttempt,
  QuizMode,
  SourceType,
  Subject,
} from '../types/database';

export interface QueuedLiveTestMeta {
  remainingQuestions: Question[];
  currentSetIndex: number;
  totalSets: number;
  baseTitle: string;
  subjectId: string;
  academicSessionId: string;
  chapterIds: string[];
  quizType: QuizMode;
  feedbackMode: 'immediate' | 'end_of_quiz';
  negativeMarking: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  paceMinutesPerQuestion: number;
}

interface QuizGeneratorViewProps {
  userId: string;
  subjects: Subject[];
  chapters: Chapter[];
  initialSubjectId?: string;
  initialChapterIds?: string[];
  initialMode?: string;
  onStartExam: (payload: {
    quiz: Quiz;
    attempt: QuizAttempt;
    questions: Question[];
    inlineSolutions?: Record<string, QuestionSolution>;
    queuedSets?: QueuedLiveTestMeta | null;
  }) => void;
}

const QUIZ_MODES: Array<{
  id: QuizMode;
  title: string;
  desc: string;
  defaultCount: number;
  defaultMinutes: number;
  defaultFeedback: 'immediate' | 'end_of_quiz';
  sourceFilter?: SourceType;
}> = [
  {
    id: 'quick_quiz',
    title: 'Quick Quiz',
    desc: 'Fast 10-minute accuracy sprint on mixed or chosen chapters.',
    defaultCount: 8,
    defaultMinutes: 10,
    defaultFeedback: 'immediate',
  },
  {
    id: 'chapter_practice',
    title: 'Chapter Practice',
    desc: 'Immediate step-by-step explanations unlocked as you answer.',
    defaultCount: 12,
    defaultMinutes: 20,
    defaultFeedback: 'immediate',
  },
  {
    id: 'chapter_quiz',
    title: 'Chapter Quiz',
    desc: 'Timed chapter assessment with hidden solutions until submission.',
    defaultCount: 15,
    defaultMinutes: 25,
    defaultFeedback: 'end_of_quiz',
  },
  {
    id: 'full_chapter_test',
    title: 'Full Chapter Test',
    desc: 'Board-style mixed MCQ, numerical, and descriptive chapter test.',
    defaultCount: 20,
    defaultMinutes: 45,
    defaultFeedback: 'end_of_quiz',
  },
  {
    id: 'unit_test',
    title: 'Unit Test',
    desc: 'Multi-chapter unit evaluation across related NCERT concepts.',
    defaultCount: 20,
    defaultMinutes: 45,
    defaultFeedback: 'end_of_quiz',
  },
  {
    id: 'subject_test',
    title: 'Subject Test',
    desc: 'Comprehensive subject-wide mock across all syllabus chapters.',
    defaultCount: 25,
    defaultMinutes: 60,
    defaultFeedback: 'end_of_quiz',
  },
  {
    id: 'ncert_mode',
    title: 'NCERT & Textbook Drill',
    desc: 'Focused strictly on NCERT concepts, exercises, and worked examples.',
    defaultCount: 12,
    defaultMinutes: 20,
    defaultFeedback: 'immediate',
    sourceFilter: 'ncert_textbook',
  },
  {
    id: 'pyq_mode',
    title: 'PYQ Practice',
    desc: 'Practice verified previous-year CBSE board questions in the bank.',
    defaultCount: 15,
    defaultMinutes: 30,
    defaultFeedback: 'immediate',
    sourceFilter: 'cbse_pyq',
  },
  {
    id: 'sample_paper_mode',
    title: 'Sample Paper Drill',
    desc: 'Official CBSE sample-paper aligned questions and competency items.',
    defaultCount: 15,
    defaultMinutes: 30,
    defaultFeedback: 'end_of_quiz',
    sourceFilter: 'cbse_sample_paper',
  },
  {
    id: 'full_board_mock',
    title: 'Full Board Simulation',
    desc: 'Strict 3-hour CBSE Class XII timed exam mode with integrity tracking.',
    defaultCount: 33,
    defaultMinutes: 180,
    defaultFeedback: 'end_of_quiz',
  },
  {
    id: 'mixed_revision_quiz',
    title: 'Weak Chapter Revision',
    desc: 'High-yield mixed revision targeting tricky concepts and formulas.',
    defaultCount: 12,
    defaultMinutes: 20,
    defaultFeedback: 'immediate',
  },
  {
    id: 'predicted_mode',
    title: 'AI Practice Generator',
    desc: 'Generate fresh 2026–27 CBSE-aligned practice questions via Gemini.',
    defaultCount: 6,
    defaultMinutes: 15,
    defaultFeedback: 'immediate',
    sourceFilter: 'ai_generated',
  },
];

export const QuizGeneratorView: React.FC<QuizGeneratorViewProps> = ({
  userId,
  subjects,
  chapters,
  initialSubjectId,
  initialChapterIds,
  initialMode,
  onStartExam,
}) => {
  const { offlineMode } = useAuth();
  const isOffline = offlineMode.active;
  const [selectedMode, setSelectedMode] = useState<QuizMode>(
    (QUIZ_MODES.find((m) => m.id === initialMode)?.id as QuizMode) || 'chapter_practice'
  );
  const [subjectId, setSubjectId] = useState<string>(
    initialSubjectId || subjects[0]?.subjectId || ''
  );
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(initialChapterIds || []);
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all');
  const [questionType, setQuestionType] = useState<QuestionType | 'all'>('single_choice_mcq');
  const [sourceType, setSourceType] = useState<SourceType | 'all'>('all');
  const [mcqScopeFilter, setMcqScopeFilter] = useState<
    'all' | 'book_inside' | 'book_back' | 'outside_application'
  >('all');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [attendAll, setAttendAll] = useState<boolean>(false);
  const [autoTimeLimit, setAutoTimeLimit] = useState<boolean>(true);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [feedbackMode, setFeedbackMode] = useState<'immediate' | 'end_of_quiz'>('immediate');
  const [negativeMarking, setNegativeMarking] = useState<boolean>(false);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(true);

  const [hideLegacy, setHideLegacy] = useState<boolean>(() => isLegacyQuestionsHidden());
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([]);
  const [checkingBank, setCheckingBank] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeLegacyVisibility((hidden) => {
      setHideLegacy(hidden);
    });
  }, []);

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
    else if (!subjectId && subjects.length > 0) setSubjectId(subjects[0].subjectId);
  }, [initialSubjectId, subjects, subjectId]);

  useEffect(() => {
    if (initialChapterIds && initialChapterIds.length > 0) {
      setSelectedChapterIds(initialChapterIds);
    }
  }, [initialChapterIds]);

  const paceMinutesPerQuestion = useMemo(() => {
    const isLanguage = subjectId === 'sub_tamil_106' || subjectId === 'sub_english_301';
    if (
      questionType === 'short_answer' ||
      questionType === 'long_answer' ||
      questionType === 'case_study' ||
      questionType === 'coding'
    ) {
      return 2.5;
    }
    return isLanguage ? 1.0 : 1.5;
  }, [subjectId, questionType]);

  const filteredQuestions = useMemo(() => {
    if (mcqScopeFilter === 'all') return availableQuestions;
    return availableQuestions.filter((q) => {
      const isOutside =
        q.tags?.includes('outside_application') || q.textbookCategory === 'competency_textbook';
      const isBookBack =
        q.sourceType === 'ncert_exercise' ||
        q.tags?.includes('book_back') ||
        q.textbookCategory === 'exercise';
      if (mcqScopeFilter === 'outside_application') return isOutside;
      if (mcqScopeFilter === 'book_back') return isBookBack;
      return !isOutside && !isBookBack;
    });
  }, [availableQuestions, mcqScopeFilter]);

  const effectiveTotalSelected = useMemo(() => {
    if (filteredQuestions.length === 0) return 0;
    if (attendAll) return filteredQuestions.length;
    return Math.min(Math.max(1, questionCount), filteredQuestions.length);
  }, [attendAll, filteredQuestions.length, questionCount]);

  // Each Live Test Firestore attempt holds up to 100 questions (per security rules);
  // larger selections automatically split into sequential 100-question Live Test sets.
  const currentSetQuestionCount = Math.min(100, Math.max(0, effectiveTotalSelected));
  const totalLiveSets = Math.max(1, Math.ceil(effectiveTotalSelected / 100));

  const recommendedMinutes = useMemo(() => {
    const qBasis =
      currentSetQuestionCount > 0 ? currentSetQuestionCount : Math.min(100, Math.max(1, questionCount));
    return Math.min(300, Math.max(5, Math.ceil(qBasis * paceMinutesPerQuestion)));
  }, [currentSetQuestionCount, paceMinutesPerQuestion, questionCount]);

  useEffect(() => {
    if (autoTimeLimit) {
      setDurationMinutes(recommendedMinutes);
    }
  }, [autoTimeLimit, recommendedMinutes]);

  const handleSelectMode = (modeId: QuizMode) => {
    setSelectedMode(modeId);
    const meta = QUIZ_MODES.find((m) => m.id === modeId);
    if (meta) {
      setAttendAll(false);
      setQuestionCount(meta.defaultCount);
      setAutoTimeLimit(true);
      setFeedbackMode(meta.defaultFeedback);
      setSourceType(meta.sourceFilter || 'all');
    }
  };

  const subjectChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subjectId === subjectId)
        .sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters, subjectId]
  );

  // Live query matching Firestore questions (up to 1,200 per subject so "Attend All" sees the full 1,000-MCQ bank)
  useEffect(() => {
    if (!subjectId) return;
    let cancelled = false;
    setCheckingBank(true);
    queryQuestions({
      subjectId,
      chapterIds: selectedChapterIds.length > 0 ? selectedChapterIds : undefined,
      difficulty,
      questionType,
      sourceType,
      pageSize: 2500,
    })
      .then((qs) => {
        if (!cancelled) setAvailableQuestions(qs);
      })
      .catch(() => {
        if (!cancelled) setAvailableQuestions([]);
      })
      .finally(() => {
        if (!cancelled) setCheckingBank(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    subjectId,
    selectedChapterIds,
    difficulty,
    questionType,
    sourceType,
    isOffline,
    hideLegacy,
    subjects.length,
  ]);

  const toggleChapter = (cid: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]
    );
  };

  const launchExamSession = async (
    chosenQuestions: Question[],
    inlineSolutions?: Record<string, QuestionSolution>,
    customTitle?: string,
    queuedSets?: QueuedLiveTestMeta | null
  ) => {
    const activeSubject = subjects.find((s) => s.subjectId === subjectId);
    const modeMeta = QUIZ_MODES.find((m) => m.id === selectedMode);
    const ordered = shuffleQuestions
      ? [...chosenQuestions].sort(() => Math.random() - 0.5)
      : [...chosenQuestions];

    const processedQuestions = shuffleOptions
      ? ordered.map((q) =>
          q.answerOptions && q.answerOptions.length > 1
            ? { ...q, answerOptions: [...q.answerOptions].sort(() => Math.random() - 0.5) }
            : q
        )
      : ordered;

    const safeDuration = Math.min(300, Math.max(1, Math.round(durationMinutes)));
    const totalMarks = processedQuestions.reduce((sum, q) => sum + (q.marks || 1), 0);
    const provisionalAttemptId = generateStableId('att');

    // Request server-signed HMAC deadline receipt when in Cloud Mode
    let serverDeadlineMs = Date.now() + safeDuration * 60 * 1000;
    let sessionReceipt: string | undefined;
    if (!isOffline) {
      try {
        const signed = await apiRequest<{
          deadlineAtMs: number;
          signature: string;
        }>('/api/exam/sign-session', {
          method: 'POST',
          body: {
            attemptId: provisionalAttemptId,
            durationMinutes: safeDuration,
            questionCount: processedQuestions.length,
          },
        });
        serverDeadlineMs = signed.deadlineAtMs;
        sessionReceipt = signed.signature;
      } catch {
        // Fallback safely to computed deadline if offline/preview sign skipped
      }
    }

    const { quiz, attempt } = await createQuizAndAttempt({
      userId,
      title:
        customTitle ||
        `${activeSubject?.subjectName || 'CBSE'} · ${modeMeta?.title || 'Live Test'}`,
      quizType: selectedMode,
      feedbackMode,
      subjectId,
      academicSessionId: activeSubject?.academicSessionId || '2026_27',
      chapterIds: selectedChapterIds,
      questionIds: processedQuestions.map((q) => q.questionId),
      customQuestions: inlineSolutions ? processedQuestions : undefined,
      durationMinutes: safeDuration,
      totalMarks,
      negativeMarking,
      negativePenaltyFraction: 0.25,
      shuffleQuestions,
      shuffleOptions,
      serverDeadlineMs,
      sessionReceipt,
    });

    onStartExam({
      quiz,
      attempt,
      questions: processedQuestions,
      inlineSolutions,
      queuedSets: queuedSets ?? null,
    });
  };

  const handleStartFromBank = async () => {
    setError(null);
    if (filteredQuestions.length === 0) {
      setError(
        'No published questions match these exact filters yet. Relax filters or generate an AI Practice Set below.'
      );
      return;
    }
    setLaunching(true);
    try {
      const activeSubject = subjects.find((s) => s.subjectId === subjectId);
      const modeMeta = QUIZ_MODES.find((m) => m.id === selectedMode);
      const pool = shuffleQuestions
        ? [...filteredQuestions].sort(() => Math.random() - 0.5)
        : [...filteredQuestions];
      const totalSelected = attendAll
        ? pool.length
        : Math.min(Math.max(1, questionCount), pool.length);
      const chosenAll = pool.slice(0, totalSelected);
      const firstBatch = chosenAll.slice(0, 100);
      const remaining = chosenAll.slice(100);

      const baseTitle = `${activeSubject?.subjectName || 'CBSE'} · ${modeMeta?.title || 'Live Test'}`;
      const totalSets = Math.max(1, Math.ceil(chosenAll.length / 100));
      const setTitle =
        totalSets > 1 ? `${baseTitle} (Set 1 of ${totalSets})` : baseTitle;

      const queuedSets: QueuedLiveTestMeta | null =
        remaining.length > 0
          ? {
              remainingQuestions: remaining,
              currentSetIndex: 1,
              totalSets,
              baseTitle,
              subjectId,
              academicSessionId: activeSubject?.academicSessionId || '2026_27',
              chapterIds: selectedChapterIds,
              quizType: selectedMode,
              feedbackMode,
              negativeMarking,
              shuffleQuestions,
              shuffleOptions,
              paceMinutesPerQuestion,
            }
          : null;

      await launchExamSession(firstBatch, undefined, setTitle, queuedSets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start quiz session.');
    } finally {
      setLaunching(false);
    }
  };

  const handleGenerateAiPractice = async () => {
    setError(null);
    const activeSubject = subjects.find((s) => s.subjectId === subjectId);
    if (!activeSubject) {
      setError('Select a subject first.');
      return;
    }
    const targetChapter =
      subjectChapters.find((c) => selectedChapterIds.includes(c.chapterId)) || subjectChapters[0];
    if (!targetChapter) {
      setError('No chapters available for this subject.');
      return;
    }

    setGeneratingAi(true);
    try {
      const desiredCount = Math.min(Math.max(3, attendAll ? 10 : questionCount), 10);
      const res = await apiRequest<{
        questions: Record<string, unknown>[];
        model: string;
      }>('/api/ai/generate-questions', {
        method: 'POST',
        body: {
          subjectName: activeSubject.subjectName,
          subjectCode: activeSubject.subjectCode,
          chapterTitle: targetChapter.chapterName,
          count: desiredCount,
          difficulty: difficulty === 'all' ? 'board_level' : difficulty,
          mcqOnly: questionType === 'single_choice_mcq',
          mcqScope: mcqScopeFilter === 'all' ? 'balanced_mix' : mcqScopeFilter,
          questionTypes:
            questionType === 'all'
              ? ['mcq', 'assertion_reason', 'numerical', 'short_answer']
              : [questionType],
          existingStems: availableQuestions.slice(0, 15).map((q) => q.questionText),
        },
      });

      if (!res.questions || res.questions.length === 0) {
        throw new Error('Gemini did not return any valid questions. Please retry.');
      }

      const nowIso = new Date().toISOString();
      const generatedQuestions: Question[] = [];
      const inlineSolutions: Record<string, QuestionSolution> = {};

      res.questions.forEach((raw) => {
        const norm = normalizeGeminiQuestionCandidate(raw);
        if (!norm.questionText) return;
        const qid = generateStableId('qai_live');
        generatedQuestions.push({
          questionId: qid,
          questionType: norm.questionType,
          subjectId: activeSubject.subjectId,
          academicSessionId: activeSubject.academicSessionId || '2026_27',
          chapterId: targetChapter.chapterId,
          chapterName: targetChapter.chapterName,
          concept: norm.concept,
          questionText: norm.questionText,
          questionTextFormat: 'markdown_latex',
          codeSnippet: norm.codeSnippet,
          answerOptions: norm.answerOptions,
          sourceType: 'ai_generated',
          sourceCategory: 'AI_GENERATED',
          difficulty: norm.difficulty,
          marks: norm.marks,
          verificationStatus: 'pending_review',
          qualityStatus: 'AI_GENERATED',
          aiGenerated: true,
          publicationStatus: 'draft',
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: userId,
          isActive: true,
        });
        inlineSolutions[qid] = {
          questionId: qid,
          correctAnswer: norm.correctAnswer,
          explanation: norm.explanation,
          whyCorrect: norm.whyCorrect,
          distractorExplanations: norm.distractorExplanations,
          solutionSteps: norm.solutionSteps,
          revisionNote: norm.revisionNote,
          updatedAt: nowIso,
        };
      });

      if (generatedQuestions.length === 0) {
        throw new Error('Generated questions failed structure check. Please retry.');
      }

      await launchExamSession(
        generatedQuestions,
        inlineSolutions,
        `AI Practice · ${activeSubject.subjectName} — ${targetChapter.chapterName}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI practice generation failed.');
    } finally {
      setGeneratingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
          12+ Practice & Board Simulation Modes
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
          Quiz & Mock Examination Studio
        </h1>
        <p className="text-sm text-[#A79BBF] mt-1">
          Configure chapter scope, question formats, feedback timing, and server-signed exam
          duration.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FB7185]" />
          <span>{error}</span>
        </div>
      )}

      {/* Mode Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {QUIZ_MODES.map((m) => {
          const active = selectedMode === m.id;
          return (
            <button
              type="button"
              key={m.id}
              onClick={() => handleSelectMode(m.id)}
              className={`text-left rounded-xl p-4 border transition-all ${
                active
                  ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                  : 'bg-[#151020] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40'
              }`}
            >
              <div className="font-semibold text-sm text-[#F5F3FF]">{m.title}</div>
              <p className="text-xs text-[#A79BBF] mt-1 line-clamp-2 leading-relaxed">{m.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Configuration Workspace */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          {/* Subject & Filters */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              1. Subject, Filters & Format
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C4B5FD]">Subject</label>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setSelectedChapterIds([]);
                  }}
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.subjectName} ({s.subjectCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C4B5FD]">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty | 'all')}
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="all">Balanced (All Difficulties)</option>
                  <option value="easy">Easy / Foundation</option>
                  <option value="medium">Medium / Standard Board</option>
                  <option value="hard">Hard / HOTS & Competency</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C4B5FD]">Question Type</label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as QuestionType | 'all')}
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="all">All CBSE Question Types</option>
                  <option value="single_choice_mcq">Single-Choice MCQ</option>
                  <option value="multiple_select_mcq">Multiple-Select MCQ</option>
                  <option value="assertion_reason">Assertion–Reason</option>
                  <option value="numerical">Numerical Value</option>
                  <option value="short_answer">Short Answer (2–3M)</option>
                  <option value="long_answer">Long Answer (5M)</option>
                  <option value="case_study">Case Study (4M)</option>
                  <option value="coding">Coding / SQL</option>
                  <option value="output_prediction">Output Prediction</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C4B5FD]">Source Provenance</label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as SourceType | 'all')}
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="all">All Verified &amp; Curated Sources</option>
                  <option value="ncert_textbook">NCERT Textbook Concept</option>
                  <option value="ncert_exercise">NCERT Exercise</option>
                  <option value="cbse_pyq">Official CBSE PYQs</option>
                  <option value="cbse_sample_paper">Official Sample Papers</option>
                  <option value="ai_generated">AI-Generated Practice</option>
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-[#C4B5FD]">
                  Question Scope (Book-Inside, Book-Back Exercises &amp; Outside / HOTS)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'all', label: 'All Scopes' },
                    { id: 'book_inside', label: 'Book-Inside NCERT' },
                    { id: 'book_back', label: 'Book-Back Exercises' },
                    { id: 'outside_application', label: 'Outside / HOTS' },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() =>
                        setMcqScopeFilter(
                          item.id as 'all' | 'book_inside' | 'book_back' | 'outside_application'
                        )
                      }
                      className={`rounded-xl py-2 px-3 text-xs font-medium border transition-colors ${
                        mcqScopeFilter === item.id
                          ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                          : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#F5F3FF] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                    <span>
                      {hideLegacy
                        ? 'Showing Source-Verified NCERT, Exemplar & CBSE PYQs Only'
                        : 'Showing Verified Official Bank + Previous Legacy Questions'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A79BBF] leading-relaxed">
                    {hideLegacy
                      ? `${OFFICIAL_VERIFIED_COUNT} verified textbook & board-exam questions active across all 6 subjects. ${LEGACY_BANK_COUNT.toLocaleString()} older legacy questions are hidden.`
                      : `All ${OFFICIAL_VERIFIED_COUNT} verified official questions + ${LEGACY_BANK_COUNT.toLocaleString()} previous legacy questions are currently included.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLegacyQuestionsHidden(!hideLegacy)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                    hideLegacy
                      ? 'bg-[#34D399]/15 border-[#34D399]/45 text-[#34D399] hover:bg-[#34D399]/25'
                      : 'bg-[#1D1630] border-[#8B5CF6]/50 text-[#C4B5FD] hover:bg-[#8B5CF6]/20'
                  }`}
                >
                  {hideLegacy ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Legacy Hidden (Show All)
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Hide Previous Questions
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Chapter Multi-Select */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                2. Chapter Selection
              </h2>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-[#A79BBF] tabular-nums">
                  {selectedChapterIds.length === 0
                    ? 'All chapters included'
                    : `${selectedChapterIds.length} selected`}
                </span>
                {selectedChapterIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedChapterIds([])}
                    className="text-[#C4B5FD] hover:text-[#F5F3FF]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {subjectChapters.map((ch) => {
                const checked = selectedChapterIds.includes(ch.chapterId);
                return (
                  <button
                    type="button"
                    key={ch.chapterId}
                    onClick={() => toggleChapter(ch.chapterId)}
                    className={`text-left rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2 transition-all ${
                      checked
                        ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                        : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono text-[#C4B5FD] mr-1.5 tabular-nums">
                        {String(ch.chapterNumber).padStart(2, '0')}.
                      </span>
                      {ch.chapterName}
                    </span>
                    {checked && <Check className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Summary & Launch Panel */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              3. Question Count &amp; Auto Time Limit
            </h2>

            {/* Quick Count Presets + Attend All */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#C4B5FD]">Choose Questions to Attend</span>
                <span className="text-[11px] text-[#A79BBF] tabular-nums">
                  {attendAll
                    ? `All ${filteredQuestions.length} matching`
                    : `${effectiveTotalSelected} selected`}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[10, 25, 50, 100].map((preset) => {
                  const active = !attendAll && questionCount === preset;
                  return (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => {
                        setAttendAll(false);
                        setQuestionCount(preset);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-mono font-semibold border tabular-nums ${
                        active
                          ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                          : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setAttendAll(true)}
                  className={`rounded-lg py-1.5 text-xs font-semibold border ${
                    attendAll
                      ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                      : 'bg-[#0F0B19] border-[#2A1F42] text-[#C4B5FD] hover:border-[#8B5CF6]/50'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">Custom Count</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1000, filteredQuestions.length)}
                  value={attendAll ? filteredQuestions.length : questionCount}
                  onChange={(e) => {
                    setAttendAll(false);
                    setQuestionCount(Math.max(1, Number(e.target.value) || 1));
                  }}
                  className="w-full input-dark rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-[#C4B5FD]">Time (Minutes)</label>
                  {!autoTimeLimit && (
                    <button
                      type="button"
                      onClick={() => setAutoTimeLimit(true)}
                      className="text-[10px] text-[#C4B5FD] hover:underline"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={durationMinutes}
                  onChange={(e) => {
                    setAutoTimeLimit(false);
                    setDurationMinutes(Math.min(300, Math.max(1, Number(e.target.value) || 1)));
                  }}
                  className="w-full input-dark rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] px-3.5 py-2.5 text-[11px] text-[#A79BBF] flex items-center justify-between gap-2">
              <span>
                Auto timer ({paceMinutesPerQuestion} min/Q):{' '}
                <strong className="text-[#C4B5FD] tabular-nums">{recommendedMinutes} min</strong>
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 text-[#C4B5FD]">
                <input
                  type="checkbox"
                  checked={autoTimeLimit}
                  onChange={(e) => setAutoTimeLimit(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
                Auto
              </label>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-[#C4B5FD]">Feedback Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackMode('immediate')}
                  className={`rounded-xl py-2 px-3 text-xs font-medium border ${
                    feedbackMode === 'immediate'
                      ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                      : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF]'
                  }`}
                >
                  Practice (Instant)
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackMode('end_of_quiz')}
                  className={`rounded-xl py-2 px-3 text-xs font-medium border ${
                    feedbackMode === 'end_of_quiz'
                      ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                      : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF]'
                  }`}
                >
                  Live Exam (At End)
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-[#A79BBF] pt-2 border-t border-[#2A1F42]/80">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Shuffle question order</span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Shuffle MCQ options</span>
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Enable -25% negative marking drill</span>
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
              </label>
            </div>

            {/* Live Availability Indicator */}
            <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A79BBF] inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  Matching Bank Questions
                </span>
                <span className="font-mono font-bold text-[#F5F3FF] tabular-nums">
                  {checkingBank ? '...' : filteredQuestions.length}
                </span>
              </div>
              {totalLiveSets > 1 && (
                <div className="text-[11px] text-[#C4B5FD]">
                  {effectiveTotalSelected} Qs will run as {totalLiveSets} sequential 100-Q Live Test
                  sets ({currentSetQuestionCount} Qs in Set 1 · {durationMinutes} min).
                </div>
              )}
              <div className="text-[11px] text-[#7C6E99] flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                {isOffline
                  ? 'Offline local countdown · Resets on page reload'
                  : 'Server-signed countdown · Autosaved to Firestore'}
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleStartFromBank}
                disabled={launching || generatingAi || filteredQuestions.length === 0}
                className="w-full btn-primary rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2"
              >
                {launching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                {attendAll
                  ? `Start All Questions (${effectiveTotalSelected} Qs · ${durationMinutes}m)`
                  : `Start Live Test (${effectiveTotalSelected} Qs · ${durationMinutes}m)`}
              </button>

              <button
                type="button"
                onClick={handleGenerateAiPractice}
                disabled={launching || generatingAi || isOffline}
                className="w-full btn-secondary rounded-xl py-3 text-xs font-semibold flex items-center justify-center gap-2 text-[#C4B5FD] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {generatingAi ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
                )}
                {isOffline
                  ? 'AI Practice Generator Paused (Offline Mode)'
                  : 'Generate Fresh AI Practice Set (Gemini)'}
              </button>
            </div>

            <div className="text-[11px] text-[#7C6E99] leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8B5CF6]" />
              <span>
                {isOffline
                  ? `Offline Fail-Safe Mode serves ${
                      hideLegacy
                        ? `${OFFICIAL_VERIFIED_COUNT} source-verified NCERT, Exemplar & CBSE PYQ questions`
                        : `${(OFFICIAL_VERIFIED_COUNT + LEGACY_BANK_COUNT).toLocaleString()} total local questions`
                    } without needing cloud database quota or AI.`
                  : 'Every verified NCERT, Exemplar & CBSE PYQ displays its exact textbook or board-exam source citation.'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
