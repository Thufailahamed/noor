import { immersiveAppearance, type ImmersiveTheme } from '@noor/quran-content';
import Storage from 'expo-sqlite/kv-store';
import type { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Passage } from './session';

export type ListeningMode = 'surah' | 'discover' | 'reflection' | 'focus' | 'sleep';

export type Appearance = z.infer<typeof immersiveAppearance>;

export const defaultAppearance: Appearance = {
  theme: 'auto', brightness: 0.6, motion: 'slow', mode: 'both', align: 'center', text: 'warm', dimming: 0.32,
};

export interface ListenPosition {
  surah: number;
  ayah: number;
  seconds: number;
  reciter: number;
  at: number;
}

interface Journey {
  name: string;
  items: Passage[];
  minutes: number | null;
}

interface Preferences {
  appearance: Appearance;
  wifiOnly: boolean;
  storageLimitMb: number;
  setDownloadOptions: (options: { wifiOnly?: boolean; storageLimitMb?: number }) => void;
  favorites: string[];
  presets: { name: string; appearance: Appearance }[];
  journeys: Journey[];
  history: ListenPosition[];
  journeyPositions: Record<string, { identity: string; index: number; reciter: number; seconds: number }>;
  saveJourneyPosition: (name: string, value: { identity: string; index: number; reciter: number; seconds: number } | null) => void;
  downloadedThemes: ImmersiveTheme[];
  setDownloadedTheme: (theme: ImmersiveTheme, saved: boolean) => void;
  saveAppearance: (options: Partial<Appearance>) => void;
  favorite: (id: string) => void;
  savePreset: (name: string) => void;
  removePreset: (name: string) => void;
  saveJourney: (journey: Journey) => void;
  removeJourney: (name: string) => void;
  record: (position: ListenPosition) => void;
  clearHistory: () => void;
}

export const useImmersive = create<Preferences>()(persist((set) => ({
  appearance: defaultAppearance,
  wifiOnly: false,
  storageLimitMb: 2048,
  setDownloadOptions: (options) => set(options),
  favorites: [],
  presets: [],
  journeys: [],
  history: [],
  journeyPositions: {},
  saveJourneyPosition: (name, value) => set((state) => {
    const journeyPositions = { ...state.journeyPositions };
    if (value) journeyPositions[name] = value;
    else delete journeyPositions[name];
    return { journeyPositions };
  }),
  downloadedThemes: [],
  setDownloadedTheme: (theme, saved) => set((state) => ({
    downloadedThemes: saved
      ? [theme, ...state.downloadedThemes.filter((item) => item.id !== theme.id)]
      : state.downloadedThemes.filter((item) => item.id !== theme.id),
  })),
  saveAppearance: (options) => set((state) => ({ appearance: { ...state.appearance, ...options } })),
  favorite: (id) => set((state) => ({
    favorites: state.favorites.includes(id) ? state.favorites.filter((item) => item !== id) : [id, ...state.favorites].slice(0, 100),
  })),
  savePreset: (name) => set((state) => ({
    presets: [{ name, appearance: state.appearance }, ...state.presets.filter((preset) => preset.name !== name)].slice(0, 30),
  })),
  removePreset: (name) => set((state) => ({ presets: state.presets.filter((preset) => preset.name !== name) })),
  saveJourney: (journey) => set((state) => ({
    journeys: [journey, ...state.journeys.filter((item) => item.name !== journey.name)].slice(0, 50),
  })),
  removeJourney: (name) => set((state) => {
    const journeyPositions = { ...state.journeyPositions };
    delete journeyPositions[name];
    return { journeyPositions, journeys: state.journeys.filter((journey) => journey.name !== name) };
  }),
  record: (position) => set((state) => ({
    history: [position, ...state.history.filter((item) =>
      item.surah !== position.surah || item.reciter !== position.reciter,
    )].slice(0, 100),
  })),
  clearHistory: () => set({ history: [] }),
}), { name: 'noor-immersive-v1', storage: createJSONStorage(() => Storage) }));
