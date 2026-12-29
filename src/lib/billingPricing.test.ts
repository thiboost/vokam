import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REGISTRATION_PLANS,
  HOURLY_RATE_XAF,
  MONTHLY_RATE_XAF,
  buildPaymentPlanLabel,
  clampPlanQuantity,
  computePlanTotal,
  formatPlanDurationLabel,
  getPlanDurationMs,
  resolveEffectivePlans,
  summarizeStudentPaymentState,
} from './billingPricing';
import type { PaymentTransaction } from '../types';

test('default registration plans include exact 200 FCFA/h and 4000 FCFA/month rates', () => {
  const hourly = DEFAULT_REGISTRATION_PLANS.find((p) => p.tier === 'hourly');
  const daily = DEFAULT_REGISTRATION_PLANS.find((p) => p.tier === 'daily');
  const weekly = DEFAULT_REGISTRATION_PLANS.find((p) => p.tier === 'weekly');
  const monthly = DEFAULT_REGISTRATION_PLANS.find((p) => p.tier === 'monthly');

  assert.equal(hourly?.priceXaf, HOURLY_RATE_XAF);
  assert.equal(HOURLY_RATE_XAF, 200);
  assert.ok(daily && daily.priceXaf > 0);
  assert.ok(weekly && weekly.priceXaf > daily.priceXaf);
  assert.equal(monthly?.priceXaf, MONTHLY_RATE_XAF);
  assert.equal(MONTHLY_RATE_XAF, 4000);
});

test('computePlanTotal multiplies duration accurately and applies promo discount', () => {
  const threeHours = computePlanTotal({
    unitPriceXaf: 200,
    tier: 'hourly',
    quantity: 3,
  });
  assert.equal(threeHours.quantity, 3);
  assert.equal(threeHours.originalAmountXaf, 600);
  assert.equal(threeHours.amountXaf, 600);

  const monthlyPromo = computePlanTotal({
    unitPriceXaf: 4000,
    tier: 'monthly',
    quantity: 2,
    discountPercent: 20,
  });
  assert.equal(monthlyPromo.originalAmountXaf, 8000);
  assert.equal(monthlyPromo.amountXaf, 6400);
});

test('clampPlanQuantity and labels format French durations cleanly', () => {
  assert.equal(clampPlanQuantity('hourly', 0), 1);
  assert.equal(clampPlanQuantity('hourly', 99), 24);
  assert.equal(formatPlanDurationLabel('hourly', 1), '1 heure');
  assert.equal(formatPlanDurationLabel('hourly', 4), '4 heures');
  assert.equal(formatPlanDurationLabel('daily', 2), '2 jours');
  assert.equal(formatPlanDurationLabel('weekly', 1), '1 semaine');
  assert.equal(formatPlanDurationLabel('monthly', 3), '3 mois');

  const hourly = DEFAULT_REGISTRATION_PLANS[0];
  assert.equal(buildPaymentPlanLabel(hourly, 2), 'Pass Horaire (2 heures)');
});

test('resolveEffectivePlans falls back to default paid plans when Firestore is empty', () => {
  const resolved = resolveEffectivePlans([]);
  assert.equal(resolved.length, 4);
  assert.deepEqual(
    resolved.map((p) => p.tier),
    ['hourly', 'daily', 'weekly', 'monthly']
  );
});

test('getPlanDurationMs returns exact millisecond lengths', () => {
  assert.equal(getPlanDurationMs('hourly', 2), 2 * 3600 * 1000);
  assert.equal(getPlanDurationMs('daily', 1), 24 * 3600 * 1000);
  assert.equal(getPlanDurationMs('weekly', 1), 7 * 24 * 3600 * 1000);
  assert.equal(getPlanDurationMs('monthly', 1), 30 * 24 * 3600 * 1000);
});

test('summarizeStudentPaymentState prioritizes approved over pending', () => {
  const base: PaymentTransaction = {
    id: 'p1',
    studentId: 's1',
    studentName: 'Amina',
    planId: 'plan-mensuel',
    planName: 'Abonnement Mensuel (1 mois)',
    courseId: '',
    method: 'mtn_momo',
    originalAmountXaf: 4000,
    discountPercent: 0,
    amountXaf: 4000,
    promoCode: '',
    phoneOrRef: '690000000',
    status: 'pending',
    adminNote: '',
  };
  assert.equal(summarizeStudentPaymentState([]).state, 'none');
  assert.equal(summarizeStudentPaymentState([base]).state, 'pending');
  assert.equal(
    summarizeStudentPaymentState([base, { ...base, id: 'p2', status: 'approved' }]).state,
    'approved'
  );
});
