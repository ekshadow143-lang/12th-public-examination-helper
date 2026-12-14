import fs from 'node:fs';
import path from 'node:path';
import {
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

export const PRIMARY_ADMIN_EMAIL = 'ekshadow143@gmail.com';
export const PRIMARY_ADMIN_EMAILS = ['ekshadow143@gmail.com', 'devilgammeryt123@gmail.com'] as const;

interface AppletFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

let cachedConfig: AppletFirebaseConfig | null = null;
let cachedAdminApp: App | null = null;
let hasExplicitServiceAccount = false;

export function loadAppletFirebaseConfig(): AppletFirebaseConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as AppletFirebaseConfig;
      cachedConfig = parsed;
      return parsed;
    }
  } catch {
    // Fallback to env variables
  }
  cachedConfig = {};
  return cachedConfig;
}

export function getFirebaseProjectInfo() {
  const fileConfig = loadAppletFirebaseConfig();
  return {
    projectId:
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      fileConfig.projectId ||
      '',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID ||
      process.env.VITE_FIREBASE_DATABASE_ID ||
      fileConfig.firestoreDatabaseId ||
      '(default)',
    storageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      fileConfig.storageBucket ||
      '',
  };
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, string>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export function hasAdminServiceAccount(): boolean {
  if (!cachedAdminApp) {
    getAdminApp();
  }
  return hasExplicitServiceAccount;
}

export function getAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;

  const existing = getApps()[0];
  if (existing) {
    cachedAdminApp = existing;
    hasExplicitServiceAccount = Boolean(parseServiceAccountFromEnv());
    return existing;
  }

  const info = getFirebaseProjectInfo();
  const serviceAccount = parseServiceAccountFromEnv();

  if (serviceAccount) {
    hasExplicitServiceAccount = true;
    cachedAdminApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId || info.projectId || undefined,
      storageBucket: info.storageBucket || undefined,
    });
  } else {
    hasExplicitServiceAccount = false;
    cachedAdminApp = initializeApp({
      projectId: info.projectId || undefined,
      storageBucket: info.storageBucket || undefined,
    });
  }

  return cachedAdminApp;
}

export interface VerifiedRequestUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  token: DecodedIdToken;
}

export async function verifyBearerToken(
  authorizationHeader: string | string[] | undefined
): Promise<VerifiedRequestUser | null> {
  const rawHeader = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader;

  if (!rawHeader || !rawHeader.startsWith('Bearer ')) {
    return null;
  }

  const idToken = rawHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return null;
  }

  try {
    const app = getAdminApp();
    // verifyIdToken (without checkRevoked) uses public Google JWKS certs and works even without IAM service account
    const decoded = await getAuth(app).verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      email: (decoded.email || '').toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      token: decoded,
    };
  } catch {
    return null;
  }
}

export async function isVerifiedAdmin(user: VerifiedRequestUser): Promise<boolean> {
  if (
    user.emailVerified &&
    PRIMARY_ADMIN_EMAILS.some((e) => e.toLowerCase() === user.email.toLowerCase())
  ) {
    return true;
  }
  if (user.emailVerified && (user.token.admin === true || user.token.role === 'admin')) {
    return true;
  }

  // Only query Firestore from Admin SDK when explicit service account credentials exist
  if (hasAdminServiceAccount()) {
    try {
      const app = getAdminApp();
      const { firestoreDatabaseId } = getFirebaseProjectInfo();
      const db =
        firestoreDatabaseId && firestoreDatabaseId !== '(default)'
          ? getFirestore(app, firestoreDatabaseId)
          : getFirestore(app);
      const adminSnap = await db.collection('admins').doc(user.uid).get();
      if (adminSnap.exists && adminSnap.data()?.active === true) {
        return true;
      }
    } catch {
      // Ignore probe error and deny admin
    }
  }

  return false;
}

export interface ServiceProbeResult {
  status: 'healthy' | 'degraded' | 'not_configured' | 'error';
  latencyMs?: number;
  detail: string;
}

export async function probeAdminBackendServices(): Promise<{
  firebaseAuth: ServiceProbeResult;
  adminFirestore: ServiceProbeResult;
  adminStorage: ServiceProbeResult;
}> {
  const info = getFirebaseProjectInfo();
  const app = getAdminApp();

  const firebaseAuth: ServiceProbeResult = info.projectId
    ? {
        status: 'healthy',
        detail: `ID token verification active for project ${info.projectId}.`,
      }
    : {
        status: 'not_configured',
        detail: 'Missing Firebase projectId in environment or firebase-applet-config.json.',
      };

  if (!hasAdminServiceAccount()) {
    return {
      firebaseAuth,
      adminFirestore: {
        status: 'not_configured',
        detail:
          'Client Firestore SDK handles user-scoped reads/writes. Add FIREBASE_SERVICE_ACCOUNT_JSON on the server to enable privileged Admin Firestore probes.',
      },
      adminStorage: {
        status: 'not_configured',
        detail:
          'Client Storage SDK handles uploads under storage.rules. Add FIREBASE_SERVICE_ACCOUNT_JSON on the server to enable Admin Storage bucket probes.',
      },
    };
  }

  let adminFirestore: ServiceProbeResult;
  const fsStart = Date.now();
  try {
    const db =
      info.firestoreDatabaseId && info.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, info.firestoreDatabaseId)
        : getFirestore(app);
    await db.collection('appConfig').limit(1).get();
    adminFirestore = {
      status: 'healthy',
      latencyMs: Date.now() - fsStart,
      detail: `Connected to Firestore database ${info.firestoreDatabaseId}.`,
    };
  } catch (err) {
    adminFirestore = {
      status: 'error',
      latencyMs: Date.now() - fsStart,
      detail: err instanceof Error ? err.message : 'Admin Firestore connection failed.',
    };
  }

  let adminStorage: ServiceProbeResult;
  const stStart = Date.now();
  try {
    if (!info.storageBucket) {
      adminStorage = {
        status: 'not_configured',
        detail: 'Storage bucket name is not configured.',
      };
    } else {
      const bucket = getStorage(app).bucket(info.storageBucket);
      const [exists] = await bucket.exists();
      adminStorage = exists
        ? {
            status: 'healthy',
            latencyMs: Date.now() - stStart,
            detail: `Bucket ${info.storageBucket} reachable.`,
          }
        : {
            status: 'degraded',
            latencyMs: Date.now() - stStart,
            detail: `Bucket ${info.storageBucket} not initialized in Firebase Console.`,
          };
    }
  } catch (err) {
    adminStorage = {
      status: 'error',
      latencyMs: Date.now() - stStart,
      detail: err instanceof Error ? err.message : 'Admin Storage probe failed.',
    };
  }

  return { firebaseAuth, adminFirestore, adminStorage };
}

// Per-user sliding-window rate limiter (server-side memory)
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - windowMs;
  const existing = (rateBuckets.get(bucketKey) || []).filter((ts) => ts > windowStart);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(bucketKey, existing);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  existing.push(now);
  rateBuckets.set(bucketKey, existing);

  // Prevent unbounded map growth
  if (rateBuckets.size > 5000) {
    for (const [k, timestamps] of rateBuckets.entries()) {
      if (timestamps.every((t) => t <= windowStart)) {
        rateBuckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSec: 0,
  };
}

export function clearRateLimit(bucketKey: string): void {
  rateBuckets.delete(bucketKey);
}
