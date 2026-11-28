// verify-result: PUBLIC (no sign-in) data for the credential page, e.g. for an employer.
// It returns the stored transcript and where the result lives on Solana. The app then does the checking itself:
// it recomputes the SHA-256 of the transcript and compares it with the hash in the on-chain Result account,
// so the employer doesn't have to trust our server, only Solana.
// Deployed with --no-verify-jwt. Only graded attempts are returned; the student shares the link on purpose.
import { withSupabase } from 'npm:@supabase/server@1';

import { fail, json } from '../_shared/http.ts';
import { onchainAddresses } from '../_shared/solana.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default {
  fetch: withSupabase({ auth: 'none' }, async (req, ctx) => {
    const url = new URL(req.url);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const id = (body.attempt_id ?? url.searchParams.get('id') ?? '') as string;
    if (!UUID.test(id)) return fail('Not a valid credential id', 400);

    const { data: a } = await ctx.supabaseAdmin
      .from('viva_attempts')
      .select('id, status, score, passed, transcript, transcript_hash, onchain_tx, graded_at, profiles(full_name), vivas(id, title, pass_mark, classes(name, schools(name)))')
      .eq('id', id)
      .single();
    if (!a || !['graded', 'needs_review', 'overridden'].includes(a.status) || !a.transcript_hash) {
      return fail('Credential not found', 404);
    }
    // deno-lint-ignore no-explicit-any
    const v = a.vivas as any;
    return json({
      id: a.id,
      student_name: (a.profiles as { full_name?: string } | null)?.full_name ?? 'Student',
      viva_title: v?.title,
      class_name: v?.classes?.name,
      school_name: v?.classes?.schools?.name,
      pass_mark: v?.pass_mark,
      score: a.score,
      passed: a.passed,
      status: a.status,
      graded_at: a.graded_at,
      transcript: a.transcript,
      transcript_hash: a.transcript_hash,
      onchain_tx: a.onchain_tx,
      ...(a.onchain_tx && v?.id ? onchainAddresses(v.id, a.id) : {}),
    });
  }),
};
