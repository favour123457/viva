import { router } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { ClassList } from '@/components/ClassList';
import { Button, Header, Screen, Txt } from '@/components/ui';
import { useStudentClasses } from '@/lib/student';
import { hasSupabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Every class the student joined. Tap one to make it the current class (dashboard, chat, Start viva). */
export default function StudentClasses() {
  const { classes, current, select } = useStudentClasses(hasSupabase);
  return (
    <Screen>
      <Header title="My classes" subtitle={classes ? `${classes.length} class${classes.length === 1 ? '' : 'es'} · tap one to switch` : 'Loading…'} />
      {!hasSupabase ? <Txt color={colors.textSoft}>Demo mode: you’re in SS2 Gold · Biology.</Txt> : null}
      {hasSupabase && !classes ? <ActivityIndicator color={colors.primarySoft} /> : null}
      {classes ? (
        <ClassList
          items={classes.map((c) => ({ id: c.id, name: c.name, sub: c.school ?? undefined }))}
          currentId={current?.id ?? null}
          onPick={(id) => {
            select(id);
            router.back();
          }}
        />
      ) : null}
      <Button title="Join another class" icon="add" variant="outline" onPress={() => router.push('/student/join')} />
    </Screen>
  );
}
