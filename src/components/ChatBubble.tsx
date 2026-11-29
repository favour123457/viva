import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Avatar, Row, Txt } from '@/components/ui';
import type { ChatMessage } from '@/data/mock';
import { colors } from '@/theme';

/** One chat message (used by the student and teacher chat screens). */
export function ChatBubble({ m }: { m: ChatMessage }) {
  if (m.type === 'event') {
    return (
      <View style={styles.event}>
        <Txt size={12} color={colors.gold}>{m.text}</Txt>
      </View>
    );
  }
  if (m.role === 'me') {
    return (
      <View style={{ alignItems: 'flex-end' }}>
        <View style={[styles.bubble, styles.mine]}>
          <Txt size={14} color={colors.white} style={{ lineHeight: 20 }}>{m.text}</Txt>
        </View>
      </View>
    );
  }
  const teacher = m.role === 'teacher';
  return (
    <Row gap={8} style={{ alignItems: 'flex-end' }}>
      <Avatar initials={m.initials} size={32} bg={teacher ? '#3B2A12' : colors.border} color={teacher ? colors.gold : colors.text} />
      <View style={[styles.bubble, styles.theirs, teacher && { borderColor: colors.highlightBorder }]}>
        <Txt size={12} weight="bold" color={teacher ? colors.gold : colors.primarySoft}>{teacher ? `${m.from} · Teacher` : m.from}</Txt>
        <Txt size={14} style={{ lineHeight: 20 }}>{m.text}</Txt>
        {m.file ? (
          <Row gap={8} style={styles.file}>
            <Ionicons name="document-text-outline" size={18} color={colors.primarySoft} />
            <Txt size={12}>{m.file}</Txt>
          </Row>
        ) : null}
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: 260, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  mine: { backgroundColor: colors.primary, borderRadius: 16, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, borderBottomLeftRadius: 4 },
  file: { marginTop: 8, padding: 8, borderRadius: 10, backgroundColor: colors.bg },
  event: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.goldBg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
});
