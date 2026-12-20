/** Seasonal virtual home: apply, customise and remove cosmetic Ramadan/Eid decorations. Never earned or unlocked. */
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, ErrorState, Loading, Row, Stack, Text, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenSection, useDeenColors } from './shared';
import { JourneyScene, SeasonalDecorLayer } from './v2-art';

export function RamadanHomeScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const me = useMe();
  const seasons = useQuery({ queryKey: ['deen', 'seasonal-home'], queryFn: api.deen.seasonalHome });
  const apply = useAction(async ({ themeKey, enabled }: { themeKey: string | null; enabled: boolean }) => api.deen.updateSeasonalHome({ themeKey, enabled }), {
    invalidate: [['deen', 'seasonal-home'], ['deen', 'dashboard']],
    onDone: () => toast({ message: 'Seasonal home updated for both of you.', tone: 'success' }),
  });
  const toggleItem = useAction(async ({ itemKey, enabled }: { itemKey: string; enabled: boolean }) => api.deen.updateSeasonalItem({ itemKey, enabled }), {
    invalidate: [['deen', 'seasonal-home']],
  });
  if (seasons.isLoading) return <Loading layout="cards" />;
  if (seasons.isError || !seasons.data) return <ErrorState message={errorText(seasons.error)} onRetry={() => void seasons.refetch()} />;
  const d = seasons.data;
  const paired = Boolean(me.data?.couple?.partner);
  const active = d.selected?.enabled ? d.themes.find((t) => t.key === d.selected?.themeKey) : null;
  const disabled = new Set(d.selected?.disabledItemKeys ?? []);
  const enabledItems = (active?.items ?? []).filter((i) => !disabled.has(i.key));
  if (!paired) {
    return (
      <Stack gap={space.md}>
        <DeenHero variant="ramadan" eyebrow="SEASONAL HOME" title="Ramadan home" body="Decorate your shared virtual home together for Ramadan and Eid." />
        <DeenNotice icon="people-outline">Seasonal decorations are shared with your spouse, so they become available when you are paired. Everything is optional and cosmetic.</DeenNotice>
      </Stack>
    );
  }
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="ramadan" eyebrow="SEASONAL HOME" title="Ramadan & Eid home" body="Apply, customise or remove warm seasonal decorations and lighting in your shared home." />
      <DeenNotice tone="gold">Decorations are cosmetic and available to every couple. They are never unlocked by prayers, fasting, Quran reading or Dhikr counts, and they carry no religious merit.</DeenNotice>

      <DeenSection title="Preview" subtitle={active ? `${active.name} is active${enabledItems.length < active.items.length ? ` · ${active.items.length - enabledItems.length} items hidden` : ''}.` : 'No seasonal theme is active. Your home uses your usual style.'}>
        <View style={[styles.stage, { borderColor: c.border }]}>
          <JourneyScene envKey={active?.season === 'eid' ? 'eid-courtyard' : active ? 'crescent-courtyard' : 'moonlit-arches'} height={260} rounded={radius.lg} />
          {active ? <SeasonalDecorLayer items={enabledItems.map((i) => ({ key: i.key, artKey: i.artKey, slot: i.slot }))} /> : null}
          {active ? <View style={styles.stageFooter}><Text variant="caption" color="#F8EDFA">{active.name} · {enabledItems.length} decorations visible in the shared home</Text></View> : null}
        </View>
        {active ? (
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="secondary" icon="open-outline" label="Open shared home" onPress={() => router.push('/home')} />
            <Button size="sm" variant="outline" icon="close-circle-outline" label="Remove decorations" loading={apply.isPending} onPress={() => apply.mutate({ themeKey: d.selected?.themeKey ?? null, enabled: false })} />
          </Row>
        ) : null}
      </DeenSection>

      <DeenSection title="Themes" subtitle="Choose a theme, then apply it to your shared home.">
        {d.themes.map((t) => {
          const isActive = d.selected?.enabled && d.selected.themeKey === t.key;
          return (
            <DeenCard key={t.key} style={isActive ? { borderColor: c.gold } : undefined}>
              <Stack gap={space.sm}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={t.season === 'ramadan' ? '#D6B477' : c.emerald}>{t.season.toUpperCase()}</Text>
                    <Text variant="cardTitle">{t.name}</Text>
                    <Text variant="small" muted>{t.description}</Text>
                  </Stack>
                  {isActive ? <Chip label="Active" selected onPress={() => undefined} /> : null}
                </Row>
                <Text variant="caption" muted>{t.items.length} optional decorations · {t.items.map((i) => i.name).join(', ')}</Text>
                <Button size="sm" variant={isActive ? 'secondary' : 'primary'} icon={isActive ? 'checkmark-circle' : 'sparkles-outline'} label={isActive ? 'Applied to your home' : 'Apply this theme'} loading={apply.isPending} onPress={() => apply.mutate({ themeKey: t.key, enabled: true })} />
              </Stack>
            </DeenCard>
          );
        })}
      </DeenSection>

      {active ? (
        <DeenSection title={`Customise ${active.name}`} subtitle="Turn individual decorations on or off. Changes are shared with your spouse.">
          {active.items.map((item) => (
            <DeenCard key={item.key}>
              <Stack gap={space.xs}>
                <Toggle label={item.name} hint={`${item.description} (${item.slot})`} value={!disabled.has(item.key)} disabled={toggleItem.isPending} onChange={(on) => toggleItem.mutate({ itemKey: item.key, enabled: on })} />
              </Stack>
            </DeenCard>
          ))}
          <DeenNotice>Customisations update the shared home for both of you and sync through your couple space. Remove the theme at any time to return to your standard home.</DeenNotice>
        </DeenSection>
      ) : null}
      <DeenNotice>{d.notice}</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden', height: 260 },
  stageFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: space.sm, backgroundColor: 'rgba(10,16,26,0.55)' },
});
