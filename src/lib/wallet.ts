/**
 * Solana Mobile: Mobile Wallet Adapter (MWA) on Android, through `@wallet-ui/react-native-web3js`, the wallet
 * library of the official Solana Mobile template (`npx solana-mobile@latest create`, expo-web3js-minimal).
 * MWA opens the wallet app on the phone (Seeker's built-in wallet, Phantom, Solflare…), which shows the user
 * what they're approving. Private keys never touch our app.
 *
 * Screens call `useMobileWallet()` (provider in src/components/app-providers.tsx) and pass it in here:
 *  - connectWallet():   connect → (students) sign a short "link this wallet" message → link-wallet Edge
 *                       Function checks the signature and saves the wallet on the profile (server-side)
 *  - claimReward():     builds the Viva program's claim_reward transaction; the wallet signs and sends it
 *  - sendPoints():      Token-2022 transfer of VIVA points to a classmate
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { createMemoInstruction } from '@solana/spl-memo';
import type { useMobileWallet } from '@wallet-ui/react-native-web3js';
import { Buffer } from 'buffer';
import { NativeModules, TurboModuleRegistry } from 'react-native';

import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { RPC_URL, VIVA_PROGRAM_ID } from '@/lib/solana';

/** false in builds without the MWA native module (e.g. web): screens fall back to demo mode */
export const hasWalletNative =
  TurboModuleRegistry?.get?.('SolanaMobileWalletAdapter') != null || NativeModules?.SolanaMobileWalletAdapter != null;

export type MobileWallet = ReturnType<typeof useMobileWallet>;

const STORE_KEY = 'viva.wallet';
const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
// from program/target/idl/viva.json
const CLAIM_REWARD = Buffer.from([149, 95, 181, 242, 94, 90, 158, 162]);

/** what this phone remembers about the wallet (the MWA auth token itself is cached by wallet-ui) */
export type SavedWallet = { address: string; linked: boolean };

export const connection = () => new Connection(RPC_URL, 'confirmed');

export async function getSavedWallet(): Promise<SavedWallet | null> {
  try {
    const raw = await AsyncStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as SavedWallet) : null;
  } catch {
    return null;
  }
}
const saveWallet = (w: SavedWallet) => AsyncStorage.setItem(STORE_KEY, JSON.stringify(w));
export const forgetWallet = () => AsyncStorage.removeItem(STORE_KEY);

function assertWallet() {
  if (!hasWalletNative) throw new Error('This build of the app has no wallet support. Install the latest APK.');
}

/**
 * The wallet address to build the transaction for. Uses the remembered account (wallet-ui caches the MWA
 * authorization) or the wallet linked on this phone, so the wallet app opens ONCE (to sign), not twice
 * (connect + sign). Only connects first if this phone has never connected.
 */
async function currentAddress(wallet: MobileWallet) {
  // new PublicKey(...): wallet-ui's cache restores `account.address` as a plain base58 string after an app
  // restart (its JSON reviver only rebuilds `publicKey`), and web3.js then crashes on `.equals`.
  if (wallet.account) return new PublicKey(wallet.account.address);
  const saved = await getSavedWallet();
  if (saved?.address) return new PublicKey(saved.address);
  return (await wallet.connect()).address;
}

/** sign + send through the wallet app, then wait for confirmation (poll; ~30 s) */
async function signAndSend(wallet: MobileWallet, conn: Connection, build: (blockhash: string, lastValidBlockHeight: number) => Transaction) {
  const { context, value } = await conn.getLatestBlockhashAndContext('confirmed');
  const tx = build(value.blockhash, value.lastValidBlockHeight);
  const signature = await wallet.signAndSendTransactions(tx, context.slot);
  // The wallet has already sent it. Android blocks our app's network while the wallet app is in front, so the
  // first checks right after coming back can fail (DNS/fetch errors): keep asking instead of giving up.
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    let s;
    try {
      s = (await conn.getSignatureStatuses([signature])).value[0];
    } catch (e) {
      console.warn('confirmation check failed, retrying', e instanceof Error ? e.message : e);
      continue;
    }
    if (s?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(s.err)}`);
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return signature;
  }
  return signature; // sent; explorer will show the final state
}

/**
 * Connect the wallet. With `linkToUserId` (students) it also proves wallet ownership to our server, which
 * saves it on the profile, so exam results are recorded on-chain under this wallet and it can claim rewards.
 */
export async function connectWallet(wallet: MobileWallet, linkToUserId?: string): Promise<SavedWallet & { funded?: boolean }> {
  assertWallet();
  // 1. approve the app in the wallet
  const account = await wallet.connect();
  const address = new PublicKey(account.address).toBase58(); // see currentAddress: may be a string
  const saved = await getSavedWallet();
  let linked = saved?.address === address && !!saved?.linked;
  let funded: boolean | undefined;

  // 2. students: sign the link message, the server checks it and saves the wallet on the profile
  if (linkToUserId) {
    const message = [
      'Viva: link this wallet to my account',
      `user: ${linkToUserId}`,
      `wallet: ${address}`,
      `issued: ${new Date().toISOString()}`,
    ].join('\n');
    const signed = await wallet.signMessages(new TextEncoder().encode(message));
    const res = await callFunction<{ wallet: string; funded: boolean }>('link-wallet', {
      address,
      message,
      signature: Buffer.from(signed).toString('base64'),
    });
    linked = res.wallet === address;
    funded = res.funded;
  }
  const w: SavedWallet = { address, linked };
  await saveWallet(w);
  return { ...w, funded };
}

// ---------- reading Viva program accounts (byte offsets follow the Rust structs, after the 8-byte discriminator)

export type OnchainResult = {
  student: string;
  score: number;
  passed: boolean;
  claimed: boolean;
  transcriptHash: string; // hex
  recordedAt: number; // unix seconds
};
export type OnchainViva = { rewardMint: PublicKey; rewardPerPass: number };

export async function readResult(address: string): Promise<OnchainResult | null> {
  const info = await connection().getAccountInfo(new PublicKey(address));
  if (!info) return null;
  const d = info.data; // viva 8..40 | student 40..72 | attempt 72..88 | score 88 | passed 89 | hash 90..122 | time 122..130 | claimed 130
  return {
    student: new PublicKey(d.subarray(40, 72)).toBase58(),
    score: d[88],
    passed: d[89] === 1,
    claimed: d[130] === 1,
    transcriptHash: Buffer.from(d.subarray(90, 122)).toString('hex'),
    recordedAt: Number(d.readBigInt64LE(122)),
  };
}

async function readViva(address: PublicKey): Promise<OnchainViva> {
  const info = await connection().getAccountInfo(address);
  if (!info) throw new Error('This viva is not on Solana');
  const d = info.data; // school 8..40 | teacher 40..72 | id 72..88 | pass_mark 88 | reward_mint 89..121 | reward u64 121..129
  return { rewardMint: new PublicKey(d.subarray(89, 121)), rewardPerPass: Number(d.readBigUInt64LE(121)) };
}

const ata = (owner: PublicKey, mint: PublicKey, tokenProgram: PublicKey) =>
  PublicKey.findProgramAddressSync([owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];

/** Student signs claim_reward in their wallet. Returns the transaction signature. */
export async function claimReward(wallet: MobileWallet, opts: { viva: string; result: string }): Promise<string> {
  assertWallet();
  const conn = connection();
  const programId = new PublicKey(VIVA_PROGRAM_ID);
  const viva = new PublicKey(opts.viva);
  const result = new PublicKey(opts.result);
  const { rewardMint } = await readViva(viva);
  const mintInfo = await conn.getAccountInfo(rewardMint);
  const tokenProgram = mintInfo?.owner ?? TOKEN_PROGRAM; // works for classic SPL and Token-2022 mints

  const student = await currentAddress(wallet);
  const onchain = await readResult(opts.result);
  if (onchain && onchain.student !== student.toBase58()) {
    throw new Error('This result was recorded for a different wallet. Switch to that wallet and try again.');
  }
  const claim = PublicKey.findProgramAddressSync([Buffer.from('claim'), viva.toBuffer(), student.toBuffer()], programId)[0];
  const ix = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: viva, isSigner: false, isWritable: true },
      { pubkey: result, isSigner: false, isWritable: true },
      { pubkey: claim, isSigner: false, isWritable: true },
      { pubkey: student, isSigner: true, isWritable: true },
      { pubkey: rewardMint, isSigner: false, isWritable: false },
      { pubkey: ata(viva, rewardMint, tokenProgram), isSigner: false, isWritable: true },
      { pubkey: ata(student, rewardMint, tokenProgram), isSigner: false, isWritable: true },
      { pubkey: tokenProgram, isSigner: false, isWritable: false },
      { pubkey: ATA_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: CLAIM_REWARD,
  });
  return signAndSend(wallet, conn, (blockhash, lastValidBlockHeight) =>
    new Transaction({ feePayer: student, blockhash, lastValidBlockHeight }).add(ix),
  );
}

// ---------- VIVA points, badges and USDC held by a wallet (read straight from Solana)

const TOKEN_2022 = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
export const POINTS_MINT = process.env.EXPO_PUBLIC_VIVA_POINTS_MINT ?? '';
export const REWARD_MINT = process.env.EXPO_PUBLIC_REWARD_MINT ?? '';

export type Holdings = { points: number; usdc: number; badges: { mint: string; name: string }[] };

type ParsedTokenAccount = { mint: string; tokenAmount: { amount: string; uiAmount: number | null } };

export async function loadHoldings(owner: string): Promise<Holdings> {
  const conn = connection();
  const who = new PublicKey(owner);
  const [t22, classic] = await Promise.all([
    conn.getParsedTokenAccountsByOwner(who, { programId: TOKEN_2022 }),
    conn.getParsedTokenAccountsByOwner(who, { programId: TOKEN_PROGRAM }),
  ]);
  const info = (a: { account: { data: unknown } }) => (a.account.data as { parsed: { info: ParsedTokenAccount } }).parsed.info;
  const all = [...t22.value, ...classic.value].map(info);

  const points = Number(all.find((a) => a.mint === POINTS_MINT)?.tokenAmount.amount ?? 0);
  const usdc = all.filter((a) => a.mint === REWARD_MINT).reduce((s, a) => s + (a.tokenAmount.uiAmount ?? 0), 0);

  // badges = Token-2022 tokens (not points) whose metadata symbol is VIVAB
  const others = t22.value.map(info).filter((a) => a.mint !== POINTS_MINT && a.tokenAmount.amount !== '0');
  const mints = others.length ? await conn.getMultipleParsedAccounts(others.map((a) => new PublicKey(a.mint))) : { value: [] };
  const badges: Holdings['badges'] = [];
  mints.value.forEach((m, i) => {
    const exts = (m?.data as { parsed?: { info?: { extensions?: { extension: string; state: { name?: string; symbol?: string } }[] } } })?.parsed?.info?.extensions ?? [];
    const meta = exts.find((e) => e.extension === 'tokenMetadata')?.state;
    if (meta?.symbol === 'VIVAB') badges.push({ mint: others[i].mint, name: meta.name ?? 'Viva badge' });
  });
  return { points, usdc, badges };
}

/** Send VIVA points to another wallet (Token-2022 transfer_checked, signed in the wallet app). */
export async function sendPoints(wallet: MobileWallet, to: string, amount: number): Promise<string> {
  assertWallet();
  if (!POINTS_MINT) throw new Error('VIVA points are not set up in this build');
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Enter a whole number of points');
  const conn = connection();
  const mint = new PublicKey(POINTS_MINT);
  const recipient = new PublicKey(to);
  const owner = await currentAddress(wallet);
  const from = ata(owner, mint, TOKEN_2022);
  const dest = ata(recipient, mint, TOKEN_2022);
  const data = Buffer.alloc(10);
  data[0] = 12; // TransferChecked
  let rest = BigInt(amount); // u64 little-endian
  for (let i = 1; i <= 8; i++, rest >>= 8n) data[i] = Number(rest & 0xffn);
  data[9] = 0; // decimals
  return signAndSend(wallet, conn, (blockhash, lastValidBlockHeight) =>
    new Transaction({ feePayer: owner, blockhash, lastValidBlockHeight }).add(
      // create the classmate's points account if they don't have one yet (idempotent)
      new TransactionInstruction({
        programId: ATA_PROGRAM,
        keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: recipient, isSigner: false, isWritable: false },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: TOKEN_2022, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([1]),
      }),
      new TransactionInstruction({
        programId: TOKEN_2022,
        keys: [
          { pubkey: from, isSigner: false, isWritable: true },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ],
        data,
      }),
    ),
  );
}

/**
 * DEV ONLY (Wallet screen, __DEV__): a tiny memo transaction that goes through exactly the same
 * sign-and-send path as claimReward, to check the wallet flow without needing a passed viva.
 */
export async function sendTestTransaction(wallet: MobileWallet): Promise<string> {
  assertWallet();
  const conn = connection();
  const owner = await currentAddress(wallet);
  return signAndSend(wallet, conn, (blockhash, lastValidBlockHeight) =>
    new Transaction({ feePayer: owner, blockhash, lastValidBlockHeight }).add(
      createMemoInstruction(`Viva wallet test ${new Date().toISOString()}`, [owner]),
    ),
  );
}

// ---------- Sign in with Solana (the wallet IS the account) ----------

/** Must be listed in Supabase → Authentication → URL Configuration → Redirect URLs. */
const SIWS_DOMAIN = 'viva.app';
const SIWS_URI = 'https://viva.app';

/**
 * Create or open the Viva account that belongs to this wallet: the wallet signs a standard "Sign in with Solana"
 * message (Mobile Wallet Adapter) and Supabase Auth checks the signature (Web3 provider). No email or password.
 */
export async function signInWithWallet(wallet: MobileWallet): Promise<SavedWallet> {
  assertWallet();
  const address = (wallet.account ? new PublicKey(wallet.account.address) : (await wallet.connect()).address).toString();
  const pk = new PublicKey(address).toBase58();
  const message = [
    `${SIWS_DOMAIN} wants you to sign in with your Solana account:`,
    pk,
    '',
    'Sign in to Viva: voice exams with results on Solana.',
    '',
    'Version: 1',
    `URI: ${SIWS_URI}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join('\n');
  const payload = new TextEncoder().encode(message);
  const signature = detachSignature(payload, await wallet.signMessages(payload));
  const { error } = await supabase.auth.signInWithWeb3({ chain: 'solana', message, signature });
  if (error) {
    if (/provider is disabled/i.test(error.message)) throw new Error('Wallet sign-in is not switched on for this Viva server yet.');
    throw new Error(error.message);
  }
  const saved = await getSavedWallet();
  const w: SavedWallet = { address: pk, linked: saved?.address === pk && !!saved?.linked };
  await saveWallet(w);
  return w;
}

/**
 * MWA wallets may return the 64-byte Ed25519 signature on its own, or the signed message with the signature
 * attached (message+signature or signature+message, e.g. Phantom). Supabase wants just the 64 bytes.
 */
function detachSignature(message: Uint8Array, signed: Uint8Array): Uint8Array {
  if (signed.length === 64) return signed;
  if (signed.length === message.length + 64) {
    const same = (offset: number) => message.every((b, i) => signed[offset + i] === b);
    if (same(0)) return signed.slice(message.length); // message + signature
    if (same(64)) return signed.slice(0, 64); // signature + message
  }
  throw new Error(`The wallet returned an unexpected signature (${signed.length} bytes)`);
}

/** The address of the wallet this Supabase session signed in with, if it is a wallet account. */
export async function sessionWallet(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  const ids = data.user?.identities ?? [];
  if (!ids.some((i) => i.provider === 'web3')) return null;
  const saved = await getSavedWallet();
  return saved?.address && JSON.stringify(data.user).includes(saved.address) ? saved.address : null;
}

/** Wallet accounts: tell the server to record results under this wallet (it checks the account's own identity). */
export async function linkSignedInWallet(address: string): Promise<boolean> {
  const res = await callFunction<{ wallet: string }>('link-wallet', { address, via: 'web3' });
  const linked = res.wallet === address;
  await saveWallet({ address, linked });
  return linked;
}
