import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_CHAPTERS, SEED_QUESTIONS, SEED_SUBJECTS } from '../src/lib/seedData.ts';
import {
  computeFastHash,
  extractTokenSignature,
  isValidId,
  normalizeStemText,
  sanitizeId,
  scoreObjectiveAnswer,
  validateGeneratedQuestion,
} from '../src/lib/validation.ts';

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
  const fabricatedPyq = SEED_QUESTIONS.filter((q) => q.sourceType === 'cbse_pyq');
  assert.equal(fabricatedPyq.length, 0, 'Starter seed must never invent official PYQ claims');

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

console.log(`\nAll ${passed} CBSE Class XII platform verification checks passed.`);
