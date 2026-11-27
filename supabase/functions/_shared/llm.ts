// LLM helper for the Edge Functions: NVIDIA's free hosted API (build.nvidia.com), OpenAI-compatible.
// Secrets: NVIDIA_API_KEY (required)
//          LLM_MODEL             (optional, default nvidia/nemotron-3-ultra-550b-a55b)
//          LLM_REASONING_EFFORT  (optional: none | medium | high, default medium; set to "" to not send it)
//          LLM_BASE_URL          (optional, default https://integrate.api.nvidia.com/v1)
//
// NVIDIA's hosted models don't document a guaranteed-JSON mode, so we: show the JSON schema in the prompt,
// parse the reply, validate it with zod, and retry once with the validation error if it doesn't match.
import { z } from 'npm:zod@4';

import { requireEnv } from './http.ts';

const BASE_URL = Deno.env.get('LLM_BASE_URL') ?? 'https://integrate.api.nvidia.com/v1';
export const MODEL = Deno.env.get('LLM_MODEL') ?? 'nvidia/nemotron-3-ultra-550b-a55b';
const REASONING = Deno.env.get('LLM_REASONING_EFFORT') ?? 'medium';
const TIMEOUT_MS = 110_000; // Supabase free tier stops a function after ~150 s

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

/** Streams a chat completion and returns the answer text (reasoning tokens are ignored). */
async function chat(messages: Message[]): Promise<string> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${requireEnv('NVIDIA_API_KEY')}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: 0.4, // lower than the default 1.0: marking should be consistent
      top_p: 0.95,
      max_tokens: 16384,
      stream: true,
      ...(REASONING ? { reasoning_effort: REASONING } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok || !res.body) {
    throw new Error(`LLM HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  }

  // Server-sent events: lines like `data: {...}` and finally `data: [DONE]`
  let text = '';
  let buffer = '';
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const data = line.trim();
      if (!data.startsWith('data:')) continue;
      const payload = data.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        text += JSON.parse(payload).choices?.[0]?.delta?.content ?? '';
      } catch {
        // ignore keep-alive / partial lines
      }
    }
  }
  return text;
}

/** Pull the JSON object out of a reply that may include ```json fences or stray text. */
export function extractJson(reply: string): unknown {
  const cleaned = reply.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no JSON object in the reply');
  return JSON.parse(cleaned.slice(start, end + 1));
}

/** One LLM call that returns data matching `schema` (validated; one retry on a bad reply). */
export async function askJson<S extends z.ZodType>(opts: { system: string; user: string; schema: S }): Promise<z.infer<S>> {
  const jsonSchema = JSON.stringify(z.toJSONSchema(opts.schema));
  const messages: Message[] = [
    {
      role: 'system',
      content: `${opts.system}\n\nReply with ONLY one JSON object (no prose, no markdown) matching this JSON Schema:\n${jsonSchema}`,
    },
    { role: 'user', content: opts.user },
  ];

  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await chat(messages);
    try {
      const parsed = opts.schema.safeParse(extractJson(reply));
      if (parsed.success) return parsed.data;
      lastError = z.prettifyError(parsed.error);
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    messages.push(
      { role: 'assistant', content: reply.slice(0, 20_000) },
      { role: 'user', content: `That reply was not valid: ${lastError}\nSend the corrected JSON object only.` },
    );
  }
  throw new Error(`LLM did not return valid JSON: ${lastError}`);
}
