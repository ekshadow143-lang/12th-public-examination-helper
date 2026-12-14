# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: No path outside explicitly matched collections can be read or written.
2. **Trusted RBAC**: Administrator privileges are derived solely from `/admins/{uid}` or verified primary admin email (`ekshadow143@gmail.com` with `email_verified == true`). Users can never set `role: 'administrator'` on their own `/users/{uid}` document or write to `/admins/{uid}`.
3. **Answer-Key Isolation**: `/questions/{questionId}` contains zero answer keys or explanations. Official answers live in `/questionSolutions/{questionId}`, which is readable only by administrators OR by a student who holds `/users/{uid}/unlockedQuestions/{questionId}`.
4. **Attempt-Backed Solution Unlocks**: A student can create `/users/{uid}/unlockedQuestions/{questionId}` only if `/quizAttempts/{attemptId}` exists for `request.auth.uid`, contains `questionId` in `questionIds`, AND either `submissionStatus in ['submitted', 'auto_submitted']` OR (`quizType == 'chapter_practice'` && `questionId in answeredQuestionIds`).
5. **Server-Authoritative Exam Deadlines & Terminal Locking**: On `/quizAttempts/{attemptId}`, `startTime == request.time`, `serverDeadline > request.time` on create, answer saves are rejected once `request.time > existing().serverDeadline` or once `submissionStatus != 'in_progress'`, and `submitted`/`auto_submitted` attempts cannot revert to `in_progress`.
6. **PII Isolation**: `/users/{uid}`, `/studentProfiles/{uid}`, `/quizAttempts`, `/quizResults`, `/bookmarks`, `/mistakeNotebook`, `/studyPlans`, `/studyTasks`, `/notifications` enforce strict owner-only or admin reads (`resource.data.userId == request.auth.uid || isAdmin()`).
7. **Academic Integrity**: Curriculum collections (`appConfig`, `academicSessions`, `subjects`, `units`, `chapters`, `topics`, `syllabusVersions`, `syllabusPortions`, `papers`, `paperSections`, `questionSources`, `questionCollections`, `resources`, `quizTemplates`, `achievements`) can only be mutated by verified administrators.
8. **Temporal & ID Integrity**: Every ID path variable passes `isValidId()`, every string has explicit `.size()` limits, and `createdAt`/`updatedAt` match `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation (users)**: Student sends `{ role: "administrator" }` on `/users/{uid}` create or update -> **REJECTED** (`role == 'student'` enforced for non-admins).
2. **Admin Collection Injection**: Student writes `{ userId: uid, email: "x@y.com" }` to `/admins/{uid}` -> **REJECTED** (`isAdmin()` required).
3. **Pre-Submission Answer Key Scrape**: Student calls `get` or `list` on `/questionSolutions/q1` during an active exam -> **REJECTED** (`list` denied for non-admins; `get` requires `/users/{uid}/unlockedQuestions/q1`).
4. **Fake Unlock Without Submission**: Student writes `/users/{uid}/unlockedQuestions/q1` pointing to an `in_progress` mock exam attempt -> **REJECTED** (rule checks `submissionStatus in ['submitted', 'auto_submitted']` on the parent attempt).
5. **Post-Deadline Answer Tampering**: Student writes `/quizAttempts/{id}/answers/q1` after `serverDeadline` has passed -> **REJECTED** (`request.time <= attempt.serverDeadline` fails).
6. **Terminal State Reopening**: Student updates `/quizAttempts/{id}` from `submitted` back to `in_progress` -> **REJECTED** (terminal state lock on `submitted`/`auto_submitted`).
7. **Cross-Student PII Read**: Student A queries `/quizResults` or reads `/users/{studentB}` -> **REJECTED** (`userId == request.auth.uid` enforced on `get` and `list`).
8. **Academic Content Tampering**: Student attempts to create or edit `/subjects/math_041` or `/questions/q1` -> **REJECTED** (`isAdmin()` required for curriculum; non-admin question writes blocked).
9. **Ghost / Shadow Field Injection**: Authenticated user sends `{ ..., isVerified: true, shadowAdmin: 1 }` on `/questionReports/{id}` -> **REJECTED** (`keys().hasOnly(...)` rejects unknown keys).
10. **Unverified Email Spoofing**: Token has `email: "ekshadow143@gmail.com"` with `email_verified: false` -> **REJECTED** (`email_verified == true` enforced).
11. **Oversized ID / Resource Poisoning**: Client writes document with 500-char ID or 50KB questionText -> **REJECTED** (`isValidId()` <= 128 chars and `.size()` bounds).
12. **Client-Forged Timestamp**: Client creates `/bookmarks/{id}` with `createdAt` backdated by 30 days -> **REJECTED** (`incoming().createdAt == request.time` enforced).
