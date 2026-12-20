import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, DateField, Icon, Panorama, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { OnboardingProgress } from '../../src/features/onboarding-progress';
import { api } from '../../src/lib/api';
import { useAction, useMe } from '../../src/lib/hooks';

export default function Relationship() {
  const canGoBack = useCanGoBack();
  const me = useMe().data;
  const { colors, tap } = useTheme();
  const [date, setDate] = useState<string | null>(null);
  const create = useAction(async () => {
    if (!me?.couple) await api.couple.create(date);
  }, { invalidate: [['me'], ['pairing']], onDone: () => router.push('/onboarding/invite') });
  return (
    <Screen header={me?.onboardedAt ? undefined : <OnboardingProgress step={3} />} title={t('onboarding.relationship.title')} subtitle={t('onboarding.relationship.body')}
      onBack={canGoBack ? () => router.back() : undefined}
      footer={me?.onboardedAt ? undefined : <Button label={t('onboarding.relationship.later')} variant="tertiary" onPress={() => router.push('/onboarding/notifications')} />}>
      <Panorama name="together" />
      <View style={[styles.choice, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Stack gap={4}>
          <Text variant="heading">{t('onboarding.relationship.createTitle')}</Text>
          <Text variant="small" muted>{t('onboarding.relationship.createBody')}</Text>
        </Stack>
        {me?.couple ? null : <DateField label={t('fields.weddingDate')} value={date} onChange={setDate} />}
        <Button label={t('onboarding.relationship.create')} icon="home-outline" loading={create.isPending} onPress={() => create.mutate(undefined)} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.relationship.join')} onPress={() => { tap(); router.push('/onboarding/join'); }}
        style={({ pressed }) => [styles.choice, styles.row, { backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderColor: colors.border }]}>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><Icon name="key-outline" color={colors.accent} /></View>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="cardTitle">{t('onboarding.relationship.join')}</Text>
          <Text variant="small" muted>{t('onboarding.relationship.joinBody')}</Text>
        </Stack>
        <Icon name="chevron-forward" size={18} color={colors.textSubtle} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  choice: { borderRadius: radius.xl, borderWidth: 1.5, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', padding: space.md },
  icon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
