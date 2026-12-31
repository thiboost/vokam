import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BadgeCheck,
  BookOpen,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Home,
  Layers,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MessageSquareShare,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Table2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { ThemeProvider } from './lib/ThemeContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SiteFooter } from './components/SiteFooter';
import { OverviewView } from './components/OverviewView';
import { UserDashboardView } from './components/UserDashboardView';
import { CoursesView } from './components/CoursesView';
import { VideoConferenceView } from './components/VideoConferenceView';
import { SavoirIAPanel } from './components/SavoirIAPanel';
import { FlashcardsView } from './components/FlashcardsView';
import { GamificationView } from './components/GamificationView';
import { BillingView } from './components/BillingView';
import { CalendarScheduleView } from './components/CalendarScheduleView';
import { MessagesView } from './components/MessagesView';
import { AssignmentsView } from './components/AssignmentsView';
import { GradebookView } from './components/GradebookView';
import { AttendanceView } from './components/AttendanceView';
import { AdminDashboardView } from './components/AdminDashboardView';
const UserLocationsView = lazy(() =>
  import('./components/UserLocationsView').then((m) => ({ default: m.UserLocationsView }))
);
import { VokamAdminView } from './components/VokamAdminView';
import { TutoringAndGroupsView } from './components/TutoringAndGroupsView';
import { PracticalCoursesView } from './components/PracticalCoursesView';
import { ConcoursPrepView } from './components/ConcoursPrepView';
import { TeachersDiscoveryView } from './components/TeachersDiscoveryView';
import { HomeworkAndExamsView } from './components/HomeworkAndExamsView';
import { EscrowPaymentsView } from './components/EscrowPaymentsView';
import { FamilyProfilesView } from './components/FamilyProfilesView';
import { WhatsAppQueueView } from './components/WhatsAppQueueView';
import { CertificateVerifyPage } from './components/CertificateVerifyPage';
import { ParentTrackingPage } from './components/ParentTrackingPage';
import { LanguageToggle } from './components/LanguageToggle';
import { StudentRegistrationView } from './components/StudentRegistrationView';
import { TeacherOnboardingView } from './components/TeacherOnboardingView';
import { SettingsView } from './components/SettingsView';
import { LevelTestModal } from './components/LevelTestModal';
import { PatternLockPad } from './components/PatternLockPad';
import { NotificationsPanel } from './components/NotificationsPanel';
import { VokamLogo } from './components/VokamLogo';
import { VokamAiLogo } from './components/VokamAiLogo';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { fetchCourses, seedSampleCurriculum } from './lib/classroomService';
import { fetchMyWhatsAppQueues, loadQueueSnapshotLocally } from './lib/whatsappQueueService';
import { DEFAULT_PLATFORM_SETTINGS, fetchPlatformSettings } from './lib/vokamService';
import type { ChildProfile, VokamPlatformSettings, WhatsAppQueue } from './types/vokam';
import {
  fetchMyEnrolledCourseIds,
  fetchMyRegistration,
} from './lib/registrationService';
import {
  getEnrollmentBannerState,
  shouldShowEnrollmentBanner,
} from './lib/registrationStatus';
import {
  formatChildSummary,
  resolveActorContext,
  shouldClearActiveChild,
} from './lib/roleLogic';
import {
  clearPatternUnlockedInSession,
  fetchMySecurityPattern,
  isPatternUnlockedInSession,
  markPatternUnlockedInSession,
  verifyPatternSequence,
} from './lib/securityPatternService';
import { fetchMyLevelTest } from './lib/levelTestService';
import { fetchMyTeacherRecord, normalizeInviteCode } from './lib/teacherInviteService';
import {
  consumePostLoginIntent,
  readLastActiveTab,
  saveLastActiveTab,
  savePostLoginIntent,
} from './lib/authPreferences';
import { isSafeHttpsPhotoUrl } from './lib/dashboardMetrics';
import { getInitials, getReadableError } from './lib/validation';
import type {
  Course,
  NavTab,
  SpotlightLesson,
  StudentRegistration,
  TeacherRecord,
  UserSecurityPattern,
} from './types';

type NavGroup = 'discover' | 'study' | 'family' | 'account';

interface NavItemDef {
  id: NavTab;
  group: NavGroup;
  label: string;
  labelEn: string;
  shortLabel: string;
  shortLabelEn: string;
  Icon: React.FC<{ className?: string }>;
  teacherOnly?: boolean;
  adminOnly?: boolean;
  studentOnly?: boolean;
}

const GROUP_LABELS: Record<NavGroup, { fr: string; en: string }> = {
  discover: { fr: 'Découvrir', en: 'Discover' },
  study: { fr: 'Apprendre', en: 'Learn' },
  family: { fr: 'Suivi & Famille', en: 'Tracking & Family' },
  account: { fr: 'Compte', en: 'Account' },
};

const ALL_NAV_ITEMS: NavItemDef[] = [
  { id: 'overview', group: 'discover', label: 'Tableau de bord', labelEn: 'Dashboard', shortLabel: 'Accueil', shortLabelEn: 'Home', Icon: Home },
  { id: 'tutoring', group: 'discover', label: 'Répétitions', labelEn: 'Tutoring', shortLabel: 'Répét.', shortLabelEn: 'Tutoring', Icon: GraduationCap },
  { id: 'trainings', group: 'discover', label: 'Formations', labelEn: 'Trainings', shortLabel: 'Pratique', shortLabelEn: 'Skills', Icon: Wrench },
  { id: 'concours', group: 'discover', label: 'Prépa concours', labelEn: 'Exam prep', shortLabel: 'Concours', shortLabelEn: 'Exams', Icon: Award },
  { id: 'teachers', group: 'discover', label: 'Profs & Élèves', labelEn: 'Community', shortLabel: 'Réseau', shortLabelEn: 'People', Icon: BadgeCheck },

  { id: 'courses', group: 'study', label: 'Mes cours', labelEn: 'My courses', shortLabel: 'Cours', shortLabelEn: 'Courses', Icon: BookOpen },
  { id: 'video', group: 'study', label: 'Visio en direct', labelEn: 'Live video', shortLabel: 'Visio', shortLabelEn: 'Live', Icon: Video },
  { id: 'ai', group: 'study', label: 'Assistant IA', labelEn: 'AI assistant', shortLabel: 'IA', shortLabelEn: 'AI', Icon: Sparkles },
  { id: 'homework', group: 'study', label: 'Devoirs & Examens', labelEn: 'Homework & Exams', shortLabel: 'Devoirs', shortLabelEn: 'Tasks', Icon: ClipboardList },
  { id: 'flashcards', group: 'study', label: 'Flashcards', labelEn: 'Flashcards', shortLabel: 'Cartes', shortLabelEn: 'Cards', Icon: Layers },
  { id: 'progress', group: 'study', label: 'Progression', labelEn: 'Progress', shortLabel: 'XP', shortLabelEn: 'XP', Icon: Trophy },
  { id: 'assignments', group: 'study', label: 'Exercices live', labelEn: 'Live exercises', shortLabel: 'Live', shortLabelEn: 'Drills', Icon: ClipboardCheck },

  { id: 'family', group: 'family', label: 'Famille & Enfants', labelEn: 'Family & Kids', shortLabel: 'Famille', shortLabelEn: 'Family', Icon: Users },
  { id: 'queue', group: 'family', label: 'File WhatsApp', labelEn: 'WhatsApp queue', shortLabel: 'WhatsApp', shortLabelEn: 'WhatsApp', Icon: MessageSquareShare },
  { id: 'calendar', group: 'family', label: 'Calendrier', labelEn: 'Schedule', shortLabel: 'Agenda', shortLabelEn: 'Dates', Icon: Calendar },
  { id: 'messages', group: 'family', label: 'Messages', labelEn: 'Messages', shortLabel: 'Chat', shortLabelEn: 'Chat', Icon: MessageSquare },
  { id: 'gradebook', group: 'family', label: 'Notes', labelEn: 'Grades', shortLabel: 'Notes', shortLabelEn: 'Grades', Icon: Table2 },
  { id: 'attendance', group: 'family', label: 'Présence', labelEn: 'Attendance', shortLabel: 'Appel', shortLabelEn: 'Roll', Icon: UserCheck, teacherOnly: true },
  { id: 'locations', group: 'family', label: 'Localisation', labelEn: 'Locations', shortLabel: 'Carte', shortLabelEn: 'Map', Icon: MapPin, teacherOnly: true },

  { id: 'registration', group: 'account', label: 'Mon inscription', labelEn: 'Enrollment', shortLabel: 'Inscription', shortLabelEn: 'Enroll', Icon: UserPlus, studentOnly: true },
  { id: 'escrow', group: 'account', label: 'Paiements sécurisés', labelEn: 'Protected escrow', shortLabel: 'Paiements', shortLabelEn: 'Escrow', Icon: Wallet },
  { id: 'billing', group: 'account', label: 'Offres & MoMo', labelEn: 'Plans & MoMo', shortLabel: 'Offres', shortLabelEn: 'Plans', Icon: Wallet },
  { id: 'admin', group: 'account', label: 'Administration', labelEn: 'Admin console', shortLabel: 'Admin', shortLabelEn: 'Admin', Icon: Shield, adminOnly: true },
  { id: 'settings', group: 'account', label: 'Paramètres', labelEn: 'Settings', shortLabel: 'Réglages', shortLabelEn: 'Settings', Icon: Settings },
];

const MOBILE_PRIMARY_IDS: NavTab[] = ['overview', 'tutoring', 'video', 'ai'];
const PENDING_INVITE_KEY = 'vokam_pending_invite';
const PENDING_TEACHER_INVITE_KEY = 'vokam_pending_teacher_invite';

function ClassroomShell() {
  const { lang, setLang, t } = useLanguage();
  const {
    user,
    profile,
    authReady,
    isAdmin,
    isTeacherAccount,
    effectiveRole,
    previewAsStudent,
    setPreviewAsStudent,
    meetAccessToken,
    connectGoogleMeetAuth,
    clearMeetAccessToken,
    loginWithGoogle,
    switchAccount,
    rememberSession,
    setRememberSession,
    logout,
    refreshProfile,
    updateDisplayName,
    updatePhotoUrl,
    saveUserLanguage,
    userLanguage,
    authError,
    authNoticeTone,
    clearAuthError,
  } = useAuth();

  const [publicCertCode, setPublicCertCode] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('cert');
    } catch {
      return null;
    }
  });
  const [publicParentToken, setPublicParentToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('parent');
    } catch {
      return null;
    }
  });
  const [selectedTrainingCategory, setSelectedTrainingCategory] = useState<string | undefined>(undefined);
  const [concoursAiContext, setConcoursAiContext] = useState('');
  const [examActive, setExamActive] = useState(false);
  const [activeQueue, setActiveQueue] = useState<WhatsAppQueue | null>(null);
  const [myQueues, setMyQueues] = useState<WhatsAppQueue[]>([]);
  const [activeChild, setActiveChild] = useState<ChildProfile | null>(null);
  const [platformSettings, setPlatformSettings] = useState<VokamPlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [adminSubView, setAdminSubView] = useState<'vokam' | 'legacy'>('vokam');

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const pendingCategoryRef = React.useRef<string | undefined>(undefined);
  const restoredTabForUidRef = React.useRef<string | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [pendingSpotlightLesson, setPendingSpotlightLesson] = useState<SpotlightLesson | null>(null);
  const [activeStudyRoom, setActiveStudyRoom] = useState<{
    code: string;
    title: string;
    subject: string;
    isPeerLed?: boolean;
  } | null>(null);
  const [registration, setRegistration] = useState<StudentRegistration | null>(null);
  const [registrationLoaded, setRegistrationLoaded] = useState(false);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<string[]>([]);
  const [preselectedCourseId, setPreselectedCourseId] = useState<string | null>(null);
  const [hasPromptedOnboarding, setHasPromptedOnboarding] = useState(false);
  const [securityPattern, setSecurityPattern] = useState<UserSecurityPattern | null>(null);
  const [securityLoaded, setSecurityLoaded] = useState(false);
  const [patternUnlocked, setPatternUnlocked] = useState(true);
  const [patternUnlockError, setPatternUnlockError] = useState<string | null>(null);
  const [levelTestCourse, setLevelTestCourse] = useState<Course | null>(null);
  const [pendingFlashcardLessonId, setPendingFlashcardLessonId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [teacherRecord, setTeacherRecord] = useState<TeacherRecord | null>(null);
  const [teacherRecordLoaded, setTeacherRecordLoaded] = useState(false);
  const [pendingTeacherInviteCode, setPendingTeacherInviteCode] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(PENDING_TEACHER_INVITE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showTeacherInviteForm, setShowTeacherInviteForm] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync per-user saved language when switching/signing into an account
  useEffect(() => {
    if (userLanguage && (userLanguage === 'fr' || userLanguage === 'en')) {
      setLang(userLanguage);
    }
  }, [userLanguage, setLang]);

  // Immediately wipe all user-scoped state when switching directly between accounts (A -> B)
  const prevUidRef = React.useRef<string | null>(null);
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (shouldClearActiveChild(prevUidRef.current, nextUid)) {
      setActiveChild(null);
    }
    if (prevUidRef.current !== null && prevUidRef.current !== nextUid) {
      setCourses([]);
      setEnrolledCourseIds([]);
      setRegistration(null);
      setRegistrationLoaded(false);
      setTeacherRecord(null);
      setTeacherRecordLoaded(false);
      setSecurityPattern(null);
      setSecurityLoaded(false);
      setPatternUnlocked(true);
      setPatternUnlockError(null);
      setHasPromptedOnboarding(false);
      setSelectedCourseId(null);
      setPreselectedCourseId(null);
      setActiveTab('overview');
      setSelectedTrainingCategory(undefined);
      setConcoursAiContext('');
      setExamActive(false);
      setInviteNotice(null);
      setAppError(null);
      setActiveQueue(null);
      setMyQueues([]);
      setLevelTestCourse(null);
      setPendingFlashcardLessonId(null);
      setShowTeacherInviteForm(false);
      restoredTabForUidRef.current = null;
    }
    prevUidRef.current = nextUid;
  }, [user?.uid]);

  // Restore last active tab or consume post-login "Explorer le parcours" intent once per signed-in user
  useEffect(() => {
    if (!authReady || !user) return;
    if (restoredTabForUidRef.current === user.uid) return;
    restoredTabForUidRef.current = user.uid;

    const intent = consumePostLoginIntent();
    if (intent && ALL_NAV_ITEMS.some((i) => i.id === intent.tab)) {
      if (intent.category) setSelectedTrainingCategory(intent.category);
      setActiveTab(intent.tab as NavTab);
      return;
    }
    const savedTab = readLastActiveTab(user.uid);
    if (savedTab && ALL_NAV_ITEMS.some((i) => i.id === savedTab)) {
      setActiveTab(savedTab as NavTab);
    }
  }, [authReady, user]);

  // Persist active tab per user so refreshing the page or tab stays on the same screen
  useEffect(() => {
    if (!authReady || !user) return;
    if (restoredTabForUidRef.current !== user.uid) return;
    saveLastActiveTab(user.uid, activeTab);
  }, [authReady, user, activeTab]);

  useEffect(() => {
    void fetchPlatformSettings().then(setPlatformSettings);
  }, []);

  useEffect(() => {
    if (!user) {
      setActiveQueue(null);
      setMyQueues([]);
      return;
    }
    let cancelled = false;
    void fetchMyWhatsAppQueues(user.uid)
      .then((list) => {
        if (cancelled) return;
        setMyQueues(list);
        const cached = loadQueueSnapshotLocally(user.uid);
        if (cached && cached.recipients.some((r) => r.status !== 'sent')) {
          setActiveQueue(cached);
        } else {
          setActiveQueue((prev) => {
            if (prev && prev.teacherId === user.uid) return prev;
            return list.find((q) => q.status === 'active') || null;
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        const cached = loadQueueSnapshotLocally(user.uid);
        if (cached) setActiveQueue(cached);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const handleOpenQueue = (queue: WhatsAppQueue) => {
    setActiveQueue(queue);
    setMyQueues((prev) => [queue, ...prev.filter((q) => q.id !== queue.id)]);
    setActiveTab('queue');
    setMobileMoreOpen(false);
  };

  const displayName = registration?.fullName || profile?.displayName || user?.displayName || 'Participant';
  const actor = resolveActorContext({
    isAdmin,
    isTeacherAccount,
    previewAsStudent,
    activeChild,
  });
  const effectiveIsAdmin = actor.effectiveIsAdmin;
  const scopedActiveChild = actor.activeChild;

  const visibleNavItems = ALL_NAV_ITEMS.filter((item) => {
    if (item.adminOnly && !effectiveIsAdmin) return false;
    if (item.teacherOnly && effectiveRole !== 'teacher') return false;
    if (item.studentOnly && isTeacherAccount && !previewAsStudent) return false;
    return true;
  });

  // Capture shareable invite query params (?join=ROOMCODE&mode=video|messages or ?teacherInvite=CODE)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinCode = params.get('join')?.trim().toUpperCase();
    const rawMode = params.get('mode');
    const teacherInviteParam = params.get('teacherInvite');
    let changed = false;
    if (joinCode) {
      const mode: 'video' | 'messages' = rawMode === 'messages' ? 'messages' : 'video';
      try {
        window.sessionStorage.setItem(
          PENDING_INVITE_KEY,
          JSON.stringify({ roomCode: joinCode, mode })
        );
      } catch {
        // Ignore storage error
      }
      changed = true;
    }
    if (teacherInviteParam) {
      const clean = normalizeInviteCode(teacherInviteParam);
      if (clean) {
        try {
          window.sessionStorage.setItem(PENDING_TEACHER_INVITE_KEY, clean);
        } catch {
          // Ignore storage error
        }
        setPendingTeacherInviteCode(clean);
      }
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Redirect away from role-restricted tabs if role changes
  useEffect(() => {
    if (effectiveRole !== 'teacher' && (activeTab === 'attendance' || activeTab === 'locations')) {
      setActiveTab('overview');
    }
    if (!effectiveIsAdmin && activeTab === 'admin') {
      setActiveTab('overview');
    }
  }, [effectiveRole, effectiveIsAdmin, activeTab]);

  const loadCourses = useCallback(async () => {
    if (!user) {
      setCourses([]);
      setEnrolledCourseIds([]);
      setRegistration(null);
      setRegistrationLoaded(false);
      return;
    }
    setAppError(null);
    try {
      const [list, reg] = await Promise.all([
        fetchCourses(user.uid, isTeacherAccount, isAdmin),
        fetchMyRegistration(user.uid).catch(() => null),
      ]);
      setCourses(list);
      setRegistration(reg);
      setRegistrationLoaded(true);

      const enrolledIds = await fetchMyEnrolledCourseIds(user.uid, list);
      // Merge with any saved selectedCourseIds that still exist in list
      const merged = Array.from(
        new Set([
          ...enrolledIds,
          ...(reg?.selectedCourseIds || []).filter((id) => list.some((c) => c.id === id)),
        ])
      );
      setEnrolledCourseIds(merged);

      if (list.length > 0) {
        setSelectedCourseId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0].id));
      }
    } catch (err) {
      setAppError(getReadableError(err));
    }
  }, [user, isTeacherAccount, isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      void loadCourses();
    } else {
      setCourses([]);
      setEnrolledCourseIds([]);
      setRegistration(null);
      setRegistrationLoaded(false);
      setHasPromptedOnboarding(false);
      setSelectedCourseId(null);
      setPreselectedCourseId(null);
      setActiveTab('overview');
      setSelectedTrainingCategory(undefined);
      setConcoursAiContext('');
      setExamActive(false);
      setInviteNotice(null);
      setAppError(null);
      setActiveQueue(null);
      setMyQueues([]);
    }
  }, [authReady, user, loadCourses]);

  // Load teacher onboarding record for non-admin teacher accounts
  useEffect(() => {
    if (!authReady || !user || !isTeacherAccount || isAdmin) {
      setTeacherRecord(null);
      setTeacherRecordLoaded(true);
      return;
    }
    let cancelled = false;
    setTeacherRecordLoaded(false);
    fetchMyTeacherRecord(user.uid)
      .then((rec) => {
        if (!cancelled) setTeacherRecord(rec);
      })
      .catch(() => {
        if (!cancelled) setTeacherRecord(null);
      })
      .finally(() => {
        if (!cancelled) setTeacherRecordLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isTeacherAccount, isAdmin]);

  // Load drawing pattern security settings for this signed-in user
  useEffect(() => {
    if (!authReady || !user) {
      setSecurityPattern(null);
      setSecurityLoaded(false);
      setPatternUnlocked(true);
      return;
    }
    let cancelled = false;
    fetchMySecurityPattern(user.uid)
      .then((pat) => {
        if (cancelled) return;
        setSecurityPattern(pat);
        if (pat?.patternEnabled && pat?.patternHash) {
          setPatternUnlocked(isPatternUnlockedInSession(user.uid));
        } else {
          setPatternUnlocked(true);
        }
      })
      .catch(() => {
        if (!cancelled) setPatternUnlocked(true);
      })
      .finally(() => {
        if (!cancelled) setSecurityLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // First-time student onboarding: gently open Mon inscription if dossier missing
  useEffect(() => {
    if (
      authReady &&
      user &&
      registrationLoaded &&
      !isTeacherAccount &&
      !isAdmin &&
      !registration &&
      !hasPromptedOnboarding
    ) {
      setHasPromptedOnboarding(true);
      setActiveTab('registration');
    }
  }, [authReady, user, registrationLoaded, isTeacherAccount, isAdmin, registration, hasPromptedOnboarding]);

  // Apply pending invite once user, courses & enrollments are loaded
  useEffect(() => {
    if (!user || !registrationLoaded || courses.length === 0) return;
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(PENDING_INVITE_KEY);
    } catch {
      return;
    }
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as { roomCode?: string; mode?: 'video' | 'messages' };
      const code = (parsed.roomCode || '').toUpperCase();
      const targetCourse = courses.find((c) => c.roomCode.toUpperCase() === code);
      window.sessionStorage.removeItem(PENDING_INVITE_KEY);
      if (targetCourse) {
        const isEnrolled =
          (isTeacherAccount && !previewAsStudent) || enrolledCourseIds.includes(targetCourse.id);
        if (!isEnrolled) {
          setPreselectedCourseId(targetCourse.id);
          setActiveTab('registration');
          setInviteNotice(
            `Inscrivez-vous au cours « ${targetCourse.title} » pour rejoindre la séance.`
          );
          return;
        }
        const targetTab: NavTab = parsed.mode === 'messages' ? 'messages' : 'video';
        setSelectedCourseId(targetCourse.id);
        setActiveTab(targetTab);
        setInviteNotice(
          `Invitation acceptée : vous avez rejoint la ${
            targetTab === 'video' ? 'visioconférence' : 'discussion simultanée'
          } de « ${targetCourse.title} ».`
        );
      } else if (code) {
        setInviteNotice(`La salle invitée (${code}) n’est pas encore accessible.`);
      }
    } catch {
      window.sessionStorage.removeItem(PENDING_INVITE_KEY);
    }
  }, [user, registrationLoaded, courses, enrolledCourseIds, isTeacherAccount, previewAsStudent]);

  // Students only participate in courses they are enrolled in
  const isStaffView = isTeacherAccount && !previewAsStudent;
  const accessibleCourses = isStaffView
    ? courses
    : courses.filter((c) => enrolledCourseIds.includes(c.id));

  const activeCourse =
    accessibleCourses.find((c) => c.id === selectedCourseId) || accessibleCourses[0] || null;

  const enrollmentBanner = getEnrollmentBannerState({
    isStaffView,
    registrationLoaded,
    hasRegistration: Boolean(registration),
    enrolledCount: enrolledCourseIds.length,
  });

  const isCourseGatedTab =
    activeTab === 'courses' ||
    activeTab === 'video' ||
    activeTab === 'messages' ||
    activeTab === 'assignments' ||
    activeTab === 'gradebook' ||
    activeTab === 'calendar';

  const handleSeedSample = async () => {
    if (!user || !isTeacherAccount) return;
    setSeeding(true);
    setAppError(null);
    try {
      await seedSampleCurriculum(user.uid, displayName);
      await loadCourses();
    } catch (err) {
      setAppError(getReadableError(err));
    } finally {
      setSeeding(false);
    }
  };

  const scrollToFeedTop = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, []);

  useEffect(() => {
    scrollToFeedTop();
  }, [activeTab, scrollToFeedTop]);

  const handleNavigate = (tab: NavTab, courseId?: string) => {
    if (tab !== 'overview' && !user) {
      savePostLoginIntent({ tab, category: pendingCategoryRef.current });
      pendingCategoryRef.current = undefined;
      void loginWithGoogle();
      return;
    }
    if (courseId && courses.some((c) => c.id === courseId)) {
      setSelectedCourseId(courseId);
    }
    setActiveTab(tab);
    setMobileMoreOpen(false);
    scrollToFeedTop();
  };

  const handleSelectCourseAndOpen = (
    courseId: string,
    target: 'courses' | 'video' | 'messages' | 'assignments'
  ) => {
    if (!isStaffView && !registration && !enrolledCourseIds.includes(courseId)) {
      setPreselectedCourseId(courseId);
      setActiveTab('registration');
      setInviteNotice(
        'Vérifiez votre compte avec votre photo et votre CNI pour rejoindre ce cours.'
      );
      scrollToFeedTop();
      return;
    }
    setSelectedCourseId(courseId);
    setActiveTab(target);
    scrollToFeedTop();
  };

  if (publicCertCode) {
    return (
      <CertificateVerifyPage
        certCode={publicCertCode}
        onBackHome={() => {
          setPublicCertCode(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  if (publicParentToken) {
    return (
      <ParentTrackingPage
        token={publicParentToken}
        onBackHome={() => {
          setPublicParentToken(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F0F9FF] dark:bg-[#071324] flex flex-col items-center justify-center gap-4 p-6">
        <VokamLogo size="lg" />
        <p className="text-sm text-[#476282] dark:text-[#93B4D8]">{t('Chargement…', 'Loading…')}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F0F9FF] dark:bg-[#071324] text-[#0C2340] dark:text-[#F0F9FF] flex flex-col">
        <header className="sticky top-0 z-30 bg-[#F0F9FF]/92 dark:bg-[#071324]/92 backdrop-blur-md border-b border-[#BAE6FD] dark:border-[#1E3A5F]">
          <div className="max-w-7xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
            <a href="#top" className="shrink-0" aria-label="Vokam">
              <VokamLogo size="md" showText={false} className="min-[375px]:hidden" />
              <VokamLogo size="md" className="hidden min-[375px]:inline-flex" />
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#476282] dark:text-[#93B4D8]">
              <a href="#pillars" className="hover:text-[#0C2340] dark:hover:text-[#F0F9FF] transition-colors whitespace-nowrap shrink-0">
                {t('Répétitions', 'Tutoring')}
              </a>
              <a href="#categories" className="hover:text-[#0C2340] dark:hover:text-[#F0F9FF] transition-colors whitespace-nowrap shrink-0">
                {t('Formations', 'Skills')}
              </a>
              <a href="#continuity" className="hover:text-[#0C2340] dark:hover:text-[#F0F9FF] transition-colors whitespace-nowrap shrink-0">
                {t('Continuité appel', 'Call continuity')}
              </a>
              <a href="#trust" className="hover:text-[#0C2340] dark:hover:text-[#F0F9FF] transition-colors whitespace-nowrap shrink-0">
                {t('Familles', 'Families')}
              </a>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle compact onAfterChange={(next) => { if (user) void saveUserLanguage(next); }} />
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label={t('Rechercher sur Internet et Assistant IA Vokam', 'Search Web & Vokam AI')}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] text-[#476282] dark:text-[#93B4D8] hover:border-[#0284C7] dark:hover:border-[#38BDF8] transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
              <ThemeToggleButton compact />
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                className="hidden sm:inline-flex items-center justify-center px-4 h-9 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('Connexion', 'Sign in')}
              </button>
            </div>
          </div>
        </header>

        <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 sm:py-10 animate-fade-in-up">
          {authError && (
            <div
              className={`mb-6 px-4 py-3 text-sm rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                authNoticeTone === 'info'
                  ? 'text-amber-900 dark:text-amber-100 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60'
                  : 'text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60'
              }`}
            >
              <span>{authError}</span>
              <button
                type="button"
                aria-label={t('Fermer le message', 'Dismiss message')}
                onClick={clearAuthError}
                className="opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <OverviewView
            isAuthenticated={false}
            userName=""
            effectiveRole="student"
            courses={[]}
            onNavigate={handleNavigate}
            onSelectCategory={(cat) => {
              pendingCategoryRef.current = cat;
              setSelectedTrainingCategory(cat);
            }}
            onSelectCourseAndOpen={handleSelectCourseAndOpen}
            onLogin={() => void loginWithGoogle()}
            rememberSession={rememberSession}
            onToggleRememberSession={(next) => void setRememberSession(next)}
            onSeedSample={handleSeedSample}
            seeding={false}
          />
        </main>

        <SiteFooter variant="public" />
        <GlobalSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          courses={[]}
          effectiveRole="student"
          isAuthenticated={false}
        />
      </div>
    );
  }

  const handleVerifyPatternUnlock = async (pattern: number[]) => {
    if (!user || !securityPattern) return;
    setPatternUnlockError(null);
    try {
      const ok = await verifyPatternSequence(
        pattern,
        securityPattern.patternSalt,
        securityPattern.patternHash
      );
      if (ok) {
        markPatternUnlockedInSession(user.uid);
        setPatternUnlocked(true);
      } else {
        setPatternUnlockError(t('Schéma incorrect. Réessayez.', 'Incorrect pattern. Please try again.'));
      }
    } catch {
      setPatternUnlockError(
        t('Impossible de vérifier le schéma. Réessayez.', 'Could not verify pattern. Please try again.')
      );
    }
  };

  if (securityLoaded && securityPattern?.patternEnabled && securityPattern?.patternHash && !patternUnlocked) {
    return (
      <div className="min-h-screen bg-[#F0F9FF] dark:bg-[#090C16] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-6 space-y-5 text-center">
          <div className="flex justify-center">
            <VokamLogo size="md" />
          </div>
          <PatternLockPad
            mode="verify"
            title={t('Déverrouillez votre espace Vokam', 'Unlock your Vokam workspace')}
            subtitle={t(`Bonjour ${displayName}. Tracez votre schéma personnel pour continuer.`, `Hello ${displayName}. Draw your pattern to continue.`)}
            error={patternUnlockError}
            onComplete={(pat) => void handleVerifyPatternUnlock(pat)}
          />
          <button
            type="button"
            onClick={() => {
              clearPatternUnlockedInSession(user.uid);
              void logout();
            }}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('Se déconnecter du compte Google', 'Sign out of Google account')}
          </button>
        </div>
      </div>
    );
  }

  const needsTeacherOnboarding =
    !isAdmin && isTeacherAccount && teacherRecordLoaded && !teacherRecord?.onboardingCompleted;
  const shouldShowTeacherInviteScreen =
    !isAdmin &&
    (needsTeacherOnboarding ||
      showTeacherInviteForm ||
      (Boolean(pendingTeacherInviteCode) && !isTeacherAccount));

  if (shouldShowTeacherInviteScreen) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-[#0B1220] dark:text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#F4F6F9]/92 dark:bg-slate-950/92 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-4xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
            <VokamLogo size="md" />
            <div className="flex items-center gap-2">
              <ThemeToggleButton compact />
              <button
                type="button"
                onClick={() => {
                  clearPatternUnlockedInSession(user.uid);
                  void logout();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('Déconnexion', 'Sign out')}
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-4xl mx-auto px-5 py-8 sm:py-12">
          <TeacherOnboardingView
            userId={user.uid}
            defaultDisplayName={displayName}
            initialInviteCode={pendingTeacherInviteCode}
            existingRecord={teacherRecord}
            onCompleted={(record) => {
              setTeacherRecord(record);
              setTeacherRecordLoaded(true);
              setPendingTeacherInviteCode('');
              setShowTeacherInviteForm(false);
              try {
                window.sessionStorage.removeItem(PENDING_TEACHER_INVITE_KEY);
              } catch {
                // ignore
              }
              void refreshProfile().then(() => loadCourses());
              setInviteNotice(
                t(
                  'Votre compte enseignant est activé ! Vous pouvez maintenant enseigner.',
                  'Your teacher account is active! You can start teaching now.'
                )
              );
              setActiveTab('courses');
            }}
            onCancel={
              needsTeacherOnboarding
                ? undefined
                : () => {
                    setPendingTeacherInviteCode('');
                    setShowTeacherInviteForm(false);
                    try {
                      window.sessionStorage.removeItem(PENDING_TEACHER_INVITE_KEY);
                    } catch {
                      // ignore
                    }
                  }
            }
          />
        </main>
        <SiteFooter variant="app" />
      </div>
    );
  }

  const mobilePrimaryItems = visibleNavItems.filter((item) => MOBILE_PRIMARY_IDS.includes(item.id));
  const mobileSecondaryItems = visibleNavItems.filter((item) => !MOBILE_PRIMARY_IDS.includes(item.id));
  const isSecondaryActive = mobileSecondaryItems.some((item) => item.id === activeTab);

  return (
    <div className="min-h-screen bg-[#F0F9FF] dark:bg-[#071324] text-[#0C2340] dark:text-[#F0F9FF] flex">
      {/* DESKTOP SIDEBAR RAIL */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-[#0E2038] border-r border-[#BAE6FD] dark:border-[#1E3A5F] sticky top-0 h-screen print:hidden">
        <div className="px-5 h-16 flex items-center justify-between border-b border-[#BAE6FD]/80 dark:border-[#1E3A5F]">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            aria-label={t('Accueil Vokam', 'Vokam Home')}
            className="cursor-pointer"
          >
            <VokamLogo size="md" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label={t('Navigation principale', 'Main navigation')}>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#152D4A] hover:border-[#0284C7] dark:hover:border-[#38BDF8] text-xs font-medium text-[#476282] dark:text-[#93B4D8] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{t('Rechercher…', 'Search…')}</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[#0284C7] border border-[#BAE6FD] dark:border-[#1E3A5F] text-slate-400 shrink-0">
              ⌘K
            </kbd>
          </button>

          {(['discover', 'study', 'family', 'account'] as NavGroup[]).map((groupKey) => {
            const groupItems = visibleNavItems.filter((item) => item.group === groupKey);
            if (groupItems.length === 0) return null;
            return (
              <div key={groupKey} className="space-y-0.5">
                <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {lang === 'en' ? GROUP_LABELS[groupKey].en : GROUP_LABELS[groupKey].fr}
                </p>
                {groupItems.map(({ id, label, labelEn, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigate(id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#0284C7] dark:bg-[#38BDF8]/15 text-white dark:text-[#38BDF8] font-semibold'
                          : 'text-[#476282] dark:text-[#93B4D8] hover:bg-[#F0F9FF] dark:hover:bg-[#152D4A] hover:text-[#0C2340] dark:hover:text-[#F0F9FF]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38BDF8]' : ''}`} />
                      <span className="truncate flex-1 text-left">{lang === 'en' ? labelEn : label}</span>
                      {id === 'registration' && enrollmentBanner && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0"
                          aria-label={lang === 'en' ? enrollmentBanner.titleEn : enrollmentBanner.titleFr}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {accessibleCourses.length > 0 && (
            <div className="pt-3 border-t border-[#BAE6FD]/80 dark:border-[#1E3A5F] px-1 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 px-2">
                {t('Cours actif', 'Active course')}
              </p>
              <select
                aria-label={t('Cours actif', 'Active course')}
                value={activeCourse?.id || ''}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="w-full rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#152D4A] px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {accessibleCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject} · {c.roomCode}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isTeacherAccount && (
            <div className="pt-2 px-1 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 px-2">
                {t('Point de vue', 'View as')}
              </p>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#E0F2FE] dark:bg-[#152D4A] border border-[#BAE6FD] dark:border-[#1E3A5F] rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewAsStudent(false)}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    !previewAsStudent ? 'bg-white dark:bg-[#0B1B30] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t('Prof', 'Teacher')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAsStudent(true)}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewAsStudent ? 'bg-white dark:bg-[#0B1B30] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t('Élève', 'Student')}
                </button>
              </div>
            </div>
          )}
        </nav>

        {/* User footer with install prompt, theme + language toggles */}
        <div className="p-3.5 border-t border-[#BAE6FD] dark:border-[#1E3A5F] space-y-3 bg-[#F8FCFF] dark:bg-[#081629]">
          <PWAInstallButton variant="sidebar" />
          <div className="flex items-center gap-2">
            <LanguageToggle compact onAfterChange={(next) => void saveUserLanguage(next)} />
            <ThemeToggleButton className="flex-1 justify-center" />
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => handleNavigate('overview')}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 cursor-pointer flex-1"
            >
              {isSafeHttpsPhotoUrl(profile?.photoUrl || user.photoURL) ? (
                <img
                  src={isSafeHttpsPhotoUrl(profile?.photoUrl || user.photoURL)!}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover border border-[#BAE6FD] dark:border-[#1E3A5F] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#071324] flex items-center justify-center text-xs font-bold shrink-0">
                  {getInitials(displayName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0C2340] dark:text-[#F0F9FF] truncate">{displayName}</p>
                <p className="text-[11px] font-medium text-[#476282] dark:text-[#93B4D8] truncate">
                  {isAdmin && !previewAsStudent
                    ? t('Administration', 'Admin')
                    : effectiveRole === 'teacher'
                      ? t('Enseignant', 'Teacher')
                      : t('Apprenant', 'Learner')}
                </p>
              </div>
            </button>
            <div className="flex items-center shrink-0">
              <button
                type="button"
                title={t('Changer de compte', 'Switch account')}
                aria-label={t('Changer de compte', 'Switch account')}
                onClick={() => {
                  clearPatternUnlockedInSession(user.uid);
                  void switchAccount();
                }}
                className="w-7 h-7 inline-flex items-center justify-center text-[#476282] dark:text-[#93B4D8] hover:text-[#0C2340] dark:hover:text-[#F0F9FF] hover:bg-[#E0F2FE] dark:hover:bg-[#152D4A] rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={t('Paramètres', 'Settings')}
                aria-label={t('Paramètres', 'Settings')}
                onClick={() => handleNavigate('settings')}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                  activeTab === 'settings'
                    ? 'text-[#0C2340] dark:text-[#38BDF8] bg-[#E0F2FE] dark:bg-[#152D4A]'
                    : 'text-[#476282] dark:text-[#93B4D8] hover:text-[#0C2340] dark:hover:text-[#F0F9FF] hover:bg-[#E0F2FE] dark:hover:bg-[#152D4A]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* CONTENT COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col overflow-x-clip">
        {/* UNIFIED RESPONSIVE TOP BAR (56px) — ONE single dedicated Notifications button */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#0E2038]/95 backdrop-blur-md border-b border-[#BAE6FD] dark:border-[#1E3A5F] px-2.5 sm:px-6 lg:px-10 flex items-center justify-between gap-1.5 sm:gap-4 print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              aria-label={t('Accueil Vokam', 'Vokam Home')}
              className="lg:hidden cursor-pointer shrink-0"
            >
              <VokamLogo size="sm" showText={false} className="min-[375px]:hidden" />
              <VokamLogo size="sm" className="hidden min-[375px]:inline-flex" />
            </button>
            <p className="hidden lg:block font-display font-bold text-sm text-[#0C2340] dark:text-[#F0F9FF] truncate">
              {(() => {
                const cur = ALL_NAV_ITEMS.find((i) => i.id === activeTab);
                return cur ? (lang === 'en' ? cur.labelEn : cur.label) : 'Vokam';
              })()}
            </p>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="lg:hidden flex items-center gap-1 sm:gap-1.5 shrink-0">
              <LanguageToggle compact onAfterChange={(next) => void saveUserLanguage(next)} />
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label={t('Rechercher', 'Search')}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#152D4A] text-[#476282] dark:text-[#93B4D8] cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
              <ThemeToggleButton compact />
              <NotificationsPanel
                userId={user.uid}
                onNavigateTab={handleNavigate}
              />
              <button
                type="button"
                onClick={() => handleNavigate('settings')}
                aria-label={t('Mon profil', 'My profile')}
                title={displayName}
                className={`relative w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shrink-0 cursor-pointer ring-2 transition-all ${
                  activeTab === 'settings'
                    ? 'ring-[#0284C7] dark:ring-[#38BDF8]'
                    : 'ring-[#BAE6FD] dark:ring-[#1E3A5F] hover:ring-[#0284C7]'
                }`}
              >
                {isSafeHttpsPhotoUrl(profile?.photoUrl || user.photoURL) ? (
                  <img
                    src={isSafeHttpsPhotoUrl(profile?.photoUrl || user.photoURL)!}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#071324] flex items-center justify-center text-xs font-bold">
                    {getInitials(displayName)}
                  </span>
                )}
              </button>
            </div>
            <div className="hidden lg:flex items-center">
              <NotificationsPanel
                userId={user.uid}
                onNavigateTab={handleNavigate}
              />
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 lg:pb-12 space-y-6">
          {(authError || appError) && (
            <div
              className={`px-4 py-3 text-sm rounded-xl border flex flex-wrap items-center justify-between gap-3 print:hidden ${
                !appError && authNoticeTone === 'info'
                  ? 'text-amber-900 dark:text-amber-100 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60'
                  : 'text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60'
              }`}
            >
              <span className="flex-1 min-w-[200px]">{appError || authError}</span>
              <div className="flex items-center gap-2 shrink-0">
                {!appError && (
                  <button
                    type="button"
                    onClick={() => void refreshProfile()}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:text-[#071324] transition-colors cursor-pointer"
                  >
                    {t('Réessayer', 'Retry')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t('Fermer le message', 'Dismiss message')}
                  onClick={() => {
                    if (appError) setAppError(null);
                    else clearAuthError();
                  }}
                  className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {inviteNotice && (
            <div className="px-4 py-3 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 print:hidden">
              <span>{inviteNotice}</span>
              <button
                type="button"
                aria-label="Fermer le message"
                onClick={() => setInviteNotice(null)}
                className="text-emerald-700 hover:text-emerald-900 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {platformSettings.maintenanceMode && !effectiveIsAdmin && (
            <div className="px-4 py-3 text-sm font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-xl print:hidden">
              {lang === 'en' ? platformSettings.maintenanceMessageEn : platformSettings.maintenanceMessageFr}
            </div>
          )}

          {activeQueue && activeQueue.status === 'active' && activeQueue.recipients.some((r) => r.status !== 'sent') && activeTab !== 'queue' && (
            <div className="px-4 py-3 rounded-xl bg-emerald-600 text-white flex flex-wrap items-center justify-between gap-3 shadow print:hidden">
              <div className="text-sm font-bold flex items-center gap-2">
                <MessageSquareShare className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    "File d'envoi en cours, continuer",
                    'Sending queue in progress, continue'
                  )}{' '}
                  ({activeQueue.recipients.filter((r) => r.status === 'sent').length}/{activeQueue.recipients.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className="px-3.5 py-1.5 rounded-lg bg-white text-emerald-700 text-xs font-extrabold"
              >
                {t('Continuer', 'Continue')}
              </button>
            </div>
          )}

          {shouldShowEnrollmentBanner(enrollmentBanner, activeTab) && enrollmentBanner && (
            <div
              role="status"
              data-testid="incomplete-registration-banner"
              className="rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden"
            >
              <div className="flex items-start gap-3 min-w-0">
                <AlertCircle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-display font-bold text-sm text-amber-950 dark:text-amber-200">
                    {lang === 'en' ? enrollmentBanner.titleEn : enrollmentBanner.titleFr}
                  </p>
                  <p className="text-xs text-amber-900/90 dark:text-amber-200/85 leading-relaxed">
                    {lang === 'en' ? enrollmentBanner.messageEn : enrollmentBanner.messageFr}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('registration')}
                className="inline-flex items-center justify-center px-4 h-9 rounded-xl bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'en' ? enrollmentBanner.ctaEn : enrollmentBanner.ctaFr}
              </button>
            </div>
          )}

          {scopedActiveChild && (
            <div
              role="status"
              data-testid="active-child-banner"
              className="rounded-2xl border border-[#0284C7]/25 dark:border-[#38BDF8]/35 bg-[#E0F2FE] dark:bg-[#152D4A] px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" />
                <p className="text-xs sm:text-sm font-semibold text-[#0C2340] dark:text-[#F0F9FF] truncate">
                  {t(
                    `Mode enfant actif : ${formatChildSummary(scopedActiveChild)}`,
                    `Active child mode: ${formatChildSummary(scopedActiveChild)}`
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('family')}
                  className="px-3 h-8 rounded-lg border border-[#7DD3FC] dark:border-[#33415C] bg-white dark:bg-[#0E2038] text-xs font-semibold text-[#0C2340] dark:text-[#F0F9FF] cursor-pointer"
                >
                  {t('Changer', 'Switch')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChild(null)}
                  className="px-3 h-8 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-xs font-semibold text-white dark:text-[#0C2340] cursor-pointer"
                >
                  {t('Revenir au parent', 'Exit to parent')}
                </button>
              </div>
            </div>
          )}

          <div key={activeTab} className="animate-fade-in-up space-y-6">
          {activeTab === 'overview' ? (
            <UserDashboardView
              userId={user.uid}
              userEmail={user.email || ''}
              userPhotoUrl={profile?.photoUrl || user.photoURL || null}
              userName={displayName}
              effectiveRole={effectiveRole}
              accountRole={profile?.role === 'teacher' ? 'teacher' : 'student'}
              isAdmin={effectiveIsAdmin}
              isTeacherAccount={isTeacherAccount}
              isRegistered={Boolean(registration)}
              activeChild={scopedActiveChild}
              courses={isStaffView ? courses : courses.filter((c) => c.isPublished)}
              enrolledCourseIds={enrolledCourseIds}
              myQueues={myQueues}
              onNavigate={handleNavigate}
              onSelectCourseAndOpen={handleSelectCourseAndOpen}
              onUpdateDisplayName={updateDisplayName}
              onSwitchAccount={() => {
                clearPatternUnlockedInSession(user.uid);
                void switchAccount();
              }}
              onLogout={() => {
                clearPatternUnlockedInSession(user.uid);
                void logout();
              }}
              onSeedSample={handleSeedSample}
              seeding={seeding}
            />
          ) : activeTab === 'tutoring' ? (
            <TutoringAndGroupsView
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              activeChild={scopedActiveChild}
              onQueueCreated={handleOpenQueue}
              onStartVideo={(room) => {
                setActiveStudyRoom(room || null);
                setActiveTab('video');
              }}
            />
          ) : activeTab === 'trainings' ? (
            <PracticalCoursesView
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              initialCategory={selectedTrainingCategory}
            />
          ) : activeTab === 'concours' ? (
            <ConcoursPrepView
              userId={user.uid}
              onAskAiForConcours={(name) => {
                setConcoursAiContext(name);
                setActiveTab('ai');
              }}
            />
          ) : activeTab === 'teachers' ? (
            <TeachersDiscoveryView
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              courses={courses}
              enrolledCourseIds={enrolledCourseIds}
              onJoinCourse={(courseId) => handleSelectCourseAndOpen(courseId, 'courses')}
            />
          ) : activeTab === 'homework' ? (
            <HomeworkAndExamsView
              onOpenQueue={handleOpenQueue}
              onExamActiveChange={setExamActive}
              activeChild={scopedActiveChild}
            />
          ) : activeTab === 'escrow' ? (
            <EscrowPaymentsView activeChild={scopedActiveChild} />
          ) : activeTab === 'family' ? (
            <FamilyProfilesView
              activeChild={scopedActiveChild}
              isStaffView={actor.isStaffView}
              onSelectActiveChild={(child) => setActiveChild(child)}
              onExitChildMode={() => setActiveChild(null)}
            />
          ) : activeTab === 'queue' ? (
            activeQueue ? (
              <WhatsAppQueueView
                queue={activeQueue}
                onQueueChange={(updated) => {
                  setActiveQueue(updated);
                  setMyQueues((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
                }}
                onFinish={() => setActiveTab('overview')}
                allQueues={myQueues}
                onSelectQueue={(q) => setActiveQueue(q)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
                {t(
                  "Aucune file d'envoi WhatsApp active pour le moment.",
                  'No active WhatsApp sending queue right now.'
                )}
              </div>
            )
          ) : activeTab === 'registration' ? (
            <StudentRegistrationView
              userId={user.uid}
              defaultDisplayName={displayName}
              userEmail={user.email || ''}
              existingRegistration={registration}
              availableCourses={isStaffView ? courses : courses.filter((c) => c.isPublished)}
              enrolledCourseIds={enrolledCourseIds}
              preselectedCourseId={preselectedCourseId}
              notice={inviteNotice}
              onSaved={(reg, nextIds) => {
                setRegistration(reg);
                setEnrolledCourseIds(nextIds);
                setPreselectedCourseId(null);
                setInviteNotice(null);
                if (nextIds.length > 0) {
                  const firstId = nextIds[0];
                  setSelectedCourseId(firstId);
                  setActiveTab('courses');
                  const targetCourse = courses.find((c) => c.id === firstId) || null;
                  if (targetCourse && !isStaffView) {
                    void fetchMyLevelTest(targetCourse.id, user.uid).then((existingTest) => {
                      if (!existingTest) {
                        setLevelTestCourse(targetCourse);
                      }
                    });
                  }
                }
              }}
              onGoToCourses={() => {
                setInviteNotice(null);
                setActiveTab('courses');
              }}
            />
          ) : !isStaffView && isCourseGatedTab && accessibleCourses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-sky-600 dark:text-sky-300 flex items-center justify-center mx-auto">
                <UserPlus className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                {t('Choisissez vos cours pour participer', 'Choose your courses to participate')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  'Les étudiants participent aux cours, visioconférences, discussions et devoirs en fonction de leurs inscriptions.',
                  'Students join lessons, live video, discussions, and homework based on their enrolled courses.'
                )}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('registration')}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors"
              >
                {registration
                  ? t('Modifier mes cours inscrits', 'Update my enrolled courses')
                  : t('Compléter mon inscription', 'Complete my enrollment')}
              </button>
            </div>
          ) : activeTab === 'courses' ? (
            <CoursesView
              courses={accessibleCourses}
              selectedCourseId={selectedCourseId}
              onSelectCourse={setSelectedCourseId}
              onCoursesChanged={loadCourses}
              onOpenVideoRoom={(code) => {
                const match = accessibleCourses.find((c) => c.roomCode === code);
                if (match) setSelectedCourseId(match.id);
                setActiveTab('video');
              }}
              onLeadLessonLive={(course, lesson) => {
                setSelectedCourseId(course.id);
                setPendingSpotlightLesson(lesson);
                setActiveTab('video');
              }}
              onOpenAssignments={(courseId) => {
                setSelectedCourseId(courseId);
                setActiveTab('assignments');
              }}
              onStartLevelTest={(course) => setLevelTestCourse(course)}
              onGenerateFlashcards={(course, lessonId) => {
                setSelectedCourseId(course.id);
                setPendingFlashcardLessonId(lessonId);
                setActiveTab('flashcards');
              }}
              onSeedSample={handleSeedSample}
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              seeding={seeding}
            />
          ) : activeTab === 'video' ? (
            <VideoConferenceView
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={(id) => {
                setActiveStudyRoom(null);
                setSelectedCourseId(id);
              }}
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              pendingSpotlightLesson={pendingSpotlightLesson}
              onSpotlightSent={() => setPendingSpotlightLesson(null)}
              onQueueCreated={handleOpenQueue}
              studyRoom={activeStudyRoom}
              onExitStudyRoom={() => {
                setActiveStudyRoom(null);
                setActiveTab('tutoring');
              }}
            />
          ) : activeTab === 'ai' ? (
            <SavoirIAPanel
              userId={user.uid}
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              effectiveRole={effectiveRole}
              disabledDuringExam={examActive}
              concoursContext={concoursAiContext}
            />
          ) : activeTab === 'flashcards' ? (
            <FlashcardsView
              userId={user.uid}
              userName={displayName}
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              initialLessonId={pendingFlashcardLessonId}
              onClearInitialLesson={() => setPendingFlashcardLessonId(null)}
            />
          ) : activeTab === 'progress' ? (
            <GamificationView
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
            />
          ) : activeTab === 'billing' ? (
            <BillingView
              userId={user.uid}
              userName={displayName}
              isAdmin={effectiveIsAdmin}
              courses={isStaffView ? courses : accessibleCourses}
            />
          ) : activeTab === 'calendar' ? (
            <CalendarScheduleView
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              workspaceToken={meetAccessToken}
              onConnectWorkspace={connectGoogleMeetAuth}
              onClearToken={clearMeetAccessToken}
              onJoinEmbeddedRoom={(courseId) => {
                setSelectedCourseId(courseId);
                setActiveTab('video');
              }}
              onStudyCourse={(courseId) => {
                setSelectedCourseId(courseId);
                setActiveTab('courses');
              }}
            />
          ) : activeTab === 'messages' ? (
            <MessagesView
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              onCoursesChanged={loadCourses}
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
            />
          ) : activeTab === 'gradebook' ? (
            <GradebookView
              courses={accessibleCourses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              userId={user.uid}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
            />
          ) : activeTab === 'attendance' && effectiveRole === 'teacher' ? (
            <AttendanceView
              courses={courses}
              activeCourse={activeCourse}
              onSelectCourse={setSelectedCourseId}
              userId={user.uid}
              isAdmin={effectiveIsAdmin}
            />
          ) : activeTab === 'locations' && effectiveRole === 'teacher' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-[#BAE6FD] dark:border-[#1E3A5F] bg-white dark:bg-[#0E2038] p-8 text-sm text-slate-500 dark:text-slate-400">
                  {t('Chargement de la carte…', 'Loading map…')}
                </div>
              }
            >
              <UserLocationsView
                userId={user.uid}
                displayName={displayName}
                accountRole={profile?.role === 'teacher' ? 'teacher' : 'student'}
                isAdmin={effectiveIsAdmin}
                isTeacher={isTeacherAccount}
              />
            </Suspense>
          ) : activeTab === 'admin' && effectiveIsAdmin ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 border-b border-[#BAE6FD] dark:border-[#1E3A5F] pb-3">
                <button
                  type="button"
                  onClick={() => setAdminSubView('vokam')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    adminSubView === 'vokam'
                      ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#0C2340]'
                      : 'bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] text-[#0C2340] dark:text-[#F0F9FF]'
                  }`}
                >
                  {t('Console Vokam', 'Vokam Console')}
                </button>
                <button
                  type="button"
                  onClick={() => setAdminSubView('legacy')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    adminSubView === 'legacy'
                      ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#0C2340]'
                      : 'bg-white dark:bg-[#0E2038] border border-[#BAE6FD] dark:border-[#1E3A5F] text-[#0C2340] dark:text-[#F0F9FF]'
                  }`}
                >
                  {t('Invitations profs & Cours', 'Teacher invites & Courses')}
                </button>
              </div>
              {adminSubView === 'vokam' ? (
                <VokamAdminView onOpenQueue={handleOpenQueue} />
              ) : (
                <AdminDashboardView
                  adminUid={user.uid}
                  adminName={displayName}
                  courses={courses}
                  onCoursesChanged={loadCourses}
                  onOpenCourse={(courseId, target) => {
                    setSelectedCourseId(courseId);
                    setActiveTab(target);
                  }}
                />
              )}
            </div>
          ) : activeTab === 'settings' ? (
            <SettingsView
              userId={user.uid}
              userEmail={user.email || ''}
              displayName={displayName}
              effectiveRole={effectiveRole}
              accountRole={profile?.role === 'teacher' ? 'teacher' : 'student'}
              isAdmin={effectiveIsAdmin}
              securityPattern={securityPattern}
              onSecurityPatternChange={setSecurityPattern}
              courses={isStaffView ? courses : accessibleCourses}
              onRefreshCourses={loadCourses}
              onSignOut={() => {
                clearPatternUnlockedInSession(user.uid);
                void logout();
              }}
              onSwitchAccount={() => {
                clearPatternUnlockedInSession(user.uid);
                void switchAccount();
              }}
              rememberSession={rememberSession}
              onToggleRememberSession={(next) => void setRememberSession(next)}
              onOpenTeacherInvite={
                !isTeacherAccount && !isAdmin ? () => setShowTeacherInviteForm(true) : undefined
              }
              photoUrl={profile?.photoUrl || user.photoURL || null}
              onUpdatePhotoUrl={updatePhotoUrl}
            />
          ) : (
            <AssignmentsView
              courses={accessibleCourses}
              selectedCourseId={selectedCourseId}
              onSelectCourse={setSelectedCourseId}
              userId={user.uid}
              userName={displayName}
              effectiveRole={effectiveRole}
              isAdmin={effectiveIsAdmin}
              workspaceToken={meetAccessToken}
              onConnectWorkspace={connectGoogleMeetAuth}
              onClearToken={clearMeetAccessToken}
            />
          )}
          </div>
          {activeTab !== 'video' && <SiteFooter variant="app" />}
        </main>
      </div>

      {levelTestCourse && (
        <LevelTestModal
          course={levelTestCourse}
          studentId={user.uid}
          studentName={displayName}
          onClose={() => setLevelTestCourse(null)}
        />
      )}

      {/* Quick floating Assistant IA Vokam trigger on desktop (hidden on ai/video/exam) */}
      {activeTab !== 'ai' && activeTab !== 'video' && !examActive && (
        <button
          type="button"
          onClick={() => handleNavigate('ai')}
          className="hidden lg:inline-flex items-center gap-2 fixed bottom-6 right-6 z-40 pl-2 pr-4 h-12 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-800 hover:border-sky-400 text-[#0C2340] dark:text-white text-xs font-bold shadow-lg shadow-sky-900/15 transition-all cursor-pointer print:hidden whitespace-nowrap"
        >
          <VokamAiLogo size={30} />
          <span data-no-translate="true">Assistant IA Vokam</span>
        </button>
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        courses={isStaffView ? courses : courses.filter((c) => c.isPublished)}
        effectiveRole={effectiveRole}
        isAuthenticated={true}
        onOpenCourse={(courseId) => handleSelectCourseAndOpen(courseId, 'courses')}
        onOpenAiChat={() => handleNavigate('ai')}
      />

      {/* MOBILE MODERN FLOATING BOTTOM DOCK */}
      <nav
        aria-label={t('Navigation mobile', 'Mobile navigation')}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-2.5 pb-2 pb-safe pointer-events-none print:hidden"
      >
        <div className="pointer-events-auto mx-auto max-w-md rounded-2xl bg-white/92 dark:bg-[#0B1B30]/92 backdrop-blur-xl border border-sky-200/80 dark:border-sky-800/70 shadow-lg shadow-sky-900/10 grid grid-cols-5 items-center h-[62px] px-1">
          {mobilePrimaryItems.map(({ id, shortLabel, shortLabelEn, Icon }) => {
            const active = activeTab === id;
            const isAi = id === 'ai';
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl transition-transform duration-150 active:scale-95 cursor-pointer ${
                  active
                    ? 'text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                    : 'text-[#476282] dark:text-[#93B4D8] hover:text-[#0C2340] dark:hover:text-[#F0F9FF]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 w-6 h-[3px] rounded-full bg-[#0284C7] dark:bg-[#38BDF8]"
                  />
                )}
                {isAi ? (
                  <span
                    className={`rounded-[9px] transition-transform duration-150 ${
                      active ? 'scale-105 ring-2 ring-[#0284C7]/30 dark:ring-[#38BDF8]/35' : ''
                    }`}
                  >
                    <VokamAiLogo size={24} />
                  </span>
                ) : (
                  <Icon className="w-[20px] h-[20px]" />
                )}
                <span className="text-[10.5px] tracking-tight leading-none whitespace-nowrap mt-0.5">
                  {lang === 'en' ? shortLabelEn : shortLabel}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl transition-transform duration-150 active:scale-95 cursor-pointer ${
              isSecondaryActive
                ? 'text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                : 'text-[#476282] dark:text-[#93B4D8] hover:text-[#0C2340] dark:hover:text-[#F0F9FF]'
            }`}
          >
            {isSecondaryActive && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 w-6 h-[3px] rounded-full bg-[#0284C7] dark:bg-[#38BDF8]"
              />
            )}
            <Menu className="w-[20px] h-[20px]" strokeWidth={isSecondaryActive ? 2.4 : 2} />
            <span className="text-[10.5px] tracking-tight leading-none mt-0.5">{t('Menu', 'Menu')}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Plus" Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label={t('Plus de sections', 'More sections')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMoreOpen(false);
          }}
        >
          <div className="w-full max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0E2038] rounded-t-3xl p-5 pb-8 pb-safe space-y-4 border-t border-[#BAE6FD] dark:border-[#1E3A5F]">
            <div className="w-10 h-1 bg-[#BAE6FD] dark:bg-[#1E3A5F] rounded-full mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold font-display text-[#0C2340] dark:text-[#F0F9FF]">
                {t('Autres espaces', 'More spaces')}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={t('Fermer', 'Close')}
                  onClick={() => setMobileMoreOpen(false)}
                  className="w-9 h-9 flex items-center justify-center rounded-lg text-[#476282] dark:text-[#93B4D8] hover:bg-[#E0F2FE] dark:hover:bg-[#152D4A] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <PWAInstallButton variant="banner" />
            <div className="grid grid-cols-2 gap-2.5">
              {mobileSecondaryItems.map(({ id, label, labelEn, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavigate(id)}
                    className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left min-h-[50px] transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0284C7] dark:border-[#38BDF8] bg-[#0284C7] dark:bg-[#38BDF8]/15 text-white dark:text-[#38BDF8] font-semibold'
                        : 'border-[#BAE6FD] dark:border-[#1E3A5F] bg-[#F0F9FF] dark:bg-[#152D4A] text-[#0C2340] dark:text-[#F0F9FF] hover:border-[#0284C7] dark:hover:border-[#38BDF8]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-medium truncate">{lang === 'en' ? labelEn : label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            <ClassroomShell />
            <OfflineIndicator />
          </AuthProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
