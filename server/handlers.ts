import crypto from 'node:crypto';
import {
  getActiveAdminPasswordHash,
  issueAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from './adminAuth.ts';
import {
  checkRateLimit,
  clearRateLimit,
  getFirebaseProjectInfo,
  hasAdminServiceAccount,
  isVerifiedAdmin,
  probeAdminBackendServices,
  verifyBearerToken,
} from './firebaseAdmin.ts';
import {
  analyzeWeaknessesWithGemini,
  evaluateSubjectiveAnswerWithGemini,
  GEMINI_MODEL,
  generateFlashcardsWithGemini,
  generateQuestionsWithGemini,
  isGeminiConfigured,
  parseDocumentWithGemini,
  probeGeminiHealth,
} from './gemini.ts';

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => unknown;
  setHeader?: (name: string, value: string) => unknown;
}

// Ephemeral fallback key only if EXAM_SESSION_SECRET is not provided in env
const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function getExamSigningSecret(): { secret: string; configured: boolean } {
  const envSecret = process.env.EXAM_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16 && envSecret !== 'CHANGE_ME_TO_A_32_BYTE_RANDOM_SECRET') {
    return { secret: envSecret, configured: true };
  }
  return { secret: runtimeFallbackSecret, configured: false };
}

function getBodyObject(req: ApiRequest): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function applySecurityHeaders(res: ApiResponse) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  }
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

function requireAdminSession(req: ApiRequest, uid: string): { valid: boolean; expiresAtMs?: number } {
  const rawToken = getHeaderValue(req.headers, 'x-admin-session');
  const { secret } = getExamSigningSecret();
  return verifyAdminSessionToken(rawToken, uid, secret);
}

export async function handleHealth(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const projectInfo = getFirebaseProjectInfo();
  return res.status(200).json({
    ok: true,
    service: 'cbse-class12-prep-api',
    timestamp: new Date().toISOString(),
    runtime: process.env.VERCEL ? 'vercel-serverless' : 'express-server',
    projectIdConfigured: Boolean(projectInfo.projectId),
    geminiConfigured: isGeminiConfigured(),
  });
}

export async function handleAdminUnlock(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in first.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address before accessing Admin Console.' });
  }

  const adminOk = await isVerifiedAdmin(user);
  if (!adminOk) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }

  const bucketKey = `admin_unlock_fail:${user.uid}`;
  const body = getBodyObject(req);
  const candidate = typeof body.password === 'string' ? body.password : '';

  if (!candidate) {
    return res.status(400).json({ error: 'Admin panel password is required.' });
  }

  // Verify against salted scrypt hash in constant time
  const ok = verifyAdminPassword(candidate);
  if (!ok) {
    const failLimit = checkRateLimit(bucketKey, 5, 15 * 60 * 1000);
    if (!failLimit.allowed) {
      return res.status(429).json({
        error: `Too many incorrect admin password attempts. Try again in ${failLimit.retryAfterSec} seconds.`,
      });
    }
    return res.status(403).json({
      error: `Incorrect admin password. ${failLimit.remaining} attempt(s) left before temporary lockout.`,
    });
  }

  clearRateLimit(bucketKey);
  const { secret } = getExamSigningSecret();
  const session = issueAdminSessionToken(user.uid, secret);

  return res.status(200).json({
    unlocked: true,
    adminSessionToken: session.token,
    issuedAtMs: session.issuedAtMs,
    expiresAtMs: session.expiresAtMs,
  });
}

export async function handleAdminVerifySession(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user || !user.emailVerified) {
    return res.status(401).json({ unlocked: false, error: 'Verified sign-in required.' });
  }

  const adminOk = await isVerifiedAdmin(user);
  if (!adminOk) {
    return res.status(403).json({ unlocked: false, error: 'Admin privileges required.' });
  }

  const check = requireAdminSession(req, user.uid);
  if (!check.valid) {
    return res.status(403).json({ unlocked: false, code: 'ADMIN_LOCKED', error: 'Admin panel is locked.' });
  }

  return res.status(200).json({ unlocked: true, expiresAtMs: check.expiresAtMs });
}

export async function handleAdminSystemHealth(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Verified email required.' });
  }

  const adminOk = await isVerifiedAdmin(user);
  if (!adminOk) {
    return res.status(403).json({ error: 'Admin privileges required for system diagnostics.' });
  }

  const vault = requireAdminSession(req, user.uid);
  if (!vault.valid) {
    return res.status(403).json({
      code: 'ADMIN_LOCKED',
      error: 'Admin panel is locked. Enter the admin password to unlock.',
    });
  }

  const [geminiProbe, adminProbes] = await Promise.all([
    probeGeminiHealth(),
    probeAdminBackendServices(),
  ]);

  const signingInfo = getExamSigningSecret();
  const projectInfo = getFirebaseProjectInfo();

  const overallStatus =
    geminiProbe.status === 'error' ||
    adminProbes.firebaseAuth.status === 'error' ||
    adminProbes.adminFirestore.status === 'error'
      ? 'degraded'
      : 'operational';

  return res.status(200).json({
    checkedAt: new Date().toISOString(),
    overallStatus,
    runtime: process.env.VERCEL ? 'Vercel Serverless Functions' : 'Express + Vite Server',
    nodeVersion: process.version,
    project: {
      projectId: projectInfo.projectId || 'not_configured',
      firestoreDatabaseId: projectInfo.firestoreDatabaseId,
      storageBucket: projectInfo.storageBucket || 'not_configured',
    },
    services: {
      firebaseAuth: adminProbes.firebaseAuth,
      adminFirestore: adminProbes.adminFirestore,
      adminStorage: adminProbes.adminStorage,
      geminiApi: geminiProbe,
      examTimerSigning: signingInfo.configured
        ? {
            status: 'healthy',
            detail: 'Persistent EXAM_SESSION_SECRET configured for HMAC-SHA256 exam receipts.',
          }
        : {
            status: 'degraded',
            detail:
              'Using ephemeral process-local HMAC key. Configure EXAM_SESSION_SECRET in Vercel/server env for multi-instance persistence.',
          },
      adminPasswordVault: {
        status: 'healthy',
        detail: `Salted scrypt password verification active (${getActiveAdminPasswordHash().source}) with 5-attempt lockout & 30-min signed vault sessions.`,
      },
      appCheck: process.env.VITE_FIREBASE_APPCHECK_SITE_KEY
        ? {
            status: 'healthy',
            detail: 'reCAPTCHA Enterprise / v3 App Check site key configured.',
          }
        : {
            status: 'not_configured',
            detail: 'Optional VITE_FIREBASE_APPCHECK_SITE_KEY not set.',
          },
    },
    envChecklist: [
      { key: 'GEMINI_API_KEY', present: isGeminiConfigured(), required: true },
      { key: 'EXAM_SESSION_SECRET', present: signingInfo.configured, required: false },
      {
        key: 'ADMIN_PANEL_PASSWORD_HASH',
        present: Boolean(process.env.ADMIN_PANEL_PASSWORD_HASH),
        required: false,
      },
      {
        key: 'FIREBASE_SERVICE_ACCOUNT_JSON / Admin Key',
        present: hasAdminServiceAccount(),
        required: false,
      },
      { key: 'Firebase Project ID', present: Boolean(projectInfo.projectId), required: true },
      {
        key: 'VITE_FIREBASE_APPCHECK_SITE_KEY',
        present: Boolean(process.env.VITE_FIREBASE_APPCHECK_SITE_KEY),
        required: false,
      },
    ],
    geminiModel: GEMINI_MODEL,
  });
}

export async function handleSignExamSession(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address before starting timed exams.' });
  }

  const limit = checkRateLimit(`sign_exam:${user.uid}`, 40, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many exam sessions created. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const attemptId = typeof body.attemptId === 'string' ? body.attemptId.trim() : '';
  const durationMinutes = Number(body.durationMinutes);
  const questionCount = Number(body.questionCount) || 1;

  if (!attemptId || !/^[a-zA-Z0-9_-]{4,128}$/.test(attemptId)) {
    return res.status(400).json({ error: 'Invalid attemptId.' });
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 300) {
    return res.status(400).json({ error: 'durationMinutes must be between 1 and 300.' });
  }

  const serverNowMs = Date.now();
  const startedAtMs = serverNowMs;
  const deadlineAtMs = startedAtMs + Math.round(durationMinutes * 60 * 1000);
  const { secret, configured } = getExamSigningSecret();

  const payload = `${user.uid}|${attemptId}|${startedAtMs}|${deadlineAtMs}|${questionCount}`;
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  return res.status(200).json({
    attemptId,
    uid: user.uid,
    serverNowMs,
    startedAtMs,
    deadlineAtMs,
    durationSec: Math.round(durationMinutes * 60),
    signature,
    signingMode: configured ? 'server_hmac_persistent' : 'server_hmac_ephemeral',
  });
}

export async function handleGenerateQuestions(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address first.' });
  }

  const limit = checkRateLimit(`gen_q:${user.uid}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `AI rate limit reached. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim() : '';
  const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim() : '';
  const chapterTitle = typeof body.chapterTitle === 'string' ? body.chapterTitle.trim() : '';

  if (!subjectName || !chapterTitle) {
    return res.status(400).json({ error: 'subjectName and chapterTitle are required.' });
  }

  try {
    const questions = await generateQuestionsWithGemini({
      subjectName: subjectName.slice(0, 120),
      subjectCode: subjectCode.slice(0, 20),
      chapterTitle: chapterTitle.slice(0, 200),
      topicName: typeof body.topicName === 'string' ? body.topicName.slice(0, 200) : undefined,
      textbookName:
        typeof body.textbookName === 'string' ? body.textbookName.slice(0, 200) : undefined,
      count: Math.min(Math.max(1, Number(body.count) || 5), 10),
      difficulty:
        typeof body.difficulty === 'string' ? body.difficulty.slice(0, 40) : 'board_level',
      questionTypes: Array.isArray(body.questionTypes)
        ? body.questionTypes.filter((t): t is string => typeof t === 'string').slice(0, 10)
        : ['mcq', 'assertion_reason', 'short_answer'],
      existingStems: Array.isArray(body.existingStems)
        ? body.existingStems.filter((s): s is string => typeof s === 'string').slice(0, 30)
        : [],
      examFocus: typeof body.examFocus === 'string' ? body.examFocus.slice(0, 160) : undefined,
      mcqOnly: Boolean(body.mcqOnly),
      mcqScope:
        body.mcqScope === 'book_inside' ||
        body.mcqScope === 'outside_application' ||
        body.mcqScope === 'balanced_mix'
          ? body.mcqScope
          : undefined,
    });

    return res.status(200).json({
      questions,
      model: GEMINI_MODEL,
      sourceType: 'ai_generated',
      verificationStatus: 'ai_generated',
      remainingQuota: limit.remaining,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to generate AI questions.',
    });
  }
}

export async function handleBulkGenerateBatch(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Verified email required.' });
  }

  const adminOk = await isVerifiedAdmin(user);
  if (!adminOk) {
    return res.status(403).json({ error: 'Admin privileges required for bulk question generation.' });
  }

  const vault = requireAdminSession(req, user.uid);
  if (!vault.valid) {
    return res.status(403).json({
      code: 'ADMIN_LOCKED',
      error: 'Admin panel is locked. Enter the admin password to unlock.',
    });
  }

  const limit = checkRateLimit(`bulk_gen:${user.uid}`, 200, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Bulk generation rate limit reached. Resume in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim() : '';
  const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim() : '';
  const chapterTitle = typeof body.chapterTitle === 'string' ? body.chapterTitle.trim() : '';

  if (!subjectName || !chapterTitle) {
    return res.status(400).json({ error: 'subjectName and chapterTitle are required.' });
  }

  try {
    const mcqOnly = body.mcqOnly !== false;
    const questions = await generateQuestionsWithGemini({
      subjectName: subjectName.slice(0, 120),
      subjectCode: subjectCode.slice(0, 20),
      chapterTitle: chapterTitle.slice(0, 200),
      topicName: typeof body.topicName === 'string' ? body.topicName.slice(0, 200) : undefined,
      textbookName:
        typeof body.textbookName === 'string' ? body.textbookName.slice(0, 200) : undefined,
      count: Math.min(Math.max(1, Number(body.batchSize) || 10), 15),
      difficulty: typeof body.difficulty === 'string' ? body.difficulty.slice(0, 40) : 'mixed',
      questionTypes: mcqOnly
        ? ['mcq']
        : Array.isArray(body.questionTypes)
        ? body.questionTypes.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : ['mcq', 'assertion_reason', 'numerical', 'short_answer', 'case_study'],
      existingStems: Array.isArray(body.existingStems)
        ? body.existingStems.filter((s): s is string => typeof s === 'string').slice(0, 30)
        : [],
      examFocus:
        typeof body.examFocus === 'string'
          ? body.examFocus.slice(0, 160)
          : 'CBSE Class XII 2026-27 Board MCQ Bank Expansion (Book-Inside & Outside Application)',
      mcqOnly,
      mcqScope:
        body.mcqScope === 'book_inside' ||
        body.mcqScope === 'outside_application' ||
        body.mcqScope === 'balanced_mix'
          ? body.mcqScope
          : 'balanced_mix',
    });

    return res.status(200).json({
      questions,
      model: GEMINI_MODEL,
      generatedAt: new Date().toISOString(),
      remainingQuota: limit.remaining,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Bulk batch generation failed.',
    });
  }
}

export async function handleGenerateFlashcards(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address first.' });
  }

  const limit = checkRateLimit(`flashcards:${user.uid}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Flashcard rate limit reached. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim() : '';
  const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim() : '';
  const chapterTitle = typeof body.chapterTitle === 'string' ? body.chapterTitle.trim() : '';

  if (!subjectName || !chapterTitle) {
    return res.status(400).json({ error: 'subjectName and chapterTitle are required.' });
  }

  try {
    const flashcards = await generateFlashcardsWithGemini({
      subjectName: subjectName.slice(0, 120),
      subjectCode: subjectCode.slice(0, 20),
      chapterTitle: chapterTitle.slice(0, 200),
      topicName: typeof body.topicName === 'string' ? body.topicName.slice(0, 200) : undefined,
      count: Math.min(Math.max(1, Number(body.count) || 6), 12),
    });

    return res.status(200).json({
      flashcards,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to generate flashcards.',
    });
  }
}

export async function handleEvaluateAnswer(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address first.' });
  }

  const limit = checkRateLimit(`eval:${user.uid}`, 30, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `AI evaluation rate limit reached. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim() : '';
  const questionStem = typeof body.questionStem === 'string' ? body.questionStem.trim() : '';
  const studentAnswer = typeof body.studentAnswer === 'string' ? body.studentAnswer.trim() : '';
  const referenceAnswer =
    typeof body.referenceAnswer === 'string' ? body.referenceAnswer.trim() : '';
  const maxMarks = Math.min(Math.max(1, Number(body.maxMarks) || 3), 10);

  if (!questionStem || !studentAnswer) {
    return res.status(400).json({ error: 'questionStem and studentAnswer are required.' });
  }

  try {
    const evaluation = await evaluateSubjectiveAnswerWithGemini({
      subjectName: subjectName.slice(0, 120) || 'CBSE Class 12',
      questionStem: questionStem.slice(0, 4000),
      studentAnswer: studentAnswer.slice(0, 6000),
      referenceAnswer: referenceAnswer.slice(0, 4000),
      markingScheme:
        typeof body.markingScheme === 'string' ? body.markingScheme.slice(0, 1500) : undefined,
      maxMarks,
    });

    return res.status(200).json({
      evaluation,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to evaluate answer.',
    });
  }
}

export async function handleWeaknessAnalysis(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Please verify your email address first.' });
  }

  const limit = checkRateLimit(`weakness:${user.uid}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Analysis rate limit reached. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  try {
    const analysis = await analyzeWeaknessesWithGemini({
      targetExamDate:
        typeof body.targetExamDate === 'string' ? body.targetExamDate.slice(0, 32) : undefined,
      overallAccuracy: Number(body.overallAccuracy) || 0,
      totalAttempts: Number(body.totalAttempts) || 0,
      subjectBreakdown: Array.isArray(body.subjectBreakdown)
        ? (body.subjectBreakdown as Array<{
            subjectName: string;
            accuracy: number;
            attempted: number;
          }>).slice(0, 12)
        : [],
      weakChapters: Array.isArray(body.weakChapters)
        ? (body.weakChapters as Array<{
            subjectName: string;
            chapterTitle: string;
            accuracy: number;
            mistakes: number;
          }>).slice(0, 15)
        : [],
      recentMistakes: Array.isArray(body.recentMistakes)
        ? (body.recentMistakes as Array<{
            subjectName: string;
            chapterTitle: string;
            conceptTag: string;
            questionType: string;
          }>).slice(0, 20)
        : [],
    });

    return res.status(200).json({
      analysis,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Weakness analysis failed.',
    });
  }
}

export async function handleParseDocument(req: ApiRequest, res: ApiResponse) {
  applySecurityHeaders(res);
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await verifyBearerToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!user.emailVerified) {
    return res.status(403).json({ error: 'Verified email required.' });
  }

  const adminOk = await isVerifiedAdmin(user);
  if (!adminOk) {
    return res.status(403).json({ error: 'Admin privileges required for document import.' });
  }

  const vault = requireAdminSession(req, user.uid);
  if (!vault.valid) {
    return res.status(403).json({
      code: 'ADMIN_LOCKED',
      error: 'Admin panel is locked. Enter the admin password to unlock.',
    });
  }

  const limit = checkRateLimit(`import_doc:${user.uid}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Import rate limit reached. Try again in ${limit.retryAfterSec} seconds.`,
    });
  }

  const body = getBodyObject(req);
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim() : '';
  const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim() : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'text/plain';
  const textContent = typeof body.textContent === 'string' ? body.textContent : undefined;
  const base64Data = typeof body.base64Data === 'string' ? body.base64Data : undefined;

  if (!subjectName || (!textContent && !base64Data)) {
    return res.status(400).json({ error: 'subjectName and document content are required.' });
  }

  if (base64Data && base64Data.length > 14 * 1024 * 1024) {
    return res.status(413).json({ error: 'PDF payload exceeds 10MB server limit.' });
  }

  try {
    const questions = await parseDocumentWithGemini({
      subjectName: subjectName.slice(0, 120),
      subjectCode: subjectCode.slice(0, 20),
      chapterTitle:
        typeof body.chapterTitle === 'string' ? body.chapterTitle.slice(0, 200) : undefined,
      sourceLabel:
        typeof body.sourceLabel === 'string'
          ? body.sourceLabel.slice(0, 160)
          : 'Uploaded Document',
      mimeType,
      textContent,
      base64Data,
      maxQuestions: Number(body.maxQuestions) || 15,
    });

    return res.status(200).json({
      questions,
      model: GEMINI_MODEL,
      extractedCount: questions.length,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Document extraction failed.',
    });
  }
}
