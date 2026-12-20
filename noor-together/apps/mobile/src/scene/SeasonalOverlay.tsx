/** Cosmetic seasonal decorations layered over the shared virtual home stage. Never blocks touches. */
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { SeasonalDecorLayer } from '../features/deen/v2-art';

export function SeasonalStageOverlay() {
  const seasons = useQuery({ queryKey: ['deen', 'seasonal-home'], queryFn: api.deen.seasonalHome, staleTime: 60_000, retry: false });
  const selected = seasons.data?.selected;
  if (!selected?.enabled || !selected.themeKey) return null;
  const theme = seasons.data?.themes.find((t) => t.key === selected.themeKey);
  if (!theme) return null;
  const disabled = new Set(selected.disabledItemKeys ?? []);
  const items = theme.items.filter((i) => !disabled.has(i.key)).map((i) => ({ key: i.key, artKey: i.artKey, slot: i.slot }));
  return <SeasonalDecorLayer items={items} opacity={0.96} />;
}
