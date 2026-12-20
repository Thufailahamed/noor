/** Launch: shows the brand only while the session is being read, then routes at once. Nothing waits for animation. */
import { motion, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Atmosphere, Button, ErrorState, LogoMark, Stack, Text, useTheme } from '@noor-together/ui';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { api, errorText } from '../src/lib/api';
import { useMe } from '../src/lib/hooks';
import { nextOnboardingRoute } from '../src/lib/routes';
import { useSession } from '../src/lib/state';

export default function Launch() {
  const { status, pendingCode } = useSession();
  const me = useMe();
  const { colors, reduceMotion } = useTheme();

  if (status === 'out') return <Redirect href="/welcome" />;
  if (status === 'in' && me.data) {
    return <Redirect href={nextOnboardingRoute({ emailVerified: me.data.user.emailVerified, onboarded: Boolean(me.data.onboardedAt), hasCouple: me.data.couple?.status === 'paired', pendingCode })} />;
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: colors.background }}>
      <Atmosphere />
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.large)} style={{ alignItems: 'center', gap: space.md }}>
        <LogoMark size={96} />
        <Stack gap={space.xxs} style={{ alignItems: 'center' }}>
          <Text variant="display" center accessibilityRole="header">{t('app.name')}</Text>
          <Text variant="small" muted center>{t('app.tagline')}</Text>
        </Stack>
      </Animated.View>
      {me.isError ? (
        <Animated.View entering={reduceMotion ? undefined : FadeInDown} style={{ alignSelf: 'stretch', marginTop: space.xl, gap: space.xs }}>
          <ErrorState message={errorText(me.error)} onRetry={() => void me.refetch()} />
          <Button label={t('profile.signOut')} variant="tertiary" onPress={() => void api.auth.logout()} />
        </Animated.View>
      ) : null}
    </View>
  );
}
