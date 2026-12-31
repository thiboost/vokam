import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { FIELD_LIMITS, sanitizeStringList, truncateText } from './validation';
import type { Course, EmploymentStatus, MaritalStatus, StudentRegistration } from '../types';

export const TEACHING_DOMAINS = [
  'Intelligence Artificielle',
  'Programmation',
  'Montage vidéo & Motion Design',
  'Cybersécurité',
  'Pentesting',
  'Réseaux & Systèmes',
  'Cloud & DevSecOps',
  'Analyse SOC & Malware',
  'OSINT & Investigation',
] as const;

export const MARITAL_STATUS_OPTIONS: { value: MaritalStatus; label: string }[] = [
  { value: 'celibataire', label: 'Célibataire' },
  { value: 'marie', label: 'Marié(e)' },
  { value: 'divorce', label: 'Divorcé(e)' },
  { value: 'veuf', label: 'Veuf / Veuve' },
  { value: 'autre', label: 'Autre / Préfère ne pas préciser' },
];

export const EMPLOYMENT_STATUS_OPTIONS: { value: EmploymentStatus; label: string }[] = [
  { value: 'etudiant', label: 'Étudiant(e)' },
  { value: 'en_emploi', label: 'En emploi' },
  { value: 'sans_emploi', label: 'Sans emploi' },
  { value: 'independant', label: 'Indépendant(e) / Freelance' },
];

export function formatMaritalStatus(status?: MaritalStatus): string {
  return MARITAL_STATUS_OPTIONS.find((o) => o.value === status)?.label || '—';
}

export function formatEmploymentStatus(status?: EmploymentStatus): string {
  return EMPLOYMENT_STATUS_OPTIONS.find((o) => o.value === status)?.label || '—';
}

export function formatWhatsappHref(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits.length >= 6 ? `https://wa.me/${digits}` : '';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Hache le mot de passe choisi par l'étudiant côté client via PBKDF2-SHA256
 * (100 000 itérations, sel aléatoire 16 octets). Aucun mot de passe en clair n'est envoyé à Firestore.
 */
export async function hashRegistrationPassword(
  plainPassword: string,
  existingSaltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes: Uint8Array<ArrayBuffer> = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const saltHex = bytesToHex(saltBytes);
  const enc = new TextEncoder();

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(plainPassword),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return {
      hashHex: bytesToHex(new Uint8Array(derivedBits)),
      saltHex,
    };
  }

  throw new Error('Votre navigateur ne prend pas en charge le chiffrement sécurisé (WebCrypto).');
}

export async function fetchMyRegistration(uid: string): Promise<StudentRegistration | null> {
  const path = `users/${uid}/private/registration`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'registration'));
    if (!snap.exists()) return null;
    return snap.data() as StudentRegistration;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchMyEnrolledCourseIds(
  uid: string,
  courses: Course[]
): Promise<string[]> {
  if (!uid || courses.length === 0) return [];
  const results = await Promise.all(
    courses.map(async (course) => {
      try {
        const snap = await getDoc(doc(db, 'courses', course.id, 'enrollments', uid));
        return snap.exists() ? course.id : null;
      } catch {
        return null;
      }
    })
  );
  return results.filter((id): id is string => Boolean(id));
}

export interface SaveRegistrationInput {
  uid: string;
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
  plainPassword: string;
  existingRegistration: StudentRegistration | null;
  availableCourses: Course[];
  previousEnrolledCourseIds: string[];
}

export async function saveStudentRegistration(
  input: SaveRegistrationInput
): Promise<{ registration: StudentRegistration; enrolledCourseIds: string[] }> {
  const fullName = truncateText(input.fullName, FIELD_LIMITS.fullName.max);
  if (fullName.length < FIELD_LIMITS.fullName.min) {
    throw new Error('Veuillez indiquer votre nom complet (au moins 2 caractères).');
  }

  const age = Math.round(Number(input.age));
  if (!Number.isFinite(age) || age < FIELD_LIMITS.age.min || age > FIELD_LIMITS.age.max) {
    throw new Error('Veuillez saisir un âge valide (entre 10 et 120 ans).');
  }

  const whatsapp = truncateText(input.whatsapp, FIELD_LIMITS.whatsapp.max);
  if (whatsapp.length < FIELD_LIMITS.whatsapp.min || !FIELD_LIMITS.whatsapp.pattern.test(whatsapp)) {
    throw new Error('Veuillez saisir un numéro WhatsApp valide (ex. +225 07 00 00 00 00).');
  }

  const jobTitle = truncateText(input.jobTitle, FIELD_LIMITS.jobTitle.max);
  const selectedDomains = sanitizeStringList(input.selectedDomains, 12, 60);
  const validCourseMap = new Map(input.availableCourses.map((c) => [c.id, c]));
  const selectedCourseIds = sanitizeStringList(
    input.selectedCourseIds.filter((id) => validCourseMap.has(id)),
    50,
    128
  );

  let passwordHash = input.existingRegistration?.passwordHash || '';
  let passwordSalt = input.existingRegistration?.passwordSalt || '';
  let hasPassword = Boolean(input.existingRegistration?.hasPassword && passwordHash && passwordSalt);

  const trimmedPwd = input.plainPassword.trim();
  if (trimmedPwd.length > 0) {
    if (trimmedPwd.length < FIELD_LIMITS.passwordMin) {
      throw new Error(`Le mot de passe doit contenir au moins ${FIELD_LIMITS.passwordMin} caractères.`);
    }
    const hashed = await hashRegistrationPassword(trimmedPwd);
    passwordHash = hashed.hashHex;
    passwordSalt = hashed.saltHex;
    hasPassword = true;
  } else if (!hasPassword) {
    throw new Error('Veuillez choisir un mot de passe personnel (au moins 6 caractères).');
  }

  const cniNumber = truncateText((input.cniNumber ?? input.existingRegistration?.cniNumber ?? '').trim(), 60);
  const rawCniPhoto = (input.cniPhotoUrl ?? input.existingRegistration?.cniPhotoUrl ?? '').trim();
  const cniPhotoUrl = rawCniPhoto.startsWith('https://') ? rawCniPhoto.slice(0, 500) : '';
  const rawProfilePhoto = (input.profilePhotoUrl ?? input.existingRegistration?.profilePhotoUrl ?? '').trim();
  const profilePhotoUrl = rawProfilePhoto.startsWith('https://') ? rawProfilePhoto.slice(0, 500) : '';

  if (cniNumber.length < 5) {
    throw new Error('Veuillez indiquer votre numéro de CNI (au moins 5 caractères) pour vérifier votre compte.');
  }
  if (!cniPhotoUrl) {
    throw new Error('Veuillez envoyer la photo de votre CNI pour vérifier votre compte automatiquement.');
  }
  const identityVerified = cniNumber.length >= 5 && cniPhotoUrl.startsWith('https://');

  const path = `users/${input.uid}/private/registration`;
  const batch = writeBatch(db);

  // 1. Save PII-isolated registration document (CNI stays strictly private)
  const regPayload = {
    fullName,
    age,
    maritalStatus: input.maritalStatus,
    whatsapp,
    employmentStatus: input.employmentStatus,
    jobTitle,
    selectedDomains,
    selectedCourseIds,
    cniNumber,
    cniPhotoUrl,
    profilePhotoUrl,
    identityVerified,
    passwordHash,
    passwordSalt,
    hasPassword,
    updatedAt: serverTimestamp(),
  };
  batch.set(doc(db, 'users', input.uid, 'private', 'registration'), regPayload);

  // 2. Keep public displayName, avatar, identityVerified boolean, and publicCourseIds synchronized
  const publicUpdate: Record<string, unknown> = {
    displayName: fullName,
    identityVerified,
    publicCourseIds: selectedCourseIds,
    updatedAt: serverTimestamp(),
  };
  if (profilePhotoUrl) {
    publicUpdate.photoUrl = profilePhotoUrl;
  }
  batch.update(doc(db, 'users', input.uid), publicUpdate);

  // 3. Synchronize course enrollments (no PII stored in enrollments)
  const prevSet = new Set(input.previousEnrolledCourseIds);
  const nextSet = new Set(selectedCourseIds);

  const existingChecks = await Promise.all(
    selectedCourseIds.map(async (courseId) => {
      try {
        const snap = await getDoc(doc(db, 'courses', courseId, 'enrollments', input.uid));
        return [courseId, snap.exists()] as const;
      } catch {
        return [courseId, false] as const;
      }
    })
  );
  const existsMap = new Map<string, boolean>(existingChecks);

  for (const courseId of selectedCourseIds) {
    const course = validCourseMap.get(courseId);
    if (!course) continue;
    const enrollRef = doc(db, 'courses', courseId, 'enrollments', input.uid);
    if (!existsMap.get(courseId)) {
      batch.set(enrollRef, {
        courseId,
        studentId: input.uid,
        studentName: fullName,
        teacherId: course.teacherId,
        completedLessonIds: [],
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(enrollRef, {
        studentName: fullName,
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const oldCourseId of prevSet) {
    if (!nextSet.has(oldCourseId) && validCourseMap.has(oldCourseId)) {
      batch.delete(doc(db, 'courses', oldCourseId, 'enrollments', input.uid));
    }
  }

  try {
    await batch.commit();
    return {
      registration: {
        fullName,
        age,
        maritalStatus: input.maritalStatus,
        whatsapp,
        employmentStatus: input.employmentStatus,
        jobTitle,
        selectedDomains,
        selectedCourseIds,
        cniNumber,
        cniPhotoUrl,
        profilePhotoUrl,
        identityVerified,
        passwordHash,
        passwordSalt,
        hasPassword,
      },
      enrolledCourseIds: selectedCourseIds,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
