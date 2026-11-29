/**
 * Teacher side: the teacher's classes, which class is selected (remembered on the phone and shared by every
 * teacher screen), vivas, due dates and class events. All reads/writes go through Supabase RLS:
 * teachers can only see and change their own classes.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { demoClasses, demoEvents, demoVivas } from '@/data/mock';
import { hasSupabase, supabase } from '@/lib/supabase';

export type TeacherClassItem = { id: string; name: string; code: string; members: number };

export async function loadTeacherClasses(): Promise<TeacherClassItem[]> {
  if (!hasSupabase) return demoClasses;
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return [];
  const { data, error } = await supabase.from('classes').select('id, name, join_code').eq('teacher_id', uid).order('created_at');
  if (error) throw new Error(error.message);
  return Promise.all(
    (data ?? []).map(async (c) => {
      const { count } = await supabase.from('class_members').select('student_id', { count: 'exact', head: true }).eq('class_id', c.id);
      return { id: c.id, name: c.name, code: c.join_code, members: count ?? 0 };
    }),
  );
}

// ---------- the selected class (one choice shared by all teacher screens) ----------

const KEY = 'viva.teacher.class';
let selected: string | null = null;
const listeners = new Set<(id: string | null) => void>();

export async function getSelectedClassId() {
  if (selected) return selected;
  try {
    selected = await AsyncStorage.getItem(KEY);
  } catch {
    selected = null;
  }
  return selected;
}

export function selectClass(id: string) {
  selected = id;
  AsyncStorage.setItem(KEY, id).catch(() => {});
  listeners.forEach((l) => l(id));
}

/** The teacher's classes + the selected one (falls back to the first class). */
export function useTeacherClasses() {
  const [classes, setClasses] = useState<TeacherClassItem[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(selected);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback(([list, saved]: [TeacherClassItem[], string | null]) => {
    setClasses(list);
    setSelectedId(list.some((c) => c.id === saved) ? saved : (list[0]?.id ?? null));
    setError(null);
  }, []);
  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setClasses([]);
  }, []);
  const reload = useCallback(
    () => Promise.all([loadTeacherClasses(), getSelectedClassId()]).then(apply, fail),
    [apply, fail],
  );

  useEffect(() => {
    Promise.all([loadTeacherClasses(), getSelectedClassId()]).then(apply, fail);
    const l = (id: string | null) => setSelectedId(id);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [apply, fail]);

  const current = classes?.find((c) => c.id === selectedId) ?? null;
  return { classes, current, select: selectClass, reload, error };
}

// ---------- vivas, due dates, events ----------

export type ClassViva = {
  id: string;
  title: string;
  published: boolean;
  dueAt: string | null;
  minutes: number;
  passMark: number;
  rewardUsdc: number;
};

export async function loadClassVivas(classId: string): Promise<ClassViva[]> {
  if (!hasSupabase) return demoVivas[classId] ?? [];
  const { data, error } = await supabase
    .from('vivas')
    .select('id, title, published, due_at, minutes, pass_mark, reward_usdc')
    .eq('class_id', classId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => ({
    id: v.id,
    title: v.title,
    published: !!v.published,
    dueAt: v.due_at,
    minutes: v.minutes,
    passMark: v.pass_mark,
    rewardUsdc: Number(v.reward_usdc ?? 0),
  }));
}

export async function setVivaDue(vivaId: string, dueAt: Date | null) {
  if (!hasSupabase) {
    for (const list of Object.values(demoVivas)) for (const v of list) if (v.id === vivaId) v.dueAt = dueAt ? dueAt.toISOString() : null;
    return;
  }
  const { error } = await supabase.from('vivas').update({ due_at: dueAt ? dueAt.toISOString() : null }).eq('id', vivaId);
  if (error) throw new Error(error.message);
}

export type ClassEvent = { id: string; title: string; kind: string; startsAt: string };

export async function loadClassEvents(classId: string): Promise<ClassEvent[]> {
  if (!hasSupabase) return demoEvents[classId] ?? [];
  const { data, error } = await supabase
    .from('events')
    .select('id, title, kind, starts_at')
    .eq('class_id', classId)
    .gte('starts_at', new Date(Date.now() - 86_400_000).toISOString())
    .order('starts_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((e) => ({ id: e.id, title: e.title, kind: e.kind, startsAt: e.starts_at }));
}

export async function addClassEvent(classId: string, title: string, kind: string, startsAt: Date) {
  if (!hasSupabase) {
    (demoEvents[classId] ??= []).push({ id: `demo-e${Date.now()}`, title: title.trim(), kind, startsAt: startsAt.toISOString() });
    return;
  }
  const { error } = await supabase.from('events').insert({ class_id: classId, title: title.trim(), kind, starts_at: startsAt.toISOString() });
  if (error) throw new Error(error.message);
}

export async function deleteClassEvent(id: string) {
  if (!hasSupabase) {
    for (const k of Object.keys(demoEvents)) demoEvents[k] = demoEvents[k].filter((e) => e.id !== id);
    return;
  }
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** Quick date choices (no native date picker needed): day offset + hour (+ minute). */
export function atDay(offsetDays: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** "14:30" / "9:05" → [14, 30]; null if it isn't a valid 24-hour time. */
export function parseTime(text: string): [number, number] | null {
  const m = text.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? [h, min] : null;
}

/** "25/12" or "25/12/2026" → days from today (null if invalid or in the past). */
export function parseDayOffset(text: string): number | null {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
  if (!m) return null;
  const now = new Date();
  const d = new Date(m[3] ? Number(m[3]) : now.getFullYear(), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1])) return null; // e.g. 31/02
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!m[3] && d < today) d.setFullYear(d.getFullYear() + 1); // "05/01" in December = next year
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  return days >= 0 ? days : null;
}
