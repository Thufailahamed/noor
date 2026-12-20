import { radius, space, type PaletteName } from '@noor-together/design-tokens';
import { dateInZone, daysBetween, nextAnniversary } from '@noor-together/shared-utils';
import { formatDate, t } from '@noor-together/localization';
import { Appear, Panorama, Surface, CoupleAvatars, ListGroup, ListRow, Button, Row, Screen, Segmented, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '../../src/lib/api';
import { useMe, usePreferences } from '../../src/lib/hooks';

export default function Profile() {
  const me = useMe().data;
  const save = usePreferences();
  const { colors, palette } = useTheme();
  const name = me?.profile.displayName ?? '';
  const partner = me?.couple?.partner;
  const wedding = me?.couple?.weddingDate;
  const days = wedding && me ? daysBetween(dateInZone(Date.now(), me.profile.timeZone), nextAnniversary(wedding, dateInZone(Date.now(), me.profile.timeZone))) : null;
  const go = (to: string) => () => router.push(to);
  return (
    <Screen title={t('profile.title')}>
      <Appear index={1}>
        <Surface padded={false} style={{ overflow: 'hidden', gap: 0 }}>
          <Panorama name="together" rounded={false} />
          <View style={styles.header}>
            <View style={{ marginTop: -58, padding: 5, borderRadius: radius.pill, backgroundColor: colors.surface }}>
              <CoupleAvatars me={name || '?'} partner={partner?.displayName ?? null} myRole={me?.preferences.role} partnerRole={partner?.role} linked={!!partner} size={68} />
            </View>
            <Stack gap={2} style={{ alignItems: 'center' }}>
              <Text variant="display" center>{partner ? t('profile.couple', { me: name, partner: partner.displayName ?? t('common.spouse') }) : name}</Text>
              <Text variant="small" muted center>{partner ? t('settings.paired', { name: partner.displayName ?? t('common.spouse') }) : t('settings.solo')}</Text>
            </Stack>
            {wedding && days !== null ? <Row wrap style={{ justifyContent: "center", backgroundColor: colors.primarySoft, padding: space.sm, borderRadius: radius.md }}>
              <Text variant="small">{formatDate(wedding)}</Text>
              <Text variant="small" weight="semibold" color={colors.primaryText}>{days === 0 ? t('home.anniversaryToday') : t('home.anniversaryIn', { count: days })}</Text>
            </Row> : null}
            {!partner ? <Button label={t('home.invite')} icon="link-outline" onPress={go(me?.couple ? '/onboarding/invite' : '/onboarding/relationship')} /> : null}
          </View>
        </Surface>
      </Appear>

      <Stack gap={space.xs}>
        <Text variant="label" muted>{t('settings.theme')}</Text>
        <Segmented label={t('settings.theme')} value={palette} onChange={(p: PaletteName) => save.mutate({ palette: p })}
          options={[{ value: 'ocean', label: t('themes.ocean'), icon: 'water-outline' }, { value: 'rose', label: t('themes.rose'), icon: 'flower-outline' }]} />
        <Text variant="caption" muted>{t('settings.themeNote')}</Text>
      </Stack>

      <ListGroup title={t('profile.together')}>
        <ListRow icon="heart-outline" tone="accentSoft" title={t('screens.settings.relationship.title')} subtitle={t('screens.settings.relationship.intro')} onPress={go(partner ? '/settings/relationship' : '/onboarding/invite')} />
        <ListRow icon="ribbon-outline" tone="rewardSoft" title={t('profile.plus')} subtitle={me ? t(me.entitlements.length ? 'store.active' : 'store.inactive') : undefined} onPress={go('/store/premium')} />
        {me?.couple ? <ListRow icon="home-outline" title={t('screens.home.customize.title')} onPress={go('/home/customize')} /> : null}
        <ListRow icon="trophy-outline"  tone="rewardSoft" title={t('profile.rewards')} onPress={go('/rewards/dashboard')} />
        <ListRow icon="apps-outline" title={t('profile.widgets')} onPress={go('/widgets/gallery')} />
        <ListRow icon="sparkles-outline" title={t('profile.ai')} onPress={go('/ai/intro')} />
      </ListGroup>

      <ListGroup title={t('profile.preferences')}>
        <ListRow icon="color-palette-outline" title={t('screens.settings.appearance.title')} onPress={go('/settings/appearance')} />
        <ListRow icon="notifications-outline" title={t('profile.notifications')} onPress={go('/notifications/center')} />
        <ListRow icon="language-outline" title={t('screens.settings.language.title')} onPress={go('/settings/language')} />
        <ListRow icon="accessibility-outline" title={t('screens.settings.accessibility.title')} onPress={go('/settings/accessibility')} />
      </ListGroup>

      <ListGroup title={t('profile.account')}>
        <ListRow icon="person-outline" title={t('screens.settings.account.title')} onPress={go('/settings/account')} />
        <ListRow icon="id-card-outline" title={t('screens.settings.profile.title')} onPress={go('/settings/profile')} />
        <ListRow icon="shield-outline" title={t('screens.settings.privacy.title')} onPress={go('/settings/privacy')} />
        <ListRow icon="download-outline" title={t('screens.settings.data.title')} onPress={go('/settings/data')} />
        <ListRow icon="information-circle-outline" title={t('screens.settings.about.title')} onPress={go('/settings/about')} />
        {__DEV__ ? <ListRow icon="construct-outline" title={t('profile.showcase')} onPress={go('/dev/showcase')} /> : null}
      </ListGroup>

      <ListGroup>
        <ListRow icon="log-out-outline" title={t('profile.signOut')} onPress={() => void api.auth.logout()} />
        {partner ? <ListRow icon="link-outline" destructive title={t('settings.unlink')} onPress={go('/settings/relationship')} /> : null}
        <ListRow icon="trash-outline" destructive title={t('screens.settings.delete.title')} onPress={go('/settings/delete')} />
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.sm, padding: space.md },
});
