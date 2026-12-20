/**
 * Playback of one surah at a time. The player lives in a provider at the root of the app, so recitation keeps
 * playing when the reader is closed. `useRecitation(surah)` gives a screen its view of that one player: it is
 * active only while this surah is the one playing.
 */
import { isValidAyah, ayahAt } from '@noor/quran-content';
import { track } from './analytics/service';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { loadSurahAudio, type Playable } from './audio';
import { claimRecitationFocus, releaseRecitationFocus } from './recitation-focus';
import { useQuran } from './quran';
import { useStore } from './store';
import { advanceQueue, needsTimings, passageEnd, validPassage, queueIdentity, type QueueOptions, type Passage, type Queue } from './immersive/session';
import { useImmersive } from './immersive/preferences';
import { DownloadError, type DownloadFailure } from './translations';

export const RATES = [0.75, 1, 1.25, 1.5];
export const REPEAT_TIMES = [0, 1, 2, 3, 5, 7, 10];
export const SLEEP_MINUTES = [10, 15, 30, 45, 60] as const;
export type SleepChoice = (typeof SLEEP_MINUTES)[number] | 'surah' | null;

const BACKGROUND_AUDIO_MODE = {
  playsInSilentMode: true,
  shouldPlayInBackground: true,
  interruptionMode: 'doNotMix',
} as const;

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
  const [heldPassage, setHeldPassage] = useState<Passage | null>(null);
  /** The surah being played or loaded. Set before the file arrives. */
  const [target, setTarget] = useState<number | null>(null);
  const currentTarget = useRef<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<DownloadFailure | null>(null);
  /** Repeat an ayah or a range. times 0 repeats until stopped; count is how many times it has played. */
  const [loop, setLoopState] = useState<Loop | null>(null);
  const [queue, setQueue] = useState<Queue | null>(null);
  const playbackQueue = useRef<Queue | null>(null);
  const setActiveQueue = useCallback((next: Queue | null) => {
    playbackQueue.current = next;
    setQueue(next);
  }, []);
  const [continuous, setContinuous] = useState(true);
  const [sleepTimer, setSleepTimerState] = useState<SleepChoice>(null);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const restarting = useRef(false);
  const advancing = useRef(false);
  /** The ayah to start from once the file has loaded. */
  const pending = useRef<{ ayah: number; seconds?: number } | null>(null);
  const seekRequest = useRef(0);
  const seeking = useRef(false);
  const request = useRef(0);

  useEffect(() => {
    // doNotMix is required for the lock screen controls to attach to this player.
    void setAudioModeAsync(BACKGROUND_AUDIO_MODE);
  }, []);

  const quran = useQuran().data;

  const startAt = useCallback(
    (ayah: number, timings: Playable['timings'], seconds?: number) => {
      // The first ayah starts at zero, so the opening basmalah is heard.
      const ms = ayah > 1 ? (timings?.[ayah - 1]?.[0] ?? 0) : 0;
      const token = ++seekRequest.current;
      seeking.current = true;
      const resume = seconds !== undefined && Number.isFinite(seconds) && seconds * 1000 >= ms && seconds < player.duration - 0.2;
      void player.seekTo(resume ? seconds : ms / 1000, 0, 0).then(() => {
        if (token !== seekRequest.current) return;
        player.play();
        player.setPlaybackRate(useStore.getState().rate);
      }).catch(() => undefined).finally(() => {
        if (token === seekRequest.current) seeking.current = false;
      });
    },
    [player],
  );

  const stop = useCallback(function stopEngine() {
    releaseRecitationFocus(stopEngine);
    request.current++;
    seekRequest.current++;
    seeking.current = false;
    setActiveQueue(null);
    pending.current = null;
    advancing.current = false;
    player.pause();
    player.clearLockScreenControls();
    setSession(null);
    setHeldPassage(null);
    currentTarget.current = null;
    setTarget(null);
    setLoading(false);
    setFailure(null);
    setLoopState(null);
    setSleepTimerState(null);
    setSleepEndsAt(null);
  }, [player, setActiveQueue]);

  // Another reciter: what is loaded no longer applies.
  useEffect(() => {
    stop();
  }, [reciter?.id, stop]);

  useEffect(() => {
    if (status.isLoaded && player.isLoaded && session && pending.current !== null) {
      const { ayah, seconds } = pending.current;
      pending.current = null;
      startAt(ayah, session.timings, seconds);
    }
  }, [status.isLoaded, session, startAt, player]);

  // Loading ends when the player reports playing, so the bar never shows "play" in the gap after the file loads.
  useEffect(() => {
    // session is null while the next file is fetched, when the previous surah may still report playing.
    if (status.playing && loading && session !== null && pending.current === null) setLoading(false);
  }, [status.playing, loading, session]);

  const fail = useCallback(() => {
    const failedTarget = currentTarget.current;
    stop();
    currentTarget.current = failedTarget;
    setTarget(failedTarget);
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
  // Display the selected ayah through the last playback tick at its exact end boundary.
  const rangeAyah = heldPassage?.to && heard !== null
    ? Math.max(heldPassage.from, Math.min(heard, heldPassage.to))
    : heard;
  const ayah = loop && loop.from === loop.to && rangeAyah !== null ? loop.from : rangeAyah;

  useEffect(() => {
    const end = loop ? session?.timings?.[loop.to - 1] : undefined;
    if (!loop || !end) return;
    const atEnd = status.didJustFinish || (status.playing && ms >= end[1]);
    if (!atEnd) {
      restarting.current = false;
      return;
    }
    if (restarting.current) return;
    restarting.current = true;
    const played = loop.count + 1;
    if (loop.times !== 0 && played >= loop.times) {
      player.pause();
      releaseRecitationFocus(stop);
      setLoopState(null);
      return;
    }
    setLoopState({ ...loop, count: played });
    startAt(loop.from, session!.timings);
  }, [loop, session, ms, status.playing, status.didJustFinish, startAt, player, stop]);

  // Lock screen and notification card: on while a surah is loaded, with the surah, ayah and reciter shown.
  const sessionLoaded = session !== null && status.isLoaded && !loading;
  const playingSurah = session?.surah ?? null;
  const surahName = playingSurah !== null ? quran?.surahs[playingSurah - 1]?.nameSimple : undefined;
  const lockTitle = playingSurah === null ? '' : `${surahName ?? playingSurah}${ayah ? ` · ${playingSurah}:${ayah}` : ''}`;
  const lockArtist = reciter?.name;
  const lockActive = useRef(false);
  useEffect(() => {
    if (!sessionLoaded) {
      if (lockActive.current) {
        lockActive.current = false;
        player.clearLockScreenControls();
      }
      return;
    }
    const metadata = { title: lockTitle, artist: lockArtist, albumTitle: 'NOOR' };
    if (lockActive.current) return player.updateLockScreenMetadata(metadata);
    lockActive.current = true;
    player.setActiveForLockScreen(true, metadata, { showSeekForward: true, showSeekBackward: true });
  }, [sessionLoaded, lockTitle, lockArtist, player]);

  // Timed sleep timer: pauses background playback when the chosen duration elapses.
  const setSleepTimer = useCallback((choice: SleepChoice) => {
    setSleepTimerState(choice);
    setSleepEndsAt(typeof choice === 'number' ? Date.now() + choice * 60_000 : null);
  }, []);

  useEffect(() => {
    if (sleepEndsAt === null) return;
    const remaining = Math.max(0, sleepEndsAt - Date.now());
    const expire = () => {
      player.pause();
      releaseRecitationFocus(stop);
      seekRequest.current++;
      seeking.current = false;
      pending.current = null;
      if (loading) {
        request.current++;
        setLoading(false);
      }
      setSleepTimerState(null);
      setSleepEndsAt(null);
    };
    const timer = setTimeout(expire, remaining);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() >= sleepEndsAt) expire();
    });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [sleepEndsAt, player, loading, stop]);

  const playFile = useCallback(
    async (surah: number, from: number, loopOnce = false, range?: Omit<Loop, 'count'>, seconds?: number, passage?: Passage) => {
      if (!reciter || !isValidAyah(surah, from)) return;
      claimRecitationFocus(stop);
      setHeldPassage(passage?.to === undefined ? null : passage);
      const requireTiming = passage !== undefined && needsTimings(passage);
      const mine = ++request.current;
      seekRequest.current++;
      seeking.current = false;
      pending.current = null;
      void setAudioModeAsync(BACKGROUND_AUDIO_MODE);
      advancing.current = false;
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
      currentTarget.current = surah;
      setTarget(surah);
      if (same && status.isLoaded && player.isLoaded) {
        if (requireTiming && !session.timings) {
          player.pause();
          releaseRecitationFocus(stop);
          setActiveQueue(null);
          setFailure('unavailable');
          return;
        }
        const end = passage ? passageEnd(passage, session.timings) : undefined;
        startAt(from, session.timings, end !== undefined && (seconds ?? 0) * 1000 >= end ? undefined : seconds);
        return;
      }
      // Another surah: drop what is loaded so its start cannot be mistaken for the new file's.
      player.pause();
      setSession(null);
      setLoading(true);
      try {
        const audio = await loadSurahAudio(reciter.id, surah);
        if (mine !== request.current) return;
        if (requireTiming && !audio.timings) throw new DownloadError('unavailable');
        const end = passage ? passageEnd(passage, audio.timings) : undefined;
        pending.current = { ayah: from, seconds: end !== undefined && (seconds ?? 0) * 1000 >= end ? undefined : seconds };
        player.replace({ uri: audio.uri });
        setSession({ ...audio, reciter: reciter.id, surah });
        track('audio_played', { reciter: reciter.id, saved: audio.uri.startsWith('file:') });
      } catch (error) {
        if (mine !== request.current) return;
        releaseRecitationFocus(stop);
        setActiveQueue(null);
        setLoading(false);
        setFailure(error instanceof DownloadError ? error.reason : 'storage');
      }
    },
    [reciter, session, status.isLoaded, startAt, player, setActiveQueue, stop],
  );

  const play = useCallback((surah: number, from: number, loopOnce = false, range?: Omit<Loop, 'count'>) => {
    setActiveQueue(null);
    return playFile(surah, from, loopOnce, range);
  }, [playFile, setActiveQueue]);

  const playQueue = useCallback((items: readonly Passage[], options: QueueOptions = {}) => {
    const index = options.startIndex ?? 0;
    const first = items[index];
    if (!reciter || !first || !items.every(validPassage)) return;
    setActiveQueue({ items, index, repeat: options.repeat ?? false, continueAfter: options.continueAfter, journeyName: options.journeyName });
    setLoopState(null);
    void playFile(first.surah, first.from, false, undefined, options.seconds, first);
  }, [playFile, reciter, setActiveQueue]);

  // Checkpoint user-created queues locally. Lock-screen playback can continue after the player route closes.
  const checkpoint = useRef<Parameters<ReturnType<typeof useImmersive.getState>['saveJourneyPosition']> | null>(null);
  if (queue?.journeyName && status.playing && !loading && !seeking.current && session && queue.items[queue.index]?.surah === session.surah) {
    checkpoint.current = [queue.journeyName, {
      identity: queueIdentity(queue.items), index: queue.index, reciter: session.reciter, seconds: status.currentTime,
    }];
  }
  useEffect(() => {
    const flush = () => {
      if (checkpoint.current) useImmersive.getState().saveJourneyPosition(...checkpoint.current);
      checkpoint.current = null;
    };
    if (!status.playing) flush();
    if (!queue?.journeyName || !status.playing) return;
    const interval = setInterval(flush, 8000);
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') flush(); });
    return () => { clearInterval(interval); subscription.remove(); flush(); };
  }, [queue?.journeyName, status.playing]);

  const setQueueRepeat = (repeat: boolean) => {
    if (playbackQueue.current) setActiveQueue({ ...playbackQueue.current, repeat });
  };

  // The same native player advances both full surahs and bounded passages.
  useEffect(() => {
    const active = playbackQueue.current;
    const item = active?.items[active.index];
    const boundary = item && session?.surah === item.surah ? passageEnd(item, session.timings) : undefined;
    const ended = status.didJustFinish || (boundary !== undefined && status.playing && ms >= boundary);
    if (!ended) {
      advancing.current = false;
      return;
    }
    if (loop || !session || loading || seeking.current || advancing.current) return;
    advancing.current = true;
    if (sleepTimer === 'surah' || (sleepEndsAt !== null && Date.now() >= sleepEndsAt)) {
      player.pause();
      releaseRecitationFocus(stop);
      setActiveQueue(null);
      setSleepTimerState(null);
      setSleepEndsAt(null);
      return;
    }
    if (active) {
      const next = advanceQueue(active);
      setActiveQueue(next);
      if (!next) {
        if (active.continueAfter && continuous && session.surah < 114) {
          void playFile(session.surah + 1, 1);
          return;
        }
        player.pause();
        releaseRecitationFocus(stop);
        if (active.journeyName) {
          checkpoint.current = null;
          useImmersive.getState().saveJourneyPosition(active.journeyName, null);
          track('immersive_journey_completed');
        }
        return;
      }
      const entry = next.items[next.index]!;
      void playFile(entry.surah, entry.from, false, undefined, undefined, entry);
    } else if (continuous && session.surah < 114) {
      void playFile(session.surah + 1, 1);
    } else {
      releaseRecitationFocus(stop);
    }
  }, [status.didJustFinish, status.playing, loop, session, loading, ms, continuous, sleepTimer, sleepEndsAt, playFile, player, setActiveQueue, stop]);

  const toggle = () => {
    if (!session) return;
    if (status.playing) {
      releaseRecitationFocus(stop);
      return player.pause();
    }
    claimRecitationFocus(stop);
    if (heldPassage && !playbackQueue.current) setHeldPassage(null);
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
    continuous,
    toggleContinuous: () => setContinuous((c) => !c),
    sleepTimer,
    sleepEndsAt,
    setSleepTimer,
    rate,
    passage: heldPassage,
    seconds: status.currentTime,
    duration: status.duration,
    queue,
    playQueue,
    setQueueRepeat,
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
    continuous: e.continuous,
    toggleContinuous: e.toggleContinuous,
    sleepTimer: e.sleepTimer,
    sleepEndsAt: e.sleepEndsAt,
    setSleepTimer: e.setSleepTimer,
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
