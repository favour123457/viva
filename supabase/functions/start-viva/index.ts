// start-viva: a signed-in student asks to start a viva.
//  1. checks they're in the viva's class
//  2. creates an attempt row (status in_progress) with the service role
//  3. asks ElevenLabs for a one-time conversation token for our PRIVATE agent
//     (the API key never leaves this server)
//  4. returns the token + the dynamic variables the examiner prompt needs
//
// Secrets: ELEVENLABS_API_KEY, ELEVENLABS_AGENT_ID, optional ALLOW_RETAKES=true (for testing)
import { withSupabase } from 'npm:@supabase/server@1';

import { fail, json, requireEnv } from '../_shared/http.ts';

// The course text goes into the prompt, so keep it a sensible size.
const MAX_MATERIAL_CHARS = 12_000;

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail('Use POST', 405);
    const userId = ctx.userClaims?.id;
    if (!userId) return fail('Not signed in', 401);

    const body = await req.json().catch(() => ({}));
    const requestedVivaId: string | undefined = typeof body.viva_id === 'string' ? body.viva_id : undefined;
    const db = ctx.supabaseAdmin; // service role: bypasses RLS, so we check permissions ourselves

    // --- which classes is this student in? ---
    const { data: memberships, error: mErr } = await db
      .from('class_members')
      .select('class_id')
      .eq('student_id', userId);
    if (mErr) return fail(mErr.message, 500);
    const classIds = (memberships ?? []).map((m) => m.class_id);
    if (classIds.length === 0) return fail('Join a class first', 403);

    // --- pick the viva (the one asked for, or the newest in their classes) ---
    let q = db
      .from('vivas')
      .select('id, class_id, title, minutes, question_count, topics, material')
      .in('class_id', classIds)
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(1);
    if (requestedVivaId) q = q.eq('id', requestedVivaId);
    const { data: vivas, error: vErr } = await q;
    if (vErr) return fail(vErr.message, 500);
    const viva = vivas?.[0];
    if (!viva) return fail(requestedVivaId ? 'Viva not found in your classes' : 'No viva available yet', 404);
    if (!viva.material?.trim()) return fail('This viva has no course material yet', 409);

    // --- one attempt per student, unless retakes are switched on for testing ---
    const { data: previous } = await db
      .from('viva_attempts')
      .select('id, status')
      .eq('viva_id', viva.id)
      .eq('student_id', userId);
    const done = (previous ?? []).some((a) => ['submitted', 'graded', 'overridden'].includes(a.status));
    if (done && Deno.env.get('ALLOW_RETAKES') !== 'true') return fail('You have already taken this viva', 409);
    // an unfinished earlier attempt (app crashed, etc.) is closed off
    await db
      .from('viva_attempts')
      .update({ status: 'abandoned', ended_at: new Date().toISOString() })
      .eq('viva_id', viva.id)
      .eq('student_id', userId)
      .eq('status', 'in_progress');

    const { data: profile } = await db.from('profiles').select('full_name').eq('id', userId).single();

    // --- ElevenLabs conversation token (WebRTC; the only mode the React Native SDK supports) ---
    const agentId = requireEnv('ELEVENLABS_AGENT_ID');
    const tokenRes = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
      { headers: { 'xi-api-key': requireEnv('ELEVENLABS_API_KEY') } },
    );
    if (!tokenRes.ok) {
      console.error('ElevenLabs token error', tokenRes.status, await tokenRes.text());
      return fail('Could not reach the examiner. Try again in a moment.', 502);
    }
    const { token } = await tokenRes.json();

    // --- create the attempt (service role: students can't insert attempts themselves) ---
    const { data: attempt, error: aErr } = await db
      .from('viva_attempts')
      .insert({ viva_id: viva.id, student_id: userId, status: 'in_progress', started_at: new Date().toISOString() })
      .select('id')
      .single();
    if (aErr) return fail(aErr.message, 500);

    const topics: string[] = Array.isArray(viva.topics) ? viva.topics : [];
    const questionCount = viva.question_count ?? 4;

    return json({
      attempt_id: attempt.id,
      user_id: userId,
      title: viva.title,
      minutes: viva.minutes,
      question_count: questionCount,
      conversation_token: token,
      // These fill the {{placeholders}} in agent/examiner-prompt.md.
      // grade-viva (Phase 2) re-checks attempt_id against the conversation, so editing them on the phone doesn't help.
      dynamic_variables: {
        attempt_id: attempt.id,
        student_name: profile?.full_name ?? 'Student',
        viva_title: viva.title,
        topics: topics.join(', '),
        question_count: questionCount,
        minutes: viva.minutes,
        course_material: viva.material.slice(0, MAX_MATERIAL_CHARS),
      },
    });
  }),
};
