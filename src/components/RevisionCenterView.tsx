import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark as BookmarkIcon,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../lib/apiClient';
import {
  getFlashcardsAndProgress,
  getQuestionsByIds,
  recordFlashcardReview,
  saveAiFlashcards,
  toggleBookmark,
  updateMistakeEntry,
} from '../lib/firestoreService';
import type {
  Bookmark,
  Chapter,
  Flashcard,
  MistakeCategory,
  MistakeEntry,
  Question,
  StudentFlashcardProgress,
  Subject,
} from '../types/database';
import { MathText } from './MathText';

interface RevisionCenterViewProps {
  userId: string;
  subjects: Subject[];
  chapters: Chapter[];
  mistakes: MistakeEntry[];
  bookmarks: Bookmark[];
  onDataChanged: () => void;
}

export const RevisionCenterView: React.FC<RevisionCenterViewProps> = ({
  userId,
  subjects,
  chapters,
  mistakes,
  bookmarks,
  onDataChanged,
}) => {
  const { offlineMode } = useAuth();
  const isOffline = offlineMode.active;
  const [tab, setTab] = useState<'mistakes' | 'bookmarks' | 'flashcards'>('mistakes');
  const [questionMap, setQuestionMap] = useState<Record<string, Question>>({});
  const [mistakeFilter, setMistakeFilter] = useState<'all' | 'pending' | 'resolved'>('pending');

  // Flashcards state
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [fcProgress, setFcProgress] = useState<Record<string, StudentFlashcardProgress>>({});
  const [fcSubjectId, setFcSubjectId] = useState<string>(subjects[0]?.subjectId || '');
  const [fcChapterId, setFcChapterId] = useState<string>('');
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loadingFc, setLoadingFc] = useState(false);
  const [generatingFc, setGeneratingFc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate referenced questions for mistakes & bookmarks
  useEffect(() => {
    const ids = Array.from(
      new Set([
        ...mistakes.map((m) => m.questionId),
        ...bookmarks.map((b) => b.questionId),
      ])
    ).slice(0, 80);
    if (ids.length === 0) return;
    getQuestionsByIds(ids)
      .then((qs) => {
        const map: Record<string, Question> = {};
        qs.forEach((q) => {
          map[q.questionId] = q;
        });
        setQuestionMap(map);
      })
      .catch(() => {});
  }, [mistakes, bookmarks]);

  // Load flashcards
  useEffect(() => {
    let cancelled = false;
    setLoadingFc(true);
    getFlashcardsAndProgress(userId)
      .then(({ flashcards: cards, progress }) => {
        if (!cancelled) {
          setFlashcards(cards);
          setFcProgress(progress);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingFc(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === fcSubjectId),
    [chapters, fcSubjectId]
  );

  useEffect(() => {
    if (subjectChapters.length > 0 && !subjectChapters.some((c) => c.chapterId === fcChapterId)) {
      setFcChapterId(subjectChapters[0].chapterId);
    }
  }, [subjectChapters, fcChapterId]);

  const getSubjectName = (id: string) =>
    subjects.find((s) => s.subjectId === id)?.subjectName || id;
  const getChapterName = (id: string) =>
    chapters.find((c) => c.chapterId === id)?.chapterName || id;

  const filteredMistakes = mistakes.filter((m) =>
    mistakeFilter === 'all'
      ? true
      : mistakeFilter === 'resolved'
      ? m.revisionStatus === 'resolved'
      : m.revisionStatus !== 'resolved'
  );

  const visibleFlashcards = useMemo(() => {
    if (!fcSubjectId) return flashcards;
    const bySub = flashcards.filter((c) => c.subjectId === fcSubjectId);
    return bySub.length > 0 ? bySub : flashcards;
  }, [flashcards, fcSubjectId]);

  const currentCard = visibleFlashcards[activeCardIdx] || visibleFlashcards[0];

  const handleRateCard = async (confidence: number) => {
    if (!currentCard) return;
    const prev = fcProgress[currentCard.flashcardId];
    const updated = await recordFlashcardReview(
      userId,
      currentCard.flashcardId,
      confidence,
      prev?.repetitionCount ?? 0
    );
    setFcProgress((p) => ({ ...p, [currentCard.flashcardId]: updated }));
    setFlipped(false);
    setActiveCardIdx((i) => (i + 1) % Math.max(1, visibleFlashcards.length));
  };

  const handleGenerateAiFlashcards = async () => {
    const subj = subjects.find((s) => s.subjectId === fcSubjectId);
    const ch = chapters.find((c) => c.chapterId === fcChapterId) || subjectChapters[0];
    if (!subj || !ch) return;

    setError(null);
    setGeneratingFc(true);
    try {
      const res = await apiRequest<{
        flashcards: Array<{
          front: string;
          back: string;
          hint?: string;
          formulaOrRule?: string;
        }>;
      }>('/api/ai/generate-flashcards', {
        method: 'POST',
        body: {
          subjectName: subj.subjectName,
          subjectCode: subj.subjectCode,
          chapterTitle: ch.chapterName,
          count: 5,
        },
      });
      const saved = await saveAiFlashcards(
        userId,
        subj.subjectId,
        ch.chapterId,
        res.flashcards.map((c) => ({
          front: c.front,
          back: c.back,
          explanation: c.formulaOrRule || c.hint,
        }))
      );
      setFlashcards((prev) => [...saved, ...prev]);
      setActiveCardIdx(0);
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate flashcards.');
    } finally {
      setGeneratingFc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
          Active Recall & Error Correction
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
          Revision Center
        </h1>
        <p className="text-sm text-[#A79BBF] mt-1">
          Eliminate recurring board mistakes, revisit saved questions, and practice spaced-repetition
          flashcards.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#2A1F42] pb-3">
        {[
          { id: 'mistakes' as const, label: `Mistake Notebook (${mistakes.length})` },
          { id: 'bookmarks' as const, label: `Saved Bookmarks (${bookmarks.length})` },
          { id: 'flashcards' as const, label: `Flashcards (${flashcards.length})` },
        ].map((t) => (
          <button
            type="button"
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
              tab === t.id
                ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                : 'bg-[#151020] border-[#2A1F42] text-[#A79BBF] hover:text-[#F5F3FF]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FB7185]" />
          {error}
        </div>
      )}

      {/* MISTAKE NOTEBOOK */}
      {tab === 'mistakes' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['pending', 'resolved', 'all'] as const).map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => setMistakeFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs capitalize border ${
                  mistakeFilter === st
                    ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                    : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredMistakes.length === 0 ? (
            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-10 text-center text-sm text-[#A79BBF]">
              No mistakes in this view. Incorrect objective answers from quizzes are logged here
              automatically.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredMistakes.map((m) => {
                const q = questionMap[m.questionId];
                return (
                  <div
                    key={m.mistakeId}
                    className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A79BBF]">
                      <span>
                        {getSubjectName(m.subjectId)} · {getChapterName(m.chapterId)}
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          value={m.mistakeCategory}
                          onChange={(e) => {
                            void updateMistakeEntry(m.mistakeId, {
                              mistakeCategory: e.target.value as MistakeCategory,
                            }).then(onDataChanged);
                          }}
                          className="input-dark rounded-lg px-2.5 py-1 text-xs"
                        >
                          <option value="conceptual_gap">Conceptual Gap</option>
                          <option value="calculation_error">Calculation Error</option>
                          <option value="misread_question">Misread Question</option>
                          <option value="formula_forgot">Formula / Rule Forgot</option>
                          <option value="time_pressure">Time Pressure</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus =
                              m.revisionStatus === 'resolved' ? 'pending' : 'resolved';
                            void updateMistakeEntry(m.mistakeId, {
                              revisionStatus: nextStatus,
                            }).then(onDataChanged);
                          }}
                          className={`rounded-lg px-3 py-1 text-xs font-semibold border inline-flex items-center gap-1 ${
                            m.revisionStatus === 'resolved'
                              ? 'bg-[#34D399]/15 border-[#34D399]/40 text-[#34D399]'
                              : 'btn-secondary'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {m.revisionStatus === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                        </button>
                      </div>
                    </div>

                    <div className="text-sm text-[#F5F3FF]">
                      <MathText text={q?.questionText || `Question ID: ${m.questionId}`} />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-[#0F0B19] border border-[#2A1F42] p-3">
                        <span className="text-[#FB7185] block mb-0.5">Your Mistake</span>
                        <span className="text-[#F5F3FF]">{m.selectedAnswer || '—'}</span>
                      </div>
                      <div className="rounded-lg bg-[#1D1630] border border-[#8B5CF6]/35 p-3">
                        <span className="text-[#34D399] block mb-0.5">Correct Key</span>
                        <span className="text-[#F5F3FF]">{m.correctAnswer || '—'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BOOKMARKS */}
      {tab === 'bookmarks' && (
        <div className="space-y-4">
          {bookmarks.length === 0 ? (
            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-10 text-center space-y-2">
              <BookmarkIcon className="w-6 h-6 text-[#8B5CF6] mx-auto" />
              <p className="text-sm text-[#A79BBF]">
                No bookmarked questions yet. Tap the bookmark icon during any quiz to save tricky
                problems.
              </p>
            </div>
          ) : (
            bookmarks.map((bm) => {
              const q = questionMap[bm.questionId];
              return (
                <div
                  key={bm.bookmarkId}
                  className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-5 flex items-start justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="text-xs text-[#C4B5FD]">
                      {getSubjectName(bm.subjectId)} · {getChapterName(bm.chapterId)}
                    </div>
                    <div className="text-sm text-[#F5F3FF]">
                      <MathText text={q?.questionText || `Saved Question (${bm.questionId})`} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void toggleBookmark(
                        userId,
                        bm.questionId,
                        bm.subjectId,
                        bm.chapterId
                      ).then(onDataChanged);
                    }}
                    className="p-2 rounded-lg border border-[#2A1F42] text-[#A79BBF] hover:text-[#FB7185] shrink-0"
                    title="Remove bookmark"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* FLASHCARDS */}
      {tab === 'flashcards' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-5 flex flex-wrap items-end gap-3 justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-[#C4B5FD]">Subject</label>
                <select
                  value={fcSubjectId}
                  onChange={(e) => {
                    setFcSubjectId(e.target.value);
                    setActiveCardIdx(0);
                    setFlipped(false);
                  }}
                  className="input-dark rounded-xl px-3 py-2 text-xs"
                >
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.subjectName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#C4B5FD]">Chapter for AI Deck</label>
                <select
                  value={fcChapterId}
                  onChange={(e) => setFcChapterId(e.target.value)}
                  className="input-dark rounded-xl px-3 py-2 text-xs max-w-xs"
                >
                  {subjectChapters.map((c) => (
                    <option key={c.chapterId} value={c.chapterId}>
                      {c.chapterName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateAiFlashcards()}
              disabled={generatingFc || isOffline}
              className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generatingFc ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isOffline ? 'AI Flashcards Paused (Offline Mode)' : 'Generate AI Flashcards'}
            </button>
          </div>

          {loadingFc ? (
            <div className="py-12 text-center text-sm text-[#A79BBF]">Loading flashcards...</div>
          ) : !currentCard ? (
            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-10 text-center space-y-2">
              <Layers className="w-6 h-6 text-[#8B5CF6] mx-auto" />
              <p className="text-sm text-[#A79BBF]">
                No flashcards yet for this subject. Generate an AI active-recall deck above.
              </p>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="flex items-center justify-between text-xs text-[#A79BBF] tabular-nums">
                <span>
                  Card {(activeCardIdx % visibleFlashcards.length) + 1} of{' '}
                  {visibleFlashcards.length}
                </span>
                <span>{getChapterName(currentCard.chapterId)}</span>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="w-full min-h-[240px] text-left rounded-2xl border border-[#8B5CF6]/40 bg-[#151020] p-8 flex flex-col justify-between gap-6 hover:border-[#8B5CF6] transition-all violet-glow"
              >
                <div className="text-xs font-mono uppercase tracking-wider text-[#C4B5FD]">
                  {flipped ? 'Model Answer & Concept' : 'Active Recall Prompt (Click to Reveal)'}
                </div>
                <div className="text-base sm:text-lg text-[#F5F3FF] leading-relaxed">
                  <MathText text={flipped ? currentCard.back : currentCard.front} />
                </div>
                {flipped && currentCard.explanation && (
                  <div className="text-xs text-[#A79BBF] pt-3 border-t border-[#2A1F42]">
                    <MathText text={currentCard.explanation} />
                  </div>
                )}
                <div className="text-[11px] text-[#7C6E99] inline-flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5" />
                  Tap card to flip
                </div>
              </button>

              {flipped && (
                <div className="rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-4 space-y-2.5">
                  <div className="text-xs text-[#A79BBF] text-center">
                    Rate your recall confidence to schedule next spaced-repetition review:
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[
                      { val: 1, label: '1 · Again (1d)' },
                      { val: 2, label: '2 · Hard (1d)' },
                      { val: 3, label: '3 · Good (3d)' },
                      { val: 4, label: '4 · Easy (7d)' },
                      { val: 5, label: '5 · Mastered (14d)' },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.val}
                        onClick={() => void handleRateCard(opt.val)}
                        className="btn-secondary rounded-lg py-2 px-1 text-[11px] font-medium hover:border-[#8B5CF6]"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
