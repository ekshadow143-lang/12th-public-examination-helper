# AI Configuration (`server/gemini.ts`)

All Gemini AI features execute exclusively on the Express backend (`/server.ts` + `/server/gemini.ts`) using the official `@google/genai` TypeScript SDK. The `GEMINI_API_KEY` is never bundled into frontend code or exposed to browsers.

## Model & Security Configuration

- **Model**: `gemini-4-hydrogen`
- **Reasoning**: `thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }` with strict structured JSON schemas (`responseMimeType: 'application/json'`, `responseSchema`) for reliable parsing.
- **Authentication & Rate Limiting**:
  - Every `/api/ai/*` and `/api/import/parse-document` endpoint requires a valid Firebase ID Token (`Authorization: Bearer <token>`), verified via `firebase-admin/auth` (`verifyIdToken`).
  - Per-user sliding-window rate limits protect quota (`12 req/min` for generation, `20 req/min` for evaluation, `10 req/min` for diagnostics/imports).

## Implemented AI Capabilities

1. **Practice & Predicted Question Generation (`/api/ai/generate-questions`)**:
   - Generates CBSE Class 12 questions aligned with NCERT concepts and official question formats.
   - Deduplicates against existing question stems via SHA-256 normalized stem hashing.
   - Enforces academic honesty: AI-generated questions are tagged `ai_generated` or `predicted_board` and never masquerade as official CBSE PYQs. Admin-generated questions enter `pending_review` before publication.
2. **Spaced-Repetition Flashcard Generation (`/api/ai/generate-flashcards`)**:
   - Produces concise prompt/answer/explanation flashcards for active recall.
3. **Subjective Answer Evaluation (`/api/ai/evaluate-answer`)**:
   - Compares student responses against official answers, marking schemes, and key value points using step marking.
   - Saved in `/answerEvaluations` strictly labeled `evaluationStatus: 'ai_estimated'`.
4. **Weak-Topic Diagnostics (`/api/ai/weakness-analysis`)**:
   - Summarizes chapter accuracy and mistake patterns into prioritized revision steps.
5. **Multimodal PDF Extraction (`/api/import/parse-document`)**:
   - Parses uploaded PDF question papers via inline PDF bytes (`application/pdf`), preserving `sourcePage`, question numbers, marks, and flagging missing answer keys or ambiguous diagrams with `needsManualReview: true`.
