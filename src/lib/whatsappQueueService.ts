import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { parseQueueSnapshotForOwner } from './queueSnapshotGuard';
import { buildWhatsappUrl, formatFcfa, formatVokamDate } from './vokamConfig';
import type { QueueKind, WhatsAppQueue, WhatsAppQueueRecipient } from '../types/vokam';

const ACTIVE_QUEUE_CACHE_KEY = 'vokam_active_whatsapp_queue';

export function buildParentRelationLabel(
  studentName: string,
  relation: string,
  lang: 'fr' | 'en'
): string {
  const rel = (relation || '').trim().toLowerCase();
  if (lang === 'en') {
    if (rel.includes('maman') || rel.includes('mother') || rel.includes('mom')) {
      return `${studentName}'s mother`;
    }
    if (rel.includes('papa') || rel.includes('father') || rel.includes('dad')) {
      return `${studentName}'s father`;
    }
    return `${studentName}'s parent`;
  }
  if (rel.includes('maman') || rel.includes('mother') || rel.includes('mère')) {
    return `la maman de ${studentName}`;
  }
  if (rel.includes('papa') || rel.includes('father') || rel.includes('père')) {
    return `le papa de ${studentName}`;
  }
  return `le parent de ${studentName}`;
}

export function buildSessionReportMessage(input: {
  lang: 'fr' | 'en';
  studentName: string;
  subject: string;
  joinedAt: number;
  startedAt: number;
  endedAt: number;
  realMinutes: number;
  topicCovered: string;
  homeworkText: string;
  homeworkDueDate: string;
  quizCount: number;
  amountBlockedXaf: number;
  amountProratedXaf: number;
  amountToRefundXaf: number;
  trackingUrl: string;
}): string {
  const locale = input.lang;
  const arrTime = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(input.joinedAt || input.startedAt));
  const startTime = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(input.startedAt));
  const endTime = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(input.endedAt));

  if (locale === 'en') {
    return [
      `Hello, here is ${input.studentName}'s Vokam lesson report:`,
      `Subject: ${input.subject}`,
      `Arrival: ${arrTime} | Lesson: ${startTime} - ${endTime}`,
      `Actual time taught: ${input.realMinutes} min`,
      input.topicCovered ? `Covered today: ${input.topicCovered}` : '',
      input.homeworkText
        ? `Homework: ${input.homeworkText}${input.homeworkDueDate ? ` (due ${input.homeworkDueDate})` : ''}`
        : '',
      input.quizCount > 0 ? `End-of-lesson quiz: ${input.quizCount} question(s)` : '',
      `Blocked: ${formatFcfa(input.amountBlockedXaf, 'en')} | Released: ${formatFcfa(input.amountProratedXaf, 'en')}${input.amountToRefundXaf > 0 ? ` | To refund: ${formatFcfa(input.amountToRefundXaf, 'en')}` : ''}`,
      input.trackingUrl ? `Follow-up page (summary, audio & board photos): ${input.trackingUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Bonjour, voici le compte rendu Vokam de ${input.studentName} :`,
    `Matière : ${input.subject}`,
    `Arrivée : ${arrTime} | Cours : ${startTime} - ${endTime}`,
    `Durée réelle enseignée : ${input.realMinutes} min`,
    input.topicCovered ? `Ce qui a été vu : ${input.topicCovered}` : '',
    input.homeworkText
      ? `Devoir : ${input.homeworkText}${input.homeworkDueDate ? ` (pour le ${input.homeworkDueDate})` : ''}`
      : '',
    input.quizCount > 0 ? `Quiz de fin : ${input.quizCount} question(s)` : '',
    `Bloqué : ${formatFcfa(input.amountBlockedXaf, 'fr')} | Libéré : ${formatFcfa(input.amountProratedXaf, 'fr')}${input.amountToRefundXaf > 0 ? ` | À rembourser : ${formatFcfa(input.amountToRefundXaf, 'fr')}` : ''}`,
    input.trackingUrl ? `Lien de suivi (fiche, audio & photos du tableau) : ${input.trackingUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildAbsenceMessage(input: {
  lang: 'fr' | 'en';
  studentName: string;
  subject: string;
  proposedSlot: string;
}): string {
  if (input.lang === 'en') {
    return `Hello, ${input.studentName}'s ${input.subject} lesson on Vokam could not start within 10 minutes of the scheduled time. It is marked absent with nothing to pay. We sincerely apologize and propose rescheduling to: ${input.proposedSlot}. Please reply to confirm.`;
  }
  return `Bonjour, le cours de ${input.subject} pour ${input.studentName} sur Vokam n'a pas démarré 10 minutes après l'heure prévue. La séance est marquée absente et rien ne vous est facturé. Toutes nos excuses : nous vous proposons un report au ${input.proposedSlot}.`;
}

export function buildHomeworkQueueMessage(input: {
  lang: 'fr' | 'en';
  studentName: string;
  title: string;
  subject: string;
  dueDateIso: string;
}): string {
  const due = formatVokamDate(input.dueDateIso, input.lang);
  if (input.lang === 'en') {
    return `Hello, a new Vokam homework has been assigned to ${input.studentName}: "${input.title}" (${input.subject}). Deadline: ${due}. Thank you for following up at home.`;
  }
  return `Bonjour, un nouveau devoir Vokam a été donné à ${input.studentName} : « ${input.title} » (${input.subject}). Date limite : ${due}. Merci de votre suivi.`;
}

export function buildExamResultQueueMessage(input: {
  lang: 'fr' | 'en';
  studentName: string;
  examTitle: string;
  scoreOutOf20: number;
  passed: boolean;
  certCode?: string;
}): string {
  if (input.lang === 'en') {
    return input.passed
      ? `Hello, congratulations! ${input.studentName} passed the Vokam exam "${input.examTitle}" with ${input.scoreOutOf20}/20.${input.certCode ? ` Certificate code: ${input.certCode}` : ''}`
      : `Hello, ${input.studentName} completed the Vokam exam "${input.examTitle}" with ${input.scoreOutOf20}/20. A catch-up session is recommended before retaking.`;
  }
  return input.passed
    ? `Bonjour, félicitations ! ${input.studentName} a réussi l'examen Vokam « ${input.examTitle} » avec ${input.scoreOutOf20}/20.${input.certCode ? ` Code certificat : ${input.certCode}` : ''}`
    : `Bonjour, ${input.studentName} a obtenu ${input.scoreOutOf20}/20 à l'examen Vokam « ${input.examTitle} ». Une séance de rattrapage est proposée.`;
}

export function saveQueueSnapshotLocally(queue: WhatsAppQueue | null): void {
  try {
    if (!queue) {
      localStorage.removeItem(ACTIVE_QUEUE_CACHE_KEY);
    } else {
      localStorage.setItem(ACTIVE_QUEUE_CACHE_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadQueueSnapshotLocally(expectedOwnerId?: string): WhatsAppQueue | null {
  try {
    return parseQueueSnapshotForOwner(localStorage.getItem(ACTIVE_QUEUE_CACHE_KEY), expectedOwnerId);
  } catch {
    return null;
  }
}

export async function createWhatsAppQueue(input: {
  kind: QueueKind;
  title: string;
  teacherId: string;
  teacherName: string;
  sessionId?: string;
  recipients: WhatsAppQueueRecipient[];
}): Promise<WhatsAppQueue> {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();
  // Deduplicate by studentId + phone so the same parent never receives twice for the same queue
  const seen = new Set<string>();
  const uniqueRecipients = input.recipients.filter((r) => {
    const key = `${r.studentId}|${r.phone.replace(/[^0-9]/g, '')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const queue: WhatsAppQueue = {
    id,
    kind: input.kind,
    title: input.title,
    teacherId: input.teacherId,
    teacherName: input.teacherName,
    sessionId: input.sessionId || '',
    recipients: uniqueRecipients,
    status: uniqueRecipients.length === 0 ? 'completed' : 'active',
    createdAtMs: now,
    updatedAtMs: now,
  };

  saveQueueSnapshotLocally(queue);
  try {
    await setDoc(doc(db, 'whatsappQueues', id), queue);
  } catch {
    // Queue remains usable and safely resumes from local cache
  }
  return queue;
}

export async function updateWhatsAppQueue(queue: WhatsAppQueue): Promise<WhatsAppQueue> {
  const allSent = queue.recipients.every((r) => r.status === 'sent');
  const next: WhatsAppQueue = {
    ...queue,
    status: allSent ? 'completed' : 'active',
    updatedAtMs: Date.now(),
  };
  saveQueueSnapshotLocally(allSent ? null : next);
  try {
    await updateDoc(doc(db, 'whatsappQueues', queue.id), {
      recipients: next.recipients,
      status: next.status,
      updatedAtMs: next.updatedAtMs,
    });
  } catch {
    // Keep cache updated so progress is never lost
  }
  return next;
}

export async function fetchMyWhatsAppQueues(teacherId: string): Promise<WhatsAppQueue[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'whatsappQueues'), where('teacherId', '==', teacherId), limit(40))
    );
    return snap.docs
      .map((d) => d.data() as WhatsAppQueue)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    const cached = loadQueueSnapshotLocally();
    return cached && cached.teacherId === teacherId ? [cached] : [];
  }
}

export async function fetchAllWhatsAppQueuesForAdmin(): Promise<WhatsAppQueue[]> {
  try {
    const snap = await getDocs(query(collection(db, 'whatsappQueues'), limit(100)));
    return snap.docs
      .map((d) => d.data() as WhatsAppQueue)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function fetchWhatsAppQueueById(id: string): Promise<WhatsAppQueue | null> {
  try {
    const snap = await getDoc(doc(db, 'whatsappQueues', id));
    return snap.exists() ? (snap.data() as WhatsAppQueue) : null;
  } catch {
    return null;
  }
}

export function getRecipientWhatsappHref(recipient: WhatsAppQueueRecipient): string {
  return buildWhatsappUrl(recipient.phone, recipient.message);
}

export function isQueueOverdue24h(queue: WhatsAppQueue): boolean {
  if (queue.status === 'completed') return false;
  const hasUnsent = queue.recipients.some((r) => r.status !== 'sent');
  return hasUnsent && Date.now() - queue.createdAtMs > 24 * 60 * 60 * 1000;
}
