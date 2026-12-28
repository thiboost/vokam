import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDatabaseId,
  resolveFirebaseConfig,
  type FirebaseClientConfig,
} from './firebaseConfigResolver';

const FALLBACK: FirebaseClientConfig = {
  apiKey: 'file-key',
  authDomain: 'file-proj.firebaseapp.com',
  projectId: 'file-proj',
  appId: '1:123:web:abc',
  firestoreDatabaseId: 'custom-db',
};

test('uses fallback config when env vars are missing or incomplete', () => {
  const empty = resolveFirebaseConfig({}, FALLBACK);
  assert.equal(empty.source, 'file');
  assert.equal(empty.config.projectId, 'file-proj');
  assert.equal(empty.databaseId, 'custom-db');

  const partial = resolveFirebaseConfig(
    { VITE_FIREBASE_API_KEY: 'env-key', VITE_FIREBASE_PROJECT_ID: 'env-proj' },
    FALLBACK
  );
  assert.equal(partial.source, 'file');
  assert.equal(partial.config.projectId, 'file-proj');
});

test('uses env config and defaults to (default) database when database ID is omitted', () => {
  const resolved = resolveFirebaseConfig(
    {
      VITE_FIREBASE_API_KEY: ' env-key ',
      VITE_FIREBASE_AUTH_DOMAIN: 'my-app.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'my-app',
      VITE_FIREBASE_APP_ID: '1:999:web:xyz',
      VITE_FIREBASE_STORAGE_BUCKET: 'my-app.firebasestorage.app',
    },
    FALLBACK
  );
  assert.equal(resolved.source, 'env');
  assert.equal(resolved.config.apiKey, 'env-key');
  assert.equal(resolved.config.projectId, 'my-app');
  assert.equal(resolved.config.storageBucket, 'my-app.firebasestorage.app');
  assert.equal(resolved.databaseId, undefined);
});

test('normalizes (default) and blank database IDs to undefined while keeping named IDs', () => {
  assert.equal(normalizeDatabaseId(undefined), undefined);
  assert.equal(normalizeDatabaseId(''), undefined);
  assert.equal(normalizeDatabaseId('   '), undefined);
  assert.equal(normalizeDatabaseId('(default)'), undefined);
  assert.equal(normalizeDatabaseId('vokam-prod'), 'vokam-prod');
});
