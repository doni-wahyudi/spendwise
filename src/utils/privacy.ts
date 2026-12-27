/**
 * Privacy utilities: SHA-256 PIN hashing & balance masking.
 */

export const MASKED_AMOUNT = 'Rp ••••••';

export function maskAmount(formatted: string, hideBalances: boolean): string {
    return hideBalances ? MASKED_AMOUNT : formatted;
}

/**
 * Computes a salted SHA-256 hex digest of a numeric PIN using Web Crypto.
 * Falls back to a deterministic hash only if SubtleCrypto is unavailable.
 */
export async function hashPin(pin: string): Promise<string> {
    const salted = `spendwise-pin-v1:${pin}`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(salted);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    }

    // Fallback deterministic hash for insecure non-HTTPS test contexts
    let h = 2166136261;
    for (let i = 0; i < salted.length; i++) {
        h ^= salted.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return `fnv-${(h >>> 0).toString(16)}`;
}
