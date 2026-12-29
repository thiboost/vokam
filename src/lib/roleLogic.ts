import type { UserRole } from '../types';
import type { ChildProfile } from '../types/vokam';

export type ActorMode = 'admin' | 'teacher' | 'child' | 'student';

export interface ActorContext {
  mode: ActorMode;
  effectiveRole: UserRole;
  effectiveIsAdmin: boolean;
  isStaffView: boolean;
  activeChild: ChildProfile | null;
  canManageClasses: boolean;
  canGradeHomework: boolean;
  canManageEscrowDisputes: boolean;
  canViewAllChildren: boolean;
  canViewStudentLocations: boolean;
  canActivateChildProfile: boolean;
}

export interface ActorContextInput {
  isAdmin: boolean;
  isTeacherAccount: boolean;
  previewAsStudent: boolean;
  activeChild: ChildProfile | null;
}

/**
 * Resolves the active actor capabilities across the three-tier hierarchy:
 * Admin -> Teacher -> Student / Child sub-profile.
 * Staff accounts viewing in Teacher/Admin mode cannot act as a child simultaneously.
 */
export function resolveActorContext(input: ActorContextInput): ActorContext {
  const effectiveIsAdmin = Boolean(input.isAdmin && !input.previewAsStudent);
  const isStaffView = Boolean((input.isAdmin || input.isTeacherAccount) && !input.previewAsStudent);
  const effectiveRole: UserRole = isStaffView ? 'teacher' : 'student';
  const effectiveChild = isStaffView ? null : input.activeChild;

  const mode: ActorMode = effectiveIsAdmin
    ? 'admin'
    : isStaffView
      ? 'teacher'
      : effectiveChild
        ? 'child'
        : 'student';

  return {
    mode,
    effectiveRole,
    effectiveIsAdmin,
    isStaffView,
    activeChild: effectiveChild,
    canManageClasses: isStaffView,
    canGradeHomework: isStaffView,
    canManageEscrowDisputes: effectiveIsAdmin,
    canViewAllChildren: effectiveIsAdmin,
    canViewStudentLocations: isStaffView,
    canActivateChildProfile: !isStaffView,
  };
}

/**
 * Formats a concise label identifying a child profile for bars and lists.
 */
export function formatChildSummary(child: Pick<ChildProfile, 'firstName' | 'classLevel' | 'system'>): string {
  const sys = child.system === 'anglophone' ? 'EN' : 'FR';
  const cleanName = child.firstName.trim();
  const cleanClass = child.classLevel.trim();
  return cleanClass ? `${cleanName} · ${cleanClass} · ${sys}` : `${cleanName} · ${sys}`;
}

/**
 * Produces the learner display name attached to homework submissions, exam attempts,
 * bookings, and group enrollments so teachers know which child is participating.
 */
export function buildStudentDisplayName(
  parentDisplayName: string,
  activeChild: Pick<ChildProfile, 'firstName' | 'classLevel'> | null
): string {
  const fallback = parentDisplayName.trim() || 'Élève';
  if (!activeChild) return fallback;
  const childName = activeChild.firstName.trim();
  if (!childName) return fallback;
  const level = activeChild.classLevel.trim();
  return level ? `${childName} (${level})` : childName;
}

/**
 * Determines whether the currently active child profile should be cleared on auth change.
 */
export function shouldClearActiveChild(prevUid: string | null, nextUid: string | null): boolean {
  if (!nextUid) return true;
  if (prevUid !== null && prevUid !== nextUid) return true;
  return false;
}

/**
 * Builds the canonical payload string hashed for a child PIN.
 * - Legacy hashes have no prefix: `vokam_pin_v1:<pin>`
 * - New salted hashes use: `vokam_pin_v2:<saltHex>:<pin>`
 */
export function buildChildPinPayload(pin: string, saltHex?: string): string {
  if (saltHex && saltHex.trim().length > 0) {
    return `vokam_pin_v2:${saltHex.trim()}:${pin}`;
  }
  return `vokam_pin_v1:${pin}`;
}

/**
 * Parses a stored child PIN hash to detect whether it uses the per-child salted v2 format.
 */
export function parseStoredChildPinHash(storedHash: string): {
  version: 'v1' | 'v2';
  saltHex: string | null;
  digestHex: string;
} {
  if (storedHash.startsWith('v2:')) {
    const parts = storedHash.split(':');
    if (parts.length === 3 && parts[1] && parts[2]) {
      return { version: 'v2', saltHex: parts[1], digestHex: parts[2] };
    }
  }
  return { version: 'v1', saltHex: null, digestHex: storedHash };
}

/**
 * Generates a per-child salted PIN hash (`v2:<saltHex>:<sha256Hex>`).
 */
export async function hashChildPin(pin: string, providedSaltHex?: string): Promise<string> {
  let saltHex = providedSaltHex;
  if (!saltHex) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    saltHex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const payload = buildChildPinPayload(pin, saltHex);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const digestHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `v2:${saltHex}:${digestHex}`;
}

/**
 * Verifies a 4-digit PIN against either a legacy `v1` SHA-256 hash or a salted `v2` hash.
 */
export async function verifyChildPin(pin: string, storedHash: string): Promise<boolean> {
  const parsed = parseStoredChildPinHash(storedHash);
  const payload = buildChildPinPayload(pin, parsed.saltHex ?? undefined);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  const digestHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return digestHex === parsed.digestHex;
}

/**
 * Safely compares whether a child profile belongs to the given parent account.
 */
export function isChildOwnedByParent(
  child: Pick<ChildProfile, 'parentUid'> | null,
  uid: string | null | undefined
): boolean {
  return Boolean(child && uid && child.parentUid === uid);
}
