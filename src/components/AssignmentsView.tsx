import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
  Plus,
  Send,
  Square,
  AlertCircle,
  ClipboardCheck,
  Upload,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  createAssignment,
  fetchAssignments,
  gradeSubmission,
  submitExercise,
  updateAssignmentStatus,
} from '../lib/classroomService';
import { createNotification } from '../lib/extendedService';
import { uploadExerciseFileToDrive } from '../lib/workspaceServices';
import { useClassroomSocket } from '../hooks/useClassroomSocket';
import { formatShortTime, getReadableError } from '../lib/validation';
import type { Assignment, AssignmentKind, Course, Submission, UserRole } from '../types';

interface AssignmentsViewProps {
  courses: Course[];
  selectedCourseId: string | null;
  onSelectCourse: (id: string) => void;
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  workspaceToken: string | null;
  onConnectWorkspace: () => Promise<string | null>;
  onClearToken: () => void;
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AssignmentsView({
  courses,
  selectedCourseId,
  onSelectCourse,
  userId,
  userName,
  effectiveRole,
  isAdmin,
  workspaceToken,
  onConnectWorkspace,
  onClearToken,
}: AssignmentsViewProps) {
  const isTeacher = effectiveRole === 'teacher';
  const activeCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const isOwnerOfCourse = Boolean(activeCourse && (activeCourse.teacherId === userId || isAdmin));

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [loadingAssignments, setLoadingAssignments] = useState(false);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  const [showNewForm, setShowNewForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Student answer form
  const [answerText, setAnswerText] = useState('');
  const [reasoningSteps, setReasoningSteps] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [liveAnswers, setLiveAnswers] = useState<string[]>([]);

  // Teacher grading form
  const [gUnderstanding, setGUnderstanding] = useState(4);
  const [gMethod, setGMethod] = useState(4);
  const [gPresentation, setGPresentation] = useState(4);
  const [gScore, setGScore] = useState(16);
  const [gFeedback, setGFeedback] = useState('');

  // New assignment form
  const [nTitle, setNTitle] = useState('');
  const [nInstructions, setNInstructions] = useState('');
  const [nKind, setNKind] = useState<AssignmentKind>('live');
  const [nDue, setNDue] = useState('Session en direct');
  const [nDuration, setNDuration] = useState(15);
  const [nMaxScore, setNMaxScore] = useState(20);
  const [nQuestionsText, setNQuestionsText] = useState('');

  // Live WebSocket sync for active course room
  const socket = useClassroomSocket({
    roomCode: activeCourse?.roomCode || 'GENERAL',
    userId,
    name: userName,
    role: effectiveRole,
    enabled: Boolean(activeCourse),
  });

  // Countdown tick purely from server-authoritative endsAt timestamp
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!socket.liveSession || socket.liveSession.status !== 'live') return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + socket.serverClockOffset);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [socket.liveSession?.status, socket.liveSession?.endsAt, socket.serverClockOffset]);

  // Fetch assignments for selected course
  const loadAssignments = async () => {
    if (!activeCourse) {
      setAssignments([]);
      return;
    }
    setLoadingAssignments(true);
    setError(null);
    try {
      const list = await fetchAssignments(
        activeCourse.id,
        userId,
        isOwnerOfCourse && isTeacher,
        isAdmin
      );
      setAssignments(list);
      setSelectedAssignmentId((prev) =>
        prev && list.some((a) => a.id === prev) ? prev : list[0]?.id || null
      );
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoadingAssignments(false);
    }
  };

  useEffect(() => {
    void loadAssignments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse?.id, userId, isTeacher, isAdmin]);

  const activeAssignment =
    assignments.find((a) => a.id === selectedAssignmentId) || assignments[0] || null;

  // Real-time Firestore listener for submissions (scoped to studentId or teacherId, bounded limit)
  useEffect(() => {
    if (!activeCourse || !activeAssignment) {
      setSubmissions([]);
      return;
    }

    const subPath = `courses/${activeCourse.id}/assignments/${activeAssignment.id}/submissions`;
    const q = isTeacher && isOwnerOfCourse
      ? isAdmin
        ? query(collection(db, subPath), limit(50))
        : query(collection(db, subPath), where('teacherId', '==', userId), limit(50))
      : query(collection(db, subPath), where('studentId', '==', userId), limit(10));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }));
        setSubmissions(list);
        if (list.length > 0) {
          setSelectedSubmissionId((prev) =>
            prev && list.some((s) => s.id === prev) ? prev : list[0].id
          );
        } else {
          setSelectedSubmissionId(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, subPath);
      }
    );

    return unsubscribe;
  }, [activeCourse?.id, activeAssignment?.id, userId, isTeacher, isOwnerOfCourse, isAdmin]);

  const mySubmission = submissions.find((s) => s.studentId === userId) || null;
  const activeSubmission =
    submissions.find((s) => s.id === selectedSubmissionId) || submissions[0] || null;

  // Hydrate student form when switching assignment or loading existing submission
  useEffect(() => {
    if (mySubmission) {
      setAnswerText(mySubmission.answerText);
      setReasoningSteps(mySubmission.reasoningSteps);
      setAttachmentUrl(mySubmission.attachmentUrl);
      setUploadedFileName('');
      setLiveAnswers(mySubmission.liveAnswers || []);
    } else {
      setAnswerText('');
      setReasoningSteps('');
      setAttachmentUrl('');
      setUploadedFileName('');
      setLiveAnswers(activeAssignment ? activeAssignment.questions.map(() => '') : []);
    }
  }, [activeAssignment?.id, mySubmission?.id, mySubmission?.status]);

  // Hydrate teacher grading form when selecting a student submission
  useEffect(() => {
    if (activeSubmission) {
      setGUnderstanding(activeSubmission.rubricUnderstanding || 4);
      setGMethod(activeSubmission.rubricMethod || 4);
      setGPresentation(activeSubmission.rubricPresentation || 4);
      setGScore(
        activeSubmission.isGraded
          ? activeSubmission.score
          : Math.round(((4 + 4 + 4) / 15) * (activeAssignment?.maxScore || 20))
      );
      setGFeedback(activeSubmission.teacherFeedback || '');
    }
  }, [activeSubmission?.id, activeAssignment?.maxScore]);

  const handleRubricChange = (u: number, m: number, p: number) => {
    setGUnderstanding(u);
    setGMethod(m);
    setGPresentation(p);
    if (activeAssignment) {
      const computed = Math.round(((u + m + p) / 15) * activeAssignment.maxScore * 2) / 2;
      setGScore(computed);
    }
  };

  // Report live assignment progress over WebSocket (debounced, no Firestore writes)
  useEffect(() => {
    if (
      !isTeacher &&
      activeAssignment &&
      socket.liveSession &&
      socket.liveSession.assignmentId === activeAssignment.id &&
      socket.liveSession.status === 'live'
    ) {
      const answeredCount = liveAnswers.filter((x) => x.trim().length > 0).length;
      const timer = window.setTimeout(() => {
        socket.reportLiveProgress(activeAssignment.id, answeredCount, Boolean(mySubmission));
      }, 600);
      return () => window.clearTimeout(timer);
    }
  }, [liveAnswers, mySubmission?.id, activeAssignment?.id, isTeacher, socket.liveSession?.assignmentId, socket.liveSession?.status]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const questions = nQuestionsText
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 10);

      const newId = await createAssignment({
        courseId: activeCourse.id,
        teacherId: userId,
        title: nTitle,
        instructions: nInstructions,
        kind: nKind,
        status: nKind === 'live' ? 'live' : 'open',
        dueLabel: nDue,
        durationMinutes: nDuration,
        maxScore: nMaxScore,
        questions,
      });

      if (nKind === 'live') {
        socket.startLiveSession(newId, nTitle, nDuration, Math.max(1, questions.length));
      }

      void createNotification({
        recipientId: 'all',
        courseId: activeCourse.id,
        actorId: userId,
        actorName: userName,
        kind: 'assignment',
        title: nKind === 'live' ? `Devoir en live : ${nTitle}` : `Nouvel exercice : ${nTitle}`,
        body: `${activeCourse.subject} · Barème /${nMaxScore} · ${nDue}`,
      });

      setNTitle('');
      setNInstructions('');
      setNQuestionsText('');
      setShowNewForm(false);
      await loadAssignments();
      setSelectedAssignmentId(newId);
      setNotice(nKind === 'live' ? 'Devoir en live lancé.' : 'Exercice publié.');
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLive = async (assignment: Assignment, start: boolean) => {
    if (!activeCourse) return;
    setSaving(true);
    setError(null);
    try {
      await updateAssignmentStatus(activeCourse.id, assignment.id, start ? 'live' : 'closed');
      if (start) {
        socket.startLiveSession(
          assignment.id,
          assignment.title,
          assignment.durationMinutes,
          Math.max(1, assignment.questions.length)
        );
        setNotice('Session de devoir en live ouverte.');
      } else {
        socket.endLiveSession();
        setNotice('Session de devoir en live clôturée.');
      }
      await loadAssignments();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !activeAssignment) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await submitExercise({
        courseId: activeCourse.id,
        assignmentId: activeAssignment.id,
        studentId: userId,
        studentName: userName,
        teacherId: activeAssignment.teacherId,
        maxScore: activeAssignment.maxScore,
        answerText,
        reasoningSteps,
        attachmentUrl,
        liveAnswers,
        existing: mySubmission,
      });
      if (socket.liveSession && socket.liveSession.assignmentId === activeAssignment.id) {
        socket.reportLiveProgress(
          activeAssignment.id,
          Math.max(1, liveAnswers.filter((x) => x.trim()).length),
          true
        );
      }
      if (activeAssignment.teacherId !== userId) {
        void createNotification({
          recipientId: activeAssignment.teacherId,
          courseId: activeCourse.id,
          actorId: userId,
          actorName: userName,
          kind: 'submission',
          title: `Copie reçue : ${activeAssignment.title}`,
          body: `${userName} a déposé un exercice à corriger.`,
        });
      }
      setNotice('Exercice envoyé. Vous recevrez la correction dès validation par l’enseignant.');
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDriveFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingDrive(true);
    setError(null);
    setNotice(null);
    try {
      let token = workspaceToken;
      if (!token) {
        token = await onConnectWorkspace();
      }
      if (!token) {
        setUploadingDrive(false);
        return;
      }

      const result = await uploadExerciseFileToDrive(token, file);
      setAttachmentUrl(result.webViewLink);
      setUploadedFileName(result.name);
      setNotice(`Fichier « ${result.name} » enregistré et joint à votre copie.`);
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        onClearToken();
        setError('Votre session a expiré. Cliquez à nouveau sur « Déposer un fichier » pour réessayer.');
      } else {
        setError(getReadableError(err));
      }
    } finally {
      setUploadingDrive(false);
    }
  };

  const handleGrade = async (status: 'graded' | 'revision_requested') => {
    if (!activeCourse || !activeAssignment || !activeSubmission) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gradeSubmission({
        courseId: activeCourse.id,
        assignmentId: activeAssignment.id,
        submissionId: activeSubmission.id,
        teacherId: userId,
        status,
        score: gScore,
        maxScore: activeAssignment.maxScore,
        rubricUnderstanding: gUnderstanding,
        rubricMethod: gMethod,
        rubricPresentation: gPresentation,
        teacherFeedback: gFeedback,
      });
      void createNotification({
        recipientId: activeSubmission.studentId,
        courseId: activeCourse.id,
        actorId: userId,
        actorName: userName,
        kind: 'graded',
        title:
          status === 'graded'
            ? `Copie corrigée : ${activeAssignment.title}`
            : `Révision demandée : ${activeAssignment.title}`,
        body:
          status === 'graded'
            ? `Note obtenue : ${gScore}/${activeAssignment.maxScore}. Consultez la correction détaillée.`
            : 'Votre enseignant vous invite à compléter puis renvoyer votre exercice.',
      });
      setNotice(
        status === 'graded'
          ? 'Correction publiée et transmise à l’étudiant.'
          : 'Demande de révision envoyée à l’étudiant.'
      );
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto">
        <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-xl font-semibold font-display text-slate-900">Aucun devoir disponible</h2>
        <p className="text-sm text-slate-600 mt-2">
          Créez ou sélectionnez d’abord un cours dans l’onglet Cours pour gérer les devoirs en live et les corrections.
        </p>
      </div>
    );
  }

  const isLiveBannerActive =
    socket.liveSession &&
    socket.liveSession.status === 'live' &&
    activeAssignment &&
    socket.liveSession.assignmentId === activeAssignment.id;

  const liveResponses = isLiveBannerActive
    ? Object.values(socket.liveSession?.responses || {})
    : [];

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-semibold font-display text-slate-900 tracking-tight">
            Devoirs en live & corrections
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {isTeacher
              ? 'Lancez un devoir chronométré, suivez les rendus en direct et corrigez chaque copie avec grille.'
              : 'Répondez aux exercices ou au devoir en direct et consultez les corrections détaillées de l’enseignant.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Sélectionner un cours"
            value={activeCourse?.id || ''}
            onChange={(e) => onSelectCourse(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject} — {c.title}
              </option>
            ))}
          </select>

          {isTeacher && isOwnerOfCourse && (
            <button
              type="button"
              onClick={() => setShowNewForm((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nouveau devoir
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 text-xs font-medium text-red-900 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      {/* Teacher create assignment form */}
      {isTeacher && showNewForm && (
        <form onSubmit={handleCreateAssignment} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold font-display text-slate-900">
              Créer un devoir ou exercice
            </h3>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Annuler
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <label className="md:col-span-2 block text-xs font-medium text-slate-700">
              Titre
              <input
                required
                value={nTitle}
                onChange={(e) => setNTitle(e.target.value)}
                placeholder="Ex. Devoir en live : Dérivées"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Format
              <select
                value={nKind}
                onChange={(e) => {
                  const k = e.target.value as AssignmentKind;
                  setNKind(k);
                  setNDue(k === 'live' ? 'Session en direct' : 'À rendre cette semaine');
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
              >
                <option value="live">Devoir en live (chronométré)</option>
                <option value="exercise">Exercice à rendre</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Barème (points)
              <input
                type="number"
                min={5}
                max={100}
                value={nMaxScore}
                onChange={(e) => setNMaxScore(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="md:col-span-2 block text-xs font-medium text-slate-700">
              Consignes
              <textarea
                required
                rows={3}
                value={nInstructions}
                onChange={(e) => setNInstructions(e.target.value)}
                placeholder="Expliquez clairement ce que les étudiants doivent résoudre et envoyer…"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Durée (minutes)
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={nDuration}
                  onChange={(e) => setNDuration(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Échéance affichée
                <input
                  required
                  value={nDue}
                  onChange={(e) => setNDue(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>

          {nKind === 'live' && (
            <label className="block text-xs font-medium text-slate-700">
              Questions courtes du live (une par ligne)
              <textarea
                rows={3}
                value={nQuestionsText}
                onChange={(e) => setNQuestionsText(e.target.value)}
                placeholder={'Question 1 : …\nQuestion 2 : …'}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? 'Création…' : nKind === 'live' ? 'Publier et lancer le live' : 'Publier l’exercice'}
            </button>
          </div>
        </form>
      )}

      {/* Two-zone layout: Assignment list + Active workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left list */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-semibold font-display text-slate-900 px-2 pb-1">
            Liste des devoirs
          </h3>

          {loadingAssignments ? (
            <p className="text-xs text-slate-500 px-2 py-6">Chargement…</p>
          ) : assignments.length === 0 ? (
            <p className="text-xs text-slate-500 px-2 py-6">
              Aucun devoir dans ce cours pour le moment.
            </p>
          ) : (
            assignments.map((asg) => {
              const active = activeAssignment?.id === asg.id;
              return (
                <button
                  key={asg.id}
                  type="button"
                  onClick={() => setSelectedAssignmentId(asg.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-50/60'
                      : 'border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <span>{asg.kind === 'live' ? 'Devoir en live' : 'Exercice'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {asg.status === 'live'
                        ? 'En cours'
                        : asg.status === 'closed'
                          ? 'Clôturé'
                          : 'Ouvert'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">/{asg.maxScore}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 mt-1">{asg.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{asg.dueLabel}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Right workspace */}
        <div className="lg:col-span-8 space-y-5">
          {!activeAssignment ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Sélectionnez un devoir à gauche pour commencer.
            </div>
          ) : (
            <>
              {/* Assignment detail & Live control strip */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span>{activeAssignment.kind === 'live' ? 'Devoir en live' : 'Exercice à rendre'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Barème {activeAssignment.maxScore} pts
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeAssignment.durationMinutes} min
                      </span>
                    </div>
                    <h3 className="text-xl font-semibold font-display text-slate-900 mt-1">
                      {activeAssignment.title}
                    </h3>
                  </div>

                  {isTeacher && isOwnerOfCourse && activeAssignment.kind === 'live' && (
                    <div className="flex items-center gap-2">
                      {isLiveBannerActive ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleLive(activeAssignment, false)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Clôturer le live
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleLive(activeAssignment, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Lancer en direct
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line max-w-[70ch]">
                  {activeAssignment.instructions}
                </p>

                {/* Live synchronized countdown bar */}
                {isLiveBannerActive && socket.liveSession && (
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-blue-900">
                      <Clock className="w-4 h-4 text-blue-700" />
                      <span>Session en direct · Temps restant</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatCountdown(socket.liveSession.endsAt - nowMs)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      {liveResponses.length} participant{liveResponses.length > 1 ? 's' : ''} actif
                      {liveResponses.length > 1 ? 's' : ''} ·{' '}
                      {liveResponses.filter((r) => r.submitted).length} rendu
                      {liveResponses.filter((r) => r.submitted).length > 1 ? 's' : ''}
                    </div>
                  </div>
                )}

                {isTeacher && liveResponses.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {liveResponses.map((r) => {
                      const pct = Math.round((r.answeredCount / Math.max(1, r.totalQuestions)) * 100);
                      return (
                        <div key={r.studentId} className="text-xs flex items-center gap-3">
                          <span className="w-36 truncate font-medium text-slate-800">{r.studentName}</span>
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-700 transition-all"
                              style={{ width: `${r.submitted ? 100 : pct}%` }}
                            />
                          </div>
                          <span className="w-24 text-right font-mono tabular-nums text-slate-600">
                            {r.submitted ? 'Envoyé' : `${r.answeredCount}/${r.totalQuestions}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* STUDENT WORKSPACE: Submit exercise & inspect correction */}
              {!isTeacher ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  {mySubmission && mySubmission.status === 'graded' ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                        <div className="flex items-center gap-2 text-emerald-800">
                          <CheckCircle2 className="w-5 h-5" />
                          <h4 className="text-base font-semibold font-display">Copie corrigée</h4>
                        </div>
                        <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                          {mySubmission.score} / {mySubmission.maxScore}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4 py-2 text-xs">
                        <div>
                          <p className="text-slate-500">Compréhension</p>
                          <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                            {mySubmission.rubricUnderstanding} / 5
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Méthode</p>
                          <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                            {mySubmission.rubricMethod} / 5
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">Présentation</p>
                          <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                            {mySubmission.rubricPresentation} / 5
                          </p>
                        </div>
                      </div>

                      <div className="bg-[#F7F8FA] border border-slate-200 rounded-lg p-4">
                        <p className="text-xs font-medium text-slate-600 mb-1">
                          Commentaire et correction de l’enseignant
                        </p>
                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {mySubmission.teacherFeedback || 'Aucun commentaire supplémentaire.'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200">
                        <p className="text-xs font-medium text-slate-500 mb-1">Votre réponse envoyée</p>
                        <p className="text-sm text-slate-700 whitespace-pre-line">{mySubmission.answerText}</p>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleStudentSubmit} className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-base font-semibold font-display text-slate-900">
                          {mySubmission ? 'Votre exercice envoyé' : 'Envoyer votre exercice'}
                        </h4>
                        {mySubmission && (
                          <span className="text-xs font-medium flex items-center gap-1.5 text-slate-700">
                            {mySubmission.status === 'revision_requested' ? (
                              <>
                                <AlertCircle className="w-4 h-4 text-amber-700" />
                                <span>À revoir — modifiez puis renvoyez</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-blue-700" />
                                <span>Envoyé · En attente de correction</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      {mySubmission?.status === 'revision_requested' && mySubmission.teacherFeedback && (
                        <div className="p-3.5 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg">
                          <strong className="font-medium block text-xs mb-1">Remarque de l’enseignant :</strong>
                          {mySubmission.teacherFeedback}
                        </div>
                      )}

                      {activeAssignment.questions.length > 0 && (
                        <div className="space-y-3 pb-3 border-b border-slate-200">
                          <p className="text-xs font-medium text-slate-600">Questions du devoir en live</p>
                          {activeAssignment.questions.map((q, idx) => (
                            <label key={idx} className="block text-xs text-slate-700">
                              <span className="font-medium text-slate-900">
                                {idx + 1}. {q}
                              </span>
                              <input
                                value={liveAnswers[idx] || ''}
                                onChange={(e) => {
                                  const next = [...liveAnswers];
                                  next[idx] = e.target.value;
                                  setLiveAnswers(next);
                                }}
                                placeholder="Votre réponse courte…"
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F7F8FA] px-3 py-2 text-sm text-slate-900 focus:bg-white"
                              />
                            </label>
                          ))}
                        </div>
                      )}

                      <label className="block text-xs font-medium text-slate-700">
                        Réponse principale / Synthèse de l’exercice
                        <textarea
                          required
                          rows={5}
                          value={answerText}
                          onChange={(e) => setAnswerText(e.target.value)}
                          placeholder="Rédigez clairement vos résultats et explications…"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F7F8FA] p-3 text-sm text-slate-900 focus:bg-white"
                        />
                      </label>

                      <label className="block text-xs font-medium text-slate-700">
                        Étapes de calcul ou raisonnement (optionnel)
                        <textarea
                          rows={3}
                          value={reasoningSteps}
                          onChange={(e) => setReasoningSteps(e.target.value)}
                          placeholder="Ex. Δ = (-8)² - 4×2×6 = 64 - 48 = 16…"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F7F8FA] p-3 text-sm font-mono text-slate-900 focus:bg-white"
                        />
                      </label>

                      <div className="space-y-3 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-700">
                            Copie PDF ou photo (max. 15 Mo)
                          </span>
                          <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingDrive ? 'Envoi du fichier…' : 'Déposer un fichier'}
                            <input
                              type="file"
                              accept="application/pdf,image/*,.doc,.docx"
                              disabled={uploadingDrive || activeAssignment.status === 'closed'}
                              onChange={(e) => void handleDriveFileUpload(e)}
                              className="sr-only"
                            />
                          </label>
                        </div>

                        {uploadedFileName && attachmentUrl && (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                            <span className="truncate font-medium">
                              Pièce jointe enregistrée : {uploadedFileName}
                            </span>
                            <a
                              href={attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-emerald-800 underline shrink-0"
                            >
                              Ouvrir
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}

                        <label className="block text-xs font-medium text-slate-700">
                          Ou lien vers un document externe (https://, optionnel)
                          <input
                            type="url"
                            value={attachmentUrl}
                            onChange={(e) => setAttachmentUrl(e.target.value)}
                            placeholder="https://…"
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F7F8FA] px-3 py-2 text-sm text-slate-900 focus:bg-white"
                          />
                        </label>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs text-slate-500">
                          {mySubmission
                            ? `Dernier envoi : ${formatShortTime(mySubmission.updatedAt)}`
                            : 'Brouillon non envoyé'}
                        </span>
                        <button
                          type="submit"
                          disabled={saving || activeAssignment.status === 'closed'}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {saving
                            ? 'Envoi…'
                            : mySubmission
                              ? 'Mettre à jour l’envoi'
                              : 'Envoyer l’exercice'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                /* TEACHER GRADING WORKSPACE */
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                    <h4 className="text-sm font-semibold font-display text-slate-900 px-1 pb-1">
                      Copies reçues ({submissions.length})
                    </h4>
                    {submissions.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 px-1 leading-relaxed">
                        Aucune copie envoyée pour ce devoir. Passez en mode « Vue étudiant » en haut de l’écran pour tester l’envoi d’une réponse.
                      </p>
                    ) : (
                      submissions.map((sub) => {
                        const active = activeSubmission?.id === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setSelectedSubmissionId(sub.id)}
                            className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                              active
                                ? 'border-blue-700 bg-blue-50/60'
                                : 'border-transparent hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {sub.studentName}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                              <span>
                                {sub.status === 'graded'
                                  ? `Corrigé · ${sub.score}/${sub.maxScore}`
                                  : sub.status === 'revision_requested'
                                    ? 'À revoir'
                                    : 'En attente'}
                              </span>
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="md:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
                    {!activeSubmission ? (
                      <p className="text-sm text-slate-500 py-10 text-center">
                        Sélectionnez une copie d’étudiant pour la corriger.
                      </p>
                    ) : (
                      <div className="space-y-5">
                        <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-base font-semibold font-display text-slate-900">
                              {activeSubmission.studentName}
                            </h4>
                            <p className="text-xs text-slate-500">
                              Envoyé le {formatShortTime(activeSubmission.updatedAt)}
                            </p>
                          </div>
                          {activeSubmission.attachmentUrl && (
                            <a
                              href={activeSubmission.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                            >
                              Pièce jointe
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>

                        {activeSubmission.liveAnswers.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-slate-500">Réponses rapides du live</p>
                            {activeSubmission.liveAnswers.map((ans, idx) => (
                              <div key={idx} className="text-xs bg-[#F7F8FA] rounded-lg px-3 py-2 text-slate-800">
                                <span className="font-mono text-slate-500 mr-2">Q{idx + 1}.</span>
                                {ans}
                              </div>
                            ))}
                          </div>
                        )}

                        <div>
                          <p className="text-xs font-medium text-slate-500 mb-1">Réponse principale</p>
                          <p className="text-sm text-slate-800 whitespace-pre-line bg-[#F7F8FA] rounded-lg p-3.5">
                            {activeSubmission.answerText}
                          </p>
                        </div>

                        {activeSubmission.reasoningSteps && (
                          <div>
                            <p className="text-xs font-medium text-slate-500 mb-1">Raisonnement / Calculs</p>
                            <p className="text-xs font-mono text-slate-800 whitespace-pre-line bg-[#F7F8FA] rounded-lg p-3.5">
                              {activeSubmission.reasoningSteps}
                            </p>
                          </div>
                        )}

                        {/* Grading rubric */}
                        <div className="pt-4 border-t border-slate-200 space-y-4">
                          <h5 className="text-sm font-semibold font-display text-slate-900">
                            Grille de correction
                          </h5>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <label className="text-xs block">
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-700">Compréhension</span>
                                <span className="font-mono tabular-nums font-medium">{gUnderstanding}/5</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={5}
                                value={gUnderstanding}
                                onChange={(e) =>
                                  handleRubricChange(Number(e.target.value), gMethod, gPresentation)
                                }
                                className="w-full accent-blue-700"
                              />
                            </label>
                            <label className="text-xs block">
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-700">Méthode</span>
                                <span className="font-mono tabular-nums font-medium">{gMethod}/5</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={5}
                                value={gMethod}
                                onChange={(e) =>
                                  handleRubricChange(gUnderstanding, Number(e.target.value), gPresentation)
                                }
                                className="w-full accent-blue-700"
                              />
                            </label>
                            <label className="text-xs block">
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-700">Présentation</span>
                                <span className="font-mono tabular-nums font-medium">{gPresentation}/5</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={5}
                                value={gPresentation}
                                onChange={(e) =>
                                  handleRubricChange(gUnderstanding, gMethod, Number(e.target.value))
                                }
                                className="w-full accent-blue-700"
                              />
                            </label>
                          </div>

                          <div className="flex items-center gap-4">
                            <label className="text-xs font-medium text-slate-700 flex items-center gap-2">
                              <span>Note finale</span>
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={activeAssignment.maxScore}
                                value={gScore}
                                onChange={(e) => setGScore(Number(e.target.value))}
                                className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-mono tabular-nums font-semibold text-slate-900"
                              />
                              <span className="font-mono text-slate-500">/ {activeAssignment.maxScore}</span>
                            </label>
                          </div>

                          <label className="block text-xs font-medium text-slate-700">
                            Correction détaillée et conseils
                            <textarea
                              rows={4}
                              value={gFeedback}
                              onChange={(e) => setGFeedback(e.target.value)}
                              placeholder="Indiquez les points maîtrisés, les erreurs à corriger et la réponse attendue…"
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F7F8FA] p-3 text-sm text-slate-900 focus:bg-white"
                            />
                          </label>

                          <div className="flex flex-wrap justify-end gap-2.5">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleGrade('revision_requested')}
                              className="px-4 py-2 text-xs font-medium text-slate-800 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              Demander une révision
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleGrade('graded')}
                              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              Publier la correction
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
