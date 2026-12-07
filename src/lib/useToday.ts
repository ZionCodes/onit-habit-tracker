import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { today } from './date';

/** Current local date that rolls over at midnight and when the app is reopened. */
export function useToday() {
  const [date, setDate] = useState(today);

  useEffect(() => {
    const refresh = () => setDate(today());
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const timer = setTimeout(refresh, msToMidnight + 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [date]);

  return date;
}
