import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomNav, NAV_SPACE } from '@/components/BottomNav';
import { IconButton, Pill, Row, Screen, Txt } from '@/components/ui';
import { scheduleDays, scheduleItems } from '@/data/mock';
import { colors } from '@/theme';

export default function Schedule() {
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
