import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { UserSecurityPattern } from '../types';

const PBKDF2_ITERATIONS = 120_000;
const MIN_PATTERN_DOTS = 4;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const buf = new ArrayBuffer(len);
  const out = new Uint8Array(buf);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function serializePattern(pattern: number[]): string {
  return pattern.join('-');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePatternHash(pattern: number[], saltBytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`savoir-pattern:${serializePattern(pattern)}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export function isValidPatternSequence(pattern: number[]): boolean {
  if (!Array.isArray(pattern) || pattern.length < MIN_PATTERN_DOTS || pattern.length > 9) {
    return false;
  }
  const seen = new Set<number>();
  for (const idx of pattern) {
    if (!Number.isInteger(idx) || idx < 0 || idx > 8 || seen.has(idx)) {
      return false;
    }
    seen.add(idx);
  }
  return true;
}

export async function hashPatternSequence(pattern: number[]): Promise<{
  patternSalt: string;
  patternHash: string;
  patternLength: number;
}> {
  if (!isValidPatternSequence(pattern)) {
    throw new Error(`Le schéma doit relier au moins ${MIN_PATTERN_DOTS} points distincts.`);
  }
  const saltBuf = new ArrayBuffer(16);
  const saltBytes = new Uint8Array(saltBuf);
  crypto.getRandomValues(saltBytes);
  const patternHash = await derivePatternHash(pattern, saltBytes);
  return {
    patternSalt: bytesToHex(saltBytes),
    patternHash,
    patternLength: pattern.length,
  };
}

export async function verifyPatternSequence(
  pattern: number[],
  patternSalt: string,
  expectedHash: string
): Promise<boolean> {
  if (!isValidPatternSequence(pattern) || !patternSalt || !expectedHash) {
    return false;
  }
  const saltBytes = hexToBytes(patternSalt);
  const candidate = await derivePatternHash(pattern, saltBytes);
  return constantTimeEqual(candidate, expectedHash);
}

export async function fetchMySecurityPattern(uid: string): Promise<UserSecurityPattern | null> {
  const path = `users/${uid}/private/security`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'security'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      patternHash: String(data.patternHash || ''),
      patternSalt: String(data.patternSalt || ''),
      hasPattern: Boolean(data.hasPattern),
      patternEnabled: Boolean(data.patternEnabled),
      updatedAt: data.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function saveMySecurityPattern(params: {
  uid: string;
  pattern: number[];
  enabled?: boolean;
}): Promise<UserSecurityPattern> {
  const { uid, pattern, enabled = true } = params;
  const path = `users/${uid}/private/security`;
  const { patternSalt, patternHash } = await hashPatternSequence(pattern);
  const payload = {
    patternHash,
    patternSalt,
    hasPattern: true,
    patternEnabled: enabled,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'security'), payload);
    return {
      patternHash,
      patternSalt,
      hasPattern: true,
      patternEnabled: enabled,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function setPatternEnabled(uid: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}/private/security`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'security'), {
      patternEnabled: enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export function getPatternSessionKey(uid: string): string {
  return `savoir_pattern_unlocked_${uid}`;
}

export function markPatternUnlockedInSession(uid: string): void {
  try {
    sessionStorage.setItem(getPatternSessionKey(uid), '1');
  } catch {
    // ignore sessionStorage quota/privacy errors
  }
}

export function isPatternUnlockedInSession(uid: string): boolean {
  try {
    return sessionStorage.getItem(getPatternSessionKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function clearPatternUnlockedInSession(uid: string): void {
  try {
    sessionStorage.removeItem(getPatternSessionKey(uid));
  } catch {
    // ignore
  }
}

export { toArrayBuffer, MIN_PATTERN_DOTS };
