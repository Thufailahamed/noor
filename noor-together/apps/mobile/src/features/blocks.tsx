/** Shared layouts for module screens. */
import { t } from '@noor-together/localization';
import { space } from '@noor-together/design-tokens';
import { Button, ComingSoon, EmptyState, ListGroup, ListRow, Pill, Row, Stack, Surface, Text, TextField } from '@noor-together/ui';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

export const Empty = ({ id, icon, compact }: { id: string; icon: string; compact?: boolean }) => (
  <EmptyState icon={icon} compact={compact} title={t(`screens.${id}.emptyTitle`)} body={t(`screens.${id}.emptyBody`)} />
);

export const Links = ({ module, items, title }: { module: string; items: [screen: string, icon: string][]; title?: string }) => (
  <ListGroup title={title}>
    {items.map(([screen, icon]) => (
      <ListRow key={screen} icon={icon} title={t(`screens.${module}.${screen}.title`)} subtitle={t(`screens.${module}.${screen}.intro`)} onPress={() => router.push(`/${module}/${screen}`)} />
    ))}
  </ListGroup>
);

/** Fixtures appear only in development builds and are always labelled. */
export const Sample = ({ children }: { children: ReactNode }) =>
  __DEV__ ? <Stack><Pill label={t('common.sample')} tone="rewardSoft" icon="flask-outline" />{children}</Stack> : null;

/** A form whose submit stays disabled until the feature exists, so nothing appears saved that is not. */
export function DraftForm({ fields, children }: { fields: string[]; children?: ReactNode }) {
  return (
    <Surface style={{ gap: space.sm }}>
      <Row gap={space.xs}><ComingSoon /></Row>
      <Text variant="small" muted>{t('common.draftNote')}</Text>
      {fields.map((f) => <TextField key={f} label={t(`fields.${f}`)} multiline={f === 'message' || f === 'note'} />)}
      {children}
      <Button label={t('common.save')} disabled accessibilityHint={t('common.draftNote')} />
    </Surface>
  );
}
