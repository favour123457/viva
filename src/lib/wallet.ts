/**
 * Solana Mobile: Mobile Wallet Adapter (MWA) on Android.
 * MWA opens the wallet app on the phone (Seeker's built-in wallet, Phantom, Solflare…), which shows the user
 * what they're approving. Private keys never touch our app.
 *
 *  - connectWallet():   authorize → (students) sign a short "link this wallet" message → link-wallet Edge
 *                       Function checks the signature and saves the wallet on the profile (server-side)
 *  - claimReward():     builds the Viva program's claim_reward transaction; the wallet signs and sends it
 *
 * The MWA package needs a native module that older APKs / Expo Go don't have, so it is loaded lazily with
 * require() only when `hasWalletNative` is true (same pattern as the voice SDK).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { NativeModules, TurboModuleRegistry } from 'react-native';

import { callFunction } from '@/lib/api';
import { APP_IDENTITY, CLUSTER, RPC_URL, VIVA_PROGRAM_ID } from '@/lib/solana';

export const hasWalletNative =
  TurboModuleRegistry?.get?.('SolanaMobileWalletAdapter') != null || NativeModules?.SolanaMobileWalletAdapter != null;

const STORE_KEY = 'viva.wallet';
const CHAIN = `solana:${CLUSTER === 'mainnet-beta' ? 'mainnet' : CLUSTER}`;
const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
// from program/target/idl/viva.json
const CLAIM_REWARD = Buffer.from([149, 95, 181, 242, 94, 90, 158, 162]);

export type SavedWallet = { address: string; authToken: string; linked: boolean };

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

/* eslint-disable @typescript-eslint/no-require-imports */
type MwaWallet = {
  authorize(p: { chain: string; identity: typeof APP_IDENTITY; auth_token?: string }): Promise<{
    auth_token: string;
    accounts: { address: string }[];
  }>;
  signMessages(p: { addresses: string[]; payloads: Uint8Array[] }): Promise<Uint8Array[]>;
  signAndSendTransactions(p: { transactions: Transaction[] }): Promise<string[]>;
};
function transact<T>(fn: (wallet: MwaWallet) => Promise<T>): Promise<T> {
  if (!hasWalletNative) throw new Error('This build of the app has no wallet support yet. Install the latest APK.');
  const mwa = require('@solana-mobile/mobile-wallet-adapter-protocol-web3js');
  return mwa.transact(fn);
}
/* eslint-enable @typescript-eslint/no-require-imports */

/** authorize, reusing the saved token so the wallet doesn't ask again every time */
async function authorize(wallet: MwaWallet) {
  const saved = await getSavedWallet();
  let auth;
  try {
    auth = await wallet.authorize({ chain: CHAIN, identity: APP_IDENTITY, auth_token: saved?.authToken });
  } catch (e) {
    if (!saved?.authToken) throw e;
    auth = await wallet.authorize({ chain: CHAIN, identity: APP_IDENTITY }); // token expired → ask fresh
  }
  const account = auth.accounts[0];
  const address = new PublicKey(Buffer.from(account.address, 'base64')).toBase58();
  return { auth, account, address, saved };
}

/**
 * Connect the wallet. With `linkToUserId` (students) it also proves wallet ownership to our server, which
 * saves it on the profile, so exam results are recorded on-chain under this wallet and it can claim rewards.
 */
export async function connectWallet(linkToUserId?: string): Promise<SavedWallet & { funded?: boolean }> {
  // 1. inside one wallet session: approve the app, and (students) sign the link message
  const session = await transact(async (wallet) => {
    const a = await authorize(wallet);
    if (!linkToUserId) return { ...a, link: null };
    const message = [
      'Viva: link this wallet to my account',
      `user: ${linkToUserId}`,
      `wallet: ${a.address}`,
      `issued: ${new Date().toISOString()}`,
    ].join('\n');
    const [signed] = await wallet.signMessages({
      addresses: [a.account.address],
      payloads: [new TextEncoder().encode(message)],
    });
    return { ...a, link: { message, signature: Buffer.from(signed).toString('base64') } };
  });

  // 2. back in the app: the server checks the signature and saves the wallet on the profile
  let linked = session.saved?.address === session.address && !!session.saved?.linked;
  let funded: boolean | undefined;
  if (session.link) {
    const res = await callFunction<{ wallet: string; funded: boolean }>('link-wallet', {
      address: session.address,
      ...session.link,
    });
    linked = res.wallet === session.address;
    funded = res.funded;
  }
  const w: SavedWallet = { address: session.address, authToken: session.auth.auth_token, linked };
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
export async function claimReward(opts: { viva: string; result: string }): Promise<string> {
  const conn = connection();
  const programId = new PublicKey(VIVA_PROGRAM_ID);
  const viva = new PublicKey(opts.viva);
  const result = new PublicKey(opts.result);
  const { rewardMint } = await readViva(viva);
  const mintInfo = await conn.getAccountInfo(rewardMint);
  const tokenProgram = mintInfo?.owner ?? TOKEN_PROGRAM; // works for classic SPL and Token-2022 mints

  const signature = await transact(async (wallet) => {
    const { address } = await authorize(wallet);
    const student = new PublicKey(address);
    const onchain = await readResult(opts.result);
    if (onchain && onchain.student !== address) {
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
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
    const tx = new Transaction({ feePayer: student, blockhash, lastValidBlockHeight }).add(ix);
    const [sig] = await wallet.signAndSendTransactions({ transactions: [tx] });
    return sig;
  });

  // wait for confirmation (poll; ~30 s)
  for (let i = 0; i < 20; i++) {
    const { value } = await conn.getSignatureStatuses([signature]);
    const s = value[0];
    if (s?.err) throw new Error(`Claim failed on-chain: ${JSON.stringify(s.err)}`);
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return signature;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return signature; // sent; explorer will show the final state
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
export async function sendPoints(to: string, amount: number): Promise<string> {
  if (!POINTS_MINT) throw new Error('VIVA points are not set up in this build');
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Enter a whole number of points');
  const conn = connection();
  const mint = new PublicKey(POINTS_MINT);
  const recipient = new PublicKey(to);
  return transact(async (wallet) => {
    const { address } = await authorize(wallet);
    const owner = new PublicKey(address);
    const from = ata(owner, mint, TOKEN_2022);
    const dest = ata(recipient, mint, TOKEN_2022);
    const data = Buffer.alloc(10);
    data[0] = 12; // TransferChecked
    let rest = BigInt(amount); // u64 little-endian
    for (let i = 1; i <= 8; i++, rest >>= 8n) data[i] = Number(rest & 0xffn);
    data[9] = 0; // decimals
    const tx = new Transaction({ feePayer: owner, ...(await conn.getLatestBlockhash('confirmed')) }).add(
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
    );
    const [sig] = await wallet.signAndSendTransactions({ transactions: [tx] });
    return sig;
  });
}
