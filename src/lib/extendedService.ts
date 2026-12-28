import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { sanitizeStringList, truncateText } from './validation';
import type {
  Assignment,
  AttendanceRecord,
  AttendanceSession,
  Enrollment,
  MessageKind,
  NotificationItem,
  NotificationKind,
  PersistedCourseMessage,
  ReactionKey,
  ScheduledSession,
  Submission,
  UserRole,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// -----------------------------------------------------------------------------
// Persistent Interactive Messages & Polls (/courses/{courseId}/messages)
// -----------------------------------------------------------------------------
export async function createPersistedMessage(input: {
  courseId: string;
  senderId: string;
  senderName: string;
  role: UserRole;
  kind: MessageKind;
  text: string;
  replyToId?: string | null;
  isAiGenerated?: boolean;
  poll?: { question: string; options: string[] };
}): Promise<string> {
  const id = makeId('msg');
  const path = `courses/${input.courseId}/messages/${id}`;

  const pollQuestion = input.kind === 'poll' ? truncateText(input.poll?.question || '', 240) : '';
  const pollOptions =
    input.kind === 'poll' ? sanitizeStringList(input.poll?.options || [], 5, 120) : [];
  const text = input.kind === 'poll' ? pollQuestion : truncateText(input.text, 800);

  if (!text || (input.kind === 'poll' && pollOptions.length < 2)) {
    throw new Error('Veuillez saisir un message valide (au moins 2 choix pour un sondage).');
  }

  try {
    await setDoc(doc(db, 'courses', input.courseId, 'messages', id), {
      courseId: input.courseId,
      senderId: input.senderId,
      senderName: truncateText(input.senderName, 80),
      role: input.role,
      kind: input.kind,
      text,
      pinned: input.kind === 'announcement' && input.role === 'teacher',
      answered: false,
      replyToId: (input.replyToId || '').slice(0, 128),
      ...(input.isAiGenerated ? { isAiGenerated: true } : {}),
      reactions: {},
      pollQuestion,
      pollOptions,
      pollVotes: {},
      pollClosed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMessageReaction(
  courseId: string,
  msg: PersistedCourseMessage,
  userId: string,
  reaction: ReactionKey
): Promise<void> {
  const path = `courses/${courseId}/messages/${msg.id}`;
  const currentMap: Record<string, string[]> = { ...(msg.reactions || {}) };
  const list = Array.isArray(currentMap[reaction]) ? [...currentMap[reaction]] : [];
  if (list.includes(userId)) {
    currentMap[reaction] = list.filter((uid) => uid !== userId);
  } else {
    currentMap[reaction] = [...list, userId].slice(0, 200);
  }
  try {
    await updateDoc(doc(db, 'courses', courseId, 'messages', msg.id), {
      reactions: currentMap,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function votePersistedPoll(
  courseId: string,
  msg: PersistedCourseMessage,
  userId: string,
  optionIndex: number
): Promise<void> {
  const path = `courses/${courseId}/messages/${msg.id}`;
  const nextVotes: Record<string, number> = { ...(msg.pollVotes || {}), [userId]: optionIndex };
  try {
    await updateDoc(doc(db, 'courses', courseId, 'messages', msg.id), {
      pollVotes: nextVotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMessageFlags(
  courseId: string,
  messageId: string,
  patch: Partial<Pick<PersistedCourseMessage, 'pinned' | 'pollClosed' | 'answered'>>
): Promise<void> {
  const path = `courses/${courseId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'messages', messageId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Scheduled Google Calendar Sessions (/courses/{courseId}/sessions)
// -----------------------------------------------------------------------------
export async function fetchScheduledSessions(courseId: string): Promise<ScheduledSession[]> {
  const path = `courses/${courseId}/sessions`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('courseId', '==', courseId), limit(50))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledSession, 'id'>) }))
      .sort((a, b) => a.startIso.localeCompare(b.startIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createScheduledSession(input: {
  courseId: string;
  teacherId: string;
  title: string;
  startIso: string;
  endIso: string;
  meetUri: string;
  calendarEventId: string;
  calendarHtmlLink: string;
}): Promise<string> {
  const id = makeId('ses');
  const path = `courses/${input.courseId}/sessions/${id}`;
  try {
    await setDoc(doc(db, 'courses', input.courseId, 'sessions', id), {
      courseId: input.courseId,
      teacherId: input.teacherId,
      title: truncateText(input.title, 140),
      startIso: input.startIso.slice(0, 40),
      endIso: input.endIso.slice(0, 40),
      meetUri: input.meetUri.trim().slice(0, 300),
      calendarEventId: input.calendarEventId.trim().slice(0, 200),
      calendarHtmlLink: input.calendarHtmlLink.trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteScheduledSession(courseId: string, sessionId: string): Promise<void> {
  const path = `courses/${courseId}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Attendance / Roll Call (/courses/{courseId}/attendance)
// -----------------------------------------------------------------------------
export async function fetchCourseEnrollments(
  courseId: string,
  teacherId: string,
  isAdmin: boolean
): Promise<Enrollment[]> {
  const path = `courses/${courseId}/enrollments`;
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('teacherId', '==', teacherId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAttendanceSessions(
  courseId: string,
  teacherId: string,
  isAdmin: boolean
): Promise<AttendanceSession[]> {
  const path = `courses/${courseId}/attendance`;
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('teacherId', '==', teacherId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceSession, 'id'>) }))
      .sort((a, b) => b.dateLabel.localeCompare(a.dateLabel));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAttendanceSession(input: {
  id?: string;
  courseId: string;
  teacherId: string;
  title: string;
  dateLabel: string;
  records: AttendanceRecord[];
}): Promise<string> {
  const id = input.id || makeId('att');
  const path = `courses/${input.courseId}/attendance/${id}`;
  const cleanRecords = input.records.slice(0, 100).map((r) => ({
    studentId: r.studentId.slice(0, 128),
    studentName: truncateText(r.studentName, 80),
    status: r.status,
  }));

  try {
    if (!input.id) {
      await setDoc(doc(db, 'courses', input.courseId, 'attendance', id), {
        courseId: input.courseId,
        teacherId: input.teacherId,
        title: truncateText(input.title, 120),
        dateLabel: truncateText(input.dateLabel, 40),
        records: cleanRecords,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'courses', input.courseId, 'attendance', id), {
        title: truncateText(input.title, 120),
        dateLabel: truncateText(input.dateLabel, 40),
        records: cleanRecords,
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Gradebook aggregator (one-time reads per course)
// -----------------------------------------------------------------------------
export async function fetchCourseGradebook(
  courseId: string,
  userId: string,
  isTeacherOfCourse: boolean,
  isAdmin: boolean
): Promise<{ assignments: Assignment[]; submissionsByAssignment: Record<string, Submission[]> }> {
  const asgPath = `courses/${courseId}/assignments`;
  try {
    const asgQuery = isAdmin
      ? query(collection(db, asgPath), limit(40))
      : isTeacherOfCourse
        ? query(collection(db, asgPath), where('teacherId', '==', userId), limit(40))
        : query(collection(db, asgPath), where('status', 'in', ['open', 'live', 'closed']), limit(40));

    const asgSnap = await getDocs(asgQuery);
    const assignments = asgSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Assignment, 'id'>),
    }));

    const submissionsByAssignment: Record<string, Submission[]> = {};
    await Promise.all(
      assignments.map(async (asg) => {
        const subPath = `courses/${courseId}/assignments/${asg.id}/submissions`;
        const subQ = isAdmin
          ? query(collection(db, subPath), limit(100))
          : isTeacherOfCourse
            ? query(collection(db, subPath), where('teacherId', '==', userId), limit(100))
            : query(collection(db, subPath), where('studentId', '==', userId), limit(5));
        const subSnap = await getDocs(subQ);
        submissionsByAssignment[asg.id] = subSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Submission, 'id'>),
        }));
      })
    );

    return { assignments, submissionsByAssignment };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, asgPath);
  }
}

// -----------------------------------------------------------------------------
// Notifications (/notifications)
// -----------------------------------------------------------------------------
export async function createNotification(input: {
  recipientId: string;
  courseId: string;
  actorId: string;
  actorName: string;
  kind: NotificationKind;
  title: string;
  body: string;
}): Promise<void> {
  const id = makeId('ntf');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientId: input.recipientId.slice(0, 128),
      courseId: input.courseId.slice(0, 128),
      actorId: input.actorId,
      actorName: truncateText(input.actorName, 80),
      kind: input.kind,
      title: truncateText(input.title, 140),
      body: truncateText(input.body, 300),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-blocking notification failure should log cleanly
    console.warn('Notification create warning:', path, error);
  }
}

export async function markNotificationRead(item: NotificationItem): Promise<void> {
  if (item.recipientId === 'all' || item.isRead) return;
  try {
    await updateDoc(doc(db, 'notifications', item.id), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${item.id}`);
  }
}
