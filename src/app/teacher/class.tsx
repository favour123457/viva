import { Ionicons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Avatar, Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { classResults } from '@/data/mock';
import { hasSupabase } from '@/lib/supabase';
import { useTeacherClasses } from '@/lib/teacher';
import { loadTeacherClass, useLoader, type ClassAttempt } from '@/lib/vivaData';
import { colors } from '@/theme';

const toneColor = { ok: colors.success, warn: colors.gold, bad: colors.danger } as const;

export default function TeacherClass() {
  if (!hasSupabase) return <MockTeacherClass />;
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav variant="teacher" />}>
      <Header title="Results" subtitle="Live results for the selected class" />
      <TeacherGate>
        <ClassResults />
      </TeacherGate>
    </Screen>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function describe(a: ClassAttempt): { text: string; tone: keyof typeof toneColor } {
  if (a.status === 'in_progress') return { text: 'Taking it now', tone: 'warn' };
  if (a.status === 'submitted' || a.status === 'grading') return { text: 'Being marked', tone: 'warn' };
  if (a.status === 'needs_review' || a.score == null) return { text: 'Needs your review', tone: 'warn' };
  const base = a.passed ? 'Passed' : 'Not yet';
  return { text: a.needsReview ? `${base} · review flagged` : base, tone: a.needsReview ? 'warn' : a.passed ? 'ok' : 'bad' };
}

function ClassResults() {
  const { classes, current, select, reload } = useTeacherClasses();
  if (!classes) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 32 }} />;
  return (
    <View style={{ gap: 16 }}>
      <ClassSwitcher
        classes={classes}
        currentId={current?.id ?? null}
        onSelect={select}
        onCreated={async (id) => {
          select(id);
          await reload();
        }}
      />
      {current ? <LiveClass key={current.id} classId={current.id} /> : null}
    </View>
  );
}

function LiveClass({ classId }: { classId: string }) {
  const load = useCallback(() => loadTeacherClass(classId), [classId]);
  const { data, error, loading, reload } = useLoader(load, true);

  if (loading && !data) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 32 }} />;
  if (error) return <Txt color={colors.danger}>{error}</Txt>;
  if (!data) return <Txt color={colors.textSoft}>You don’t have a class yet.</Txt>;

  const graded = data.attempts.filter((a) => a.score != null);
  const avg = graded.length ? Math.round(graded.reduce((n, a) => n + (a.score ?? 0), 0) / graded.length) : null;
  const passed = graded.filter((a) => a.passed).length;
  const flagged = data.attempts.filter((a) => a.needsReview).length;

  // TODO: transcript + audio replay screen, with score override
  const open = (a: ClassAttempt) =>
    Alert.alert(
      a.studentName,
      [
        a.score != null ? `Score: ${a.score}%` : 'Not scored yet',
        a.feedback ? `\nFeedback: ${a.feedback}` : '',
        a.reviewReasons.length ? `\nWhy it was flagged:\n• ${a.reviewReasons.join('\n• ')}` : '\nNo review flags.',
      ].join(''),
    );

  return (
    <View style={{ gap: 16 }}>
      <Txt size={13} color={colors.textSoft}>{data.className}{data.vivaTitle ? ` · ${data.vivaTitle}` : ''}</Txt>
      <View style={styles.grid}>
        <Stat value={`${data.attempts.length} / ${data.members}`} label="Taken" />
        <Stat value={avg != null ? `${avg}%` : '—'} label="Class average" />
        <Stat value={String(passed)} label="Passed" color={colors.success} />
        <Stat value={String(flagged)} label="Flagged for review" color={flagged ? colors.gold : colors.text} />
      </View>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="bold">Results</Txt>
        <Pressable accessibilityRole="button" onPress={reload}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>{loading ? 'Refreshing…' : 'Refresh'}</Txt>
        </Pressable>
      </Row>
      {data.attempts.length === 0 ? (
        <Txt size={14} color={colors.textSoft}>No one has taken the viva yet.</Txt>
      ) : (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {data.attempts.map((a, i) => {
            const d = describe(a);
            return (
              <Pressable
                key={a.id}
                accessibilityRole="button"
                accessibilityLabel={`${a.studentName}, ${d.text}`}
                onPress={() => open(a)}>
                <Row gap={10} style={{ height: 58, borderBottomWidth: i < data.attempts.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
                  <Avatar initials={initials(a.studentName)} size={34} />
                  <View style={{ flex: 1 }}>
                    <Txt size={14} weight="semibold">{a.studentName}</Txt>
                    <Txt size={12} color={toneColor[d.tone]}>{d.text}</Txt>
                  </View>
                  <Txt weight="extrabold">{a.score ?? '—'}</Txt>
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </Row>
              </Pressable>
            );
          })}
        </Card>
      )}
    </View>
  );
}

function MockTeacherClass() {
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
