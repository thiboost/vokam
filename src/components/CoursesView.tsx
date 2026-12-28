import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  GitMerge,
  Layers,
  Plus,
  Radio,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import { CourseSimulation } from './InteractiveSimulations';
import { ExportMenuButton } from './ExportMenuButton';
import { InviteModal } from './InviteModal';
import { exportCourseNotesMarkdown, exportCourseNotesPdf } from '../lib/exportService';
import {
  createCourse,
  createLesson,
  deleteCourse,
  fetchLessons,
  fetchMyEnrollment,
  toggleLessonCompletion,
  updateCoursePublishState,
} from '../lib/classroomService';
import { createPersistedMessage } from '../lib/extendedService';
import { recordStudyActivity } from '../lib/gamificationService';
import { getCourseImageUrl, getReadableError } from '../lib/validation';
import type {
  Course,
  CourseImageKey,
  Enrollment,
  Lesson,
  SimulationType,
  SpotlightLesson,
  UserRole,
} from '../types';

interface CoursesViewProps {
  courses: Course[];
  selectedCourseId: string | null;
  onSelectCourse: (id: string) => void;
  onCoursesChanged: () => Promise<void>;
  onOpenVideoRoom: (roomCode: string) => void;
  onLeadLessonLive: (course: Course, lesson: SpotlightLesson) => void;
  onOpenAssignments: (courseId: string) => void;
  onStartLevelTest?: (course: Course) => void;
  onGenerateFlashcards?: (course: Course, lessonId: string) => void;
  onSeedSample: () => Promise<void>;
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  seeding: boolean;
}

export function CoursesView({
  courses,
  selectedCourseId,
  onSelectCourse,
  onCoursesChanged,
  onOpenVideoRoom,
  onLeadLessonLive,
  onOpenAssignments,
  onStartLevelTest,
  onGenerateFlashcards,
  onSeedSample,
  userId,
  userName,
  effectiveRole,
  isAdmin,
  seeding,
}: CoursesViewProps) {
  const isTeacher = effectiveRole === 'teacher';
  const activeCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const canManageActiveCourse = Boolean(
    activeCourse && isTeacher && (activeCourse.teacherId === userId || isAdmin)
  );

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [quizSelection, setQuizSelection] = useState<Record<string, number>>({});
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [showNewLesson, setShowNewLesson] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // New course form (prioritize IA, Programmation, Montage vidéo)
  const [cTitle, setCTitle] = useState('');
  const [cSubject, setCSubject] = useState('Intelligence Artificielle');
  const [cLevel, setCLevel] = useState('Débutant');
  const [cSummary, setCSummary] = useState('');
  const [cRoom, setCRoom] = useState('');
  const [cSim, setCSim] = useState<SimulationType>('ai');
  const [cImage, setCImage] = useState<CourseImageKey>('ai');
  const [cCommonCore, setCCommonCore] = useState(false);
  const [cCommonGroup, setCCommonGroup] = useState('Tronc commun IA & Prog');
  const [cAiAuto, setCAiAuto] = useState(true);

  // New lesson form
  const [lTitle, setLTitle] = useState('');
  const [lObjective, setLObjective] = useState('');
  const [lContent, setLContent] = useState('');
  const [lQuizQ, setLQuizQ] = useState('');
  const [lQuizOptA, setLQuizOptA] = useState('');
  const [lQuizOptB, setLQuizOptB] = useState('');
  const [lQuizOptC, setLQuizOptC] = useState('');
  const [lQuizCorrect, setLQuizCorrect] = useState(0);

  useEffect(() => {
    if (!activeCourse) {
      setLessons([]);
      setEnrollment(null);
      return;
    }
    let cancelled = false;
    setLoadingLessons(true);
    setError(null);
    setConfirmDeleteCourse(false);
    const isCourseOwner = activeCourse.teacherId === userId;

    Promise.all([
      fetchLessons(activeCourse.id, isCourseOwner && isTeacher, userId, isAdmin),
      fetchMyEnrollment(activeCourse.id, userId),
    ])
      .then(([lsns, enr]) => {
        if (cancelled) return;
        setLessons(lsns);
        setEnrollment(enr);
        setActiveLessonId(lsns[0]?.id || null);
      })
      .catch((err) => {
        if (!cancelled) setError(getReadableError(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingLessons(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCourse?.id, userId, isTeacher, isAdmin]);

  const activeLesson = lessons.find((l) => l.id === activeLessonId) || lessons[0] || null;
  const completedIds = enrollment?.completedLessonIds || [];
  const progressPct = lessons.length > 0 ? Math.round((completedIds.length / lessons.length) * 100) : 0;

  const handleToggleLessonDone = async (lessonId: string) => {
    if (!activeCourse) return;
    setSaving(true);
    setError(null);
    const wasCompleted = Boolean(enrollment?.completedLessonIds.includes(lessonId));
    try {
      const updated = await toggleLessonCompletion({
        courseId: activeCourse.id,
        teacherId: activeCourse.teacherId,
        studentId: userId,
        studentName: userName,
        lessonId,
        existing: enrollment,
      });
      setEnrollment(updated);
      if (!wasCompleted && updated.completedLessonIds.includes(lessonId)) {
        void recordStudyActivity({
          course: activeCourse,
          studentId: userId,
          studentName: userName,
          xpDelta: 30,
          minutesDelta: 10,
        });
        setNotice('Chapitre terminé ! +30 XP ajoutés à votre progression.');
      }
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const newId = await createCourse({
        title: cTitle,
        subject: cSubject,
        level: cLevel,
        summary: cSummary,
        roomCode: cRoom || `${cSubject.slice(0, 4)}-${Math.floor(100 + Math.random() * 899)}`,
        simulationType: cSim,
        imageKey: cImage,
        teacherId: userId,
        teacherName: userName,
        isPublished: true,
        isCommonCore: cCommonCore,
        commonCoreGroup: cCommonCore ? cCommonGroup : '',
        sharedRoomCode: cCommonCore ? 'TC-TECH' : '',
        aiAutoReplyEnabled: cAiAuto,
      });
      setCTitle('');
      setCSummary('');
      setCRoom('');
      setCCommonCore(false);
      setShowNewCourse(false);
      await onCoursesChanged();
      onSelectCourse(newId);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSendLessonToDiscussion = async () => {
    if (!activeCourse || !activeLesson) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await createPersistedMessage({
        courseId: activeCourse.id,
        senderId: userId,
        senderName: userName,
        role: effectiveRole,
        kind: 'announcement',
        text: `📚 Leçon envoyée en direct : « ${activeLesson.title} »\nObjectif : ${activeLesson.objective}\n${activeLesson.content.slice(0, 420)}`,
      });
      onLeadLessonLive(activeCourse, {
        id: activeLesson.id,
        courseId: activeCourse.id,
        title: activeLesson.title,
        objective: activeLesson.objective,
      });
      setNotice(`La leçon « ${activeLesson.title} » a été partagée dans le fil de discussion et le direct.`);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    setSaving(true);
    setError(null);
    try {
      const newId = await createLesson({
        courseId: activeCourse.id,
        teacherId: userId,
        title: lTitle,
        orderIndex: lessons.length,
        objective: lObjective,
        content: lContent,
        quizQuestion: lQuizQ,
        quizOptions: [lQuizOptA, lQuizOptB, lQuizOptC].filter((x) => x.trim().length > 0),
        quizCorrectIndex: lQuizCorrect,
      });
      setLTitle('');
      setLObjective('');
      setLContent('');
      setLQuizQ('');
      setLQuizOptA('');
      setLQuizOptB('');
      setLQuizOptC('');
      setShowNewLesson(false);
      const updated = await fetchLessons(
        activeCourse.id,
        activeCourse.teacherId === userId,
        userId,
        isAdmin
      );
      setLessons(updated);
      setActiveLessonId(newId);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoursePublish = async () => {
    if (!activeCourse || !canManageActiveCourse) return;
    setSaving(true);
    setError(null);
    try {
      await updateCoursePublishState(activeCourse.id, !activeCourse.isPublished);
      await onCoursesChanged();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActiveCourse = async () => {
    if (!activeCourse || !canManageActiveCourse) return;
    setSaving(true);
    setError(null);
    try {
      await deleteCourse(activeCourse.id);
      setConfirmDeleteCourse(false);
      await onCoursesChanged();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto">
        <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-xl font-semibold font-display text-slate-900">
          Aucun cours publié pour le moment
        </h2>
        <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
          {isTeacher
            ? 'Créez votre premier cours interactif ou chargez un programme de départ contenant trois matières, des chapitres et un devoir en live.'
            : 'Votre enseignant n’a pas encore publié de cours. Revenez bientôt pour accéder aux chapitres et aux exercices.'}
        </p>
        {isTeacher && (
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedSample}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {seeding ? 'Chargement…' : 'Charger le programme d’exemple'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewCourse(true)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Créer un cours
            </button>
          </div>
        )}
        {error && <p className="text-sm text-red-700 mt-4">{error}</p>}

        {isTeacher && showNewCourse && (
          <form onSubmit={handleCreateCourse} className="mt-8 text-left border-t border-slate-200 pt-6 space-y-4">
            <h3 className="text-base font-semibold font-display text-slate-900">Nouveau cours</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-medium text-slate-700">
                Titre du cours
                <input
                  required
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  placeholder="Ex. Fonctions exponentielles"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Matière
                <input
                  required
                  value={cSubject}
                  onChange={(e) => setCSubject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Niveau
                <input
                  required
                  value={cLevel}
                  onChange={(e) => setCLevel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Simulateur interactif
                <select
                  value={cSim}
                  onChange={(e) => setCSim(e.target.value as SimulationType)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white"
                >
                  <option value="ai">Atelier IA &amp; Prompting</option>
                  <option value="coding">Atelier Programmation sécurisée</option>
                  <option value="editing">Atelier Montage vidéo</option>
                  <option value="cyber">Atelier Cybersécurité</option>
                  <option value="pentesting">Lab Pentesting OWASP</option>
                  <option value="quadratic">Courbe quadratique (Maths)</option>
                  <option value="circuit">Circuit &amp; Loi d’Ohm (Physique)</option>
                  <option value="steps">Atelier de synthèse (Lettres)</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Résumé
              <textarea
                required
                rows={3}
                value={cSummary}
                onChange={(e) => setCSummary(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                placeholder="Objectifs et contenu principal du cours…"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCourse(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                Publier le cours
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header row + course selector */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-semibold font-display text-slate-900 tracking-tight">
            Classes & cours interactifs
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Explorez les chapitres, dirigez les leçons en direct et invitez vos camarades ou étudiants.
          </p>
        </div>
        {isTeacher && (
          <button
            type="button"
            onClick={() => setShowNewCourse((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Créer une classe
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
          {notice}
        </div>
      )}

      {/* New course creation drawer */}
      {isTeacher && showNewCourse && (
        <form onSubmit={handleCreateCourse} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold font-display text-slate-900">Créer un nouveau cours</h3>
            <button
              type="button"
              onClick={() => setShowNewCourse(false)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Fermer
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Titre
              <input
                required
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                placeholder="Ex. Cinétique chimique"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Matière
              <input
                required
                value={cSubject}
                onChange={(e) => setCSubject(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Niveau
              <input
                required
                value={cLevel}
                onChange={(e) => setCLevel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Code de salle visio
              <input
                value={cRoom}
                onChange={(e) => setCRoom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono uppercase text-slate-900"
                placeholder="Ex. CHIM-401"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Atelier interactif
              <select
                value={cSim}
                onChange={(e) => setCSim(e.target.value as SimulationType)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="ai">Atelier IA &amp; Prompting</option>
                <option value="coding">Atelier Programmation sécurisée</option>
                <option value="editing">Atelier Montage vidéo</option>
                <option value="cyber">Atelier Cybersécurité</option>
                <option value="pentesting">Lab Pentesting OWASP</option>
                <option value="quadratic">Courbe quadratique</option>
                <option value="circuit">Circuit &amp; Loi d’Ohm</option>
                <option value="steps">Atelier de synthèse</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Illustration
              <select
                value={cImage}
                onChange={(e) => setCImage(e.target.value as CourseImageKey)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white"
              >
                <option value="ai">Intelligence Artificielle</option>
                <option value="coding">Programmation</option>
                <option value="editing">Montage vidéo</option>
                <option value="cyber">Cybersécurité</option>
                <option value="pentesting">Pentesting</option>
                <option value="network">Réseaux &amp; Systèmes</option>
                <option value="studio">Studio</option>
                <option value="math">Mathématiques</option>
                <option value="physics">Physique</option>
                <option value="literature">Lettres</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cCommonCore}
                onChange={(e) => setCCommonCore(e.target.checked)}
                className="rounded border-slate-300"
              />
              Inclure dans un tronc commun
            </label>
            {cCommonCore && (
              <input
                value={cCommonGroup}
                onChange={(e) => setCCommonGroup(e.target.value)}
                placeholder="Nom du tronc commun"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            )}
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cAiAuto}
                onChange={(e) => setCAiAuto(e.target.checked)}
                className="rounded border-slate-300"
              />
              Réponses automatiques Assistant IA Vokam dans les discussions
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            Présentation du cours
            <textarea
              required
              rows={2}
              value={cSummary}
              onChange={(e) => setCSummary(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              placeholder="Décrivez brièvement ce que les étudiants vont apprendre…"
            />
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? 'Publication…' : 'Publier le cours'}
            </button>
          </div>
        </form>
      )}

      {/* Course cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {courses.map((course) => {
          const isSelected = activeCourse?.id === course.id;
          return (
            <button
              key={course.id}
              type="button"
              onClick={() => onSelectCourse(course.id)}
              className={`text-left bg-white rounded-xl border overflow-hidden transition-colors flex flex-col ${
                isSelected ? 'border-blue-700 ring-1 ring-blue-700' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                <ResilientImage
                  src={getCourseImageUrl(course.imageKey)}
                  alt={course.title}
                  fallbackTitle={course.subject}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <span>{course.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{course.level}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{course.roomCode}</span>
                </div>
                <h3 className="text-base font-semibold font-display text-slate-900 mt-1.5">
                  {course.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                  {course.summary}
                </p>
                {(course.isCommonCore || course.aiAutoReplyEnabled) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100">
                    {course.isCommonCore && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        <GitMerge className="w-3 h-3" />
                        {course.commonCoreGroup || 'Tronc commun'}
                      </span>
                    )}
                    {course.aiAutoReplyEnabled && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-50 text-violet-700 border border-violet-200">
                        <Sparkles className="w-3 h-3" />
                        IA auto
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active course workspace */}
      {activeCourse && (
        <div className="space-y-6 pt-4 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span>{activeCourse.subject}</span>
                <span aria-hidden="true">·</span>
                <span>{activeCourse.level}</span>
                <span aria-hidden="true">·</span>
                <span>Enseignant : {activeCourse.teacherName}</span>
                {!isTeacher && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      Progression {progressPct}%
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-xl font-semibold font-display text-slate-900 mt-1">
                {activeCourse.title}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ExportMenuButton
                label="Exporter le cours"
                options={[
                  {
                    label: 'Notes du cours (PDF)',
                    hint: 'Tous les chapitres',
                    format: 'pdf',
                    onSelect: () => exportCourseNotesPdf(activeCourse, lessons),
                  },
                  {
                    label: 'Notes du cours (Markdown)',
                    hint: 'Fichier .md structuré',
                    format: 'md',
                    onSelect: () => exportCourseNotesMarkdown(activeCourse, lessons),
                  },
                ]}
              />
              {!isTeacher && onStartLevelTest && (
                <button
                  type="button"
                  onClick={() => onStartLevelTest(activeCourse)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  Test de niveau
                </button>
              )}
              {activeCourse.isCommonCore && activeCourse.sharedRoomCode && (
                <button
                  type="button"
                  onClick={() => onOpenVideoRoom(activeCourse.sharedRoomCode!)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <GitMerge className="w-4 h-4" />
                  Tronc commun
                </button>
              )}
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                Inviter
              </button>
              <button
                type="button"
                onClick={() => onOpenVideoRoom(activeCourse.roomCode)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Video className="w-4 h-4" />
                Ouvrir la visio
              </button>
              <button
                type="button"
                onClick={() => onOpenAssignments(activeCourse.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Voir les devoirs
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {canManageActiveCourse && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleCoursePublish()}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50"
                  >
                    {activeCourse.isPublished ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Masquer
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Publier
                      </>
                    )}
                  </button>
                  {confirmDeleteCourse ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDeleteActiveCourse()}
                        className="min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl bg-red-700 text-white hover:bg-red-800"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCourse(false)}
                        className="min-h-[44px] px-2 text-xs text-slate-600"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label="Supprimer cette classe"
                      title="Supprimer cette classe"
                      onClick={() => setConfirmDeleteCourse(true)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:border-red-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Interactive Simulation Stage */}
          <CourseSimulation type={activeCourse.simulationType} />

          {/* Lessons & Inline Quiz */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold font-display text-slate-900">Chapitres du cours</h4>
                {isTeacher && (activeCourse.teacherId === userId || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => setShowNewLesson((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter
                  </button>
                )}
              </div>

              {loadingLessons ? (
                <p className="text-xs text-slate-500 py-4">Chargement des chapitres…</p>
              ) : lessons.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Aucun chapitre publié dans ce cours.</p>
              ) : (
                <div className="space-y-1.5">
                  {lessons.map((lesson, idx) => {
                    const isDone = completedIds.includes(lesson.id);
                    const isActive = activeLesson?.id === lesson.id;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setActiveLessonId(lesson.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                          isActive
                            ? 'border-blue-700 bg-blue-50/60 text-slate-900'
                            : 'border-transparent hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="text-sm truncate">
                          {String(idx + 1).padStart(2, '0')}. {lesson.title}
                        </span>
                        {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
              {showNewLesson && isTeacher ? (
                <form onSubmit={handleCreateLesson} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-semibold font-display text-slate-900">
                      Nouveau chapitre
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowNewLesson(false)}
                      className="text-xs text-slate-600 hover:text-slate-900"
                    >
                      Annuler
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block text-xs font-medium text-slate-700">
                      Titre du chapitre
                      <input
                        required
                        value={lTitle}
                        onChange={(e) => setLTitle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-700">
                      Objectif pédagogique
                      <input
                        required
                        value={lObjective}
                        onChange={(e) => setLObjective(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                      />
                    </label>
                  </div>
                  <label className="block text-xs font-medium text-slate-700">
                    Contenu de la leçon
                    <textarea
                      required
                      rows={4}
                      value={lContent}
                      onChange={(e) => setLContent(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </label>
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Question de vérification (optionnelle)
                      <input
                        value={lQuizQ}
                        onChange={(e) => setLQuizQ(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                      />
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        value={lQuizOptA}
                        onChange={(e) => setLQuizOptA(e.target.value)}
                        placeholder="Choix 1"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                      <input
                        value={lQuizOptB}
                        onChange={(e) => setLQuizOptB(e.target.value)}
                        placeholder="Choix 2"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                      <input
                        value={lQuizOptC}
                        onChange={(e) => setLQuizOptC(e.target.value)}
                        placeholder="Choix 3"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <label className="block text-xs font-medium text-slate-700">
                      Bonne réponse
                      <select
                        value={lQuizCorrect}
                        onChange={(e) => setLQuizCorrect(Number(e.target.value))}
                        className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm bg-white"
                      >
                        <option value={0}>Choix 1</option>
                        <option value={1}>Choix 2</option>
                        <option value={2}>Choix 3</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                    >
                      Enregistrer le chapitre
                    </button>
                  </div>
                </form>
              ) : activeLesson ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Objectif : {activeLesson.objective}</p>
                      <h4 className="text-lg font-semibold font-display text-slate-900 mt-1">
                        {activeLesson.title}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeCourse && onGenerateFlashcards && (
                        <button
                          type="button"
                          onClick={() => onGenerateFlashcards(activeCourse, activeLesson.id)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Flashcards IA
                        </button>
                      )}
                      {activeCourse && (
                        <ExportMenuButton
                          label="Exporter la leçon"
                          size="sm"
                          options={[
                            {
                              label: 'Cette leçon (PDF)',
                              format: 'pdf',
                              onSelect: () => exportCourseNotesPdf(activeCourse, lessons, activeLesson),
                            },
                            {
                              label: 'Cette leçon (Markdown)',
                              format: 'md',
                              onSelect: () =>
                                exportCourseNotesMarkdown(activeCourse, lessons, activeLesson),
                            },
                          ]}
                        />
                      )}
                      {isTeacher && activeCourse && (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSendLessonToDiscussion()}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Envoyer dans la discussion
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onLeadLessonLive(activeCourse, {
                                id: activeLesson.id,
                                courseId: activeCourse.id,
                                title: activeLesson.title,
                                objective: activeLesson.objective,
                              })
                            }
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Radio className="w-3.5 h-3.5" />
                            Diriger en direct
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-[15px] text-slate-700 leading-7 whitespace-pre-line max-w-[68ch]">
                    {activeLesson.content}
                  </p>

                  {activeLesson.quizQuestion && activeLesson.quizOptions.length > 0 && (
                    <div className="pt-5 border-t border-slate-200 space-y-3">
                      <h5 className="text-sm font-semibold font-display text-slate-900">
                        Vérification rapide
                      </h5>
                      <p className="text-sm text-slate-700">{activeLesson.quizQuestion}</p>
                      <div className="space-y-2">
                        {activeLesson.quizOptions.map((opt, idx) => {
                          const picked = quizSelection[activeLesson.id];
                          const isPicked = picked === idx;
                          const isCorrect = idx === activeLesson.quizCorrectIndex;
                          const showState = picked !== undefined;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                setQuizSelection((prev) => ({ ...prev, [activeLesson.id]: idx }))
                              }
                              className={`w-full text-left px-4 py-2.5 text-sm rounded-lg border transition-colors ${
                                showState && isPicked && isCorrect
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-medium'
                                  : showState && isPicked && !isCorrect
                                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSelection[activeLesson.id] !== undefined && (
                        <p className="text-xs font-medium text-slate-700">
                          {quizSelection[activeLesson.id] === activeLesson.quizCorrectIndex
                            ? 'Exact. Vous pouvez marquer ce chapitre comme terminé.'
                            : 'Pas tout à fait. Relisez le paragraphe ou testez le simulateur ci-dessus.'}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500">
                      {completedIds.includes(activeLesson.id)
                        ? 'Chapitre validé dans votre suivi'
                        : 'Non encore validé'}
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleToggleLessonDone(activeLesson.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        completedIds.includes(activeLesson.id)
                          ? 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {completedIds.includes(activeLesson.id)
                        ? 'Marquer non terminé'
                        : 'Valider le chapitre'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Sélectionnez un chapitre pour commencer la lecture.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {inviteOpen && activeCourse && (
        <InviteModal
          course={activeCourse}
          initialMode="video"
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
