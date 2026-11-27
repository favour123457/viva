import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Orb } from '@/components/Orb';
import { Button, Screen, SectionLabel, Txt, type IconName } from '@/components/ui';
import type { Role } from '@/data/mock';
import { colors } from '@/theme';

const roles: { id: Role; title: string; sub: string; icon: IconName; href: Href }[] = [
  { id: 'student', title: 'Student', sub: 'Take vivas, earn points & badges', icon: 'school-outline', href: '/student/home' },
  { id: 'teacher', title: 'Teacher', sub: 'Set vivas from your course material', icon: 'easel-outline', href: '/teacher/create' },
  { id: 'admin', title: 'School admin', sub: 'Register your school, manage staff', icon: 'business-outline', href: '/admin' },
];

export default function Welcome() {
  const [role, setRole] = useState<Role>('student');
  const selected = roles.find((r) => r.id === role)!;

  // TODO(solana): replace with Mobile Wallet Adapter `transact(... authorize ...)` in src/lib/solana.ts
  const connect = () => router.replace(selected.href);

  return (
    <Screen style={{ paddingTop: 32, gap: 28, flexGrow: 1 }}>
      <View style={{ alignItems: 'center', gap: 16 }}>
        <Orb size={120} />
        <Txt size={40} weight="extrabold" style={{ letterSpacing: -1 }}>viva</Txt>
        <Txt size={17} color={colors.textSoft} style={{ textAlign: 'center', lineHeight: 25, maxWidth: 300 }}>
          Prove you understand it — out loud. Voice exams with results secured on Solana.
        </Txt>
      </View>

      <View style={{ gap: 12 }}>
        <SectionLabel>I am a…</SectionLabel>
        {roles.map((r) => {
          const on = r.id === role;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setRole(r.id)}
              style={[styles.role, on && styles.roleOn]}>
              <View style={[styles.roleIcon, { backgroundColor: on ? colors.primary : colors.border }]}>
                <Ionicons name={r.icon} size={22} color={on ? colors.white : colors.primarySoft} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt size={16} weight="bold">{r.title}</Txt>
                <Txt size={13} color={colors.muted}>{r.sub}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 'auto', gap: 12 }}>
        <Button title="Connect Solana wallet" icon="wallet-outline" height={56} onPress={connect} />
        <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>Works with Seeker, Phantom and Solflare</Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleOn: { backgroundColor: colors.surface2, borderColor: colors.primaryBright, borderWidth: 1.5 },
  roleIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
