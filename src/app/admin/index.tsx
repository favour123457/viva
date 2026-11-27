import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Button, Card, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { permissions, school, staff } from '@/data/mock';
import { colors } from '@/theme';

const cellColor = (v: string) => (v === 'Yes' ? colors.success : v === 'Limit' ? colors.gold : colors.faint);

export default function AdminSchool() {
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
