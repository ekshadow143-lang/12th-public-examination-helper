import { collection, doc, getDocs, limit, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeFastHash, extractTokenSignature, normalizeStemText } from './validation';
import { VERIFIED_MCQ_PACK } from './verifiedMcqPack';
import { COMPREHENSIVE_MCQ_BANK, deduplicateSeedQuestions } from './questionBanks';
import { OFFICIAL_VERIFIED_BANK } from './questionBanks/official';
import type {
  Achievement,
  AnswerOption,
  CognitiveSkill,
  Difficulty,
  QuestionType,
  SourceCategory,
  SourceType,
  TextbookCategory,
} from '../types/database';

export const DEFAULT_SESSION_ID = '2026_27';
export const SEED_BANK_VERSION = '4.0.0';

export interface SeedSubjectSpec {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectType: 'core' | 'language' | 'elective';
  language: string;
  description: string;
  syllabusReference: string;
  syllabusStatus: 'pending_verification';
  assessmentStructure: string;
  prescribedTextbooks: string[];
  questionPaperPattern: string;
  deletedPortions: string[];
  officialSyllabusUrl: string;
  targetQuestionQuota: number;
  totalMarks: number;
  theoryMarks: number;
  practicalMarks: number;
  examinationDuration: number;
  negativeMarkingRules: string;
  displayOrder: number;
}

export const SEED_SUBJECTS: SeedSubjectSpec[] = [
  {
    subjectId: 'sub_tamil_106',
    subjectCode: '106',
    subjectName: 'Tamil',
    subjectType: 'language',
    language: 'Tamil',
    description:
      'Provisional CBSE Class XII Tamil (Code 106) covering prescribed prose, poetry, classical literature, grammar (Ilakkanam), comprehension, and creative writing.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '80 Marks Theory Examination (3 Hours) + 20 Marks Internal Assessment',
    prescribedTextbooks: ['Tamil Nadu Text Book Corporation Class XII Pothu Tamil (CBSE Prescribed Selections)'],
    questionPaperPattern:
      'Section A: Unseen Comprehension (15 Marks) · Section B: Grammar & Usage (15 Marks) · Section C: Prescribed Prose & Poetry Extracts and Questions (35 Marks) · Section D: Composition & Letter Writing (15 Marks)',
    deletedPortions: ['Pending verification against final CBSE 2026–27 Tamil circular'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 1000,
    totalMarks: 100,
    theoryMarks: 80,
    practicalMarks: 20,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 1,
  },
  {
    subjectId: 'sub_english_301',
    subjectCode: '301',
    subjectName: 'English Core',
    subjectType: 'language',
    language: 'English',
    description:
      'Provisional CBSE Class XII English Core (Code 301) covering Reading Skills, Creative Writing Skills, and NCERT Flamingo & Vistas literature.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '80 Marks Theory Examination (3 Hours) + 20 Marks Assessment of Listening & Speaking (ALS)',
    prescribedTextbooks: ['NCERT Flamingo (Class XII)', 'NCERT Vistas (Class XII)'],
    questionPaperPattern:
      'Section A: Reading Skills (22 Marks) · Section B: Creative Writing Skills (18 Marks) · Section C: Literature Textbooks & Supplementary Reading Text (40 Marks)',
    deletedPortions: ['Pending verification against final CBSE 2026–27 English Core circular'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 1000,
    totalMarks: 100,
    theoryMarks: 80,
    practicalMarks: 20,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 2,
  },
  {
    subjectId: 'sub_maths_041',
    subjectCode: '041',
    subjectName: 'Mathematics',
    subjectType: 'core',
    language: 'English',
    description:
      'Provisional CBSE Class XII Mathematics (Code 041) covering Relations & Functions, Algebra, Calculus, Vectors & 3D Geometry, Linear Programming, and Probability.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '80 Marks Theory Examination (3 Hours) + 20 Marks Internal Assessment',
    prescribedTextbooks: ['NCERT Mathematics Part I (Class XII)', 'NCERT Mathematics Part II (Class XII)'],
    questionPaperPattern:
      'Section A: 18 MCQs + 2 Assertion-Reason (1M each) · Section B: 5 VSA (2M) · Section C: 6 SA (3M) · Section D: 4 LA (5M) · Section E: 3 Case-Study Questions (4M each)',
    deletedPortions: ['Verify deleted sub-exercises against official CBSE 2026–27 rationalised curriculum'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 2000,
    totalMarks: 100,
    theoryMarks: 80,
    practicalMarks: 20,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 3,
  },
  {
    subjectId: 'sub_physics_042',
    subjectCode: '042',
    subjectName: 'Physics',
    subjectType: 'core',
    language: 'English',
    description:
      'Provisional CBSE Class XII Physics (Code 042) covering Electrostatics, Current Electricity, Magnetism, Electromagnetic Induction, Optics, Modern Physics, and Semiconductors.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '70 Marks Theory Examination (3 Hours) + 30 Marks Practical Examination',
    prescribedTextbooks: ['NCERT Physics Part I (Class XII)', 'NCERT Physics Part II (Class XII)'],
    questionPaperPattern:
      'Section A: 12 MCQs + 4 Assertion-Reason (1M) · Section B: 5 VSA (2M) · Section C: 7 SA (3M) · Section D: 2 Case-Study (4M) · Section E: 3 Long Answer (5M)',
    deletedPortions: ['Verify deleted derivations & subtopics against official CBSE 2026–27 Physics syllabus'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 1000,
    totalMarks: 100,
    theoryMarks: 70,
    practicalMarks: 30,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 4,
  },
  {
    subjectId: 'sub_chemistry_043',
    subjectCode: '043',
    subjectName: 'Chemistry',
    subjectType: 'core',
    language: 'English',
    description:
      'Provisional CBSE Class XII Chemistry (Code 043) covering Physical Chemistry, Coordination & d/f-Block Elements, Organic Reactions, and Biomolecules.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '70 Marks Theory Examination (3 Hours) + 30 Marks Practical Examination',
    prescribedTextbooks: ['NCERT Chemistry Part I (Class XII)', 'NCERT Chemistry Part II (Class XII)'],
    questionPaperPattern:
      'Section A: 16 MCQs / Assertion-Reason (1M) · Section B: 5 VSA (2M) · Section C: 7 SA (3M) · Section D: 2 Case-Based (4M) · Section E: 3 Long Answer (5M)',
    deletedPortions: ['Verify rationalised units against official CBSE 2026–27 Chemistry circular'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 1000,
    totalMarks: 100,
    theoryMarks: 70,
    practicalMarks: 30,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 5,
  },
  {
    subjectId: 'sub_cs_083',
    subjectCode: '083',
    subjectName: 'Computer Science',
    subjectType: 'elective',
    language: 'English',
    description:
      'Provisional CBSE Class XII Computer Science (Code 083) covering Python Revision, Functions, Exception & File Handling, Stack Data Structure, Computer Networks, SQL, and Python–SQL Connectivity.',
    syllabusReference: 'CBSE Senior Secondary Curriculum 2026–27 (Provisional — Pending Official Circular Verification)',
    syllabusStatus: 'pending_verification',
    assessmentStructure: '70 Marks Theory Examination (3 Hours) + 30 Marks Practical & Project',
    prescribedTextbooks: ['NCERT Computer Science — Textbook for Class XII'],
    questionPaperPattern:
      'Section A: 21 Objective/MCQ/Assertion-Reason (1M) · Section B: 7 VSA (2M) · Section C: 3 SA (3M) · Section D: 4 Case/SQL/Network (4M) · Section E: 2 File Handling & Connectivity (5M)',
    deletedPortions: ['Verify Python/MySQL scope against official CBSE 2026–27 CS circular'],
    officialSyllabusUrl: 'https://cbseacademic.nic.in/curriculum_2027.html',
    targetQuestionQuota: 1000,
    totalMarks: 100,
    theoryMarks: 70,
    practicalMarks: 30,
    examinationDuration: 180,
    negativeMarkingRules: 'No negative marking in CBSE Board Exam',
    displayOrder: 6,
  },
];

export interface SeedUnitSpec {
  unitId: string;
  subjectId: string;
  unitName: string;
  description: string;
  marksWeightage: number;
  displayOrder: number;
}

export const SEED_UNITS: SeedUnitSpec[] = [
  // Tamil
  { unitId: 'unit_tam_1', subjectId: 'sub_tamil_106', unitName: 'Prose & Poetry Selections (இயல் 1–4)', description: 'Prescribed Sangam poetry, modern verse, and Tamil prose essays.', marksWeightage: 35, displayOrder: 1 },
  { unitId: 'unit_tam_2', subjectId: 'sub_tamil_106', unitName: 'Grammar, Comprehension & Composition (இலக்கணம் & படைப்பாக்கம்)', description: 'Punarchi, Ani Ilakkanam, unseen passages, and formal letter/essay writing.', marksWeightage: 45, displayOrder: 2 },
  // English Core
  { unitId: 'unit_eng_1', subjectId: 'sub_english_301', unitName: 'Reading & Creative Writing Skills', description: 'Unseen passages, notices, invitations, formal letters, and articles/reports.', marksWeightage: 40, displayOrder: 1 },
  { unitId: 'unit_eng_2', subjectId: 'sub_english_301', unitName: 'Flamingo — Prose & Poetry', description: 'Core literature textbook prose chapters and poems.', marksWeightage: 26, displayOrder: 2 },
  { unitId: 'unit_eng_3', subjectId: 'sub_english_301', unitName: 'Vistas — Supplementary Reader', description: 'Supplementary prose narratives and thematic analysis.', marksWeightage: 14, displayOrder: 3 },
  // Mathematics
  { unitId: 'unit_math_1', subjectId: 'sub_maths_041', unitName: 'Relations and Functions', description: 'Relations, Functions, and Inverse Trigonometric Functions.', marksWeightage: 8, displayOrder: 1 },
  { unitId: 'unit_math_2', subjectId: 'sub_maths_041', unitName: 'Algebra', description: 'Matrices and Determinants.', marksWeightage: 10, displayOrder: 2 },
  { unitId: 'unit_math_3', subjectId: 'sub_maths_041', unitName: 'Calculus', description: 'Continuity, Differentiability, Integrals, Applications, and Differential Equations.', marksWeightage: 35, displayOrder: 3 },
  { unitId: 'unit_math_4', subjectId: 'sub_maths_041', unitName: 'Vectors and Three-Dimensional Geometry', description: 'Vector Algebra and 3D Lines.', marksWeightage: 14, displayOrder: 4 },
  { unitId: 'unit_math_5', subjectId: 'sub_maths_041', unitName: 'Linear Programming & Probability', description: 'Optimization problems and conditional/Bayes probability.', marksWeightage: 13, displayOrder: 5 },
  // Physics
  { unitId: 'unit_phy_1', subjectId: 'sub_physics_042', unitName: 'Electrostatics & Current Electricity', description: 'Electric charges, potential, capacitance, and Kirchhoff circuits.', marksWeightage: 16, displayOrder: 1 },
  { unitId: 'unit_phy_2', subjectId: 'sub_physics_042', unitName: 'Magnetic Effects, EMI & Alternating Current', description: 'Moving charges, magnetism, Faraday law, AC circuits, and EM waves.', marksWeightage: 17, displayOrder: 2 },
  { unitId: 'unit_phy_3', subjectId: 'sub_physics_042', unitName: 'Optics', description: 'Ray Optics, Optical Instruments, and Wave Optics.', marksWeightage: 18, displayOrder: 3 },
  { unitId: 'unit_phy_4', subjectId: 'sub_physics_042', unitName: 'Modern Physics & Semiconductor Electronics', description: 'Dual nature, Atoms, Nuclei, and p-n junction devices.', marksWeightage: 19, displayOrder: 4 },
  // Chemistry
  { unitId: 'unit_chem_1', subjectId: 'sub_chemistry_043', unitName: 'Physical Chemistry', description: 'Solutions, Electrochemistry, and Chemical Kinetics.', marksWeightage: 23, displayOrder: 1 },
  { unitId: 'unit_chem_2', subjectId: 'sub_chemistry_043', unitName: 'Inorganic Chemistry', description: 'd- and f-Block Elements and Coordination Compounds.', marksWeightage: 14, displayOrder: 2 },
  { unitId: 'unit_chem_3', subjectId: 'sub_chemistry_043', unitName: 'Organic Chemistry & Biomolecules', description: 'Haloalkanes, Alcohols, Carbonyls, Amines, and Biomolecules.', marksWeightage: 33, displayOrder: 3 },
  // Computer Science
  { unitId: 'unit_cs_1', subjectId: 'sub_cs_083', unitName: 'Computational Thinking and Programming – 2', description: 'Python functions, exception handling, file handling, and stack operations.', marksWeightage: 40, displayOrder: 1 },
  { unitId: 'unit_cs_2', subjectId: 'sub_cs_083', unitName: 'Computer Networks', description: 'Network topologies, transmission media, protocols, and web services.', marksWeightage: 10, displayOrder: 2 },
  { unitId: 'unit_cs_3', subjectId: 'sub_cs_083', unitName: 'Database Management', description: 'Relational databases, SQL queries, joins, and Python–MySQL connectivity.', marksWeightage: 20, displayOrder: 3 },
];

export interface SeedTextbookSpec {
  textbookId: string;
  subjectId: string;
  title: string;
  publisher: string;
  edition: string;
  partNumber: number;
  displayOrder: number;
}

export const SEED_TEXTBOOKS: SeedTextbookSpec[] = [
  { textbookId: 'tb_tam_1', subjectId: 'sub_tamil_106', title: 'Class XII Tamil Prescribed Textbook (Pothu Tamil Selections)', publisher: 'Tamil Nadu Textbook Corporation / CBSE', edition: '2026–27 Provisional', partNumber: 1, displayOrder: 1 },
  { textbookId: 'tb_eng_flamingo', subjectId: 'sub_english_301', title: 'Flamingo — Textbook in English for Class XII (Core Course)', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 1, displayOrder: 1 },
  { textbookId: 'tb_eng_vistas', subjectId: 'sub_english_301', title: 'Vistas — Supplementary Reader in English for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 2, displayOrder: 2 },
  { textbookId: 'tb_math_1', subjectId: 'sub_maths_041', title: 'Mathematics Part I — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 1, displayOrder: 1 },
  { textbookId: 'tb_math_2', subjectId: 'sub_maths_041', title: 'Mathematics Part II — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 2, displayOrder: 2 },
  { textbookId: 'tb_phy_1', subjectId: 'sub_physics_042', title: 'Physics Part I — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 1, displayOrder: 1 },
  { textbookId: 'tb_phy_2', subjectId: 'sub_physics_042', title: 'Physics Part II — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 2, displayOrder: 2 },
  { textbookId: 'tb_chem_1', subjectId: 'sub_chemistry_043', title: 'Chemistry Part I — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 1, displayOrder: 1 },
  { textbookId: 'tb_chem_2', subjectId: 'sub_chemistry_043', title: 'Chemistry Part II — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 2, displayOrder: 2 },
  { textbookId: 'tb_cs_1', subjectId: 'sub_cs_083', title: 'Computer Science — Textbook for Class XII', publisher: 'NCERT', edition: 'Rationalised 2026–27', partNumber: 1, displayOrder: 1 },
];

export interface SeedChapterSpec {
  chapterId: string;
  subjectId: string;
  unitId: string;
  textbookId: string;
  textbookTitle: string;
  chapterNumber: number;
  chapterName: string;
  description: string;
  syllabusStatus: 'included' | 'pending_verification';
  estimatedStudyTime: number;
  weightageMarks: number;
  targetQuestionQuota: number;
  learningObjectives: string[];
  subtopics: string[];
}

export const SEED_CHAPTERS: SeedChapterSpec[] = [
  // TAMIL (106)
  { chapterId: 'ch_tam_01', subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook', chapterNumber: 1, chapterName: 'இயல் 1: மொழி — இளந்தமிழே & தமிழ்மொழியின் நடை அழகியல்', description: 'Classical linguistic heritage, Sangam aesthetic style, and modern Tamil poetry appreciation.', syllabusStatus: 'pending_verification', estimatedStudyTime: 180, weightageMarks: 12, targetQuestionQuota: 200, learningObjectives: ['Analyze poetic imagery and diction', 'Explain Sangam prose style features'], subtopics: ['இளந்தமிழே', 'தன்னேர் இலாத தமிழ்', 'தமிழ்மொழியின் நடை அழகியல்'] },
  { chapterId: 'ch_tam_02', subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook', chapterNumber: 2, chapterName: 'இயல் 2: இயற்கை — நெடுநல்வாடை & பெருமழைக்காலம்', description: 'Nature in Sangam literature, monsoon ecology, and literary comprehension.', syllabusStatus: 'pending_verification', estimatedStudyTime: 180, weightageMarks: 12, targetQuestionQuota: 200, learningObjectives: ['Interpret Sangam Thinai landscapes', 'Discuss climate resilience themes'], subtopics: ['நெடுநல்வாடை', 'பெருமழைக்காலம்', 'பிறகொரு நாள் கோடை'] },
  { chapterId: 'ch_tam_03', subjectId: 'sub_tamil_106', unitId: 'unit_tam_1', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook', chapterNumber: 3, chapterName: 'இயல் 3: பண்பாடு — திருக்குறள் & கம்பராமாயணம்', description: 'Ethical couplets from Thirukkural and epic brotherhood themes in Kambaramayanam.', syllabusStatus: 'pending_verification', estimatedStudyTime: 200, weightageMarks: 15, targetQuestionQuota: 200, learningObjectives: ['Interpret Thirukkural moral philosophy', 'Explain literary devices in Kambar verse'], subtopics: ['திருக்குறள்', 'கம்பராமாயணம்', 'தமிழர் குடும்ப முறை'] },
  { chapterId: 'ch_tam_04', subjectId: 'sub_tamil_106', unitId: 'unit_tam_2', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook', chapterNumber: 4, chapterName: 'இலக்கணம்: புணர்ச்சி, அணி & யாப்பு', description: 'Morphophonemic rules (Punarchi), figures of speech (Ani), and prosody (Yappu).', syllabusStatus: 'pending_verification', estimatedStudyTime: 180, weightageMarks: 20, targetQuestionQuota: 200, learningObjectives: ['Apply Uyireeru and Meyyeeru Punarchi rules', 'Identify Uvamai and Uravaka Ani'], subtopics: ['உயிரீற்றுப் புணர்ச்சி', 'மெய்யீற்றுப் புணர்ச்சி', 'அணி இலக்கணம்'] },
  { chapterId: 'ch_tam_05', subjectId: 'sub_tamil_106', unitId: 'unit_tam_2', textbookId: 'tb_tam_1', textbookTitle: 'Class XII Tamil Prescribed Textbook', chapterNumber: 5, chapterName: 'படித்தறிதல் & படைப்பாக்கம் (Comprehension & Writing)', description: 'Unseen Tamil reading passages, formal letters, and structured essay writing.', syllabusStatus: 'pending_verification', estimatedStudyTime: 150, weightageMarks: 21, targetQuestionQuota: 200, learningObjectives: ['Extract central idea from unseen passages', 'Draft formal letters and structured essays'], subtopics: ['பத்தி வினாக்கள்', 'கடிதம் எழுதுதல்', 'கட்டுரை எழுதுதல்'] },

  // ENGLISH CORE (301) — Equal distribution (6 chapters -> 1,000)
  { chapterId: 'ch_eng_01', subjectId: 'sub_english_301', unitId: 'unit_eng_1', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo', chapterNumber: 1, chapterName: 'Reading Comprehension & Case-Based Factual Passages', description: 'Unseen discursive, literary, and data-backed case-based comprehension skills.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 22, targetQuestionQuota: 167, learningObjectives: ['Infer tone, vocabulary in context, and main ideas', 'Interpret statistical data inside factual passages'], subtopics: ['Discursive Passages', 'Case-Based Factual Passages', 'Vocabulary in Context'] },
  { chapterId: 'ch_eng_02', subjectId: 'sub_english_301', unitId: 'unit_eng_1', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo', chapterNumber: 2, chapterName: 'Creative Writing Skills (Notice, Invitations, Letters, Articles)', description: 'CBSE formal writing formats including Notice, Formal/Informal Invitations, Job Application, Letter to Editor, Article & Report.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 18, targetQuestionQuota: 167, learningObjectives: ['Apply exact CBSE format and word limits', 'Write formal arguments with clear register'], subtopics: ['Notice Writing', 'Formal & Informal Invitations', 'Letter to Editor & Job Application', 'Article & Report Writing'] },
  { chapterId: 'ch_eng_03', subjectId: 'sub_english_301', unitId: 'unit_eng_2', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo', chapterNumber: 3, chapterName: 'Flamingo Prose: The Last Lesson, Lost Spring & Deep Water', description: 'Linguistic chauvinism, socio-economic exploitation, and overcoming fear.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 12, targetQuestionQuota: 167, learningObjectives: ['Analyze narrative perspective and symbolism', 'Evaluate character transformation'], subtopics: ['The Last Lesson', 'Lost Spring', 'Deep Water'] },
  { chapterId: 'ch_eng_04', subjectId: 'sub_english_301', unitId: 'unit_eng_2', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo', chapterNumber: 4, chapterName: 'Flamingo Prose: The Rattrap, Indigo, Poets and Pancakes, The Interview, Going Places', description: 'Human compassion, Gandhian leadership, literary satire, and adolescent dreams.', syllabusStatus: 'included', estimatedStudyTime: 200, weightageMarks: 12, targetQuestionQuota: 167, learningObjectives: ['Trace irony and thematic contrasts', 'Connect historical context in Indigo'], subtopics: ['The Rattrap', 'Indigo', 'Poets and Pancakes', 'The Interview', 'Going Places'] },
  { chapterId: 'ch_eng_05', subjectId: 'sub_english_301', unitId: 'unit_eng_2', textbookId: 'tb_eng_flamingo', textbookTitle: 'Flamingo', chapterNumber: 5, chapterName: 'Flamingo Poetry (My Mother at Sixty-Six to Aunt Jennifer’s Tigers)', description: 'All prescribed Flamingo poems, poetic devices, tone, and extract-based questions.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 10, targetQuestionQuota: 166, learningObjectives: ['Identify metaphor, imagery, enjambment, and irony', 'Interpret extract-based poetic intent'], subtopics: ['My Mother at Sixty-Six', 'Keeping Quiet', 'A Thing of Beauty', 'A Roadside Stand', 'Aunt Jennifer’s Tigers'] },
  { chapterId: 'ch_eng_06', subjectId: 'sub_english_301', unitId: 'unit_eng_3', textbookId: 'tb_eng_vistas', textbookTitle: 'Vistas', chapterNumber: 6, chapterName: 'Vistas Supplementary Reader (The Third Level to Memories of Childhood)', description: 'Science fiction, satire, environmental urgency, empathy, and social justice narratives.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 14, targetQuestionQuota: 166, learningObjectives: ['Evaluate plot twists and narrative irony', 'Compare themes across supplementary texts'], subtopics: ['The Third Level', 'The Tiger King', 'Journey to the End of the Earth', 'The Enemy', 'On the Face of It', 'Memories of Childhood'] },

  // MATHEMATICS (041) — Equal distribution (13 chapters -> 2,000)
  { chapterId: 'ch_math_01', subjectId: 'sub_maths_041', unitId: 'unit_math_1', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 1, chapterName: 'Relations and Functions', description: 'Reflexive, symmetric, transitive, equivalence relations; one-one and onto functions.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 4, targetQuestionQuota: 154, learningObjectives: ['Test equivalence relations', 'Verify bijective functions'], subtopics: ['Equivalence Relations', 'One-One and Onto Functions'] },
  { chapterId: 'ch_math_02', subjectId: 'sub_maths_041', unitId: 'unit_math_1', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 2, chapterName: 'Inverse Trigonometric Functions', description: 'Principal value branches, domains, ranges, and elementary graphs.', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 4, targetQuestionQuota: 154, learningObjectives: ['Determine principal values cleanly', 'Simplify inverse trig expressions'], subtopics: ['Principal Value Branch', 'Domain and Range', 'Simplification'] },
  { chapterId: 'ch_math_03', subjectId: 'sub_maths_041', unitId: 'unit_math_2', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 3, chapterName: 'Matrices', description: 'Matrix operations, transpose, symmetric and skew-symmetric matrices, invertible matrices.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 5, targetQuestionQuota: 154, learningObjectives: ['Compute matrix products and transposes', 'Decompose matrices into symmetric and skew-symmetric parts'], subtopics: ['Matrix Multiplication', 'Transpose & Symmetry', 'Invertible Matrices'] },
  { chapterId: 'ch_math_04', subjectId: 'sub_maths_041', unitId: 'unit_math_2', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 4, chapterName: 'Determinants', description: 'Area of triangle, minors, cofactors, adjoint, inverse, and linear systems.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 5, targetQuestionQuota: 154, learningObjectives: ['Compute adjoint and inverse of 3x3 matrices', 'Solve systems of linear equations via matrix method'], subtopics: ['Minors and Cofactors', 'Adjoint and Inverse', 'System of Linear Equations'] },
  { chapterId: 'ch_math_05', subjectId: 'sub_maths_041', unitId: 'unit_math_3', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 5, chapterName: 'Continuity and Differentiability', description: 'Continuity, chain rule, implicit, logarithmic, parametric, and second-order derivatives.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 8, targetQuestionQuota: 154, learningObjectives: ['Test continuity and differentiability at boundary points', 'Compute logarithmic and parametric derivatives'], subtopics: ['Continuity', 'Chain Rule & Implicit Differentiation', 'Logarithmic & Parametric Derivatives', 'Second Order Derivatives'] },
  { chapterId: 'ch_math_06', subjectId: 'sub_maths_041', unitId: 'unit_math_3', textbookId: 'tb_math_1', textbookTitle: 'Mathematics Part I', chapterNumber: 6, chapterName: 'Applications of Derivatives', description: 'Rate of change, increasing/decreasing functions, and maxima/minima optimization.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 8, targetQuestionQuota: 154, learningObjectives: ['Find intervals of monotonicity', 'Solve local/absolute extrema word problems'], subtopics: ['Rate of Change', 'Increasing & Decreasing Functions', 'Maxima and Minima'] },
  { chapterId: 'ch_math_07', subjectId: 'sub_maths_041', unitId: 'unit_math_3', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 7, chapterName: 'Integrals', description: 'Indefinite and definite integrals, substitution, partial fractions, by parts, and properties.', syllabusStatus: 'included', estimatedStudyTime: 300, weightageMarks: 9, targetQuestionQuota: 154, learningObjectives: ['Evaluate integrals by substitution and partial fractions', 'Apply King’s and symmetry properties of definite integrals'], subtopics: ['Integration by Substitution', 'Partial Fractions & By Parts', 'Properties of Definite Integrals'] },
  { chapterId: 'ch_math_08', subjectId: 'sub_maths_041', unitId: 'unit_math_3', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 8, chapterName: 'Application of Integrals', description: 'Area under simple curves (lines, circles, parabolas, ellipses).', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 4, targetQuestionQuota: 154, learningObjectives: ['Sketch bounded regions accurately', 'Set up definite integrals for area'], subtopics: ['Area under Curves', 'Circle & Ellipse Areas'] },
  { chapterId: 'ch_math_09', subjectId: 'sub_maths_041', unitId: 'unit_math_3', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 9, chapterName: 'Differential Equations', description: 'Order, degree, variable separable, homogeneous, and linear differential equations.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 6, targetQuestionQuota: 154, learningObjectives: ['Identify order and degree', 'Solve first-order linear ODEs using integrating factor'], subtopics: ['Order and Degree', 'Variable Separable', 'Homogeneous & Linear ODEs'] },
  { chapterId: 'ch_math_10', subjectId: 'sub_maths_041', unitId: 'unit_math_4', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 10, chapterName: 'Vector Algebra', description: 'Direction cosines, dot product, cross product, and projection.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 7, targetQuestionQuota: 154, learningObjectives: ['Compute scalar and vector products', 'Find projections and area of triangles/parallelograms'], subtopics: ['Dot Product & Projection', 'Cross Product & Area'] },
  { chapterId: 'ch_math_11', subjectId: 'sub_maths_041', unitId: 'unit_math_4', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 11, chapterName: 'Three Dimensional Geometry', description: 'Direction ratios, equations of lines, angle between lines, and shortest distance between skew lines.', syllabusStatus: 'included', estimatedStudyTime: 200, weightageMarks: 7, targetQuestionQuota: 154, learningObjectives: ['Convert between vector and Cartesian line equations', 'Calculate shortest distance between skew lines'], subtopics: ['Line Equations in 3D', 'Angle Between Lines', 'Shortest Distance'] },
  { chapterId: 'ch_math_12', subjectId: 'sub_maths_041', unitId: 'unit_math_5', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 12, chapterName: 'Linear Programming', description: 'Graphical optimization, feasible region, and corner-point theorem.', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 5, targetQuestionQuota: 153, learningObjectives: ['Plot linear constraints', 'Determine optimal objective value at corner points'], subtopics: ['Feasible Region', 'Corner Point Method'] },
  { chapterId: 'ch_math_13', subjectId: 'sub_maths_041', unitId: 'unit_math_5', textbookId: 'tb_math_2', textbookTitle: 'Mathematics Part II', chapterNumber: 13, chapterName: 'Probability', description: 'Conditional probability, multiplication theorem, independence, Bayes’ theorem, and random variables.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 8, targetQuestionQuota: 153, learningObjectives: ['Apply Bayes’ theorem to real-world case studies', 'Compute mean of a discrete probability distribution'], subtopics: ['Conditional Probability', 'Independent Events', 'Bayes Theorem', 'Random Variables'] },

  // PHYSICS (042) — Equal distribution (14 chapters -> 1,000)
  { chapterId: 'ch_phy_01', subjectId: 'sub_physics_042', unitId: 'unit_phy_1', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 1, chapterName: 'Electric Charges and Fields', description: 'Coulomb’s law, electric field, dipole in uniform field, electric flux, and Gauss’s law applications.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 6, targetQuestionQuota: 72, learningObjectives: ['Apply Gauss’s law to symmetric charge distributions', 'Calculate dipole torque and field'], subtopics: ['Coulomb Law', 'Electric Field & Dipole', 'Gauss Law'] },
  { chapterId: 'ch_phy_02', subjectId: 'sub_physics_042', unitId: 'unit_phy_1', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 2, chapterName: 'Electrostatic Potential and Capacitance', description: 'Equipotential surfaces, potential energy, dielectrics, parallel plate capacitors, and energy stored.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 5, targetQuestionQuota: 72, learningObjectives: ['Compute equivalent capacitance with dielectrics', 'Relate electric field and potential gradient'], subtopics: ['Electric Potential', 'Equipotential Surfaces', 'Capacitors & Dielectrics'] },
  { chapterId: 'ch_phy_03', subjectId: 'sub_physics_042', unitId: 'unit_phy_1', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 3, chapterName: 'Current Electricity', description: 'Drift velocity, Ohm’s law, temperature dependence, internal resistance, Kirchhoff’s laws, and Wheatstone bridge.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 5, targetQuestionQuota: 72, learningObjectives: ['Derive drift velocity and mobility relations', 'Solve multi-loop circuits via Kirchhoff’s rules'], subtopics: ['Drift Velocity & Resistivity', 'Cells & EMF', 'Kirchhoff Rules & Wheatstone Bridge'] },
  { chapterId: 'ch_phy_04', subjectId: 'sub_physics_042', unitId: 'unit_phy_2', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 4, chapterName: 'Moving Charges and Magnetism', description: 'Biot-Savart law, Ampere’s circuital law, Lorentz force, force between parallel conductors, and moving coil galvanometer.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 5, targetQuestionQuota: 72, learningObjectives: ['Apply Biot-Savart and Ampere’s laws', 'Convert galvanometer to ammeter and voltmeter'], subtopics: ['Biot-Savart & Ampere Law', 'Lorentz Force', 'Moving Coil Galvanometer'] },
  { chapterId: 'ch_phy_05', subjectId: 'sub_physics_042', unitId: 'unit_phy_2', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 5, chapterName: 'Magnetism and Matter', description: 'Bar magnet as equivalent solenoid, magnetic dipole, dia-, para-, and ferromagnetic substances.', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 3, targetQuestionQuota: 72, learningObjectives: ['Compare dia-, para-, and ferromagnetic properties', 'Compute torque on magnetic dipole'], subtopics: ['Magnetic Dipole', 'Magnetic Properties of Materials'] },
  { chapterId: 'ch_phy_06', subjectId: 'sub_physics_042', unitId: 'unit_phy_2', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 6, chapterName: 'Electromagnetic Induction', description: 'Faraday’s laws, Lenz’s law, motional EMF, self and mutual inductance.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 4, targetQuestionQuota: 72, learningObjectives: ['Apply Lenz’s law with energy conservation', 'Calculate self and mutual inductance of solenoids'], subtopics: ['Faraday & Lenz Law', 'Motional EMF', 'Self & Mutual Inductance'] },
  { chapterId: 'ch_phy_07', subjectId: 'sub_physics_042', unitId: 'unit_phy_2', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 7, chapterName: 'Alternating Current', description: 'RMS values, reactance, impedance, LCR resonance, power factor, AC generator, and transformer.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 4, targetQuestionQuota: 71, learningObjectives: ['Analyze phasor diagrams for series LCR circuits', 'Compute resonance frequency and transformer losses'], subtopics: ['Series LCR Circuit', 'Resonance & Power Factor', 'Transformers'] },
  { chapterId: 'ch_phy_08', subjectId: 'sub_physics_042', unitId: 'unit_phy_2', textbookId: 'tb_phy_1', textbookTitle: 'Physics Part I', chapterNumber: 8, chapterName: 'Electromagnetic Waves', description: 'Displacement current, transverse nature of EM waves, and the electromagnetic spectrum.', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 3, targetQuestionQuota: 71, learningObjectives: ['Explain displacement current', 'Match EM spectrum bands with production and uses'], subtopics: ['Displacement Current', 'EM Spectrum'] },
  { chapterId: 'ch_phy_09', subjectId: 'sub_physics_042', unitId: 'unit_phy_3', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 9, chapterName: 'Ray Optics and Optical Instruments', description: 'Mirror/lens formulas, total internal reflection, prism refraction, microscope, and telescope.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 10, targetQuestionQuota: 71, learningObjectives: ['Apply lens maker formula and TIR conditions', 'Compute magnifying power of compound microscope and telescope'], subtopics: ['TIR & Refraction at Spherical Surfaces', 'Lens Maker Formula', 'Optical Instruments'] },
  { chapterId: 'ch_phy_10', subjectId: 'sub_physics_042', unitId: 'unit_phy_3', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 10, chapterName: 'Wave Optics', description: 'Huygens principle, Young’s double slit interference, and single slit diffraction.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 8, targetQuestionQuota: 71, learningObjectives: ['Calculate fringe width in YDSE', 'Distinguish interference and diffraction patterns'], subtopics: ['Huygens Principle', 'Young Double Slit Experiment', 'Single Slit Diffraction'] },
  { chapterId: 'ch_phy_11', subjectId: 'sub_physics_042', unitId: 'unit_phy_4', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 11, chapterName: 'Dual Nature of Radiation and Matter', description: 'Photoelectric effect, Einstein’s equation, stopping potential, and de Broglie wavelength.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 5, targetQuestionQuota: 71, learningObjectives: ['Interpret photoelectric I-V and frequency graphs', 'Compute de Broglie wavelength for accelerated particles'], subtopics: ['Photoelectric Effect', 'Einstein Equation', 'de Broglie Matter Waves'] },
  { chapterId: 'ch_phy_12', subjectId: 'sub_physics_042', unitId: 'unit_phy_4', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 12, chapterName: 'Atoms', description: 'Rutherford scattering, Bohr model of hydrogen atom, energy levels, and line spectra.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 4, targetQuestionQuota: 71, learningObjectives: ['Derive Bohr radius and energy expressions', 'Identify Lyman, Balmer, and Paschen transitions'], subtopics: ['Bohr Model', 'Hydrogen Line Spectra'] },
  { chapterId: 'ch_phy_13', subjectId: 'sub_physics_042', unitId: 'unit_phy_4', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 13, chapterName: 'Nuclei', description: 'Nuclear size, mass defect, binding energy per nucleon curve, nuclear fission and fusion.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 4, targetQuestionQuota: 71, learningObjectives: ['Calculate mass defect and binding energy', 'Interpret nuclear stability from the BE/A curve'], subtopics: ['Mass Defect & Binding Energy', 'Nuclear Fission & Fusion'] },
  { chapterId: 'ch_phy_14', subjectId: 'sub_physics_042', unitId: 'unit_phy_4', textbookId: 'tb_phy_2', textbookTitle: 'Physics Part II', chapterNumber: 14, chapterName: 'Semiconductor Electronics', description: 'Energy bands, intrinsic/extrinsic semiconductors, p-n junction diode, and half/full wave rectifiers.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 7, targetQuestionQuota: 71, learningObjectives: ['Draw forward and reverse bias V-I characteristics', 'Explain full-wave rectifier operation'], subtopics: ['Energy Bands & Doping', 'p-n Junction Diode', 'Rectifiers'] },

  // CHEMISTRY (043) — Equal distribution (10 chapters -> 1,000)
  { chapterId: 'ch_chem_01', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I', chapterNumber: 1, chapterName: 'Solutions', description: 'Concentration terms, Henry’s & Raoult’s law, colligative properties, and van’t Hoff factor.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 7, targetQuestionQuota: 100, learningObjectives: ['Calculate molarity, molality, and mole fraction', 'Solve abnormal molar mass numericals with van’t Hoff factor'], subtopics: ['Henry & Raoult Law', 'Colligative Properties', 'van’t Hoff Factor'] },
  { chapterId: 'ch_chem_02', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I', chapterNumber: 2, chapterName: 'Electrochemistry', description: 'Nernst equation, Gibbs energy, Kohlrausch law, electrolysis, Faraday’s laws, and fuel cells.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 9, targetQuestionQuota: 100, learningObjectives: ['Apply Nernst equation to calculate cell EMF', 'Use Kohlrausch’s law for weak electrolytes'], subtopics: ['Nernst Equation', 'Molar Conductivity & Kohlrausch Law', 'Faraday Laws & Batteries'] },
  { chapterId: 'ch_chem_03', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_1', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I', chapterNumber: 3, chapterName: 'Chemical Kinetics', description: 'Rate laws, order & molecularity, integrated rate equations, half-life, and Arrhenius equation.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 7, targetQuestionQuota: 100, learningObjectives: ['Solve first-order kinetics and half-life numericals', 'Compute activation energy via Arrhenius equation'], subtopics: ['Order & Molecularity', 'Zero & First Order Kinetics', 'Arrhenius Equation'] },
  { chapterId: 'ch_chem_04', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_2', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I', chapterNumber: 4, chapterName: 'The d- and f-Block Elements', description: 'Electronic configurations, variable oxidation states, K2Cr2O7, KMnO4, and lanthanoid contraction.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 7, targetQuestionQuota: 100, learningObjectives: ['Explain magnetic moments and colour of transition ions', 'Write redox reactions of KMnO4 and K2Cr2O7'], subtopics: ['Transition Metal Properties', 'KMnO4 & K2Cr2O7', 'Lanthanoid Contraction'] },
  { chapterId: 'ch_chem_05', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_2', textbookId: 'tb_chem_1', textbookTitle: 'Chemistry Part I', chapterNumber: 5, chapterName: 'Coordination Compounds', description: 'Werner’s theory, IUPAC nomenclature, isomerism, VBT, and Crystal Field Theory (CFT).', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 7, targetQuestionQuota: 100, learningObjectives: ['Write IUPAC names of coordination complexes', 'Predict hybridization and magnetic character using VBT/CFT'], subtopics: ['IUPAC Nomenclature & Isomerism', 'Valence Bond Theory', 'Crystal Field Theory'] },
  { chapterId: 'ch_chem_06', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II', chapterNumber: 6, chapterName: 'Haloalkanes and Haloarenes', description: 'SN1 & SN2 mechanisms, stereochemistry, elimination reactions, and electrophilic substitution.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 6, targetQuestionQuota: 100, learningObjectives: ['Compare SN1 and SN2 reactivity orders', 'Explain low reactivity of haloarenes toward nucleophilic substitution'], subtopics: ['SN1 & SN2 Mechanisms', 'Optical Activity', 'Reactions of Haloarenes'] },
  { chapterId: 'ch_chem_07', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II', chapterNumber: 7, chapterName: 'Alcohols, Phenols and Ethers', description: 'Acidity of phenols, Lucas test, Kolbe, Reimer-Tiemann, dehydration, and Williamson synthesis.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 6, targetQuestionQuota: 100, learningObjectives: ['Write mechanisms for acid-catalyzed dehydration', 'Distinguish primary, secondary, and tertiary alcohols'], subtopics: ['Acidity & Reactions of Phenols', 'Dehydration Mechanism', 'Williamson Ether Synthesis'] },
  { chapterId: 'ch_chem_08', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II', chapterNumber: 8, chapterName: 'Aldehydes, Ketones and Carboxylic Acids', description: 'Nucleophilic addition, Aldol, Cannizzaro, Tollens/Fehling tests, and acidity of carboxylic acids.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 8, targetQuestionQuota: 100, learningObjectives: ['Distinguish aldehydes and ketones chemically', 'Predict products of Aldol and Cannizzaro reactions'], subtopics: ['Nucleophilic Addition', 'Aldol & Cannizzaro', 'Carboxylic Acid Acidity'] },
  { chapterId: 'ch_chem_09', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II', chapterNumber: 9, chapterName: 'Amines', description: 'Basicity trends in gas & aqueous phase, Gabriel phthalimide, Hoffmann bromamide, Hinsberg test, and diazonium salts.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 6, targetQuestionQuota: 100, learningObjectives: ['Compare basicity of aliphatic and aromatic amines', 'Use diazonium salts for organic conversions'], subtopics: ['Basicity Trends', 'Gabriel & Hoffmann Reactions', 'Diazonium Salts'] },
  { chapterId: 'ch_chem_10', subjectId: 'sub_chemistry_043', unitId: 'unit_chem_3', textbookId: 'tb_chem_2', textbookTitle: 'Chemistry Part II', chapterNumber: 10, chapterName: 'Biomolecules', description: 'Glucose structure, glycosidic linkage, proteins, peptide bonds, denaturation, vitamins, and DNA/RNA.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 7, targetQuestionQuota: 100, learningObjectives: ['Distinguish reducing and non-reducing sugars', 'Explain protein structures and DNA vs RNA'], subtopics: ['Carbohydrates', 'Proteins & Enzymes', 'Vitamins & Nucleic Acids'] },

  // COMPUTER SCIENCE (083) — Equal distribution (7 chapters -> 1,000)
  { chapterId: 'ch_cs_01', subjectId: 'sub_cs_083', unitId: 'unit_cs_1', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 1, chapterName: 'Python Revision Tour & Functions', description: 'Mutable/immutable types, parameters, scope (LEGB), and output prediction.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 12, targetQuestionQuota: 143, learningObjectives: ['Trace local vs global variable scope', 'Predict exact Python function output'], subtopics: ['Data Types & Slicing', 'User-Defined Functions', 'Scope & Default Arguments'] },
  { chapterId: 'ch_cs_02', subjectId: 'sub_cs_083', unitId: 'unit_cs_1', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 2, chapterName: 'Exception Handling in Python', description: 'Syntax vs runtime errors, try-except-else-finally blocks, and raising exceptions.', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 5, targetQuestionQuota: 143, learningObjectives: ['Trace control flow across try/except/else/finally', 'Handle built-in Python exceptions'], subtopics: ['Built-in Exceptions', 'try-except-else-finally', 'raise Statement'] },
  { chapterId: 'ch_cs_03', subjectId: 'sub_cs_083', unitId: 'unit_cs_1', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 3, chapterName: 'File Handling (Text, Binary & CSV)', description: 'Text modes, seek/tell, pickle module for binary files, and csv.reader/writer.', syllabusStatus: 'included', estimatedStudyTime: 210, weightageMarks: 14, targetQuestionQuota: 143, learningObjectives: ['Read and filter text and CSV records', 'Serialize/deserialize objects with pickle'], subtopics: ['Text Files', 'Binary Files (pickle)', 'CSV Files'] },
  { chapterId: 'ch_cs_04', subjectId: 'sub_cs_083', unitId: 'unit_cs_1', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 4, chapterName: 'Data Structures: Stack', description: 'LIFO principle, Push/Pop/Peek implementation using Python lists, and underflow checks.', syllabusStatus: 'included', estimatedStudyTime: 150, weightageMarks: 9, targetQuestionQuota: 143, learningObjectives: ['Implement Push and Pop functions safely', 'Trace stack state across operations'], subtopics: ['Stack Operations', 'List Implementation', 'Expression Evaluation'] },
  { chapterId: 'ch_cs_05', subjectId: 'sub_cs_083', unitId: 'unit_cs_2', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 5, chapterName: 'Computer Networks', description: 'PAN/LAN/MAN/WAN, topologies, network devices, TCP/IP, HTTP/HTTPS, SMTP, VoIP, and case studies.', syllabusStatus: 'included', estimatedStudyTime: 180, weightageMarks: 10, targetQuestionQuota: 143, learningObjectives: ['Design optimal server placement and cable layout', 'Differentiate hubs, switches, routers, and gateways'], subtopics: ['Network Devices & Topologies', 'Transmission Media', 'Protocols & Web Services'] },
  { chapterId: 'ch_cs_06', subjectId: 'sub_cs_083', unitId: 'unit_cs_3', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 6, chapterName: 'Database Concepts & SQL', description: 'Keys, degree/cardinality, DDL/DML, GROUP BY, HAVING, aggregate functions, and Equi/Natural Joins.', syllabusStatus: 'included', estimatedStudyTime: 240, weightageMarks: 15, targetQuestionQuota: 143, learningObjectives: ['Write SQL queries with WHERE, GROUP BY, HAVING, and JOIN', 'Compute degree and cardinality of relations'], subtopics: ['Relational Keys', 'SQL Aggregate & Grouping', 'Joins & DDL/DML'] },
  { chapterId: 'ch_cs_07', subjectId: 'sub_cs_083', unitId: 'unit_cs_3', textbookId: 'tb_cs_1', textbookTitle: 'Computer Science Class XII', chapterNumber: 7, chapterName: 'Interface of Python with SQL Database', description: 'mysql.connector, cursor(), execute(), fetchone()/fetchall(), rowcount, and commit().', syllabusStatus: 'included', estimatedStudyTime: 120, weightageMarks: 5, targetQuestionQuota: 142, learningObjectives: ['Connect Python to MySQL safely with parameterized queries', 'Fetch result sets and commit transactions'], subtopics: ['Connection & Cursor', 'Parameterized Queries', 'Fetching & Committing'] },
];

interface SeedQuestionBundle {
  questionId: string;
  subjectId: string;
  unitId: string;
  chapterId: string;
  chapterName: string;
  textbookId: string;
  textbookTitle: string;
  textbookCategory: TextbookCategory;
  concept: string;
  hint?: string;
  questionType: QuestionType;
  questionText: string;
  codeSnippet?: string;
  expectedOutput?: string;
  answerOptions?: AnswerOption[];
  sourceType: SourceType;
  sourceCategory: SourceCategory;
  sourceReference?: string;
  sourceYear?: number;
  difficulty: Difficulty;
  marks: number;
  cognitiveSkill: CognitiveSkill;
  correctAnswer: string;
  acceptedAnswers?: string[];
  explanation: string;
  whyCorrect: string;
  distractorExplanations?: Record<string, string>;
  solutionSteps?: string[];
  formulasOrReactions?: string[];
  revisionNote: string;
  markingScheme?: string;
  keyPoints?: string[];
  tags?: string[];
}

const BASE_SEED_QUESTIONS: SeedQuestionBundle[] = [
  // PHYSICS (042)
  {
    questionId: 'q_phy_01_001',
    subjectId: 'sub_physics_042',
    unitId: 'unit_phy_1',
    chapterId: 'ch_phy_01',
    chapterName: 'Electric Charges and Fields',
    textbookId: 'tb_phy_1',
    textbookTitle: 'Physics Part I',
    textbookCategory: 'textbook_concept',
    concept: 'Gauss Law and Electric Flux',
    hint: 'Check whether electric flux depends on the size of the Gaussian sphere.',
    questionType: 'single_choice_mcq',
    questionText:
      'A point charge $+q$ is placed at the centre of a spherical Gaussian surface of radius $R$. If the radius of the Gaussian surface is doubled to $2R$, the total electric flux passing through the surface:',
    answerOptions: [
      { id: 'A', label: 'A', text: 'Remains unchanged at $q/\\varepsilon_0$' },
      { id: 'B', label: 'B', text: 'Becomes four times as large' },
      { id: 'C', label: 'C', text: 'Becomes half of its initial value' },
      { id: 'D', label: 'D', text: 'Becomes one-fourth of its initial value' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'understanding',
    correctAnswer: 'A',
    explanation:
      'By Gauss’s law, the total electric flux through any closed surface is $\\Phi_E = q_{\\text{enclosed}}/\\varepsilon_0$. It depends only on the enclosed charge and permittivity, independent of the radius or shape.',
    whyCorrect: 'Although $E \\propto 1/R^2$ decreases by 4, the surface area $4\\pi R^2$ increases by 4, leaving $\\Phi_E = E \\cdot A = q/\\varepsilon_0$ constant.',
    distractorExplanations: {
      B: 'Incorrect: This considers only the increase in surface area ($4\\pi R^2$) while ignoring the $1/R^2$ decrease in electric field.',
      C: 'Incorrect: Electric flux does not vary inversely with radius.',
      D: 'Incorrect: Electric field magnitude becomes one-fourth, not the total flux.',
    },
    formulasOrReactions: ['$\\Phi_E = \\oint \\vec{E}\\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\varepsilon_0}$'],
    revisionNote: 'Total electric flux through a closed surface depends solely on enclosed charge, never on Gaussian surface dimensions.',
  },
  {
    questionId: 'q_phy_02_001',
    subjectId: 'sub_physics_042',
    unitId: 'unit_phy_1',
    chapterId: 'ch_phy_02',
    chapterName: 'Electrostatic Potential and Capacitance',
    textbookId: 'tb_phy_1',
    textbookTitle: 'Physics Part I',
    textbookCategory: 'worked_example',
    concept: 'Parallel Plate Capacitor with Dielectric',
    hint: 'When the battery is disconnected, charge $Q$ stays constant.',
    questionType: 'single_choice_mcq',
    questionText:
      'A parallel plate capacitor of capacitance $C$ is charged to potential $V$ and then disconnected from the battery. A dielectric slab of constant $K$ is then inserted to completely fill the space between the plates. The new electrostatic energy stored in the capacitor is:',
    answerOptions: [
      { id: 'A', label: 'A', text: '$K \\left(\\frac{1}{2}CV^2\\right)$' },
      { id: 'B', label: 'B', text: '$\\frac{1}{K}\\left(\\frac{1}{2}CV^2\\right)$' },
      { id: 'C', label: 'C', text: '$\\frac{1}{2}CV^2$' },
      { id: 'D', label: 'D', text: '$K^2\\left(\\frac{1}{2}CV^2\\right)$' },
    ],
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'B',
    explanation:
      'Because the battery is disconnected, charge $Q = CV$ remains conserved. Capacitance increases to $C\' = KC$, so $U\' = \\frac{Q^2}{2C\'} = \\frac{Q^2}{2KC} = \\frac{U}{K}$.',
    whyCorrect: 'Using $U = Q^2/(2C)$ with constant $Q$ and $C\' = KC$ immediately yields $U\' = U/K$.',
    distractorExplanations: {
      A: 'Incorrect: $U\' = KU$ occurs only when the battery remains connected (constant $V$).',
      C: 'Incorrect: The slab is pulled inward by electric forces, reducing stored electrostatic potential energy.',
      D: 'Incorrect: Energy scales inversely with $K$, not as $K^2$.',
    },
    formulasOrReactions: ['$U = \\frac{Q^2}{2C} = \\frac{1}{2}CV^2$', '$C\' = KC$'],
    revisionNote: 'Battery disconnected -> $Q$ constant ($U\' = U/K$). Battery connected -> $V$ constant ($U\' = KU$).',
  },
  {
    questionId: 'q_phy_03_001',
    subjectId: 'sub_physics_042',
    unitId: 'unit_phy_1',
    chapterId: 'ch_phy_03',
    chapterName: 'Current Electricity',
    textbookId: 'tb_phy_1',
    textbookTitle: 'Physics Part I',
    textbookCategory: 'important_concept',
    concept: 'Drift Velocity and Temperature Dependence',
    questionType: 'assertion_reason',
    questionText:
      'Assertion (A): With increase in temperature, the resistivity of a metallic conductor increases.\nReason (R): As temperature increases, the average relaxation time $\\tau$ between collisions of free electrons decreases significantly while number density $n$ stays nearly constant.',
    answerOptions: [
      { id: 'A', label: 'A', text: 'Both Assertion (A) and Reason (R) are true and (R) is the correct explanation of (A).' },
      { id: 'B', label: 'B', text: 'Both Assertion (A) and Reason (R) are true, but (R) is not the correct explanation of (A).' },
      { id: 'C', label: 'C', text: 'Assertion (A) is true, but Reason (R) is false.' },
      { id: 'D', label: 'D', text: 'Assertion (A) is false, but Reason (R) is true.' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'analysing',
    correctAnswer: 'A',
    explanation:
      'Resistivity is $\\rho = \\frac{m}{n e^2 \\tau}$. In metals, $n$ is practically independent of temperature, whereas higher lattice vibrations shorten relaxation time $\\tau$, increasing $\\rho$.',
    whyCorrect: 'Both statements are true and $\\rho \\propto 1/\\tau$ directly explains why metallic resistivity rises with temperature.',
    distractorExplanations: {
      B: 'Incorrect: Reason (R) directly gives the microscopic mechanism behind (A).',
      C: 'Incorrect: Increased thermal agitation genuinely reduces $\\tau$ in metals.',
      D: 'Incorrect: Metallic conductors have positive temperature coefficient of resistivity.',
    },
    formulasOrReactions: ['$\\rho = \\frac{m}{n e^2 \\tau}$'],
    revisionNote: 'Metals: $\\tau \\downarrow \\Rightarrow \\rho \\uparrow$. Semiconductors: $n \\uparrow$ exponentially $\\Rightarrow \\rho \\downarrow$.',
  },
  {
    questionId: 'q_phy_09_001',
    subjectId: 'sub_physics_042',
    unitId: 'unit_phy_3',
    chapterId: 'ch_phy_09',
    chapterName: 'Ray Optics and Optical Instruments',
    textbookId: 'tb_phy_2',
    textbookTitle: 'Physics Part II',
    textbookCategory: 'exercise',
    concept: 'Lens Maker Formula in Medium',
    questionType: 'numerical',
    questionText:
      'A double convex lens made of glass ($n = 1.5$) has both radii of curvature equal to $20\\text{ cm}$. Calculate its focal length in air (in cm). Enter only the numeric value.',
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'easy',
    marks: 2,
    cognitiveSkill: 'applying',
    correctAnswer: '20',
    acceptedAnswers: ['20', '20 cm', '+20'],
    explanation:
      'Using Lens Maker’s formula with $R_1 = +20\\text{ cm}$ and $R_2 = -20\\text{ cm}$: $\\frac{1}{f} = (1.5 - 1)\\left(\\frac{1}{20} - \\frac{1}{-20}\\right) = 0.5 \\times \\frac{2}{20} = \\frac{1}{20}$, hence $f = 20\\text{ cm}$.',
    whyCorrect: 'For an equiconvex lens of refractive index $1.5$ in air, $f = R = 20\\text{ cm}$.',
    solutionSteps: [
      'Write Lens Maker’s formula: $1/f = (n - 1)(1/R_1 - 1/R_2)$.',
      'Apply sign convention: $R_1 = +20\\text{ cm}$, $R_2 = -20\\text{ cm}$, $n = 1.5$.',
      'Substitute: $1/f = (0.5)(1/20 + 1/20) = 0.5 \\times (1/10) = 1/20$.',
      'Therefore $f = +20\\text{ cm}$.',
    ],
    formulasOrReactions: ['$\\frac{1}{f} = (n - 1)\\left(\\frac{1}{R_1} - \\frac{1}{R_2}\\right)$'],
    revisionNote: 'For an equiconvex glass lens ($n = 1.5$) in air, focal length equals the radius of curvature ($f = R$).',
  },
  {
    questionId: 'q_phy_11_001',
    subjectId: 'sub_physics_042',
    unitId: 'unit_phy_4',
    chapterId: 'ch_phy_11',
    chapterName: 'Dual Nature of Radiation and Matter',
    textbookId: 'tb_phy_2',
    textbookTitle: 'Physics Part II',
    textbookCategory: 'important_concept',
    concept: 'Einstein Photoelectric Equation',
    questionType: 'short_answer',
    questionText:
      'Write Einstein’s photoelectric equation and state two experimental observations of the photoelectric effect that cannot be explained by the classical wave theory of light.',
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'medium',
    marks: 3,
    cognitiveSkill: 'understanding',
    correctAnswer:
      'K_max = hν - φ_0 (or eV_0 = hν - hν_0). Classical wave theory cannot explain: (1) existence of a sharp threshold frequency ν_0 below which no emission occurs regardless of intensity, and (2) instantaneous emission (~10^-9 s) with maximum kinetic energy depending on frequency rather than intensity.',
    explanation:
      'Einstein explained photoelectric emission by quantizing light energy into photons of energy $h\\nu$. One photon transfers all its energy to one electron; if $h\\nu < \\phi_0$, no emission occurs.',
    whyCorrect: 'Covers both the exact equation and two canonical NCERT failures of classical wave theory.',
    markingScheme: '1 mark for correct Einstein equation; 1 mark each for two distinct wave-theory failures (threshold frequency, instantaneous emission, or K_max independence from intensity).',
    keyPoints: [
      'K_max = hν - φ_0 (where φ_0 is work function)',
      'Existence of threshold frequency independent of light intensity',
      'Maximum kinetic energy depends on frequency, not intensity',
      'Instantaneous emission without time lag',
    ],
    formulasOrReactions: ['$K_{\\max} = eV_0 = h\\nu - \\phi_0$'],
    revisionNote: 'Intensity controls photocurrent (number of photons); frequency controls stopping potential and $K_{\\max}$.',
  },

  // MATHEMATICS (041)
  {
    questionId: 'q_math_01_001',
    subjectId: 'sub_maths_041',
    unitId: 'unit_math_1',
    chapterId: 'ch_math_01',
    chapterName: 'Relations and Functions',
    textbookId: 'tb_math_1',
    textbookTitle: 'Mathematics Part I',
    textbookCategory: 'textbook_concept',
    concept: 'Number of Equivalence Relations',
    questionType: 'single_choice_mcq',
    questionText:
      'Let $A = \\{1, 2, 3\\}$. What is the total number of equivalence relations on set $A$ containing the ordered pair $(1, 2)$?',
    answerOptions: [
      { id: 'A', label: 'A', text: '1' },
      { id: 'B', label: 'B', text: '2' },
      { id: 'C', label: 'C', text: '3' },
      { id: 'D', label: 'D', text: '4' },
    ],
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'analysing',
    correctAnswer: 'B',
    explanation:
      'An equivalence relation containing $(1, 2)$ must also contain $(1,1), (2,2), (3,3)$, and $(2,1)$. That forms the smallest equivalence relation $R_1$ (partition $\\{\\{1,2\\}, \\{3\\}\\}$). Adding any pair involving $3$ forces the universal relation $R_2 = A \\times A$ (partition $\\{\\{1,2,3\\}\\}$). Hence exactly 2.',
    whyCorrect: 'Only two set partitions of $\\{1,2,3\\}$ keep $1$ and $2$ in the same equivalence class.',
    distractorExplanations: {
      A: 'Incorrect: Omits the universal relation $A \\times A$.',
      C: 'Incorrect: Any relation linking $3$ with $1$ or $2$ forces all pairs by symmetry and transitivity.',
      D: 'Incorrect: Total equivalence relations on 3 elements is Bell number $B_3 = 5$, and only 2 include $(1,2)$.',
    },
    revisionNote: 'Equivalence relations on a finite set correspond 1-to-1 with partitions of the set.',
  },
  {
    questionId: 'q_math_04_001',
    subjectId: 'sub_maths_041',
    unitId: 'unit_math_2',
    chapterId: 'ch_math_04',
    chapterName: 'Determinants',
    textbookId: 'tb_math_1',
    textbookTitle: 'Mathematics Part I',
    textbookCategory: 'definition_formula_reaction',
    concept: 'Determinant of Adjoint Matrix',
    questionType: 'single_choice_mcq',
    questionText:
      'If $A$ is a non-singular square matrix of order $3$ such that $|\\text{adj}(A)| = 64$, then the possible values of $|A|$ are:',
    answerOptions: [
      { id: 'A', label: 'A', text: '$\\pm 4$' },
      { id: 'B', label: 'B', text: '$\\pm 8$' },
      { id: 'C', label: 'C', text: '$8$ only' },
      { id: 'D', label: 'D', text: '$\\pm 16$' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'B',
    explanation:
      'For a square matrix $A$ of order $n$, $|\\text{adj}(A)| = |A|^{n-1}$. Here $n = 3$, so $|A|^2 = 64 \\implies |A| = \\pm 8$.',
    whyCorrect: 'Both $+8$ and $-8$ satisfy $|A|^{3-1} = 64$.',
    distractorExplanations: {
      A: 'Incorrect: Confuses $n-1 = 2$ with $n = 3$ ($4^3 = 64$).',
      C: 'Incorrect: Neglects the negative root $-8$.',
      D: 'Incorrect: Arithmetic error.',
    },
    formulasOrReactions: ['$|\\text{adj}(A)| = |A|^{n-1}$', '$|kA| = k^n |A|$'],
    revisionNote: 'Always remember $|\\text{adj}(A)| = |A|^{n-1}$ and take $\\pm$ when $n-1$ is even.',
  },
  {
    questionId: 'q_math_07_001',
    subjectId: 'sub_maths_041',
    unitId: 'unit_math_3',
    chapterId: 'ch_math_07',
    chapterName: 'Integrals',
    textbookId: 'tb_math_2',
    textbookTitle: 'Mathematics Part II',
    textbookCategory: 'worked_example',
    concept: 'Properties of Definite Integrals',
    questionType: 'single_choice_mcq',
    questionText:
      'Evaluate the definite integral $\\displaystyle \\int_{-\\pi/2}^{\\pi/2} \\sin^7 x \\, dx$.',
    answerOptions: [
      { id: 'A', label: 'A', text: '$0$' },
      { id: 'B', label: 'B', text: '$1$' },
      { id: 'C', label: 'C', text: '$\\frac{32}{35}$' },
      { id: 'D', label: 'D', text: '$\\frac{2}{7}$' },
    ],
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'A',
    explanation:
      'Let $f(x) = \\sin^7 x$. Then $f(-x) = (\\sin(-x))^7 = (-\\sin x)^7 = -f(x)$, so $f(x)$ is an odd function. Therefore $\\int_{-a}^{a} f(x)\\,dx = 0$.',
    whyCorrect: 'Symmetric limits $[-a, a]$ with an odd integrand always integrate to $0$.',
    distractorExplanations: {
      B: 'Incorrect: Fails to check odd/even parity on symmetric limits.',
      C: 'Incorrect: $\\frac{32}{35}$ is $2 \\int_0^{\\pi/2} \\sin^7 x\\,dx$ (incorrectly treating $f$ as even).',
      D: 'Incorrect: Invalid power-rule application to $\\sin x$.',
    },
    formulasOrReactions: ['$\\int_{-a}^{a} f(x)\\,dx = 0 \\text{ if } f(-x) = -f(x)$'],
    revisionNote: 'Before integrating on $[-a, a]$, always check whether $f(-x) = -f(x)$ (odd -> 0) or $f(-x) = f(x)$ (even).',
  },
  {
    questionId: 'q_math_13_001',
    subjectId: 'sub_maths_041',
    unitId: 'unit_math_5',
    chapterId: 'ch_math_13',
    chapterName: 'Probability',
    textbookId: 'tb_math_2',
    textbookTitle: 'Mathematics Part II',
    textbookCategory: 'competency_textbook',
    concept: 'Independent Events',
    questionType: 'numerical',
    questionText:
      'If $A$ and $B$ are two independent events with $P(A) = 0.3$ and $P(B) = 0.4$, find $P(A \\cup B)$. Enter your answer as a decimal.',
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: '0.58',
    acceptedAnswers: ['0.58', '.58'],
    explanation:
      'Since $A$ and $B$ are independent, $P(A \\cap B) = P(A)P(B) = 0.3 \\times 0.4 = 0.12$. Thus $P(A \\cup B) = P(A) + P(B) - P(A \\cap B) = 0.3 + 0.4 - 0.12 = 0.58$.',
    whyCorrect: 'Applies independence $P(A \\cap B) = P(A)P(B)$ inside the addition law of probability.',
    solutionSteps: [
      'Compute $P(A \\cap B) = 0.3 \\times 0.4 = 0.12$.',
      'Apply $P(A \\cup B) = P(A) + P(B) - P(A \\cap B) = 0.70 - 0.12 = 0.58$.',
    ],
    formulasOrReactions: ['$P(A \\cup B) = P(A) + P(B) - P(A)P(B)$'],
    revisionNote: 'Independent events are NOT mutually exclusive unless one has probability zero.',
  },

  // CHEMISTRY (043)
  {
    questionId: 'q_chem_01_001',
    subjectId: 'sub_chemistry_043',
    unitId: 'unit_chem_1',
    chapterId: 'ch_chem_01',
    chapterName: 'Solutions',
    textbookId: 'tb_chem_1',
    textbookTitle: 'Chemistry Part I',
    textbookCategory: 'textbook_concept',
    concept: 'Colligative Properties and van’t Hoff Factor',
    questionType: 'single_choice_mcq',
    questionText:
      'Which of the following aqueous solutions (each of $0.1\\text{ M}$ concentration) will exhibit the highest boiling point elevation, assuming complete dissociation?',
    answerOptions: [
      { id: 'A', label: 'A', text: '$0.1\\text{ M}$ Glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$)' },
      { id: 'B', label: 'B', text: '$0.1\\text{ M}$ $\\text{NaCl}$' },
      { id: 'C', label: 'C', text: '$0.1\\text{ M}$ $\\text{CaCl}_2$' },
      { id: 'D', label: 'D', text: '$0.1\\text{ M}$ $\\text{Al}_2(\\text{SO}_4)_3$' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'D',
    explanation:
      'Boiling point elevation $\\Delta T_b = i K_b m$. Complete dissociation produces $i=1$ for glucose, $i=2$ for $\\text{NaCl}$, $i=3$ for $\\text{CaCl}_2$, and $i=5$ ($2\\text{Al}^{3+} + 3\\text{SO}_4^{2-}$) for $\\text{Al}_2(\\text{SO}_4)_3$.',
    whyCorrect: '$\\text{Al}_2(\\text{SO}_4)_3$ produces 5 ions per formula unit, maximizing $i \\cdot m$.',
    distractorExplanations: {
      A: 'Incorrect: Glucose is a non-electrolyte ($i = 1$).',
      B: 'Incorrect: $\\text{NaCl}$ dissociates into only 2 ions ($i = 2$).',
      C: 'Incorrect: $\\text{CaCl}_2$ dissociates into 3 ions ($i = 3 < 5$).',
    },
    formulasOrReactions: ['$\\Delta T_b = i K_b m$'],
    revisionNote: 'Compare $i \\times m$ whenever ranking colligative properties across electrolytes.',
  },
  {
    questionId: 'q_chem_03_001',
    subjectId: 'sub_chemistry_043',
    unitId: 'unit_chem_1',
    chapterId: 'ch_chem_03',
    chapterName: 'Chemical Kinetics',
    textbookId: 'tb_chem_1',
    textbookTitle: 'Chemistry Part I',
    textbookCategory: 'definition_formula_reaction',
    concept: 'First-Order Half-Life',
    questionType: 'single_choice_mcq',
    questionText:
      'For a first-order reaction, the half-life period $t_{1/2}$ is:',
    answerOptions: [
      { id: 'A', label: 'A', text: 'Directly proportional to initial concentration $[R]_0$' },
      { id: 'B', label: 'B', text: 'Inversely proportional to initial concentration $[R]_0$' },
      { id: 'C', label: 'C', text: 'Independent of initial concentration $[R]_0$' },
      { id: 'D', label: 'D', text: 'Directly proportional to $[R]_0^2$' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'remembering',
    correctAnswer: 'C',
    explanation:
      'From the integrated first-order rate law $k = \\frac{2.303}{t}\\log\\frac{[R]_0}{[R]}$, putting $[R] = [R]_0/2$ yields $t_{1/2} = \\frac{0.693}{k}$, which contains no $[R]_0$ term.',
    whyCorrect: '$t_{1/2} = 0.693/k$ depends solely on the rate constant $k$.',
    distractorExplanations: {
      A: 'Incorrect: $t_{1/2} \\propto [R]_0$ holds for zero-order reactions ($t_{1/2} = [R]_0 / 2k$).',
      B: 'Incorrect: $t_{1/2} \\propto 1/[R]_0$ holds for second-order reactions.',
      D: 'Incorrect: Does not match first-order kinetics.',
    },
    formulasOrReactions: ['$t_{1/2} = \\frac{0.693}{k}$'],
    revisionNote: 'Zero order: $t_{1/2} \\propto [R]_0$; First order: $t_{1/2}$ independent of $[R]_0$.',
  },
  {
    questionId: 'q_chem_08_001',
    subjectId: 'sub_chemistry_043',
    unitId: 'unit_chem_3',
    chapterId: 'ch_chem_08',
    chapterName: 'Aldehydes, Ketones and Carboxylic Acids',
    textbookId: 'tb_chem_2',
    textbookTitle: 'Chemistry Part II',
    textbookCategory: 'important_concept',
    concept: 'Cannizzaro Reaction Eligibility',
    questionType: 'single_choice_mcq',
    questionText:
      'Which of the following aldehydes undergoes the Cannizzaro reaction when heated with concentrated $\\text{NaOH}$?',
    answerOptions: [
      { id: 'A', label: 'A', text: 'Ethanal ($\\text{CH}_3\\text{CHO}$)' },
      { id: 'B', label: 'B', text: 'Propanal ($\\text{CH}_3\\text{CH}_2\\text{CHO}$)' },
      { id: 'C', label: 'C', text: 'Benzaldehyde ($\\text{C}_6\\text{H}_5\\text{CHO}$)' },
      { id: 'D', label: 'D', text: '2-Methylpropanal ($(\\text{CH}_3)_2\\text{CHCHO}$)' },
    ],
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'C',
    explanation:
      'Aldehydes lacking an $\\alpha$-hydrogen atom undergo self-oxidation and reduction (Cannizzaro reaction) in concentrated alkali. Benzaldehyde has no $\\alpha$-H on the ring carbon attached to $-\\text{CHO}$.',
    whyCorrect: 'Benzaldehyde lacks an $\\alpha$-hydrogen and forms benzyl alcohol + sodium benzoate.',
    distractorExplanations: {
      A: 'Incorrect: Ethanal has three $\\alpha$-hydrogens and undergoes Aldol condensation.',
      B: 'Incorrect: Propanal has two $\\alpha$-hydrogens.',
      D: 'Incorrect: 2-Methylpropanal still possesses one $\\alpha$-hydrogen.',
    },
    formulasOrReactions: ['$2\\text{C}_6\\text{H}_5\\text{CHO} + \\text{conc. NaOH} \\xrightarrow{\\Delta} \\text{C}_6\\text{H}_5\\text{CH}_2\\text{OH} + \\text{C}_6\\text{H}_5\\text{COONa}$'],
    revisionNote: 'Has $\\alpha$-H -> Aldol reaction. No $\\alpha$-H (HCHO, $\\text{C}_6\\text{H}_5\\text{CHO}$) -> Cannizzaro reaction.',
  },

  // COMPUTER SCIENCE (083)
  {
    questionId: 'q_cs_01_001',
    subjectId: 'sub_cs_083',
    unitId: 'unit_cs_1',
    chapterId: 'ch_cs_01',
    chapterName: 'Python Revision Tour & Functions',
    textbookId: 'tb_cs_1',
    textbookTitle: 'Computer Science Class XII',
    textbookCategory: 'worked_example',
    concept: 'Python Scope and Mutable Parameters',
    questionType: 'output_prediction',
    questionText: 'What will be the exact output of the following Python code snippet?',
    codeSnippet: `def update(nums, val=10):
    nums.append(val)
    val = val + 5
    return val

data = [2, 4]
res = update(data)
print(data, res)`,
    expectedOutput: '[2, 4, 10] 15',
    answerOptions: [
      { id: 'A', label: 'A', text: '[2, 4, 10] 15' },
      { id: 'B', label: 'B', text: '[2, 4] 15' },
      { id: 'C', label: 'C', text: '[2, 4, 15] 15' },
      { id: 'D', label: 'D', text: '[2, 4, 10] 10' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'A',
    acceptedAnswers: ['[2, 4, 10] 15'],
    explanation:
      'Lists are mutable in Python, so `nums.append(10)` mutates `data` in place to `[2, 4, 10]`. Then local integer `val` becomes `15` and is returned into `res`.',
    whyCorrect: '`nums.append(val)` executes when `val` is still 10, mutating `data`, and `val + 5` returns 15.',
    distractorExplanations: {
      B: 'Incorrect: Ignores in-place mutation of the list argument.',
      C: 'Incorrect: `append(val)` runs before `val = val + 5`.',
      D: 'Incorrect: `return val` returns the updated value 15.',
    },
    revisionNote: 'In Python, mutating a list parameter changes the caller’s list; rebinding an immutable int does not.',
  },
  {
    questionId: 'q_cs_04_001',
    subjectId: 'sub_cs_083',
    unitId: 'unit_cs_1',
    chapterId: 'ch_cs_04',
    chapterName: 'Data Structures: Stack',
    textbookId: 'tb_cs_1',
    textbookTitle: 'Computer Science Class XII',
    textbookCategory: 'textbook_concept',
    concept: 'LIFO Stack Operations',
    questionType: 'single_choice_mcq',
    questionText:
      'Elements 10, 20, 30 are pushed onto an initially empty Stack in that order. One Pop operation is performed, followed by Push(40) and another Pop. Which element is now at the top of the Stack?',
    answerOptions: [
      { id: 'A', label: 'A', text: '10' },
      { id: 'B', label: 'B', text: '20' },
      { id: 'C', label: 'C', text: '30' },
      { id: 'D', label: 'D', text: '40' },
    ],
    sourceType: 'ncert_exercise',
    sourceCategory: 'NCERT_EXERCISE',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'B',
    explanation:
      'After pushing 10, 20, 30 -> [10, 20, 30]. Pop removes 30 -> [10, 20]. Push(40) -> [10, 20, 40]. Second Pop removes 40 -> [10, 20]. Top element is 20.',
    whyCorrect: 'Following LIFO (Last-In First-Out) leaves 20 at the top.',
    distractorExplanations: {
      A: 'Incorrect: 10 is at the bottom of the stack.',
      C: 'Incorrect: 30 was removed by the first Pop.',
      D: 'Incorrect: 40 was removed by the second Pop.',
    },
    revisionNote: 'Stack follows LIFO: Push adds to the end (`list.append()`), Pop removes from the end (`list.pop()`).',
  },
  {
    questionId: 'q_cs_06_001',
    subjectId: 'sub_cs_083',
    unitId: 'unit_cs_3',
    chapterId: 'ch_cs_06',
    chapterName: 'Database Concepts & SQL',
    textbookId: 'tb_cs_1',
    textbookTitle: 'Computer Science Class XII',
    textbookCategory: 'important_concept',
    concept: 'SQL WHERE vs HAVING',
    questionType: 'single_choice_mcq',
    questionText:
      'In SQL, which clause is specifically used to filter grouped rows created by a `GROUP BY` clause using aggregate conditions such as `COUNT(*) > 3`?',
    answerOptions: [
      { id: 'A', label: 'A', text: 'WHERE' },
      { id: 'B', label: 'B', text: 'HAVING' },
      { id: 'C', label: 'C', text: 'ORDER BY' },
      { id: 'D', label: 'D', text: 'DISTINCT' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'remembering',
    correctAnswer: 'B',
    explanation:
      '`WHERE` filters individual rows before grouping and cannot contain aggregate functions like `COUNT(*)`, `SUM()`, or `AVG()`. `HAVING` filters groups after `GROUP BY`.',
    whyCorrect: '`HAVING` evaluates aggregate conditions over grouped rows.',
    distractorExplanations: {
      A: 'Incorrect: `WHERE` cannot evaluate aggregate conditions directly.',
      C: 'Incorrect: `ORDER BY` only sorts query output.',
      D: 'Incorrect: `DISTINCT` eliminates duplicate output rows.',
    },
    revisionNote: 'SQL execution order: FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY.',
  },

  // ENGLISH CORE (301)
  {
    questionId: 'q_eng_03_001',
    subjectId: 'sub_english_301',
    unitId: 'unit_eng_2',
    chapterId: 'ch_eng_03',
    chapterName: 'Flamingo Prose: The Last Lesson, Lost Spring & Deep Water',
    textbookId: 'tb_eng_flamingo',
    textbookTitle: 'Flamingo',
    textbookCategory: 'textbook_concept',
    concept: 'The Last Lesson — Theme of Linguistic Chauvinism',
    questionType: 'single_choice_mcq',
    questionText:
      'In Alphonse Daudet’s "The Last Lesson", why does M. Hamel tell the class that "when a people are enslaved, as long as they hold fast to their language it is as if they had the key to their prison"?',
    answerOptions: [
      { id: 'A', label: 'A', text: 'Language helps citizens preserve cultural identity and hope for liberation.' },
      { id: 'B', label: 'B', text: 'Only French speakers were permitted to travel across Alsace and Lorraine.' },
      { id: 'C', label: 'C', text: 'He wanted students to memorize grammar rules to pass Prussian inspections.' },
      { id: 'D', label: 'D', text: 'Prussian soldiers had literally locked the village schoolhouse doors.' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'understanding',
    correctAnswer: 'A',
    explanation:
      'M. Hamel uses the "key to their prison" metaphor to emphasize that mother tongue binds a community to its heritage, self-respect, and collective freedom even under political occupation.',
    whyCorrect: 'Captures the figurative meaning of language as cultural resilience and liberation.',
    distractorExplanations: {
      B: 'Incorrect: No travel privilege for French speakers is stated in the text.',
      C: 'Incorrect: The Prussian order banned French instruction rather than inspecting it.',
      D: 'Incorrect: "Prison" is a metaphor for political subjugation, not a literal locked door.',
    },
    revisionNote: 'Key themes in The Last Lesson: linguistic chauvinism, procrastination, and patriotism.',
  },
  {
    questionId: 'q_eng_05_001',
    subjectId: 'sub_english_301',
    unitId: 'unit_eng_2',
    chapterId: 'ch_eng_05',
    chapterName: 'Flamingo Poetry (My Mother at Sixty-Six to Aunt Jennifer’s Tigers)',
    textbookId: 'tb_eng_flamingo',
    textbookTitle: 'Flamingo',
    textbookCategory: 'important_concept',
    concept: 'Poetic Devices — Keeping Quiet',
    questionType: 'single_choice_mcq',
    questionText:
      'In Pablo Neruda’s poem "Keeping Quiet", the phrase "without rush, without engines" primarily suggests:',
    answerOptions: [
      { id: 'A', label: 'A', text: 'A pause from mechanical haste and destructive human busyness for quiet introspection.' },
      { id: 'B', label: 'B', text: 'A permanent shutdown of all global transportation and industry.' },
      { id: 'C', label: 'C', text: 'Total inactivity and acceptance of death.' },
      { id: 'D', label: 'D', text: 'Preparation for an upcoming military truce.' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'analysing',
    correctAnswer: 'A',
    explanation:
      'Neruda explicitly distinguishes stillness from "total inactivity" ("I want no truck with death"). Pausing engines and rush invites universal brotherhood and self-reflection.',
    whyCorrect: 'Accurately reflects Neruda’s call for brief contemplative silence.',
    distractorExplanations: {
      B: 'Incorrect: The poet suggests counting to twelve—a symbolic moment of stillness, not permanent shutdown.',
      C: 'Incorrect: Neruda explicitly rejects equating stillness with death or total inactivity.',
      D: 'Incorrect: While he condemns green wars, this specific line addresses modern hurried life.',
    },
    revisionNote: 'In "Keeping Quiet", silence is active introspection—never total inactivity or death.',
  },

  // TAMIL (106)
  {
    questionId: 'q_tam_03_001',
    subjectId: 'sub_tamil_106',
    unitId: 'unit_tam_1',
    chapterId: 'ch_tam_03',
    chapterName: 'இயல் 3: பண்பாடு — திருக்குறள் & கம்பராமாயணம்',
    textbookId: 'tb_tam_1',
    textbookTitle: 'Class XII Tamil Prescribed Textbook',
    textbookCategory: 'textbook_concept',
    concept: 'திருக்குறள் — செய்ந்நன்றி அறிதல்',
    questionType: 'single_choice_mcq',
    questionText:
      '“காலத்தி னாற்செய்த நன்றி சிறிதெனினும் ஞாலத்தின் மாணப் பெரிது” — இக்குறளில் வள்ளுவர் சிறப்பித்துக் கூறுவது எது?',
    answerOptions: [
      { id: 'A', label: 'A', text: 'உரிய நேரத்தில் செய்யப்பட்ட சிறிய உதவியின் பெருமை' },
      { id: 'B', label: 'B', text: 'செல்வம் மிகுந்த காலத்தில் செய்யும் தானம்' },
      { id: 'C', label: 'C', text: 'உலகத்தின் நிலப்பரப்பு அளவு' },
      { id: 'D', label: 'D', text: 'கைம்மாறு கருதிச் செய்யும் உதவி' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'easy',
    marks: 1,
    cognitiveSkill: 'understanding',
    correctAnswer: 'A',
    explanation:
      'ஒருவருக்குத் தேவைப்படும் உரிய காலத்தில் செய்யப்பட்ட உதவி அளவில் சிறியதாக இருந்தாலும், அது இந்த உலகத்தை விடப் பெரிய மதிப்புடையது என்பதே இக்குறளின் பொருள்.',
    whyCorrect: 'காலத்தினால் (உரிய நேரத்தில்) செய்யப்பட்ட நன்றியின் உயர்வை வள்ளுவர் உலகத்துடன் ஒப்பிட்டுப் போற்றுகிறார்.',
    distractorExplanations: {
      B: 'தவறு: செல்வத்தின் அளவு இங்கு முதன்மை அல்ல; உரிய நேரமே முதன்மை.',
      C: 'தவறு: ‘ஞாலம்’ என்பது ஒப்பீட்டுக்காகப் பயன்படுத்தப்பட்ட உவமை.',
      D: 'தவறு: கைம்மாறு கருதாமல் செய்யப்படும் உதவியையே திருக்குறள் போற்றுகிறது.',
    },
    revisionNote: 'காலத்தினால் செய்த நன்றி — உரிய நேரத்து உதவி ஞாலத்தை விடப் பெரிது.',
  },
  {
    questionId: 'q_tam_04_001',
    subjectId: 'sub_tamil_106',
    unitId: 'unit_tam_2',
    chapterId: 'ch_tam_04',
    chapterName: 'இலக்கணம்: புணர்ச்சி, அணி & யாப்பு',
    textbookId: 'tb_tam_1',
    textbookTitle: 'Class XII Tamil Prescribed Textbook',
    textbookCategory: 'definition_formula_reaction',
    concept: 'புணர்ச்சி விதி — உயிரீற்றுப் புணர்ச்சி',
    questionType: 'single_choice_mcq',
    questionText:
      '“செந்தமிழ்” என்ற சொல்லைப் பிரித்துப் புணர்ச்சி விதி கூறுகையில் முதலில் அமைவது எது?',
    answerOptions: [
      { id: 'A', label: 'A', text: 'செம்மை + தமிழ் (“ஈறுபோதல்” விதி)' },
      { id: 'B', label: 'B', text: 'செந் + தமிழ் (“உடம்படுமெய்” விதி)' },
      { id: 'C', label: 'C', text: 'செம் + அமிழ் (“ஆதிநீடல்” விதி)' },
      { id: 'D', label: 'D', text: 'சென் + தமிழ் (“தன்னொற்றிரட்டல்” விதி)' },
    ],
    sourceType: 'ncert_textbook',
    sourceCategory: 'NCERT_TEXTBOOK',
    difficulty: 'medium',
    marks: 1,
    cognitiveSkill: 'applying',
    correctAnswer: 'A',
    explanation:
      'செம்மை + தமிழ் -> “ஈறுபோதல்” விதிப்படி ‘மை’ கெட்டு ‘செம் + தமிழ்’ ஆகும்; பின்னர் “முன்னின்ற மெய் திரிதல்” விதிப்படி ‘ம்’ என்பது ‘ந்’ ஆகத் திரிந்து “செந்தமிழ்” எனப் புணரும்.',
    whyCorrect: 'பண்புப்பெயர்ப் புணர்ச்சியில் ‘செம்மை + தமிழ்’ என்பதில் ‘மை’ ஈறு முதலில் கெடும்.',
    distractorExplanations: {
      B: 'தவறு: செந் என்பது பண்புப்பெயர் பகுதி அல்ல.',
      C: 'தவறு: நிலைமொழி மற்றும் வருமொழி பிரிப்பு தவறானது.',
      D: 'தவறு: தன்னொற்றிரட்டல் விதி இங்கு பொருந்தாது.',
    },
    revisionNote: 'பண்புப்பெயர்ப் புணர்ச்சி: செம்மை + தமிழ் -> ஈறுபோதல் -> முன்னின்ற மெய் திரிதல் -> செந்தமிழ்.',
    tags: ['book_inside'],
  },
];

function tagLegacyItem(q: SeedQuestionBundle): SeedQuestionBundle {
  const baseTags =
    Array.isArray(q.tags) && q.tags.length > 0
      ? q.tags
      : [q.textbookCategory === 'competency_textbook' ? 'outside_application' : 'book_inside'];
  const merged = Array.from(new Set([...baseTags, 'legacy_bank']));
  return { ...q, tags: merged };
}

function tagOfficialItem(q: SeedQuestionBundle): SeedQuestionBundle {
  const baseTags = Array.isArray(q.tags) ? q.tags : [];
  const merged = Array.from(new Set(['official_verified', ...baseTags.filter((t) => t !== 'legacy_bank')]));
  return { ...q, tags: merged };
}

export function isOfficialVerifiedQuestion(q: { questionId?: string; tags?: string[] }): boolean {
  if (!q) return false;
  if (typeof q.questionId === 'string' && q.questionId.startsWith('q_off_')) return true;
  return Array.isArray(q.tags) && q.tags.includes('official_verified');
}

export function isLegacyBankQuestion(q: {
  questionId?: string;
  tags?: string[];
  aiGenerated?: boolean;
  sourceType?: string;
}): boolean {
  if (!q) return false;
  if (isOfficialVerifiedQuestion(q)) return false;
  if (Array.isArray(q.tags) && q.tags.includes('legacy_bank')) return true;
  if (q.sourceType === 'teacher_added' || q.aiGenerated) return false;
  return true;
}

const OFFICIAL_TAGGED_QUESTIONS: SeedQuestionBundle[] = OFFICIAL_VERIFIED_BANK.map(tagOfficialItem);
const LEGACY_TAGGED_QUESTIONS: SeedQuestionBundle[] = [
  ...BASE_SEED_QUESTIONS,
  ...VERIFIED_MCQ_PACK,
  ...COMPREHENSIVE_MCQ_BANK,
].map(tagLegacyItem);

export const SEED_QUESTIONS: SeedQuestionBundle[] = deduplicateSeedQuestions([
  ...OFFICIAL_TAGGED_QUESTIONS,
  ...LEGACY_TAGGED_QUESTIONS,
]);

export const OFFICIAL_VERIFIED_COUNT = SEED_QUESTIONS.filter((q) => isOfficialVerifiedQuestion(q)).length;
export const LEGACY_BANK_COUNT = SEED_QUESTIONS.filter((q) => isLegacyBankQuestion(q)).length;

export const OFFICIAL_SUBJECT_QUESTION_COUNTS: Record<string, number> = SEED_QUESTIONS.reduce(
  (acc, q) => {
    if (isOfficialVerifiedQuestion(q)) {
      acc[q.subjectId] = (acc[q.subjectId] || 0) + 1;
    }
    return acc;
  },
  {} as Record<string, number>
);

export const SEED_FLASHCARDS = [
  {
    flashcardId: 'fc_phy_01',
    subjectId: 'sub_physics_042',
    chapterId: 'ch_phy_01',
    front: 'State Gauss’s Law in Electrostatics and its mathematical form.',
    back: '$\\Phi_E = \\oint \\vec{E}\\cdot d\\vec{A} = \\frac{q_{\\text{enclosed}}}{\\varepsilon_0}$',
    explanation: 'Total electric flux through any closed surface equals $1/\\varepsilon_0$ times the net charge enclosed inside it.',
    sourceType: 'ncert' as const,
    difficulty: 'easy' as const,
  },
  {
    flashcardId: 'fc_math_01',
    subjectId: 'sub_maths_041',
    chapterId: 'ch_math_04',
    front: 'If $A$ is a square matrix of order $n$, what are $|kA|$ and $|\\text{adj}(A)|$?',
    back: '$|kA| = k^n |A|$ and $|\\text{adj}(A)| = |A|^{n-1}$',
    explanation: 'Essential 1-mark CBSE MCQ identities for Matrices and Determinants.',
    sourceType: 'ncert' as const,
    difficulty: 'easy' as const,
  },
  {
    flashcardId: 'fc_chem_01',
    subjectId: 'sub_chemistry_043',
    chapterId: 'ch_chem_02',
    front: 'Write the Nernst equation at $298\\text{ K}$ for a galvanic cell.',
    back: '$E_{\\text{cell}} = E^\\circ_{\\text{cell}} - \\frac{0.059}{n}\\log Q$',
    explanation: 'At equilibrium, $E_{\\text{cell}} = 0$ and $Q = K_c$, giving $E^\\circ_{\\text{cell}} = \\frac{0.059}{n}\\log K_c$.',
    sourceType: 'ncert' as const,
    difficulty: 'medium' as const,
  },
  {
    flashcardId: 'fc_cs_01',
    subjectId: 'sub_cs_083',
    chapterId: 'ch_cs_03',
    front: 'What is the difference between `pickle.dump()` and `pickle.load()` in Python?',
    back: '`pickle.dump(obj, file)` serializes a Python object to a binary file (`wb`/`ab`); `pickle.load(file)` deserializes one object from a binary file (`rb`).',
    explanation: 'Always wrap repeated `pickle.load()` reads inside a `try...except EOFError` loop.',
    sourceType: 'ncert' as const,
    difficulty: 'easy' as const,
  },
  {
    flashcardId: 'fc_eng_01',
    subjectId: 'sub_english_301',
    chapterId: 'ch_eng_02',
    front: 'What are the mandatory elements of a CBSE Class XII Notice?',
    back: 'Issuing Authority, NOTICE heading, Date, Catchy Heading, Body (What/When/Where/Who in ~50 words), Signature/Name/Designation — enclosed inside a box.',
    explanation: 'Format carries 1 mark, Content 2 marks, and Accuracy/Expression 1 mark in CBSE 4-mark Notice Writing.',
    sourceType: 'curated' as const,
    difficulty: 'easy' as const,
  },
  {
    flashcardId: 'fc_tam_01',
    subjectId: 'sub_tamil_106',
    chapterId: 'ch_tam_04',
    front: 'பண்புப்பெயர்ப் புணர்ச்சியின் முதன்மை விதி எது?',
    back: '“ஈறுபோதல்” — நிலைமொழியின் இறுதியில் உள்ள ‘மை’ விகுதி கெடும் (எ.கா: செம்மை + தமிழ் -> செம் + தமிழ் -> செந்தமிழ்).',
    explanation: 'பெரும்பாலான பண்புத்தொகைப் புணர்ச்சி வினாக்களில் ஈறுபோதல் முதல் விதியாக வரும்.',
    sourceType: 'curated' as const,
    difficulty: 'easy' as const,
  },
];

export const SEED_ACHIEVEMENTS: Achievement[] = [
  { achievementId: 'ach_first_quiz', title: 'First Assessment Complete', description: 'Submit your first CBSE Class XII practice quiz.', criteriaType: 'quizzes_completed', targetValue: 1 },
  { achievementId: 'ach_ten_quizzes', title: 'Consistent Scholar', description: 'Complete 10 quizzes across your selected subjects.', criteriaType: 'quizzes_completed', targetValue: 10 },
  { achievementId: 'ach_accuracy_85', title: 'Distinction Precision', description: 'Achieve 85% or higher accuracy in any timed quiz.', criteriaType: 'high_accuracy', targetValue: 85 },
  { achievementId: 'ach_mistake_cleared', title: 'Error Mastery', description: 'Review and resolve 5 items in your Mistake Notebook.', criteriaType: 'mistakes_resolved', targetValue: 5 },
];

export const SEED_SUBJECT_QUESTION_COUNTS: Record<string, number> = SEED_QUESTIONS.reduce(
  (acc, q) => {
    acc[q.subjectId] = (acc[q.subjectId] || 0) + 1;
    return acc;
  },
  {} as Record<string, number>
);

interface SeedWriteOp {
  ref: ReturnType<typeof doc>;
  data: Record<string, unknown>;
}

async function commitSeedOpsChunked(
  ops: SeedWriteOp[],
  chunkSize = 200,
  onChunk?: (doneOps: number, totalOps: number) => void
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const slice = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of slice) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
    onChunk?.(Math.min(i + slice.length, ops.length), ops.length);
  }
}

async function readExistingCreatedAtMap(collectionName: string): Promise<Map<string, unknown>> {
  const map = new Map<string, unknown>();
  try {
    const snap = await getDocs(query(collection(db, collectionName), limit(500)));
    snap.forEach((d) => {
      const data = d.data();
      if (data && data.createdAt !== undefined) {
        map.set(d.id, data.createdAt);
      }
    });
  } catch {
    // Collection may be empty or freshly initialized; create rules will apply.
  }
  return map;
}

async function readExistingQuestionIdsForSubject(subjectId: string): Promise<Map<string, unknown>> {
  const map = new Map<string, unknown>();
  try {
    const snap = await getDocs(
      query(collection(db, 'questions'), where('subjectId', '==', subjectId), limit(3500))
    );
    snap.forEach((d) => {
      const data = d.data();
      map.set(d.id, data?.createdAt ?? null);
    });
  } catch {
    // Empty or not yet seeded
  }
  return map;
}

function buildQuestionAndSolutionOps(
  q: SeedQuestionBundle,
  adminUid: string,
  now: ReturnType<typeof serverTimestamp>,
  existingCreatedAt?: unknown,
  options?: { publishLegacy?: boolean }
): SeedWriteOp[] {
  const stemHash = computeFastHash(normalizeStemText(q.questionText));
  const tokens = extractTokenSignature(q.questionText);
  const resolvedTags =
    Array.isArray(q.tags) && q.tags.length > 0
      ? q.tags
      : [q.textbookCategory === 'competency_textbook' ? 'outside_application' : 'book_inside'];
  const isOfficial = isOfficialVerifiedQuestion(q);
  const publicationStatus = isOfficial || options?.publishLegacy ? 'published' : 'archived';

  const questionDoc: Record<string, unknown> = {
    questionId: q.questionId,
    questionType: q.questionType,
    subjectId: q.subjectId,
    academicSessionId: DEFAULT_SESSION_ID,
    chapterId: q.chapterId,
    chapterName: q.chapterName,
    unitId: q.unitId,
    textbookId: q.textbookId,
    textbookTitle: q.textbookTitle,
    textbookCategory: q.textbookCategory,
    concept: q.concept,
    questionText: q.questionText,
    questionTextFormat: 'markdown_latex',
    sourceType: q.sourceType,
    sourceCategory: q.sourceCategory,
    difficulty: q.difficulty,
    marks: q.marks,
    estimatedTime: q.marks <= 1 ? 60 : q.marks * 90,
    cognitiveSkill: q.cognitiveSkill,
    tags: resolvedTags,
    verificationStatus: 'verified',
    qualityStatus: 'OFFICIAL_VERIFIED',
    verifiedBy: adminUid,
    stemHash,
    fingerprint: stemHash,
    tokenSignature: tokens,
    aiGenerated: false,
    publicationStatus,
    createdAt: existingCreatedAt ?? now,
    updatedAt: now,
    createdBy: adminUid,
    version: 1,
    isActive: true,
  };
  if (q.sourceReference) questionDoc.sourceReference = q.sourceReference;
  if (typeof q.sourceYear === 'number') questionDoc.sourceYear = q.sourceYear;
  if (q.hint) questionDoc.hint = q.hint;
  if (q.answerOptions) questionDoc.answerOptions = q.answerOptions;
  if (q.codeSnippet) questionDoc.codeSnippet = q.codeSnippet;
  if (q.expectedOutput) questionDoc.expectedOutput = q.expectedOutput;
  if (q.formulasOrReactions) questionDoc.formulasUsed = q.formulasOrReactions;

  const solutionDoc: Record<string, unknown> = {
    questionId: q.questionId,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    whyCorrect: q.whyCorrect,
    revisionNote: q.revisionNote,
    updatedAt: now,
    updatedBy: adminUid,
  };
  if (q.acceptedAnswers) solutionDoc.acceptedAnswers = q.acceptedAnswers;
  if (q.distractorExplanations) solutionDoc.distractorExplanations = q.distractorExplanations;
  if (q.solutionSteps) solutionDoc.solutionSteps = q.solutionSteps;
  if (q.formulasOrReactions) solutionDoc.formulasOrReactions = q.formulasOrReactions;
  if (q.markingScheme) solutionDoc.markingScheme = q.markingScheme;
  if (q.keyPoints) solutionDoc.keyPoints = q.keyPoints;

  // Omit redundant questionFingerprints writes for static seeded MCQs so each
  // question uses 2 Firestore writes instead of 3 (keeps 6,100+ questions safely
  // inside Firestore Spark Free Tier's 20,000 daily writes quota).
  return [
    { ref: doc(db, 'questions', q.questionId), data: questionDoc },
    { ref: doc(db, 'questionSolutions', q.questionId), data: solutionDoc },
  ];
}

function buildSubjectAndChapterStatOps(
  subjectId: string,
  seededQuestionsForSubject: SeedQuestionBundle[],
  syncedIds: Set<string>,
  existingStatsMap: Map<string, Record<string, unknown>>,
  now: ReturnType<typeof serverTimestamp>
): SeedWriteOp[] {
  const ops: SeedWriteOp[] = [];
  const subj = SEED_SUBJECTS.find((s) => s.subjectId === subjectId);
  if (!subj) return ops;

  const chapterCounts: Record<string, number> = {};
  let syncedSeededTotal = 0;
  for (const q of seededQuestionsForSubject) {
    if (syncedIds.has(q.questionId)) {
      syncedSeededTotal++;
      chapterCounts[q.chapterId] = (chapterCounts[q.chapterId] || 0) + 1;
    }
  }

  const subStatId = `stat_sub_${subj.subjectId}`;
  const existingSub = existingStatsMap.get(subStatId);
  const existingSubAi = Number(existingSub?.aiGeneratedCount || 0);
  const subTotal = Math.max(Number(existingSub?.totalQuestions || 0), syncedSeededTotal + existingSubAi);
  const subOfficial = Math.max(Number(existingSub?.officialVerifiedCount || 0), syncedSeededTotal);
  const subPublished = Math.max(Number(existingSub?.publishedCount || 0), subTotal);

  ops.push({
    ref: doc(db, 'questionBankStats', subStatId),
    data: {
      statId: subStatId,
      scope: 'subject',
      subjectId: subj.subjectId,
      academicSessionId: DEFAULT_SESSION_ID,
      targetQuota: subj.targetQuestionQuota,
      totalQuestions: subTotal,
      publishedCount: subPublished,
      autoValidatedCount: Number(existingSub?.autoValidatedCount || 0),
      officialVerifiedCount: subOfficial,
      needsReviewCount: Number(existingSub?.needsReviewCount || 0),
      rejectedCount: Number(existingSub?.rejectedCount || 0),
      aiGeneratedCount: existingSubAi,
      duplicateBlockedCount: Number(existingSub?.duplicateBlockedCount || 0),
      updatedAt: now,
    },
  });

  for (const ch of SEED_CHAPTERS.filter((c) => c.subjectId === subjectId)) {
    const chStatId = `stat_ch_${ch.chapterId}`;
    const chSeeded = chapterCounts[ch.chapterId] || 0;
    const existingCh = existingStatsMap.get(chStatId);
    const existingChAi = Number(existingCh?.aiGeneratedCount || 0);
    const chTotal = Math.max(Number(existingCh?.totalQuestions || 0), chSeeded + existingChAi);
    const chOfficial = Math.max(Number(existingCh?.officialVerifiedCount || 0), chSeeded);
    const chPublished = Math.max(Number(existingCh?.publishedCount || 0), chTotal);

    ops.push({
      ref: doc(db, 'questionBankStats', chStatId),
      data: {
        statId: chStatId,
        scope: 'chapter',
        subjectId: ch.subjectId,
        chapterId: ch.chapterId,
        academicSessionId: DEFAULT_SESSION_ID,
        targetQuota: ch.targetQuestionQuota,
        totalQuestions: chTotal,
        publishedCount: chPublished,
        autoValidatedCount: Number(existingCh?.autoValidatedCount || 0),
        officialVerifiedCount: chOfficial,
        needsReviewCount: Number(existingCh?.needsReviewCount || 0),
        rejectedCount: Number(existingCh?.rejectedCount || 0),
        aiGeneratedCount: existingChAi,
        duplicateBlockedCount: Number(existingCh?.duplicateBlockedCount || 0),
        updatedAt: now,
      },
    });
  }

  return ops;
}

/**
 * Incrementally syncs ONLY missing verified questions for a single subject into
 * Cloud Firestore, preserving existing records and minimizing write quota usage.
 */
export async function syncSubjectBankToFirestore(
  adminUid: string,
  subjectId: string,
  onProgress?: (pct: number, message: string) => void,
  options?: { forceOverwrite?: boolean }
): Promise<{
  subjectId: string;
  totalInBank: number;
  newlyWritten: number;
  alreadySynced: number;
}> {
  try {
    const subj = SEED_SUBJECTS.find((s) => s.subjectId === subjectId);
    const subjectQuestions = SEED_QUESTIONS.filter((q) => q.subjectId === subjectId);
    if (!subj || subjectQuestions.length === 0) {
      return { subjectId, totalInBank: 0, newlyWritten: 0, alreadySynced: 0 };
    }

    const now = serverTimestamp();
    onProgress?.(10, `Checking synced ${subj.subjectName} questions in Firestore...`);

    const [existingMap, existingStatsSnap] = await Promise.all([
      readExistingQuestionIdsForSubject(subjectId),
      getDocs(query(collection(db, 'questionBankStats'), limit(500))).catch(() => null),
    ]);

    const existingStatsMap = new Map<string, Record<string, unknown>>();
    if (existingStatsSnap) {
      existingStatsSnap.forEach((d) => {
        existingStatsMap.set(d.id, d.data() as Record<string, unknown>);
      });
    }

    const toWrite = options?.forceOverwrite
      ? subjectQuestions
      : subjectQuestions.filter((q) => !existingMap.has(q.questionId));

    const alreadySynced = subjectQuestions.length - toWrite.length;
    const ops: SeedWriteOp[] = [];
    for (const q of toWrite) {
      ops.push(...buildQuestionAndSolutionOps(q, adminUid, now, existingMap.get(q.questionId)));
    }

    if (ops.length > 0) {
      await commitSeedOpsChunked(ops, 200, (done, total) => {
        const pct = 15 + Math.round((done / Math.max(1, total)) * 75);
        const writtenSoFar = Math.min(toWrite.length, Math.round((done / Math.max(1, total)) * toWrite.length));
        onProgress?.(
          pct,
          `Syncing ${subj.subjectName}: +${writtenSoFar}/${toWrite.length} new MCQs (${alreadySynced} already in cloud)...`
        );
      });
    }

    const syncedIds = new Set<string>(existingMap.keys());
    for (const q of toWrite) syncedIds.add(q.questionId);

    const statOps = buildSubjectAndChapterStatOps(
      subjectId,
      subjectQuestions,
      syncedIds,
      existingStatsMap,
      now
    );
    if (statOps.length > 0) {
      await commitSeedOpsChunked(statOps, 200);
    }

    onProgress?.(
      100,
      `${subj.subjectName} synced: ${subjectQuestions.length} verified MCQs available in Cloud Firestore.`
    );

    return {
      subjectId,
      totalInBank: subjectQuestions.length,
      newlyWritten: toWrite.length,
      alreadySynced,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `sync_subject_${subjectId}`);
  }
}

export async function runSeedDatabase(
  adminUid: string,
  onProgress?: (pct: number, message: string) => void,
  options?: { forceOverwrite?: boolean }
): Promise<{
  subjectsSeeded: number;
  chaptersSeeded: number;
  questionsSeeded: number;
  newlyWritten: number;
  alreadySynced: number;
}> {
  try {
    const now = serverTimestamp();
    onProgress?.(3, 'Reading existing Firestore curriculum & stats...');

    const [
      existingSessions,
      existingSubjects,
      existingChapters,
      existingFlashcards,
      allSubjectDocsSnap,
    ] = await Promise.all([
      readExistingCreatedAtMap('academicSessions'),
      readExistingCreatedAtMap('subjects'),
      readExistingCreatedAtMap('chapters'),
      readExistingCreatedAtMap('flashcards'),
      getDocs(query(collection(db, 'subjects'), limit(100))).catch(() => null),
    ]);

    // Clean up any stale legacy duplicate subject docs sharing a canonical CBSE subjectCode
    // (e.g., an older duplicate Mathematics 041 doc with a non-canonical subjectId).
    if (allSubjectDocsSnap) {
      const canonicalByCode = new Map(SEED_SUBJECTS.map((s) => [s.subjectCode, s.subjectId]));
      const cleanupBatch = writeBatch(db);
      let staleCount = 0;
      allSubjectDocsSnap.forEach((d) => {
        const data = d.data() as { subjectCode?: string; subjectId?: string };
        const canonicalId = data.subjectCode ? canonicalByCode.get(data.subjectCode) : undefined;
        if (canonicalId && d.id !== canonicalId) {
          cleanupBatch.delete(doc(db, 'subjects', d.id));
          cleanupBatch.delete(doc(db, 'questionBankStats', `stat_sub_${d.id}`));
          staleCount++;
        }
      });
      if (staleCount > 0) {
        await cleanupBatch.commit().catch(() => {
          // Non-fatal if stats doc didn't exist
        });
      }
    }

    // 1. Sync core academic curriculum metadata (subjects, units, chapters, topics, flashcards)
    const coreOps: SeedWriteOp[] = [];

    coreOps.push({
      ref: doc(db, 'academicSessions', DEFAULT_SESSION_ID),
      data: {
        sessionId: DEFAULT_SESSION_ID,
        displayName: '2026–27 (2027 Board Exams)',
        startDate: '2026-04-01',
        endDate: '2027-03-31',
        boardExamYear: 2027,
        curriculumVersion: 'CBSE-2026-27-Provisional',
        status: 'active',
        isDefault: true,
        createdAt: existingSessions.get(DEFAULT_SESSION_ID) ?? now,
        updatedAt: now,
      },
    });

    for (const s of SEED_SUBJECTS) {
      coreOps.push({
        ref: doc(db, 'subjects', s.subjectId),
        data: {
          ...s,
          academicSessionId: DEFAULT_SESSION_ID,
          isActive: true,
          createdAt: existingSubjects.get(s.subjectId) ?? now,
          updatedAt: now,
        },
      });
    }

    for (const u of SEED_UNITS) {
      coreOps.push({
        ref: doc(db, 'units', u.unitId),
        data: {
          ...u,
          academicSessionId: DEFAULT_SESSION_ID,
          isActive: true,
        },
      });
    }

    for (const tb of SEED_TEXTBOOKS) {
      coreOps.push({
        ref: doc(db, 'textbooks', tb.textbookId),
        data: {
          ...tb,
          academicSessionId: DEFAULT_SESSION_ID,
          isOfficial: true,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      });
    }

    for (const ach of SEED_ACHIEVEMENTS) {
      coreOps.push({
        ref: doc(db, 'achievements', ach.achievementId),
        data: ach as unknown as Record<string, unknown>,
      });
    }

    for (let idx = 0; idx < SEED_CHAPTERS.length; idx++) {
      const ch = SEED_CHAPTERS[idx];
      coreOps.push({
        ref: doc(db, 'chapters', ch.chapterId),
        data: {
          chapterId: ch.chapterId,
          subjectId: ch.subjectId,
          academicSessionId: DEFAULT_SESSION_ID,
          unitId: ch.unitId,
          textbookId: ch.textbookId,
          textbookTitle: ch.textbookTitle,
          chapterNumber: ch.chapterNumber,
          chapterName: ch.chapterName,
          description: ch.description,
          syllabusStatus: ch.syllabusStatus,
          totalTopics: ch.subtopics.length,
          displayOrder: ch.chapterNumber,
          estimatedStudyTime: ch.estimatedStudyTime,
          learningObjectives: ch.learningObjectives,
          subtopics: ch.subtopics,
          weightageMarks: ch.weightageMarks,
          targetQuestionQuota: ch.targetQuestionQuota,
          isActive: true,
          createdAt: existingChapters.get(ch.chapterId) ?? now,
          updatedAt: now,
        },
      });

      ch.subtopics.forEach((sub, tIdx) => {
        const topicId = `${ch.chapterId}_t${tIdx + 1}`;
        coreOps.push({
          ref: doc(db, 'topics', topicId),
          data: {
            topicId,
            subjectId: ch.subjectId,
            chapterId: ch.chapterId,
            academicSessionId: DEFAULT_SESSION_ID,
            topicName: sub,
            difficulty: tIdx === 0 ? 'foundation' : tIdx === ch.subtopics.length - 1 ? 'advanced' : 'standard',
            displayOrder: tIdx + 1,
            syllabusStatus: ch.syllabusStatus === 'pending_verification' ? 'pendingVerification' : 'included',
            isActive: true,
          },
        });
      });
    }

    for (const fc of SEED_FLASHCARDS) {
      coreOps.push({
        ref: doc(db, 'flashcards', fc.flashcardId),
        data: {
          ...fc,
          verificationStatus: 'verified',
          createdBy: adminUid,
          createdAt: existingFlashcards.get(fc.flashcardId) ?? now,
        },
      });
    }

    onProgress?.(8, `Syncing ${SEED_SUBJECTS.length} subjects and ${SEED_CHAPTERS.length} chapters...`);
    await commitSeedOpsChunked(coreOps, 200);

    // 2. Incrementally sync questions subject-by-subject (resumable & Spark-quota-safe)
    let totalNewlyWritten = 0;
    let totalAlreadySynced = 0;

    for (let sIdx = 0; sIdx < SEED_SUBJECTS.length; sIdx++) {
      const subj = SEED_SUBJECTS[sIdx];
      const basePct = 10 + Math.round((sIdx / SEED_SUBJECTS.length) * 85);
      const spanPct = Math.round(85 / SEED_SUBJECTS.length);

      const res = await syncSubjectBankToFirestore(
        adminUid,
        subj.subjectId,
        (subPct, msg) => {
          const overall = Math.min(96, basePct + Math.round((subPct / 100) * spanPct));
          onProgress?.(overall, `[${sIdx + 1}/${SEED_SUBJECTS.length}] ${msg}`);
        },
        options
      );
      totalNewlyWritten += res.newlyWritten;
      totalAlreadySynced += res.alreadySynced;
    }

    // 3. Mark global appConfig version ONLY after all 6 subjects complete syncing
    await commitSeedOpsChunked([
      {
        ref: doc(db, 'appConfig', 'global'),
        data: {
          appName: 'CBSE XII Prep',
          appVersion: SEED_BANK_VERSION,
          schemaVersion: 2,
          currentAcademicSessionId: DEFAULT_SESSION_ID,
          maintenanceMode: false,
          registrationEnabled: true,
          announcementBanner: `2026–27 CBSE Class XII Live MCQ & Board Exam Prep active — ${SEED_QUESTIONS.length.toLocaleString()} verified Book-Inside, Book-Back & HOTS questions equally distributed across all 6 subjects and 55 chapters.`,
          supportedLanguages: ['English', 'Tamil'],
          defaultQuizSettings: {
            defaultDurationMinutes: 25,
            defaultQuestionCount: 20,
            allowImmediateFeedback: true,
          },
          examSecurityDefaults: {
            maxViolationsBeforeAutoSubmit: 5,
            enforceFullscreenPrompt: true,
            disableCopyPaste: true,
            randomizeQuestionOrder: true,
            randomizeOptionOrder: true,
          },
          aiSettings: {
            enabled: true,
            defaultModel: 'gemini-4-hydrogen',
            requireManualApprovalForOfficial: true,
            maxBatchSize: 25,
          },
          updatedAt: now,
        },
      },
    ]);

    onProgress?.(
      100,
      `Cloud sync complete: ${SEED_QUESTIONS.length.toLocaleString()} verified MCQs ready (+${totalNewlyWritten.toLocaleString()} added, ${totalAlreadySynced.toLocaleString()} preserved).`
    );

    return {
      subjectsSeeded: SEED_SUBJECTS.length,
      chaptersSeeded: SEED_CHAPTERS.length,
      questionsSeeded: SEED_QUESTIONS.length,
      newlyWritten: totalNewlyWritten,
      alreadySynced: totalAlreadySynced,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_database');
  }
}
