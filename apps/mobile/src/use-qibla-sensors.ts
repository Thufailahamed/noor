import * as Location from 'expo-location';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { navigationHeading } from './qibla-navigation';

type Sensors = {
  fix: Location.LocationObjectCoords | null;
  heading: number | null;
  state: 'waiting' | 'location' | 'compass' | 'calibrate' | 'live';
};

const INITIAL: Sensors = { fix: null, heading: null, state: 'waiting' };
const FIX_MAX_AGE = 120_000;

export function useQiblaSensors(enabled: boolean, portrait: boolean, locationAttempt: number) {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [sensors, setSensors] = useState<Sensors>(INITIAL);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!enabled || !focused || !active || Platform.OS === 'web') return;
    setSensors(INITIAL);

    let stopped = false;
    let position: Location.LocationSubscription | undefined;
    let compass: Location.LocationSubscription | undefined;
    let startingCompass = false;
    let fixExpiry: ReturnType<typeof setTimeout> | undefined;
    let headingTimeout: ReturnType<typeof setTimeout> | undefined;

    const locationUnavailable = () => {
      if (!stopped) setSensors({ fix: null, heading: null, state: 'location' });
    };
    const compassUnavailable = () => {
      if (!stopped) setSensors((current) => (
        current.fix ? { ...current, heading: null, state: 'compass' } : current
      ));
    };
    const startCompass = async () => {
      if (!portrait || startingCompass || stopped) return;
      startingCompass = true;
      headingTimeout = setTimeout(compassUnavailable, 5000);
      try {
        compass = await Location.watchHeadingAsync(({ trueHeading, accuracy }) => {
          if (stopped) return;
          clearTimeout(headingTimeout);
          headingTimeout = setTimeout(compassUnavailable, 5000);
          const heading = navigationHeading({ trueHeading, accuracy });
          const state = trueHeading < 0 ? 'compass' : heading == null ? 'calibrate' : 'live';
          setSensors((current) => current.fix ? { ...current, heading, state } : current);
        }, compassUnavailable);
        if (stopped) compass.remove();
      } catch {
        compassUnavailable();
      }
    };

    const locationTimeout = setTimeout(locationUnavailable, 8000);
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (stopped) return;
        if (!permission.granted) {
          clearTimeout(locationTimeout);
          locationUnavailable();
          return;
        }
        position = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 0, mayShowUserSettingsDialog: false },
          ({ coords, timestamp }) => {
            const age = Date.now() - timestamp;
            if (stopped || !Number.isFinite(age) || age >= FIX_MAX_AGE) return;
            if (!(Math.abs(coords.latitude) <= 90 && Math.abs(coords.longitude) <= 180)) return;
            clearTimeout(locationTimeout);
            clearTimeout(fixExpiry);
            fixExpiry = setTimeout(locationUnavailable, FIX_MAX_AGE - Math.max(0, age));
            setSensors((current) => ({
              ...current, fix: coords,
              state: current.fix ? current.state : startingCompass ? 'compass' : 'waiting',
            }));
            void startCompass();
          },
          locationUnavailable,
        );
        if (stopped) position.remove();
      } catch {
        clearTimeout(locationTimeout);
        locationUnavailable();
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(locationTimeout);
      clearTimeout(headingTimeout);
      clearTimeout(fixExpiry);
      position?.remove();
      compass?.remove();
      setSensors(INITIAL);
    };
  }, [active, enabled, focused, locationAttempt, portrait]);

  return enabled && focused && active ? sensors : INITIAL;
}
