import type { Session } from '@supabase/supabase-js';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { LaunchScreen } from '@/components/LaunchScreen';
import { Toast } from '@/components/Toast';
import { Button, T } from '@/components/ui';
import { autoBackupIfDue } from '@/lib/backup';
import { FONT_ASSETS } from '@/lib/fonts';
import { installGlobalErrorHandler, logError } from '@/lib/errorLog';
import { scheduleEveningCheckIn, scheduleReminders } from '@/lib/notifications';
import { handleReminderAction, isReminderAction } from '@/lib/reminderActions';
import { pauseEnd } from '@/lib/stats';
import { indexCheckIns, useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { startAutoSync } from '@/lib/sync';
import { font, useTheme } from '@/lib/theme';
import { startUpdateChecks } from '@/lib/updates';
import { useToday } from '@/lib/useToday';
import { refreshWidget } from '@/widget/refresh';

SplashScreen.preventAutoHideAsync();
installGlobalErrorHandler();

/** Shown instead of a blank screen if a screen crashes; the error is reported. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const { c } = useTheme();
  useEffect(() => {
    logError(error, { source: 'ErrorBoundary' }, true);
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24, gap: 12 }}>
      <T variant="title" accessibilityRole="header">
        Something went wrong
      </T>
      <T muted>The error has been reported. Your habits are safe. Try again, or close and reopen the app.</T>
      <Button title="Try again" onPress={retry} />
    </View>
  );
}

export default function RootLayout() {
  const hydrated = useSyncExternalStore(useStore.persist.onFinishHydration, useStore.persist.hasHydrated);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const habits = useStore((s) => s.habits);
  const { scheme, c } = useTheme();
  // Signed in = a live session, or (offline) the account this phone's data belongs to.
  // Offline with an expired token, Supabase can't refresh and reports no session; the
  // habits are still on the phone, so keep the app open and sync once back online.
  const storedUserId = useStore((s) => s.userId);
  const sessionUserId = session?.user.id;
  const userId = sessionUserId ?? storedUserId ?? undefined;
  const signedIn = !!userId;

  useEffect(() => {
    let settled = false;
    const finish = (s: Session | null) => {
      if (s) setSession(s);
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    };
    supabase.auth.getSession().then(
      ({ data }) => finish(data.session),
      () => finish(null),
    );
    // Don't hold the splash screen on a slow network.
    const timer = setTimeout(() => finish(null), 2500);
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
        useStore.getState().signOutReset();
      } else if (s) {
        setSession(s);
      }
    });
    return () => {
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !userId) return;
    if (sessionUserId) useStore.getState().switchAccount(sessionUserId);
    return startAutoSync();
  }, [hydrated, userId, sessionUserId]);

  // Keep the home-screen widget in step with any change made in the app.
  const checkIns = useStore((s) => s.checkIns);
  const date = useToday();

  useEffect(() => {
    if (!hydrated || !userId) return;
    const { skips } = indexCheckIns(checkIns);
    const paused: Record<string, string> = {};
    for (const id of Object.keys(habits)) {
      const end = skips[id] ? pauseEnd(skips[id], date) : null;
      if (end) paused[id] = end;
    }
    scheduleReminders(Object.values(habits), paused).catch((e) => logError(e, { where: 'scheduleReminders' }));
  }, [habits, checkIns, date, hydrated, userId]);
  // The evening check-in counts what's still open, so it follows every change.
  // Weekly habits are counted from the chosen first day, so a new week start changes what's open.
  const eveningCheckIn = useStore((s) => s.settings.eveningCheckIn);
  const weekStart = useStore((s) => s.settings.weekStart);
  useEffect(() => {
    if (!hydrated || !userId) return;
    const t = setTimeout(() => scheduleEveningCheckIn().catch((e) => logError(e, { where: 'scheduleEveningCheckIn' })), 800);
    return () => clearTimeout(t);
  }, [habits, checkIns, date, eveningCheckIn, weekStart, hydrated, userId]);

  // Redraw the home-screen widget after any change, including a new colour scheme or week start.
  const palette = useStore((s) => s.settings.palette);
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => refreshWidget().catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [habits, checkIns, palette, weekStart, hydrated]);

  // The launch animation covers font loading. If a font fails, carry on with the system face.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  useEffect(() => {
    if (fontError) logError(fontError, { where: 'useFonts' });
  }, [fontError]);
  const ready = hydrated && authReady && (fontsLoaded || !!fontError);

  // Tapping a reminder opens that habit.
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const habitId = response?.notification.request.content.data?.habitId;
    if (!response || !ready || !userId || typeof habitId !== 'string') return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: '/habit/[id]', params: { id: habitId } });
  }, [response, ready, userId]);
  // A Done / Snooze tap while the app is open (when it's closed, the task in index.ts runs).
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      if (AppState.currentState === 'active' && isReminderAction(r.actionIdentifier)) handleReminderAction(r);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!ready) return;
    return startUpdateChecks();
  }, [ready]);
  // The animated launch screen draws an identical first frame, then takes over from the native splash.
  const [launched, setLaunched] = useState(false);
  const reduceMotion = useReducedMotion();
  // Weekly backup to the user's folder, if they turned it on. `date` changes each time the app opens.
  useEffect(() => {
    if (ready && userId) autoBackupIfDue();
  }, [ready, userId, date]);

  // The window behind every screen follows the colour scheme (no flash of another colour).
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.border, primary: c.accentInk },
    };
  }, [scheme, c]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
    {ready ? (
    <KeyboardProvider>
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { ...font.semibold },
          contentStyle: { backgroundColor: c.bg },
          headerBackButtonDisplayMode: 'minimal',
          // A layered push: the new screen slides over while the old one drifts back (calmer than a flat slide).
          animation: reduceMotion ? 'fade' : Platform.OS === 'android' ? 'ios_from_right' : 'default',
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="habit/[id]" options={{ title: '' }} />
          <Stack.Screen
            name="habit/edit"
            options={{ presentation: 'modal', title: 'Habit', animation: reduceMotion ? 'fade' : 'slide_from_bottom' }}
          />
          <Stack.Screen
            name="habit/log"
            options={{
              presentation: 'formSheet',
              headerShown: false,
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
              sheetCornerRadius: 28,
              contentStyle: { backgroundColor: c.card },
            }}
          />
          <Stack.Screen name="archived" options={{ title: 'Archived habits' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      </Stack>
      <Toast />
    </ThemeProvider>
    </KeyboardProvider>
    ) : null}
    {launched ? null : (
      <LaunchScreen ready={ready} onLayout={() => SplashScreen.hideAsync()} onDone={() => setLaunched(true)} />
    )}
    </GestureHandlerRootView>
  );
}
