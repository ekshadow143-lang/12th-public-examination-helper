import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save, X } from 'lucide-react';
import { getAdminQuestionSolution, updateQuestionAndSolution } from '../lib/firestoreService';
import type { AnswerOption, Difficulty, Question, QuestionSolution } from '../types/database';

interface QuestionEditorModalProps {
  question: Question;
  initialSolution?: QuestionSolution | null;
  adminUid: string;
  adminEmail: string;
  onClose: () => void;
  onSaved: (updatedQuestion: Question, updatedSolution: QuestionSolution) => void;
}

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  question,
  initialSolution,
  adminUid,
  adminEmail,
  onClose,
  onSaved,
}) => {
  const [loadingSol, setLoadingSol] = useState(!initialSolution);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  const [stem, setStem] = useState(question.questionText || '');
  const [codeSnippet, setCodeSnippet] = useState(question.codeSnippet || '');
  const [difficulty, setDifficulty] = useState<Difficulty>(question.difficulty || 'medium');
  const [marks, setMarks] = useState<number>(question.marks || 1);
  const [scopeTag, setScopeTag] = useState<'book_inside' | 'outside_application'>(() =>
    question.tags?.includes('outside_application') ||
    question.textbookCategory === 'competency_textbook'
      ? 'outside_application'
      : 'book_inside'
  );

  const hasOptions = Array.isArray(question.answerOptions) && question.answerOptions.length > 0;
  const [options, setOptions] = useState<AnswerOption[]>(() =>
    hasOptions
      ? question.answerOptions!.map((o) => ({ ...o }))
      : []
  );

  const [correctAnswer, setCorrectAnswer] = useState(initialSolution?.correctAnswer || '');
  const [explanation, setExplanation] = useState(initialSolution?.explanation || '');
  const [whyCorrect, setWhyCorrect] = useState(initialSolution?.whyCorrect || '');
  const [revisionNote, setRevisionNote] = useState(initialSolution?.revisionNote || '');

  useEffect(() => {
    if (initialSolution) {
      setCorrectAnswer(initialSolution.correctAnswer || '');
      setExplanation(initialSolution.explanation || '');
      setWhyCorrect(initialSolution.whyCorrect || '');
      setRevisionNote(initialSolution.revisionNote || '');
      setLoadingSol(false);
      return;
    }

    if (question.questionId.startsWith('qai_live_')) {
      setLoadingSol(false);
      return;
    }

    let cancelled = false;
    setLoadingSol(true);
    getAdminQuestionSolution(question.questionId)
      .then((sol) => {
        if (!cancelled && sol) {
          setCorrectAnswer(sol.correctAnswer || '');
          setExplanation(sol.explanation || '');
          setWhyCorrect(sol.whyCorrect || '');
          setRevisionNote(sol.revisionNote || '');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load existing answer key.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSol(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialSolution, question.questionId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanStem = stem.trim();
    const cleanAnswer = correctAnswer.trim();
    const cleanExplanation = explanation.trim();

    if (cleanStem.length < 5) {
      setError('Question text must be at least 5 characters.');
      return;
    }
    if (!cleanAnswer) {
      setError('Correct answer key is required.');
      return;
    }
    if (cleanExplanation.length < 5) {
      setError('Explanation is required.');
      return;
    }

    const cleanedOptions = hasOptions
      ? options.map((o) => ({ ...o, text: o.text.trim() }))
      : undefined;

    if (cleanedOptions && cleanedOptions.some((o) => !o.text)) {
      setError('All answer options must be non-empty.');
      return;
    }

    setSaving(true);
    try {
      const nextTags = [scopeTag];
      const nextTextbookCategory: Question['textbookCategory'] =
        scopeTag === 'outside_application' ? 'competency_textbook' : 'textbook_concept';

      if (!question.questionId.startsWith('qai_live_')) {
        await updateQuestionAndSolution(
          adminUid,
          adminEmail,
          question.questionId,
          {
            questionText: cleanStem,
            answerOptions: cleanedOptions,
            difficulty,
            marks,
            textbookCategory: nextTextbookCategory,
            codeSnippet: codeSnippet.trim() || undefined,
            tags: nextTags,
          },
          {
            correctAnswer: cleanAnswer,
            explanation: cleanExplanation,
            whyCorrect: whyCorrect.trim() || undefined,
            revisionNote: revisionNote.trim() || undefined,
          }
        );
      }

      const nowIso = new Date().toISOString();
      const updatedQuestion: Question = {
        ...question,
        questionText: cleanStem,
        answerOptions: cleanedOptions,
        difficulty,
        marks,
        textbookCategory: nextTextbookCategory,
        codeSnippet: codeSnippet.trim() || undefined,
        tags: nextTags,
        updatedAt: nowIso,
      };
      const updatedSolution: QuestionSolution = {
        ...(initialSolution || { questionId: question.questionId }),
        questionId: question.questionId,
        correctAnswer: cleanAnswer,
        explanation: cleanExplanation,
        whyCorrect: whyCorrect.trim() || undefined,
        revisionNote: revisionNote.trim() || undefined,
        updatedAt: nowIso,
        updatedBy: adminUid,
      };

      setSavedOk(true);
      onSaved(updatedQuestion, updatedSolution);
      window.setTimeout(() => {
        onClose();
      }, 350);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090711]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSave}
        className="w-full max-w-2xl rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#2A1F42] pb-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#C4B5FD]">
              Admin Question & Answer-Key Fixer
            </p>
            <h3 className="font-display text-lg font-bold text-[#F5F3FF] mt-0.5">
              Edit Question ({question.questionId})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#A79BBF] hover:text-[#F5F3FF] hover:bg-[#1D1630]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-3 text-xs text-[#FDA4AF] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FB7185]" />
            <span>{error}</span>
          </div>
        )}

        {savedOk && (
          <div className="rounded-xl border border-[#34D399]/40 bg-[#34D399]/10 p-3 text-xs text-[#A7F3D0] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34D399]" />
            <span>Question and verified answer key updated immediately.</span>
          </div>
        )}

        {loadingSol ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#A79BBF]">
            <Loader2 className="w-5 h-5 animate-spin text-[#8B5CF6]" />
            <span>Loading verified answer key & explanation...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard / HOTS</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Marks</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={marks}
                  onChange={(e) => setMarks(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Content Scope</label>
                <select
                  value={scopeTag}
                  onChange={(e) =>
                    setScopeTag(e.target.value as 'book_inside' | 'outside_application')
                  }
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                >
                  <option value="book_inside">Book-Inside NCERT</option>
                  <option value="outside_application">Outside / Application / HOTS</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#C4B5FD]">
                Question Stem (supports LaTeX $...$)
              </label>
              <textarea
                rows={3}
                required
                value={stem}
                onChange={(e) => setStem(e.target.value)}
                className="w-full input-dark rounded-xl p-3 text-sm leading-relaxed"
              />
            </div>

            {(question.codeSnippet !== undefined ||
              question.questionType === 'coding' ||
              question.questionType === 'output_prediction') && (
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Code Snippet (Optional)</label>
                <textarea
                  rows={3}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  className="w-full input-dark rounded-xl p-3 text-xs font-mono"
                />
              </div>
            )}

            {hasOptions && (
              <div className="space-y-2">
                <label className="text-xs text-[#C4B5FD]">Answer Options</label>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {options.map((opt, idx) => (
                    <div key={opt.id || idx} className="flex items-center gap-2">
                      <span className="w-7 h-9 rounded-lg bg-[#0F0B19] border border-[#2A1F42] font-mono text-xs font-semibold text-[#C4B5FD] flex items-center justify-center shrink-0">
                        {opt.label}
                      </span>
                      <input
                        type="text"
                        required
                        value={opt.text}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = { ...next[idx], text: e.target.value };
                          setOptions(next);
                        }}
                        className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-[#C4B5FD]">Correct Answer Key</label>
              {hasOptions && question.questionType !== 'multiple_select_mcq' ? (
                <select
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  className="w-full input-dark rounded-xl px-3 py-2 text-sm font-mono"
                >
                  {options.map((o) => (
                    <option key={o.label} value={o.label}>
                      Option {o.label} — {o.text.slice(0, 70)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="e.g. A, or A,C, or exact numeric/model answer"
                  className="w-full input-dark rounded-xl px-3 py-2 text-sm font-mono"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#C4B5FD]">Verified Explanation</label>
              <textarea
                rows={3}
                required
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className="w-full input-dark rounded-xl p-3 text-sm leading-relaxed"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Why Correct (Optional)</label>
                <input
                  type="text"
                  value={whyCorrect}
                  onChange={(e) => setWhyCorrect(e.target.value)}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#C4B5FD]">Revision Takeaway (Optional)</label>
                <input
                  type="text"
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#2A1F42]">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-primary rounded-xl px-5 py-2 text-xs font-semibold inline-flex items-center gap-2"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Question & Key
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
