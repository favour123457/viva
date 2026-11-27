import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

/** Class the demo student joins. Phase 3 replaces this with real sign-in (Solana wallet). */
const DEMO_CLASS_CODE = process.env.EXPO_PUBLIC_DEMO_CLASS_CODE ?? 'DEMO01';

/**
 * Make sure there's a signed-in student in a class.
 * For now: an anonymous Supabase account (no email) that joins the demo class by code.
 */
export async function ensureStudent(displayName: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw new Error(`Sign-in failed: ${error.message}`);
  }
  const { error } = await supabase.rpc('join_class', { code: DEMO_CLASS_CODE, display_name: displayName });
  if (error) throw new Error(`Could not join class ${DEMO_CLASS_CODE}: ${error.message}`);
}

/** Call a Supabase Edge Function and turn its `{ error }` body into a readable Error. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null);
      throw new Error(payload?.error ?? payload?.message ?? `${name} failed (${error.context.status})`);
    }
    throw new Error(`${name}: ${error.message}`);
  }
  return data as T;
}
