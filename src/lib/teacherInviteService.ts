import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { truncateText } from './validation';
import type { TeacherInvite, TeacherRecord } from '../types';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateTeacherInviteCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `PROF-${suffix}`;
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function buildTeacherInviteLink(code: string): string {
  const clean = normalizeInviteCode(code);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?teacherInvite=${encodeURIComponent(clean)}`;
}

export async function createTeacherInvite(input: {
  adminUid: string;
  intendedName?: string;
  assignedSubject?: string;
  assignedCourseId?: string;
  assignedCourseTitle?: string;
}): Promise<TeacherInvite> {
  const code = generateTeacherInviteCode();
  const payload = {
    code,
    intendedName: truncateText(input.intendedName || '', 80),
    assignedSubject: truncateText(input.assignedSubject || '', 100),
    assignedCourseId: truncateText(input.assignedCourseId || '', 128),
    assignedCourseTitle: truncateText(input.assignedCourseTitle || '', 140),
    status: 'pending' as const,
    createdBy: input.adminUid,
    usedByUid: '',
    usedByName: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'teacherInvites', code), payload);
    return {
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teacherInvites/${code}`);
  }
}

export async function fetchTeacherInvites(): Promise<TeacherInvite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'teacherInvites'), limit(100)));
    return snap.docs
      .map((d) => d.data() as TeacherInvite)
      .sort((a, b) => {
        const score = (s: string) => (s === 'pending' ? 0 : s === 'used' ? 1 : 2);
        return score(a.status) - score(b.status) || a.code.localeCompare(b.code);
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teacherInvites');
  }
}

export async function revokeTeacherInvite(code: string): Promise<void> {
  const clean = normalizeInviteCode(code);
  try {
    await updateDoc(doc(db, 'teacherInvites', clean), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teacherInvites/${clean}`);
  }
}

export async function deleteTeacherInvite(code: string): Promise<void> {
  const clean = normalizeInviteCode(code);
  try {
    await deleteDoc(doc(db, 'teacherInvites', clean));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teacherInvites/${clean}`);
  }
}

export async function validateTeacherInvite(rawCode: string): Promise<{
  valid: boolean;
  invite: TeacherInvite | null;
  reason?: string;
}> {
  const clean = normalizeInviteCode(rawCode);
  if (clean.length < 6) {
    return { valid: false, invite: null, reason: 'Code d’invitation invalide (format attendu : PROF-XXXXXX).' };
  }
  try {
    const snap = await getDoc(doc(db, 'teacherInvites', clean));
    if (!snap.exists()) {
      return { valid: false, invite: null, reason: 'Ce code d’invitation est introuvable.' };
    }
    const invite = snap.data() as TeacherInvite;
    if (invite.status === 'used') {
      return { valid: false, invite, reason: 'Ce code d’invitation a déjà été utilisé.' };
    }
    if (invite.status === 'revoked') {
      return { valid: false, invite, reason: 'Ce code d’invitation a été révoqué par l’administrateur.' };
    }
    return { valid: true, invite };
  } catch {
    return { valid: false, invite: null, reason: 'Impossible de vérifier ce code d’invitation pour le moment.' };
  }
}

export async function fetchMyTeacherRecord(uid: string): Promise<TeacherRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'teachers', uid));
    if (!snap.exists()) return null;
    return snap.data() as TeacherRecord;
  } catch {
    return null;
  }
}

export async function completeTeacherOnboarding(input: {
  uid: string;
  displayName: string;
  specialty: string;
  bio: string;
  whatsapp: string;
  cniNumber?: string;
  cniPhotoUrl?: string;
  invite?: TeacherInvite | null;
  existingRecord?: TeacherRecord | null;
}): Promise<TeacherRecord> {
  const safeName = truncateText(input.displayName.trim(), 80);
  const safeSpecialty = truncateText(input.specialty.trim(), 120);
  const safeBio = truncateText(input.bio.trim(), 500);
  const safeWhatsapp = truncateText(input.whatsapp.trim(), 30);
  const safeCniNumber = truncateText((input.cniNumber || '').trim(), 60);
  const safeCniPhotoUrl =
    input.cniPhotoUrl && input.cniPhotoUrl.startsWith('https://')
      ? input.cniPhotoUrl.slice(0, 500)
      : '';

  if (safeName.length < 2) {
    throw new Error('Veuillez saisir votre nom complet (minimum 2 caractères).');
  }
  if (safeSpecialty.length < 2) {
    throw new Error('Indiquez votre spécialité ou les matières que vous enseignez.');
  }
  if (!input.invite && !input.existingRecord && safeCniNumber.length < 5) {
    throw new Error('Veuillez renseigner votre numéro de CNI (au moins 5 caractères).');
  }
  if (!input.invite && !input.existingRecord && !safeCniPhotoUrl) {
    throw new Error('Veuillez envoyer la photo de votre CNI pour vérifier automatiquement votre compte.');
  }
  const hasCniVerification = safeCniNumber.length >= 5 && safeCniPhotoUrl.startsWith('https://');

  const batch = writeBatch(db);
  const teacherRef = doc(db, 'teachers', input.uid);
  const userRef = doc(db, 'users', input.uid);

  if (input.invite && !input.existingRecord) {
    const cleanCode = normalizeInviteCode(input.invite.code);
    const inviteRef = doc(db, 'teacherInvites', cleanCode);

    batch.update(inviteRef, {
      status: 'used',
      usedByUid: input.uid,
      usedByName: safeName,
      updatedAt: serverTimestamp(),
    });

    batch.set(teacherRef, {
      uid: input.uid,
      displayName: safeName,
      grantedBy: input.invite.createdBy,
      inviteCode: cleanCode,
      specialty: safeSpecialty,
      bio: safeBio,
      whatsapp: safeWhatsapp,
      cniNumber: safeCniNumber,
      cniPhotoUrl: safeCniPhotoUrl,
      approvalStatus: 'approved',
      certificationStatus: 'none',
      certificationPaid: false,
      annualFeeXaf: 2000,
      onboardingCompleted: true,
      assignedCourseId: input.invite.assignedCourseId || '',
      assignedSubject: input.invite.assignedSubject || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(userRef, {
      displayName: safeName,
      role: 'teacher',
      ...(hasCniVerification ? { identityVerified: true } : {}),
      updatedAt: serverTimestamp(),
    });
  } else if (input.existingRecord) {
    const nextCniNum = safeCniNumber || input.existingRecord.cniNumber || '';
    const nextCniPhoto = safeCniPhotoUrl || input.existingRecord.cniPhotoUrl || '';
    const nextVerified = nextCniNum.length >= 5 && nextCniPhoto.startsWith('https://');
    batch.update(teacherRef, {
      displayName: safeName,
      specialty: safeSpecialty,
      bio: safeBio,
      whatsapp: safeWhatsapp,
      cniNumber: nextCniNum,
      cniPhotoUrl: nextCniPhoto,
      ...(nextVerified ? { approvalStatus: 'approved' } : {}),
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });

    batch.update(userRef, {
      displayName: safeName,
      ...(nextVerified ? { identityVerified: true } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    // Self-verified open teacher onboarding with CNI number + CNI photo (no admin waiting)
    batch.set(teacherRef, {
      uid: input.uid,
      displayName: safeName,
      grantedBy: input.uid,
      inviteCode: '',
      specialty: safeSpecialty,
      bio: safeBio,
      whatsapp: safeWhatsapp,
      cniNumber: safeCniNumber,
      cniPhotoUrl: safeCniPhotoUrl,
      approvalStatus: hasCniVerification ? 'approved' : 'pending',
      certificationStatus: hasCniVerification ? 'active' : 'pending',
      certificationPaid: false,
      annualFeeXaf: 2000,
      onboardingCompleted: true,
      assignedCourseId: '',
      assignedSubject: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(userRef, {
      displayName: safeName,
      role: 'teacher',
      identityVerified: hasCniVerification,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      uid: input.uid,
      displayName: safeName,
      grantedBy: input.existingRecord?.grantedBy || input.invite?.createdBy || input.uid,
      inviteCode: input.existingRecord?.inviteCode || input.invite?.code || '',
      specialty: safeSpecialty,
      bio: safeBio,
      whatsapp: safeWhatsapp,
      cniNumber: safeCniNumber || input.existingRecord?.cniNumber || '',
      cniPhotoUrl: safeCniPhotoUrl || input.existingRecord?.cniPhotoUrl || '',
      approvalStatus: input.invite || hasCniVerification ? 'approved' : input.existingRecord?.approvalStatus || 'pending',
      certificationStatus:
        input.existingRecord?.certificationStatus || (hasCniVerification ? 'active' : 'none'),
      certificationPaid: Boolean(input.existingRecord?.certificationPaid),
      annualFeeXaf: 2000,
      onboardingCompleted: true,
      assignedCourseId: input.existingRecord?.assignedCourseId || input.invite?.assignedCourseId || '',
      assignedSubject: input.existingRecord?.assignedSubject || input.invite?.assignedSubject || '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teachers/${input.uid}`);
  }
}

export async function assignCourseToTeacher(
  courseId: string,
  teacherId: string,
  teacherName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      teacherId,
      teacherName: truncateText(teacherName, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `courses/${courseId}`);
  }
}
