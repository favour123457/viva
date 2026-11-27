// Claude (Anthropic API) helper for the Edge Functions. Needs the secret ANTHROPIC_API_KEY.
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.14.0/helpers/beta/zod';
import type { z } from 'npm:zod@4';

import { requireEnv } from './http.ts';

export const MODEL = 'claude-opus-5-5';

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: requireEnv('ANTHROPIC_API_KEY') }));

/**
 * One Claude call that returns JSON matching `schema` (structured outputs, so it can't come back malformed).
 * Server-side fallback is on: if a safety check declines, the API retries on a fallback model in the same call.
 */
export async function askJson<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  effort?: 'low' | 'medium' | 'high';
  maxTokens?: number;
}): Promise<z.infer<S>> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: opts.effort ?? 'high', format: betaZodOutputFormat(opts.schema) },
    system: opts.system,
    messages: [{ role: 'user', content: opts.user }],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error(`Claude declined (${response.stop_details?.category ?? 'unknown reason'})`);
  }
  if (response.stop_reason === 'max_tokens') throw new Error('Claude ran out of output tokens');
  if (!response.parsed_output) throw new Error('Claude returned no structured output');
  return response.parsed_output as z.infer<S>;
}
