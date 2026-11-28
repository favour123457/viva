/**
 * The student using this phone: their name and class code, saved on the phone after they join a class.
 * Without Supabase (demo mode) the app keeps using the mock student from src/data/mock.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { me } from '@/data/mock';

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

/** Name to show on screens: the joined student's, or the mock student's in demo mode. */
export function useStudentName() {
  const [name, setName] = useState(me.name);
  useEffect(() => {
    getStudent().then((s) => s?.name && setName(s.name));
  }, []);
  return { name, initials: initialsOf(name) };
}
