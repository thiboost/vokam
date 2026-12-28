import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import type { VokamCertificate } from '../types/vokam';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCertificateCode(): string {
  const year = new Date().getFullYear();
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return `VKM-${year}-${suffix}`;
}

export async function issueCertificate(input: {
  studentId: string;
  studentName: string;
  trainingId: string;
  trainingTitle: string;
  teacherName: string;
  scoreOutOf20: number | null;
}): Promise<VokamCertificate> {
  const code = generateCertificateCode();
  const cert: VokamCertificate = {
    code,
    studentId: input.studentId,
    studentName: input.studentName,
    trainingId: input.trainingId,
    trainingTitle: input.trainingTitle,
    teacherName: input.teacherName,
    issuedDateIso: new Date().toISOString().slice(0, 10),
    scoreOutOf20: input.scoreOutOf20,
    status: 'valid',
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'certificates', code), cert);
  return cert;
}

export async function fetchCertificateByCode(rawCode: string): Promise<VokamCertificate | null> {
  const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'certificates', clean));
    return snap.exists() ? (snap.data() as VokamCertificate) : null;
  } catch {
    return null;
  }
}

export async function fetchMyCertificates(studentId: string): Promise<VokamCertificate[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'certificates'), where('studentId', '==', studentId), limit(50))
    );
    return snap.docs.map((d) => d.data() as VokamCertificate);
  } catch {
    return [];
  }
}

export async function fetchAllCertificatesForAdmin(): Promise<VokamCertificate[]> {
  try {
    const snap = await getDocs(query(collection(db, 'certificates'), limit(100)));
    return snap.docs.map((d) => d.data() as VokamCertificate);
  } catch {
    return [];
  }
}

export async function revokeCertificate(code: string, reason: string): Promise<void> {
  await updateDoc(doc(db, 'certificates', code), {
    status: 'revoked',
    revokeReason: reason.trim().slice(0, 200),
  });
}

export function buildCertificateVerifyLink(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?cert=${encodeURIComponent(code)}`;
}

export function downloadCertificatePng(cert: VokamCertificate, lang: 'fr' | 'en' = 'fr'): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Gradient background (blue -> violet)
  const bg = ctx.createLinearGradient(0, 0, 1200, 800);
  bg.addColorStop(0, '#EFF6FF');
  bg.addColorStop(0.5, '#FFFFFF');
  bg.addColorStop(1, '#F5F3FF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 800);

  // Outer frame
  ctx.strokeStyle = '#4F46E5';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, 1128, 728);
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 54, 1092, 692);

  // Top badge bar
  const barGrad = ctx.createLinearGradient(420, 90, 780, 90);
  barGrad.addColorStop(0, '#2563EB');
  barGrad.addColorStop(1, '#7C3AED');
  ctx.fillStyle = barGrad;
  ctx.fillRect(460, 88, 280, 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Vokam', 600, 126);

  // Heading
  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(
    lang === 'en' ? 'CERTIFICATE OF COMPLETION' : 'CERTIFICAT DE RÉUSSITE',
    600,
    225
  );

  ctx.fillStyle = '#475569';
  ctx.font = '24px sans-serif';
  ctx.fillText(
    lang === 'en' ? 'This certificate is proudly awarded to' : 'Ce certificat est décerné à',
    600,
    285
  );

  // Student name
  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(cert.studentName, 600, 365);

  ctx.fillStyle = '#475569';
  ctx.font = '24px sans-serif';
  ctx.fillText(
    lang === 'en' ? 'for successfully completing the training:' : 'pour avoir terminé avec succès la formation :',
    600,
    430
  );

  // Training title
  ctx.fillStyle = '#5B21B6';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(cert.trainingTitle, 600, 495);

  if (cert.scoreOutOf20 !== null && cert.scoreOutOf20 !== undefined) {
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(
      lang === 'en' ? `Final score: ${cert.scoreOutOf20}/20` : `Note finale : ${cert.scoreOutOf20}/20`,
      600,
      548
    );
  }

  // Footer info
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    `${lang === 'en' ? 'Instructor' : 'Formateur'} : ${cert.teacherName}`,
    100,
    655
  );
  ctx.fillText(`${lang === 'en' ? 'Date' : 'Date'} : ${cert.issuedDateIso}`, 100, 690);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#4F46E5';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(cert.code, 1100, 655);
  ctx.fillStyle = '#64748B';
  ctx.font = '16px sans-serif';
  ctx.fillText(
    lang === 'en' ? 'Verify online on Vokam' : 'Vérifiable en ligne sur Vokam',
    1100,
    690
  );

  const link = document.createElement('a');
  link.download = `Vokam-Certificat-${cert.code}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
