import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMEMBER_SESSION_KEY,
  clearLastActiveTab,
  consumePostLoginIntent,
  readLastActiveTab,
  readRememberSession,
  saveLastActiveTab,
  savePostLoginIntent,
  shouldAutoAcceptCachedSession,
  writeRememberSession,
  type MinimalStorage,
} from './authPreferences';

function createMemoryStorage(initial: Record<string, string> = {}): MinimalStorage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

test('rememberSession defaults to true when unset so reloads stay connected', () => {
  const storage = createMemoryStorage();
  assert.equal(readRememberSession(storage), true);
  assert.equal(readRememberSession(null), true);
});

test('writeRememberSession persists explicit opt-out and opt-in', () => {
  const storage = createMemoryStorage();
  writeRememberSession(false, storage);
  assert.equal(storage.getItem(REMEMBER_SESSION_KEY), 'false');
  assert.equal(readRememberSession(storage), false);

  writeRememberSession(true, storage);
  assert.equal(storage.getItem(REMEMBER_SESSION_KEY), 'true');
  assert.equal(readRememberSession(storage), true);
});

test('shouldAutoAcceptCachedSession accepts cached sessions when rememberSession is true', () => {
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: true, hasExplicitSignIn: false }),
    true
  );
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: false, hasExplicitSignIn: false }),
    false
  );
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: false, hasExplicitSignIn: true }),
    true
  );
});

test('post-login intent is saved and consumed once', () => {
  const storage = createMemoryStorage();
  savePostLoginIntent({ tab: 'trainings', category: 'coding' }, storage);
  assert.deepEqual(consumePostLoginIntent(storage), { tab: 'trainings', category: 'coding' });
  assert.equal(consumePostLoginIntent(storage), null);
});

test('last active tab persists per user and can be cleared', () => {
  const storage = createMemoryStorage();
  saveLastActiveTab('u1', 'trainings', storage);
  saveLastActiveTab('u2', 'tutoring', storage);
  assert.equal(readLastActiveTab('u1', storage), 'trainings');
  assert.equal(readLastActiveTab('u2', storage), 'tutoring');
  clearLastActiveTab('u1', storage);
  assert.equal(readLastActiveTab('u1', storage), null);
  assert.equal(readLastActiveTab('u2', storage), 'tutoring');
});
