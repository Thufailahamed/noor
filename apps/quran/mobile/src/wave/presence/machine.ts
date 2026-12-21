/**
 * The participation state machine: where this device's *public* participation stands. It is separate from the local
 * session timer (../session.ts), which keeps running privately whatever happens here.
 *
 *   idle ──join──▶ joining ──confirmed──▶ active-foreground ◀──foreground── active-screen-free
 *                    │                        │      └────background────▶      │
 *                    └──failed──▶ failed       │ connection-lost                │
 *                                              ▼                               │
 *                                         reconnecting ──restored──▶ active-*  │
 *   any active ──end──▶ ending ──ended──▶ ended          any active ──expired──▶ expired
 *
 * The device never claims to be counted until the server confirms it ("joining" is not counted).
 */
export type ParticipationState =
  | 'idle'
  | 'joining'
  | 'active-foreground'
  | 'active-screen-free'
  | 'reconnecting'
  | 'ending'
  | 'ended'
  | 'expired'
  | 'failed';

export type ParticipationEvent =
  | { type: 'join' }
  | { type: 'confirmed'; foreground: boolean }
  | { type: 'background' }
  | { type: 'foreground' }
  | { type: 'connection-lost' }
  | { type: 'restored'; foreground: boolean }
  | { type: 'end' }
  | { type: 'ended' }
  | { type: 'expired' }
  | { type: 'failed' }
  | { type: 'reset' };

const ACTIVE: readonly ParticipationState[] = ['active-foreground', 'active-screen-free', 'reconnecting'];
export const isActive = (s: ParticipationState) => ACTIVE.includes(s);
/** States in which the server may be counting this device. */
export const mayBeCounted = (s: ParticipationState) => isActive(s) || s === 'ending';
export const isSettled = (s: ParticipationState) => s === 'idle' || s === 'ended' || s === 'expired' || s === 'failed';

/** The next state, or null when the event is not allowed here. Callers ignore disallowed events. */
export function transition(state: ParticipationState, event: ParticipationEvent): ParticipationState | null {
  switch (event.type) {
    case 'join':
      return isSettled(state) ? 'joining' : null;
    case 'confirmed':
      return state === 'joining' || state === 'reconnecting' ? (event.foreground ? 'active-foreground' : 'active-screen-free') : null;
    case 'background':
      return state === 'active-foreground' || state === 'reconnecting' ? 'active-screen-free' : null;
    case 'foreground':
      return state === 'active-screen-free' ? 'active-foreground' : null;
    case 'connection-lost':
      return state === 'active-foreground' ? 'reconnecting' : null;
    case 'restored':
      return isActive(state) ? (event.foreground ? 'active-foreground' : 'active-screen-free') : null;
    case 'end':
      return isActive(state) || state === 'joining' ? 'ending' : null;
    case 'ended':
      return state === 'ending' || isActive(state) ? 'ended' : null;
    case 'expired':
      return isActive(state) || state === 'ending' ? 'expired' : null;
    case 'failed':
      return state === 'joining' ? 'failed' : null;
    case 'reset':
      return isSettled(state) ? 'idle' : null;
  }
}
