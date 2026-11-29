import { router, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Row, Txt } from '@/components/ui';
import { backendConfigured, isDemoMode, setDemoMode } from '@/lib/supabase';
import { colors } from '@/theme';

const views: { label: string; href: Href; match: string }[] = [
  { label: 'Student', href: '/student/home', match: '/student' },
  { label: 'Teacher', href: '/teacher', match: '/teacher' },
  { label: 'Admin', href: '/admin', match: '/admin' },
];

/** Shown on the dashboards while exploring the demo: switch between the three views, or exit to the real app. */
export function DemoBanner() {
  const path = usePathname();
  if (!isDemoMode() || !backendConfigured) return null;
  return (
    <View style={styles.box}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt size={12} weight="bold" color={colors.gold}>DEMO MODE · SAMPLE DATA</Txt>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            setDemoMode(false);
            router.replace('/');
          }}
        >
          <Txt size={12} weight="bold" color={colors.primarySoft}>Exit demo</Txt>
        </Pressable>
      </Row>
      <Row gap={6}>
        {views.map((v) => {
          const on = path.startsWith(v.match);
          return (
            <Pressable
              key={v.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => router.replace(v.href)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Txt size={12} weight="bold" color={on ? colors.white : colors.textSoft}>{v.label} view</Txt>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.goldBorder, backgroundColor: colors.goldBg },
  chip: { flex: 1, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
