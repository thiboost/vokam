import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  deleteBillingPlan,
  fetchBillingPlans,
  fetchPayments,
  fetchPromoCodes,
  formatXaf,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
  getTierLabel,
  lookupPromoCode,
  MOBILE_MONEY_NUMBER,
  reviewPaymentTransaction,
  saveBillingPlan,
  savePromoCode,
  seedDefaultBillingOffers,
  submitPaymentTransaction,
} from '../lib/billingService';
import {
  clampPlanQuantity,
  computePlanTotal,
  formatPlanDurationLabel,
  formatPlanUnitSuffix,
  getMaxQuantityForTier,
  isDurationTier,
  resolveEffectivePlans,
} from '../lib/billingPricing';
import { getReadableError } from '../lib/validation';
import { SasPayCheckoutButton } from './SasPayCheckoutButton';
import type {
  BillingPlan,
  BillingTier,
  Course,
  PaymentMethod,
  PaymentTransaction,
  PromoCode,
} from '../types';

interface BillingViewProps {
  userId: string;
  userName: string;
  isAdmin: boolean;
  courses: Course[];
}

export function BillingView({ userId, userName, isAdmin, courses }: BillingViewProps) {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [section, setSection] = useState<'offers' | 'history' | 'admin'>('offers');

  // Checkout state
  const [checkoutPlan, setCheckoutPlan] = useState<BillingPlan | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod>('saspay');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [phoneOrRef, setPhoneOrRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin plan form
  const [planName, setPlanName] = useState('');
  const [planTier, setPlanTier] = useState<BillingTier>('monthly');
  const [planPrice, setPlanPrice] = useState('4000');
  const [planDesc, setPlanDesc] = useState('');
  const [planFeatures, setPlanFeatures] = useState('');

  // Admin promo form
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoPercent, setPromoPercent] = useState('20');
  const [promoMaxUses, setPromoMaxUses] = useState('50');
  const [promoExpires, setPromoExpires] = useState('31/12/2027');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planList, paymentList, promoList] = await Promise.all([
        fetchBillingPlans(isAdmin),
        fetchPayments(isAdmin ? undefined : userId),
        isAdmin ? fetchPromoCodes() : Promise.resolve([]),
      ]);
      setPlans(planList);
      setPayments(paymentList);
      setPromoCodes(promoList);
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isAdmin && section === 'admin') {
      setSection('offers');
    }
  }, [isAdmin, section]);

  const handleApplyPromo = async () => {
    setPromoFeedback(null);
    setAppliedPromo(null);
    if (!promoInput.trim()) return;
    try {
      const found = await lookupPromoCode(promoInput);
      if (found) {
        setAppliedPromo(found);
        setPromoFeedback(`Code ${found.code} appliqué : -${found.discountPercent}%`);
      } else {
        setPromoFeedback('Code promo introuvable, expiré ou désactivé.');
      }
    } catch (err) {
      setPromoFeedback(getReadableError(err));
    }
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const safeQty = clampPlanQuantity(checkoutPlan.tier, checkoutQty);
    try {
      await submitPaymentTransaction({
        studentId: userId,
        studentName: userName,
        plan: checkoutPlan,
        quantity: safeQty,
        courseId: checkoutPlan.tier === 'course' ? selectedCourseId : '',
        method,
        promo: appliedPromo,
        phoneOrRef,
      });
      setNotice(
        `Votre demande de paiement pour « ${checkoutPlan.name} (${formatPlanDurationLabel(checkoutPlan.tier, safeQty)}) » a été enregistrée. Elle sera validée rapidement après vérification.`
      );
      setCheckoutPlan(null);
      setCheckoutQty(1);
      setPhoneOrRef('');
      setPromoInput('');
      setAppliedPromo(null);
      setPromoFeedback(null);
      setSection('history');
      await loadData();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedOffers = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await seedDefaultBillingOffers();
      setNotice(
        'Les 4 formules officielles (200 FCFA/h, 500 FCFA/jour, 1 500 FCFA/semaine, 4 000 FCFA/mois) et le code promo VOKAM20 ont été enregistrés.'
      );
      await loadData();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await saveBillingPlan({
        name: planName,
        tier: planTier,
        priceXaf: Number(planPrice) || 0,
        description: planDesc || 'Accès pédagogique Vokam.',
        features: planFeatures
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        isActive: true,
      });
      setPlanName('');
      setPlanDesc('');
      setPlanFeatures('');
      setNotice('Nouvelle offre tarifaire ajoutée.');
      await loadData();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCodeInput.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await savePromoCode({
        code: promoCodeInput,
        discountPercent: Number(promoPercent) || 10,
        maxUses: Number(promoMaxUses) || 50,
        expiresLabel: promoExpires,
        isActive: true,
      });
      setPromoCodeInput('');
      setNotice('Code promotionnel enregistré.');
      await loadData();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewPayment = async (paymentId: string, status: 'approved' | 'rejected') => {
    setSubmitting(true);
    setError(null);
    try {
      await reviewPaymentTransaction(
        paymentId,
        status,
        status === 'approved' ? 'Paiement vérifié et activé' : 'Référence introuvable ou incomplète'
      );
      setNotice(status === 'approved' ? 'Paiement validé.' : 'Paiement refusé.');
      await loadData();
    } catch (err) {
      setError(getReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const approvedRevenue = payments
    .filter((p) => p.status === 'approved')
    .reduce((sum, p) => sum + p.amountXaf, 0);
  const pendingCount = payments.filter((p) => p.status === 'pending').length;

  const displayedPlans = resolveEffectivePlans(plans);
  const usingDefaultPlans = plans.filter((p) => p.isActive).length === 0;

  const finalCheckoutAmount = checkoutPlan
    ? computePlanTotal({
        unitPriceXaf: checkoutPlan.priceXaf,
        tier: checkoutPlan.tier,
        quantity: checkoutQty,
        discountPercent: appliedPromo?.discountPercent || 0,
      }).amountXaf
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Formules d’accès · SasPay · Mobile Money (MTN MoMo, Orange Money) · Carte bancaire
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 dark:text-white tracking-tight mt-1 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
            <span>Offres & Paiements</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'offers', label: 'Offres' },
            { id: 'history', label: isAdmin ? `Transactions (${payments.length})` : 'Mes paiements' },
            ...(isAdmin ? [{ id: 'admin', label: 'Gestion admin' }] : []),
          ] as Array<{ id: 'offers' | 'history' | 'admin'; label: string }>).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                section === tab.id
                  ? 'bg-sky-600 text-white border-blue-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs sm:text-sm text-red-900 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPIs for Admin */}
      {isAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Revenus validés</p>
            <p className="text-xl font-semibold font-display text-slate-900 dark:text-white mt-1 tabular-nums">
              {formatXaf(approvedRevenue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Paiements en attente</p>
            <p className="text-xl font-semibold font-display text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Codes promo actifs</p>
            <p className="text-xl font-semibold font-display text-sky-600 dark:text-sky-300 mt-1 tabular-nums">
              {promoCodes.filter((c) => c.isActive).length}
            </p>
          </div>
        </div>
      )}

      {/* Offers grid */}
      {section === 'offers' && (
        <div className="space-y-5">
          {loading ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Chargement des offres…</p>
          ) : (
            <div className="space-y-4">
              {usingDefaultPlans && isAdmin && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-blue-900 dark:text-blue-200">
                    Affichage des 4 tarifs officiels par défaut (200 FCFA/h · 500 FCFA/j · 1 500 FCFA/sem · 4 000 FCFA/mois). Cliquez pour les enregistrer en base afin de les personnaliser.
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSeedOffers()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Publier en base (+ VOKAM20)</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {displayedPlans.map((plan) => {
                  const isRecommended = plan.tier === 'monthly';
                  const unitSuffix = formatPlanUnitSuffix(plan.tier);
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 bg-white dark:bg-slate-900 ${
                        isRecommended
                          ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                            {getTierLabel(plan.tier)}
                          </span>
                          {isRecommended && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-600 text-white">
                              Recommandé
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                          {plan.name}
                        </h3>
                        <p className="text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                          {plan.priceXaf === 0 ? (
                            'Gratuit'
                          ) : (
                            <>
                              {formatXaf(plan.priceXaf)}
                              {unitSuffix && (
                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 ml-1">
                                  {unitSuffix}
                                </span>
                              )}
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {plan.description}
                        </p>
                        <ul className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          {plan.features.map((feat) => (
                            <li
                              key={feat}
                              className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutPlan(plan);
                          setCheckoutQty(1);
                          setSelectedCourseId(courses[0]?.id || '');
                          setAppliedPromo(null);
                          setPromoFeedback(null);
                          setPromoInput('');
                          setPhoneOrRef('');
                        }}
                        className={`w-full min-h-[42px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isRecommended
                            ? 'bg-sky-600 hover:bg-sky-700 text-white'
                            : 'bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900'
                        }`}
                      >
                        {plan.priceXaf === 0 ? 'Choisir cette offre' : 'Payer / Souscrire'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Checkout drawer / card */}
      {checkoutPlan && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCheckoutPlan(null);
          }}
        >
          <form
            onSubmit={handleSubmitCheckout}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-sky-600 dark:text-sky-300">
                  Finaliser la commande
                </p>
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                  {checkoutPlan.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Fermer
              </button>
            </div>

            {isDurationTier(checkoutPlan.tier) && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Durée souhaitée</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                    {formatPlanDurationLabel(checkoutPlan.tier, checkoutQty)}
                  </span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={1}
                    max={getMaxQuantityForTier(checkoutPlan.tier)}
                    value={checkoutQty}
                    onChange={(e) =>
                      setCheckoutQty(clampPlanQuantity(checkoutPlan.tier, Number(e.target.value)))
                    }
                    className="flex-1 accent-blue-700"
                  />
                  <input
                    type="number"
                    min={1}
                    max={getMaxQuantityForTier(checkoutPlan.tier)}
                    value={checkoutQty}
                    onChange={(e) =>
                      setCheckoutQty(clampPlanQuantity(checkoutPlan.tier, Number(e.target.value)))
                    }
                    className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-sm text-center tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatXaf(checkoutPlan.priceXaf)} {formatPlanUnitSuffix(checkoutPlan.tier)} × {checkoutQty} ={' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatXaf(checkoutPlan.priceXaf * checkoutQty)}
                  </strong>
                </p>
              </div>
            )}

            {checkoutPlan.tier === 'course' && courses.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Cours concerné
                </label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.subject} · {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Promo code */}
            {checkoutPlan.priceXaf > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Code promo (optionnel)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Ex: VOKAM20"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 uppercase font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleApplyPromo()}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Appliquer
                  </button>
                </div>
                {promoFeedback && (
                  <p
                    className={`text-xs ${
                      appliedPromo
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {promoFeedback}
                  </p>
                )}
              </div>
            )}

            {/* Payment method */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Mode de paiement
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  { id: 'saspay', label: 'SasPay', Icon: ShieldCheck },
                  { id: 'mtn_momo', label: 'MTN MoMo', Icon: Smartphone },
                  { id: 'orange_money', label: 'Orange Money', Icon: Smartphone },
                  { id: 'card', label: 'Carte', Icon: CreditCard },
                ] as const).map(({ id, label, Icon }) => {
                  const active = method === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMethod(id)}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Instructions */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Montant à régler :{' '}
                <span className="text-sky-600 dark:text-sky-300 font-mono">
                  {finalCheckoutAmount === 0 ? 'Gratuit' : formatXaf(finalCheckoutAmount)}
                </span>
              </p>
              {checkoutPlan.priceXaf > 0 && method === 'saspay' && (
                <div className="space-y-2">
                  <p>
                    Réglez en toute sécurité via <strong>SasPay</strong> (MTN MoMo, Orange Money ou
                    carte bancaire), puis validez votre demande ci-dessous.
                  </p>
                  <SasPayCheckoutButton
                    amountXaf={finalCheckoutAmount}
                    label={`${checkoutPlan.name} · Vokam`}
                    customerName={userName}
                    onReferenceReady={(ref) => setPhoneOrRef(ref)}
                  />
                </div>
              )}
              {checkoutPlan.priceXaf > 0 && method !== 'card' && method !== 'saspay' && (
                <p>
                  Effectuez le dépôt {getPaymentMethodLabel(method)} au{' '}
                  <strong className="font-mono">{MOBILE_MONEY_NUMBER}</strong> puis indiquez votre
                  numéro ou l’ID de transaction ci-dessous.
                </p>
              )}
              {checkoutPlan.priceXaf > 0 && method === 'card' && (
                <p>
                  Indiquez votre référence de paiement carte ou e-mail de reçu pour activation par
                  l’administration Vokam.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {method === 'saspay'
                  ? 'Référence SasPay (remplie automatiquement après clic)'
                  : method === 'card'
                    ? 'Référence ou e-mail de paiement'
                    : 'Votre numéro Mobile Money / ID de transaction'}
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={phoneOrRef}
                onChange={(e) => setPhoneOrRef(e.target.value)}
                placeholder={
                  method === 'saspay'
                    ? 'Ex: SASPAY-...'
                    : method === 'card'
                      ? 'Ex: REF-CB-2027'
                      : 'Ex: +237 6XX XX XX XX / TX12345'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Enregistrement…' : 'Confirmer et envoyer pour validation'}
            </button>
          </form>
        </div>
      )}

      {/* Payment history */}
      {section === 'history' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {payments.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
              Aucune transaction enregistrée pour le moment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Offre</th>
                    {isAdmin && <th className="px-4 py-3 font-semibold">Étudiant</th>}
                    <th className="px-4 py-3 font-semibold">Moyen</th>
                    <th className="px-4 py-3 font-semibold">Référence</th>
                    <th className="px-4 py-3 font-semibold">Montant</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                    {isAdmin && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payments.map((p) => (
                    <tr key={p.id} className="text-slate-700 dark:text-slate-300">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {p.planName}
                        {p.promoCode && (
                          <span className="ml-2 text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                            {p.promoCode} (-{p.discountPercent}%)
                          </span>
                        )}
                      </td>
                      {isAdmin && <td className="px-4 py-3">{p.studentName}</td>}
                      <td className="px-4 py-3">{getPaymentMethodLabel(p.method)}</td>
                      <td className="px-4 py-3 font-mono">{p.phoneOrRef}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatXaf(p.amountXaf)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            p.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : p.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {p.status === 'approved' ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : p.status === 'rejected' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{getPaymentStatusLabel(p.status)}</span>
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          {p.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleReviewPayment(p.id, 'approved')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Valider
                            </button>
                          )}
                          {p.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleReviewPayment(p.id, 'rejected')}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Refuser
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Admin management */}
      {section === 'admin' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreatePlan}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="text-base font-semibold font-display text-slate-900 dark:text-white">
              Nouvelle offre tarifaire
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Nom de l'offre"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <select
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as BillingTier)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="hourly">Par heure (200 FCFA)</option>
                <option value="daily">Par jour</option>
                <option value="weekly">Par semaine</option>
                <option value="monthly">Mensuel (4 000 FCFA)</option>
                <option value="quarterly">Trimestriel</option>
                <option value="annual">Annuel</option>
                <option value="course">Par cours</option>
                <option value="free">Gratuit</option>
              </select>
            </div>
            <input
              type="number"
              min={0}
              value={planPrice}
              onChange={(e) => setPlanPrice(e.target.value)}
              placeholder="Prix en FCFA (0 pour gratuit)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={planDesc}
              onChange={(e) => setPlanDesc(e.target.value)}
              placeholder="Courte description"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <textarea
              rows={3}
              value={planFeatures}
              onChange={(e) => setPlanFeatures(e.target.value)}
              placeholder="Un avantage par ligne…"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
              >
                Ajouter l’offre
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSeedOffers()}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
              >
                Charger les 4 tarifs officiels (200 FCFA/h à 4 000 FCFA/mois)
              </button>
            </div>

            {plans.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {plans.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>
                      <strong>{pl.name}</strong> · {formatXaf(pl.priceXaf)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteBillingPlan(pl.id)
                          .then(() => loadData())
                          .catch((err) => setError(getReadableError(err)));
                      }}
                      className="text-rose-600 hover:text-rose-700 cursor-pointer"
                      aria-label={`Supprimer ${pl.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <form
            onSubmit={handleCreatePromo}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="text-base font-semibold font-display text-slate-900 dark:text-white">
              Codes promotionnels
            </h3>
            <input
              type="text"
              required
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="Code (ex: RENTREE25)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-slate-100"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                max={100}
                value={promoPercent}
                onChange={(e) => setPromoPercent(e.target.value)}
                placeholder="% remise"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min={1}
                value={promoMaxUses}
                onChange={(e) => setPromoMaxUses(e.target.value)}
                placeholder="Max uses"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={promoExpires}
                onChange={(e) => setPromoExpires(e.target.value)}
                placeholder="Expiration"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
            >
              Enregistrer le code promo
            </button>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {promoCodes.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun code promo créé.</p>
              ) : (
                promoCodes.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>
                      <strong className="font-mono">{c.code}</strong> · -{c.discountPercent}% ·{' '}
                      {c.usedCount}/{c.maxUses}
                    </span>
                    <span className="text-[11px] text-slate-500">{c.expiresLabel}</span>
                  </div>
                ))
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
