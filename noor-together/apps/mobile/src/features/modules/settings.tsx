import { localeNames, locales, t } from '@noor-together/localization';
import { categories as notificationKeys } from './notification-keys';
import { space, themeColors, type PaletteName } from '@noor-together/design-tokens';
import { Button, CoupleAvatars, DateField, Dialog, EmptyState, ListGroup, ListRow, Loading, PasswordField, Row, Section, Segmented, Select, Stack, Surface, Text, TimeField, Toggle, useTheme, useToast } from '@noor-together/ui';
import type { Me } from '@noor-together/types';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Share } from 'react-native';
import { api, queryClient } from '../../lib/api';
import { useAction, useMe, usePreferences } from '../../lib/hooks';
import { ThemePreview } from '../theme-preview';
import { ProfileForm } from '../profile-form';

/** Renders once the account is loaded. */
function WithMe({ children }: { children: (me: Me) => ReactNode }) {
  const me = useMe().data;
  return me ? <>{children(me)}</> : <Loading />;
}

function Account() {
  const out = useAction(api.auth.logoutEverywhere);
  return (
    <WithMe>{(me) => (
      <Stack>
        <ListGroup>
          <ListRow icon="mail-outline" title={me.user.email} subtitle={me.user.emailVerified ? t('settings.verified') : t('onboarding.verify.title')}
            onPress={me.user.emailVerified ? undefined : () => router.push('/onboarding/verify')} />
        </ListGroup>
        <ListGroup title={t('settings.sessions')}>
          <ListRow icon="log-out-outline" title={t('profile.signOut')} onPress={() => void api.auth.logout()} />
          <ListRow icon="phone-portrait-outline" title={t('settings.logoutAll')} onPress={() => out.mutate(undefined)} />
        </ListGroup>
        <ListGroup title={t('settings.yourData')}>
          <ListRow icon="download-outline" title={t('screens.settings.data.title')} subtitle={t('screens.settings.data.intro')} onPress={() => router.push('/settings/data')} />
          <ListRow icon="trash-outline" destructive title={t('screens.settings.delete.title')} subtitle={t('screens.settings.delete.intro')} onPress={() => router.push('/settings/delete')} />
        </ListGroup>
      </Stack>
    )}</WithMe>
  );
}

function Relationship() {
  const [confirm, setConfirm] = useState(false);
  const invalidate = [['me'], ['pairing'], ['daily'], ['moods']];
  const unlink = useAction(api.couple.unlink, { invalidate, onDone: () => setConfirm(false) });
  const date = useAction(api.couple.update, { invalidate: [['me']] });
  return (
    <WithMe>{(me) => (
      <Stack>
        {me.couple ? (
          <>
            <Surface tone="accentSoft" style={{ alignItems: 'center', gap: space.sm }}>
              <CoupleAvatars me={me.profile.displayName ?? '?'} partner={me.couple.partner?.displayName ?? null} myRole={me.preferences.role} partnerRole={me.couple.partner?.role} linked={!!me.couple.partner} size={64} />
              <Text variant="heading" center>{me.couple.partner ? t('settings.paired', { name: me.couple.partner.displayName ?? t('common.spouse') }) : t('settings.solo')}</Text>
            </Surface>
            <DateField label={t('fields.weddingDate')} value={me.couple.weddingDate} onChange={(v) => date.mutate(v)} />
            {!me.couple.partner ? <Button label={t('home.invite')} onPress={() => router.push('/onboarding/invite')} /> : null}
            <Button label={t('settings.unlink')} variant="danger" onPress={() => setConfirm(true)} />
          </>
        ) : <EmptyState title={t('settings.solo')} actionLabel={t('onboarding.relationship.title')} onAction={() => router.push('/onboarding/relationship')} />}
        <Text variant="small" muted>{t('settings.emergency')}</Text>
        <Dialog visible={confirm} title={t('settings.unlinkTitle')} body={t('settings.unlinkBody')} destructive confirmLabel={t('settings.unlink')}
          loading={unlink.isPending} onConfirm={() => unlink.mutate(undefined)} onClose={() => setConfirm(false)} />
      </Stack>
    )}</WithMe>
  );
}

/** Theme, role and mode are personal: they change this phone's look only, never the spouse's. */
function Appearance() {
  const save = usePreferences();
  const { palette, scheme } = useTheme();
  return (
    <WithMe>{(me) => (
      <Stack gap={space.lg}>
        <Section title={t('settings.theme')} subtitle={t('settings.themeNote')}>
          <Row gap={space.sm} align="stretch">
            {(['ocean', 'rose'] as PaletteName[]).map((p) => (
              <ThemePreview key={p} palette={p} colors={themeColors(scheme, 'default', p)} selected={palette === p} onPress={() => save.mutate({ palette: p })} />
            ))}
          </Row>
          {me.preferences.palette !== 'auto' && me.preferences.role ? (
            <Button size="sm" variant="tertiary" label={t('settings.themeFollowRole')} onPress={() => save.mutate({ palette: 'auto' })} />
          ) : null}
        </Section>
        <Section title={t('settings.mode')}>
          <Segmented label={t('settings.mode')} value={me.preferences.appearance} onChange={(appearance) => save.mutate({ appearance })}
            options={([['system', 'phone-portrait-outline'], ['light', 'sunny-outline'], ['dark', 'moon-outline']] as const).map(([v, icon]) => ({ value: v, label: t(`settings.${v}`), icon }))} />
        </Section>
        <Section title={t('onboarding.identity.roleTitle')} subtitle={t('onboarding.identity.roleNote')}>
          <Select label={t('settings.role')} value={me.preferences.role ?? 'unsaid'} onChange={(v) => save.mutate({ role: v === 'unsaid' ? null : v })}
            options={(['husband', 'wife', 'unsaid'] as const).map((v) => ({ value: v, label: t(`onboarding.identity.${v}`) }))} />
        </Section>
        <Select label={t('settings.season')} value={me.preferences.season} onChange={(season) => save.mutate({ season })}
          options={(['default', 'ramadan', 'eid'] as const).map((v) => ({ value: v, label: t(`settings.${v}`) }))} />
      </Stack>
    )}</WithMe>
  );
}

function Language() {
  const save = useAction((language: string) => api.updateProfile({ language }), { invalidate: [['me']] });
  return (
    <WithMe>{(me) => (
      <Stack>
        <Select label={t('fields.language')} value={me.profile.language} options={locales.map((l) => ({ value: l, label: localeNames[l] }))} onChange={(v) => save.mutate(v)} />
        <Text variant="small" muted>{t('settings.restart')}</Text>
      </Stack>
    )}</WithMe>
  );
}

function Accessibility() {
  const save = usePreferences();
  return (
    <WithMe>{(me) => (
      <Stack gap={space.sm}>
        <Toggle label={t('settings.motion')} hint={t('settings.motionHint')} value={me.preferences.reduceMotion} onChange={(reduceMotion) => save.mutate({ reduceMotion })} />
        <Toggle label={t('settings.haptics')} hint={t('settings.hapticsHint')} value={me.preferences.haptics} onChange={(haptics) => save.mutate({ haptics })} />
      </Stack>
    )}</WithMe>
  );
}

function Privacy() {
  const save = usePreferences();
  const [analytics, setAnalytics] = useState(true);
  const consent = useAction((v: boolean) => api.consent('analytics', v));
  return (
    <WithMe>{(me) => (
      <Stack>
        <Toggle label={t('settings.shareMood')} hint={t('settings.shareMoodHint')} value={me.preferences.shareMood} onChange={(shareMood) => save.mutate({ shareMood })} />
        <Toggle label={t('settings.previews')} value={me.preferences.showPreviews} onChange={(showPreviews) => save.mutate({ showPreviews })} />
        <Toggle label={t('settings.analytics')} value={analytics} onChange={(v) => { setAnalytics(v); consent.mutate(v); }} />
        <Text variant="small" muted>{t('settings.emergency')}</Text>
      </Stack>
    )}</WithMe>
  );
}

function Data() {
  const toast = useToast();
  const run = useAction(api.exportData, {
    onDone: (data) => {
      toast({ message: t('settings.exportDone') });
      void Share.share({ message: JSON.stringify(data, null, 2) });
    },
  });
  return <Button label={t('settings.export')} loading={run.isPending} onPress={() => run.mutate(undefined)} />;
}

function Delete() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(false);
  const remove = useAction(() => api.auth.deleteAccount(password || undefined), { onDone: () => setConfirm(false) });
  return (
    <WithMe>{(me) => (
      <Stack>
        <Surface tone="dangerSoft" outlined={false}><Text>{t('settings.deleteBody')}</Text></Surface>
        {me.user.hasPassword ? <PasswordField label={t('fields.password')} value={password} onChangeText={setPassword} /> : <Text variant="small" muted>{t('settings.deleteGoogle')}</Text>}
        <Button label={t('settings.deleteButton')} variant="danger" disabled={me.user.hasPassword && !password} onPress={() => setConfirm(true)} />
        <Dialog visible={confirm} title={t('settings.deleteButton')} body={t('settings.deleteBody')} destructive confirmLabel={t('settings.deleteButton')}
          loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} onClose={() => setConfirm(false)} />
      </Stack>
    )}</WithMe>
  );
}

function NotificationPreferences() {
  const save = usePreferences();
  return (
    <WithMe>{(me) => (
      <Stack gap={4}>
        {notificationKeys.map((key) => (
          <Toggle key={key} label={t(`notificationCategories.${key}`)} value={!me.preferences.mutedCategories.includes(key)}
            onChange={(on) => save.mutate({ mutedCategories: on ? me.preferences.mutedCategories.filter((k) => k !== key) : [...me.preferences.mutedCategories, key] })} />
        ))}
      </Stack>
    )}</WithMe>
  );
}

function Quiet() {
  const save = usePreferences();
  return (
    <WithMe>{(me) => (
      <Stack>
        <TimeField label={t('settings.quietFrom')} value={me.preferences.quietStart} onChange={(quietStart) => save.mutate({ quietStart, quietEnd: me.preferences.quietEnd ?? 420 })} />
        <TimeField label={t('settings.quietTo')} value={me.preferences.quietEnd} onChange={(quietEnd) => save.mutate({ quietEnd, quietStart: me.preferences.quietStart ?? 1320 })} />
        {me.preferences.quietStart !== null ? <Button label={t('settings.quietOff')} variant="tertiary" onPress={() => save.mutate({ quietStart: null, quietEnd: null })} /> : null}
        <Text variant="small" muted>{t('settings.quietSummary')}</Text>
      </Stack>
    )}</WithMe>
  );
}

export const categories = { Preferences: NotificationPreferences, Quiet };

export const settings = {
  account: Account,
  profile: () => <WithMe>{(me) => <ProfileForm me={me} submitLabel={t('common.save')} onSaved={() => router.back()} />}</WithMe>,
  relationship: Relationship,
  appearance: Appearance,
  language: Language,
  accessibility: Accessibility,
  privacy: Privacy,
  data: Data,
  delete: Delete,
  about: () => <Surface><Text variant="title">{t('app.name')}</Text><Text muted>{t('app.tagline')}</Text><Text variant="small" muted>{Constants.expoConfig?.version}</Text></Surface>,
};
