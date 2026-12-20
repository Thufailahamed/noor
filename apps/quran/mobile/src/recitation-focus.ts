/** Memorisation has its own source format. It hands off focus to the chapter player on playback. */
let current: (() => void) | null = null;

export function claimRecitationFocus(stop: () => void) {
  if (current === stop) return;
  const previous = current;
  current = stop;
  previous?.();
}

export function releaseRecitationFocus(stop: () => void) {
  if (current === stop) current = null;
}

export function hasRecitationFocus() {
  return current !== null;
}
