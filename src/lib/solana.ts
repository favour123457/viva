/**
 * Solana helpers.
 *
 * Phase 1 (now): constants + explorer links only, so the app runs in Expo Go.
 * Phase 2: add Mobile Wallet Adapter (@solana-mobile/mobile-wallet-adapter-protocol-web3js)
 * for connect / sign, and the Anchor client for the Viva program:
 *   - create_viva      (teacher)  creates the viva + funds the USDC reward pool
 *   - record_result    (backend)  writes score + transcript hash after grading
 *   - claim_reward     (student)  pays out the pool share if passed
 *   - VIVA points      SPL token minted from the school treasury, transferable between students
 *   - badges           Token-2022 non-transferable (soulbound) tokens
 */
export const CLUSTER = (process.env.EXPO_PUBLIC_SOLANA_CLUSTER ?? 'devnet') as 'devnet' | 'mainnet-beta';
export const RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC ?? 'https://api.devnet.solana.com';
export const VIVA_PROGRAM_ID = process.env.EXPO_PUBLIC_VIVA_PROGRAM_ID ?? '';

export const APP_IDENTITY = {
  name: 'Viva',
  uri: 'https://viva.app',
  icon: 'favicon.png',
};

export function explorerUrl(addressOrTx?: string, kind: 'address' | 'tx' = 'address') {
  const base = 'https://explorer.solana.com';
  const q = `?cluster=${CLUSTER}`;
  return addressOrTx ? `${base}/${kind}/${addressOrTx}${q}` : `${base}/${q}`;
}

export const shortAddress = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

/** grade-viva stores a tx signature, or `result:<address>` when it only knows the Result account. */
export const onchainLink = (onchain: string) =>
  onchain.startsWith('result:') ? explorerUrl(onchain.slice(7), 'address') : explorerUrl(onchain, 'tx');
