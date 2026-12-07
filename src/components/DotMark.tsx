import { View } from 'react-native';

import { useTheme, withAlpha } from '@/lib/theme';

// The app icon's mark: a 5x5 dot grid whose lit dots trace a check.
const LIT = new Set(['3,0', '4,1', '3,2', '2,3', '1,4']);

export function DotMark({ size = 100 }: { size?: number }) {
  const { c } = useTheme();
  const slot = size / 5;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 25 }, (_, i) => {
        const lit = LIT.has(`${Math.floor(i / 5)},${i % 5}`);
        const d = slot * (lit ? 0.6 : 0.36);
        return (
          <View key={i} style={{ width: slot, height: slot, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: lit ? c.accent : withAlpha(c.muted, 0.3) }} />
          </View>
        );
      })}
    </View>
  );
}
