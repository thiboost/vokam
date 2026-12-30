export interface SasPayStatus {
  configured: boolean;
  hasApiKey: boolean;
  hasPaymentLink: boolean;
}

export interface SasPayCheckoutInput {
  amountXaf: number;
  label: string;
  reference?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}

export interface SasPayCheckoutResult {
  configured: boolean;
  mode?: 'api' | 'link';
  paymentUrl?: string;
  reference?: string;
  amountXaf?: number;
  error?: string;
}

export function isSafePaymentUrl(raw: string | undefined | null): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateSasPayRef(prefix = 'SASPAY'): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export async function fetchSasPayStatus(): Promise<SasPayStatus> {
  try {
    const res = await fetch('/api/payments/saspay/status');
    if (!res.ok) {
      return { configured: false, hasApiKey: false, hasPaymentLink: false };
    }
    const data = (await res.json()) as Partial<SasPayStatus>;
    return {
      configured: Boolean(data.configured),
      hasApiKey: Boolean(data.hasApiKey),
      hasPaymentLink: Boolean(data.hasPaymentLink),
    };
  } catch {
    return { configured: false, hasApiKey: false, hasPaymentLink: false };
  }
}

export async function createSasPayCheckout(
  input: SasPayCheckoutInput
): Promise<SasPayCheckoutResult> {
  try {
    const reference = input.reference || generateSasPayRef();
    const res = await fetch('/api/payments/saspay/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amountXaf: Math.round(input.amountXaf),
        label: input.label,
        reference,
        customerName: input.customerName || '',
        customerEmail: input.customerEmail || '',
        customerPhone: input.customerPhone || '',
        returnUrl: typeof window !== 'undefined' ? window.location.href : '',
      }),
    });

    const data = (await res.json().catch(() => ({}))) as SasPayCheckoutResult;
    if (!res.ok) {
      return {
        configured: Boolean(data.configured),
        error:
          data.error ||
          'Le lien de paiement SasPay n’est pas disponible pour le moment.',
      };
    }

    if (!isSafePaymentUrl(data.paymentUrl)) {
      return {
        configured: true,
        error: 'L’URL de paiement retournée par SasPay est invalide.',
      };
    }

    return {
      configured: true,
      mode: data.mode,
      paymentUrl: data.paymentUrl,
      reference: data.reference || reference,
      amountXaf: data.amountXaf || Math.round(input.amountXaf),
    };
  } catch {
    return {
      configured: false,
      error: 'Impossible de contacter le serveur de paiement SasPay.',
    };
  }
}
