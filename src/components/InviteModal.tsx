import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  MessageSquare,
  Send,
  Share2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { fetchDirectoryForInvite } from '../lib/adminService';
import { createNotification } from '../lib/extendedService';
import { getInitials, getReadableError } from '../lib/validation';
import type { Course, UserProfile, UserRole } from '../types';

interface InviteModalProps {
  course: Course;
  initialMode?: 'video' | 'messages';
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  onClose: () => void;
}

export function InviteModal({
  course,
  initialMode = 'video',
  userId,
  userName,
  effectiveRole,
  isAdmin,
  onClose,
}: InviteModalProps) {
  const isTeacher = effectiveRole === 'teacher';
  const canPickDirectory = isAdmin || isTeacher;

  const [mode, setMode] = useState<'video' | 'messages'>(initialMode);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [directory, setDirectory] = useState<UserProfile[]>([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inviteUrl = `${window.location.origin}/?join=${encodeURIComponent(course.roomCode)}&mode=${mode}`;
  const modeLabel = mode === 'video' ? 'visioconférence en direct' : 'discussion simultanée';
  const shareMessage = `Rejoins-moi sur Vokam pour la ${modeLabel} du cours « ${course.title} » (code salle : ${course.roomCode}) : ${inviteUrl}`;

  useEffect(() => {
    if (!canPickDirectory) return;
    let cancelled = false;
    setLoadingDir(true);
    fetchDirectoryForInvite(isAdmin, isTeacher)
      .then((list) => {
        if (!cancelled) {
          setDirectory(list.filter((u) => u.uid !== userId));
        }
      })
      .catch(() => {
        // Non-blocking: invite link still works even if directory can't load
      })
      .finally(() => {
        if (!cancelled) setLoadingDir(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canPickDirectory, isAdmin, isTeacher, userId]);

  const copyText = async (
    value: string,
    setter: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setter(true);
      window.setTimeout(() => setter(false), 2000);
    } catch {
      setError('Copie impossible dans ce navigateur. Sélectionnez le lien manuellement.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Invitation Vokam · ${course.title}`,
          text: shareMessage,
          url: inviteUrl,
        });
      } catch {
        // Cancelled by user
      }
    } else {
      await copyText(shareMessage, setCopiedMsg);
    }
  };

  const toggleRecipient = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const handleSendInAppInvites = async (sendToAll: boolean) => {
    if (!sendToAll && selectedIds.length === 0) return;
    setSending(true);
    setError(null);
    setFeedback(null);
    try {
      const title =
        mode === 'video'
          ? `Invitation en visio · ${course.title}`.slice(0, 140)
          : `Invitation en discussion · ${course.title}`.slice(0, 140);
      const body = `${userName} vous invite à rejoindre la ${modeLabel} (salle ${course.roomCode}).`.slice(
        0,
        290
      );

      if (sendToAll) {
        await createNotification({
          recipientId: 'all',
          courseId: course.id,
          actorId: userId,
          actorName: userName,
          kind: 'invite',
          title,
          body,
        });
        setFeedback('Invitation envoyée à toute la classe.');
      } else {
        await Promise.all(
          selectedIds.map((recipientId) =>
            createNotification({
              recipientId,
              courseId: course.id,
              actorId: userId,
              actorName: userName,
              kind: 'invite',
              title,
              body,
            })
          )
        );
        setFeedback(
          `Invitation envoyée à ${selectedIds.length} personne${selectedIds.length > 1 ? 's' : ''}.`
        );
        setSelectedIds([]);
      }
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Inviter des camarades ou étudiants"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold font-display text-slate-900">
              Inviter à suivre le cours
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[320px]">
              {course.title} · Salle <span className="font-mono">{course.roomCode}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Destination toggle */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Destination de l’invitation</p>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('video')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg transition-colors min-h-[42px] ${
                  mode === 'video'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-4 h-4" />
                Visio en direct
              </button>
              <button
                type="button"
                onClick={() => setMode('messages')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg transition-colors min-h-[42px] ${
                  mode === 'messages'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                Discussion simultanée
              </button>
            </div>
          </div>

          {/* Direct invite link */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-600">
              Lien d’invitation direct
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-mono text-slate-700">
                <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">{inviteUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => void copyText(inviteUrl, setCopiedLink)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 shrink-0"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'Copié' : 'Copier'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(course.roomCode, setCopiedCode)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Code copié' : `Code : ${course.roomCode}`}
              </button>

              <button
                type="button"
                onClick={() => void copyText(shareMessage, setCopiedMsg)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedMsg ? 'Message copié' : 'Copier le message'}
              </button>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                Partager
              </button>
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl">
              {error}
            </div>
          )}

          {feedback && (
            <div className="px-3.5 py-2.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
              {feedback}
            </div>
          )}

          {/* Direct in-app notifications (Teachers & Admins) */}
          {canPickDirectory ? (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-700" />
                  Envoyer une alerte dans Vokam
                </p>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendInAppInvites(true)}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 disabled:opacity-50"
                >
                  Notifier toute la classe
                </button>
              </div>

              {loadingDir ? (
                <p className="text-xs text-slate-500 py-3">Chargement des inscrits…</p>
              ) : directory.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Aucun autre compte inscrit pour le moment. Partagez le lien ci-dessus pour inviter vos camarades ou élèves.
                </p>
              ) : (
                <>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {directory.map((person) => {
                      const picked = selectedIds.includes(person.uid);
                      return (
                        <button
                          key={person.uid}
                          type="button"
                          onClick={() => toggleRecipient(person.uid)}
                          className={`w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                            picked ? 'bg-blue-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${
                                person.role === 'teacher'
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {getInitials(person.displayName)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 truncate">
                                {person.displayName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {person.role === 'teacher' ? 'Enseignant' : 'Étudiant'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              picked
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {picked && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendInAppInvites(false)}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      Inviter {selectedIds.length} personne{selectedIds.length > 1 ? 's' : ''}
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
              Partagez le lien ou le code <span className="font-mono text-slate-800">{course.roomCode}</span> avec vos camarades : ils arriveront directement dans la {modeLabel} dès leur connexion.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
