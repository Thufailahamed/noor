/** The year's seasons, soonest first. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { hijriLabel, useHijri, usePlaceToday } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import { useSeasonText } from '../../../src/wave/hooks';
import { waveScreen } from '../../../src/wave/screen';
import { seasonsByDate } from '../../../src/wave/seasons';
import { IdentityMark, NavRow, WavePage } from '../../../src/wave/ui';
import { SEASON_ICON, MoonNote } from '../../../src/wave/season-parts';

function Seasons() {
  const t = useT();
  const language = useStore((s) => s.language);
  const convert = useHijri();
  const today = usePlaceToday();
  const { countdown, dates } = useSeasonText();
  const list = seasonsByDate(convert, today);
  return (
    <WavePage title={t('waveSeasons')} lead={hijriLabel(convert, today, language)}>
      <View>
        {list.map(({ page, event }, i) => (
          <NavRow
            key={page.id}
            lead={<IdentityMark identity={page.identity} icon={SEASON_ICON[page.id]} />}
            title={t(page.name)}
            detail={`${countdown(event)} · ${dates(event)}`}
            onPress={() => router.push({ pathname: '/wave/seasons/[id]', params: { id: page.id } })}
            last={i === list.length - 1}
          />
        ))}
      </View>
      <MoonNote />
    </WavePage>
  );
}

export default waveScreen(Seasons, 'seasons');
