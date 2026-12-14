import React, { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  RotateCcw,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  Bookmark,
  Chapter,
  ChapterProgress,
  MistakeEntry,
  QuestionBankStat,
  QuizResult,
  StudentProfile,
  StudentSubjectProgress,
  StudyTask,
  Subject,
} from '../types/database';
import type { AppRoute } from './AppShell';

interface DashboardViewProps {
  userName: string;
  subjects: Subject[];
  chapters: Chapter[];
  bankStats: QuestionBankStat[];
  studentProfile: StudentProfile | null;
  subjectProgress: StudentSubjectProgress[];
  chapterProgress: ChapterProgress[];
  results: QuizResult[];
  mistakes: MistakeEntry[];
  bookmarks: Bookmark[];
  tasks: StudyTask[];
  onNavigate: (route: AppRoute) => void;
  onSelectSubjectForLibrary: (subjectId: string) => void;
  onQuickStartQuiz: (preset: { subjectId?: string; mode: string }) => void;
  onOpenResult: (attemptId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userName,
  subjects,
  chapters,
  bankStats,
  studentProfile,
  subjectProgress,
  chapterProgress,
  results,
  mistakes,
  bookmarks,
  tasks,
  onNavigate,
  onSelectSubjectForLibrary,
  onQuickStartQuiz,
  onOpenResult,
}) => {
  const enrolledIds = studentProfile?.subjectIds || [];
  const visibleSubjects = useMemo(() => {
    if (enrolledIds.length === 0) return subjects;
    const filtered = subjects.filter((s) => enrolledIds.includes(s.subjectId));
    return filtered.length > 0 ? filtered : subjects;
  }, [subjects, enrolledIds]);

  const examDateStr = studentProfile?.examinationGoals?.examDate || '2027-02-15';
  const daysToBoards = useMemo(() => {
    const target = new Date(examDateStr).getTime();
    const diff = Math.ceil((target - Date.now()) / 86400000);
    return Number.isFinite(diff) ? Math.max(0, diff) : 0;
  }, [examDateStr]);

  const overallAccuracy = useMemo(() => {
    const totalAttempted = subjectProgress.reduce((acc, s) => acc + (s.totalQuestionsAttempted || 0), 0);
    const totalCorrect = subjectProgress.reduce((acc, s) => acc + (s.correctAnswers || 0), 0);
    if (totalAttempted === 0) return 0;
    return Number(((totalCorrect / totalAttempted) * 100).toFixed(1));
  }, [subjectProgress]);

  const pendingMistakes = mistakes.filter((m) => m.revisionStatus !== 'resolved').length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingTasks = tasks
    .filter((t) => t.completionStatus !== 'completed' && t.completionStatus !== 'skipped')
    .slice(0, 5);

  const weakChapters = useMemo(() => {
    return chapterProgress
      .filter((cp) => cp.accuracy < 65 || cp.status === 'needs_revision')
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 4);
  }, [chapterProgress]);

  const getSubjectQuestionCount = (subjectId: string) => {
    const stat = bankStats.find((s) => s.scope === 'subject' && s.subjectId === subjectId);
    return stat?.publishedCount ?? stat?.totalQuestions ?? 0;
  };

  const getSubjectName = (subjectId: string) =>
    subjects.find((s) => s.subjectId === subjectId)?.subjectName || subjectId;

  const getChapterName = (chapterId: string) =>
    chapters.find((c) => c.chapterId === chapterId)?.chapterName || chapterId;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
            Class XII Board Dashboard • 2026–27
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
            Welcome back, {userName}
          </h1>
          <p className="text-sm text-[#A79BBF] mt-1">
            Target score: <span className="text-[#F5F3FF] font-semibold tabular-nums">{studentProfile?.examinationGoals?.targetPercentage ?? 90}%</span> · Daily goal:{' '}
            <span className="text-[#F5F3FF] font-semibold tabular-nums">
              {studentProfile?.studyPreferences?.dailyStudyGoalMinutes ?? 120} min
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onQuickStartQuiz({ mode: 'quick_quiz' })}
            className="btn-primary rounded-xl px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
          >
            <Compass className="w-4 h-4" />
            Launch Quick Quiz
          </button>
          <button
            type="button"
            onClick={() => onQuickStartQuiz({ mode: 'full_board_mock' })}
            className="btn-secondary rounded-xl px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
          >
            <Clock className="w-4 h-4 text-[#C4B5FD]" />
            Board Mock Exam
          </button>
        </div>
      </div>

      {/* KPI Band */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="flex items-center justify-between text-xs text-[#A79BBF]">
            <span>Days to 2027 Boards</span>
            <Calendar className="w-4 h-4 text-[#8B5CF6]" />
          </div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-2 tabular-nums">
            {daysToBoards}
          </div>
          <div className="text-xs text-[#7C6E99] mt-1 tabular-nums">Target: {examDateStr}</div>
        </div>

        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="flex items-center justify-between text-xs text-[#A79BBF]">
            <span>Overall Accuracy</span>
            <TrendingUp className="w-4 h-4 text-[#34D399]" />
          </div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-2 tabular-nums">
            {results.length > 0 ? `${overallAccuracy}%` : '—'}
          </div>
          <div className="text-xs text-[#7C6E99] mt-1 tabular-nums">
            Across {results.length} completed {results.length === 1 ? 'quiz' : 'quizzes'}
          </div>
        </div>

        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="flex items-center justify-between text-xs text-[#A79BBF]">
            <span>Pending Mistakes</span>
            <AlertCircle className="w-4 h-4 text-[#FBBF24]" />
          </div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-2 tabular-nums">
            {pendingMistakes}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('revision')}
            className="text-xs text-[#C4B5FD] hover:text-[#F5F3FF] mt-1 inline-flex items-center gap-1"
          >
            Review notebook ({bookmarks.length} bookmarks)
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5">
          <div className="flex items-center justify-between text-xs text-[#A79BBF]">
            <span>Study Consistency</span>
            <Flame className="w-4 h-4 text-[#C4B5FD]" />
          </div>
          <div className="font-display text-3xl font-bold text-[#F5F3FF] mt-2 tabular-nums">
            {studentProfile?.streakDays ?? 1}d
          </div>
          <div className="text-xs text-[#7C6E99] mt-1">
            {upcomingTasks.length} active study {upcomingTasks.length === 1 ? 'task' : 'tasks'}
          </div>
        </div>
      </div>

      {/* Subjects Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#F5F3FF]">
            Your Class XII Subjects
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="text-xs font-medium text-[#C4B5FD] hover:text-[#F5F3FF] inline-flex items-center gap-1"
          >
            Full Curriculum Library
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {visibleSubjects.length === 0 ? (
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-8 text-center space-y-2">
            <BookOpen className="w-7 h-7 text-[#8B5CF6] mx-auto" />
            <h3 className="font-semibold text-[#F5F3FF]">Curriculum not seeded yet</h3>
            <p className="text-sm text-[#A79BBF] max-w-md mx-auto">
              An administrator can initialize the 2026–27 CBSE Class XII subjects and NCERT starter
              question bank from the Admin Console.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleSubjects.map((subject) => {
              const prog = subjectProgress.find((p) => p.subjectId === subject.subjectId);
              const chCount = chapters.filter((c) => c.subjectId === subject.subjectId).length;
              const qCount = getSubjectQuestionCount(subject.subjectId);

              return (
                <div
                  key={subject.subjectId}
                  className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5 hover:border-[#8B5CF6]/50 transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#A79BBF] mb-2">
                      <span className="font-mono text-[#C4B5FD] tabular-nums">
                        CODE {subject.subjectCode}
                      </span>
                      <span className="tabular-nums">{chCount} chapters</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#F5F3FF]">
                      {subject.subjectName}
                    </h3>
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#A79BBF]">Accuracy</span>
                        <span className="text-[#F5F3FF] font-semibold tabular-nums">
                          {prog && prog.totalQuestionsAttempted > 0 ? `${prog.accuracy}%` : 'Not practiced'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#0F0B19] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#8B5CF6]"
                          style={{ width: `${prog?.accuracy ?? 0}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-[#7C6E99] tabular-nums pt-0.5">
                        {qCount} published questions · {prog?.totalQuizzes ?? 0} quizzes taken
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#2A1F42]/80">
                    <button
                      type="button"
                      onClick={() => onSelectSubjectForLibrary(subject.subjectId)}
                      className="flex-1 btn-secondary rounded-lg py-2 text-xs font-medium"
                    >
                      Chapters
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickStartQuiz({ subjectId: subject.subjectId, mode: 'chapter_practice' })
                      }
                      className="flex-1 btn-primary rounded-lg py-2 text-xs font-semibold"
                    >
                      Practice
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Split: Recent Attempts + Study Tasks & Weak Chapters */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent Quiz Results */}
        <div className="lg:col-span-7 rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Recent Quiz & Mock History
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs text-[#C4B5FD] hover:text-[#F5F3FF]"
            >
              View Analytics
            </button>
          </div>

          {results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A1F42] bg-[#0F0B19] p-8 text-center space-y-3">
              <Target className="w-6 h-6 text-[#8B5CF6] mx-auto" />
              <p className="text-sm text-[#A79BBF]">
                No completed quizzes yet. Start a Quick Quiz or Chapter Practice to generate real
                performance analytics.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
              >
                Open Quiz Studio
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#2A1F42]/80">
              {results.slice(0, 6).map((res) => (
                <div
                  key={res.resultId}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F5F3FF] truncate">
                      {getSubjectName(res.subjectId)}
                    </div>
                    <div className="text-xs text-[#A79BBF] tabular-nums mt-0.5">
                      {res.correctCount} correct · {res.incorrectCount} incorrect ·{' '}
                      {Math.max(1, Math.round(res.timeSpent / 60))} min
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-[#F5F3FF]">{res.percentage}%</div>
                      <div className="text-[11px] text-[#A79BBF]">
                        {res.score}/{res.maximumScore}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenResult(res.attemptId)}
                      className="btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Weak Chapters + Upcoming Study Tasks */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Chapters Needing Revision
              </h2>
              <RotateCcw className="w-4 h-4 text-[#C4B5FD]" />
            </div>

            {weakChapters.length === 0 ? (
              <p className="text-xs text-[#A79BBF] leading-relaxed">
                Complete chapter quizzes to automatically detect weak concepts below 65% accuracy.
              </p>
            ) : (
              <div className="space-y-3">
                {weakChapters.map((cp) => (
                  <div
                    key={cp.progressId}
                    className="rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5F3FF] truncate">
                        {getChapterName(cp.chapterId)}
                      </div>
                      <div className="text-[11px] text-[#A79BBF] mt-0.5">
                        {getSubjectName(cp.subjectId)} ·{' '}
                        <span className="text-[#FB7185] tabular-nums">{cp.accuracy}% accuracy</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickStartQuiz({ subjectId: cp.subjectId, mode: 'mixed_revision_quiz' })
                      }
                      className="btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-medium shrink-0"
                    >
                      Drill
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Upcoming Study Plan Tasks
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs text-[#C4B5FD] hover:text-[#F5F3FF]"
              >
                Open Planner
              </button>
            </div>

            {upcomingTasks.length === 0 ? (
              <p className="text-xs text-[#A79BBF]">
                No pending study tasks scheduled. Generate a realistic board schedule in the Study
                Planner.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcomingTasks.map((task) => (
                  <div
                    key={task.taskId}
                    className="rounded-xl border border-[#2A1F42] bg-[#0F0B19] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#7C6E99] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F5F3FF] truncate">
                          {task.taskName}
                        </div>
                        <div className="text-[11px] text-[#A79BBF] tabular-nums">
                          {task.scheduledDate === todayIso ? 'Today' : task.scheduledDate} ·{' '}
                          {task.estimatedDuration} min
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
