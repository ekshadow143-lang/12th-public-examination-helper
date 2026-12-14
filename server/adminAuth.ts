import crypto from 'node:crypto';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;
const ADMIN_SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Default salted scrypt hash (16-byte random salt + 64-byte derived key) for the
 * configured Admin Console password. Plaintext passwords are never stored in code.
 * Override in production by setting ADMIN_PANEL_PASSWORD_HASH in server/.env or Vercel.
 */
const DEFAULT_ADMIN_PASSWORD_HASH =
  'scrypt$599c80d10197d6ed577120b343c00ca3$b7e332539248decc82d1dafba4826ed35838b9f1a79fafece775810fad4e099cd412c882d342d88d1e4d397dd2516b1fe1520dadad1091d0606b62e39e9ce33e';

let cachedEnvPlaintextHash: string | null = null;

export function hashAdminPassword(plainPassword: string, existingSaltHex?: string): string {
  const saltHex = existingSaltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(plainPassword, saltHex, KEY_LENGTH, SCRYPT_PARAMS)
    .toString('hex');
  return `scrypt$${saltHex}$${derived}`;
}

export function getActiveAdminPasswordHash(): { hash: string; source: 'env_hash' | 'env_password' | 'configured_default_hash' } {
  const envHash = process.env.ADMIN_PANEL_PASSWORD_HASH?.trim();
  if (envHash && /^scrypt\$[0-9a-f]{16,64}\$[0-9a-f]{64,256}$/i.test(envHash)) {
    return { hash: envHash, source: 'env_hash' };
  }

  const envPlain = process.env.ADMIN_PANEL_PASSWORD?.trim();
  if (envPlain && envPlain.length >= 4) {
    if (!cachedEnvPlaintextHash) {
      cachedEnvPlaintextHash = hashAdminPassword(envPlain);
    }
    return { hash: cachedEnvPlaintextHash, source: 'env_password' };
  }

  return { hash: DEFAULT_ADMIN_PASSWORD_HASH, source: 'configured_default_hash' };
}

export function verifyAdminPassword(candidate: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0 || candidate.length > 256) {
    return false;
  }

  const { hash } = getActiveAdminPasswordHash();
  const parts = hash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) {
    return false;
  }

  try {
    const derivedBuf = crypto.scryptSync(candidate, saltHex, KEY_LENGTH, SCRYPT_PARAMS);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export interface AdminSessionTokenResult {
  token: string;
  issuedAtMs: number;
  expiresAtMs: number;
}

export function issueAdminSessionToken(uid: string, signingSecret: string): AdminSessionTokenResult {
  const issuedAtMs = Date.now();
  const expiresAtMs = issuedAtMs + ADMIN_SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payloadJson = JSON.stringify({ uid, iat: issuedAtMs, exp: expiresAtMs, n: nonce });
  const payloadB64 = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', signingSecret)
    .update(`admin_vault_v1:${payloadB64}`)
    .digest('hex');

  return {
    token: `${payloadB64}.${sigHex}`,
    issuedAtMs,
    expiresAtMs,
  };
}

export function verifyAdminSessionToken(
  rawToken: string | string[] | undefined,
  expectedUid: string,
  signingSecret: string
): { valid: boolean; expiresAtMs?: number } {
  const tokenStr = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  if (!tokenStr || typeof tokenStr !== 'string' || tokenStr.length > 1024) {
    return { valid: false };
  }

  const dotIdx = tokenStr.indexOf('.');
  if (dotIdx <= 0 || dotIdx === tokenStr.length - 1) {
    return { valid: false };
  }

  const payloadB64 = tokenStr.slice(0, dotIdx);
  const providedSigHex = tokenStr.slice(dotIdx + 1);
  if (!/^[0-9a-f]{64}$/i.test(providedSigHex)) {
    return { valid: false };
  }

  const expectedSigHex = crypto
    .createHmac('sha256', signingSecret)
    .update(`admin_vault_v1:${payloadB64}`)
    .digest('hex');

  const providedBuf = Buffer.from(providedSigHex, 'hex');
  const expectedBuf = Buffer.from(expectedSigHex, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      iat?: number;
      exp?: number;
    };
    if (
      typeof decoded.uid !== 'string' ||
      decoded.uid !== expectedUid ||
      typeof decoded.exp !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return { valid: false };
    }
    return { valid: true, expiresAtMs: decoded.exp };
  } catch {
    return { valid: false };
  }
}
