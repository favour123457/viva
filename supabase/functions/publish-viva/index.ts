// publish-viva: the teacher taps Publish.
//  1. saves title / minutes / pass mark / reward and published=true (teacher of the class only)
//  2. puts the viva on Solana: create_viva + a USDC reward pool funded from the school treasury
//     (the server's key is an approved teacher of the school and holds the treasury on devnet)
// After this, every graded attempt is recorded on-chain and passing students can claim.
// Secrets: GRADER_SOLANA_KEYPAIR, VIVA_SCHOOL, REWARD_MINT
import { withSupabase } from 'npm:@supabase/server@1';

import { fail, json } from '../_shared/http.ts';
import { publishVivaOnChain } from '../_shared/solana.ts';

const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
};

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail('Use POST', 405);
    const userId = ctx.userClaims?.id;
    if (!userId) return fail('Not signed in', 401);
    const db = ctx.supabaseAdmin;

    const body = await req.json().catch(() => ({}));
    const vivaId = typeof body.viva_id === 'string' ? body.viva_id : '';
    const { data: viva } = await db.from('vivas').select('id, title, class_id, classes(teacher_id)').eq('id', vivaId).single();
    // deno-lint-ignore no-explicit-any
    if (!viva || (viva.classes as any)?.teacher_id !== userId) return fail('Viva not found', 404);

    const update = {
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 120) : viva.title,
      minutes: Math.round(clamp(body.minutes, 1, 30, 5)),
      pass_mark: Math.round(clamp(body.pass_mark, 1, 100, 70)),
      reward_usdc: clamp(body.reward_usdc, 0, 100, 0),
      published: true,
    };
    const { error } = await db.from('vivas').update(update).eq('id', vivaId);
    if (error) return fail(error.message, 500);

    // pool = reward × class size, between 5 and 50 passes
    const { count } = await db.from('class_members').select('student_id', { count: 'exact', head: true }).eq('class_id', viva.class_id);
    const passes = Math.max(5, Math.min(50, count ?? 0));

    let onchain: Awaited<ReturnType<typeof publishVivaOnChain>>;
    try {
      onchain = await publishVivaOnChain({
        vivaId,
        passMark: update.pass_mark,
        rewardUsdc: update.reward_usdc,
        poolUsdc: update.reward_usdc * passes,
      });
    } catch (e) {
      onchain = { ok: false, reason: e instanceof Error ? e.message : String(e) };
    }
    if (onchain.ok) await db.from('vivas').update({ onchain_address: onchain.viva }).eq('id', vivaId);
    else console.warn('publish on-chain skipped:', onchain.reason);

    return json({ ...update, onchain });
  }),
};
