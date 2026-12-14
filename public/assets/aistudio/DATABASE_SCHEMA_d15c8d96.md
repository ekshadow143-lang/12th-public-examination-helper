# Firestore Database Schema (`firebase-blueprint.json`)

The database schema is designed for forward compatibility across multiple academic years, subjects, and CBSE exam formats without structural rewrites. All schema entities are formally declared in `/firebase-blueprint.json` and mirrored in `/src/types/database.ts`.

## A. Global Academic & Syllabus Collections

| Collection | Document ID | Key Fields & Purpose |
|---|---|---|
| `appConfig` | `global` | `appName`, `appVersion`, `schemaVersion`, `currentAcademicSessionId`, `maintenanceMode`, `announcementBanner`, `examSecurityDefaults`, `aiSettings` |
| `academicSessions` | `{sessionId}` (e.g. `2026_27`) | `sessionId`, `displayName`, `boardExamYear`, `curriculumVersion`, `status` (`active\|archived\|upcoming`), `isDefault` |
| `subjects` | `{subjectId}` (e.g. `sub_physics_042`) | `subjectCode`, `subjectName`, `subjectType`, `academicSessionId`, `syllabusStatus`, `totalMarks`, `theoryMarks`, `practicalMarks`, `examinationDuration`, `isActive` |
| `units` | `{unitId}` | `unitId`, `subjectId`, `academicSessionId`, `unitName`, `marksWeightage`, `displayOrder`, `isActive` |
| `chapters` | `{chapterId}` | `chapterId`, `subjectId`, `academicSessionId`, `unitId`, `chapterNumber`, `chapterName`, `syllabusStatus` (`included\|deleted\|partial\|pending_verification`), `estimatedStudyTime`, `learningObjectives` |
| `topics` | `{topicId}` | `topicId`, `subjectId`, `chapterId`, `topicName`, `difficulty`, `syllabusStatus`, `displayOrder`, `isActive` |
| `syllabusVersions` | `{versionId}` | `versionId`, `academicSessionId`, `subjectId`, `versionName`, `officialSource`, `sourceUrl`, `verifiedStatus`, `uploadedBy` |
| `syllabusPortions` | `{portionId}` | `portionId`, `syllabusVersionId`, `subjectId`, `chapterId`, `topicId`, `status`, `officialReference`, `notes` |

## B. Question Bank, Solutions & Papers

| Collection | Document ID | Key Fields & Purpose |
|---|---|---|
| `questions` | `{questionId}` | Public question stems & metadata ONLY (no answers): `questionType` (15 CBSE types), `subjectId`, `academicSessionId`, `chapterId`, `questionText`, `codeSnippet`, `answerOptions`, `sourceType`, `sourceYear`, `difficulty`, `marks`, `verificationStatus`, `publicationStatus`, `aiGenerated` |
| `questionSolutions` | `{questionId}` | Protected answer keys & explanations (isolated from students during active exams): `correctAnswer`, `acceptedAnswers`, `explanation`, `solutionSteps`, `markingScheme`, `keyPoints` |
| `questionSources` | `{sourceId}` | `sourceType`, `sourceName`, `sourceYear`, `officialStatus`, `verificationStatus` |
| `questionCollections` | `{collectionId}` | Curated question packs (`important`, `chapter_wise`, `revision`, `competency`, `predicted`) |
| `questionReports` | `{reportId}` | Student/admin quality reports (`incorrect_answer`, `incorrect_explanation`, `duplicate`, `wrong_syllabus`, etc.) |
| `resources` | `{resourceId}` | Uploaded NCERT references, syllabus circulars, marking scheme PDFs (`storagePath`, `sourceUrl`) |
| `papers` | `{paperId}` | Full CBSE PYQ / Sample / Mock papers with `sections`, `totalMarks`, `duration`, `questionIds`, `isPublished` |
| `paperSections` | `{sectionId}` | Reusable section definitions linked to `paperId` |

## C. User, RBAC & Student Progress Collections

| Collection | Document ID | Key Fields & Purpose |
|---|---|---|
| `admins` | `{userId}` | Trusted RBAC administrator registry (`userId`, `email`, `grantedBy`, `createdAt`) |
| `users` | `{userId}` | Account profile & preferences: `displayName`, `email`, `role` (`student\|administrator`), `selectedAcademicSession`, `selectedSubjectIds`, `dailyStudyGoal`, `examDate` |
| `users/{userId}/unlockedQuestions` | `{questionId}` | Proof of attempt submission/answer unlocking `questionSolutions/{questionId}` (`questionId`, `attemptId`, `unlockedAt`) |
| `studentProfiles` | `{userId}` | Onboarding completion, target percentage, exam date, study preferences, `streakDays` |
| `studentSubjectProgress` | `{uid}_{subjectId}` | Aggregated per-subject attempts, accuracy, quizzes completed, weak topics |
| `chapterProgress` | `{uid}_{chapterId}` | Mastery score, questions attempted, accuracy, status (`not_started\|in_progress\|needs_revision\|mastered`) |
| `bookmarks` | `{uid}_{questionId}` | Saved difficult questions with optional personal notes |
| `mistakeNotebook` | `{mistakeId}` | Logged mistakes with `mistakeCategory`, `revisionStatus` (`pending\|reviewed\|resolved`), `nextRevisionDate` |
| `flashcards` | `{flashcardId}` | Concept/formula flashcards (`curated`, `ncert`, `ai_generated`) |
| `studentFlashcardProgress` | `{uid}_{flashcardId}` | Spaced-repetition `confidenceLevel`, `nextReviewDate`, `repetitionCount` |

## D. Quiz & Examination Engine

| Collection | Document ID | Key Fields & Purpose |
|---|---|---|
| `quizTemplates` | `{templateId}` | Reusable exam presets |
| `quizzes` | `{quizId}` | Quiz specification (`quizType`, `subjectId`, `questionIds`, optional `customQuestions` for ad-hoc AI practice, `duration`, `totalMarks`, `markingConfiguration`) |
| `quizAttempts` | `{attemptId}` | Active or locked attempt: `startTime`, `serverDeadline`, `answeredQuestionIds`, `questionStatus`, `markedForReview`, `submissionStatus` (`in_progress\|submitted\|auto_submitted`), `score`, `accuracy`, `suspiciousActivitySummary` |
| `quizAttempts/{attemptId}/answers` | `{questionId}` | Scalable per-question autosaved response (`selectedAnswer`, `markedForReview`, `updatedAt`) |
| `quizResults` | `{resultId}` | Completed score breakdown, chapter-wise accuracy, and suggestions |
| `examinationSessions` | `{examinationId}` | Proctoring state (`violationCount`, `examinationStatus`, `serverDeadline`) |
| `examinationActivity` | `{activityId}` | Audit trail of `tab_switch`, `focus_loss`, `fullscreen_exit`, `copy_attempt`, `paste_attempt` |
| `answerEvaluations` | `{evaluationId}` | Subjective rubric scoring (`awardedMarks`, `feedback`, `missingPoints`, `evaluationStatus: 'ai_estimated' | 'admin_verified'`) |

## E. Study Planning, Engagement & Administration

| Collection | Document ID | Key Fields & Purpose |
|---|---|---|
| `studyPlans` | `{planId}` | Personalized board exam study plan (`examinationDate`, `dailyStudyTarget`, `selectedSubjects`, `status`) |
| `studyTasks` | `{taskId}` | Daily study blocks (`taskType`, `scheduledDate`, `estimatedDuration`, `completionStatus`) |
| `studySessions` | `{sessionId}` | Study session duration records |
| `achievements` | `{achievementId}` | Milestone definitions |
| `studentAchievements` | `{recordId}` | Unlocked student achievement records |
| `notifications` | `{notificationId}` | Revision reminders & exam alerts |
| `adminLogs` | `{logId}` | Immutable administrative audit log (create-only for admins) |
| `imports` | `{importId}` | PDF/CSV/JSON import tracking (`status`, `extractedCount`, `flaggedCount`) |
| `aiGenerationJobs` | `{jobId}` | AI generation tracking & validation status |
| `systemReports` | `{reportId}` | System health / validation reports |

## Composite Indexes (`firestore.indexes.json`)
Composite indexes are configured for:
- `subjects` (`academicSessionId`, `isActive`, `displayOrder`)
- `chapters` (`subjectId`, `academicSessionId`, `displayOrder`)
- `topics` (`chapterId`, `displayOrder`)
- `questions` (subject/chapter/source + `publicationStatus` + `createdAt`)
- `papers` (`subjectId`, `isPublished`, `examinationYear`)
- `quizAttempts`, `quizResults`, `bookmarks`, `mistakeNotebook`, `studyTasks`, and `notifications` scoped by `userId`.
