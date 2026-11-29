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
