import { useStore } from '../store';
import { eventsFromChange } from './diff';
import { track, watchAnalytics } from './service';

/** Starts analytics: sessions, sending, and events read from changes to the saved data. Call after hydration. */
export function startAnalytics(): () => void {
  const stop = watchAnalytics(() => useStore.getState().language);
  const unsubscribe = useStore.subscribe((next, prev) => {
    for (const [name, props] of eventsFromChange(prev, next)) track(name, props);
  });
  return () => {
    stop();
    unsubscribe();
  };
}
