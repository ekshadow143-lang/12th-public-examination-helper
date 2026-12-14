import { auth } from './firebase';
import { isOfflineMode } from './offlineStore';

// Admin vault session token is held strictly in JS memory (never localStorage/sessionStorage)
let inMemoryAdminSessionToken: string | null = null;
let onAdminLockedHandler: (() => void) | null = null;

export function setAdminSessionToken(token: string | null): void {
  inMemoryAdminSessionToken = token;
}

export function clearAdminSessionToken(): void {
  inMemoryAdminSessionToken = null;
}

export function getAdminSessionToken(): string | null {
  return inMemoryAdminSessionToken;
}

export function setOnAdminLocked(handler: (() => void) | null): void {
  onAdminLockedHandler = handler;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  if (isOfflineMode()) {
    if (path.startsWith('/api/ai/')) {
      throw new Error(
        'AI tools are paused in Offline Mode. All 7,108 built-in MCQs, live quizzes, explanations, flashcards, and analytics are ready to use without AI.'
      );
    }
    if (path === '/api/exam/sign-session') {
      throw new Error('Offline timer active');
    }
  }

  const { method = 'GET', body, requireAuth = true } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'CBSEPrepClient',
  };

  if (requireAuth) {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Authentication required. Please sign in first.');
    }
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  if (inMemoryAdminSessionToken) {
    headers['X-Admin-Session'] = inMemoryAdminSessionToken;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) {
    if (res.status === 403 && payload?.code === 'ADMIN_LOCKED') {
      inMemoryAdminSessionToken = null;
      if (onAdminLockedHandler) {
        onAdminLockedHandler();
      }
    }
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload as T;
}
