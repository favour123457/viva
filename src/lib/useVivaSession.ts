import { useCallback, useEffect, useRef, useState } from 'react';

import { transcript as mockTranscript } from '@/data/mock';

export type Line = { who: 'examiner' | 'student'; text: string };
export type SessionStatus = 'idle' | 'connecting' | 'connected' | 'ended';

/**
 * The voice-exam session.
 *
 * Right now this is a MOCK so the UI can be built and demoed in Expo Go.
 * Phase 2 swaps the inside for the ElevenLabs Agents SDK (`useConversation`
 * from @elevenlabs/react-native) — the screen keeps using this same shape:
 *   status, isSpeaking, lines, muted, start(), end(), toggleMute()
 */
export function useVivaSession({ totalQuestions = 5, seconds = 300 } = {}) {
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

  // countdown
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

export const formatClock = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
