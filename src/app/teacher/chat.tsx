import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatBubble } from '@/components/ChatBubble';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Avatar, Header, IconButton, Row, Segmented, Txt } from '@/components/ui';
import { useTeacherChat } from '@/lib/chat';
import { initialsOf } from '@/lib/student';
import { useTeacherClasses } from '@/lib/teacher';
import { colors, fonts } from '@/theme';

/**
 * Teacher chat for the selected class (Supabase Realtime, RLS):
 *  - Class: the whole class chat; the teacher can post to everyone
 *  - Questions: students' private "Ask teacher" messages, one thread per student, answered privately
 */
export default function TeacherChat() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={{ flex: 1 }}>
        <TeacherGate>
          <ChatBody />
        </TeacherGate>
      </View>
    </SafeAreaView>
  );
}

function ChatBody() {
  const { classes, current, select, reload } = useTeacherClasses();
  const [tab, setTab] = useState('Class');
  const [thread, setThread] = useState<string | null>(null);
  const chat = useTeacherChat(current?.id ?? null);

  if (!classes) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;

  const questions = chat.threads.length;
  const open = thread ? chat.threads.find((t) => t.studentId === thread) : null;
  const messages = tab === 'Class' ? chat.classMessages : thread ? chat.threadMessages(thread) : [];
  const showComposer = tab === 'Class' || !!thread;

  const send = (text: string) =>
    chat.send(text, tab === 'Class' ? null : thread).catch((e) => Alert.alert('Not sent', e instanceof Error ? e.message : String(e)));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        <Header
          title={open ? open.name : 'Class chat'}
          subtitle={chat.error ?? (open ? 'Private · only you and this student' : current ? `${current.name} · live` : '')}
          onBack={open ? () => setThread(null) : undefined}
        />
        {!open ? (
          <>
            <ClassSwitcher
              classes={classes}
              currentId={current?.id ?? null}
              onSelect={(id) => {
                select(id);
                setThread(null);
              }}
              onCreated={async (id) => {
                select(id);
                await reload();
              }}
            />
            <Segmented options={['Class', `Questions${questions ? ` (${questions})` : ''}`]} value={tab === 'Class' ? 'Class' : `Questions${questions ? ` (${questions})` : ''}`} onChange={(v) => setTab(v.startsWith('Class') ? 'Class' : 'Questions')} />
          </>
        ) : null}
      </View>

      {tab !== 'Class' && !thread ? (
        <FlatList
          data={chat.threads}
          keyExtractor={(t) => t.studentId}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          ListEmptyComponent={
            <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>
              No private questions yet. Students ask from the “Ask teacher” tab in their chat.
            </Txt>
          }
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => setThread(item.studentId)} style={styles.thread}>
              <Avatar initials={initialsOf(item.name)} size={38} />
              <View style={{ flex: 1, gap: 2 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt size={14} weight="bold">{item.name}</Txt>
                  <Txt size={11} color={colors.muted}>{new Date(item.lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Txt>
                </Row>
                <Txt size={13} color={colors.textSoft} numberOfLines={1}>{item.last}</Txt>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => <ChatBubble m={item} />}
          ListEmptyComponent={<Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>No messages yet.</Txt>}
        />
      )}

      {showComposer ? <Composer placeholder={tab === 'Class' ? 'Message the whole class' : `Reply to ${open?.name ?? 'student'} privately`} onSend={send} /> : null}
    </KeyboardAvoidingView>
  );
}

function Composer({ placeholder, onSend }: { placeholder: string; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };
  return (
    <Row gap={8} style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={send}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        accessibilityLabel="Message"
        style={styles.input}
      />
      <IconButton icon="arrow-forward" label="Send" color={colors.white} onPress={send} style={{ backgroundColor: colors.primary, borderColor: colors.primary }} />
    </Row>
  );
}

const styles = StyleSheet.create({
  thread: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
