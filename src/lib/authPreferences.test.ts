import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMEMBER_SESSION_KEY,
  readRememberSession,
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
  };
}

test('rememberSession defaults to false when unset', () => {
  const storage = createMemoryStorage();
  assert.equal(readRememberSession(storage), false);
});

test('writeRememberSession persists explicit opt-in and opt-out', () => {
  const storage = createMemoryStorage();
  writeRememberSession(true, storage);
  assert.equal(storage.getItem(REMEMBER_SESSION_KEY), 'true');
  assert.equal(readRememberSession(storage), true);

  writeRememberSession(false, storage);
  assert.equal(storage.getItem(REMEMBER_SESSION_KEY), 'false');
  assert.equal(readRememberSession(storage), false);
});

test('readRememberSession returns false for unexpected values', () => {
  assert.equal(readRememberSession(createMemoryStorage({ [REMEMBER_SESSION_KEY]: 'yes' })), false);
  assert.equal(readRememberSession(createMemoryStorage({ [REMEMBER_SESSION_KEY]: '1' })), false);
  assert.equal(readRememberSession(null), false);
});

test('shouldAutoAcceptCachedSession blocks cached sessions by default', () => {
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: false, hasExplicitSignIn: false }),
    false
  );
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: false, hasExplicitSignIn: true }),
    true
  );
  assert.equal(
    shouldAutoAcceptCachedSession({ rememberSession: true, hasExplicitSignIn: false }),
    true
  );
});
