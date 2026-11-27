import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Card, Header, Row, Screen, Segmented, Txt } from '@/components/ui';
import { leaderboard } from '@/data/mock';
import { colors } from '@/theme';

export default function Leaderboard() {
  const [scope, setScope] = useState('SS2 Gold');
  const [first, second, third] = leaderboard;
  const rest = leaderboard.slice(3);

  return (
    <Screen>
      <Header title="Leaderboard" />
      <Segmented options={['SS2 Gold', 'Whole school', 'This week']} value={scope} onChange={setScope} />

      <Row gap={10} style={{ alignItems: 'flex-end', paddingTop: 6 }}>
        <Podium p={second} height={84} ring={colors.textSoft} block={colors.surface2} />
        <Podium p={first} height={116} ring={colors.gold} block={colors.primary} avatarBg="#3B2A12" big />
        <Podium p={third} height={64} ring={colors.primaryBright} block={colors.highlight} avatarBg="#3B1D7A" />
      </Row>

      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {rest.map((r, i) => (
          <Row key={r.rank} style={{ height: 52, borderBottomWidth: i < rest.length - 1 ? 1 : 0, borderBottomColor: colors.divider }}>
            <Txt weight="bold" color={colors.muted} style={{ width: 22 }}>{r.rank}</Txt>
            <Avatar initials={r.initials} size={36} />
            <Txt size={14} weight="semibold" style={{ flex: 1 }}>{r.name}</Txt>
            <Txt size={14} weight="bold" color={colors.gold}>{r.points.toLocaleString()}</Txt>
          </Row>
        ))}
      </Card>

      <Card tone="highlight" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="trophy-outline" size={28} color={colors.gold} />
        <View style={{ flex: 1 }}>
          <Txt size={14} weight="bold">Term prize: 300 points for the top 3</Txt>
          <Txt size={12} color={colors.textSoft}>Ranks come from results recorded on Solana</Txt>
        </View>
      </Card>
    </Screen>
  );
}

function Podium({ p, height, ring, block, avatarBg, big }: {
  p: (typeof leaderboard)[number];
  height: number;
  ring: string;
  block: string;
  avatarBg?: string;
  big?: boolean;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <Avatar initials={p.initials} size={big ? 60 : 52} ring={ring} bg={avatarBg ?? colors.border} />
      <Txt size={13} weight="semibold">{p.name}</Txt>
      <Txt size={12} color={colors.gold}>{p.points.toLocaleString()}</Txt>
      <View style={{ width: '100%', height, backgroundColor: block, borderTopLeftRadius: 14, borderTopRightRadius: 14, alignItems: 'center', paddingTop: 10 }}>
        <Txt size={big ? 30 : 24} weight="extrabold">{p.rank}</Txt>
      </View>
    </View>
  );
}
