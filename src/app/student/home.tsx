import { Ionicons } from '@expo/vector-icons';
import { Link, router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { DemoBanner } from '@/components/DemoBanner';
import { Avatar, Button, Card, IconButton, Pill, ProgressBar, Row, Screen, Txt, type IconName } from '@/components/ui';
import { me, nextViva } from '@/data/mock';
import { useStudent, useStudentClasses } from '@/lib/student';
import { hasSupabase } from '@/lib/supabase';
import { loadStudentHome, loadStudentProgress, type StudentHomeData, type StudentProgress } from '@/lib/vivaData';
import { colors } from '@/theme';

const quick: { label: string; icon: IconName; href: Href }[] = [
  { label: 'Results', icon: 'bar-chart-outline', href: '/viva/result' },
  { label: 'Schedule', icon: 'calendar-outline', href: '/student/schedule' },
  { label: 'Class chat', icon: 'chatbox-outline', href: '/student/chat' },
  { label: 'Leaderboard', icon: 'trophy-outline', href: '/student/leaderboard' },
  { label: 'Badges', icon: 'ribbon-outline', href: '/student/achievements' },
  { label: 'Wallet', icon: 'wallet-outline', href: '/student/wallet' },
  { label: 'My classes', icon: 'people-outline', href: '/student/classes' },
];

export default function StudentHome() {
  const student = useStudent();
  // the student's classes; the selected one drives the next-viva card (live mode, once joined)
  const myClasses = useStudentClasses(hasSupabase && !!student.joined);
  const classId = myClasses.current?.id ?? null;
  const [liveState, setLiveState] = useState<{ classId: string; data: StudentHomeData | null } | null>(null);
  const [progress, setProgress] = useState<StudentProgress | null>(null);
  useEffect(() => {
    if (!hasSupabase || !classId) return;
    loadStudentHome(classId).then(
      (data) => setLiveState({ classId, data }),
      (e) => {
        console.warn('student home failed', e);
        setLiveState({ classId, data: null });
      },
    );
  }, [classId]);
  useEffect(() => {
    if (hasSupabase) loadStudentProgress().then(setProgress, (e) => console.warn('progress failed', e));
  }, []);
  const live = liveState && liveState.classId === classId ? liveState.data : undefined;
  const next = !hasSupabase
    ? { title: nextViva.title, line: `Due ${nextViva.due} · ${nextViva.minutes}-minute oral · Pass mark ${nextViva.passMark}%`, reward: nextViva.rewardUsdc }
    : live?.viva
      ? {
          title: live.viva.title,
          line: `${live.viva.dueAt ? `Due ${new Date(live.viva.dueAt).toLocaleDateString()} · ` : ''}${live.viva.minutes}-minute oral · Pass mark ${live.viva.passMark}%`,
          reward: live.viva.rewardUsdc,
        }
      : null;
  // real accounts start from zero; the numbers below are demo data only in demo mode
  const demo = !hasSupabase;
  const stats = demo
    ? { points: me.points, level: me.level, levelName: me.levelName, xp: me.xp, passed: me.vivasPassed, badges: me.badges, rank: `#${me.classRank}` }
    : (() => {
        // 1 VIVA point per mark, on Solana; every 1,000 points is a level
        const points = progress?.points ?? 0;
        const level = 1 + Math.floor(points / 1000);
        const names = ['Newcomer', 'Learner', 'Scholar', 'Expert', 'Master'];
        return {
          points,
          level,
          levelName: names[Math.min(level - 1, names.length - 1)],
          xp: points % 1000,
          passed: progress?.passed ?? 0,
          badges: progress?.badges.length ?? 0,
          rank: '—',
        };
      })();
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      <DemoBanner />
      <Row>
        <Avatar initials={student.initials} size={46} bg="#3B1D7A" ring={colors.primaryBright} />
        <View style={{ flex: 1 }}>
          <Txt size={13} color={colors.muted}>{student.joined === false ? 'Welcome to Viva' : 'Good evening'}</Txt>
          <Txt size={17} weight="bold">{student.joined === false ? 'New student' : student.name}</Txt>
          {live ? (
            <Txt size={12} color={colors.muted} numberOfLines={1}>{[live.className, live.schoolName].filter(Boolean).join(' · ')}</Txt>
          ) : null}
        </View>
        <Link href="/student/wallet" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Points balance" style={styles.pointsPill}>
            <Ionicons name="logo-usd" size={14} color={colors.gold} />
            <Txt size={14} weight="bold" color={colors.gold}>{stats.points.toLocaleString()}</Txt>
          </Pressable>
        </Link>
        <IconButton icon="notifications-outline" label="Notifications" />
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="bold">Level {stats.level} · {stats.levelName}</Txt>
          <Txt size={13} color={colors.muted}>{stats.xp} / {me.xpNext.toLocaleString()} XP</Txt>
        </Row>
        <ProgressBar value={(stats.xp / me.xpNext) * 100} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat value={String(stats.passed)} label="Vivas passed" />
          <Stat value={String(stats.badges)} label="Badges" />
          {demo ? <Stat value={stats.rank} label="In class" /> : <Stat value={progress?.best != null ? `${progress.best}%` : '—'} label="Best score" />}
        </Row>
      </Card>

      {myClasses.classes && myClasses.classes.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt size={12} weight="bold" color={colors.muted} style={{ letterSpacing: 1 }}>MY CLASSES</Txt>
            <Pressable accessibilityRole="link" onPress={() => router.push('/student/classes')} hitSlop={8}>
              <Txt size={13} weight="semibold" color={colors.primarySoft}>See all ({myClasses.classes.length}) →</Txt>
            </Pressable>
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {myClasses.classes.map((c) => {
              const on = c.id === classId;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => myClasses.select(c.id)}
                  style={[styles.classChip, on && styles.classChipOn]}
                >
                  <Txt size={13} weight="bold" color={on ? colors.white : colors.textSoft} numberOfLines={1}>{c.name}</Txt>
                  {c.school ? <Txt size={11} color={on ? colors.primaryPale : colors.muted} numberOfLines={1}>{c.school}</Txt> : null}
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" onPress={() => router.push('/student/join')} style={[styles.classChip, styles.classChipAdd]}>
              <Txt size={13} weight="bold" color={colors.primarySoft}>+ Join another</Txt>
              <Txt size={11} color={colors.muted}>class code</Txt>
            </Pressable>
          </ScrollView>
        </View>
      ) : null}

      {student.joined === false ? (
        <Card tone="highlight" style={{ gap: 10 }}>
          <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>GET STARTED</Txt>
          <Txt size={18} weight="bold">Join your class</Txt>
          <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
            Enter your name and the class code from your teacher to see your vivas, class chat and leaderboard.
            No code yet? Try the demo class.
          </Txt>
          <Button title="Join your class" icon="people-outline" height={48} onPress={() => router.push('/student/join')} />
        </Card>
      ) : next ? (
        <Card tone="highlight" style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>NEXT VIVA</Txt>
            {next.reward > 0 ? <Pill label={`${next.reward} USDC reward`} color={colors.gold} bg="#3B2A12" /> : null}
          </Row>
          <Txt size={18} weight="bold">{next.title}</Txt>
          <Txt size={13} color={colors.textSoft}>{next.line}</Txt>
          {live?.taken ? (
            <Button title="See your result" icon="bar-chart-outline" variant="outline" height={48} onPress={() => router.push('/viva/result')} />
          ) : (
            <Button
              title="Start viva"
              icon="mic"
              height={48}
              onPress={() => router.push(live?.viva ? { pathname: '/viva/live', params: { viva: live.viva.id } } : '/viva/live')}
            />
          )}
        </Card>
      ) : (
        <Card style={{ gap: 6 }}>
          <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>NEXT VIVA</Txt>
          <Txt weight="bold">{live === undefined ? 'Loading your class…' : 'No viva yet'}</Txt>
          {live !== undefined ? (
            <Txt size={13} color={colors.textSoft}>Your teacher hasn’t published a viva for {live?.className ?? 'your class'} yet. Check back soon.</Txt>
          ) : null}
        </Card>
      )}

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
  classChip: {
    minWidth: 120,
    maxWidth: 220,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 2,
  },
  classChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  classChipAdd: { borderStyle: 'dashed', borderColor: colors.highlightBorder, justifyContent: 'center' },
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
