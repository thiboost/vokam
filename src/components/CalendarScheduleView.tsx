import React, { useEffect, useState } from 'react';
import { BookOpen, Calendar, Clock, ExternalLink, Plus, Trash2, Video } from 'lucide-react';
import {
  createNotification,
  createScheduledSession,
  deleteScheduledSession,
  fetchScheduledSessions,
} from '../lib/extendedService';
import { createCalendarSessionEvent, deleteCalendarEvent } from '../lib/workspaceServices';
import { getReadableError } from '../lib/validation';
import type { Course, ScheduledSession, UserRole } from '../types';

interface CalendarScheduleViewProps {
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (id: string) => void;
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  workspaceToken: string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onClearToken: () => void;
  onJoinEmbeddedRoom?: (courseId: string) => void;
  onStudyCourse?: (courseId: string) => void;
}

export function CalendarScheduleView({
  courses,
  activeCourse,
  onSelectCourse,
  userId,
  userName,
  effectiveRole,
  isAdmin,
  workspaceToken,
  onConnectWorkspace,
  onClearToken,
  onJoinEmbeddedRoom,
  onStudyCourse,
}: CalendarScheduleViewProps) {
  const isTeacher = effectiveRole === 'teacher';
  const canManage = Boolean(activeCourse && isTeacher && (activeCourse.teacherId === userId || isAdmin));

  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form fields
  const today = new Date();
  const defaultDate = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(defaultDate);
  const [timeStr, setTimeStr] = useState('14:00');
  const [durationMin, setDurationMin] = useState(60);

  // Delete confirmation modal
  const [sessionToDelete, setSessionToDelete] = useState<ScheduledSession | null>(null);

  const loadSessions = async () => {
    if (!activeCourse) {
      setSessions([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchScheduledSessions(activeCourse.id);
      setSessions(list);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse?.id]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activeCourse) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      let token = workspaceToken;
      if (!token) token = await onConnectWorkspace();
      if (!token) {
        setBusy(false);
        return;
      }

      const start = new Date(`${dateStr}T${timeStr}:00`);
      const end = new Date(start.getTime() + durationMin * 60 * 1000);
      const eventTitle = title.trim() || `${activeCourse.title} — Cours en direct`;

      const cal = await createCalendarSessionEvent(token, {
        title: eventTitle,
        description: `Cours en ligne ${activeCourse.subject} (${activeCourse.level}) · Salle ${activeCourse.roomCode}`,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        existingMeetUri: activeCourse.meetUri || undefined,
      });

      await createScheduledSession({
        courseId: activeCourse.id,
        teacherId: userId,
        title: eventTitle,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        meetUri: cal.meetUri || activeCourse.meetUri || '',
        calendarEventId: cal.id,
        calendarHtmlLink: cal.htmlLink,
      });

      void createNotification({
        recipientId: 'all',
        courseId: activeCourse.id,
        actorId: userId,
        actorName: userName,
        kind: 'session',
        title: 'Nouvelle séance planifiée',
        body: `${eventTitle} · ${start.toLocaleDateString('fr-FR')} à ${timeStr}`,
      });

      setTitle('');
      setNotice('Séance planifiée et partagée avec la classe.');
      await loadSessions();
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        onClearToken();
        setError('Votre session a expiré. Cliquez à nouveau sur « Planifier la séance » pour réessayer.');
      } else {
        setError(getReadableError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteSession = async () => {
    const target = sessionToDelete;
    setSessionToDelete(null);
    if (!canManage || !target || !activeCourse) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (target.calendarEventId && workspaceToken) {
        try {
          await deleteCalendarEvent(workspaceToken, target.calendarEventId);
        } catch (err) {
          if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
            onClearToken();
          }
        }
      }
      await deleteScheduledSession(activeCourse.id, target.id);
      setNotice('Séance supprimée.');
      await loadSessions();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const formatSessionRange = (startIso: string, endIso: string) => {
    const s = new Date(startIso);
    const e = new Date(endIso);
    return `${s.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' })} · ${s.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {isTeacher
              ? 'Planification des cours · Salle vidéo intégrée'
              : 'Emploi du temps publié par votre enseignant · Lecture seule'}
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 tracking-tight mt-1">
            {isTeacher ? 'Calendrier des cours' : 'Mon planning de cours'}
          </h2>
          {!isTeacher && (
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Seuls vos enseignants peuvent planifier ou modifier les séances. Consultez vos horaires ci-dessous et rejoignez vos cours pour étudier.
            </p>
          )}
        </div>

        {courses.length > 0 && (
          <select
            aria-label="Sélectionner un cours"
            value={activeCourse?.id || ''}
            onChange={(e) => onSelectCourse(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject} · {c.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 text-sm text-red-900 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {canManage && (
          <form
            onSubmit={handleSchedule}
            className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold font-display text-slate-900">
                Planifier une séance
              </h3>
              <Calendar className="w-4 h-4 text-blue-700" />
            </div>

            <label className="block text-xs font-medium text-slate-700">
              Titre de la séance
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`${activeCourse?.title || 'Cours'} — Séance en direct`}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F4F6F9] px-3.5 py-2 text-sm text-slate-900 focus:bg-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Date
                <input
                  required
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F4F6F9] px-3 py-2 text-sm text-slate-900 focus:bg-white"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Heure
                <input
                  required
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F4F6F9] px-3 py-2 text-sm text-slate-900 focus:bg-white"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-slate-700">
              Durée (minutes)
              <select
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>1 heure</option>
                <option value={90}>1 h 30</option>
                <option value={120}>2 heures</option>
              </select>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {busy ? 'Planification…' : 'Planifier la séance'}
            </button>
          </form>
        )}

        <div className={`${canManage ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-3`}>
          <h3 className="text-base font-semibold font-display text-slate-900">
            Séances à venir ({sessions.length})
          </h3>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-sm text-slate-500">
              Chargement du calendrier…
            </div>
          ) : sessions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <Calendar className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">Aucune séance planifiée</p>
              <p className="text-xs text-slate-500">
                {canManage
                  ? 'Programmez un créneau ci-contre pour générer automatiquement la séance et sa salle vidéo.'
                  : 'Votre enseignant publiera ici les prochains horaires de cours.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => (
                <article
                  key={s.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span>{formatSessionRange(s.startIso, s.endIso)}</span>
                    </div>
                    <h4 className="text-base font-semibold font-display text-slate-900 truncate">
                      {s.title}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isTeacher && onStudyCourse && activeCourse && (
                      <button
                        type="button"
                        onClick={() => onStudyCourse(activeCourse.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Étudier le cours
                      </button>
                    )}
                    {onJoinEmbeddedRoom && activeCourse ? (
                      <button
                        type="button"
                        onClick={() => onJoinEmbeddedRoom(activeCourse.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Rejoindre la séance
                      </button>
                    ) : s.meetUri ? (
                      <a
                        href={s.meetUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Rejoindre la séance
                      </a>
                    ) : null}
                    {s.calendarHtmlLink && (
                      <a
                        href={s.calendarHtmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-800 border border-slate-200 bg-white rounded-xl hover:bg-slate-50 whitespace-nowrap"
                      >
                        Agenda
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        aria-label="Supprimer la séance"
                        onClick={() => setSessionToDelete(s)}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Dialog before deleting Calendar event */}
      {sessionToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4 border border-slate-200">
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
            <h3 className="text-lg font-semibold font-display text-slate-900">
              Supprimer cette séance ?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              La séance « {sessionToDelete.title} » sera supprimée de Vokam et de votre agenda.
            </p>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSessionToDelete(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteSession()}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-xl hover:bg-red-800"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
