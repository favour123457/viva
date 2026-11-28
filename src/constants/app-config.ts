import type { SolanaCluster } from '@wallet-ui/react-native-web3js';

import { CLUSTER, RPC_URL } from '@/lib/solana';

/** From the Solana Mobile template: the app identity wallets show, and the network we use. */
export class AppConfig {
  static name = 'Viva';
  static uri = 'https://viva.app';
  static icon = 'favicon.png';
  static network: SolanaCluster = {
    id: CLUSTER === 'mainnet-beta' ? 'solana:mainnet' : 'solana:devnet',
    label: CLUSTER === 'mainnet-beta' ? 'Mainnet' : 'Devnet',
    url: RPC_URL,
  };
}
