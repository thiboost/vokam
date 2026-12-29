export const REMEMBER_SESSION_KEY = 'vokam_remember_session';
export const POST_LOGIN_INTENT_KEY = 'vokam_post_login_intent';
export const LAST_ACTIVE_TAB_PREFIX = 'vokam_last_tab_';

export interface MinimalStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface PostLoginIntent {
  tab: string;
  category?: string;
}

/**
 * Defaults to true so refreshing the page or reopening a tab keeps the user
 * signed in on their device unless they explicitly opted out.
 */
export function readRememberSession(storage?: MinimalStorage | null): boolean {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return true;
  try {
    const raw = target.getItem(REMEMBER_SESSION_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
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

export function savePostLoginIntent(intent: PostLoginIntent, storage?: MinimalStorage | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(POST_LOGIN_INTENT_KEY, JSON.stringify(intent));
  } catch {
    // ignore storage errors
  }
}

export function consumePostLoginIntent(storage?: MinimalStorage | null): PostLoginIntent | null {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return null;
  try {
    const raw = target.getItem(POST_LOGIN_INTENT_KEY);
    if (!raw) return null;
    if (target.removeItem) {
      target.removeItem(POST_LOGIN_INTENT_KEY);
    } else {
      target.setItem(POST_LOGIN_INTENT_KEY, '');
    }
    const parsed = JSON.parse(raw) as Partial<PostLoginIntent>;
    if (!parsed || typeof parsed.tab !== 'string' || !parsed.tab.trim()) return null;
    return {
      tab: parsed.tab.trim(),
      category: typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function saveLastActiveTab(uid: string, tab: string, storage?: MinimalStorage | null): void {
  if (!uid || !tab) return;
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(`${LAST_ACTIVE_TAB_PREFIX}${uid}`, tab);
  } catch {
    // ignore storage errors
  }
}

export function readLastActiveTab(uid: string, storage?: MinimalStorage | null): string | null {
  if (!uid) return null;
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return null;
  try {
    const raw = target.getItem(`${LAST_ACTIVE_TAB_PREFIX}${uid}`);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function clearLastActiveTab(uid: string, storage?: MinimalStorage | null): void {
  if (!uid) return;
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    if (target.removeItem) {
      target.removeItem(`${LAST_ACTIVE_TAB_PREFIX}${uid}`);
    } else {
      target.setItem(`${LAST_ACTIVE_TAB_PREFIX}${uid}`, '');
    }
  } catch {
    // ignore storage errors
  }
}
