import {
  addDoc,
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
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  BillingPlan,
  BillingTier,
  PaymentMethod,
  PaymentStatus,
  PaymentTransaction,
  PromoCode,
} from '../types';

export const MOBILE_MONEY_NUMBER = '+237 690 37 64 52';

export function formatXaf(amount: number): string {
  try {
    return `${new Intl.NumberFormat('fr-FR').format(Math.max(0, Math.round(amount)))} FCFA`;
  } catch {
    return `${Math.max(0, Math.round(amount))} FCFA`;
  }
}

export function getTierLabel(tier: BillingTier): string {
  switch (tier) {
    case 'free':
      return 'Gratuit';
    case 'course':
      return 'Par cours';
    case 'monthly':
      return 'Mensuel';
    case 'quarterly':
      return 'Trimestriel';
    case 'annual':
      return 'Annuel';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'mtn_momo':
      return 'MTN MoMo';
    case 'orange_money':
      return 'Orange Money';
    case 'card':
      return 'Carte bancaire';
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'approved':
      return 'Validé';
    case 'rejected':
      return 'Refusé';
    default:
      return 'En attente';
  }
}

export async function fetchBillingPlans(includeInactive = false): Promise<BillingPlan[]> {
  try {
    const col = collection(db, 'billingPlans');
    const q = includeInactive
      ? query(col, limit(50))
      : query(col, where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BillingPlan, 'id'>) }))
      .sort((a, b) => a.priceXaf - b.priceXaf);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'billingPlans');
  }
}

export async function saveBillingPlan(input: {
  id?: string;
  name: string;
  tier: BillingTier;
  priceXaf: number;
  description: string;
  features: string[];
  courseId?: string;
  isActive: boolean;
}): Promise<string> {
  const cleanPayload = {
    name: input.name.trim().slice(0, 100),
    tier: input.tier,
    priceXaf: Math.min(Math.max(Math.round(input.priceXaf), 0), 10000000),
    currency: 'XAF',
    description: input.description.trim().slice(0, 400),
    features: input.features
      .map((f) => f.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 8),
    courseId: (input.courseId || '').trim().slice(0, 128),
    isActive: Boolean(input.isActive),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'billingPlans', input.id), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
      return input.id;
    }
    const ref = await addDoc(collection(db, 'billingPlans'), {
      ...cleanPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(
      err,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      input.id ? `billingPlans/${input.id}` : 'billingPlans'
    );
  }
}

export async function deleteBillingPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'billingPlans', planId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `billingPlans/${planId}`);
  }
}

export async function seedDefaultBillingOffers(): Promise<void> {
  const defaults: Array<{
    id: string;
    name: string;
    tier: BillingTier;
    priceXaf: number;
    description: string;
    features: string[];
  }> = [
    {
      id: 'plan-decouverte',
      name: 'Découverte Gratuit',
      tier: 'free',
      priceXaf: 0,
      description: 'Idéal pour tester Vokam et suivre les leçons d’introduction.',
      features: [
        'Accès aux cours d’introduction',
        'Test de niveau diagnostique',
        'Assistant IA Vokam (usage essentiel)',
        'Export notes en Markdown',
      ],
    },
    {
      id: 'plan-par-cours',
      name: 'Accès par cours',
      tier: 'course',
      priceXaf: 10000,
      description: 'Débloquez un cours complet à vie avec ateliers pratiques et live.',
      features: [
        'Chapitres complets & ateliers interactifs',
        'Accès aux séances en visioconférence',
        'Corrections personnalisées des devoirs',
        'Exports PDF & Markdown illimités',
      ],
    },
    {
      id: 'plan-mensuel',
      name: 'Abonnement Mensuel',
      tier: 'monthly',
      priceXaf: 15000,
      description: 'Tout le catalogue IA, Programmation, Montage & Cybersécurité.',
      features: [
        'Tous les cours & Troncs communs',
        'Visioconférences illimitées',
        'Flashcards IA & révision espacée',
        'Suivi de progression & badges XP',
      ],
    },
    {
      id: 'plan-annuel',
      name: 'Abonnement Annuel',
      tier: 'annual',
      priceXaf: 120000,
      description: 'Le meilleur tarif (-33%) pour progresser toute l’année avec Vokam.',
      features: [
        'Tout l’abonnement mensuel inclus',
        'Priorité au support WhatsApp',
        'Économie de 60 000 FCFA / an',
        'Accès aux nouveaux modules 2027',
      ],
    },
  ];

  try {
    for (const p of defaults) {
      await setDoc(
        doc(db, 'billingPlans', p.id),
        {
          name: p.name,
          tier: p.tier,
          priceXaf: p.priceXaf,
          currency: 'XAF',
          description: p.description,
          features: p.features,
          courseId: '',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    await setDoc(
      doc(db, 'promoCodes', 'VOKAM20'),
      {
        code: 'VOKAM20',
        discountPercent: 20,
        maxUses: 100,
        usedCount: 0,
        isActive: true,
        expiresLabel: '31/12/2027',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'billingPlans');
  }
}

export async function fetchPromoCodes(): Promise<PromoCode[]> {
  try {
    const snap = await getDocs(query(collection(db, 'promoCodes'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCode, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'promoCodes');
  }
}

export async function lookupPromoCode(rawCode: string): Promise<PromoCode | null> {
  const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (clean.length < 3) return null;
  try {
    const snap = await getDoc(doc(db, 'promoCodes', clean));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<PromoCode, 'id'>;
    if (!data.isActive || data.usedCount >= data.maxUses) return null;
    return { id: snap.id, ...data };
  } catch {
    return null;
  }
}

export async function savePromoCode(input: {
  code: string;
  discountPercent: number;
  maxUses: number;
  expiresLabel: string;
  isActive: boolean;
  existingUsedCount?: number;
}): Promise<void> {
  const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanCode.length < 3) {
    throw new Error('Le code promo doit contenir au moins 3 caractères (A-Z, 0-9).');
  }
  const ref = doc(db, 'promoCodes', cleanCode);
  try {
    const existing = await getDoc(ref);
    const payload = {
      code: cleanCode,
      discountPercent: Math.min(Math.max(Math.round(input.discountPercent), 1), 100),
      maxUses: Math.min(Math.max(Math.round(input.maxUses), 1), 100000),
      usedCount: existing.exists()
        ? Number((existing.data() as PromoCode).usedCount || 0)
        : Math.max(0, Math.round(input.existingUsedCount || 0)),
      isActive: Boolean(input.isActive),
      expiresLabel: input.expiresLabel.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `promoCodes/${cleanCode}`);
  }
}

export async function fetchPayments(studentId?: string): Promise<PaymentTransaction[]> {
  try {
    const col = collection(db, 'payments');
    const q = studentId
      ? query(col, where('studentId', '==', studentId), limit(50))
      : query(col, limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PaymentTransaction, 'id'>),
    }));
    return list.sort((a, b) => {
      const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
      const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function submitPaymentTransaction(input: {
  studentId: string;
  studentName: string;
  plan: BillingPlan;
  courseId?: string;
  method: PaymentMethod;
  promo?: PromoCode | null;
  phoneOrRef: string;
}): Promise<string> {
  const originalAmountXaf = Math.max(0, Math.round(input.plan.priceXaf));
  const discountPercent = input.promo ? Math.min(Math.max(input.promo.discountPercent, 0), 100) : 0;
  const amountXaf = Math.max(0, Math.round(originalAmountXaf * (1 - discountPercent / 100)));
  const cleanRef = input.phoneOrRef.trim().slice(0, 80);

  if (cleanRef.length < 3) {
    throw new Error('Veuillez saisir votre numéro Mobile Money ou la référence de transaction.');
  }

  try {
    const ref = await addDoc(collection(db, 'payments'), {
      studentId: input.studentId,
      studentName: input.studentName.trim().slice(0, 80) || 'Étudiant',
      planId: input.plan.id,
      planName: input.plan.name.trim().slice(0, 100),
      courseId: (input.courseId || input.plan.courseId || '').trim().slice(0, 128),
      method: input.method,
      originalAmountXaf,
      discountPercent,
      amountXaf,
      promoCode: input.promo ? input.promo.code.slice(0, 32) : '',
      phoneOrRef: cleanRef,
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'payments');
  }
}

export async function reviewPaymentTransaction(
  paymentId: string,
  status: PaymentStatus,
  adminNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      status,
      adminNote: adminNote.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${paymentId}`);
  }
}
