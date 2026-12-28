import type { Course, GamificationEntry, ScheduledSession } from '../types';
import type {
  BookingRequest,
  EscrowPayment,
  VokamHomework,
  VokamHomeworkSubmission,
  WhatsAppQueue,
} from '../types/vokam';

export interface StudentDashboardMetrics {
  enrolledCount: number;
  upcomingSessions: Array<{ session: ScheduledSession; course: Course | undefined }>;
  pendingHomework: VokamHomework[];
  submittedHomeworkCount: number;
  gradedHomeworkCount: number;
  totalXp: number;
  bestStreak: number;
  badgeCount: number;
  activeBookingsCount: number;
}

export interface TeacherDashboardMetrics {
  classesCount: number;
  publishedClassesCount: number;
  upcomingSessions: Array<{ session: ScheduledSession; course: Course | undefined }>;
  pendingToGrade: VokamHomeworkSubmission[];
  openBookingsCount: number;
  activeQueuesCount: number;
  heldEscrowXaf: number;
}

export function isSafeHttpsPhotoUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getUpcomingSessions(
  sessions: ScheduledSession[],
  courses: Course[],
  nowMs: number,
  maxItems = 5
): Array<{ session: ScheduledSession; course: Course | undefined }> {
  const courseMap = new Map<string, Course>(courses.map((c) => [c.id, c]));
  const cutoff = nowMs - 15 * 60 * 1000;
  return sessions
    .filter((s) => {
      const endMs = Date.parse(s.endIso || s.startIso);
      const startMs = Date.parse(s.startIso);
      if (Number.isNaN(startMs)) return false;
      return (Number.isNaN(endMs) ? startMs : endMs) >= cutoff;
    })
    .sort((a, b) => a.startIso.localeCompare(b.startIso))
    .slice(0, maxItems)
    .map((session) => ({ session, course: courseMap.get(session.courseId) }));
}

export function computeStudentDashboardMetrics(input: {
  enrolledCourses: Course[];
  sessions: ScheduledSession[];
  homeworkItems: VokamHomework[];
  submissions: VokamHomeworkSubmission[];
  gamificationEntries: GamificationEntry[];
  bookings: BookingRequest[];
  nowMs: number;
}): StudentDashboardMetrics {
  const submittedIds = new Set(input.submissions.map((s) => s.homeworkId));
  const pendingHomework = input.homeworkItems
    .filter((hw) => !submittedIds.has(hw.id))
    .sort((a, b) => (a.dueDateIso || '9999').localeCompare(b.dueDateIso || '9999'));

  const gradedHomeworkCount = input.submissions.filter(
    (s) => s.status === 'graded' || typeof s.gradeOutOf20 === 'number'
  ).length;

  let totalXp = 0;
  let bestStreak = 0;
  const uniqueBadges = new Set<string>();
  for (const entry of input.gamificationEntries) {
    totalXp += Number.isFinite(entry.xp) ? Math.max(0, entry.xp) : 0;
    if (Number.isFinite(entry.streakDays) && entry.streakDays > bestStreak) {
      bestStreak = entry.streakDays;
    }
    for (const b of entry.badges || []) {
      uniqueBadges.add(b);
    }
  }

  const activeBookingsCount = input.bookings.filter(
    (b) => b.status === 'pending' || b.status === 'accepted'
  ).length;

  return {
    enrolledCount: input.enrolledCourses.length,
    upcomingSessions: getUpcomingSessions(input.sessions, input.enrolledCourses, input.nowMs),
    pendingHomework,
    submittedHomeworkCount: input.submissions.length,
    gradedHomeworkCount,
    totalXp,
    bestStreak,
    badgeCount: uniqueBadges.size,
    activeBookingsCount,
  };
}

export function computeTeacherDashboardMetrics(input: {
  courses: Course[];
  sessions: ScheduledSession[];
  submissions: VokamHomeworkSubmission[];
  bookings: BookingRequest[];
  queues: WhatsAppQueue[];
  escrowPayments: EscrowPayment[];
  nowMs: number;
}): TeacherDashboardMetrics {
  const pendingToGrade = input.submissions
    .filter((s) => s.status === 'submitted')
    .sort((a, b) => (a.submittedAtMs || 0) - (b.submittedAtMs || 0));

  const openBookingsCount = input.bookings.filter(
    (b) => b.status === 'pending'
  ).length;

  const activeQueuesCount = input.queues.filter(
    (q) => q.status === 'active' && q.recipients.some((r) => r.status !== 'sent')
  ).length;

  const heldEscrowXaf = input.escrowPayments
    .filter((p) => p.status === 'held')
    .reduce((sum, p) => sum + (Number.isFinite(p.amountBlockedXaf) ? Math.max(0, p.amountBlockedXaf) : 0), 0);

  return {
    classesCount: input.courses.length,
    publishedClassesCount: input.courses.filter((c) => c.isPublished).length,
    upcomingSessions: getUpcomingSessions(input.sessions, input.courses, input.nowMs),
    pendingToGrade,
    openBookingsCount,
    activeQueuesCount,
    heldEscrowXaf,
  };
}

export function formatSessionSlot(startIso: string, lang: 'fr' | 'en'): string {
  const ms = Date.parse(startIso);
  if (Number.isNaN(ms)) return startIso;
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return startIso;
  }
}
