import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  BookPlus,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Loader2,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { normalizeGeminiQuestionCandidate } from '../lib/aiNormalizer';
import { testFirestoreConnection } from '../lib/firebase';
import {
  bulkSaveValidatedQuestions,
  bulkSetLegacyQuestionsVisibility,
  createQuestionWithSolution,
  getAdminOverviewData,
  getAdminQuestionSolution,
  queryQuestions,
  recomputeQuestionBankStats,
  resolveQuestionReport,
  updateAppConfigSettings,
  updateQuestionVerification,
  upsertChapter,
  upsertSubject,
  grantOrRevokeAdminRole,
} from '../lib/firestoreService';
import {
  isLegacyQuestionsHidden,
  subscribeLegacyVisibility,
} from '../lib/offlineStore';
import {
  DEFAULT_SESSION_ID,
  isOfficialVerifiedQuestion,
  LEGACY_BANK_COUNT,
  OFFICIAL_VERIFIED_COUNT,
  runSeedDatabase,
  SEED_QUESTIONS,
  SEED_SUBJECT_QUESTION_COUNTS,
  syncSubjectBankToFirestore,
} from '../lib/seedData';
import { computeFastHash, extractTokenSignature, generateStableId, normalizeStemText, sanitizeId } from '../lib/validation';
import type {
  AdminLog,
  AppConfig,
  Chapter,
  Difficulty,
  Question,
  QuestionBankStat,
  QuestionReport,
  QuestionSolution,
  QuestionType,
  SourceType,
  Subject,
  UserAccount,
} from '../types/database';
import { MathText } from './MathText';
import { QuestionEditorModal } from './QuestionEditorModal';

interface AdminConsoleViewProps {
  adminUid: string;
  adminEmail: string;
  subjects: Subject[];
  chapters: Chapter[];
  bankStats: QuestionBankStat[];
  appConfig: AppConfig | null;
  onRefreshAll: () => Promise<void>;
  onLockAdmin?: () => void;
}

type AdminTab =
  | 'pipeline'
  | 'questions'
  | 'studio'
  | 'curriculum'
  | 'import'
  | 'governance'
  | 'health';

interface SystemHealthResponse {
  checkedAt: string;
  overallStatus: string;
  runtime: string;
  nodeVersion: string;
  geminiModel: string;
  project: {
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
  };
  services: Record<
    string,
    { status: string; latencyMs?: number; detail: string; model?: string }
  >;
  envChecklist: Array<{ key: string; present: boolean; required: boolean }>;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  adminUid,
  adminEmail,
  subjects,
  chapters,
  bankStats,
  appConfig,
  onRefreshAll,
  onLockAdmin,
}) => {
  const [tab, setTab] = useState<AdminTab>('pipeline');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // ---- TAB 1: BULK AI PIPELINE ----
  const [pipeSubjectId, setPipeSubjectId] = useState<string>(subjects[0]?.subjectId || '');
  const [pipeChapterId, setPipeChapterId] = useState<string>('all');
  const [pipeMode, setPipeMode] = useState<'weighted_subject' | 'weighted_all' | 'custom'>('weighted_all');
  const [pipeMcqOnly, setPipeMcqOnly] = useState<boolean>(true);
  const [pipeMcqScope, setPipeMcqScope] = useState<'balanced_mix' | 'book_inside' | 'outside_application'>('balanced_mix');
  const [pipeBatches, setPipeBatches] = useState<number>(10);
  const [pipeBatchSize, setPipeBatchSize] = useState<number>(10);
  const [pipeAutoPublish, setPipeAutoPublish] = useState<boolean>(true);
  const [pipeRunning, setPipeRunning] = useState<boolean>(false);
  const [pipePaused, setPipePaused] = useState<boolean>(false);
  const pipePausedRef = useRef(false);
  const pipeStopRef = useRef(false);
  const [pipeStats, setPipeStats] = useState({
    completedBatches: 0,
    totalBatches: 0,
    saved: 0,
    autoValidated: 0,
    needsReview: 0,
    duplicates: 0,
    rejected: 0,
    currentLabel: '',
  });
  const [seeding, setSeeding] = useState(false);
  const [syncingSubjectId, setSyncingSubjectId] = useState<string | null>(null);
  const [syncProgressMsg, setSyncProgressMsg] = useState<string>('');
  const [recomputing, setRecomputing] = useState(false);

  // ---- TAB 2: QUESTION BANK REVIEW ----
  const [qFilterSubject, setQFilterSubject] = useState<string>(subjects[0]?.subjectId || '');
  const [qFilterChapter, setQFilterChapter] = useState<string>('all');
  const [qFilterStatus, setQFilterStatus] = useState<
    'all' | 'published' | 'pending_review' | 'draft' | 'archived'
  >('all');
  const [qFilterBankTier, setQFilterBankTier] = useState<
    'all' | 'official_verified' | 'legacy_bank'
  >('official_verified');
  const [legacyHidden, setLegacyHidden] = useState<boolean>(() => isLegacyQuestionsHidden());
  const [togglingLegacy, setTogglingLegacy] = useState(false);
  const [qSearchText, setQSearchText] = useState<string>('');
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [loadingBankQs, setLoadingBankQs] = useState(false);
  const [expandedSol, setExpandedSol] = useState<Record<string, QuestionSolution | null>>({});
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  useEffect(() => {
    return subscribeLegacyVisibility((hidden) => {
      setLegacyHidden(hidden);
    });
  }, []);

  // ---- TAB 3: MANUAL QUESTION STUDIO ----
  const [studioSubjectId, setStudioSubjectId] = useState<string>(subjects[0]?.subjectId || '');
  const [studioChapterId, setStudioChapterId] = useState<string>('');
  const [studioType, setStudioType] = useState<QuestionType>('single_choice_mcq');
  const [studioSource, setStudioSource] = useState<SourceType>('ncert_textbook');
  const [studioDifficulty, setStudioDifficulty] = useState<Difficulty>('medium');
  const [studioMarks, setStudioMarks] = useState<number>(1);
  const [studioStem, setStudioStem] = useState('');
  const [studioCode, setStudioCode] = useState('');
  const [studioOpts, setStudioOpts] = useState(['', '', '', '']);
  const [studioCorrect, setStudioCorrect] = useState('A');
  const [studioExplanation, setStudioExplanation] = useState('');
  const [studioRevisionNote, setStudioRevisionNote] = useState('');
  const [savingStudio, setSavingStudio] = useState(false);

  // ---- TAB 4: CURRICULUM CRUD ----
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubType, setNewSubType] = useState<'core' | 'language' | 'elective'>('core');
  const [newSubTheory, setNewSubTheory] = useState(70);
  const [newSubPractical, setNewSubPractical] = useState(30);
  const [newChSubjectId, setNewChSubjectId] = useState<string>(subjects[0]?.subjectId || '');
  const [newChNum, setNewChNum] = useState(1);
  const [newChName, setNewChName] = useState('');
  const [newChSubtopics, setNewChSubtopics] = useState('');
  const [savingCurriculum, setSavingCurriculum] = useState(false);

  // ---- TAB 5: IMPORT ----
  const [importSubjectId, setImportSubjectId] = useState<string>(subjects[0]?.subjectId || '');
  const [importChapterId, setImportChapterId] = useState<string>('');
  const [importSourceLabel, setImportSourceLabel] = useState('NCERT / Official Paper Upload');
  const [importRawText, setImportRawText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importBase64, setImportBase64] = useState<string | undefined>(undefined);
  const [importMime, setImportMime] = useState<string>('text/plain');
  const [importing, setImporting] = useState(false);
  const [stagedQuestions, setStagedQuestions] = useState<Record<string, unknown>[]>([]);

  // ---- TAB 6: GOVERNANCE & CONFIG ----
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [reportsList, setReportsList] = useState<QuestionReport[]>([]);
  const [logsList, setLogsList] = useState<AdminLog[]>([]);
  const [loadingGov, setLoadingGov] = useState(false);
  const [cfgBanner, setCfgBanner] = useState(appConfig?.announcementBanner || '');
  const [cfgMaintenance, setCfgMaintenance] = useState(Boolean(appConfig?.maintenanceMode));
  const [cfgMaxViolations, setCfgMaxViolations] = useState(
    appConfig?.examSecurityDefaults?.maxViolationsBeforeAutoSubmit ?? 5
  );
  const [savingCfg, setSavingCfg] = useState(false);

  // ---- TAB 7: SYSTEM HEALTH ----
  const [healthData, setHealthData] = useState<SystemHealthResponse | null>(null);
  const [clientFsProbe, setClientFsProbe] = useState<{
    connected: boolean;
    latencyMs: number;
    error?: string;
  } | null>(null);
  const [probingHealth, setProbingHealth] = useState(false);

  useEffect(() => {
    if (subjects.length > 0) {
      if (!pipeSubjectId) setPipeSubjectId(subjects[0].subjectId);
      if (!qFilterSubject) setQFilterSubject(subjects[0].subjectId);
      if (!studioSubjectId) setStudioSubjectId(subjects[0].subjectId);
      if (!newChSubjectId) setNewChSubjectId(subjects[0].subjectId);
      if (!importSubjectId) setImportSubjectId(subjects[0].subjectId);
    }
  }, [subjects, pipeSubjectId, qFilterSubject, studioSubjectId, newChSubjectId, importSubjectId]);

  const pipeChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === pipeSubjectId),
    [chapters, pipeSubjectId]
  );
  const studioChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === studioSubjectId),
    [chapters, studioSubjectId]
  );
  const importChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === importSubjectId),
    [chapters, importSubjectId]
  );

  useEffect(() => {
    if (studioChapters.length > 0 && !studioChapters.some((c) => c.chapterId === studioChapterId)) {
      setStudioChapterId(studioChapters[0].chapterId);
    }
  }, [studioChapters, studioChapterId]);

  useEffect(() => {
    if (importChapters.length > 0 && !importChapters.some((c) => c.chapterId === importChapterId)) {
      setImportChapterId(importChapters[0].chapterId);
    }
  }, [importChapters, importChapterId]);

  const qFilterChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subjectId === qFilterSubject)
        .sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters, qFilterSubject]
  );

  const filteredBankQuestions = useMemo(() => {
    const term = qSearchText.trim().toLowerCase();
    return bankQuestions.filter((q) => {
      if (qFilterChapter !== 'all' && q.chapterId !== qFilterChapter) return false;
      if (!term) return true;
      return (
        q.questionText.toLowerCase().includes(term) ||
        (q.chapterName || '').toLowerCase().includes(term) ||
        (q.concept || '').toLowerCase().includes(term) ||
        (q.tags || []).some((t) => t.toLowerCase().includes(term))
      );
    });
  }, [bankQuestions, qFilterChapter, qSearchText]);

  const loadQuestionsTab = async () => {
    if (!qFilterSubject) return;
    setLoadingBankQs(true);
    try {
      const qs = await queryQuestions({
        subjectId: qFilterSubject,
        publicationStatus: qFilterStatus,
        bankTier: qFilterBankTier,
        includeUnpublished: true,
        pageSize: 2500,
      });
      setBankQuestions(qs);
    } finally {
      setLoadingBankQs(false);
    }
  };

  const handleToggleLegacyVisibility = async (hide: boolean) => {
    setTogglingLegacy(true);
    setBanner(null);
    setSyncProgressMsg(
      hide
        ? 'Hiding all previous/legacy questions across the platform...'
        : 'Restoring previous/legacy questions...'
    );
    try {
      const res = await bulkSetLegacyQuestionsVisibility(
        adminUid,
        adminEmail,
        hide,
        (msg) => setSyncProgressMsg(msg)
      );
      await onRefreshAll();
      if (tab === 'questions') await loadQuestionsTab();
      setBanner({
        type: 'ok',
        msg: hide
          ? `Previous/legacy questions are now HIDDEN (${
              res.mode === 'cloud' && res.updatedCloud > 0
                ? `${res.updatedCloud} archived in Cloud Firestore + `
                : ''
            }local fail-safe filter active). Students now see only the ${OFFICIAL_VERIFIED_COUNT} source-verified NCERT, Exemplar & CBSE PYQ questions.`
          : `Previous/legacy questions are now VISIBLE again (${
              res.mode === 'cloud' && res.updatedCloud > 0
                ? `${res.updatedCloud} restored in Cloud Firestore + `
                : ''
            }local filter updated).`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to update legacy question visibility.',
      });
    } finally {
      setTogglingLegacy(false);
      setSyncProgressMsg('');
    }
  };

  useEffect(() => {
    if (tab === 'questions') void loadQuestionsTab();
    if (tab === 'governance') {
      setLoadingGov(true);
      getAdminOverviewData()
        .then((d) => {
          setUsersList(d.users);
          setReportsList(d.reports);
          setLogsList(d.logs);
        })
        .finally(() => setLoadingGov(false));
    }
    if (tab === 'health') {
      void runSystemHealthProbe();
    }
  }, [tab, qFilterSubject, qFilterStatus, qFilterBankTier, legacyHidden]);

  const runSystemHealthProbe = async () => {
    setProbingHealth(true);
    setBanner(null);
    try {
      const [backend, clientFs] = await Promise.all([
        apiRequest<SystemHealthResponse>('/api/admin/system-health', { method: 'GET' }),
        testFirestoreConnection(),
      ]);
      setHealthData(backend);
      setClientFsProbe(clientFs);
    } catch (err) {
      setBanner({
        type: 'err',
        msg: err instanceof Error ? err.message : 'System health probe failed.',
      });
    } finally {
      setProbingHealth(false);
    }
  };

  const handleSeedBaseline = async () => {
    setSeeding(true);
    setSyncProgressMsg(`Checking & syncing ${SEED_QUESTIONS.length.toLocaleString()} curated MCQs to Firestore...`);
    setBanner(null);
    try {
      const res = await runSeedDatabase(adminUid, (_pct, msg) => {
        setSyncProgressMsg(msg);
      });
      await onRefreshAll();
      setBanner({
        type: 'ok',
        msg: `Cloud sync complete: ${res.questionsSeeded.toLocaleString()} verified MCQs across ${res.subjectsSeeded} subjects & ${res.chaptersSeeded} chapters (+${res.newlyWritten.toLocaleString()} newly uploaded, ${res.alreadySynced.toLocaleString()} already synced).`,
      });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Cloud sync failed.' });
    } finally {
      setSeeding(false);
      setSyncProgressMsg('');
    }
  };

  const handleSyncSingleSubject = async (subjectId: string, subjectName: string) => {
    setSyncingSubjectId(subjectId);
    setSyncProgressMsg(`Checking ${subjectName} in Cloud Firestore...`);
    setBanner(null);
    try {
      const res = await syncSubjectBankToFirestore(adminUid, subjectId, (_pct, msg) => {
        setSyncProgressMsg(msg);
      });
      await onRefreshAll();
      setBanner({
        type: 'ok',
        msg: `${subjectName} Cloud Sync complete: ${res.totalInBank.toLocaleString()} verified MCQs ready (+${res.newlyWritten.toLocaleString()} uploaded, ${res.alreadySynced.toLocaleString()} already synced).`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        msg: err instanceof Error ? err.message : `${subjectName} sync failed.`,
      });
    } finally {
      setSyncingSubjectId(null);
      setSyncProgressMsg('');
    }
  };

  const handleRecomputeAllStats = async () => {
    setRecomputing(true);
    setBanner(null);
    try {
      for (const s of subjects) {
        await recomputeQuestionBankStats(s.subjectId, DEFAULT_SESSION_ID);
      }
      await onRefreshAll();
      setBanner({ type: 'ok', msg: 'Question bank stats recomputed across all active subjects.' });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Recompute failed.' });
    } finally {
      setRecomputing(false);
    }
  };

  const handleRunBulkPipeline = async () => {
    const targetSubjects =
      pipeMode === 'weighted_all'
        ? subjects
        : subjects.filter((s) => s.subjectId === pipeSubjectId);

    if (targetSubjects.length === 0) {
      setBanner({ type: 'err', msg: 'Select a subject before starting the bulk MCQ pipeline.' });
      return;
    }

    const batchSize = Math.min(15, Math.max(2, Math.floor(pipeBatchSize) || 10));

    // Build chapter-size weighted batch queue (bigger chapters with higher targetQuestionQuota
    // get proportionally more batches until reaching 1,000 MCQs per subject).
    interface BatchTask {
      subject: Subject;
      chapter: Chapter;
      scope: 'balanced_mix' | 'book_inside' | 'outside_application';
    }
    const queue: BatchTask[] = [];

    if (pipeMode === 'custom') {
      const subj = targetSubjects[0];
      const subChs = chapters
        .filter((c) => c.subjectId === subj.subjectId)
        .sort((a, b) => a.chapterNumber - b.chapterNumber);
      const selectedChs =
        pipeChapterId === 'all' ? subChs : subChs.filter((c) => c.chapterId === pipeChapterId);
      if (selectedChs.length === 0) {
        setBanner({ type: 'err', msg: 'No chapters found for the selected subject.' });
        return;
      }
      const totalBatches = Math.max(1, pipeBatches);
      for (let b = 0; b < totalBatches; b++) {
        const ch = selectedChs[b % selectedChs.length];
        const scope =
          pipeMcqScope === 'balanced_mix'
            ? b % 2 === 0
              ? 'book_inside'
              : 'outside_application'
            : pipeMcqScope;
        queue.push({ subject: subj, chapter: ch, scope });
      }
    } else {
      // Weighted Auto-Fill toward 1,000 MCQs per subject (proportional to chapter targetQuestionQuota)
      for (const subj of targetSubjects) {
        const subChs = chapters
          .filter((c) => c.subjectId === subj.subjectId)
          .sort((a, b) => a.chapterNumber - b.chapterNumber);
        const chapterDeficits = subChs.map((ch) => {
          const stat = bankStats.find(
            (st) => st.scope === 'chapter' && st.chapterId === ch.chapterId
          );
          const current = stat?.totalQuestions ?? 0;
          const quota = ch.targetQuestionQuota ?? stat?.targetQuota ?? 100;
          return { ch, remaining: Math.max(0, quota - current) };
        });

        // Round-robin prioritize chapters with the largest remaining quota deficit
        let safetyCounter = 0;
        const maxBatchesForSubject = Math.max(1, Math.min(120, pipeBatches));
        while (safetyCounter < maxBatchesForSubject) {
          chapterDeficits.sort((a, b) => b.remaining - a.remaining);
          const top = chapterDeficits[0];
          if (!top || top.remaining <= 0) break;
          const scope =
            pipeMcqScope === 'balanced_mix'
              ? safetyCounter % 2 === 0
                ? 'book_inside'
                : 'outside_application'
              : pipeMcqScope;
          queue.push({ subject: subj, chapter: top.ch, scope });
          top.remaining = Math.max(0, top.remaining - batchSize);
          safetyCounter++;
        }
      }
    }

    if (queue.length === 0) {
      setBanner({
        type: 'ok',
        msg: 'All selected chapters have already reached their 1,000-MCQ subject quota!',
      });
      return;
    }

    setBanner(null);
    setPipeRunning(true);
    setPipePaused(false);
    pipePausedRef.current = false;
    pipeStopRef.current = false;

    const jobId = generateStableId('job');
    const subjectCache = new Map<
      string,
      {
        hashes: Set<string>;
        signatures: string[][];
        stems: string[];
      }
    >();

    const loadSubjectDedupeCache = async (subjectId: string) => {
      if (subjectCache.has(subjectId)) return subjectCache.get(subjectId)!;
      const existingQs = await queryQuestions({
        subjectId,
        includeUnpublished: true,
        pageSize: 2500,
      });
      const entry = {
        hashes: new Set<string>(
          existingQs.map((q) => q.stemHash || computeFastHash(normalizeStemText(q.questionText)))
        ),
        signatures: existingQs.map((q) => q.tokenSignature || extractTokenSignature(q.questionText)),
        stems: existingQs.slice(0, 30).map((q) => q.questionText),
      };
      subjectCache.set(subjectId, entry);
      return entry;
    };

    const touchedSubjectIds = new Set<string>();
    const totalBatches = queue.length;
    setPipeStats({
      completedBatches: 0,
      totalBatches,
      saved: 0,
      autoValidated: 0,
      needsReview: 0,
      duplicates: 0,
      rejected: 0,
      currentLabel: 'Initializing chapter-weighted MCQ pipeline...',
    });

    let totalSaved = 0;
    let totalDuplicates = 0;
    let quotaHit = false;
    let batchError: string | null = null;

    try {
      for (let b = 0; b < totalBatches; b++) {
        if (pipeStopRef.current) break;
        while (pipePausedRef.current && !pipeStopRef.current) {
          await new Promise((r) => setTimeout(r, 400));
        }
        if (pipeStopRef.current) break;

        const task = queue[b];
        const { subject: subj, chapter: ch, scope } = task;
        touchedSubjectIds.add(subj.subjectId);
        const cache = await loadSubjectDedupeCache(subj.subjectId);
        const scopeLabel = scope === 'book_inside' ? 'Book-Inside NCERT' : 'Outside / HOTS';

        setPipeStats((prev) => ({
          ...prev,
          currentLabel: `Batch ${b + 1}/${totalBatches} [${scopeLabel}]: ${subj.subjectName} — Ch ${ch.chapterNumber}. ${ch.chapterName}`,
        }));

        try {
          const res = await apiRequest<{ questions: Record<string, unknown>[] }>(
            '/api/ai/bulk-generate-batch',
            {
              method: 'POST',
              body: {
                subjectName: subj.subjectName,
                subjectCode: subj.subjectCode,
                chapterTitle: ch.chapterName,
                textbookName: ch.textbookTitle,
                batchSize,
                difficulty: 'mixed',
                mcqOnly: pipeMcqOnly,
                mcqScope: scope,
                existingStems: cache.stems.slice(0, 30),
              },
            }
          );

          const candidates = (res.questions || [])
            .map(normalizeGeminiQuestionCandidate)
            .filter((c) => c.questionText.length > 0);

          const savedRes = await bulkSaveValidatedQuestions({
            adminUid,
            subjectId: subj.subjectId,
            chapterId: ch.chapterId,
            chapterName: ch.chapterName,
            unitId: ch.unitId,
            textbookId: ch.textbookId,
            textbookTitle: ch.textbookTitle,
            academicSessionId: DEFAULT_SESSION_ID,
            jobId,
            batchIndex: b + 1,
            candidates,
            existingHashes: cache.hashes,
            existingSignatures: cache.signatures,
            autoPublishValidated: pipeAutoPublish,
          });

          candidates.forEach((c) => cache.stems.unshift(c.questionText));
          totalSaved += savedRes.savedCount;
          totalDuplicates += savedRes.duplicateBlockedCount;

          setPipeStats((prev) => ({
            ...prev,
            completedBatches: b + 1,
            saved: prev.saved + savedRes.savedCount,
            autoValidated: prev.autoValidated + savedRes.autoValidatedCount,
            needsReview: prev.needsReview + savedRes.needsReviewCount,
            duplicates: prev.duplicates + savedRes.duplicateBlockedCount,
            rejected: prev.rejected + savedRes.rejectedCount,
          }));
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Bulk generation batch failed.';
          if (/429|quota|RESOURCE_EXHAUSTED|rate limit/i.test(msg)) {
            quotaHit = true;
            batchError = msg;
            break;
          }
          batchError = msg;
          break;
        }
      }

      for (const sid of touchedSubjectIds) {
        await recomputeQuestionBankStats(sid, DEFAULT_SESSION_ID);
      }
      await onRefreshAll();

      if (quotaHit) {
        setBanner({
          type: 'err',
          msg: `Gemini daily API quota reached after saving ${totalSaved} new MCQ(s). Your built-in curated NCERT Book-Inside, Book-Back & HOTS bank is already synced in Firestore — retry AI expansion after the daily quota resets.`,
        });
      } else if (batchError) {
        setBanner({
          type: 'err',
          msg: `Bulk AI pipeline stopped after saving ${totalSaved} MCQ(s): ${batchError}`,
        });
      } else if (totalSaved === 0) {
        setBanner({
          type: 'err',
          msg: `0 new MCQs were saved (${totalDuplicates} duplicates skipped). All curated Book-Inside, Book-Back & HOTS questions are already loaded — click "Re-seed 2026–27 Baseline" to refresh built-in questions.`,
        });
      } else {
        setBanner({
          type: 'ok',
          msg: pipeStopRef.current
            ? `Bulk MCQ pipeline stopped safely with ${totalSaved} new verified MCQ(s) persisted.`
            : `Added ${totalSaved} new verified MCQ(s) across ${touchedSubjectIds.size} subject(s) and updated question bank stats.`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Bulk generation pipeline failed.',
      });
    } finally {
      setPipeRunning(false);
      setPipePaused(false);
    }
  };

  const handleSaveManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioSubjectId || !studioChapterId || !studioStem.trim() || !studioExplanation.trim()) {
      return;
    }
    setSavingStudio(true);
    setBanner(null);
    try {
      const ch = chapters.find((c) => c.chapterId === studioChapterId);
      const isObjOpts =
        studioType === 'single_choice_mcq' ||
        studioType === 'multiple_select_mcq' ||
        studioType === 'assertion_reason';
      const labels = ['A', 'B', 'C', 'D'];
      const answerOptions = isObjOpts
        ? studioOpts.map((t, i) => ({ id: `opt_${labels[i]}`, label: labels[i], text: t.trim() }))
        : undefined;

      await createQuestionWithSolution(
        adminUid,
        adminEmail,
        {
          questionType: studioType,
          subjectId: studioSubjectId,
          academicSessionId: DEFAULT_SESSION_ID,
          chapterId: studioChapterId,
          chapterName: ch?.chapterName,
          questionText: studioStem.trim(),
          questionTextFormat: 'markdown_latex',
          codeSnippet: studioCode.trim() || undefined,
          answerOptions,
          sourceType: studioSource,
          difficulty: studioDifficulty,
          marks: studioMarks,
          verificationStatus: 'verified',
          qualityStatus: studioSource === 'ai_generated' ? 'AI_GENERATED' : 'OFFICIAL_VERIFIED',
          aiGenerated: studioSource === 'ai_generated',
          publicationStatus: 'published',
        },
        {
          correctAnswer: studioCorrect.trim(),
          explanation: studioExplanation.trim(),
          revisionNote: studioRevisionNote.trim() || undefined,
        }
      );

      await recomputeQuestionBankStats(studioSubjectId, DEFAULT_SESSION_ID);
      await onRefreshAll();
      setStudioStem('');
      setStudioCode('');
      setStudioOpts(['', '', '', '']);
      setStudioExplanation('');
      setStudioRevisionNote('');
      setBanner({ type: 'ok', msg: 'Verified question and isolated solution saved & published.' });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSavingStudio(false);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubCode.trim() || !newSubName.trim()) return;
    setSavingCurriculum(true);
    setBanner(null);
    try {
      const subjectId = sanitizeId(`sub_${newSubName.toLowerCase()}_${newSubCode}`, 'sub', 48);
      await upsertSubject(adminUid, adminEmail, {
        subjectId,
        subjectCode: newSubCode.trim(),
        subjectName: newSubName.trim(),
        subjectType: newSubType,
        academicSessionId: DEFAULT_SESSION_ID,
        syllabusStatus: 'pending_verification',
        targetQuestionQuota: 1000,
        totalMarks: newSubTheory + newSubPractical,
        theoryMarks: newSubTheory,
        practicalMarks: newSubPractical,
        examinationDuration: 180,
        displayOrder: subjects.length + 1,
        isActive: true,
      });
      await onRefreshAll();
      setNewSubCode('');
      setNewSubName('');
      setBanner({ type: 'ok', msg: `Subject "${newSubName}" saved to 2026–27 curriculum.` });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Subject save failed.' });
    } finally {
      setSavingCurriculum(false);
    }
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChSubjectId || !newChName.trim()) return;
    setSavingCurriculum(true);
    setBanner(null);
    try {
      const chapterId = sanitizeId(`ch_${newChSubjectId}_${newChNum}_${Date.now().toString(36)}`, 'ch', 56);
      await upsertChapter(adminUid, adminEmail, {
        chapterId,
        subjectId: newChSubjectId,
        academicSessionId: DEFAULT_SESSION_ID,
        chapterNumber: newChNum,
        chapterName: newChName.trim(),
        syllabusStatus: 'included',
        displayOrder: newChNum,
        subtopics: newChSubtopics
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        targetQuestionQuota: 100,
        isActive: true,
      });
      await onRefreshAll();
      setNewChName('');
      setNewChSubtopics('');
      setBanner({ type: 'ok', msg: `Chapter "${newChName}" added to Firestore.` });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Chapter save failed.' });
    } finally {
      setSavingCurriculum(false);
    }
  };

  const handleFileUpload = (file: File) => {
    setImportFileName(file.name);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setImportMime('application/pdf');
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        setImportBase64(base64);
      };
      reader.readAsDataURL(file);
    } else {
      setImportMime('text/plain');
      setImportBase64(undefined);
      const reader = new FileReader();
      reader.onload = () => setImportRawText(String(reader.result || ''));
      reader.readAsText(file);
    }
  };

  const handleExtractDocument = async () => {
    const subj = subjects.find((s) => s.subjectId === importSubjectId);
    const ch = chapters.find((c) => c.chapterId === importChapterId);
    if (!subj || (!importRawText.trim() && !importBase64)) {
      setBanner({ type: 'err', msg: 'Provide a PDF/CSV/JSON file or paste question text first.' });
      return;
    }
    setImporting(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ questions: Record<string, unknown>[] }>(
        '/api/import/parse-document',
        {
          method: 'POST',
          body: {
            subjectName: subj.subjectName,
            subjectCode: subj.subjectCode,
            chapterTitle: ch?.chapterName,
            sourceLabel: importSourceLabel,
            mimeType: importMime,
            textContent: importRawText || undefined,
            base64Data: importBase64 || undefined,
            maxQuestions: 15,
          },
        }
      );
      setStagedQuestions(res.questions || []);
      setBanner({
        type: 'ok',
        msg: `Extracted ${res.questions?.length || 0} draft questions. Review and commit them to Pending Review below.`,
      });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Extraction failed.' });
    } finally {
      setImporting(false);
    }
  };

  const handleCommitStaged = async () => {
    const subj = subjects.find((s) => s.subjectId === importSubjectId);
    const ch = chapters.find((c) => c.chapterId === importChapterId) || importChapters[0];
    if (!subj || !ch || stagedQuestions.length === 0) return;

    setImporting(true);
    try {
      const candidates = stagedQuestions
        .map(normalizeGeminiQuestionCandidate)
        .filter((c) => c.questionText.length > 0);
      const res = await bulkSaveValidatedQuestions({
        adminUid,
        subjectId: subj.subjectId,
        chapterId: ch.chapterId,
        chapterName: ch.chapterName,
        academicSessionId: DEFAULT_SESSION_ID,
        jobId: generateStableId('imp'),
        batchIndex: 1,
        candidates,
        existingHashes: new Set(),
        existingSignatures: [],
        autoPublishValidated: false, // Always stage imported items for manual verification
      });
      await recomputeQuestionBankStats(subj.subjectId, DEFAULT_SESSION_ID);
      await onRefreshAll();
      setStagedQuestions([]);
      setBanner({
        type: 'ok',
        msg: `Committed ${res.savedCount} imported questions to Pending Review (${res.rejectedCount} rejected).`,
      });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Commit failed.' });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setBanner(null);
    try {
      await updateAppConfigSettings(adminUid, adminEmail, {
        appName: appConfig?.appName || 'CBSE Class XII Smart Exam Prep',
        appVersion: appConfig?.appVersion || '2.0.0',
        schemaVersion: appConfig?.schemaVersion || 2,
        currentAcademicSessionId: DEFAULT_SESSION_ID,
        maintenanceMode: cfgMaintenance,
        announcementBanner: cfgBanner.trim(),
        examSecurityDefaults: {
          maxViolationsBeforeAutoSubmit: cfgMaxViolations,
          enforceFullscreenPrompt: true,
          disableCopyPaste: true,
          randomizeQuestionOrder: true,
          randomizeOptionOrder: true,
        },
      });
      await onRefreshAll();
      setBanner({ type: 'ok', msg: 'Global platform configuration saved.' });
    } catch (err) {
      setBanner({ type: 'err', msg: err instanceof Error ? err.message : 'Config update failed.' });
    } finally {
      setSavingCfg(false);
    }
  };

  const handleExportBackupJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      academicSession: DEFAULT_SESSION_ID,
      subjects,
      chapters,
      bankStats,
      appConfig,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cbse_2026_27_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusColor = (status: string) => {
    if (status === 'healthy' || status === 'operational') return 'text-[#34D399]';
    if (status === 'degraded' || status === 'not_configured') return 'text-[#FBBF24]';
    return 'text-[#FB7185]';
  };

  const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'pipeline', label: 'Bulk AI Pipeline & Quotas', icon: Sparkles },
    { id: 'questions', label: 'Question Review', icon: Database },
    { id: 'studio', label: 'Question Studio', icon: Plus },
    { id: 'curriculum', label: 'Curriculum CRUD', icon: BookPlus },
    { id: 'import', label: 'PDF / CSV Import', icon: FileUp },
    { id: 'governance', label: 'Users, Reports & Config', icon: Users },
    { id: 'health', label: 'System Health', icon: Activity },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#C4B5FD] inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#8B5CF6]" />
            Protected Administrator Console
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F3FF] mt-1">
            Curriculum, Question Bank & Operations
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleToggleLegacyVisibility(!legacyHidden)}
            disabled={togglingLegacy}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
              legacyHidden
                ? 'bg-[#34D399]/15 border-[#34D399]/45 text-[#34D399] hover:bg-[#34D399]/25'
                : 'bg-[#FBBF24]/15 border-[#FBBF24]/45 text-[#FDE68A] hover:bg-[#FBBF24]/25'
            }`}
          >
            {togglingLegacy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : legacyHidden ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            {legacyHidden ? 'Legacy Hidden (Unhide)' : 'Hide All Legacy Questions'}
          </button>
          <button
            type="button"
            onClick={() => void handleRecomputeAllStats()}
            disabled={recomputing}
            className="btn-secondary rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recomputing ? 'animate-spin' : ''}`} />
            Recompute Stats
          </button>
          <button
            type="button"
            onClick={() => void handleSeedBaseline()}
            disabled={seeding || Boolean(syncingSubjectId)}
            className="btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
            Sync Verified Bank to Cloud
          </button>
          {onLockAdmin && (
            <button
              type="button"
              onClick={onLockAdmin}
              className="btn-secondary rounded-xl px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 border-[#FB7185]/35 text-[#FDA4AF] hover:text-[#F5F3FF]"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Panel
            </button>
          )}
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[#2A1F42] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              type="button"
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${
                active
                  ? 'bg-[#1D1630] border-[#8B5CF6] text-[#F5F3FF]'
                  : 'bg-[#151020] border-[#2A1F42] text-[#A79BBF] hover:text-[#F5F3FF]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {syncProgressMsg && (
        <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#1D1630] p-4 text-xs sm:text-sm text-[#DDD6FE] flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#A78BFA]" />
          <span>{syncProgressMsg}</span>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-xl border p-4 text-xs sm:text-sm flex items-center gap-2.5 ${
            banner.type === 'ok'
              ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]'
              : 'border-[#FB7185]/40 bg-[#FB7185]/10 text-[#FDA4AF]'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34D399]" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-[#FB7185]" />
          )}
          <span>{banner.msg}</span>
        </div>
      )}

      {/* TAB 1: BULK AI PIPELINE & QUOTAS */}
      {tab === 'pipeline' && (
        <div className="space-y-6">
          {/* Subject Quota Progress & Per-Subject Cloud Sync */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((subj) => {
              const stat = bankStats.find((s) => s.scope === 'subject' && s.subjectId === subj.subjectId);
              const total = stat?.totalQuestions ?? 0;
              const builtInCount = SEED_SUBJECT_QUESTION_COUNTS[subj.subjectId] ?? 0;
              const target = Math.max(stat?.targetQuota ?? subj.targetQuestionQuota ?? 1000, builtInCount);
              const pct = Math.min(100, Number(((total / Math.max(1, target)) * 100).toFixed(1)));
              const isSubjectSyncing = syncingSubjectId === subj.subjectId;
              const missingInCloud = Math.max(0, builtInCount - total);
              return (
                <div
                  key={subj.subjectId}
                  className="rounded-xl border border-[#2A1F42] bg-[#151020] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#F5F3FF]">{subj.subjectName}</span>
                    <span className="font-mono text-[#C4B5FD] tabular-nums">
                      {total.toLocaleString()} / {target.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#0F0B19] overflow-hidden">
                    <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-[11px] text-[#A79BBF] flex justify-between tabular-nums">
                    <span>Built-in Curated: {builtInCount.toLocaleString()}</span>
                    <span>Published: {(stat?.publishedCount ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8B7FA8]">
                      {missingInCloud > 0
                        ? `${missingInCloud.toLocaleString()} pending cloud upload`
                        : 'All built-in MCQs synced'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSyncSingleSubject(subj.subjectId, subj.subjectName)}
                      disabled={seeding || Boolean(syncingSubjectId)}
                      className="rounded-lg border border-[#3B2A5C] bg-[#1D1630] hover:border-[#8B5CF6] px-2.5 py-1 text-[11px] font-medium text-[#DDD6FE] inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
                    >
                      {isSubjectSyncing ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3 h-3 text-[#A78BFA]" />
                      )}
                      {missingInCloud > 0 ? 'Sync Missing' : 'Verify Sync'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pipeline Controls */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                  Equal-Chapter 1,000+ MCQ Bank Builder (Gemini)
                </h2>
                <p className="text-xs text-[#A79BBF] mt-0.5">
                  Expand beyond the {SEED_QUESTIONS.length.toLocaleString()} built-in verified MCQs with additional AI-generated Book-Inside NCERT &amp; Outside/HOTS questions.
                </p>
              </div>
              <span className="font-mono text-xs text-[#C4B5FD]">
                Built-in: {SEED_QUESTIONS.length.toLocaleString()} MCQs (1,000+ / Subject)
              </span>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">Pipeline Mode</label>
                <select
                  value={pipeMode}
                  onChange={(e) =>
                    setPipeMode(e.target.value as 'weighted_subject' | 'weighted_all' | 'custom')
                  }
                  disabled={pipeRunning}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                >
                  <option value="weighted_subject">
                    Weighted Auto-Fill Subject → 1,000 MCQs
                  </option>
                  <option value="weighted_all">
                    Weighted Auto-Fill ALL 6 Subjects → 6,000 MCQs
                  </option>
                  <option value="custom">Custom Single Chapter / Rotation Run</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">Subject</label>
                <select
                  value={pipeSubjectId}
                  onChange={(e) => {
                    setPipeSubjectId(e.target.value);
                    setPipeChapterId('all');
                  }}
                  disabled={pipeRunning || pipeMode === 'weighted_all'}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs disabled:opacity-50"
                >
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.subjectName} ({s.subjectCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">Book-Inside / Outside Scope</label>
                <select
                  value={pipeMcqScope}
                  onChange={(e) =>
                    setPipeMcqScope(
                      e.target.value as 'balanced_mix' | 'book_inside' | 'outside_application'
                    )
                  }
                  disabled={pipeRunning}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                >
                  <option value="balanced_mix">
                    Balanced 50/50 (Book-Inside NCERT + Outside/HOTS)
                  </option>
                  <option value="book_inside">Book-Inside NCERT Textbook &amp; Exercises Only</option>
                  <option value="outside_application">
                    Outside / Competency / Application / HOTS Only
                  </option>
                </select>
              </div>

              {pipeMode === 'custom' && (
                <div className="space-y-1.5">
                  <label className="text-xs text-[#C4B5FD]">Chapter Scope</label>
                  <select
                    value={pipeChapterId}
                    onChange={(e) => setPipeChapterId(e.target.value)}
                    disabled={pipeRunning}
                    className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="all">Rotate All Chapters ({pipeChapters.length})</option>
                    {pipeChapters.map((c) => (
                      <option key={c.chapterId} value={c.chapterId}>
                        {c.chapterNumber}. {c.chapterName} (Quota: {c.targetQuestionQuota ?? 100})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">
                  {pipeMode === 'weighted_all' ? 'Max Batches / Subject' : 'Batches to Run (1–100)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={pipeBatches}
                  onChange={(e) =>
                    setPipeBatches(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                  }
                  disabled={pipeRunning}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">MCQs / Batch (Max 15)</label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={pipeBatchSize}
                  onChange={(e) =>
                    setPipeBatchSize(Math.min(15, Math.max(2, Number(e.target.value) || 10)))
                  }
                  disabled={pipeRunning}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-[#A79BBF]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pipeMcqOnly}
                  onChange={(e) => setPipeMcqOnly(e.target.checked)}
                  disabled={pipeRunning}
                  className="accent-[#8B5CF6]"
                />
                Strict 4-Option Multiple-Choice (MCQ-Only Live Test Bank)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pipeAutoPublish}
                  onChange={(e) => setPipeAutoPublish(e.target.checked)}
                  disabled={pipeRunning}
                  className="accent-[#8B5CF6]"
                />
                Auto-publish verified items passing 100% schema &amp; duplicate checks
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!pipeRunning ? (
                <button
                  type="button"
                  onClick={() => void handleRunBulkPipeline()}
                  className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Play className="w-3.5 h-3.5" />
                  {pipeMode === 'weighted_all'
                    ? `Run All-6-Subjects Weighted Fill (up to ${subjects.length * pipeBatches * pipeBatchSize} MCQs)`
                    : `Start Weighted Generation (up to ${pipeBatches * pipeBatchSize} MCQs)`}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      pipePausedRef.current = !pipePausedRef.current;
                      setPipePaused(pipePausedRef.current);
                    }}
                    className="btn-secondary rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {pipePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {pipePaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pipeStopRef.current = true;
                    }}
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold border border-[#FB7185]/40 bg-[#FB7185]/10 text-[#FDA4AF] inline-flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop Safely
                  </button>
                </>
              )}
            </div>

            {(pipeRunning || pipeStats.completedBatches > 0) && (
              <div className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#C4B5FD] truncate">{pipeStats.currentLabel}</span>
                  <span className="font-mono text-[#F5F3FF] tabular-nums shrink-0">
                    {pipeStats.completedBatches}/{pipeStats.totalBatches} batches
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
                  <div>
                    <div className="text-[#A79BBF]">Saved</div>
                    <div className="font-bold text-[#F5F3FF]">{pipeStats.saved}</div>
                  </div>
                  <div>
                    <div className="text-[#A79BBF]">Auto-Validated</div>
                    <div className="font-bold text-[#34D399]">{pipeStats.autoValidated}</div>
                  </div>
                  <div>
                    <div className="text-[#A79BBF]">Needs Review</div>
                    <div className="font-bold text-[#FBBF24]">{pipeStats.needsReview}</div>
                  </div>
                  <div>
                    <div className="text-[#A79BBF]">Duplicates Blocked</div>
                    <div className="font-bold text-[#C4B5FD]">{pipeStats.duplicates}</div>
                  </div>
                  <div>
                    <div className="text-[#A79BBF]">Rejected</div>
                    <div className="font-bold text-[#FB7185]">{pipeStats.rejected}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Chapter-Size Quota Breakdown */}
            {pipeChapters.length > 0 && (
              <div className="pt-4 border-t border-[#2A1F42] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F5F3FF]">
                    Chapter-Size Weighted Targets —{' '}
                    {subjects.find((s) => s.subjectId === pipeSubjectId)?.subjectName}
                  </span>
                  <span className="font-mono text-[#C4B5FD] tabular-nums">
                    Sum: {pipeChapters.reduce((sum, c) => sum + (c.targetQuestionQuota ?? 100), 0)}{' '}
                    MCQs
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {pipeChapters
                    .slice()
                    .sort((a, b) => a.chapterNumber - b.chapterNumber)
                    .map((ch) => {
                      const chStat = bankStats.find(
                        (st) => st.scope === 'chapter' && st.chapterId === ch.chapterId
                      );
                      const count = chStat?.totalQuestions ?? 0;
                      const target = ch.targetQuestionQuota ?? chStat?.targetQuota ?? 100;
                      const pct = Math.min(100, Math.round((count / Math.max(1, target)) * 100));
                      return (
                        <div
                          key={ch.chapterId}
                          className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#E5E0F5] truncate">
                              Ch {ch.chapterNumber}. {ch.chapterName}
                            </span>
                            <span className="font-mono text-[#C4B5FD] shrink-0 tabular-nums">
                              {count}/{target}
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-[#151020] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#8B5CF6]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: QUESTION BANK REVIEW */}
      {tab === 'questions' && (
        <div className="space-y-4">
          {/* Verified Official vs Legacy Visibility Banner */}
          <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#F5F3FF] inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                <span>Source-Verified Bank &amp; Legacy Visibility Control</span>
              </div>
              <p className="text-xs text-[#A79BBF] leading-relaxed">
                <strong className="text-[#34D399] tabular-nums">{OFFICIAL_VERIFIED_COUNT}</strong>{' '}
                source-verified NCERT Exercise, NCERT Exemplar &amp; CBSE PYQ questions are active across all 6 subjects.{' '}
                <strong className="text-[#F5F3FF] tabular-nums">
                  {LEGACY_BANK_COUNT.toLocaleString()}
                </strong>{' '}
                previous/legacy questions are currently{' '}
                <strong className={legacyHidden ? 'text-[#34D399]' : 'text-[#FDE68A]'}>
                  {legacyHidden ? 'HIDDEN from students' : 'VISIBLE to students'}
                </strong>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={togglingLegacy}
                onClick={() => void handleToggleLegacyVisibility(!legacyHidden)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  legacyHidden
                    ? 'bg-[#1D1630] border-[#8B5CF6]/50 text-[#C4B5FD] hover:bg-[#8B5CF6]/20'
                    : 'bg-[#FB7185]/15 border-[#FB7185]/45 text-[#FDA4AF] hover:bg-[#FB7185]/25'
                }`}
              >
                {togglingLegacy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : legacyHidden ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                {legacyHidden ? 'Unhide Legacy Questions' : 'Hide All Previous Questions'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={qFilterBankTier}
                onChange={(e) =>
                  setQFilterBankTier(
                    e.target.value as 'all' | 'official_verified' | 'legacy_bank'
                  )
                }
                className="input-dark rounded-xl px-3 py-2 text-xs font-medium text-[#C4B5FD]"
              >
                <option value="official_verified">Verified Official NCERT &amp; PYQ</option>
                <option value="legacy_bank">Previous / Legacy Bank</option>
                <option value="all">All Question Banks</option>
              </select>
              <select
                value={qFilterSubject}
                onChange={(e) => {
                  setQFilterSubject(e.target.value);
                  setQFilterChapter('all');
                }}
                className="input-dark rounded-xl px-3 py-2 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s.subjectId} value={s.subjectId}>
                    {s.subjectName}
                  </option>
                ))}
              </select>
              <select
                value={qFilterChapter}
                onChange={(e) => setQFilterChapter(e.target.value)}
                className="input-dark rounded-xl px-3 py-2 text-xs max-w-[240px]"
              >
                <option value="all">All Chapters ({qFilterChapters.length})</option>
                {qFilterChapters.map((c) => (
                  <option key={c.chapterId} value={c.chapterId}>
                    Ch {c.chapterNumber}. {c.chapterName}
                  </option>
                ))}
              </select>
              <select
                value={qFilterStatus}
                onChange={(e) =>
                  setQFilterStatus(
                    e.target.value as
                      | 'all'
                      | 'published'
                      | 'pending_review'
                      | 'draft'
                      | 'archived'
                  )
                }
                className="input-dark rounded-xl px-3 py-2 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="published">Published (Visible)</option>
                <option value="archived">Hidden / Archived</option>
                <option value="pending_review">Pending Review</option>
                <option value="draft">Draft</option>
              </select>
              <input
                type="text"
                value={qSearchText}
                onChange={(e) => setQSearchText(e.target.value)}
                placeholder="Search question or concept..."
                className="input-dark rounded-xl px-3 py-2 text-xs w-52"
              />
            </div>
            <span className="text-xs text-[#A79BBF] tabular-nums">
              Showing {filteredBankQuestions.length} of {bankQuestions.length} items
            </span>
          </div>

          {loadingBankQs ? (
            <div className="py-12 text-center text-sm text-[#A79BBF]">Loading question bank...</div>
          ) : (
            <div className="space-y-3">
              {filteredBankQuestions.map((q) => {
                const isOfficial = isOfficialVerifiedQuestion(q);
                return (
                <div
                  key={q.questionId}
                  className="rounded-xl border border-[#2A1F42] bg-[#151020] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A79BBF]">
                    <span className="font-mono text-[#C4B5FD]">
                      {isOfficial ? 'VERIFIED OFFICIAL' : 'LEGACY'} · {q.questionType} · {q.marks}M ·{' '}
                      {q.sourceType} · {q.publicationStatus === 'archived' ? 'hidden' : q.publicationStatus}
                      {q.chapterName ? ` · ${q.chapterName}` : ''}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="rounded-lg px-2.5 py-1 text-[11px] bg-[#8B5CF6]/15 border border-[#8B5CF6]/45 text-[#C4B5FD] hover:bg-[#8B5CF6]/25 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit / Fix
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (expandedSol[q.questionId] !== undefined) {
                            setExpandedSol((prev) => {
                              const cp = { ...prev };
                              delete cp[q.questionId];
                              return cp;
                            });
                          } else {
                            const sol = await getAdminQuestionSolution(q.questionId);
                            setExpandedSol((prev) => ({ ...prev, [q.questionId]: sol }));
                          }
                        }}
                        className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                      >
                        {expandedSol[q.questionId] !== undefined ? 'Hide Key' : 'Inspect Solution'}
                      </button>
                      {q.publicationStatus !== 'published' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateQuestionVerification(
                              adminUid,
                              adminEmail,
                              q.questionId,
                              'verified',
                              'published',
                              q.aiGenerated ? 'AUTO_VALIDATED' : 'OFFICIAL_VERIFIED'
                            );
                            await loadQuestionsTab();
                          }}
                          className="rounded-lg px-2.5 py-1 text-[11px] bg-[#34D399]/15 border border-[#34D399]/40 text-[#34D399]"
                        >
                          Unhide &amp; Publish
                        </button>
                      )}
                      {q.publicationStatus !== 'archived' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateQuestionVerification(
                              adminUid,
                              adminEmail,
                              q.questionId,
                              'rejected',
                              'archived',
                              'REJECTED'
                            );
                            await loadQuestionsTab();
                          }}
                          className="rounded-lg px-2.5 py-1 text-[11px] bg-[#FB7185]/15 border border-[#FB7185]/40 text-[#FDA4AF]"
                        >
                          Hide / Archive
                        </button>
                      )}
                    </div>
                  </div>
                  {q.sourceReference && (
                    <div className="text-[11px] text-[#34D399] inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Verified Source: {q.sourceReference}
                        {q.sourceYear ? ` (${q.sourceYear})` : ''}
                      </span>
                    </div>
                  )}
                  <div className="text-sm text-[#F5F3FF]">
                    <MathText text={q.questionText} />
                  </div>
                  {expandedSol[q.questionId] && (
                    <div className="rounded-lg bg-[#0F0B19] border border-[#2A1F42] p-3 text-xs space-y-1">
                      <div className="text-[#34D399] font-semibold">
                        Answer Key: {expandedSol[q.questionId]?.correctAnswer}
                      </div>
                      <div className="text-[#A79BBF]">
                        <MathText text={expandedSol[q.questionId]?.explanation} />
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MANUAL QUESTION STUDIO */}
      {tab === 'studio' && (
        <form
          onSubmit={handleSaveManualQuestion}
          className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5"
        >
          <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
            Author Verified Question & Isolated Answer Key
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <select
              value={studioSubjectId}
              onChange={(e) => setStudioSubjectId(e.target.value)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              {subjects.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.subjectName}
                </option>
              ))}
            </select>
            <select
              value={studioChapterId}
              onChange={(e) => setStudioChapterId(e.target.value)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              {studioChapters.map((c) => (
                <option key={c.chapterId} value={c.chapterId}>
                  {c.chapterNumber}. {c.chapterName}
                </option>
              ))}
            </select>
            <select
              value={studioType}
              onChange={(e) => setStudioType(e.target.value as QuestionType)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              <option value="single_choice_mcq">Single-Choice MCQ</option>
              <option value="assertion_reason">Assertion–Reason</option>
              <option value="numerical">Numerical</option>
              <option value="short_answer">Short Answer</option>
              <option value="long_answer">Long Answer</option>
              <option value="case_study">Case Study</option>
              <option value="coding">Coding / SQL</option>
            </select>
            <select
              value={studioSource}
              onChange={(e) => setStudioSource(e.target.value as SourceType)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              <option value="ncert_textbook">NCERT Textbook</option>
              <option value="ncert_exercise">NCERT Exercise</option>
              <option value="cbse_pyq">Verified CBSE PYQ</option>
              <option value="cbse_sample_paper">Official Sample Paper</option>
              <option value="teacher_added">Teacher Authored</option>
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <select
              value={studioDifficulty}
              onChange={(e) => setStudioDifficulty(e.target.value as Difficulty)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <input
              type="number"
              min={1}
              max={10}
              value={studioMarks}
              onChange={(e) => setStudioMarks(Number(e.target.value) || 1)}
              placeholder="Marks"
              className="input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
            />
          </div>

          <textarea
            rows={4}
            required
            value={studioStem}
            onChange={(e) => setStudioStem(e.target.value)}
            placeholder="Question stem (supports $...$ LaTeX math and chemical formulas)"
            className="w-full input-dark rounded-xl p-3.5 text-sm"
          />

          <textarea
            rows={2}
            value={studioCode}
            onChange={(e) => setStudioCode(e.target.value)}
            placeholder="Optional Python / SQL code snippet"
            className="w-full input-dark rounded-xl p-3 font-mono text-xs"
          />

          {(studioType === 'single_choice_mcq' ||
            studioType === 'multiple_select_mcq' ||
            studioType === 'assertion_reason') && (
            <div className="grid sm:grid-cols-2 gap-3">
              {['A', 'B', 'C', 'D'].map((lbl, idx) => (
                <input
                  key={lbl}
                  type="text"
                  required
                  value={studioOpts[idx]}
                  onChange={(e) =>
                    setStudioOpts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${lbl}`}
                  className="input-dark rounded-xl px-3 py-2 text-xs"
                />
              ))}
            </div>
          )}

          <input
            type="text"
            required
            value={studioCorrect}
            onChange={(e) => setStudioCorrect(e.target.value)}
            placeholder="Correct Answer (e.g. A, B, C, D, numerical value, or model key)"
            className="w-full input-dark rounded-xl px-3.5 py-2.5 text-sm"
          />

          <textarea
            rows={3}
            required
            value={studioExplanation}
            onChange={(e) => setStudioExplanation(e.target.value)}
            placeholder="Stepwise CBSE explanation & marking scheme"
            className="w-full input-dark rounded-xl p-3.5 text-sm"
          />

          <input
            type="text"
            value={studioRevisionNote}
            onChange={(e) => setStudioRevisionNote(e.target.value)}
            placeholder="Concise revision takeaway (optional)"
            className="w-full input-dark rounded-xl px-3.5 py-2.5 text-xs"
          />

          <button
            type="submit"
            disabled={savingStudio}
            className="btn-primary rounded-xl px-6 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
          >
            {savingStudio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Publish Question & Isolated Solution
          </button>
        </form>
      )}

      {/* TAB 4: CURRICULUM CRUD */}
      {tab === 'curriculum' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddSubject}
            className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Add / Update Subject (2026–27)
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newSubCode}
                onChange={(e) => setNewSubCode(e.target.value)}
                placeholder="CBSE Code (e.g. 044)"
                className="input-dark rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={newSubType}
                onChange={(e) => setNewSubType(e.target.value as 'core' | 'language' | 'elective')}
                className="input-dark rounded-xl px-3 py-2 text-xs"
              >
                <option value="core">Core</option>
                <option value="language">Language</option>
                <option value="elective">Elective</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Subject Name (e.g. Biology)"
              className="w-full input-dark rounded-xl px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={newSubTheory}
                onChange={(e) => setNewSubTheory(Number(e.target.value))}
                placeholder="Theory Marks"
                className="input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
              />
              <input
                type="number"
                value={newSubPractical}
                onChange={(e) => setNewSubPractical(Number(e.target.value))}
                placeholder="Practical/IA Marks"
                className="input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={savingCurriculum}
              className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              Save Subject
            </button>
          </form>

          <form
            onSubmit={handleAddChapter}
            className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
              Add Chapter to Subject
            </h2>
            <select
              value={newChSubjectId}
              onChange={(e) => setNewChSubjectId(e.target.value)}
              className="w-full input-dark rounded-xl px-3 py-2 text-xs"
            >
              {subjects.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.subjectName} ({s.subjectCode})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-4 gap-3">
              <input
                type="number"
                min={1}
                value={newChNum}
                onChange={(e) => setNewChNum(Number(e.target.value) || 1)}
                placeholder="No."
                className="input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
              />
              <input
                type="text"
                required
                value={newChName}
                onChange={(e) => setNewChName(e.target.value)}
                placeholder="Chapter Name"
                className="col-span-3 input-dark rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              value={newChSubtopics}
              onChange={(e) => setNewChSubtopics(e.target.value)}
              placeholder="Subtopics (comma separated)"
              className="w-full input-dark rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={savingCurriculum}
              className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              Save Chapter
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: PDF / CSV / JSON IMPORT */}
      {tab === 'import' && (
        <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
            Extract & Stage Questions from PDF, CSV, JSON, or Text
          </h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <select
              value={importSubjectId}
              onChange={(e) => setImportSubjectId(e.target.value)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              {subjects.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.subjectName}
                </option>
              ))}
            </select>
            <select
              value={importChapterId}
              onChange={(e) => setImportChapterId(e.target.value)}
              className="input-dark rounded-xl px-3 py-2 text-xs"
            >
              {importChapters.map((c) => (
                <option key={c.chapterId} value={c.chapterId}>
                  {c.chapterNumber}. {c.chapterName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={importSourceLabel}
              onChange={(e) => setImportSourceLabel(e.target.value)}
              placeholder="Source Reference"
              className="input-dark rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-secondary rounded-xl px-4 py-2 text-xs font-medium cursor-pointer inline-flex items-center gap-2">
              <FileUp className="w-4 h-4 text-[#C4B5FD]" />
              Choose PDF / CSV / JSON File
              <input
                type="file"
                accept=".pdf,.csv,.json,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
            </label>
            {importFileName && (
              <span className="text-xs text-[#C4B5FD] font-mono">{importFileName}</span>
            )}
          </div>

          <textarea
            rows={5}
            value={importRawText}
            onChange={(e) => setImportRawText(e.target.value)}
            placeholder="Or paste raw CBSE questions / CSV / JSON here for structured extraction..."
            className="w-full input-dark rounded-xl p-3.5 text-xs font-mono"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleExtractDocument()}
              disabled={importing}
              className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Extract Structured Drafts via Gemini
            </button>

            {stagedQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCommitStaged()}
                disabled={importing}
                className="btn-secondary rounded-xl px-5 py-2.5 text-xs font-semibold text-[#34D399] border-[#34D399]/40"
              >
                Commit {stagedQuestions.length} Drafts to Pending Review
              </button>
            )}
          </div>

          {stagedQuestions.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-[#2A1F42]">
              <div className="text-xs font-semibold text-[#C4B5FD]">
                Staged Preview ({stagedQuestions.length} questions)
              </div>
              {stagedQuestions.map((sq, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-[#0F0B19] border border-[#2A1F42] p-3 text-xs text-[#E5E0F5]"
                >
                  <span className="font-mono text-[#8B5CF6] mr-2">#{i + 1}</span>
                  {String(sq.stem || sq.questionText || '').slice(0, 220)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: GOVERNANCE, REPORTS & SETTINGS */}
      {tab === 'governance' && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Platform Config */}
            <form
              onSubmit={handleSaveConfig}
              className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F5F3FF] inline-flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#8B5CF6]" />
                  Platform & Exam Rules
                </h2>
                <button
                  type="button"
                  onClick={handleExportBackupJson}
                  className="btn-secondary rounded-lg px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON Backup
                </button>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">Global Announcement Banner</label>
                <input
                  type="text"
                  value={cfgBanner}
                  onChange={(e) => setCfgBanner(e.target.value)}
                  placeholder="Optional notice shown across student workspace"
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#C4B5FD]">
                  Max Focus Violations Before Auto-Submit
                </label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={cfgMaxViolations}
                  onChange={(e) => setCfgMaxViolations(Number(e.target.value) || 5)}
                  className="w-full input-dark rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#A79BBF]">
                <input
                  type="checkbox"
                  checked={cfgMaintenance}
                  onChange={(e) => setCfgMaintenance(e.target.checked)}
                  className="accent-[#8B5CF6]"
                />
                Enable Maintenance Mode Notice
              </label>
              <button
                type="submit"
                disabled={savingCfg}
                className="btn-primary rounded-xl px-5 py-2 text-xs font-semibold"
              >
                Save Global Settings
              </button>
            </form>

            {/* Users & Roles */}
            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Registered Users & Admin Roles ({usersList.length})
              </h2>
              {loadingGov ? (
                <p className="text-xs text-[#A79BBF]">Loading users...</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {usersList.map((u) => (
                    <div
                      key={u.userId}
                      className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#F5F3FF] truncate">{u.displayName}</div>
                        <div className="text-[#A79BBF] truncate">{u.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await grantOrRevokeAdminRole(
                            adminUid,
                            adminEmail,
                            u,
                            u.role !== 'administrator'
                          );
                          const refreshed = await getAdminOverviewData();
                          setUsersList(refreshed.users);
                        }}
                        className="btn-secondary rounded-lg px-2.5 py-1 text-[11px] shrink-0"
                      >
                        {u.role === 'administrator' ? 'Revoke Admin' : 'Make Admin'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Student Reports & Admin Audit Logs */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Reported Question Issues ({reportsList.length})
              </h2>
              {reportsList.length === 0 ? (
                <p className="text-xs text-[#A79BBF]">No open question reports.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {reportsList.map((r) => (
                    <div
                      key={r.reportId}
                      className="rounded-xl bg-[#0F0B19] border border-[#2A1F42] p-3 text-xs space-y-2"
                    >
                      <div className="flex justify-between text-[#C4B5FD]">
                        <span>{r.issueType}</span>
                        <span>{r.status}</span>
                      </div>
                      <p className="text-[#E5E0F5]">{r.description}</p>
                      {r.status === 'open' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveQuestionReport(
                              adminUid,
                              adminEmail,
                              r.reportId,
                              'resolved',
                              'Reviewed in Admin Console'
                            );
                            const refreshed = await getAdminOverviewData();
                            setReportsList(refreshed.reports);
                          }}
                          className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Recent Admin Audit Trail ({logsList.length})
              </h2>
              <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                {logsList.slice(0, 20).map((log) => (
                  <div
                    key={log.logId}
                    className="rounded-lg bg-[#0F0B19] border border-[#2A1F42] p-2.5 flex justify-between gap-2"
                  >
                    <span className="text-[#E5E0F5] truncate">
                      <span className="font-mono text-[#C4B5FD]">{log.action}</span> — {log.summary}
                    </span>
                    <span className="text-[#7C6E99] shrink-0">{log.targetCollection}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: LIVE SYSTEM HEALTH DIAGNOSTICS */}
      {tab === 'health' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F5F3FF]">
                Live Backend & Firebase Health Probes
              </h2>
              <p className="text-xs text-[#A79BBF]">
                Non-cached server-verified diagnostics via GET /api/admin/system-health (zero
                secrets exposed).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void runSystemHealthProbe()}
              disabled={probingHealth}
              className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probingHealth ? 'animate-spin' : ''}`} />
              Re-run Live Probes
            </button>
          </div>

          {probingHealth && !healthData ? (
            <div className="py-12 text-center text-sm text-[#A79BBF]">
              Running live backend probes...
            </div>
          ) : healthData ? (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Client Firestore SDK Live Probe */}
                {clientFsProbe && (
                  <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F5F3FF]">Client Firestore SDK</span>
                      <span
                        className={`font-mono uppercase ${
                          clientFsProbe.connected ? 'text-[#34D399]' : 'text-[#FB7185]'
                        }`}
                      >
                        {clientFsProbe.connected ? 'healthy' : 'error'}
                      </span>
                    </div>
                    <div className="text-xs text-[#A79BBF]">
                      {clientFsProbe.connected
                        ? `Live server read succeeded (${clientFsProbe.latencyMs}ms).`
                        : clientFsProbe.error}
                    </div>
                  </div>
                )}

                {Object.entries(healthData.services).map(([name, svc]) => (
                  <div
                    key={name}
                    className="rounded-xl border border-[#2A1F42] bg-[#151020] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F5F3FF] capitalize">
                        {name.replace(/([A-Z])/g, ' $1')}
                      </span>
                      <span className={`font-mono uppercase ${statusColor(svc.status)}`}>
                        {svc.status}
                        {svc.latencyMs !== undefined ? ` · ${svc.latencyMs}ms` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[#A79BBF] leading-relaxed">{svc.detail}</p>
                  </div>
                ))}
              </div>

              {/* Environment Checklist */}
              <div className="rounded-2xl border border-[#2A1F42] bg-[#151020] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5F3FF]">
                    Server Environment Readiness ({healthData.runtime} · Node {healthData.nodeVersion})
                  </span>
                  <span className="font-mono text-[#C4B5FD]">Model: {healthData.geminiModel}</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {healthData.envChecklist.map((item) => (
                    <div
                      key={item.key}
                      className="rounded-lg bg-[#0F0B19] border border-[#2A1F42] px-3.5 py-2.5 flex items-center justify-between"
                    >
                      <span className="font-mono text-[#E5E0F5]">{item.key}</span>
                      {item.present ? (
                        <span className="text-[#34D399] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Configured
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            item.required ? 'text-[#FB7185]' : 'text-[#FBBF24]'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />{' '}
                          {item.required ? 'Missing (Required)' : 'Optional'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {editingQuestion && (
        <QuestionEditorModal
          question={editingQuestion}
          initialSolution={expandedSol[editingQuestion.questionId]}
          adminUid={adminUid}
          adminEmail={adminEmail}
          onClose={() => setEditingQuestion(null)}
          onSaved={(updatedQ, updatedSol) => {
            setBankQuestions((prev) =>
              prev.map((item) => (item.questionId === updatedQ.questionId ? updatedQ : item))
            );
            setExpandedSol((prev) => ({ ...prev, [updatedQ.questionId]: updatedSol }));
            setBanner({
              type: 'ok',
              msg: `Updated question ${updatedQ.questionId} and verified answer key in Firestore.`,
            });
          }}
        />
      )}
    </div>
  );
};
