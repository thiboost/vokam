import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQueueSnapshotForOwner } from './queueSnapshotGuard.ts';

const sampleQueue = JSON.stringify({
  id: 'q_1',
  teacherId: 'teacher-A',
  recipients: [{ id: 'r1', status: 'pending' }],
});

test('returns null for empty or malformed JSON', () => {
  assert.equal(parseQueueSnapshotForOwner(null, 'teacher-A'), null);
  assert.equal(parseQueueSnapshotForOwner('', 'teacher-A'), null);
  assert.equal(parseQueueSnapshotForOwner('{bad json', 'teacher-A'), null);
  assert.equal(parseQueueSnapshotForOwner('{"id":"q_1"}', 'teacher-A'), null);
});

test('returns queue when expectedOwnerId matches teacherId', () => {
  const result = parseQueueSnapshotForOwner(sampleQueue, 'teacher-A');
  assert.equal(result?.id, 'q_1');
  assert.equal(result?.teacherId, 'teacher-A');
});

test('blocks cross-account queue leakage when expectedOwnerId differs', () => {
  assert.equal(parseQueueSnapshotForOwner(sampleQueue, 'teacher-B'), null);
});

test('returns queue when no expectedOwnerId filter is supplied', () => {
  const result = parseQueueSnapshotForOwner(sampleQueue);
  assert.equal(result?.id, 'q_1');
});
