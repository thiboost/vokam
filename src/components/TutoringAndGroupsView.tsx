import React, { useEffect, useState } from 'react';
import tutoringImg from '../assets/images/vokam_tutoring_1798350706564.jpg';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Plus,
  Users,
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
  fetchBookings,
  fetchStudyGroups,
  joinStudyGroup,
  updateBookingStatus,
} from '../lib/vokamService';
import {
  buildAbsenceMessage,
  buildParentRelationLabel,
  createWhatsAppQueue,
} from '../lib/whatsappQueueService';
import type { BookingRequest, StudyGroup, WhatsAppQueue } from '../types/vokam';

interface TutoringAndGroupsViewProps {
  userId: string;
  userName: string;
  effectiveRole: 'teacher' | 'student';
  isAdmin: boolean;
  onQueueCreated: (queue: WhatsAppQueue) => void;
  onStartVideo: () => void;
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
  onQueueCreated,
  onStartVideo,
}: TutoringAndGroupsViewProps) {
  const { lang, t } = useLanguage();
  const [subTab, setSubTab] = useState<'groups' | 'bookings' | 'diagnostic'>('groups');
  const [system, setSystem] = useState<EducationSystem>('francophone');
  const [selectedClass, setSelectedClass] = useState<string>('3e');
  const [selectedExam, setSelectedExam] = useState<string>('BEPC');
  const [examDateIso, setExamDateIso] = useState('2027-06-15');
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Create group form (teacher)
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [gTitle, setGTitle] = useState('');
  const [gSubject, setGSubject] = useState('Mathématiques');
  const [gMax, setGMax] = useState(6);
  const [gPrice, setGPrice] = useState(1500);
  const [gSchedule, setGSchedule] = useState('Lun & Mer 17h00');

  // Booking form (student/parent)
  const [bSubject, setBSubject] = useState('Mathématiques');
  const [bDate, setBDate] = useState('');
  const [bPhone, setBPhone] = useState('+237 6');
  const [bParentLang, setBParentLang] = useState<'fr' | 'en'>(lang);
  const [bPrice, setBPrice] = useState(2500);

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

  const handleJoinGroup = async (group: StudyGroup) => {
    try {
      const res = await joinStudyGroup(group, userId, userName, bPhone);
      if (res === 'enrolled') setNotice(t('Place réservée dans le groupe !', 'Seat reserved in group!'));
      else if (res === 'waitlist') setNotice(t('Groupe complet : ajouté en liste d’attente.', 'Group full: added to waitlist.'));
      else setNotice(t('Vous êtes déjà inscrit.', 'Already enrolled.'));
      await loadData();
    } catch {
      setNotice(t('Impossible de rejoindre ce groupe pour le moment.', 'Could not join this group right now.'));
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createBookingRequest({
        teacherId: 'open_pool',
        teacherName: t('Professeur Vokam', 'Vokam Tutor'),
        studentId: userId,
        studentName: userName,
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
      <div className="rounded-3xl overflow-hidden border border-[#E3E6F0] dark:border-[#222B45] bg-white dark:bg-[#111626] grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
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
            <span className="font-mono font-bold text-blue-700 dark:text-violet-300 tabular-nums">J-{daysToExam}</span>
          </p>
          {effectiveRole === 'teacher' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setSubTab('groups');
                  setShowNewGroup((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('Créer un groupe (2–6)', 'Create group (2–6)')}
              </button>
            </div>
          )}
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
      <div className="bg-white dark:bg-[#111626] border border-[#E3E6F0] dark:border-[#222B45] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
            className="mt-1.5 w-full rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-slate-900 dark:text-white px-3 py-2 text-sm"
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
            className="mt-1.5 w-full rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-slate-900 dark:text-white px-3 py-2 text-sm"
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
            className="mt-1.5 w-full rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-slate-900 dark:text-white px-3 py-2 text-sm"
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
            className="mt-1.5 w-full rounded-xl border border-[#E3E6F0] dark:border-[#222B45] bg-[#F6F7FB] dark:bg-[#0E1325] text-slate-900 dark:text-white px-3 py-2 text-sm tabular-nums"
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

      {/* TAB 1: SMALL GROUPS 2-6 */}
      {subTab === 'groups' && (
        <div className="space-y-4">
          {showNewGroup && (
            <form onSubmit={(e) => void handleCreateGroup(e)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input value={gTitle} onChange={(e) => setGTitle(e.target.value)} placeholder={t('Nom du groupe', 'Group title')} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <select value={gSubject} onChange={(e) => setGSubject(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm">
                {TUTORING_SUBJECTS.map((s) => (
                  <option key={s.id} value={lang === 'en' ? s.en : s.fr}>{lang === 'en' ? s.en : s.fr}</option>
                ))}
              </select>
              <input value={gSchedule} onChange={(e) => setGSchedule(e.target.value)} placeholder="Lun & Mer 17h00" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <input type="number" min={2} max={6} value={gMax} onChange={(e) => setGMax(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <input type="number" min={500} step={250} value={gPrice} onChange={(e) => setGPrice(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm" />
              <button type="submit" className="min-h-[42px] rounded-xl bg-blue-700 text-white text-xs font-bold cursor-pointer">
                {t('Publier le groupe', 'Publish group')}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.length === 0 ? (
              <p className="text-sm text-slate-500 col-span-2 py-8 text-center">
                {t('Aucun groupe de répétition créé pour le moment.', 'No study groups created yet.')}
              </p>
            ) : (
              groups.map((g) => {
                const seatsLeft = Math.max(0, g.maxStudents - g.enrolledStudentIds.length);
                return (
                  <div key={g.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                          {g.subject} · {g.classLevel} · {g.system}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{g.title}</h3>
                      </div>
                      <span className="text-sm font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                        {formatFcfa(g.pricePerStudentXaf, lang)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-3">
                      <span className="inline-flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />{g.scheduleLabel}</span>
                      <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" />{seatsLeft}/{g.maxStudents} {t('places restantes', 'seats left')}</span>
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleJoinGroup(g)}
                        className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {seatsLeft > 0 ? t('Rejoindre le groupe', 'Join group') : t('Liste d’attente', 'Join waitlist')}
                      </button>
                      <button
                        type="button"
                        onClick={onStartVideo}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {t('Salle', 'Room')}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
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
            <button type="submit" className="sm:col-span-2 lg:col-span-3 min-h-[44px] rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-bold cursor-pointer">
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
            className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-bold cursor-pointer"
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
      )}
    </div>
  );
}
