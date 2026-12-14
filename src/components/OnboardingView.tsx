import React, { useState } from 'react';
import { Calendar, Check, Clock, GraduationCap, Loader2, Target } from 'lucide-react';
import type { Subject } from '../types/database';

interface OnboardingViewProps {
  subjects: Subject[];
  initialSelectedIds: string[];
  userName: string;
  onComplete: (data: {
    selectedSubjectIds: string[];
    schoolName: string;
    examDate: string;
    dailyStudyGoal: number;
    targetPercentage: number;
    preferredStudyTime: 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible';
  }) => Promise<void>;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  subjects,
  initialSelectedIds,
  userName,
  onComplete,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialSelectedIds.length > 0
      ? initialSelectedIds
      : subjects.map((s) => s.subjectId)
  );
  const [schoolName, setSchoolName] = useState('');
  const [examDate, setExamDate] = useState('2027-02-15');
  const [dailyStudyGoal, setDailyStudyGoal] = useState(120);
  const [targetPercentage, setTargetPercentage] = useState(92);
  const [preferredStudyTime, setPreferredStudyTime] = useState<
    'morning' | 'afternoon' | 'evening' | 'night' | 'flexible'
  >('evening');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSubject = (subjectId: string) => {
    setSelectedIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Select at least one CBSE Class XII subject to continue.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onComplete({
        selectedSubjectIds: selectedIds,
        schoolName: schoolName.trim(),
        examDate,
        dailyStudyGoal,
        targetPercentage,
        preferredStudyTime,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save study profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090711] text-[#F5F3FF] py-12 px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
            <GraduationCap className="w-4 h-4 text-[#8B5CF6]" />
            Session 2026–27 Setup
          </div>
          <h1 className="font-display text-3xl font-bold text-[#F5F3FF]">
            Welcome, {userName || 'Student'}. Configure your board prep workspace.
          </h1>
          <p className="text-sm text-[#A79BBF]">
            Choose your active Class XII subjects and daily target. You can update these anytime.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF]">
              {error}
            </div>
          )}

          {/* Subject Selection */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Select Your CBSE Class XII Subjects
              </h2>
              <span className="text-xs text-[#C4B5FD] tabular-nums">
                {selectedIds.length} of {subjects.length} selected
              </span>
            </div>

            {subjects.length === 0 ? (
              <p className="text-sm text-[#A79BBF]">
                No subjects loaded yet. Ask your administrator to seed the 2026–27 curriculum, or
                continue to explore.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {subjects.map((subject) => {
                  const active = selectedIds.includes(subject.subjectId);
                  return (
                    <button
                      type="button"
                      key={subject.subjectId}
                      onClick={() => toggleSubject(subject.subjectId)}
                      className={`text-left rounded-xl p-4 border transition-all flex items-start justify-between gap-3 ${
                        active
                          ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                          : 'bg-[#0F0B19] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/40'
                      }`}
                    >
                      <div>
                        <div className="font-mono text-[11px] text-[#C4B5FD] tabular-nums">
                          CODE {subject.subjectCode}
                        </div>
                        <div className="font-semibold text-sm text-[#F5F3FF] mt-0.5">
                          {subject.subjectName}
                        </div>
                        <div className="text-xs text-[#A79BBF] mt-1 tabular-nums">
                          {subject.theoryMarks} Theory + {subject.practicalMarks} Practical/IA
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          active
                            ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                            : 'border-[#2A1F42]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Goals & Preferences */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 grid sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Target Board Exam Date
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                Target Board Percentage ({targetPercentage}%)
              </label>
              <input
                type="range"
                min={60}
                max={100}
                value={targetPercentage}
                onChange={(e) => setTargetPercentage(Number(e.target.value))}
                className="w-full accent-[#8B5CF6] mt-2"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Daily Study Goal (Minutes)
              </label>
              <input
                type="number"
                min={30}
                max={600}
                step={15}
                value={dailyStudyGoal}
                onChange={(e) => setDailyStudyGoal(Number(e.target.value))}
                className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#C4B5FD]">Preferred Study Slot</label>
              <select
                value={preferredStudyTime}
                onChange={(e) =>
                  setPreferredStudyTime(
                    e.target.value as 'morning' | 'afternoon' | 'evening' | 'night' | 'flexible'
                  )
                }
                className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="night">Late Night</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-[#C4B5FD]">School Name (Optional)</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="e.g. Kendriya Vidyalaya / CBSE Senior Secondary School"
                className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary rounded-xl px-7 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Launch Study Workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
