import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_AI_HISTORY_PREFIX,
  appendLocalMessage,
  clearLocalConversationsForUser,
  countLocalConversationsForUser,
  readLocalCourseMessages,
  toggleLocalReaction,
  updateLocalMessageFlags,
  voteLocalPoll,
  type LocalStorageLike,
} from './localChatStore';

function makeStorage(): LocalStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
  };
}

test('local discussions isolate data per user and course', () => {
  const storage = makeStorage();
  appendLocalMessage('u1', 'c1', { senderId: 'u1', senderName: 'Aline', role: 'student', kind: 'text', text: 'Bonjour' }, storage);
  appendLocalMessage('u2', 'c1', { senderId: 'u2', senderName: 'Paul', role: 'student', kind: 'text', text: 'Privé' }, storage);

  assert.equal(readLocalCourseMessages('u1', 'c1', storage).length, 1);
  assert.equal(readLocalCourseMessages('u1', 'c1', storage)[0].text, 'Bonjour');
  assert.equal(readLocalCourseMessages('u2', 'c1', storage)[0].text, 'Privé');
  assert.equal(readLocalCourseMessages('u1', 'c2', storage).length, 0);
});

test('local reactions, pins, and poll votes update deterministically', () => {
  const storage = makeStorage();
  const { created } = appendLocalMessage(
    'u1',
    'c1',
    {
      senderId: 'u1',
      senderName: 'Prof',
      role: 'teacher',
      kind: 'poll',
      text: 'Quiz vendredi ?',
      poll: { question: 'Quiz vendredi ?', options: ['Oui', 'Non'] },
    },
    storage
  );

  toggleLocalReaction('u1', 'c1', created.id, 'u1', 'like', storage);
  let msgs = readLocalCourseMessages('u1', 'c1', storage);
  assert.deepEqual(msgs[0].reactions.like, ['u1']);

  toggleLocalReaction('u1', 'c1', created.id, 'u1', 'like', storage);
  msgs = readLocalCourseMessages('u1', 'c1', storage);
  assert.deepEqual(msgs[0].reactions.like, []);

  voteLocalPoll('u1', 'c1', created.id, 'u1', 0, storage);
  updateLocalMessageFlags('u1', 'c1', created.id, { pinned: true, pollClosed: true }, storage);
  msgs = readLocalCourseMessages('u1', 'c1', storage);
  assert.equal(msgs[0].pollVotes.u1, 0);
  assert.equal(msgs[0].pinned, true);
  assert.equal(msgs[0].pollClosed, true);
});

test('count and clear local conversations remove only target user data', () => {
  const storage = makeStorage();
  appendLocalMessage('u1', 'c1', { senderId: 'u1', senderName: 'Aline', role: 'student', kind: 'text', text: 'M1' }, storage);
  appendLocalMessage('u2', 'c1', { senderId: 'u2', senderName: 'Paul', role: 'student', kind: 'text', text: 'M2' }, storage);
  storage.setItem(`${LOCAL_AI_HISTORY_PREFIX}u1`, JSON.stringify([{ id: '1', role: 'user', text: 'hi' }]));

  assert.deepEqual(countLocalConversationsForUser('u1', storage), {
    discussionMessages: 1,
    aiMessages: 1,
  });

  clearLocalConversationsForUser('u1', storage);
  assert.deepEqual(countLocalConversationsForUser('u1', storage), {
    discussionMessages: 0,
    aiMessages: 0,
  });
  assert.equal(readLocalCourseMessages('u2', 'c1', storage).length, 1);
});
