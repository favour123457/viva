import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { TeacherGate } from '@/components/TeacherGate';
import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { nextViva } from '@/data/mock';
import { callFunction } from '@/lib/api';
import { explorerUrl } from '@/lib/solana';
import { hasSupabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

type Source = {
  id: string;
  label: string;
  kind: 'link' | 'pdf';
  status: 'pending' | 'reading' | 'read' | 'failed';
  error?: string;
};
type GuideItem = { topic: string; key_points: string[]; misconceptions: string[]; weight: number };
type CrawlResponse = {
  viva_id: string;
  topics: string[];
  marking_guide: GuideItem[];
  warnings: string[];
  sources: { url: string; ok: boolean; error?: string; truncated?: boolean }[];
};

const REWARD_USDC = 5;
const kindOf = (url: string): Source['kind'] => (/\.pdf($|\?)/i.test(url) ? 'pdf' : 'link');
const statusText = { pending: 'Not read yet', reading: 'Reading…', read: 'Read', failed: 'Failed' } as const;

export default function TeacherCreate() {
  const [title, setTitle] = useState(hasSupabase ? '' : nextViva.title);
  const [sources, setSources] = useState<Source[]>(
    hasSupabase
      ? []
      : [
          { id: '1', label: 'greenfield.edu.ng/bio/respiration', kind: 'link', status: 'read' },
          { id: '2', label: 'week-6-lecture-notes.pdf', kind: 'pdf', status: 'read' },
        ],
  );
  const [newLink, setNewLink] = useState('');
  const [minutes, setMinutes] = useState(String(nextViva.minutes));
  const [passMark, setPassMark] = useState(String(nextViva.passMark));
  const [pool, setPool] = useState(true);
  // real mode: what crawl-material produced
  const [vivaId, setVivaId] = useState<string | null>(null);
  const [topics, setTopics] = useState<string[]>(hasSupabase ? [] : nextViva.topics);
  const [guide, setGuide] = useState<GuideItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showGuide, setShowGuide] = useState(false);
  const [reading, setReading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const addLink = () => {
    const url = newLink.trim();
    if (!url) return;
    if (hasSupabase && !/^https?:\/\//i.test(url)) {
      Alert.alert('Add a full link', 'Links must start with https:// (PDF links work too).');
      return;
    }
    const id = String(Date.now());
    setNewLink('');
    if (hasSupabase) {
      setSources((s) => [...s, { id, label: url, kind: kindOf(url), status: 'pending' }]);
      return;
    }
    // mock mode
    setSources((s) => [...s, { id, label: url, kind: 'link', status: 'reading' }]);
    setTimeout(() => setSources((s) => s.map((x) => (x.id === id ? { ...x, status: 'read' } : x))), 1500);
  };

  // Firecrawl reads every link, then Claude writes topics + a marking guide (Edge Function `crawl-material`)
  const readMaterial = async () => {
    if (!title.trim()) return Alert.alert('Add a title first');
    if (sources.length === 0) return Alert.alert('Add at least one link');
    setReading(true);
    setSources((s) => s.map((x) => ({ ...x, status: 'reading', error: undefined })));
    try {
      const r = await callFunction<CrawlResponse>('crawl-material', {
        title: title.trim(),
        urls: sources.map((x) => x.label),
        ...(vivaId ? { viva_id: vivaId } : {}),
      });
      setVivaId(r.viva_id);
      setTopics(r.topics);
      setGuide(r.marking_guide);
      setWarnings([
        ...r.warnings,
        ...r.sources.filter((x) => x.truncated).map((x) => `Only part of ${x.url} was used (too long).`),
      ]);
      setSources((s) =>
        s.map((x) => {
          const res = r.sources.find((y) => y.url === x.label);
          return res?.ok ? { ...x, status: 'read' } : { ...x, status: 'failed', error: res?.error };
        }),
      );
    } catch (e) {
      setSources((s) => s.map((x) => ({ ...x, status: 'failed' })));
      Alert.alert('Could not read the material', e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  };

  // Publish: publish-viva saves it AND puts it on Solana (create_viva + USDC pool from the school treasury)
  const publish = async () => {
    if (!hasSupabase) {
      return Alert.alert('Viva published', `${title}\nStudents can take it now${pool ? ' · reward pool on' : ''}`, [
        { text: 'See class', onPress: () => router.push('/teacher/class') },
      ]);
    }
    if (!vivaId) return Alert.alert('Read the material first', 'Tap "Read material" so the examiner has something to ask about.');
    setPublishing(true);
    try {
      const res = await callFunction<{
        onchain: { ok: true; viva: string; signature: string | null; pool: number } | { ok: false; reason: string };
      }>('publish-viva', {
        viva_id: vivaId,
        title: title.trim(),
        minutes: Number(minutes) || 5,
        pass_mark: Number(passMark) || 70,
        reward_usdc: pool ? REWARD_USDC : 0,
      });
      const chain = res.onchain;
      const buttons: { text: string; onPress?: () => void }[] = [
        { text: 'See class', onPress: () => router.push('/teacher/class') },
      ];
      if (chain.ok) buttons.unshift({ text: 'View on Solana', onPress: () => WebBrowser.openBrowserAsync(explorerUrl(chain.viva)) });
      Alert.alert(
        'Viva published',
        chain.ok
          ? `${title}\nStudents can take it now.\nOn Solana${chain.pool ? ` · ${chain.pool} USDC reward pool` : ''} ✓`
          : `${title}\nStudents can take it now. (Not on Solana: ${chain.reason})`,
        buttons,
      );
    } catch (e) {
      Alert.alert('Could not publish', e instanceof Error ? e.message : String(e));
    } finally {
      setPublishing(false);
    }
  };


  return (
    <Screen>
      <Header
        title="New viva"
        subtitle="Mrs Bello · Greenfield College"
        onBack={() => router.replace('/')}
        right={
          <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/class')}>
            <Txt size={13} weight="semibold" color={colors.primarySoft}>My classes</Txt>
          </Pressable>
        }
      />

      <TeacherGate>
        <View style={{ gap: 16 }}>
          <Field label="Title">
            <TextInput value={title} onChangeText={setTitle} style={styles.input} accessibilityLabel="Title" />
          </Field>

          <View style={{ gap: 8 }}>
            <Txt size={12} weight="semibold" color={colors.muted}>Course material</Txt>
            {sources.map((s) => (
              <Row key={s.id} gap={10} style={styles.source}>
                <Ionicons name={s.kind === 'pdf' ? 'document-text-outline' : 'link-outline'} size={16} color={colors.primarySoft} />
                <Txt size={13} numberOfLines={1} style={{ flex: 1 }}>{s.label}</Txt>
                <Txt
                  size={12}
                  weight="semibold"
                  color={s.status === 'read' ? colors.success : s.status === 'failed' ? colors.danger : colors.gold}>
                  {statusText[s.status]}
                </Txt>
              </Row>
            ))}
            <Row gap={8}>
              <TextInput
                value={newLink}
                onChangeText={setNewLink}
                onSubmitEditing={addLink}
                placeholder="Paste a link to course material"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                style={[styles.input, { flex: 1, height: 42, borderStyle: 'dashed', borderColor: colors.highlightBorder }]}
                accessibilityLabel="New link"
              />
              <Button title="Add" height={42} onPress={addLink} />
            </Row>
            {sources.filter((s) => s.error).map((s) => (
              <Txt key={s.id} size={12} color={colors.danger}>{s.label}: {s.error}</Txt>
            ))}
            {hasSupabase ? (
              <Button
                title={reading ? 'Reading with Firecrawl…' : vivaId ? 'Read material again' : 'Read material'}
                icon="sparkles-outline"
                variant="outline"
                height={44}
                disabled={reading || sources.length === 0}
                onPress={readMaterial}
              />
            ) : null}
          </View>

          {reading ? (
            <Card tone="highlight" style={{ gap: 10, padding: 14, alignItems: 'center' }}>
              <ActivityIndicator color={colors.primarySoft} />
              <Txt size={13} color={colors.textSoft} style={{ textAlign: 'center' }}>
                Firecrawl is reading your links, then the AI writes topics and a marking guide. This takes up to a minute.
              </Txt>
            </Card>
          ) : topics.length > 0 ? (
            <Card tone="highlight" style={{ gap: 10, padding: 14 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt size={14} weight="bold">AI found {topics.length} topics to examine</Txt>
                <Txt size={11} color={colors.textSoft}>via Firecrawl</Txt>
              </Row>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {topics.map((t) => (
                  <View key={t} style={styles.chip}><Txt size={12} weight="semibold">{t}</Txt></View>
                ))}
              </Row>
              {warnings.map((w) => (
                <Txt key={w} size={12} color={colors.gold}>⚠ {w}</Txt>
              ))}
              {guide.length > 0 ? (
                <Pressable accessibilityRole="button" onPress={() => setShowGuide((v) => !v)}>
                  <Txt size={13} weight="semibold" color={colors.primarySoft}>
                    {showGuide ? 'Hide marking guide' : 'Review marking guide →'}
                  </Txt>
                </Pressable>
              ) : (
                <Txt size={13} weight="semibold" color={colors.primarySoft}>Review marking guide →</Txt>
              )}
              {showGuide
                ? guide.map((g) => (
                    <View key={g.topic} style={{ gap: 4 }}>
                      <Txt size={13} weight="bold">{g.topic} · weight {g.weight}</Txt>
                      {g.key_points.map((k) => (
                        <Txt key={k} size={12} color={colors.textSoft}>• {k}</Txt>
                      ))}
                      {g.misconceptions.length ? (
                        <Txt size={12} color={colors.muted}>Watch for: {g.misconceptions.join('; ')}</Txt>
                      ) : null}
                    </View>
                  ))
                : null}
            </Card>
          ) : null}

          <Row gap={10}>
            <Field label="Length (minutes)" style={{ flex: 1 }}>
              <TextInput value={minutes} onChangeText={setMinutes} keyboardType="number-pad" style={styles.input} accessibilityLabel="Length in minutes" />
            </Field>
            <Field label="Pass mark (%)" style={{ flex: 1 }}>
              <TextInput value={passMark} onChangeText={setPassMark} keyboardType="number-pad" style={styles.input} accessibilityLabel="Pass mark" />
            </Field>
          </Row>

          <Card style={{ flexDirection: 'row', alignItems: 'center', borderColor: colors.goldBorder, padding: 14 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={14} weight="bold">Reward pool</Txt>
              <Txt size={12} color={colors.textSoft} style={{ lineHeight: 17 }}>
                {REWARD_USDC} USDC to each student who passes · paid from the school treasury
              </Txt>
            </View>
            <Switch value={pool} onValueChange={setPool} trackColor={{ true: colors.gold, false: colors.border }} thumbColor={pool ? colors.goldBg : colors.muted} accessibilityLabel="Reward pool" />
          </Card>

          <Button title={publishing ? 'Publishing…' : 'Publish viva to class'} disabled={publishing || reading} onPress={publish} />
        </View>
      </TeacherGate>
    </Screen>
  );
}

function Field({ label, children, style }: { label: string; children: React.ReactNode; style?: object }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Txt size={12} weight="semibold" color={colors.muted}>{label}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  source: { height: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#3B1D7A' },
});
