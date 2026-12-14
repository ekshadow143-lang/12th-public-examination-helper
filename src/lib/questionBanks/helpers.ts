import type { CognitiveSkill, Difficulty, TextbookCategory } from '../../types/database';
import type { VerifiedMcqItem } from '../verifiedMcqPack';

export type McqScopeKind = 'inside' | 'back' | 'outside';

export interface CompactMcqSpec {
  id: string;
  ch: string;
  scope: McqScopeKind;
  diff: Difficulty;
  concept: string;
  q: string;
  opts: [string, string, string, string];
  ans: 'A' | 'B' | 'C' | 'D';
  exp: string;
  note: string;
  code?: string;
  formula?: string;
}

interface ChapterMeta {
  subjectId: string;
  unitId: string;
  chapterName: string;
  textbookId: string;
  textbookTitle: string;
}

export const CHAPTER_META_MAP: Record<string, ChapterMeta> = {
  // Tamil (106)
  ch_tam_01: { subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', chapterName: 'இயல் 1: மொழி — இளந்தமிழே & தமிழ்மொழியின் நடை அழகியல்', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook' },
  ch_tam_02: { subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', chapterName: 'இயல் 2: இயற்கை — நெடுநல்வாடை & பெருமழைக்காலம்', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook' },
  ch_tam_03: { subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', chapterName: 'இயல் 3: பண்பாடு — திருக்குறள் & கம்பராமாயணம்', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook' },
  ch_tam_04: { subjectId: 'sub_tamil_106', unitId: 'unit_tam_2', chapterName: 'இலக்கணம்: புணர்ச்சி, அணி & யாப்பு', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook' },
  ch_tam_05: { subjectId: 'sub_tamil_106', unitId: 'unit_tam_2', chapterName: 'படித்தறிதல் & படைப்பாக்கம் (Comprehension & Writing)', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook' },

  // English Core (301)
  ch_eng_01: { subjectId: 'sub_english_301', unitId: 'unit_eng_1', chapterName: 'Reading Comprehension & Case-Based Factual Passages', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo' },
  ch_eng_02: { subjectId: 'sub_english_301', unitId: 'unit_eng_1', chapterName: 'Creative Writing Skills (Notice, Invitations, Letters, Articles)', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo' },
  ch_eng_03: { subjectId: 'sub_english_301', unitId: 'unit_eng_2', chapterName: 'Flamingo Prose: The Last Lesson, Lost Spring & Deep Water', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo' },
  ch_eng_04: { subjectId: 'sub_english_301', unitId: 'unit_eng_2', chapterName: 'Flamingo Prose: The Rattrap, Indigo, Poets and Pancakes, The Interview, Going Places', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo' },
  ch_eng_05: { subjectId: 'sub_english_301', unitId: 'unit_eng_2', chapterName: 'Flamingo Poetry (My Mother at Sixty-Six to Aunt Jennifer’s Tigers)', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo' },
  ch_eng_06: { subjectId: 'sub_english_301', unitId: 'unit_eng_3', chapterName: 'Vistas Supplementary Reader (The Third Level to Memories of Childhood)', textbookId: 'tb_eng_vistas', textbookTitle: 'Vistas' },

  // Mathematics (041)
  ch_math_01: { subjectId: 'sub_maths_041', unitId: 'unit_math_1', chapterName: 'Relations and Functions', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_02: { subjectId: 'sub_maths_041', unitId: 'unit_math_1', chapterName: 'Inverse Trigonometric Functions', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_03: { subjectId: 'sub_maths_041', unitId: 'unit_math_2', chapterName: 'Matrices', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_04: { subjectId: 'sub_maths_041', unitId: 'unit_math_2', chapterName: 'Determinants', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_05: { subjectId: 'sub_maths_041', unitId: 'unit_math_3', chapterName: 'Continuity and Differentiability', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_06: { subjectId: 'sub_maths_041', unitId: 'unit_math_3', chapterName: 'Applications of Derivatives', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I' },
  ch_math_07: { subjectId: 'sub_maths_041', unitId: 'unit_math_3', chapterName: 'Integrals', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_08: { subjectId: 'sub_maths_041', unitId: 'unit_math_3', chapterName: 'Application of Integrals', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_09: { subjectId: 'sub_maths_041', unitId: 'unit_math_3', chapterName: 'Differential Equations', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_10: { subjectId: 'sub_maths_041', unitId: 'unit_math_4', chapterName: 'Vector Algebra', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_11: { subjectId: 'sub_maths_041', unitId: 'unit_math_4', chapterName: 'Three Dimensional Geometry', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_12: { subjectId: 'sub_maths_041', unitId: 'unit_math_5', chapterName: 'Linear Programming', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },
  ch_math_13: { subjectId: 'sub_maths_041', unitId: 'unit_math_5', chapterName: 'Probability', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II' },

  // Physics (042)
  ch_phy_01: { subjectId: 'sub_physics_042', unitId: 'unit_phy_1', chapterName: 'Electric Charges and Fields', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_02: { subjectId: 'sub_physics_042', unitId: 'unit_phy_1', chapterName: 'Electrostatic Potential and Capacitance', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_03: { subjectId: 'sub_physics_042', unitId: 'unit_phy_1', chapterName: 'Current Electricity', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_04: { subjectId: 'sub_physics_042', unitId: 'unit_phy_2', chapterName: 'Moving Charges and Magnetism', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_05: { subjectId: 'sub_physics_042', unitId: 'unit_phy_2', chapterName: 'Magnetism and Matter', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_06: { subjectId: 'sub_physics_042', unitId: 'unit_phy_2', chapterName: 'Electromagnetic Induction', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_07: { subjectId: 'sub_physics_042', unitId: 'unit_phy_2', chapterName: 'Alternating Current', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_08: { subjectId: 'sub_physics_042', unitId: 'unit_phy_2', chapterName: 'Electromagnetic Waves', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I' },
  ch_phy_09: { subjectId: 'sub_physics_042', unitId: 'unit_phy_3', chapterName: 'Ray Optics and Optical Instruments', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },
  ch_phy_10: { subjectId: 'sub_physics_042', unitId: 'unit_phy_3', chapterName: 'Wave Optics', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },
  ch_phy_11: { subjectId: 'sub_physics_042', unitId: 'unit_phy_4', chapterName: 'Dual Nature of Radiation and Matter', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },
  ch_phy_12: { subjectId: 'sub_physics_042', unitId: 'unit_phy_4', chapterName: 'Atoms', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },
  ch_phy_13: { subjectId: 'sub_physics_042', unitId: 'unit_phy_4', chapterName: 'Nuclei', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },
  ch_phy_14: { subjectId: 'sub_physics_042', unitId: 'unit_phy_4', chapterName: 'Semiconductor Electronics', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II' },

  // Chemistry (043)
  ch_chem_01: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', chapterName: 'Solutions', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I' },
  ch_chem_02: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', chapterName: 'Electrochemistry', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I' },
  ch_chem_03: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', chapterName: 'Chemical Kinetics', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I' },
  ch_chem_04: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_2', chapterName: 'The d- and f-Block Elements', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I' },
  ch_chem_05: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_2', chapterName: 'Coordination Compounds', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I' },
  ch_chem_06: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', chapterName: 'Haloalkanes and Haloarenes', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II' },
  ch_chem_07: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', chapterName: 'Alcohols, Phenols and Ethers', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II' },
  ch_chem_08: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', chapterName: 'Aldehydes, Ketones and Carboxylic Acids', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II' },
  ch_chem_09: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', chapterName: 'Amines', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II' },
  ch_chem_10: { subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', chapterName: 'Biomolecules', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II' },

  // Computer Science (083)
  ch_cs_01: { subjectId: 'sub_cs_083', unitId: 'unit_cs_1', chapterName: 'Python Revision Tour & Functions', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_02: { subjectId: 'sub_cs_083', unitId: 'unit_cs_1', chapterName: 'Exception Handling in Python', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_03: { subjectId: 'sub_cs_083', unitId: 'unit_cs_1', chapterName: 'File Handling (Text, Binary & CSV Files)', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_04: { subjectId: 'sub_cs_083', unitId: 'unit_cs_1', chapterName: 'Data Structures: Stack', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_05: { subjectId: 'sub_cs_083', unitId: 'unit_cs_2', chapterName: 'Computer Networks & Protocols', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_06: { subjectId: 'sub_cs_083', unitId: 'unit_cs_3', chapterName: 'Relational Database Concepts & SQL', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
  ch_cs_07: { subjectId: 'sub_cs_083', unitId: 'unit_cs_3', chapterName: 'Interface of Python with SQL Database', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII' },
};

export function expandMcqBank(specs: CompactMcqSpec[]): VerifiedMcqItem[] {
  return specs.map((spec) => {
    const meta = CHAPTER_META_MAP[spec.ch];
    if (!meta) {
      throw new Error(`Unknown chapterId "${spec.ch}" for question "${spec.id}"`);
    }

    const sourceType =
      spec.scope === 'back'
        ? 'ncert_exercise'
        : spec.scope === 'outside'
          ? 'verified_resource'
          : 'ncert_textbook';

    const sourceCategory =
      spec.scope === 'back'
        ? 'NCERT_EXERCISE'
        : spec.scope === 'outside'
          ? 'CBSE_QUESTION_BANK'
          : 'NCERT_TEXTBOOK';

    const textbookCategory: TextbookCategory =
      spec.scope === 'back'
        ? 'exercise'
        : spec.scope === 'outside'
          ? 'competency_textbook'
          : 'in_text';

    const tags =
      spec.scope === 'back'
        ? ['book_back', 'book_inside', 'ncert_exercise']
        : spec.scope === 'outside'
          ? ['outside_application', 'hots']
          : ['book_inside', 'ncert'];

    const cognitiveSkill: CognitiveSkill =
      spec.diff === 'easy'
        ? 'understanding'
        : spec.diff === 'medium'
          ? 'applying'
          : 'analysing';

    const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    const distractorExplanations: Record<string, string> = {};
    for (const lbl of labels) {
      if (lbl !== spec.ans) {
        distractorExplanations[lbl] = `Incorrect for ${spec.concept}; review the correct option ${spec.ans}.`;
      }
    }

    const item: VerifiedMcqItem = {
      questionId: spec.id,
      subjectId: meta.subjectId,
      unitId: meta.unitId,
      chapterId: spec.ch,
      chapterName: meta.chapterName,
      textbookId: meta.textbookId,
      textbookTitle: meta.textbookTitle,
      textbookCategory,
      concept: spec.concept,
      questionType: 'single_choice_mcq',
      questionText: spec.q,
      answerOptions: [
        { id: 'A', label: 'A', text: spec.opts[0] },
        { id: 'B', label: 'B', text: spec.opts[1] },
        { id: 'C', label: 'C', text: spec.opts[2] },
        { id: 'D', label: 'D', text: spec.opts[3] },
      ],
      sourceType,
      sourceCategory,
      difficulty: spec.diff,
      marks: 1,
      cognitiveSkill,
      correctAnswer: spec.ans,
      explanation: spec.exp,
      whyCorrect: spec.note,
      distractorExplanations,
      revisionNote: spec.note,
      tags,
    };

    if (spec.code) item.codeSnippet = spec.code;
    if (spec.formula) item.formulasOrReactions = [spec.formula];

    return item;
  });
}
