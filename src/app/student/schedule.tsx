import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { ReminderCard } from '@/components/ReminderCard';
import { Card, IconButton, Pill, Row, Screen, Txt } from '@/components/ui';
import { scheduleDays, scheduleItems } from '@/data/mock';
import { hasSupabase } from '@/lib/supabase';
import { loadSchedule, useLoader, type ScheduleEntry } from '@/lib/vivaData';
import { colors } from '@/theme';

export default function Schedule() {
  return hasSupabase ? <LiveSchedule /> : <MockSchedule />;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const timeOf = (d: Date | null) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Open');

/** This week (Mon–Sun) with the class's vivas and events on their days; open vivas show on today. */
function LiveSchedule() {
  const today = useMemo(() => new Date(), []);
  const week = useMemo(() => {
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  }, [today]);
  const [day, setDay] = useState(today);
  const load = useCallback(() => loadSchedule(), []);
  const { data, loading } = useLoader<ScheduleEntry[]>(load, true);

  const items = (data ?? [])
    .filter((e) => (e.at ? sameDay(e.at, day) : sameDay(day, today) && !e.taken))
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
  const upcoming = (data ?? []).filter((e) => e.at && e.at > today && !week.some((d) => sameDay(d, e.at!))).slice(0, 5);
  // phone reminders: everything with a time that hasn't been taken yet
  const reminders = useMemo(
    () =>
      data
        ? data
            .filter((e) => e.at && !e.taken)
            .map((e) => ({
              key: `${e.kind}:${e.id}`,
              title: e.kind === 'viva' ? `${e.title} closes soon` : e.title,
              body: e.kind === 'viva' ? 'Take your viva on Viva before it closes.' : `${e.sub} at ${timeOf(e.at)}`,
              at: e.at!,
            }))
        : null,
    [data],
  );

  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      <View>
        <Txt size={13} color={colors.muted}>{today.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Txt>
        <Txt size={26} weight="extrabold">Schedule</Txt>
      </View>

      <Row gap={6}>
        {week.map((d) => {
          const on = sameDay(d, day);
          const isToday = sameDay(d, today);
          return (
            <Pressable
              key={d.toDateString()}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setDay(d)}
              style={[styles.day, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : isToday ? { borderColor: colors.primaryBright } : null]}>
              <Txt size={11} weight="semibold" color={on ? colors.white : colors.muted}>{d.toLocaleDateString([], { weekday: 'short' })}</Txt>
              <Txt size={17} weight={on ? 'extrabold' : 'bold'} color={on ? colors.white : colors.textSoft}>{d.getDate()}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Txt weight="bold">{sameDay(day, today) ? 'Today' : day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</Txt>

      {loading ? <ActivityIndicator color={colors.primarySoft} /> : null}
      {!loading && items.length === 0 ? (
        <Card style={{ gap: 4 }}>
          <Txt weight="bold">Nothing scheduled</Txt>
          <Txt size={13} color={colors.textSoft}>New vivas from your teacher show up here.</Txt>
        </Card>
      ) : null}
      <View style={{ gap: 10 }}>
        {items.map((it) => (
          <Entry key={it.id} it={it} />
        ))}
      </View>

      <ReminderCard items={reminders} />

      {upcoming.length ? (
        <>
          <Txt weight="bold">Coming up</Txt>
          <View style={{ gap: 10 }}>
            {upcoming.map((it) => (
              <Entry key={it.id} it={it} showDate />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function Entry({ it, showDate }: { it: ScheduleEntry; showDate?: boolean }) {
  const highlight = it.kind === 'viva' && !it.taken;
  const go = it.kind === 'viva' ? () => router.push(it.taken ? '/viva/result' : '/viva/live') : undefined;
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <Txt size={13} weight={highlight ? 'bold' : 'regular'} color={highlight ? colors.gold : colors.muted} style={{ width: 52, paddingTop: 14 }}>
        {showDate && it.at ? it.at.toLocaleDateString([], { day: 'numeric', month: 'short' }) : timeOf(it.at)}
      </Txt>
      <Pressable
        disabled={!go}
        onPress={go}
        accessibilityRole={go ? 'button' : undefined}
        style={[styles.item, highlight && { backgroundColor: colors.highlight, borderColor: colors.highlightBorder }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt weight="bold" style={{ flexShrink: 1 }}>{it.title}</Txt>
          {it.tag ? <Pill label={it.tag} color={highlight ? colors.gold : colors.primarySoft} bg={highlight ? '#3B2A12' : colors.surface2} /> : null}
        </Row>
        <Txt size={12} color={highlight ? colors.textSoft : colors.muted}>{it.sub}</Txt>
      </Pressable>
    </Row>
  );
}

/** Demo mode (no backend): the original sample timetable. */
function MockSchedule() {
  const [day, setDay] = useState(27);
  const label = scheduleDays.find((d) => d.n === day);

  return (
    <Screen bottomInset={NAV_SPACE} footer={<BottomNav />}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Txt size={13} color={colors.muted}>November 2026</Txt>
          <Txt size={26} weight="extrabold">Schedule</Txt>
        </View>
        <IconButton icon="calendar-outline" label="Month view" color={colors.primarySoft} />
      </Row>

      <Row gap={6}>
        {scheduleDays.map((d) => {
          const on = d.n === day;
          return (
            <Pressable
              key={d.n}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setDay(d.n)}
              style={[styles.day, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : null]}>
              <Txt size={11} weight="semibold" color={on ? colors.white : colors.muted}>{d.w}</Txt>
              <Txt size={17} weight={on ? 'extrabold' : 'bold'} color={on ? colors.white : colors.textSoft}>{d.n}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Txt weight="bold">{label ? `${label.w === 'Fri' ? 'Friday' : label.w} ${label.n}` : ''}</Txt>

      <View style={{ gap: 10 }}>
        {scheduleItems.map((it) => {
          const go = it.link === 'viva' ? () => router.push('/viva/live') : it.link === 'chat' ? () => router.push('/student/chat') : undefined;
          return (
            <Row key={it.time} style={{ alignItems: 'flex-start' }}>
              <Txt size={13} weight={it.highlight ? 'bold' : 'regular'} color={it.highlight ? colors.gold : colors.muted} style={{ width: 46, paddingTop: 14 }}>
                {it.time}
              </Txt>
              <Pressable
                disabled={!go}
                onPress={go}
                accessibilityRole={go ? 'button' : undefined}
                style={[styles.item, it.highlight && { backgroundColor: colors.highlight, borderColor: colors.highlightBorder }]}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt weight="bold" style={{ flexShrink: 1 }}>{it.title}</Txt>
                  {it.tag ? <Pill label={it.tag} color={it.highlight ? colors.gold : colors.primarySoft} bg={it.highlight ? '#3B2A12' : colors.surface2} /> : null}
                </Row>
                <Txt size={12} color={it.highlight ? colors.textSoft : colors.muted}>{it.sub}</Txt>
              </Pressable>
            </Row>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: {
    flex: 1,
    height: 64,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  item: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
});
