import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  appendLocalMessage,
  readLocalCourseMessages,
  toChatMessages,
  toggleLocalReaction,
  updateLocalMessageFlags,
  voteLocalPoll,
  type StoredLocalMessage,
} from '../lib/localChatStore';
import type { ChatMessage, MessageKind, ReactionKey, UserRole } from '../types';

/**
 * Local-only discussion hook: keeps all course discussions and AI replies
 * strictly on the user's device (localStorage), isolated per userId + courseId.
 */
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
  const [rawMessages, setRawMessages] = useState<StoredLocalMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiReplyingId, setAiReplyingId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !courseId || !userId) {
      setRawMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const local = readLocalCourseMessages(userId, courseId);
    setRawMessages(local);
    setLoading(false);
  }, [enabled, courseId, userId]);

  const messages: ChatMessage[] = useMemo(() => toChatMessages(rawMessages), [rawMessages]);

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

        const { messages: next } = appendLocalMessage(userId, courseId, {
          senderId: userId,
          senderName: 'Assistant IA Vokam',
          role,
          kind: 'text',
          text: data.reply.slice(0, 780),
          replyToId: questionMessageId,
          isAiGenerated: true,
        });
        setRawMessages(next);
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
      const { messages: next, created } = appendLocalMessage(userId, courseId, {
        senderId: userId,
        senderName: userName,
        role,
        kind,
        text: payload.text,
        replyToId: payload.replyToId,
        poll: payload.poll,
      });
      setRawMessages(next);

      if (kind === 'question' && aiAutoReplyEnabled && created.id) {
        void replyWithAI(created.id, payload.text);
      }
    },
    [courseId, userId, userName, role, aiAutoReplyEnabled, replyWithAI]
  );

  const react = useCallback(
    async (messageId: string, reaction: ReactionKey) => {
      if (!courseId) return;
      setRawMessages(toggleLocalReaction(userId, courseId, messageId, userId, reaction));
    },
    [courseId, userId]
  );

  const pin = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      setRawMessages(updateLocalMessageFlags(userId, courseId, messageId, { pinned: !target.pinned }));
    },
    [courseId, userId, rawMessages]
  );

  const toggleAnswered = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      const target = rawMessages.find((m) => m.id === messageId);
      if (!target) return;
      setRawMessages(updateLocalMessageFlags(userId, courseId, messageId, { answered: !target.answered }));
    },
    [courseId, userId, rawMessages]
  );

  const vote = useCallback(
    async (messageId: string, optionId: string) => {
      if (!courseId) return;
      const idx = Number(optionId.replace('opt-', ''));
      if (!Number.isFinite(idx)) return;
      setRawMessages(voteLocalPoll(userId, courseId, messageId, userId, idx));
    },
    [courseId, userId]
  );

  const closePoll = useCallback(
    async (messageId: string) => {
      if (!courseId) return;
      setRawMessages(updateLocalMessageFlags(userId, courseId, messageId, { pollClosed: true }));
    },
    [courseId, userId]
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
