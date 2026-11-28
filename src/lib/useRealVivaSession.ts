import { useConversation } from '@elevenlabs/react-native';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { me } from '@/data/mock';
import { callFunction, ensureStudent } from '@/lib/api';
import type { Line, SessionStatus, VivaOptions as Options, VivaSession } from '@/lib/useVivaSession';

// This file loads the ElevenLabs SDK, which needs the WebRTC native module.
// Only require() it when that module exists (see useVivaSession.ts), otherwise the app crashes on import.

// ---- anti-cheat signals (the server decides what they mean: supabase/functions/_shared/review.ts) ----
type AnswerSignal = {
  latencyMs: number | null;
  latencySource: 'vad' | 'transcript';
  words: number;
  durationMs: number | null;
};
type EndedBy = 'student' | 'agent' | 'timer' | 'error' | 'left';

type StartVivaResponse = {
  attempt_id: string;
  user_id: string;
  title: string;
  minutes: number;
  question_count: number;
  conversation_token: string;
  dynamic_variables: Record<string, string | number | boolean>;
};

const VAD_SPEECH = 0.7; // voice-activity score above this = the student has started talking
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** The examiner prompt says "Question two: …" at the start of each main question. */
function questionNumber(text: string): number | null {
  const m = text.match(/\bquestion\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : NUMBER_WORDS[m[1].toLowerCase()] ?? null;
}

/**
 * Real exam: ElevenLabs voice agent.
 * The screen must be wrapped in <ConversationProvider> (see src/app/viva/live.tsx).
 */
export function useRealVivaSession({ totalQuestions: initialTotal = 4, seconds = 300, vivaId }: Options = {}): VivaSession {
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [question, setQuestion] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(initialTotal);
  const [remaining, setRemaining] = useState(seconds);
  const [title, setTitle] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [micDenied, setMicDenied] = useState(false);
  const [attemptId, setAttemptId] = useState<string | null>(null);

  const started = useRef(false);
  const submitted = useRef(false);
  const attemptRef = useRef<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const endedBy = useRef<EndedBy | null>(null);

  // signal tracking
  const answers = useRef<AnswerSignal[]>([]);
  const turn = useRef({
    agentHasSpoken: false,
    awaiting: false, // examiner finished, waiting for the student's answer
    listenAt: 0,
    answerStartAt: null as number | null,
    latencyMs: null as number | null,
    latencySource: 'transcript' as 'vad' | 'transcript',
    words: 0,
  });
  const background = useRef({ count: 0, ms: 0, since: null as number | null });

  const closeAnswer = () => {
    const t = turn.current;
    if (t.awaiting && (t.words > 0 || t.answerStartAt != null)) {
      answers.current.push({
        latencyMs: t.latencyMs,
        latencySource: t.latencySource,
        words: t.words,
        durationMs: t.latencySource === 'vad' && t.answerStartAt != null ? Date.now() - t.answerStartAt : null,
      });
    }
    t.awaiting = false;
  };

  // Tell the server the exam is over (exactly once). Runs even if the screen has gone.
  const submit = useCallback(async (by: EndedBy) => {
    if (submitted.current || !attemptRef.current) return;
    submitted.current = true;
    closeAnswer();
    const bg = background.current;
    if (bg.since != null) bg.ms += Date.now() - bg.since;
    try {
      await callFunction('finish-viva', {
        attempt_id: attemptRef.current,
        conversation_id: conversationIdRef.current,
        signals: { answers: answers.current, backgroundCount: bg.count, backgroundMs: bg.ms, endedBy: by },
      });
    } catch (e) {
      console.warn('finish-viva failed', e);
    }
  }, []);

  const conversation = useConversation({
    onConnect: ({ conversationId }) => {
      conversationIdRef.current = conversationId;
      setStatus('connected');
    },
    onDisconnect: (details) => {
      // The call ended before the examiner said anything and nobody pressed "End": the examiner couldn't start
      // (ElevenLabs unavailable / out of credits, or the network). Tell the student and let them try again;
      // grade-viva checks with ElevenLabs and closes this attempt so it doesn't count.
      if (!turn.current.agentHasSpoken && endedBy.current == null) {
        endedBy.current = 'error';
        const failedAttempt = attemptRef.current;
        void submit('error').then(() => {
          if (failedAttempt) setTimeout(() => void callFunction('grade-viva', { attempt_id: failedAttempt }).catch(() => {}), 4000);
        });
        attemptRef.current = null;
        setAttemptId(null);
        started.current = false;
        endedBy.current = null;
        setError('The examiner couldn’t start. This viva doesn’t count. Check your internet and try again in a moment.');
        setStatus('ended');
        return;
      }
      const by: EndedBy =
        endedBy.current ?? (details.reason === 'agent' ? 'agent' : details.reason === 'error' ? 'error' : 'student');
      endedBy.current = by;
      if (details.reason === 'error') setError(details.message || 'The connection to the examiner dropped.');
      setStatus('ended');
      void submit(by);
    },
    onError: (message) => {
      console.warn('ElevenLabs error', message);
      setError(message);
    },
    onModeChange: ({ mode }) => {
      const t = turn.current;
      if (mode === 'speaking') {
        closeAnswer();
        t.agentHasSpoken = true;
      } else if (t.agentHasSpoken) {
        // examiner just stopped talking → start the answer clock
        Object.assign(t, { awaiting: true, listenAt: Date.now(), answerStartAt: null, latencyMs: null, words: 0 });
      }
    },
    onVadScore: ({ vadScore }) => {
      const t = turn.current;
      if (t.awaiting && t.answerStartAt == null && vadScore > VAD_SPEECH) {
        t.answerStartAt = Date.now();
        t.latencyMs = t.answerStartAt - t.listenAt;
        t.latencySource = 'vad';
      }
    },
    onMessage: ({ role, message }) => {
      if (!message?.trim()) return;
      if (role === 'agent') {
        const n = questionNumber(message);
        if (n) setQuestion((q) => Math.max(q, Math.min(n, totalQuestions)));
        setLines((l) => [...l, { who: 'examiner', text: message }]);
      } else {
        const t = turn.current;
        if (t.awaiting) {
          if (t.answerStartAt == null) {
            // no voice-activity events (not enabled on the agent) → fall back to transcript time
            t.answerStartAt = Date.now();
            t.latencyMs = t.answerStartAt - t.listenAt;
            t.latencySource = 'transcript';
          }
          t.words += countWords(message);
        }
        setLines((l) => [...l, { who: 'student', text: message }]);
      }
    },
  });

  // keep a handle to the latest endSession for cleanup
  const endSessionRef = useRef(conversation.endSession);
  useEffect(() => {
    endSessionRef.current = conversation.endSession;
  });

  const start = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    // fresh state (also after "Try again" when the examiner couldn't start)
    submitted.current = false;
    endedBy.current = null;
    conversationIdRef.current = null;
    answers.current = [];
    turn.current.agentHasSpoken = false;
    turn.current.awaiting = false;
    setLines([]);
    setStatus('connecting');
    setError(null);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setMicDenied(true);
        throw new Error('Viva needs your microphone so the examiner can hear your answers.');
      }
      await ensureStudent(me.name);
      const s = await callFunction<StartVivaResponse>('start-viva', vivaId ? { viva_id: vivaId } : {});
      attemptRef.current = s.attempt_id;
      setAttemptId(s.attempt_id);
      setTitle(s.title);
      setTotalQuestions(s.question_count);
      setRemaining(s.minutes * 60);
      conversation.startSession({
        conversationToken: s.conversation_token,
        dynamicVariables: s.dynamic_variables,
        userId: s.user_id,
        stripAudioTags: true,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('ended');
      started.current = false; // allow "Try again"
    }
  }, [conversation, vivaId]);

  const end = useCallback(() => {
    endedBy.current = endedBy.current ?? 'student';
    if (status === 'connected' || status === 'connecting') conversation.endSession();
    setStatus('ended');
    void submit(endedBy.current);
  }, [conversation, status, submit]);

  // countdown from a fixed deadline (stays correct even if timers pause in the background); time's up → end
  const endRef = useRef(end);
  const remainingRef = useRef(remaining);
  useEffect(() => {
    endRef.current = end;
    remainingRef.current = remaining;
  });
  useEffect(() => {
    if (status !== 'connected') return;
    const deadline = Date.now() + remainingRef.current * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        clearInterval(id);
        endedBy.current = 'timer';
        endRef.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  // count how often (and how long) the student leaves the app mid-exam
  useEffect(() => {
    if (status !== 'connected') return;
    const sub = AppState.addEventListener('change', (next) => {
      const bg = background.current;
      if (next === 'background' && bg.since == null) {
        bg.count += 1;
        bg.since = Date.now();
      } else if (next === 'active' && bg.since != null) {
        bg.ms += Date.now() - bg.since;
        bg.since = null;
      }
    });
    return () => sub.remove();
  }, [status]);

  // leaving the screen mid-exam ends it
  useEffect(
    () => () => {
      if (attemptRef.current && !submitted.current) {
        endedBy.current = endedBy.current ?? 'left';
        endSessionRef.current();
        void submit(endedBy.current);
      }
    },
    [submit],
  );

  return {
    status,
    isSpeaking: conversation.isSpeaking,
    lines,
    muted: conversation.isMuted,
    question,
    totalQuestions,
    remaining,
    start,
    end,
    toggleMute: () => conversation.setMuted(!conversation.isMuted),
    title,
    error,
    micDenied,
    attemptId,
  };
}
