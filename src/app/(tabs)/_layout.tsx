import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, useTheme } from '@/lib/theme';

export default function TabsLayout() {
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // A short sideways shift tells you which way you moved; none with reduced motion.
        animation: reduceMotion ? 'none' : 'shift',
        // Screens start below the status bar, so scrolled content never shows behind it.
        sceneStyle: { backgroundColor: c.bg, paddingTop: insets.top },
        // Sunflower is unreadable as text on white, so light mode uses ink.
        tabBarActiveTintColor: scheme === 'dark' ? c.accent : c.text,
        tabBarInactiveTintColor: c.faint,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border },
        tabBarLabelStyle: { ...font.medium, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'today' : 'today-outline'} size={22} color={color} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'stats-chart' : 'stats-chart-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'settings' : 'settings-outline'} size={22} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
