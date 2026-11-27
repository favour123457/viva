// Runs against the program deployed on devnet (our laptop is too small for a local validator):
//   anchor test --skip-build --skip-deploy --skip-local-validator
// Each run uses brand-new school/teacher/student wallets, so it can be repeated.
// Needs the grader key at ~/.config/solana/viva-grader.json (it must match Config.grader).
import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import {
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from '@solana/spl-token';
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { expect } from 'chai';
import { randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { homedir } from 'os';

import { Viva } from '../target/types/viva';

const seed = (s: string) => Buffer.from(s);
const pda = (programId: PublicKey, ...seeds: (Buffer | Uint8Array)[]) =>
  PublicKey.findProgramAddressSync(seeds, programId)[0];

/** Retry a read until it passes (a just-confirmed write can take a moment to show up on every RPC node). */
async function eventually<T>(read: () => Promise<T>, check: (v: T) => void, tries = 10): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const v = await read();
      check(v);
      return v;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

async function expectError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    expect(String(e)).to.include(code);
    return;
  }
  expect.fail(`expected error ${code}`);
}

describe('viva', () => {
  // 'confirmed' everywhere: devnet RPCs are load-balanced, 'processed' reads can come from a node that's behind
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(env.connection, env.wallet, { commitment: 'confirmed', preflightCommitment: 'confirmed' });
  anchor.setProvider(provider);
  const program = anchor.workspace.viva as Program<Viva>;
  const conn = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;

  const grader = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(`${homedir()}/.config/solana/viva-grader.json`, 'utf8'))),
  );
  const schoolAuthority = Keypair.generate();
  const teacher = Keypair.generate();
  const student = Keypair.generate();
  const otherStudent = Keypair.generate();
  const stranger = Keypair.generate();

  const config = pda(program.programId, seed('config'));
  const school = pda(program.programId, seed('school'), schoolAuthority.publicKey.toBuffer());
  const vivaId = randomBytes(16);
  const viva = pda(program.programId, seed('viva'), school.toBuffer(), vivaId);
  const REWARD = 5_000_000; // 5 "USDC" (6 decimals)
  let mint: PublicKey;

  before(async () => {
    // fund the throwaway wallets from the CLI wallet (cheaper and more reliable than airdrops)
    const tx = new Transaction();
    for (const kp of [schoolAuthority, teacher, student, otherStudent, stranger]) {
      tx.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: kp.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
    }
    await provider.sendAndConfirm(tx);

    const existing = await program.account.config.fetchNullable(config);
    if (!existing) {
      await program.methods.initialize(grader.publicKey).accounts({ admin: payer.publicKey }).rpc();
    } else {
      expect(existing.grader.toBase58()).to.equal(grader.publicKey.toBase58(), 'Config.grader is a different key');
    }

    // a stand-in for USDC: our own 6-decimal token, minted to the teacher
    mint = await createMint(conn, payer, payer.publicKey, null, 6);
    const t = await getOrCreateAssociatedTokenAccount(conn, payer, mint, teacher.publicKey);
    await mintTo(conn, payer, mint, t.address, payer, 100_000_000);
  });

  it('registers a school and adds a teacher', async () => {
    await program.methods.registerSchool('Greenfield College').accounts({ authority: schoolAuthority.publicKey }).signers([schoolAuthority]).rpc();
    await program.methods.addTeacher(teacher.publicKey).accounts({ school, authority: schoolAuthority.publicKey }).signers([schoolAuthority]).rpc();
    const s = await program.account.school.fetch(school);
    expect(s.name).to.equal('Greenfield College');
  });

  it('only a school authority can add teachers', async () => {
    await expectError(
      program.methods.addTeacher(stranger.publicKey).accounts({ school, authority: stranger.publicKey }).signers([stranger]).rpc(),
      'ConstraintHasOne',
    );
  });

  it('a non-teacher cannot create a viva', async () => {
    await expectError(
      program.methods
        .createViva([...randomBytes(16)], 60, new anchor.BN(REWARD))
        .accounts({ school, teacherWallet: stranger.publicKey })
        .signers([stranger])
        .rpc(),
      'AccountNotInitialized',
    );
  });

  it('teacher creates and funds a viva (escrow owned by the viva PDA)', async () => {
    await program.methods.createViva([...vivaId], 60, new anchor.BN(REWARD)).accounts({ school, teacherWallet: teacher.publicKey }).signers([teacher]).rpc();
    await program.methods
      .fundViva(new anchor.BN(2 * REWARD))
      .accounts({
        viva,
        teacher: teacher.publicKey,
        mint,
        teacherTokens: getAssociatedTokenAddressSync(mint, teacher.publicKey),
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
      })
      .signers([teacher])
      .rpc();
    const vault = await getAccount(conn, getAssociatedTokenAddressSync(mint, viva, true));
    expect(Number(vault.amount)).to.equal(2 * REWARD);
    await eventually(() => program.account.viva.fetch(viva), (v) => expect(v.rewardMint.toBase58()).to.equal(mint.toBase58()));
  });

  const passAttempt = randomBytes(16);
  const failAttempt = randomBytes(16);
  const hash = randomBytes(32);

  it('only the grader can record results', async () => {
    await expectError(
      program.methods
        .recordResult([...randomBytes(16)], student.publicKey, 99, [...hash])
        .accounts({ viva, grader: stranger.publicKey })
        .signers([stranger])
        .rpc(),
      'NotGrader',
    );
  });

  it('grader records a pass and a fail; pass/fail is decided on-chain', async () => {
    await program.methods.recordResult([...passAttempt], student.publicKey, 75, [...hash]).accounts({ viva, grader: grader.publicKey }).signers([grader]).rpc();
    await program.methods.recordResult([...failAttempt], otherStudent.publicKey, 40, [...hash]).accounts({ viva, grader: grader.publicKey }).signers([grader]).rpc();
    const passPda = pda(program.programId, seed('result'), viva.toBuffer(), passAttempt);
    const failPda = pda(program.programId, seed('result'), viva.toBuffer(), failAttempt);
    await eventually(() => program.account.vivaResult.fetch(passPda), (r) => {
      expect(r.score).to.equal(75);
      expect(r.passed).to.equal(true);
      expect(Buffer.from(r.transcriptHash).equals(hash)).to.equal(true);
    });
    await eventually(() => program.account.vivaResult.fetch(failPda), (f) => expect(f.passed).to.equal(false));
  });

  it('a result cannot be recorded twice for the same attempt', async () => {
    await expectError(
      program.methods.recordResult([...passAttempt], student.publicKey, 100, [...hash]).accounts({ viva, grader: grader.publicKey }).signers([grader]).rpc(),
      'already in use',
    );
  });

  const claimAccounts = (who: Keypair, attempt: Buffer) => ({
    viva,
    result: pda(program.programId, seed('result'), viva.toBuffer(), attempt),
    student: who.publicKey,
    mint,
    tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
  });

  it('a failing student cannot claim', async () => {
    await expectError(
      program.methods.claimReward().accounts(claimAccounts(otherStudent, failAttempt)).signers([otherStudent]).rpc(),
      'NotPassed',
    );
  });

  it("nobody can claim someone else's reward", async () => {
    await expectError(
      program.methods.claimReward().accounts(claimAccounts(stranger, passAttempt)).signers([stranger]).rpc(),
      'NotYourResult',
    );
  });

  it('a passing student claims once', async () => {
    await program.methods.claimReward().accounts(claimAccounts(student, passAttempt)).signers([student]).rpc();
    const mine = await getAccount(conn, getAssociatedTokenAddressSync(mint, student.publicKey));
    expect(Number(mine.amount)).to.equal(REWARD);
    await eventually(
      () => program.account.vivaResult.fetch(pda(program.programId, seed('result'), viva.toBuffer(), passAttempt)),
      (r) => expect(r.claimed).to.equal(true),
    );

    await expectError(
      program.methods.claimReward().accounts(claimAccounts(student, passAttempt)).signers([student]).rpc(),
      'already in use',
    );
  });
});
