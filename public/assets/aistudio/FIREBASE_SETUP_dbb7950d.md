# Firebase Setup & Configuration Guide

## Provisioned Resources

This application is wired to the provisioned Firebase project via `/firebase-applet-config.json`:
- **Firebase Project ID**: `gen-lang-client-0477643339`
- **Cloud Firestore Database ID**: `ai-studio-6c96e258-0bb0-454c-94c6-eb9b6b7c859e`
- **Firestore Security Rules**: Deployed via AI Studio Firebase provisioning (`firestore.rules`).

## Required Manual Steps in Firebase Console

Before inviting students to use all authentication and storage features in production, verify these settings in the [Firebase Console](https://console.firebase.google.com/project/gen-lang-client-0477643339):

1. **Enable Email/Password Authentication Provider**:
   - Go to **Build → Authentication → Sign-in method**.
   - Google Sign-In is automatically enabled.
   - Click **Add new provider → Email/Password** and enable it so Email/Password registration, login, verification emails, and password recovery work without `auth/operation-not-allowed`.
2. **Verify Authorized Domains**:
   - In **Authentication → Settings → Authorized domains**, ensure `localhost`, your Vercel preview/production domains (`your-app.vercel.app`), and any custom domain are listed.
3. **Initialize Cloud Storage & Deploy Rules (`firebase.json`)**:
   - Copy `.firebaserc.example` to `.firebaserc` (gitignored), set your project IDs, and deploy rules + indexes:
     ```bash
     firebase deploy --only firestore:rules,firestore:indexes,storage
     ```
4. **Environment Variable Overrides (Vercel Preview / Production)**:
   - `src/lib/firebase.ts` prioritizes `VITE_FIREBASE_*` environment variables and falls back to `/firebase-applet-config.json` in AI Studio preview.
   - `server/firebaseAdmin.ts` initializes the server-only Firebase Admin SDK from `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) and respects `FIREBASE_DATABASE_ID`.
   - See `VERCEL_DEPLOYMENT.md` for full Vercel Preview & Production setup.
5. **Configure Firebase App Check (Recommended for Production)**:
   - Register your web app under **Build → App Check** with **reCAPTCHA v3** and set `VITE_FIREBASE_APPCHECK_SITE_KEY` in Vercel.

## Initial Admin Bootstrap & Curriculum Seeding

- Primary bootstrap administrator email: `ekshadow143@gmail.com`.
- When the primary administrator signs in with a verified email for the first time, `AuthContext` automatically checks if `subjects` is empty and runs `runSeedDatabase()` to populate `appConfig/global`, `academicSessions/2026_27`, the 6 provisional Class 12 subjects (`pending_verification`), starter chapters, NCERT-aligned practice questions, flashcards, quiz templates, and achievements.
