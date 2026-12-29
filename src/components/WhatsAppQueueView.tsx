import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  Phone,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatTimeOnly, isValidWhatsappPhone } from '../lib/vokamConfig';
import {
  getRecipientWhatsappHref,
  updateWhatsAppQueue,
} from '../lib/whatsappQueueService';
import type { WhatsAppQueue, WhatsAppQueueRecipient } from '../types/vokam';

interface WhatsAppQueueViewProps {
  queue: WhatsAppQueue;
  onQueueChange: (updated: WhatsAppQueue) => void;
  onFinish: () => void;
  allQueues?: WhatsAppQueue[];
  onSelectQueue?: (q: WhatsAppQueue) => void;
}

export function WhatsAppQueueView({
  queue,
  onQueueChange,
  onFinish,
  allQueues = [],
  onSelectQueue,
}: WhatsAppQueueViewProps) {
  const { lang, t } = useLanguage();
  const [awaitingConfirmId, setAwaitingConfirmId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const total = queue.recipients.length;
  const sentCount = queue.recipients.filter((r) => r.status === 'sent').length;
  const progressPct = total > 0 ? Math.round((sentCount / total) * 100) : 100;

  // Pick next recipient: first pending or in_progress, then any to_handle
  const nextRecipient: WhatsAppQueueRecipient | undefined =
    queue.recipients.find((r) => r.status === 'in_progress') ||
    queue.recipients.find((r) => r.status === 'pending') ||
    queue.recipients.find((r) => r.status === 'to_handle');

  const awaitingRecipient = queue.recipients.find((r) => r.id === awaitingConfirmId);

  // Detect return from WhatsApp tab/app via visibilitychange
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const active = queue.recipients.find((r) => r.status === 'in_progress');
        if (active) setAwaitingConfirmId(active.id);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [queue.recipients]);

  const mutateRecipient = async (
    recipientId: string,
    patch: Partial<WhatsAppQueueRecipient>
  ) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const nextRecipients = queue.recipients.map((r) =>
        r.id === recipientId ? { ...r, ...patch } : r
      );
      const updated = await updateWhatsAppQueue({ ...queue, recipients: nextRecipients });
      onQueueChange(updated);
    } catch {
      setErrorMsg(
        t(
          'Impossible de sauvegarder l’état de l’envoi. Vérifiez votre connexion.',
          'Could not save sending status. Check your connection.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenWhatsApp = async (recipient: WhatsAppQueueRecipient) => {
    const href = getRecipientWhatsappHref(recipient);
    await mutateRecipient(recipient.id, { status: 'in_progress' });
    setAwaitingConfirmId(recipient.id);
    // Open wa.me using anchor click (compatible with mobile WhatsApp app)
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleConfirmSent = async (recipientId: string) => {
    await mutateRecipient(recipientId, { status: 'sent', sentAt: Date.now() });
    setAwaitingConfirmId(null);
  };

  const handleNotSent = async (recipientId: string) => {
    await mutateRecipient(recipientId, { status: 'pending', sentAt: null });
    setAwaitingConfirmId(null);
  };

  const handleSkip = async (recipientId: string) => {
    await mutateRecipient(recipientId, {
      status: 'to_handle',
      skipReason: t('Passé pour plus tard', 'Skipped for later'),
    });
    setAwaitingConfirmId(null);
  };

  const handleCopyMessage = async (recipient: WhatsAppQueueRecipient) => {
    try {
      await navigator.clipboard.writeText(recipient.message);
      setCopiedId(recipient.id);
      setTimeout(() => setCopiedId((prev) => (prev === recipient.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (total === 0 || sentCount === total) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4 text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-11 h-11" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-white">
            {t(`${sentCount} sur ${total} envoyées`, `${sentCount} of ${total} sent`)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t(
              'Tous les messages personnalisés de cette file ont été traités. Merci pour votre suivi.',
              'All personalized messages in this queue have been processed. Thank you for following up.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onFinish}
          className="w-full sm:w-auto min-h-[52px] px-8 py-3 rounded-2xl bg-[#0D1B32] hover:bg-[#163E8A] dark:bg-[#E5A93C] dark:hover:bg-[#f0b952] text-[#FAF9F5] dark:text-[#0D1B32] text-base font-bold transition-colors cursor-pointer"
        >
          {t("Retour à l'accueil", 'Back to home')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-8">
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {/* Header + Progress bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('Retour', 'Back')}
          </button>
          <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
            {t("File d'envoi", 'Sending queue')}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white">
              {t(
                `Preuves à envoyer : ${sentCount} sur ${total}`,
                `Reports to send: ${sentCount} of ${total}`
              )}
            </h1>
            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {progressPct}%
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{queue.title}</p>
          <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-green-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t(
              'Mode manuel gratuit : un message personnalisé par parent, jamais de groupe ni de diffusion.',
              'Free manual mode: one personalized message per parent, never broadcast or group lists.'
            )}
          </p>
        </div>

        {allQueues.length > 1 && onSelectQueue && (
          <div className="flex gap-2 overflow-x-auto pt-1">
            {allQueues.slice(0, 5).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelectQueue(q)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  q.id === queue.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {q.title.slice(0, 24)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Banner when returning from WhatsApp */}
      {awaitingRecipient && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-400 dark:border-emerald-700 rounded-2xl p-5 space-y-3 animate-fade-in-up">
          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
            {t(
              `Avez-vous bien envoyé le message à ${awaitingRecipient.parentLabel} ?`,
              `Did you finish sending the message to ${awaitingRecipient.parentLabel}?`
            )}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmSent(awaitingRecipient.id)}
              className="min-h-[52px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-5 h-5" />
              {t("C'est envoyé, suivant", 'Sent, next')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleNotSent(awaitingRecipient.id)}
              className="min-h-[52px] px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {t("Ce n'est pas parti", 'It did not send')}
            </button>
          </div>
        </div>
      )}

      {/* Single HUGE green CTA button for the next parent */}
      {nextRecipient && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              {t('Prochain destinataire', 'Next recipient')}
            </span>
            <span className="font-mono text-slate-600 dark:text-slate-300">
              {nextRecipient.phone || t('Numéro manquant', 'Missing phone')} ·{' '}
              {nextRecipient.parentLang.toUpperCase()}
            </span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleOpenWhatsApp(nextRecipient)}
            className="w-full min-h-[72px] px-6 py-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] active:scale-[0.99] text-white text-lg sm:text-xl font-extrabold shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-3 cursor-pointer transition-all"
          >
            <MessageCircle className="w-7 h-7 shrink-0" />
            <span>
              {t(`Envoyer à ${nextRecipient.parentLabel}`, `Send to ${nextRecipient.parentLabel}`)}
            </span>
          </button>

          {/* Preview message */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto">
            {nextRecipient.message}
          </div>

          {/* Secondary actions: Skip, Copy SMS, Call parent */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSkip(nextRecipient.id)}
              className="min-h-[44px] px-2 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <SkipForward className="w-4 h-4 shrink-0" />
              <span>{t('Passer', 'Skip')}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyMessage(nextRecipient)}
              className="min-h-[44px] px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              {copiedId === nextRecipient.id ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" />
              )}
              <span>{copiedId === nextRecipient.id ? t('Copié', 'Copied') : t('Copier', 'Copy SMS')}</span>
            </button>

            <a
              href={nextRecipient.phone ? `tel:${nextRecipient.phone}` : undefined}
              className={`min-h-[44px] px-2 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center justify-center gap-1 ${
                !nextRecipient.phone ? 'opacity-40 pointer-events-none' : ''
              }`}
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>{t('Appeler', 'Call')}</span>
            </a>
          </div>

          {!isValidWhatsappPhone(nextRecipient.phone) && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t(
                'Numéro invalide ou absent : copiez le message pour SMS ou appelez le parent.',
                'Invalid or missing phone: copy the message for SMS or call the parent.'
              )}
            </p>
          )}
        </div>
      )}

      {/* Full Recipients List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
        {queue.recipients.map((r) => {
          const isSent = r.status === 'sent';
          const isToHandle = r.status === 'to_handle';
          const isInProgress = r.status === 'in_progress';

          return (
            <div
              key={r.id}
              className={`p-4 flex items-center justify-between gap-3 ${
                isSent ? 'opacity-60 bg-slate-50/70 dark:bg-slate-800/30' : ''
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <p
                  className={`text-sm font-semibold truncate ${
                    isSent
                      ? 'text-slate-500 dark:text-slate-400 line-through'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {r.parentLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {r.studentName} · {r.phone || t('Sans numéro', 'No phone')}
                  {r.sentAt ? ` · ${formatTimeOnly(r.sentAt, lang)}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isSent ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    {t('Envoyé', 'Sent')}
                  </span>
                ) : isToHandle ? (
                  <button
                    type="button"
                    onClick={() => void handleOpenWhatsApp(r)}
                    className="px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    {t('À traiter', 'To handle')}
                  </button>
                ) : isInProgress ? (
                  <button
                    type="button"
                    onClick={() => void handleConfirmSent(r.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t('Marquer envoyé', 'Mark sent')}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t('En attente', 'Pending')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
