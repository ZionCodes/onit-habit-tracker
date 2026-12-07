import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DEFAULT_ICON, HABIT_ICONS, HabitIcon, ICON_PREFIX, isGlyph } from '@/components/HabitIcon';
import { Button, Card, Chip, IconButton, SectionTitle, Segmented, T } from '@/components/ui';
import { WEEKDAYS } from '@/lib/date';
import { describeSchedule, EVERY_DAY, formatAmount, METRICS, metricFor } from '@/lib/habits';
import { deleteHabitWithUndo, setArchivedWithUndo } from '@/lib/habitActions';
import { requestReminderPermission } from '@/lib/notifications';
import { useStore } from '@/lib/store';
import { templateFor } from '@/lib/templates';
import { font, HABIT_COLORS, R, S, useTheme, withAlpha } from '@/lib/theme';
import type { Period, Schedule } from '@/lib/types';

type Kind = 'simple' | 'goal';
type ScheduleMode = 'every' | 'days' | 'weekly';
type Per = 'day' | Period;
type DaySchedule = Exclude<Schedule, { kind: 'total' }>;

const pad = (n: number) => String(n).padStart(2, '0');
const parseNum = (s: string) => Number(s.replace(',', '.'));

function initialMode(s: DaySchedule): ScheduleMode {
  if (s.kind === 'weekly') return 'weekly';
  return s.days.length === 7 ? 'every' : 'days';
}

type Errors = { name?: string; unit?: string; target?: string };

/** A field's problem, in red under the field; read out by screen readers when it appears. */
function FieldError({ message }: { message?: string }) {
  const { c } = useTheme();
  if (!message) return null;
  return (
    <View style={styles.fieldError} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={16} color={c.danger} />
      <T variant="footnote" color={c.danger} style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

/** Small label above a field (forms put labels above inputs, never inside them). */
function Label({ children }: { children: string }) {
  return (
    <T variant="footnote" muted style={styles.label}>
      {children}
    </T>
  );
}

export default function EditHabit() {
  const { id, template } = useLocalSearchParams<{ id?: string; template?: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const existing = useStore((s) => (id ? s.habits[id] : undefined));
  const weekStart = useStore((s) => s.settings.weekStart);
  const saveHabit = useStore((s) => s.saveHabit);
  const tpl = existing ? undefined : templateFor(template);

  const initial = useMemo(
    () => ({
      name: existing?.name ?? tpl?.name ?? '',
      description: existing?.description ?? '',
      icon: existing?.emoji ?? tpl?.icon ?? DEFAULT_ICON,
      color: existing?.color ?? tpl?.color ?? HABIT_COLORS[0],
      kind: (existing ? (existing.type === 'simple' ? 'simple' : 'goal') : (tpl?.type ?? 'simple')) as Kind,
      metric: existing?.metric || tpl?.metric || 'count',
      goalDir: existing?.goal_dir ?? tpl?.goal_dir ?? ('atLeast' as 'atLeast' | 'atMost'),
      target: existing && existing.type !== 'simple' ? String(existing.target) : tpl?.target ? String(tpl.target) : '',
      step: existing && existing.type !== 'simple' ? String(existing.step) : tpl?.step ? String(tpl.step) : '',
      customUnit: existing?.metric === 'custom' ? existing.unit : '',
      // A weekly or monthly total lives in `per`; the day schedule underneath stays "every day".
      schedule: (existing && existing.schedule.kind !== 'total' ? existing.schedule : EVERY_DAY) as DaySchedule,
      per: (existing?.schedule.kind === 'total' ? existing.schedule.period : 'day') as Per,
      reminders: existing?.reminders ?? [],
    }),
    // Snapshot once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [icon, setIcon] = useState(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [metric, setMetric] = useState(initial.metric);
  const [goalDir, setGoalDir] = useState<'atLeast' | 'atMost'>(initial.goalDir);
  const [target, setTarget] = useState(initial.target);
  const [step, setStep] = useState(initial.step);
  const [customUnit, setCustomUnit] = useState(initial.customUnit);
  const [errors, setErrors] = useState<Errors>({});
  const nameRef = useRef<TextInput>(null);
  const unitRef = useRef<TextInput>(null);
  const targetRef = useRef<TextInput>(null);
  const clearError = (k: keyof Errors) => errors[k] && setErrors((e) => ({ ...e, [k]: undefined }));
  const [schedule, setSchedule] = useState<DaySchedule>(initial.schedule);
  const [mode, setMode] = useState<ScheduleMode>(initialMode(initial.schedule));
  const [per, setPer] = useState<Per>(initial.per);
  const [reminders, setReminders] = useState<string[]>(initial.reminders);
  const [picking, setPicking] = useState(false);
  const [pickerTime, setPickerTime] = useState(() => new Date(new Date().setHours(9, 0, 0, 0)));
  const [emojiText, setEmojiText] = useState(isGlyph(initial.icon) ? '' : initial.icon);
  const leaving = useRef(false);

  const m = metricFor(metric);
  const unit = metric === 'custom' ? customUnit.trim() : m.unit;
  const dayOrder = Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
  const input = [styles.input, { backgroundColor: c.card, color: c.text, ...font.regular }];
  // Totals only apply to amounts you reach; limits and check-offs are always per day.
  const total: Period | null = kind === 'goal' && goalDir === 'atLeast' && per !== 'day' ? per : null;
  const finalSchedule: Schedule = total ? { kind: 'total', period: total } : schedule;
  const targetLabel = goalDir === 'atMost' ? 'Daily limit' : total === 'week' ? 'Weekly target' : total === 'month' ? 'Monthly target' : 'Daily target';

  const dirty =
    name !== initial.name ||
    description !== initial.description ||
    icon !== initial.icon ||
    color !== initial.color ||
    kind !== initial.kind ||
    metric !== initial.metric ||
    goalDir !== initial.goalDir ||
    target !== initial.target ||
    step !== initial.step ||
    customUnit !== initial.customUnit ||
    JSON.stringify(finalSchedule) !== JSON.stringify(existing?.schedule ?? EVERY_DAY) ||
    JSON.stringify(reminders) !== JSON.stringify(initial.reminders);

  // Leaving with unsaved edits asks first (back button, swipe, or Cancel).
  useEffect(() => {
    return navigation.addListener('beforeRemove', (e) => {
      if (!dirty || leaving.current) return;
      e.preventDefault();
      const [title, body] = existing
        ? ['Discard changes?', 'Your edits to this habit will be lost.']
        : ['Discard this habit?', "It hasn't been created yet."];
      Alert.alert(title, body, [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
  }, [navigation, dirty, existing]);

  const chooseMode = (next: ScheduleMode) => {
    setMode(next);
    if (next === 'every') setSchedule(EVERY_DAY);
    if (next === 'days') setSchedule(schedule.kind === 'days' && schedule.days.length < 7 ? schedule : { kind: 'days', days: [1, 2, 3, 4, 5] });
    if (next === 'weekly') setSchedule(schedule.kind === 'weekly' ? schedule : { kind: 'weekly', times: 3 });
  };

  const toggleDay = (d: number) => {
    if (schedule.kind !== 'days') return;
    const days = schedule.days.includes(d) ? schedule.days.filter((x) => x !== d) : [...schedule.days, d].sort();
    if (days.length) setSchedule({ kind: 'days', days });
  };

  const addReminder = (d: Date) => {
    setPicking(false);
    const t = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    setReminders((r) => (r.includes(t) ? r : [...r, t].sort()));
  };

  const save = async () => {
    const trimmed = name.trim();
    const targetNum = parseNum(target);
    const stepNum = parseNum(step) || m.step;
    // Problems show under their field, and the cursor goes to the first one: no pop-ups.
    const found: Errors = {};
    if (!trimmed) found.name = 'Add a short name, like Read or Drink water.';
    if (kind === 'goal' && metric === 'custom' && !unit) found.unit = 'Type what you are counting, like push-ups.';
    if (kind === 'goal' && !(targetNum > 0)) {
      found.target =
        goalDir === 'atMost'
          ? `Enter the most ${unit || 'units'} you want in a day.`
          : total
            ? `Enter how many ${unit || 'units'} you want in a ${total}.`
            : `Enter how many ${unit || 'units'} make the day count as done.`;
    }
    if (found.name || found.unit || found.target) {
      setErrors(found);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      (found.name ? nameRef : found.unit ? unitRef : targetRef).current?.focus();
      return;
    }
    if (reminders.length) {
      const ok = await requestReminderPermission();
      if (!ok) Alert.alert('Reminders are off', 'To get reminders, allow notifications for Onit in your phone settings.');
    }
    saveHabit({
      id: existing?.id,
      name: trimmed,
      description: description.trim(),
      emoji: icon || DEFAULT_ICON,
      color,
      type: kind,
      metric: kind === 'simple' ? '' : metric,
      target: kind === 'simple' ? 1 : targetNum,
      goal_dir: kind === 'simple' ? 'atLeast' : goalDir,
      step: kind === 'simple' ? 1 : Math.max(stepNum, 0.01),
      unit: kind === 'simple' ? '' : unit,
      schedule: kind === 'goal' ? finalSchedule : schedule,
      reminders,
    });
    leaving.current = true;
    router.back();
  };

  const archive = () => {
    if (!existing) return;
    leaving.current = true;
    setArchivedWithUndo(existing.id, !existing.archived);
    router.dismissAll();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert(`Delete "${existing.name}"?`, 'This removes the habit and all its check-ins from every device. You can undo for a few seconds afterwards.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          leaving.current = true;
          deleteHabitWithUndo(existing.id);
          router.dismissAll();
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: existing ? 'Edit habit' : 'New habit',
          headerLeft: () => <IconButton name="close" label="Cancel" onPress={() => router.back()} />,
        }}
      />
      <KeyboardAwareScrollView
        bottomOffset={96}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: S.lg, paddingBottom: 120 + insets.bottom }}
        style={{ backgroundColor: c.bg }}
      >
        <View style={styles.hero}>
          <HabitIcon habit={{ emoji: icon, color }} size={64} />
          <View style={{ flex: 1 }}>
            <Label>Name</Label>
            <TextInput
              ref={nameRef}
              style={[input, { fontSize: 18 }, errors.name && { borderWidth: 1.5, borderColor: c.danger }]}
              placeholder="e.g. Read"
              placeholderTextColor={c.faint}
              value={name}
              onChangeText={(t) => {
                setName(t);
                clearError('name');
              }}
              autoFocus={!existing && !tpl}
              maxLength={60}
              returnKeyType="done"
              accessibilityLabel="Habit name"
            />
            <FieldError message={errors.name} />
          </View>
        </View>

        <Label>Description (optional)</Label>
        <TextInput
          style={[input, styles.description]}
          placeholder="e.g. 20 minutes before bed, no phone"
          placeholderTextColor={c.faint}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={200}
          accessibilityLabel="Description"
        />

        <SectionTitle>Icon</SectionTitle>
        <Card>
          <View style={styles.iconGrid}>
            {HABIT_ICONS.map((g) => {
              const value = `${ICON_PREFIX}${g}`;
              const on = icon === value;
              return (
                <Pressable
                  key={g}
                  onPress={() => {
                    setIcon(value);
                    setEmojiText('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Icon ${g.replace(/-/g, ' ')}`}
                  accessibilityState={{ selected: on }}
                  style={styles.iconSlot}
                >
                  <View style={[styles.iconCell, { backgroundColor: on ? withAlpha(color, 0.22) : 'transparent', borderColor: on ? color : 'transparent' }]}>
                    <Ionicons name={g} size={22} color={on ? color : c.muted} />
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Label>Or use an emoji</Label>
          <TextInput
            style={[input, { backgroundColor: c.cardAlt }]}
            placeholder="Type or paste one emoji"
            placeholderTextColor={c.faint}
            value={emojiText}
            onChangeText={(t) => {
              const e = t.trim() ? [...t.trim()].slice(-2).join('') : '';
              setEmojiText(e);
              setIcon(e || DEFAULT_ICON);
            }}
            accessibilityLabel="Emoji icon"
          />
        </Card>

        <SectionTitle>Colour</SectionTitle>
        <View style={styles.colors}>
          {HABIT_COLORS.map((col) => (
            <Pressable
              key={col}
              onPress={() => setColor(col)}
              accessibilityRole="button"
              accessibilityLabel={`Colour ${HABIT_COLORS.indexOf(col) + 1} of ${HABIT_COLORS.length}`}
              accessibilityState={{ selected: color === col }}
              hitSlop={{ top: 6, bottom: 6 }}
              style={styles.swatchSlot}
            >
              <View style={[styles.swatchRing, { borderColor: color === col ? col : 'transparent' }]}>
                <View style={[styles.swatch, { backgroundColor: col }]}>{color === col ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}</View>
              </View>
            </Pressable>
          ))}
        </View>

        <SectionTitle>Habit type</SectionTitle>
        <Segmented
          options={[
            { label: 'Check off', value: 'simple' },
            { label: 'Amount', value: 'goal' },
          ]}
          value={kind}
          onChange={(k: Kind) => setKind(k)}
        />
        <T variant="footnote" muted style={styles.help}>
          {kind === 'simple'
            ? 'Done or not done. One tap checks it off, like meditating or making your bed.'
            : 'Log a number each day, like pages read, glasses of water or minutes on your phone. Set a target to reach or a limit to stay under.'}
        </T>

        {kind === 'goal' ? (
          <Card style={styles.goalCard}>
            <View>
              <Label>Daily goal</Label>
              <Segmented
                options={[
                  { label: 'Reach a target', value: 'atLeast' },
                  { label: 'Stay under a limit', value: 'atMost' },
                ]}
                value={goalDir}
                onChange={(d: 'atLeast' | 'atMost') => setGoalDir(d)}
              />
              <T variant="footnote" muted style={styles.help}>
                {goalDir === 'atLeast'
                  ? 'Done once you reach it, like reading at least 20 pages.'
                  : 'Done when your total stays at or under it, like less than 2 hours of screen time. Logging 0 counts.'}
              </T>
            </View>
            {goalDir === 'atLeast' ? (
              <View>
                <Label>Target is for each</Label>
                <Segmented
                  options={[
                    { label: 'Day', value: 'day' },
                    { label: 'Week', value: 'week' },
                    { label: 'Month', value: 'month' },
                  ]}
                  value={per}
                  onChange={(p: Per) => setPer(p)}
                />
                <T variant="footnote" muted style={styles.help}>
                  {per === 'day'
                    ? 'Reach the target in a single day.'
                    : `Log any amount on any day. Done once the ${per}'s total reaches the target, like ${per === 'week' ? 'cycling 60 km a week' : 'running 100 km a month'}.`}
                </T>
              </View>
            ) : null}
            <View>
              <Label>Measured in</Label>
              <View style={styles.wrap}>
                {METRICS.map((x) => (
                  <Chip key={x.key} label={x.label} selected={metric === x.key} onPress={() => setMetric(x.key)} color={color} />
                ))}
              </View>
              {metric === 'custom' ? (
                <>
                  <TextInput
                    ref={unitRef}
                    style={[input, { backgroundColor: c.cardAlt, marginTop: S.md }, errors.unit && { borderWidth: 1.5, borderColor: c.danger }]}
                    placeholder="Unit, e.g. push-ups"
                    placeholderTextColor={c.faint}
                    value={customUnit}
                    onChangeText={(t) => {
                      setCustomUnit(t);
                      clearError('unit');
                    }}
                    maxLength={20}
                    accessibilityLabel="Custom unit"
                  />
                  <FieldError message={errors.unit} />
                </>
              ) : null}
            </View>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Label>{targetLabel}</Label>
                <View style={[styles.unitInput, { backgroundColor: c.cardAlt }, errors.target && { borderWidth: 1.5, borderColor: c.danger }]}>
                  <TextInput
                    ref={targetRef}
                    style={[styles.bareInput, { color: c.text, ...font.semibold }]}
                    keyboardType="decimal-pad"
                    placeholder="20"
                    placeholderTextColor={c.faint}
                    value={target}
                    onChangeText={(t) => {
                      setTarget(t);
                      clearError('target');
                    }}
                    accessibilityLabel={targetLabel}
                  />
                  <T variant="callout" muted>
                    {unit}
                  </T>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Label>Each tap adds</Label>
                <View style={[styles.unitInput, { backgroundColor: c.cardAlt }]}>
                  <TextInput
                    style={[styles.bareInput, { color: c.text, ...font.semibold }]}
                    keyboardType="decimal-pad"
                    placeholder={formatAmount(m.step)}
                    placeholderTextColor={c.faint}
                    value={step}
                    onChangeText={setStep}
                    accessibilityLabel="Amount added per tap"
                  />
                  <T variant="callout" muted>
                    {unit}
                  </T>
                </View>
              </View>
            </View>
            <FieldError message={errors.target} />
            <T variant="footnote" muted>
              On the Today screen, tap + to add this amount, or long-press + to type an exact number.
            </T>
          </Card>
        ) : null}

        {total ? null : (
          <>
            <SectionTitle>How often</SectionTitle>
            <Segmented
              options={[
                { label: 'Every day', value: 'every' },
                { label: 'Specific days', value: 'days' },
                { label: 'Times a week', value: 'weekly' },
              ]}
              value={mode}
              onChange={chooseMode}
            />
            {mode === 'days' && schedule.kind === 'days' ? (
              <Card style={styles.goalCard}>
                <View style={styles.days}>
                  {dayOrder.map((d) => {
                    const on = schedule.days.includes(d);
                    return (
                      <Pressable
                        key={d}
                        onPress={() => toggleDay(d)}
                        accessibilityRole="checkbox"
                        accessibilityLabel={WEEKDAYS[d]}
                        accessibilityState={{ checked: on }}
                        style={[styles.dayBtn, { backgroundColor: on ? c.accent : c.cardAlt }]}
                      >
                        <T variant="footnote" weight="semibold" color={on ? c.onAccent : c.muted}>
                          {WEEKDAYS[d].slice(0, 2)}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.wrap}>
                  <Chip label="Weekdays" selected={false} onPress={() => setSchedule({ kind: 'days', days: [1, 2, 3, 4, 5] })} />
                  <Chip label="Weekends" selected={false} onPress={() => setSchedule({ kind: 'days', days: [0, 6] })} />
                </View>
              </Card>
            ) : null}
            {mode === 'weekly' && schedule.kind === 'weekly' ? (
              <Card style={[styles.stepper, { marginTop: S.md }]}>
                <IconButton
                  name="remove"
                  filled
                  label="Fewer days"
                  onPress={() => setSchedule({ kind: 'weekly', times: Math.max(1, schedule.times - 1) })}
                />
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <T variant="title" num>
                    {schedule.times}
                  </T>
                  <T variant="footnote" muted>
                    {schedule.times === 1 ? 'time a week' : 'times a week'}, on any days
                  </T>
                </View>
                <IconButton
                  name="add"
                  filled
                  label="More days"
                  onPress={() => setSchedule({ kind: 'weekly', times: Math.min(6, schedule.times + 1) })}
                />
              </Card>
            ) : null}
            <T variant="footnote" muted style={styles.help}>
              {schedule.kind === 'weekly'
                ? `Check in on any ${schedule.times === 1 ? 'day' : `${schedule.times} days`} of the week. Your streak counts the weeks you reach it.`
                : schedule.days.length === 7
                  ? 'Check in every day to grow your streak. Sick or away? Skip the day from the habit page.'
                  : `${describeSchedule(schedule, weekStart)}. Days you didn't pick never break your streak.`}
            </T>
          </>
        )}

        <SectionTitle>Reminders</SectionTitle>
        <Card style={{ gap: S.md }}>
          {reminders.length === 0 ? (
            <T variant="callout" muted>
              No reminders yet. Add a time and Onit will notify you.
            </T>
          ) : null}
          {reminders.map((r) => (
            <View key={r} style={styles.reminder}>
              <Ionicons name="alarm" size={20} color={c.muted} />
              <T variant="headline" num style={{ flex: 1 }}>
                {r}
              </T>
              <IconButton name="close-circle" color={c.faint} label={`Remove reminder ${r}`} onPress={() => setReminders((list) => list.filter((x) => x !== r))} />
            </View>
          ))}
          <Button title="Add reminder" icon="add" variant="secondary" onPress={() => setPicking(true)} />
          {reminders.length > 0 && !total && schedule.kind === 'days' && schedule.days.length < 7 ? (
            <T variant="footnote" muted>
              Reminders only go off on the days you picked.
            </T>
          ) : null}
        </Card>

        {existing ? (
          <View style={{ gap: S.md, marginTop: S.xxl }}>
            <Button title={existing.archived ? 'Restore habit' : 'Archive habit'} icon="archive" variant="secondary" onPress={archive} />
            <Button title="Delete habit" icon="trash" variant="danger" onPress={remove} />
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <View style={[styles.saveBar, { backgroundColor: c.bg, paddingBottom: insets.bottom + S.md, borderTopColor: c.border }]}>
          <Button title={existing ? 'Save' : 'Create habit'} onPress={save} />
        </View>
      </KeyboardStickyView>

      {picking && Platform.OS === 'android' ? (
        <DateTimePicker mode="time" value={pickerTime} onValueChange={(_e, d) => addReminder(d)} onDismiss={() => setPicking(false)} />
      ) : null}
      {Platform.OS === 'ios' ? (
        <Modal visible={picking} transparent animationType="fade" onRequestClose={() => setPicking(false)}>
          <View style={styles.iosBackdrop}>
            <Card style={{ width: '86%' }}>
              <DateTimePicker mode="time" display="spinner" value={pickerTime} onValueChange={(_e, d) => setPickerTime(d)} />
              <Button title="Add reminder" onPress={() => addReminder(pickerTime)} />
              <Button title="Cancel" variant="secondary" onPress={() => setPicking(false)} style={{ marginTop: S.sm }} />
            </Card>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: S.md, marginBottom: S.lg },
  label: { marginBottom: 6, marginLeft: 2 },
  input: { minHeight: 52, borderRadius: R.input, borderCurve: 'continuous', paddingHorizontal: 14, fontSize: 16 },
  description: { minHeight: 72, paddingTop: 14, textAlignVertical: 'top' },
  help: { marginTop: S.sm, marginLeft: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  row: { flexDirection: 'row', gap: S.md },
  goalCard: { marginTop: S.md, gap: S.lg },
  unitInput: { flexDirection: 'row', alignItems: 'center', borderRadius: R.input, paddingHorizontal: 14, height: 52, gap: 6 },
  bareInput: { flex: 1, fontSize: 18, paddingVertical: 0 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  dayBtn: { width: 40, height: 40, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  iosBackdrop: { flex: 1, backgroundColor: 'rgba(10, 12, 30, 0.55)', alignItems: 'center', justifyContent: 'center' },
  // Six columns: the 36 icons fill six full rows.
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: S.sm, marginBottom: S.lg },
  iconSlot: { width: '16.666%', alignItems: 'center' },
  iconCell: { width: 44, height: 44, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  // One row: every colour shares the width equally.
  colors: { flexDirection: 'row' },
  swatchSlot: { flex: 1, alignItems: 'center' },
  swatchRing: { padding: 2, borderRadius: R.pill, borderWidth: 2 },
  swatch: { width: 30, height: 30, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  fieldError: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: S.sm },
  saveBar: { paddingHorizontal: S.lg, paddingTop: S.md, borderTopWidth: StyleSheet.hairlineWidth },
});
