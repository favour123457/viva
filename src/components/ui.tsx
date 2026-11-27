import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, radius, type Weight } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------- Text ---------- */
type TxtProps = TextProps & {
  size?: number;
  weight?: Weight;
  color?: string;
  style?: StyleProp<TextStyle>;
};
export function Txt({ size = 15, weight = 'regular', color = colors.text, style, ...rest }: TxtProps) {
  return <Text {...rest} style={[{ fontSize: size, fontFamily: fonts[weight], color }, style]} />;
}

/* ---------- Screen wrapper ---------- */
type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  bottomInset?: number; // extra space for the floating nav
  footer?: ReactNode;
  style?: StyleProp<ViewStyle>;
};
export function Screen({ children, scroll = true, bottomInset = 24, footer, style }: ScreenProps) {
  const content = [styles.content, { paddingBottom: bottomInset }, style];
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={content} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[content, { flex: 1 }]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

/* ---------- Header with back button ---------- */
export function Header({ title, subtitle, subtitleColor, right, onBack }: {
  title: string;
  subtitle?: string;
  subtitleColor?: string;
  right?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <View style={styles.row}>
      <IconButton
        icon="chevron-back"
        label="Back"
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      />
      <View style={{ flex: 1 }}>
        <Txt size={18} weight="extrabold">{title}</Txt>
        {subtitle ? <Txt size={13} color={subtitleColor ?? colors.muted}>{subtitle}</Txt> : null}
      </View>
      {right}
    </View>
  );
}

/* ---------- Buttons ---------- */
export function IconButton({ icon, label, onPress, color = colors.text, size = 44, style }: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.7 : 1 },
        style,
      ]}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

type BtnVariant = 'primary' | 'outline' | 'gold' | 'danger';
export function Button({ title, onPress, variant = 'primary', icon, height = 52, style, disabled }: {
  title: string;
  onPress?: () => void;
  variant?: BtnVariant;
  icon?: IconName;
  height?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const v = btnVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        { height, borderRadius: height / 2, backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {icon ? <Ionicons name={icon} size={18} color={v.fg} /> : null}
      <Txt size={15} weight="bold" color={v.fg}>{title}</Txt>
    </Pressable>
  );
}
const btnVariants: Record<BtnVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, fg: colors.white, border: colors.primary },
  outline: { bg: 'transparent', fg: colors.text, border: colors.highlightBorder },
  gold: { bg: colors.goldBg, fg: colors.gold, border: colors.goldBorder },
  danger: { bg: colors.dangerBg, fg: colors.danger, border: colors.dangerBorder },
};

/* ---------- Surfaces ---------- */
type Tone = 'default' | 'highlight' | 'success' | 'gold';
const tones: Record<Tone, { bg: string; border: string }> = {
  default: { bg: colors.surface, border: colors.border },
  highlight: { bg: colors.highlight, border: colors.highlightBorder },
  success: { bg: colors.successBg, border: colors.successBorder },
  gold: { bg: colors.goldBg, border: colors.goldBorder },
};
export function Card({ children, tone = 'default', style }: {
  children: ReactNode;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
}) {
  const t = tones[tone];
  return <View style={[styles.card, { backgroundColor: t.bg, borderColor: t.border }, style]}>{children}</View>;
}

export function Pill({ label, color = colors.primarySoft, bg = colors.surface2 }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: bg }}>
      <Txt size={12} weight="semibold" color={color}>{label}</Txt>
    </View>
  );
}

export function Avatar({ initials, size = 40, bg = colors.border, ring, color = colors.text }: {
  initials: string;
  size?: number;
  bg?: string;
  ring?: string;
  color?: string;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        borderWidth: ring ? 2 : 0,
        borderColor: ring,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Txt size={Math.round(size * 0.32)} weight="bold" color={color}>{initials}</Txt>
    </View>
  );
}

export function ProgressBar({ value, height = 8, color = colors.primaryBright }: { value: number; height?: number; color?: string }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.border }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Txt size={12} weight="bold" color={colors.muted} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
      {children}
    </Txt>
  );
}

export function Row({ children, gap = 12, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

export function Segmented({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable
            key={o}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o)}
            style={[styles.segmentItem, on && { backgroundColor: colors.primary }]}>
            <Txt size={13} weight={on ? 'bold' : 'semibold'} color={on ? colors.white : colors.muted}>{o}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 18,
  },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 12 },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
  },
  segmentItem: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
