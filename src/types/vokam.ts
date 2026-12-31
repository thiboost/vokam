import type { EducationSystem, EquipmentType, LearningPillar, TrainingLevel } from '../lib/vokamConfig';

export type VokamRole = 'teacher' | 'student' | 'parent';
export type EscrowStatus = 'pending' | 'held' | 'released' | 'refunded' | 'disputed';
export type VerificationStatus = 'unsubmitted' | 'pending' | 'approved' | 'rejected';
export type QueueItemStatus = 'pending' | 'in_progress' | 'sent' | 'to_handle';
export type QueueKind =
  | 'session_report'
  | 'homework'
  | 'reminder'
  | 'exam_result'
  | 'quiz_result'
  | 'absence'
  | 'announcement'
  | 'verification_result';

export interface TutorProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  pillars: LearningPillar[];
  subjects: string[];
  classesOrLevels: string[];
  systems: EducationSystem[];
  languages: ('fr' | 'en')[];
  hourlyRateXaf: number;
  city: string;
  neighborhood: string;
  equipment: EquipmentType[];
  groupAllowed: boolean;
  bio: string;
  whatsapp: string;
  avgRating: number;
  reviewCount: number;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  isSuspended?: boolean;
  suspendReason?: string;
  isPioneer?: boolean;
  updatedAt?: unknown;
}

export interface VerificationDoc {
  uid: string;
  displayName: string;
  idCardUrl: string;
  diplomaUrl: string;
  selfieUrl: string;
  note: string;
  status: VerificationStatus;
  rejectionReason: string;
  reviewedBy: string;
  updatedAt?: unknown;
}

export interface StudyGroup {
  id: string;
  teacherId: string;
  teacherName: string;
  isPeerLed?: boolean;
  creatorId?: string;
  creatorName?: string;
  objective?: string;
  title: string;
  subject: string;
  classLevel: string;
  system: EducationSystem;
  maxStudents: number;
  enrolledStudentIds: string[];
  enrolledStudentNames: string[];
  waitlistStudentIds: string[];
  pricePerStudentXaf: number;
  scheduleLabel: string; // e.g. "Lun & Mer 17h00"
  parentWhatsappMap: Record<string, string>; // studentId -> phone (kept empty on peer groups)
  roomCode: string;
  isOpen: boolean;
  createdAt?: unknown;
}

export interface BookingRequest {
  id: string;
  teacherId: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  parentWhatsapp: string;
  parentLang: 'fr' | 'en';
  pillar: LearningPillar;
  subject: string;
  classLevel: string;
  system: EducationSystem;
  dateTimeIso: string;
  durationMinutes: number;
  hourlyRateXaf: number;
  status: 'pending' | 'accepted' | 'declined' | 'absent' | 'completed';
  roomCode: string;
  notes: string;
  createdAt?: unknown;
}

export interface SessionDisconnectEvent {
  at: number;
  reason: string;
  durationSec?: number;
}

export interface SessionStudentLog {
  studentId: string;
  studentName: string;
  joinedAt: number;
  minutesTaught: number;
  parentWhatsapp: string;
  parentRelation: string; // "maman", "papa", "parent"
  parentLang: 'fr' | 'en';
}

export interface QuizQuestionSimple {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface VokamSessionRecord {
  id: string;
  roomCode: string;
  teacherId: string;
  teacherName: string;
  teacherPhone: string;
  pillar: LearningPillar;
  subject: string;
  classLevel: string;
  system: EducationSystem;
  hourlyRateXaf: number;
  startedAt: number;
  endedAt: number;
  realMinutes: number;
  amountProratedXaf: number;
  amountBlockedXaf: number;
  amountToRefundXaf: number;
  callContinuityUsed: boolean;
  callConfirmedCount: number;
  disconnectLogs: SessionDisconnectEvent[];
  students: SessionStudentLog[];
  topicCovered: string;
  homeworkText: string;
  homeworkDueDate: string;
  quiz: QuizQuestionSimple[];
  aiSummarySheet: string;
  aiAudioScript: string;
  aiLang: 'fr' | 'en';
  boardSnapshotCount: number;
  parentTrackingToken: string;
  status: 'active' | 'paused' | 'ended' | 'absent';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentTrackingLink {
  token: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  isActive: boolean;
  lastSessionId: string;
  subject: string;
  summarySheet: string;
  audioScript: string;
  lang: 'fr' | 'en';
  realMinutes: number;
  amountBlockedXaf: number;
  amountReleasedXaf: number;
  amountRefundXaf: number;
  homeworkText: string;
  homeworkDueDate: string;
  quiz: QuizQuestionSimple[];
  boardSnapshotCount: number;
  sessionsCount: number;
  avgGradeOutOf20: number;
  updatedAt?: unknown;
}

export interface WhatsAppQueueRecipient {
  id: string;
  studentId: string;
  studentName: string;
  parentLabel: string; // e.g. "la maman de Paul" / "Paul's mother"
  phone: string;
  parentLang: 'fr' | 'en';
  message: string;
  status: QueueItemStatus;
  sentAt?: number | null;
  skipReason?: string;
}

export interface WhatsAppQueue {
  id: string;
  kind: QueueKind;
  title: string;
  teacherId: string;
  teacherName: string;
  sessionId?: string;
  recipients: WhatsAppQueueRecipient[];
  status: 'active' | 'completed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface EscrowPayment {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  parentWhatsapp: string;
  label: string;
  method: 'saspay' | 'mtn_momo' | 'orange_money' | 'card';
  phoneOrRef: string;
  amountBlockedXaf: number;
  amountReleasedXaf: number;
  amountRefundXaf: number;
  realMinutes: number;
  plannedMinutes: number;
  status: EscrowStatus;
  parentConfirmed: boolean;
  disputeReason: string;
  adminResolutionNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PracticalModule {
  id: string;
  titleFr: string;
  titleEn: string;
  durationMin: number;
  objective: string;
  content: string;
}

export interface PracticalTraining {
  id: string;
  categoryId: string;
  customCategory?: string;
  title: string;
  description: string;
  level: TrainingLevel;
  ageRange: string;
  language: 'fr' | 'en' | 'bilingual';
  priceSessionXaf: number;
  priceFullXaf: number;
  equipment: EquipmentType;
  finalGoal: string;
  teacherId: string;
  teacherName: string;
  modules: PracticalModule[];
  enrolledCount: number;
  isFeatured: boolean;
  isHidden: boolean;
  createdAt?: unknown;
}

export interface WorkshopEvent {
  id: string;
  title: string;
  categoryId: string;
  description: string;
  dateIso: string;
  maxSeats: number;
  registeredIds: string[];
  priceXaf: number;
  teacherId: string;
  teacherName: string;
  roomCode: string;
  isHidden: boolean;
  createdAt?: unknown;
}

export interface StudentProject {
  id: string;
  studentId: string;
  studentName: string;
  trainingId: string;
  trainingTitle: string;
  kind: 'code' | 'video' | 'image' | 'music' | 'text';
  title: string;
  description: string;
  linkOrContent: string;
  teacherComment: string;
  gradeOutOf20: number | null;
  createdAt?: unknown;
}

export interface VokamCertificate {
  code: string;
  studentId: string;
  studentName: string;
  trainingId: string;
  trainingTitle: string;
  teacherName: string;
  issuedDateIso: string;
  scoreOutOf20: number | null;
  status: 'valid' | 'revoked';
  revokeReason?: string;
  createdAt?: unknown;
}

export interface ConcoursRecord {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  countryFr: string;
  countryEn: string;
  examDateIso: string;
  subjectsFr: string[];
  subjectsEn: string[];
  weeklyPlan: string[];
  pastPapers: Array<{ title: string; year: string; url: string; hasCorrection: boolean }>;
  isFeatured: boolean;
  isHidden: boolean;
  updatedAt?: unknown;
}

export interface MockExamAttempt {
  id: string;
  concoursId: string;
  userId: string;
  alias: string; // Anonymous leaderboard alias
  subject: string;
  score: number;
  total: number;
  durationSec: number;
  createdAtMs: number;
}

export interface VokamHomework {
  id: string;
  teacherId: string;
  teacherName: string;
  targetType: 'student' | 'group' | 'all';
  targetId: string;
  targetLabel: string;
  title: string;
  subject: string;
  instructions: string;
  dueDateIso: string;
  maxScore: number;
  attachmentUrl: string;
  modelCorrection: string;
  createdAt?: unknown;
}

export interface VokamHomeworkSubmission {
  id: string;
  homeworkId: string;
  studentId: string;
  studentName: string;
  parentWhatsapp: string;
  answerText: string;
  photoDataUrl: string; // compressed preview
  voiceNoteLabel: string;
  annotatedNote: string;
  aiPreGradeText: string;
  aiPreGradeScore: number | null;
  gradeOutOf20: number | null;
  teacherComment: string;
  status: 'pending' | 'submitted' | 'graded';
  submittedAtMs: number;
}

export interface VokamFinalExam {
  id: string;
  trainingId: string;
  trainingTitle: string;
  teacherId: string;
  teacherName: string;
  title: string;
  durationMinutes: number;
  passScoreOutOf20: number;
  mcq: QuizQuestionSimple[];
  openPrompt: string;
  practicalPrompt: string;
  createdAt?: unknown;
}

export interface VokamFinalExamAttempt {
  id: string;
  examId: string;
  trainingId: string;
  trainingTitle: string;
  studentId: string;
  studentName: string;
  parentWhatsapp: string;
  mcqAnswers: number[];
  openAnswer: string;
  practicalAnswer: string;
  mcqScore: number;
  finalScoreOutOf20: number | null;
  status: 'in_progress' | 'submitted' | 'passed' | 'remedial' | 'invalidated';
  certificateCode?: string;
  updatedAtMs: number;
}

export interface ChildProfile {
  id: string;
  parentUid: string;
  firstName: string;
  classLevel: string;
  system: EducationSystem;
  pinHash: string;
  parentWhatsapp: string;
  preferredLang: 'fr' | 'en';
  createdAtMs: number;
}

export interface VokamReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'teacher' | 'student' | 'session' | 'review' | 'training';
  targetId: string;
  reason: string;
  status: 'open' | 'warned' | 'suspended' | 'hidden' | 'resolved';
  adminNote: string;
  createdAtMs: number;
}

export interface VokamAnnouncement {
  id: string;
  audience: 'all' | 'teachers' | 'students' | 'parents';
  titleFr: string;
  titleEn: string;
  bodyFr: string;
  bodyEn: string;
  expiresDateIso: string;
  isActive: boolean;
  createdAtMs: number;
}

export interface VokamPlatformSettings {
  appName: string;
  contactWhatsapp: string;
  commissionPercent: number;
  aiEnabled: boolean;
  callGatewayUrl: string; // Empty field reserved for future paid automatic callback service
  maintenanceMode: boolean;
  maintenanceMessageFr: string;
  maintenanceMessageEn: string;
  updatedAtMs: number;
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
  createdAtMs: number;
}

export interface TutorReview {
  id: string;
  teacherId: string;
  authorId: string;
  authorName: string;
  stars: number; // 1..5
  comment: string;
  isHidden?: boolean;
  createdAtMs: number;
}

export interface UserFollow {
  id: string;
  followerUid: string;
  followerName: string;
  targetUid: string;
  targetName: string;
  targetRole: 'teacher' | 'student';
  createdAtMs: number;
}

export interface UserLike {
  id: string;
  likerUid: string;
  targetUid: string;
  targetRole: 'teacher' | 'student';
  createdAtMs: number;
}

export interface SocialProfileSummary {
  uid: string;
  displayName: string;
  role: 'teacher' | 'student';
  photoUrl?: string;
  bio?: string;
  identityVerified?: boolean;
  publicCourseIds?: string[];
}

