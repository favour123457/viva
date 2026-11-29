import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { CodeBox, TeacherGate } from '@/components/TeacherGate';
import { Avatar, Button, Card, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { permissions, school, staff } from '@/data/mock';
import { loadSchoolDashboard, loadSchoolOverview, removeStaff, type SchoolDashboard, type SchoolOverview } from '@/lib/api';
import { explorerUrl, shortAddress } from '@/lib/solana';
import { initialsOf } from '@/lib/student';
import { hasSupabase } from '@/lib/supabase';
import { useLoader } from '@/lib/vivaData';
import { colors } from '@/theme';

const cellColor = (v: string) => (v === 'Yes' ? colors.success : v === 'No' ? colors.faint : colors.gold);

export default function AdminSchool() {
  if (!hasSupabase) return <MockAdmin />;
  return (
    <Screen>
      <Header title="School admin" subtitle="Your school on Viva" onBack={() => router.replace('/')} />
      <TeacherGate requireClass={false} schoolMode="register">
        <LiveAdmin />
      </TeacherGate>
    </Screen>
  );
}

function LiveAdmin() {
  const load = useCallback(async () => {
    const overview = await loadSchoolOverview();
    // school-wide numbers come from a server function; if it isn't installed yet the page still works
    const stats = overview ? await loadSchoolDashboard().catch(() => null) : null;
    return overview ? { overview, stats } : null;
  }, []);
  const { data, loading, error, reload } = useLoader<{ overview: SchoolOverview; stats: SchoolDashboard | null } | null>(load, true);

  if (loading && !data) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 30 }} />;
  if (error) {
    return (
      <Card style={{ gap: 8 }}>
        <Txt size={13} color={colors.danger}>{error}</Txt>
        <Button title="Try again" variant="outline" onPress={reload} />
      </Card>
    );
  }
  if (!data) {
    return (
      <Card style={{ gap: 6 }}>
        <Txt weight="bold">Only school admins see this page</Txt>
        <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
          You’re a teacher at your school. Ask your school admin if you need the teacher code or a change to your school.
        </Txt>
        <Button title="Go to my classes" variant="outline" onPress={() => router.replace('/teacher')} />
      </Card>
    );
  }

  const { overview: o, stats } = data;
  const byClass = new Map((stats?.classes ?? []).map((c) => [c.id, c]));
  const taken = (stats?.classes ?? []).reduce((n, c) => n + c.taken, 0);
  const passed = (stats?.classes ?? []).reduce((n, c) => n + c.passed, 0);
  const teachers = o.staff.filter((p) => p.role === 'teacher').length;

  const invite = () =>
    Share.share({
      message: `Join ${o.name} on Viva as a teacher: open the Viva app → Teacher → Continue with wallet → enter the teacher code ${o.teacherCode}`,
    });
  const remove = (p: SchoolOverview['staff'][number]) =>
    Alert.alert(`Remove ${p.name}?`, 'They will no longer be a teacher at your school. Their account stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => removeStaff(p.id).then(reload, (e) => Alert.alert('Could not remove', e instanceof Error ? e.message : String(e))),
      },
    ]);

  return (
    <View style={{ gap: 16 }}>
      <Card tone="highlight" style={{ gap: 6 }}>
        <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>YOUR SCHOOL</Txt>
        <Txt size={22} weight="extrabold">{o.name}</Txt>
        {o.onchainAddress ? (
          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(o.onchainAddress!))}>
            <Txt size={12} weight="semibold" color={colors.success}>On Solana · {shortAddress(o.onchainAddress)} →</Txt>
          </Pressable>
        ) : (
          <Txt size={12} color={colors.textSoft} style={{ lineHeight: 18 }}>
            Results are recorded on Solana (devnet) under the Viva platform school; reward pools come from the Viva devnet treasury.
          </Txt>
        )}
      </Card>

      <View style={styles.stats}>
        <Stat value={teachers} label="Teachers" />
        <Stat value={o.classes.length} label="Classes" />
        <Stat value={stats ? stats.students : '—'} label="Students" />
        <Stat value={stats ? `${passed}/${taken}` : '—'} label="Vivas passed" />
      </View>

      <Row gap={10}>
        <Button title="Teach a class" icon="easel-outline" variant="outline" height={46} style={{ flex: 1 }} onPress={() => router.push('/teacher')} />
        <Button title="Invite teacher" icon="share-outline" height={46} style={{ flex: 1 }} onPress={invite} />
      </Row>

      <Card style={{ gap: 10, alignItems: 'center' }}>
        <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1, alignSelf: 'flex-start' }}>TEACHER CODE</Txt>
        <Txt size={13} color={colors.textSoft} style={{ alignSelf: 'flex-start', lineHeight: 19 }}>
          Teachers enter this after signing in with their wallet to join {o.name}. Only share it with your staff.
        </Txt>
        {o.teacherCode ? <CodeBox code={o.teacherCode} /> : null}
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="bold">Classes ({o.classes.length})</Txt>
        <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/classes')}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>Search →</Txt>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={reload}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>{loading ? 'Refreshing…' : 'Refresh'}</Txt>
        </Pressable>
      </Row>
      {o.classes.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {o.classes.map((c, i) => {
            const st = byClass.get(c.id);
            return (
              <Row key={c.id} gap={10} style={[styles.row, i < o.classes.length - 1 && styles.rowLine]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt size={14} weight="semibold">{c.name}</Txt>
                  <Txt size={12} color={colors.muted}>
                    {c.teacher}
                    {st ? ` · ${st.students} students · ${st.vivas} viva${st.vivas === 1 ? '' : 's'} · ${st.passed}/${st.taken} passed` : ''}
                  </Txt>
                </View>
                <Txt size={14} weight="bold" style={{ fontFamily: 'monospace', letterSpacing: 2 }}>{c.code}</Txt>
              </Row>
            );
          })}
        </Card>
      ) : (
        <Card>
          <Txt size={13} color={colors.textSoft}>No classes yet. Teachers create classes after joining your school, or tap “Teach a class”.</Txt>
        </Card>
      )}

      <Txt weight="bold">Staff ({o.staff.length})</Txt>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {o.staff.map((p, i) => (
          <Row key={p.id} gap={10} style={[styles.row, i < o.staff.length - 1 && styles.rowLine]}>
            <Avatar initials={initialsOf(p.name)} size={34} />
            <View style={{ flex: 1 }}>
              <Txt size={14} weight="semibold">{p.name}</Txt>
              <Txt size={12} color={colors.muted}>{p.wallet ? `Wallet ${shortAddress(p.wallet)}` : 'Signed in with a wallet'}</Txt>
            </View>
            <Pill label={p.role === 'admin' ? 'Admin' : 'Teacher'} color={colors.primaryPale} bg={colors.highlight} />
            {p.role === 'teacher' ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`} hitSlop={10} onPress={() => remove(p)}>
                <Ionicons name="person-remove-outline" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </Row>
        ))}
      </Card>

      {stats?.recent.length ? (
        <>
          <Txt weight="bold">Recent results</Txt>
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {stats.recent.map((r, i) => (
              <Row key={r.id} gap={10} style={[styles.row, i < stats.recent.length - 1 && styles.rowLine]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt size={14} weight="semibold">{r.student}</Txt>
                  <Txt size={12} color={colors.muted} numberOfLines={1}>{r.viva} · {r.class}</Txt>
                </View>
                <Txt weight="extrabold" color={r.status === 'needs_review' ? colors.gold : r.passed ? colors.success : colors.text}>
                  {r.score != null ? `${r.score}%` : 'Review'}
                </Txt>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <Permissions />
    </View>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Txt size={22} weight="extrabold">{String(value)}</Txt>
      <Txt size={12} color={colors.muted}>{label}</Txt>
    </View>
  );
}

// What the app and the Solana program actually enforce today
const livePermissions = [
  { action: 'Invite teachers (teacher code)', admin: 'Yes', teacher: 'No', student: 'No' },
  { action: 'Create classes', admin: 'Yes', teacher: 'Yes', student: 'No' },
  { action: 'Set & publish vivas', admin: 'Yes', teacher: 'Yes', student: 'No' },
  { action: 'Review / override scores', admin: 'Own class', teacher: 'Own class', student: 'No' },
  { action: 'Take vivas, claim rewards', admin: 'No', teacher: 'No', student: 'Yes' },
  { action: 'Write results on Solana', admin: 'No', teacher: 'No', student: 'No' },
];

function Permissions() {
  return (
    <>
      <Txt weight="bold">Who can do what</Txt>
      <Card style={{ gap: 8, paddingVertical: 12 }}>
        <Row gap={6}>
          <View style={{ flex: 2 }} />
          {['Admin', 'Teacher', 'Student'].map((h) => (
            <Txt key={h} size={11} weight="bold" color={colors.muted} style={{ flex: 1, textTransform: 'uppercase' }}>{h}</Txt>
          ))}
        </Row>
        {livePermissions.map((p) => (
          <Row key={p.action} gap={6}>
            <Txt size={13} style={{ flex: 2 }}>{p.action}</Txt>
            <Txt size={13} color={cellColor(p.admin)} style={{ flex: 1 }}>{p.admin}</Txt>
            <Txt size={13} color={cellColor(p.teacher)} style={{ flex: 1 }}>{p.teacher}</Txt>
            <Txt size={13} color={cellColor(p.student)} style={{ flex: 1 }}>{p.student}</Txt>
          </Row>
        ))}
        <Txt size={12} color={colors.muted} style={{ lineHeight: 17 }}>
          Results are written to Solana only by Viva’s grader key, and pass/fail is decided by the program from the pass mark.
        </Txt>
      </Card>
    </>
  );
}

/** Demo mode (no backend): the original design with sample data. */
function MockAdmin() {
  return (
    <Screen>
      <DemoBanner />
      <Header title={school.name} subtitle="Registered school · on Solana" subtitleColor={colors.success} onBack={() => router.replace('/')} />

      <Card tone="highlight" style={{ gap: 12 }}>
        <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1 }}>SCHOOL TREASURY</Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Txt size={26} weight="extrabold" color={colors.gold}>{school.treasuryUsdc.toLocaleString()}</Txt>
            <Txt size={12} color={colors.textSoft}>USDC for reward pools</Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt size={26} weight="extrabold">{school.pointsToIssue.toLocaleString()}</Txt>
            <Txt size={12} color={colors.textSoft}>VIVA points to issue</Txt>
          </View>
        </Row>
        <Row gap={10}>
          {/* TODO(solana): transfer USDC into the school treasury PDA */}
          <Button title="Top up" height={42} style={{ flex: 1 }} />
          <Button title="Set teacher limits" variant="outline" height={42} style={{ flex: 1 }} />
        </Row>
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="bold">Staff</Txt>
        {/* TODO(solana): add_teacher instruction — only the school admin wallet can sign it */}
        <Button title="+ Invite teacher" variant="outline" height={36} />
      </Row>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {staff.map((s, i) => (
          <Row key={s.name} gap={10} style={{ height: 56, borderBottomWidth: i < staff.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
            <Avatar initials={s.initials} size={34} />
            <View style={{ flex: 1 }}>
              <Txt size={14} weight="semibold">{s.name}</Txt>
              <Txt size={12} color={colors.muted}>{s.sub}</Txt>
            </View>
            {s.role === 'Pending' ? <Pill label="Pending" color={colors.gold} bg={colors.goldBg} /> : <Pill label={s.role} color={colors.primaryPale} bg={colors.highlight} />}
          </Row>
        ))}
      </Card>

      <Txt weight="bold">Who can do what</Txt>
      <Card style={{ gap: 8, paddingVertical: 12 }}>
        <Row gap={6}>
          <View style={{ flex: 2 }} />
          {['Admin', 'Teacher', 'Student'].map((h) => (
            <Txt key={h} size={11} weight="bold" color={colors.muted} style={{ flex: 1, textTransform: 'uppercase' }}>{h}</Txt>
          ))}
        </Row>
        {permissions.map((p) => (
          <Row key={p.action} gap={6}>
            <Txt size={13} style={{ flex: 2 }}>{p.action}</Txt>
            <Txt size={13} color={cellColor(p.admin)} style={{ flex: 1 }}>{p.admin}</Txt>
            <Txt size={13} color={cellColor(p.teacher)} style={{ flex: 1 }}>{p.teacher}</Txt>
            <Txt size={13} color={cellColor(p.student)} style={{ flex: 1 }}>{p.student}</Txt>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    flexGrow: 1,
    width: '45%',
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  row: { minHeight: 56, paddingVertical: 8 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.divider },
});
