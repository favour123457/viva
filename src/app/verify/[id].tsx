import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';

import { Button, Card, Row, Screen, Txt } from '@/components/ui';
import { lastResult as r, me, school } from '@/data/mock';
import { explorerUrl } from '@/lib/solana';
import { colors } from '@/theme';

/**
 * Public credential page. On the web build this becomes viva.app/verify/<id>,
 * which is what the QR code / share link opens — no app or wallet needed.
 */
export default function Verify() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // TODO(solana): fetch the result account for `id` and recompute the transcript hash to confirm "Matches"

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={20} weight="extrabold">viva <Txt size={20} weight="medium" color={colors.muted}>verify</Txt></Txt>
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>Close</Txt>
        </Pressable>
      </Row>

      <Card tone="success" style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#14532D', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={34} color={colors.success} />
        </View>
        <Txt size={20} weight="extrabold" color={colors.success}>Verified credential</Txt>
        <Txt size={13} color="#A9C4B6" style={{ textAlign: 'center', lineHeight: 19 }}>
          This result is recorded on Solana and has not been changed since it was issued.
        </Txt>
      </Card>

      <Card>
        <Item k="Student" v={me.name} big />
        <Item k="Viva" v={r.vivaTitle} />
        <Row>
          <View style={{ flex: 1 }}><Item k="Score" v={`${r.score}%`} big /></View>
          <View style={{ flex: 1 }}><Item k="Date" v={r.date} /></View>
        </Row>
        <Item k="Issued by" v={`${school.name} · Mrs Bello`} />
      </Card>

      <Card style={{ gap: 8 }}>
        <KV k="On-chain record" v={r.recordAddress} mono />
        <KV k="Transcript fingerprint" v="Matches" color={colors.success} />
        <KV k="School wallet" v={school.wallet} mono />
        <KV k="Credential ID" v={id ?? '—'} mono />
      </Card>

      <Button title="View on Solana Explorer" onPress={() => WebBrowser.openBrowserAsync(explorerUrl())} />
      <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>Anyone with this link or QR code can check it. No app needed.</Txt>
    </Screen>
  );
}

function Item({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <View>
      <Txt size={12} color={colors.muted}>{k}</Txt>
      <Txt size={big ? 18 : 15} weight={big ? 'extrabold' : 'semibold'}>{v}</Txt>
    </View>
  );
}

function KV({ k, v, mono, color = colors.text }: { k: string; v: string; mono?: boolean; color?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size={13} color={colors.muted}>{k}</Txt>
      <Txt size={13} weight={mono ? 'regular' : 'semibold'} color={color} style={mono ? { fontFamily: 'monospace' } : undefined}>{v}</Txt>
    </Row>
  );
}
