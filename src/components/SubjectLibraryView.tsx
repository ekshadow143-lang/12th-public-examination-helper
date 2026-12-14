import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Play,
  Search,
} from 'lucide-react';
import { getTextbooks, getUnits } from '../lib/firestoreService';
import type {
  Chapter,
  ChapterProgress,
  QuestionBankStat,
  Subject,
  Textbook,
  Unit,
} from '../types/database';

interface SubjectLibraryViewProps {
  subjects: Subject[];
  chapters: Chapter[];
  bankStats: QuestionBankStat[];
  chapterProgress: ChapterProgress[];
  initialSubjectId?: string | null;
  onStartChapterPractice: (params: {
    subjectId: string;
    chapterIds: string[];
    mode: string;
  }) => void;
}

export const SubjectLibraryView: React.FC<SubjectLibraryViewProps> = ({
  subjects,
  chapters,
  bankStats,
  chapterProgress,
  initialSubjectId,
  onStartChapterPractice,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || subjects[0]?.subjectId || ''
  );
  const [units, setUnits] = useState<Unit[]>([]);
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('all');
  const [loadingMeta, setLoadingMeta] = useState(false);

  useEffect(() => {
    if (initialSubjectId) {
      setSelectedSubjectId(initialSubjectId);
    } else if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].subjectId);
    }
  }, [initialSubjectId, subjects, selectedSubjectId]);

  useEffect(() => {
    if (!selectedSubjectId) return;
    let cancelled = false;
    setLoadingMeta(true);
    Promise.all([getUnits(selectedSubjectId), getTextbooks(selectedSubjectId)])
      .then(([u, t]) => {
        if (!cancelled) {
          setUnits(u);
          setTextbooks(t);
          setSelectedUnitId('all');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUnits([]);
          setTextbooks([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSubjectId]);

  const activeSubject = subjects.find((s) => s.subjectId === selectedSubjectId) || subjects[0];

  const subjectChapters = useMemo(() => {
    if (!activeSubject) return [];
    return chapters
      .filter((c) => c.subjectId === activeSubject.subjectId)
      .filter((c) => (selectedUnitId === 'all' ? true : c.unitId === selectedUnitId))
      .filter((c) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          c.chapterName.toLowerCase().includes(q) ||
          (c.subtopics || []).some((st) => st.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.chapterNumber - b.chapterNumber);
  }, [activeSubject, chapters, selectedUnitId, searchQuery]);

  const getChapterStat = (chapterId: string) =>
    bankStats.find((s) => s.scope === 'chapter' && s.chapterId === chapterId);

  const getSubjectStat = (subjectId: string) =>
    bankStats.find((s) => s.scope === 'subject' && s.subjectId === subjectId);

  const getChapterMastery = (chapterId: string) =>
    chapterProgress.find((cp) => cp.chapterId === chapterId);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
          Database-Driven 2026–27 Syllabus
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
          Subjects, Textbooks & Chapters
        </h1>
        <p className="text-sm text-[#A79BBF] mt-1">
          Browse prescribed NCERT books, chapter weightage, syllabus portions, and start focused
          drills directly from any chapter.
        </p>
      </div>

      {/* Subject Selector Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#2A1F42] pb-4">
        {subjects.map((subj) => {
          const active = activeSubject?.subjectId === subj.subjectId;
          const subStat = getSubjectStat(subj.subjectId);
          return (
            <button
              type="button"
              key={subj.subjectId}
              onClick={() => setSelectedSubjectId(subj.subjectId)}
              className={`rounded-xl px-4 py-2.5 text-left border transition-all ${
                active
                  ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                  : 'bg-[#151020] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40 hover:text-[#F5F3FF]'
              }`}
            >
              <div className="text-xs font-semibold">{subj.subjectName}</div>
              <div className="text-[11px] font-mono text-[#A79BBF] tabular-nums mt-0.5">
                {subj.subjectCode} · {subStat?.publishedCount ?? subStat?.totalQuestions ?? 0} Qs
              </div>
            </button>
          );
        })}
      </div>

      {activeSubject && (
        <>
          {/* Subject Overview Panel */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#C4B5FD] font-mono tabular-nums">
                  <span>CBSE CODE {activeSubject.subjectCode}</span>
                  <span>·</span>
                  <span>
                    {activeSubject.theoryMarks} Theory + {activeSubject.practicalMarks} Practical/IA
                  </span>
                  <span>·</span>
                  <span>{activeSubject.examinationDuration} min exam</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-[#F5F3FF]">
                  {activeSubject.subjectName}
                </h2>
                {activeSubject.description && (
                  <p className="text-sm text-[#A79BBF] leading-relaxed">
                    {activeSubject.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onStartChapterPractice({
                      subjectId: activeSubject.subjectId,
                      chapterIds: [],
                      mode: 'subject_test',
                    })
                  }
                  className="btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Full Subject Test
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartChapterPractice({
                      subjectId: activeSubject.subjectId,
                      chapterIds: [],
                      mode: 'ncert_mode',
                    })
                  }
                  className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#C4B5FD]" />
                  NCERT Practice
                </button>
              </div>
            </div>

            {/* Paper Pattern & Prescribed Books */}
            <div className="grid md:grid-cols-2 gap-4 pt-4 border-t border-[#2A1F42]/80">
              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#C4B5FD] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Question Paper Blueprint
                </div>
                <p className="text-xs text-[#A79BBF] leading-relaxed">
                  {activeSubject.questionPaperPattern || activeSubject.assessmentStructure}
                </p>
              </div>

              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#C4B5FD] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  Prescribed Textbooks ({textbooks.length || (activeSubject.prescribedTextbooks?.length ?? 0)})
                </div>
                <ul className="text-xs text-[#A79BBF] space-y-1">
                  {textbooks.length > 0
                    ? textbooks.map((tb) => (
                        <li key={tb.textbookId}>
                          • {tb.title} ({tb.publisher}, {tb.edition})
                        </li>
                      ))
                    : (activeSubject.prescribedTextbooks || ['NCERT Class XII Prescribed Text']).map(
                        (title, i) => <li key={i}>• {title}</li>
                      )}
                </ul>
              </div>
            </div>

            {activeSubject.syllabusStatus === 'pending_verification' && (
              <div className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/5 px-4 py-3 text-xs text-[#FDE68A] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
                <span>
                  {activeSubject.syllabusReference ||
                    'Provisional 2026–27 CBSE curriculum. Administrators can verify or update deleted portions once the final CBSE 2026–27 circular is published.'}
                </span>
              </div>
            )}
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#7C6E99] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chapters or subtopics..."
                className="w-full input-dark rounded-xl pl-10 pr-4 py-2.5 text-sm"
              />
            </div>

            {units.length > 0 && (
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
                disabled={loadingMeta}
              >
                <option value="all">All Units ({units.length})</option>
                {units.map((u) => (
                  <option key={u.unitId} value={u.unitId}>
                    {u.unitName} {u.marksWeightage ? `(${u.marksWeightage}M)` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Chapters Grid */}
          <div className="grid md:grid-cols-2 gap-4">
            {subjectChapters.map((chapter) => {
              const stat = getChapterStat(chapter.chapterId);
              const mastery = getChapterMastery(chapter.chapterId);
              const qCount = stat?.publishedCount ?? stat?.totalQuestions ?? 0;
              const unitObj = units.find((u) => u.unitId === chapter.unitId);

              return (
                <div
                  key={chapter.chapterId}
                  className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5 hover:border-[#8B5CF6]/50 transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-mono text-[#C4B5FD] tabular-nums">
                          CHAPTER {String(chapter.chapterNumber).padStart(2, '0')}
                          {unitObj ? ` · ${unitObj.unitName}` : ''}
                        </div>
                        <h3 className="font-display text-base font-semibold text-[#F5F3FF] mt-1">
                          {chapter.chapterName}
                        </h3>
                      </div>
                      <span className="text-[11px] font-mono text-[#A79BBF] tabular-nums shrink-0">
                        {qCount} Qs
                      </span>
                    </div>

                    {chapter.subtopics && chapter.subtopics.length > 0 && (
                      <p className="text-xs text-[#A79BBF] leading-relaxed line-clamp-2">
                        {chapter.subtopics.join(' · ')}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#7C6E99] tabular-nums">
                      {chapter.weightageMarks !== undefined && (
                        <span>Est. {chapter.weightageMarks} Marks</span>
                      )}
                      {chapter.estimatedStudyTime !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {chapter.estimatedStudyTime} min study
                        </span>
                      )}
                      {mastery && (
                        <span
                          className={
                            mastery.accuracy >= 75
                              ? 'text-[#34D399]'
                              : mastery.accuracy < 60
                              ? 'text-[#FB7185]'
                              : 'text-[#FBBF24]'
                          }
                        >
                          Mastery {mastery.accuracy}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#2A1F42]/80">
                    <button
                      type="button"
                      onClick={() =>
                        onStartChapterPractice({
                          subjectId: activeSubject.subjectId,
                          chapterIds: [chapter.chapterId],
                          mode: 'chapter_practice',
                        })
                      }
                      className="btn-primary rounded-lg px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      Practice Chapter
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onStartChapterPractice({
                          subjectId: activeSubject.subjectId,
                          chapterIds: [chapter.chapterId],
                          mode: 'full_chapter_test',
                        })
                      }
                      className="btn-secondary rounded-lg px-3 py-2 text-xs font-medium"
                    >
                      Timed Test
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
