import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DotMark } from '@/components/DotMark';
import { Button, T } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { font, R, S, useTheme } from '@/lib/theme';

type Mode = 'signIn' | 'signUp' | 'reset';

export default function Login() {
  const { c } = useTheme();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const submit = async () => {
    setError(null);
    setInfo(null);
    if (mode === 'reset') {
      if (!email.trim()) return setError('Enter the email you signed up with.');
      setBusy(true);
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: Linking.createURL('reset-password'),
      });
      setBusy(false);
      if (err) setError(err.message);
      else setInfo('Check your email and open the reset link on this phone.');
      return;
    }
    if (!email.trim() || password.length < 6) {
      setError('Enter your email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    const creds = { email: email.trim(), password };
    const { data, error: err } =
      mode === 'signIn' ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
    setBusy(false);
    if (err) setError(err.message);
    else if (mode === 'signUp' && !data.session) setInfo('Account created. Check your email to confirm it, then sign in.');
  };

  const input = [styles.input, { backgroundColor: c.card, color: c.text, ...font.regular }];
  const subtitle = {
    signIn: 'Welcome back. Sign in to sync your habits.',
    signUp: 'Create an account to back up your habits.',
    reset: "Enter your email and we'll send you a link to set a new password.",
  }[mode];
  const cta = { signIn: 'Sign in', signUp: 'Create account', reset: 'Send reset link' }[mode];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={{ alignSelf: 'center', marginBottom: S.xl }}>
          <DotMark size={96} />
        </View>
        <T variant="largeTitle" style={{ textAlign: 'center' }} accessibilityRole="header">
          {mode === 'reset' ? 'Reset password' : 'Onit'}
        </T>
        <T variant="callout" muted style={styles.subtitle}>
          {subtitle}
        </T>

        <T variant="footnote" muted style={styles.label}>
          Email
        </T>
        <TextInput
          style={input}
          placeholder="you@example.com"
          placeholderTextColor={c.faint}
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          returnKeyType={mode === 'reset' ? 'send' : 'next'}
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={mode === 'reset' ? submit : () => passwordRef.current?.focus()}
          accessibilityLabel="Email"
        />
        {mode !== 'reset' ? (
          <>
            <T variant="footnote" muted style={styles.label}>
              Password
            </T>
            <TextInput
              ref={passwordRef}
              style={input}
              placeholder={mode === 'signUp' ? 'At least 6 characters' : ''}
              placeholderTextColor={c.faint}
              secureTextEntry
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
              returnKeyType="go"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
              accessibilityLabel="Password"
            />
          </>
        ) : null}
        {mode === 'signIn' ? (
          <Pressable onPress={() => switchMode('reset')} hitSlop={12} accessibilityRole="button" style={styles.forgot}>
            <T variant="footnote" weight="semibold" muted>
              Forgot password?
            </T>
          </Pressable>
        ) : null}

        {error ? (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle" size={18} color={c.danger} />
            <T variant="footnote" color={c.danger} style={{ flex: 1 }}>
              {error}
            </T>
          </View>
        ) : null}
        {info ? (
          <View style={styles.message} accessibilityLiveRegion="polite">
            <Ionicons name="mail" size={18} color={c.accentInk} />
            <T variant="footnote" weight="semibold" style={{ flex: 1 }}>
              {info}
            </T>
          </View>
        ) : null}

        <Button title={busy ? 'Please wait…' : cta} onPress={submit} disabled={busy} style={{ marginTop: S.md }} />
        <Button
          title={mode === 'signIn' ? 'New here? Create an account' : 'Back to sign in'}
          variant="secondary"
          onPress={() => switchMode(mode === 'signIn' ? 'signUp' : 'signIn')}
          style={{ marginTop: S.md }}
        />
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: S.xl },
  subtitle: { textAlign: 'center', marginTop: S.sm, marginBottom: S.xxl },
  label: { marginBottom: 6, marginLeft: 2 },
  input: { height: 52, borderRadius: R.input, borderCurve: 'continuous', paddingHorizontal: S.lg, fontSize: 16, marginBottom: S.md },
  forgot: { alignSelf: 'flex-end', marginBottom: S.sm, paddingVertical: S.xs },
  message: { flexDirection: 'row', alignItems: 'flex-start', gap: S.sm, marginBottom: S.sm },
});
