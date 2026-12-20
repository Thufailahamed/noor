/** Profile fields, used in onboarding and settings. */
import { localeNames, locales, t } from '@noor-together/localization';
import { Button, DateField, ListGroup, MediaUpload, Select, Stack, TextField, Toggle, useToast } from '@noor-together/ui';
import { space } from '@noor-together/design-tokens';
import type { Me } from '@noor-together/types';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { api } from '../lib/api';
import { useAction } from '../lib/hooks';

const zones = () => {
  const list = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone');
  return list ?? ['UTC', 'Africa/Cairo', 'Africa/Lagos', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Toronto', 'Asia/Colombo', 'Asia/Dubai', 'Asia/Jakarta', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kuala_Lumpur', 'Asia/Riyadh', 'Australia/Sydney', 'Europe/Istanbul', 'Europe/London', 'Europe/Paris'];
};

export function ProfileForm({ me, submitLabel, onSaved, compact }: { me: Me; submitLabel: string; onSaved: () => void; compact?: boolean }) {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [name, setName] = useState(me.profile.displayName ?? '');
  const [language, setLanguage] = useState(me.profile.language);
  const [timeZone, setTimeZone] = useState(me.profile.timeZone === 'UTC' ? device || 'UTC' : me.profile.timeZone);
  const [birthday, setBirthday] = useState(me.profile.birthday);
  const [reduceMotion, setReduceMotion] = useState(me.preferences.reduceMotion);
  const [showPreviews, setShowPreviews] = useState(me.preferences.showPreviews);
  const [photo, setPhoto] = useState<string | null>(null);
  const toast = useToast();

  const upload = useAction(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const data = await (await fetch(asset.uri)).arrayBuffer();
    await api.uploadAvatar(data, asset.mimeType ?? 'image/jpeg');
    setPhoto(asset.uri);
  }, { invalidate: [['me']] });

  const save = useAction(async () => {
    await api.updateProfile({ displayName: name.trim(), language, timeZone, birthday });
    if (!compact) await api.updatePreferences({ reduceMotion, showPreviews });
  }, { invalidate: [['me']], onDone: () => { toast({ message: t('common.saved'), tone: 'success' }); onSaved(); } });

  const zoneList = zones();
  return (
    <Stack gap={space.md}>
      <MediaUpload label={t('onboarding.profile.photo')} uri={photo} name={name} busy={upload.isPending} onPick={() => upload.mutate(undefined)} />
      <TextField label={t('fields.name')} value={name} onChangeText={setName} maxLength={60} autoComplete="name" error={!name.trim() && name.length > 0 ? t('fields.required') : undefined} />
      <Select label={t('fields.language')} value={language} options={locales.map((l) => ({ value: l, label: localeNames[l] }))} onChange={setLanguage} />
      <Select label={t('fields.timeZone')} value={timeZone} options={(zoneList.includes(timeZone) ? zoneList : [timeZone, ...zoneList]).map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))} onChange={setTimeZone} />
      <DateField label={t('fields.birthday')} value={birthday} onChange={setBirthday} />
      {compact ? null : (
        <ListGroup>
          <Toggle label={t('onboarding.profile.motion')} value={reduceMotion} onChange={setReduceMotion} />
          <Toggle label={t('onboarding.profile.previews')} value={showPreviews} onChange={setShowPreviews} />
        </ListGroup>
      )}
      <Button label={submitLabel} loading={save.isPending} disabled={!name.trim()} onPress={() => save.mutate(undefined)} />
    </Stack>
  );
}
