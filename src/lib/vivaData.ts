import { useCallback, useEffect, useState } from 'react';

import { callFunction } from '@/lib/api';
import { hasSupabase, supabase } from '@/lib/supabase';

// ---------- student: result of one attempt ----------

export type GradeResult = {
  status: string;
  score: number | null;
  passed: boolean | null;
  breakdown: { accuracy: number; depth: number; clarity: number; topics?: { topic: string; score: number }[] } | null;
  feedback: string | null;
  transcript_hash: string | null;
  title?: string;
  reward_usdc?: number | null;
  onchain_tx?: string | null;
  onchain_viva?: string; // Viva account on Solana (for claim_reward)
  onchain_result?: string; // Result account on Solana
  reason?: string; // status "failed": why (e.g. "examiner_unavailable: …")
};

const POLL_MS = 4000;
const MAX_POLLS = 45; // ~3 minutes: ElevenLabs needs a little time to finish processing the call
const MAX_ERRORS = 3;
const CHAIN_POLLS = 15; // after the score arrives, keep asking ~1 min for the Solana record (written in the background)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Asks grade-viva until the attempt is graded. grade-viva does the work on the first call that finds the
 * conversation ready; later calls just return the saved result.
 */
export function useAttemptResult(attemptId?: string) {
  const enabled = hasSupabase && !!attemptId;
  const [result, setResult] = useState<GradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      let errors = 0;
      let chainPolls = 0;
      for (let i = 0; i < MAX_POLLS + CHAIN_POLLS && !cancelled; i++) {
        try {
          const r = await callFunction<GradeResult>('grade-viva', { attempt_id: attemptId });
          if (r.status !== 'pending' && r.status !== 'grading') {
            if (!cancelled) {
              setResult(r);
              setLoading(false); // show the score now; the Solana link fills in when it lands
            }
            if (r.onchain_tx || ++chainPolls > CHAIN_POLLS) break;
          } else if (i >= MAX_POLLS) {
            break;
          }
        } catch (e) {
          if (++errors >= MAX_ERRORS) {
            if (!cancelled) setError(e instanceof Error ? e.message : String(e));
            break;
          }
        }
        await wait(POLL_MS);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, attemptId]);

  return { enabled, loading, result, error };
}

// ---------- teacher: class overview ----------

export type ClassAttempt = {
  id: string;
  studentName: string;
  status: string;
  score: number | null;
  passed: boolean | null;
  needsReview: boolean;
  reviewReasons: string[];
  feedback: string | null;
};

export type TeacherClassData = {
  className: string;
  vivaTitle: string | null;
  members: number;
  rewardUsdc: number;
  attempts: ClassAttempt[];
};

type AttemptRow = {
  id: string;
  student_id: string;
  status: string;
  score: number | null;
  passed: boolean | null;
  needs_review: boolean;
  review_reasons: string[] | null;
  feedback: string | null;
  profiles: { full_name: string } | null;
};

export async function loadTeacherClass(classId?: string | null): Promise<TeacherClassData | null> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;

  let q = supabase.from('classes').select('id, name').eq('teacher_id', userData.user.id);
  if (classId) q = q.eq('id', classId);
  const { data: classes, error: cErr } = await q.order('created_at').limit(1);
  if (cErr) throw new Error(cErr.message);
  const cls = classes?.[0];
  if (!cls) return null;

  const [{ count }, { data: vivas }] = await Promise.all([
    supabase.from('class_members').select('student_id', { count: 'exact', head: true }).eq('class_id', cls.id),
    supabase
      .from('vivas')
      .select('id, title, reward_usdc')
      .eq('class_id', cls.id)
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  const viva = vivas?.[0];

  let attempts: ClassAttempt[] = [];
  if (viva) {
    const { data, error } = await supabase
      .from('viva_attempts')
      .select('id, student_id, status, score, passed, needs_review, review_reasons, feedback, profiles(full_name)')
      .eq('viva_id', viva.id)
      .neq('status', 'abandoned')
      .order('created_at', { ascending: false })
      .returns<AttemptRow[]>();
    if (error) throw new Error(error.message);
    // newest attempt per student
    const seen = new Set<string>();
    attempts = (data ?? [])
      .filter((a) => (seen.has(a.student_id) ? false : (seen.add(a.student_id), true)))
      .map((a) => ({
        id: a.id,
        studentName: a.profiles?.full_name ?? 'Student',
        status: a.status,
        score: a.score,
        passed: a.passed,
        needsReview: a.needs_review,
        reviewReasons: a.review_reasons ?? [],
        feedback: a.feedback,
      }));
  }

  return {
    className: cls.name,
    vivaTitle: viva?.title ?? null,
    members: count ?? 0,
    rewardUsdc: Number(viva?.reward_usdc ?? 0),
    attempts,
  };
}

/** Load-on-mount helper with a reload function. */
export function useLoader<T>(load: () => Promise<T>, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await load());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [load]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (enabled) void reload();
  }, [enabled, reload]);
  return { data, error, loading, reload };
}

// ---------- student dashboard: their class + the newest published viva ----------

export type StudentHomeData = {
  className: string;
  schoolName: string | null;
  viva: { id: string; title: string; minutes: number; passMark: number; rewardUsdc: number; dueAt: string | null } | null;
  taken: boolean; // already has a finished attempt on that viva
};

export async function loadStudentHome(classId?: string | null): Promise<StudentHomeData | null> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data: m } = await supabase.from('class_members').select('class_id, joined_at').eq('student_id', uid).order('joined_at', { ascending: false });
  const all = (m ?? []).map((r) => r.class_id);
  const classIds = classId && all.includes(classId) ? [classId] : all.slice(0, 1);
  if (!classIds.length) return null;
  const [{ data: cls }, { data: vivas }] = await Promise.all([
    supabase.from('classes').select('id, name, school_id').eq('id', classIds[0]).maybeSingle(),
    supabase
      .from('vivas')
      .select('id, title, minutes, pass_mark, reward_usdc, due_at')
      .in('class_id', classIds)
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  const { data: school } = cls?.school_id
    ? await supabase.from('schools').select('name').eq('id', cls.school_id).maybeSingle()
    : { data: null };
  const v = vivas?.[0];
  let taken = false;
  if (v) {
    const { count } = await supabase
      .from('viva_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('viva_id', v.id)
      .eq('student_id', uid)
      .in('status', ['submitted', 'grading', 'graded', 'needs_review', 'overridden']);
    taken = (count ?? 0) > 0;
  }
  return {
    className: cls?.name ?? 'Your class',
    schoolName: school?.name ?? null,
    viva: v
      ? { id: v.id, title: v.title, minutes: v.minutes, passMark: v.pass_mark, rewardUsdc: Number(v.reward_usdc ?? 0), dueAt: v.due_at }
      : null,
    taken,
  };
}

// ---------- student progress: attempts (Supabase) + badges / points (Solana) ----------

export type StudentProgress = {
  attempts: { id: string; title: string; score: number | null; passed: boolean | null; status: string; at: string }[];
  passed: number;
  best: number | null;
  points: number; // VIVA points in the wallet (Token-2022)
  usdc: number;
  badges: { mint: string; name: string }[]; // soulbound badges in the wallet
  wallet: string | null;
};

export async function loadStudentProgress(): Promise<StudentProgress> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  const { data: rows } = uid
    ? await supabase
        .from('viva_attempts')
        .select('id, score, passed, status, created_at, vivas(title)')
        .eq('student_id', uid)
        .in('status', ['graded', 'overridden', 'needs_review'])
        .order('created_at', { ascending: false })
        .limit(50)
    : { data: [] };
  const attempts = (rows ?? []).map((r) => ({
    id: r.id as string,
    title: ((r.vivas as unknown as { title?: string } | null)?.title ?? 'Viva') as string,
    score: r.score as number | null,
    passed: r.passed as boolean | null,
    status: r.status as string,
    at: r.created_at as string,
  }));
  const { getSavedWallet, loadHoldings } = await import('@/lib/wallet');
  const wallet = (await getSavedWallet())?.address ?? null;
  const holdings = wallet ? await loadHoldings(wallet).catch(() => null) : null;
  const scores = attempts.map((a) => a.score).filter((s): s is number => s != null);
  return {
    attempts,
    passed: attempts.filter((a) => a.passed).length,
    best: scores.length ? Math.max(...scores) : null,
    points: holdings?.points ?? 0,
    usdc: holdings?.usdc ?? 0,
    badges: holdings?.badges ?? [],
    wallet,
  };
}

// ---------- student schedule: published vivas (+ due dates) and class events ----------

export type ScheduleEntry = {
  id: string;
  at: Date | null; // null = open now, no due date
  title: string;
  sub: string;
  tag?: string;
  kind: 'viva' | 'event';
  taken?: boolean;
};

export async function loadSchedule(): Promise<ScheduleEntry[]> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return [];
  const { data: m } = await supabase.from('class_members').select('class_id').eq('student_id', uid);
  const classIds = (m ?? []).map((r) => r.class_id);
  if (!classIds.length) return [];
  const [{ data: vivas }, { data: events }, { data: mine }] = await Promise.all([
    supabase.from('vivas').select('id, title, minutes, pass_mark, reward_usdc, due_at').in('class_id', classIds).eq('published', true),
    supabase.from('events').select('id, title, kind, starts_at').in('class_id', classIds),
    supabase.from('viva_attempts').select('viva_id').eq('student_id', uid).in('status', ['submitted', 'grading', 'graded', 'needs_review', 'overridden']),
  ]);
  const taken = new Set((mine ?? []).map((a) => a.viva_id));
  const out: ScheduleEntry[] = (vivas ?? []).map((v) => ({
    id: v.id,
    at: v.due_at ? new Date(v.due_at) : null,
    title: v.title,
    sub: taken.has(v.id)
      ? 'Taken · see your result'
      : `${v.minutes}-minute viva · pass mark ${v.pass_mark}%${v.due_at ? ' · closes today' : ' · open now'}`,
    tag: Number(v.reward_usdc) > 0 ? `${Number(v.reward_usdc)} USDC` : undefined,
    kind: 'viva',
    taken: taken.has(v.id),
  }));
  for (const e of events ?? []) {
    out.push({ id: e.id, at: new Date(e.starts_at), title: e.title, sub: e.kind === 'study_group' ? 'Study group' : 'Class', kind: 'event' });
  }
  return out;
}
