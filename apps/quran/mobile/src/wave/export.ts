/** A readable copy of what Wave keeps. It leaves the device only through the share sheet, where the person sends it. */
import type { SessionRecord, PersonalReflection, RenderingPreferences, WaveNotificationPreferences, WavePrivacyPreferences } from './types';
import type { CircleDraft } from './store';

interface Kept {
  rendering: RenderingPreferences;
  privacy: WavePrivacyPreferences;
  notifications: WaveNotificationPreferences;
  history: readonly SessionRecord[];
  journal: readonly PersonalReflection[];
  circles: readonly CircleDraft[];
}

export function exportText(s: Kept, now: Date): string {
  const iso = (ms: number) => new Date(ms).toISOString();
  return JSON.stringify(
    {
      app: 'NOOR Wave',
      version: 1,
      exportedAt: now.toISOString(),
      sessions: s.history.map((r) => ({ wave: r.waveId, startedAt: iso(r.startedAt), openMinutes: Math.round(r.openMs / 6000) / 10 })),
      journal: s.journal.map((e) => ({ kind: e.kind, text: e.text, writtenAt: iso(e.createdAt), changedAt: iso(e.updatedAt) })),
      circles: s.circles.map((c) => ({ name: c.name, type: c.type, intention: c.intention, createdAt: iso(c.createdAt), preferences: c.preferences })),
      settings: { globe: s.rendering, privacy: s.privacy, notifications: s.notifications },
    },
    null,
    2,
  );
}
