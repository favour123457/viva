import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ClaimReward } from '@/components/ClaimReward';
import { Orb } from '@/components/Orb';
import { Button, Card, Header, ProgressBar, Row, Screen, SectionLabel, Txt } from '@/components/ui';
import { lastResult as r } from '@/data/mock';
import { explorerUrl, onchainLink, shortAddress } from '@/lib/solana';
import { hasSupabase, supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';
import { useAttemptResult, type GradeResult } from '@/lib/vivaData';
import { colors, fonts } from '@/theme';

export default function VivaResult() {
  const { attempt } = useLocalSearchParams<{ attempt?: string }>();
  // opened from Home → Results (no attempt id): show the student's latest real result
  if (!attempt && hasSupabase) return <LatestResult />;
  return <AttemptResult attempt={attempt} />;
}

function LatestResult() {
  const [state, setState] = useState<{ id: string | null } | 'loading'>('loading');
  useEffect(() => {
    (async () => {
      try {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) return setState({ id: null });
        const { data } = await supabase
          .from('viva_attempts')
          .select('id')
          .eq('student_id', uid)
          .in('status', ['graded', 'overridden', 'needs_review', 'submitted', 'grading'])
          .order('created_at', { ascending: false })
          .limit(1);
        setState({ id: data?.[0]?.id ?? null });
      } catch {
        setState({ id: null });
      }
    })();
  }, []);
  if (state === 'loading') {
    return (
      <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center' }}>
        <Orb size={80} rings pulse />
      </Screen>
    );
  }
  if (!state.id) {
    return (
      <Screen scroll={false} style={{ gap: 16, justifyContent: 'center' }}>
        <Txt size={20} weight="bold" style={{ textAlign: 'center' }}>No results yet</Txt>
        <Txt size={14} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 21 }}>
          Take a viva and your score, Solana record and reward will show up here.
        </Txt>
        <Button title="Back to home" onPress={() => router.replace('/student/home')} />
      </Screen>
    );
  }
  return <AttemptResult attempt={state.id} />;
}

function AttemptResult({ attempt }: { attempt?: string }) {
  const live = useAttemptResult(attempt);

  // no .env or no attempt → the original mock result (demo never breaks)
  if (!live.enabled) return <MockResult />;

  if (live.loading || (!live.result && !live.error)) {
    return (
      <Screen scroll={false} style={{ gap: 18, justifyContent: 'center', alignItems: 'center' }}>
        <Orb size={100} rings pulse />
        <Txt size={20} weight="bold">Marking your answers…</Txt>
        <Txt size={14} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 21, maxWidth: 300 }}>
          The AI grader is reading your transcript against the teacher’s marking guide. This usually takes under a minute.
        </Txt>
      </Screen>
    );
  }

  if (!live.result) {
    return (
      <Screen scroll={false} style={{ gap: 16, justifyContent: 'center' }}>
        <Txt size={20} weight="bold" style={{ textAlign: 'center' }}>Your result isn’t ready yet</Txt>
        <Txt size={14} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 21 }}>
          Your viva was saved. {live.error ? `(${live.error}) ` : ''}Check back from the home screen in a few minutes.
        </Txt>
        <Button title="Back to home" onPress={() => router.replace('/student/home')} />
      </Screen>
    );
  }

  if (live.result.status === 'failed') {
    const unavailable = /examiner_unavailable/.test(live.result.reason ?? '');
    return (
      <Screen scroll={false} style={{ gap: 16, justifyContent: 'center' }}>
        <Orb size={88} />
        <Txt size={20} weight="bold" style={{ textAlign: 'center' }}>
          {unavailable ? 'The examiner couldn’t start' : 'This viva didn’t finish'}
        </Txt>
        <Txt size={14} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 21 }}>
          It doesn’t count as an attempt. Check your internet and take the viva again.
        </Txt>
        <Button title="Try again" icon="refresh" onPress={() => router.replace('/viva/live')} />
        <Button title="Back to home" variant="outline" onPress={() => router.replace('/student/home')} />
      </Screen>
    );
  }

  return <RealResult res={live.result} attemptId={attempt!} />;
}

function RealResult({ res, attemptId }: { res: GradeResult; attemptId: string }) {
  const underReview = res.status === 'needs_review' || res.score == null;
  const breakdown = res.breakdown
    ? [
        { label: 'Accuracy', value: res.breakdown.accuracy },
        { label: 'Depth', value: res.breakdown.depth },
        { label: 'Clarity', value: res.breakdown.clarity },
      ]
    : [];
  const reward = res.passed && res.reward_usdc ? Number(res.reward_usdc) : 0;

  return (
    <Screen>
      <Header title="Viva complete" subtitle={res.title ?? ''} onBack={() => router.replace('/student/home')} />

      {underReview ? (
        <Card style={{ gap: 6 }}>
          <Txt weight="bold">Your teacher will review this viva</Txt>
          <Txt size={14} color={colors.textSoft} style={{ lineHeight: 21 }}>
            We couldn’t mark it automatically. Your teacher will look at it and confirm your result.
          </Txt>
        </Card>
      ) : (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <ScoreRing value={res.score ?? 0} passed={!!res.passed} />
          <View style={{ flex: 1, gap: 10 }}>
            {breakdown.map((b) => (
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
      )}

      {res.feedback ? (
        <Card style={{ gap: 6 }}>
          <SectionLabel>Examiner feedback</SectionLabel>
          <Txt size={14} color="#DCD4E8" style={{ lineHeight: 21 }}>{res.feedback}</Txt>
        </Card>
      ) : null}

      {reward > 0 ? (
        <Card tone="gold" style={{ gap: 2, padding: 12 }}>
          <Txt size={20} weight="extrabold" color={colors.gold}>+{reward} USDC</Txt>
          <Txt size={12} color="#D9C9A3">From the reward pool · claim it on Solana</Txt>
        </Card>
      ) : null}

      {res.transcript_hash ? (
        <Card tone={res.onchain_tx ? 'success' : undefined} style={{ gap: 8 }}>
          <Row gap={8}>
            <Ionicons name="finger-print-outline" size={18} color={res.onchain_tx ? colors.success : colors.primarySoft} />
            <Txt weight="bold" color={res.onchain_tx ? colors.success : colors.text}>
              {res.onchain_tx ? 'Recorded on Solana' : 'Transcript fingerprint'}
            </Txt>
          </Row>
          <KV k="SHA-256" v={shortAddress(res.transcript_hash)} />
          {res.onchain_tx ? (
            <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(onchainLink(res.onchain_tx!))}>
              <Txt size={13} weight="semibold" color={colors.success}>View on Solana Explorer →</Txt>
            </Pressable>
          ) : (
            <Txt size={12} color={colors.muted}>Any change to the transcript would change this fingerprint.</Txt>
          )}
        </Card>
      ) : null}

      {reward > 0 ? <ClaimReward reward={reward} viva={res.onchain_viva} result={res.onchain_result} /> : null}

      <Row gap={10}>
        <Button title="Back to home" variant="outline" style={{ flex: 1 }} onPress={() => router.replace('/student/home')} />
        {res.transcript_hash ? (
          <Button title="Verify credential" style={{ flex: 1 }} onPress={() => router.push(`/verify/${attemptId}`)} />
        ) : null}
      </Row>
    </Screen>
  );
}

function MockResult() {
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
