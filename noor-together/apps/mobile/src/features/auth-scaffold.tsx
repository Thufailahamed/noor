/** Shared layout for sign-in, registration, reset and verification. */
import { space } from '@noor-together/design-tokens';
import { Appear, Panorama, Illustration, Screen, Stack, Text, type IllustrationName } from '@noor-together/ui';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

export function AuthScaffold({ art, title, subtitle, children, footer, onBack = () => router.back(), action, step }: {
  art: IllustrationName; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; onBack?: (() => void) | null; action?: ReactNode; step?: string;
}) {
  return (
    <Screen onBack={onBack ?? undefined} action={action} footer={footer}>
      <Appear><Stack gap={space.sm} style={{ alignItems: 'center' }}>
        {art === 'pairing' || art === 'together' ? <Panorama name="together" /> : art === 'mail' ? <Panorama name="mail" /> : <Illustration name={art} width={140} />}
        {step ? <Text variant="label" muted center>{step}</Text> : null}
        <Text variant="display" center>{title}</Text>
        {subtitle ? <Text muted center style={{ maxWidth: 360 }}>{subtitle}</Text> : null}
      </Stack></Appear>
      <Appear index={2}><Stack gap={space.md}>{children}</Stack></Appear>
    </Screen>
  );
}
