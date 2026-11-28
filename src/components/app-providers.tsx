import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MobileWalletProvider } from '@wallet-ui/react-native-web3js';
import type { PropsWithChildren } from 'react';

import { AppConfig } from '@/constants/app-config';

// From the Solana Mobile template (expo-web3js-minimal). Viva only uses one network, so it passes
// MobileWalletProvider the devnet cluster directly (the template's note: "If you only connect to a single
// network, use MobileWalletProvider directly").
const identity = { name: AppConfig.name, uri: AppConfig.uri, icon: AppConfig.icon };
const queryClient = new QueryClient();

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <MobileWalletProvider chain={AppConfig.network.id} endpoint={AppConfig.network.url} identity={identity}>
        {children}
      </MobileWalletProvider>
    </QueryClientProvider>
  );
}
