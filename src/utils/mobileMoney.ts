import type { MobileMoneyNetwork } from '@/types';

/**
 * Network prefixes (the two digits after the leading `07`).
 * MTN: 076, 077, 078, 079 · Airtel: 070, 074, 075.
 * Numbers on other `07x` prefixes are accepted but not network-checked, so a
 * valid user is never blocked by an out-of-date prefix table.
 */
const NETWORK_PREFIXES: Record<MobileMoneyNetwork, readonly string[]> = {
  MTN: ['76', '77', '78', '79'],
  AIRTEL: ['70', '74', '75'],
};

/**
 * Normalises a Ugandan mobile number to E.164 (`+2567XXXXXXXX`).
 * Accepts `07XXXXXXXX`, `2567XXXXXXXX` and `+2567XXXXXXXX`, with optional
 * spaces, dashes or brackets. Returns `null` for anything else.
 */
export function normalizeUgandanPhone(input: string): string | null {
  const compact = input.trim().replace(/[\s\-().]/g, '');
  const match = /^(?:\+?256|0)(7\d{8})$/.exec(compact);
  return match ? `+256${match[1]}` : null;
}

/** The network a normalised number belongs to, or `null` when unknown. */
export function networkForPhone(normalized: string): MobileMoneyNetwork | null {
  const prefix = normalized.replace(/^\+256/, '').slice(0, 2);
  if (NETWORK_PREFIXES.MTN.includes(prefix)) return 'MTN';
  if (NETWORK_PREFIXES.AIRTEL.includes(prefix)) return 'AIRTEL';
  return null;
}

const NETWORK_LABEL: Record<MobileMoneyNetwork, string> = {
  MTN: 'MTN MoMo',
  AIRTEL: 'Airtel Money',
};

export type PhoneCheck = { ok: true; phone: string } | { ok: false; error: string };

/**
 * Validates a mobile money number, optionally against the chosen network.
 * Only rejects a network mismatch when the prefix clearly belongs to the
 * other network.
 */
export function checkMobileMoneyPhone(input: string, network?: MobileMoneyNetwork): PhoneCheck {
  if (!input.trim()) return { ok: false, error: 'Enter a mobile money number.' };
  const phone = normalizeUgandanPhone(input);
  if (!phone) {
    return { ok: false, error: 'Enter a valid Ugandan mobile number, e.g. 0772 123 456 or +256 772 123 456.' };
  }
  if (network) {
    const actual = networkForPhone(phone);
    if (actual && actual !== network) {
      return {
        ok: false,
        error: `That looks like a ${NETWORK_LABEL[actual]} number. Switch the network or use a ${NETWORK_LABEL[network]} number.`,
      };
    }
  }
  return { ok: true, phone };
}

/**
 * Parses a whole-shilling amount typed by a person. Thousands separators
 * (`1,000`, `1.000`, `1 000`) are accepted; decimals are rejected because
 * UGX has no minor unit in practice. Returns `null` when the input is not a
 * whole amount.
 */
export function parseUgxAmount(input: string): number | null {
  const compact = input.trim().replace(/^UGX/i, '').replace(/[\s\u00a0]/g, '');
  if (!compact) return null;
  let digits: string;
  if (/^\d+$/.test(compact)) {
    digits = compact;
  } else if (/^\d{1,3}(,\d{3})+$/.test(compact) || /^\d{1,3}(\.\d{3})+$/.test(compact)) {
    digits = compact.replace(/[.,]/g, '');
  } else {
    return null;
  }
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}
