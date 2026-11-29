import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { Orb } from '@/components/Orb';
import { Button, Card, IconButton, Row, Screen, SectionLabel, Txt } from '@/components/ui';
import { nextViva } from '@/data/mock';
import { formatClock, hasVoiceNative, isMockSession, mockReason, useVivaSession } from '@/lib/useVivaSession';
import { hasSupabase } from '@/lib/supabase';
import { colors } from '@/theme';

// The ElevenLabs hooks need this provider above them. Loaded lazily: importing the SDK
// crashes if the WebRTC native module is missing (Expo Go), so mock mode never touches it.
const RealProvider: ComponentType<{ children: ReactNode }> | null = hasVoiceNative
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@elevenlabs/react-native').ConversationProvider
  : null;

export default function VivaLiveScreen() {
  const Provider = !isMockSession() && RealProvider ? RealProvider : Fragment;
  return (
    <Provider>
      <VivaLive />
    </Provider>
  );
}

function VivaLive() {
  // opened from the dashboard with the selected class's viva (otherwise the server picks the newest)
  const { viva } = useLocalSearchParams<{ viva?: string }>();
  const s = useVivaSession({ seconds: nextViva.minutes * 60, vivaId: viva });

  useEffect(() => {
    s.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ended by the student, the examiner or the timer → show the result.
  // TODO(backend): Phase 2 — result screen polls the attempt until `grade-viva` has graded it
  useEffect(() => {
    if (s.status === 'ended' && !s.error) {
      router.replace(s.attemptId ? { pathname: '/viva/result', params: { attempt: s.attemptId } } : '/viva/result');
    }
  }, [s.status, s.error, s.attemptId]);

  const finish = () => s.end();
  const transcriptRef = useRef<ScrollViewInstance>(null);

  if (s.error) {
    return (
      <Screen scroll={false} style={{ gap: 18, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Orb size={88} />
          <Txt size={20} weight="bold" style={{ textAlign: 'center' }}>The viva couldn’t continue</Txt>
          <Txt size={15} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 22 }}>{s.error}</Txt>
        </View>
        {s.micDenied ? (
          <Button title="Open settings" icon="settings-outline" height={52} onPress={() => Linking.openSettings()} />
        ) : null}
        {s.attemptId ? null : <Button title="Try again" icon="refresh" height={52} onPress={s.start} />}
        <Button title="Back" variant="outline" height={52} onPress={() => router.back()} />
      </Screen>
    );
  }

  const statusText =
    s.status === 'connecting' ? 'Connecting to examiner…' : s.isSpeaking ? 'Examiner is speaking…' : 'Examiner is listening…';

  return (
    <Screen scroll={false} style={{ gap: 18 }}>
      <Row>
        <IconButton icon="close" label="Leave viva" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Txt size={16} weight="bold" numberOfLines={1}>{s.title ?? (hasSupabase ? 'Your viva' : nextViva.title)}</Txt>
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

      {mockReason() ? (
        <View style={styles.banner}>
          <Ionicons name="information-circle-outline" size={18} color={colors.gold} />
          <Txt size={13} color={colors.gold} style={{ flex: 1 }}>{mockReason()}</Txt>
        </View>
      ) : null}

      {/* fills the space between the orb and the controls; scrolls inside and follows the newest line */}
      <Card style={{ flex: 1, minHeight: 0, overflow: 'hidden', paddingBottom: 0 }}>
        <SectionLabel>Live transcript</SectionLabel>
        <ScrollView
          ref={transcriptRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
          onContentSizeChange={() => transcriptRef.current?.scrollToEnd({ animated: true })}
          showsVerticalScrollIndicator
        >
          {s.lines.length === 0 ? <Txt size={14} color={colors.muted}>The examiner will start in a moment.</Txt> : null}
          {s.lines.map((l, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Txt size={12} weight="bold" color={l.who === 'examiner' ? colors.primarySoft : colors.gold}>
                {l.who === 'examiner' ? 'Examiner' : 'You'}
              </Txt>
              <Txt size={15} color={l.who === 'examiner' ? colors.text : colors.textSoft} style={{ lineHeight: 22 }}>{l.text}</Txt>
            </View>
          ))}
        </ScrollView>
      </Card>

      <View style={{ gap: 14, paddingBottom: 8 }}>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.surface2,
  },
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
