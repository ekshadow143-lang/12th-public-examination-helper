import type { AnswerOption, Difficulty, QuestionType } from '../types/database';
import type { GeneratedQuestionCandidate } from './validation';

const QUESTION_TYPE_MAP: Record<string, QuestionType> = {
  mcq: 'single_choice_mcq',
  single_choice_mcq: 'single_choice_mcq',
  multiple_select: 'multiple_select_mcq',
  multiple_select_mcq: 'multiple_select_mcq',
  assertion_reason: 'assertion_reason',
  true_false: 'true_false',
  fill_blank: 'fill_blanks',
  fill_blanks: 'fill_blanks',
  match_following: 'match_following',
  numerical: 'numerical',
  short_answer: 'short_answer',
  long_answer: 'long_answer',
  case_study: 'case_study',
  passage_based: 'passage_based',
  comprehension: 'passage_based',
  diagram_based: 'diagram_based',
  coding: 'coding',
  sql_query: 'coding',
  output_prediction: 'output_prediction',
  mathematical_proof: 'mathematical_proof',
  grammar_writing: 'short_answer',
};

export function normalizeQuestionType(raw: unknown): QuestionType {
  if (typeof raw !== 'string') return 'single_choice_mcq';
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return QUESTION_TYPE_MAP[key] || 'single_choice_mcq';
}

export function normalizeDifficulty(raw: unknown): Difficulty {
  if (typeof raw !== 'string') return 'medium';
  const key = raw.trim().toLowerCase();
  if (key === 'easy' || key === 'foundation') return 'easy';
  if (key === 'hard' || key === 'board_level' || key === 'advanced') return 'hard';
  return 'medium';
}

export function normalizeGeminiQuestionCandidate(
  raw: Record<string, unknown>
): GeneratedQuestionCandidate {
  const questionType = normalizeQuestionType(raw.questionType);
  const difficulty = normalizeDifficulty(raw.difficulty);
  const rawOptions = Array.isArray(raw.options)
    ? raw.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
    : Array.isArray(raw.answerOptions)
    ? raw.answerOptions.map((o) =>
        typeof o === 'string'
          ? o
          : typeof o === 'object' && o !== null && 'text' in o
          ? String((o as { text: unknown }).text)
          : ''
      ).filter(Boolean)
    : [];

  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const answerOptions: AnswerOption[] | undefined =
    rawOptions.length > 0
      ? rawOptions.slice(0, 6).map((text, idx) => ({
          id: `opt_${labels[idx] || idx}`,
          label: labels[idx] || String(idx + 1),
          text: text.trim(),
        }))
      : questionType === 'true_false'
      ? [
          { id: 'opt_A', label: 'A', text: 'True' },
          { id: 'opt_B', label: 'B', text: 'False' },
        ]
      : undefined;

  let correctAnswer = typeof raw.correctAnswer === 'string' ? raw.correctAnswer.trim() : '';
  if (answerOptions && correctAnswer) {
    // Normalize if Gemini returned exact text or label
    const matched = answerOptions.find(
      (o) =>
        o.label.toLowerCase() === correctAnswer.toLowerCase() ||
        o.text.toLowerCase() === correctAnswer.toLowerCase()
    );
    if (matched && (questionType === 'single_choice_mcq' || questionType === 'assertion_reason' || questionType === 'true_false')) {
      correctAnswer = matched.label;
    }
  }

  let distractorExplanations: Record<string, string> | undefined;
  if (Array.isArray(raw.distractorExplanations) && raw.distractorExplanations.length > 0) {
    distractorExplanations = {};
    raw.distractorExplanations.forEach((item, idx) => {
      if (typeof item === 'string' && item.trim()) {
        distractorExplanations![labels[idx] || `Note ${idx + 1}`] = item.trim();
      }
    });
  } else if (
    raw.distractorExplanations &&
    typeof raw.distractorExplanations === 'object' &&
    !Array.isArray(raw.distractorExplanations)
  ) {
    distractorExplanations = raw.distractorExplanations as Record<string, string>;
  }

  const solutionSteps = Array.isArray(raw.solutionSteps)
    ? raw.solutionSteps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : undefined;

  const marks = Math.max(1, Math.min(10, Math.round(Number(raw.marks) || 1)));
  const questionText =
    typeof raw.stem === 'string'
      ? raw.stem.trim()
      : typeof raw.questionText === 'string'
      ? raw.questionText.trim()
      : '';

  const rawScope =
    typeof raw.sourceScopeTag === 'string' ? raw.sourceScopeTag.trim().toLowerCase() : '';
  const isOutside =
    rawScope === 'outside_application' ||
    rawScope === 'outside' ||
    rawScope === 'hots' ||
    rawScope === 'application';
  const tags = isOutside ? ['outside_application'] : ['book_inside'];

  return {
    questionType,
    questionText,
    answerOptions,
    correctAnswer: correctAnswer || (answerOptions?.[0]?.label ?? 'Refer to marking scheme'),
    explanation:
      typeof raw.explanation === 'string' && raw.explanation.trim().length > 0
        ? raw.explanation.trim()
        : 'Refer to the CBSE Class XII NCERT textbook derivation and marking scheme.',
    whyCorrect: typeof raw.whyCorrect === 'string' ? raw.whyCorrect.trim() : undefined,
    distractorExplanations,
    solutionSteps,
    revisionNote: typeof raw.revisionNote === 'string' ? raw.revisionNote.trim() : undefined,
    concept: typeof raw.conceptTag === 'string' ? raw.conceptTag.trim() : undefined,
    difficulty,
    marks,
    codeSnippet:
      typeof raw.codeSnippet === 'string' && raw.codeSnippet.trim().length > 0
        ? raw.codeSnippet.trim()
        : undefined,
    tags,
    textbookCategory: isOutside ? 'competency_textbook' : 'textbook_concept',
  };
}
