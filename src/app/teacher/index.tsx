import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Avatar, Button, Card, Pill, Row, Screen, Txt, type IconName } from '@/components/ui';
import { loadStaffState, type StaffState } from '@/lib/api';
import { initialsOf } from '@/lib/student';
import { hasSupabase, supabase } from '@/lib/supabase';
import { loadClassVivas, useTeacherClasses, type ClassViva } from '@/lib/teacher';
import { colors } from '@/theme';

/** Teacher home: pick a class, share its code, see its vivas, jump to the other teacher screens. */
export default function TeacherHome() {
  if (!hasSupabase) {
    // demo mode: the original teacher screens work on sample data
    return (
      <Screen>
        <Txt size={24} weight="extrabold">Teacher</Txt>
        <Button title="Set a new viva" onPress={() => router.push('/teacher/create')} />
        <Button title="Class results" variant="outline" onPress={() => router.push('/teacher/class')} />
      </Screen>
    );
  }
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav variant="teacher" />}>
      <TeacherGate>
        <Dashboard />
      </TeacherGate>
    </Screen>
  );
}

function Dashboard() {
  const { classes, current, select, reload, error } = useTeacherClasses();
  const [me, setMe] = useState<(StaffState & { schoolName: string | null }) | null>(null);
  // vivas of the selected class (kept with the class id so switching classes shows a loader, not old data)
  const [vivaState, setVivaState] = useState<{ classId: string; list: ClassViva[] } | null>(null);

  useEffect(() => {
    loadStaffState().then(async (s) => {
      if (!s) return;
      const { data } = s.schoolId ? await supabase.from('schools').select('name').eq('id', s.schoolId).maybeSingle() : { data: null };
      setMe({ ...s, schoolName: data?.name ?? null });
    });
  }, []);

  useEffect(() => {
    if (!current) return;
    const id = current.id;
    loadClassVivas(id).then(
      (list) => setVivaState({ classId: id, list }),
      () => setVivaState({ classId: id, list: [] }),
    );
  }, [current]);
  const vivas = vivaState && current && vivaState.classId === current.id ? vivaState.list : null;

  if (!classes) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;

  const share = () =>
    current &&
    Share.share({
      message: `Join ${current.name} on Viva: open the Viva app → Student → Continue with wallet → Join your class → code ${current.code}`,
    });

  const actions: { label: string; icon: IconName; href: Href; show?: boolean }[] = [
    { label: 'Classes', icon: 'people-outline', href: '/teacher/classes' },
    { label: 'New viva', icon: 'add-circle-outline', href: '/teacher/create' },
    { label: 'Results', icon: 'bar-chart-outline', href: '/teacher/class' },
    { label: 'Schedule', icon: 'calendar-outline', href: '/teacher/schedule' },
    { label: 'Chat', icon: 'chatbox-outline', href: '/teacher/chat' },
    { label: 'School', icon: 'business-outline', href: '/admin', show: me?.role === 'admin' },
  ];

  return (
    <View style={{ gap: 18 }}>
      <Row>
        <Avatar initials={initialsOf(me?.name ?? 'T')} size={46} bg="#3B1D7A" ring={colors.primaryBright} />
        <View style={{ flex: 1 }}>
          <Txt size={13} color={colors.muted}>{me?.role === 'admin' ? 'School admin' : 'Teacher'}</Txt>
          <Txt size={17} weight="bold" numberOfLines={1}>{me?.name ?? '…'}</Txt>
          {me?.schoolName ? <Txt size={12} color={colors.muted}>{me.schoolName}</Txt> : null}
        </View>
      </Row>

      <View style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={12} weight="bold" color={colors.muted} style={{ letterSpacing: 1 }}>YOUR CLASSES</Txt>
          <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/classes')} hitSlop={8}>
            <Txt size={13} weight="semibold" color={colors.primarySoft}>See all ({classes.length}) →</Txt>
          </Pressable>
        </Row>
        <ClassSwitcher
          classes={classes}
          currentId={current?.id ?? null}
          onSelect={select}
          onCreated={async (id) => {
            select(id);
            await reload();
          }}
        />
        {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
      </View>

      {current ? (
        <Card tone="highlight" style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={20} weight="extrabold">{current.name}</Txt>
              <Txt size={13} color={colors.textSoft}>{current.members} student{current.members === 1 ? '' : 's'}</Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt size={11} weight="bold" color={colors.primarySoft}>CLASS CODE</Txt>
              <Txt size={22} weight="extrabold" style={{ fontFamily: 'monospace', letterSpacing: 3 }}>{current.code}</Txt>
            </View>
          </Row>
          <Button title="Share class code" icon="share-outline" variant="outline" height={44} onPress={share} />
        </Card>
      ) : null}

      <View style={styles.grid}>
        {actions
          .filter((a) => a.show !== false)
          .map((a) => (
            <Pressable key={a.label} accessibilityRole="button" onPress={() => router.push(a.href)} style={styles.tile}>
              <Ionicons name={a.icon} size={22} color={colors.primarySoft} />
              <Txt size={13} weight="semibold">{a.label}</Txt>
            </Pressable>
          ))}
      </View>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="bold">Vivas in this class</Txt>
        <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/create')}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>+ New</Txt>
        </Pressable>
      </Row>
      {vivas === null ? (
        <ActivityIndicator color={colors.primarySoft} />
      ) : vivas.length === 0 ? (
        <Card style={{ gap: 6 }}>
          <Txt weight="bold">No vivas yet</Txt>
          <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
            Paste links to your notes or slides and Viva builds a spoken exam from them.
          </Txt>
          <Button title="Set your first viva" icon="sparkles-outline" height={46} onPress={() => router.push('/teacher/create')} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {vivas.map((v, i) => (
            <Pressable
              key={v.id}
              accessibilityRole="button"
              onPress={() => router.push(v.published ? '/teacher/class' : '/teacher/create')}
              style={[styles.row, i < vivas.length - 1 && styles.rowLine]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Txt size={14} weight="semibold" numberOfLines={1}>{v.title}</Txt>
                <Txt size={12} color={colors.muted}>
                  {v.minutes} min · pass {v.passMark}%{v.rewardUsdc ? ` · ${v.rewardUsdc} USDC` : ''}
                  {v.dueAt ? ` · due ${new Date(v.dueAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : ''}
                </Txt>
              </View>
              <Pill
                label={v.published ? 'Published' : 'Draft'}
                color={v.published ? colors.success : colors.gold}
                bg={v.published ? colors.successBg : colors.goldBg}
              />
            </Pressable>
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    width: '22%',
    height: 78,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.divider },
});
