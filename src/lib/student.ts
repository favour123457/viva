/**
 * The student using this phone: their name and class code, saved on the phone after they join a class.
 * Without Supabase (demo mode) the app keeps using the mock student from src/data/mock.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { me } from '@/data/mock';
import { hasSupabase } from '@/lib/supabase';

const KEY = 'viva.student';
export const DEMO_CLASS_CODE = process.env.EXPO_PUBLIC_DEMO_CLASS_CODE ?? 'DEMO01';

export type SavedStudent = { name: string; classCode: string };

export async function getStudent(): Promise<SavedStudent | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedStudent) : null;
  } catch {
    return null;
  }
}

export async function saveStudent(s: SavedStudent) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * The student on this phone: name + whether they've joined a class yet (`joined` is undefined while loading).
 * Demo mode (no backend) uses the mock student, who is always "joined".
 */
export function useStudent() {
  const [state, setState] = useState<{ name: string; joined: boolean | undefined }>(
    hasSupabase ? { name: 'Student', joined: undefined } : { name: me.name, joined: true },
  );
  useEffect(() => {
    if (!hasSupabase) return;
    getStudent().then((s) => setState(s ? { name: s.name, joined: true } : { name: 'Student', joined: false }));
  }, []);
  return { ...state, initials: initialsOf(state.name) };
}

// ---------- the student's classes + which one is selected (shared by dashboard and chat) ----------

export type StudentClass = { id: string; name: string; school: string | null };

const CLASS_KEY = 'viva.student.class';
let selectedClass: string | null = null;
const classListeners = new Set<(id: string) => void>();

export function selectStudentClass(id: string) {
  selectedClass = id;
  AsyncStorage.setItem(CLASS_KEY, id).catch(() => {});
  classListeners.forEach((l) => l(id));
}

async function fetchStudentClasses(): Promise<[StudentClass[], string | null]> {
  const { supabase } = await import('@/lib/supabase');
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return [[], null];
  const { data: m } = await supabase.from('class_members').select('class_id, joined_at').eq('student_id', uid).order('joined_at', { ascending: false });
  const ids = (m ?? []).map((r) => r.class_id);
  if (!ids.length) return [[], null];
  const { data: cls } = await supabase.from('classes').select('id, name, school_id').in('id', ids);
  const schoolIds = [...new Set((cls ?? []).map((c) => c.school_id))];
  const { data: schools } = await supabase.from('schools').select('id, name').in('id', schoolIds);
  const schoolName = new Map((schools ?? []).map((s) => [s.id, s.name]));
  const list = ids
    .map((id) => (cls ?? []).find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => !!c)
    .map((c) => ({ id: c.id, name: c.name, school: schoolName.get(c.school_id) ?? null }));
  let saved = selectedClass;
  if (!saved) {
    try {
      saved = await AsyncStorage.getItem(CLASS_KEY);
    } catch {
      saved = null;
    }
  }
  return [list, saved];
}

/** All classes the student joined (newest first) + the selected one (defaults to the newest). */
export function useStudentClasses(enabled: boolean) {
  const [classes, setClasses] = useState<StudentClass[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(selectedClass);

  useEffect(() => {
    if (!enabled) return;
    fetchStudentClasses().then(
      ([list, saved]) => {
        setClasses(list);
        setSelectedId(list.some((c) => c.id === saved) ? saved : (list[0]?.id ?? null));
      },
      () => setClasses([]),
    );
    const l = (id: string) => setSelectedId(id);
    classListeners.add(l);
    return () => {
      classListeners.delete(l);
    };
  }, [enabled]);

  return { classes, current: classes?.find((c) => c.id === selectedId) ?? null, select: selectStudentClass };
}
