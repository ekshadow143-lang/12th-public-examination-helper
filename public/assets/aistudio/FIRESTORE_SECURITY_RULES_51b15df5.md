# Firestore Security Rules Architecture

The production ruleset in `/firestore.rules` is deployed to Firestore database `ai-studio-6c96e258-0bb0-454c-94c6-eb9b6b7c859e` and passes `@firebase/eslint-plugin-security-rules` (`npm run test:rules`) with zero warnings.

## Eight Pillars Enforcement

1. **Default-Deny Safety Net**: `match /{document=**} { allow read, write: if false; }` locks every unmatched path.
2. **Verified Authentication Gate**: Sensitive user and exam operations check `isVerifiedUser()`, requiring `request.auth != null && request.auth.token.email_verified == true`.
3. **Trusted Role-Based Access Control (RBAC)**:
   - `isAdmin()` validates either the primary verified admin email (`ekshadow143@gmail.com`) or existence of `/admins/{request.auth.uid}`.
   - Students can never write `role: 'administrator'` on `/users/{uid}` or mutate `/admins/{uid}`.
4. **Answer-Key Isolation (`/questionSolutions`)**:
   - Students cannot list `/questionSolutions`.
   - Students can `get` `/questionSolutions/{questionId}` ONLY if `/users/{uid}/unlockedQuestions/{questionId}` exists.
   - Creating an unlock doc requires an existing `/quizAttempts/{attemptId}` owned by `uid` containing `questionId` where either `submissionStatus in ['submitted', 'auto_submitted']` OR (`quizType == 'chapter_practice'` and `questionId in answeredQuestionIds`).
5. **Server-Authoritative Deadlines & Terminal Locking**:
   - On `/quizAttempts/{attemptId}` create, `startTime == request.time`, `serverDeadline > request.time`, and `submissionStatus == 'in_progress'`.
   - Autosaves (`quizAttempts` and `answers` subcollection) are rejected once `request.time > serverDeadline` or `submissionStatus != 'in_progress'`.
   - Once submitted (`submitted` or `auto_submitted`), an attempt cannot be reopened.
6. **Strict Schema & Shadow-Field Guards**:
   - Every core collection enforces `keys().hasAll(...)` and `keys().hasOnly(...)` along with string length bounds, numeric ranges, enum allowlists, and `isValidId()` path validation (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).
7. **Server Timestamp Integrity**:
   - `createdAt`, `updatedAt`, `completedAt`, and `unlockedAt` must equal `request.time`.
8. **Immutable Audit Logs**:
   - `/adminLogs/{logId}` allows `create` by admins only and blocks `update` and `delete` (`if false`).

## Verification

Run:
```bash
npm run test:rules
npx tsx firestore.rules.test.ts
```
