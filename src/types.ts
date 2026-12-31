export type UserRole = 'teacher' | 'student';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  photoUrl?: string;
  bio?: string;
  identityVerified?: boolean;
  publicCourseIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeacherRecord {
  uid: string;
  displayName: string;
  grantedBy: string;
  inviteCode?: string;
  specialty?: string;
  bio?: string;
  whatsapp?: string;
  cniNumber?: string;
  cniPhotoUrl?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  certificationStatus?: 'none' | 'pending' | 'active' | 'expired';
  certificationPaid?: boolean;
  annualFeeXaf?: number;
  onboardingCompleted?: boolean;
  assignedCourseId?: string;
  assignedSubject?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TeacherInviteStatus = 'pending' | 'used' | 'revoked';

export interface TeacherInvite {
  code: string;
  intendedName: string;
  assignedSubject: string;
  assignedCourseId: string;
  assignedCourseTitle: string;
  status: TeacherInviteStatus;
  createdBy: string;
  usedByUid: string;
  usedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SimulationType =
  | 'quadratic'
  | 'circuit'
  | 'steps'
  | 'cyber'
  | 'pentesting'
  | 'coding'
  | 'ai'
  | 'editing';

export type CourseImageKey =
  | 'math'
  | 'physics'
  | 'literature'
  | 'studio'
  | 'cyber'
  | 'pentesting'
  | 'coding'
  | 'network'
  | 'ai'
  | 'editing';

export type MaritalStatus = 'celibataire' | 'marie' | 'divorce' | 'veuf' | 'autre';
export type EmploymentStatus = 'en_emploi' | 'sans_emploi' | 'etudiant' | 'independant';
export type LevelBadge = 'debutant' | 'intermediaire' | 'avance';

export interface StudentRegistration {
  fullName: string;
  age: number;
  maritalStatus: MaritalStatus;
  whatsapp: string;
  employmentStatus: EmploymentStatus;
  jobTitle: string;
  selectedDomains: string[];
  selectedCourseIds: string[];
  cniNumber?: string;
  cniPhotoUrl?: string;
  profilePhotoUrl?: string;
  identityVerified?: boolean;
  passwordHash: string;
  passwordSalt: string;
  hasPassword: boolean;
  updatedAt?: unknown;
}

export interface UserSecurityPattern {
  patternHash: string;
  patternSalt: string;
  hasPattern: boolean;
  patternEnabled: boolean;
  updatedAt?: unknown;
}

export interface LevelTestResult {
  id: string;
  courseId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  score: number;
  total: number;
  levelBadge: LevelBadge;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  title: string;
  subject: string;
  level: string;
  summary: string;
  roomCode: string;
  simulationType: SimulationType;
  imageKey: CourseImageKey;
  teacherId: string;
  teacherName: string;
  meetUri?: string;
  meetCode?: string;
  isCommonCore?: boolean;
  commonCoreGroup?: string;
  sharedRoomCode?: string;
  aiAutoReplyEnabled?: boolean;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Lesson {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  orderIndex: number;
  objective: string;
  content: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
  isVisible: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Enrollment {
  id: string;
  courseId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  completedLessonIds: string[];
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export type AssignmentKind = 'exercise' | 'live';
export type AssignmentStatus = 'draft' | 'open' | 'live' | 'closed';

export interface Assignment {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  instructions: string;
  kind: AssignmentKind;
  status: AssignmentStatus;
  dueLabel: string;
  durationMinutes: number;
  maxScore: number;
  questions: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubmissionStatus = 'submitted' | 'revision_requested' | 'graded';

export interface Submission {
  id: string;
  courseId: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  answerText: string;
  reasoningSteps: string;
  attachmentUrl: string;
  liveAnswers: string[];
  status: SubmissionStatus;
  score: number;
  maxScore: number;
  rubricUnderstanding: number;
  rubricMethod: number;
  rubricPresentation: number;
  teacherFeedback: string;
  isGraded: boolean;
  gradedBy: string;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface Participant {
  clientId: string;
  userId: string;
  name: string;
  role: UserRole;
  handRaised: boolean;
  inCall?: boolean;
  audioMuted?: boolean;
  videoOff?: boolean;
  screenSharing?: boolean;
  joinedAt: number;
}

export type RtcSignalType = 'offer' | 'answer' | 'ice';

export interface RtcSignalMessage {
  fromClientId: string;
  signalType: RtcSignalType;
  data: unknown;
}

export type MessageKind = 'text' | 'question' | 'announcement' | 'poll';

export type ReactionKey = 'like' | 'check' | 'question' | 'applause';

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface InteractivePoll {
  question: string;
  options: PollOption[];
  closed: boolean;
}

export interface ChatMessage {
  id: string;
  clientId: string;
  userId: string;
  senderName: string;
  role: UserRole;
  kind: MessageKind;
  text: string;
  pinned: boolean;
  answered: boolean;
  replyToId: string | null;
  reactions: Record<string, string[]>;
  poll: InteractivePoll | null;
  isAiGenerated?: boolean;
  createdAt: number;
}

export interface BoardPoint {
  x: number;
  y: number;
}

export interface BoardStroke {
  id: string;
  color: string;
  width: number;
  points: BoardPoint[];
  authorId: string;
}

export interface LiveResponseSummary {
  studentId: string;
  studentName: string;
  answeredCount: number;
  totalQuestions: number;
  submitted: boolean;
  updatedAt: number;
}

export interface LiveSessionState {
  assignmentId: string;
  title: string;
  durationMinutes: number;
  totalQuestions: number;
  startedAt: number;
  endsAt: number;
  status: 'live' | 'ended';
  responses: Record<string, LiveResponseSummary>;
}

export type AttendanceStatus = 'present' | 'late' | 'absent';

export interface AttendanceRecord {
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
}

export interface AttendanceSession {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  dateLabel: string;
  records: AttendanceRecord[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduledSession {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  startIso: string;
  endIso: string;
  meetUri: string;
  calendarEventId: string;
  calendarHtmlLink: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationKind = 'assignment' | 'graded' | 'submission' | 'announcement' | 'session' | 'invite';

export interface NotificationItem {
  id: string;
  recipientId: string;
  courseId: string;
  actorId: string;
  actorName: string;
  kind: NotificationKind;
  title: string;
  body: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface PersistedCourseMessage {
  id: string;
  courseId: string;
  senderId: string;
  senderName: string;
  role: UserRole;
  kind: MessageKind;
  text: string;
  pinned: boolean;
  answered: boolean;
  replyToId: string;
  reactions: Record<string, string[]>;
  pollQuestion: string;
  pollOptions: string[];
  pollVotes: Record<string, number>;
  pollClosed: boolean;
  isAiGenerated?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUserEntry extends UserProfile {
  email: string;
  hasTeacherRecord: boolean;
  registration?: StudentRegistration | null;
}

export interface SpotlightLesson {
  id: string;
  courseId: string;
  title: string;
  objective: string;
}

export interface ActiveRoomSummary {
  roomCode: string;
  participantCount: number;
  inCallCount: number;
  raisedHandsCount: number;
  videoLocked: boolean;
  activeLesson: SpotlightLesson | null;
}

export type BillingTier =
  | 'free'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'course'
  | 'monthly'
  | 'quarterly'
  | 'annual';
export type PaymentMethod = 'saspay' | 'mtn_momo' | 'orange_money' | 'card';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface BillingPlan {
  id: string;
  name: string;
  tier: BillingTier;
  priceXaf: number;
  currency: string;
  description: string;
  features: string[];
  courseId: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PromoCode {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresLabel: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  studentId: string;
  studentName: string;
  planId: string;
  planName: string;
  courseId: string;
  method: PaymentMethod;
  originalAmountXaf: number;
  discountPercent: number;
  amountXaf: number;
  promoCode: string;
  phoneOrRef: string;
  status: PaymentStatus;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GamificationEntry {
  id: string;
  courseId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  xp: number;
  level: number;
  streakDays: number;
  badges: string[];
  lastActiveDate: string;
  studyMinutesTotal: number;
  weeklyGoalMinutes: number;
  weeklyMinutes: number;
  updatedAt?: unknown;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  ease: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
}

export interface FlashcardDeck {
  id: string;
  ownerId: string;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  cards: FlashcardItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LocationSource = 'gps' | 'manual';

export interface UserLocation {
  uid: string;
  displayName: string;
  role: UserRole;
  lat: number;
  lng: number;
  accuracyMeters: number;
  city: string;
  neighborhood: string;
  country: string;
  source: LocationSource;
  sharingEnabled: boolean;
  updatedAt?: unknown;
}

export type NavTab =
  | 'overview'
  | 'tutoring'
  | 'trainings'
  | 'concours'
  | 'teachers'
  | 'registration'
  | 'courses'
  | 'video'
  | 'ai'
  | 'flashcards'
  | 'homework'
  | 'progress'
  | 'escrow'
  | 'billing'
  | 'family'
  | 'queue'
  | 'calendar'
  | 'messages'
  | 'assignments'
  | 'gradebook'
  | 'attendance'
  | 'locations'
  | 'admin'
  | 'settings';
