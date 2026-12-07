import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { T } from './ui';
import { HABIT_COLORS, R, S, useTheme } from '@/lib/theme';

const PIECES = 28;

/** Repeatable "random" number in [0, 1) for a seed, so rendering stays pure. */
const rand = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const DURATION = 1300;

interface Piece {
  angle: number;
  distance: number;
  size: number;
  color: string;
  spin: number;
  round: boolean;
}

function Confetti({ piece, progress, originY }: { piece: Piece; progress: SharedValue<number>; originY: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    // Burst outwards, then fall a little as it fades.
    const x = Math.cos(piece.angle) * piece.distance * p;
    const y = Math.sin(piece.angle) * piece.distance * p + 140 * p * p;
    return {
      opacity: interpolate(p, [0, 0.1, 0.7, 1], [0, 1, 1, 0]),
      transform: [{ translateX: x }, { translateY: originY + y }, { rotate: `${piece.spin * p}deg` }],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        { width: piece.size, height: piece.round ? piece.size : piece.size * 0.5, borderRadius: piece.round ? piece.size : 2, backgroundColor: piece.color },
        style,
      ]}
    />
  );
}

/**
 * A short confetti burst and an "All done" pill, played each time `count` goes up.
 * With reduced motion it shows only the pill.
 */
export function Celebration({ count, originY = 220 }: { count: number; originY?: number }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const pill = useSharedValue(0);

  // A different scatter for each burst, seeded by the burst number.
  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: PIECES }, (_, i) => {
        const r = (k: number) => rand(count * 1000 + i * 10 + k);
        return {
          angle: -Math.PI / 2 + (r(1) - 0.5) * Math.PI * 1.6,
          distance: 90 + r(2) * Math.min(width * 0.45, 200),
          size: 7 + r(3) * 6,
          color: i % 3 === 0 ? c.accent : HABIT_COLORS[i % HABIT_COLORS.length],
          spin: (r(4) - 0.5) * 720,
          round: i % 2 === 0,
        };
      }),
    [count, width, c.accent],
  );

  useEffect(() => {
    if (count === 0) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
    pill.set(withSequence(withTiming(1, { duration: 220 }), withDelay(1600, withTiming(0, { duration: 300 }))));
  }, [count, progress, pill]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pill.get(),
    transform: [{ translateY: originY - 70 + (1 - pill.get()) * 12 }, { scale: 0.92 + pill.get() * 0.08 }],
  }));

  if (count === 0) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.center}>
        {reduceMotion ? null : pieces.map((p, i) => <Confetti key={`${count}-${i}`} piece={p} progress={progress} originY={originY} />)}
        <Animated.View style={[styles.pill, { backgroundColor: c.accent }, pillStyle]} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={20} color={c.onAccent} />
          <T variant="headline" color={c.onAccent}>
            All done for today
          </T>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  piece: { position: 'absolute', top: 0 },
  pill: { position: 'absolute', top: 0, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.lg, paddingVertical: S.sm + 2, borderRadius: R.pill },
});
