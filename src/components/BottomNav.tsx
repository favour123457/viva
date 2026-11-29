import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/ui';
import { colors } from '@/theme';

const studentItems: { href: Href; icon: IconName; label: string }[] = [
  { href: '/student/home', icon: 'home-outline', label: 'Home' },
  { href: '/student/schedule', icon: 'calendar-outline', label: 'Schedule' },
  { href: '/viva/live', icon: 'mic-outline', label: 'Start viva' },
  { href: '/student/chat', icon: 'chatbox-outline', label: 'Class chat' },
  { href: '/student/wallet', icon: 'wallet-outline', label: 'Wallet' },
];

const teacherItems: { href: Href; icon: IconName; label: string }[] = [
  { href: '/teacher', icon: 'home-outline', label: 'Teacher home' },
  { href: '/teacher/create', icon: 'add-circle-outline', label: 'New viva' },
  { href: '/teacher/class', icon: 'bar-chart-outline', label: 'Results' },
  { href: '/teacher/schedule', icon: 'calendar-outline', label: 'Schedule' },
  { href: '/teacher/chat', icon: 'chatbox-outline', label: 'Class chat' },
];

/** Space a scrolling screen should leave at the bottom so content clears the nav. */
export const NAV_SPACE = 110;

export function BottomNav({ variant = 'student' }: { variant?: 'student' | 'teacher' }) {
  const pathname = usePathname();
  const items = variant === 'teacher' ? teacherItems : studentItems;
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      {items.map((it) => {
        const active = pathname === it.href;
        return (
          <Pressable
            key={it.label}
            accessibilityRole="button"
            accessibilityLabel={it.label}
            accessibilityState={{ selected: active }}
            onPress={() => (active ? null : router.navigate(it.href))}
            style={[styles.item, active && { backgroundColor: colors.primary }]}>
            <Ionicons name={it.icon} size={22} color={active ? colors.white : colors.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  item: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
