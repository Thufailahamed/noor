import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { dateInZone, daysBetween, nextAnniversary } from '@noor-together/shared-utils';
import { Appear, Avatar, Button, CoupleAvatars, ErrorState, Icon, IconButton, Illustration, IllustrationFrame, Loading, Pill, Surface, Row, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { api, errorText } from '../../src/lib/api';
import { refreshAll, useMe, useOffline } from '../../src/lib/hooks';
import { useSession } from '../../src/lib/state';
import { layered2D, starterScene } from '../../src/scene/HomeScene';
import { SharedHome } from '../../src/scene/SharedHome';
import { ConnectionSpots } from '../../src/features/connect/home-spots';

const greetingKey = (hour: number) => (hour < 5 ? 'home.evening' : hour < 12 ? 'home.morning' : hour < 17 ? 'home.afternoon' : 'home.evening');

export default function Home() {
  const me = useMe();
  const presence = useSession((s) => s.presence);
  const offline = useOffline();
  const { colors, tap } = useTheme();
  const width = Math.min(useWindowDimensions().width - space.gutter * 2, 600);
  const paired = me.data?.couple?.status === 'paired';
  const daily = useQuery({ queryKey: ['daily'], queryFn: api.questions.daily, enabled: Boolean(me.data?.couple) });
  if (!me.data) return <Screen offline={offline}>{me.isError ? <ErrorState message={errorText(me.error)} onRetry={() => void me.refetch()} /> : <Loading layout="home" />}</Screen>;

  const { couple, profile, preferences } = me.data;
  const name = profile.displayName ?? '';
  const partner = couple?.partner?.displayName ?? null;
  const today = dateInZone(Date.now(), profile.timeZone);
  const married = couple?.weddingDate ? daysBetween(couple.weddingDate, today) : null;
  const anniversary = couple?.weddingDate ? daysBetween(today, nextAnniversary(couple.weddingDate, today)) : null;
  const q = daily.data;

  const greeting = greetingKey(new Date().getHours());
  return (
    <Screen contentStyle={{ gap: space.md, paddingTop: space.sm }} offline={offline} onRefresh={() => void refreshAll()}>
      <Appear><Row align="center" gap={space.sm}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Row gap={6}>
            <Icon name={greeting === 'home.evening' ? 'moon' : 'sunny'} size={15} color={colors.primaryText} />
            <Text variant="small" weight="semibold" color={colors.primaryText}>{t(greeting)}</Text>
          </Row>
          <Text variant="display" numberOfLines={1} adjustsFontSizeToFit>{name || t('home.title')}</Text>
        </Stack>
        <IconButton icon="notifications-outline" variant="filled" label={t('profile.notifications')} onPress={() => router.push('/notifications/center')} />
        <Pressable style={{ alignItems: 'center', gap: 5, maxWidth: '33%' }} accessibilityRole="button" accessibilityLabel={t('tabs.profile') + (partner ? ', ' + t(presence ? 'home.partnerHere' : 'home.partnerAway', { name: partner }) : '')} onPress={() => { tap(); router.navigate('/profile'); }}>
          <CoupleAvatars me={name || '?'} myRole={preferences.role} partner={partner} partnerRole={couple?.partner?.role} linked={paired} size={44} />
          {partner ? (
            <Row gap={5}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: presence ? colors.success : colors.textSubtle }} />
              <Text variant="caption" weight="semibold" muted numberOfLines={1} style={{ flexShrink: 1 }}>{t(presence ? 'home.partnerHere' : 'home.partnerAway', { name: partner })}</Text>
            </Row>
          ) : null}
        </Pressable>
      </Row></Appear>

      {married !== null ? <Row gap={space.xs} wrap>
        {married !== null && married >= 0 ? <Pill tone="primarySoft" icon="heart" label={t('home.togetherDays', { count: married })} /> : null}
        {anniversary !== null && anniversary <= 30 ? <Pill tone="accentSoft" icon="gift-outline" label={anniversary === 0 ? t('home.anniversaryToday') : t('home.anniversaryIn', { count: anniversary })} /> : null}
      </Row> : null}

      {couple ? <SharedHome /> : (
        <Stack gap={space.sm}>
          <IllustrationFrame label={t('home.sceneLabel')} height={width}>{layered2D.render(starterScene('cream', 'day'), { width, height: width })}</IllustrationFrame>
          <Button label={t('onboarding.relationship.create')} icon="home-outline" onPress={() => router.push('/onboarding/relationship')} />
        </Stack>
      )}

      {paired ? <ConnectionSpots /> : null}

      {paired ? (
        <Stack gap={space.sm} style={{ marginTop: space.xs }}>
          <Surface label={t('screens.connect.checkin.title')} onPress={() => router.push('/connect/checkin')}>
            <Row>
              <View style={{ padding: 9, borderRadius: radius.md, backgroundColor: colors.primarySoft }}>
                <Icon name="happy-outline" size={22} color={colors.primaryText} />
              </View>
              <Text weight="semibold" style={{ flex: 1 }}>{t('screens.connect.checkin.title')}</Text>
              <Icon name="chevron-forward" size={18} color={colors.textMuted} />
            </Row>
          </Surface>
          {!q && !daily.isLoading ? (
            <Button size="sm" variant="secondary" icon="heart-outline" label={t('home.todayQuestion')} onPress={() => router.push('/connect/question')} />
          ) : null}
        </Stack>
      ) : null}

      {couple && !paired ? (
        <Appear>
          <Row gap={space.md} style={{ padding: space.md, borderRadius: radius.xl, backgroundColor: colors.primarySoft }}>
            <Illustration name="pairing" width={96} />
            <Stack gap={space.xs} style={{ flex: 1 }}>
              <Text variant="cardTitle">{t('home.solo')}</Text>
              <Button size="sm" label={t('home.invite')} icon="person-add-outline" onPress={() => router.push('/onboarding/invite')} />
            </Stack>
          </Row>
        </Appear>
      ) : null}

      {q ? (
        <Appear index={1}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('home.todayQuestion')}: ${q.question.text}`} onPress={() => { tap(); router.push('/connect/question'); }}
            style={({ pressed }) => ({ borderRadius: radius.xl, padding: space.lg, gap: space.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, opacity: pressed ? 0.9 : 1 })}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={colors.primaryText}>{t('home.todayQuestion')}</Text>
              <Icon name="arrow-forward" size={18} color={colors.primaryText} />
            </Row>
            <Text variant="display" style={{ fontSize: 26, lineHeight: 32 }}>{q.question.text}</Text>
            <Row wrap gap={space.md}>
              <AnswerState name={t('common.you')} role={preferences.role} done={Boolean(q.mine)} you />
              {partner ? <AnswerState name={partner} role={couple?.partner?.role} done={q.partner.answered} /> : null}
            </Row>
          </Pressable>
        </Appear>
      ) : daily.isLoading && couple ? <Loading layout="cards" /> : null}
    </Screen>
  );
}

/** Whether one person has answered. Shows a tick and words, never the answer. */
function AnswerState({ name, done, role, you }: { name: string; done: boolean; role?: 'husband' | 'wife' | null; you?: boolean }) {
  const { colors } = useTheme();
  return (
    <Row gap={6}>
      <Avatar name={name} size={24} role={role} ring={false} />
      <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={done ? colors.success : colors.textSubtle} />
      <Text variant="caption" weight="semibold" muted>{you ? t(done ? 'home.youAnswered' : 'home.youNotYet') : t(done ? 'home.answeredBy' : 'home.notYet', { name })}</Text>
    </Row>
  );
}
