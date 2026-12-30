import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Copy,
  Gift,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../lib/AuthContext';
import { createEscrowPayment, fetchEscrowPayments, updateEscrowPayment } from '../lib/vokamService';
import { formatFcfa } from '../lib/vokamConfig';
import { buildStudentDisplayName } from '../lib/roleLogic';
import { SasPayCheckoutButton } from './SasPayCheckoutButton';
import type { ChildProfile, EscrowPayment, EscrowStatus } from '../types/vokam';

const PACKS = [
  { id: 'pack_4', labelFr: 'Pack 4 séances', labelEn: '4-lesson pack', amount: 10000, minutes: 240, bonusFr: '-5%', bonusEn: '-5%' },
  { id: 'pack_8', labelFr: 'Pack 8 séances', labelEn: '8-lesson pack', amount: 18500, minutes: 480, bonusFr: '-10%', bonusEn: '-10%' },
  { id: 'pack_month', labelFr: 'Forfait mensuel', labelEn: 'Monthly plan', amount: 32000, minutes: 960, bonusFr: 'Suivi inclus', bonusEn: 'Tracking incl.' },
  { id: 'pack_full', labelFr: 'Parcours complet', labelEn: 'Full training', amount: 45000, minutes: 1200, bonusFr: 'Certificat inclus', bonusEn: 'Cert. incl.' },
];

interface EscrowPaymentsViewProps {
  activeChild?: ChildProfile | null;
}

export const EscrowPaymentsView: React.FC<EscrowPaymentsViewProps> = ({ activeChild = null }) => {
  const { lang, t } = useLanguage();
  const { user, profile, isAdmin, previewAsStudent } = useAuth();
  const effectiveIsAdmin = isAdmin && !previewAsStudent;
  const effectiveChild = effectiveIsAdmin ? null : activeChild;
  const [payments, setPayments] = useState<EscrowPayment[]>([]);
  const [method, setMethod] = useState<'saspay' | 'mtn_momo' | 'orange_money' | 'card'>('saspay');
  const [phoneOrRef, setPhoneOrRef] = useState(effectiveChild?.parentWhatsapp || '+237');
  const [customAmount, setCustomAmount] = useState('5000');
  const [customLabel, setCustomLabel] = useState('');
  const [disputeTargetId, setDisputeTargetId] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const referralCode = user ? `VKM-${user.uid.slice(0, 6).toUpperCase()}` : 'VKM-FRIEND';

  useEffect(() => {
    if (effectiveChild?.parentWhatsapp) {
      setPhoneOrRef(effectiveChild.parentWhatsapp);
    }
  }, [effectiveChild?.id, effectiveChild?.parentWhatsapp]);

  useEffect(() => {
    if (!user) return;
    setErrMsg('');
    void fetchEscrowPayments(user.uid, effectiveIsAdmin)
      .then(setPayments)
      .catch(() => {
        setErrMsg(
          t(
            'Impossible de charger les paiements pour le moment.',
            'Unable to load payments right now.'
          )
        );
      });
  }, [user?.uid, effectiveIsAdmin]);

  const statusMeta: Record<EscrowStatus, { fr: string; en: string; cls: string }> = {
    pending: { fr: 'En attente', en: 'Pending', cls: 'text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300' },
    held: { fr: 'Bloqué', en: 'Held', cls: 'text-blue-700 bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300' },
    released: { fr: 'Libéré', en: 'Released', cls: 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300' },
    refunded: { fr: 'Remboursé', en: 'Refunded', cls: 'text-violet-700 bg-violet-100 dark:bg-violet-950/60 dark:text-sky-300' },
    disputed: { fr: 'En litige', en: 'Disputed', cls: 'text-rose-700 bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300' },
  };

  const handleHoldPayment = async (label: string, amountXaf: number, plannedMinutes: number) => {
    if (!user || amountXaf < 500) return;
    setErrMsg('');
    setMsg('');
    try {
      const created = await createEscrowPayment({
        sessionId: `ses_${Date.now()}`,
        studentId: user.uid,
        studentName: buildStudentDisplayName(
          profile?.displayName || user.displayName || 'Élève',
          effectiveChild
        ),
        teacherId: 'pending_teacher',
        teacherName: t('À attribuer', 'To be assigned'),
        parentWhatsapp: phoneOrRef.trim(),
        label,
        method,
        phoneOrRef: phoneOrRef.trim(),
        amountBlockedXaf: amountXaf,
        amountReleasedXaf: 0,
        amountRefundXaf: 0,
        realMinutes: 0,
        plannedMinutes,
        status: 'held',
        parentConfirmed: false,
        disputeReason: '',
        adminResolutionNote: '',
      });
      setPayments((prev) => [created, ...prev]);
      setCustomLabel('');
      setMsg(
        t(
          'Montant bloqué en sécurité. Il sera libéré uniquement au prorata des minutes enseignées.',
          'Amount securely held. It will only be released pro-rata for the minutes taught.'
        )
      );
    } catch {
      setErrMsg(
        t(
          'Impossible d’enregistrer le blocage du paiement. Réessayez.',
          'Could not hold the payment right now. Please try again.'
        )
      );
    }
  };

  const handleConfirmRelease = async (p: EscrowPayment) => {
    setErrMsg('');
    setMsg('');
    const minutes = p.realMinutes > 0 ? p.realMinutes : p.plannedMinutes;
    const ratio = Math.min(1, minutes / Math.max(1, p.plannedMinutes));
    const released = Math.round(p.amountBlockedXaf * ratio);
    const refund = Math.max(0, p.amountBlockedXaf - released);
    try {
      const patch: Partial<EscrowPayment> = effectiveIsAdmin
        ? {
            status: 'released',
            parentConfirmed: true,
            amountReleasedXaf: released,
            amountRefundXaf: refund,
            realMinutes: minutes,
          }
        : {
            status: 'released',
            parentConfirmed: true,
          };
      await updateEscrowPayment(p.id, patch);
      setPayments((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
      setMsg(
        effectiveIsAdmin
          ? t('Confirmation enregistrée : paiement libéré.', 'Confirmation saved: payment released.')
          : t(
              'Confirmation parent enregistrée : paiement marqué comme libéré.',
              'Parent confirmation saved: payment marked as released.'
            )
      );
    } catch {
      setErrMsg(
        t(
          'Impossible de confirmer la libération du paiement. Vérifiez votre connexion ou contactez un admin.',
          'Could not confirm payment release. Check your connection or contact an admin.'
        )
      );
    }
  };

  const handleSubmitDispute = async (p: EscrowPayment) => {
    if (!disputeText.trim()) return;
    setErrMsg('');
    setMsg('');
    try {
      await updateEscrowPayment(p.id, {
        status: 'disputed',
        disputeReason: disputeText.trim(),
      });
      setPayments((prev) =>
        prev.map((x) =>
          x.id === p.id ? { ...x, status: 'disputed', disputeReason: disputeText.trim() } : x
        )
      );
      setDisputeTargetId(null);
      setDisputeText('');
      setMsg(t('Litige transmis à un administrateur Vokam.', 'Dispute sent to a Vokam administrator.'));
    } catch {
      setErrMsg(
        t(
          'Impossible d’envoyer le litige pour le moment. Réessayez.',
          'Could not submit the dispute right now. Please try again.'
        )
      );
    }
  };

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // ignore
    }
  };

  const totalHeld = payments
    .filter((p) => p.status === 'held')
    .reduce((s, p) => s + p.amountBlockedXaf, 0);
  const totalReleased = payments
    .filter((p) => p.status === 'released')
    .reduce((s, p) => s + p.amountReleasedXaf, 0);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t('Paiements sécurisés (Argent bloqué)', 'Protected Payments (Escrow)')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'Vous ne payez que le temps réellement enseigné. Le reste est remboursé.',
              'You only pay for the time actually taught. Any remainder is refunded.'
            )}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 px-3.5 py-2 text-xs font-bold text-violet-800 dark:text-violet-200">
          <Award className="w-4 h-4" />
          {t('Badge : Pionnier Vokam', 'Badge: Vokam Pioneer')}
        </div>
      </div>

      {errMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase">
            <Lock className="w-4 h-4" />
            {t('Bloqué en sécurité', 'Held safely')}
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {formatFcfa(totalHeld, lang)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase">
            <ShieldCheck className="w-4 h-4" />
            {t('Libéré aux profs', 'Released to teachers')}
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {formatFcfa(totalReleased, lang)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-violet-600 uppercase">
            <Gift className="w-4 h-4" />
            {t('Parrainage', 'Referral')}
          </div>
          <div className="flex items-center justify-between gap-2 mt-2">
            <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
              {referralCode}
            </span>
            <button
              onClick={copyReferral}
              className="px-2.5 py-1.5 rounded-lg bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-200 text-xs font-bold flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedRef ? t('Copié', 'Copied') : t('Copier', 'Copy')}
            </button>
          </div>
        </div>
      </div>

      {/* Block funds form + Packs */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Wallet className="w-5 h-5 text-blue-600" />
            {t('Bloquer un paiement Mobile Money', 'Hold a Mobile Money payment')}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'saspay', label: 'SasPay' },
              { id: 'mtn_momo', label: 'MTN MoMo' },
              { id: 'orange_money', label: 'Orange Money' },
              { id: 'card', label: t('Carte', 'Card') },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id as 'saspay' | 'mtn_momo' | 'orange_money' | 'card')}
                className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  method === m.id
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-200'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          {method === 'saspay' && (
            <SasPayCheckoutButton
              amountXaf={Number(customAmount) || 0}
              label={customLabel.trim() || t('Séance Vokam (séquestre)', 'Vokam session (escrow)')}
              customerName={profile?.displayName || user?.displayName || ''}
              customerEmail={user?.email || ''}
              customerPhone={phoneOrRef}
              onReferenceReady={(ref) => setPhoneOrRef(ref)}
            />
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              value={phoneOrRef}
              onChange={(e) => setPhoneOrRef(e.target.value)}
              placeholder={t('Numéro +237 / référence', 'Number +237 / ref')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
            />
            <input
              type="number"
              min={500}
              step={500}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              placeholder={t('Montant FCFA', 'Amount FCFA')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
            />
          </div>
          <input
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder={t('Motif (ex: Répétition Maths 3ème)', 'Label (e.g. Maths tutoring)')}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
          />
          <button
            onClick={() =>
              handleHoldPayment(
                customLabel.trim() || t('Séance Vokam', 'Vokam session'),
                Number(customAmount) || 0,
                60
              )
            }
            className="w-full py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-[#38BDF8] dark:hover:bg-[#7DD3FC] text-white dark:text-[#0C2340] font-bold text-sm shadow transition-colors cursor-pointer"
          >
            {t('Bloquer en attente du cours', 'Hold until lesson completes')}
          </button>
          <p className="text-[11px] text-slate-500">
            {t(
              'Le paiement en ligne passe par SasPay (MTN MoMo, Orange Money ou carte). Cette vue enregistre l’état de garantie (bloqué / libéré / remboursé) pour un suivi transparent.',
              'Online payments go through SasPay (MTN MoMo, Orange Money or card). This view records escrow status (held / released / refunded) for transparent tracking.'
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {t('Forfaits avantageux', 'Value packs')}
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {PACKS.map((pk) => (
              <div
                key={pk.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 flex flex-col justify-between gap-2 bg-slate-50 dark:bg-slate-800/50"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-violet-600">
                    <span>{t(pk.labelFr, pk.labelEn)}</span>
                    <span>{t(pk.bonusFr, pk.bonusEn)}</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {formatFcfa(pk.amount, lang)}
                  </div>
                </div>
                <button
                  onClick={() =>
                    handleHoldPayment(t(pk.labelFr, pk.labelEn), pk.amount, pk.minutes)
                  }
                  className="w-full py-2 rounded-lg bg-blue-600 text-white text-xs font-bold"
                >
                  {t('Choisir ce forfait', 'Select pack')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
          {t('Historique & litiges', 'History & disputes')}
        </h2>
        {payments.length === 0 ? (
          <p className="text-sm text-slate-500">
            {t('Aucun paiement enregistré pour le moment.', 'No payments recorded yet.')}
          </p>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => {
              const meta = statusMeta[p.status] || statusMeta.pending;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{p.label}</div>
                      <div className="text-xs text-slate-500">
                        {p.method.toUpperCase()} • {p.phoneOrRef || '-'}
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${meta.cls}`}>
                      {t(meta.fr, meta.en)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      {t('Bloqué :', 'Held:')} <strong>{formatFcfa(p.amountBlockedXaf, lang)}</strong>
                    </span>
                    <span>
                      {t('Libéré :', 'Released:')} <strong>{formatFcfa(p.amountReleasedXaf, lang)}</strong>
                    </span>
                    <span>
                      {t('Remboursé :', 'Refunded:')} <strong>{formatFcfa(p.amountRefundXaf, lang)}</strong>
                    </span>
                  </div>
                  {p.disputeReason && (
                    <div className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {p.disputeReason}
                    </div>
                  )}
                  {p.adminResolutionNote && (
                    <div className="text-xs text-blue-600 dark:text-blue-400">
                      {t('Décision admin :', 'Admin decision:')} {p.adminResolutionNote}
                    </div>
                  )}
                  {p.status === 'held' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        onClick={() => handleConfirmRelease(p)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        {t('Confirmer et libérer', 'Confirm & release')}
                      </button>
                      <button
                        onClick={() => setDisputeTargetId(p.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-xs font-bold"
                      >
                        {t('Signaler un litige', 'Open dispute')}
                      </button>
                    </div>
                  )}
                  {disputeTargetId === p.id && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        value={disputeText}
                        onChange={(e) => setDisputeText(e.target.value)}
                        placeholder={t('Expliquez le problème...', 'Describe the issue...')}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                      <button
                        onClick={() => handleSubmitDispute(p)}
                        className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold"
                      >
                        {t('Envoyer litige', 'Send dispute')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
