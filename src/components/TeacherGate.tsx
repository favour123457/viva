import { useMobileWallet } from '@wallet-ui/react-native-web3js';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Row, Txt } from '@/components/ui';
import {
  createClass,
  joinSchool,
  loadStaffState,
  registerSchool,
  signInStaff,
  signOut,
  signUpStaff,
  type StaffState,
} from '@/lib/api';
import { hasSupabase } from '@/lib/supabase';
import { hasWalletNative, signInWithWallet } from '@/lib/wallet';
import { colors, fonts } from '@/theme';

type Step = 'checking' | 'auth' | 'school' | 'class' | 'created' | 'in';

/**
 * Teacher onboarding in front of the teacher screens:
 *   sign in / create account  →  join a school with its teacher code (or register the school)  →  first class
 * In mock mode (no .env) it just renders the children with demo data.
 */
export function TeacherGate({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<Step>(hasSupabase ? 'checking' : 'in');
  const [staff, setStaff] = useState<StaffState | null>(null);
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null);

  // decide the step from the signed-in account
  const apply = useCallback((s: StaffState | null) => {
    setStaff(s);
    if (!s) setStep('auth');
    else if (!s.schoolId || (s.role !== 'teacher' && s.role !== 'admin')) setStep('school');
    else if (s.classCount === 0) setStep('class');
    else setStep('in');
  }, []);
  const refresh = useCallback(() => {
    loadStaffState().then(apply, () => setStep('auth'));
  }, [apply]);

  useEffect(() => {
    if (hasSupabase) loadStaffState().then(apply, () => setStep('auth'));
  }, [apply]);

  if (step === 'checking') return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;
  if (step === 'auth') return <AuthCard onDone={refresh} />;
  if (step === 'school') return <SchoolCard staff={staff} onDone={refresh} />;
  if (step === 'class') {
    return (
      <ClassCard
        onDone={(c) => {
          setCreated(c);
          setStep('created');
        }}
      />
    );
  }
  if (step === 'created' && created) {
    return (
      <Card tone="success" style={{ gap: 12, alignItems: 'center', paddingVertical: 24 }}>
        <Txt size={18} weight="extrabold" color={colors.success}>Class created ✓</Txt>
        <Txt size={14} color={colors.textSoft} style={{ textAlign: 'center' }}>
          Give this code to the students in {created.name}. They enter it with their name in the Viva app.
        </Txt>
        <CodeBox code={created.code} />
        <Button title="Continue" onPress={refresh} style={{ alignSelf: 'stretch' }} />
      </Card>
    );
  }

  return (
    <>
      {hasSupabase && staff ? <SignedInBar staff={staff} onSignOut={refresh} /> : null}
      {children}
    </>
  );
}

// ---------- step 1: sign in or create an account ----------
function AuthCard({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const mobileWallet = useMobileWallet();

  const withWallet = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithWallet(mobileWallet);
      onDone();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (!email.includes('@')) return setError('Enter your email address.');
    if (password.length < 6) return setError('The password needs at least 6 characters.');
    if (mode === 'signup' && name.trim().length < 2) return setError('Enter your name as students will see it.');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInStaff(email, password);
        onDone();
      } else {
        const signedIn = await signUpStaff(email, password, name);
        if (signedIn) onDone();
        else {
          setInfo('Account created. Open the link we emailed you, then sign in here.');
          setMode('signin');
        }
      }
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      {hasWalletNative ? (
        <>
          <Txt size={16} weight="bold">Teacher & school admin</Txt>
          <Button title={busy ? 'Opening your wallet…' : 'Continue with wallet'} icon="wallet-outline" disabled={busy} onPress={withWallet} />
          <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>Your wallet is your account. No password. Or use email:</Txt>
        </>
      ) : null}
      <View style={styles.tabs}>
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            onPress={() => {
              setMode(m);
              setError(null);
            }}
            style={[styles.tab, mode === m && styles.tabOn]}
          >
            <Txt size={14} weight="bold" color={mode === m ? colors.text : colors.muted}>
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
        {mode === 'signin' ? 'Teachers and school admins sign in with email.' : 'New to Viva? Create your teacher account. Next, you’ll join your school.'}
      </Txt>
      {mode === 'signup' ? (
        <Field value={name} onChangeText={setName} placeholder="Your name (e.g. Mrs Bello)" autoCapitalize="words" label="Your name" />
      ) : null}
      <Field value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" label="Email" />
      <Field value={password} onChangeText={setPassword} placeholder="Password (6+ characters)" secureTextEntry label="Password" onSubmitEditing={submit} />
      {info ? <Txt size={13} color={colors.success}>{info}</Txt> : null}
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
      <Button
        title={busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
        disabled={busy}
        onPress={submit}
      />
    </Card>
  );
}

// ---------- step 2: join a school (teacher code) or register it ----------
function SchoolCard({ staff, onDone }: { staff: StaffState | null; onDone: () => void }) {
  const [mode, setMode] = useState<'join' | 'register'>('join');
  const [name, setName] = useState(staff?.name ?? '');
  const [code, setCode] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Enter your name as students will see it.');
    if (mode === 'join' && code.trim().length < 4) return setError('Enter the teacher code from your school admin.');
    if (mode === 'register' && school.trim().length < 3) return setError('Enter the school’s name.');
    setBusy(true);
    try {
      if (mode === 'join') await joinSchool(code, name);
      else await registerSchool(school, name);
      onDone();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <Txt size={16} weight="bold">{mode === 'join' ? 'Join your school' : 'Register your school'}</Txt>
      <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
        {mode === 'join'
          ? 'Ask your school admin for the school’s teacher code.'
          : 'You’ll be the school admin. You get a teacher code to share with your colleagues.'}
      </Txt>
      <Field value={name} onChangeText={setName} placeholder="Your name (e.g. Mrs Bello)" autoCapitalize="words" label="Your name" />
      {mode === 'join' ? (
        <Field
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder="Teacher code (8 characters)"
          autoCapitalize="characters"
          label="Teacher code"
          mono
          onSubmitEditing={submit}
        />
      ) : (
        <Field value={school} onChangeText={setSchool} placeholder="School name (e.g. Greenfield College)" autoCapitalize="words" label="School name" onSubmitEditing={submit} />
      )}
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
      <Button title={busy ? 'Please wait…' : mode === 'join' ? 'Join school' : 'Register school'} disabled={busy} onPress={submit} />
      <Pressable accessibilityRole="button" onPress={() => setMode(mode === 'join' ? 'register' : 'join')} hitSlop={8}>
        <Txt size={13} weight="semibold" color={colors.primarySoft} style={{ textAlign: 'center' }}>
          {mode === 'join' ? 'My school isn’t on Viva yet → register it' : 'I have a teacher code → join my school'}
        </Txt>
      </Pressable>
      <SignOutLink onDone={onDone} />
    </Card>
  );
}

// ---------- step 3: the first class ----------
function ClassCard({ onDone }: { onDone: (c: { name: string; code: string }) => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Give the class a name, e.g. “SS2 Gold · Biology”.');
    setBusy(true);
    try {
      const c = await createClass(name);
      onDone({ name: name.trim(), code: c.join_code });
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <Txt size={16} weight="bold">Create your first class</Txt>
      <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
        Students join it with a class code. Then you can set vivas from your course material.
      </Txt>
      <Field value={name} onChangeText={setName} placeholder="Class name (e.g. SS2 Gold · Biology)" autoCapitalize="words" label="Class name" onSubmitEditing={submit} />
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
      <Button title={busy ? 'Creating…' : 'Create class'} disabled={busy} onPress={submit} />
    </Card>
  );
}

// ---------- small pieces ----------
function SignedInBar({ staff, onSignOut }: { staff: StaffState; onSignOut: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size={12} color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
        {staff.name ?? staff.email} · {staff.role === 'admin' ? 'School admin' : 'Teacher'}
      </Txt>
      <SignOutLink onDone={onSignOut} />
    </Row>
  );
}

function SignOutLink({ onDone }: { onDone: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={async () => {
        await signOut();
        onDone();
      }}
      hitSlop={8}
    >
      <Txt size={12} weight="semibold" color={colors.muted} style={{ textAlign: 'center' }}>Sign out</Txt>
    </Pressable>
  );
}

export function CodeBox({ code }: { code: string }) {
  return (
    <View style={styles.codeBox}>
      <Txt size={30} weight="extrabold" style={{ letterSpacing: 6, fontFamily: 'monospace' }}>{code}</Txt>
    </View>
  );
}

function Field(props: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  label: string;
  secureTextEntry?: boolean;
  keyboardType?: 'email-address' | 'default';
  autoCapitalize?: 'none' | 'words' | 'characters';
  mono?: boolean;
  onSubmitEditing?: () => void;
}) {
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChangeText}
      placeholder={props.placeholder}
      placeholderTextColor={colors.faint}
      secureTextEntry={props.secureTextEntry}
      keyboardType={props.keyboardType}
      autoCapitalize={props.autoCapitalize ?? 'sentences'}
      autoCorrect={false}
      style={[styles.input, props.mono && { letterSpacing: 2 }]}
      accessibilityLabel={props.label}
      onSubmitEditing={props.onSubmitEditing}
    />
  );
}

function friendly(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first: open the link we sent you.';
  if (/already registered/i.test(msg)) return 'This email already has an account. Sign in instead.';
  if (/declin|reject|cancel/i.test(msg)) return 'You cancelled in the wallet.';
  if (/no.*wallet.*found|WALLET_NOT_FOUND/i.test(msg)) return 'No Solana wallet app found. Install Phantom or Solflare, or use email.';
  return msg;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primary },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  codeBox: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.successBorder,
  },
});
