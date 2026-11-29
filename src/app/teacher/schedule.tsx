import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { ReminderCard } from '@/components/ReminderCard';
import { TeacherGate } from '@/components/TeacherGate';
import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import {
  addClassEvent,
  atDay,
  deleteClassEvent,
  loadClassEvents,
  loadClassVivas,
  parseDayOffset,
  parseTime,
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
const QUICK_TIMES = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'];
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
          <ReminderCard
            items={
              vivas && events
                ? [
                    ...vivas.filter((v) => v.dueAt).map((v) => ({ key: `due:${v.id}`, title: `${v.title} closes soon`, body: `${current.name}: the viva closes ${fmt(v.dueAt!)}`, at: new Date(v.dueAt!) })),
                    ...events.map((e) => ({ key: `event:${e.id}`, title: e.title, body: `${current.name} · ${fmt(e.startsAt)}`, at: new Date(e.startsAt) })),
                  ]
                : null
            }
          />
          <DueDates vivas={vivas} onChanged={() => load(current.id)} />
          <Events classId={current.id} events={events} onChanged={() => load(current.id)} />
        </>
      ) : null}
    </View>
  );
}

function DueDates({ vivas, onChanged }: { vivas: ClassViva[] | null; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [when, setWhen] = useState<WhenValue>({ day: 1, dateText: '', time: '18:00' });
  const due = resolveWhen(when);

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
              <WhenPicker value={when} onChange={setWhen} />
              <Txt size={12} color={due.date ? colors.textSoft : colors.danger}>{due.date ? `Closes ${fmt(due.date)}` : due.error}</Txt>
              <Row gap={10}>
                <Button title="Save" height={42} style={{ flex: 1 }} disabled={!due.date} onPress={() => due.date && save(v, due.date)} />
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
  const [when, setWhen] = useState<WhenValue>({ day: 1, dateText: '', time: '10:00' });
  const at = resolveWhen(when);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (title.trim().length < 2) return Alert.alert('Add a title', 'For example “Revision class: Krebs cycle”.');
    if (!at.date) return Alert.alert('Check the date and time', at.error ?? '');
    setBusy(true);
    try {
      await addClassEvent(classId, title, kind, at.date);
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
        <WhenPicker value={when} onChange={setWhen} />
        <Txt size={12} color={at.date ? colors.textSoft : colors.danger}>{at.date ? fmt(at.date) : at.error}</Txt>
        <Button title={busy ? 'Adding…' : 'Add to class schedule'} disabled={busy} height={46} onPress={add} />
      </Card>
    </View>
  );
}

type WhenValue = { day: number; dateText: string; time: string };

/** day (quick chips or a typed DD/MM date) + a typed HH:MM time → a Date, or an error to show */
function resolveWhen(v: WhenValue): { date: Date | null; error?: string } {
  const t = parseTime(v.time);
  if (!t) return { date: null, error: 'Type the time as HH:MM, e.g. 14:30' };
  const offset = v.dateText.trim() ? parseDayOffset(v.dateText) : v.day;
  if (offset == null) return { date: null, error: 'Type the date as DD/MM, e.g. 05/12' };
  const d = atDay(offset, t[0], t[1]);
  if (d.getTime() < Date.now()) return { date: null, error: 'That time has already passed today' };
  return { date: d };
}

function WhenPicker({ value, onChange }: { value: WhenValue; onChange: (v: WhenValue) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Chips
        items={DAYS.map((d) => ({ key: String(d.offset), label: d.label }))}
        value={value.dateText.trim() ? '' : String(value.day)}
        onChange={(k) => onChange({ ...value, day: Number(k), dateText: '' })}
      />
      <Row gap={8}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={11} weight="semibold" color={colors.muted}>Other date</Txt>
          <TextInput
            value={value.dateText}
            onChangeText={(t) => onChange({ ...value, dateText: t })}
            placeholder="DD/MM"
            placeholderTextColor={colors.faint}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            style={styles.input}
            accessibilityLabel="Other date, day and month"
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt size={11} weight="semibold" color={colors.muted}>Time (24h)</Txt>
          <TextInput
            value={value.time}
            onChangeText={(t) => onChange({ ...value, time: t })}
            placeholder="HH:MM"
            placeholderTextColor={colors.faint}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            style={styles.input}
            accessibilityLabel="Time, hours and minutes"
          />
        </View>
      </Row>
      <Chips items={QUICK_TIMES.map((t) => ({ key: t, label: t }))} value={value.time} onChange={(t) => onChange({ ...value, time: t })} />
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
