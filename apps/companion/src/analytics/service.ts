/**
 * Anonymous usage statistics: which features are used and whether readers come back. Only the events
 * listed in @noor/validation are sent, with short codes as properties; never ayahs, reflections, places,
 * the account or anything typed. See docs/ANALYTICS.md.
 */
import { localDay } from '@noor/quran-content';
import type { AnalyticsEventName } from '@noor/validation';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import { AppState, Platform } from 'react-native';
import { API_URL } from '../config';
import { SESSION_GAP_MS, afterSend, enqueue, fresh, nextBatch, shouldFlush, withoutIds } from './queue';
import { useAnalytics } from './state';

type Props = Record<string, string | number | boolean>;

let languageOf: () => string = () => 'en';

export function track(name: AnalyticsEventName, props?: Props): void {
  const state = useAnalytics.getState();
  if (!state.enabled) return;
  const now = Date.now();
  const event = { id: randomUUID(), name, day: localDay(new Date(now)), occurredAt: now, ...(props ? { props } : {}) };
  useAnalytics.setState({ queue: enqueue(state.queue, event) });
  if (shouldFlush(useAnalytics.getState().queue, now)) void flush();
}

let flushing = false;

/** Sends what is waiting, one batch at a time. Failures keep the events for the next try. */
export async function flush(): Promise<void> {
  if (flushing || !API_URL) return;
  flushing = true;
  try {
    for (;;) {
      const { enabled, installId } = useAnalytics.getState();
      if (!enabled) return;
      const queue = fresh(useAnalytics.getState().queue, Date.now());
      useAnalytics.setState({ queue });
      const batch = nextBatch(queue);
      if (!batch.length) return;
      let status: number | null = null;
      try {
        const response = await fetch(`${API_URL}/api/v1/events`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            installId,
            platform: Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web',
            appVersion: Constants.expoConfig?.version ?? '0.0.0',
            language: languageOf(),
            events: batch,
          }),
        });
        status = response.status;
      } catch {
        status = null;
      }
      if (afterSend(status) === 'keep') return;
      useAnalytics.setState((s) => ({ queue: withoutIds(s.queue, batch.map((e) => e.id)) }));
    }
  } finally {
    flushing = false;
  }
}

/** Turning statistics off also deletes anything not yet sent. */
export function setAnalyticsEnabled(enabled: boolean): void {
  useAnalytics.setState(enabled ? { enabled } : { enabled, queue: [] });
}

/** Counts sessions and sends the queue when the app goes to the background. Call once, after hydration. */
export function watchAnalytics(language: () => string): () => void {
  languageOf = language;
  track('app_opened');
  const timer = setInterval(() => {
    if (shouldFlush(useAnalytics.getState().queue, Date.now())) void flush();
  }, 30_000);
  const subscription = AppState.addEventListener('change', (next) => {
    if (next === 'active') {
      const away = useAnalytics.getState().backgroundAt;
      if (away !== null && Date.now() - away >= SESSION_GAP_MS) track('app_opened');
      useAnalytics.setState({ backgroundAt: null });
    } else if (next === 'background') {
      useAnalytics.setState({ backgroundAt: Date.now() });
      void flush();
    }
  });
  return () => {
    clearInterval(timer);
    subscription.remove();
  };
}
