import React, { useEffect, useState } from 'react';
import tutoringImg from '../assets/images/vokam_tutoring_1798350706564.jpg';
import {
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  ANGLOPHONE_CLASSES,
  ANGLOPHONE_EXAMS,
  FRANCOPHONE_CLASSES,
  FRANCOPHONE_EXAMS,
  TUTORING_SUBJECTS,
  formatFcfa,
  getDaysRemaining,
  type EducationSystem,
} from '../lib/vokamConfig';
import {
  createBookingRequest,
  createStudyGroup,
  deleteStudyGroup,
  fetchBookings,
  fetchStudyGroups,
  joinStudyGroup,
  leaveStudyGroup,
  updateBookingStatus,
} from '../lib/vokamService';
import {
  buildAbsenceMessage,
  buildParentRelationLabel,
  createWhatsAppQueue,
} from '../lib/whatsappQueueService';
import { buildStudentDisplayName } from '../lib/roleLogic';
import {
  buildPeerStudyGroupPayload,
  canDeleteStudyGroup,
  filterStudyGroups,
  findGroupByRoomCode,
  generatePeerRoomCode,
  isMemberOfStudyGroup,
  normalizeStudyRoomCode,
  type StudyGroupFilter,
} from '../lib/peerStudyLogic';
import { STARTER_TUTORING_COURSES } from '../lib/starterCourses';
import { StarterQcmCard } from './StarterQcmCard';
import type { BookingRequest, ChildProfile, StudyGroup, WhatsAppQueue } from '../types/vokam';

interface StudyRoomTarget {
  code: string;
  title: string;
  subject: string;
  isPeerLed?: boolean;
}

interface TutoringAndGroupsViewProps {
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
  isAdmin: boolean;
  activeChild?: ChildProfile | null;
  onQueueCreated: (queue: WhatsAppQueue) => void;
  onStartVideo: (room?: StudyRoomTarget) => void;
}

const DIAGNOSTIC_10 = [
  { fr: '1. Combien font 3 × 8 + 6 ?', en: '1. What is 3 × 8 + 6?', opts: ['24', '30', '42'], ok: 1 },
  { fr: '2. Résoudre : 2x = 14', en: '2. Solve: 2x = 14', opts: ['5', '7', '12'], ok: 1 },
  { fr: '3. Forme correcte du pluriel de « travail »', en: '3. Plural of "analysis"', opts: ['travails / analysises', 'travaux / analyses', 'traveaux / analys'], ok: 1 },
  { fr: '4. Un triangle rectangle a un angle de…', en: '4. A right triangle has an angle of…', opts: ['60°', '90°', '120°'], ok: 1 },
  { fr: '5. Unité de la résistance électrique', en: '5. Unit of electrical resistance', opts: ['Watt', 'Ohm (Ω)', 'Volt'], ok: 1 },
  { fr: '6. 25% de 200 FCFA =', en: '6. 25% of 200 FCFA =', opts: ['25 FCFA', '50 FCFA', '75 FCFA'], ok: 1 },
  { fr: '7. Capitale du Cameroun', en: '7. Capital of Cameroon', opts: ['Douala', 'Yaoundé', 'Garoua'], ok: 1 },
  { fr: '8. Aire d’un rectangle 5m × 4m', en: '8. Area of a 5m × 4m rectangle', opts: ['9 m²', '18 m²', '20 m²'], ok: 2 },
  { fr: '9. Organe de la respiration humaine', en: '9. Main organ of breathing', opts: ['Poumons / Lungs', 'Cœur / Heart', 'Foie / Liver'], ok: 0 },
  { fr: '10. Traduire « réussir » en anglais', en: '10. Translate "succeed" to French', opts: ['échouer', 'réussir', 'oublier'], ok: 1 },
];

export function TutoringAndGroupsView({
  userId,
  userName,
  effectiveRole,
  isAdmin,
  activeChild = null,
  onQueueCreated,
  onStartVideo,
}: TutoringAndGroupsViewProps) {
  const { lang, t } = useLanguage();
  const effectiveChild = effectiveRole === 'teacher' ? null : activeChild;
  const studentDisplayName = buildStudentDisplayName(userName, effectiveChild);
  const [subTab, setSubTab] = useState<'groups' | 'bookings' | 'diagnostic'>('groups');
  const [system, setSystem] = useState<EducationSystem>(effectiveChild?.system || 'francophone');
  const [selectedClass, setSelectedClass] = useState<string>(effectiveChild?.classLevel || '3e');
  const [selectedExam, setSelectedExam] = useState<string>(
    effectiveChild?.system === 'anglophone' ? 'GCE Ordinary Level' : 'BEPC'
  );
  const [examDateIso, setExamDateIso] = useState('2027-06-15');
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Create group form (teacher supervised)
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [gTitle, setGTitle] = useState('');
  const [gSubject, setGSubject] = useState('Mathématiques');
  const [gMax, setGMax] = useState(6);
  const [gPrice, setGPrice] = useState(1500);
  const [gSchedule, setGSchedule] = useState('Lun & Mer 17h00');

  // Create peer-led study circle form (available to students & teachers, free)
  const [showNewPeerGroup, setShowNewPeerGroup] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pSubject, setPSubject] = useState('Mathématiques');
  const [pObjective, setPObjective] = useState('');
  const [pMax, setPMax] = useState(6);
  const [pSchedule, setPSchedule] = useState('Samedi 15h00');
  const [pRoomCode, setPRoomCode] = useState(() => generatePeerRoomCode());

  // Groups filter, search, quick-join by code & copy feedback
  const [groupFilter, setGroupFilter] = useState<StudyGroupFilter>('all');
  const [groupSearch, setGroupSearch] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  // Booking form (student/parent)
  const [bSubject, setBSubject] = useState('Mathématiques');
  const [bDate, setBDate] = useState('');
  const [bPhone, setBPhone] = useState(effectiveChild?.parentWhatsapp || '+237 6');
  const [bParentLang, setBParentLang] = useState<'fr' | 'en'>(effectiveChild?.preferredLang || lang);
  const [bPrice, setBPrice] = useState(2500);

  useEffect(() => {
    if (!effectiveChild) return;
    setSystem(effectiveChild.system);
    if (effectiveChild.classLevel) setSelectedClass(effectiveChild.classLevel);
    setSelectedExam(effectiveChild.system === 'anglophone' ? 'GCE Ordinary Level' : 'BEPC');
    if (effectiveChild.parentWhatsapp) setBPhone(effectiveChild.parentWhatsapp);
    setBParentLang(effectiveChild.preferredLang);
  }, [effectiveChild?.id]);

  // Diagnostic 10 questions
  const [diagAnswers, setDiagAnswers] = useState<Record<number, number>>({});
  const [diagSubmitted, setDiagSubmitted] = useState(false);

  const loadData = async () => {
    try {
      const [g, b] = await Promise.all([fetchStudyGroups(), fetchBookings(userId, isAdmin)]);
      setGroups(g);
      setBookings(b);
    } catch {
      setNotice(
        t(
          'Impossible de charger les groupes ou réservations pour le moment.',
          'Unable to load groups or bookings right now.'
        )
      );
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isAdmin]);

  const classOptions = system === 'francophone' ? FRANCOPHONE_CLASSES : ANGLOPHONE_CLASSES;
  const examOptions = system === 'francophone' ? FRANCOPHONE_EXAMS : ANGLOPHONE_EXAMS;
  const daysToExam = getDaysRemaining(examDateIso);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createStudyGroup({
        teacherId: userId,
        teacherName: userName,
        title: gTitle.trim() || `${gSubject} — ${selectedClass}`,
        subject: gSubject,
        classLevel: selectedClass,
        system,
        maxStudents: Math.min(6, Math.max(2, gMax)),
        enrolledStudentIds: [],
        enrolledStudentNames: [],
        waitlistStudentIds: [],
        pricePerStudentXaf: gPrice,
        scheduleLabel: gSchedule,
        parentWhatsappMap: {},
        roomCode: `GRP-${Math.floor(100 + Math.random() * 899)}`,
        isOpen: true,
      });
      setGTitle('');
      setShowNewGroup(false);
      setNotice(t('Groupe de répétition créé !', 'Study group created!'));
      await loadData();
    } catch {
      setNotice(t('Impossible de créer le groupe.', 'Could not create group.'));
    }
  };

  const handleCreatePeerGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = buildPeerStudyGroupPayload({
        creatorId: userId,
        creatorName: studentDisplayName,
        title: pTitle,
        subject: pSubject,
        objective: pObjective,
        classLevel: selectedClass,
        system,
        maxStudents: pMax,
        scheduleLabel: pSchedule,
        roomCode: pRoomCode,
      });
      await createStudyGroup(payload);
      setPTitle('');
      setPObjective('');
      setPRoomCode(generatePeerRoomCode());
      setShowNewPeerGroup(false);
      setGroupFilter('peer');
      setNotice(
        t(
          `Cercle d’entraide créé ! Partagez le code ${payload.roomCode} avec vos camarades.`,
          `Peer study group created! Share code ${payload.roomCode} with your classmates.`
        )
      );
      await loadData();
    } catch {
      setNotice(
        t(
          'Impossible de créer le groupe d’entraide pour le moment.',
          'Could not create the peer study group right now.'
        )
      );
    }
  };

  const handleJoinGroup = async (group: StudyGroup) => {
    setBusyGroupId(group.id);
    try {
      const phone = group.isPeerLed ? '' : bPhone;
      const res = await joinStudyGroup(group, userId, studentDisplayName, phone);
      if (res === 'enrolled') setNotice(t('Place réservée dans le groupe !', 'Seat reserved in group!'));
      else if (res === 'waitlist') setNotice(t('Groupe complet : ajouté en liste d’attente.', 'Group full: added to waitlist.'));
      else setNotice(t('Vous êtes déjà inscrit.', 'Already enrolled.'));
      await loadData();
    } catch {
      setNotice(t('Impossible de rejoindre ce groupe pour le moment.', 'Could not join this group right now.'));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleLeaveGroup = async (group: StudyGroup) => {
    setBusyGroupId(group.id);
    try {
      await leaveStudyGroup(group.id, userId);
      setNotice(t('Vous avez quitté ce groupe.', 'You left this group.'));
      await loadData();
    } catch {
      setNotice(t('Impossible de quitter ce groupe pour le moment.', 'Could not leave this group right now.'));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleDeleteGroup = async (group: StudyGroup) => {
    setBusyGroupId(group.id);
    try {
      await deleteStudyGroup(group.id);
      setNotice(t('Groupe supprimé.', 'Group deleted.'));
      await loadData();
    } catch {
      setNotice(t('Impossible de supprimer ce groupe.', 'Could not delete this group.'));
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleCopyCode = async (group: StudyGroup) => {
    try {
      await navigator.clipboard.writeText(group.roomCode);
      setCopiedGroupId(group.id);
      window.setTimeout(() => setCopiedGroupId((cur) => (cur === group.id ? null : cur)), 1800);
    } catch {
      setNotice(t(`Code de la salle : ${group.roomCode}`, `Room code: ${group.roomCode}`));
    }
  };

  const handleQuickJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeStudyRoomCode(joinCodeInput);
    if (code.length < 4) {
      setNotice(t('Saisissez un code de salle valide (ex. PAIR-4K9X).', 'Enter a valid room code (e.g. PAIR-4K9X).'));
      return;
    }
    const matched = findGroupByRoomCode(groups, code);
    onStartVideo({
      code,
      title: matched ? matched.title : t(`Salle d’étude ${code}`, `Study room ${code}`),
      subject: matched ? matched.subject : t('Entraide entre élèves', 'Peer study'),
      isPeerLed: matched ? Boolean(matched.isPeerLed) : true,
    });
    setJoinCodeInput('');
  };

  const visibleGroups = filterStudyGroups(groups, groupFilter, groupSearch);
  const peerCount = groups.filter((g) => g.isPeerLed).length;
  const teacherCount = groups.length - peerCount;

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createBookingRequest({
        teacherId: 'open_pool',
        teacherName: t('Professeur Vokam', 'Vokam Tutor'),
        studentId: userId,
        studentName: studentDisplayName,
        parentWhatsapp: bPhone,
        parentLang: bParentLang,
        pillar: 'tutoring',
        subject: bSubject,
        classLevel: selectedClass,
        system,
        dateTimeIso: bDate || new Date(Date.now() + 86400000).toISOString().slice(0, 16),
        durationMinutes: 60,
        hourlyRateXaf: bPrice,
        status: 'pending',
        roomCode: `TUT-${Math.floor(100 + Math.random() * 899)}`,
        notes: '',
      });
      setNotice(t('Demande de séance enregistrée !', 'Session booking saved!'));
      await loadData();
    } catch {
      setNotice(t('Erreur lors de la réservation.', 'Booking error.'));
    }
  };

  const handleMarkAbsent10Min = async (b: BookingRequest) => {
    try {
      await updateBookingStatus(b.id, 'absent');
      const proposed = t('demain à la même heure', 'tomorrow at the same time');
      const queue = await createWhatsAppQueue({
        kind: 'absence',
        title: `${t('Absence & Report', 'Absence & Reschedule')} · ${b.studentName}`,
        teacherId: userId,
        teacherName: userName,
        recipients: [
          {
            id: `abs_${b.id}`,
            studentId: b.studentId,
            studentName: b.studentName,
            parentLabel: buildParentRelationLabel(b.studentName, 'parent', b.parentLang),
            phone: b.parentWhatsapp,
            parentLang: b.parentLang,
            message: buildAbsenceMessage({
              lang: b.parentLang,
              studentName: b.studentName,
              subject: b.subject,
              proposedSlot: proposed,
            }),
            status: 'pending',
          },
        ],
      });
      await loadData();
      onQueueCreated(queue);
    } catch {
      setNotice(
        t('Impossible d’enregistrer l’absence pour le moment.', 'Could not record the absence right now.')
      );
    }
  };

  const diagScore = DIAGNOSTIC_10.reduce(
    (sum, q, i) => sum + (diagAnswers[i] === q.ok ? 1 : 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="rounded-3xl overflow-hidden border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-sky-300">
            {t('Répétitions scolaires', 'School Tutoring')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            {t('Francophone & Anglophone', 'Francophone & Anglophone')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
            {t(
              'Objectif actuel :',
              'Current target:'
            )}{' '}
            <span className="font-semibold text-slate-900 dark:text-white">{selectedExam}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono font-bold text-blue-700 dark:text-sky-300 tabular-nums">J-{daysToExam}</span>
          </p>
          <div className="pt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSubTab('groups');
                setShowNewGroup(false);
                setShowNewPeerGroup((v) => {
                  const next = !v;
                  if (next) setPRoomCode(generatePeerRoomCode());
                  return next;
                });
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t('Créer un groupe d’entraide (gratuit)', 'Create peer study group (free)')}
            </button>
            {effectiveRole === 'teacher' && (
              <button
                type="button"
                onClick={() => {
                  setSubTab('groups');
                  setShowNewPeerGroup(false);
                  setShowNewGroup((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0B1B30] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('Créer un groupe encadré (2–6)', 'Create tutor group (2–6)')}
              </button>
            )}
          </div>
        </div>
        <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[190px] bg-slate-900">
          <img
            src={tutoringImg}
            alt={t('Répétition scolaire Vokam', 'Vokam tutoring session')}
            className="w-full h-full object-cover object-center"
          />
        </div>
      </div>

      {/* System / Class / Exam Selector */}
      <div className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {t('Système', 'System')}
          <select
            value={system}
            onChange={(e) => {
              const s = e.target.value as EducationSystem;
              setSystem(s);
              setSelectedClass(s === 'francophone' ? '3e' : 'Form 5');
              setSelectedExam(s === 'francophone' ? 'BEPC' : 'GCE Ordinary Level');
            }}
            className="mt-1.5 w-full rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] text-slate-900 dark:text-white px-3 py-2 text-sm"
          >
            <option value="francophone">Francophone</option>
            <option value="anglophone">Anglophone</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {t('Classe / Niveau', 'Class / Level')}
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] text-slate-900 dark:text-white px-3 py-2 text-sm"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {t('Examen visé', 'Target exam')}
          <select
            value={selectedExam}
            onChange={(e) => setSelectedExam(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] text-slate-900 dark:text-white px-3 py-2 text-sm"
          >
            {examOptions.map((ex) => (
              <option key={ex} value={ex}>{ex}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {t("Date d'examen", 'Exam date')}
          <input
            type="date"
            value={examDateIso}
            onChange={(e) => setExamDateIso(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#0B1B30] text-slate-900 dark:text-white px-3 py-2 text-sm tabular-nums"
          />
        </label>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'groups', label: t('Groupes (2 à 6)', 'Small groups (2-6)') },
          { id: 'bookings', label: t('Réservations', 'Bookings') },
          { id: 'diagnostic', label: t('Diagnostic 10 questions', '10-question diagnostic') },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
              subTab === tab.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PEER STUDY CIRCLES & SMALL GROUPS */}
      {subTab === 'groups' && (
        <div className="space-y-4">
          {showNewPeerGroup && (
            <form
              onSubmit={(e) => void handleCreatePeerGroup(e)}
              className="bg-white dark:bg-[#0E2038] border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t('Nouveau cercle d’entraide entre élèves', 'New peer study circle')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(
                      'Gratuit · Sans enseignant requis · Salle vidéo, tableau blanc et chat local inclus. Aucun numéro de téléphone n’est partagé.',
                      'Free · No teacher required · Live video, whiteboard, and local chat included. No phone numbers are shared.'
                    )}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {pRoomCode}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder={t('Titre (ex. Révision Maths BEPC)', 'Title (e.g. GCE Maths revision)')}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
                <select
                  value={pSubject}
                  onChange={(e) => setPSubject(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                >
                  {TUTORING_SUBJECTS.map((s) => (
                    <option key={s.id} value={lang === 'en' ? s.en : s.fr}>
                      {lang === 'en' ? s.en : s.fr}
                    </option>
                  ))}
                </select>
                <input
                  value={pSchedule}
                  onChange={(e) => setPSchedule(e.target.value)}
                  placeholder={t('Horaire (ex. Samedi 15h00)', 'Schedule (e.g. Sat 3:00 PM)')}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
                <input
                  value={pObjective}
                  onChange={(e) => setPObjective(e.target.value)}
                  maxLength={240}
                  placeholder={t('Objectif de la séance (optionnel)', 'Session goal (optional)')}
                  className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('Max élèves', 'Max students')}
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={pMax}
                    onChange={(e) => setPMax(Number(e.target.value))}
                    className="w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm tabular-nums"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewPeerGroup(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t('Annuler', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  {t('Publier le cercle d’entraide', 'Publish peer group')}
                </button>
              </div>
            </form>
          )}

          {showNewGroup && (
            <form onSubmit={(e) => void handleCreateGroup(e)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input value={gTitle} onChange={(e) => setGTitle(e.target.value)} placeholder={t('Nom du groupe encadré', 'Tutor group title')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <select value={gSubject} onChange={(e) => setGSubject(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm">
                {TUTORING_SUBJECTS.map((s) => (
                  <option key={s.id} value={lang === 'en' ? s.en : s.fr}>{lang === 'en' ? s.en : s.fr}</option>
                ))}
              </select>
              <input value={gSchedule} onChange={(e) => setGSchedule(e.target.value)} placeholder="Lun & Mer 17h00" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <input type="number" min={2} max={6} value={gMax} onChange={(e) => setGMax(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <input type="number" min={500} step={250} value={gPrice} onChange={(e) => setGPrice(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <button type="submit" className="min-h-[42px] rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">
                {t('Publier le groupe', 'Publish group')}
              </button>
            </form>
          )}

          {/* Filter, search & quick-join by room code */}
          <div className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: t(`Tous (${groups.length})`, `All (${groups.length})`) },
                  { id: 'peer', label: t(`Entre élèves (${peerCount})`, `Peer study (${peerCount})`) },
                  { id: 'teacher', label: t(`Avec enseignant (${teacherCount})`, `With tutor (${teacherCount})`) },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGroupFilter(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    groupFilter === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 lg:max-w-lg">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder={t('Rechercher matière, classe…', 'Search subject, level…')}
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F0F9FF] dark:bg-[#0B1B30] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <form onSubmit={handleQuickJoinByCode} className="flex items-center gap-1.5">
                <input
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="PAIR-XXXX"
                  aria-label={t('Code de salle', 'Room code')}
                  className="w-28 h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F0F9FF] dark:bg-[#0B1B30] text-xs font-mono uppercase text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-slate-900 dark:bg-sky-500 hover:bg-slate-800 dark:hover:bg-sky-400 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {t('Entrer', 'Join')}
                </button>
              </form>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleGroups.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#0E2038]/60 p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {groups.length === 0
                    ? t('Aucun groupe en direct pour le moment.', 'No live study groups yet.')
                    : t('Aucun groupe ne correspond à ce filtre.', 'No groups match this filter.')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'Créez un cercle gratuit pour réviser entre camarades ou entrez un code de salle partagé (PAIR-XXXX).',
                    'Create a free peer study circle to revise with classmates or enter a shared room code (PAIR-XXXX).'
                  )}
                </p>
              </div>
            ) : (
              visibleGroups.map((g) => {
                const isPeer = g.isPeerLed === true;
                const seatsLeft = Math.max(0, g.maxStudents - g.enrolledStudentIds.length);
                const isMember = isMemberOfStudyGroup(g, userId);
                const isCreator = isPeer && g.creatorId === userId;
                const canDelete = canDeleteStudyGroup(g, userId, isAdmin);
                const isBusy = busyGroupId === g.id;
                const memberPreview = g.enrolledStudentNames.slice(0, 4).join(', ');
                return (
                  <div
                    key={g.id}
                    className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold flex flex-wrap items-center gap-1.5">
                            <span className={isPeer ? 'text-emerald-700 dark:text-emerald-400' : 'text-violet-700 dark:text-sky-300'}>
                              {isPeer ? t('Entre élèves', 'Peer study') : t('Avec enseignant', 'With tutor')}
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {g.subject} · {g.classLevel}
                            </span>
                          </p>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{g.title}</h3>
                        </div>
                        <span
                          className={`text-sm font-extrabold tabular-nums shrink-0 ${
                            isPeer ? 'text-emerald-700 dark:text-emerald-400' : 'text-sky-600 dark:text-sky-300'
                          }`}
                        >
                          {isPeer || g.pricePerStudentXaf === 0 ? t('Gratuit', 'Free') : formatFcfa(g.pricePerStudentXaf, lang)}
                        </span>
                      </div>

                      {g.objective && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{g.objective}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          {g.scheduleLabel}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {g.enrolledStudentIds.length}/{g.maxStudents} {t('inscrits', 'joined')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(g)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-violet-300 cursor-pointer"
                          title={t('Copier le code de la salle', 'Copy room code')}
                        >
                          {copiedGroupId === g.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {g.roomCode}
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isPeer
                          ? `${t('Organisé par', 'Started by')} ${g.creatorName || t('un élève', 'a student')}`
                          : `${t('Animé par', 'Led by')} ${g.teacherName || t('un enseignant', 'a teacher')}`}
                        {memberPreview ? ` · ${memberPreview}${g.enrolledStudentNames.length > 4 ? ` +${g.enrolledStudentNames.length - 4}` : ''}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onStartVideo({
                            code: g.roomCode,
                            title: g.title,
                            subject: g.subject,
                            isPeerLed: isPeer,
                          })
                        }
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        {t('Ouvrir la salle', 'Open room')}
                      </button>

                      {!isMember ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleJoinGroup(g)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {seatsLeft > 0 ? t('Rejoindre', 'Join') : t('Liste d’attente', 'Waitlist')}
                        </button>
                      ) : !isCreator ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleLeaveGroup(g)}
                          className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          {t('Quitter', 'Leave')}
                        </button>
                      ) : null}

                      {canDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteGroup(g)}
                          aria-label={t('Supprimer le groupe', 'Delete group')}
                          title={t('Supprimer le groupe', 'Delete group')}
                          className="min-h-[40px] w-10 rounded-xl border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <section className="space-y-4 pt-4 border-t border-[#BAE6FD] dark:border-[#1E3A5F]">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-blue-700 dark:text-sky-300">
                {t('Programme structuré', 'Structured curriculum')}
              </p>
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-700 dark:text-sky-300" />
                {t('Parcours de répétition détaillés', 'Detailed tutoring courses')}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {STARTER_TUTORING_COURSES.map((course) => {
                const modules = lang === 'en' ? course.modulesEn : course.modulesFr;
                return (
                  <div
                    key={course.id}
                    className="bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-violet-700 dark:text-sky-300">
                            {course.subject} · {course.classLevel}
                          </p>
                          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
                            {lang === 'en' ? course.titleEn : course.titleFr}
                          </h3>
                        </div>
                        <span className="text-sm font-extrabold text-blue-700 dark:text-sky-300 tabular-nums shrink-0">
                          {formatFcfa(course.rateXaf, lang)}/h
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {lang === 'en' ? course.summaryEn : course.summaryFr}
                      </p>
                      <div className="space-y-1.5 pt-1">
                        {modules.map((m, i) => (
                          <div
                            key={`${course.id}-${i}`}
                            className="rounded-lg bg-[#F0F9FF] dark:bg-[#0B1B30] px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {i + 1}. {m.title}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                <Clock className="w-3 h-3" />
                                {m.durationMin}m
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBSubject(course.subject);
                        setBPrice(course.rateXaf);
                        setSubTab('bookings');
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {t('Réserver ce parcours', 'Book this course')}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: BOOKINGS */}
      {subTab === 'bookings' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateBooking(e)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={bSubject} onChange={(e) => setBSubject(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm">
              {TUTORING_SUBJECTS.map((s) => (
                <option key={s.id} value={lang === 'en' ? s.en : s.fr}>{lang === 'en' ? s.en : s.fr}</option>
              ))}
            </select>
            <input type="datetime-local" value={bDate} onChange={(e) => setBDate(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <input value={bPhone} onChange={(e) => setBPhone(e.target.value)} placeholder="+237 6XX XX XX XX" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm font-mono" />
            <select value={bParentLang} onChange={(e) => setBParentLang(e.target.value as 'fr' | 'en')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm">
              <option value="fr">{t('Langue parent : Français', 'Parent language: French')}</option>
              <option value="en">{t('Langue parent : Anglais', 'Parent language: English')}</option>
            </select>
            <input type="number" min={500} step={250} value={bPrice} onChange={(e) => setBPrice(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
            <button type="submit" className="sm:col-span-2 lg:col-span-3 min-h-[44px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] text-sm font-bold transition-colors cursor-pointer">
              {t('Réserver une séance individuelle', 'Book a 1-on-1 lesson')} ({formatFcfa(bPrice, lang)}/h)
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {bookings.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">{t('Aucune réservation.', 'No bookings yet.')}</p>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {b.subject} · {b.classLevel} ({b.studentName})
                    </p>
                    <p className="text-xs text-slate-500">
                      {b.dateTimeIso} · {formatFcfa(b.hourlyRateXaf, lang)}/h · {b.status}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {effectiveRole === 'teacher' && b.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => void updateBookingStatus(b.id, 'accepted').then(loadData).catch(() => setNotice(t('Impossible de mettre à jour la réservation.', 'Could not update booking.')))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                          <CheckCircle2 className="w-3.5 h-3.5" />{t('Accepter', 'Accept')}
                        </button>
                        <button type="button" onClick={() => void updateBookingStatus(b.id, 'declined').then(loadData).catch(() => setNotice(t('Impossible de mettre à jour la réservation.', 'Could not update booking.')))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer">
                          <XCircle className="w-3.5 h-3.5" />{t('Refuser', 'Decline')}
                        </button>
                      </>
                    )}
                    {effectiveRole === 'teacher' && b.status !== 'absent' && (
                      <button type="button" onClick={() => void handleMarkAbsent10Min(b)} className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold cursor-pointer">
                        {t('Absent (10 min)', 'Absent (10m)')}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: 10-QUESTION DIAGNOSTIC */}
      {subTab === 'diagnostic' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-violet-600" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t(`Diagnostic rapide — ${selectedClass}`, `Quick diagnostic — ${selectedClass}`)}
              </h2>
            </div>
            <div className="space-y-4">
              {DIAGNOSTIC_10.map((q, qi) => (
                <div key={qi} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'en' ? q.en : q.fr}</p>
                  <div className="flex flex-wrap gap-2">
                    {q.opts.map((opt, oi) => {
                      const selected = diagAnswers[qi] === oi;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setDiagAnswers((prev) => ({ ...prev, [qi]: oi }))}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                            selected
                              ? 'bg-violet-600 text-white border-violet-600'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDiagSubmitted(true)}
              className="w-full min-h-[48px] rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] text-sm font-bold transition-colors cursor-pointer"
            >
              {t('Voir mon score et mon plan de révision', 'See score & revision plan')}
            </button>
            {diagSubmitted && (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-sm text-blue-900 dark:text-blue-200 space-y-1">
                <p className="font-bold">{t(`Score : ${diagScore}/10`, `Score: ${diagScore}/10`)}</p>
                <p className="text-xs">
                  {diagScore >= 8
                    ? t('Excellent niveau ! Visez les exercices d’annales et les examens blancs.', 'Great level! Focus on past papers and timed mocks.')
                    : diagScore >= 5
                      ? t('Bases correctes : prévoyez 2 séances/semaine sur les chapitres faibles.', 'Solid start: plan 2 sessions/week on weaker chapters.')
                      : t('Reprenez les fondamentaux pas à pas avec un répétiteur Vokam.', 'Review fundamentals step by step with a Vokam tutor.')}
                </p>
              </div>
            )}
          </div>

          <StarterQcmCard />
        </div>
      )}
    </div>
  );
}
