import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  Calendar,
  Check,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  Flame,
  GraduationCap,
  Heart,
  MessageSquare,
  MessageSquareShare,
  RefreshCw,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { QuickAudioSummaryPlayer } from './QuickAudioSummaryPlayer';
import { LocationShareCard } from './LocationShareCard';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchAllUsersForAdmin } from '../lib/adminService';
import { fetchPayments } from '../lib/billingService';
import {
  computeStudentDashboardMetrics,
  computeTeacherDashboardMetrics,
  formatSessionSlot,
  isSafeHttpsPhotoUrl,
} from '../lib/dashboardMetrics';
import { fetchScheduledSessions } from '../lib/extendedService';
import { fetchMyGamificationEntry } from '../lib/gamificationService';
import { formatFcfa } from '../lib/vokamConfig';
import {
  fetchAllVerificationDocs,
  fetchBookings,
  fetchEscrowPayments,
  fetchHomeworkItems,
  fetchHomeworkSubmissions,
} from '../lib/vokamService';
import { getInitials, getReadableError } from '../lib/validation';
import { formatChildSummary } from '../lib/roleLogic';
import { fetchUserOwnSocialStats } from '../lib/socialService';
import type { SocialStats } from '../lib/socialLogic';
import type { Course, GamificationEntry, NavTab, ScheduledSession, UserRole } from '../types';
import type {
  BookingRequest,
  ChildProfile,
  EscrowPayment,
  VokamHomework,
  VokamHomeworkSubmission,
  WhatsAppQueue,
} from '../types/vokam';

interface UserDashboardViewProps {
  userId: string;
  userEmail: string;
  userPhotoUrl: string | null;
  userName: string;
  effectiveRole: UserRole;
  accountRole: UserRole;
  isAdmin: boolean;
  isTeacherAccount: boolean;
  isRegistered: boolean;
  activeChild?: ChildProfile | null;
  courses: Course[];
  enrolledCourseIds: string[];
  myQueues: WhatsAppQueue[];
  onNavigate: (tab: NavTab, courseId?: string) => void;
  onSelectCourseAndOpen: (
    courseId: string,
    target: 'courses' | 'video' | 'messages' | 'assignments'
  ) => void;
  onUpdateDisplayName: (nextName: string) => Promise<void>;
  onSwitchAccount: () => void;
  onLogout?: () => void;
  onSeedSample: () => Promise<void>;
  seeding: boolean;
}

interface AdminSummaryState {
  usersCount: number;
  pendingDocsCount: number;
  disputedEscrowCount: number;
  pendingOrdersCount: number;
}

export function UserDashboardView({
  userId,
  userEmail,
  userPhotoUrl,
  userName,
  effectiveRole,
  accountRole,
  isAdmin,
  isTeacherAccount,
  isRegistered,
  activeChild = null,
  courses,
  enrolledCourseIds,
  myQueues,
  onNavigate,
  onSelectCourseAndOpen,
  onUpdateDisplayName,
  onSwitchAccount,
  onSeedSample,
  seeding,
}: UserDashboardViewProps) {
  const { lang, t } = useLanguage();
  const isStaff = effectiveRole === 'teacher';
  const safeAvatarUrl = isSafeHttpsPhotoUrl(userPhotoUrl);

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [homeworkItems, setHomeworkItems] = useState<VokamHomework[]>([]);
  const [submissions, setSubmissions] = useState<VokamHomeworkSubmission[]>([]);
  const [gamificationEntries, setGamificationEntries] = useState<GamificationEntry[]>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);
  const [escrowPayments, setEscrowPayments] = useState<EscrowPayment[]>([]);
  const [adminSummary, setAdminSummary] = useState<AdminSummaryState | null>(null);
  const [socialStats, setSocialStats] = useState<SocialStats>({
    followersCount: 0,
    followingCount: 0,
    likesCount: 0,
    isFollowing: false,
    isLiked: false,
  });

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(userName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const myCourses = useMemo(
    () =>
      isStaff
        ? courses
        : courses.filter((c) => enrolledCourseIds.includes(c.id)),
    [courses, enrolledCourseIds, isStaff]
  );

  useEffect(() => {
    setDraftName(userName);
  }, [userName]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);

    const coursesToQuery = myCourses.slice(0, 6);

    const loadDashboard = async () => {
      const [
        sessionsSettled,
        hwResult,
        subsResult,
        bookingsResult,
        escrowResult,
        gamificationSettled,
        adminResult,
        socialResult,
      ] = await Promise.all([
        Promise.allSettled(coursesToQuery.map((c) => fetchScheduledSessions(c.id))),
        fetchHomeworkItems().catch(() => [] as VokamHomework[]),
        fetchHomeworkSubmissions(userId, isStaff).catch(() => [] as VokamHomeworkSubmission[]),
        fetchBookings(userId, isAdmin).catch(() => [] as BookingRequest[]),
        fetchEscrowPayments(userId, isAdmin).catch(() => [] as EscrowPayment[]),
        isStaff
          ? Promise.resolve([] as PromiseSettledResult<GamificationEntry | null>[])
          : Promise.allSettled(myCourses.slice(0, 8).map((c) => fetchMyGamificationEntry(c.id, userId))),
        isAdmin
          ? Promise.allSettled([
              fetchAllUsersForAdmin(),
              fetchAllVerificationDocs(),
              fetchPayments(),
            ])
          : Promise.resolve(null),
        fetchUserOwnSocialStats(userId).catch(() => ({
          followersCount: 0,
          followingCount: 0,
          likesCount: 0,
          isFollowing: false,
          isLiked: false,
        })),
      ]);

      if (cancelled) return;
      setSocialStats(socialResult);

      const flatSessions: ScheduledSession[] = [];
      for (const r of sessionsSettled) {
        if (r.status === 'fulfilled') flatSessions.push(...r.value);
      }

      const entries: GamificationEntry[] = [];
      for (const r of gamificationSettled) {
        if (r.status === 'fulfilled' && r.value) entries.push(r.value);
      }

      setSessions(flatSessions);
      setHomeworkItems(hwResult);
      setSubmissions(subsResult);
      setBookings(bookingsResult);
      setEscrowPayments(escrowResult);
      setGamificationEntries(entries);

      if (adminResult && isAdmin) {
        const [usersR, docsR, paymentsR] = adminResult;
        setAdminSummary({
          usersCount: usersR.status === 'fulfilled' ? usersR.value.length : 0,
          pendingDocsCount:
            docsR.status === 'fulfilled'
              ? docsR.value.filter((d) => d.status === 'pending').length
              : 0,
          disputedEscrowCount: escrowResult.filter((e) => e.status === 'disputed').length,
          pendingOrdersCount:
            paymentsR.status === 'fulfilled'
              ? paymentsR.value.filter((p) => p.status === 'pending').length
              : 0,
        });
      } else {
        setAdminSummary(null);
      }

      setLoading(false);
    };

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [userId, isStaff, isAdmin, myCourses]);

  const nowMs = Date.now();
  const studentMetrics = useMemo(
    () =>
      computeStudentDashboardMetrics({
        enrolledCourses: myCourses,
        sessions,
        homeworkItems,
        submissions,
        gamificationEntries,
        bookings,
        nowMs,
      }),
    [myCourses, sessions, homeworkItems, submissions, gamificationEntries, bookings, nowMs]
  );

  const teacherMetrics = useMemo(
    () =>
      computeTeacherDashboardMetrics({
        courses: myCourses,
        sessions,
        submissions,
        bookings,
        queues: myQueues,
        escrowPayments,
        nowMs,
      }),
    [myCourses, sessions, submissions, bookings, myQueues, escrowPayments, nowMs]
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (cleaned.length < 2) {
      setNameFeedback({
        type: 'err',
        text: t('Le nom doit contenir au moins 2 caractères.', 'Name must be at least 2 characters.'),
      });
      return;
    }
    setSavingName(true);
    setNameFeedback(null);
    try {
      await onUpdateDisplayName(cleaned);
      setEditingName(false);
      setNameFeedback({
        type: 'ok',
        text: t('Nom mis à jour sur votre compte.', 'Display name updated on your account.'),
      });
    } catch (err) {
      setNameFeedback({ type: 'err', text: getReadableError(err) });
    } finally {
      setSavingName(false);
    }
  };

  const roleBadgeLabel = isAdmin
    ? t('Administrateur', 'Administrator')
    : isTeacherAccount
      ? isStaff
        ? t('Enseignant', 'Teacher')
        : t('Enseignant (aperçu élève)', 'Teacher (student preview)')
      : t('Apprenant', 'Learner');

  const bookingStatusLabel = (status: BookingRequest['status']) => {
    if (status === 'accepted') return t('Confirmée', 'Accepted');
    if (status === 'completed') return t('Terminée', 'Completed');
    if (status === 'declined') return t('Refusée', 'Declined');
    if (status === 'absent') return t('Absence', 'Absent');
    return t('En attente', 'Pending');
  };

  const upcomingSessions = isStaff ? teacherMetrics.upcomingSessions : studentMetrics.upcomingSessions;
  const recentBookings = bookings.slice(0, 4);

  const shortcuts: Array<{
    tab: NavTab;
    label: string;
    desc: string;
    Icon: React.FC<{ className?: string }>;
  }> = isStaff
    ? [
        { tab: 'homework', label: t('Devoirs & Examens', 'Homework & Exams'), desc: t('Créer et corriger', 'Create and grade'), Icon: ClipboardList },
        { tab: 'attendance', label: t('Présence', 'Attendance'), desc: t('Faire l’appel', 'Take roll'), Icon: UserCheck },
        { tab: 'queue', label: t('File WhatsApp', 'WhatsApp queue'), desc: t('Rapports parents', 'Parent reports'), Icon: MessageSquareShare },
        { tab: 'escrow', label: t('Paiements sécurisés', 'Protected escrow'), desc: t('Suivi des honoraires', 'Track payouts'), Icon: Wallet },
      ]
    : [
        { tab: 'tutoring', label: t('Répétitions', 'Tutoring'), desc: t('Réserver une séance', 'Book a lesson'), Icon: GraduationCap },
        { tab: 'trainings', label: t('Formations', 'Trainings'), desc: t('Compétences pratiques', 'Practical skills'), Icon: Wrench },
        { tab: 'concours', label: t('Prépa concours', 'Exam prep'), desc: t('Sujets & chronos', 'Mock exams'), Icon: Award },
        { tab: 'family', label: t('Famille & Enfants', 'Family & Kids'), desc: t('Multi-profils PIN', 'PIN child profiles'), Icon: Users },
      ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. PERSONAL ACCOUNT HERO CARD */}
      <section className="rounded-3xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {safeAvatarUrl ? (
            <img
              src={safeAvatarUrl}
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-[#BAE6FD] dark:border-[#1E3A5F] shrink-0"
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center font-display font-bold text-xl shrink-0">
              {getInitials(userName)}
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-300">
                {isAdmin ? <Shield className="w-3.5 h-3.5" /> : <BadgeCheck className="w-3.5 h-3.5" />}
                {roleBadgeLabel}
              </span>
              {!isStaff && (
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
              )}
              {!isStaff && (
                <span
                  className={`text-xs font-medium ${
                    isRegistered && enrolledCourseIds.length > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {!isRegistered
                    ? t('Inscription à finaliser', 'Enrollment incomplete')
                    : enrolledCourseIds.length === 0
                      ? t('Cours à sélectionner', 'Courses pending')
                      : t('Dossier complété', 'Profile complete')}
                </span>
              )}
            </div>

            {editingName ? (
              <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={80}
                  aria-label={t('Votre nom complet', 'Your display name')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t('Enregistrer', 'Save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(false);
                    setDraftName(userName);
                  }}
                  aria-label={t('Annuler', 'Cancel')}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-start gap-2 min-w-0">
                <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-[26px] text-[#0C2340] dark:text-white leading-tight break-words">
                  {t('Bonjour', 'Hello')}, {userName}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(userName);
                    setNameFeedback(null);
                    setEditingName(true);
                  }}
                  title={t('Modifier mon nom', 'Edit my name')}
                  aria-label={t('Modifier mon nom', 'Edit my name')}
                  className="p-1.5 mt-0.5 rounded-lg text-slate-400 hover:text-sky-700 dark:hover:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 cursor-pointer shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {userEmail && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 break-all sm:break-normal">
                {userEmail}
              </p>
            )}
            {nameFeedback && (
              <p
                className={`text-xs font-medium ${
                  nameFeedback.type === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {nameFeedback.text}
              </p>
            )}
            {activeChild && !isStaff && (
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5 pt-0.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                {t(`Profil enfant actif : ${formatChildSummary(activeChild)}`, `Active child profile: ${formatChildSummary(activeChild)}`)}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2 text-xs sm:text-sm tabular-nums">
              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/60 hover:border-sky-400 text-[#0C2340] dark:text-sky-100 cursor-pointer transition-colors"
              >
                <span className="font-bold text-sky-700 dark:text-sky-300">{socialStats.followersCount}</span>
                <span className="text-slate-600 dark:text-slate-300">{t('abonnés', 'followers')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/60 hover:border-sky-400 text-[#0C2340] dark:text-sky-100 cursor-pointer transition-colors"
              >
                <span className="font-bold text-sky-700 dark:text-sky-300">{socialStats.followingCount}</span>
                <span className="text-slate-600 dark:text-slate-300">{t('suivis', 'following')}</span>
              </button>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-900/50 text-[#0C2340] dark:text-rose-100">
                <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500/20" />
                <span className="font-bold text-rose-600 dark:text-rose-300">{socialStats.likesCount}</span>
                <span className="text-slate-600 dark:text-slate-300">{t('j’aime', 'likes')}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Account actions & primary CTA */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(isAdmin ? 'admin' : isStaff ? 'video' : myCourses.length > 0 ? 'video' : 'registration')}
            className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {isAdmin ? (
              <>
                <Shield className="w-4 h-4" />
                {t('Console Admin', 'Admin console')}
              </>
            ) : isStaff ? (
              <>
                <Video className="w-4 h-4" />
                {t('Lancer une visio', 'Start live class')}
              </>
            ) : myCourses.length > 0 ? (
              <>
                <Video className="w-4 h-4" />
                {t('Rejoindre un cours', 'Join a lesson')}
              </>
            ) : (
              <>
                <BookOpen className="w-4 h-4" />
                {t('Choisir mes cours', 'Choose my courses')}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSwitchAccount}
            title={t('Changer de compte', 'Switch account')}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] hover:bg-slate-50 dark:hover:bg-[#152D4A] text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('Changer de compte', 'Switch account')}</span>
          </button>
        </div>
      </section>

      {/* 2. ROLE-AWARE PERSONAL KPI STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {isAdmin && adminSummary ? (
          <>
            <KpiCard
              label={t('Utilisateurs inscrits', 'Registered users')}
              value={String(adminSummary.usersCount)}
              hint={t('Comptes personnels', 'Personal accounts')}
              Icon={Users}
              onClick={() => onNavigate('admin')}
            />
            <KpiCard
              label={t('Classes actives', 'Active classes')}
              value={String(myCourses.length)}
              hint={`${teacherMetrics.publishedClassesCount} ${t('publiées', 'published')}`}
              Icon={BookOpen}
              onClick={() => onNavigate('courses')}
            />
            <KpiCard
              label={t('Dossiers à vérifier', 'Pending verifications')}
              value={String(adminSummary.pendingDocsCount)}
              hint={t('Enseignants', 'Teachers')}
              Icon={BadgeCheck}
              highlight={adminSummary.pendingDocsCount > 0}
              onClick={() => onNavigate('admin')}
            />
            <KpiCard
              label={t('Actions finance', 'Finance queue')}
              value={String(adminSummary.disputedEscrowCount + adminSummary.pendingOrdersCount)}
              hint={`${adminSummary.pendingOrdersCount} ${t('commandes', 'orders')} · ${adminSummary.disputedEscrowCount} ${t('litiges', 'disputes')}`}
              Icon={Wallet}
              highlight={adminSummary.disputedEscrowCount + adminSummary.pendingOrdersCount > 0}
              onClick={() => onNavigate('admin')}
            />
          </>
        ) : isStaff ? (
          <>
            <KpiCard
              label={t('Mes classes', 'My classes')}
              value={String(teacherMetrics.classesCount)}
              hint={`${teacherMetrics.publishedClassesCount} ${t('publiées', 'published')}`}
              Icon={BookOpen}
              onClick={() => onNavigate('courses')}
            />
            <KpiCard
              label={t('Séances à venir', 'Upcoming sessions')}
              value={String(teacherMetrics.upcomingSessions.length)}
              hint={t('Calendrier cours', 'Course schedule')}
              Icon={Calendar}
              onClick={() => onNavigate('calendar')}
            />
            <KpiCard
              label={t('Copies à corriger', 'To grade')}
              value={String(teacherMetrics.pendingToGrade.length)}
              hint={t('Devoirs soumis', 'Submitted homework')}
              Icon={ClipboardCheck}
              highlight={teacherMetrics.pendingToGrade.length > 0}
              onClick={() => onNavigate('homework')}
            />
            <KpiCard
              label={t('Séquestre en attente', 'Held escrow')}
              value={formatFcfa(teacherMetrics.heldEscrowXaf, lang)}
              hint={`${teacherMetrics.openBookingsCount} ${t('demandes', 'requests')} · ${teacherMetrics.activeQueuesCount} ${t('files WA', 'WA queues')}`}
              Icon={Wallet}
              onClick={() => onNavigate('escrow')}
            />
          </>
        ) : (
          <>
            <KpiCard
              label={t('Mes cours', 'My courses')}
              value={String(studentMetrics.enrolledCount)}
              hint={isRegistered ? t('Inscription active', 'Active enrollment') : t('À compléter', 'Incomplete')}
              Icon={BookOpen}
              onClick={() => onNavigate(studentMetrics.enrolledCount > 0 ? 'courses' : 'registration')}
            />
            <KpiCard
              label={t('Séances à venir', 'Upcoming sessions')}
              value={String(studentMetrics.upcomingSessions.length)}
              hint={t('Prochaines classes', 'Next lessons')}
              Icon={Calendar}
              onClick={() => onNavigate('calendar')}
            />
            <KpiCard
              label={t('Devoirs à faire', 'Pending homework')}
              value={String(studentMetrics.pendingHomework.length)}
              hint={`${studentMetrics.gradedHomeworkCount} ${t('corrigé(s)', 'graded')}`}
              Icon={ClipboardList}
              highlight={studentMetrics.pendingHomework.length > 0}
              onClick={() => onNavigate('homework')}
            />
            <KpiCard
              label={t('XP & Série', 'XP & Streak')}
              value={`${studentMetrics.totalXp} XP`}
              hint={`${studentMetrics.bestStreak} ${t('j. de série', 'd. streak')} · ${studentMetrics.badgeCount} ${t('badges', 'badges')}`}
              Icon={Trophy}
              onClick={() => onNavigate('progress')}
            />
          </>
        )}
      </section>

      {/* 3. MAIN PERSONAL WORKSPACE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Courses / Classes & Action items */}
        <div className="lg:col-span-7 space-y-6">
          {/* My Courses / Classes */}
          <section className="rounded-2xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-700 dark:text-sky-300" />
                {isStaff ? t('Mes classes', 'My classes') : t('Mes cours inscrits', 'My enrolled courses')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(isStaff ? 'courses' : myCourses.length > 0 ? 'courses' : 'registration')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {t('Tout voir', 'View all')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {myCourses.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {isStaff
                    ? t('Aucune classe créée pour le moment.', 'No classes created yet.')
                    : t('Vous n’êtes inscrit(e) à aucun cours pour le moment.', 'You are not enrolled in any course yet.')}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {isStaff ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigate('courses')}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('Créer une classe', 'Create a class')}
                      </button>
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={() => void onSeedSample()}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {seeding ? t('Création…', 'Creating…') : t('Charger des cours exemples', 'Load sample courses')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('registration')}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('Compléter mon inscription', 'Complete my enrollment')}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                {myCourses.slice(0, 5).map((course) => (
                  <div
                    key={course.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FCFF] dark:hover:bg-[#151C30] transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-slate-700 dark:text-slate-300">{course.roomCode}</span>
                        <span>·</span>
                        <span>{course.subject}</span>
                        <span>·</span>
                        <span>{course.level}</span>
                        {!course.isPublished && isStaff && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 dark:text-amber-400">{t('Brouillon', 'Draft')}</span>
                          </>
                        )}
                      </div>
                      <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {course.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectCourseAndOpen(course.id, 'courses')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {t('Cours', 'Lessons')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectCourseAndOpen(course.id, 'video')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-violet-950/60 text-blue-700 dark:text-sky-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-violet-900/60 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        {t('Visio', 'Live')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectCourseAndOpen(course.id, 'messages')}
                        aria-label={t('Messages', 'Messages')}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending homework (Student) OR Pending grading (Teacher) */}
          <section className="rounded-2xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                {isStaff ? (
                  <ClipboardCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <ClipboardList className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                )}
                {isStaff
                  ? t('Copies à corriger', 'Submissions to grade')
                  : t('Devoirs en attente', 'Pending homework')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {t('Ouvrir', 'Open')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">{t('Chargement…', 'Loading…')}</p>
            ) : isStaff ? (
              teacherMetrics.pendingToGrade.length === 0 ? (
                <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
                  {t('Aucune copie en attente de correction.', 'No homework submissions awaiting grading.')}
                </p>
              ) : (
                <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                  {teacherMetrics.pendingToGrade.slice(0, 4).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onNavigate('homework')}
                      className="w-full text-left px-5 py-3.5 hover:bg-[#F8FCFF] dark:hover:bg-[#151C30] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {sub.studentName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {sub.answerText || t('Photo ou note vocale remise', 'Photo or voice note submitted')}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                        {t('À corriger', 'Review')}
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : studentMetrics.pendingHomework.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
                {t('Vous êtes à jour sur vos devoirs.', 'You are all caught up on your homework.')}
              </p>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                {studentMetrics.pendingHomework.slice(0, 4).map((hw) => (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => onNavigate('homework')}
                    className="w-full text-left px-5 py-3.5 hover:bg-[#F8FCFF] dark:hover:bg-[#151C30] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {hw.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {hw.subject}
                        {hw.dueDateIso ? ` · ${t('Échéance', 'Due')} ${hw.dueDateIso}` : ''}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Student Audio Recaps */}
          {!isStaff && (
            <QuickAudioSummaryPlayer userId={userId} onNavigate={onNavigate} />
          )}
        </div>

        {/* Right column: Upcoming sessions, bookings, quick links */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Sessions */}
          <section className="rounded-2xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-700 dark:text-sky-300" />
                {t('Prochaines séances', 'Upcoming sessions')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {t('Calendrier', 'Calendar')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {loading ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">{t('Chargement…', 'Loading…')}</p>
            ) : upcomingSessions.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
                {t('Aucune séance planifiée pour le moment.', 'No upcoming sessions scheduled yet.')}
              </p>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                {upcomingSessions.map(({ session, course }) => (
                  <div key={session.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {session.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatSessionSlot(session.startIso, lang)}
                        {course ? ` · ${course.roomCode}` : ''}
                      </p>
                    </div>
                    {course && (
                      <button
                        type="button"
                        onClick={() => onSelectCourseAndOpen(course.id, 'video')}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-violet-950/60 text-blue-700 dark:text-sky-300 text-xs font-semibold hover:bg-blue-100 cursor-pointer shrink-0"
                      >
                        {t('Ouvrir', 'Join')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bookings summary */}
          <section className="rounded-2xl bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#BAE6FD] dark:border-[#1E3A5F] flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-700 dark:text-sky-300" />
                {t('Mes réservations', 'My bookings')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('tutoring')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                {t('Voir', 'View')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentBookings.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400">
                {t('Aucune réservation de répétition enregistrée.', 'No tutoring bookings yet.')}
              </p>
            ) : (
              <div className="divide-y divide-[#E3E6F0] dark:divide-[#222B45]">
                {recentBookings.map((b) => (
                  <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {b.subject} · {b.classLevel}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {isStaff ? b.studentName : b.teacherName}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      {bookingStatusLabel(b.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Student Progress quick callout */}
          {!isStaff && (
            <section className="rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/85 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('Votre progression personnelle', 'Your personal progress')}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums">
                  <Flame className="w-3.5 h-3.5 text-amber-300" />
                  {studentMetrics.bestStreak} {t('j.', 'd.')}
                </span>
              </div>
              <p className="font-display font-bold text-2xl tabular-nums">
                {studentMetrics.totalXp} XP · {studentMetrics.badgeCount} {t('badge(s)', 'badge(s)')}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('ai')}
                  className="px-3.5 py-2 rounded-xl bg-white text-blue-800 text-xs font-semibold hover:bg-blue-50 cursor-pointer"
                >
                  {t('Assistant IA Vokam', 'Vokam AI Assistant')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('flashcards')}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                >
                  {t('Réviser en flashcards', 'Study flashcards')}
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* 3b. OPT-IN USER LOCATION SHARING */}
      <LocationShareCard
        userId={userId}
        displayName={userName}
        accountRole={accountRole}
        compact
        showDirectoryButton={isStaff}
        onOpenLocationsTab={() => onNavigate('locations')}
      />

      {/* 4. PERSONAL SHORTCUTS STRIP */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-sm text-slate-500 dark:text-slate-400">
          {t('Accès rapides de votre compte', 'Quick account shortcuts')}
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {shortcuts.map(({ tab, label, desc, Icon }) => (
            <button
              key={tab}
              type="button"
              onClick={() => onNavigate(tab)}
              className="text-left rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-4 hover:border-blue-500 dark:hover:border-violet-500 transition-colors cursor-pointer space-y-1.5"
            >
              <Icon className="w-4 h-4 text-blue-700 dark:text-sky-300" />
              <p className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                {label}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  Icon,
  highlight = false,
  onClick,
}: {
  label: string;
  value: string;
  hint: string;
  Icon: React.FC<{ className?: string }>;
  highlight?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-2xl border p-4 sm:p-5 bg-white dark:bg-[#0E2038] transition-colors cursor-pointer space-y-2 ${
        highlight
          ? 'border-amber-300 dark:border-amber-700/70 hover:border-amber-500'
          : 'border-[#BAE6FD] dark:border-[#1E3A5F] hover:border-blue-500 dark:hover:border-violet-500'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
          {label}
        </span>
        <Icon className="w-4 h-4 text-blue-700 dark:text-sky-300 shrink-0" />
      </div>
      <p className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white tabular-nums truncate">
        {value}
      </p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{hint}</p>
    </button>
  );
}
