export const REMEMBER_SESSION_KEY = 'vokam_remember_session';

export interface MinimalStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function readRememberSession(storage?: MinimalStorage | null): boolean {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return false;
  try {
    return target.getItem(REMEMBER_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeRememberSession(value: boolean, storage?: MinimalStorage | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(REMEMBER_SESSION_KEY, value ? 'true' : 'false');
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export function shouldAutoAcceptCachedSession(params: {
  rememberSession: boolean;
  hasExplicitSignIn: boolean;
}): boolean {
  return params.rememberSession || params.hasExplicitSignIn;
}
