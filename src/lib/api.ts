import { FunctionsHttpError } from '@supabase/supabase-js';

import { getStudent } from '@/lib/student';
import { hasSupabase, supabase } from '@/lib/supabase';

/**
 * Make sure there's a signed-in student in a class: an anonymous Supabase account (no email needed) that joins
 * the class by its code. Name + code come from the join screen (saved on the phone) unless passed in.
 */
export async function ensureStudent(name?: string, classCode?: string) {
  const saved = await getStudent();
  const displayName = name ?? saved?.name ?? 'Student';
  const rawCode = classCode ?? saved?.classCode;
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
  // not in a class yet: they join from the dashboard ("Join your class")
  if (!rawCode) throw new Error('Join your class first: tap “Join your class” on your dashboard.');
  const code = rawCode.trim().toUpperCase();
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

/**
 * Teacher / admin contact details. NOT used to sign in (the wallet is the account): saved in the account's own
 * metadata, which only the person and the server can read (classmates can't see a teacher's email).
 */
export async function saveStaffContact(name: string, email: string) {
  const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim(), contact_email: email.trim() || null } });
  if (error) throw new Error(error.message);
}

export type StaffState = {
  userId: string;
  email: string;
  name: string | null;
  role: 'student' | 'teacher' | 'admin' | null;
  schoolId: string | null;
  classCount: number;
  wallet: string | null; // the Solana wallet this account signed in with
};

/** Where a signed-in staff member is in onboarding (null = not signed in with an email account). */
export async function loadStaffState(): Promise<StaffState | null> {
  if (!hasSupabase) {
    const { demoTeacher, demoClasses } = await import('@/data/mock');
    return { userId: 'demo', email: '', name: demoTeacher.name, role: demoTeacher.role, schoolId: 'demo-school', classCount: demoClasses.length, wallet: null };
  }
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous) return null;
  const { data: profile } = await supabase.from('profiles').select('full_name, role, school_id').eq('id', user.id).maybeSingle();
  const { count } = await supabase.from('classes').select('id', { count: 'exact', head: true }).eq('teacher_id', user.id);
  return {
    userId: user.id,
    email: (user.user_metadata?.contact_email as string | undefined) ?? '',
    name: profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? null,
    role: profile?.role ?? null,
    schoolId: profile?.school_id ?? null,
    classCount: count ?? 0,
    wallet:
      (user.identities ?? [])
        .filter((i) => i.provider === 'web3')
        .map((i) => JSON.stringify(i.identity_data ?? {}).match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)?.[0])
        .find(Boolean) ?? null,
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

export type SchoolOverview = {
  id: string;
  name: string;
  teacherCode: string | null; // only for the school admin
  onchainAddress: string | null;
  staff: { id: string; name: string; role: string; wallet: string | null }[];
  classes: { id: string; name: string; code: string; teacher: string }[];
};

/** The admin's school: name, teacher code, staff and classes (RLS: admins read their school's rows). */
export async function loadSchoolOverview(): Promise<SchoolOverview | null> {
  const { data: rows, error } = await supabase.rpc('my_school_admin');
  if (error) throw new Error(error.message);
  const s = (rows as { id: string; name: string; teacher_code: string; onchain_address: string | null }[])?.[0];
  if (!s) return null;
  const [{ data: staff }, { data: classes }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, role, wallet').eq('school_id', s.id).in('role', ['teacher', 'admin']).order('created_at'),
    supabase.from('classes').select('id, name, join_code, teacher_id').eq('school_id', s.id).order('created_at'),
  ]);
  const nameOf = new Map((staff ?? []).map((p) => [p.id, p.full_name]));
  return {
    id: s.id,
    name: s.name,
    teacherCode: s.teacher_code,
    onchainAddress: s.onchain_address,
    staff: (staff ?? []).map((p) => ({ id: p.id, name: p.full_name, role: p.role, wallet: p.wallet })),
    classes: (classes ?? []).map((c) => ({ id: c.id, name: c.name, code: c.join_code, teacher: nameOf.get(c.teacher_id) ?? 'Teacher' })),
  };
}

export type SchoolDashboard = {
  students: number;
  classes: { id: string; name: string; code: string; teacher: string; students: number; vivas: number; taken: number; passed: number }[];
  recent: { id: string; student: string; viva: string; class: string; score: number | null; passed: boolean | null; status: string; created_at: string }[];
};

/** School-wide numbers for the admin (server function; checks the caller is this school's admin). */
export async function loadSchoolDashboard(): Promise<SchoolDashboard | null> {
  const { data, error } = await supabase.rpc('school_dashboard');
  if (error) throw new Error(error.message);
  return (data as SchoolDashboard | null) ?? null;
}

export async function removeStaff(staffId: string) {
  const { error } = await supabase.rpc('remove_staff', { staff_id: staffId });
  if (error) throw new Error(error.message);
}
