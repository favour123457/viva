import { useMobileWallet } from '@wallet-ui/react-native-web3js';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { explorerUrl } from '@/lib/solana';
import { claimReward, hasWalletNative, readResult, type OnchainResult } from '@/lib/wallet';
import { colors } from '@/theme';

const NO_WALLET = '11111111111111111111111111111111'; // result recorded before a wallet was linked

/**
 * "Claim X USDC" on the result screen: the student signs the Viva program's claim_reward in their wallet
 * (Mobile Wallet Adapter). The program checks they passed, that it's their result, and that it's the first claim.
 */
export function ClaimReward({ reward, viva, result }: { reward: number; viva?: string; result?: string }) {
  const [onchain, setOnchain] = useState<OnchainResult | null | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const wallet = useMobileWallet();

  useEffect(() => {
    if (!result) return;
    readResult(result)
      .then(setOnchain)
      .catch(() => setOnchain(null));
  }, [result]);

  if (!result || !viva) {
    return <Note text="Your reward can be claimed once the result is saved on Solana (a few seconds)." />;
  }
  if (!hasWalletNative) return <Note text="Install the latest app build to claim rewards with your wallet." />;
  if (onchain === 'loading') return <Note text="Checking your reward on Solana…" />;
  if (onchain && onchain.student === NO_WALLET) {
    return <Note text="This viva was taken without a linked wallet, so its reward can’t be claimed. Connect your wallet on the welcome screen before your next viva." />;
  }
  if (tx || onchain?.claimed) {
    return (
      <Card tone="success" style={{ gap: 6 }}>
        <Txt weight="bold" color={colors.success}>Reward claimed ✓</Txt>
        {tx ? (
          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(tx, 'tx'))}>
            <Txt size={13} weight="semibold" color={colors.success}>See the payment on Solana Explorer →</Txt>
          </Pressable>
        ) : null}
      </Card>
    );
  }

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      setTx(await claimReward(wallet, { viva, result }));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10 }}>
      <Button title={busy ? 'Waiting for your wallet…' : `Claim ${reward} USDC`} icon="wallet-outline" disabled={busy} onPress={claim} />
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
    </Card>
  );
}

function Note({ text }: { text: string }) {
  return (
    <Card style={{ padding: 12 }}>
      <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>{text}</Txt>
    </Card>
  );
}

function friendly(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/declin|reject|cancel/i.test(msg)) return 'You cancelled in the wallet.';
  if (/no.*wallet.*found|ERROR_WALLET_NOT_FOUND/i.test(msg)) return 'No Solana wallet app found. Install Phantom or Solflare.';
  if (/insufficient|0x1\b/i.test(msg)) return 'Your wallet needs a little devnet SOL for the fee.';
  if (/already in use/i.test(msg)) return 'This reward was already claimed.';
  if (/PoolEmpty|0x1775/i.test(msg)) return 'The reward pool is empty. Ask your teacher to top it up.';
  return msg;
}
