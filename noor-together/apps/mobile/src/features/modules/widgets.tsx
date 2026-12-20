/**
 * Widget Gallery, Studio, Privacy Center and installation guide (Phase 9).
 *
 * Designs saved here become choices in the native widget's own configuration (iOS "Edit Widget",
 * Android long-press "Reconfigure"). The app cannot place a widget on the home screen itself;
 * the person adds it from the system widget picker, as the setup guide explains.
 */
import { t } from '@noor-together/localization';
import { space } from '@noor-together/design-tokens';
import { Button, ErrorState, ListGroup, ListRow, Loading, Pill, Row, Stack, Surface, Text, TextField, Toggle, useTheme } from '@noor-together/ui';
import {
  PRIVACY_KEYS, resolveTheme, type WidgetConfigurationDto, type WidgetDefinition, type WidgetKind, type WidgetPlatform, type WidgetPrivacy,
  type WidgetPrivacyKey, type WidgetSize, type WidgetTheme,
} from '@noor-together/widgets';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { api, errorText, queryClient } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { syncWidgets, widgetsSupported } from '../../lib/widgets';

type CatalogTheme = WidgetTheme & { key: string; name: string; premium: boolean; locked: boolean };
interface Catalog { definitions: (WidgetDefinition & { enabled: boolean })[]; themes: CatalogTheme[] }

const platform: WidgetPlatform = Platform.OS === 'android' ? 'android' : 'ios';
const useCatalog = () => useQuery({ queryKey: ['widgets', 'catalog'], queryFn: () => api.request<Catalog>('GET', '/widgets/catalog') });
const useConfigs = () => useQuery({ queryKey: ['widgets', 'configs'], queryFn: () => api.request<{ items: WidgetConfigurationDto[] }>('GET', '/widgets/configurations') });
const usePrivacy = () => useQuery({ queryKey: ['widgets', 'privacy'], queryFn: () => api.request<{ privacy: WidgetPrivacy }>('GET', '/widgets/privacy') });

/** After any change the device store is refreshed so placed widgets pick it up on their next redraw. */
function useResync() {
  const me = useMe().data;
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['widgets'] });
    void syncWidgets(me?.user.id ?? null, me?.couple?.id ?? null);
  };
}

const sizeLabel = (s: WidgetSize) => t(`widgets.sizes.${s}`);

function Swatch({ theme, selected, onPress }: { theme: CatalogTheme; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected, disabled: theme.locked }}
      accessibilityLabel={theme.locked ? `${theme.name}, ${t('widgets.premium')}` : theme.name}
      style={{ width: 76, gap: 4, alignItems: 'center', opacity: theme.locked ? 0.55 : 1 }}>
      <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: theme.background, borderWidth: selected ? 3 : 1, borderColor: selected ? colors.accent : colors.border, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: theme.primary }} />
      </View>
      <Text variant="small" center numberOfLines={2}>{theme.name}</Text>
    </Pressable>
  );
}

/** In-app preview of a design. It is a sketch of colours and layout, not a render of the native widget. */
function DesignPreview({ theme, title, kind }: { theme: WidgetTheme; title: string; kind: WidgetKind }) {
  return (
    <View accessibilityLabel={t('widgets.previewLabel')} style={{ alignSelf: 'center', width: 170, height: 170, borderRadius: 26, padding: 14, backgroundColor: theme.background, justifyContent: 'space-between' }}>
      <Text weight="bold" color={theme.text} numberOfLines={1}>{title}</Text>
      <View style={{ height: 60, borderRadius: 14, backgroundColor: theme.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Text color={theme.primary} weight="bold">{t(`widgets.kinds.${kind}.name`)}</Text>
      </View>
      <Text variant="small" color={theme.muted}>{t('widgets.previewNote')}</Text>
    </View>
  );
}

function Gallery() {
  const catalog = useCatalog();
  const configs = useConfigs();
  if (catalog.isLoading) return <Loading />;
  if (!catalog.data) return <ErrorState message={errorText(catalog.error)} onRetry={() => void catalog.refetch()} />;
  const native = catalog.data.definitions.filter((d) => d.status === 'native' && d.enabled && d.platforms.includes(platform));
  const later = catalog.data.definitions.filter((d) => !native.includes(d));
  const saved = configs.data?.items.filter((c) => c.platform === platform) ?? [];
  return (
    <Stack>
      {!widgetsSupported() ? <Surface tone="surfaceMuted"><Text variant="small">{t('widgets.unsupportedBuild')}</Text></Surface> : null}
      <ListGroup title={t('widgets.available')}>
        {native.map((d) => <ListRow key={d.kind} icon={d.sensitive ? 'lock-closed-outline' : 'apps-outline'} title={t(`widgets.kinds.${d.kind}.name`)} subtitle={t(`widgets.kinds.${d.kind}.description`)} onPress={() => router.push(`/widgets/detail?id=${d.kind}`)} />)}
      </ListGroup>
      {saved.length ? (
        <ListGroup title={t('widgets.yourDesigns')} footer={t('widgets.yourDesignsFooter')}>
          {saved.map((c) => <ListRow key={c.id} icon="color-palette-outline" title={c.name} subtitle={`${t(`widgets.kinds.${c.kind}.name`)} · ${sizeLabel(c.size)}`} onPress={() => router.push(`/widgets/customize?cfg=${c.id}`)} />)}
        </ListGroup>
      ) : null}
      <ListGroup title={t('widgets.settings')}>
        <ListRow icon="shield-checkmark-outline" title={t('screens.widgets.privacy.title')} subtitle={t('widgets.privacyHint')} onPress={() => router.push('/widgets/privacy')} />
        <ListRow icon="help-circle-outline" title={t('screens.widgets.setup.title')} subtitle={t('widgets.setupHint')} onPress={() => router.push('/widgets/setup')} />
      </ListGroup>
      <ListGroup title={t('widgets.later')} footer={t('widgets.laterFooter')}>
        {later.map((d) => <ListRow key={d.kind} icon="time-outline" title={d.name} trailing={<Pill label={t('widgets.planned')} tone="surfaceMuted" />} />)}
      </ListGroup>
    </Stack>
  );
}

/** Studio: create a design (detail?id=kind) or edit one (customize?cfg=id). */
function Studio() {
  const { id, cfg } = useLocalSearchParams<{ id?: string; cfg?: string }>();
  const catalog = useCatalog();
  const configs = useConfigs();
  const me = useMe().data;
  const resync = useResync();
  const existing = configs.data?.items.find((c) => c.id === cfg);
  const def = catalog.data?.definitions.find((d) => d.kind === (existing?.kind ?? id));
  const [name, setName] = useState('');
  const [size, setSize] = useState<WidgetSize | null>(null);
  const [themeKey, setThemeKey] = useState('azure-blue');
  const [appearance, setAppearance] = useState<'system' | 'light' | 'dark'>('system');
  const [personal, setPersonal] = useState(false);

  useEffect(() => {
    if (existing) {
      setName(existing.name); setSize(existing.size); setThemeKey(existing.themeKey); setAppearance(existing.appearance);
      setPersonal(Boolean(existing.options.includePersonalTasks));
    } else if (def) {
      setName(t(`widgets.kinds.${def.kind}.name`)); setSize(def.sizes[platform][0] ?? null);
      if (def.category === 'deen' || def.category === 'ramadan') setThemeKey('emerald-deen');
    }
  }, [existing?.id, def?.kind]);

  const save = useAction(async () => {
    if (!def || !size) return;
    const options = def.kind === 'our-tasks' ? { includePersonalTasks: personal } : {};
    if (existing) {
      await api.request('PATCH', `/widgets/configurations/${existing.id}`, { name, size, themeKey, appearance, options: { ...existing.options, ...options }, baseVersion: existing.version });
    } else {
      await api.request('POST', '/widgets/configurations', { kind: def.kind, name, size, platform, themeKey, appearance, options });
    }
  }, { onDone: () => { resync(); router.replace('/widgets/setup'); } });
  const remove = useAction(() => api.request('DELETE', `/widgets/configurations/${existing!.id}`), { onDone: () => { resync(); router.back(); } });

  if (catalog.isLoading || (cfg && configs.isLoading)) return <Loading />;
  if (!catalog.data || !def) return <ErrorState message={errorText(catalog.error)} onRetry={() => void catalog.refetch()} />;
  const theme = catalog.data.themes.find((x) => x.key === themeKey) ?? catalog.data.themes[0]!;
  const allowedThemes = catalog.data.themes.filter((x) => def.themes === 'all' || def.themes.includes(x.key));
  const premiumBlocked = Boolean(def.premiumDesigns) && theme.locked;

  return (
    <Stack>
      <DesignPreview theme={resolveTheme(theme.key)} title={name || t(`widgets.kinds.${def.kind}.name`)} kind={def.kind} />
      <Text muted>{t(`widgets.kinds.${def.kind}.description`)}</Text>
      {def.needsPartner && !me?.couple ? <Surface tone="surfaceMuted"><Text variant="small">{t('widgets.needsPartner')}</Text></Surface> : null}
      <TextField label={t('widgets.designName')} value={name} onChangeText={setName} maxLength={40} />
      <Text variant="cardTitle">{t('widgets.size')}</Text>
      <Row wrap>
        {def.sizes[platform].map((s) => <Button key={s} size="sm" variant={s === size ? 'primary' : 'secondary'} label={sizeLabel(s)} onPress={() => setSize(s)} />)}
      </Row>
      <Text variant="cardTitle">{t('widgets.colours')}</Text>
      <Row wrap gap={space.xs} accessibilityRole="radiogroup">
        {allowedThemes.map((x) => <Swatch key={x.key} theme={x} selected={x.key === themeKey} onPress={() => setThemeKey(x.key)} />)}
      </Row>
      {premiumBlocked ? <Button variant="secondary" icon="lock-closed-outline" label={t('widgets.premium')} onPress={() => router.push('/store/premium')} /> : null}
      <Text variant="cardTitle">{t('widgets.appearance')}</Text>
      <Row>
        {(['system', 'light', 'dark'] as const).map((a) => <Button key={a} size="sm" variant={a === appearance ? 'primary' : 'secondary'} label={t(`widgets.appearances.${a}`)} onPress={() => setAppearance(a)} />)}
      </Row>
      {def.kind === 'our-tasks' ? <Toggle label={t('widgets.includePersonal')} hint={t('widgets.includePersonalHint')} value={personal} onChange={setPersonal} /> : null}
      {def.privacy.length ? <Surface tone="primarySoft"><Text variant="small">{t('widgets.privacyNotice')}</Text></Surface> : null}
      <Button label={t('common.save')} loading={save.isPending} disabled={!name.trim() || !size || premiumBlocked} onPress={() => save.mutate(undefined)} />
      {existing ? <Button variant="secondary" label={t('widgets.deleteDesign')} loading={remove.isPending} onPress={() => remove.mutate(undefined)} /> : null}
    </Stack>
  );
}

/** Privacy Center: personal choices, applied by the server before any snapshot leaves it. */
function Privacy() {
  const privacy = usePrivacy();
  const resync = useResync();
  const save = useAction((patch: Partial<Record<WidgetPrivacyKey, boolean>>) => api.request('PUT', '/widgets/privacy', patch), { onDone: resync });
  const [local, setLocal] = useState<WidgetPrivacy | null>(null);
  useEffect(() => { if (privacy.data) setLocal(privacy.data.privacy); }, [privacy.data]);
  if (privacy.isLoading || !local) return privacy.error ? <ErrorState message={errorText(privacy.error)} onRetry={() => void privacy.refetch()} /> : <Loading />;
  return (
    <Stack>
      <Surface tone="primarySoft"><Text variant="small">{t('widgets.privacyIntro')}</Text></Surface>
      {PRIVACY_KEYS.map((k) => (
        <Toggle key={k} label={t(`widgets.privacy.${k}.label`)} hint={t(`widgets.privacy.${k}.hint`)} value={local[k]}
          onChange={(v) => { setLocal({ ...local, [k]: v }); save.mutate({ [k]: v }); }} />
      ))}
      <Text variant="small" muted>{t('widgets.privacyFooter')}</Text>
    </Stack>
  );
}

function Setup() {
  const steps = platform === 'ios' ? 'ios' : 'android';
  return (
    <Stack>
      {!widgetsSupported() ? <Surface tone="surfaceMuted"><Text variant="small">{t('widgets.unsupportedBuild')}</Text></Surface> : null}
      <ListGroup title={t(`widgets.setup.${steps}.title`)}>
        {[1, 2, 3, 4].map((n) => <ListRow key={n} icon="ellipse-outline" title={t(`widgets.setup.${steps}.step${n}`)} />)}
      </ListGroup>
      <Surface tone="surfaceMuted"><Text variant="small">{t('widgets.setup.refresh')}</Text></Surface>
      <Button variant="secondary" label={t('screens.widgets.gallery.title')} onPress={() => router.replace('/widgets/gallery')} />
    </Stack>
  );
}

export const widgets = {
  gallery: Gallery,
  detail: Studio,
  customize: Studio,
  privacy: Privacy,
  setup: Setup,
};
