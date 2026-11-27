// finish-viva: the app reports that the exam ended.
// Saves the ElevenLabs conversation id + raw anti-cheat signals, and decides needs_review
// HERE on the server (rules in _shared/review.ts). Phase 2's grade-viva picks it up from there.
import { withSupabase } from 'npm:@supabase/server@1';

import { fail, json } from '../_shared/http.ts';
import { assessSignals, sanitizeSignals } from '../_shared/review.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail('Use POST', 405);
    const userId = ctx.userClaims?.id;
    if (!userId) return fail('Not signed in', 401);

    const body = await req.json().catch(() => ({}));
    const attemptId = typeof body.attempt_id === 'string' ? body.attempt_id : null;
    const conversationId =
      typeof body.conversation_id === 'string' && /^conv_[A-Za-z0-9]+$/.test(body.conversation_id)
        ? body.conversation_id
        : null;
    if (!attemptId) return fail('attempt_id is required');

    const db = ctx.supabaseAdmin;
    const { data: attempt } = await db
      .from('viva_attempts')
      .select('id, status')
      .eq('id', attemptId)
      .eq('student_id', userId) // only your own attempt
      .single();
    if (!attempt) return fail('Attempt not found', 404);
    if (attempt.status !== 'in_progress') return json({ ok: true, already: true }); // retried request

    const signals = sanitizeSignals(body.signals);
    const { needsReview, reasons } = assessSignals(signals);

    const { error } = await db
      .from('viva_attempts')
      .update({
        status: 'submitted',
        conversation_id: conversationId,
        signals,
        needs_review: needsReview,
        review_reasons: reasons,
        ended_at: new Date().toISOString(),
      })
      .eq('id', attemptId);
    if (error) return fail(error.message, 500);

    // The flag goes to the teacher, not the student, so we don't reveal what triggers it.
    return json({ ok: true });
  }),
};
