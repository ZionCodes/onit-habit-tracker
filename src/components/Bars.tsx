import { View } from 'react-native';

import { T } from './ui';
import { useTheme } from '@/lib/theme';

/**
 * Small single-series column chart. Only the highest bar carries a value label;
 * the rest are read against it.
 */
export function Bars({
  data,
  color,
  height = 96,
  format = (v: number) => String(v),
  max: maxProp,
}: {
  data: { label: string; value: number; highlight?: boolean }[];
  color: string;
  height?: number;
  format?: (v: number) => string;
  max?: number;
}) {
  const { c } = useTheme();
  const max = maxProp ?? Math.max(1, ...data.map((d) => d.value));
  const top = Math.max(...data.map((d) => d.value));
  const topIndex = top > 0 ? data.findIndex((d) => d.value === top) : -1;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={`${d.label}: ${format(d.value)}`}>
          <T variant="micro" weight="semibold" style={{ marginBottom: 4, opacity: i === topIndex ? 1 : 0 }}>
            {format(d.value)}
          </T>
          <View style={{ height, width: '100%', maxWidth: 28, justifyContent: 'flex-end' }}>
            <View
              style={{
                height: Math.max(d.value > 0 ? 4 : 2, (d.value / max) * height),
                backgroundColor: d.value > 0 ? color : c.empty,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
              }}
            />
          </View>
          <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: c.border }} />
          <T variant="micro" muted={!d.highlight} weight={d.highlight ? 'semibold' : 'medium'} style={{ marginTop: 6 }}>
            {d.label}
          </T>
        </View>
      ))}
    </View>
  );
}
