import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { DEFAULT_CONCOURS_LIST } from './vokamConfig';
import type {
  AdminAuditLog,
  BookingRequest,
  ChildProfile,
  ConcoursRecord,
  EscrowPayment,
  MockExamAttempt,
  ParentTrackingLink,
  PracticalTraining,
  StudentProject,
  StudyGroup,
  TutorProfile,
  TutorReview,
  VerificationDoc,
  VokamAnnouncement,
  VokamFinalExam,
  VokamFinalExamAttempt,
  VokamHomework,
  VokamHomeworkSubmission,
  VokamPlatformSettings,
  VokamReport,
  VokamSessionRecord,
  WorkshopEvent,
} from '../types/vokam';

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// -------- Tutor Profiles & Verification Docs --------
export async function fetchTutorProfiles(): Promise<TutorProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'tutorProfiles'), limit(100)));
    return snap.docs.map((d) => d.data() as TutorProfile);
  } catch {
    return [];
  }
}

export async function upsertTutorProfile(profile: TutorProfile): Promise<void> {
  await setDoc(
    doc(db, 'tutorProfiles', profile.uid),
    { ...profile, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function submitVerificationDoc(docData: Omit<VerificationDoc, 'status' | 'rejectionReason' | 'reviewedBy'>): Promise<void> {
  const hasIdPhoto = typeof docData.idCardUrl === 'string' && docData.idCardUrl.startsWith('https://');
  await setDoc(doc(db, 'verificationDocs', docData.uid), {
    ...docData,
    status: hasIdPhoto ? 'approved' : 'pending',
    rejectionReason: '',
    reviewedBy: hasIdPhoto ? 'auto-cni' : '',
    updatedAt: serverTimestamp(),
  });
  if (hasIdPhoto) {
    await updateDoc(doc(db, 'users', docData.uid), {
      identityVerified: true,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function fetchAllVerificationDocs(): Promise<VerificationDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'verificationDocs'), limit(100)));
    return snap.docs.map((d) => d.data() as VerificationDoc);
  } catch {
    return [];
  }
}

export async function reviewVerificationDoc(
  uid: string,
  status: 'approved' | 'rejected',
  rejectionReason: string,
  adminUid: string
): Promise<void> {
  await updateDoc(doc(db, 'verificationDocs', uid), {
    status,
    rejectionReason,
    reviewedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  await setDoc(
    doc(db, 'tutorProfiles', uid),
    {
      uid,
      isVerified: status === 'approved',
      verificationStatus: status,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function submitTutorReview(review: Omit<TutorReview, 'id' | 'createdAtMs'>): Promise<void> {
  const id = genId('rev');
  await setDoc(doc(db, 'tutorReviews', id), {
    ...review,
    id,
    createdAtMs: Date.now(),
  });
  try {
    const snap = await getDocs(query(collection(db, 'tutorReviews'), where('teacherId', '==', review.teacherId), limit(100)));
    const list = snap.docs.map((d) => d.data() as TutorReview).filter((r) => !r.isHidden);
    if (list.length > 0) {
      const avg = Math.round((list.reduce((s, r) => s + r.stars, 0) / list.length) * 10) / 10;
      await updateDoc(doc(db, 'tutorProfiles', review.teacherId), {
        avgRating: avg,
        reviewCount: list.length,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // non-blocking rating rollup
  }
}

export async function fetchTutorReviews(teacherId?: string): Promise<TutorReview[]> {
  try {
    const q = teacherId
      ? query(collection(db, 'tutorReviews'), where('teacherId', '==', teacherId), limit(50))
      : query(collection(db, 'tutorReviews'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TutorReview);
  } catch {
    return [];
  }
}

// -------- Sessions & Parent Tracking Links --------
export async function saveVokamSession(session: VokamSessionRecord): Promise<void> {
  await setDoc(
    doc(db, 'vokamSessions', session.id),
    {
      ...session,
      studentIds: session.students.map((s) => s.studentId),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function fetchVokamSessions(userId: string, isAdmin: boolean): Promise<VokamSessionRecord[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'vokamSessions'), limit(100)));
      return snap.docs.map((d) => d.data() as VokamSessionRecord).sort((a, b) => b.startedAt - a.startedAt);
    }
    const [tSnap, sSnap] = await Promise.all([
      getDocs(query(collection(db, 'vokamSessions'), where('teacherId', '==', userId), limit(50))),
      getDocs(query(collection(db, 'vokamSessions'), where('studentIds', 'array-contains', userId), limit(50))),
    ]);
    const map = new Map<string, VokamSessionRecord>();
    tSnap.docs.forEach((d) => map.set(d.id, d.data() as VokamSessionRecord));
    sSnap.docs.forEach((d) => map.set(d.id, d.data() as VokamSessionRecord));
    return Array.from(map.values()).sort((a, b) => b.startedAt - a.startedAt);
  } catch {
    return [];
  }
}

export async function fetchStudentAudioRecaps(userId: string): Promise<VokamSessionRecord[]> {
  if (!userId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'vokamSessions'),
        where('studentIds', 'array-contains', userId),
        limit(15)
      )
    );
    return snap.docs
      .map((d) => d.data() as VokamSessionRecord)
      .filter((s) => Boolean((s.aiAudioScript && s.aiAudioScript.trim()) || (s.aiSummarySheet && s.aiSummarySheet.trim())))
      .sort((a, b) => (b.endedAt || b.startedAt || 0) - (a.endedAt || a.startedAt || 0));
  } catch {
    return [];
  }
}

export async function saveParentTrackingLink(link: ParentTrackingLink): Promise<void> {
  await setDoc(
    doc(db, 'parentLinks', link.token),
    { ...link, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function fetchParentTrackingLink(token: string): Promise<ParentTrackingLink | null> {
  const clean = token.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'parentLinks', clean));
    return snap.exists() ? (snap.data() as ParentTrackingLink) : null;
  } catch {
    return null;
  }
}

export async function toggleParentTrackingLinkActive(token: string, isActive: boolean): Promise<void> {
  await updateDoc(doc(db, 'parentLinks', token), { isActive, updatedAt: serverTimestamp() });
}

// -------- Study Groups & Bookings --------
export async function fetchStudyGroups(): Promise<StudyGroup[]> {
  try {
    const snap = await getDocs(query(collection(db, 'studyGroups'), limit(60)));
    return snap.docs.map((d) => d.data() as StudyGroup);
  } catch {
    return [];
  }
}

export async function createStudyGroup(group: Omit<StudyGroup, 'id' | 'createdAt'>): Promise<StudyGroup> {
  const id = genId('grp');
  const full: StudyGroup = { ...group, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'studyGroups', id), full);
  return full;
}

export async function joinStudyGroup(
  group: StudyGroup,
  studentId: string,
  studentName: string,
  parentWhatsapp: string
): Promise<'enrolled' | 'waitlist' | 'already'> {
  const ref = doc(db, 'studyGroups', group.id);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Groupe introuvable.');
    const fresh = snap.data() as StudyGroup;
    const enrolledIds = Array.isArray(fresh.enrolledStudentIds) ? fresh.enrolledStudentIds : [];
    const enrolledNames = Array.isArray(fresh.enrolledStudentNames) ? fresh.enrolledStudentNames : [];
    const waitlistIds = Array.isArray(fresh.waitlistStudentIds) ? fresh.waitlistStudentIds : [];
    const maxSeats = typeof fresh.maxStudents === 'number' ? fresh.maxStudents : group.maxStudents;

    if (enrolledIds.includes(studentId)) return 'already';
    if (enrolledIds.length < maxSeats) {
      const updatePayload: Partial<StudyGroup> = {
        enrolledStudentIds: [...enrolledIds, studentId],
        enrolledStudentNames: [...enrolledNames, studentName],
      };
      if (!fresh.isPeerLed) {
        updatePayload.parentWhatsappMap = {
          ...(fresh.parentWhatsappMap || {}),
          [studentId]: parentWhatsapp,
        };
      }
      tx.update(ref, updatePayload);
      return 'enrolled';
    }
    if (!waitlistIds.includes(studentId)) {
      tx.update(ref, {
        waitlistStudentIds: [...waitlistIds, studentId],
      });
    }
    return 'waitlist';
  });
}

export async function leaveStudyGroup(groupId: string, studentId: string): Promise<void> {
  const ref = doc(db, 'studyGroups', groupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const fresh = snap.data() as StudyGroup;
    const ids = Array.isArray(fresh.enrolledStudentIds) ? fresh.enrolledStudentIds : [];
    const names = Array.isArray(fresh.enrolledStudentNames) ? fresh.enrolledStudentNames : [];
    const waitlist = Array.isArray(fresh.waitlistStudentIds) ? fresh.waitlistStudentIds : [];
    const idx = ids.indexOf(studentId);
    if (idx >= 0) {
      tx.update(ref, {
        enrolledStudentIds: ids.filter((_, i) => i !== idx),
        enrolledStudentNames: names.filter((_, i) => i !== idx),
      });
      return;
    }
    if (waitlist.includes(studentId)) {
      tx.update(ref, {
        waitlistStudentIds: waitlist.filter((id) => id !== studentId),
      });
    }
  });
}

export async function deleteStudyGroup(groupId: string): Promise<void> {
  await deleteDoc(doc(db, 'studyGroups', groupId));
}

export async function createBookingRequest(input: Omit<BookingRequest, 'id' | 'createdAt'>): Promise<BookingRequest> {
  const id = genId('bkg');
  const full: BookingRequest = { ...input, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'bookings', id), full);
  return full;
}

export async function fetchBookings(userId: string, isAdmin: boolean): Promise<BookingRequest[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'bookings'), limit(100)));
      return snap.docs.map((d) => d.data() as BookingRequest);
    }
    const [sSnap, tSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('studentId', '==', userId), limit(50))),
      getDocs(query(collection(db, 'bookings'), where('teacherId', '==', userId), limit(50))),
    ]);
    const map = new Map<string, BookingRequest>();
    sSnap.docs.forEach((d) => map.set(d.id, d.data() as BookingRequest));
    tSnap.docs.forEach((d) => map.set(d.id, d.data() as BookingRequest));
    return Array.from(map.values());
  } catch {
    return [];
  }
}

export async function updateBookingStatus(id: string, status: BookingRequest['status']): Promise<void> {
  await updateDoc(doc(db, 'bookings', id), { status });
}

// -------- Escrow Payments (Argent bloqué) --------
export async function createEscrowPayment(input: Omit<EscrowPayment, 'id' | 'createdAt' | 'updatedAt'>): Promise<EscrowPayment> {
  const id = genId('esc');
  const full: EscrowPayment = {
    ...input,
    id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'escrowPayments', id), full);
  return full;
}

export async function fetchEscrowPayments(userId: string, isAdmin: boolean): Promise<EscrowPayment[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'escrowPayments'), limit(100)));
      return snap.docs.map((d) => d.data() as EscrowPayment);
    }
    const [sSnap, tSnap] = await Promise.all([
      getDocs(query(collection(db, 'escrowPayments'), where('studentId', '==', userId), limit(50))),
      getDocs(query(collection(db, 'escrowPayments'), where('teacherId', '==', userId), limit(50))),
    ]);
    const map = new Map<string, EscrowPayment>();
    sSnap.docs.forEach((d) => map.set(d.id, d.data() as EscrowPayment));
    tSnap.docs.forEach((d) => map.set(d.id, d.data() as EscrowPayment));
    return Array.from(map.values());
  } catch {
    return [];
  }
}

export async function updateEscrowPayment(id: string, patch: Partial<EscrowPayment>): Promise<void> {
  await updateDoc(doc(db, 'escrowPayments', id), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

// -------- Practical Trainings, Workshops, Projects --------
export async function fetchPracticalTrainings(): Promise<PracticalTraining[]> {
  try {
    const snap = await getDocs(query(collection(db, 'practicalTrainings'), limit(100)));
    return snap.docs.map((d) => d.data() as PracticalTraining);
  } catch {
    return [];
  }
}

export async function savePracticalTraining(t: Omit<PracticalTraining, 'id' | 'createdAt'>, existingId?: string): Promise<PracticalTraining> {
  const id = existingId || genId('trn');
  const full: PracticalTraining = { ...t, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'practicalTrainings', id), full, { merge: true });
  return full;
}

export async function fetchWorkshops(): Promise<WorkshopEvent[]> {
  try {
    const snap = await getDocs(query(collection(db, 'workshops'), limit(60)));
    return snap.docs.map((d) => d.data() as WorkshopEvent);
  } catch {
    return [];
  }
}

export async function createWorkshop(w: Omit<WorkshopEvent, 'id' | 'createdAt'>): Promise<WorkshopEvent> {
  const id = genId('wsp');
  const full: WorkshopEvent = { ...w, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'workshops', id), full);
  return full;
}

export async function toggleWorkshopSignup(w: WorkshopEvent, userId: string): Promise<boolean> {
  const already = w.registeredIds.includes(userId);
  if (!already && w.registeredIds.length >= w.maxSeats) return false;
  const next = already ? w.registeredIds.filter((i) => i !== userId) : [...w.registeredIds, userId];
  await updateDoc(doc(db, 'workshops', w.id), { registeredIds: next });
  return true;
}

export async function fetchStudentProjects(): Promise<StudentProject[]> {
  try {
    const snap = await getDocs(query(collection(db, 'studentProjects'), limit(80)));
    return snap.docs.map((d) => d.data() as StudentProject);
  } catch {
    return [];
  }
}

export async function createStudentProject(p: Omit<StudentProject, 'id' | 'createdAt'>): Promise<StudentProject> {
  const id = genId('prj');
  const full: StudentProject = { ...p, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'studentProjects', id), full);
  return full;
}

export async function gradeStudentProject(id: string, gradeOutOf20: number, teacherComment: string): Promise<void> {
  await updateDoc(doc(db, 'studentProjects', id), { gradeOutOf20, teacherComment });
}

// -------- Concours & Mock Exams --------
export async function fetchConcoursItems(): Promise<ConcoursRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'concoursItems'), limit(60)));
    if (snap.empty) {
      return DEFAULT_CONCOURS_LIST.map((c) => ({
        id: c.id,
        code: c.code,
        nameFr: c.nameFr,
        nameEn: c.nameEn,
        countryFr: c.countryFr,
        countryEn: c.countryEn,
        examDateIso: c.defaultDateIso,
        subjectsFr: c.subjectsFr,
        subjectsEn: c.subjectsEn,
        weeklyPlan: [
          'Semaine 1 : Bases et méthodologie / Week 1: Fundamentals',
          'Semaine 2 : Exercices types & annales / Week 2: Past paper drills',
          'Semaine 3 : Examen blanc chronométré / Week 3: Timed mock exam',
          'Semaine 4 : Corrections & révisions ciblées / Week 4: Review & coaching',
        ],
        pastPapers: [],
        isFeatured: ['enam', 'polytech-yde', 'fmsb', 'ens-yaounde'].includes(c.id),
        isHidden: false,
      }));
    }
    return snap.docs.map((d) => d.data() as ConcoursRecord);
  } catch {
    return DEFAULT_CONCOURS_LIST.map((c) => ({
      id: c.id,
      code: c.code,
      nameFr: c.nameFr,
      nameEn: c.nameEn,
      countryFr: c.countryFr,
      countryEn: c.countryEn,
      examDateIso: c.defaultDateIso,
      subjectsFr: c.subjectsFr,
      subjectsEn: c.subjectsEn,
      weeklyPlan: [],
      pastPapers: [],
      isFeatured: false,
      isHidden: false,
    }));
  }
}

export async function saveConcoursItem(item: ConcoursRecord): Promise<void> {
  await setDoc(doc(db, 'concoursItems', item.id), { ...item, updatedAt: serverTimestamp() }, { merge: true });
}

export async function deleteConcoursItem(id: string): Promise<void> {
  await deleteDoc(doc(db, 'concoursItems', id));
}

export async function recordMockAttempt(a: Omit<MockExamAttempt, 'id' | 'createdAtMs'>): Promise<MockExamAttempt> {
  const id = genId('mock');
  const full: MockExamAttempt = { ...a, id, createdAtMs: Date.now() };
  await setDoc(doc(db, 'mockAttempts', id), full);
  return full;
}

export async function fetchMockAttempts(concoursId?: string): Promise<MockExamAttempt[]> {
  try {
    const q = concoursId
      ? query(collection(db, 'mockAttempts'), where('concoursId', '==', concoursId), limit(60))
      : query(collection(db, 'mockAttempts'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MockExamAttempt)
      .sort((a, b) => b.score / Math.max(1, b.total) - a.score / Math.max(1, a.total));
  } catch {
    return [];
  }
}

// -------- Homework & Final Exams --------
export async function fetchHomeworkItems(): Promise<VokamHomework[]> {
  try {
    const snap = await getDocs(query(collection(db, 'homeworkItems'), limit(80)));
    return snap.docs.map((d) => d.data() as VokamHomework);
  } catch {
    return [];
  }
}

export async function createHomeworkItem(hw: Omit<VokamHomework, 'id' | 'createdAt'>): Promise<VokamHomework> {
  const id = genId('hw');
  const full: VokamHomework = { ...hw, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'homeworkItems', id), full);
  return full;
}

export async function fetchHomeworkSubmissions(userId: string, canSeeAll: boolean): Promise<VokamHomeworkSubmission[]> {
  try {
    const q = canSeeAll
      ? query(collection(db, 'homeworkSubmissions'), limit(100))
      : query(collection(db, 'homeworkSubmissions'), where('studentId', '==', userId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VokamHomeworkSubmission);
  } catch {
    return [];
  }
}

export async function submitHomework(sub: Omit<VokamHomeworkSubmission, 'id' | 'submittedAtMs'>): Promise<VokamHomeworkSubmission> {
  const id = `hws_${sub.homeworkId}_${sub.studentId}`;
  const full: VokamHomeworkSubmission = { ...sub, id, submittedAtMs: Date.now() };
  await setDoc(doc(db, 'homeworkSubmissions', id), full, { merge: true });
  return full;
}

export async function gradeHomeworkSubmission(
  id: string,
  patch: Partial<Pick<VokamHomeworkSubmission, 'gradeOutOf20' | 'teacherComment' | 'annotatedNote' | 'aiPreGradeText' | 'aiPreGradeScore' | 'status'>>
): Promise<void> {
  await updateDoc(doc(db, 'homeworkSubmissions', id), patch);
}

export async function fetchFinalExams(): Promise<VokamFinalExam[]> {
  try {
    const snap = await getDocs(query(collection(db, 'finalExams'), limit(50)));
    return snap.docs.map((d) => d.data() as VokamFinalExam);
  } catch {
    return [];
  }
}

export async function createFinalExam(ex: Omit<VokamFinalExam, 'id' | 'createdAt'>): Promise<VokamFinalExam> {
  const id = genId('exm');
  const full: VokamFinalExam = { ...ex, id, createdAt: serverTimestamp() };
  await setDoc(doc(db, 'finalExams', id), full);
  return full;
}

export async function saveFinalExamAttempt(att: VokamFinalExamAttempt): Promise<void> {
  await setDoc(doc(db, 'finalExamAttempts', att.id), { ...att, updatedAtMs: Date.now() }, { merge: true });
}

export async function fetchFinalExamAttempts(userId: string, canSeeAll: boolean): Promise<VokamFinalExamAttempt[]> {
  try {
    const q = canSeeAll
      ? query(collection(db, 'finalExamAttempts'), limit(100))
      : query(collection(db, 'finalExamAttempts'), where('studentId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VokamFinalExamAttempt);
  } catch {
    return [];
  }
}

// -------- Family Child Profiles --------
export async function fetchChildProfiles(parentUid: string): Promise<ChildProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'childProfiles'), where('parentUid', '==', parentUid), limit(20))
    );
    return snap.docs.map((d) => d.data() as ChildProfile);
  } catch {
    return [];
  }
}

export async function fetchAllChildProfilesForAdmin(): Promise<ChildProfile[]> {
  const snap = await getDocs(query(collection(db, 'childProfiles'), limit(100)));
  return snap.docs
    .map((d) => d.data() as ChildProfile)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function saveChildProfile(child: ChildProfile): Promise<void> {
  await setDoc(doc(db, 'childProfiles', child.id), child, { merge: true });
}

export async function deleteChildProfile(id: string): Promise<void> {
  await deleteDoc(doc(db, 'childProfiles', id));
}

// -------- Reports, Announcements, Platform Settings, Admins, Audit Logs --------
export async function createVokamReport(input: Omit<VokamReport, 'id' | 'status' | 'adminNote' | 'createdAtMs'>): Promise<void> {
  const id = genId('rep');
  await setDoc(doc(db, 'vokamReports', id), {
    ...input,
    id,
    status: 'open',
    adminNote: '',
    createdAtMs: Date.now(),
  });
}

export async function fetchVokamReports(): Promise<VokamReport[]> {
  try {
    const snap = await getDocs(query(collection(db, 'vokamReports'), limit(100)));
    return snap.docs.map((d) => d.data() as VokamReport).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function updateVokamReport(id: string, status: VokamReport['status'], adminNote: string): Promise<void> {
  await updateDoc(doc(db, 'vokamReports', id), { status, adminNote });
}

export async function fetchAnnouncements(): Promise<VokamAnnouncement[]> {
  try {
    const snap = await getDocs(query(collection(db, 'vokamAnnouncements'), limit(40)));
    return snap.docs.map((d) => d.data() as VokamAnnouncement).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function saveAnnouncement(ann: VokamAnnouncement): Promise<void> {
  await setDoc(doc(db, 'vokamAnnouncements', ann.id), ann, { merge: true });
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await deleteDoc(doc(db, 'vokamAnnouncements', id));
}

export const DEFAULT_PLATFORM_SETTINGS: VokamPlatformSettings = {
  appName: 'Vokam',
  contactWhatsapp: '+237 690 37 64 52',
  commissionPercent: 10,
  aiEnabled: true,
  callGatewayUrl: '', // Vide pour plus tard : rappel automatique (service payant)
  maintenanceMode: false,
  maintenanceMessageFr: 'Vokam est momentanément en maintenance. Revenez dans quelques minutes.',
  maintenanceMessageEn: 'Vokam is temporarily under maintenance. Please check back in a few minutes.',
  updatedAtMs: 0,
};

export async function fetchPlatformSettings(): Promise<VokamPlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'global'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    return { ...DEFAULT_PLATFORM_SETTINGS, ...(snap.data() as Partial<VokamPlatformSettings>) };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(settings: VokamPlatformSettings): Promise<void> {
  await setDoc(doc(db, 'platformSettings', 'global'), { ...settings, updatedAtMs: Date.now() }, { merge: true });
}

export async function logAdminAction(
  actorUid: string,
  actorName: string,
  action: string,
  target: string,
  details: string
): Promise<void> {
  const id = genId('log');
  try {
    await setDoc(doc(db, 'adminLogs', id), {
      id,
      actorUid,
      actorName,
      action,
      target,
      details,
      createdAtMs: Date.now(),
    });
  } catch {
    // non-blocking audit log
  }
}

export async function fetchAdminLogs(): Promise<AdminAuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminLogs'), limit(100)));
    return snap.docs.map((d) => d.data() as AdminAuditLog).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function fetchDelegatedAdmins(): Promise<Array<{ uid: string; email: string; displayName: string; promotedBy: string }>> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => d.data() as { uid: string; email: string; displayName: string; promotedBy: string });
  } catch {
    return [];
  }
}

export async function promoteUserToAdmin(uid: string, email: string, displayName: string, promotedByUid: string): Promise<void> {
  await setDoc(doc(db, 'admins', uid), {
    uid,
    email,
    displayName,
    promotedBy: promotedByUid,
    updatedAt: serverTimestamp(),
  });
}

export async function removeUserFromAdmin(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'admins', uid));
}
