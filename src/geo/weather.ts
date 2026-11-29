export type WeatherCondition = 'clear' | 'scattered' | 'overcast' | 'storm' | 'blizzard';

export interface WeatherSnapshot {
  condition: WeatherCondition;
  label: string;
  cloudCover: number; // 0..1
  turbulence: number; // 0..1 (attenuated above 24 km)
  visibilityPct: number; // 28..100
  windSpeedKmh: number;
  windBearingDeg: number;
  altitudeClear: boolean;
}

export interface WeatherCell {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusDeg: number;
  kind: 'storm' | 'overcast' | 'blizzard';
  intensity: number;
}

const BASE_WEATHER_CELLS: WeatherCell[] = [
  // North Atlantic & European storm tracks
  { id: 'na_cyclone', name: 'North Atlantic Gale', lat: 54, lng: -32, radiusDeg: 18, kind: 'storm', intensity: 0.92 },
  { id: 'eu_front', name: 'North Sea Front', lat: 51, lng: 4, radiusDeg: 14, kind: 'overcast', intensity: 0.72 },
  // Western Pacific / Island Chain monsoon & typhoon corridor
  { id: 'wpac_typhoon', name: 'Philippine Sea Typhoon', lat: 19, lng: 127, radiusDeg: 16, kind: 'storm', intensity: 0.96 },
  { id: 'npac_jet', name: 'Aleutian Low', lat: 52, lng: 172, radiusDeg: 19, kind: 'storm', intensity: 0.85 },
  // Equatorial ITCZ convective belt
  { id: 'itcz_atlantic', name: 'Equatorial Squall Line', lat: 4, lng: -24, radiusDeg: 15, kind: 'storm', intensity: 0.84 },
  { id: 'itcz_indian', name: 'Indian Ocean Monsoon', lat: 8, lng: 78, radiusDeg: 17, kind: 'storm', intensity: 0.88 },
  { id: 'hormuz_squall', name: 'Gulf Dust & Squall Front', lat: 25, lng: 57, radiusDeg: 11, kind: 'overcast', intensity: 0.68 },
  // Mountain & Polar systems
  { id: 'arctic_polar', name: 'Barents Polar Low', lat: 74, lng: 28, radiusDeg: 18, kind: 'blizzard', intensity: 0.9 },
  { id: 'siberia_front', name: 'Siberian Cold Front', lat: 64, lng: 98, radiusDeg: 19, kind: 'blizzard', intensity: 0.78 },
  { id: 'himalaya_shear', name: 'Himalayan Jet Shear', lat: 31, lng: 86, radiusDeg: 13, kind: 'blizzard', intensity: 0.86 },
  { id: 'rockies_wave', name: 'Rockies Mountain Wave', lat: 44, lng: -112, radiusDeg: 13, kind: 'overcast', intensity: 0.66 },
  { id: 'southern_gale', name: 'Roaring Forties Gale', lat: -48, lng: 45, radiusDeg: 22, kind: 'storm', intensity: 0.9 },
];

export function getGlobalCloudBelts(): WeatherCell[] {
  return BASE_WEATHER_CELLS;
}

function wrapLng(lng: number): number {
  return ((lng + 540) % 360) - 180;
}

/**
 * Deterministic dynamic weather lookup driven by world coordinates, ocean/mountain context,
 * altitude band, and slow eastward synoptic drift over time.
 */
export function sampleLocationWeather(
  lat: number,
  lng: number,
  altitudeKm: number,
  elapsedSec: number,
  isOcean: boolean,
  terrainRelief: number
): WeatherSnapshot {
  // Slow eastward weather front drift (~1.1 deg per minute)
  const driftDeg = (elapsedSec * 0.018) % 360;

  let cellInfluence = 0;
  let dominantCellKind: WeatherCell['kind'] | null = null;

  for (let i = 0; i < BASE_WEATHER_CELLS.length; i++) {
    const cell = BASE_WEATHER_CELLS[i];
    const cellLng = wrapLng(cell.lng + driftDeg * (cell.lat >= 0 ? 1 : 0.85));
    let dLng = Math.abs(lng - cellLng);
    if (dLng > 180) dLng = 360 - dLng;
    const dLat = lat - cell.lat;
    const dist = Math.hypot(dLat, dLng * Math.max(0.35, Math.cos((lat * Math.PI) / 180)));

    if (dist < cell.radiusDeg) {
      const falloff = 1 - dist / cell.radiusDeg;
      const strength = falloff * falloff * cell.intensity;
      if (strength > cellInfluence) {
        cellInfluence = strength;
        dominantCellKind = cell.kind;
      }
    }
  }

  // Latitude planetary circulation (ITCZ tropics + mid-latitude storm tracks + polar cap)
  const absLat = Math.abs(lat);
  const itczFactor = Math.exp(-Math.pow(lat / 11, 2)) * 0.42;
  const midLatTrack = Math.exp(-Math.pow((absLat - 48) / 14, 2)) * 0.36;
  const polarFactor = absLat > 62 ? Math.min(0.65, (absLat - 62) / 22) : 0;

  // Spatial wave noise so weather varies organically across continents & seas
  const waveA = Math.sin(lat * 0.14 + (lng - driftDeg) * 0.09) * 0.5 + 0.5;
  const waveB = Math.cos(lat * 0.23 - (lng - driftDeg * 0.6) * 0.13) * 0.5 + 0.5;
  const synopticNoise = waveA * 0.6 + waveB * 0.4;

  const oceanMoisture = isOcean ? 0.16 : 0.0;
  const alpineShear = terrainRelief > 0.32 ? (terrainRelief - 0.32) * 0.72 : 0;

  const rawCloud = Math.min(
    1,
    Math.max(
      0,
      cellInfluence * 0.88 + itczFactor + midLatTrack + oceanMoisture + synopticNoise * 0.28 - 0.12
    )
  );

  // Determine surface weather regime before altitude attenuation
  let condition: WeatherCondition = 'clear';
  let label = 'Clear Skies';

  if (
    (absLat >= 64 && (rawCloud > 0.48 || cellInfluence > 0.32)) ||
    (terrainRelief > 0.46 && rawCloud > 0.44) ||
    (dominantCellKind === 'blizzard' && cellInfluence > 0.36)
  ) {
    condition = 'blizzard';
    label = absLat >= 64 ? 'Arctic Squall' : 'Alpine Shear';
  } else if (
    (dominantCellKind === 'storm' && cellInfluence > 0.34) ||
    rawCloud >= 0.76
  ) {
    condition = 'storm';
    label = absLat < 24 ? 'Tropical Cyclone' : 'Severe Storm Cell';
  } else if (rawCloud >= 0.52) {
    condition = 'overcast';
    label = 'Overcast Front';
  } else if (rawCloud >= 0.28) {
    condition = 'scattered';
    label = 'Scattered Cumulus';
  }

  // Above 24 km (Stratosphere / Near-Space), the jet climbs above the troposphere cloud deck
  const altitudeClear = altitudeKm >= 24;
  const altAttenuation =
    altitudeKm <= 16
      ? 1
      : altitudeKm >= 25
      ? 0
      : 1 - (altitudeKm - 16) / 9;

  let baseTurbulence = 0.05;
  let baseVis = 98;
  let baseWind = 22;

  switch (condition) {
    case 'clear':
      baseTurbulence = 0.04 + alpineShear * 0.35;
      baseVis = 98;
      baseWind = 20 + Math.round(synopticNoise * 18);
      break;
    case 'scattered':
      baseTurbulence = 0.18 + alpineShear * 0.4;
      baseVis = 84;
      baseWind = 34 + Math.round(synopticNoise * 24);
      break;
    case 'overcast':
      baseTurbulence = 0.42 + alpineShear * 0.45;
      baseVis = 60;
      baseWind = 58 + Math.round(synopticNoise * 32);
      break;
    case 'storm':
      baseTurbulence = 0.78 + cellInfluence * 0.22;
      baseVis = 34;
      baseWind = 96 + Math.round(cellInfluence * 62);
      break;
    case 'blizzard':
      baseTurbulence = 0.68 + alpineShear * 0.32;
      baseVis = 40;
      baseWind = 84 + Math.round(synopticNoise * 54);
      break;
  }

  const turbulence = Math.min(1, Math.max(0, baseTurbulence * altAttenuation));
  const visibilityPct = Math.round(
    baseVis + (100 - baseVis) * (1 - altAttenuation)
  );
  // Prevailing jetstream wind direction (Trades near equator, Westerlies mid-latitudes)
  const basePrevailing = absLat < 26 ? 255 : 85;
  const windBearingDeg = Math.round((basePrevailing + Math.sin(lng * 0.08 + elapsedSec * 0.03) * 35 + 360) % 360);

  return {
    condition,
    label: altitudeClear && condition !== 'clear' ? `${label} Below` : label,
    cloudCover: Number(rawCloud.toFixed(2)),
    turbulence: Number(turbulence.toFixed(2)),
    visibilityPct: Math.min(100, Math.max(28, visibilityPct)),
    windSpeedKmh: Math.round(baseWind * (altitudeClear ? 0.45 : 1)),
    windBearingDeg,
    altitudeClear,
  };
}
