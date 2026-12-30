import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  MessageCircle,
  MessageSquare,
  Reply,
  Send,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { InteractiveMessagesPanel } from './InteractiveMessagesPanel';
import { InviteModal } from './InviteModal';
import { usePersistedMessages } from '../hooks/usePersistedMessages';
import { updateCourseSettings } from '../lib/classroomService';
import { isCloudinaryConfigured, uploadToCloudinary } from '../lib/cloudinaryService';
import {
  WHATSAPP_REACTIONS,
  ensureCourseConversation,
  sendConversationMessage,
  subscribeConversationMessages,
  subscribeMyConversations,
  toggleConversationReaction,
  type ConversationDoc,
  type ConversationMessageDoc,
} from '../lib/conversationService';
import { getInitials, getReadableError } from '../lib/validation';
import { useLanguage } from '../contexts/LanguageContext';
import type { Course, MessageKind, ReactionKey, UserRole } from '../types';

interface MessagesViewProps {
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (courseId: string) => void;
  onCoursesChanged?: () => Promise<void>;
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
}

export function MessagesView({
  courses,
  activeCourse,
  onSelectCourse,
  onCoursesChanged,
  userId,
  userName,
  effectiveRole,
  isAdmin,
}: MessagesViewProps) {
  const { t } = useLanguage();
  const [channelMode, setChannelMode] = useState<'whatsapp' | 'qa'>('whatsapp');
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [togglingAi, setTogglingAi] = useState(false);

  // Firestore WhatsApp-style conversations state
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [convMessages, setConvMessages] = useState<ConversationMessageDoc[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ConversationMessageDoc | null>(null);
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaProgress, setMediaProgress] = useState(0);
  const [pendingMedia, setPendingMedia] = useState<{
    url: string;
    mediaType: 'image' | 'video';
  } | null>(null);
  const [emojiMenuId, setEmojiMenuId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const canManageActive = Boolean(
    activeCourse && effectiveRole === 'teacher' && (isAdmin || activeCourse.teacherId === userId)
  );

  // Existing interactive course Q&A / polls hook (unchanged)
  const persisted = usePersistedMessages({
    courseId: activeCourse?.id || null,
    courseTitle: activeCourse?.title || '',
    courseSubject: activeCourse?.subject || '',
    aiAutoReplyEnabled: Boolean(activeCourse?.aiAutoReplyEnabled),
    userId,
    userName,
    role: effectiveRole,
    enabled: Boolean(activeCourse),
  });

  // Subscribe to user's Firestore conversations
  useEffect(() => {
    if (!userId) return;
    const unsub = subscribeMyConversations(
      userId,
      (list) => {
        setConversations(list);
        setActiveConvId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]?.id || null));
      },
      () => {
        // Silent graceful fallback
      }
    );
    return () => unsub();
  }, [userId]);

  // Ensure active course has a Firestore conversation ready
  useEffect(() => {
    if (!userId || !activeCourse) return;
    void ensureCourseConversation({
      courseId: activeCourse.id,
      courseTitle: activeCourse.title,
      myUid: userId,
      myName: userName,
      myRole: effectiveRole,
      teacherId: activeCourse.teacherId,
      teacherName: activeCourse.teacherName,
    })
      .then((convId) => {
        setActiveConvId((prev) => prev || convId);
      })
      .catch(() => {
        // Keep UI smooth
      });
  }, [userId, userName, effectiveRole, activeCourse]);

  // Subscribe to messages of the selected conversation
  useEffect(() => {
    if (!activeConvId) {
      setConvMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(
      activeConvId,
      (list) => {
        setConvMessages(list);
      },
      () => {
        // Silent
      }
    );
    return () => unsub();
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [convMessages.length]);

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingMedia(true);
    setMediaProgress(0);
    try {
      const res = await uploadToCloudinary(file, {
        folder: 'vokam/chat',
        allowVideo: true,
        onProgress: setMediaProgress,
      });
      setPendingMedia({ url: res.url, mediaType: res.mediaType });
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSendConvMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || (!draft.trim() && !pendingMedia) || sending) return;
    setError(null);
    setSending(true);
    try {
      await sendConversationMessage({
        convId: activeConvId,
        senderId: userId,
        senderName: userName,
        senderRole: effectiveRole,
        text: draft.trim(),
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderName: replyTo.senderName,
              preview:
                replyTo.text || (replyTo.mediaType === 'video' ? '🎥 Vidéo' : '📷 Photo'),
            }
          : null,
        mediaUrl: pendingMedia?.url || null,
        mediaType: pendingMedia?.mediaType || null,
      });
      setDraft('');
      setReplyTo(null);
      setPendingMedia(null);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (msg: ConversationMessageDoc, emoji: string) => {
    if (!activeConvId) return;
    setEmojiMenuId(null);
    try {
      await toggleConversationReaction({
        convId: activeConvId,
        messageId: msg.id,
        emoji,
        userId,
        currentReactions: msg.reactions || {},
      });
    } catch (err) {
      setError(getReadableError(err));
    }
  };

  const runSafe = (action: () => Promise<void>) => {
    setError(null);
    action().catch((err) => {
      setError(getReadableError(err));
    });
  };

  const handleToggleAutoReply = async () => {
    if (!activeCourse || !canManageActive) return;
    setTogglingAi(true);
    setError(null);
    try {
      await updateCourseSettings(activeCourse.id, {
        aiAutoReplyEnabled: !activeCourse.aiAutoReplyEnabled,
      });
      if (onCoursesChanged) await onCoursesChanged();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setTogglingAi(false);
    }
  };

  const getConversationLabel = (conv: ConversationDoc): string => {
    if (conv.title) return conv.title;
    const otherUid = conv.participantIds.find((id) => id !== userId);
    if (otherUid && conv.participantNames?.[otherUid]) {
      return conv.participantNames[otherUid];
    }
    return t('Discussion de groupe', 'Group chat');
  };

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-sky-200 dark:border-sky-900">
        <div>
          <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
            {t(
              'Messages, réponses, réactions, photos et vidéos',
              'Messages, replies, reactions, photos & videos'
            )}
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-[#0C2340] dark:text-white tracking-tight mt-1">
            {t('Discussions', 'Conversations')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-sky-100/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800">
            <button
              type="button"
              onClick={() => setChannelMode('whatsapp')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                channelMode === 'whatsapp'
                  ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-sky-200'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {t('Chat direct', 'Direct Chat')}
            </button>
            <button
              type="button"
              onClick={() => setChannelMode('qa')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                channelMode === 'qa'
                  ? 'bg-white dark:bg-sky-600 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-sky-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {t('Questions & Sondages', 'Q&A & Polls')}
            </button>
          </div>

          {courses.length > 0 && (
            <select
              aria-label={t('Choisir le salon du cours', 'Choose course channel')}
              value={activeCourse?.id || ''}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="min-h-[40px] rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-[#0E2038] px-3 py-1.5 text-xs font-medium text-[#0C2340] dark:text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject} · {c.roomCode}
                </option>
              ))}
            </select>
          )}
          {canManageActive && activeCourse && channelMode === 'qa' && (
            <button
              type="button"
              disabled={togglingAi}
              onClick={() => void handleToggleAutoReply()}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                activeCourse.aiAutoReplyEnabled
                  ? 'bg-sky-100 border-sky-300 text-sky-900 dark:bg-sky-900/50 dark:border-sky-700 dark:text-sky-100'
                  : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50 dark:bg-[#0E2038] dark:border-sky-800 dark:text-slate-300'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              IA auto : {activeCourse.aiAutoReplyEnabled ? 'Activé' : 'Désactivé'}
            </button>
          )}
          {activeCourse && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-sky-600 rounded-xl hover:bg-sky-700 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {t('Inviter', 'Invite')}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-xs font-medium text-rose-900 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl">
          {error}
        </div>
      )}

      {channelMode === 'whatsapp' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
          {/* Conversations List */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-sky-100 dark:border-sky-900 bg-sky-50/70 dark:bg-[#0B1B30]">
              <p className="text-xs font-bold text-[#0C2340] dark:text-white">
                {t(`Mes conversations (${conversations.length})`, `My chats (${conversations.length})`)}
              </p>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-sky-100 dark:divide-sky-900/60 max-h-[500px]">
              {conversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'Sélectionnez un cours pour démarrer une discussion de groupe.',
                    'Select a course to start a group conversation.'
                  )}
                </div>
              ) : (
                conversations.map((conv) => {
                  const label = getConversationLabel(conv);
                  const active = conv.id === activeConvId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setActiveConvId(conv.id)}
                      className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-100/80 dark:bg-sky-900/40'
                          : 'hover:bg-sky-50/60 dark:hover:bg-[#152D4A]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-sky-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(label)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#0C2340] dark:text-white truncate">
                          {label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {conv.lastMessageText || t('Aucun message encore', 'No messages yet')}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Active WhatsApp-style Thread */}
          <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 overflow-hidden flex flex-col min-h-[500px] max-h-[68vh]">
            <div className="px-4 py-3 border-b border-sky-100 dark:border-sky-900 bg-sky-50/70 dark:bg-[#0B1B30] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-sky-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {activeConv ? getInitials(getConversationLabel(activeConv)) : 'VK'}
                </div>
                <p className="text-sm font-bold text-[#0C2340] dark:text-white truncate">
                  {activeConv ? getConversationLabel(activeConv) : t('Choisissez une discussion', 'Choose a conversation')}
                </p>
              </div>
              {!isCloudinaryConfigured() && (
                <span className="text-[11px] text-amber-700 dark:text-amber-300 hidden sm:inline">
                  {t('Envoi photo/vidéo momentanément indisponible', 'Photo/video upload temporarily unavailable')}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4FAFF] dark:bg-[#071324]">
              {convMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 py-12">
                  {t(
                    'Écrivez votre premier message, répondez en citation ou réagissez avec un emoji.',
                    'Send your first message, reply to any message, or react with an emoji.'
                  )}
                </div>
              ) : (
                convMessages.map((msg) => {
                  const isMine = msg.senderId === userId;
                  const reactionEntries = Object.entries(msg.reactions || {}).filter(
                    ([, users]) => Array.isArray(users) && users.length > 0
                  );
                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`relative max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-xs space-y-1.5 ${
                          isMine
                            ? 'bg-sky-600 text-white rounded-br-xs'
                            : 'bg-white dark:bg-[#0E2038] border border-sky-200/80 dark:border-sky-800 text-[#0C2340] dark:text-sky-50 rounded-bl-xs'
                        }`}
                      >
                        {!isMine && (
                          <p className="text-[11px] font-bold text-sky-600 dark:text-sky-300">
                            {msg.senderName}
                          </p>
                        )}

                        {msg.replyToPreview && (
                          <div
                            className={`px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] ${
                              isMine
                                ? 'bg-sky-700/60 border-sky-200 text-sky-100'
                                : 'bg-sky-50 dark:bg-[#0B1B30] border-sky-500 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <p className="font-semibold">{msg.replyToSender || ''}</p>
                            <p className="line-clamp-1">{msg.replyToPreview}</p>
                          </div>
                        )}

                        {msg.mediaUrl && msg.mediaType === 'image' && (
                          <img
                            src={msg.mediaUrl}
                            alt="Média partagé"
                            className="rounded-xl max-h-64 w-auto object-cover border border-white/20"
                          />
                        )}
                        {msg.mediaUrl && msg.mediaType === 'video' && (
                          <video
                            src={msg.mediaUrl}
                            controls
                            className="rounded-xl max-h-64 w-full bg-black"
                          />
                        )}

                        {msg.text && (
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.text}
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          <span className={`text-[10px] ${isMine ? 'text-sky-100' : 'text-slate-400'}`}>
                            {new Date(msg.createdAtMs).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReplyTo(msg)}
                            aria-label={t('Répondre', 'Reply')}
                            className={`p-0.5 rounded cursor-pointer ${
                              isMine ? 'text-sky-100 hover:text-white' : 'text-slate-400 hover:text-sky-600'
                            }`}
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEmojiMenuId((cur) => (cur === msg.id ? null : msg.id))}
                            aria-label={t('Réagir', 'React')}
                            className={`text-xs cursor-pointer ${
                              isMine ? 'text-sky-100 hover:text-white' : 'text-slate-400 hover:text-sky-600'
                            }`}
                          >
                            ☺
                          </button>
                        </div>

                        {emojiMenuId === msg.id && (
                          <div className="absolute -top-9 right-0 z-20 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-700 shadow-lg">
                            {WHATSAPP_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleReaction(msg, emoji)}
                                className="w-7 h-7 rounded-full hover:bg-sky-100 dark:hover:bg-sky-900 flex items-center justify-center text-sm cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {reactionEntries.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1 px-1">
                          {reactionEntries.map(([emoji, users]) => {
                            const mine = users.includes(userId);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleReaction(msg, emoji)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                                  mine
                                    ? 'bg-sky-100 border-sky-400 text-sky-900 dark:bg-sky-900 dark:text-sky-100'
                                    : 'bg-white dark:bg-[#0E2038] border-sky-200 dark:border-sky-800 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="tabular-nums">{users.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Reply / Pending media preview strip */}
            {(replyTo || pendingMedia) && (
              <div className="px-4 py-2 bg-sky-50 dark:bg-[#0B1B30] border-t border-sky-200 dark:border-sky-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                {replyTo && (
                  <div className="flex items-center gap-2 min-w-0">
                    <Reply className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span className="truncate text-slate-700 dark:text-slate-200">
                      <strong>{replyTo.senderName}</strong> : {replyTo.text || (replyTo.mediaType === 'video' ? '🎥 Vidéo' : '📷 Photo')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {pendingMedia && (
                  <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <Check className="w-3.5 h-3.5" />
                    {pendingMedia.mediaType === 'video' ? t('Vidéo prête', 'Video ready') : t('Photo prête', 'Photo ready')}
                    <button
                      type="button"
                      onClick={() => setPendingMedia(null)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSendConvMessage}
              className="p-3 border-t border-sky-100 dark:border-sky-900 bg-white dark:bg-[#0E2038] flex items-center gap-2"
            >
              <label
                title={t('Envoyer une photo ou vidéo', 'Send photo or video')}
                className="w-10 h-10 rounded-xl border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                {uploadingMedia ? (
                  <span className="text-[10px] font-bold">{mediaProgress}%</span>
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <input
                  type="file"
                  accept="image/*,video/*"
                  disabled={uploadingMedia}
                  onChange={(e) => void handleUploadMedia(e)}
                  className="sr-only"
                />
              </label>

              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={!activeConvId}
                placeholder={t('Écrivez un message…', 'Write a message…')}
                className="flex-1 h-10 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3.5 text-sm text-[#0C2340] dark:text-white"
              />

              <button
                type="submit"
                disabled={sending || !activeConvId || (!draft.trim() && !pendingMedia)}
                aria-label={t('Envoyer', 'Send')}
                className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </section>
        </div>
      ) : !activeCourse ? (
        <div className="bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
          {t(
            'Sélectionnez ou créez un cours pour accéder aux questions et sondages.',
            'Select or create a course to access Q&A and polls.'
          )}
        </div>
      ) : (
        <InteractiveMessagesPanel
          messages={persisted.messages}
          userId={userId}
          effectiveRole={effectiveRole}
          connected={!persisted.loading}
          aiReplyingId={persisted.aiReplyingId}
          aiAutoReplyEnabled={Boolean(activeCourse.aiAutoReplyEnabled)}
          onAskAiReply={(msgId, qText) => runSafe(() => persisted.replyWithAI(msgId, qText))}
          onSendMessage={(payload: {
            text: string;
            kind?: MessageKind;
            replyToId?: string | null;
            poll?: { question: string; options: string[] };
          }) => runSafe(() => persisted.sendMessage(payload))}
          onReact={(id: string, reaction: ReactionKey) => runSafe(() => persisted.react(id, reaction))}
          onPin={(id: string) => runSafe(() => persisted.pin(id))}
          onToggleAnswered={(id: string) => runSafe(() => persisted.toggleAnswered(id))}
          onVote={(id: string, optId: string) => runSafe(() => persisted.vote(id, optId))}
          onClosePoll={(id: string) => runSafe(() => persisted.closePoll(id))}
        />
      )}

      {inviteOpen && activeCourse && (
        <InviteModal
          course={activeCourse}
          initialMode="messages"
          userId={userId}
          userName={userName}
          effectiveRole={effectiveRole}
          isAdmin={isAdmin}
          onClose={() => setInviteOpen(false)}
        />
      )}
    </div>
  );
}
