// link-wallet: a student proves they own a Solana wallet (by signing a short message in their wallet app via
// Mobile Wallet Adapter) and we save it on their profile. grade-viva then records results under this wallet,
// so only this wallet can claim the reward.
//
// Message format (made by src/lib/wallet.ts):
//   Viva: link this wallet to my account\nuser: <auth user id>\nwallet: <base58>\nissued: <ISO time>
import { withSupabase } from 'npm:@supabase/server@1';
import { PublicKey } from 'npm:@solana/web3.js@1';

import { fail, json } from '../_shared/http.ts';
import { sponsorDevnetSol } from '../_shared/solana.ts';

const MAX_AGE_MS = 10 * 60_000;

function b64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/** Wallets return either the 64-byte signature, or message+signature / signature+message. Try each. */
async function verify(pubkey: Uint8Array, message: Uint8Array, returned: Uint8Array) {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(pubkey), { name: 'Ed25519' }, false, ['verify']);
  const candidates = [returned.slice(-64), returned.slice(0, 64)].filter((c) => c.length === 64);
  for (const sig of candidates) {
    if (await crypto.subtle.verify({ name: 'Ed25519' }, key, new Uint8Array(sig), new Uint8Array(message))) return true;
  }
  return false;
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail('Use POST', 405);
    const userId = ctx.userClaims?.id;
    if (!userId) return fail('Not signed in', 401);

    const body = await req.json().catch(() => ({}));
    const { address, message, signature, via } = body as Record<string, unknown>;
    if (typeof address !== 'string') return fail('address is required');
    let pubkey: PublicKey;
    try {
      pubkey = new PublicKey(address);
    } catch {
      return fail('Not a Solana address');
    }

    if (via === 'web3') {
      // The account itself was created by "Sign in with Solana" (Supabase Auth checked the wallet's signature),
      // so its web3 identity already proves it owns `address`: no second signature needed.
      const { data: u, error: uErr } = await ctx.supabaseAdmin.auth.admin.getUserById(userId);
      if (uErr || !u?.user) return fail('Account not found', 404);
      const web3 = (u.user.identities ?? []).filter((i) => i.provider === 'web3');
      if (!web3.length || !JSON.stringify(web3).includes(pubkey.toBase58())) {
        return fail('This account did not sign in with that wallet', 403);
      }
      return await saveWallet(ctx.supabaseAdmin, userId, pubkey.toBase58());
    }

    if (typeof message !== 'string' || typeof signature !== 'string') {
      return fail('address, message and signature are required');
    }

    // the message must be for THIS user and THIS wallet, and recent (so an old signature can't be replayed)
    const lines = Object.fromEntries(
      message.split('\n').slice(1).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
    );
    if (!message.startsWith('Viva: link this wallet to my account') || lines.user !== userId || lines.wallet !== address) {
      return fail('The signed message does not match this account');
    }
    const age = Date.now() - new Date(lines.issued).getTime();
    if (!(age >= -60_000 && age < MAX_AGE_MS)) return fail('The signed message expired. Try again.');

    if (!(await verify(pubkey.toBytes(), new TextEncoder().encode(message), b64(signature)))) {
      return fail('Wallet signature is not valid', 401);
    }

    return await saveWallet(ctx.supabaseAdmin, userId, address);
  }),
};

// one wallet ↔ one account: proven ownership moves it from an older account (e.g. after a reinstall)
// deno-lint-ignore no-explicit-any
async function saveWallet(db: any, userId: string, address: string) {
  await db.from('profiles').update({ wallet: null }).eq('wallet', address).neq('id', userId);
  const { data, error } = await db.from('profiles').update({ wallet: address }).eq('id', userId).select('id');
  if (error) return fail(error.message, 500);
  if (!data?.length) return fail('Join a class first, then link your wallet', 409);

  let funded = false;
  try {
    funded = await sponsorDevnetSol(address);
  } catch (e) {
    console.warn('devnet sponsor failed', e instanceof Error ? e.message : e);
  }
  return json({ wallet: address, funded });
}
