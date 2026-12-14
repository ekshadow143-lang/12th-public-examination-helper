import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/apiClient';
import { saveAnswerEvaluation } from '../lib/firestoreService';
import { isObjectiveQuestion, scoreObjectiveAnswer } from '../lib/validation';
import type {
  Question,
  QuestionSolution,
  Quiz,
  QuizAttemptAnswer,
  QuizResult,
  Subject,
} from '../types/database';
import { MathText } from './MathText';
import { QuestionEditorModal } from './QuestionEditorModal';

interface SubjectiveEvalOutput {
  estimatedMarks: number;
  maxMarks: number;
  percentage: number;
  verdict: string;
  strengths: string[];
  missingPoints: string[];
  stepwiseFeedback: string;
  improvedAnswer: string;
  evaluationMode: 'ai_estimated';
}

interface ResultsViewProps {
  userId: string;
  isAdmin?: boolean;
  adminEmail?: string;
  result: QuizResult;
  quiz: Quiz | null;
  questions: Question[];
  answers: Record<string, QuizAttemptAnswer>;
  solutions: Record<string, QuestionSolution>;
  subjects: Subject[];
  nextSetInfo?: {
    nextSetIndex: number;
    totalSets: number;
    nextCount: number;
    durationMinutes: number;
  } | null;
  launchingNextSet?: boolean;
  onStartNextSet?: () => void;
  onQuestionUpdated?: (updatedQuestion: Question, updatedSolution: QuestionSolution) => void;
  onBackDashboard: () => void;
  onPracticeWeakChapters: (subjectId: string, chapterIds: string[]) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  userId,
  isAdmin = false,
  adminEmail = '',
  result,
  quiz,
  questions,
  answers,
  solutions,
  subjects,
  nextSetInfo,
  launchingNextSet = false,
  onStartNextSet,
  onQuestionUpdated,
  onBackDashboard,
  onPracticeWeakChapters,
}) => {
  const [evalMap, setEvalMap] = useState<Record<string, SubjectiveEvalOutput>>({});
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const subject = subjects.find((s) => s.subjectId === result.subjectId);
  const weakChapterIds = (result.chapterBreakdown || [])
    .filter((c) => c.accuracy < 70)
    .map((c) => c.chapterId);

  const handleEvaluateSubjective = async (q: Question) => {
    const ans = answers[q.questionId]?.selectedAnswer || '';
    const sol = solutions[q.questionId];
    if (!ans.trim()) return;

    setEvalError(null);
    setEvaluatingId(q.questionId);
    try {
      const res = await apiRequest<{ evaluation: SubjectiveEvalOutput }>('/api/ai/evaluate-answer', {
        method: 'POST',
        body: {
          subjectName: subject?.subjectName || 'CBSE Class 12',
          questionStem: q.questionText,
          studentAnswer: ans,
          referenceAnswer: sol?.correctAnswer || sol?.explanation || '',
          markingScheme: sol?.markingScheme || '',
          maxMarks: q.marks || 3,
        },
      });
      setEvalMap((prev) => ({ ...prev, [q.questionId]: res.evaluation }));
      await saveAnswerEvaluation({
        userId,
        attemptId: result.attemptId,
        questionId: q.questionId,
        submittedAnswer: ans,
        awardedMarks: res.evaluation.estimatedMarks,
        maximumMarks: res.evaluation.maxMarks,
        feedback: res.evaluation.stepwiseFeedback,
        missingPoints: res.evaluation.missingPoints,
        suggestedAnswer: res.evaluation.improvedAnswer,
      });
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'AI subjective evaluation failed.');
    } finally {
      setEvaluatingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackDashboard}
            className="inline-flex items-center gap-1.5 text-xs text-[#A79BBF] hover:text-[#F5F3FF] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF]">
            {quiz?.title || `${subject?.subjectName || 'CBSE'} Attempt Summary`}
          </h1>
          <p className="text-sm text-[#A79BBF] mt-1">
            Detailed solution review, chapter breakdown, and AI marking-scheme feedback.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {nextSetInfo && onStartNextSet && (
            <button
              type="button"
              disabled={launchingNextSet}
              onClick={onStartNextSet}
              className="btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {launchingNextSet ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              Continue to Set {nextSetInfo.nextSetIndex} of {nextSetInfo.totalSets} (
              {nextSetInfo.nextCount} Qs · {nextSetInfo.durationMinutes}m)
            </button>
          )}
          {weakChapterIds.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeWeakChapters(result.subjectId, weakChapterIds)}
              className={`${nextSetInfo ? 'btn-secondary' : 'btn-primary'} rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Drill Weak Chapters ({weakChapterIds.length})
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="text-xs text-[#A79BBF]">Objective Score</div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-1.5 tabular-nums">
            {result.score} / {result.maximumScore}
          </div>
          <div className="text-xs text-[#C4B5FD] mt-1 tabular-nums">{result.percentage}%</div>
        </div>
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="text-xs text-[#A79BBF]">Correct Answers</div>
          <div className="font-display text-3xl font-bold text-[#34D399] mt-1.5 tabular-nums">
            {result.correctCount}
          </div>
          <div className="text-xs text-[#7C6E99] mt-1">Objective auto-graded</div>
        </div>
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="text-xs text-[#A79BBF]">Incorrect / Skipped</div>
          <div className="font-display text-3xl font-bold text-[#FB7185] mt-1.5 tabular-nums">
            {result.incorrectCount}{' '}
            <span className="text-lg text-[#A79BBF]">/ {result.skippedCount}</span>
          </div>
          <div className="text-xs text-[#7C6E99] mt-1">Logged to Mistake Notebook</div>
        </div>
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="text-xs text-[#A79BBF] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" />
            Time Taken
          </div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-1.5 tabular-nums">
            {Math.max(1, Math.round(result.timeSpent / 60))}m
          </div>
          <div className="text-xs text-[#7C6E99] mt-1 tabular-nums">{result.timeSpent}s total</div>
        </div>
      </div>

      {/* Chapter Breakdown Chart */}
      {result.chapterBreakdown && result.chapterBreakdown.length > 0 && (
        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Chapter-Wise Accuracy Breakdown
            </h2>
            <Target className="w-4 h-4 text-[#8B5CF6]" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={result.chapterBreakdown.map((c) => ({
                  name: c.chapterName.slice(0, 22),
                  accuracy: c.accuracy,
                }))}
                margin={{ top: 8, right: 16, left: -16, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#2A1F42" />
                <XAxis dataKey="name" tick={{ fill: '#A79BBF', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#A79BBF', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151020',
                    borderColor: '#2A1F42',
                    borderRadius: '0.75rem',
                    color: '#F5F3FF',
                  }}
                />
                <Bar dataKey="accuracy" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {evalError && (
        <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF]">
          {evalError}
        </div>
      )}

      {/* Question-by-Question Review */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F5F3FF]">
          Unlocked Solutions & Step-by-Step Explanations
        </h2>

        {questions.map((q, idx) => {
          const ans = answers[q.questionId];
          const sol = solutions[q.questionId];
          const objective = isObjectiveQuestion(q);
          const scored = scoreObjectiveAnswer(
            q,
            sol,
            ans?.selectedAnswer,
            ans?.selectedOptions,
            quiz?.markingConfiguration?.negativeMarking ?? false
          );
          const aiEval = evalMap[q.questionId];

          return (
            <div
              key={q.questionId}
              className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-mono text-[#C4B5FD] uppercase">
                  Q{idx + 1} · {q.questionType.replace(/_/g, ' ')} · {q.marks} Marks
                </div>
                <div className="flex items-center gap-2.5">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditingQuestion(q)}
                      className="rounded-lg px-2.5 py-1 text-[11px] bg-[#8B5CF6]/15 border border-[#8B5CF6]/45 text-[#C4B5FD] hover:bg-[#8B5CF6]/25 inline-flex items-center gap-1 font-semibold"
                    >
                      <Pencil className="w-3 h-3" />
                      Fix Question / Key
                    </button>
                  )}
                  {objective ? (
                    scored.isAttempted ? (
                      scored.isCorrect ? (
                        <span className="inline-flex items-center gap-1.5 text-[#34D399] font-semibold">
                          <CheckCircle2 className="w-4 h-4" /> Correct (+{scored.marksAwarded})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#FB7185] font-semibold">
                          <XCircle className="w-4 h-4" /> Incorrect ({scored.marksAwarded})
                        </span>
                      )
                    ) : (
                      <span className="text-[#A79BBF]">Skipped</span>
                    )
                  ) : (
                    <span className="text-[#C4B5FD]">Subjective / Marking Scheme Review</span>
                  )}
                </div>
              </div>

              {q.sourceReference && (
                <div className="text-[11px] text-[#34D399] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Verified Source: {q.sourceReference}
                    {q.sourceYear ? ` (${q.sourceYear})` : ''}
                  </span>
                </div>
              )}

              <div className="text-sm sm:text-base text-[#F5F3FF]">
                <MathText text={q.questionText} />
              </div>

              {q.codeSnippet && (
                <pre className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3 text-xs font-mono text-[#C4B5FD] overflow-x-auto">
                  <code>{q.codeSnippet}</code>
                </pre>
              )}

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3.5">
                  <div className="text-[#A79BBF] mb-1">Your Response</div>
                  <div className="text-[#F5F3FF] font-medium whitespace-pre-wrap">
                    {ans?.selectedAnswer || ans?.selectedOptions?.join(', ') || 'Not attempted'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#1D1630] border border-[#8B5CF6]/35 p-3.5">
                  <div className="text-[#C4B5FD] mb-1">Model Answer Key</div>
                  <div className="text-[#F5F3FF] font-medium">
                    <MathText text={sol?.correctAnswer || 'Unlocked upon verification'} />
                  </div>
                </div>
              </div>

              {sol && (
                <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-4 space-y-3 text-xs sm:text-sm">
                  <div className="text-[#E5E0F5] leading-relaxed">
                    <MathText text={sol.explanation} />
                  </div>
                  {sol.solutionSteps && sol.solutionSteps.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-[#2A1F42]/80">
                      <div className="text-xs font-semibold text-[#C4B5FD]">Stepwise Marking Solution</div>
                      <ol className="list-decimal list-inside space-y-1 text-xs text-[#A79BBF]">
                        {sol.solutionSteps.map((step, sIdx) => (
                          <li key={sIdx}>
                            <MathText text={step} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {sol.revisionNote && (
                    <div className="text-xs text-[#C4B5FD] pt-2 border-t border-[#2A1F42]/80">
                      Revision Note: <MathText text={sol.revisionNote} />
                    </div>
                  )}
                </div>
              )}

              {/* Subjective AI Evaluation */}
              {!objective && ans?.selectedAnswer?.trim() && (
                <div className="pt-2 space-y-3">
                  {!aiEval ? (
                    <button
                      type="button"
                      onClick={() => void handleEvaluateSubjective(q)}
                      disabled={evaluatingId === q.questionId}
                      className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-2 text-[#C4B5FD]"
                    >
                      {evaluatingId === q.questionId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
                      )}
                      Evaluate with Gemini Marking Scheme (AI Estimated)
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#8B5CF6]/45 bg-[#1D1630] p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#C4B5FD]">
                          AI-Estimated Marking Scheme Evaluation
                        </span>
                        <span className="font-mono font-bold text-sm text-[#F5F3FF] tabular-nums">
                          {aiEval.estimatedMarks} / {aiEval.maxMarks} ({aiEval.percentage}%)
                        </span>
                      </div>
                      <p className="text-[#E5E0F5] leading-relaxed">{aiEval.stepwiseFeedback}</p>
                      {aiEval.missingPoints.length > 0 && (
                        <div>
                          <div className="text-[#FBBF24] font-semibold mb-1">Missing Key Points</div>
                          <ul className="list-disc list-inside text-[#A79BBF] space-y-0.5">
                            {aiEval.missingPoints.map((mp, mIdx) => (
                              <li key={mIdx}>{mp}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#2A1F42]">
                        <div className="text-[#34D399] font-semibold mb-1">Improved Model Answer</div>
                        <div className="text-[#E5E0F5] leading-relaxed">
                          <MathText text={aiEval.improvedAnswer} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isAdmin && editingQuestion && (
        <QuestionEditorModal
          question={editingQuestion}
          initialSolution={solutions[editingQuestion.questionId] || null}
          adminUid={userId}
          adminEmail={adminEmail}
          onClose={() => setEditingQuestion(null)}
          onSaved={(updatedQ, updatedSol) => {
            onQuestionUpdated?.(updatedQ, updatedSol);
          }}
        />
      )}
    </div>
  );
};
