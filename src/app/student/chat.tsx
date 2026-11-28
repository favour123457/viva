import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Header, IconButton, Row, Segmented, Txt } from '@/components/ui';
import { chat as seed, type ChatMessage } from '@/data/mock';
import { useClassChat } from '@/lib/chat';
import { hasSupabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

export default function ClassChat() {
  const [tab, setTab] = useState('Class');
  return hasSupabase ? <LiveChat tab={tab} setTab={setTab} /> : <MockChat tab={tab} setTab={setTab} />;
}

type TabProps = { tab: string; setTab: (t: string) => void };

/** Supabase Realtime: messages from classmates appear instantly. */
function LiveChat({ tab, setTab }: TabProps) {
  const { messages, send, error, className } = useClassChat(tab === 'Ask teacher');
  return (
    <ChatView
      tab={tab}
      setTab={setTab}
      title={className || 'Class chat'}
      messages={messages}
      error={error}
      onSend={(text) => send(text).catch((e) => Alert.alert('Not sent', e instanceof Error ? e.message : String(e)))}
    />
  );
}

function MockChat({ tab, setTab }: TabProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(seed);
  return (
    <ChatView
      tab={tab}
      setTab={setTab}
      title="SS2 Gold · Biology"
      messages={messages}
      onSend={(text) => setMessages((m) => [...m, { id: String(Date.now()), type: 'msg', from: 'You', initials: 'AO', role: 'me', text }])}
    />
  );
}

function ChatView({ tab, setTab, title, messages, onSend, error }: TabProps & {
  title: string;
  messages: ChatMessage[];
  onSend: (text: string) => void;
  error?: string | null;
}) {
  const [draft, setDraft] = useState('');
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
          <Header title={title} subtitle={error ? error : hasSupabase ? 'Live · messages appear instantly' : '32 students · Mrs Bello online'} />
          <Segmented options={['Class', 'Ask teacher']} value={tab} onChange={setTab} />
          <View style={styles.pinned}>
            <Ionicons name="pin-outline" size={18} color={colors.primaryPale} />
            <Txt size={13} style={{ flex: 1, lineHeight: 19 }}>
              <Txt size={13} weight="bold">Mrs Bello: </Txt>Viva closes Friday 6pm. Score 70%+ to share the 5 USDC pool.
            </Txt>
          </View>
        </View>

        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => <Bubble m={item} />}
          ListEmptyComponent={<Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>No messages yet. Say hi!</Txt>}
        />

        <Row gap={8} style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <IconButton icon="add" label="Attach file" color={colors.primarySoft} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            placeholder={tab === 'Class' ? 'Message the class' : 'Ask Mrs Bello privately'}
            placeholderTextColor={colors.faint}
            accessibilityLabel="Message"
            style={styles.input}
          />
          <IconButton icon="logo-usd" label="Tip points" color={colors.gold} onPress={() => router.push('/student/wallet')} style={{ backgroundColor: colors.goldBg, borderColor: colors.goldBorder }} />
          <IconButton icon="arrow-forward" label="Send" color={colors.white} onPress={send} style={{ backgroundColor: colors.primary, borderColor: colors.primary }} />
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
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
  pinned: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.highlight,
    borderWidth: 1,
    borderColor: colors.highlightBorder,
  },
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
  input: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 16,
    fontFamily: fonts.medium,
    fontSize: 14,
  },
});
