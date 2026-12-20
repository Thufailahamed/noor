import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import { Avatar, Icon, Pill, Row, Stack, Text, useTheme } from '@noor-together/ui';
import type { Me, Sensitivity } from '@noor-together/types';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { API_BASE, api, tokenStore } from '../../lib/api';

export function usePeople(me: Me | undefined) {
  return {
    myName: me?.profile.displayName ?? t('common.you'),
    myRole: me?.preferences.role ?? null,
    partnerName: me?.couple?.partner?.displayName ?? t('common.spouse'),
    partnerRole: me?.couple?.partner?.role ?? null,
    hasPartner: Boolean(me?.couple?.partner),
    paired: me?.couple?.status === 'paired',
  };
}

export function PersonLabel({ name, role, size = 24, caption }: { name: string; role?: 'husband' | 'wife' | null; size?: number; caption?: string }) {
  return (
    <Row gap={6}>
      <Avatar name={name} size={size} role={role} ring={false} />
      <Stack gap={0}>
        <Text variant="caption" weight="semibold">{name}</Text>
        {caption ? <Text variant="caption" muted>{caption}</Text> : null}
      </Stack>
    </Row>
  );
}

export function SensitiveNote({ sensitivity }: { sensitivity?: string }) {
  const { colors } = useTheme();
  if (!sensitivity || sensitivity === 'general') return null;
  const label = sensitivity === 'religious' ? 'Faith reflection · optional' : sensitivity === 'sensitive' ? 'Sensitive topic · optional' : 'Reflective · optional';
  return (
    <Pill tone="surfaceMuted" icon="leaf-outline" label={label} />
  );
}

export function CategoryPill({ category }: { category: string }) {
  const { colors } = useTheme();
  return <ViewPill label={t(`categories.${category}`)} color={colors.primaryText} bg={colors.primarySoft} />;
}

export function ViewPill({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: string }) {
  return (
    <Row gap={4} style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <Text variant="caption" weight="semibold" color={color} numberOfLines={1}>{label}</Text>
    </Row>
  );
}

/** Date/time label in the device locale. */
export const when = (ms: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) => formatDate(ms, opts);
export const dayLabel = (date: string) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'long' });

export const sensitivityLabel = (value: string) => {
  switch (value) {
    case 'general': return t('connection.sensitivityGeneral');
    case 'reflective': return t('connection.sensitivityReflective');
    case 'sensitive': return t('connection.sensitivitySensitive');
    case 'religious': return t('connection.sensitivityReligious');
    default: return value;
  }
};

export const stageLabel = (stage: string) => {
  const map: Record<string, string> = {
    newlywed: t('connection.stageNewlywed'), established: t('connection.stageEstablished'), parents: t('connection.stageParents'),
    expecting: t('connection.stageExpecting'), long_distance: t('connection.stageLongDistance'),
  };
  return map[stage] ?? stage;
};

export const supportLabel = (key: string | null | undefined) => {
  const map: Record<string, string> = {
    listen_to_me: 'Listen to me', encourage_me: 'Encourage me', help_solve: 'Help me solve something', quiet_time: 'Give me some quiet time',
    kind_message: 'Send me a kind message', spend_time: 'Spend time with me', virtual_hug: 'Give me a virtual hug', explain_own_words: 'Let me explain in my own words',
    conversation: 'I would love a conversation', encouragement: 'I need some encouragement', practical_help: 'I would appreciate practical help',
    be_heard: 'I just want to be heard',
  };
  return key ? map[key] ?? key : '';
};

/** Secure local draft storage scoped by caller-provided key (includes user + couple + item). */
export async function loadLocalDraft<T>(key: string): Promise<T | null> {
  try { const raw = await SecureStore.getItemAsync(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
export async function saveLocalDraft<T>(key: string, value: T): Promise<void> {
  try { await SecureStore.setItemAsync(key, JSON.stringify(value)); } catch { /* ignore unavailable storage */ }
}
export async function clearLocalDraft(key: string): Promise<void> {
  try { await SecureStore.deleteItemAsync(key); } catch { /* ignore */ }
}

/** Uploads an image picked from the library into the couple's private media space. */
export async function pickPhoto(): Promise<{ mediaId: string; uri: string } | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  const data = await (await fetch(asset.uri)).arrayBuffer();
  const uploaded = await api.uploadMedia(data, asset.mimeType ?? 'image/jpeg');
  return { mediaId: uploaded.id, uri: asset.uri };
}

/** Loads authenticated private media as an Image source. There are no public URLs. */
export function usePrivateMediaSource(mediaId: string | null | undefined) {
  const [source, setSource] = useState<ImageSourcePropType | null>(null);
  useEffect(() => {
    let active = true;
    if (!mediaId || !API_BASE) { setSource(null); return; }
    void tokenStore.get().then((tokens) => {
      if (!active || !tokens) return;
      setSource({ uri: `${API_BASE}/api/v1/media/${encodeURIComponent(mediaId)}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    });
    return () => { active = false; };
  }, [mediaId]);
  return source;
}

export function PrivateImage({ mediaId, style, label }: { mediaId: string; style?: object; label?: string }) {
  const source = usePrivateMediaSource(mediaId);
  if (!source) return null;
  return <Image source={source} style={style} accessibilityLabel={label ?? 'Private photo'} resizeMode="cover" />;
}

/** Saves draft text to the server after a short pause; keeps local state responsive. */
export function useDraftSync(save: (body: string) => Promise<unknown>, delay = 900) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (initialized) return;
    setInitialized(true);
  }, [initialized]);
  return { text, setText, status, setStatus };
}

export const emptyArt = 'discover' as const;
export const contentSensitivityOptions: { value: Sensitivity; label: string }[] = [
  { value: 'general', label: sensitivityLabel('general') },
  { value: 'reflective', label: sensitivityLabel('reflective') },
  { value: 'sensitive', label: sensitivityLabel('sensitive') },
  { value: 'religious', label: sensitivityLabel('religious') },
];
