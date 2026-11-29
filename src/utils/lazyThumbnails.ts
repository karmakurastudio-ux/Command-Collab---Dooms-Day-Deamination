import { useEffect, useState } from 'react';

export type FleetCardThumbId =
  | 'jet'
  | 'airliner'
  | 'helicopter'
  | 'airforce_one'
  | 'carrier'
  | 'orbit';

const FALLBACK_SVG_MAP: Record<FleetCardThumbId, string> = {
  jet: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%2309182e"/><stop offset="100%25" stop-color="%230e7490"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
  airliner:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%230b1930"/><stop offset="100%25" stop-color="%230369a1"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
  helicopter:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%23071c1e"/><stop offset="100%25" stop-color="%23047857"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
  airforce_one:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%230f172a"/><stop offset="100%25" stop-color="%231d4ed8"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
  carrier:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%23091426"/><stop offset="100%25" stop-color="%23334155"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
  orbit:
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%25" stop-color="%23050912"/><stop offset="100%25" stop-color="%230c4a6e"/></linearGradient></defs><rect width="320" height="180" fill="url(%23g)"/></svg>',
};

const resolvedCache: Partial<Record<FleetCardThumbId, string>> = {};
let inflightLoad: Promise<Record<FleetCardThumbId, string>> | null = null;

async function loadAllFleetThumbnails(): Promise<Record<FleetCardThumbId, string>> {
  if (
    resolvedCache.jet &&
    resolvedCache.airliner &&
    resolvedCache.helicopter &&
    resolvedCache.airforce_one &&
    resolvedCache.carrier &&
    resolvedCache.orbit
  ) {
    return resolvedCache as Record<FleetCardThumbId, string>;
  }

  if (!inflightLoad) {
    inflightLoad = Promise.all([
      import('../assets/images/jet_fighters_showcase_1795882427652.jpg'),
      import('../assets/images/boeing_airbus_liner_1795882428838.jpg'),
      import('../assets/images/attack_helicopter_flight_1795882428560.jpg'),
      import('../assets/images/airforce_one_vip_1795882429115.jpg'),
      import('../assets/images/carrier_earth_horizon_1795882429820.jpg'),
      import('../assets/images/commander_earth_orbit_1795882430030.jpg'),
    ]).then(([jet, airliner, helicopter, airforceOne, carrier, orbit]) => {
      resolvedCache.jet = jet.default;
      resolvedCache.airliner = airliner.default;
      resolvedCache.helicopter = helicopter.default;
      resolvedCache.airforce_one = airforceOne.default;
      resolvedCache.carrier = carrier.default;
      resolvedCache.orbit = orbit.default;
      return resolvedCache as Record<FleetCardThumbId, string>;
    });
  }

  return inflightLoad;
}

/**
 * Lazily hydrates fleet card showcase images ONLY when the Fleet Selector panel is open,
 * deferring image bundle chunk fetches & decode past initial Canvas boot.
 */
export function useLazyFleetThumbnails(isFleetSelectorOpen: boolean): Record<FleetCardThumbId, string> {
  const [thumbs, setThumbs] = useState<Record<FleetCardThumbId, string>>(() => ({
    ...FALLBACK_SVG_MAP,
    ...(resolvedCache as Partial<Record<FleetCardThumbId, string>>),
  }));

  useEffect(() => {
    if (!isFleetSelectorOpen) return;
    let cancelled = false;
    const triggerLoad = () => {
      void loadAllFleetThumbnails().then((loaded) => {
        if (!cancelled) {
          setThumbs(loaded);
        }
      });
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = (window as Window & {
        requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback: (handle: number) => void;
      }).requestIdleCallback(triggerLoad, { timeout: 220 });
      return () => {
        cancelled = true;
        (window as Window & { cancelIdleCallback: (handle: number) => void }).cancelIdleCallback(id);
      };
    }

    const t = globalThis.setTimeout(triggerLoad, 32);
    return () => {
      cancelled = true;
      globalThis.clearTimeout(t);
    };
  }, [isFleetSelectorOpen]);

  return thumbs;
}
