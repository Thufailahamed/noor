/**
 * Playback of one surah at a time. The player lives in a provider at the root of the app, so recitation keeps
 * playing when the reader is closed. `useRecitation(surah)` gives a screen its view of that one player: it is
 * active only while this surah is the one playing.
 */
import { ayahAt } from '@noor/quran-content';
import { track } from './analytics/service';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { loadSurahAudio, type Playable } from './audio';
import { useQuran } from './quran';
import { useStore } from './store';
import { DownloadError, type DownloadFailure } from './translations';

export const RATES = [0.75, 1, 1.25, 1.5];
export const REPEAT_TIMES = [0, 1, 2, 3, 5, 7, 10];

export interface Loop {
  from: number;
  to: number;
  /** 0 means until stopped. */
  times: number;
  count: number;
}

type Session = Playable & { reciter: number; surah: number };

function useEngine() {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const reciter = useStore((s) => s.reciter);
  const rate = useStore((s) => s.rate);
  const [session, setSession] = useState<Session | null>(null);
  /** The surah being played or loaded. Set before the file arrives. */
  const [target, setTarget] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<DownloadFailure | null>(null);
  /** Repeat an ayah or a range. times 0 repeats until stopped; count is how many times it has played. */
  const [loop, setLoopState] = useState<Loop | null>(null);
  const restarting = useRef(false);
  /** The ayah to start from once the file has loaded. */
  const pending = useRef<number | null>(null);
  const request = useRef(0);

  useEffect(() => {
    // doNotMix is required for the lock screen controls to attach to this player.
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
  }, []);

  const quran = useQuran().data;

  const startAt = useCallback(
    (ayah: number, timings: Playable['timings']) => {
      // The first ayah starts at zero, so the opening basmalah is heard.
      const ms = ayah > 1 ? (timings?.[ayah - 1]?.[0] ?? 0) + 10 : 0;
      void player.seekTo(ms / 1000, 0, 0).then(() => {
        player.play();
        player.setPlaybackRate(useStore.getState().rate);
      });
    },
    [player],
  );

  const stop = useCallback(() => {
    request.current++;
    pending.current = null;
    player.pause();
    setSession(null);
    setTarget(null);
    setLoading(false);
    setFailure(null);
    setLoopState(null);
  }, [player]);

  // Another reciter: what is loaded no longer applies.
  useEffect(() => {
    stop();
  }, [reciter?.id, stop]);

  useEffect(() => {
    if (status.isLoaded && session && pending.current !== null) {
      const ayah = pending.current;
      pending.current = null;
      startAt(ayah, session.timings);
    }
  }, [status.isLoaded, session, startAt]);

  // Loading ends when the player reports playing, so the bar never shows "play" in the gap after the file loads.
  useEffect(() => {
    // session is null while the next file is fetched, when the previous surah may still report playing.
    if (status.playing && loading && session !== null && pending.current === null) setLoading(false);
  }, [status.playing, loading, session]);

  const fail = useCallback(() => {
    stop();
    setFailure('offline');
  }, [stop]);

  // Only a new error counts: a retry still carries the previous attempt's until the new file loads.
  const lastError = useRef<string | null>(null);
  useEffect(() => {
    if (status.error && status.error !== lastError.current) fail();
    lastError.current = status.error;
  }, [status.error, fail]);

  const lastTick = useRef<number | null>(null);
  const pendingSeconds = useRef(0);

  const flushListening = useCallback(() => {
    if (lastTick.current !== null) {
      pendingSeconds.current += (Date.now() - lastTick.current) / 1000;
      lastTick.current = null;
    }
    const whole = Math.floor(pendingSeconds.current);
    if (whole > 0) {
      pendingSeconds.current -= whole;
      useStore.getState().recordAudioSeconds(whole);
    }
  }, []);

  useEffect(() => {
    if (!status.playing) {
      flushListening();
      return;
    }
    lastTick.current = Date.now();
    const timer = setInterval(() => {
      if (lastTick.current !== null) {
        pendingSeconds.current += (Date.now() - lastTick.current) / 1000;
        lastTick.current = Date.now();
        const whole = Math.floor(pendingSeconds.current);
        if (whole >= 5) {
          pendingSeconds.current -= whole;
          useStore.getState().recordAudioSeconds(whole);
        }
      }
    }, 5000);
    return () => {
      clearInterval(timer);
      flushListening();
    };
  }, [status.playing, flushListening]);

  // A file that never loads, with no new error reported, must not spin for ever.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(fail, 20_000);
    return () => clearTimeout(timer);
  }, [loading, fail]);

  const ms = status.currentTime * 1000;
  const heard = session?.timings && !loading ? ayahAt(session.timings, ms) : null;
  // A single ayah on repeat keeps its number even in the gap before it starts again.
  const ayah = loop && loop.from === loop.to && heard !== null ? loop.from : heard;

  useEffect(() => {
    const end = loop ? session?.timings?.[loop.to - 1] : undefined;
    if (!loop || !end) return;
    const atEnd = status.didJustFinish || (status.playing && ms >= end[1] - 60);
    if (!atEnd) {
      restarting.current = false;
      return;
    }
    if (restarting.current) return;
    restarting.current = true;
    const played = loop.count + 1;
    if (loop.times !== 0 && played >= loop.times) {
      player.pause();
      setLoopState(null);
      return;
    }
    setLoopState({ ...loop, count: played });
    startAt(loop.from, session!.timings);
  }, [loop, session, ms, status.playing, status.didJustFinish, startAt, player]);

  // Lock screen and notification card: on while a surah is loaded, with the surah, ayah and reciter shown.
  const sessionLoaded = session !== null && status.isLoaded;
  const playingSurah = session?.surah ?? null;
  const surahName = playingSurah !== null ? quran?.surahs[playingSurah - 1]?.nameSimple : undefined;
  const lockTitle = playingSurah === null ? '' : `${surahName ?? playingSurah}${ayah ? ` · ${playingSurah}:${ayah}` : ''}`;
  const lockArtist = reciter?.name;
  const lockActive = useRef(false);
  useEffect(() => {
    if (!sessionLoaded) {
      if (lockActive.current) {
        lockActive.current = false;
        player.setActiveForLockScreen(false);
      }
      return;
    }
    const metadata = { title: lockTitle, artist: lockArtist, albumTitle: 'NOOR' };
    if (lockActive.current) return player.updateLockScreenMetadata(metadata);
    lockActive.current = true;
    player.setActiveForLockScreen(true, metadata);
  }, [sessionLoaded, lockTitle, lockArtist, player]);

  const play = useCallback(
    async (surah: number, from: number, loopOnce = false, range?: Omit<Loop, 'count'>) => {
      if (!reciter) return;
      const same = session?.surah === surah && session.reciter === reciter.id;
      setFailure(null);
      setLoopState((l) => {
        if (range) return { ...range, count: 0 };
        if (loopOnce) return { from, to: from, times: 0, count: 0 };
        // A loop does not follow the reader into another surah.
        if (!same) return null;
        // A single ayah on repeat follows the reader to another ayah; a range ends when they leave it.
        if (l && l.from === l.to) return { ...l, from, to: from, count: 0 };
        if (l && from >= l.from && from <= l.to) return l;
        return null;
      });
      setTarget(surah);
      if (same && status.isLoaded) {
        startAt(from, session.timings);
        return;
      }
      // Another surah: drop what is loaded so its start cannot be mistaken for the new file's.
      player.pause();
      setSession(null);
      const mine = ++request.current;
      setLoading(true);
      try {
        const audio = await loadSurahAudio(reciter.id, surah);
        if (mine !== request.current) return;
        pending.current = from;
        player.replace({ uri: audio.uri });
        setSession({ ...audio, reciter: reciter.id, surah });
        track('audio_played', { reciter: reciter.id, saved: audio.uri.startsWith('file:') });
      } catch (error) {
        if (mine !== request.current) return;
        setLoading(false);
        setFailure(error instanceof DownloadError ? error.reason : 'storage');
      }
    },
    [reciter, session, status.isLoaded, startAt, player],
  );

  const toggle = () => {
    if (!session) return;
    if (status.playing) return player.pause();
    if (status.duration > 0 && status.currentTime >= status.duration - 0.2) return startAt(1, session.timings);
    player.play();
    player.setPlaybackRate(rate);
  };

  const cycleRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    useStore.getState().update({ rate: next });
    if (status.playing) player.setPlaybackRate(next);
  };

  return {
    target,
    session,
    loading,
    failure,
    playing: status.playing,
    ayah,
    loop,
    setLoopState,
    rate,
    play,
    toggle,
    stop,
    cycleRate,
  };
}

type Engine = ReturnType<typeof useEngine>;

const EngineContext = createContext<Engine | null>(null);

/** Screens currently showing their own player bar, by surah. The mini player stays hidden for those. */
export const useAttached = create<{ counts: Record<number, number>; change: (surah: number, by: 1 | -1) => void }>((set) => ({
  counts: {},
  change: (surah, by) => set((s) => ({ counts: { ...s.counts, [surah]: Math.max(0, (s.counts[surah] ?? 0) + by) } })),
}));

export function RecitationProvider({ children }: { children: ReactNode }) {
  const engine = useEngine();
  return <EngineContext.Provider value={engine}>{children}</EngineContext.Provider>;
}

/** The app-wide player, for the mini player. */
export function useRecitationEngine(): Engine {
  const engine = useContext(EngineContext);
  if (!engine) throw new Error('RecitationProvider is missing');
  return engine;
}

export function useRecitation(surah: number) {
  const e = useRecitationEngine();
  const { change } = useAttached.getState();
  useEffect(() => {
    change(surah, 1);
    return () => change(surah, -1);
  }, [surah, change]);

  // Only the surah that is playing is active here; the same player serves every screen.
  const mine = e.target === surah;
  const ayah = mine ? e.ayah : null;
  return {
    active: mine && (e.session !== null || e.loading || e.failure !== null),
    loading: mine && e.loading,
    failure: mine ? e.failure : null,
    playing: mine && e.playing,
    timed: mine && Boolean(e.session?.timings),
    loaded: mine && e.session !== null,
    ayah,
    repeating: mine && e.loop !== null,
    loop: mine ? e.loop : null,
    setLoop: (next: Omit<Loop, 'count'> | null) => {
      if (!next) return mine ? e.setLoopState(null) : undefined;
      void e.play(surah, next.from, false, next);
    },
    rate: e.rate,
    play: (from: number, loop = false, range?: Omit<Loop, 'count'>) => e.play(surah, from, loop, range),
    toggle: () => (mine && e.session ? e.toggle() : void e.play(surah, 1)),
    stop: e.stop,
    cycleRate: e.cycleRate,
    toggleRepeat: () => {
      if (!mine) return;
      e.setLoopState((l) => (l === null && ayah !== null ? { from: ayah, to: ayah, times: 0, count: 0 } : null));
    },
  };
}

/** Whether the player has something to show outside the reader. */
export function useMiniPlayerState() {
  const e = useRecitationEngine();
  const attached = useAttached((s) => (e.target !== null ? (s.counts[e.target] ?? 0) : 0));
  const visible = e.target !== null && (e.session !== null || e.loading) && e.failure === null && attached === 0;
  return { visible, engine: e };
}
