import type { UserProfile, UserRole } from '../types';

export const PROFILE_CACHE_PREFIX = 'vokam_profile_cache_';
const MAX_DISPLAY_NAME_LENGTH = 80;

function clampDisplayName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.length > MAX_DISPLAY_NAME_LENGTH
    ? trimmed.slice(0, MAX_DISPLAY_NAME_LENGTH).trim()
    : trimmed;
}

export type ProfileSyncErrorKind = 'offline' | 'permission' | 'unknown';

export interface MinimalProfileStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function getStorage(storage?: MinimalProfileStorage | null): MinimalProfileStorage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function buildFallbackUserProfile(params: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  isAdmin?: boolean;
}): UserProfile {
  const emailPrefix = params.email ? params.email.split('@')[0].trim() : '';
  const rawName = params.displayName?.trim() || emailPrefix || 'Utilisateur';
  const safeName = clampDisplayName(rawName) || 'Utilisateur';
  const role: UserRole = params.isAdmin ? 'teacher' : 'student';
  return {
    uid: params.uid,
    displayName: safeName,
    role,
  };
}

export function readCachedUserProfile(
  uid: string,
  storage?: MinimalProfileStorage | null
): UserProfile | null {
  if (!uid) return null;
  const target = getStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed || parsed.uid !== uid) return null;
    if (parsed.role !== 'student' && parsed.role !== 'teacher') return null;
    const name = typeof parsed.displayName === 'string' ? parsed.displayName.trim() : '';
    if (!name) return null;
    return {
      uid,
      displayName: clampDisplayName(name),
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function writeCachedUserProfile(
  profile: UserProfile,
  storage?: MinimalProfileStorage | null
): void {
  if (!profile.uid) return;
  const target = getStorage(storage);
  if (!target) return;
  try {
    target.setItem(
      `${PROFILE_CACHE_PREFIX}${profile.uid}`,
      JSON.stringify({
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      })
    );
  } catch {
    // ignore quota / private-mode storage errors
  }
}

export function clearCachedUserProfile(
  uid: string,
  storage?: MinimalProfileStorage | null
): void {
  if (!uid) return;
  const target = getStorage(storage);
  if (!target) return;
  try {
    if (target.removeItem) {
      target.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    } else {
      target.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, '');
    }
  } catch {
    // ignore storage errors
  }
}

export function classifyProfileSyncError(error: unknown): ProfileSyncErrorKind {
  const code = String((error as { code?: unknown } | null)?.code ?? '').toLowerCase();
  const message = String(
    error instanceof Error ? error.message : (error ?? '')
  ).toLowerCase();

  if (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('network-request-failed') ||
    code.includes('failed-precondition') ||
    message.includes('client is offline') ||
    message.includes('could not reach cloud firestore') ||
    message.includes('backend didn\'t respond') ||
    message.includes('network') ||
    message.includes('offline') ||
    message.includes('unavailable') ||
    message.includes('timeout')
  ) {
    return 'offline';
  }

  if (
    code.includes('permission-denied') ||
    code.includes('unauthenticated') ||
    message.includes('missing or insufficient permissions') ||
    message.includes('permission-denied') ||
    message.includes('permission_denied') ||
    message.includes('unauthenticated')
  ) {
    return 'permission';
  }

  return 'unknown';
}

export function getProfileSyncNotice(
  kind: ProfileSyncErrorKind,
  options?: { emailVerified?: boolean; hasCachedProfile?: boolean }
): { message: string; tone: 'info' | 'error' } {
  if (kind === 'offline') {
    return {
      tone: 'info',
      message:
        'Mode hors ligne : votre profil local reste actif. La synchronisation reprendra automatiquement dès le retour du réseau.',
    };
  }

  if (kind === 'permission') {
    if (options?.emailVerified === false) {
      return {
        tone: 'error',
        message:
          'Votre adresse e-mail Google n’est pas encore vérifiée. Vérifiez-la puis reconnectez-vous pour synchroniser votre profil.',
      };
    }
    return {
      tone: 'info',
      message:
        'Votre profil fonctionne en mode local pour le moment. Cliquez sur Réessayer ou reconnectez-vous pour synchroniser vos données.',
    };
  }

  return {
    tone: 'info',
    message:
      'Synchronisation du profil en attente. Votre espace reste disponible localement.',
  };
}
