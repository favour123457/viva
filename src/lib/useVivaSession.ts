import { useCallback, useEffect, useRef, useState } from 'react';
import { NativeModules } from 'react-native';

import { transcript as mockTranscript } from '@/data/mock';
import { hasSupabase } from '@/lib/supabase';

export type Line = { who: 'examiner' | 'student'; text: string };
export type SessionStatus = 'idle' | 'connecting' | 'connected' | 'ended';

export type VivaOptions = { totalQuestions?: number; seconds?: number; vivaId?: string };

/** What the screen gets back. Same shape in mock and real mode. */
export type VivaSession = {
  status: SessionStatus;
  isSpeaking: boolean;
  lines: Line[];
  muted: boolean;
  question: number;
  totalQuestions: number;
  remaining: number;
  start: () => void;
  end: () => void;
  toggleMute: () => void;
  // extras (optional for the screen)
  title?: string;
  error?: string | null;
  micDenied?: boolean;
  attemptId?: string | null;
};



/** Mock exam, used when .env has no Supabase keys or the voice native code is missing, so the demo never breaks. */
function useMockVivaSession({ totalQuestions = 5, seconds = 300 }: VivaOptions = {}): VivaSession {
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [muted, setMuted] = useState(false);
  const [question, setQuestion] = useState(1);
  const [remaining, setRemaining] = useState(seconds);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const start = useCallback(() => {
    clear();
    setStatus('connecting');
    timers.current.push(
      setTimeout(() => {
        setStatus('connected');
        setIsSpeaking(true);
        setQuestion(3);
        setLines([mockTranscript[0]]);
      }, 800),
      setTimeout(() => {
        setIsSpeaking(false);
        setLines(mockTranscript);
      }, 3500),
    );
  }, []);

  const end = useCallback(() => {
    clear();
    setIsSpeaking(false);
    setStatus('ended');
  }, []);

  useEffect(() => {
    if (status !== 'connected') return;
    const id = setInterval(() => setRemaining((r) => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => clear, []);

  return {
    status,
    isSpeaking,
    lines,
    muted,
    question,
    totalQuestions,
    remaining,
    start,
    end,
    toggleMute: () => setMuted((m) => !m),
  };
}

/**
 * The voice SDK needs WebRTC native code. It's in our EAS dev build but NOT in Expo Go
 * (or in an APK built before Phase 1). Checking first means we fall back to the mock instead of crashing.
 */
export const hasVoiceNative = NativeModules?.WebRTCModule != null;

/** Why we're in mock mode (null = real exam). The live screen shows it as a banner. */
export const mockReason = (): string | null =>
  !hasSupabase
    ? 'Demo mode: a simulated examiner with sample questions.'
    : !hasVoiceNative
      ? 'Demo mode: this app has no voice support. Open the Viva development build, not Expo Go.'
      : null;
export const isMockSession = () => mockReason() !== null;

// The real hook is only loaded when the voice native module exists (importing it crashes otherwise).
const useReal: ((options?: VivaOptions) => VivaSession) | null = hasVoiceNative
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./useRealVivaSession').useRealVivaSession
  : null;

/**
 * Real or simulated exam. The choice can't change while the exam screen is open (demo mode is only switched on the
 * Welcome screen), so React still sees the same hooks in the same order.
 */
export function useVivaSession(options?: VivaOptions): VivaSession {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useReal && !isMockSession() ? useReal(options) : useMockVivaSession(options);
}

export const formatClock = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
