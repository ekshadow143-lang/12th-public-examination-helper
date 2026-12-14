import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  createStudyPlanWithTasks,
  deleteStudyTask,
  getActiveStudyPlan,
  updateStudyTaskStatus,
} from '../lib/firestoreService';
import type {
  Chapter,
  ChapterProgress,
  StudentProfile,
  StudyPlan,
  StudyTask,
  Subject,
} from '../types/database';

interface StudyPlannerViewProps {
  userId: string;
  subjects: Subject[];
  chapters: Chapter[];
  studentProfile: StudentProfile | null;
  chapterProgress: ChapterProgress[];
  onDataChanged: () => void;
}

export const StudyPlannerView: React.FC<StudyPlannerViewProps> = ({
  userId,
  subjects,
  chapters,
  studentProfile,
  chapterProgress,
  onDataChanged,
}) => {
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const [examDate, setExamDate] = useState(
    studentProfile?.examinationGoals?.examDate || '2027-02-15'
  );
  const [dailyMinutes, setDailyMinutes] = useState(
    studentProfile?.studyPreferences?.dailyStudyGoalMinutes || 120
  );

  const loadPlan = async () => {
    setLoading(true);
    try {
      const data = await getActiveStudyPlan(userId);
      setPlan(data.plan);
      setTasks(data.tasks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlan();
  }, [userId]);

  const handleGenerateSchedule = async () => {
    setGenerating(true);
    try {
      const enrolled = studentProfile?.subjectIds?.length
        ? subjects.filter((s) => studentProfile.subjectIds.includes(s.subjectId))
        : subjects;
      const activeSubjects = enrolled.length > 0 ? enrolled : subjects;
      if (activeSubjects.length === 0) return;

      // Prioritize weak chapters first, then remaining chapters round-robin across 14 days
      const weakIds = new Set(
        chapterProgress.filter((cp) => cp.accuracy < 70).map((cp) => cp.chapterId)
      );

      const candidateChapters = chapters
        .filter((c) => activeSubjects.some((s) => s.subjectId === c.subjectId))
        .sort((a, b) => {
          const aWeak = weakIds.has(a.chapterId) ? 0 : 1;
          const bWeak = weakIds.has(b.chapterId) ? 0 : 1;
          return aWeak - bWeak || a.chapterNumber - b.chapterNumber;
        });

      const taskTypes: StudyTask['taskType'][] = [
        'concept_study',
        'ncert_practice',
        'revision',
        'pyq_drill',
        'mock_exam',
      ];
      const generated: Omit<StudyTask, 'taskId' | 'userId' | 'planId'>[] = [];
      const perTaskMin = Math.max(30, Math.min(90, Math.round(dailyMinutes / 2)));

      for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
        const d = new Date(Date.now() + dayOffset * 86400000).toISOString().slice(0, 10);
        for (let slot = 0; slot < 2; slot++) {
          const idx = (dayOffset * 2 + slot) % Math.max(1, candidateChapters.length);
          const ch = candidateChapters[idx];
          const subj = activeSubjects.find((s) => s.subjectId === ch?.subjectId) || activeSubjects[0];
          const tType =
            dayOffset % 7 === 6 && slot === 1
              ? 'mock_exam'
              : taskTypes[(dayOffset + slot) % 4];
          const labelPrefix =
            tType === 'mock_exam'
              ? 'Timed Mock Test'
              : tType === 'ncert_practice'
              ? 'NCERT Exercises'
              : tType === 'revision'
              ? 'Active Recall Revision'
              : tType === 'pyq_drill'
              ? 'Board PYQ Drill'
              : 'Concept Study';

          generated.push({
            subjectId: subj.subjectId,
            chapterId: ch?.chapterId,
            taskType: tType,
            taskName: `${labelPrefix}: ${subj.subjectName} — ${ch?.chapterName || 'Core Syllabus'}`,
            scheduledDate: d,
            estimatedDuration: perTaskMin,
            completionStatus: 'pending',
          });
        }
      }

      const created = await createStudyPlanWithTasks(
        userId,
        '2026_27',
        examDate,
        dailyMinutes,
        activeSubjects.map((s) => s.subjectId),
        generated
      );
      setPlan(created.plan);
      setTasks(created.tasks);
      onDataChanged();
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (task: StudyTask) => {
    const nextStatus = task.completionStatus === 'completed' ? 'pending' : 'completed';
    await updateStudyTaskStatus(task.taskId, nextStatus);
    setTasks((prev) =>
      prev.map((t) => (t.taskId === task.taskId ? { ...t, completionStatus: nextStatus } : t))
    );
    onDataChanged();
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteStudyTask(taskId);
    setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
    onDataChanged();
  };

  const completedCount = tasks.filter((t) => t.completionStatus === 'completed').length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
          Rolling 14-Day Board Preparation Schedule
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
          Study Planner
        </h1>
        <p className="text-sm text-[#A79BBF] mt-1">
          Build a realistic daily study rhythm prioritizing weak chapters and weekly timed mocks.
        </p>
      </div>

      {/* Generator Bar */}
      <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 grid sm:grid-cols-12 gap-4 items-end">
        <div className="sm:col-span-4 space-y-1.5">
          <label className="text-xs font-medium text-[#C4B5FD]">Target Board Exam Date</label>
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>
        <div className="sm:col-span-4 space-y-1.5">
          <label className="text-xs font-medium text-[#C4B5FD]">Daily Study Target (Minutes)</label>
          <input
            type="number"
            min={30}
            max={480}
            step={15}
            value={dailyMinutes}
            onChange={(e) => setDailyMinutes(Number(e.target.value) || 120)}
            className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>
        <div className="sm:col-span-4">
          <button
            type="button"
            onClick={() => void handleGenerateSchedule()}
            disabled={generating}
            className="w-full btn-primary rounded-xl py-2.5 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {plan ? 'Regenerate 14-Day Plan' : 'Generate 14-Day Plan'}
          </button>
        </div>
      </div>

      {/* Progress Strip */}
      {tasks.length > 0 && (
        <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#C4B5FD] font-semibold">Plan Completion Progress</span>
            <span className="font-mono text-[#F5F3FF] tabular-nums">
              {completedCount} / {tasks.length} tasks ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#0F0B19] overflow-hidden">
            <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {/* Task Schedule */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#A79BBF]">Loading study planner...</div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-10 text-center space-y-2">
          <CalendarDays className="w-7 h-7 text-[#8B5CF6] mx-auto" />
          <p className="text-sm text-[#A79BBF]">
            No active study plan yet. Generate a 14-day schedule above tailored to your Class XII
            subjects.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const done = task.completionStatus === 'completed';
            return (
              <div
                key={task.taskId}
                className={`rounded-xl border p-4 flex items-center justify-between gap-4 transition-all ${
                  done
                    ? 'bg-[#0F0B19] border-[#2A1F42]/70 opacity-75'
                    : 'bg-[#151020] border-[#2A1F42] hover:border-[#8B5CF6]/45'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleToggleTask(task)}
                  className="flex items-start gap-3 text-left min-w-0 flex-1"
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-[#7C6E99] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium ${
                        done ? 'line-through text-[#A79BBF]' : 'text-[#F5F3FF]'
                      }`}
                    >
                      {task.taskName}
                    </div>
                    <div className="text-xs text-[#A79BBF] mt-0.5 flex flex-wrap items-center gap-3 tabular-nums">
                      <span>{task.scheduledDate}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {task.estimatedDuration} min
                      </span>
                      <span>·</span>
                      <span className="capitalize">{task.taskType.replace(/_/g, ' ')}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDeleteTask(task.taskId)}
                  className="p-2 rounded-lg text-[#7C6E99] hover:text-[#FB7185] shrink-0"
                  title="Delete task"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
