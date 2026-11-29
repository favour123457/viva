import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Row, Txt } from '@/components/ui';
import { getReminderMinutes, hasReminders, REMINDER_CHOICES, reminderLabel, syncReminders, type ReminderItem } from '@/lib/reminders';
import { colors } from '@/theme';

/**
 * "Remind me … before" for everything on a schedule. Keeps the phone's reminders in sync whenever the items change.
 */
export function ReminderCard({ items }: { items: ReminderItem[] | null }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const lastSync = useRef('');

  useEffect(() => {
    getReminderMinutes().then(setMinutes);
  }, []);

  // re-sync when the schedule or the choice changes (e.g. a teacher moved a due date)
  useEffect(() => {
    if (!hasReminders || minutes == null || !items) return;
    const sig = `${minutes}|${items.map((i) => `${i.key}@${i.at.getTime()}`).join(',')}`;
    if (sig === lastSync.current) return;
    lastSync.current = sig;
    syncReminders(items, minutes).then(({ scheduled, allowed }) =>
      setNote(
        !allowed
          ? 'Notifications are blocked for Viva. Allow them in your phone’s settings.'
          : minutes === 0
            ? 'Reminders are off.'
            : `${scheduled} reminder${scheduled === 1 ? '' : 's'} set on this phone.`,
      ),
    );
  }, [items, minutes]);

  return (
    <Card style={{ gap: 10 }}>
      <Row gap={8}>
        <Ionicons name="notifications-outline" size={18} color={colors.primarySoft} />
        <Txt weight="bold" style={{ flex: 1 }}>Remind me before</Txt>
      </Row>
      {hasReminders ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {REMINDER_CHOICES.map((m) => {
              const on = m === minutes;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setMinutes(m)}
                  style={{
                    height: 34,
                    paddingHorizontal: 12,
                    borderRadius: 17,
                    borderWidth: 1,
                    justifyContent: 'center',
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? colors.primary : colors.surface,
                  }}
                >
                  <Txt size={12} weight="semibold" color={on ? colors.white : colors.textSoft}>{reminderLabel(m)}</Txt>
                </Pressable>
              );
            })}
          </View>
          {note ? <Txt size={12} color={colors.muted}>{note}</Txt> : null}
        </>
      ) : (
        <Txt size={12} color={colors.muted}>Reminders need the latest version of the Viva app.</Txt>
      )}
    </Card>
  );
}
