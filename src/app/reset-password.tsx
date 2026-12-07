import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, T } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { font, R, S, TYPE, useTheme } from '@/lib/theme';
import { showToast } from '@/lib/toast';

/** Tokens arrive in the link's #fragment (or ?query) from the password-reset email. */
function readTokens(url: string | null) {
  if (!url) return null;
  const params = new URLSearchParams(url.split('#')[1] ?? url.split('?')[1] ?? '');
  // Only password-recovery links may sign in here; other token types are ignored.
  const recovery = params.get('type') === 'recovery';
  const access_token = recovery ? params.get('access_token') : null;
  const refresh_token = recovery ? params.get('refresh_token') : null;
  const error = params.get('error_description');
  return { access_token, refresh_token, error };
}

/** Opened from the reset email link: habittracker://reset-password#access_token=… */
export default function ResetPassword() {
  const { c } = useTheme();
  const url = Linking.useLinkingURL();
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid'>('checking');
  const [message, setMessage] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tokens = readTokens(url);
      if (tokens?.access_token && tokens.refresh_token) {
        // A link must never swap this phone onto another account (unsynced changes would be
        // wiped). Check whose link it is before using it.
        const [{ data: current }, { data: linked, error: linkError }] = await Promise.all([
          supabase.auth.getSession(),
          supabase.auth.getUser(tokens.access_token),
        ]);
        if (cancelled) return;
        if (linkError || !linked.user) {
          setMessage('This reset link is invalid or has expired. Request a new one from the sign-in screen.');
          setStatus('invalid');
          return;
        }
        if (current.session && current.session.user.id !== linked.user.id) {
          setMessage('This reset link is for a different account. Sign out first, then open the link again.');
          setStatus('invalid');
          return;
        }
        const { error } = await supabase.auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
        if (cancelled) return;
        if (error) {
          setMessage(error.message);
          setStatus('invalid');
        } else {
          setStatus('ready');
        }
        return;
      }
      // Already signed in (e.g. came from Settings): allow changing the password directly.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) setStatus('ready');
      else {
        setMessage(tokens?.error ?? 'This reset link is invalid or has expired. Request a new one from the sign-in screen.');
        setStatus('invalid');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  const save = async () => {
    if (password.length < 6) {
      setMessage('Use at least 6 characters.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    showToast('Password updated');
    router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <T variant="largeTitle" accessibilityRole="header">
            Set a new password
          </T>
          {status === 'checking' ? (
            <T variant="body" muted style={{ marginTop: S.md }}>
              Checking your reset link…
            </T>
          ) : null}
          {status === 'ready' ? (
            <>
              <T variant="body" muted style={{ marginTop: S.sm, marginBottom: S.xl }}>
                Choose a password with at least 6 characters.
              </T>
              <T variant="footnote" muted style={styles.label}>
                New password
              </T>
              <TextInput
                style={[styles.input, { backgroundColor: c.card, color: c.text, ...font.regular }]}
                accessibilityLabel="New password"
                placeholderTextColor={c.faint}
                secureTextEntry
                autoComplete="new-password"
                autoFocus
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={save}
              />
              <Button title={busy ? 'Saving…' : 'Save password'} onPress={save} disabled={busy} />
            </>
          ) : null}
          {message ? (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle" size={18} color={c.danger} />
              <T variant="callout" color={c.danger} style={{ flex: 1 }}>
                {message}
              </T>
            </View>
          ) : null}
          {status === 'invalid' ? (
            <Button title="Back to sign in" variant="secondary" onPress={() => router.replace('/')} style={{ marginTop: S.xl }} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: S.xl },
  label: { marginBottom: 6, marginLeft: 2 },
  input: { height: 52, borderRadius: R.input, borderCurve: 'continuous', paddingHorizontal: S.lg, fontSize: TYPE.body.size, marginBottom: S.md },
  error: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.md },
});
