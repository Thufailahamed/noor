import { create } from 'zustand';

/** Height of the docked tab bar plus the banner above it, so overlays (the mini player) can sit just above. */
export const useTabChrome = create<{ height: number; setHeight: (height: number) => void }>((set) => ({
  height: 0,
  setHeight: (height) => set({ height }),
}));
