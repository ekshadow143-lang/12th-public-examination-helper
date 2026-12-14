# CBSE Class 12 Smart Exam Preparation Platform (2026–27)

Production-ready CBSE Class XII examination preparation platform built for the **2026–27 academic session** (2027 CBSE Board Examinations) using React, TypeScript, Tailwind CSS, Express, Firebase (Authentication, Cloud Firestore, Cloud Storage, App Check), and server-side Gemini AI (`@google/genai`).

## Core Capabilities

- **Multi-Role Architecture**: Separate student preparation workspace and administrator management console (`ekshadow143@gmail.com` primary admin + `/admins/{uid}` RBAC collection).
- **2026–27 Academic Curriculum**: Supports multiple academic sessions, subjects, units, chapters, topics, syllabus versions, and deleted/included portion tracking. Six baseline Class 12 subjects (Tamil 106, English Core 301, Mathematics 041, Physics 042, Chemistry 043, Computer Science 083) are seeded as `pending_verification` until confirmed against official circulars.
- **Protected Question Bank & Isolated Answer Keys**: Question stems (`/questions/{questionId}`) are separated from official answers, step-by-step solutions, and marking schemes (`/questionSolutions/{questionId}`). Students can unlock solutions only after submitting an attempt or answering a question in Chapter Practice mode.
- **Seven Assessment Modes**: Quick Quiz, Chapter Practice (immediate explanation per question), Long Quiz, Full Board Mock, PYQ Practice, NCERT Drill, and AI Predicted Practice.
- **Timed Examination Engine**: Server-recorded `serverDeadline`, continuous subcollection autosave (`/quizAttempts/{attemptId}/answers/{questionId}`), refresh recovery, question palette, bookmarking, issue reporting, and browser integrity monitoring.
- **AI Assistance via Secure Backend**: Server-side `@google/genai` routes (`/api/ai/*`) verified with Firebase ID Tokens for question generation (with stem-hash deduplication), flashcards, subjective answer rubric feedback (`ai_estimated`), weak-area diagnostics, and multimodal PDF question extraction.
- **Revision & Study Planning**: Mistake Notebook with spaced-review statuses, Saved Question Bookmarks, Spaced-Repetition Flashcards, and a realistic rolling Study Planner.

- **Dark-Purple Design System & Diagnostics**: Built with a unified high-contrast dark-purple UI (`#090711` canvas, `#151020` cards, `#8B5CF6` primary purple) including a distraction-free exam mode and a protected **Admin System Health** page (`/api/admin/system-health`).

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure `GEMINI_API_KEY`, optional `EXAM_SESSION_SECRET`, and (for non-AI-Studio local runs) `VITE_FIREBASE_*` and `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. Review `FIREBASE_SETUP.md` and `VERCEL_DEPLOYMENT.md` for Firebase Console toggles (Email/Password Auth provider, Cloud Storage bucket, Authorized Domains, Rules & Indexes).
4. Start the full-stack dev server (Express + Vite on port 3000):
   ```bash
   npm run dev
   ```
5. Run automated checks:
   ```bash
   npm run lint
   npm run test:rules
   npx tsx firestore.rules.test.ts
   npx tsx tests/platform.test.ts
   ```

## Documentation Index

- `VERCEL_DEPLOYMENT.md` — Complete 18-step AI Studio -> GitHub -> Firebase -> Vercel deployment guide
- `DATABASE_SCHEMA.md` — Complete Firestore collections, fields, IDs, and relationships
- `FIRESTORE_SECURITY_RULES.md` — Hardened Eight Pillars Firestore security model
- `STORAGE_SECURITY_RULES.md` — Cloud Storage upload size, MIME, and role policies
- `FIREBASE_SETUP.md` — Provisioning status, `firebase.json`, and Firebase Console configuration steps
- `DEPLOYMENT.md` — Architecture compatibility summary (Vercel Serverless + Local Express)
- `AI_CONFIGURATION.md` — Server-side Gemini model configuration and safety boundaries
- `QUESTION_IMPORT_GUIDE.md` — Admin CSV, JSON, and PDF extraction workflow
- `ADMIN_GUIDE.md` — Managing sessions, syllabi, approvals, users, and System Health diagnostics
- `TESTING.md` — Automated test suites and manual verification checklist
