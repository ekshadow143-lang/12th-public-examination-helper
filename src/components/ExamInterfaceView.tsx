import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Maximize2,
  Pencil,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  autosaveAttemptAnswer,
  logExaminationActivity,
  submitQuestionReport,
  submitQuizAttemptAndRecordAnalytics,
  toggleBookmark,
  unlockQuestionSolution,
} from '../lib/firestoreService';
import { isObjectiveQuestion, scoreObjectiveAnswer } from '../lib/validation';
import type {
  Chapter,
  Question,
  QuestionReport,
  QuestionSolution,
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizResult,
} from '../types/database';
import { MathText } from './MathText';
import { QuestionEditorModal } from './QuestionEditorModal';

interface ExamInterfaceViewProps {
  userId: string;
  isAdmin?: boolean;
  adminEmail?: string;
  quiz: Quiz;
  attempt: QuizAttempt;
  questions: Question[];
  chapters: Chapter[];
  initialAnswers?: Record<string, QuizAttemptAnswer>;
  inlineSolutions?: Record<string, QuestionSolution>;
  maxViolationsBeforeAutoSubmit?: number;
  onQuestionUpdated?: (updatedQuestion: Question, updatedSolution: QuestionSolution) => void;
  onCompleted: (result: QuizResult, unlockedSolutions: Record<string, QuestionSolution>) => void;
  onExitWithoutSubmit: () => void;
}

function getDeadlineMillis(ts: QuizAttempt['serverDeadline']): number {
  if (!ts) return Date.now() + 20 * 60 * 1000;
  if (typeof ts === 'object' && 'toMillis' in ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  const parsed = new Date(String(ts)).getTime();
  return Number.isFinite(parsed) ? parsed : Date.now() + 20 * 60 * 1000;
}

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ExamInterfaceView: React.FC<ExamInterfaceViewProps> = ({
  userId,
  isAdmin = false,
  adminEmail = '',
  quiz,
  attempt,
  questions,
  chapters,
  initialAnswers = {},
  inlineSolutions = {},
  maxViolationsBeforeAutoSubmit = 5,
  onQuestionUpdated,
  onCompleted,
  onExitWithoutSubmit,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<
    Record<string, { selectedAnswer: string; selectedOptions: string[] }>
  >(() => {
    const init: Record<string, { selectedAnswer: string; selectedOptions: string[] }> = {};
    for (const [qid, ans] of Object.entries(initialAnswers)) {
      init[qid] = {
        selectedAnswer: ans.selectedAnswer || '',
        selectedOptions: ans.selectedOptions || [],
      };
    }
    return init;
  });
  const [markedSet, setMarkedSet] = useState<Set<string>>(
    () => new Set(attempt.markedForReview || [])
  );
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(new Set());
  const [unlockedSolutions, setUnlockedSolutions] = useState<Record<string, QuestionSolution>>({});
  const [checkedImmediateSet, setCheckedImmediateSet] = useState<Set<string>>(new Set());
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportIssueType, setReportIssueType] =
    useState<QuestionReport['issueType']>('incorrect_answer');
  const [reportNote, setReportNote] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [editingLiveQuestion, setEditingLiveQuestion] = useState<Question | null>(null);

  // Integrity telemetry (honest browser-based monitoring for exam mode)
  const isStrictExamMode = quiz.feedbackMode === 'end_of_quiz';
  const [violations, setViolations] = useState({
    violationCount: attempt.suspiciousActivitySummary?.violationCount || 0,
    tabSwitches: attempt.suspiciousActivitySummary?.tabSwitches || 0,
    focusLosses: attempt.suspiciousActivitySummary?.focusLosses || 0,
    fullscreenExits: attempt.suspiciousActivitySummary?.fullscreenExits || 0,
    copyAttempts: attempt.suspiciousActivitySummary?.copyAttempts || 0,
  });
  const [warningBanner, setWarningBanner] = useState<string | null>(null);

  const deadlineMs = useMemo(() => getDeadlineMillis(attempt.serverDeadline), [attempt.serverDeadline]);
  const startTimeRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(false);
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000))
  );

  const currentQuestion = questions[currentIdx];

  const getAnswerFor = (qid: string) =>
    answersMap[qid] || { selectedAnswer: '', selectedOptions: [] };

  const persistAnswer = useCallback(
    async (
      qid: string,
      selectedAnswer: string,
      selectedOptions: string[],
      markedFlag: boolean,
      nextAnswersMap: Record<string, { selectedAnswer: string; selectedOptions: string[] }>,
      nextMarked: Set<string>
    ) => {
      setSavingState('saving');
      const answeredIds = Object.entries(nextAnswersMap)
        .filter(([, v]) => v.selectedAnswer.trim().length > 0 || v.selectedOptions.length > 0)
        .map(([id]) => id);
      const elapsedSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      try {
        await autosaveAttemptAnswer(
          attempt.attemptId,
          userId,
          qid,
          selectedAnswer,
          selectedOptions,
          markedFlag,
          answeredIds,
          Array.from(nextMarked),
          elapsedSec
        );
        setSavingState('saved');
      } catch {
        setSavingState('idle');
      }
    },
    [attempt.attemptId, userId]
  );

  const handleAnswerChange = (selectedAnswer: string, selectedOptions: string[] = []) => {
    if (!currentQuestion) return;
    const qid = currentQuestion.questionId;
    const nextMap = {
      ...answersMap,
      [qid]: { selectedAnswer, selectedOptions },
    };
    setAnswersMap(nextMap);
    void persistAnswer(
      qid,
      selectedAnswer,
      selectedOptions,
      markedSet.has(qid),
      nextMap,
      markedSet
    );
  };

  const handleMultiSelectToggle = (label: string) => {
    if (!currentQuestion) return;
    const cur = getAnswerFor(currentQuestion.questionId).selectedOptions;
    const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label];
    handleAnswerChange(next.join(','), next);
  };

  const handleToggleMark = () => {
    if (!currentQuestion) return;
    const qid = currentQuestion.questionId;
    const nextMarked = new Set(markedSet);
    if (nextMarked.has(qid)) nextMarked.delete(qid);
    else nextMarked.add(qid);
    setMarkedSet(nextMarked);
    const cur = getAnswerFor(qid);
    void persistAnswer(
      qid,
      cur.selectedAnswer,
      cur.selectedOptions,
      nextMarked.has(qid),
      answersMap,
      nextMarked
    );
  };

  const handleCheckImmediateAnswer = async () => {
    if (!currentQuestion) return;
    const qid = currentQuestion.questionId;
    const cur = getAnswerFor(qid);
    if (!cur.selectedAnswer.trim() && cur.selectedOptions.length === 0) return;

    let sol: QuestionSolution | null = inlineSolutions[qid] || unlockedSolutions[qid] || null;
    if (!sol) {
      try {
        sol = await unlockQuestionSolution(userId, qid, attempt.attemptId);
      } catch {
        sol = null;
      }
    }
    if (sol) {
      setUnlockedSolutions((prev) => ({ ...prev, [qid]: sol! }));
    }
    setCheckedImmediateSet((prev) => new Set(prev).add(qid));
  };

  const handleSubmitExam = useCallback(
    async (status: 'submitted' | 'auto_submitted') => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);

      try {
        const finalSolutions: Record<string, QuestionSolution> = {
          ...inlineSolutions,
          ...unlockedSolutions,
        };

        // Unlock Firestore solutions for all bank questions in this attempt
        const toUnlock = questions.filter((q) => !finalSolutions[q.questionId]);
        await Promise.all(
          toUnlock.map(async (q) => {
            try {
              const sol = await unlockQuestionSolution(userId, q.questionId, attempt.attemptId);
              if (sol) finalSolutions[q.questionId] = sol;
            } catch {
              // Skip if solution missing
            }
          })
        );

        let score = 0;
        let maxScore = 0;
        let correctCount = 0;
        let incorrectCount = 0;
        let skippedCount = 0;
        const chapterMap: Record<
          string,
          { chapterId: string; chapterName: string; total: number; correct: number }
        > = {};
        const mistakesToLog: Array<{
          questionId: string;
          chapterId: string;
          selectedAnswer: string;
          correctAnswer: string;
        }> = [];

        for (const q of questions) {
          maxScore += q.marks || 1;
          const ans = answersMap[q.questionId];
          const sol = finalSolutions[q.questionId];
          const scored = scoreObjectiveAnswer(
            q,
            sol,
            ans?.selectedAnswer,
            ans?.selectedOptions,
            quiz.markingConfiguration?.negativeMarking ?? false,
            quiz.markingConfiguration?.negativePenaltyFraction ?? 0.25
          );

          const chName =
            q.chapterName ||
            chapters.find((c) => c.chapterId === q.chapterId)?.chapterName ||
            q.chapterId;
          if (!chapterMap[q.chapterId]) {
            chapterMap[q.chapterId] = {
              chapterId: q.chapterId,
              chapterName: chName,
              total: 0,
              correct: 0,
            };
          }
          chapterMap[q.chapterId].total += 1;

          if (!scored.isAttempted) {
            skippedCount += 1;
          } else if (scored.isSubjective) {
            // Subjective answers remain pending AI/self evaluation
          } else if (scored.isCorrect) {
            correctCount += 1;
            score += scored.marksAwarded;
            chapterMap[q.chapterId].correct += 1;
          } else {
            incorrectCount += 1;
            score += scored.marksAwarded;
            mistakesToLog.push({
              questionId: q.questionId,
              chapterId: q.chapterId,
              selectedAnswer: ans?.selectedAnswer || ans?.selectedOptions?.join(', ') || '',
              correctAnswer: sol?.correctAnswer || '',
            });
          }
        }

        const chapterBreakdown = Object.values(chapterMap).map((c) => ({
          ...c,
          accuracy: c.total > 0 ? Number(((c.correct / c.total) * 100).toFixed(1)) : 0,
        }));

        const gradedAttempted = correctCount + incorrectCount;
        const accuracy =
          gradedAttempted > 0 ? Number(((correctCount / gradedAttempted) * 100).toFixed(1)) : 0;
        const timeSpent = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));

        const weakOnes = chapterBreakdown.filter((c) => c.accuracy < 65);
        const improvementSuggestions =
          weakOnes.length > 0
            ? weakOnes.map(
                (w) =>
                  `Revisit NCERT examples and mistake notebook items for "${w.chapterName}" (${w.accuracy}% accuracy).`
              )
            : ['Strong objective accuracy. Review descriptive marking schemes for full board marks.'];

        const answeredIds = Object.entries(answersMap)
          .filter(([, v]) => v.selectedAnswer.trim().length > 0 || v.selectedOptions.length > 0)
          .map(([id]) => id);

        const result = await submitQuizAttemptAndRecordAnalytics({
          attempt,
          quiz,
          submissionStatus: status,
          answeredQuestionIds: answeredIds,
          markedForReview: Array.from(markedSet),
          score: Math.max(0, score),
          maximumScore: Math.max(1, maxScore),
          accuracy,
          timeSpent,
          correctCount,
          incorrectCount,
          skippedCount,
          chapterBreakdown,
          improvementSuggestions,
          suspiciousActivitySummary: {
            ...violations,
            sessionReceipt: attempt.suspiciousActivitySummary?.sessionReceipt,
          },
          mistakesToLog,
        });

        onCompleted(result, finalSolutions);
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        setWarningBanner(
          err instanceof Error ? err.message : 'Failed to submit quiz. Please retry.'
        );
      }
    },
    [
      answersMap,
      attempt,
      chapters,
      inlineSolutions,
      markedSet,
      onCompleted,
      questions,
      quiz,
      unlockedSolutions,
      userId,
      violations,
    ]
  );

  // Countdown tick synced to serverDeadline
  useEffect(() => {
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0 && !submittedRef.current) {
        window.clearInterval(timer);
        void handleSubmitExam('auto_submitted');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [deadlineMs, handleSubmitExam]);

  // Browser-based exam integrity monitoring (only in strict exam mode)
  useEffect(() => {
    if (!isStrictExamMode) return;

    const recordViolation = (
      type: 'tab_switch' | 'focus_loss' | 'fullscreen_exit' | 'copy_attempt',
      label: string
    ) => {
      setViolations((prev) => {
        const nextCount = prev.violationCount + 1;
        const next = {
          violationCount: nextCount,
          tabSwitches: prev.tabSwitches + (type === 'tab_switch' ? 1 : 0),
          focusLosses: prev.focusLosses + (type === 'focus_loss' ? 1 : 0),
          fullscreenExits: prev.fullscreenExits + (type === 'fullscreen_exit' ? 1 : 0),
          copyAttempts: prev.copyAttempts + (type === 'copy_attempt' ? 1 : 0),
        };
        setWarningBanner(
          `Exam focus alert (${nextCount}/${maxViolationsBeforeAutoSubmit}): ${label}.`
        );
        void logExaminationActivity(attempt.attemptId, userId, type, 'warning', {
          count: nextCount,
        });
        if (nextCount >= maxViolationsBeforeAutoSubmit && !submittedRef.current) {
          void handleSubmitExam('auto_submitted');
        }
        return next;
      });
    };

    const onVisChange = () => {
      if (document.hidden) recordViolation('tab_switch', 'Tab switch detected');
    };
    const onBlur = () => {
      recordViolation('focus_loss', 'Window focus lost');
    };
    const onCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      recordViolation('copy_attempt', 'Copy disabled during board mock');
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('copy', onCopy);
    document.addEventListener('contextmenu', onContext);

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('contextmenu', onContext);
    };
  }, [attempt.attemptId, handleSubmitExam, isStrictExamMode, maxViolationsBeforeAutoSubmit, userId]);

  const handleBookmarkCurrent = async () => {
    if (!currentQuestion) return;
    const isNowSaved = await toggleBookmark(
      userId,
      currentQuestion.questionId,
      currentQuestion.subjectId,
      currentQuestion.chapterId
    );
    setBookmarkedSet((prev) => {
      const next = new Set(prev);
      if (isNowSaved) next.add(currentQuestion.questionId);
      else next.delete(currentQuestion.questionId);
      return next;
    });
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || !reportNote.trim()) return;
    await submitQuestionReport(userId, currentQuestion.questionId, reportIssueType, reportNote);
    setReportSent(true);
    setReportNote('');
    window.setTimeout(() => {
      setReportModalOpen(false);
      setReportSent(false);
    }, 1000);
  };

  const answeredCount = useMemo(
    () =>
      questions.filter((q) => {
        const a = answersMap[q.questionId];
        return a && (a.selectedAnswer.trim().length > 0 || a.selectedOptions.length > 0);
      }).length,
    [questions, answersMap]
  );

  if (!currentQuestion) {
    return (
      <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex items-center justify-center p-6">
        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 text-center space-y-4">
          <p className="text-sm text-[#A79BBF]">No questions loaded for this examination attempt.</p>
          <button
            type="button"
            onClick={onExitWithoutSubmit}
            className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const currentAnswer = getAnswerFor(currentQuestion.questionId);
  const currentSolution = unlockedSolutions[currentQuestion.questionId];
  const isCurrentChecked = checkedImmediateSet.has(currentQuestion.questionId);
  const isObjective = isObjectiveQuestion(currentQuestion);

  return (
    <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex flex-col">
      {/* Distraction-Free Dark-Purple Exam Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#2A1F42] bg-[#0F0B19]/95 backdrop-blur px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="font-display font-semibold text-sm sm:text-base text-[#F5F3FF] truncate">
            {quiz.title}
          </div>
          <div className="text-[11px] text-[#A79BBF] tabular-nums flex items-center gap-3">
            <span>
              Question {currentIdx + 1} of {questions.length}
            </span>
            <span>·</span>
            <span>
              {savingState === 'saving'
                ? 'Saving...'
                : savingState === 'saved'
                ? 'Autosaved'
                : 'Synced'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`font-mono text-sm sm:text-base font-bold tabular-nums px-3.5 py-1.5 rounded-lg border flex items-center gap-2 ${
              remainingSec <= 60
                ? 'bg-[#FB7185]/15 border-[#FB7185]/50 text-[#FDA4AF]'
                : remainingSec <= 300
                ? 'bg-[#FBBF24]/15 border-[#FBBF24]/40 text-[#FDE68A]'
                : 'bg-[#1D1630] border-[#8B5CF6]/40 text-[#C4B5FD]'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatCountdown(remainingSec)}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!document.fullscreenElement) {
                void document.documentElement.requestFullscreen?.().catch(() => {});
              } else {
                void document.exitFullscreen?.().catch(() => {});
              }
            }}
            className="hidden sm:inline-flex btn-secondary rounded-lg p-2 text-[#A79BBF] hover:text-[#F5F3FF]"
            title="Toggle Fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitConfirm(true)}
            disabled={submitting}
            className="btn-primary rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Submit
          </button>
        </div>
      </header>

      {/* Integrity Banner */}
      {warningBanner && (
        <div className="bg-[#FB7185]/15 border-b border-[#FB7185]/40 px-6 py-2.5 text-xs text-[#FDA4AF] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FB7185]" />
            {warningBanner}
          </span>
          <button
            type="button"
            onClick={() => setWarningBanner(null)}
            className="text-[#FDA4AF] hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6 items-start">
        {/* Question Card */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 sm:p-8 space-y-6">
            {/* Metadata Line (Zero Pill Clutter) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2A1F42]/80 text-xs text-[#A79BBF]">
              <div className="flex flex-wrap items-center gap-2.5 font-mono uppercase tracking-wide">
                <span className="text-[#C4B5FD] tabular-nums">Q{currentIdx + 1}</span>
                <span>·</span>
                <span>{currentQuestion.questionType.replace(/_/g, ' ')}</span>
                <span>·</span>
                <span className="tabular-nums">{currentQuestion.marks} Marks</span>
                <span>·</span>
                <span>{currentQuestion.difficulty}</span>
                {currentQuestion.aiGenerated && (
                  <>
                    <span>·</span>
                    <span className="text-[#FBBF24]">AI-Generated Practice</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBookmarkCurrent}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    bookmarkedSet.has(currentQuestion.questionId)
                      ? 'bg-[#1D1630] border-[#8B5CF6] text-[#C4B5FD]'
                      : 'border-[#2A1F42] text-[#A79BBF] hover:text-[#F5F3FF]'
                  }`}
                  title="Bookmark question"
                >
                  <Bookmark className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleMark}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    markedSet.has(currentQuestion.questionId)
                      ? 'bg-[#FBBF24]/15 border-[#FBBF24]/50 text-[#FDE68A]'
                      : 'border-[#2A1F42] text-[#A79BBF] hover:text-[#F5F3FF]'
                  }`}
                  title="Mark for review"
                >
                  <Flag className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="p-1.5 rounded-lg border border-[#2A1F42] text-[#A79BBF] hover:text-[#FB7185]"
                  title="Report issue"
                >
                  <AlertTriangle className="w-4 h-4" />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingLiveQuestion(currentQuestion)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-[#C4B5FD] hover:bg-[#8B5CF6]/25 text-[11px] font-semibold inline-flex items-center gap-1"
                    title="Fix wrong question or answer key (Admin)"
                  >
                    <Pencil className="w-3 h-3" />
                    Fix Question
                  </button>
                )}
              </div>
            </div>

            {/* Verified Source Provenance */}
            {currentQuestion.sourceReference && (
              <div className="rounded-lg border border-[#34D399]/25 bg-[#34D399]/5 px-3 py-1.5 text-[11px] text-[#34D399] flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Verified Source: {currentQuestion.sourceReference}
                  {currentQuestion.sourceYear ? ` (${currentQuestion.sourceYear})` : ''}
                </span>
              </div>
            )}

            {/* Question Stem */}
            <div className="text-base sm:text-[17px] text-[#F5F3FF] leading-relaxed">
              <MathText text={currentQuestion.questionText} />
            </div>

            {/* Optional Code Snippet */}
            {currentQuestion.codeSnippet && (
              <pre className="rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-4 overflow-x-auto font-mono text-xs sm:text-sm text-[#C4B5FD]">
                <code>{currentQuestion.codeSnippet}</code>
              </pre>
            )}

            {/* Answer Input Area */}
            {currentQuestion.answerOptions && currentQuestion.answerOptions.length > 0 ? (
              <div className="space-y-3 pt-2">
                {currentQuestion.answerOptions.map((opt) => {
                  const isMulti = currentQuestion.questionType === 'multiple_select_mcq';
                  const selected = isMulti
                    ? currentAnswer.selectedOptions.includes(opt.label)
                    : currentAnswer.selectedAnswer === opt.label;

                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() =>
                        isMulti
                          ? handleMultiSelectToggle(opt.label)
                          : handleAnswerChange(opt.label, [opt.label])
                      }
                      className={`w-full text-left rounded-xl p-4 border transition-all flex items-start gap-3.5 ${
                        selected
                          ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                          : 'bg-[#0F0B19] border-[#2A1F42] text-[#E5E0F5] hover:border-[#8B5CF6]/45'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                            : 'bg-[#151020] border-[#2A1F42] text-[#C4B5FD]'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span className="text-sm leading-relaxed pt-0.5">
                        <MathText text={opt.text} />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : currentQuestion.questionType === 'numerical' ||
              currentQuestion.questionType === 'fill_blanks' ? (
              <div className="space-y-2 pt-2">
                <label className="text-xs font-medium text-[#C4B5FD]">
                  {currentQuestion.questionType === 'numerical'
                    ? 'Enter Numerical Value (units optional)'
                    : 'Enter Your Answer'}
                </label>
                <input
                  type="text"
                  value={currentAnswer.selectedAnswer}
                  onChange={(e) => handleAnswerChange(e.target.value)}
                  placeholder="Type your exact answer..."
                  className="w-full input-dark rounded-xl px-4 py-3 text-sm font-mono"
                />
              </div>
            ) : (
              <div className="space-y-2 pt-2">
                <label className="text-xs font-medium text-[#C4B5FD]">
                  Descriptive / Code Response (Evaluated against CBSE Marking Scheme after submission)
                </label>
                <textarea
                  rows={7}
                  value={currentAnswer.selectedAnswer}
                  onChange={(e) => handleAnswerChange(e.target.value)}
                  placeholder="Write stepwise derivation, key points, or Python/SQL code..."
                  className={`w-full input-dark rounded-xl p-4 text-sm leading-relaxed ${
                    currentQuestion.questionType === 'coding' ? 'font-mono' : ''
                  }`}
                />
              </div>
            )}

            {/* Immediate Feedback Action (Practice Mode Only) */}
            {quiz.feedbackMode === 'immediate' && (
              <div className="pt-2 space-y-4">
                {!isCurrentChecked && (
                  <button
                    type="button"
                    onClick={handleCheckImmediateAnswer}
                    disabled={
                      !currentAnswer.selectedAnswer.trim() &&
                      currentAnswer.selectedOptions.length === 0
                    }
                    className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 text-[#C4B5FD]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#8B5CF6]" />
                    Check Answer & Unlock Solution
                  </button>
                )}

                {isCurrentChecked && currentSolution && (
                  <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#1D1630] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#C4B5FD]">
                        Verified Model Answer: {currentSolution.correctAnswer}
                      </span>
                      {isObjective && (
                        <span
                          className={`font-semibold ${
                            scoreObjectiveAnswer(
                              currentQuestion,
                              currentSolution,
                              currentAnswer.selectedAnswer,
                              currentAnswer.selectedOptions
                            ).isCorrect
                              ? 'text-[#34D399]'
                              : 'text-[#FB7185]'
                          }`}
                        >
                          {scoreObjectiveAnswer(
                            currentQuestion,
                            currentSolution,
                            currentAnswer.selectedAnswer,
                            currentAnswer.selectedOptions
                          ).isCorrect
                            ? 'Correct'
                            : 'Incorrect'}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-[#E5E0F5] leading-relaxed">
                      <MathText text={currentSolution.explanation} />
                    </div>
                    {currentSolution.revisionNote && (
                      <div className="text-xs text-[#C4B5FD] pt-2 border-t border-[#2A1F42]">
                        Revision Takeaway: <MathText text={currentSolution.revisionNote} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Bottom Prev/Next Navigation */}
            <div className="flex items-center justify-between pt-4 border-t border-[#2A1F42]/80">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              <button
                type="button"
                onClick={() => handleAnswerChange('', [])}
                className="text-xs text-[#A79BBF] hover:text-[#F5F3FF]"
              >
                Clear Response
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(true)}
                  className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold"
                >
                  Review & Submit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Question Palette */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F5F3FF]">
                Question Palette
              </h2>
              <span className="text-xs text-[#C4B5FD] tabular-nums">
                {answeredCount}/{questions.length} answered
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {questions.map((q, idx) => {
                const ans = answersMap[q.questionId];
                const hasAns = Boolean(
                  ans && (ans.selectedAnswer.trim().length > 0 || ans.selectedOptions.length > 0)
                );
                const isMarked = markedSet.has(q.questionId);
                const isCurrent = idx === currentIdx;

                let cls = 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF]';
                if (isMarked) cls = 'bg-[#FBBF24]/15 border-[#FBBF24]/50 text-[#FDE68A]';
                else if (hasAns) cls = 'bg-[#8B5CF6]/20 border-[#8B5CF6]/60 text-[#F5F3FF]';
                if (isCurrent) cls += ' ring-2 ring-[#C4B5FD]';

                return (
                  <button
                    type="button"
                    key={q.questionId}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-all ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#2A1F42]/80 text-[11px] text-[#A79BBF]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-[#8B5CF6]/40 border border-[#8B5CF6]" />
                Answered ({answeredCount})
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-[#FBBF24]/25 border border-[#FBBF24]" />
                Marked ({markedSet.size})
              </div>
            </div>
          </div>

          {isStrictExamMode && (
            <div className="rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-4 space-y-2 text-[11px] text-[#A79BBF]">
              <div className="font-semibold text-[#C4B5FD] flex items-center justify-between">
                <span>Browser Focus Monitoring</span>
                <span className="font-mono tabular-nums">
                  {violations.violationCount}/{maxViolationsBeforeAutoSubmit}
                </span>
              </div>
              <p className="leading-relaxed">
                Tab switches, window focus losses, and copy actions are logged during board mocks to
                help you practice authentic exam discipline. Note: browser monitoring is not a
                foolproof anti-cheating lock.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-50 bg-[#090711]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
            <h3 className="font-display text-lg font-bold text-[#F5F3FF]">
              Submit Examination Attempt?
            </h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3">
                <div className="text-lg font-bold text-[#34D399] tabular-nums">{answeredCount}</div>
                <div className="text-[11px] text-[#A79BBF]">Answered</div>
              </div>
              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3">
                <div className="text-lg font-bold text-[#FBBF24] tabular-nums">{markedSet.size}</div>
                <div className="text-[11px] text-[#A79BBF]">Marked</div>
              </div>
              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3">
                <div className="text-lg font-bold text-[#A79BBF] tabular-nums">
                  {questions.length - answeredCount}
                </div>
                <div className="text-[11px] text-[#A79BBF]">Unanswered</div>
              </div>
            </div>
            <p className="text-xs text-[#A79BBF]">
              Once submitted, your objective score is calculated immediately and full CBSE solutions
              are unlocked for review.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Continue Test
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubmitConfirm(false);
                  void handleSubmitExam('submitted');
                }}
                disabled={submitting}
                className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Submission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Question Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#090711]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSendReport}
            className="max-w-md w-full rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F5F3FF]">
                Report Question Issue
              </h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="text-[#A79BBF] hover:text-[#F5F3FF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {reportSent ? (
              <div className="text-sm text-[#34D399] py-4">
                Report logged for administrator review. Thank you!
              </div>
            ) : (
              <>
                <select
                  value={reportIssueType}
                  onChange={(e) =>
                    setReportIssueType(e.target.value as QuestionReport['issueType'])
                  }
                  className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="incorrect_answer">Incorrect Answer Key</option>
                  <option value="incorrect_explanation">Flawed Explanation</option>
                  <option value="wrong_syllabus">Deleted / Out of 2026–27 Syllabus</option>
                  <option value="duplicate">Duplicate Question</option>
                  <option value="missing_diagram">Missing Diagram / Table</option>
                  <option value="source_attribution">Incorrect Source Tag</option>
                </select>
                <textarea
                  rows={3}
                  required
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="Describe the error concisely..."
                  className="w-full input-dark rounded-xl p-3 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="btn-secondary rounded-xl px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
                    Submit Report
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Admin Live Question & Answer-Key Fix Modal */}
      {isAdmin && editingLiveQuestion && (
        <QuestionEditorModal
          question={editingLiveQuestion}
          initialSolution={
            unlockedSolutions[editingLiveQuestion.questionId] ||
            inlineSolutions[editingLiveQuestion.questionId] ||
            null
          }
          adminUid={userId}
          adminEmail={adminEmail}
          onClose={() => setEditingLiveQuestion(null)}
          onSaved={(updatedQ, updatedSol) => {
            setUnlockedSolutions((prev) => ({
              ...prev,
              [updatedQ.questionId]: updatedSol,
            }));
            onQuestionUpdated?.(updatedQ, updatedSol);
          }}
        />
      )}
    </div>
  );
};
