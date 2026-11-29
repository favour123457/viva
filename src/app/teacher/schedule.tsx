import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import {
  addClassEvent,
  atDay,
  deleteClassEvent,
  loadClassEvents,
  loadClassVivas,
  setVivaDue,
  useTeacherClasses,
  type ClassEvent,
  type ClassViva,
} from '@/lib/teacher';
import { colors, fonts } from '@/theme';

// quick choices instead of a native date picker (works on every build)
const DAYS = [
  { label: 'Today', offset: 0 },
  { label: 'Tomorrow', offset: 1 },
  { label: 'In 3 days', offset: 3 },
  { label: 'Next week', offset: 7 },
  { label: 'In 2 weeks', offset: 14 },
];
const HOURS = [8, 10, 12, 14, 16, 18, 20];
const KINDS = [
  { id: 'class', label: 'Class' },
  { id: 'study_group', label: 'Study group' },
  { id: 'viva', label: 'Viva session' },
];
const fmt = (d: string | Date) =>
  new Date(d).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Teacher schedule for the selected class: viva due dates + class events (students see both). */
export default function TeacherSchedule() {
  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav variant="teacher" />}>
      <Header title="Schedule" subtitle="Due dates and class events" />
      <TeacherGate>
        <ScheduleBody />
      </TeacherGate>
    </Screen>
  );
}

function ScheduleBody() {
  const { classes, current, select, reload } = useTeacherClasses();
  const [vivas, setVivas] = useState<ClassViva[] | null>(null);
  const [events, setEvents] = useState<ClassEvent[] | null>(null);

  const load = useCallback((classId: string) => {
    loadClassVivas(classId).then((v) => setVivas(v.filter((x) => x.published)), () => setVivas([]));
    loadClassEvents(classId).then(setEvents, () => setEvents([]));
  }, []);
  useEffect(() => {
    if (current) load(current.id);
  }, [current, load]);

  if (!classes) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;

  return (
    <View style={{ gap: 18 }}>
      <ClassSwitcher
        classes={classes}
        currentId={current?.id ?? null}
        onSelect={select}
        onCreated={async (id) => {
          select(id);
          await reload();
        }}
      />
      {current ? (
        <>
          <DueDates vivas={vivas} onChanged={() => load(current.id)} />
          <Events classId={current.id} events={events} onChanged={() => load(current.id)} />
        </>
      ) : null}
    </View>
  );
}

function DueDates({ vivas, onChanged }: { vivas: ClassViva[] | null; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(18);

  const save = async (v: ClassViva, due: Date | null) => {
    try {
      await setVivaDue(v.id, due);
      setOpen(null);
      onChanged();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <Txt weight="bold">Viva due dates</Txt>
      {vivas === null ? <ActivityIndicator color={colors.primarySoft} /> : null}
      {vivas?.length === 0 ? (
        <Card>
          <Txt size={13} color={colors.textSoft}>No published vivas in this class yet.</Txt>
        </Card>
      ) : null}
      {vivas?.map((v) => (
        <Card key={v.id} style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Txt size={14} weight="bold" numberOfLines={1}>{v.title}</Txt>
              <Txt size={12} color={v.dueAt ? colors.gold : colors.muted}>{v.dueAt ? `Due ${fmt(v.dueAt)}` : 'Open, no due date'}</Txt>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setOpen(open === v.id ? null : v.id)} hitSlop={8}>
              <Txt size={13} weight="semibold" color={colors.primarySoft}>{open === v.id ? 'Close' : v.dueAt ? 'Change' : 'Set due date'}</Txt>
            </Pressable>
          </Row>
          {open === v.id ? (
            <View style={{ gap: 10 }}>
              <Chips items={DAYS.map((d) => ({ key: String(d.offset), label: d.label }))} value={String(day)} onChange={(k) => setDay(Number(k))} />
              <Chips items={HOURS.map((h) => ({ key: String(h), label: `${String(h).padStart(2, '0')}:00` }))} value={String(hour)} onChange={(k) => setHour(Number(k))} />
              <Txt size={12} color={colors.textSoft}>Closes {fmt(atDay(day, hour))}</Txt>
              <Row gap={10}>
                <Button title="Save" height={42} style={{ flex: 1 }} onPress={() => save(v, atDay(day, hour))} />
                {v.dueAt ? <Button title="Remove" variant="outline" height={42} style={{ flex: 1 }} onPress={() => save(v, null)} /> : null}
              </Row>
            </View>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

function Events({ classId, events, onChanged }: { classId: string; events: ClassEvent[] | null; onChanged: () => void }) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('class');
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(10);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (title.trim().length < 2) return Alert.alert('Add a title', 'For example “Revision class: Krebs cycle”.');
    setBusy(true);
    try {
      await addClassEvent(classId, title, kind, atDay(day, hour));
      setTitle('');
      onChanged();
    } catch (e) {
      Alert.alert('Could not add the event', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = (e: ClassEvent) =>
    Alert.alert('Delete event?', e.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteClassEvent(e.id).then(onChanged, () => {}) },
    ]);

  return (
    <View style={{ gap: 10 }}>
      <Txt weight="bold">Class events</Txt>
      {events?.map((e) => (
        <Row key={e.id} gap={10} style={styles.event}>
          <Ionicons name={e.kind === 'study_group' ? 'people-outline' : e.kind === 'viva' ? 'mic-outline' : 'school-outline'} size={18} color={colors.primarySoft} />
          <View style={{ flex: 1 }}>
            <Txt size={14} weight="semibold">{e.title}</Txt>
            <Txt size={12} color={colors.muted}>{fmt(e.startsAt)}</Txt>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${e.title}`} onPress={() => remove(e)} hitSlop={10}>
            <Ionicons name="trash-outline" size={18} color={colors.muted} />
          </Pressable>
        </Row>
      ))}
      {events?.length === 0 ? <Txt size={13} color={colors.muted}>No upcoming events.</Txt> : null}

      <Card style={{ gap: 10 }}>
        <Txt size={13} weight="bold">Add an event</Txt>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Revision class: Krebs cycle"
          placeholderTextColor={colors.faint}
          style={styles.input}
          accessibilityLabel="Event title"
        />
        <Chips items={KINDS.map((k) => ({ key: k.id, label: k.label }))} value={kind} onChange={setKind} />
        <Chips items={DAYS.map((d) => ({ key: String(d.offset), label: d.label }))} value={String(day)} onChange={(k) => setDay(Number(k))} />
        <Chips items={HOURS.map((h) => ({ key: String(h), label: `${String(h).padStart(2, '0')}:00` }))} value={String(hour)} onChange={(k) => setHour(Number(k))} />
        <Txt size={12} color={colors.textSoft}>{fmt(atDay(day, hour))}</Txt>
        <Button title={busy ? 'Adding…' : 'Add to class schedule'} disabled={busy} height={46} onPress={add} />
      </Card>
    </View>
  );
}

function Chips({ items, value, onChange }: { items: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(it.key)}
            style={[styles.chip, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Txt size={12} weight="semibold" color={on ? colors.white : colors.textSoft}>{it.label}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  event: { padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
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
});
