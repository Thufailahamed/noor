/** One season: when it comes, its waves, and the NOOR screens that belong to it. */
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { hijriLabel, useFormatTime, useHijri, useNow, usePlaceToday, usePrayerDay } from '../../../src/life';
import { countdownText } from '../../../src/life-ui';
import { useStore, useT } from '../../../src/store';
import { waveById } from '../../../src/wave/catalog';
import { waveEnabled } from '../../../src/wave/flags';
import { digits, useScheduler, useSeasonText } from '../../../src/wave/hooks';
import { WaveRow } from '../../../src/wave/parts';
import { waveScreen } from '../../../src/wave/screen';
import { MoonNote } from '../../../src/wave/season-parts';
import { nextSeason, seasonById, type SeasonPage } from '../../../src/wave/seasons';
import { IDENTITY, wave } from '../../../src/wave/tokens';
import { NavRow, Notice, Row, SectionTitle, useArabic, W, WavePage } from '../../../src/wave/ui';

function Season() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const page = seasonById(id);
  return page ? (
    <SeasonDetails page={page} />
  ) : (
    <WavePage title={t('waveSeasons')} fallback="/wave/seasons">
      <Notice>{t('waveNotFound')}</Notice>
    </WavePage>
  );
}

function SeasonDetails({ page }: { page: SeasonPage }) {
  const t = useT();
  const language = useStore((s) => s.language);
  const now = useNow(30_000);
  const today = usePlaceToday();
  const convert = useHijri();
  const scheduler = useScheduler();
  const event = nextSeason(page, convert, today);
  const { countdown, dates } = useSeasonText();
  const waves = page.waves.flatMap((id) => waveById(id) ?? []);
  return (
    <WavePage title={t(page.name)} lead={t(page.about)} identity={page.identity} fallback="/wave/seasons">
      <View style={{ gap: 2 }}>
        <W as="title" color={IDENTITY[page.identity].accent}>
          {countdown(event)}
        </W>
        <W>{hijriLabel(convert, event.from, language)}</W>
        <W as="support" color={wave.secondary}>
          {dates(event)}
        </W>
      </View>
      {event.ongoing && page.countdown ? <SunCountdown to={page.countdown} day={today} /> : null}
      {waveEnabled('worshipWaves') ? (
        <View>
          <SectionTitle>{t('waveSeasonWaves')}</SectionTitle>
          {waves.map((w, i) => (
            <WaveRow key={w.id} wave={w} availability={scheduler.availability(w, now)} now={now} last={i === waves.length - 1} />
          ))}
        </View>
      ) : null}
      <View>
        <SectionTitle>{t('waveSeasonInNoor')}</SectionTitle>
        {page.links.map((l) => (
          <NavRow key={l.label} icon="open-outline" title={t(l.label)} onPress={() => router.push(l.href)} />
        ))}
        {waveEnabled('lanternCircles') ? (
          <NavRow icon="bonfire-outline" title={t('waveSeasonCircle')} tag={t('wavePreview')} onPress={() => router.push({ pathname: '/wave/circles/new', params: { type: 'ramadan-family' } })} />
        ) : null}
        {waveEnabled('premiumThemes') ? <NavRow icon="planet-outline" title={t('waveSeasonTheme')} onPress={() => router.push('/wave/themes')} last /> : null}
      </View>
      <MoonNote />
    </WavePage>
  );
}

/** Today's countdown to Fajr or Maghrib, during the season and only while it is still ahead. */
function SunCountdown({ to, day }: { to: 'fajr' | 'maghrib'; day: string }) {
  const t = useT();
  const now = useNow(1000);
  const arabic = useArabic();
  const time = useFormatTime();
  const at = usePrayerDay(day)?.[to];
  if (!at || at <= now) return null;
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <W as="card">{`${t(to === 'fajr' ? 'waveSeasonUntilFajr' : 'waveSeasonUntilMaghrib')} · ${time(at)}`}</W>
      <W as="section" color={wave.goldLight} style={{ fontVariant: ['tabular-nums'] }}>
        {digits(countdownText(now, at), arabic)}
      </W>
    </Row>
  );
}

export default waveScreen(Season, 'seasons');
