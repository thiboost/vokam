import React, { useState } from 'react';
import { ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { createSasPayCheckout, generateSasPayRef } from '../lib/saspayClient';
import { formatXaf } from '../lib/billingService';

interface SasPayCheckoutButtonProps {
  amountXaf: number;
  label: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  buttonLabel?: string;
  onReferenceReady?: (ref: string, paymentUrl: string) => void;
  compact?: boolean;
}

export function SasPayCheckoutButton({
  amountXaf,
  label,
  customerName = '',
  customerEmail = '',
  customerPhone = '',
  buttonLabel,
  onReferenceReady,
  compact = false,
}: SasPayCheckoutButtonProps) {
  const [loading, setLoading] = useState(false);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [refCode, setRefCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePrepare = async () => {
    setLoading(true);
    setErrorMsg(null);
    const reference = generateSasPayRef('SASPAY');
    const result = await createSasPayCheckout({
      amountXaf,
      label,
      reference,
      customerName,
      customerEmail,
      customerPhone,
    });
    setLoading(false);

    if (result.paymentUrl && result.reference) {
      setPaymentUrl(result.paymentUrl);
      setRefCode(result.reference);
      onReferenceReady?.(result.reference, result.paymentUrl);
    } else {
      setErrorMsg(
        result.error ||
          'Le lien de paiement SasPay n’est pas encore disponible. Contactez l’administrateur.'
      );
    }
  };

  if (paymentUrl) {
    return (
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Lien SasPay prêt · {formatXaf(amountXaf)}
          </span>
          {refCode && <span className="font-mono text-[11px]">{refCode}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold transition-colors"
          >
            Ouvrir la page SasPay
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => {
              setPaymentUrl(null);
              void handlePrepare();
            }}
            className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
          >
            Régénérer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={loading || amountXaf < 100}
        onClick={() => void handlePrepare()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-bold transition-colors cursor-pointer ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ShieldCheck className="w-4 h-4" />
        )}
        <span>
          {buttonLabel || `Payer via SasPay · ${formatXaf(amountXaf)}`}
        </span>
      </button>
      {errorMsg && (
        <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
