// One-time devnet setup for the demo (safe to re-run: it skips what already exists).
//   ANCHOR_PROVIDER_URL=<devnet rpc> ANCHOR_WALLET=~/.config/solana/id.json \
//     npx ts-node scripts/setup-devnet.ts <supabase viva uuid> <pass_mark> <reward per pass> [pool size]
//
// What it does, with the CLI wallet as school authority AND demo teacher:
//   1. Config (grader = ~/.config/solana/viva-grader.json)   2. School "Greenfield College"
//   3. CLI wallet approved as a teacher                       4. a 6-decimal "test USDC" mint (devnet stand-in)
//   5. the viva, linked to the Supabase viva id               6. reward pool funded
// Prints the values to put in Supabase secrets / .env.
import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import { createMint, getAccount, getAssociatedTokenAddressSync, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token';
import { Keypair, PublicKey } from '@solana/web3.js';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';

import { Viva } from '../target/types/viva';

const [vivaUuid, passMarkArg, rewardArg, poolArg] = process.argv.slice(2);
if (!vivaUuid || !passMarkArg || !rewardArg) {
  console.error('usage: setup-devnet.ts <viva uuid> <pass_mark> <reward per pass> [pool size]');
  process.exit(1);
}
const uuidBytes = (u: string) => Buffer.from(u.replace(/-/g, ''), 'hex');
const STATE = 'scripts/devnet-state.json'; // remembers the test mint between runs (not secret)

async function main() {
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(env.connection, env.wallet, { commitment: 'confirmed' });
  anchor.setProvider(provider);
  const program = anchor.workspace.viva as Program<Viva>;
  const me = (provider.wallet as anchor.Wallet).payer;
  const conn = provider.connection;
  const pda = (...s: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(s, program.programId)[0];
  const grader = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/viva-grader.json`, 'utf8'))),
  );

  const config = pda(Buffer.from('config'));
  if (!(await program.account.config.fetchNullable(config))) {
    await program.methods.initialize(grader.publicKey).accountsPartial({ admin: me.publicKey }).rpc();
    console.log('✓ config created');
  }

  const school = pda(Buffer.from('school'), me.publicKey.toBuffer());
  if (!(await program.account.school.fetchNullable(school))) {
    await program.methods.registerSchool('Greenfield College').accountsPartial({ authority: me.publicKey }).rpc();
    console.log('✓ school registered');
  }
  const teacher = pda(Buffer.from('teacher'), school.toBuffer(), me.publicKey.toBuffer());
  if (!(await program.account.teacher.fetchNullable(teacher))) {
    await program.methods.addTeacher(me.publicKey).accountsPartial({ school, authority: me.publicKey }).rpc();
    console.log('✓ teacher added');
  }

  const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
  if (!state.mint) {
    state.mint = (await createMint(conn, me, me.publicKey, null, 6)).toBase58();
    writeFileSync(STATE, JSON.stringify(state, null, 2));
    console.log('✓ test USDC mint created');
  }
  const mint = new PublicKey(state.mint);

  const id = uuidBytes(vivaUuid);
  const viva = pda(Buffer.from('viva'), school.toBuffer(), id);
  const reward = Math.round(Number(rewardArg) * 1e6);
  if (!(await program.account.viva.fetchNullable(viva))) {
    await program.methods.createViva([...id], Number(passMarkArg), new anchor.BN(reward)).accountsPartial({ school, teacherWallet: me.publicKey }).rpc();
    console.log('✓ viva created');
  }

  const vault = getAssociatedTokenAddressSync(mint, viva, true);
  const have = await getAccount(conn, vault).then((a) => Number(a.amount)).catch(() => 0);
  const want = reward * Number(poolArg ?? 10);
  if (reward > 0 && have < want) {
    const mine = await getOrCreateAssociatedTokenAccount(conn, me, mint, me.publicKey);
    await mintTo(conn, me, mint, mine.address, me, want - have);
    await program.methods
      .fundViva(new anchor.BN(want - have))
      .accountsPartial({ viva, teacher: me.publicKey, mint, teacherTokens: mine.address, tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID })
      .rpc();
    console.log(`✓ pool funded to ${want / 1e6}`);
  }

  console.log('\nSupabase secret  VIVA_SCHOOL=' + school.toBase58());
  console.log('viva account     ' + viva.toBase58());
  console.log('reward mint      ' + mint.toBase58());
  console.log('grader           ' + grader.publicKey.toBase58());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
