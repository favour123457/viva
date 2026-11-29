import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Orb } from '@/components/Orb';
import { Button, Card, Header, Screen, Txt } from '@/components/ui';
import { ensureStudent } from '@/lib/api';
import { DEMO_CLASS_CODE, getStudent, saveStudent, selectStudentClass } from '@/lib/student';
import { supabase } from '@/lib/supabase';
import { linkSignedInWallet, sessionWallet } from '@/lib/wallet';
import { colors, fonts } from '@/theme';

/**
 * First run for a student: their name + the class code from their teacher. The teacher sees this name in the
 * class list, results, chat and the verify page. "Try the demo class" joins DEMO01 for judges / quick demos.
 * Opened from the dashboard; after joining it goes back to the dashboard.
 */
export default function JoinClass() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getStudent().then((s) => {
      if (s) setName(s.name); // joining another class: keep the name, new code
    });
  }, []);

  const join = async (classCode: string) => {
    const n = name.trim();
    if (n.length < 2) return setError('Enter your full name so your teacher knows it’s you.');
    if (!classCode.trim()) return setError('Enter the class code from your teacher.');
    setBusy(true);
    setError(null);
    try {
      const c = classCode.trim().toUpperCase();
      await ensureStudent(n, c);
      await saveStudent({ name: n, classCode: c });
      // show the class they just joined
      const { data: joinedClass } = await supabase.from('classes').select('id').eq('join_code', c).maybeSingle();
      if (joinedClass) selectStudentClass(joinedClass.id);
      // signed in with a wallet: exam results + rewards go to it
      const w = await sessionWallet();
      if (w) await linkSignedInWallet(w).catch((err) => console.warn('link wallet', err));
      router.replace('/student/home');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen style={{ gap: 20 }}>
      <Header title="Join your class" subtitle="Ask your teacher for the class code" onBack={() => (router.canGoBack() ? router.back() : router.replace('/student/home'))} />
      <View style={{ alignItems: 'center' }}>
        <Orb size={84} />
      </View>

      <Card style={{ gap: 12 }}>
        <Txt size={13} weight="semibold" color={colors.muted}>Your full name</Txt>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Chiamaka Eze"
          placeholderTextColor={colors.faint}
          autoCapitalize="words"
          autoComplete="name"
          style={styles.input}
          accessibilityLabel="Your full name"
        />
        <Txt size={13} weight="semibold" color={colors.muted}>Class code</Txt>
        <TextInput
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder="6 letters from your teacher"
          placeholderTextColor={colors.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          style={[styles.input, { letterSpacing: 2 }]}
          accessibilityLabel="Class code"
          onSubmitEditing={() => join(code)}
        />
        {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
        <Button title={busy ? 'Joining…' : 'Join class'} disabled={busy} onPress={() => join(code)} />
      </Card>

      <Card style={{ gap: 8 }}>
        <Txt weight="bold">Just looking around?</Txt>
        <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
          Join the demo class (Greenfield College · Biology) to try a real voice viva.
        </Txt>
        <Button title={`Try the demo class (${DEMO_CLASS_CODE})`} variant="outline" disabled={busy} onPress={() => join(DEMO_CLASS_CODE)} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
});
