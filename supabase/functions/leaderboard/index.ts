// leaderboard: biggest VIVA points holders, read from Solana (Token-2022 balances of the points mint),
// with names from linked wallets. Runs server-side because the public devnet RPC rate-limits
// getTokenLargestAccounts; our RPC (SOLANA_RPC_URL) doesn't. Data is public on-chain anyway.
import { withSupabase } from 'npm:@supabase/server@1';
import { Connection, Keypair, PublicKey } from 'npm:@solana/web3.js@1';

import { json } from '../_shared/http.ts';
import { pointsMint } from '../_shared/tokens.ts';

export default {
  fetch: withSupabase({ auth: 'none' }, async (_req, ctx) => {
    const secret = Deno.env.get('GRADER_SOLANA_KEYPAIR');
    if (!secret) return json({ entries: [] });
    const conn = new Connection(Deno.env.get('SOLANA_RPC_URL') ?? 'https://api.devnet.solana.com', 'confirmed');
    const mint = await pointsMint(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret))));

    const largest = await conn.getTokenLargestAccounts(mint);
    const accounts = largest.value.filter((a) => a.amount !== '0');
    const parsed = accounts.length ? await conn.getMultipleParsedAccounts(accounts.map((a) => a.address)) : { value: [] };
    const byOwner = new Map<string, number>();
    parsed.value.forEach((p, i) => {
      const owner = (p?.data as { parsed?: { info?: { owner?: string } } })?.parsed?.info?.owner;
      if (owner) byOwner.set(owner, (byOwner.get(owner) ?? 0) + Number(accounts[i].amount));
    });

    const wallets = [...byOwner.keys()];
    const { data } = wallets.length
      ? await ctx.supabaseAdmin.from('profiles').select('full_name, wallet').in('wallet', wallets)
      : { data: [] };
    const names = new Map((data ?? []).map((p) => [p.wallet as string, p.full_name as string]));

    const entries = [...byOwner.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([wallet, points], i) => ({ rank: i + 1, wallet, points, name: names.get(wallet) ?? null }));
    return json({ mint: mint.toBase58(), entries });
  }),
};
