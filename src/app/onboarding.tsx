import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BRAND_NAMES, BrandLogo, type Brand } from '@/components/BrandLogo';
import { Orb } from '@/components/Orb';
import { Button, Txt, type IconName } from '@/components/ui';
import { markOnboardingSeen } from '@/lib/onboarding';
import { colors } from '@/theme';

type Slide = {
  key: string;
  icon?: IconName;
  eyebrow: string;
  title: string;
  body: string;
  points?: string[];
  brands?: Brand[];
};

// Content from docs/demo-script.md
const slides: Slide[] = [
  {
    key: 'welcome',
    eyebrow: 'Welcome to Viva',
    title: 'Prove you understand it, out loud.',
    body: 'ChatGPT can write homework in seconds. It can’t sit a spoken exam for you. Viva gives every student a short voice exam on their phone.',
  },
  {
    key: 'teacher',
    icon: 'document-text-outline',
    eyebrow: 'For teachers',
    title: 'Paste your course links. That’s it.',
    body: 'Firecrawl reads your notes, slides and PDFs. The AI picks the topics and writes a marking guide, so you don’t write a single question.',
    points: ['Set the pass mark', 'Add an optional USDC reward pool', 'Examine 300 students, not 30'],
    brands: ['firecrawl'],
  },
  {
    key: 'exam',
    icon: 'mic-outline',
    eyebrow: 'For students',
    title: 'A 5-minute voice exam',
    body: 'An ElevenLabs AI examiner asks questions out loud and follows up on your own words: “You said oxygen is the final electron acceptor. What if it’s missing?”',
    points: ['Patient, clear English', 'Unusual answers go to your teacher, never an automatic fail'],
    brands: ['elevenlabs'],
  },
  {
    key: 'solana',
    icon: 'shield-checkmark-outline',
    eyebrow: 'Results nobody can fake',
    title: 'Recorded on Solana',
    body: 'Your score and a fingerprint of the exam transcript are written to the Solana blockchain. Nobody can change them later, not even us.',
    points: ['Employers verify in seconds with a link or QR code', 'In 2024 Nigeria found ~22,500 people using fake degrees'],
    brands: ['solana'],
  },
  {
    key: 'rewards',
    icon: 'wallet-outline',
    eyebrow: 'Pass and get rewarded',
    title: 'USDC, badges and VIVA points',
    body: 'Pass a viva and claim your share of the reward pool, paid by a smart contract. You also get a soulbound badge that proves it was you.',
    points: ['Works with Seeker, Phantom and Solflare', 'Your keys never leave your wallet'],
    brands: ['solana-mobile'],
  },
  {
    key: 'built',
    eyebrow: 'Built for Dev3pack 2026',
    title: 'Built with',
    body: 'Made in Nigeria 🇳🇬 for large classes and the students in them.',
    brands: ['elevenlabs', 'firecrawl', 'supabase', 'solana', 'solana-mobile', 'expo'],
  },
];

export default function Onboarding() {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const last = page === slides.length - 1;

  const finish = async () => {
    await markOnboardingSeen();
    router.replace('/');
  };
  const goTo = (i: number) => pager.current?.scrollTo({ x: i * width, animated: true });
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt size={20} weight="extrabold">viva</Txt>
        {!last ? (
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={12}>
            <Txt size={14} weight="semibold" color={colors.muted}>Skip</Txt>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={{ flex: 1 }}
      >
        {slides.map((s) => (
          <ScrollView key={s.key} style={{ width }} contentContainerStyle={styles.slide} showsVerticalScrollIndicator={false}>
            <Hero slide={s} />
            <View style={{ gap: 10 }}>
              <Txt size={13} weight="bold" color={colors.primarySoft} style={{ letterSpacing: 1, textTransform: 'uppercase' }}>
                {s.eyebrow}
              </Txt>
              <Txt size={28} weight="extrabold" style={{ letterSpacing: -0.5, lineHeight: 34 }}>{s.title}</Txt>
              <Txt size={16} color={colors.textSoft} style={{ lineHeight: 24 }}>{s.body}</Txt>
            </View>
            {s.points ? (
              <View style={{ gap: 10 }}>
                {s.points.map((p) => (
                  <View key={p} style={styles.point}>
                    <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                    <Txt size={14} color={colors.text} style={{ flex: 1, lineHeight: 20 }}>{p}</Txt>
                  </View>
                ))}
              </View>
            ) : null}
            {s.key === 'built' ? <BuiltWith brands={s.brands!} /> : null}
          </ScrollView>
        ))}
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {slides.map((s, i) => (
            <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Slide ${i + 1}`} onPress={() => goTo(i)} hitSlop={8}>
              <View style={[styles.dot, i === page && styles.dotOn]} />
            </Pressable>
          ))}
        </View>
        <Button
          title={last ? 'Get started' : 'Next'}
          icon={last ? 'arrow-forward' : undefined}
          height={54}
          onPress={() => (last ? finish() : goTo(page + 1))}
        />
      </View>
    </SafeAreaView>
  );
}

/** Big visual at the top of each slide: the orb, or an icon in glowing rings with the tool that powers it. */
function Hero({ slide }: { slide: Slide }) {
  if (!slide.icon) {
    return (
      <View style={styles.hero}>
        <Orb size={150} rings pulse />
      </View>
    );
  }
  const brand = slide.key !== 'built' ? slide.brands?.[0] : undefined;
  return (
    <View style={styles.hero}>
      <View style={styles.ringOuter}>
        <View style={styles.ringInner}>
          <View style={styles.iconCore}>
            <Ionicons name={slide.icon} size={52} color={colors.white} />
          </View>
        </View>
      </View>
      {brand ? (
        <View style={styles.poweredBy}>
          <BrandLogo brand={brand} size={18} />
          <Txt size={13} weight="semibold" color={colors.text}>{BRAND_NAMES[brand]}</Txt>
        </View>
      ) : null}
    </View>
  );
}

function BuiltWith({ brands }: { brands: Brand[] }) {
  return (
    <View style={styles.grid}>
      {brands.map((b) => (
        <View key={b} style={styles.tile}>
          <BrandLogo brand={b} size={30} />
          <Txt size={13} weight="bold" style={{ textAlign: 'center' }}>{BRAND_NAMES[b]}</Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  slide: { paddingHorizontal: 24, paddingBottom: 24, gap: 22 },
  hero: { height: 230, alignItems: 'center', justifyContent: 'center' },
  ringOuter: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: colors.highlight,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCore: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  poweredBy: {
    position: 'absolute',
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '31%',
    flexGrow: 1,
    aspectRatio: 1.1,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 8,
  },
  bottom: { paddingHorizontal: 24, paddingBottom: 12, paddingTop: 8, gap: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 24, backgroundColor: colors.primaryBright },
});
