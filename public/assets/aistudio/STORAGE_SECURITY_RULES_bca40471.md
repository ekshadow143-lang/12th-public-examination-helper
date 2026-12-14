# Cloud Storage Security Rules (`storage.rules`)

Cloud Storage rules enforce strict default-deny, email verification, file size caps, and content-type restrictions.

## Path Policies

| Path Pattern | Read Access | Write Access | Size & MIME Limits |
|---|---|---|---|
| `/{allPaths=**}` | Denied (`false`) | Denied (`false`) | N/A |
| `/resources/{subjectId}/{fileName}` | Verified signed-in users | Verified Administrator (`ekshadow143@gmail.com`) | Max `25 MB`; `application/pdf`, `image/*`, `text/csv`, `application/json` |
| `/imports/{userId}/{fileName}` | Verified Administrator | Verified Administrator matching `request.auth.uid == userId` | Max `25 MB` |
| `/question-media/{questionId}/{fileName}` | Verified signed-in users | Verified Administrator | Max `5 MB`; `image/*` only |
| `/avatars/{userId}/{fileName}` | Verified signed-in users | Owner (`request.auth.uid == userId`) | Max `2 MB`; `image/*` only |

## Important Notes

- Because Firebase Storage rules cannot read Firestore `/admins/{uid}` documents without custom Auth claims, Storage admin write checks verify `request.auth.token.email_verified == true && request.auth.token.email == 'ekshadow143@gmail.com'`.
- If Cloud Storage is not yet initialized in the Firebase Console, the Admin Console import pipeline gracefully logs a non-blocking skip for archival upload and proceeds with server-side extraction via `/api/import/parse-document`.
