# Vercel & Firebase Production Deployment Guide

Complete, step-by-step instructions to take this **CBSE Class 12 Smart Exam Preparation Platform (2026–27)** from Google AI Studio Build through GitHub to live **Vercel Preview and Production** deployments backed by **Firebase Authentication, Cloud Firestore, Cloud Storage, Firebase Admin SDK, and Gemini AI**.

---

## 1. Architecture Overview

This application separates the frontend UI, serverless backend API, and managed cloud data layer so that no secrets or privileged SDKs ever ship to browsers:

```text
Browser (Dark-Purple React + Vite SPA served by Vercel CDN)
  ├── Firebase Web SDK (src/lib/firebase.ts)
  │     ├── Firebase Authentication (Email/Password, Google Sign-In, ID Tokens)
  │     ├── Cloud Firestore (Client queries guarded by firestore.rules)
  │     └── Cloud Storage (Syllabus PDFs / diagrams guarded by storage.rules)
  └── HTTPS Fetch (/api/* with Authorization: Bearer <Firebase ID Token>)
        └── Vercel Node.js Serverless Functions (api/**/*.ts -> server/handlers.ts)
              ├── Firebase Admin SDK (server/firebaseAdmin.ts)
              │     ├── verifyIdToken() + /admins/{uid} RBAC verification
              │     ├── Server Firestore & Storage diagnostics
              │     └── Signed exam timing receipts (/api/exam/sign-session)
              └── Gemini AI Service (server/gemini.ts via @google/genai)
                    ├── Question & Flashcard generation
                    ├── Subjective rubric evaluation & weakness analysis
                    └── Multimodal PDF/Document extraction (Admin-only)
```

- **Local / AI Studio Dev Mode**: Express (`server.ts`) serves the Vite middleware and mounts the exact same `/api/*` handlers from `server/handlers.ts` on port `3000`.
- **Vercel Mode**: `vercel.json` builds the frontend (`npm run build` -> `dist/`), compiles `/api/**/*.ts` as stateless Node.js serverless functions (`maxDuration: 30`), and rewrites non-API routes to `/index.html`. No long-lived Node process or local filesystem storage is required.

---

## 2. Prerequisites

Before starting, make sure you have:

1. A **GitHub account** (with permission to create a repository).
2. A **Vercel account** linked to your GitHub account (Hobby or Pro).
3. A **Google / Firebase account** with access to [Firebase Console](https://console.firebase.google.com/).
4. A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey).
5. **Node.js 20+** and **Firebase CLI** (`npm install -g firebase-tools`) on your local machine if deploying rules/indexes from CLI.

---

## 3. Connecting Google AI Studio to GitHub

1. Open this project in **Google AI Studio Build**.
2. Click the **GitHub / Export / Version Control** action in the top toolbar (or **Download Project** if pushing manually via `git`).
3. Authorize Google AI Studio to access your GitHub account if prompted, then choose **Create new repository** (recommended: private repository) or link an existing empty repository.
4. Push the initial commit from AI Studio (or extract the downloaded archive locally, run `git init`, `git add .`, `git commit -m "Initial commit"`, and `git push -u origin main`).

---

## 4. Preparing the GitHub Repository

Verify repository hygiene before pushing to GitHub:

1. Check `.gitignore` includes:
   - `.env`, `.env.local`, `.env.*.local` (with `!.env.example`)
   - `.vercel/`, `.firebase/`, `.firebaserc`
   - `*service-account*.json`, `*-adminsdk-*.json`, `*.pem`
   - `node_modules/`, `dist/`
2. Confirm **no real secrets exist in committed files**:
   - Only placeholders appear in `.env.example` and `.firebaserc.example`.
   - Note that `firebase-applet-config.json` contains **public** Firebase Web SDK identifiers (safe in client bundles), never service-account private keys.
3. Commit `vercel.json`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, and `api/**/*.ts`.

---

## 5. Creating and Configuring Firebase Projects

Use **two separate Firebase projects** so Preview/staging experiments never touch live student records:

- **Staging / Preview Project**: e.g., `cbse-prep-preview`
- **Production Project**: e.g., `cbse-prep-prod` (or your provisioned `gen-lang-client-0477643339` project if promoted)

For **each** Firebase project in [Firebase Console](https://console.firebase.google.com/):

1. **Create Web App**:
   - Go to **Project Settings -> General -> Your apps -> Add app (`</>`)**.
   - Register the app (e.g., `cbse-prep-web`) and copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
2. **Enable Authentication Providers**:
   - Go to **Build -> Authentication -> Get started -> Sign-in method**.
   - Enable **Email/Password** (required for email sign-up, verification emails, and password resets).
   - Enable **Google** (configure a support email).
3. **Create Cloud Firestore Database**:
   - Go to **Build -> Firestore Database -> Create database**.
   - Choose **Production mode** and select your preferred region (e.g., `asia-south1` Mumbai for lowest latency in India).
   - Keep track of the Database ID (`(default)` for standard projects, or the named ID if using a custom database).
4. **Enable Cloud Storage**:
   - Go to **Build -> Storage -> Get started**.
   - Initialize the default bucket in the same region.

---

## 6. Deploying Firestore Rules, Indexes, and Storage Rules

This repository ships with `firebase.json`, `firestore.rules`, `firestore.indexes.json`, and `storage.rules`.

1. Copy `.firebaserc.example` locally to `.firebaserc` (ignored by git) and fill in your preview and production Firebase project IDs:
   ```bash
   cp .firebaserc.example .firebaserc
   ```
2. Authenticate and deploy to your target Firebase project:
   ```bash
   firebase login
   firebase use preview   # or: firebase use production
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
3. Verify in **Firebase Console -> Firestore Database -> Rules & Indexes** and **Storage -> Rules** that the deployment succeeded and indexes show status `Enabled`.

---

## 7. Configuring Firebase Authorized Domains

Firebase Auth blocks Google Sign-In popups and redirects from any hostname not listed in Authorized Domains.

In **Firebase Console -> Build -> Authentication -> Settings -> Authorized domains**, add:
- `localhost` (for local testing)
- Your Vercel production domain (e.g., `your-app.vercel.app`)
- Your custom domain (e.g., `prep.yourdomain.com`)
- Any dedicated Vercel preview branch domain you test authentication on (note: Firebase does not support wildcard `*.vercel.app` domains in all configurations; add the specific branch preview URL shown in Vercel when testing Google Sign-In on previews, or test Email/Password login).

---

## 8. Configuring Gemini API Access

1. Visit [Google AI Studio API Keys](https://aistudio.google.com/apikey) and generate an API key.
2. **Never** prefix this key with `VITE_` or `NEXT_PUBLIC_`.
3. Store it only as `GEMINI_API_KEY` inside:
   - `.env.local` for local runs
   - **Vercel Project Settings -> Environment Variables** (`Preview` and `Production` scopes)
4. Every Gemini call runs inside `server/gemini.ts` behind Firebase ID Token verification (`verifyBearerUser`), with retry handling and safe JSON parsing.

---

## 9. Generating Firebase Admin Credentials

Vercel serverless functions authenticate admin operations and verify student ID tokens using the Firebase Admin SDK (`server/firebaseAdmin.ts`).

For **each** Firebase project (Preview and Production separately):

1. Open **Firebase Console -> Project Settings -> Service accounts**.
2. Click **Generate new private key** -> confirm -> download the `.json` file.
3. **Do NOT save this file inside your repo** (keep it outside the project or delete it after copying into Vercel).
4. Choose one of two supported env-var formats in `server/firebaseAdmin.ts`:
   - **Option A (Recommended — Single JSON variable)**:
     Minify the downloaded JSON onto a single line (e.g., `jq -c . service-account.json`) and set:
     `FIREBASE_SERVICE_ACCOUNT_JSON`
   - **Option B (Individual variables)**:
     Set:
     - `FIREBASE_PROJECT_ID`
     - `FIREBASE_CLIENT_EMAIL`
     - `FIREBASE_PRIVATE_KEY` (keep literal `\n` escape sequences inside `"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`; `server/firebaseAdmin.ts` automatically normalizes `\\n` to real newlines).
5. Also set `FIREBASE_DATABASE_ID` (`(default)` unless you created a named Firestore database) and optionally `FIREBASE_STORAGE_BUCKET`.

---

## 10. Importing the Repository into Vercel

1. Sign in to [Vercel](https://vercel.com/new) and click **Add New... -> Project**.
2. Select your GitHub repository and click **Import**.
3. Confirm build settings (auto-detected from `vercel.json`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
4. Add environment variables (Section 11) before triggering the first production build so `VITE_FIREBASE_*` values are baked into the Vite bundle.

---

## 11. Environment Variables for Preview & Production

Because this project uses **Vite**, public browser variables are prefixed with `VITE_`. (If you ever port the frontend to Next.js App Router, map each `VITE_FIREBASE_*` variable to `NEXT_PUBLIC_FIREBASE_*` as documented in `.env.example`.)

Configure **separate values** for **Preview** and **Production** in **Vercel -> Project Settings -> Environment Variables**:

### Client Variables (Public — Baked at Build Time)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID` (`(default)` or your named database ID)
- `VITE_FIREBASE_APPCHECK_SITE_KEY` *(optional, recommended for Production reCAPTCHA v3 App Check)*

### Server-Only Variables (Private — Never Exposed to Client)
- `FIREBASE_SERVICE_ACCOUNT_JSON` *(or `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)*
- `FIREBASE_DATABASE_ID` (`(default)` or your named database ID — must match `VITE_FIREBASE_DATABASE_ID`)
- `FIREBASE_STORAGE_BUCKET` *(optional if included in service account / default bucket)*
- `GEMINI_API_KEY`
- `EXAM_SESSION_SECRET` *(generate with `openssl rand -hex 32`)*

---

## 12. First Deployment Steps & Verification Checklist

1. Click **Deploy** in Vercel and wait for the build to succeed.
2. Open your deployed URL and verify the **Dark-Purple** landing page renders (`#090711` background, crisp bundled hero images, zero light-mode flashes).
3. Sign in with your primary administrator account (`ekshadow143@gmail.com`) and verify your email if prompted.
4. Confirm baseline 2026–27 curriculum seeding ran (6 provisional subjects appear in **Subject Library**).
5. Walk through core student flows:
   - Complete **Onboarding** -> verify profile saves to Firestore.
   - Start a **Quick Quiz** and **Chapter Practice** -> refresh mid-quiz -> confirm timer & answers restore.
   - Submit quiz -> verify **ResultsView** unlocks explanations and logs errors to **Mistake Notebook**.
6. Open **Admin Console -> System Health** (visible only to verified admins) and click **Refresh Diagnostics**.

---

## 13. Post-Deployment Verification

Confirm live endpoints directly:

1. **Public Health Endpoint**:
   ```bash
   curl -i https://your-app.vercel.app/api/health
   ```
   Expected: `HTTP/2 200` with JSON `{"ok": true, "environment": "vercel_production", ...}` and **no secrets**.
2. **Protected Admin Health Endpoint (Unauthenticated Check)**:
   ```bash
   curl -i https://your-app.vercel.app/api/admin/system-health
   ```
   Expected: `HTTP/2 401` (`Authentication required`).
3. **Admin Console -> System Health Tab (Authenticated Check)**:
   Verify green `connected` badges for:
   - Firebase Auth (Client + Admin Token Verifier)
   - Cloud Firestore (Client Read + Admin SDK Read)
   - Cloud Storage (Client Config + Admin Bucket Probe)
   - Gemini AI (`gemini-2.5-flash` live probe)

---

## 14. Custom Domain Setup & SSL

1. Go to **Vercel -> Project Settings -> Domains -> Add**.
2. Enter your custom domain (e.g., `cbseprep.example.com`).
3. Create the DNS `CNAME` or `A` record instructed by Vercel at your DNS provider.
4. Wait for Vercel to automatically provision the Let's Encrypt TLS certificate.
5. Add the custom domain to **Firebase Authentication -> Settings -> Authorized domains** immediately after activation.

---

## 15. Preview Deployments Workflow

1. Create a feature branch in GitHub and open a Pull Request.
2. Vercel automatically builds an isolated **Preview Deployment** using the **Preview** environment variables (pointing to your staging Firebase project).
3. Test schema updates, rule changes, or UI updates on the preview URL without risking live student data.
4. Merge to `main` to trigger an automatic **Production** deployment.

---

## 16. Updating Environment Variables and Redeploying

- **Server-only variables** (`GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `EXAM_SESSION_SECRET`) require a **Redeploy** in Vercel (**Deployments -> ... -> Redeploy**) to take effect on new invocations.
- **Client variables** (`VITE_FIREBASE_*`) are embedded at build time by Vite; always run a fresh **Redeploy** (do not skip build cache if changing `VITE_*` keys — use **Redeploy** cleanly).

---

## 17. Common Deployment Errors and Fixes

| Error / Symptom | Likely Cause | Fix |
|---|---|---|
| `auth/unauthorized-domain` on Google Sign-In | Deployed Vercel or custom domain missing in Firebase Auth | Add exact domain under **Firebase Console -> Authentication -> Settings -> Authorized domains** |
| `auth/operation-not-allowed` on Email signup | Email/Password sign-in method disabled | Enable **Email/Password** under **Authentication -> Sign-in method** |
| `Error: Failed to parse private key` in Vercel logs | Escaped `\n` characters corrupted in `FIREBASE_PRIVATE_KEY` | Use `FIREBASE_SERVICE_ACCOUNT_JSON` (single-line minified JSON) or preserve `\n` inside `FIREBASE_PRIVATE_KEY` |
| `FAILED_PRECONDITION: The query requires an index` | Composite indexes not deployed to the target Firebase project | Run `firebase deploy --only firestore:indexes` against the active project |
| `GEMINI_API_KEY is not configured` on `/api/ai/*` | Key missing or set only with `VITE_` prefix | Set server-only `GEMINI_API_KEY` in Vercel Environment Variables and redeploy |
| `Permission denied` in System Health Admin SDK probes | Service account lacks Firebase Admin / Firestore permissions or points to wrong database ID | Ensure service account belongs to the same GCP/Firebase project and `FIREBASE_DATABASE_ID` matches `VITE_FIREBASE_DATABASE_ID` |
| Serverless function timeout (`504`) during PDF import | Large multi-page PDF exceeds 30s execution window | Split large PDFs into smaller chapter chunks or use Vercel Pro longer `maxDuration` |
| Broken images on landing page | Relative `/src/assets/...` path string not bundled | Already fixed: `LandingPage.tsx` imports images via ES module imports so Vite hashes them into `dist/assets/` |

---

## 18. Security Checklist Before Launch

- [ ] `.env`, `.env.local`, `.firebaserc`, and `*service-account*.json` are excluded from git history and `.gitignore`.
- [ ] `GEMINI_API_KEY`, `EXAM_SESSION_SECRET`, and `FIREBASE_SERVICE_ACCOUNT_JSON` are configured strictly without `VITE_` / `NEXT_PUBLIC_` prefixes.
- [ ] `firestore.rules` and `storage.rules` are deployed to both Preview and Production Firebase projects.
- [ ] `/api/admin/system-health` returns `401` when unauthenticated and `403` for non-admin student tokens.
- [ ] Primary admin account (`ekshadow143@gmail.com`) verified and `/admins/{uid}` document active.
- [ ] Firebase App Check (reCAPTCHA v3) enabled in Production if public self-registration is open.
- [ ] Separate Firebase projects assigned to Vercel `Preview` and `Production` scopes.
