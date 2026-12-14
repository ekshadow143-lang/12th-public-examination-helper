import type {
  AnswerOption,
  Difficulty,
  QualityStatus,
  Question,
  QuestionSolution,
  QuestionType,
  QuestionValidationReport,
} from '../types/database';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_PATTERN.test(id);
}

export function sanitizeId(raw: string, prefix = 'id', maxLen = 64): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  const base = cleaned || `${prefix}_${Date.now()}`;
  return base.slice(0, Math.min(maxLen, 128));
}

export function generateStableId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return sanitizeId(`${prefix}_${ts}_${rand}`, prefix, 60);
}

export function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function normalizeStemText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\$\$?[^$]+\$\$?/g, (match) => match.replace(/\s+/g, ''))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTokenSignature(text: string, maxTokens = 40): string[] {
  const stopWords = new Set([
    'the', 'is', 'of', 'in', 'to', 'a', 'an', 'and', 'or', 'for', 'with',
    'on', 'at', 'by', 'from', 'as', 'that', 'this', 'which', 'what', 'are',
    'was', 'were', 'be', 'been', 'being', 'if', 'then', 'find', 'calculate',
    'value', 'following', 'given', 'when', 'where', 'how', 'does', 'not',
  ]);
  const tokens = normalizeStemText(text)
    .split(' ')
    .filter((tok) => tok.length > 2 && !stopWords.has(tok));
  return Array.from(new Set(tokens)).sort().slice(0, maxTokens);
}

export function computeJaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function computeFastHash(input: string): string {
  // Deterministic 64-bit FNV-1a hex digest usable synchronously in browser and Node
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface ScoreResult {
  isCorrect: boolean;
  isAttempted: boolean;
  isSubjective: boolean;
  marksAwarded: number;
}

export const OBJECTIVE_QUESTION_TYPES = new Set<QuestionType>([
  'single_choice_mcq',
  'multiple_select_mcq',
  'assertion_reason',
  'true_false',
  'fill_blanks',
  'match_following',
  'numerical',
  'output_prediction',
]);

export const SUBJECTIVE_QUESTION_TYPES = new Set<QuestionType>([
  'short_answer',
  'long_answer',
  'case_study',
  'passage_based',
  'diagram_based',
  'coding',
  'mathematical_proof',
]);

export function isObjectiveQuestion(question: Pick<Question, 'questionType' | 'answerOptions'>): boolean {
  if (OBJECTIVE_QUESTION_TYPES.has(question.questionType)) return true;
  if (
    (question.questionType === 'case_study' ||
      question.questionType === 'passage_based' ||
      question.questionType === 'diagram_based') &&
    Array.isArray(question.answerOptions) &&
    question.answerOptions.length >= 2
  ) {
    return true;
  }
  return false;
}

function normalizeAnswerStr(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function scoreObjectiveAnswer(
  question: Pick<Question, 'questionType' | 'marks' | 'answerOptions'>,
  solution: Pick<QuestionSolution, 'correctAnswer' | 'acceptedAnswers'> | undefined,
  submittedAnswer: string | undefined,
  selectedOptions: string[] | undefined,
  negativeMarking = false,
  negativePenaltyFraction = 0.25
): ScoreResult {
  const objective = isObjectiveQuestion(question);
  const rawAnswer = (submittedAnswer ?? '').trim();
  const opts = (selectedOptions ?? []).filter(Boolean);
  const isAttempted = rawAnswer.length > 0 || opts.length > 0;

  if (!isAttempted) {
    return { isCorrect: false, isAttempted: false, isSubjective: !objective, marksAwarded: 0 };
  }

  if (!objective || !solution) {
    return { isCorrect: false, isAttempted: true, isSubjective: !objective, marksAwarded: 0 };
  }

  let isCorrect = false;
  const correctNorm = normalizeAnswerStr(solution.correctAnswer);
  const accepted = (solution.acceptedAnswers ?? []).map(normalizeAnswerStr);

  if (question.questionType === 'multiple_select_mcq') {
    const expectedSet = new Set(
      solution.correctAnswer
        .split(/[,|;]/)
        .map(normalizeAnswerStr)
        .filter(Boolean)
    );
    const chosenSet = new Set(
      (opts.length > 0 ? opts : rawAnswer.split(/[,|;]/))
        .map(normalizeAnswerStr)
        .filter(Boolean)
    );
    isCorrect =
      expectedSet.size > 0 &&
      expectedSet.size === chosenSet.size &&
      Array.from(expectedSet).every((item) => chosenSet.has(item));
  } else if (question.questionType === 'numerical') {
    const numSub = parseFloat(rawAnswer.replace(/[^0-9eE.+-]/g, ''));
    const numExp = parseFloat(solution.correctAnswer.replace(/[^0-9eE.+-]/g, ''));
    if (!Number.isNaN(numSub) && !Number.isNaN(numExp)) {
      const tolerance = Math.max(Math.abs(numExp) * 0.015, 0.01);
      isCorrect = Math.abs(numSub - numExp) <= tolerance;
    } else {
      const subNorm = normalizeAnswerStr(rawAnswer);
      isCorrect = subNorm === correctNorm || accepted.includes(subNorm);
    }
  } else {
    const subNorm = normalizeAnswerStr(rawAnswer || opts[0] || '');
    // Match either by option label (A/B/C/D), option id, or full option text
    const matchedOpt = (question.answerOptions ?? []).find(
      (o) =>
        normalizeAnswerStr(o.label) === subNorm ||
        normalizeAnswerStr(o.id) === subNorm ||
        normalizeAnswerStr(o.text) === subNorm
    );
    const correctOpt = (question.answerOptions ?? []).find(
      (o) =>
        normalizeAnswerStr(o.label) === correctNorm ||
        normalizeAnswerStr(o.id) === correctNorm ||
        normalizeAnswerStr(o.text) === correctNorm
    );

    if (matchedOpt && correctOpt) {
      isCorrect = matchedOpt.id === correctOpt.id || matchedOpt.label === correctOpt.label;
    } else {
      isCorrect = subNorm === correctNorm || accepted.includes(subNorm);
    }
  }

  let marksAwarded = 0;
  if (isCorrect) {
    marksAwarded = question.marks;
  } else if (negativeMarking && isAttempted) {
    marksAwarded = -Number((question.marks * negativePenaltyFraction).toFixed(2));
  }

  return { isCorrect, isAttempted: true, isSubjective: false, marksAwarded };
}

export interface GeneratedQuestionCandidate {
  questionType: QuestionType;
  questionText: string;
  answerOptions?: AnswerOption[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  explanation: string;
  whyCorrect?: string;
  distractorExplanations?: Record<string, string>;
  solutionSteps?: string[];
  revisionNote?: string;
  formulasOrReactions?: string[];
  concept?: string;
  hint?: string;
  difficulty: Difficulty;
  marks: number;
  codeSnippet?: string;
  expectedOutput?: string;
  tags?: string[];
  textbookCategory?: 'textbook_concept' | 'competency_textbook';
}

export function validateGeneratedQuestion(
  candidate: GeneratedQuestionCandidate,
  existingHashes: Set<string>,
  existingTokenSignatures: string[][]
): {
  qualityStatus: QualityStatus;
  report: QuestionValidationReport;
  isDuplicate: boolean;
  stemHash: string;
  tokens: string[];
} {
  const issues: string[] = [];
  const normalizedStem = normalizeStemText(candidate.questionText || '');
  const stemHash = computeFastHash(normalizedStem);
  const tokens = extractTokenSignature(candidate.questionText || '');

  let isDuplicate = false;
  if (existingHashes.has(stemHash)) {
    isDuplicate = true;
    issues.push('Exact duplicate question stem detected');
  } else {
    for (const sig of existingTokenSignatures) {
      const sim = computeJaccardSimilarity(tokens, sig);
      if (sim >= 0.82) {
        isDuplicate = true;
        issues.push(`Near-duplicate stem detected (similarity ${(sim * 100).toFixed(0)}%)`);
        break;
      }
    }
  }

  if (!candidate.questionText || candidate.questionText.trim().length < 12) {
    issues.push('Question stem is missing or too short');
  }

  if (!candidate.correctAnswer || candidate.correctAnswer.trim().length === 0) {
    issues.push('Correct answer is missing');
  }

  if (!candidate.explanation || candidate.explanation.trim().length < 15) {
    issues.push('Explanation is missing or too brief');
  }

  if (typeof candidate.marks !== 'number' || candidate.marks <= 0 || candidate.marks > 20) {
    issues.push('Marks must be between 1 and 20');
  }

  if (candidate.questionType === 'single_choice_mcq' || candidate.questionType === 'assertion_reason') {
    const opts = candidate.answerOptions ?? [];
    if (opts.length !== 4) {
      issues.push('Single-choice MCQ / Assertion-Reason must have exactly 4 options');
    } else {
      const optionTexts = new Set(opts.map((o) => normalizeAnswerStr(o.text)));
      if (optionTexts.size < 4) {
        issues.push('MCQ contains duplicate answer options');
      }
      const normAns = normalizeAnswerStr(candidate.correctAnswer);
      const hasMatch = opts.some(
        (o) =>
          normalizeAnswerStr(o.label) === normAns ||
          normalizeAnswerStr(o.id) === normAns ||
          normalizeAnswerStr(o.text) === normAns
      );
      if (!hasMatch) {
        issues.push('Correct answer does not match any of the 4 MCQ options');
      }
    }
  }

  if (candidate.questionType === 'coding' || candidate.questionType === 'output_prediction') {
    if (!candidate.codeSnippet || candidate.codeSnippet.trim().length < 6) {
      issues.push('Coding / output-prediction question is missing a code snippet');
    }
  }

  const score = Math.max(0, 100 - issues.length * 25);
  let qualityStatus: QualityStatus = 'AUTO_VALIDATED';
  if (isDuplicate || issues.length >= 2) {
    qualityStatus = 'REJECTED';
  } else if (issues.length === 1) {
    qualityStatus = 'NEEDS_REVIEW';
  }

  return {
    qualityStatus,
    isDuplicate,
    stemHash,
    tokens,
    report: {
      passed: qualityStatus === 'AUTO_VALIDATED',
      score,
      issues,
      checkedAt: new Date().toISOString(),
    },
  };
}
