import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatBubble as Bubble } from '@/components/ChatBubble';
import { Header, IconButton, Row, Segmented, Txt } from '@/components/ui';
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
  const { messages, send, error, className, teacherName, pinned } = useClassChat(tab === 'Ask teacher');
  return (
    <ChatView
      tab={tab}
      setTab={setTab}
      title={className || 'Class chat'}
      messages={messages}
      error={error}
      pinned={pinned}
      teacherName={teacherName}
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
      pinned="Viva closes Friday 6pm. Score 70%+ to share the 5 USDC pool."
      teacherName="Mrs Bello"
      onSend={(text) => setMessages((m) => [...m, { id: String(Date.now()), type: 'msg', from: 'You', initials: 'AO', role: 'me', text }])}
    />
  );
}

function ChatView({ tab, setTab, title, messages, onSend, error, pinned, teacherName }: TabProps & {
  title: string;
  messages: ChatMessage[];
  onSend: (text: string) => void;
  error?: string | null;
  pinned?: string | null;
  teacherName?: string;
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
          <Header
            title={title}
            subtitle={error ? error : hasSupabase ? (tab === 'Class' ? 'Live · messages appear instantly' : `Only you and ${teacherName || 'your teacher'} see this`) : '32 students · Mrs Bello online'}
          />
          <Segmented options={['Class', 'Ask teacher']} value={tab} onChange={setTab} />
          {pinned ? (
            <View style={styles.pinned}>
              <Ionicons name="pin-outline" size={18} color={colors.primaryPale} />
              <Txt size={13} style={{ flex: 1, lineHeight: 19 }}>
                {teacherName ? <Txt size={13} weight="bold">{teacherName}: </Txt> : null}
                {pinned}
              </Txt>
            </View>
          ) : null}
        </View>

        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => <Bubble m={item} />}
          ListEmptyComponent={<Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>No messages yet. Say hi!</Txt>}
        />

        <Row gap={8} style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {hasSupabase ? null : <IconButton icon="add" label="Attach file" color={colors.primarySoft} />}
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            placeholder={tab === 'Class' ? 'Message the class' : `Ask ${teacherName || 'your teacher'} privately`}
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
