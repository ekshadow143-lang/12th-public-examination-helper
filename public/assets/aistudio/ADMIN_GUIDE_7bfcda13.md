# Administrator Guide

## Accessing the Admin Console

1. Sign in with an account holding administrator privileges (`ekshadow143@gmail.com` or a user added to `/admins/{uid}`).
2. Ensure your email address is verified.
3. Click **Admin Console** in the left navigation sidebar.

## Administrative Workflows

- **Curriculum & Syllabus**:
  - Add new academic sessions (`2027-28`, etc.) without affecting historical `2026_27` records.
  - Add subjects, mark provisional subject syllabi as `Verified`, activate/deactivate subjects, add chapters, and mark chapter status (`Included`, `Deleted`, `Partial`, `Pending Verification`).
- **Question Bank & Review**:
  - Create verified questions manually (stems go to `/questions`, answer keys/marking schemes go to isolated `/questionSolutions`).
  - Draft 5 AI questions into `pending_review` and explicitly **Approve & Publish** or **Reject** items.
- **PDF / CSV / JSON Import**:
  - Parse official question papers and spreadsheets, review flagged extractions, and publish verified items.
- **Users & Roles**:
  - Grant or revoke administrator access (updates `/users/{uid}.role` and `/admins/{uid}` together and writes an immutable entry to `/adminLogs`).
- **Reports & Audit Logs**:
  - Inspect student-submitted question error reports, run the data validation report, export a full JSON database backup, or re-sync baseline seed records.
- **Platform & Exam Rules**:
  - Update the global announcement banner, configure max integrity violations before auto-submission, or toggle platform maintenance mode.
- **System Health (Admin-Only Diagnostics)**:
  - Open the **System Health** tab inside **Admin Console** to run live connectivity checks for Firebase Auth, Cloud Firestore (Client & Admin SDK), Cloud Storage (Client & Admin SDK), Gemini AI, active deployment environment, and build metadata without exposing any credentials or API keys.
