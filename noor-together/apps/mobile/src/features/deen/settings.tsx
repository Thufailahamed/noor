/** Our Deen privacy & sharing, reminders, notifications, settings and offline manifest screens. */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Select, Stack, Text, TextField, TimeField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, useDeenColors } from './shared';

const DEEN_TOPICS: { key: string; label: string }[] = [
  { key: 'quran_reading', label: 'Quran reading' }, { key: 'quran_listening', label: 'Quran listening' }, { key: 'duas', label: 'Duas' }, { key: 'dhikr', label: 'Dhikr' },
  { key: 'learning', label: 'Islamic learning' }, { key: 'ramadan', label: 'Ramadan planning' }, { key: 'calendar', label: 'Islamic calendar' },
  { key: 'marriage', label: 'Marriage education' }, { key: 'hajj_umrah', label: 'Hajj & Umrah' }, { key: 'shared_activities', label: 'Shared activities' },
];

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SharingScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const sharing = useQuery({ queryKey: ['deen', 'sharing'], queryFn: api.deen.sharing });
  const [pending, setPending] = useState<string | null>(null);
  const update = useAction(async ({ scope, enabled }: { scope: string; enabled: boolean }) => api.deen.updateSharing(scope, enabled), {
    invalidate: [['deen', 'sharing'], ['deen', 'duas'], ['deen', 'quran', 'reflections'], ['deen', 'fasting']],
    onDone: () => { setPending(null); toast({ message: 'Sharing permissions updated. Revoked items are now private.', tone: 'success' }); },
  });
  if (sharing.isLoading) return <Loading layout="cards" />;
  if (sharing.isError || !sharing.data) return <ErrorState message={errorText(sharing.error)} onRetry={() => void sharing.refetch()} />;
  const d = sharing.data;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dashboard" eyebrow="EXPLICIT PERMISSIONS" title="Sharing & privacy" body="See exactly what is shared. Revoking a scope makes shared items private immediately." />
      <DeenNotice>{d.summary}</DeenNotice>
      {d.scopes.map((s) => (
        <DeenCard key={s.key}>
          <Stack gap={space.xs}>
            <Toggle label={s.title} value={s.enabled} onChange={(on) => { if (on) update.mutate({ scope: s.key, enabled: true }); else setPending(s.key); }} hint={s.description} />
            <Text variant="caption" muted>Shares only: {s.items.join(', ').replaceAll('_', ' ')}</Text>
          </Stack>
        </DeenCard>
      ))}
      <DeenSection title="Always private by default">
        <View style={[styles.listBox, { backgroundColor: c.soft, borderColor: c.border }]}>
          {d.privateByDefault.map((item) => (
            <Row key={item} gap={space.xs}><Icon name="lock-closed-outline" size={14} color={c.emerald} /><Text variant="small" color={c.text} style={{ flex: 1 }}>{item}</Text></Row>
          ))}
        </View>
        <DeenNotice>Turning a scope off also notifies your spouse only that sharing changed — never with any content. Prayer records always stay private.</DeenNotice>
      </DeenSection>
      <Dialog visible={Boolean(pending)} title="Revoke this sharing scope?" body="Every item you shared in this scope will become private immediately. Your spouse will no longer see it." confirmLabel="Revoke sharing" destructive loading={update.isPending} onConfirm={() => pending && update.mutate({ scope: pending, enabled: false })} onClose={() => setPending(null)} />
    </Stack>
  );
}

export function RemindersScreen() {
  const toast = useToast();
  const list = useQuery({ queryKey: ['deen', 'reminders'], queryFn: api.deen.reminders });
  const [category, setCategory] = useState<'prayer' | 'quran' | 'quran_goal' | 'morning_adhkar' | 'evening_adhkar' | 'dua' | 'ramadan' | 'suhoor' | 'iftar' | 'learning' | 'hijri' | 'charity' | 'pilgrimage'>('morning_adhkar');
  const [label, setLabel] = useState('');
  const [timeMinute, setTimeMinute] = useState<number | null>(8 * 60);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [timeZone, setTimeZone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [relativeKind, setRelativeKind] = useState<'none' | 'suhoor_end' | 'iftar'>('none');
  const [relativeOffset, setRelativeOffset] = useState('0');
  const isRelativeCategory = category === 'suhoor' || category === 'iftar';
  const create = useAction(async () => api.deen.createReminder({ category, label: label.trim(), timeMinute: timeMinute ?? 480, days, timeZone: timeZone.trim(), enabled: true, relativeKind: isRelativeCategory && relativeKind !== 'none' ? relativeKind : null, relativeOffsetMinutes: Math.max(-180, Math.min(180, Math.round(Number(relativeOffset) || 0))) }), { invalidate: [['deen', 'reminders']], onDone: () => { setLabel(''); toast({ message: 'Reminder created.', tone: 'success' }); } });
  const update = useAction(async ({ id, enabled }: { id: string; enabled: boolean }) => api.deen.updateReminder(id, { enabled }), { invalidate: [['deen', 'reminders']] });
  const remove = useAction(async (id: string) => api.deen.deleteReminder(id), { invalidate: [['deen', 'reminders']] });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="calendar" eyebrow="OPTIONAL & GENTLE" title="Reminders" body="Choose a few quiet reminders. Pause, edit or delete them at any time." />
      <DeenNotice>Reminders are optional and use neutral language. They never suggest divine displeasure, reveal worship records on lock screens or compare spouses.</DeenNotice>
      <DeenSection title="New reminder">
        <Select label="Category" value={category} onChange={setCategory} options={[
          { value: 'morning_adhkar', label: 'Morning adhkar' }, { value: 'evening_adhkar', label: 'Evening adhkar' }, { value: 'quran', label: 'Quran reading' },
          { value: 'quran_goal', label: 'Shared Quran goal' }, { value: 'dua', label: 'Dua / journal' }, { value: 'prayer', label: 'Prayer' }, { value: 'ramadan', label: 'Ramadan' },
          { value: 'suhoor', label: 'Suhoor' }, { value: 'iftar', label: 'Iftar' }, { value: 'learning', label: 'Learning' }, { value: 'hijri', label: 'Islamic calendar' },
          { value: 'charity', label: 'Charity plan' }, { value: 'pilgrimage', label: 'Hajj / Umrah prep' },
        ]} />
        <TextField label="Label" value={label} onChangeText={setLabel} placeholder="Morning adhkar" maxLength={120} />
        <TimeField label="Time" value={timeMinute} onChange={setTimeMinute} />
        <Text variant="small" weight="semibold">Days</Text>
        <Row wrap gap={space.xs}>
          {DAY_LABELS.map((d, i) => <Chip key={d} label={d} selected={days.includes(i)} onPress={() => setDays((v) => v.includes(i) ? v.filter((x) => x !== i) : [...v, i])} />)}
        </Row>
        <TextField label="Time zone (IANA)" value={timeZone} onChangeText={setTimeZone} placeholder="Europe/London" autoCapitalize="none" />
        {isRelativeCategory ? (
          <>
            <Select label="Timing" value={relativeKind} onChange={(v) => setRelativeKind(v as 'none' | 'suhoor_end' | 'iftar')} options={[{ value: 'none', label: 'Fixed local time above' }, { value: 'suhoor_end', label: 'Relative to calculated suhoor end (Fajr)' }, { value: 'iftar', label: 'Relative to calculated iftar (Maghrib)' }]} />
            {relativeKind !== 'none' ? <TextField label="Minutes offset (−180 to 180)" value={relativeOffset} onChangeText={setRelativeOffset} placeholder="-15" keyboardType="numbers-and-punctuation" hint="Uses your own saved location and prayer calculation. Hourly delivery may arrive within the hour." /> : null}
          </>
        ) : null}
        <DeenNotice>Reminders are optional, use gentle neutral wording and never mention prayer/fasting records. You can pause or delete any reminder.</DeenNotice>
        <Button label="Create reminder" icon="alarm-outline" loading={create.isPending} disabled={!label.trim() || !days.length || timeMinute === null} onPress={() => create.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Your reminders">
        {list.data.items.length === 0 ? <Text variant="small" muted>No reminders yet. That is completely fine.</Text> : list.data.items.map((r) => (
          <DeenCard key={r.id}>
            <Row gap={space.sm}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold">{r.label}</Text>
                <Text variant="caption" muted>{r.category.replaceAll('_', ' ')} · {String(Math.floor(r.timeMinute / 60)).padStart(2, '0')}:{String(r.timeMinute % 60).padStart(2, '0')} · {r.days.map((d) => DAY_LABELS[d]).join(', ')} · {r.timeZone}</Text>
              </Stack>
              <Toggle label={`Enable ${r.label}`} value={r.enabled} onChange={(on) => update.mutate({ id: r.id, enabled: on })} />
              <IconButton icon="trash-outline" size={36} label={`Delete ${r.label}`} onPress={() => remove.mutate(r.id)} />
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <Button variant="secondary" label="Notification preferences" icon="notifications-outline" onPress={() => router.push('/deen/notifications')} />
    </Stack>
  );
}

export function DeenNotificationsScreen() {
  const prefs = useQuery({ queryKey: ['deen', 'notifications'], queryFn: api.deen.notifications });
  const update = useAction(async ({ category, enabled }: { category: string; enabled: boolean }) => api.deen.updateNotifications({ [category]: enabled }), { invalidate: [['deen', 'notifications']], onDone: () => undefined });
  if (prefs.isLoading) return <Loading layout="cards" />;
  if (prefs.isError || !prefs.data) return <ErrorState message={errorText(prefs.error)} onRetry={() => void prefs.refetch()} />;
  const d = prefs.data;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="calendar" eyebrow="CONTENT-FREE BY DESIGN" title="Deen notifications" body="Choose which optional reminders reach you. Lock-screen previews stay generic." />
      <DeenNotice icon="lock-closed-outline">{d.notice}</DeenNotice>
      {d.categories.map((cat) => (
        <DeenCard key={cat.key}>
          <Toggle label={cat.title} hint={cat.description} value={cat.enabled} onChange={(on) => update.mutate({ category: cat.key, enabled: on })} />
        </DeenCard>
      ))}
      <DeenNotice>Quiet hours are shared with your general notification preferences ({d.quietHours.start !== null && d.quietHours.end !== null ? 'configured' : 'not configured'}). Reminders sent during quiet hours are skipped for push delivery.</DeenNotice>
      <Button variant="secondary" label="Manage reminders" icon="alarm-outline" onPress={() => router.push('/deen/reminders')} />
    </Stack>
  );
}

export function DeenSettingsScreen() {
  const toast = useToast();
  const prefs = useQuery({ queryKey: ['deen', 'preferences'], queryFn: api.deen.preferences });
  const [quranLayout, setQuranLayout] = useState<'ayah' | 'continuous' | 'mushaf'>('ayah');
  const [quranTheme, setQuranTheme] = useState<'paper' | 'night' | 'sage' | 'rose'>('paper');
  const [showTranslation, setShowTranslation] = useState(true);
  const [fontSize, setFontSize] = useState('26');
  const [tasbihStyle, setTasbihStyle] = useState<'wood' | 'emerald' | 'pearl' | 'midnight' | 'blossom' | 'minimal' | 'rose_quartz' | 'amber'>('wood');
  const [tasbihHaptics, setTasbihHaptics] = useState(true);
  const [tasbihSound, setTasbihSound] = useState(false);
  const [ramadanTheme, setRamadanTheme] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [hijriMethod, setHijriMethod] = useState<'arithmetic' | 'umm_al_qura'>('arithmetic');
  const [hijriOffset, setHijriOffset] = useState('0');
  const [ramadanCountdown, setRamadanCountdown] = useState(true);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);
  const [topics, setTopics] = useState<string[]>([]);
  const [immersionStatic, setImmersionStatic] = useState(false);
  const [inited, setInited] = useState(false);
  useEffect(() => {
    if (!prefs.data || inited) return;
    setInited(true);
    const p = prefs.data.preferences;
    setQuranLayout(p.quranLayout); setQuranTheme(p.quranTheme); setShowTranslation(p.quranShowTranslation); setFontSize(String(Math.round(p.quranFontSize)));
    setTasbihStyle(p.tasbihStyle); setTasbihHaptics(p.tasbihHaptics); setTasbihSound(p.tasbihSound); setRamadanTheme(p.ramadanTheme); setTracking(p.trackingEnabled);
    setHijriMethod(p.hijriMethod); setHijriOffset(String(p.hijriOffsetDays));
    setRamadanCountdown(p.ramadanCountdownEnabled !== false); setPersonalizationEnabled(p.personalizationEnabled !== false);
    setTopics(p.personalizationTopics ?? []); setImmersionStatic(Boolean(p.quranImmersionStatic));
  }, [prefs.data, inited]);
  const save = useAction(async () => api.deen.updatePreferences({
    quranLayout, quranTheme, quranShowTranslation: showTranslation, quranFontSize: Math.max(18, Math.min(46, Math.round(Number(fontSize) || 26))),
    tasbihStyle, tasbihHaptics, tasbihSound, ramadanTheme, trackingEnabled: tracking, hijriMethod, hijriOffsetDays: Math.max(-3, Math.min(3, Math.round(Number(hijriOffset) || 0))),
    ramadanCountdownEnabled: ramadanCountdown, personalizationEnabled, personalizationTopics: topics, quranImmersionStatic: immersionStatic,
  }), { invalidate: [['deen', 'preferences'], ['deen', 'dashboard'], ['deen', 'prayer', 'settings'], ['deen', 'ramadan', 'dashboard'], ['deen', 'ramadan', 'journey'], ['deen', 'personalization'], ['deen', 'immersion', 'environments']], onDone: () => toast({ message: 'Our Deen settings saved.', tone: 'success' }) });
  if (prefs.isLoading) return <Loading layout="cards" />;
  if (prefs.isError || !prefs.data) return <ErrorState message={errorText(prefs.error)} onRetry={() => void prefs.refetch()} />;
  const p = prefs.data.preferences;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dashboard" eyebrow="PERSONAL & PRIVATE" title="Our Deen settings" body="Reading, Tasbih, calendar and seasonal preferences. Location and prayer settings stay separate and private." />
      <DeenSection title="Quran reading">
        <Select label="Reading layout" value={quranLayout} onChange={(v) => setQuranLayout(v)} options={[{ value: 'ayah', label: 'Ayah-by-ayah' }, { value: 'continuous', label: 'Continuous reading' }, { value: 'mushaf', label: 'Mushaf page mode' }]} />
        <Select label="Reading theme" value={quranTheme} onChange={(v) => setQuranTheme(v)} options={[{ value: 'paper', label: 'Warm paper' }, { value: 'night', label: 'Calm night' }, { value: 'sage', label: 'Sage' }, { value: 'rose', label: 'Blossom rose' }]} />
        <TextField label="Quran font size (18–46)" value={fontSize} onChangeText={setFontSize} keyboardType="number-pad" />
        <Toggle label="Show translation beside Arabic" value={showTranslation} onChange={setShowTranslation} />
        <DeenNotice>Arabic Quran text is always shown in the verified Noto Naskh Arabic font and is never altered for layout. The mushaf page view uses the verified 604-page mappings.</DeenNotice>
      </DeenSection>
      <DeenSection title="Dhikr & Tasbih">
        <Select label="Tasbih style" value={tasbihStyle} onChange={(v) => setTasbihStyle(v as typeof tasbihStyle)} options={[{ value: 'wood', label: 'Natural wooden beads' }, { value: 'pearl', label: 'Pearl' }, { value: 'emerald', label: 'Emerald stone' }, { value: 'midnight', label: 'Midnight blue' }, { value: 'rose_quartz', label: 'Rose quartz-inspired' }, { value: 'blossom', label: 'Blossom pink' }, { value: 'amber', label: 'Amber' }, { value: 'minimal', label: 'Minimal digital' }]} />
        <Toggle label="Haptic feedback" value={tasbihHaptics} onChange={setTasbihHaptics} />
        <Toggle label="Sound (optional)" value={tasbihSound} onChange={setTasbihSound} hint="Couple with device silent mode; no sound is played on lock screen." />
      </DeenSection>
      <DeenSection title="Islamic calendar & season">
        <Select label="Hijri calculation" value={hijriMethod} onChange={(v) => setHijriMethod(v)} options={[{ value: 'arithmetic', label: 'Tabular (arithmetic)' }, { value: 'umm_al_qura', label: 'Umm al-Qura (when available)' }]} />
        <TextField label="Local date adjustment (−3 to +3 days)" value={hijriOffset} onChangeText={setHijriOffset} keyboardType="numbers-and-punctuation" />
        <Toggle label="Ramadan visual season" value={ramadanTheme} onChange={setRamadanTheme} hint="Optional seasonal tint for your app and home." />
        <Toggle label="Ramadan countdown" value={ramadanCountdown} onChange={setRamadanCountdown} hint="Show an estimated countdown before Ramadan. Turn off any time — dates remain calculated estimates until locally confirmed." />
      </DeenSection>
      <DeenSection title="Personalization" subtitle="Deterministic and based only on the topics you choose.">
        <Toggle label="Personalize my dashboard" value={personalizationEnabled} onChange={setPersonalizationEnabled} hint="When off, every section appears in the default order. Never uses private worship records or external AI." />
        <Text variant="small" muted>Show and prioritise these topics (leave all unselected to see everything):</Text>
        <Row wrap gap={space.xs}>
          {DEEN_TOPICS.map((tp) => <Chip key={tp.key} label={tp.label} selected={topics.includes(tp.key)} onPress={() => setTopics((list) => list.includes(tp.key) ? list.filter((x) => x !== tp.key) : [...list, tp.key])} />)}
        </Row>
        <DeenNotice>Personalization never infers religiosity, school of thought or spiritual status, never uses prayer/fasting records and can be disabled entirely.</DeenNotice>
      </DeenSection>
      <DeenSection title="Quran Immersion">
        <Toggle label="Static environment by default" value={immersionStatic} onChange={setImmersionStatic} hint="Disables ambient environmental motion in Quran Immersion. Reduced-motion system settings are always respected." />
      </DeenSection>
      <DeenSection title="Private journal">
        <Toggle label="Enable private prayer journal" value={tracking} onChange={setTracking} hint="Personal and private. Never shared with your spouse." />
        <Text variant="small" muted>Location, prayer method and madhab are configured in Salah settings: {p.locationLabel ?? 'not set'}.</Text>
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="secondary" icon="settings-outline" label="Salah settings" onPress={() => router.push('/deen/prayer-settings')} />
          <Button size="sm" variant="secondary" icon="lock-closed-outline" label="Sharing & privacy" onPress={() => router.push('/deen/sharing')} />
          <Button size="sm" variant="secondary" icon="notifications-outline" label="Notifications" onPress={() => router.push('/deen/notifications')} />
          <Button size="sm" variant="secondary" icon="download-outline" label="Offline & downloads" onPress={() => router.push('/deen/offline')} />
        </Row>
      </DeenSection>
      <DeenSection title="Explore Our Deen" subtitle="Everyday tools, seasonal experiences and shared keepsakes.">
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="secondary" icon="mail-outline" label="Dua Letters" onPress={() => router.push('/deen/dua-letters')} />
          <Button size="sm" variant="secondary" icon="flower-outline" label="Dua Garden" onPress={() => router.push('/deen/dua-garden')} />
          <Button size="sm" variant="secondary" icon="compass-outline" label="Islamic Discovery" onPress={() => router.push('/deen/discovery')} />
          <Button size="sm" variant="secondary" icon="map-outline" label="Spiritual Journey" onPress={() => router.push('/deen/spiritual-journey')} />
          <Button size="sm" variant="secondary" icon="images-outline" label="Reflection cards" onPress={() => router.push('/deen/reflection-cards')} />
          <Button size="sm" variant="secondary" icon="sparkles-outline" label="Quran Immersion" onPress={() => router.push('/deen/immersion')} />
          <Button size="sm" variant="secondary" icon="book-outline" label="Read together" onPress={() => router.push('/deen/shared-reading')} />
          <Button size="sm" variant="secondary" icon="people-outline" label="Shared sessions" onPress={() => router.push('/deen/ramadan-sessions')} />
          <Button size="sm" variant="secondary" icon="restaurant-outline" label="Ramadan Kitchen" onPress={() => router.push('/deen/kitchen')} />
          <Button size="sm" variant="secondary" icon="airplane-outline" label="Pilgrimage travel mode" onPress={() => router.push('/deen/pilgrimage-travel')} />
        </Row>
      </DeenSection>
      <Button label="Save Our Deen settings" icon="save-outline" loading={save.isPending} onPress={() => save.mutate(undefined as never)} />
      <DeenNotice>Your theme (Azure Blue or Blossom Pink) and personal preferences stay private to you and are never shown to your spouse.</DeenNotice>
    </Stack>
  );
}

export function OfflineScreen() {
  const c = useDeenColors();
  const manifest = useQuery({ queryKey: ['deen', 'offline'], queryFn: api.deen.offlineManifest });
  if (manifest.isLoading) return <Loading layout="cards" />;
  if (manifest.isError || !manifest.data) return <ErrorState message={errorText(manifest.error)} onRetry={() => void manifest.refetch()} />;
  const m = manifest.data;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="quran" eyebrow="VERIFIED CONTENT PACKS" title="Offline & downloads" body="Checksums and versions for content you can keep on device where storage and licences allow." />
      <DeenCard>
        <Stack gap={space.xs}>
          <Text variant="label" color={c.emerald}>QURAN TEXT PACK</Text>
          <Text variant="cardTitle">{m.quran.source}</Text>
          <Text variant="small" muted>{m.quran.surahCount} surahs · {m.quran.ayahCount} ayahs · {m.quran.version}</Text>
          <Text variant="caption" muted selectable>SHA-256 {m.quran.textSha256}</Text>
          <DeenPill label="Integrity verified at build and server seed" tone="emerald" />
        </Stack>
      </DeenCard>
      <DeenSection title="Translation editions" subtitle="Stored verbatim under their licence with retained version.">
        {m.translations.map((t) => (
          <DeenCard key={t.key}>
            <Stack gap={2}>
              <Text weight="semibold">{t.title}</Text>
              <Text variant="caption" muted>{t.key} · v{t.version} · {(t.bytes / 1_000_000).toFixed(2)} MB</Text>
              <Text variant="caption" muted selectable>SHA-256 {t.sha256}</Text>
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Versioned content packs" subtitle="Downloadable where licences allow. Verify version and checksum before display.">
        {(m.packs ?? []).map((pack) => (
          <DeenCard key={pack.key}>
            <Stack gap={2}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text weight="semibold">{pack.key.replaceAll('-', ' ')}</Text>
                <DeenPill label={`v${pack.version}`} tone="soft" />
              </Row>
              <Text variant="caption" muted>{pack.count} {pack.unit} · endpoints: {pack.endpoints.join(', ')}</Text>
              {pack.sha256 ? <Text variant="caption" muted selectable>SHA-256 {pack.sha256}</Text> : null}
              {pack.reviewNotice ? <Text variant="caption" color={c.gold}>{pack.reviewNotice}</Text> : null}
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenNotice icon="information-circle-outline">What works without a connection in this build: Dhikr counting (counts stay on this device until saved), prayer/Qibla calculations from your own saved settings, local forms and drafts already on screen, and cached session content while the app stays open. The manifest above lists versioned Quran, journey, discovery, dua, stationery, environment and session packs with checksums; persistent on-device download storage and an offline mutation queue for every pack are still partial in this mobile build and are documented honestly in OFFLINE_DEEN_ARCHITECTURE.md. Never rely on a modified or downloaded-from-elsewhere Quran file.</DeenNotice>
      <DeenNotice>Offline caches never contain private journals, Dua Letter drafts, duas, garden markers, prayer/fasting records or personal calendar events in shared storage. Private data is held in memory and secure device storage only.</DeenNotice>
      <DeenNotice tone="gold">{m.content?.downloads ?? 'Audio downloads are only offered where the source licence permits.'}</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  listBox: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.xs },
});
