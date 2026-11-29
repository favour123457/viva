import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Txt } from '@/components/ui';
import { colors, fonts } from '@/theme';

export type ClassListItem = { id: string; name: string; sub?: string; code?: string };

/** Searchable list of classes; the selected one is highlighted. Used by the student and teacher Classes screens. */
export function ClassList({ items, currentId, onPick }: { items: ClassListItem[]; currentId: string | null; onPick?: (id: string) => void }) {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const shown = query
    ? items.filter((c) => [c.name, c.sub, c.code].some((t) => t?.toLowerCase().includes(query)))
    : items;
  return (
    <View style={{ gap: 10 }}>
      {items.length > 4 ? (
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search classes, schools or codes"
            placeholderTextColor={colors.faint}
            style={styles.searchInput}
            accessibilityLabel="Search classes"
          />
        </View>
      ) : null}
      {shown.map((c) => {
        const on = c.id === currentId;
        return (
          <Pressable
            key={c.id}
            accessibilityRole={onPick ? 'button' : undefined}
            disabled={!onPick}
            onPress={() => onPick?.(c.id)}
            style={[styles.row, on && styles.rowOn]}
          >
            <View style={[styles.icon, on && { backgroundColor: colors.primary }]}>
              <Ionicons name="people-outline" size={18} color={on ? colors.white : colors.primarySoft} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={15} weight="bold" numberOfLines={1}>{c.name}</Txt>
              {c.sub ? <Txt size={12} color={colors.muted} numberOfLines={1}>{c.sub}</Txt> : null}
            </View>
            {c.code ? <Txt size={13} weight="bold" style={{ fontFamily: 'monospace', letterSpacing: 1.5 }}>{c.code}</Txt> : null}
            {on ? <Ionicons name="checkmark-circle" size={20} color={colors.success} /> : onPick ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
          </Pressable>
        );
      })}
      {shown.length === 0 ? <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>{query ? 'No class matches your search.' : 'No classes yet.'}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowOn: { borderColor: colors.primaryBright, backgroundColor: colors.highlight },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
});
