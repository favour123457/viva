import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { currentRole, signInTeacher } from '@/lib/api';
import { hasSupabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

/**
 * Shows a teacher sign-in card until a teacher is signed in. In mock mode (no .env) it just renders children.
 * Temporary: Phase 3 replaces this with Solana wallet sign-in.
 */
export function TeacherGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'out' | 'in'>(hasSupabase ? 'checking' : 'in');
  const [email, setEmail] = useState('teacher@viva.demo');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasSupabase) return;
    currentRole()
      .then((r) => setState(r === 'teacher' || r === 'admin' ? 'in' : 'out'))
      .catch(() => setState('out'));
  }, []);

  if (state === 'in') return <>{children}</>;
  if (state === 'checking') return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInTeacher(email, password);
      setState('in');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <Txt size={16} weight="bold">Teacher sign-in</Txt>
      <Txt size={13} color={colors.textSoft}>Use the teacher account you created in Supabase.</Txt>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        placeholderTextColor={colors.faint}
        style={styles.input}
        accessibilityLabel="Email"
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password"
        placeholderTextColor={colors.faint}
        style={styles.input}
        accessibilityLabel="Password"
        onSubmitEditing={submit}
      />
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
      <View>
        <Button title={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !password} onPress={submit} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
});
