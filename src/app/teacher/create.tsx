import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { nextViva } from '@/data/mock';
import { colors, fonts } from '@/theme';

type Source = { id: string; label: string; kind: 'link' | 'pdf'; status: 'reading' | 'read' };

export default function TeacherCreate() {
  const [title, setTitle] = useState(nextViva.title);
  const [sources, setSources] = useState<Source[]>([
    { id: '1', label: 'greenfield.edu.ng/bio/respiration', kind: 'link', status: 'read' },
    { id: '2', label: 'week-6-lecture-notes.pdf', kind: 'pdf', status: 'read' },
  ]);
  const [newLink, setNewLink] = useState('');
  const [minutes, setMinutes] = useState(String(nextViva.minutes));
  const [passMark, setPassMark] = useState(String(nextViva.passMark));
  const [pool, setPool] = useState(true);

  // TODO(backend): call Supabase function `crawl-material` (Firecrawl) → returns topics + marking guide
  const addLink = () => {
    const url = newLink.trim();
    if (!url) return;
    const id = String(Date.now());
    setSources((s) => [...s, { id, label: url, kind: 'link', status: 'reading' }]);
    setNewLink('');
    setTimeout(() => setSources((s) => s.map((x) => (x.id === id ? { ...x, status: 'read' } : x))), 1500);
  };

  // TODO(solana): create_viva instruction (+ fund pool from school treasury)
  const publish = () =>
    Alert.alert('Viva published', `${title}\nShared with SS2 Gold${pool ? ' · reward pool funded' : ''}`, [
      { text: 'See class', onPress: () => router.push('/teacher/class') },
    ]);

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

      <Field label="Title">
        <TextInput value={title} onChangeText={setTitle} style={styles.input} accessibilityLabel="Title" />
      </Field>

      <View style={{ gap: 8 }}>
        <Txt size={12} weight="semibold" color={colors.muted}>Course material</Txt>
        {sources.map((s) => (
          <Row key={s.id} gap={10} style={styles.source}>
            <Ionicons name={s.kind === 'pdf' ? 'document-text-outline' : 'link-outline'} size={16} color={colors.primarySoft} />
            <Txt size={13} numberOfLines={1} style={{ flex: 1 }}>{s.label}</Txt>
            <Txt size={12} weight="semibold" color={s.status === 'read' ? colors.success : colors.gold}>
              {s.status === 'read' ? 'Read' : 'Reading…'}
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
      </View>

      <Card tone="highlight" style={{ gap: 10, padding: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt size={14} weight="bold">AI found {nextViva.topics.length} topics to examine</Txt>
          <Txt size={11} color={colors.textSoft}>via Firecrawl</Txt>
        </Row>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {nextViva.topics.map((t) => (
            <View key={t} style={styles.chip}><Txt size={12} weight="semibold">{t}</Txt></View>
          ))}
        </Row>
        <Txt size={13} weight="semibold" color={colors.primarySoft}>Review marking guide →</Txt>
      </Card>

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
            {nextViva.rewardUsdc} USDC to each student who passes · up to 160 USDC from school treasury
          </Txt>
        </View>
        <Switch value={pool} onValueChange={setPool} trackColor={{ true: colors.gold, false: colors.border }} thumbColor={pool ? colors.goldBg : colors.muted} accessibilityLabel="Reward pool" />
      </Card>

      <Button title="Publish viva to SS2 Gold" onPress={publish} />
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
