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

function getPublicSasPayLink(): string {
  const raw = (import.meta.env.VITE_SASPAY_PAYMENT_LINK as string | undefined)?.trim() || '';
  return isSafePaymentUrl(raw) ? raw : '';
}

function buildFallbackSasPayUrl(baseUrl: string, input: SasPayCheckoutInput, reference: string): string {
  try {
    const parsed = new URL(baseUrl);
    if (input.amountXaf > 0) parsed.searchParams.set('amount', String(Math.round(input.amountXaf)));
    if (reference) parsed.searchParams.set('reference', reference);
    if (input.label) parsed.searchParams.set('description', input.label.slice(0, 100));
    if (input.customerEmail) parsed.searchParams.set('email', input.customerEmail);
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

export async function fetchSasPayStatus(): Promise<SasPayStatus> {
  const publicLink = getPublicSasPayLink();
  try {
    const res = await fetch('/api/payments/saspay/status');
    if (!res.ok) {
      return {
        configured: Boolean(publicLink),
        hasApiKey: false,
        hasPaymentLink: Boolean(publicLink),
      };
    }
    const data = (await res.json()) as Partial<SasPayStatus>;
    const hasLink = Boolean(data.hasPaymentLink || publicLink);
    return {
      configured: Boolean(data.configured || hasLink),
      hasApiKey: Boolean(data.hasApiKey),
      hasPaymentLink: hasLink,
    };
  } catch {
    return {
      configured: Boolean(publicLink),
      hasApiKey: false,
      hasPaymentLink: Boolean(publicLink),
    };
  }
}

export async function createSasPayCheckout(
  input: SasPayCheckoutInput
): Promise<SasPayCheckoutResult> {
  const reference = input.reference || generateSasPayRef();
  const publicLink = getPublicSasPayLink();

  try {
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
      if (publicLink) {
        return {
          configured: true,
          mode: 'link',
          paymentUrl: buildFallbackSasPayUrl(publicLink, input, reference),
          reference,
          amountXaf: Math.round(input.amountXaf),
        };
      }
      return {
        configured: Boolean(data.configured),
        error:
          data.error ||
          'Le lien de paiement SasPay n’est pas disponible pour le moment.',
      };
    }

    if (!isSafePaymentUrl(data.paymentUrl)) {
      if (publicLink) {
        return {
          configured: true,
          mode: 'link',
          paymentUrl: buildFallbackSasPayUrl(publicLink, input, reference),
          reference,
          amountXaf: Math.round(input.amountXaf),
        };
      }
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
    if (publicLink) {
      return {
        configured: true,
        mode: 'link',
        paymentUrl: buildFallbackSasPayUrl(publicLink, input, reference),
        reference,
        amountXaf: Math.round(input.amountXaf),
      };
    }
    return {
      configured: false,
      error: 'Impossible de contacter le serveur de paiement SasPay.',
    };
  }
}
