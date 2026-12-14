import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isLegacyBankQuestion,
  isOfficialVerifiedQuestion,
  OFFICIAL_VERIFIED_COUNT,
  SEED_CHAPTERS,
  SEED_QUESTIONS,
  SEED_SUBJECTS,
} from '../src/lib/seedData.ts';
import { OFFICIAL_VERIFIED_BANK } from '../src/lib/questionBanks/official/index.ts';
import {
  issueAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from '../server/adminAuth.ts';
import {
  computeFastHash,
  extractTokenSignature,
  isValidId,
  normalizeStemText,
  sanitizeId,
  scoreObjectiveAnswer,
  validateGeneratedQuestion,
} from '../src/lib/validation.ts';
import {
  disableOfflineMode,
  enableOfflineMode,
  isCloudUnavailableError,
  isLegacyQuestionsHidden,
  isOfflineMode,
  offlineAutosaveAttemptAnswer,
  offlineCreateQuizAndAttempt,
  offlineCreateStudyPlanWithTasks,
  offlineGetActiveStudyPlan,
  offlineGetChapters,
  offlineGetFlashcardsAndProgress,
  offlineGetQuestionBankStats,
  offlineGetQuestionSolution,
  offlineGetQuestionsByIds,
  offlineGetStudentDashboardData,
  offlineGetSubjects,
  offlineQueryQuestions,
  offlineSetQuestionHidden,
  offlineSubmitQuizAttemptAndRecordAnalytics,
  offlineToggleBookmark,
  setLegacyQuestionsHidden,
} from '../src/lib/offlineStore.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

function collectSourceFiles(dir: string, exts = ['.ts', '.tsx', '.css']): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

console.log('Running CBSE Class XII Platform Automated Verification Suite...');

test('ID validation and sanitization enforce Firestore safe character rules', () => {
  assert.equal(isValidId('sub_physics_042'), true);
  assert.equal(isValidId('bad/id..traversal'), false);
  const sanitized = sanitizeId('Chapter 1: Electric Charges!', 'ch', 40);
  assert.equal(isValidId(sanitized), true);
});

test('Provisional 2026-27 curriculum includes all 6 CBSE Class XII subjects with equal chapter quotas matching targetQuestionQuota', () => {
  const codes = SEED_SUBJECTS.map((s) => s.subjectCode).sort();
  assert.deepEqual(codes, ['041', '042', '043', '083', '106', '301']);
  assert.ok(SEED_CHAPTERS.length >= 40, 'Expected comprehensive chapter coverage across 6 subjects');
  for (const subj of SEED_SUBJECTS) {
    const sum = SEED_CHAPTERS.filter((c) => c.subjectId === subj.subjectId).reduce(
      (acc, c) => acc + c.targetQuestionQuota,
      0
    );
    assert.equal(
      sum,
      subj.targetQuestionQuota,
      `Expected chapter quotas for ${subj.subjectName} to sum to ${subj.targetQuestionQuota}, got ${sum}`
    );
  }
});

test('Seed question bank contains 7,000+ unique verified Book-Inside, Book-Back & Outside/HOTS MCQs (2,000+ Maths, 1,000+ each other subject) equally distributed across all 55 chapters', () => {
  assert.ok(
    SEED_QUESTIONS.length >= 7000,
    `Expected 7,000+ unique curated questions, got ${SEED_QUESTIONS.length}`
  );
  const unverifiedPyq = SEED_QUESTIONS.filter(
    (q) =>
      q.sourceType === 'cbse_pyq' &&
      (!isOfficialVerifiedQuestion(q) || !q.sourceReference || typeof q.sourceYear !== 'number')
  );
  assert.equal(
    unverifiedPyq.length,
    0,
    'Every CBSE PYQ entry must belong to OFFICIAL_VERIFIED_BANK with an explicit sourceReference and sourceYear'
  );

  const validSubjectIds = new Set(SEED_SUBJECTS.map((s) => s.subjectId));
  const validChapterIds = new Set(SEED_CHAPTERS.map((c) => c.chapterId));
  const ids = new Set<string>();
  const stemHashes = new Set<string>();
  const subjectCounts = new Map<string, number>();
  const chapterCounts = new Map<string, number>();
  let bookInsideCount = 0;
  let bookBackCount = 0;
  let outsideCount = 0;

  for (const q of SEED_QUESTIONS) {
    assert.ok(validSubjectIds.has(q.subjectId), `Invalid subjectId "${q.subjectId}" on ${q.questionId}`);
    assert.ok(validChapterIds.has(q.chapterId), `Invalid chapterId "${q.chapterId}" on ${q.questionId}`);
    assert.ok(!ids.has(q.questionId), `Duplicate seed questionId: ${q.questionId}`);
    ids.add(q.questionId);

    const hash = computeFastHash(normalizeStemText(q.questionText));
    assert.ok(!stemHashes.has(hash), `Duplicate normalized stem hash for ${q.questionId}: ${q.questionText}`);
    stemHashes.add(hash);

    subjectCounts.set(q.subjectId, (subjectCounts.get(q.subjectId) || 0) + 1);
    chapterCounts.set(q.chapterId, (chapterCounts.get(q.chapterId) || 0) + 1);

    const isOutside =
      q.tags?.includes('outside_application') || q.textbookCategory === 'competency_textbook';
    const isBookBack =
      q.sourceType === 'ncert_exercise' ||
      q.tags?.includes('book_back') ||
      q.textbookCategory === 'exercise';
    if (isOutside) {
      outsideCount++;
    } else if (isBookBack) {
      bookBackCount++;
    } else {
      bookInsideCount++;
    }

    if (q.questionType === 'single_choice_mcq') {
      assert.equal(q.answerOptions?.length, 4, `MCQ ${q.questionId} must have 4 options`);
      const optTexts = new Set(q.answerOptions!.map((o) => o.text.trim().toLowerCase()));
      assert.equal(optTexts.size, 4, `MCQ ${q.questionId} has duplicate options`);
      for (const opt of q.answerOptions!) {
        assert.ok(opt.text.trim().length > 0, `MCQ ${q.questionId} has empty option ${opt.label}`);
      }
      assert.ok(
        q.answerOptions!.some((o) => o.label === q.correctAnswer),
        `MCQ ${q.questionId} correctAnswer "${q.correctAnswer}" must match an option label`
      );
    }
  }

  for (const subj of SEED_SUBJECTS) {
    const count = subjectCounts.get(subj.subjectId) || 0;
    const minSubj = subj.targetQuestionQuota;
    assert.ok(
      count >= minSubj,
      `Expected >= ${minSubj} unique questions for ${subj.subjectName} (${subj.subjectId}), got ${count}`
    );
    const subjChapters = SEED_CHAPTERS.filter((c) => c.subjectId === subj.subjectId);
    const expectedEqualFloor = Math.floor(minSubj / subjChapters.length) - 5;
    for (const ch of subjChapters) {
      const chCount = chapterCounts.get(ch.chapterId) || 0;
      assert.ok(
        chCount >= expectedEqualFloor,
        `Expected equal coverage >= ${expectedEqualFloor} for ${ch.chapterId} (${ch.chapterName}), got ${chCount}`
      );
    }
  }

  assert.ok(bookInsideCount >= 1000, `Expected >= 1,000 Book-Inside NCERT questions, got ${bookInsideCount}`);
  assert.ok(bookBackCount >= 1000, `Expected >= 1,000 Book-Back Exercise questions, got ${bookBackCount}`);
  assert.ok(outsideCount >= 1000, `Expected >= 1,000 Outside/HOTS questions, got ${outsideCount}`);
});

test('Objective question scoring supports exact MCQ, numerical tolerance, and negative marking', () => {
  const mcqQ = {
    questionType: 'single_choice_mcq' as const,
    marks: 1,
    answerOptions: [
      { id: 'opt_A', label: 'A', text: 'Zero' },
      { id: 'opt_B', label: 'B', text: 'Infinity' },
    ],
  };
  const correctRes = scoreObjectiveAnswer(mcqQ, { correctAnswer: 'A' }, 'A', ['A'], true, 0.25);
  assert.equal(correctRes.isCorrect, true);
  assert.equal(correctRes.marksAwarded, 1);

  const wrongRes = scoreObjectiveAnswer(mcqQ, { correctAnswer: 'A' }, 'B', ['B'], true, 0.25);
  assert.equal(wrongRes.isCorrect, false);
  assert.equal(wrongRes.marksAwarded, -0.25);

  const numRes = scoreObjectiveAnswer(
    { questionType: 'numerical', marks: 2 },
    { correctAnswer: '9.8' },
    '9.81',
    []
  );
  assert.equal(numRes.isCorrect, true);
  assert.equal(numRes.marksAwarded, 2);
});

test('Duplicate detection and auto-validation reject duplicates and malformed MCQs', () => {
  const stem = 'Calculate the electric flux through a closed spherical surface enclosing charge q.';
  const hash = computeFastHash(normalizeStemText(stem));
  const tokens = extractTokenSignature(stem);

  const dupCheck = validateGeneratedQuestion(
    {
      questionType: 'single_choice_mcq',
      questionText: stem,
      answerOptions: [
        { id: 'opt_A', label: 'A', text: 'q/e0' },
        { id: 'opt_B', label: 'B', text: '0' },
        { id: 'opt_C', label: 'C', text: '2q/e0' },
        { id: 'opt_D', label: 'D', text: 'q*e0' },
      ],
      correctAnswer: 'A',
      explanation: 'By Gauss law the flux equals enclosed charge divided by permittivity.',
      difficulty: 'medium',
      marks: 1,
    },
    new Set([hash]),
    [tokens]
  );
  assert.equal(dupCheck.isDuplicate, true);
  assert.equal(dupCheck.qualityStatus, 'REJECTED');
});

test('Strict dark-purple visual identity enforced with zero bg-white or bg-slate classes in src/', () => {
  const root = process.cwd();
  const css = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');
  assert.match(css, /#090711/i);
  assert.match(css, /#151020/i);
  assert.match(css, /#8B5CF6/i);

  const files = collectSourceFiles(path.join(root, 'src'), ['.ts', '.tsx']);
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(
      content,
      /\bbg-white\b|\bbg-slate-/,
      `Found prohibited light/slate class in ${path.relative(root, f)}`
    );
  }
});

test('Client src/ never imports server-only SDKs (firebase-admin or @google/genai)', () => {
  const root = process.cwd();
  const files = collectSourceFiles(path.join(root, 'src'), ['.ts', '.tsx']);
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(
      content,
      /from\s+['"](firebase-admin|@google\/genai)/,
      `Server-only SDK leaked into client file ${path.relative(root, f)}`
    );
  }
});

test('Vercel serverless API endpoints and deployment configs exist', () => {
  const root = process.cwd();
  const required = [
    'vercel.json',
    'firebase.json',
    'firestore.rules',
    'storage.rules',
    'api/health.ts',
    'api/admin/unlock.ts',
    'api/admin/verify-session.ts',
    'api/admin/system-health.ts',
    'api/exam/sign-session.ts',
    'api/ai/generate-questions.ts',
    'api/ai/bulk-generate-batch.ts',
    'api/ai/generate-flashcards.ts',
    'api/ai/evaluate-answer.ts',
    'api/ai/weakness-analysis.ts',
    'api/import/parse-document.ts',
  ];
  for (const rel of required) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing required file: ${rel}`);
  }
});

test('Admin panel password uses salted scrypt hashing and uid-bound HMAC vault sessions', () => {
  const adminAuthPath = path.join(process.cwd(), 'server', 'adminAuth.ts');
  const source = fs.readFileSync(adminAuthPath, 'utf8');
  assert.doesNotMatch(source, /['"]friend['"]/, 'Plaintext admin password must never appear in server/adminAuth.ts');
  assert.match(source, /scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}/i, 'Expected salted scrypt hash in server/adminAuth.ts');

  assert.equal(verifyAdminPassword('friend'), true);
  assert.equal(verifyAdminPassword('Friend'), false);
  assert.equal(verifyAdminPassword('wrong-pass'), false);
  assert.equal(verifyAdminPassword(''), false);

  const secret = 'test-signing-secret-0123456789abcdef';
  const issued = issueAdminSessionToken('uid_admin_1', secret);
  assert.equal(verifyAdminSessionToken(issued.token, 'uid_admin_1', secret).valid, true);
  assert.equal(verifyAdminSessionToken(issued.token, 'uid_other_user', secret).valid, false);
  assert.equal(verifyAdminSessionToken(`${issued.token}tamper`, 'uid_admin_1', secret).valid, false);
});

test('Official Verified NCERT, Exemplar & CBSE PYQ bank covers all 6 subjects and all 55 chapters (>=10 real verified MCQs per lesson) with citations and zero placeholder options', () => {
  assert.ok(
    OFFICIAL_VERIFIED_BANK.length >= 560,
    `Expected >= 560 source-verified official questions, got ${OFFICIAL_VERIFIED_BANK.length}`
  );
  assert.equal(OFFICIAL_VERIFIED_COUNT, OFFICIAL_VERIFIED_BANK.length);

  const coveredSubjects = new Set<string>();
  const chapterCounts = new Map<string, number>();
  const officialIds = new Set<string>();
  const officialStemHashes = new Set<string>();
  const answerDistribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  const forbiddenPatterns = [
    /unrelated literary choice/i,
    /தொடர்பில்லாத விடை/,
    /none of the above/i,
    /placeholder/i,
  ];

  for (const q of OFFICIAL_VERIFIED_BANK) {
    assert.ok(!officialIds.has(q.questionId), `Duplicate official questionId: ${q.questionId}`);
    officialIds.add(q.questionId);

    const stemHash = computeFastHash(normalizeStemText(q.questionText));
    assert.ok(
      !officialStemHashes.has(stemHash),
      `Duplicate official normalized stem on ${q.questionId}: ${q.questionText}`
    );
    officialStemHashes.add(stemHash);

    coveredSubjects.add(q.subjectId);
    chapterCounts.set(q.chapterId, (chapterCounts.get(q.chapterId) || 0) + 1);
    assert.ok(
      q.sourceReference && q.sourceReference.trim().length >= 10,
      `Official question ${q.questionId} must include a verified sourceReference`
    );
    if (q.sourceType === 'cbse_pyq') {
      assert.equal(
        typeof q.sourceYear,
        'number',
        `Official CBSE PYQ ${q.questionId} must include a numeric sourceYear`
      );
    }
    assert.equal(q.answerOptions.length, 4, `Official question ${q.questionId} must have 4 options`);
    const texts = new Set(q.answerOptions.map((o) => o.text.trim().toLowerCase()));
    assert.equal(texts.size, 4, `Official question ${q.questionId} has duplicate options`);
    assert.ok(
      ['A', 'B', 'C', 'D'].includes(q.correctAnswer),
      `Official question ${q.questionId} has invalid correctAnswer ${q.correctAnswer}`
    );
    answerDistribution[q.correctAnswer] = (answerDistribution[q.correctAnswer] || 0) + 1;
    for (const opt of q.answerOptions) {
      for (const rx of forbiddenPatterns) {
        assert.doesNotMatch(
          opt.text,
          rx,
          `Official question ${q.questionId} contains disallowed option text: ${opt.text}`
        );
      }
    }
  }

  assert.equal(coveredSubjects.size, 6, 'Official verified bank must cover all 6 subjects');
  assert.equal(
    chapterCounts.size,
    SEED_CHAPTERS.length,
    `Official verified bank must cover all ${SEED_CHAPTERS.length} chapters, got ${chapterCounts.size}`
  );
  for (const ch of SEED_CHAPTERS) {
    const chCount = chapterCounts.get(ch.chapterId) || 0;
    assert.ok(
      chCount >= 10,
      `Expected >= 10 official source-verified MCQs for ${ch.chapterId} (${ch.chapterName}), got ${chCount}`
    );
  }
  for (const letter of ['A', 'B', 'C', 'D'] as const) {
    assert.ok(
      answerDistribution[letter] >= 100,
      `Expected balanced option distribution (>=100 for ${letter}), got ${answerDistribution[letter]}`
    );
  }
});

test('Offline Fail-Safe Engine hides legacy questions by default, supports Hide/Unhide toggle, and powers full non-AI study workflow', () => {
  assert.equal(isCloudUnavailableError(new Error('FirebaseError: resource-exhausted quota exceeded')), true);
  assert.equal(isCloudUnavailableError(new Error('Failed to get document because the client is offline.')), true);

  enableOfflineMode('quota_or_network_fallback');
  assert.equal(isOfflineMode(), true);

  const subjects = offlineGetSubjects();
  assert.equal(subjects.length, 6, 'Offline bank must expose all 6 CBSE subjects');

  const chapters = offlineGetChapters();
  assert.equal(chapters.length, 55, 'Offline bank must expose all 55 chapters');

  // By default, previous/legacy questions are hidden and ONLY source-verified official questions are served
  assert.equal(isLegacyQuestionsHidden(), true, 'Legacy questions must be hidden by default');
  const defaultVisibleQs = offlineQueryQuestions({ pageSize: 3000 });
  assert.equal(defaultVisibleQs.length, OFFICIAL_VERIFIED_BANK.length);
  assert.ok(
    defaultVisibleQs.every((q) => isOfficialVerifiedQuestion(q) && !isLegacyBankQuestion(q)),
    'When legacy hide is active, every student-visible question must be official_verified'
  );

  // Per-question admin hide/unhide works cleanly in offline mode
  const targetHideId = defaultVisibleQs[0].questionId;
  offlineSetQuestionHidden(targetHideId, true);
  assert.equal(
    offlineQueryQuestions({ pageSize: 3000 }).some((q) => q.questionId === targetHideId),
    false,
    'Individually hidden question must not appear in student queries'
  );
  offlineSetQuestionHidden(targetHideId, false);
  assert.equal(
    offlineQueryQuestions({ pageSize: 3000 }).some((q) => q.questionId === targetHideId),
    true,
    'Unhiding an individually hidden question must restore it'
  );

  // Toggling Hide Legacy OFF restores the full 7,000+ bank; toggling back ON hides legacy again
  setLegacyQuestionsHidden(false);
  const statsAll = offlineGetQuestionBankStats();
  const totalFromStats = statsAll
    .filter((s) => s.scope === 'subject')
    .reduce((sum, s) => sum + s.totalQuestions, 0);
  assert.ok(totalFromStats >= 7000, `Expected >= 7,000 offline stats total when legacy visible, got ${totalFromStats}`);
  const allMathQs = offlineQueryQuestions({ subjectId: 'sub_maths_041', pageSize: 2500 });
  assert.ok(allMathQs.length >= 2000, `Expected >= 2,000 offline Maths MCQs when legacy visible, got ${allMathQs.length}`);

  setLegacyQuestionsHidden(true);
  const mathQs = offlineQueryQuestions({ subjectId: 'sub_maths_041', pageSize: 2500 });
  assert.ok(mathQs.length >= 130, `Expected >= 130 verified official Maths MCQs, got ${mathQs.length}`);
  assert.ok(mathQs.every((q) => Boolean(q.sourceReference)), 'Every visible Maths MCQ must include sourceReference');

  const sampleIds = mathQs.slice(0, 5).map((q) => q.questionId);
  const fetchedById = offlineGetQuestionsByIds(sampleIds);
  assert.equal(fetchedById.length, 5);

  const sol = offlineGetQuestionSolution(sampleIds[0]);
  assert.ok(sol && sol.correctAnswer && sol.explanation, 'Offline solution must be available for every seeded question');

  const { quiz, attempt } = offlineCreateQuizAndAttempt({
    userId: 'offline_student',
    title: 'Offline Maths Drill',
    quizType: 'chapter_practice',
    feedbackMode: 'immediate',
    subjectId: 'sub_maths_041',
    academicSessionId: '2026_27',
    chapterIds: [mathQs[0].chapterId],
    questionIds: sampleIds,
    durationMinutes: 10,
    totalMarks: 5,
    serverDeadlineMs: Date.now() + 600_000,
  });

  offlineAutosaveAttemptAnswer(
    attempt.attemptId,
    'offline_student',
    sampleIds[0],
    sol.correctAnswer,
    [sol.correctAnswer],
    false,
    [sampleIds[0]],
    [],
    30
  );

  const result = offlineSubmitQuizAttemptAndRecordAnalytics({
    attempt,
    quiz,
    submissionStatus: 'submitted',
    answeredQuestionIds: [sampleIds[0]],
    markedForReview: [],
    score: 1,
    maximumScore: 5,
    accuracy: 100,
    timeSpent: 30,
    correctCount: 1,
    incorrectCount: 0,
    skippedCount: 4,
    chapterBreakdown: [
      {
        chapterId: mathQs[0].chapterId,
        chapterName: mathQs[0].chapterName || 'Chapter 1',
        total: 5,
        correct: 1,
        accuracy: 20,
      },
    ],
    improvementSuggestions: ['Practice more examples'],
    suspiciousActivitySummary: attempt.suspiciousActivitySummary,
    mistakesToLog: [],
  });
  assert.equal(result.score, 1);

  const bookmarked = offlineToggleBookmark('offline_student', sampleIds[0], 'sub_maths_041', mathQs[0].chapterId);
  assert.equal(bookmarked, true);

  const fcBundle = offlineGetFlashcardsAndProgress();
  assert.ok(fcBundle.flashcards.length > 0, 'Offline flashcards must be available');

  offlineCreateStudyPlanWithTasks('offline_student', '2026_27', '2027-02-15', 120, ['sub_maths_041'], [
    {
      subjectId: 'sub_maths_041',
      chapterId: mathQs[0].chapterId,
      taskType: 'ncert_practice',
      taskName: 'Revise Relations and Functions',
      scheduledDate: '2026-12-14',
      estimatedDuration: 45,
      completionStatus: 'pending',
    },
  ]);
  const planBundle = offlineGetActiveStudyPlan();
  assert.ok(planBundle.plan && planBundle.tasks.length === 1);

  const dash = offlineGetStudentDashboardData();
  assert.equal(dash.results.length, 1);
  assert.equal(dash.bookmarks.length, 1);
  assert.equal(dash.tasks.length, 1);

  disableOfflineMode();
  assert.equal(isOfflineMode(), false);
});

console.log(`\nAll ${passed} CBSE Class XII platform verification checks passed.`);

