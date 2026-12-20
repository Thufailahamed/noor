import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { IconButton, Row, Stack, Text } from './primitives';
import { useTheme } from './theme';

const pad = (n: number) => String(n).padStart(2, '0');

export function Calendar({ selected, onSelect, marked = [], yearSteps }: {
  selected?: string | null; onSelect?: (date: string) => void; marked?: string[]; yearSteps?: boolean;
}) {
  const { colors, tap } = useTheme();
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const [view, setView] = useState(() => {
    const d = selected ? new Date(`${selected}T00:00:00Z`) : new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });
  const move = (months: number) => {
    const d = new Date(Date.UTC(view.year, view.month + months, 1));
    setView({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  };
  const lead = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
  const count = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  return (
    <Stack gap={space.xs}>
      <Row style={{ justifyContent: 'space-between' }}>
        {yearSteps ? <IconButton icon="play-back" label={String(view.year - 1)} onPress={() => move(-12)} /> : null}
        <IconButton icon="chevron-back" label={t('common.previousMonth')} onPress={() => move(-1)} />
        <Text variant="cardTitle" center style={{ flex: 1 }}>{formatDate(`${view.year}-${pad(view.month + 1)}-01`, { month: 'long', year: 'numeric' })}</Text>
        <IconButton icon="chevron-forward" label={t('common.nextMonth')} onPress={() => move(1)} />
        {yearSteps ? <IconButton icon="play-forward" label={String(view.year + 1)} onPress={() => move(12)} /> : null}
      </Row>
      <View style={{ flexDirection: 'row', backgroundColor: colors.feature.calendar, borderRadius: radius.sm, paddingVertical: space.xs }}>
        {Array.from({ length: 7 }, (_, i) => (
          <Text key={i} variant="caption" muted center style={{ width: `${100 / 7}%` }}>{formatDate(`2023-01-0${i + 1}`, { weekday: 'narrow' })}</Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((day, i) => {
          const date = day ? `${view.year}-${pad(view.month + 1)}-${pad(day)}` : '';
          const on = date !== '' && date === selected;
          const isToday = date === today;
          const mark = date !== '' && marked.includes(date);
          return (
            <Pressable key={i} disabled={!day || !onSelect} accessibilityRole="button" accessibilityLabel={day ? formatDate(date) : undefined}
              accessibilityState={{ selected: on }} onPress={() => { tap(); onSelect?.(date); }} style={{ width: `${100 / 7}%`, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: '94%', maxWidth: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.action : 'transparent',
                borderWidth: isToday && !on ? 1.5 : 0, borderColor: colors.primary }}>
                <Text variant="small" weight={on || isToday ? 'bold' : 'regular'} color={on ? colors.textOnPrimary : colors.text}>{day ?? ''}</Text>
              </View>
              {mark ? <View style={{ position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: on ? colors.textOnPrimary : colors.primaryText }} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Stack>
  );
}
