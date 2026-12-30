import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

export const WHATSAPP_REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '✅'] as const;
export type WhatsAppReactionEmoji = (typeof WHATSAPP_REACTIONS)[number];

export interface ConversationDoc {
  id: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  participantRoles?: Record<string, string>;
  title?: string;
  kind: 'direct' | 'group' | 'course';
  courseId?: string;
  lastMessageText: string;
  lastMessageSenderId?: string;
  lastMessageAtMs: number;
  createdAtMs: number;
}

export interface ConversationMessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  text: string;
  replyToId?: string | null;
  replyToSender?: string | null;
  replyToPreview?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
  reactions: Record<string, string[]>;
  createdAtMs: number;
}

export function buildDirectConversationId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  return `dm_${sorted[0]}_${sorted[1]}`.slice(0, 120);
}

export async function openOrCreateDirectConversation(params: {
  myUid: string;
  myName: string;
  myRole: string;
  peerUid: string;
  peerName: string;
  peerRole?: string;
}): Promise<string> {
  const convId = buildDirectConversationId(params.myUid, params.peerUid);
  const ref = doc(db, 'conversations', convId);
  let exists = false;
  try {
    const existing = await getDoc(ref);
    exists = existing.exists();
  } catch {
    exists = false;
  }
  if (exists) return convId;

  const now = Date.now();
  await setDoc(ref, {
    participantIds: [params.myUid, params.peerUid].sort(),
    participantNames: {
      [params.myUid]: params.myName.trim().slice(0, 80) || 'Utilisateur',
      [params.peerUid]: params.peerName.trim().slice(0, 80) || 'Utilisateur',
    },
    participantRoles: {
      [params.myUid]: params.myRole || 'student',
      [params.peerUid]: params.peerRole || 'student',
    },
    kind: 'direct',
    title: '',
    lastMessageText: '',
    lastMessageSenderId: '',
    lastMessageAtMs: now,
    createdAtMs: now,
    updatedAt: serverTimestamp(),
  });
  return convId;
}

export async function ensureCourseConversation(params: {
  courseId: string;
  courseTitle: string;
  myUid: string;
  myName: string;
  myRole: string;
  teacherId?: string;
  teacherName?: string;
}): Promise<string> {
  const convId = `course_${params.courseId}`.slice(0, 120);
  const ref = doc(db, 'conversations', convId);
  let existing: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existing = await getDoc(ref);
  } catch {
    existing = null;
  }
  const now = Date.now();
  if (!existing || !existing.exists()) {
    const participantIds = Array.from(
      new Set([params.myUid, ...(params.teacherId ? [params.teacherId] : [])])
    );
    const participantNames: Record<string, string> = {
      [params.myUid]: params.myName.trim().slice(0, 80) || 'Utilisateur',
    };
    if (params.teacherId && params.teacherName) {
      participantNames[params.teacherId] = params.teacherName.trim().slice(0, 80);
    }
    await setDoc(ref, {
      participantIds,
      participantNames,
      participantRoles: {
        [params.myUid]: params.myRole || 'student',
        ...(params.teacherId ? { [params.teacherId]: 'teacher' } : {}),
      },
      kind: 'course',
      courseId: params.courseId,
      title: params.courseTitle.trim().slice(0, 100),
      lastMessageText: '',
      lastMessageSenderId: '',
      lastMessageAtMs: now,
      createdAtMs: now,
      updatedAt: serverTimestamp(),
    });
  } else {
    const data = existing.data() as Partial<ConversationDoc>;
    const ids = Array.isArray(data.participantIds) ? data.participantIds : [];
    if (!ids.includes(params.myUid)) {
      await updateDoc(ref, {
        participantIds: [...ids, params.myUid],
        [`participantNames.${params.myUid}`]: params.myName.trim().slice(0, 80) || 'Utilisateur',
        updatedAt: serverTimestamp(),
      });
    }
  }
  return convId;
}

export function subscribeMyConversations(
  uid: string,
  onData: (list: ConversationDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationDoc, 'id'>),
        }))
        .sort((a, b) => (b.lastMessageAtMs || 0) - (a.lastMessageAtMs || 0));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeConversationMessages(
  convId: string,
  onData: (messages: ConversationMessageDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    orderBy('createdAtMs', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const raw = d.data() as Partial<ConversationMessageDoc>;
        return {
          id: d.id,
          senderId: raw.senderId || '',
          senderName: raw.senderName || 'Membre',
          senderRole: raw.senderRole || 'student',
          text: raw.text || '',
          replyToId: raw.replyToId || null,
          replyToSender: raw.replyToSender || null,
          replyToPreview: raw.replyToPreview || null,
          mediaUrl: raw.mediaUrl || null,
          mediaType: raw.mediaType || null,
          reactions: raw.reactions && typeof raw.reactions === 'object' ? raw.reactions : {},
          createdAtMs: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : Date.now(),
        };
      });
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function sendConversationMessage(params: {
  convId: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  text: string;
  replyTo?: { id: string; senderName: string; preview: string } | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 2000);
  const safeMediaUrl =
    params.mediaUrl && params.mediaUrl.startsWith('https://') ? params.mediaUrl : null;
  if (!cleanText && !safeMediaUrl) return;

  const now = Date.now();
  await addDoc(collection(db, 'conversations', params.convId, 'messages'), {
    senderId: params.senderId,
    senderName: params.senderName.trim().slice(0, 80) || 'Membre',
    senderRole: params.senderRole || 'student',
    text: cleanText,
    replyToId: params.replyTo?.id || null,
    replyToSender: params.replyTo?.senderName?.slice(0, 80) || null,
    replyToPreview: params.replyTo?.preview?.slice(0, 140) || null,
    mediaUrl: safeMediaUrl,
    mediaType: safeMediaUrl ? params.mediaType || 'image' : null,
    reactions: {},
    createdAtMs: now,
    createdAt: serverTimestamp(),
  });

  const preview =
    cleanText || (params.mediaType === 'video' ? '🎥 Vidéo' : '📷 Photo');
  await updateDoc(doc(db, 'conversations', params.convId), {
    lastMessageText: preview.slice(0, 120),
    lastMessageSenderId: params.senderId,
    lastMessageAtMs: now,
    updatedAt: serverTimestamp(),
  }).catch(() => {
    // Non-fatal if conversation summary update is delayed
  });
}

export async function toggleConversationReaction(params: {
  convId: string;
  messageId: string;
  emoji: string;
  userId: string;
  currentReactions: Record<string, string[]>;
}): Promise<void> {
  const existingUsers = Array.isArray(params.currentReactions[params.emoji])
    ? params.currentReactions[params.emoji]
    : [];
  const hasReacted = existingUsers.includes(params.userId);
  const nextUsers = hasReacted
    ? existingUsers.filter((id) => id !== params.userId)
    : Array.from(new Set([...existingUsers, params.userId]));

  const nextReactions: Record<string, string[]> = { ...params.currentReactions };
  if (nextUsers.length === 0) {
    delete nextReactions[params.emoji];
  } else {
    nextReactions[params.emoji] = nextUsers;
  }

  await updateDoc(doc(db, 'conversations', params.convId, 'messages', params.messageId), {
    reactions: nextReactions,
  });
}
