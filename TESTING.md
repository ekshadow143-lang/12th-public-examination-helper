# Testing & Verification Guide

## Automated Test Suites

1. **Firestore Security Rules Static Linter (`@firebase/eslint-plugin-security-rules`)**:
   ```bash
   npm run test:rules
   ```
   Verifies syntax, rule hygiene, and `@firebase/eslint-plugin-security-rules` checks on `/firestore.rules`.

2. **Dirty Dozen & Blueprint Security Verification (`firestore.rules.test.ts`)**:
   ```bash
   npx tsx firestore.rules.test.ts
   ```
   Verifies all 12 adversarial payloads from `security_spec.md` (privilege escalation, pre-submission answer key scraping, fake unlocks, post-deadline tampering, terminal attempt locking, PII isolation, shadow fields, email verification, ID bounds, server timestamps) and entity completeness in `firebase-blueprint.json`.

3. **Platform Unit, Theme & Vercel Config Tests (`tests/platform.test.ts`)**:
   ```bash
   npx tsx tests/platform.test.ts
   ```
   Tests ID sanitization/validation helpers, provisional 2026–27 seed integrity (zero fabricated PYQs), objective/negative-marking scoring logic, canonical dark-purple CSS palette tokens, absence of `bg-white`/`bg-slate-` regressions, client/server Admin SDK separation, and Vercel/Firebase config completeness.

4. **TypeScript & Production Build Verification**:
   ```bash
   npm run lint
   npm run build
   ```

## Manual End-to-End Verification Checklist

- **Dark-Purple Visual Consistency**: Confirm all routes (Landing, Auth, Onboarding, Dashboard, Subjects, Quiz Generator, Exam Interface, Results, Analytics, Revision Center, Study Planner, Admin Console) use the dark-purple palette (`#090711` / `#151020` / `#8B5CF6`) with zero light-mode toggles or white panels.
- **Authentication**: Verify Google Sign-In, Email/Password sign-up (requires Email/Password enabled in Firebase Console), email verification gate, and onboarding persistence.
- **Exam Engine**: Start a Quick Quiz or Chapter Practice, refresh the browser mid-quiz to confirm timer and answer recovery, verify `questionSolutions` stays blocked until submission, and inspect ResultsView + Mistake Notebook auto-logging.
- **Admin Console & System Health**: Verify subject/chapter status editing, question creation, CSV/JSON/PDF staging, JSON backup export, and the **System Health** diagnostics tab (`GET /api/admin/system-health` returns `401` unauthenticated, `403` for students, and live connected statuses for admins).
