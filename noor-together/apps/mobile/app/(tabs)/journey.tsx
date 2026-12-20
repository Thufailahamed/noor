import { elevation, radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import { dateInZone, daysBetween, nextAnniversary } from '@noor-together/shared-utils';
import { Appear, Panorama, scenes, Icon, PressableScale, Row, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { Image, StyleSheet } from 'react-native';
import { useMe } from '../../src/lib/hooks';

const areas = [
  { key: 'memories', to: '/memories/overview', art: 'memories' },
  { key: 'deen', to: '/deen/overview', art: 'deen' },
  { key: 'future', to: '/future/overview', art: 'future' },
  { key: 'learn', to: '/learn/dashboard', art: 'together' },
] as const;

function Anniversary() {
  const me = useMe().data;
  const { colors } = useTheme();
  const wedding = me?.couple?.weddingDate;
  if (!wedding || !me) return null;
  const today = dateInZone(Date.now(), me.profile.timeZone);
  const next = nextAnniversary(wedding, today);
  const days = daysBetween(today, next);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={t('journey.anniversaryLabel', { count: days, date: formatDate(next) })} onPress={() => router.push('/memories/anniversary')}
      contentStyle={[styles.anniversary, { backgroundColor: colors.accentSoft }]}>
      <Icon name="heart" size={22} color={colors.accent} />
      <Stack gap={2} style={{ flex: 1 }}>
        <Text variant="cardTitle">{days === 0 ? t('home.anniversaryToday') : t('home.anniversaryIn', { count: days })}</Text>
        <Text variant="small" muted>{formatDate(next, { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
      </Stack>
      <Icon name="chevron-forward" size={18} color={colors.textMuted} />
    </PressableScale>
  );
}

export default function Journey() {
  const { colors } = useTheme();
  return (
    <Screen title={t('journey.title')} subtitle={t('journey.subtitle')}>
      <Anniversary />
      <Stack gap={space.md}>
        {areas.map((a, i) => (
          <Appear key={a.key} index={i}>
            <PressableScale accessibilityRole="button" accessibilityLabel={t(`journey.${a.key}`)} accessibilityHint={t(`journey.${a.key}Body`)} onPress={() => router.push(a.to)}
              style={[elevation.low, { shadowColor: colors.shadow, borderRadius: radius.xl, backgroundColor: colors.surface }]} contentStyle={[styles.card, { backgroundColor: i === 0 ? colors.surface : colors.feature[a.key] }]}>
              {i === 0 ? <Panorama name={a.art} rounded={false} /> : null}
              <Row gap={space.md} style={{ padding: space.md }}>
                <Stack gap={space.xxs} style={{ flex: 1 }}>
                  <Text variant="label" color={colors.primaryText}>{t(`journey.${a.key}Eyebrow`)}</Text>
                  <Text variant={i === 0 ? 'display' : 'headline'}>{t(`journey.${a.key}`)}</Text>
                  <Text variant="small">{t(`journey.${a.key}Body`)}</Text>
                </Stack>
                {i === 0 ? <Icon name="arrow-forward-circle" size={38} color={colors.primaryText} /> :
                  <Image accessible={false} source={scenes[a.art]} style={{ width: '35%', height: undefined, aspectRatio: 0.86, borderTopLeftRadius: 80, borderTopRightRadius: 80, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }} />}
              </Row>
            </PressableScale>
          </Appear>
        ))}
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, overflow: 'hidden' },
  anniversary: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, padding: space.md, minHeight: 64 },
});
