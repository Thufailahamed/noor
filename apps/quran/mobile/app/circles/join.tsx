import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import { spacing } from '@noor/design-system';
import { inviteCodeSchema } from '@noor/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { CircleError, joinCircle } from '../../src/circles';
import { ErrorLine, Field, SignInPrompt } from '../../src/circle-ui';

import { useStore, useT } from '../../src/store';
import { Button } from '../../src/ui';

/** Reached from the Circles screen, or from an invite link: noor://circles/join?code=K7QM3XPA. */
export default withJourneyTheme(JoinCircle);

function JoinCircle() {
  const t = useT();
  const params = useLocalSearchParams<{ code?: string }>();
  const account = useStore((s) => s.account);
  const savedName = useStore((s) => s.circleName);
  const code = useRef(params.code ?? '');
  const displayName = useRef(savedName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const join = async () => {
    const parsed = inviteCodeSchema.safeParse(code.current);
    const me = displayName.current.trim();
    if (!parsed.success || !me) return setError(new CircleError(parsed.success ? 'invalid' : 'not_found'));
    setBusy(true);
    setError(null);
    try {
      const detail = await joinCircle(parsed.data, me);
      router.replace({ pathname: '/circles/[id]', params: { id: detail.circle.id } });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circleJoinTitle')} fallback="/circles">
      {!account ? (
        <SignInPrompt />
      ) : (
        <View style={{ gap: spacing.md }}>
          <Field
            label={t('circleCode')}
            hint={t('circleCodeHint')}
            defaultValue={params.code ?? ''}
            placeholder="K7QM-3XPA"
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={12}
            onChangeText={(v) => (code.current = v)}
            style={{ fontSize: 22, letterSpacing: 3, textAlign: 'center' }}
            returnKeyType="next"
          />
          <Field
            label={t('circleYourName')}
            hint={t('circleYourNameHint')}
            defaultValue={savedName}
            maxLength={40}
            textContentType="nickname"
            onChangeText={(v) => (displayName.current = v)}
            onSubmitEditing={(e) => {
              displayName.current = e.nativeEvent.text;
              void join();
            }}
            returnKeyType="done"
          />
          <ErrorLine error={error} />
          <Button
            tone="gold"
            icon={busy ? undefined : 'enter-outline'}
            label={busy ? '…' : t('circleJoinButton')}
            onPress={() => (busy ? undefined : void join())}
          />
        </View>
      )}
    </JourneyPage>
  );
}
