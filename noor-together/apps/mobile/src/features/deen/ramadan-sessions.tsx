/** Ramadan Together sessions: curated Together Time templates with optional steps and independent exit. */
import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorState, Icon, Loading, Row, Stack, Text, useToast } from '@noor-together/ui';
import { space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';

export function RamadanSessionsScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const me = useMe();
  const templates = useQuery({ queryKey: ['deen', 'session-templates'], queryFn: api.deen.sessionTemplates });
  const active = useQuery({ queryKey: ['together', 'active'], queryFn: api.together.active, enabled: Boolean(me.data?.couple?.partner) });
  const start = useAction(async (t: { key: string; title: string }) => api.together.start({ kind: t.key, title: t.title }), {
    invalidate: [['together', 'active']],
    onDone: () => { toast({ message: 'Session invitation sent to your spouse.', tone: 'success' }); router.push('/connect/together'); },
  });
  if (templates.isLoading) return <Loading layout="cards" />;
  if (templates.isError || !templates.data) return <ErrorState message={errorText(templates.error)} onRetry={() => void templates.refetch()} />;
  const paired = me.data?.couple?.status === 'paired';
  const current = active.data?.session;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="ramadan" eyebrow="TOGETHER TIME · RAMADAN" title="Shared sessions" body="Gentle, optional sessions to listen, read, learn, reflect and plan together — at your own pace." />
      {!paired ? <DeenNotice icon="people-outline">Pair with your spouse to start a shared session. You can preview every template below.</DeenNotice> : null}
      {current ? (
        <DeenCard onPress={() => router.push('/connect/together')} label="Return to your active Together Time session">
          <Row gap={space.sm}>
            <View style={[styles.iconBox, { backgroundColor: c.soft }]}><Icon name="people-outline" size={22} color={c.emerald} /></View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="label" color={c.emerald}>SESSION OPEN</Text>
              <Text variant="cardTitle">{current.title}</Text>
              <Text variant="small" muted>Tap to return, pause or leave independently.</Text>
            </Stack>
            <Icon name="chevron-forward" size={18} color={c.muted} />
          </Row>
        </DeenCard>
      ) : null}
      <DeenNotice>Either spouse can skip a step, pause or leave at any time. Sessions never require completion, never display religious performance scores, and never report missed activities.</DeenNotice>
      <DeenSection title="Curated session templates" subtitle="Choose one to send a Together Time invitation.">
        {templates.data.items.map((t) => (
          <DeenCard key={t.key}>
            <Stack gap={space.sm}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="label" color={c.gold}>{t.season.toUpperCase()} · {t.durationMinutes} MIN</Text>
                  <Text variant="cardTitle" color={c.text}>{t.title}</Text>
                </Stack>
                <DeenPill label={`${t.steps.length} optional steps`} tone="soft" />
              </Row>
              <Text variant="small" muted>{t.description}</Text>
              <Stack gap={4}>
                {t.steps.map((s, i) => (
                  <Row key={s.key} gap={space.xs} align="flex-start">
                    <View style={[styles.stepDot, { backgroundColor: c.soft }]}><Text variant="caption" weight="bold" color={c.emerald}>{i + 1}</Text></View>
                    <Stack gap={1} style={{ flex: 1 }}>
                      <Text variant="small" weight="semibold">{s.title}</Text>
                      <Text variant="caption" muted>{s.prompt}</Text>
                    </Stack>
                  </Row>
                ))}
              </Stack>
              <Row wrap gap={space.xs}>
                <Button size="sm" icon="people-outline" label={current ? 'Open current session' : 'Start this session'} loading={start.isPending} disabled={!paired || Boolean(current)} onPress={() => (current ? router.push('/connect/together') : start.mutate({ key: t.key, title: t.title }))} />
                {t.key === 'quran_listening' ? <Button size="sm" variant="secondary" icon="headset-outline" label="Shared listening" onPress={() => router.push('/deen/listen')} /> : null}
                {t.key === 'quran_reading' ? <Button size="sm" variant="secondary" icon="book-outline" label="Shared reading" onPress={() => router.push('/deen/shared-reading')} /> : null}
                {t.key === 'islamic_learning' ? <Button size="sm" variant="secondary" icon="school-outline" label="Learning library" onPress={() => router.push('/deen/learning')} /> : null}
                {t.key === 'shared_reflection' ? <Button size="sm" variant="secondary" icon="moon-outline" label="Today’s Journey" onPress={() => router.push('/deen/ramadan-journey')} /> : null}
                {t.key === 'dua_reading' ? <Button size="sm" variant="secondary" icon="heart-outline" label="Dua library" onPress={() => router.push('/deen/duas')} /> : null}
                {t.key === 'ramadan_planning' ? <Button size="sm" variant="secondary" icon="calendar-outline" label="Ramadan calendar" onPress={() => router.push('/deen/ramadan-calendar')} /> : null}
                {t.key === 'iftar_preparation' ? <Button size="sm" variant="secondary" icon="restaurant-outline" label="Ramadan Kitchen" onPress={() => router.push('/deen/kitchen')} /> : null}
                {t.key === 'eid_preparation' ? <Button size="sm" variant="secondary" icon="gift-outline" label="Eid Together" onPress={() => router.push('/deen/eid')} /> : null}
              </Row>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenNotice tone="gold">{templates.data.notice}</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
