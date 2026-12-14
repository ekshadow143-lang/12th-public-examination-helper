import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
  WifiOff,
} from 'lucide-react';
import heroDeskImg from '../assets/images/hero_study_desk_1797181333051.jpg';
import scienceLabImg from '../assets/images/visual_science_lab_1797181335360.jpg';
import examFocusImg from '../assets/images/visual_exam_focus_1797181333476.jpg';

interface LandingPageProps {
  onOpenAuth: (initialMode?: 'login' | 'signup') => void;
  onEnterOfflineMode?: () => void;
}

const PROVISIONAL_SUBJECTS = [
  {
    code: '106',
    name: 'Tamil',
    type: 'Language',
    marks: '80 Theory + 20 Internal',
    duration: '180 min',
    books: 'செய்யுள், உரைநடை, துணைப்பாடம் & இலக்கணம்',
  },
  {
    code: '301',
    name: 'English Core',
    type: 'Language',
    marks: '80 Theory + 20 Internal',
    duration: '180 min',
    books: 'Flamingo & Vistas (NCERT)',
  },
  {
    code: '041',
    name: 'Mathematics',
    type: 'Core STEM',
    marks: '80 Theory + 20 Internal',
    duration: '180 min',
    books: 'NCERT Part I & Part II',
  },
  {
    code: '042',
    name: 'Physics',
    type: 'Core STEM',
    marks: '70 Theory + 30 Practical',
    duration: '180 min',
    books: 'NCERT Part I & Part II',
  },
  {
    code: '043',
    name: 'Chemistry',
    type: 'Core STEM',
    marks: '70 Theory + 30 Practical',
    duration: '180 min',
    books: 'NCERT Part I & Part II',
  },
  {
    code: '083',
    name: 'Computer Science',
    type: 'Core STEM',
    marks: '70 Theory + 30 Practical',
    duration: '180 min',
    books: 'NCERT Python, SQL & Networks',
  },
];

const QUIZ_MODES_HIGHLIGHT = [
  {
    title: 'Chapter & Topic Drills',
    desc: 'Targeted practice by unit, NCERT chapter, textbook category, or specific concept with immediate step-by-step explanations.',
  },
  {
    title: 'Full Board Simulation',
    desc: '3-hour timed examination interface with server-signed deadlines, refresh recovery, question palette, and marking for review.',
  },
  {
    title: 'PYQ, NCERT & Sample Papers',
    desc: 'Strictly provenance-labeled archives separating verified NCERT/board content from AI-generated practice items.',
  },
  {
    title: 'Mistake Notebook & Flashcards',
    desc: 'Automatic wrong-answer logging, spaced-repetition active recall decks, and adaptive revision planners.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth, onEnterOfflineMode }) => {
  return (
    <div className="min-h-screen bg-[#090711] text-[#F5F3FF] selection:bg-[#8B5CF6]/30 selection:text-[#F5F3FF]">
      {/* Fixed 3-Zone Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#2A1F42]/80 bg-[#090711]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1D1630] border border-[#8B5CF6]/40 flex items-center justify-center text-[#C4B5FD]">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-semibold text-sm tracking-tight text-[#F5F3FF]">
                CBSE XII Prep
              </div>
              <div className="text-[11px] text-[#A79BBF] tabular-nums">
                Session 2026–27
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm text-[#A79BBF]">
            <a href="#subjects" className="hover:text-[#F5F3FF] transition-colors">
              Subjects
            </a>
            <a href="#exam-engine" className="hover:text-[#F5F3FF] transition-colors">
              Exam Engine
            </a>
            <a href="#integrity" className="hover:text-[#F5F3FF] transition-colors">
              Security & Integrity
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="text-sm font-medium text-[#C4B5FD] hover:text-[#F5F3FF] px-3 py-2 transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="btn-primary rounded-lg px-4 py-2 text-sm font-medium inline-flex items-center gap-1.5"
            >
              Start Practicing
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#2A1F42]/70">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.18),transparent_55%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C4B5FD]">
              CBSE Class XII • 2026–27 Academic Session • 2027 Boards
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.08] text-[#F5F3FF]">
              Focused board exam preparation built for serious Class XII students.
            </h1>
            <p className="text-base sm:text-lg text-[#A79BBF] leading-relaxed max-w-xl">
              Master NCERT textbooks, timed board mock exams, KaTeX mathematical derivations,
              active-recall flashcards, and chapter-level weakness analytics inside one distraction-free workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="btn-primary rounded-xl px-6 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                Create Student Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="btn-secondary rounded-xl px-5 py-3.5 text-sm font-semibold"
              >
                Sign In
              </button>
              {onEnterOfflineMode && (
                <button
                  type="button"
                  onClick={onEnterOfflineMode}
                  className="rounded-xl px-5 py-3.5 text-sm font-semibold border border-[#8B5CF6]/45 bg-[#1D1630] text-[#E9D5FF] hover:border-[#8B5CF6] transition-colors inline-flex items-center gap-2"
                >
                  <WifiOff className="w-4 h-4 text-[#C4B5FD]" />
                  Offline Mode (7,108 MCQs)
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#2A1F42]/80 max-w-lg">
              <div>
                <div className="font-display text-2xl font-bold text-[#F5F3FF] tabular-nums">6</div>
                <div className="text-xs text-[#A79BBF] mt-0.5">Configurable Subjects</div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#F5F3FF] tabular-nums">15</div>
                <div className="text-xs text-[#A79BBF] mt-0.5">CBSE Question Formats</div>
              </div>
              <div>
                <div className="font-display text-2xl font-bold text-[#F5F3FF] tabular-nums">12+</div>
                <div className="text-xs text-[#A79BBF] mt-0.5">Timed & Revision Modes</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-[#2A1F42] bg-[#151020] violet-glow">
              <img
                src={heroDeskImg}
                alt="Student preparing for CBSE Class 12 board exams in a dark-violet study workspace"
                className="w-full h-[320px] sm:h-[400px] object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090711] via-[#090711]/25 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-[#C4B5FD]">
                    Server-Timed Mock Engine
                  </div>
                  <div className="text-base font-semibold text-[#F5F3FF] mt-1">
                    Autosaved responses, KaTeX notation & protected answer keys
                  </div>
                </div>
                <div className="text-xs font-mono text-[#A79BBF] tabular-nums shrink-0">
                  CBSE 2027 READY
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Provisional 2026-27 Subject Matrix */}
      <section id="subjects" className="py-20 bg-[#0F0B19] border-b border-[#2A1F42]/70">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-12 gap-10 items-start mb-12">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C4B5FD]">
                Database-Driven Curriculum
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F3FF]">
                Provisional Class XII Subjects for 2026–27
              </h2>
              <p className="text-sm sm:text-base text-[#A79BBF] max-w-2xl leading-relaxed">
                Every subject, prescribed textbook, unit, chapter, subtopic, and syllabus portion
                lives in Firestore and can be updated anytime from the protected Admin Console.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-[#2A1F42] bg-[#151020]">
                <img
                  src={scienceLabImg}
                  alt="CBSE Physics, Chemistry, Mathematics, and Computer Science study modules"
                  className="w-full h-44 object-cover"
                />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {PROVISIONAL_SUBJECTS.map((subj) => (
              <div
                key={subj.code}
                className="rounded-xl border border-[#2A1F42] bg-[#151020] p-6 hover:border-[#8B5CF6]/50 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs text-[#C4B5FD] tabular-nums">
                      CODE {subj.code}
                    </span>
                    <span className="text-xs text-[#A79BBF]">{subj.type}</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F3FF]">
                    {subj.name}
                  </h3>
                  <p className="text-sm text-[#A79BBF] mt-2 leading-relaxed">{subj.books}</p>
                </div>
                <div className="mt-5 pt-4 border-t border-[#2A1F42]/80 flex items-center justify-between text-xs text-[#A79BBF] tabular-nums">
                  <span>{subj.marks}</span>
                  <span>{subj.duration}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Exam Engine & Modes */}
      <section id="exam-engine" className="py-20 bg-[#090711] border-b border-[#2A1F42]/70">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl overflow-hidden border border-[#2A1F42] bg-[#151020]">
              <img
                src={examFocusImg}
                alt="Distraction-free CBSE Class 12 timed mock exam interface"
                className="w-full h-72 object-cover"
              />
            </div>
            <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5 space-y-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F5F3FF]">
                <Clock className="w-4 h-4 text-[#8B5CF6]" />
                Refresh-Safe Attempt Continuity
              </div>
              <p className="text-xs text-[#A79BBF] leading-relaxed">
                Every selected option and subjective draft autosaves directly to Firestore. Refreshing
                or losing connectivity never resets your active exam timer or submitted responses.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C4B5FD]">
                Practice & Examination Suite
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F3FF]">
                Built for daily chapter drills and full 3-hour board simulations.
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              {QUIZ_MODES_HIGHLIGHT.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-[#2A1F42] bg-[#151020] p-5 space-y-2"
                >
                  <h3 className="font-display text-base font-semibold text-[#F5F3FF]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#A79BBF] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Academic Integrity & Security */}
      <section id="integrity" className="py-20 bg-[#0F0B19]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-12 space-y-3">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C4B5FD]">
              Academic Honesty & Firebase Security
            </p>
            <h2 className="font-display text-3xl font-bold text-[#F5F3FF]">
              Transparent provenance and server-protected answer keys.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-6 space-y-3">
              <Lock className="w-5 h-5 text-[#8B5CF6]" />
              <h3 className="font-display text-base font-semibold text-[#F5F3FF]">
                Isolated Solution Collection
              </h3>
              <p className="text-sm text-[#A79BBF] leading-relaxed">
                Correct answers and marking schemes are stored in a protected collection and unlocked
                only after answering in practice mode or completing an examination attempt.
              </p>
            </div>
            <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-6 space-y-3">
              <Sparkles className="w-5 h-5 text-[#8B5CF6]" />
              <h3 className="font-display text-base font-semibold text-[#F5F3FF]">
                Zero Fabricated PYQs
              </h3>
              <p className="text-sm text-[#A79BBF] leading-relaxed">
                AI-generated practice sets and subjective evaluations are always explicitly tagged as
                AI-assisted. Official past-year papers are never invented or mislabeled.
              </p>
            </div>
            <div className="rounded-xl border border-[#2A1F42] bg-[#151020] p-6 space-y-3">
              <ShieldCheck className="w-5 h-5 text-[#8B5CF6]" />
              <h3 className="font-display text-base font-semibold text-[#F5F3FF]">
                Verified Role-Based Access
              </h3>
              <p className="text-sm text-[#A79BBF] leading-relaxed">
                Strict Firestore & Storage security rules paired with server-side Bearer ID token
                verification protect curriculum management, bulk generation, and student progress.
              </p>
            </div>
          </div>

          <div className="mt-12 rounded-2xl border border-[#8B5CF6]/35 bg-[#151020] p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold text-[#F5F3FF]">
                Ready for the 2027 CBSE Class XII Boards?
              </h3>
              <p className="text-sm text-[#A79BBF]">
                Sign in with Google or email to personalize your subject combination and study target.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {onEnterOfflineMode && (
                <button
                  type="button"
                  onClick={onEnterOfflineMode}
                  className="btn-secondary rounded-xl px-5 py-3.5 text-sm font-semibold inline-flex items-center gap-2 text-[#C4B5FD]"
                >
                  <WifiOff className="w-4 h-4" />
                  Launch Offline Mode
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="btn-primary rounded-xl px-6 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                Open Student Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#2A1F42]/80 bg-[#090711] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A79BBF]">
          <div className="flex items-center gap-2 text-[#F5F3FF] font-medium">
            <BookOpen className="w-4 h-4 text-[#8B5CF6]" />
            CBSE Class XII Smart Exam Preparation Platform
          </div>
          <div className="flex items-center gap-5">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
              2026–27 Academic Session
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#C4B5FD]" />
              NCERT Aligned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#8B5CF6]" />
              2027 Boards
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
