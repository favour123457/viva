import { Ionicons } from '@expo/vector-icons';
import { useMobileWallet } from '@wallet-ui/react-native-web3js';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Orb } from '@/components/Orb';
import { Button, Screen, SectionLabel, Txt, type IconName } from '@/components/ui';
import { type Role } from '@/data/mock';
import { ensureStudent } from '@/lib/api';
import { shortAddress } from '@/lib/solana';
import { hasSeenOnboarding } from '@/lib/onboarding';
import { getStudent } from '@/lib/student';
import { hasSupabase } from '@/lib/supabase';
import { connectWallet, getSavedWallet, hasWalletNative, linkSignedInWallet, sessionWallet, signInWithWallet } from '@/lib/wallet';
import { colors } from '@/theme';

const roles: { id: Role; title: string; sub: string; icon: IconName; href: Href }[] = [
  { id: 'student', title: 'Student', sub: 'Take vivas, earn points & badges', icon: 'school-outline', href: '/student/home' },
  { id: 'teacher', title: 'Teacher', sub: 'Set vivas from your course material', icon: 'easel-outline', href: '/teacher/create' },
  { id: 'admin', title: 'School admin', sub: 'Register your school, manage staff', icon: 'business-outline', href: '/admin' },
];

export default function Welcome() {
  const [role, setRole] = useState<Role>('student');
  const selected = roles.find((r) => r.id === role)!;

  const [busy, setBusy] = useState(false);
  const mobileWallet = useMobileWallet();
  const [wallet, setWallet] = useState<string | null>(null);
  useEffect(() => {
    getSavedWallet().then((w) => setWallet(w?.address ?? null));
    // first time on this phone: the welcome slideshow
    hasSeenOnboarding().then((seen) => {
      if (!seen) router.replace('/onboarding');
    });
  }, []);

  const go = () => router.replace(selected.href);
  // no wallet: students still join their class (anonymous account), teachers sign in with email
  const withoutWallet = async () => {
    if (role === 'student' && hasSupabase && !(await getStudent())) return router.push('/student/join');
    go();
  };

  // back from the join screen → carry on with the wallet step
  const { joined } = useLocalSearchParams<{ joined?: string }>();
  const connectRef = useRef<() => void>(() => {});


  // Solana Mobile: the wallet IS the account. Mobile Wallet Adapter opens the wallet app, which signs a
  // "Sign in with Solana" message; Supabase checks it and opens (or creates) this wallet's Viva account.
  // Students then join their class once, and the server records their exam results under this wallet.
  const connect = async () => {
    if (!hasWalletNative) return go(); // Expo Go / older APK: carry on in demo mode
    if (!hasSupabase) {
      // demo mode (no backend): just show the wallet connection
      setBusy(true);
      try {
        const w = await connectWallet(mobileWallet);
        setWallet(w.address);
      } catch {
        // ignore: demo carries on without a wallet
      } finally {
        setBusy(false);
      }
      return go();
    }
    setBusy(true);
    try {
      // 1. signed in with this wallet already? otherwise sign in (one trip to the wallet app)
      let address = await sessionWallet();
      if (!address) address = (await signInWithWallet(mobileWallet)).address;
      setWallet(address);

      if (role === 'student') {
        // 2. first time: name + class code
        if (!(await getStudent())) {
          setBusy(false);
          return router.push('/student/join');
        }
        await ensureStudent();
        // 3. results + rewards go to this wallet
        const saved = await getSavedWallet();
        if (!saved?.linked) await linkSignedInWallet(address);
      }
      go();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const text = /no.*wallet.*found|WALLET_NOT_FOUND/i.test(msg)
        ? 'No Solana wallet app found. Install Phantom or Solflare (set to Devnet), then try again.'
        : /declin|reject|cancel/i.test(msg)
          ? 'You cancelled in the wallet.'
          : msg;
      Alert.alert('Wallet not connected', text, [
        { text: 'Try again', style: 'cancel' },
        { text: 'Continue without wallet', onPress: withoutWallet },
      ]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    connectRef.current = connect;
  });
  // (after the line above, so connectRef is set when this runs)
  useEffect(() => {
    if (joined) connectRef.current();
  }, [joined]);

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
        <Button
          title={busy ? 'Opening your wallet…' : wallet ? 'Continue with wallet' : 'Connect Solana wallet'}
          icon="wallet-outline"
          height={56}
          disabled={busy}
          onPress={connect}
        />
        <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>
          {wallet ? `Connected: ${shortAddress(wallet)}` : 'Works with Seeker, Phantom and Solflare'}
        </Txt>
        <Pressable accessibilityRole="button" onPress={() => router.push('/onboarding')} hitSlop={8}>
          <Txt size={13} weight="semibold" color={colors.primarySoft} style={{ textAlign: 'center' }}>What is Viva?</Txt>
        </Pressable>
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
