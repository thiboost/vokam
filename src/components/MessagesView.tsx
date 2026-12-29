import React, { useState } from 'react';
import { Sparkles, UserPlus } from 'lucide-react';
import { InteractiveMessagesPanel } from './InteractiveMessagesPanel';
import { InviteModal } from './InviteModal';
import { usePersistedMessages } from '../hooks/usePersistedMessages';
import { updateCourseSettings } from '../lib/classroomService';
import { getReadableError } from '../lib/validation';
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
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [togglingAi, setTogglingAi] = useState(false);

  const canManageActive = Boolean(
    activeCourse && effectiveRole === 'teacher' && (isAdmin || activeCourse.teacherId === userId)
  );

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Conversations enregistrées localement sur cet appareil · Sondages · Réponses Assistant IA Vokam
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight mt-1">
            Messages interactifs
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {courses.length > 0 && (
            <select
              aria-label="Choisir le salon du cours"
              value={activeCourse?.id || ''}
              onChange={(e) => onSelectCourse(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject} · {c.roomCode}
                </option>
              ))}
            </select>
          )}
          {canManageActive && activeCourse && (
            <button
              type="button"
              disabled={togglingAi}
              onClick={() => void handleToggleAutoReply()}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium rounded-xl border whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                activeCourse.aiAutoReplyEnabled
                  ? 'bg-violet-100 border-violet-300 text-violet-900 dark:bg-violet-950/60 dark:border-violet-700 dark:text-violet-200'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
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
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Inviter
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-red-900 dark:text-red-200 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-xl">
          {error}
        </div>
      )}

      {!activeCourse ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
          Sélectionnez ou créez un cours pour accéder à ses messages et sondages sauvegardés.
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
