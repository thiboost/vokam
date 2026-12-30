import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackUserProfile,
  classifyProfileSyncError,
  clearCachedUserProfile,
  getProfileSyncNotice,
  readCachedUserProfile,
  writeCachedUserProfile,
} from '../src/lib/profileSyncUtils.ts';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test('buildFallbackUserProfile always produces a valid non-empty name and role', () => {
  const blank = buildFallbackUserProfile({ uid: 'u1', displayName: '   ', email: 'paul@example.com' });
  assert.equal(blank.uid, 'u1');
  assert.equal(blank.displayName, 'paul');
  assert.equal(blank.role, 'student');

  const admin = buildFallbackUserProfile({ uid: 'a1', displayName: 'Paul Goliath', isAdmin: true });
  assert.equal(admin.role, 'teacher');

  const noMeta = buildFallbackUserProfile({ uid: 'u2', displayName: '', email: '' });
  assert.equal(noMeta.displayName, 'Utilisateur');
});

test('profile cache round-trips valid data and rejects mismatched UID or corrupted JSON', () => {
  const storage = makeMemoryStorage();
  writeCachedUserProfile({ uid: 'u1', displayName: 'Aminata', role: 'teacher' }, storage);
  assert.deepEqual(readCachedUserProfile('u1', storage), {
    uid: 'u1',
    displayName: 'Aminata',
    role: 'teacher',
  });
  assert.equal(readCachedUserProfile('u2', storage), null);

  storage.setItem('vokam_profile_cache_bad', '{broken');
  assert.equal(readCachedUserProfile('bad', storage), null);

  clearCachedUserProfile('u1', storage);
  assert.equal(readCachedUserProfile('u1', storage), null);
});

test('classifyProfileSyncError distinguishes offline, permission, and unknown errors', () => {
  assert.equal(
    classifyProfileSyncError(new Error("Could not reach Cloud Firestore backend. Backend didn't respond within 10 seconds.")),
    'offline'
  );
  assert.equal(classifyProfileSyncError({ code: 'unavailable', message: 'offline' }), 'offline');
  assert.equal(classifyProfileSyncError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }), 'permission');
  assert.equal(classifyProfileSyncError(new Error('unexpected failure')), 'unknown');
});

test('getProfileSyncNotice never emits the old generic dead-end message', () => {
  const offline = getProfileSyncNotice('offline');
  assert.equal(offline.tone, 'info');
  assert.ok(!offline.message.includes('Impossible de charger votre profil'));

  const unverified = getProfileSyncNotice('permission', { emailVerified: false });
  assert.equal(unverified.tone, 'info');
  assert.ok(!unverified.message.toLowerCase().includes('pas encore vérifiée'));
  assert.ok(unverified.message.includes('Réessayer'));

  const permVerified = getProfileSyncNotice('permission', { emailVerified: true });
  assert.equal(permVerified.tone, 'info');
  assert.ok(permVerified.message.includes('Réessayer'));
});
