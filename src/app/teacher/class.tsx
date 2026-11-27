import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { classResults } from '@/data/mock';
import { colors } from '@/theme';

const toneColor = { ok: colors.success, warn: colors.gold, bad: colors.danger } as const;

export default function TeacherClass() {
  // TODO(solana): mint VIVA points from school treasury to the top 3 wallets
  const reward = () => Alert.alert('Points sent', 'Tunde, Chioma and Ada received 100 points each.');

  return (
    <Screen>
      <Header title="SS2 Gold · Biology 201" subtitle="Viva closes Fri 6pm" />

      <View style={styles.grid}>
        <Stat value="24 / 32" label="Taken" />
        <Stat value="71%" label="Class average" />
        <Stat value="17" label="Passed" color={colors.success} />
        <Stat value="85 USDC" label="Paid from pool" color={colors.gold} />
      </View>

      <Txt weight="bold">Results</Txt>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {classResults.map((r, i) => (
          <Row key={r.name} gap={10} style={{ height: 58, borderBottomWidth: i < classResults.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
            <Avatar initials={r.initials} size={34} />
            <View style={{ flex: 1 }}>
              <Txt size={14} weight="semibold">{r.name}</Txt>
              <Txt size={12} color={toneColor[r.tone]}>{r.status}</Txt>
            </View>
            <Txt weight="extrabold">{r.score}</Txt>
            {/* TODO: open transcript + audio replay, with override */}
            <Pressable accessibilityRole="button" accessibilityLabel={`Listen to ${r.name}'s viva`} style={styles.play}>
              <Ionicons name="play" size={14} color={colors.primarySoft} />
            </Pressable>
          </Row>
        ))}
      </Card>

      <Card tone="highlight" style={{ gap: 10, padding: 14 }}>
        <Txt size={14} weight="bold">Reward top scorers</Txt>
        <Txt size={12} color={colors.textSoft}>Tunde, Chioma and Ada · 100 VIVA points each</Txt>
        <Button title="Send 300 points" height={46} onPress={reward} />
      </Card>
    </Screen>
  );
}

function Stat({ value, label, color = colors.text }: { value: string; label: string; color?: string }) {
  return (
    <Card style={{ width: '48%', padding: 12, gap: 2 }}>
      <Txt size={22} weight="extrabold" color={color}>{value}</Txt>
      <Txt size={12} color={colors.muted}>{label}</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  play: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
