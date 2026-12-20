import { KAABA } from '@noor/lifestyle';
import { describe, expect, it } from 'vitest';
import {
  navigationHeading, positionSupportsGuidance, qiblaDestination, qiblaRoute, turnDegrees,
} from '../src/qibla-navigation';

describe('Qibla navigation', () => {
  it('uses the shortest turn across true north in either direction', () => {
    expect(turnDegrees(358, 2)).toBe(4);
    expect(turnDegrees(2, 358)).toBe(-4);
    expect(turnDegrees(180, 180)).toBe(0);
  });

  it('only uses calibrated true headings, including due north', () => {
    expect(navigationHeading({ trueHeading: 0, accuracy: 3 })).toBe(0);
    expect(navigationHeading({ trueHeading: 360, accuracy: 3 })).toBe(0);
    expect(navigationHeading({ trueHeading: -1, accuracy: 3 })).toBeNull();
    expect(navigationHeading({ trueHeading: Number.NaN, accuracy: 3 })).toBeNull();
    expect(navigationHeading({ trueHeading: 90, accuracy: 2 })).toBeNull();
  });

  it('does not invent a bearing at the Kaaba or its antipode', () => {
    expect(qiblaDestination(KAABA)).toMatchObject({ bearing: null, km: 0 });
    expect(qiblaDestination({
      latitude: -KAABA.latitude,
      longitude: KAABA.longitude - 180,
    })).toMatchObject({ bearing: null, fromAntipode: 0 });
    expect(qiblaDestination({ latitude: 91, longitude: 0 })).toBeNull();
  });

  it('withholds guidance when position uncertainty dominates the bearing', () => {
    expect(positionSupportsGuidance(5000, 15000, 100)).toBe(true);
    expect(positionSupportsGuidance(0.025, 20000, 100)).toBe(false);
    expect(positionSupportsGuidance(20000, 0.025, 100)).toBe(false);
    expect(positionSupportsGuidance(5000, 15000, null)).toBe(false);
  });

  it('maps the great circle continuously through the antimeridian', () => {
    const origin = { latitude: -30, longitude: -165 };
    const { bearing, km } = qiblaDestination(origin)!;
    const route = qiblaRoute(origin, km, bearing);
    expect(route[0]).toEqual(origin);
    expect(route.at(-1)?.latitude).toBe(KAABA.latitude);
    expect(route.at(-1)?.longitude).toBeCloseTo(KAABA.longitude - 360, 8);
    expect(route.slice(1).every((point, i) => Math.abs(point.longitude - route[i]!.longitude) < 20)).toBe(true);
  });
});
