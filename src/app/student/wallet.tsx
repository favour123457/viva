import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { Avatar, Button, Card, Row, Screen, Txt } from '@/components/ui';
import { activity, classmates, me } from '@/data/mock';
import { explorerUrl, shortAddress } from '@/lib/solana';
import { hasSupabase, supabase } from '@/lib/supabase';
import { useLoader } from '@/lib/vivaData';
import { useMobileWallet } from '@wallet-ui/react-native-web3js';
import { getSavedWallet, hasWalletNative, loadHoldings, sendPoints, sendTestTransaction, type Holdings } from '@/lib/wallet';
import { colors, fonts } from '@/theme';

/** Real on-chain wallet when a wallet is connected (new APK + .env); otherwise the original demo screen. */
export default function Wallet() {
  const [address, setAddress] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    getSavedWallet().then((w) => setAddress(w?.address ?? null));
  }, []);
  if (address === undefined) return null;
  if (hasSupabase && hasWalletNative && address) return <LiveWallet address={address} />;
  return <MockWallet />;
}

type Mate = { id: string; full_name: string; wallet: string };

function LiveWallet({ address }: { address: string }) {
  const load = useCallback(async () => {
    const [holdings, mates] = await Promise.all([
      loadHoldings(address),
      supabase.from('profiles').select('id, full_name, wallet').not('wallet', 'is', null).neq('wallet', address).limit(12),
    ]);
    return { holdings, mates: (mates.data ?? []) as Mate[] };
  }, [address]);
  const { data, error, loading, reload } = useLoader<{ holdings: Holdings; mates: Mate[] }>(load, true);
  const [to, setTo] = useState<Mate | null>(null);
  const [amount, setAmount] = useState('10');
  const [busy, setBusy] = useState(false);
  const wallet = useMobileWallet();

  const send = async () => {
    if (!to) return;
    setBusy(true);
    try {
      const sig = await sendPoints(wallet, to.wallet, Number(amount));
      Alert.alert('Points sent', `${amount} VIVA to ${to.full_name}`, [
        { text: 'View on Explorer', onPress: () => WebBrowser.openBrowserAsync(explorerUrl(sig, 'tx')) },
        { text: 'OK' },
      ]);
      setTimeout(reload, 2500);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Not sent', /declin|reject|cancel/i.test(msg) ? 'You cancelled in the wallet.' : msg);
    } finally {
      setBusy(false);
    }
  };

  const h = data?.holdings;
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      {__DEV__ ? <DevTestTransaction /> : null}
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={24} weight="extrabold">Wallet</Txt>
        <Pressable accessibilityRole="link" style={styles.addr} onPress={() => WebBrowser.openBrowserAsync(explorerUrl(address))}>
          <Txt size={13} color={colors.textSoft} style={{ fontFamily: 'monospace' }}>{shortAddress(address)}</Txt>
        </Pressable>
      </Row>

      <Card tone="highlight" style={{ gap: 14, padding: 18 }}>
        {loading && !h ? (
          <ActivityIndicator color={colors.primarySoft} />
        ) : (
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Txt size={13} color={colors.textSoft}>VIVA points</Txt>
              <Txt size={34} weight="extrabold">{(h?.points ?? 0).toLocaleString()}</Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt size={13} color={colors.textSoft}>USDC (devnet)</Txt>
              <Txt size={20} weight="bold" color={colors.gold}>{(h?.usdc ?? 0).toFixed(2)}</Txt>
            </View>
          </Row>
        )}
        {error ? <Txt size={12} color={colors.danger}>{error}</Txt> : null}
        <Button title="Refresh" variant="outline" height={40} onPress={reload} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Txt weight="bold">Badges (soulbound)</Txt>
        {h?.badges.length ? (
          h.badges.map((b) => (
            <Pressable key={b.mint} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(b.mint))}>
              <Row gap={10}>
                <View style={[styles.actIcon, { backgroundColor: colors.goldBg }]}><Txt weight="extrabold" color={colors.gold}>★</Txt></View>
                <Txt size={14} weight="semibold" style={{ flex: 1 }}>{b.name}</Txt>
              </Row>
            </Pressable>
          ))
        ) : (
          <Txt size={13} color={colors.muted}>Pass a viva to earn a badge. Badges can’t be transferred — they prove it was you.</Txt>
        )}
      </Card>

      <Card style={{ gap: 12 }}>
        <Txt weight="bold">Send points to a classmate</Txt>
        {data?.mates.length ? (
          <Row gap={14} style={{ flexWrap: 'wrap' }}>
            {data.mates.map((m) => {
              const on = to?.id === m.id;
              const initials = m.full_name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
              return (
                <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setTo(m)} style={{ alignItems: 'center', gap: 4 }}>
                  <Avatar initials={initials} size={44} bg={on ? colors.primary : colors.border} ring={on ? colors.primaryPale : undefined} />
                  <Txt size={12} weight="semibold" color={on ? colors.text : colors.textSoft}>{m.full_name.split(' ')[0]}</Txt>
                </Pressable>
              );
            })}
          </Row>
        ) : (
          <Txt size={13} color={colors.muted}>No classmates have connected a wallet yet.</Txt>
        )}
        <TextInput value={amount} onChangeText={setAmount} keyboardType="number-pad" style={[styles.input, { fontFamily: fonts.bold, fontSize: 16 }]} accessibilityLabel="Amount" />
        <Button
          title={busy ? 'Waiting for your wallet…' : to ? `Send ${amount || 0} VIVA to ${to.full_name.split(' ')[0]}` : 'Pick a classmate'}
          height={48}
          disabled={!to || busy}
          onPress={send}
        />
      </Card>

    </Screen>
  );
}

/** DEV ONLY: checks the Mobile Wallet Adapter sign + send flow (same path as Claim) with a memo transaction. */
function DevTestTransaction() {
  const wallet = useMobileWallet();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      const sig = await sendTestTransaction(wallet);
      setResult({ ok: true, text: 'Signed in your wallet and confirmed on devnet ✓', sig });
    } catch (e) {
      console.warn('test transaction failed', e, (e as Error)?.stack);
      setResult({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 10, borderStyle: 'dashed' }}>
      <Txt size={12} weight="bold" color={colors.gold}>DEV TEST (not in the real app)</Txt>
      <Button title={busy ? 'Waiting for your wallet…' : 'Test wallet transaction'} icon="flask-outline" height={48} disabled={busy} onPress={run} />
      {result ? <Txt size={13} color={result.ok ? colors.success : colors.danger}>{result.text}</Txt> : null}
      {result?.sig ? (
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(result.sig, 'tx'))}>
          <Txt size={13} weight="semibold" color={colors.success}>View on Solana Explorer →</Txt>
        </Pressable>
      ) : null}
    </Card>
  );
}

function MockWallet() {
  const [to, setTo] = useState(classmates[0].name);
  const [amount, setAmount] = useState('50');
  const [note, setNote] = useState('Thanks for the Krebs notes!');

  // TODO(solana): SPL token transfer of VIVA points via Mobile Wallet Adapter
  const send = () => Alert.alert('Points sent', `${amount} points to ${to}\n“${note}”`);

  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      {__DEV__ ? <DevTestTransaction /> : null}
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={24} weight="extrabold">Wallet</Txt>
        <View style={styles.addr}><Txt size={13} color={colors.textSoft} style={{ fontFamily: 'monospace' }}>{me.wallet}</Txt></View>
      </Row>

      <Card tone="highlight" style={{ gap: 14, padding: 18 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Txt size={13} color={colors.textSoft}>VIVA points</Txt>
            <Txt size={34} weight="extrabold">{me.points.toLocaleString()}</Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt size={13} color={colors.textSoft}>USDC</Txt>
            <Txt size={20} weight="bold" color={colors.gold}>{me.usdc.toFixed(2)}</Txt>
          </View>
        </Row>
        <Row gap={10}>
          <Button title="Send" height={44} style={{ flex: 1 }} />
          <Button title="Receive" variant="outline" height={44} style={{ flex: 1 }} />
        </Row>
      </Card>

      <Card>
        <Txt weight="bold">Send points to a classmate</Txt>
        <Row gap={14}>
          {classmates.map((c) => {
            const on = c.name === to;
            return (
              <Pressable key={c.name} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setTo(c.name)} style={{ alignItems: 'center', gap: 4 }}>
                <Avatar initials={c.initials} size={44} bg={on ? colors.primary : colors.border} ring={on ? colors.primaryPale : undefined} />
                <Txt size={12} weight="semibold" color={on ? colors.text : colors.textSoft}>{c.name}</Txt>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" style={{ alignItems: 'center', gap: 4 }}>
            <View style={styles.find}><Txt size={18} color={colors.primarySoft}>+</Txt></View>
            <Txt size={12} weight="semibold" color={colors.textSoft}>Find</Txt>
          </Pressable>
        </Row>
        <Row gap={10} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt size={12} color={colors.muted}>Amount</Txt>
            <TextInput value={amount} onChangeText={setAmount} keyboardType="number-pad" style={[styles.input, { fontFamily: fonts.bold, fontSize: 16 }]} accessibilityLabel="Amount" />
          </View>
          <View style={{ flex: 2, gap: 4 }}>
            <Txt size={12} color={colors.muted}>Note</Txt>
            <TextInput value={note} onChangeText={setNote} style={styles.input} accessibilityLabel="Note" placeholderTextColor={colors.faint} />
          </View>
        </Row>
        <Button title={`Send ${amount || 0} points to ${to}`} height={48} onPress={send} />
      </Card>

      <Txt weight="bold">Activity</Txt>
      <View style={{ gap: 10 }}>
        {activity.map((a) => {
          const look =
            a.kind === 'points' ? { bg: colors.highlight, fg: colors.primaryPale, sym: '+' }
            : a.kind === 'usdc' ? { bg: colors.goldBg, fg: colors.gold, sym: '$' }
            : { bg: colors.surface2, fg: colors.muted, sym: '−' };
          return (
            <Row key={a.title}>
              <View style={[styles.actIcon, { backgroundColor: look.bg }]}><Txt weight="extrabold" color={look.fg}>{look.sym}</Txt></View>
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="semibold">{a.title}</Txt>
                <Txt size={12} color={colors.muted}>{a.when}</Txt>
              </View>
              <Txt weight="bold" color={a.kind === 'sent' ? colors.textSoft : look.fg}>{a.amount}</Txt>
            </Row>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  addr: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  find: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.highlightBorder, alignItems: 'center', justifyContent: 'center' },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, color: colors.text, paddingHorizontal: 12, fontFamily: fonts.medium, fontSize: 14 },
  actIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
