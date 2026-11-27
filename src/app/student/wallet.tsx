import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { Avatar, Button, Card, Row, Screen, Txt } from '@/components/ui';
import { activity, classmates, me } from '@/data/mock';
import { colors, fonts } from '@/theme';

export default function Wallet() {
  const [to, setTo] = useState(classmates[0].name);
  const [amount, setAmount] = useState('50');
  const [note, setNote] = useState('Thanks for the Krebs notes!');

  // TODO(solana): SPL token transfer of VIVA points via Mobile Wallet Adapter
  const send = () => Alert.alert('Points sent', `${amount} points to ${to}\n“${note}”`);

  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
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
