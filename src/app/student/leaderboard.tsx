import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Avatar, Card, Header, Row, Screen, Segmented, Txt } from '@/components/ui';
import { leaderboard } from '@/data/mock';
import { shortAddress } from '@/lib/solana';
import { callFunction } from '@/lib/api';
import { hasSupabase } from '@/lib/supabase';
import { useLoader } from '@/lib/vivaData';
import { getSavedWallet, POINTS_MINT } from '@/lib/wallet';
import { colors } from '@/theme';

type Entry = { rank: number; initials: string; name: string; points: number; me?: boolean };

const initialsOf = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

/** Live: ranked by VIVA points held on Solana (Token-2022 balances), names from linked wallets. */
export default function Leaderboard() {
  if (hasSupabase && POINTS_MINT) return <LiveLeaderboard />;
  return <Board entries={leaderboard} note="Ranks come from results recorded on Solana" />;
}

function LiveLeaderboard() {
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => {
    getSavedWallet().then((w) => setMine(w?.address ?? null));
  }, []);
  const load = useCallback(async () => {
    // the leaderboard Edge Function reads the points mint's largest holders from Solana
    const { entries } = await callFunction<{ entries: { rank: number; wallet: string; points: number; name: string | null }[] }>('leaderboard', {});
    return entries.map((r) => ({
      rank: r.rank,
      name: r.name ?? shortAddress(r.wallet),
      initials: r.name ? initialsOf(r.name) : '◎',
      points: r.points,
      wallet: r.wallet,
    }));
  }, []);
  const { data, error, loading } = useLoader(load, true);
  if (loading && !data) {
    return (
      <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center', gap: 12 }}>
        <ActivityIndicator color={colors.primarySoft} />
        <Txt color={colors.textSoft}>Reading points from Solana…</Txt>
      </Screen>
    );
  }
  const entries: Entry[] = (data ?? []).map((e) => ({ ...e, me: e.wallet === mine, name: e.wallet === mine ? 'You' : e.name }));
  return <Board entries={entries} note={error ?? 'Live from Solana: VIVA points held in each wallet'} />;
}

function Board({ entries, note }: { entries: Entry[]; note: string }) {
  const [scope, setScope] = useState('SS2 Gold');
  const [first, second, third] = entries;
  const rest = entries.slice(3);

  return (
    <Screen>
      <Header title="Leaderboard" />
      <Segmented options={['SS2 Gold', 'Whole school', 'This week']} value={scope} onChange={setScope} />

      <Row gap={10} style={{ alignItems: 'flex-end', paddingTop: 6 }}>
        <Podium p={second} rank={2} height={84} ring={colors.textSoft} block={colors.surface2} />
        <Podium p={first} rank={1} height={116} ring={colors.gold} block={colors.primary} avatarBg="#3B2A12" big />
        <Podium p={third} rank={3} height={64} ring={colors.primaryBright} block={colors.highlight} avatarBg="#3B1D7A" />
      </Row>

      {rest.length ? (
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
      ) : null}

      <Card tone="highlight" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="trophy-outline" size={28} color={colors.gold} />
        <View style={{ flex: 1 }}>
          <Txt size={14} weight="bold">Term prize: 300 points for the top 3</Txt>
          <Txt size={12} color={colors.textSoft}>{note}</Txt>
        </View>
      </Card>
    </Screen>
  );
}

function Podium({ p, rank, height, ring, block, avatarBg, big }: {
  p?: Entry;
  rank: number;
  height: number;
  ring: string;
  block: string;
  avatarBg?: string;
  big?: boolean;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <Avatar initials={p?.initials ?? '–'} size={big ? 60 : 52} ring={ring} bg={avatarBg ?? colors.border} />
      <Txt size={13} weight="semibold">{p?.name ?? 'Open spot'}</Txt>
      <Txt size={12} color={colors.gold}>{p ? p.points.toLocaleString() : '—'}</Txt>
      <View style={{ width: '100%', height, backgroundColor: block, borderTopLeftRadius: 14, borderTopRightRadius: 14, alignItems: 'center', paddingTop: 10 }}>
        <Txt size={big ? 30 : 24} weight="extrabold">{rank}</Txt>
      </View>
    </View>
  );
}
