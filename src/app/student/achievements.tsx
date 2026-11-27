import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Card, Header, Screen, Txt } from '@/components/ui';
import { badges } from '@/data/mock';
import { colors } from '@/theme';

export default function Achievements() {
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
