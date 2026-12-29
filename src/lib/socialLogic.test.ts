import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSocialStats,
  makeEdgeId,
  sanitizeCommentText,
  sortCommentsNewest,
} from './socialLogic';

test('makeEdgeId builds deterministic non-self edge IDs', () => {
  assert.equal(makeEdgeId('stu1', 'tea1'), 'stu1_tea1');
  assert.equal(makeEdgeId('u1', 'u1'), '');
  assert.equal(makeEdgeId('', 'tea1'), '');
});

test('computeSocialStats deduplicates edges and ignores self-follows', () => {
  const stats = computeSocialStats({
    targetUid: 'tea1',
    viewerUid: 'stu1',
    follows: [
      { id: 'stu1_tea1', followerUid: 'stu1', targetUid: 'tea1' },
      { id: 'stu1_tea1_dup', followerUid: 'stu1', targetUid: 'tea1' },
      { id: 'stu2_tea1', followerUid: 'stu2', targetUid: 'tea1' },
      { id: 'tea1_tea1', followerUid: 'tea1', targetUid: 'tea1' },
      { id: 'tea1_stu3', followerUid: 'tea1', targetUid: 'stu3' },
    ],
    likes: [
      { id: 'stu1_tea1', likerUid: 'stu1', targetUid: 'tea1' },
      { id: 'stu1_tea1_dup', likerUid: 'stu1', targetUid: 'tea1' },
      { id: 'stu3_tea1', likerUid: 'stu3', targetUid: 'tea1' },
      { id: 'tea1_tea1', likerUid: 'tea1', targetUid: 'tea1' },
    ],
  });

  assert.deepEqual(stats, {
    followersCount: 2,
    followingCount: 1,
    likesCount: 2,
    isFollowing: true,
    isLiked: true,
  });
});

test('sortCommentsNewest hides flagged comments and orders descending', () => {
  const sorted = sortCommentsNewest([
    { id: 'a', createdAtMs: 100 },
    { id: 'b', createdAtMs: 300, isHidden: true },
    { id: 'c', createdAtMs: 200 },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['c', 'a']);
});

test('sanitizeCommentText collapses whitespace and enforces max length', () => {
  assert.equal(sanitizeCommentText('  Super   cours ! \n Merci '), 'Super cours ! Merci');
  assert.equal(sanitizeCommentText('a'.repeat(50), 10).length, 10);
});
