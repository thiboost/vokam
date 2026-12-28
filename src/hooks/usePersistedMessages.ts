import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  createNotification,
  createPersistedMessage,
  toggleMessageReaction,
  updateMessageFlags,
  votePersistedPoll,
} from '../lib/extendedService';
import type {
  ChatMessage,
  MessageKind,
  PersistedCourseMessage,
  ReactionKey,
  UserRole,
} from '../types';

function toMillis(ts?: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function usePersistedMessages(options: {
  courseId: string | null;
  courseTitle?: string;
  courseSubject?: string;
  aiAutoReplyEnabled?: boolean;
  userId: string;
  userName: string;
  role: UserRole;
  enabled: boolean;
}) {
  const {
    courseId,
    courseTitle = '',
    courseSubject = '',
    aiAutoReplyEnabled = false,
    userId,
    userName,
    role,
    enabled,
  } = options;
  const [rawMessages, setRawMessages] = useState<PersistedCourseMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiReplyingId, setAiReplyingId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !courseId || !userId) {
      setRawMessages([]);
      return;
    }

    setLoading(true);
    const path = `courses/${courseId}/messages`;
    const q = query(collection(db, path), where('courseId', '==', courseId), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PersistedCourseMessage, 'id'>) }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setRawMessages(docs);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [enabled, courseId, userId]);

  const messages: ChatMessage[] = useMemo(
    () =>
      rawMessages.map((m) => {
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
          createdAt: toMillis(m.createdAt),
        };
      }),
    [rawMessages]
  );

  const replyWithAI = useCallback(
    async (questionMessageId: string, questionText: string) => {
      if (!courseId || !questionText.trim()) return;
      setAiReplyingId(questionMessageId);
      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `Réponds de façon claire, concise et pédagogique à cette question posée dans le fil de discussion du cours : « ${questionText.trim()} »`,
            history: [],
            role: 'student',
            courseTitle,
            courseSubject,
          }),
        });
        const data = (await res.json()) as { reply?: string };
        if (!res.ok || !data.reply) return;

        await createPersistedMessage({
          courseId,
          senderId: userId,
          senderName: 'Assistant IA Vokam',
          role,
          kind: 'text',
          text: data.reply.slice(0, 780),
          replyToId: questionMessageId,
          isAiGenerated: true,
        });
      } catch (err) {
        console.warn('Vokam AI reply skipped:', err);
      } finally {
        setAiReplyingId(null);
      }
    },
    [courseId, courseTitle, courseSubject, userId, role]
  );

  const sendMessage = useCallback(
    async (payload: {
      text: string;
      kind?: MessageKind;
      replyToId?: string | null;
      poll?: { question: string; options: string[] };
    }) => {
      if (!courseId) return;
      const kind = payload.kind || 'text';
      const createdId = await createPersistedMessage({
        courseId,
        senderId: userId,
        senderName: userName,
        role,
        kind,
        text: payload.text,
        replyToId: payload.replyToId,
        poll: payload.poll,
      });

      if (kind === 'announcement' && role === 'teacher') {
        void createNotification({
          recipientId: 'all',
          courseId,
          actorId: userId,
          actorName: userName,
          kind: 'announcement',
          title: 'Nouvelle annonce épinglée',
          body: payload.text.slice(0, 180),
        });
      }

      if (kind === 'question' && aiAutoReplyEnabled && createdId) {
        void replyWithAI(createdId, payload.text);
      }
    },
    [courseId, userId, userName, role, aiAutoReplyEnabled, replyWithAI]
  );

  const react = useCallback(
    async (messageId: string, reaction: ReactionKey) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      await toggleMessageReaction(courseId, target, userId, reaction);
    },
    [courseId, rawMessages, userId]
  );

  const pin = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      await updateMessageFlags(courseId, messageId, { pinned: !target.pinned });
    },
    [courseId, rawMessages]
  );

  const toggleAnswered = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      await updateMessageFlags(courseId, messageId, { answered: !target.answered });
    },
    [courseId, rawMessages]
  );

  const vote = useCallback(
    async (messageId: string, optionId: string) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      const idx = Number(optionId.replace('opt-', ''));
      if (!Number.isFinite(idx)) return;
      await votePersistedPoll(courseId, target, userId, idx);
    },
    [courseId, rawMessages, userId]
  );

  const closePoll = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      await updateMessageFlags(courseId, messageId, { pollClosed: true });
    },
    [courseId]
  );

  return {
    messages,
    loading,
    aiReplyingId,
    sendMessage,
    replyWithAI,
    react,
    pin,
    toggleAnswered,
    vote,
    closePoll,
  };
}
