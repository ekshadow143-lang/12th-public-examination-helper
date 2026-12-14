import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in environment secrets to use AI features.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

async function withRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message.toLowerCase() : String(error);
      const isTransient =
        message.includes('429') ||
        message.includes('503') ||
        message.includes('resource_exhausted') ||
        message.includes('overloaded') ||
        message.includes('timeout') ||
        message.includes('fetch failed');
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }
      const backoffMs = 600 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
  throw lastError;
}

const QUESTION_ITEM_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    stem: { type: Type.STRING, description: 'Clear CBSE Class 12 exam question text. Use LaTeX $...$ for math/chemistry formulas.' },
    questionType: {
      type: Type.STRING,
      description:
        'One of: mcq, multiple_select, assertion_reason, true_false, fill_blank, match_following, numerical, short_answer, long_answer, case_study, coding, output_prediction, sql_query, comprehension, grammar_writing',
    },
    difficulty: { type: Type.STRING, description: 'One of: easy, medium, hard, board_level' },
    marks: { type: Type.NUMBER, description: 'CBSE board marks: 1, 2, 3, 4, or 5' },
    options: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exactly 4 distinct options for mcq, multiple_select, assertion_reason, or 2 options (True, False) for true_false. Empty array for subjective/numerical.',
    },
    correctAnswer: {
      type: Type.STRING,
      description: 'Exact correct option text (for mcq/assertion_reason/true_false), comma-separated answers (for multiple_select), numeric string (for numerical), or model answer summary (for subjective).',
    },
    explanation: { type: Type.STRING, description: 'Detailed CBSE board-standard explanation with formulas/concepts.' },
    whyCorrect: { type: Type.STRING, description: 'Concise reason why the correct answer holds.' },
    distractorExplanations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Why each incorrect option is wrong (for objective questions).',
    },
    solutionSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Ordered step-by-step marking-scheme solution steps.',
    },
    revisionNote: { type: Type.STRING, description: 'One high-yield takeaway note for quick board revision.' },
    conceptTag: { type: Type.STRING, description: 'Specific CBSE subtopic or concept name.' },
    bloomLevel: { type: Type.STRING, description: 'One of: remember, understand, apply, analyze, evaluate' },
    cognitiveSkill: { type: Type.STRING, description: 'One of: recall, conceptual, numerical, application, analytical, coding, writing' },
    codeSnippet: { type: Type.STRING, description: 'Optional Python or SQL snippet for Computer Science questions; empty string if not applicable.' },
    estimatedTimeSec: { type: Type.NUMBER, description: 'Realistic board exam seconds (60 to 420).' },
    markingScheme: { type: Type.STRING, description: 'CBSE step-marking breakdown.' },
    sourceScopeTag: {
      type: Type.STRING,
      description: 'One of: book_inside (directly from NCERT textbook definitions, examples, in-text lines, derivations, or back exercises) or outside_application (unseen CBSE competency, HOTS numerical, real-world application, or conceptual trap within the 2026-27 syllabus).',
    },
  },
  required: [
    'stem',
    'questionType',
    'difficulty',
    'marks',
    'options',
    'correctAnswer',
    'explanation',
    'whyCorrect',
    'solutionSteps',
    'revisionNote',
    'conceptTag',
    'bloomLevel',
    'cognitiveSkill',
    'estimatedTimeSec',
    'markingScheme',
  ],
};

const GENERATED_QUESTIONS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: QUESTION_ITEM_SCHEMA,
    },
  },
  required: ['questions'],
};

export interface GenerateQuestionsInput {
  subjectName: string;
  subjectCode: string;
  chapterTitle: string;
  topicName?: string;
  textbookName?: string;
  count: number;
  difficulty: string;
  questionTypes: string[];
  existingStems?: string[];
  examFocus?: string;
  mcqOnly?: boolean;
  mcqScope?: 'book_inside' | 'outside_application' | 'balanced_mix';
}

export async function generateQuestionsWithGemini(input: GenerateQuestionsInput) {
  const ai = getGeminiClient();
  const count = Math.min(Math.max(1, Math.floor(input.count || 5)), 15);
  const mcqOnly = Boolean(input.mcqOnly);
  const allowedTypes = mcqOnly
    ? 'mcq'
    : input.questionTypes && input.questionTypes.length > 0
    ? input.questionTypes.join(', ')
    : 'mcq, assertion_reason, numerical, short_answer';

  const scopeGuidance =
    input.mcqScope === 'book_inside'
      ? `CONTENT SCOPE (BOOK-INSIDE NCERT ONLY):
- Every question MUST come strictly from inside the prescribed NCERT Class XII textbook: in-text facts, bold definitions, theorems, derivations, worked examples, tables, diagrams, and NCERT back-exercise concepts.
- Set sourceScopeTag to "book_inside" for every item.`
      : input.mcqScope === 'outside_application'
      ? `CONTENT SCOPE (OUTSIDE / APPLICATION / HOTS MCQs ONLY):
- Every question MUST be an unseen board-style application, HOTS numerical, multi-concept reasoning problem, case-inspired conceptual trap, or standard reference/exemplar-level variation strictly within the 2026-27 CBSE Class XII syllabus (no out-of-syllabus topics).
- Set sourceScopeTag to "outside_application" for every item.`
      : `CONTENT SCOPE (BALANCED BOOK-INSIDE + OUTSIDE MIX):
- Split the batch approximately 50% Book-Inside NCERT textbook/exercise questions (sourceScopeTag: "book_inside") and 50% Outside / Application / HOTS competency MCQs within the 2026-27 syllabus (sourceScopeTag: "outside_application").`;

  const mcqStrictRule = mcqOnly
    ? `\nSTRICT LIVE-TEST MCQ ACCURACY RULES:
- EVERY single item MUST have questionType = "mcq" (single-choice multiple-choice question with marks = 1).
- Provide EXACTLY 4 distinct, plausible options (no "All of the above" filler unless mathematically/factually essential, no duplicate options).
- Independently solve every numerical, sign, formula, unit, code trace, or grammar rule step-by-step BEFORE choosing correctAnswer, and verify that correctAnswer matches ONE of the 4 options verbatim.`
    : '';

  const dedupeNote =
    input.existingStems && input.existingStems.length > 0
      ? `\nDO NOT repeat or closely paraphrase any of these existing questions:\n${input.existingStems
          .slice(0, 30)
          .map((s, idx) => `${idx + 1}. ${s.slice(0, 140)}`)
          .join('\n')}`
      : '';

  const prompt = `You are a senior CBSE Class XII curriculum author preparing original practice questions for the 2026-27 academic session (2027 Board Examination).
Subject: ${input.subjectName} (Code ${input.subjectCode})
Chapter: ${input.chapterTitle}
${input.topicName ? `Topic Focus: ${input.topicName}` : ''}
${input.textbookName ? `Reference Textbook: ${input.textbookName}` : ''}
Target Difficulty: ${input.difficulty}
Allowed Question Types: ${allowedTypes}
${input.examFocus ? `Exam Focus: ${input.examFocus}` : ''}
Count: Generate exactly ${count} original, high-accuracy, CBSE-aligned questions.

${scopeGuidance}${mcqStrictRule}

STRICT ACADEMIC INTEGRITY RULES:
1. Never claim a question is an official past-year CBSE board question or fabricate a year tag.
2. Follow the latest CBSE Class XII 2026-27 rationalized syllabus and NCERT textbook conventions.
3. For Tamil (106), write authentic Tamil prose/poetry/grammar questions in clean Unicode Tamil script with clear Tamil/bilingual explanations.
4. For Computer Science (083), use valid Python 3 / MySQL syntax in codeSnippet where appropriate.
5. For Physics, Chemistry, and Mathematics, use clean LaTeX delimited by $...$ for inline math/equations (e.g. $F = ma$, $\\int_0^1 x^2 dx$, $\\text{H}_2\\text{SO}_4$).
6. For mcq and assertion_reason questions, provide exactly 4 non-duplicate options and ensure correctAnswer matches one option string verbatim.
7. Include crisp CBSE step-marking solutionSteps, whyCorrect, distractorExplanations (for objective questions), and a board-ready revisionNote.${dedupeNote}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: GENERATED_QUESTIONS_SCHEMA,
      },
    })
  );

  const rawText = response.text?.trim() || '{}';
  const parsed = JSON.parse(rawText) as { questions?: Record<string, unknown>[] };
  if (!Array.isArray(parsed.questions)) {
    throw new Error('Gemini returned an unexpected payload without a questions array.');
  }
  return parsed.questions;
}

const FLASHCARDS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    flashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          front: { type: Type.STRING, description: 'Focused active-recall prompt or concept question.' },
          back: { type: Type.STRING, description: 'Concise, accurate CBSE Class 12 board-exam answer.' },
          hint: { type: Type.STRING, description: 'Short memory cue without giving away the entire answer.' },
          formulaOrRule: { type: Type.STRING, description: 'Key formula (LaTeX), theorem, reaction, grammar rule, or code rule.' },
          conceptTag: { type: Type.STRING, description: 'Specific subtopic name.' },
        },
        required: ['front', 'back', 'hint', 'formulaOrRule', 'conceptTag'],
      },
    },
  },
  required: ['flashcards'],
};

export async function generateFlashcardsWithGemini(input: {
  subjectName: string;
  subjectCode: string;
  chapterTitle: string;
  topicName?: string;
  count: number;
}) {
  const ai = getGeminiClient();
  const count = Math.min(Math.max(1, Math.floor(input.count || 6)), 12);

  const prompt = `Create ${count} high-yield spaced-repetition flashcards for CBSE Class XII (2026-27 syllabus).
Subject: ${input.subjectName} (${input.subjectCode})
Chapter: ${input.chapterTitle}
${input.topicName ? `Topic: ${input.topicName}` : ''}

Focus on definitions, formulas (use $...$ LaTeX), exceptions, derivations, named reactions, Python/SQL rules, or literary/grammar takeaways that students commonly forget in board exams.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: FLASHCARDS_SCHEMA,
      },
    })
  );

  const parsed = JSON.parse(response.text?.trim() || '{}') as {
    flashcards?: Array<{
      front: string;
      back: string;
      hint: string;
      formulaOrRule: string;
      conceptTag: string;
    }>;
  };
  return Array.isArray(parsed.flashcards) ? parsed.flashcards : [];
}

const SUBJECTIVE_EVAL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    estimatedMarks: { type: Type.NUMBER, description: 'Estimated marks awarded out of maxMarks (allow 0.5 increments).' },
    maxMarks: { type: Type.NUMBER },
    percentage: { type: Type.NUMBER },
    verdict: { type: Type.STRING, description: 'One of: excellent, good, partial, needs_work' },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    missingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
    stepwiseFeedback: { type: Type.STRING },
    improvedAnswer: { type: Type.STRING, description: 'Model CBSE board-exam answer structured for full marks.' },
  },
  required: [
    'estimatedMarks',
    'maxMarks',
    'percentage',
    'verdict',
    'strengths',
    'missingPoints',
    'stepwiseFeedback',
    'improvedAnswer',
  ],
};

export async function evaluateSubjectiveAnswerWithGemini(input: {
  subjectName: string;
  questionStem: string;
  studentAnswer: string;
  referenceAnswer: string;
  markingScheme?: string;
  maxMarks: number;
}) {
  const ai = getGeminiClient();

  const prompt = `You are a strict CBSE Class XII board examiner evaluating a student's descriptive response.
Subject: ${input.subjectName}
Maximum Marks: ${input.maxMarks}
Question: ${input.questionStem}
Reference Model Answer: ${input.referenceAnswer}
${input.markingScheme ? `CBSE Marking Scheme: ${input.markingScheme}` : ''}
Student's Submitted Response: ${input.studentAnswer}

Award fair step-marking strictly between 0 and ${input.maxMarks}. Identify exact strengths, missing marking-scheme keywords/steps, and provide a concise model board answer. Note: this is an AI-estimated evaluation.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: SUBJECTIVE_EVAL_SCHEMA,
      },
    })
  );

  const parsed = JSON.parse(response.text?.trim() || '{}') as Record<string, unknown>;
  const clampedMarks = Math.min(
    input.maxMarks,
    Math.max(0, Number(parsed.estimatedMarks) || 0)
  );
  return {
    ...parsed,
    estimatedMarks: clampedMarks,
    maxMarks: input.maxMarks,
    percentage: input.maxMarks > 0 ? Math.round((clampedMarks / input.maxMarks) * 100) : 0,
    evaluationMode: 'ai_estimated' as const,
  };
}

const WEAKNESS_ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: { type: Type.STRING },
    readinessBand: { type: Type.STRING, description: 'One of: building_foundation, developing, board_ready, distinction_track' },
    priorityChapters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subjectName: { type: Type.STRING },
          chapterTitle: { type: Type.STRING },
          accuracyPercent: { type: Type.NUMBER },
          diagnosis: { type: Type.STRING },
          actionPlan: { type: Type.STRING },
        },
        required: ['subjectName', 'chapterTitle', 'accuracyPercent', 'diagnosis', 'actionPlan'],
      },
    },
    errorPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
    sevenDayPlan: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: { type: Type.STRING },
          focus: { type: Type.STRING },
          practiceTarget: { type: Type.STRING },
        },
        required: ['day', 'focus', 'practiceTarget'],
      },
    },
  },
  required: ['executiveSummary', 'readinessBand', 'priorityChapters', 'errorPatterns', 'sevenDayPlan'],
};

export async function analyzeWeaknessesWithGemini(input: {
  targetExamDate?: string;
  overallAccuracy: number;
  totalAttempts: number;
  subjectBreakdown: Array<{ subjectName: string; accuracy: number; attempted: number }>;
  weakChapters: Array<{ subjectName: string; chapterTitle: string; accuracy: number; mistakes: number }>;
  recentMistakes: Array<{ subjectName: string; chapterTitle: string; conceptTag: string; questionType: string }>;
}) {
  const ai = getGeminiClient();

  const prompt = `Analyze this CBSE Class XII (2027 Board Exam) student's real performance metrics and build an actionable, honest revision diagnosis.
Target Board Exam Date: ${input.targetExamDate || '2027-02-15'}
Total Quizzes Completed: ${input.totalAttempts}
Overall Accuracy: ${input.overallAccuracy}%
Subject Breakdown: ${JSON.stringify(input.subjectBreakdown)}
Weakest Chapters: ${JSON.stringify(input.weakChapters.slice(0, 10))}
Recent Mistake Patterns: ${JSON.stringify(input.recentMistakes.slice(0, 15))}

Provide specific CBSE Class 12 diagnostic insights, error patterns (conceptual gaps vs calculation/time pressure), priority chapters, and a realistic 7-day corrective schedule.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: WEAKNESS_ANALYSIS_SCHEMA,
      },
    })
  );

  return JSON.parse(response.text?.trim() || '{}');
}

export async function parseDocumentWithGemini(input: {
  subjectName: string;
  subjectCode: string;
  chapterTitle?: string;
  sourceLabel: string;
  mimeType: string;
  textContent?: string;
  base64Data?: string;
  maxQuestions?: number;
}) {
  const ai = getGeminiClient();
  const maxQuestions = Math.min(Math.max(1, Math.floor(input.maxQuestions || 15)), 25);

  const instruction = `Extract up to ${maxQuestions} structured CBSE Class XII questions from the provided document content.
Subject: ${input.subjectName} (${input.subjectCode})
${input.chapterTitle ? `Target Chapter: ${input.chapterTitle}` : ''}
Source Label: ${input.sourceLabel}

RULES:
1. Extract verbatim stems, options, and answer keys where present in the document.
2. Convert mathematical/chemical notation to clean LaTeX ($...$).
3. Do NOT fabricate official CBSE board years if not explicitly printed in the source document.
4. For every extracted question, include a clear explanation, whyCorrect, solutionSteps, revisionNote, and markingScheme.`;

  const contents =
    input.base64Data && input.mimeType === 'application/pdf'
      ? [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: input.base64Data,
            },
          },
          instruction,
        ]
      : `${instruction}\n\n--- SOURCE CONTENT ---\n${(input.textContent || '').slice(0, 60000)}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: GENERATED_QUESTIONS_SCHEMA,
      },
    })
  );

  const parsed = JSON.parse(response.text?.trim() || '{}') as { questions?: Record<string, unknown>[] };
  return Array.isArray(parsed.questions) ? parsed.questions : [];
}

export async function probeGeminiHealth(): Promise<{
  status: 'healthy' | 'not_configured' | 'error';
  model: string;
  latencyMs?: number;
  detail: string;
}> {
  if (!isGeminiConfigured()) {
    return {
      status: 'not_configured',
      model: GEMINI_MODEL,
      detail: 'GEMINI_API_KEY is missing in server environment variables.',
    };
  }

  const start = Date.now();
  try {
    const ai = getGeminiClient();
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: 'Reply with OK.',
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        maxOutputTokens: 8,
      },
    });
    const text = (res.text || '').trim();
    return {
      status: 'healthy',
      model: GEMINI_MODEL,
      latencyMs: Date.now() - start,
      detail: `Gemini API live (${text || 'responded'}).`,
    };
  } catch (err) {
    return {
      status: 'error',
      model: GEMINI_MODEL,
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : 'Gemini live probe failed.',
    };
  }
}
