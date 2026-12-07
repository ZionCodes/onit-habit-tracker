import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type CSSTransitionProperties } from 'react-native-reanimated';

import { PressableScale } from './PressableScale';
import { CSS_EASE_OUT, displayFont, EASE_IN_OUT, font, R, S, surface, TYPE, useTheme, withAlpha, type FontWeight, type TypeVariant } from '@/lib/theme';

type Weight = FontWeight;
export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Text on the type ramp. Pass `variant` for a ramp step, or size/weight for the rare exception.
 * `num` turns on tabular numerals for anything that counts.
 */
export function T({
  variant,
  weight,
  size,
  color,
  muted,
  display,
  num,
  style,
  ...props
}: TextProps & {
  variant?: TypeVariant;
  weight?: Weight;
  size?: number;
  color?: string;
  muted?: boolean;
  display?: boolean;
  num?: boolean;
}) {
  const { c } = useTheme();
  const ramp = variant ? TYPE[variant] : undefined;
  const w = weight ?? ramp?.weight ?? 'regular';
  const s = size ?? ramp?.size ?? 15;
  // Large sizes read better slightly tightened; `display` asks for that off the ramp.
  const tracking = ramp && !size ? ramp.tracking : display || s >= 22 ? -0.4 : 0;
  // Titles and hero numbers use the display face; an off-ramp size of 22+ counts as a title.
  const face = (display ?? ramp?.display ?? s >= 22) ? displayFont : font;
  return (
    <Text
      {...props}
      style={[
        {
          ...face[w],
          fontSize: s,
          color: color ?? (muted ? c.muted : c.text),
          letterSpacing: tracking,
        },
        num && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c, scheme } = useTheme();
  return <View style={[styles.card, { backgroundColor: c.card }, surface(scheme), style]}>{children}</View>;
}

/** Section heading inside a screen (sentence case, headline step). */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <T variant="headline" style={{ flex: 1 }} accessibilityRole="header">
        {children}
      </T>
      {action}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.accent : variant === 'danger' ? withAlpha(c.danger, 0.12) : c.cardAlt;
  const fg = variant === 'primary' ? c.onAccent : variant === 'danger' ? c.danger : c.text;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 }, style]}
    >
      {icon && <Ionicons name={icon} size={20} color={fg} />}
      <T variant="headline" color={fg}>
        {title}
      </T>
    </PressableScale>
  );
}

/** 44-pt round icon button for headers and toolbars. */
export function IconButton({
  name,
  onPress,
  color,
  size = 22,
  label,
  filled,
}: {
  name: IconName;
  onPress: () => void;
  color?: string;
  size?: number;
  label: string;
  filled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.iconButton, filled && { backgroundColor: c.cardAlt }]}
    >
      <Ionicons name={name} size={size} color={color ?? c.text} />
    </PressableScale>
  );
}

export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: V }[];
  value: V;
  onChange: (v: V) => void;
}) {
  const { c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  // Equal segments, so only the thumb's position moves (a transform, never a re-layout).
  const segW = width > 0 ? (width - SEG_PAD * 2 - SEG_GAP * (options.length - 1)) / options.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    const to = index * (segW + SEG_GAP);
    x.set(reduceMotion || segW === 0 ? to : withTiming(to, { duration: 250, easing: EASE_IN_OUT }));
  }, [index, segW, reduceMotion, x]);
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={[styles.segmented, { backgroundColor: c.cardAlt }]}
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {segW > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.thumb, { width: segW, backgroundColor: c.card }, thumbStyle]} />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              if (active) return;
              Haptics.selectionAsync();
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && segW === 0 && { backgroundColor: c.card }]}
          >
            <T variant="footnote" weight={active ? 'semibold' : 'medium'} muted={!active} numberOfLines={1}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  icon,
  spokenLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  color?: string;
  icon?: IconName;
  /** What a screen reader says, when the icon carries meaning the label doesn't. */
  spokenLabel?: string;
}) {
  const { c } = useTheme();
  const tint = color ?? c.accent;
  const fg = selected ? c.onAccent : c.text;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel ?? label}
      accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: selected ? tint : c.cardAlt }]}
    >
      {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <T variant="footnote" weight="semibold" color={fg}>
        {label}
      </T>
    </PressableScale>
  );
}

/** Value-first tile: the number is the hero, the label is small. */
export function StatTile({ label, value, hint, icon, iconColor }: { label: string; value: string; hint?: string; icon?: IconName; iconColor?: string }) {
  const { c } = useTheme();
  return (
    <Card style={styles.tile}>
      <View style={styles.tileTop}>
        {icon ? <Ionicons name={icon} size={16} color={iconColor ?? c.muted} /> : null}
        <T variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </T>
      </View>
      <T variant="number" num numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: S.xs }}>
        {value}
      </T>
      {hint ? (
        <T variant="caption" muted numberOfLines={1}>
          {hint}
        </T>
      ) : null}
    </Card>
  );
}

export function ProgressBar({ ratio, color, height = 6 }: { ratio: number; color: string; height?: number }) {
  const { c } = useTheme();
  const r = Math.min(1, Math.max(0, ratio));
  return (
    <View
      style={{ height, borderRadius: height / 2, backgroundColor: c.empty, overflow: 'hidden' }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(r * 100) }}
    >
      {/* Absolute and childless, so animating its width re-lays-out nothing else. */}
      <Animated.View style={[styles.fill, FILL_TRANSITION, { width: `${r * 100}%`, borderRadius: height / 2, backgroundColor: color }]} />
    </View>
  );
}

/** Grouped list row: icon tile, label, optional value, chevron. Press = highlight, never scale. */
export function Row({
  icon,
  label,
  value,
  onPress,
  danger,
  iconColor,
  last,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  iconColor?: string;
  last?: boolean;
}) {
  const { c } = useTheme();
  const tint = danger ? c.danger : (iconColor ?? c.muted);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.cardAlt }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: withAlpha(tint, 0.14) }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={[styles.rowBody, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
        <T variant="body" style={{ flex: 1 }} color={danger ? c.danger : undefined} numberOfLines={1}>
          {label}
        </T>
        {value ? (
          <T variant="footnote" muted numberOfLines={1} style={{ maxWidth: '50%' }}>
            {value}
          </T>
        ) : null}
        {onPress && !danger ? <Ionicons name="chevron-forward" size={18} color={c.faint} /> : null}
      </View>
    </Pressable>
  );
}

/** A grouped list: rows inside one card. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c, scheme } = useTheme();
  return <View style={[styles.group, { backgroundColor: c.card }, surface(scheme), style]}>{children}</View>;
}

// A Reanimated CSS transition: the fill eases to each new value on the UI thread.
const FILL_TRANSITION: CSSTransitionProperties = {
  transitionProperty: ['width', 'backgroundColor'],
  transitionDuration: 300,
  transitionTimingFunction: CSS_EASE_OUT,
};

const SEG_PAD = 4;
const SEG_GAP = 4;

const styles = StyleSheet.create({
  card: { borderRadius: R.card, borderCurve: 'continuous', padding: S.lg },
  sectionRow: { flexDirection: 'row', alignItems: 'center', marginTop: S.xxl, marginBottom: S.md, minHeight: 24 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
    height: 52,
    borderRadius: R.pill,
    paddingHorizontal: S.xl,
  },
  iconButton: { width: 44, height: 44, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', borderRadius: R.pill, padding: SEG_PAD, gap: SEG_GAP },
  thumb: { position: 'absolute', top: SEG_PAD, bottom: SEG_PAD, left: SEG_PAD, borderRadius: R.pill },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, paddingHorizontal: S.sm, borderRadius: R.pill },
  tile: { flex: 1, padding: S.lg },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 36, borderRadius: R.pill },
  group: { borderRadius: R.card, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: S.lg, minHeight: 56 },
  rowIcon: { width: 32, height: 32, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', marginRight: S.md },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 56, paddingRight: S.lg },
});
