import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from './ui';
import { EASE_OUT, R, useTheme } from '@/lib/theme';
import { useToast } from '@/lib/toast';

const DURATION = 5000;
// Module scope: layout-animation builders made during render cost a rebuild each time.
// It leaves the way it came, and a little faster: the user has finished reading.
const ENTER = FadeInDown.duration(300).easing(EASE_OUT);
const EXIT = FadeOutDown.duration(240).easing(EASE_OUT);

/** Bottom toast with an optional action (Undo). Sits above the tab bar. */
export function Toast() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { id, message, actionLabel, action, hide } = useToast();

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(hide, DURATION);
    return () => clearTimeout(timer);
  }, [id, message, hide]);

  if (!message) return null;
  return (
    <Animated.View
      key={id}
      entering={ENTER}
      exiting={EXIT}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: insets.bottom + 72 }]}
      accessibilityLiveRegion="polite"
    >
      <Animated.View style={[styles.toast, { backgroundColor: c.text }]}>
        <T color={c.bg} weight="medium" style={{ flex: 1 }}>
          {message}
        </T>
        {action && actionLabel ? (
          <Pressable
            onPress={() => {
              action();
              hide();
            }}
            hitSlop={10}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1 }]}
          >
            <T variant="footnote" weight="bold" color={c.onAccent}>
              {actionLabel}
            </T>
          </Pressable>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: R.card, borderCurve: 'continuous', paddingLeft: 18, paddingRight: 10, paddingVertical: 10, minHeight: 56 },
  action: { borderRadius: R.pill, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' },
});
