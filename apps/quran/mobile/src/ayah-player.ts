/**
 * Memorisation playback from recitations published one file per ayah. Each repeat plays exactly the ayah,
 * with no seeking inside a surah file and no reliance on timings. The files are streamed, never saved.
 */
import type { AyahRecitation } from '@noor/quran-content';
import { useQueryClient } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { claimRecitationFocus, releaseRecitationFocus } from './recitation-focus';
import { useStore } from './store';
import { fetchAyahAudio, useAyahRecitations } from './study-data';

/** Choices for how many times an ayah plays; 0 repeats until stopped. */
export const HIFZ_REPEATS = [1, 3, 5, 7, 10, 0];
/** Mishary Rashid al-Afasy, a common memorisation voice, when the server offers it. */
const PREFERRED_VOICE = 7;

export function pickVoice(list: AyahRecitation[] | undefined, chosen: { id: number } | null) {
  if (!list?.length) return null;
  return list.find((r) => r.id === chosen?.id) ?? list.find((r) => r.id === PREFERRED_VOICE) ?? list[0]!;
}

export function useAyahPlayer(surah: number, ayah: number) {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const client = useQueryClient();
  const language = useStore((s) => s.language);
  const chosen = useStore((s) => s.hifzVoice);
  const times = useStore((s) => s.hifzRepeat);
  const rate = useStore((s) => s.rate);
  const voices = useAyahRecitations(language);
  const voice = pickVoice(voices.data, chosen);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  /** How many times the ayah has finished in this run. */
  const [played, setPlayed] = useState(0);
  const pending = useRef(false);
  const request = useRef(0);
  const finished = useRef(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
  }, []);

  const record = useCallback(() => {
    if (startedAt.current === null) return;
    const seconds = Math.floor((Date.now() - startedAt.current) / 1000);
    startedAt.current = null;
    if (seconds > 0) useStore.getState().recordAudioSeconds(seconds);
  }, []);

  const stop = useCallback(function stopAyah() {
    releaseRecitationFocus(stopAyah);
    request.current++;
    pending.current = false;
    player.pause();
    player.clearLockScreenControls();
    record();
    setActive(false);
    setLoading(false);
    setPlayed(0);
  }, [player, record]);

  // Another ayah or voice: what is loaded no longer applies.
  useEffect(() => stop(), [surah, ayah, voice?.id, stop]);
  useEffect(() => () => releaseRecitationFocus(stop), [stop]);

  useEffect(() => {
    if (status.isLoaded && pending.current) {
      pending.current = false;
      setLoading(false);
      player.setActiveForLockScreen(true, {
        title: `${surah}:${ayah}`,
        artist: voice?.name,
        albumTitle: 'NOOR · Hifz',
      });
      const mine = request.current;
      void player.seekTo(0).then(() => {
        if (mine !== request.current) return;
        player.play();
        player.setPlaybackRate(rate);
        startedAt.current = Date.now();
      }).catch(() => undefined);
    }
  }, [status.isLoaded, player, rate, surah, ayah, voice?.name]);

  // Each time the file ends, count it and play it again until the chosen number is reached.
  useEffect(() => {
    if (!active || !status.didJustFinish) {
      finished.current = false;
      return;
    }
    if (finished.current) return;
    finished.current = true;
    const count = played + 1;
    setPlayed(count);
    if (times !== 0 && count >= times) {
      record();
      player.clearLockScreenControls();
      releaseRecitationFocus(stop);
      setActive(false);
      return;
    }
    const mine = request.current;
    void player.seekTo(0).then(() => { if (mine === request.current) player.play(); }).catch(() => undefined);
  }, [active, status.didJustFinish, played, times, player, record, stop]);

  /** Starts the ayah. Resolves false when no ayah file is available, so the caller can fall back. */
  const play = useCallback(async (): Promise<boolean> => {
    claimRecitationFocus(stop);
    const mine = ++request.current;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
    setLoading(true);
    setActive(true);
    setPlayed(0);
    try {
      const list = voices.data ?? (await voices.refetch()).data;
      const pick = pickVoice(list, chosen);
      if (!pick) throw new Error('no voice');
      const audio = await client.fetchQuery({
        queryKey: ['ayah-audio', pick.id, surah],
        queryFn: () => fetchAyahAudio(pick.id, surah),
        staleTime: 60 * 60_000,
      });
      if (mine !== request.current) return true;
      const url = audio.urls[ayah - 1];
      if (!url) throw new Error('no file');
      pending.current = true;
      player.replace({ uri: url });
      return true;
    } catch {
      if (mine === request.current) {
        releaseRecitationFocus(stop);
        setLoading(false);
        setActive(false);
      }
      return false;
    }
  }, [voices, chosen, client, surah, ayah, player, stop]);

  // A file that never loads must not spin for ever.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(stop, 20_000);
    return () => clearTimeout(timer);
  }, [loading, stop]);

  return {
    voice,
    voices: voices.data ?? [],
    active,
    loading,
    playing: status.playing,
    played,
    times,
    play,
    stop,
  };
}
