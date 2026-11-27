// Anti-cheat review rules. These run on the SERVER so a modified app can't change them.
// They only ever flag an attempt for a teacher to look at. They never fail a student.

export type AnswerSignal = {
  /** ms from the examiner finishing a question to the student starting to answer */
  latencyMs: number | null;
  /** 'vad' = measured from the voice-activity detector (accurate);
   *  'transcript' = measured when the transcript arrived (an upper bound, ignored by the rules) */
  latencySource: 'vad' | 'transcript';
  words: number;
  durationMs: number | null;
};

export type Signals = {
  answers: AnswerSignal[];
  backgroundCount: number;
  backgroundMs: number;
  endedBy: 'student' | 'agent' | 'timer' | 'error' | 'left';
};

// Thresholds (tune here)
const BACKGROUND_MIN_MS = 3_000; // ignore a sub-3s blip (e.g. a notification shade)
const SLOW_START_MS = 8_000; // long silence before answering…
const FLUENT_WORDS = 35; // …followed by a long answer
const SUSPICIOUS_ANSWERS = 2; // how many of those before we flag
const MEDIAN_LATENCY_MS = 6_000;

const num = (v: unknown, max: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.min(Math.max(n, 0), max);
};

/** Never trust the shape of data from the phone: clamp and drop anything odd. */
export function sanitizeSignals(raw: unknown): Signals {
  const r = (raw ?? {}) as Record<string, unknown>;
  const answers = Array.isArray(r.answers) ? r.answers.slice(0, 50) : [];
  const endedBy = ['student', 'agent', 'timer', 'error', 'left'].includes(r.endedBy as string)
    ? (r.endedBy as Signals['endedBy'])
    : 'student';
  return {
    answers: answers.map((a: Record<string, unknown>) => ({
      latencyMs: a?.latencyMs == null ? null : num(a.latencyMs, 600_000),
      latencySource: a?.latencySource === 'vad' ? 'vad' : 'transcript',
      words: Math.round(num(a?.words, 5_000)),
      durationMs: a?.durationMs == null ? null : num(a.durationMs, 600_000),
    })),
    backgroundCount: Math.round(num(r.backgroundCount, 1_000)),
    backgroundMs: num(r.backgroundMs, 86_400_000),
    endedBy,
  };
}

const secs = (ms: number) => `${Math.round(ms / 1000)}s`;

export function assessSignals(s: Signals): { needsReview: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (s.backgroundCount > 0 && s.backgroundMs >= BACKGROUND_MIN_MS) {
    reasons.push(`Left the app ${s.backgroundCount} time(s) during the exam (${secs(s.backgroundMs)} in total)`);
  }

  const measured = s.answers.filter((a) => a.latencySource === 'vad' && a.latencyMs != null);

  const slowThenFluent = measured.filter((a) => a.latencyMs! >= SLOW_START_MS && a.words >= FLUENT_WORDS);
  if (slowThenFluent.length >= SUSPICIOUS_ANSWERS) {
    reasons.push(
      `${slowThenFluent.length} answers had a long silence (${SLOW_START_MS / 1000}s+) followed by a long, fluent answer`,
    );
  }

  if (measured.length >= 3) {
    const sorted = measured.map((a) => a.latencyMs!).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    if (median >= MEDIAN_LATENCY_MS) reasons.push(`Usually slow to start answering (median ${secs(median)})`);
  }

  if (s.endedBy === 'left') reasons.push('Left the exam screen before it finished');

  return { needsReview: reasons.length > 0, reasons };
}
