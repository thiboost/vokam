import type { EducationSystem } from './vokamConfig';
import type { StudyGroup } from '../types/vokam';

export type StudyGroupFilter = 'all' | 'peer' | 'teacher';

export function normalizeStudyRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

export function generatePeerRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `PAIR-${suffix}`;
}

export function clampText(raw: string, maxLen: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildPeerStudyGroupPayload(input: {
  creatorId: string;
  creatorName: string;
  title: string;
  subject: string;
  objective: string;
  classLevel: string;
  system: EducationSystem;
  maxStudents: number;
  scheduleLabel: string;
  roomCode?: string;
}): Omit<StudyGroup, 'id' | 'createdAt'> {
  const safeName = clampText(input.creatorName || 'Élève', 80) || 'Élève';
  const safeSubject = clampText(input.subject || 'Révisions', 80) || 'Révisions';
  const safeClass = clampText(input.classLevel || 'Tous niveaux', 40) || 'Tous niveaux';
  const fallbackTitle = `${safeSubject} — ${safeClass}`;
  const safeTitle = clampText(input.title, 140) || fallbackTitle;
  const safeObjective = clampText(input.objective, 240);
  const safeSchedule = clampText(input.scheduleLabel, 80) || 'Session libre';
  const safeMax = Math.min(10, Math.max(2, Math.round(Number(input.maxStudents) || 6)));
  const normalizedCode = normalizeStudyRoomCode(input.roomCode || '') || generatePeerRoomCode();

  return {
    teacherId: '',
    teacherName: '',
    isPeerLed: true,
    creatorId: input.creatorId,
    creatorName: safeName,
    objective: safeObjective,
    title: safeTitle.length >= 2 ? safeTitle : fallbackTitle,
    subject: safeSubject,
    classLevel: safeClass,
    system: input.system,
    maxStudents: safeMax,
    enrolledStudentIds: [input.creatorId],
    enrolledStudentNames: [safeName],
    waitlistStudentIds: [],
    pricePerStudentXaf: 0,
    scheduleLabel: safeSchedule,
    parentWhatsappMap: {},
    roomCode: normalizedCode.length >= 4 ? normalizedCode : generatePeerRoomCode(),
    isOpen: true,
  };
}

export function filterStudyGroups(
  groups: StudyGroup[],
  filter: StudyGroupFilter,
  queryText = ''
): StudyGroup[] {
  const q = queryText.trim().toLowerCase();
  return groups.filter((g) => {
    const isPeer = g.isPeerLed === true;
    if (filter === 'peer' && !isPeer) return false;
    if (filter === 'teacher' && isPeer) return false;
    if (!q) return true;
    const haystack = [
      g.title,
      g.subject,
      g.classLevel,
      g.roomCode,
      g.objective || '',
      g.creatorName || '',
      g.teacherName || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function findGroupByRoomCode(groups: StudyGroup[], rawCode: string): StudyGroup | null {
  const code = normalizeStudyRoomCode(rawCode);
  if (code.length < 4) return null;
  return groups.find((g) => normalizeStudyRoomCode(g.roomCode) === code) || null;
}

export function isMemberOfStudyGroup(group: StudyGroup, userId: string): boolean {
  if (!userId) return false;
  if (group.isPeerLed && group.creatorId === userId) return true;
  return Array.isArray(group.enrolledStudentIds) && group.enrolledStudentIds.includes(userId);
}

export function canDeleteStudyGroup(group: StudyGroup, userId: string, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!userId) return false;
  if (group.isPeerLed) return group.creatorId === userId;
  return Boolean(group.teacherId) && group.teacherId === userId;
}

export function sanitizeLeaveArrays(
  group: StudyGroup,
  userId: string
): { enrolledStudentIds: string[]; enrolledStudentNames: string[]; waitlistStudentIds: string[] } {
  const ids = Array.isArray(group.enrolledStudentIds) ? group.enrolledStudentIds : [];
  const names = Array.isArray(group.enrolledStudentNames) ? group.enrolledStudentNames : [];
  const waitlist = Array.isArray(group.waitlistStudentIds) ? group.waitlistStudentIds : [];

  const idx = ids.indexOf(userId);
  const nextIds = idx >= 0 ? ids.filter((_, i) => i !== idx) : [...ids];
  const nextNames = idx >= 0 ? names.filter((_, i) => i !== idx) : [...names];
  const nextWaitlist = waitlist.filter((id) => id !== userId);

  return {
    enrolledStudentIds: nextIds,
    enrolledStudentNames: nextNames,
    waitlistStudentIds: nextWaitlist,
  };
}
