import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { z } from 'zod';
import { authed } from '../account';
import { API_URL } from '../config';
import { Button, T } from '../ui';
import { Toggle, SectionCard, Note } from '../kit';
import { useStore } from '../store';

const response = z.object({
  admin: z.boolean(),
  reviewer: z.boolean(),
  features: z.object({ stage: z.boolean(), voice: z.boolean() }),
  queue: z.array(
    z.object({
      item_id: z.string(),
      source: z.string(),
      version: z.number(),
      category: z.string(),
      content: z.string(),
      own: z.number().nullable(),
    }),
  ),
});
export function Management() {
  const account = useStore((s) => s.account);
  const [state, update] = useState<z.output<typeof response> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, show] = useState('');
  useEffect(() => {
    update(null);
    if (!account || !API_URL) return;
    let active = true;
    void authed('GET', '/companion/manage')
      .then(async (r) => {
        if (r.ok) {
          const data = response.parse(await r.json());
          if (active) update(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [account]);
  if (!state) return null;
  const { features, admin, reviewer, queue } = state;
  async function save(path: string, method: string, body: unknown, success: () => void) {
    setBusy(true);
    try {
      const r = await authed(method, '/companion/manage/' + path, body);
      if (!r.ok) throw new Error();
      success();
      show(
        path === 'features'
          ? 'Saved. Settings apply on the next connected launch.'
          : 'Review recorded. Publication is separate.',
      );
    } catch {
      show('Could not save. Check permissions, configuration and the current revision.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard title="Lulu · Administration">
      {admin ? (
        <>
          {(['stage', 'voice'] as const).map((key) => (
            <Toggle
              key={key}
              disabled={busy}
              value={features[key]}
              label={{ stage: '3D scene', voice: 'Voice controls' }[key]}
              onChange={(v) => update({ ...state, features: { ...features, [key]: v } })}
            />
          ))}
          {!busy ? (
            <Button
              label="Apply to all users"
              onPress={() =>
                Alert.alert('Change companion features?', 'These switches affect every connected user.', [
                  { text: 'Cancel' },
                  { text: 'Apply', onPress: () => save('features', 'PUT', features, () => {}) },
                ])
              }
            />
          ) : null}
        </>
      ) : null}
      {notice ? <Note>{notice}</Note> : null}
      <T variant="label">Pending review · {queue.length}</T>
      {queue.map((row) => (
        <View key={row.item_id + ':' + row.version} style={{ gap: 8 }}>
          <T variant="label">
            {row.item_id} · {row.category} · v{row.version}
          </T>
          <T>{row.source}</T>
          <T selectable>{row.content}</T>
          {reviewer && row.own === 0 && !busy
            ? (['reviewed', 'withdrawn'] as const).map((status) => (
                <Button
                  key={status}
                  quiet
                  label={status === 'reviewed' ? 'Approve revision' : 'Withdraw revision'}
                  onPress={() =>
                    Alert.alert(row.item_id, 'Record as ' + status + '?', [
                      { text: 'Cancel' },
                      {
                        text: 'Confirm',
                        onPress: () =>
                          save('review', 'POST', { id: row.item_id, version: row.version, status }, () =>
                            update({ ...state, queue: queue.filter((r) => r !== row) }),
                          ),
                      },
                    ])
                  }
                />
              ))
            : null}
        </View>
      ))}
    </SectionCard>
  );
}
