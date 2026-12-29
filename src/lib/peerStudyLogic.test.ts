import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPeerStudyGroupPayload,
  canDeleteStudyGroup,
  filterStudyGroups,
  findGroupByRoomCode,
  generatePeerRoomCode,
  isMemberOfStudyGroup,
  normalizeStudyRoomCode,
  sanitizeLeaveArrays,
} from './peerStudyLogic';
import type { StudyGroup } from '../types/vokam';

test('generatePeerRoomCode produces uppercase PAIR-XXXX code matching room rules', () => {
  const code = generatePeerRoomCode();
  assert.match(code, /^PAIR-[A-Z0-9]{4}$/);
  assert.equal(normalizeStudyRoomCode(' pair-ab 12! '), 'PAIR-AB12');
});

test('buildPeerStudyGroupPayload builds free privacy-safe peer study group with creator enrolled', () => {
  const payload = buildPeerStudyGroupPayload({
    creatorId: 'stu_1',
    creatorName: 'Amina  T.',
    title: '  Révision Maths BEPC  ',
    subject: 'Mathématiques',
    objective: 'Revoir les équations et factorisations ensemble',
    classLevel: '3e',
    system: 'francophone',
    maxStudents: 42,
    scheduleLabel: 'Samedi 15h',
    roomCode: 'pair-9x4k',
  });

  assert.equal(payload.isPeerLed, true);
  assert.equal(payload.teacherId, '');
  assert.equal(payload.teacherName, '');
  assert.equal(payload.creatorId, 'stu_1');
  assert.equal(payload.creatorName, 'Amina T.');
  assert.equal(payload.pricePerStudentXaf, 0);
  assert.equal(payload.maxStudents, 10);
  assert.deepEqual(payload.enrolledStudentIds, ['stu_1']);
  assert.deepEqual(payload.enrolledStudentNames, ['Amina T.']);
  assert.deepEqual(payload.waitlistStudentIds, []);
  assert.deepEqual(payload.parentWhatsappMap, {});
  assert.equal(payload.roomCode, 'PAIR-9X4K');
  assert.equal(payload.isOpen, true);
});

const SAMPLE_GROUPS: StudyGroup[] = [
  {
    id: 'g1',
    teacherId: '',
    teacherName: '',
    isPeerLed: true,
    creatorId: 'stu_1',
    creatorName: 'Amina',
    objective: 'Annales physique GCE',
    title: 'Club Physique Form 5',
    subject: 'Physique',
    classLevel: 'Form 5',
    system: 'anglophone',
    maxStudents: 6,
    enrolledStudentIds: ['stu_1', 'stu_2'],
    enrolledStudentNames: ['Amina', 'Boris'],
    waitlistStudentIds: [],
    pricePerStudentXaf: 0,
    scheduleLabel: 'Mar 18h',
    parentWhatsappMap: {},
    roomCode: 'PAIR-PH01',
    isOpen: true,
  },
  {
    id: 'g2',
    teacherId: 'tch_1',
    teacherName: 'M. Mbarga',
    title: 'Maths 3e encadré',
    subject: 'Mathématiques',
    classLevel: '3e',
    system: 'francophone',
    maxStudents: 6,
    enrolledStudentIds: ['stu_3'],
    enrolledStudentNames: ['Claire'],
    waitlistStudentIds: [],
    pricePerStudentXaf: 1500,
    scheduleLabel: 'Lun 17h',
    parentWhatsappMap: { stu_3: '+237600000000' },
    roomCode: 'GRP-301',
    isOpen: true,
  },
];

test('filterStudyGroups separates peer vs teacher groups and matches search terms', () => {
  assert.deepEqual(
    filterStudyGroups(SAMPLE_GROUPS, 'peer').map((g) => g.id),
    ['g1']
  );
  assert.deepEqual(
    filterStudyGroups(SAMPLE_GROUPS, 'teacher').map((g) => g.id),
    ['g2']
  );
  assert.deepEqual(
    filterStudyGroups(SAMPLE_GROUPS, 'all', 'annales').map((g) => g.id),
    ['g1']
  );
  assert.deepEqual(
    filterStudyGroups(SAMPLE_GROUPS, 'all', 'grp-301').map((g) => g.id),
    ['g2']
  );
});

test('findGroupByRoomCode matches normalized room code', () => {
  assert.equal(findGroupByRoomCode(SAMPLE_GROUPS, 'pair-ph01')?.id, 'g1');
  assert.equal(findGroupByRoomCode(SAMPLE_GROUPS, 'NOPE'), null);
});

test('membership and delete permissions respect peer creator, teacher owner, and admin', () => {
  assert.equal(isMemberOfStudyGroup(SAMPLE_GROUPS[0], 'stu_2'), true);
  assert.equal(isMemberOfStudyGroup(SAMPLE_GROUPS[0], 'stu_9'), false);

  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[0], 'stu_1', false), true);
  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[0], 'stu_2', false), false);
  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[0], 'tch_1', false), false);
  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[0], 'adm_1', true), true);

  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[1], 'tch_1', false), true);
  assert.equal(canDeleteStudyGroup(SAMPLE_GROUPS[1], 'stu_3', false), false);
});

test('sanitizeLeaveArrays removes matching student ID, name, and waitlist entry', () => {
  const res = sanitizeLeaveArrays(
    { ...SAMPLE_GROUPS[0], waitlistStudentIds: ['stu_2', 'stu_5'] },
    'stu_2'
  );
  assert.deepEqual(res.enrolledStudentIds, ['stu_1']);
  assert.deepEqual(res.enrolledStudentNames, ['Amina']);
  assert.deepEqual(res.waitlistStudentIds, ['stu_5']);
});
