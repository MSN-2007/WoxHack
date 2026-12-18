import { useCallback, useState } from 'react';

export type GeoState = 'idle' | 'locating' | 'ok' | 'error';

/** One-shot GPS lookup. Works only on HTTPS or localhost; callers must offer tap-on-map too. */
export function useGeolocation() {
  const [state, setState] = useState<GeoState>('idle');
  const locate = useCallback(
    () =>
      new Promise<{ lat: number; lng: number } | null>((resolve) => {
        if (!('geolocation' in navigator)) {
          setState('error');
          return resolve(null);
        }
        setState('locating');
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setState('ok');
            resolve({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) });
          },
          () => {
            setState('error');
            resolve(null);
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
        );
      }),
    [],
  );
  return { state, locate };
}
