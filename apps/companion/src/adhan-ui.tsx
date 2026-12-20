/** Pieces shared by the alert settings and the adhan screen. */
import type { PrayerName } from '@noor/lifestyle';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useState } from 'react';
import { soundById } from './adhan-sounds';
import type { AdhanSoundId } from './store';
import type { IconName } from './ui';

export const PRAYER_ICON: Record<PrayerName, IconName> = {
  fajr: 'partly-sunny-outline',
  sunrise: 'sunny-outline',
  dhuhr: 'sunny-outline',
  asr: 'cloudy-outline',
  maghrib: 'cloudy-night-outline',
  isha: 'moon-outline',
};

export const PRAYER_ARABIC: Record<PrayerName | 'jumuah', string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  jumuah: 'الجمعة',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

/** Plays one alert sound at a time inside the app, for previews and the adhan screen. */
export function useAlertSound() {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<AdhanSoundId | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true });
  }, []);
  useEffect(() => {
    if (current && status.didJustFinish) setCurrent(null);
  }, [current, status.didJustFinish]);

  const stop = useCallback(() => {
    player.pause();
    setCurrent(null);
  }, [player]);

  /** Plays a sound; `full` uses the complete recording where the notification clip is shorter. */
  const play = useCallback(
    (id: AdhanSoundId, full = false) => {
      const sound = soundById(id);
      const source = (full && sound.full) || sound.asset;
      if (!source) return;
      player.replace(source);
      void player.seekTo(0);
      player.play();
      setCurrent(id);
    },
    [player],
  );

  return { playing: status.playing ? current : null, play, stop };
}
