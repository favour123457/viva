import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, Share, View } from 'react-native';

import { CodeBox, TeacherGate } from '@/components/TeacherGate';
import { Avatar, Button, Card, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { permissions, school, staff } from '@/data/mock';
import { loadSchoolOverview, type SchoolOverview } from '@/lib/api';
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
      <TeacherGate requireClass={false}>
        <LiveAdmin />
      </TeacherGate>
    </Screen>
  );
}

function LiveAdmin() {
  const load = useCallback(() => loadSchoolOverview(), []);
  const { data, loading, error, reload } = useLoader<SchoolOverview | null>(load, true);

  if (loading || (!data && !error && data !== null)) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 30 }} />;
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
        <Button title="Go to my classes" variant="outline" onPress={() => router.replace('/teacher/class')} />
      </Card>
    );
  }

  const invite = () =>
    Share.share({
      message: `Join ${data.name} on Viva as a teacher: open the Viva app → Teacher → Continue with wallet → enter the teacher code ${data.teacherCode}`,
    });

  return (
    <View style={{ gap: 16 }}>
      <Card tone="highlight" style={{ gap: 6 }}>
        <Txt size={22} weight="extrabold">{data.name}</Txt>
        {data.onchainAddress ? (
          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(data.onchainAddress!))}>
            <Txt size={12} weight="semibold" color={colors.success}>On Solana · {shortAddress(data.onchainAddress)} →</Txt>
          </Pressable>
        ) : (
          <Txt size={12} color={colors.textSoft} style={{ lineHeight: 18 }}>
            Vivas are recorded on Solana under the Viva platform school (devnet). Reward pools are funded from the Viva
            devnet treasury.
          </Txt>
        )}
      </Card>

      <Card style={{ gap: 10, alignItems: 'center' }}>
        <Txt size={12} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1, alignSelf: 'flex-start' }}>TEACHER CODE</Txt>
        <Txt size={13} color={colors.textSoft} style={{ alignSelf: 'flex-start', lineHeight: 19 }}>
          Teachers enter this after signing in with their wallet to join {data.name}. Only share it with your staff.
        </Txt>
        {data.teacherCode ? <CodeBox code={data.teacherCode} /> : null}
        <Button title="Invite a teacher" icon="share-outline" onPress={invite} style={{ alignSelf: 'stretch' }} />
      </Card>

      <Txt weight="bold">Staff ({data.staff.length})</Txt>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {data.staff.map((p, i) => (
          <Row key={p.id} gap={10} style={{ height: 56, borderBottomWidth: i < data.staff.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
            <Avatar initials={initialsOf(p.name)} size={34} />
            <View style={{ flex: 1 }}>
              <Txt size={14} weight="semibold">{p.name}</Txt>
              <Txt size={12} color={colors.muted}>{p.wallet ? `Wallet ${shortAddress(p.wallet)}` : 'Wallet account'}</Txt>
            </View>
            <Pill label={p.role === 'admin' ? 'Admin' : 'Teacher'} color={colors.primaryPale} bg={colors.highlight} />
          </Row>
        ))}
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt weight="bold">Classes ({data.classes.length})</Txt>
        <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/create')}>
          <Txt size={13} weight="semibold" color={colors.primarySoft}>Set a viva →</Txt>
        </Pressable>
      </Row>
      {data.classes.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {data.classes.map((c, i) => (
            <Row key={c.id} gap={10} style={{ height: 56, borderBottomWidth: i < data.classes.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="semibold">{c.name}</Txt>
                <Txt size={12} color={colors.muted}>{c.teacher}</Txt>
              </View>
              <Txt size={14} weight="bold" style={{ fontFamily: 'monospace', letterSpacing: 2 }}>{c.code}</Txt>
            </Row>
          ))}
        </Card>
      ) : (
        <Card>
          <Txt size={13} color={colors.textSoft}>No classes yet. Teachers create classes after joining your school.</Txt>
        </Card>
      )}

      <Permissions />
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
