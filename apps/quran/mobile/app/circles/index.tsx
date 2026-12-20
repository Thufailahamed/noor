import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, spacing } from '@noor/design-system';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { CircleListItem } from '../../src/circle-logic';
import { CIRCLE_KIND_ICON, useCircles } from '../../src/circles';
import { ErrorLine, SignInPrompt } from '../../src/circle-ui';
import { fill } from '../../src/i18n-life';
import { Note, Pill, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { Button, Card, Eyebrow, Pattern, ProgressBar, T, heroBackground, usePalette } from '../../src/ui';

export default withJourneyTheme(Circles);

function Circles() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const today = useToday();
  const account = useStore((s) => s.account);
  const circles = useCircles(today);
  const { refetch } = circles;
  // Others change circles too: coming back to this screen shows the latest.
  useFocusEffect(
    useCallback(() => {
      if (account) void refetch();
    }, [account, refetch]),
  );

  return (
    <JourneyPage illustration="people" eyebrow={t('circlesSubtitle')} title={t('circles')} fallback="/journey">
      <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
        <Pattern />
        <Ionicons name="people" size={30} color={p.accentSoft} />
        <T color={p.onHero} style={{ textAlign: align, opacity: 0.92 }}>
          {t('circlesIntro')}
        </T>
      </View>

      {!account ? (
        <SignInPrompt />
      ) : (
        <>
          <View style={{ flexDirection: row, gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                tone="gold"
                icon="add"
                label={t('circlesCreate')}
                onPress={() => router.push('/circles/new')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button icon="enter-outline" label={t('circlesJoin')} onPress={() => router.push('/circles/join')} />
            </View>
          </View>

          {circles.isPending ? (
            <ActivityIndicator color={p.accent} style={{ marginTop: spacing.lg }} />
          ) : circles.isError ? (
            <View style={{ gap: spacing.sm }}>
              <T secondary style={{ textAlign: 'center' }}>
                {t('circlesLoadFailed')}
              </T>
              <ErrorLine error={circles.error} />
              <Button quiet label={t('retry')} onPress={() => void circles.refetch()} />
            </View>
          ) : circles.data.length === 0 ? (
            <Note icon="people-outline">{t('circlesNone')}</Note>
          ) : (
            <View style={{ gap: spacing.md }}>
              {circles.data.map((c) => (
                <CircleRow key={c.id} item={c} today={today} />
              ))}
            </View>
          )}
        </>
      )}
    </JourneyPage>
  );
}

function CircleRow({ item, today }: { item: CircleListItem; today: string }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const ramadanOn =
    item.kind === 'ramadan' && item.startDay && item.endDay && today >= item.startDay && today <= item.endDay;
  const mine = [...item.myOpen, ...item.myDone].sort((a, b) => a - b);
  return (
    <Card
      onPress={() => router.push({ pathname: '/circles/[id]', params: { id: item.id } })}
      accessibilityLabel={item.name}
      style={{ gap: spacing.sm }}
    >
      <View style={{ flexDirection: row, alignItems: 'center', gap: spacing.md }}>
        <View style={[styles.icon, { backgroundColor: p.surfaceMuted }]}>
          <Ionicons name={CIRCLE_KIND_ICON[item.kind]} size={20} color={p.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>{t(item.kind === 'ramadan' ? 'circleRamadan' : 'circleKhatam')}</Eyebrow>
          <T variant="title" numberOfLines={1} style={{ textAlign: align }}>
            {item.name}
          </T>
        </View>
        <T variant="label" color={p.accent}>
          {fill(t('circleListDone'), { n: item.juzDone })}
        </T>
      </View>
      <ProgressBar value={item.juzDone / 30} />
      <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 6 }}>
        <Pill
          icon="people-outline"
          label={item.memberCount === 1 ? t('circleOneMember') : fill(t('circleMembers'), { n: item.memberCount })}
        />
        {item.round > 1 ? <Pill icon="repeat" label={fill(t('circleRound'), { n: item.round })} /> : null}
        {mine.length ? (
          <Pill tone="gold" icon="book-outline" label={fill(t('circleListYours'), { list: mine.join(', ') })} />
        ) : null}
        {ramadanOn ? (
          <Pill
            icon={item.meCheckedIn ? 'checkmark-circle' : 'ellipse-outline'}
            label={fill(t('circleListToday'), { n: `${item.checkedInToday}/${item.memberCount}` })}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: spacing.lg, overflow: 'hidden', gap: spacing.sm },
  icon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
