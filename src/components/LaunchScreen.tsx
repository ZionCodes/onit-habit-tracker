import { useEffect, useRef } from 'react';
import { InteractionManager, StyleSheet, useColorScheme, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { EASE_OUT } from '@/lib/theme';

/**
 * The launch moment. It takes over from the native splash on an identical first frame
 * (same colours and geometry as assets/splash-icon.png, drawn by scripts/make-icons.js),
 * draws the check by pulsing its dots in stroke order, then lifts away to reveal the app.
 * Rare-tier motion (once per cold start), so it's allowed some delight; about a second.
 */

// Native splash: imageWidth 160dp, and the mark fills 90% of the image.
const MARK = 160 * 0.9;
const PITCH = MARK / 5;
const LIT_D = PITCH * 0.72;
const DIM_D = LIT_D * 0.62;
// The check's dots in the order a pen would draw it: down the short stroke, up the long one.
const STROKE: [number, number][] = [
  [3, 0],
  [4, 1],
  [3, 2],
  [2, 3],
  [1, 4],
];
const LIT = new Set(STROKE.map(([r, c]) => `${r},${c}`));
// Fixed to the native splash colours, not the user's palette: the hand-off must be invisible.
const SPLASH = {
  dark: { bg: '#0B0B0F', lit: '#C8F04A', dim: 'rgba(161, 161, 170, 0.3)' },
  light: { bg: '#F6F6F3', lit: '#C8F04A', dim: 'rgba(161, 161, 170, 0.3)' },
};

const STAGGER = 70;
const PULSE_UP = 110;
const PULSE_DOWN = 170;
const DRAW_MS = STAGGER * (STROKE.length - 1) + PULSE_UP + PULSE_DOWN;
const HOLD_MS = 160;
const EXIT_MS = 320;

function LitDot({ order, color, draw }: { order: number; color: string; draw: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Each dot swells briefly as the "pen" passes it, then settles back.
    const t = draw.get() * DRAW_MS - order * STAGGER;
    let s = 1;
    if (t > 0 && t <= PULSE_UP) s = 1 + 0.38 * (t / PULSE_UP);
    else if (t > PULSE_UP && t < PULSE_UP + PULSE_DOWN) s = 1.38 - 0.38 * ((t - PULSE_UP) / PULSE_DOWN);
    return { transform: [{ scale: s }] };
  });
  return <Animated.View style={[styles.dot, { width: LIT_D, height: LIT_D, borderRadius: LIT_D / 2, backgroundColor: color }, style]} />;
}

export function LaunchScreen({ ready, onLayout, onDone }: { ready: boolean; onLayout: () => void; onDone: () => void }) {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  const colors = SPLASH[scheme];
  const reduceMotion = useReducedMotion();
  const draw = useSharedValue(0);
  const markOut = useSharedValue(0);
  const veil = useSharedValue(1);
  // The parent passes a new onDone each render; keep the latest without restarting anything.
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // Runs once, when the app is ready. Nothing here depends on later renders, so a re-render
  // can never cancel the sequence and leave the logo covering the app.
  useEffect(() => {
    if (!ready) return;
    let done = false;
    const reveal = () => {
      if (done) return;
      done = true;
      onDoneRef.current();
    };
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(reveal);
    };
    const start = () => {
      if (reduceMotion) {
        veil.set(withTiming(0, { duration: 250, easing: EASE_OUT }, finish));
        return;
      }
      draw.set(withTiming(1, { duration: DRAW_MS, easing: Easing.linear }));
      markOut.set(withDelay(DRAW_MS + HOLD_MS, withTiming(1, { duration: EXIT_MS, easing: EASE_OUT })));
      veil.set(withSequence(withDelay(DRAW_MS + HOLD_MS + 80, withTiming(0, { duration: EXIT_MS, easing: EASE_OUT }, finish))));
    };
    // Let the first screen finish mounting behind the still logo, so the motion gets clean
    // frames instead of competing with that work. Capped, so a slow phone never waits long.
    let frame = 0;
    let began = false;
    const go = () => {
      if (began) return;
      began = true;
      start();
    };
    const cap = setTimeout(go, 700);
    const task = InteractionManager.runAfterInteractions(() => {
      frame = requestAnimationFrame(go);
    });
    // Fail-safe: whatever happens to the animation, the app is revealed.
    const failsafe = setTimeout(reveal, 3500);
    return () => {
      clearTimeout(cap);
      clearTimeout(failsafe);
      cancelAnimationFrame(frame);
      task.cancel();
    };
    // Shared values are stable; reduceMotion is read once at start on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: 1 - markOut.get(),
    transform: [{ scale: 1 + 0.1 * markOut.get() }],
  }));

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.bg }, veilStyle]}
      onLayout={onLayout}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[{ width: MARK, height: MARK }, markStyle]}>
        {Array.from({ length: 25 }, (_, i) => {
          const r = Math.floor(i / 5);
          const c = i % 5;
          const order = STROKE.findIndex(([sr, sc]) => sr === r && sc === c);
          return (
            <View key={i} style={[styles.cell, { left: c * PITCH, top: r * PITCH, width: PITCH, height: PITCH }]}>
              {LIT.has(`${r},${c}`) ? (
                <LitDot order={order} color={colors.lit} draw={draw} />
              ) : (
                <View style={{ width: DIM_D, height: DIM_D, borderRadius: DIM_D / 2, backgroundColor: colors.dim }} />
              )}
            </View>
          );
        })}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  dot: {},
});
