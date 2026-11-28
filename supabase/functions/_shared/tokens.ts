// Token-2022 tokens the grader mints when a result is recorded:
//   - VIVA points: one shared mint, transferable, 1 point per mark (score 82 → 82 VIVA)
//   - Badge:       one mint PER VIVA with the NonTransferable extension = soulbound: the token program itself
//                  refuses any transfer, so a badge can't be sold or given away. 1 badge per student per viva.
// Both mints carry on-chain metadata (name/symbol) via the MetadataPointer extension, so wallets show a name.
//
// Mint addresses are derived from the grader key + a label (Keypair.fromSeed(sha256(...))), so the server can
// find/create them without storing anything. Mint authority = grader (only the server can award).
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializeMintInstruction,
  createInitializeNonTransferableMintInstruction,
  createMintToInstruction,
  ExtensionType,
  getAssociatedTokenAddressSync,
  getMintLen,
  LENGTH_SIZE,
  TOKEN_2022_PROGRAM_ID,
  TYPE_SIZE,
} from 'npm:@solana/spl-token@0.4';
import { createInitializeInstruction, pack } from 'npm:@solana/spl-token-metadata@0.1.6';
import {
  type Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from 'npm:@solana/web3.js@1';

type MintSpec = { label: string; name: string; symbol: string; uri: string; soulbound: boolean };

async function mintKeypair(grader: Keypair, label: string) {
  const data = new Uint8Array([...grader.secretKey, ...new TextEncoder().encode(`viva-mint:${label}`)]);
  const seed = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Keypair.fromSeed(seed);
}

export async function pointsMint(grader: Keypair) {
  return (await mintKeypair(grader, 'points')).publicKey;
}
export async function badgeMint(grader: Keypair, vivaId: string) {
  return (await mintKeypair(grader, `badge:${vivaId}`)).publicKey;
}

/** Create the Token-2022 mint (with metadata, and NonTransferable for badges) if it doesn't exist yet. */
async function ensureMint(conn: Connection, grader: Keypair, spec: MintSpec): Promise<PublicKey> {
  const kp = await mintKeypair(grader, spec.label);
  const mint = kp.publicKey;
  if (await conn.getAccountInfo(mint)) return mint;

  const extensions = [ExtensionType.MetadataPointer, ...(spec.soulbound ? [ExtensionType.NonTransferable] : [])];
  const mintLen = getMintLen(extensions);
  const metadata = { mint, updateAuthority: grader.publicKey, name: spec.name, symbol: spec.symbol, uri: spec.uri, additionalMetadata: [] as [string, string][] };
  const metadataLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;
  // the account starts at mintLen; metadata init grows it, so fund rent for the final size up front
  const lamports = await conn.getMinimumBalanceForRentExemption(mintLen + metadataLen);

  const tx = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: grader.publicKey, newAccountPubkey: mint, space: mintLen, lamports, programId: TOKEN_2022_PROGRAM_ID }),
    createInitializeMetadataPointerInstruction(mint, grader.publicKey, mint, TOKEN_2022_PROGRAM_ID),
    ...(spec.soulbound ? [createInitializeNonTransferableMintInstruction(mint, TOKEN_2022_PROGRAM_ID)] : []),
    createInitializeMintInstruction(mint, 0, grader.publicKey, null, TOKEN_2022_PROGRAM_ID),
    createInitializeInstruction({
      programId: TOKEN_2022_PROGRAM_ID,
      metadata: mint,
      updateAuthority: grader.publicKey,
      mint,
      mintAuthority: grader.publicKey,
      name: spec.name,
      symbol: spec.symbol,
      uri: spec.uri,
    }),
  );
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  tx.feePayer = grader.publicKey;
  tx.recentBlockhash = blockhash;
  tx.sign(grader, kp);
  const sig = await conn.sendRawTransaction(tx.serialize());
  // poll (no websockets in Edge Functions), up to ~30 s
  for (let i = 0; i < 20; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st?.err) throw new Error(`mint creation failed: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === 'confirmed' || st?.confirmationStatus === 'finalized') return mint;
    if ((await conn.getBlockHeight('confirmed')) > lastValidBlockHeight) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`mint creation not confirmed (${sig})`);
}

/**
 * Instructions that award VIVA points (always) and the soulbound badge (if passed and not already held).
 * They go into the SAME transaction as record_result, so a retry can't double-award.
 */
export async function rewardInstructions(
  conn: Connection,
  grader: Keypair,
  opts: { student: PublicKey; vivaId: string; vivaTitle: string; score: number; passed: boolean },
): Promise<TransactionInstruction[]> {
  const ixs: TransactionInstruction[] = [];
  const give = (mint: PublicKey, amount: number) => {
    const ata = getAssociatedTokenAddressSync(mint, opts.student, false, TOKEN_2022_PROGRAM_ID);
    ixs.push(
      createAssociatedTokenAccountIdempotentInstruction(grader.publicKey, ata, opts.student, mint, TOKEN_2022_PROGRAM_ID),
      createMintToInstruction(mint, ata, grader.publicKey, amount, [], TOKEN_2022_PROGRAM_ID),
    );
    return ata;
  };

  const points = await ensureMint(conn, grader, { label: 'points', name: 'Viva Points', symbol: 'VIVA', uri: '', soulbound: false });
  if (opts.score > 0) give(points, Math.round(opts.score));

  if (opts.passed) {
    const title = opts.vivaTitle.length > 40 ? `${opts.vivaTitle.slice(0, 39)}…` : opts.vivaTitle;
    const badge = await ensureMint(conn, grader, { label: `badge:${opts.vivaId}`, name: `Viva badge · ${title}`, symbol: 'VIVAB', uri: '', soulbound: true });
    const ata = getAssociatedTokenAddressSync(badge, opts.student, false, TOKEN_2022_PROGRAM_ID);
    const held = await conn.getTokenAccountBalance(ata).then((b) => Number(b.value.amount)).catch(() => 0);
    if (held === 0) give(badge, 1);
  }
  return ixs;
}
