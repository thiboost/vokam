import type { BillingPlan, BillingTier, PaymentTransaction } from '../types';

export const HOURLY_RATE_XAF = 200;
export const DAILY_RATE_XAF = 500;
export const WEEKLY_RATE_XAF = 1500;
export const MONTHLY_RATE_XAF = 4000;

export const REGISTRATION_PAID_TIERS: readonly BillingTier[] = [
  'hourly',
  'daily',
  'weekly',
  'monthly',
] as const;

export const DEFAULT_REGISTRATION_PLANS: BillingPlan[] = [
  {
    id: 'plan-horaire',
    name: 'Pass Horaire',
    tier: 'hourly',
    priceXaf: HOURLY_RATE_XAF,
    currency: 'XAF',
    description: 'Payez uniquement le temps nécessaire : idéal pour une révision ponctuelle.',
    features: [
      'Accès complet aux cours et ateliers pendant l’heure',
      'Assistant IA Vokam & flashcards inclus',
      'Accès aux groupes d’entraide et devoirs',
      'Prolongeable à tout moment',
    ],
    courseId: '',
    isActive: true,
  },
  {
    id: 'plan-jour',
    name: 'Pass Journalier',
    tier: 'daily',
    priceXaf: DAILY_RATE_XAF,
    currency: 'XAF',
    description: '24 heures d’accès illimité pour préparer un contrôle ou un examen.',
    features: [
      'Accès 24h à tous les cours inscrits',
      'Visioconférences & tableau blanc partagé',
      'Assistant IA Vokam illimité sur la journée',
      'Groupes d’entraide entre élèves inclus',
    ],
    courseId: '',
    isActive: true,
  },
  {
    id: 'plan-semaine',
    name: 'Pass Hebdomadaire',
    tier: 'weekly',
    priceXaf: WEEKLY_RATE_XAF,
    currency: 'XAF',
    description: '7 jours complets pour progresser régulièrement à petit prix.',
    features: [
      'Accès 7 jours à toute la plateforme',
      'Suivi des devoirs, quiz et examens blancs',
      'Visioconférences & salles d’étude incluses',
      'Meilleur rapport liberté / prix à la semaine',
    ],
    courseId: '',
    isActive: true,
  },
  {
    id: 'plan-mensuel',
    name: 'Abonnement Mensuel',
    tier: 'monthly',
    priceXaf: MONTHLY_RATE_XAF,
    currency: 'XAF',
    description: 'La formule la plus avantageuse : tout Vokam en illimité pendant 30 jours.',
    features: [
      'Accès illimité 30 jours à tous les cours',
      'Économisez par rapport au tarif horaire',
      'Flashcards IA, devoirs & certificats',
      'Support prioritaire & groupes d’étude',
    ],
    courseId: '',
    isActive: true,
  },
];

const TIER_SORT_ORDER: Record<BillingTier, number> = {
  hourly: 1,
  daily: 2,
  weekly: 3,
  monthly: 4,
  quarterly: 5,
  course: 6,
  annual: 7,
  free: 8,
};

export function isDurationTier(tier: BillingTier): boolean {
  return tier === 'hourly' || tier === 'daily' || tier === 'weekly' || tier === 'monthly';
}

export function getMaxQuantityForTier(tier: BillingTier): number {
  switch (tier) {
    case 'hourly':
      return 24;
    case 'daily':
      return 14;
    case 'weekly':
      return 8;
    case 'monthly':
      return 12;
    default:
      return 1;
  }
}

export function clampPlanQuantity(tier: BillingTier, rawQty: number): number {
  if (!isDurationTier(tier)) return 1;
  const max = getMaxQuantityForTier(tier);
  const parsed = Math.round(Number(rawQty));
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(max, parsed);
}

export function formatPlanDurationLabel(tier: BillingTier, quantity = 1): string {
  const q = clampPlanQuantity(tier, quantity);
  switch (tier) {
    case 'hourly':
      return `${q} ${q > 1 ? 'heures' : 'heure'}`;
    case 'daily':
      return `${q} ${q > 1 ? 'jours' : 'jour'}`;
    case 'weekly':
      return `${q} ${q > 1 ? 'semaines' : 'semaine'}`;
    case 'monthly':
      return `${q} mois`;
    case 'quarterly':
      return '3 mois';
    case 'annual':
      return '1 an';
    case 'course':
      return 'Par cours';
    case 'free':
      return 'Gratuit';
  }
}

export function formatPlanUnitSuffix(tier: BillingTier): string {
  switch (tier) {
    case 'hourly':
      return '/ heure';
    case 'daily':
      return '/ jour';
    case 'weekly':
      return '/ semaine';
    case 'monthly':
      return '/ mois';
    case 'quarterly':
      return '/ trimestre';
    case 'annual':
      return '/ an';
    default:
      return '';
  }
}

export function computePlanTotal(input: {
  unitPriceXaf: number;
  tier: BillingTier;
  quantity?: number;
  discountPercent?: number;
}): {
  quantity: number;
  originalAmountXaf: number;
  discountPercent: number;
  amountXaf: number;
} {
  const quantity = clampPlanQuantity(input.tier, input.quantity ?? 1);
  const unit = Math.max(0, Math.round(Number(input.unitPriceXaf) || 0));
  const originalAmountXaf = Math.min(10000000, unit * quantity);
  const discountPercent = Math.min(
    100,
    Math.max(0, Math.round(Number(input.discountPercent) || 0))
  );
  const amountXaf = Math.max(0, Math.round(originalAmountXaf * (1 - discountPercent / 100)));
  return { quantity, originalAmountXaf, discountPercent, amountXaf };
}

export function buildPaymentPlanLabel(plan: BillingPlan, quantity = 1): string {
  const q = clampPlanQuantity(plan.tier, quantity);
  if (!isDurationTier(plan.tier)) {
    return plan.name.trim().slice(0, 100);
  }
  return `${plan.name.trim()} (${formatPlanDurationLabel(plan.tier, q)})`.slice(0, 100);
}

export function resolveEffectivePlans(firestorePlans: BillingPlan[]): BillingPlan[] {
  const active = firestorePlans.filter((p) => p.isActive);
  if (active.length === 0) {
    return [...DEFAULT_REGISTRATION_PLANS];
  }
  return [...active].sort((a, b) => {
    const orderDiff = (TIER_SORT_ORDER[a.tier] ?? 99) - (TIER_SORT_ORDER[b.tier] ?? 99);
    if (orderDiff !== 0) return orderDiff;
    return a.priceXaf - b.priceXaf;
  });
}

export function getPlanDurationMs(tier: BillingTier, quantity = 1): number {
  const q = clampPlanQuantity(tier, quantity);
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  switch (tier) {
    case 'hourly':
      return q * HOUR;
    case 'daily':
      return q * DAY;
    case 'weekly':
      return q * 7 * DAY;
    case 'monthly':
      return q * 30 * DAY;
    case 'quarterly':
      return 90 * DAY;
    case 'annual':
      return 365 * DAY;
    default:
      return 0;
  }
}

export function summarizeStudentPaymentState(payments: PaymentTransaction[]): {
  state: 'approved' | 'pending' | 'none';
  latestPayment: PaymentTransaction | null;
} {
  if (payments.length === 0) return { state: 'none', latestPayment: null };
  const approved = payments.find((p) => p.status === 'approved');
  if (approved) return { state: 'approved', latestPayment: approved };
  const pending = payments.find((p) => p.status === 'pending');
  if (pending) return { state: 'pending', latestPayment: pending };
  return { state: 'none', latestPayment: payments[0] || null };
}
