// Canonical transcript + SHA-256 fingerprint.
//
// The SAME algorithm must run wherever the hash is checked (the Verify page recomputes it in Phase 3):
//   transcript = [{ role: 'agent' | 'user', t: <seconds into call, integer>, text: <string> }, ...]
//   canonical  = JSON with object keys sorted alphabetically at every level, no whitespace
//   hash       = lowercase hex SHA-256 of the UTF-8 bytes of `canonical`
// Sorting keys matters: Postgres jsonb reorders keys, so plain JSON.stringify would not be reproducible.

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

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** ElevenLabs transcript items → our canonical turns (drops empty/tool-only turns). */
export function toTurns(items: { role: string; message?: string | null; time_in_call_secs?: number }[]): Turn[] {
  return items
    .filter((i) => (i.role === 'agent' || i.role === 'user') && typeof i.message === 'string' && i.message.trim())
    .map((i) => ({
      role: i.role as Turn['role'],
      t: Math.round(i.time_in_call_secs ?? 0),
      text: i.message!.trim(),
    }));
}

export const transcriptHash = (turns: Turn[]) => sha256Hex(canonicalJson(turns));
