import { Ionicons } from '@expo/vector-icons';
import { Link, router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { Avatar, Button, Card, IconButton, Pill, ProgressBar, Row, Screen, Txt, type IconName } from '@/components/ui';
import { me, nextViva } from '@/data/mock';
import { useStudentName } from '@/lib/student';
import { colors } from '@/theme';

const quick: { label: string; icon: IconName; href: Href }[] = [
  { label: 'Results', icon: 'bar-chart-outline', href: '/viva/result' },
  { label: 'Schedule', icon: 'calendar-outline', href: '/student/schedule' },
  { label: 'Class chat', icon: 'chatbox-outline', href: '/student/chat' },
  { label: 'Leaderboard', icon: 'trophy-outline', href: '/student/leaderboard' },
  { label: 'Badges', icon: 'ribbon-outline', href: '/student/achievements' },
  { label: 'Wallet', icon: 'wallet-outline', href: '/student/wallet' },
];

export default function StudentHome() {
  const student = useStudentName();
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      <Row>
        <Avatar initials={student.initials} size={46} bg="#3B1D7A" ring={colors.primaryBright} />
        <View style={{ flex: 1 }}>
          <Txt size={13} color={colors.muted}>Good evening</Txt>
          <Txt size={17} weight="bold">{student.name}</Txt>
        </View>
        <Link href="/student/wallet" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Points balance" style={styles.pointsPill}>
            <Ionicons name="logo-usd" size={14} color={colors.gold} />
            <Txt size={14} weight="bold" color={colors.gold}>{me.points.toLocaleString()}</Txt>
          </Pressable>
        </Link>
        <IconButton icon="notifications-outline" label="Notifications" />
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="bold">Level {me.level} · {me.levelName}</Txt>
          <Txt size={13} color={colors.muted}>{me.xp} / {me.xpNext.toLocaleString()} XP</Txt>
        </Row>
        <ProgressBar value={(me.xp / me.xpNext) * 100} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat value={String(me.vivasPassed)} label="Vivas passed" />
          <Stat value={String(me.badges)} label="Badges" />
          <Stat value={`#${me.classRank}`} label="In class" />
        </Row>
      </Card>

      <Card tone="highlight" style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>NEXT VIVA</Txt>
          <Pill label={`${nextViva.rewardUsdc} USDC pool`} color={colors.gold} bg="#3B2A12" />
        </Row>
        <Txt size={18} weight="bold">{nextViva.title}</Txt>
        <Txt size={13} color={colors.textSoft}>
          Due {nextViva.due} · {nextViva.minutes}-minute oral · Pass mark {nextViva.passMark}%
        </Txt>
        <Button title="Start viva" icon="mic" height={48} onPress={() => router.push('/viva/live')} />
      </Card>

      <Txt size={16} weight="bold">Quick access</Txt>
      <View style={styles.grid}>
        {quick.map((q) => (
          <Link key={q.label} href={q.href} asChild>
            <Pressable accessibilityRole="button" style={styles.tile}>
              <Ionicons name={q.icon} size={22} color={colors.primarySoft} />
              <Txt size={13} weight="semibold">{q.label}</Txt>
            </Pressable>
          </Link>
        ))}
      </View>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt size={22} weight="extrabold">{value}</Txt>
      <Txt size={12} color={colors.muted}>{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '31.5%',
    height: 82,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
