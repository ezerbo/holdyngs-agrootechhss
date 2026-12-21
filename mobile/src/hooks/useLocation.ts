import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Fix } from '../geo/gpsWalk';

export type LocateStatus = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable';

function toFix(l: Location.LocationObject): Fix {
  return { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null, timestamp: l.timestamp };
}

async function ensurePermission(): Promise<boolean> {
  const cur = await Location.getForegroundPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

/**
 * Foreground location only (no background permission: avoids the Play Store's background
 * location review). The map centres on the farmer when it opens; location is a courtesy,
 * never a requirement: points can always be placed by hand.
 */
export function useLocation() {
  const [status, setStatus] = useState<LocateStatus>('idle');
  const [position, setPosition] = useState<Fix | null>(null);
  const sub = useRef<Location.LocationSubscription | null>(null);

  const locate = useCallback(async (): Promise<Fix | null> => {
    setStatus('locating');
    try {
      if (!(await ensurePermission())) { setStatus('denied'); return null; }
      const last = await Location.getLastKnownPositionAsync({ maxAge: 30_000 }).catch(() => null);
      if (last) { setPosition(toFix(last)); setStatus('located'); }
      const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const fix = toFix(cur);
      setPosition(fix);
      setStatus('located');
      return fix;
    } catch {
      setStatus(s => (s === 'located' ? s : 'unavailable'));
      return null;
    }
  }, []);

  /** Continuous fixes for the GPS walk. */
  const watch = useCallback(async (onFix: (f: Fix) => void): Promise<boolean> => {
    if (!(await ensurePermission())) { setStatus('denied'); return false; }
    sub.current?.remove();
    sub.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 1 },
      l => { const f = toFix(l); setPosition(f); setStatus('located'); onFix(f); },
    );
    return true;
  }, []);

  const stopWatch = useCallback(() => {
    sub.current?.remove();
    sub.current = null;
  }, []);

  useEffect(() => () => sub.current?.remove(), []);

  return { status, position, locate, watch, stopWatch };
}
