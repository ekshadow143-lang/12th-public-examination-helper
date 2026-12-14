import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Loader2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type {
  Chapter,
  ChapterProgress,
  MistakeEntry,
  QuizResult,
  StudentProfile,
  StudentSubjectProgress,
  Subject,
} from '../types/database';

interface WeaknessDiagnosis {
  executiveSummary: string;
  readinessBand: string;
  priorityChapters: Array<{
    subjectName: string;
    chapterTitle: string;
    accuracyPercent: number;
    diagnosis: string;
    actionPlan: string;
  }>;
  errorPatterns: string[];
  sevenDayPlan: Array<{
    day: string;
    focus: string;
    practiceTarget: string;
  }>;
}

interface AnalyticsViewProps {
  subjects: Subject[];
  chapters: Chapter[];
  studentProfile: StudentProfile | null;
  subjectProgress: StudentSubjectProgress[];
  chapterProgress: ChapterProgress[];
  results: QuizResult[];
  mistakes: MistakeEntry[];
  onDrillChapter: (subjectId: string, chapterId: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  subjects,
  chapters,
  studentProfile,
  subjectProgress,
  chapterProgress,
  results,
  mistakes,
  onDrillChapter,
}) => {
  const { offlineMode } = useAuth();
  const isOffline = offlineMode.active;
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [diagnosis, setDiagnosis] = useState<WeaknessDiagnosis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getSubjectName = (id: string) =>
    subjects.find((s) => s.subjectId === id)?.subjectName || id;
  const getChapterName = (id: string) =>
    chapters.find((c) => c.chapterId === id)?.chapterName || id;

  const subjectChartData = useMemo(() => {
    return subjects.map((s) => {
      const prog = subjectProgress.find((p) => p.subjectId === s.subjectId);
      return {
        subject: s.subjectName.slice(0, 12),
        accuracy: prog?.accuracy ?? 0,
        attempted: prog?.totalQuestionsAttempted ?? 0,
      };
    });
  }, [subjects, subjectProgress]);

  const trendData = useMemo(() => {
    return [...results]
      .reverse()
      .slice(-12)
      .map((r, idx) => ({
        attempt: `#${idx + 1}`,
        percentage: r.percentage,
        subject: getSubjectName(r.subjectId),
      }));
  }, [results, subjects]);

  const filteredChapters = useMemo(() => {
    return chapterProgress
      .filter((cp) => (filterSubjectId === 'all' ? true : cp.subjectId === filterSubjectId))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [chapterProgress, filterSubjectId]);

  const overallAccuracy = useMemo(() => {
    const att = subjectProgress.reduce((sum, p) => sum + (p.totalQuestionsAttempted || 0), 0);
    const cor = subjectProgress.reduce((sum, p) => sum + (p.correctAnswers || 0), 0);
    return att > 0 ? Number(((cor / att) * 100).toFixed(1)) : 0;
  }, [subjectProgress]);

  const handleRunAiAnalysis = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await apiRequest<{ analysis: WeaknessDiagnosis }>('/api/ai/weakness-analysis', {
        method: 'POST',
        body: {
          targetExamDate: studentProfile?.examinationGoals?.examDate || '2027-02-15',
          overallAccuracy,
          totalAttempts: results.length,
          subjectBreakdown: subjectProgress.map((sp) => ({
            subjectName: getSubjectName(sp.subjectId),
            accuracy: sp.accuracy,
            attempted: sp.totalQuestionsAttempted,
          })),
          weakChapters: chapterProgress
            .filter((cp) => cp.accuracy < 75)
            .slice(0, 10)
            .map((cp) => ({
              subjectName: getSubjectName(cp.subjectId),
              chapterTitle: getChapterName(cp.chapterId),
              accuracy: cp.accuracy,
              mistakes: mistakes.filter((m) => m.chapterId === cp.chapterId).length,
            })),
          recentMistakes: mistakes.slice(0, 15).map((m) => ({
            subjectName: getSubjectName(m.subjectId),
            chapterTitle: getChapterName(m.chapterId),
            conceptTag: m.mistakeCategory,
            questionType: 'mixed',
          })),
        },
      });
      setDiagnosis(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI weakness analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD]">
            Performance Intelligence
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
            Analytics & AI Weakness Diagnosis
          </h1>
          <p className="text-sm text-[#A79BBF] mt-1">
            Track subject accuracy, attempt trends, chapter mastery, and personalized board
            recommendations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRunAiAnalysis()}
          disabled={analyzing || isOffline}
          className="btn-primary rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {analyzing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          {isOffline ? 'AI Diagnosis Paused (Offline Mode)' : 'Run Gemini Weakness Diagnosis'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-4 text-sm text-[#FDA4AF] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FB7185]" />
          {error}
        </div>
      )}

      {/* AI Diagnosis Panel */}
      {diagnosis && (
        <div className="rounded-2xl border border-[#8B5CF6]/45 bg-[#1D1630] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#C4B5FD]">
              <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
              Gemini 2027 Board Readiness Diagnosis
            </div>
            <span className="font-mono text-xs uppercase text-[#F5F3FF]">
              Readiness: {diagnosis.readinessBand.replace(/_/g, ' ')}
            </span>
          </div>

          <p className="text-sm text-[#E5E0F5] leading-relaxed">{diagnosis.executiveSummary}</p>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#151020] border border-[#2A1F42] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#C4B5FD]">Priority Chapters</div>
              {diagnosis.priorityChapters.map((pc, i) => (
                <div key={i} className="text-xs space-y-1 pb-2.5 border-b border-[#2A1F42]/70 last:border-0">
                  <div className="font-semibold text-[#F5F3FF]">
                    {pc.subjectName} — {pc.chapterTitle}{' '}
                    <span className="text-[#FB7185] font-mono tabular-nums">({pc.accuracyPercent}%)</span>
                  </div>
                  <p className="text-[#A79BBF]">{pc.diagnosis}</p>
                  <p className="text-[#C4B5FD]">Action: {pc.actionPlan}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-[#151020] border border-[#2A1F42] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#C4B5FD]">7-Day Corrective Plan</div>
              <div className="space-y-2">
                {diagnosis.sevenDayPlan.map((d, i) => (
                  <div key={i} className="text-xs flex gap-3">
                    <span className="font-mono text-[#8B5CF6] shrink-0 w-12">{d.day}</span>
                    <div>
                      <div className="text-[#F5F3FF] font-medium">{d.focus}</div>
                      <div className="text-[#A79BBF]">{d.practiceTarget}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Subject Accuracy (%)
            </h2>
            <BarChart3 className="w-4 h-4 text-[#8B5CF6]" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2A1F42" />
                <XAxis dataKey="subject" tick={{ fill: '#A79BBF', fontSize: 11 }} />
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

        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Quiz Score Trend
            </h2>
            <TrendingUp className="w-4 h-4 text-[#34D399]" />
          </div>
          {trendData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-[#A79BBF]">
              Complete quizzes to visualize your score progression over time.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A1F42" />
                  <XAxis dataKey="attempt" tick={{ fill: '#A79BBF', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#A79BBF', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151020',
                      borderColor: '#2A1F42',
                      borderRadius: '0.75rem',
                      color: '#F5F3FF',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="percentage"
                    stroke="#C4B5FD"
                    strokeWidth={2}
                    fill="url(#scoreGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Chapter Mastery Table */}
      <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
            Chapter Mastery Matrix
          </h2>
          <select
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            className="input-dark rounded-xl px-3 py-2 text-xs"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.subjectId} value={s.subjectId}>
                {s.subjectName}
              </option>
            ))}
          </select>
        </div>

        {filteredChapters.length === 0 ? (
          <p className="text-xs text-[#A79BBF] py-6 text-center">
            No chapter progress logged yet. Complete chapter practice sets to populate mastery rows.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2A1F42] text-[#A79BBF]">
                <tr>
                  <th className="py-2.5 pr-4">Chapter</th>
                  <th className="py-2.5 pr-4">Subject</th>
                  <th className="py-2.5 pr-4 text-right">Attempted</th>
                  <th className="py-2.5 pr-4 text-right">Accuracy</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A1F42]/70">
                {filteredChapters.map((cp) => (
                  <tr key={cp.progressId}>
                    <td className="py-3 pr-4 font-medium text-[#F5F3FF]">
                      {getChapterName(cp.chapterId)}
                    </td>
                    <td className="py-3 pr-4 text-[#A79BBF]">{getSubjectName(cp.subjectId)}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#F5F3FF]">
                      {cp.questionsAttempted}
                    </td>
                    <td
                      className={`py-3 pr-4 text-right font-mono tabular-nums font-semibold ${
                        cp.accuracy >= 75
                          ? 'text-[#34D399]'
                          : cp.accuracy < 60
                          ? 'text-[#FB7185]'
                          : 'text-[#FBBF24]'
                      }`}
                    >
                      {cp.accuracy}%
                    </td>
                    <td className="py-3 pr-4 capitalize text-[#C4B5FD]">
                      {cp.status.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDrillChapter(cp.subjectId, cp.chapterId)}
                        className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                      >
                        Practice
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
