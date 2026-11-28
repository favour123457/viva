import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button, Card, Row, Screen, Txt } from '@/components/ui';
import { lastResult as r, me, school } from '@/data/mock';
import { callFunction } from '@/lib/api';
import { explorerUrl, onchainLink, shortAddress } from '@/lib/solana';
import { hasSupabase } from '@/lib/supabase';
import { transcriptHash, type Turn } from '@/lib/transcript';
import { useLoader } from '@/lib/vivaData';
import { readResult } from '@/lib/wallet';
import { colors } from '@/theme';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Credential = {
  id: string;
  student_name: string;
  viva_title: string;
  class_name?: string;
  school_name?: string;
  pass_mark?: number;
  score: number | null;
  passed: boolean | null;
  graded_at: string | null;
  transcript: Turn[];
  transcript_hash: string;
  onchain_tx: string | null;
  onchain_result?: string;
};

type Check = {
  cred: Credential;
  recomputed: string; // SHA-256 we computed on this phone
  onchainHash: string | null; // from the Result account on Solana
  onchainScore: number | null;
  verdict: 'verified' | 'pending' | 'mismatch';
};

/**
 * Public credential page (an employer opens the link). Trust comes from the checks done HERE, on the phone:
 *  1. recompute SHA-256 of the transcript the server sent
 *  2. read the Result account straight from Solana
 *  3. the hashes and the score must match. If anyone edited the transcript or score in our database, this fails.
 */
export default function Verify() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!hasSupabase || !id || !UUID.test(id)) return <MockVerify id={id} />;
  return <LiveVerify id={id} />;
}

function LiveVerify({ id }: { id: string }) {
  const load = useCallback(async (): Promise<Check> => {
    const cred = await callFunction<Credential>('verify-result', { attempt_id: id });
    const recomputed = transcriptHash(cred.transcript ?? []);
    const onchain = cred.onchain_result ? await readResult(cred.onchain_result) : null;
    const onchainHash = onchain?.transcriptHash ?? null;
    const onchainScore = onchain?.score ?? null;
    const verdict = !onchain
      ? recomputed === cred.transcript_hash
        ? 'pending'
        : 'mismatch'
      : onchainHash === recomputed && onchainScore === Math.round(Number(cred.score))
        ? 'verified'
        : 'mismatch';
    return { cred, recomputed, onchainHash, onchainScore, verdict };
  }, [id]);
  const { data, error, loading, reload } = useLoader(load, true);
  const [showTranscript, setShowTranscript] = useState(false);

  if (loading || (!data && !error)) {
    return (
      <Screen scroll={false} style={{ justifyContent: 'center', alignItems: 'center', gap: 14 }}>
        <ActivityIndicator color={colors.primarySoft} />
        <Txt color={colors.textSoft}>Checking this credential on Solana…</Txt>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen style={{ gap: 14 }}>
        <TopBar />
        <Card style={{ gap: 6 }}>
          <Txt weight="bold">Credential not found</Txt>
          <Txt size={13} color={colors.textSoft}>{error}</Txt>
        </Card>
        <Button title="Try again" variant="outline" onPress={reload} />
      </Screen>
    );
  }

  const { cred, recomputed, onchainHash, verdict } = data;
  const banner = {
    verified: { tone: 'success' as const, icon: 'checkmark' as const, color: colors.success, bg: '#14532D', title: 'Verified credential', text: 'The transcript fingerprint and score match the record on Solana. Nothing has been changed since it was issued.' },
    pending: { tone: undefined, icon: 'time-outline' as const, color: colors.gold, bg: '#3B2F12', title: 'Not on Solana yet', text: 'The transcript matches our records, but the on-chain record hasn’t been written yet. Check again in a minute.' },
    mismatch: { tone: undefined, icon: 'close' as const, color: colors.danger, bg: '#4C1D1D', title: 'Does not match', text: 'The transcript or score differs from what was recorded on Solana. Do not trust this result.' },
  }[verdict];

  return (
    <Screen>
      <TopBar />

      <Card tone={banner.tone} style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: banner.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={banner.icon} size={34} color={banner.color} />
        </View>
        <Txt size={20} weight="extrabold" color={banner.color}>{banner.title}</Txt>
        <Txt size={13} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 19 }}>{banner.text}</Txt>
      </Card>

      <Card>
        <Item k="Student" v={cred.student_name} big />
        <Item k="Viva" v={cred.viva_title} />
        <Row>
          <View style={{ flex: 1 }}><Item k="Score" v={cred.score != null ? `${cred.score}%${cred.passed ? ' · Pass' : ''}` : '—'} big /></View>
          <View style={{ flex: 1 }}><Item k="Date" v={cred.graded_at ? new Date(cred.graded_at).toLocaleDateString() : '—'} /></View>
        </Row>
        {cred.school_name ? <Item k="Issued by" v={[cred.school_name, cred.class_name].filter(Boolean).join(' · ')} /> : null}
      </Card>

      <Card style={{ gap: 8 }}>
        <KV k="Fingerprint (computed here)" v={shortAddress(recomputed)} mono />
        <KV k="Fingerprint on Solana" v={onchainHash ? shortAddress(onchainHash) : 'not yet'} mono color={onchainHash === recomputed ? colors.success : colors.danger} />
        {cred.onchain_result ? <KV k="On-chain record" v={shortAddress(cred.onchain_result)} mono /> : null}
        <KV k="Credential ID" v={shortAddress(cred.id)} mono />
      </Card>

      <Card style={{ gap: 10 }}>
        <Pressable accessibilityRole="button" onPress={() => setShowTranscript((s) => !s)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight="bold">Transcript ({cred.transcript?.length ?? 0} turns)</Txt>
            <Ionicons name={showTranscript ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
          </Row>
        </Pressable>
        {showTranscript
          ? cred.transcript.map((t, i) => (
              <View key={i} style={{ gap: 2 }}>
                <Txt size={12} weight="bold" color={t.role === 'agent' ? colors.primarySoft : colors.gold}>
                  {t.role === 'agent' ? 'Examiner' : 'Student'} · {Math.floor(t.t / 60)}:{String(t.t % 60).padStart(2, '0')}
                </Txt>
                <Txt size={14} color={colors.textSoft} style={{ lineHeight: 20 }}>{t.text}</Txt>
              </View>
            ))
          : null}
      </Card>

      {cred.onchain_tx ? (
        <Button title="View on Solana Explorer" onPress={() => WebBrowser.openBrowserAsync(onchainLink(cred.onchain_tx!))} />
      ) : null}
      <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>
        This page recomputes the fingerprint on your phone and reads Solana directly. You don’t have to trust Viva’s server.
      </Txt>
    </Screen>
  );
}

function TopBar() {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size={20} weight="extrabold">viva <Txt size={20} weight="medium" color={colors.muted}>verify</Txt></Txt>
      <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
        <Txt size={13} weight="semibold" color={colors.primarySoft}>Close</Txt>
      </Pressable>
    </Row>
  );
}

/** Demo version (no .env or a mock id), unchanged. */
function MockVerify({ id }: { id?: string }) {
  return (
    <Screen>
      <TopBar />
      <Card tone="success" style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#14532D', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={34} color={colors.success} />
        </View>
        <Txt size={20} weight="extrabold" color={colors.success}>Verified credential</Txt>
        <Txt size={13} color="#A9C4B6" style={{ textAlign: 'center', lineHeight: 19 }}>
          This result is recorded on Solana and has not been changed since it was issued.
        </Txt>
      </Card>

      <Card>
        <Item k="Student" v={me.name} big />
        <Item k="Viva" v={r.vivaTitle} />
        <Row>
          <View style={{ flex: 1 }}><Item k="Score" v={`${r.score}%`} big /></View>
          <View style={{ flex: 1 }}><Item k="Date" v={r.date} /></View>
        </Row>
        <Item k="Issued by" v={`${school.name} · Mrs Bello`} />
      </Card>

      <Card style={{ gap: 8 }}>
        <KV k="On-chain record" v={r.recordAddress} mono />
        <KV k="Transcript fingerprint" v="Matches" color={colors.success} />
        <KV k="School wallet" v={school.wallet} mono />
        <KV k="Credential ID" v={id ?? '—'} mono />
      </Card>

      <Button title="View on Solana Explorer" onPress={() => WebBrowser.openBrowserAsync(explorerUrl())} />
      <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>Anyone with this link or QR code can check it. No app needed.</Txt>
    </Screen>
  );
}

function Item({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <View>
      <Txt size={12} color={colors.muted}>{k}</Txt>
      <Txt size={big ? 18 : 15} weight={big ? 'extrabold' : 'semibold'}>{v}</Txt>
    </View>
  );
}

function KV({ k, v, mono, color = colors.text }: { k: string; v: string; mono?: boolean; color?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size={13} color={colors.muted}>{k}</Txt>
      <Txt size={13} weight={mono ? 'regular' : 'semibold'} color={color} style={mono ? { fontFamily: 'monospace' } : undefined}>{v}</Txt>
    </Row>
  );
}
