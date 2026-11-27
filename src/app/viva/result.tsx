import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Button, Card, Header, ProgressBar, Row, Screen, SectionLabel, Txt } from '@/components/ui';
import { lastResult as r } from '@/data/mock';
import { explorerUrl } from '@/lib/solana';
import { colors, fonts } from '@/theme';

export default function VivaResult() {
  return (
    <Screen>
      <Header title="Viva complete" subtitle={r.vivaTitle} onBack={() => router.replace('/student/home')} />

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <ScoreRing value={r.score} passed={r.passed} />
        <View style={{ flex: 1, gap: 10 }}>
          {r.breakdown.map((b) => (
            <View key={b.label} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt size={13}>{b.label}</Txt>
                <Txt size={13} color={colors.muted}>{b.value}</Txt>
              </Row>
              <ProgressBar value={b.value} height={6} />
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ gap: 6 }}>
        <SectionLabel>Examiner feedback</SectionLabel>
        <Txt size={14} color="#DCD4E8" style={{ lineHeight: 21 }}>{r.feedback}</Txt>
      </Card>

      <Row gap={10}>
        <Card tone="gold" style={{ flex: 1, gap: 2, padding: 12 }}>
          <Txt size={20} weight="extrabold" color={colors.gold}>+{r.rewardUsdc} USDC</Txt>
          <Txt size={12} color="#D9C9A3">From reward pool</Txt>
        </Card>
        <Card tone="highlight" style={{ flex: 1, gap: 2, padding: 12 }}>
          <Txt size={20} weight="extrabold" color={colors.primaryPale}>+{r.points} pts</Txt>
          <Txt size={12} color={colors.textSoft}>Badge: {r.badge}</Txt>
        </Card>
      </Row>

      <Card tone="success" style={{ gap: 8 }}>
        <Row gap={8}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.success} />
          <Txt weight="bold" color={colors.success}>Recorded on Solana</Txt>
        </Row>
        <KV k="Result record" v={r.recordAddress} />
        <KV k="Transcript fingerprint" v={r.transcriptHash} />
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(explorerUrl())}>
          <Txt size={13} weight="semibold" color={colors.success}>View on Solana Explorer →</Txt>
        </Pressable>
      </Card>

      <Row gap={10}>
        <Button title="Share credential" variant="outline" style={{ flex: 1 }} onPress={() => router.push('/verify/bio201-ada')} />
        {/* TODO(solana): call claim_reward instruction on the Viva program */}
        <Button title={`Claim ${r.rewardUsdc} USDC`} style={{ flex: 1 }} onPress={() => router.push('/student/wallet')} />
      </Row>
    </Screen>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size={13} color="#A9C4B6">{k}</Txt>
      <Txt size={13} color="#E3F2EA" style={{ fontFamily: 'monospace' }}>{v}</Txt>
    </Row>
  );
}

function ScoreRing({ value, passed }: { value: number; passed: boolean }) {
  const size = 112;
  const stroke = 11;
  const rad = (size - stroke) / 2;
  const circ = 2 * Math.PI * rad;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={rad} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={rad}
          stroke={colors.primaryBright}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${(circ * value) / 100} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Txt size={28} weight="extrabold">{value}%</Txt>
      <Txt size={12} style={{ fontFamily: fonts.bold }} color={passed ? '#4ADE80' : colors.danger}>
        {passed ? 'Passed' : 'Not yet'}
      </Txt>
    </View>
  );
}
