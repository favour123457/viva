// Writes graded results to the Viva program on Solana, signed by the grader key (only the server has it).
// Secrets: GRADER_SOLANA_KEYPAIR (JSON array of 64 numbers), VIVA_SCHOOL (School PDA, printed by
//          program/scripts/setup-devnet.ts). Optional: SOLANA_RPC_URL (default devnet), VIVA_PROGRAM_ID.
//
// We build the record_result instruction by hand (it's a fixed layout) instead of shipping the Anchor
// client into the Edge Function:
//   data = discriminator(8) | attempt_id(16) | student pubkey(32) | score u8 | transcript_hash(32)
//   accounts = config, viva (mut), result (mut, new), grader (signer, pays), system program
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from 'npm:@solana/web3.js@1';
import { Buffer } from 'node:buffer';

import { rewardInstructions } from './tokens.ts';

export const PROGRAM_ID = new PublicKey(Deno.env.get('VIVA_PROGRAM_ID') ?? '7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz');
const RPC_URL = Deno.env.get('SOLANA_RPC_URL') ?? 'https://api.devnet.solana.com';
// from program/target/idl/viva.json → instructions[record_result].discriminator
const RECORD_RESULT = Uint8Array.from([208, 243, 63, 218, 63, 116, 76, 80]);

export const uuidBytes = (uuid: string) => Uint8Array.from(uuid.replace(/-/g, '').match(/../g)!.map((h) => parseInt(h, 16)));
const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
const pda = (...seeds: Uint8Array[]) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
const enc = (s: string) => new TextEncoder().encode(s);

export function vivaAddress(school: PublicKey, vivaId: string) {
  return pda(enc('viva'), school.toBytes(), uuidBytes(vivaId));
}
export function resultAddress(viva: PublicKey, attemptId: string) {
  return pda(enc('result'), viva.toBytes(), uuidBytes(attemptId));
}

export function solanaConfigured() {
  return !!Deno.env.get('GRADER_SOLANA_KEYPAIR') && !!Deno.env.get('VIVA_SCHOOL');
}

export type RecordOutcome =
  | { ok: true; signature: string | null; result: string } // signature null = it was already on-chain
  | { ok: false; reason: string };

/** Record one graded attempt. Safe to call again: if the Result account exists it just reports it. */
export async function recordResult(opts: {
  vivaId: string;
  attemptId: string;
  student: string | null; // student's wallet; null → default key (hash still verifiable, no reward claim)
  score: number;
  transcriptHashHex: string;
  // also award VIVA points + soulbound badge (only when the student has a wallet)
  rewards?: { vivaTitle: string; passed: boolean };
}): Promise<RecordOutcome> {
  if (!solanaConfigured()) return { ok: false, reason: 'Solana not configured' };
  const grader = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(Deno.env.get('GRADER_SOLANA_KEYPAIR')!)));
  const school = new PublicKey(Deno.env.get('VIVA_SCHOOL')!);
  const conn = new Connection(RPC_URL, 'confirmed');

  const viva = vivaAddress(school, opts.vivaId);
  const result = resultAddress(viva, opts.attemptId);
  if (!(await conn.getAccountInfo(viva))) return { ok: false, reason: 'this viva is not on Solana yet' };
  if (await conn.getAccountInfo(result)) {
    const sigs = await conn.getSignaturesForAddress(result, { limit: 20 });
    return { ok: true, signature: sigs.at(-1)?.signature ?? null, result: result.toBase58() }; // oldest = creation
  }

  let student = PublicKey.default;
  try {
    if (opts.student) student = new PublicKey(opts.student);
  } catch {
    // bad wallet string: keep the default key
  }

  const data = new Uint8Array(8 + 16 + 32 + 1 + 32);
  data.set(RECORD_RESULT, 0);
  data.set(uuidBytes(opts.attemptId), 8);
  data.set(student.toBytes(), 24);
  data[56] = Math.max(0, Math.min(100, Math.round(opts.score)));
  data.set(hexBytes(opts.transcriptHashHex), 57);

  const ix = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: pda(enc('config')), isSigner: false, isWritable: false },
      { pubkey: viva, isSigner: false, isWritable: true },
      { pubkey: result, isSigner: false, isWritable: true },
      { pubkey: grader.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data),
  });

  let rewards: TransactionInstruction[] = [];
  if (opts.rewards && !student.equals(PublicKey.default)) {
    try {
      rewards = await rewardInstructions(conn, grader, { student, vivaId: opts.vivaId, score: opts.score, ...opts.rewards });
    } catch (e) {
      console.warn('rewards skipped:', e instanceof Error ? e.message : e); // never block recording the result
    }
  }

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: grader.publicKey, blockhash, lastValidBlockHeight })
    .add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }))
    .add(ix, ...rewards); // one transaction: result + points + badge, all or nothing
  tx.sign(grader);
  const signature = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });

  // poll instead of websockets (Edge Functions don't keep sockets around); ~30 s max
  for (let i = 0; i < 20; i++) {
    const { value } = await conn.getSignatureStatuses([signature]);
    const s = value[0];
    if (s?.err) return { ok: false, reason: `transaction failed: ${JSON.stringify(s.err)}` };
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') {
      return { ok: true, signature, result: result.toBase58() };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { ok: false, reason: `not confirmed in time (${signature})` };
}

/**
 * Devnet only: give a new student wallet a little SOL from the grader so they can pay fees + rent for
 * claiming (≈0.004 SOL). Judges/testers then don't need a faucet. Never runs on mainnet.
 */
export async function sponsorDevnetSol(address: string): Promise<boolean> {
  if (!solanaConfigured() || !RPC_URL.includes('devnet')) return false;
  const conn = new Connection(RPC_URL, 'confirmed');
  const to = new PublicKey(address);
  if ((await conn.getBalance(to)) >= 10_000_000) return false; // already has ≥ 0.01 SOL
  const grader = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(Deno.env.get('GRADER_SOLANA_KEYPAIR')!)));
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: grader.publicKey, blockhash, lastValidBlockHeight }).add(
    SystemProgram.transfer({ fromPubkey: grader.publicKey, toPubkey: to, lamports: 20_000_000 }), // 0.02 SOL
  );
  tx.sign(grader);
  await conn.sendRawTransaction(tx.serialize());
  return true;
}

/** Addresses the app needs to claim / verify (empty when Solana isn't configured). */
export function onchainAddresses(vivaId: string, attemptId: string) {
  const school = Deno.env.get('VIVA_SCHOOL');
  if (!school) return {};
  const viva = vivaAddress(new PublicKey(school), vivaId);
  return { onchain_viva: viva.toBase58(), onchain_result: resultAddress(viva, attemptId).toBase58() };
}

// ---------- publishing a viva on-chain (server acts as a teacher of the school, funds from its treasury)
const CREATE_VIVA = Uint8Array.from([94, 173, 155, 90, 29, 58, 34, 79]);
const FUND_VIVA = Uint8Array.from([39, 176, 70, 119, 189, 104, 62, 168]);
const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const u64 = (n: bigint) => {
  const b = new Uint8Array(8);
  for (let i = 0; i < 8; i++, n >>= 8n) b[i] = Number(n & 0xffn);
  return b;
};
const ataOf = (owner: PublicKey, mint: PublicKey) =>
  PublicKey.findProgramAddressSync([owner.toBytes(), TOKEN_PROGRAM.toBytes(), mint.toBytes()], ATA_PROGRAM)[0];

export type PublishOutcome = { ok: true; viva: string; signature: string | null; pool: number } | { ok: false; reason: string };

/**
 * Create the Viva account (if missing) and top its reward pool up to `poolUsdc`, in one transaction.
 * Secret REWARD_MINT = the pool token (devnet: our test-USDC). Safe to call again.
 */
export async function publishVivaOnChain(opts: { vivaId: string; passMark: number; rewardUsdc: number; poolUsdc: number }): Promise<PublishOutcome> {
  if (!solanaConfigured()) return { ok: false, reason: 'Solana not configured' };
  const grader = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(Deno.env.get('GRADER_SOLANA_KEYPAIR')!)));
  const school = new PublicKey(Deno.env.get('VIVA_SCHOOL')!);
  const conn = new Connection(RPC_URL, 'confirmed');
  const viva = vivaAddress(school, opts.vivaId);
  const teacher = pda(enc('teacher'), school.toBytes(), grader.publicKey.toBytes());
  const reward = BigInt(Math.round(opts.rewardUsdc * 1e6));
  const ixs: TransactionInstruction[] = [];

  const existing = await conn.getAccountInfo(viva);
  if (!existing) {
    const data = new Uint8Array(8 + 16 + 1 + 8);
    data.set(CREATE_VIVA, 0);
    data.set(uuidBytes(opts.vivaId), 8);
    data[24] = Math.max(0, Math.min(100, Math.round(opts.passMark)));
    data.set(u64(reward), 25);
    ixs.push(new TransactionInstruction({
      programId: PROGRAM_ID,
      keys: [
        { pubkey: school, isSigner: false, isWritable: false },
        { pubkey: teacher, isSigner: false, isWritable: false },
        { pubkey: viva, isSigner: false, isWritable: true },
        { pubkey: grader.publicKey, isSigner: true, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: Buffer.from(data),
    }));
  }
  // the on-chain reward per pass is fixed at creation; use it for the pool maths
  const rewardOnChain = existing ? existing.data.readBigUInt64LE(121) : reward;

  let pool = 0;
  const mintStr = Deno.env.get('REWARD_MINT');
  if (rewardOnChain > 0n && mintStr) {
    const mint = new PublicKey(mintStr);
    const vault = ataOf(viva, mint);
    const have = await conn.getTokenAccountBalance(vault).then((b) => BigInt(b.value.amount)).catch(() => 0n);
    const want = BigInt(Math.round(opts.poolUsdc * 1e6));
    pool = Number(have > want ? have : want) / 1e6;
    if (want > have) {
      const data = new Uint8Array(16);
      data.set(FUND_VIVA, 0);
      data.set(u64(want - have), 8);
      ixs.push(new TransactionInstruction({
        programId: PROGRAM_ID,
        keys: [
          { pubkey: viva, isSigner: false, isWritable: true },
          { pubkey: grader.publicKey, isSigner: true, isWritable: true },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: ataOf(grader.publicKey, mint), isSigner: false, isWritable: true },
          { pubkey: vault, isSigner: false, isWritable: true },
          { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
          { pubkey: ATA_PROGRAM, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
        data: Buffer.from(data),
      }));
    }
  }
  if (!ixs.length) return { ok: true, viva: viva.toBase58(), signature: null, pool };

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: grader.publicKey, blockhash, lastValidBlockHeight })
    .add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }))
    .add(...ixs);
  tx.sign(grader);
  const signature = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
  for (let i = 0; i < 20; i++) {
    const s = (await conn.getSignatureStatuses([signature])).value[0];
    if (s?.err) return { ok: false, reason: `transaction failed: ${JSON.stringify(s.err)}` };
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') {
      return { ok: true, viva: viva.toBase58(), signature, pool };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { ok: false, reason: `not confirmed in time (${signature})` };
}
