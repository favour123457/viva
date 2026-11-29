import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ClassList } from '@/components/ClassList';
import { ClassSwitcher } from '@/components/ClassSwitcher';
import { TeacherGate } from '@/components/TeacherGate';
import { Header, Screen, Txt } from '@/components/ui';
import { loadSchoolOverview, type SchoolOverview } from '@/lib/api';
import { hasSupabase } from '@/lib/supabase';
import { useTeacherClasses } from '@/lib/teacher';
import { colors } from '@/theme';

/** The teacher's classes (tap to switch, search, create) + for admins, every class in the school. */
export default function TeacherClasses() {
  return (
    <Screen>
      <Header title="Classes" subtitle="Tap a class to work on it" />
      {hasSupabase ? (
        <TeacherGate requireClass={false}>
          <Body />
        </TeacherGate>
      ) : (
        <Txt color={colors.textSoft}>Demo mode: SS2 Gold · Biology.</Txt>
      )}
    </Screen>
  );
}

function Body() {
  const { classes, current, select, reload } = useTeacherClasses();
  const [school, setSchool] = useState<SchoolOverview | null>(null);
  useEffect(() => {
    loadSchoolOverview().then(setSchool, () => setSchool(null)); // null for teachers who aren't the admin
  }, []);

  if (!classes) return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 30 }} />;
  const others = school ? school.classes.filter((c) => !classes.some((m) => m.id === c.id)) : [];

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Txt weight="bold">Your classes ({classes.length})</Txt>
        <ClassList
          items={classes.map((c) => ({ id: c.id, name: c.name, sub: `${c.members} student${c.members === 1 ? '' : 's'}`, code: c.code }))}
          currentId={current?.id ?? null}
          onPick={(id) => {
            select(id);
            router.back();
          }}
        />
        {/* "New class" lives in the switcher's add chip */}
        <ClassSwitcher
          classes={[]}
          currentId={null}
          onSelect={select}
          onCreated={async (id) => {
            select(id);
            await reload();
          }}
        />
      </View>

      {others.length ? (
        <View style={{ gap: 10 }}>
          <Txt weight="bold">Other classes in {school?.name} ({others.length})</Txt>
          <Txt size={12} color={colors.muted}>You’re the school admin, so you can see them. Their teachers manage them.</Txt>
          <ClassList items={others.map((c) => ({ id: c.id, name: c.name, sub: c.teacher, code: c.code }))} currentId={null} />
        </View>
      ) : null}
    </View>
  );
}
