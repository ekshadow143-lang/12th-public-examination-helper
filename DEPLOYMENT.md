# Deployment Guide

## Architecture & Hosting Compatibility

This platform is a full-stack Vite + React + Express (`server.ts`) application on port `3000`:
- **Frontend**: Built into `/dist` via `npm run build` (`vite build`).
- **Backend API (`/api/*`)**: Runs in `server.ts`, verifying Firebase ID Tokens via `firebase-admin/auth` and executing all `@google/genai` calls server-side.
- **Database & Rules**: Cloud Firestore (`ai-studio-6c96e258-0bb0-454c-94c6-eb9b6b7c859e`) in project `gen-lang-client-0477643339`.

## What Is Currently Deployed

- **Firestore Security Rules (`/firestore.rules`)**: Validated via `eslint firestore.rules` and deployed to `gen-lang-client-0477643339`.
- **AI Studio Workspace Preview**: Served by Express (`server.ts`) on port `3000` (`https://ais-dev-yu5azcnvfv4i4t5sm57vnp-433247257096.asia-east1.run.app`).

## Production Deployment Target: Vercel + Firebase

This application is configured for **Vercel** hosting (`vercel.json` + `/api/**/*.ts` Node.js serverless functions) backed by **Firebase** (Auth, Firestore, Storage, Admin SDK) and **Gemini AI**.

See **`VERCEL_DEPLOYMENT.md`** for the complete 18-step guide covering:
- AI Studio -> GitHub repository workflow
- Separate Preview and Production Firebase projects (`firebase.json`, `.firebaserc.example`)
- Deploying `firestore.rules`, `firestore.indexes.json`, and `storage.rules`
- Configuring `VITE_FIREBASE_*`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `GEMINI_API_KEY`, and `EXAM_SESSION_SECRET`
- Verifying `/api/health` and the protected **Admin Console -> System Health** page (`/api/admin/system-health`)

### Local / AI Studio Dev Mode (`server.ts`)
- Run `npm run dev` (`tsx server.ts`) to start Express + Vite on port `3000`, sharing the exact same request handlers (`server/handlers.ts`) used by Vercel's `/api/**/*.ts` entry points.
- Run `npm run build` followed by `npm run start` for a standalone Node/Express preview outside Vercel.
