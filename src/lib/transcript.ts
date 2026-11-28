/**
 * Canonical transcript + SHA-256: an exact copy of supabase/functions/_shared/transcript.ts.
 * The Verify screen recomputes the hash on the phone and compares it with the one stored on Solana.
 *   canonical = JSON with keys sorted at every level, no whitespace; hash = lowercase hex SHA-256 of UTF-8 bytes.
 * Uses @noble/hashes (pure JS) so it works in any build of the app.
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export type Turn = { role: 'agent' | 'user'; t: number; text: string };

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .filter((k) => obj[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export const sha256Hex = (text: string) => bytesToHex(sha256(utf8ToBytes(text)));
export const transcriptHash = (turns: Turn[]) => sha256Hex(canonicalJson(turns));
