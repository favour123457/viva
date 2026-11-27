import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Orb } from '@/components/Orb';
import { Card, IconButton, Row, Screen, SectionLabel, Txt } from '@/components/ui';
import { nextViva } from '@/data/mock';
import { formatClock, useVivaSession } from '@/lib/useVivaSession';
import { colors } from '@/theme';

export default function VivaLive() {
  const s = useVivaSession({ seconds: nextViva.minutes * 60 });

  useEffect(() => {
    s.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    s.end();
    // TODO(backend): call Supabase function `grade-viva` → writes result on Solana, then show it
    router.replace('/viva/result');
  };

  const statusText =
    s.status === 'connecting' ? 'Connecting to examiner…' : s.isSpeaking ? 'Examiner is speaking…' : 'Examiner is listening…';

  return (
    <Screen scroll={false} style={{ gap: 18 }}>
      <Row>
        <IconButton icon="close" label="Leave viva" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Txt size={16} weight="bold">Biology 201 · Viva</Txt>
          <Txt size={13} color={colors.muted}>Question {s.question} of {s.totalQuestions}</Txt>
        </View>
        <View style={styles.clock}>
          <Txt weight="bold" style={{ fontVariant: ['tabular-nums'] }}>{formatClock(s.remaining)}</Txt>
        </View>
      </Row>

      <Row gap={6}>
        {Array.from({ length: s.totalQuestions }).map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 5,
              borderRadius: 3,
              backgroundColor: i + 1 < s.question ? colors.primaryBright : i + 1 === s.question ? colors.primarySoft : colors.border,
            }}
          />
        ))}
      </Row>

      <View style={{ alignItems: 'center', gap: 12 }}>
        <Orb size={112} rings pulse={s.isSpeaking} />
        <Row gap={8}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.status === 'connected' ? '#4ADE80' : colors.gold }} />
          <Txt size={14} weight="semibold" color={colors.primarySoft}>{statusText}</Txt>
        </Row>
      </View>

      <Card style={{ flexShrink: 1 }}>
        <SectionLabel>Live transcript</SectionLabel>
        {s.lines.length === 0 ? <Txt size={14} color={colors.muted}>The examiner will start in a moment.</Txt> : null}
        {s.lines.map((l, i) => (
          <View key={i} style={{ gap: 4 }}>
            <Txt size={12} weight="bold" color={l.who === 'examiner' ? colors.primarySoft : colors.gold}>
              {l.who === 'examiner' ? 'Examiner' : 'You'}
            </Txt>
            <Txt size={15} color={l.who === 'examiner' ? colors.text : colors.textSoft} style={{ lineHeight: 22 }}>{l.text}</Txt>
          </View>
        ))}
      </Card>

      <View style={{ marginTop: 'auto', gap: 14, paddingBottom: 8 }}>
        <Row gap={28} style={{ justifyContent: 'center' }}>
          <IconButton
            icon={s.muted ? 'mic-off' : 'mic-off-outline'}
            label={s.muted ? 'Unmute microphone' : 'Mute microphone'}
            size={56}
            onPress={s.toggleMute}
            color={s.muted ? colors.gold : colors.text}
          />
          <View style={styles.micRing}>
            <View style={styles.mic}>
              <Ionicons name={s.muted ? 'mic-off' : 'mic'} size={30} color={colors.white} />
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="End viva" onPress={finish} style={styles.end}>
            <View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: colors.danger }} />
          </Pressable>
        </Row>
        <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>
          Session is recorded. Its fingerprint will be stored on Solana.
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  clock: {
    paddingHorizontal: 14,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  micRing: { padding: 8, borderRadius: 48, backgroundColor: 'rgba(124,58,237,0.25)' },
  mic: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  end: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
