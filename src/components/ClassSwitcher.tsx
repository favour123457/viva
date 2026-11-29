import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { createClass } from '@/lib/api';
import type { TeacherClassItem } from '@/lib/teacher';
import { colors, fonts } from '@/theme';

/**
 * Horizontal class chips + "New class". The choice is shared by every teacher screen (src/lib/teacher.ts).
 */
export function ClassSwitcher({
  classes,
  currentId,
  onSelect,
  onCreated,
}: {
  classes: TeacherClassItem[];
  currentId: string | null;
  onSelect: (id: string) => void;
  onCreated: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (name.trim().length < 2) return setError('Give the class a name, e.g. “SS3 Blue · Chemistry”.');
    setBusy(true);
    setError(null);
    try {
      const c = await createClass(name);
      setName('');
      setAdding(false);
      onCreated(c.class_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {classes.map((c) => {
          const on = c.id === currentId;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(c.id)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Txt size={13} weight="bold" color={on ? colors.white : colors.textSoft} numberOfLines={1}>{c.name}</Txt>
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" onPress={() => setAdding((a) => !a)} style={[styles.chip, styles.add]}>
          <Ionicons name={adding ? 'close' : 'add'} size={16} color={colors.primarySoft} />
          <Txt size={13} weight="bold" color={colors.primarySoft}>{adding ? 'Cancel' : 'New class'}</Txt>
        </Pressable>
      </ScrollView>
      {adding ? (
        <Card style={{ gap: 10 }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Class name (e.g. SS3 Blue · Chemistry)"
            placeholderTextColor={colors.faint}
            autoCapitalize="words"
            autoFocus
            style={styles.input}
            accessibilityLabel="Class name"
            onSubmitEditing={create}
          />
          {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
          <Button title={busy ? 'Creating…' : 'Create class'} disabled={busy} onPress={create} height={46} />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 220,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  add: { borderStyle: 'dashed', borderColor: colors.highlightBorder },
  input: {
    height: 48,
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
