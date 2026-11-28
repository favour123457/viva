import { FunctionsHttpError } from '@supabase/supabase-js';

import { DEMO_CLASS_CODE, getStudent } from '@/lib/student';
import { supabase } from '@/lib/supabase';

/**
 * Make sure there's a signed-in student in a class: an anonymous Supabase account (no email needed) that joins
 * the class by its code. Name + code come from the join screen (saved on the phone) unless passed in.
 */
export async function ensureStudent(name?: string, classCode?: string) {
  const saved = await getStudent();
  const displayName = name ?? saved?.name ?? 'Student';
  const code = (classCode ?? saved?.classCode ?? DEMO_CLASS_CODE).trim().toUpperCase();
  const { data } = await supabase.auth.getSession();
  let signedIn = !!data.session;
  // A teacher signed in on this (demo) phone must not take the exam as themselves.
  if (data.session && !data.session.user.is_anonymous) {
    await supabase.auth.signOut();
    signedIn = false;
  }
  if (!signedIn) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw new Error(`Sign-in failed: ${error.message}`);
  }
  const { error } = await supabase.rpc('join_class', { code, display_name: displayName });
  if (error) throw new Error(error.message.startsWith('No class') ? error.message : `Could not join class ${code}: ${error.message}`);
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

/** The signed-in user's role, or null if signed out / no profile. */
export async function currentRole(): Promise<'student' | 'teacher' | 'admin' | null> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  return profile?.role ?? null;
}

/** Teacher sign-in (email + password, created in Supabase → Authentication). Phase 3 → wallet sign-in. */
export async function signInTeacher(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
  const role = await currentRole();
  if (role !== 'teacher' && role !== 'admin') {
    await supabase.auth.signOut();
    throw new Error('This account is not a teacher.');
  }
}
