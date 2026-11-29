import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { nextViva } from '@/data/mock';
import { callFunction, loadStaffState } from '@/lib/api';
import { explorerUrl } from '@/lib/solana';
import { hasSupabase, supabase } from '@/lib/supabase';
import { useTeacherClasses } from '@/lib/teacher';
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
  const [notes, setNotes] = useState('');
  const [who, setWho] = useState(hasSupabase ? '' : 'Mrs Bello · Greenfield College');
  const teacherClasses = useTeacherClasses();
  const classId = teacherClasses.current?.id;

  // header: the signed-in teacher and their school
  useEffect(() => {
    if (!hasSupabase) return;
    loadStaffState().then(async (st) => {
      if (!st?.schoolId) return;
      const { data } = await supabase.from('schools').select('name').eq('id', st.schoolId).maybeSingle();
      setWho([st.name, data?.name].filter(Boolean).join(' · '));
    });
  }, []);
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
    if (!title.trim()) return Alert.alert('Add a title first', 'For example “Biology 201 · Cellular respiration”.');
    // a link pasted but not added yet counts too
    let list = sources;
    const pending = newLink.trim();
    if (pending) {
      if (!/^https?:\/\//i.test(pending)) return Alert.alert('Add a full link', 'Links must start with https:// (PDF links work too).');
      list = [...sources, { id: String(Date.now()), label: pending, kind: kindOf(pending), status: 'pending' }];
      setSources(list);
      setNewLink('');
    }
    if (list.length === 0 && notes.trim().length < 200) {
      return Alert.alert('Add your course material', 'Paste a link to your notes, slides or a PDF, or paste at least a paragraph of notes.');
    }
    setReading(true);
    setSources((s) => s.map((x) => ({ ...x, status: 'reading', error: undefined })));
    try {
      const r = await callFunction<CrawlResponse>('crawl-material', {
        title: title.trim(),
        urls: list.map((x) => x.label),
        notes: notes.trim() || undefined,
        ...(classId && !vivaId ? { class_id: classId } : {}),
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
    <Screen bottomInset={hasSupabase ? NAV_SPACE : 24} footer={hasSupabase ? <BottomNav variant="teacher" /> : undefined}>
      <Header
        title="New viva"
        subtitle={who || 'Set a viva from your course material'}
        onBack={() => router.replace(hasSupabase ? '/teacher' : '/')}
        right={
          <Pressable accessibilityRole="link" onPress={() => router.push('/teacher/class')}>
            <Txt size={13} weight="semibold" color={colors.primarySoft}>My classes</Txt>
          </Pressable>
        }
      />

      <TeacherGate>
        <View style={{ gap: 16 }}>
          {hasSupabase && teacherClasses.classes ? (
            <View style={{ gap: 6 }}>
              <Txt size={12} weight="semibold" color={colors.muted}>For class</Txt>
              <ClassSwitcher
                classes={teacherClasses.classes}
                currentId={classId ?? null}
                onSelect={(id) => {
                  teacherClasses.select(id);
                  setVivaId(null); // a draft belongs to one class
                }}
                onCreated={async (id) => {
                  teacherClasses.select(id);
                  setVivaId(null);
                  await teacherClasses.reload();
                }}
              />
            </View>
          ) : null}
          <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
            1. Name the viva  ·  2. Add your material  ·  3. Read it with AI  ·  4. Publish
          </Txt>
          <Field label="1. Title">
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Biology 201 · Cellular respiration"
              placeholderTextColor={colors.faint}
              style={styles.input}
              accessibilityLabel="Title"
            />
          </Field>

          <View style={{ gap: 8 }}>
            <Txt size={12} weight="semibold" color={colors.muted}>2. Course material: links to notes, slides or PDFs</Txt>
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${s.label}`}
                  hitSlop={10}
                  disabled={reading}
                  onPress={() => setSources((list) => list.filter((x) => x.id !== s.id))}
                >
                  <Ionicons name="close" size={16} color={colors.muted} />
                </Pressable>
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
              <>
                <Txt size={12} weight="semibold" color={colors.muted}>…or paste your notes</Txt>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Paste the lesson notes students should know (a few paragraphs or more)"
                  placeholderTextColor={colors.faint}
                  multiline
                  textAlignVertical="top"
                  style={[styles.input, { height: 120, paddingTop: 12 }]}
                  accessibilityLabel="Notes"
                />
                <Button
                  title={reading ? 'Reading with Firecrawl…' : vivaId ? '3. Read material again' : '3. Read material with AI'}
                  icon="sparkles-outline"
                  height={46}
                  disabled={reading}
                  onPress={readMaterial}
                />
              </>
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

          <Button
            title={publishing ? 'Publishing…' : '4. Publish viva to class'}
            variant={vivaId || !hasSupabase ? 'primary' : 'outline'}
            disabled={publishing || reading}
            onPress={publish}
          />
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
