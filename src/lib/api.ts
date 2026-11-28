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
  // A teacher / admin signed in on this (shared) phone must not take the exam as themselves.
  // Students who signed in with their wallet stay signed in.
  if (data.session && !data.session.user.is_anonymous) {
    const { data: p } = await supabase.from('profiles').select('role').eq('id', data.session.user.id).maybeSingle();
    if (p?.role === 'teacher' || p?.role === 'admin') {
      await supabase.auth.signOut();
      signedIn = false;
    }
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

/** Staff (teacher / school admin) sign-in with email + password. Their role comes from their profile. */
export async function signInStaff(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
}

/**
 * Create a staff account. Returns false when Supabase wants the email confirmed first
 * (Authentication → Email → "Confirm email" is on): the user signs in after clicking the link.
 */
export async function signUpStaff(email: string, password: string, fullName: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: fullName.trim() } },
  });
  if (error) throw new Error(error.message);
  return !!data.session;
}

export type StaffState = {
  userId: string;
  email: string;
  name: string | null;
  role: 'student' | 'teacher' | 'admin' | null;
  schoolId: string | null;
  classCount: number;
};

/** Where a signed-in staff member is in onboarding (null = not signed in with an email account). */
export async function loadStaffState(): Promise<StaffState | null> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous) return null;
  const { data: profile } = await supabase.from('profiles').select('full_name, role, school_id').eq('id', user.id).maybeSingle();
  const { count } = await supabase.from('classes').select('id', { count: 'exact', head: true }).eq('teacher_id', user.id);
  return {
    userId: user.id,
    email: user.email ?? '',
    name: profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? null,
    role: profile?.role ?? null,
    schoolId: profile?.school_id ?? null,
    classCount: count ?? 0,
  };
}

export async function joinSchool(code: string, name: string) {
  const { error } = await supabase.rpc('join_school', { code: code.trim().toUpperCase(), teacher_name: name.trim() });
  if (error) throw new Error(error.message);
}

export async function registerSchool(schoolName: string, adminName: string): Promise<{ school_id: string; teacher_code: string }> {
  const { data, error } = await supabase.rpc('register_school', { school_name: schoolName.trim(), admin_name: adminName.trim() });
  if (error) throw new Error(error.message);
  return (data as { school_id: string; teacher_code: string }[])[0];
}

export async function createClass(name: string): Promise<{ class_id: string; join_code: string }> {
  const { data, error } = await supabase.rpc('create_class', { class_name: name.trim() });
  if (error) throw new Error(error.message);
  return (data as { class_id: string; join_code: string }[])[0];
}

export const signOut = () => supabase.auth.signOut();
