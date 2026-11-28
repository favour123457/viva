// One-time (idempotent): let the SERVER publish vivas on-chain for teachers who sign in with email.
//  - approves the grader key as a teacher of the demo school (school authority = CLI wallet)
//  - fills the grader's test-USDC account (the "school treasury" the server funds reward pools from)
//   ANCHOR_PROVIDER_URL=<rpc> ANCHOR_WALLET=~/.config/solana/id.json npx ts-node scripts/server-treasury.ts [usdc]
import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import { getAccount, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token';
import { Keypair, PublicKey } from '@solana/web3.js';
import { readFileSync } from 'fs';
import { homedir } from 'os';

import { Viva } from '../target/types/viva';

async function main() {
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(env.connection, env.wallet, { commitment: 'confirmed' });
  anchor.setProvider(provider);
  const program = anchor.workspace.viva as Program<Viva>;
  const me = (provider.wallet as anchor.Wallet).payer;
  const conn = provider.connection;
  const grader = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/viva-grader.json`, 'utf8'))));
  const pda = (...s: Buffer[]) => PublicKey.findProgramAddressSync(s, program.programId)[0];

  const school = pda(Buffer.from('school'), me.publicKey.toBuffer());
  const teacher = pda(Buffer.from('teacher'), school.toBuffer(), grader.publicKey.toBuffer());
  if (!(await program.account.teacher.fetchNullable(teacher))) {
    await program.methods.addTeacher(grader.publicKey).accountsPartial({ school, authority: me.publicKey }).rpc();
    console.log('✓ grader approved as teacher');
  }

  const mint = new PublicKey(JSON.parse(readFileSync('scripts/devnet-state.json', 'utf8')).mint);
  const ata = await getOrCreateAssociatedTokenAccount(conn, me, mint, grader.publicKey);
  const want = Number(process.argv[2] ?? 10_000) * 1e6;
  const have = Number((await getAccount(conn, ata.address)).amount);
  if (have < want) {
    await mintTo(conn, me, mint, ata.address, me, want - have);
    console.log(`✓ treasury topped up to ${want / 1e6} test-USDC`);
  }
  console.log('treasury', ata.address.toBase58(), 'teacher PDA', teacher.toBase58());
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
