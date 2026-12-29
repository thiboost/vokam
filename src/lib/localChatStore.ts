import type { ChatMessage, MessageKind, ReactionKey, UserRole } from '../types';

export const LOCAL_DISCUSSION_PREFIX = 'vokam_discussions_';
export const LOCAL_AI_HISTORY_PREFIX = 'vokam_ai_history_';
const MAX_MESSAGES_PER_COURSE = 200;

export interface LocalStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
  length?: number;
  key?: (index: number) => string | null;
}

export interface StoredLocalMessage {
  id: string;
  courseId: string;
  senderId: string;
  senderName: string;
  role: UserRole;
  kind: MessageKind;
  text: string;
  pinned: boolean;
  answered: boolean;
  replyToId: string | null;
  isAiGenerated: boolean;
  reactions: Partial<Record<ReactionKey, string[]>>;
  pollQuestion: string | null;
  pollOptions: string[];
  pollVotes: Record<string, number>;
  pollClosed: boolean;
  createdAtMs: number;
}

function getStorage(storage?: LocalStorageLike | null): LocalStorageLike | null {
  if (storage !== undefined) return storage;
  return typeof window !== 'undefined' ? window.localStorage : null;
}

export function getDiscussionStorageKey(userId: string, courseId: string): string {
  return `${LOCAL_DISCUSSION_PREFIX}${userId || 'anon'}_${courseId}`;
}

export function readLocalCourseMessages(
  userId: string,
  courseId: string,
  storage?: LocalStorageLike | null
): StoredLocalMessage[] {
  const target = getStorage(storage);
  if (!target || !courseId) return [];
  try {
    const raw = target.getItem(getDiscussionStorageKey(userId, courseId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StoredLocalMessage => Boolean(item && typeof item.id === 'string' && typeof item.text === 'string'))
      .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  } catch {
    return [];
  }
}

export function writeLocalCourseMessages(
  userId: string,
  courseId: string,
  messages: StoredLocalMessage[],
  storage?: LocalStorageLike | null
): StoredLocalMessage[] {
  const target = getStorage(storage);
  const trimmed = messages
    .slice()
    .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0))
    .slice(-MAX_MESSAGES_PER_COURSE);
  if (target && courseId) {
    try {
      target.setItem(getDiscussionStorageKey(userId, courseId), JSON.stringify(trimmed));
    } catch {
      // ignore quota errors
    }
  }
  return trimmed;
}

export function appendLocalMessage(
  userId: string,
  courseId: string,
  payload: {
    id?: string;
    senderId: string;
    senderName: string;
    role: UserRole;
    kind: MessageKind;
    text: string;
    replyToId?: string | null;
    isAiGenerated?: boolean;
    poll?: { question: string; options: string[] };
    nowMs?: number;
  },
  storage?: LocalStorageLike | null
): { messages: StoredLocalMessage[]; created: StoredLocalMessage } {
  const existing = readLocalCourseMessages(userId, courseId, storage);
  const cleanOptions = payload.poll?.options.map((o) => o.trim()).filter(Boolean).slice(0, 6) || [];
  const created: StoredLocalMessage = {
    id: payload.id || `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    courseId,
    senderId: payload.senderId,
    senderName: payload.senderName.trim().slice(0, 80) || 'Participant',
    role: payload.role,
    kind: payload.kind,
    text: payload.text.trim().slice(0, 1200),
    pinned: payload.kind === 'announcement',
    answered: false,
    replyToId: payload.replyToId || null,
    isAiGenerated: Boolean(payload.isAiGenerated),
    reactions: {},
    pollQuestion: payload.kind === 'poll' ? (payload.poll?.question || payload.text).trim().slice(0, 300) : null,
    pollOptions: payload.kind === 'poll' ? cleanOptions : [],
    pollVotes: {},
    pollClosed: false,
    createdAtMs: payload.nowMs ?? Date.now(),
  };
  const messages = writeLocalCourseMessages(userId, courseId, [...existing, created], storage);
  return { messages, created };
}

export function toggleLocalReaction(
  userId: string,
  courseId: string,
  messageId: string,
  actorId: string,
  reaction: ReactionKey,
  storage?: LocalStorageLike | null
): StoredLocalMessage[] {
  const existing = readLocalCourseMessages(userId, courseId, storage);
  const next = existing.map((m) => {
    if (m.id !== messageId) return m;
    const current = Array.isArray(m.reactions?.[reaction]) ? [...(m.reactions[reaction] as string[])] : [];
    const idx = current.indexOf(actorId);
    if (idx >= 0) current.splice(idx, 1);
    else current.push(actorId);
    return {
      ...m,
      reactions: {
        ...m.reactions,
        [reaction]: current,
      },
    };
  });
  return writeLocalCourseMessages(userId, courseId, next, storage);
}

export function updateLocalMessageFlags(
  userId: string,
  courseId: string,
  messageId: string,
  patch: Partial<Pick<StoredLocalMessage, 'pinned' | 'answered' | 'pollClosed'>>,
  storage?: LocalStorageLike | null
): StoredLocalMessage[] {
  const existing = readLocalCourseMessages(userId, courseId, storage);
  const next = existing.map((m) => (m.id === messageId ? { ...m, ...patch } : m));
  return writeLocalCourseMessages(userId, courseId, next, storage);
}

export function voteLocalPoll(
  userId: string,
  courseId: string,
  messageId: string,
  voterId: string,
  optionIndex: number,
  storage?: LocalStorageLike | null
): StoredLocalMessage[] {
  const existing = readLocalCourseMessages(userId, courseId, storage);
  const next = existing.map((m) => {
    if (m.id !== messageId || m.kind !== 'poll' || m.pollClosed) return m;
    if (optionIndex < 0 || optionIndex >= m.pollOptions.length) return m;
    return {
      ...m,
      pollVotes: {
        ...(m.pollVotes || {}),
        [voterId]: optionIndex,
      },
    };
  });
  return writeLocalCourseMessages(userId, courseId, next, storage);
}

export function toChatMessages(records: StoredLocalMessage[]): ChatMessage[] {
  return records.map((m) => {
    const pollOptions =
      m.kind === 'poll'
        ? m.pollOptions.map((optText, idx) => ({
            id: `opt-${idx}`,
            text: optText,
            voterIds: Object.entries(m.pollVotes || {})
              .filter(([, voteIdx]) => voteIdx === idx)
              .map(([uid]) => uid),
          }))
        : [];
    return {
      id: m.id,
      clientId: m.senderId,
      userId: m.senderId,
      senderName: m.senderName,
      role: m.role,
      kind: m.kind,
      text: m.text,
      pinned: m.pinned,
      answered: m.answered,
      replyToId: m.replyToId || null,
      isAiGenerated: Boolean(m.isAiGenerated),
      reactions: m.reactions || {},
      poll:
        m.kind === 'poll'
          ? {
              question: m.pollQuestion || m.text,
              options: pollOptions,
              closed: m.pollClosed,
            }
          : null,
      createdAt: m.createdAtMs,
    };
  });
}

export function countLocalConversationsForUser(
  userId: string,
  storage?: LocalStorageLike | null
): { discussionMessages: number; aiMessages: number } {
  const target = getStorage(storage);
  if (!target || typeof target.length !== 'number' || typeof target.key !== 'function') {
    return { discussionMessages: 0, aiMessages: 0 };
  }
  const discPrefix = `${LOCAL_DISCUSSION_PREFIX}${userId || 'anon'}_`;
  const aiKey = `${LOCAL_AI_HISTORY_PREFIX}${userId || 'anon'}`;
  let discussionMessages = 0;
  let aiMessages = 0;
  try {
    for (let i = 0; i < target.length; i += 1) {
      const k = target.key(i);
      if (!k) continue;
      if (k.startsWith(discPrefix)) {
        const parsed = JSON.parse(target.getItem(k) || '[]');
        if (Array.isArray(parsed)) discussionMessages += parsed.length;
      } else if (k === aiKey) {
        const parsed = JSON.parse(target.getItem(k) || '[]');
        if (Array.isArray(parsed)) aiMessages += parsed.length;
      }
    }
  } catch {
    // ignore parse errors
  }
  return { discussionMessages, aiMessages };
}

export function clearLocalConversationsForUser(
  userId: string,
  storage?: LocalStorageLike | null
): void {
  const target = getStorage(storage);
  if (!target || typeof target.length !== 'number' || typeof target.key !== 'function') return;
  const discPrefix = `${LOCAL_DISCUSSION_PREFIX}${userId || 'anon'}_`;
  const aiKey = `${LOCAL_AI_HISTORY_PREFIX}${userId || 'anon'}`;
  const keysToRemove: string[] = [];
  for (let i = 0; i < target.length; i += 1) {
    const k = target.key(i);
    if (!k) continue;
    if (k.startsWith(discPrefix) || k === aiKey) keysToRemove.push(k);
  }
  for (const k of keysToRemove) {
    try {
      if (target.removeItem) target.removeItem(k);
      else target.setItem(k, '[]');
    } catch {
      // ignore errors
    }
  }
}
