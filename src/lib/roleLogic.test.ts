import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChildPinPayload,
  buildStudentDisplayName,
  formatChildSummary,
  hashChildPin,
  isChildOwnedByParent,
  parseStoredChildPinHash,
  resolveActorContext,
  shouldClearActiveChild,
  verifyChildPin,
} from './roleLogic';
import type { ChildProfile } from '../types/vokam';

const SAMPLE_CHILD: ChildProfile = {
  id: 'chd_1',
  parentUid: 'parent_123',
  firstName: 'Lucas',
  classLevel: '6ème',
  system: 'francophone',
  pinHash: 'abc123',
  parentWhatsapp: '+237690000000',
  preferredLang: 'fr',
  createdAtMs: 1700000000000,
};

describe('roleLogic - resolveActorContext', () => {
  it('grants full admin capabilities when admin is not previewing as student', () => {
    const ctx = resolveActorContext({
      isAdmin: true,
      isTeacherAccount: true,
      previewAsStudent: false,
      activeChild: SAMPLE_CHILD,
    });
    assert.equal(ctx.mode, 'admin');
    assert.equal(ctx.effectiveIsAdmin, true);
    assert.equal(ctx.effectiveRole, 'teacher');
    assert.equal(ctx.isStaffView, true);
    assert.equal(ctx.canViewAllChildren, true);
    assert.equal(ctx.canManageEscrowDisputes, true);
    assert.equal(ctx.canViewStudentLocations, true);
    assert.equal(ctx.canActivateChildProfile, false);
    assert.equal(ctx.activeChild, null);
  });

  it('drops admin and teacher privileges when previewing as student', () => {
    const ctx = resolveActorContext({
      isAdmin: true,
      isTeacherAccount: true,
      previewAsStudent: true,
      activeChild: null,
    });
    assert.equal(ctx.mode, 'student');
    assert.equal(ctx.effectiveIsAdmin, false);
    assert.equal(ctx.effectiveRole, 'student');
    assert.equal(ctx.isStaffView, false);
    assert.equal(ctx.canManageClasses, false);
    assert.equal(ctx.canGradeHomework, false);
    assert.equal(ctx.canViewAllChildren, false);
    assert.equal(ctx.canViewStudentLocations, false);
    assert.equal(ctx.canActivateChildProfile, true);
  });

  it('allows teacher account in teacher view to manage classes and view locations, not all children', () => {
    const ctx = resolveActorContext({
      isAdmin: false,
      isTeacherAccount: true,
      previewAsStudent: false,
      activeChild: null,
    });
    assert.equal(ctx.mode, 'teacher');
    assert.equal(ctx.effectiveRole, 'teacher');
    assert.equal(ctx.effectiveIsAdmin, false);
    assert.equal(ctx.canManageClasses, true);
    assert.equal(ctx.canGradeHomework, true);
    assert.equal(ctx.canViewStudentLocations, true);
    assert.equal(ctx.canViewAllChildren, false);
    assert.equal(ctx.canManageEscrowDisputes, false);
  });

  it('activates child mode for parent accounts or teachers previewing as student', () => {
    const ctx = resolveActorContext({
      isAdmin: false,
      isTeacherAccount: false,
      previewAsStudent: false,
      activeChild: SAMPLE_CHILD,
    });
    assert.equal(ctx.mode, 'child');
    assert.equal(ctx.effectiveRole, 'student');
    assert.equal(ctx.activeChild?.id, 'chd_1');
    assert.equal(ctx.canActivateChildProfile, true);
    assert.equal(ctx.canViewStudentLocations, false);
  });
});

describe('roleLogic - child identity & ownership helpers', () => {
  it('formats child summary cleanly', () => {
    assert.equal(formatChildSummary(SAMPLE_CHILD), 'Lucas · 6ème · FR');
    assert.equal(
      formatChildSummary({ firstName: 'Grace', classLevel: 'Form 5', system: 'anglophone' }),
      'Grace · Form 5 · EN'
    );
  });

  it('builds student display name using active child when set', () => {
    assert.equal(buildStudentDisplayName('Maman Paul', SAMPLE_CHILD), 'Lucas (6ème)');
    assert.equal(buildStudentDisplayName('Maman Paul', null), 'Maman Paul');
    assert.equal(buildStudentDisplayName('   ', null), 'Élève');
  });

  it('clears active child on logout or account switch', () => {
    assert.equal(shouldClearActiveChild('u1', null), true);
    assert.equal(shouldClearActiveChild('u1', 'u2'), true);
    assert.equal(shouldClearActiveChild('u1', 'u1'), false);
    assert.equal(shouldClearActiveChild(null, 'u1'), false);
  });

  it('checks parent ownership strictly', () => {
    assert.equal(isChildOwnedByParent(SAMPLE_CHILD, 'parent_123'), true);
    assert.equal(isChildOwnedByParent(SAMPLE_CHILD, 'other_user'), false);
    assert.equal(isChildOwnedByParent(null, 'parent_123'), false);
  });
});

describe('roleLogic - child PIN hashing (v2 salted + v1 legacy)', () => {
  it('produces and verifies salted v2 PIN hashes', async () => {
    const hash = await hashChildPin('4321', '0123456789abcdef');
    assert.ok(hash.startsWith('v2:0123456789abcdef:'));
    assert.equal(await verifyChildPin('4321', hash), true);
    assert.equal(await verifyChildPin('9999', hash), false);
    const parsed = parseStoredChildPinHash(hash);
    assert.equal(parsed.version, 'v2');
    assert.equal(parsed.saltHex, '0123456789abcdef');
  });

  it('remains compatible with legacy v1 hashes', async () => {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(buildChildPinPayload('2468'))
    );
    const legacyHex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    assert.equal(parseStoredChildPinHash(legacyHex).version, 'v1');
    assert.equal(await verifyChildPin('2468', legacyHex), true);
    assert.equal(await verifyChildPin('1111', legacyHex), false);
  });
});
