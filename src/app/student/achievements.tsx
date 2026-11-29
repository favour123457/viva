import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Card, Header, Screen, Txt } from '@/components/ui';
import { badges } from '@/data/mock';
import { explorerUrl } from '@/lib/solana';
import { hasSupabase } from '@/lib/supabase';
import { loadStudentProgress, useLoader, type StudentProgress } from '@/lib/vivaData';
import { colors } from '@/theme';

export default function Achievements() {
  return hasSupabase ? <LiveAchievements /> : <MockAchievements />;
}

/** Milestones worked out from the student's real exams (Supabase). Badges themselves live on Solana. */
const milestones = (p: StudentProgress) => [
  { name: 'First viva', earned: p.attempts.length > 0 },
  { name: 'First pass', earned: p.passed > 0 },
  { name: 'Scored 80+', earned: (p.best ?? 0) >= 80 },
  { name: 'Perfect 100', earned: (p.best ?? 0) >= 100 },
  { name: '3 vivas passed', earned: p.passed >= 3 },
  { name: 'Earned VIVA points', earned: p.points > 0 },
];

function LiveAchievements() {
  const load = useCallback(() => loadStudentProgress(), []);
  const { data, loading, error } = useLoader(load, true);

  if (loading || (!data && !error)) {
    return (
      <Screen>
        <Header title="Achievements" subtitle="Reading your wallet on Solana…" />
        <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 30 }} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <Header title="Achievements" subtitle="Couldn’t load" />
        <Card><Txt size={13} color={colors.danger}>{error}</Txt></Card>
      </Screen>
    );
  }
  const p = data;
  const ms = milestones(p);
  const latest = p.badges[0];
  return (
    <Screen>
      <Header title="Achievements" subtitle={`${p.badges.length} soulbound badge${p.badges.length === 1 ? '' : 's'} · ${ms.filter((m) => m.earned).length} of ${ms.length} milestones`} />

      {latest ? (
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(latest.mint))}>
          <Card tone="highlight" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 }}>
            <GoldBadge />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={12} weight="bold" color={colors.gold}>LATEST BADGE</Txt>
              <Txt size={18} weight="extrabold">{latest.name}</Txt>
              <Txt size={12} weight="semibold" color={colors.success}>Soulbound · in your wallet · view on Solana →</Txt>
            </View>
          </Card>
        </Pressable>
      ) : (
        <Card style={{ gap: 6 }}>
          <Txt weight="bold">No badges yet</Txt>
          <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
            {p.wallet
              ? 'Pass a viva and a soulbound badge is minted to your wallet on Solana.'
              : 'Sign in with your wallet so your badges can be minted to it when you pass.'}
          </Txt>
        </Card>
      )}

      {p.badges.length > 1 ? (
        <View style={{ gap: 8 }}>
          {p.badges.slice(1).map((b) => (
            <Pressable key={b.mint} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl(b.mint))} style={styles.row}>
              <Ionicons name="ribbon" size={18} color={colors.gold} />
              <Txt size={14} weight="semibold" style={{ flex: 1 }}>{b.name}</Txt>
              <Ionicons name="open-outline" size={14} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <Txt weight="bold">Milestones</Txt>
      <View style={styles.grid}>
        {ms.map((b) => (
          <Tile key={b.name} name={b.name} earned={b.earned} />
        ))}
      </View>

      <Txt size={12} color={colors.muted} style={{ textAlign: 'center', lineHeight: 18 }}>
        Badges are Token-2022 tokens with the NonTransferable extension: they can’t be sold or moved, so they always prove it was you.
      </Txt>
    </Screen>
  );
}

function GoldBadge() {
  return (
    <View style={{ width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={88} height={88} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="gold" cx="35%" cy="30%" r="80%">
            <Stop offset="0%" stopColor="#FFE7A8" />
            <Stop offset="40%" stopColor="#F5C451" />
            <Stop offset="100%" stopColor="#9A6B12" />
          </RadialGradient>
        </Defs>
        <Rect width={88} height={88} rx={26} fill="url(#gold)" />
      </Svg>
      <Ionicons name="ribbon-outline" size={40} color="#3B2606" />
    </View>
  );
}

function Tile({ name, earned }: { name: string; earned: boolean }) {
  return (
    <View style={styles.tile}>
      <View style={[styles.icon, earned ? styles.iconOn : styles.iconOff]}>
        <Ionicons name={earned ? 'ribbon-outline' : 'lock-closed-outline'} size={24} color={earned ? colors.primaryPale : colors.faint} />
      </View>
      <Txt size={12} weight={earned ? 'bold' : 'semibold'} color={earned ? colors.text : colors.muted} style={{ textAlign: 'center' }}>
        {name}
      </Txt>
    </View>
  );
}

/** Demo mode (no backend): the original design with sample badges. */
function MockAchievements() {
  const earned = badges.filter((b) => b.earned).length;
  return (
    <Screen>
      <Header title="Achievements" subtitle={`${earned} of ${badges.length} earned`} />

      <Card tone="highlight" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 }}>
        <View style={{ width: 88, height: 88, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={88} height={88} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="gold" cx="35%" cy="30%" r="80%">
                <Stop offset="0%" stopColor="#FFE7A8" />
                <Stop offset="40%" stopColor="#F5C451" />
                <Stop offset="100%" stopColor="#9A6B12" />
              </RadialGradient>
            </Defs>
            <Rect width={88} height={88} rx={26} fill="url(#gold)" />
          </Svg>
          <Ionicons name="flask-outline" size={40} color="#3B2606" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={12} weight="bold" color={colors.gold}>NEW · 26 Nov</Txt>
          <Txt size={18} weight="extrabold">Respiration Pro</Txt>
          <Txt size={13} color={colors.textSoft}>Passed Biology 201 viva with 82%</Txt>
          <Txt size={12} weight="semibold" color={colors.success}>Soulbound badge in your wallet</Txt>
        </View>
      </Card>

      <View style={styles.grid}>
        {badges.map((b) => (
          <View key={b.name} style={styles.tile}>
            <View style={[styles.icon, b.earned ? styles.iconOn : styles.iconOff]}>
              <Ionicons name={b.earned ? 'ribbon-outline' : 'lock-closed-outline'} size={24} color={b.earned ? colors.primaryPale : colors.faint} />
            </View>
            <Txt size={12} weight={b.earned ? 'bold' : 'semibold'} color={b.earned ? colors.text : colors.muted} style={{ textAlign: 'center' }}>
              {b.name}
            </Txt>
          </View>
        ))}
      </View>

      <Txt size={12} color={colors.muted} style={{ textAlign: 'center', lineHeight: 18 }}>
        Badges are minted on Solana. They can’t be sold or transferred, so they always prove it was you.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tile: {
    width: '31%',
    height: 118,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 8,
  },
  icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  iconOn: { backgroundColor: '#3B1D7A', borderColor: colors.primaryBright },
  iconOff: { backgroundColor: '#1A1424', borderColor: '#3A3048', borderStyle: 'dashed' },
});
