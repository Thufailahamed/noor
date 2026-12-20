import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { AppreciationArt, CategoryCover, Icon, InteractionArt, PressableScale, Row, Section, Stack, StationeryArt, Text, useTheme } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { api } from '../../lib/api';

/** Virtual-home gateway: object interaction points come from the server catalog, never hardcoded in the renderer. */
export function ConnectionSpots() {
  const { colors, tap } = useTheme();
  const q = useQuery({ queryKey: ['homeActions'], queryFn: api.connection.homeActions, staleTime: 60_000 });
  const actions = q.data?.actions ?? [];
  const pinned = q.data?.featuredAppreciations ?? [];
  if (!actions.length && !pinned.length) return null;
  return (
    <View style={{ gap: space.xs }}>
      <Section title={t('connection.homeSpots')} subtitle={t('connection.homeSpotsHint')}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {actions.map((a) => (
            <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${a.label}. ${a.description}`} onPress={() => { tap(); router.push(a.route as never); }} style={{ width: 112 }}>
              <Stack gap={space.xs} style={[styles.spot, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {a.actionKey === 'letters' || a.actionKey === 'studio' || a.actionKey === 'keepsakes' ? <StationeryArt stationeryKey={a.actionKey === 'studio' ? 'classic-romance' : 'soft-blossom'} variant="envelope" width={104} height={84} />
                  : a.actionKey === 'gifts' ? <InteractionArt interactionKey="flower" size={68} />
                    : a.actionKey === 'appreciations' ? <AppreciationArt width={104} height={68} />
                      : a.actionKey === 'together' || a.actionKey === 'journeys' ? <InteractionArt interactionKey="hug-comfort" size={68} />
                        : <CategoryCover category={a.actionKey === 'question' ? 'love' : a.actionKey === 'memories' || a.actionKey === 'recap' ? 'memories' : a.actionKey === 'reflections' ? 'deep' : 'growth'} width={104} height={68} />}
                <Text variant="caption" weight="semibold" center numberOfLines={2}>{a.label}</Text>
              </Stack>
            </PressableScale>
          ))}
        </ScrollView>
        {pinned.length ? (
          <Row gap={space.sm} style={[styles.board, { backgroundColor: colors.rewardSoft }]}>
            <AppreciationArt width={76} height={58} accent={colors.reward} />
            <Stack gap={2} style={{ flex: 1 }}>
              <Row gap={space.xs}><Icon name="pin" size={13} color={colors.reward} /><Text variant="caption" weight="semibold" color={colors.reward}>{t('connection.appreciationPinned')}</Text></Row>
              <Text variant="small" numberOfLines={2}>“{pinned[0]!.body}”</Text>
            </Stack>
          </Row>
        ) : null}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  spot: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xs, alignItems: 'center', gap: 6, minHeight: 120, justifyContent: 'flex-start' },
  board: { borderRadius: radius.lg, padding: space.sm, alignItems: 'center', flexDirection: 'row', gap: space.sm },
});
