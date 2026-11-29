import { useMobileWallet } from '@wallet-ui/react-native-web3js';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Row, Txt } from '@/components/ui';
import {
  createClass,
  joinSchool,
  loadStaffState,
  registerSchool,
  saveStaffContact,
  signOut,
  type StaffState,
} from '@/lib/api';
import { hasSupabase } from '@/lib/supabase';
import { shortAddress } from '@/lib/solana';
import { hasWalletNative, signInWithWallet } from '@/lib/wallet';
import { colors, fonts } from '@/theme';

type Step = 'checking' | 'auth' | 'school' | 'class' | 'created' | 'in';

/**
 * Teacher onboarding in front of the teacher screens:
 *   sign in / create account  →  join a school with its teacher code (or register the school)  →  first class
 * In mock mode (no .env) it just renders the children with demo data.
 */
export function TeacherGate({
  children,
  requireClass = true,
  schoolMode = 'join',
}: {
  children: ReactNode;
  requireClass?: boolean;
  /** first option on the school step: teachers join with a code, admins register their school */
  schoolMode?: 'join' | 'register';
}) {
  const [step, setStep] = useState<Step>(hasSupabase ? 'checking' : 'in');
  const [staff, setStaff] = useState<StaffState | null>(null);
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null);

  // decide the step from the signed-in account
  const apply = useCallback((s: StaffState | null) => {
    setStaff(s);
    if (!s) setStep('auth');
    else if (!s.schoolId || (s.role !== 'teacher' && s.role !== 'admin')) setStep('school');
    else if (s.classCount === 0 && requireClass) setStep('class');
    else setStep('in');
  }, [requireClass]);
  const refresh = useCallback(() => {
    loadStaffState().then(apply, () => setStep('auth'));
  }, [apply]);

  useEffect(() => {
    if (hasSupabase) loadStaffState().then(apply, () => setStep('auth'));
  }, [apply]);

  if (step === 'checking') return <ActivityIndicator color={colors.primarySoft} style={{ marginTop: 40 }} />;
  if (step === 'auth') return <AuthCard onDone={refresh} />;
  if (step === 'school') return <SchoolCard staff={staff} onDone={refresh} initialMode={schoolMode} />;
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

// ---------- step 1: sign in with the wallet (the wallet is the account; no email or password) ----------
function AuthCard({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mobileWallet = useMobileWallet();

  const withWallet = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithWallet(mobileWallet);
      onDone();
    } catch (e) {
      console.warn('wallet sign-in failed', e);
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <Txt size={16} weight="bold">Teacher & school admin</Txt>
      <Txt size={13} color={colors.textSoft} style={{ lineHeight: 19 }}>
        Sign in with your Solana wallet. Your wallet is your account: no email or password. On Solana, it’s also the
        key that lets your school approve you to set vivas.
      </Txt>
      {hasWalletNative ? (
        <Button title={busy ? 'Opening your wallet…' : 'Continue with wallet'} icon="wallet-outline" disabled={busy} onPress={withWallet} />
      ) : (
        <Txt size={13} color={colors.gold}>Install a Solana wallet app (Phantom, Solflare or the Seeker wallet) to sign in.</Txt>
      )}
      {error ? <Txt size={13} color={colors.danger}>{error}</Txt> : null}
    </Card>
  );
}

// ---------- step 2: join a school (teacher code) or register it ----------
function SchoolCard({ staff, onDone, initialMode = 'join' }: { staff: StaffState | null; onDone: () => void; initialMode?: 'join' | 'register' }) {
  const [mode, setMode] = useState<'join' | 'register'>(initialMode);
  const [name, setName] = useState(staff?.name ?? '');
  const [email, setEmail] = useState(staff?.email ?? '');
  const [code, setCode] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Enter your name as students will see it.');
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('That email doesn’t look right.');
    if (mode === 'join' && code.trim().length < 4) return setError('Enter the teacher code from your school admin.');
    if (mode === 'register' && school.trim().length < 3) return setError('Enter the school’s name.');
    setBusy(true);
    try {
      await saveStaffContact(name, email);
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
      <Field value={email} onChangeText={setEmail} placeholder="Email for school notices (optional)" keyboardType="email-address" autoCapitalize="none" label="Email" />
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
      {staff?.wallet ? (
        <Txt size={12} color={colors.muted} style={{ textAlign: 'center' }}>
          Signed in with wallet {shortAddress(staff.wallet)}. Already set up with another wallet? Switch account in your wallet app, then sign out.
        </Txt>
      ) : null}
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
        {staff.wallet ? ` · ${shortAddress(staff.wallet)}` : ''}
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
  if (/declin|reject|cancel/i.test(msg)) return 'You cancelled in the wallet.';
  if (/no.*wallet.*found|WALLET_NOT_FOUND/i.test(msg)) return 'No Solana wallet app found. Install Phantom or Solflare.';
  return msg;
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
