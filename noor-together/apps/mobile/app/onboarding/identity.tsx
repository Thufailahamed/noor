/**
 * Relationship role and personal theme. The role is optional, chosen by the person and never inferred; it only sets
 * the default theme and how this person's answers are coloured. Either spouse can choose either theme.
 */
import { radius, space, themeColors, type PaletteName, type SpouseRole } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, Icon, Loading, Row, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { OnboardingProgress } from '../../src/features/onboarding-progress';
import { ThemePreview } from '../../src/features/theme-preview';
import { useMe, usePreferences } from '../../src/lib/hooks';

const roles: { value: SpouseRole | null; key: string; icon: string }[] = [
  { value: 'husband', key: 'husband', icon: 'man-outline' }, { value: 'wife', key: 'wife', icon: 'woman-outline' }, { value: null, key: 'unsaid', icon: 'remove-circle-outline' },
];

export default function Identity() {
  const me = useMe().data;
  const save = usePreferences();
  const { colors, palette, scheme, tap } = useTheme();
  if (!me) return <Screen><Loading /></Screen>;
  const role = me.preferences.role;
  const chooseRole = (value: SpouseRole | null) => save.mutate({ role: value });
  const next = () => router.push(me.couple?.status === 'paired' ? '/onboarding/notifications' : '/onboarding/relationship');
  return (
    <Screen header={<OnboardingProgress step={2} />} title={t('onboarding.identity.title')} subtitle={t('onboarding.identity.body')} onBack={() => router.back()}
      footer={<Button label={t('common.continue')} onPress={next} />}>
      <Stack gap={space.sm}>
        <Text variant="heading">{t('onboarding.identity.roleTitle')}</Text>
        <View accessibilityRole="radiogroup" style={{ gap: space.xs }}>
          {roles.map((r) => {
            const on = role === r.value;
            return (
              <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t(`onboarding.identity.${r.key}`)}
                onPress={() => { tap(); chooseRole(r.value); }}
                style={[styles.option, { borderColor: on ? colors.primary : colors.border, borderWidth: on ? 2 : 1.5, backgroundColor: on ? colors.primarySoft : colors.surface }]}>
                <View style={[styles.optionIcon, { backgroundColor: on ? colors.surface : colors.surfaceMuted }]}><Icon name={r.icon} color={on ? colors.primaryText : colors.textMuted} /></View>
                <Text weight="semibold" style={{ flex: 1 }}>{t(`onboarding.identity.${r.key}`)}</Text>
                {on ? <Icon name="checkmark-circle" color={colors.primaryText} /> : null}
              </Pressable>
            );
          })}
        </View>
        <Text variant="small" muted>{t('onboarding.identity.roleNote')}</Text>
      </Stack>
      <Stack gap={space.sm}>
        <Text variant="heading">{t('onboarding.identity.themeTitle')}</Text>
        <Row gap={space.sm} align="stretch">
          {(['ocean', 'rose'] as PaletteName[]).map((p) => (
            <ThemePreview key={p} palette={p} colors={themeColors(scheme, 'default', p)} selected={palette === p} onPress={() => save.mutate({ palette: p })} />
          ))}
        </Row>
        <Text variant="small" muted>{t('onboarding.identity.themeNote')}</Text>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, borderRadius: radius.lg, paddingHorizontal: space.md },
  optionIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
