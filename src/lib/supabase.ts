import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** The real backend is set up in .env. */
export const backendConfigured = Boolean(url && anonKey);

/**
 * True when screens should use the real backend. False = demo mode: every screen shows the sample data from
 * src/data/mock.ts. Demo mode is on when .env is missing, or when the user picks "Demo" on the Welcome screen.
 * (An exported `let`: importers read the current value each time, so switching takes effect app-wide.)
 */
export let hasSupabase = backendConfigured;

/** Welcome → Demo turns this on; "Exit demo" turns it off. Not saved: a restart opens the real app. */
export function setDemoMode(on: boolean) {
  hasSupabase = backendConfigured && !on;
}
export const isDemoMode = () => !hasSupabase;

export const supabase = createClient(url ?? 'https://placeholder.supabase.co', anonKey ?? 'placeholder', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
