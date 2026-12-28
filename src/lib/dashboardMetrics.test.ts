import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudentDashboardMetrics,
  computeTeacherDashboardMetrics,
  isSafeHttpsPhotoUrl,
} from './dashboardMetrics';
import type { Course, GamificationEntry, ScheduledSession } from '../types';
import type {
  BookingRequest,
  EscrowPayment,
  VokamHomework,
  VokamHomeworkSubmission,
  WhatsAppQueue,
} from '../types/vokam';

const baseCourse: Course = {
  id: 'c1',
  title: 'Mathématiques 3e',
  subject: 'Mathématiques',
  level: '3e',
  roomCode: 'MATH01',
  summary: 'Algèbre et géométrie',
  teacherId: 't1',
  teacherName: 'Prof. Paul',
  isPublished: true,
  simulationType: 'quadratic',
  imageKey: 'math',
};

test('isSafeHttpsPhotoUrl allows only https URLs', () => {
  assert.equal(isSafeHttpsPhotoUrl('https://lh3.googleusercontent.com/a/avatar'), 'https://lh3.googleusercontent.com/a/avatar');
  assert.equal(isSafeHttpsPhotoUrl('http://example.com/a.png'), null);
  assert.equal(isSafeHttpsPhotoUrl('javascript:alert(1)'), null);
  assert.equal(isSafeHttpsPhotoUrl('data:image/png;base64,abc'), null);
  assert.equal(isSafeHttpsPhotoUrl(''), null);
  assert.equal(isSafeHttpsPhotoUrl(null), null);
});

test('computeStudentDashboardMetrics aggregates XP, streak, badges, pending homework, and upcoming sessions', () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const sessions: ScheduledSession[] = [
    {
      id: 's-past',
      courseId: 'c1',
      teacherId: 't1',
      title: 'Séance passée',
      startIso: '2026-12-28T09:00:00Z',
      endIso: '2026-12-28T10:00:00Z',
      meetUri: '',
      calendarEventId: '',
      calendarHtmlLink: '',
    },
    {
      id: 's-next',
      courseId: 'c1',
      teacherId: 't1',
      title: 'Équations du 1er degré',
      startIso: '2026-12-28T15:00:00Z',
      endIso: '2026-12-28T16:00:00Z',
      meetUri: '',
      calendarEventId: '',
      calendarHtmlLink: '',
    },
  ];
  const homeworkItems: VokamHomework[] = [
    { id: 'hw1', title: 'Devoir 1', subject: 'Maths', dueDateIso: '2026-12-30' } as VokamHomework,
    { id: 'hw2', title: 'Devoir 2', subject: 'Maths', dueDateIso: '2026-12-29' } as VokamHomework,
  ];
  const submissions: VokamHomeworkSubmission[] = [
    { id: 'sub1', homeworkId: 'hw1', studentId: 'u1', status: 'graded', gradeOutOf20: 16 } as VokamHomeworkSubmission,
  ];
  const gamificationEntries: GamificationEntry[] = [
    { id: 'u1', courseId: 'c1', teacherId: 't1', studentId: 'u1', studentName: 'Aline', xp: 120, level: 2, studyMinutesTotal: 90, streakDays: 3, weeklyGoalMinutes: 120, weeklyMinutes: 60, lastActiveDate: '2026-12-28', badges: ['first_step', 'streak_3'] },
    { id: 'u1', courseId: 'c2', teacherId: 't1', studentId: 'u1', studentName: 'Aline', xp: 80, level: 1, studyMinutesTotal: 45, streakDays: 5, weeklyGoalMinutes: 120, weeklyMinutes: 40, lastActiveDate: '2026-12-28', badges: ['streak_3', 'xp_250'] },
  ];
  const bookings: BookingRequest[] = [
    { id: 'b1', status: 'accepted' } as BookingRequest,
    { id: 'b2', status: 'declined' } as BookingRequest,
  ];

  const metrics = computeStudentDashboardMetrics({
    enrolledCourses: [baseCourse],
    sessions,
    homeworkItems,
    submissions,
    gamificationEntries,
    bookings,
    nowMs: now,
  });

  assert.equal(metrics.enrolledCount, 1);
  assert.equal(metrics.upcomingSessions.length, 1);
  assert.equal(metrics.upcomingSessions[0].session.id, 's-next');
  assert.deepEqual(metrics.pendingHomework.map((h) => h.id), ['hw2']);
  assert.equal(metrics.submittedHomeworkCount, 1);
  assert.equal(metrics.gradedHomeworkCount, 1);
  assert.equal(metrics.totalXp, 200);
  assert.equal(metrics.bestStreak, 5);
  assert.equal(metrics.badgeCount, 3);
  assert.equal(metrics.activeBookingsCount, 1);
});

test('computeTeacherDashboardMetrics filters ungraded work, active queues, and held escrow', () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const queues: WhatsAppQueue[] = [
    {
      id: 'q1',
      status: 'active',
      recipients: [{ status: 'sent' }, { status: 'pending' }],
    } as WhatsAppQueue,
    {
      id: 'q2',
      status: 'active',
      recipients: [{ status: 'sent' }],
    } as WhatsAppQueue,
  ];
  const escrowPayments: EscrowPayment[] = [
    { id: 'e1', status: 'held', amountBlockedXaf: 15000 } as EscrowPayment,
    { id: 'e2', status: 'released', amountBlockedXaf: 10000 } as EscrowPayment,
    { id: 'e3', status: 'held', amountBlockedXaf: 5000 } as EscrowPayment,
  ];

  const metrics = computeTeacherDashboardMetrics({
    courses: [baseCourse, { ...baseCourse, id: 'c2', isPublished: false }],
    sessions: [],
    submissions: [
      { id: 's1', status: 'submitted', submittedAtMs: 200 } as VokamHomeworkSubmission,
      { id: 's2', status: 'graded', submittedAtMs: 100 } as VokamHomeworkSubmission,
      { id: 's3', status: 'submitted', submittedAtMs: 150 } as VokamHomeworkSubmission,
    ],
    bookings: [
      { id: 'b1', status: 'pending' } as BookingRequest,
      { id: 'b2', status: 'accepted' } as BookingRequest,
    ],
    queues,
    escrowPayments,
    nowMs: now,
  });

  assert.equal(metrics.classesCount, 2);
  assert.equal(metrics.publishedClassesCount, 1);
  assert.deepEqual(metrics.pendingToGrade.map((s) => s.id), ['s3', 's1']);
  assert.equal(metrics.openBookingsCount, 1);
  assert.equal(metrics.activeQueuesCount, 1);
  assert.equal(metrics.heldEscrowXaf, 20000);
});
