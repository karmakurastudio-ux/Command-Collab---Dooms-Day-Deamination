import { getGlobalCloudBelts } from '../geo/weather';
import { getCountryFeatures, WORLD_LOCATIONS } from '../geo/worldData';

export type Canvas2DContextLike = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface MountainBelt {
  lat1: number;
  lng1: number;
  lat2: number;
  lng2: number;
  widthDeg: number;
  peak: number;
}

export const MOUNTAIN_BELTS: MountainBelt[] = [
  // USA & North America: Rockies, Sierra Nevada, Cascades, Appalachians
  { lat1: 58, lng1: -132, lat2: 32, lng2: -106, widthDeg: 6.5, peak: 0.78 },
  { lat1: 42, lng1: -122, lat2: 35, lng2: -118, widthDeg: 3.8, peak: 0.58 },
  { lat1: 45, lng1: -71, lat2: 34, lng2: -84, widthDeg: 4.2, peak: 0.42 },
  // South America: Andes
  { lat1: 10, lng1: -74, lat2: -52, lng2: -70, widthDeg: 4.8, peak: 0.85 },
  // Europe: Alps, Pyrenees, Carpathians, Scandinavian Spine
  { lat1: 44, lng1: 6, lat2: 47.5, lng2: 16, widthDeg: 3.4, peak: 0.68 },
  { lat1: 42.8, lng1: -2.5, lat2: 42.4, lng2: 3.0, widthDeg: 2.8, peak: 0.48 },
  { lat1: 49, lng1: 19, lat2: 45, lng2: 26, widthDeg: 3.2, peak: 0.45 },
  { lat1: 60.5, lng1: 7, lat2: 69, lng2: 19, widthDeg: 4.0, peak: 0.5 },
  // Russia: Ural Mountains, Caucasus, Altai & East Siberian Highlands
  { lat1: 68, lng1: 64, lat2: 51, lng2: 58, widthDeg: 3.8, peak: 0.56 },
  { lat1: 43.5, lng1: 40, lat2: 41, lng2: 49, widthDeg: 2.8, peak: 0.65 },
  { lat1: 49, lng1: 84, lat2: 55, lng2: 108, widthDeg: 5.5, peak: 0.62 },
  { lat1: 58, lng1: 122, lat2: 67, lng2: 145, widthDeg: 5.8, peak: 0.6 },
  // China & Central Asia: Himalayas, Tibetan Plateau, Kunlun & Tian Shan
  { lat1: 35, lng1: 73, lat2: 27.5, lng2: 96, widthDeg: 5.4, peak: 1.0 },
  { lat1: 36, lng1: 78, lat2: 33, lng2: 102, widthDeg: 7.2, peak: 0.88 },
  { lat1: 40, lng1: 74, lat2: 43.5, lng2: 94, widthDeg: 4.2, peak: 0.72 },
  // Middle East & East Asia: Zagros, Japanese Alps, Korean Taebaek
  { lat1: 37, lng1: 45, lat2: 28, lng2: 56, widthDeg: 3.8, peak: 0.58 },
  { lat1: 37.5, lng1: 138, lat2: 35.2, lng2: 137, widthDeg: 2.6, peak: 0.52 },
  { lat1: 41, lng1: 128, lat2: 36.5, lng2: 128.5, widthDeg: 2.4, peak: 0.4 },
  // East Africa: Ethiopian & Rift Highlands
  { lat1: 13, lng1: 38, lat2: -4, lng2: 36, widthDeg: 4.5, peak: 0.54 },
];

function pointToSegmentDistDeg(
  lat: number,
  lng: number,
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dx = lng2 - lng1;
  const dy = lat2 - lat1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(lng - lng1, lat - lat1);
  }
  const t = Math.max(0, Math.min(1, ((lng - lng1) * dx + (lat - lat1) * dy) / lenSq));
  const projLng = lng1 + t * dx;
  const projLat = lat1 + t * dy;
  return Math.hypot(lng - projLng, lat - projLat);
}

/**
 * Deterministic normalized mountain elevation (0..1) across major planetary ranges.
 */
export function sampleMountainElevation(lat: number, lng: number): number {
  let maxH = 0;
  for (let i = 0; i < MOUNTAIN_BELTS.length; i++) {
    const b = MOUNTAIN_BELTS[i];
    const dist = pointToSegmentDistDeg(lat, lng, b.lat1, b.lng1, b.lat2, b.lng2);
    if (dist < b.widthDeg * 1.45) {
      const falloff = Math.exp(-(dist * dist) / (2 * b.widthDeg * b.widthDeg * 0.42));
      const ridgeRipple =
        0.84 +
        0.16 *
          Math.sin(lat * 0.65 + lng * 0.42) *
          Math.cos(lng * 0.58 - lat * 0.31);
      const val = b.peak * falloff * ridgeRipple;
      if (val > maxH) maxH = val;
    }
  }
  return Math.min(1, Math.max(0, maxH));
}

export function lngToX(lng: number, width: number): number {
  return ((lng + 180) / 360) * width;
}

export function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function traceRing(ctx: Canvas2DContextLike, ring: number[][], width: number, height: number): void {
  if (ring.length === 0) return;
  let prevLng = ring[0][0];
  ctx.moveTo(lngToX(prevLng, width), latToY(ring[0][1], height));

  for (let i = 1; i < ring.length; i++) {
    const lng = ring[i][0];
    const lat = ring[i][1];
    if (Math.abs(lng - prevLng) > 180) {
      ctx.moveTo(lngToX(lng, width), latToY(lat, height));
    } else {
      ctx.lineTo(lngToX(lng, width), latToY(lat, height));
    }
    prevLng = lng;
  }
  ctx.closePath();
}

function traceAllCountries(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number
): void {
  ctx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(ctx, ring, width, height);
      }
    }
  }
}

export function paintBordersAndCities(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number,
  borderColor: string,
  borderWidth: number,
  gridColor: string | null,
  showCityHalos: boolean
): void {
  const texScale = width / 2048;
  if (gridColor) {
    ctx.lineWidth = Math.max(0.5, 0.8 * texScale);
    for (let lng = -165; lng <= 180; lng += 15) {
      const x = lngToX(lng, width);
      ctx.strokeStyle = lng === 0 ? 'rgba(56, 189, 248, 0.28)' : gridColor;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = latToY(lat, height);
      ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.30)' : gridColor;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  ctx.lineWidth = Math.max(0.6, borderWidth * texScale);
  ctx.strokeStyle = borderColor;
  traceAllCountries(ctx, countries, width, height);
  ctx.stroke();

  if (showCityHalos) {
    for (const city of WORLD_LOCATIONS) {
      const cx = lngToX(city.lng, width);
      const cy = latToY(city.lat, height);
      const isHostile = city.alliance === 'hostile';
      const rad = Math.max(2.5, (isHostile ? 8 : 5.5) * texScale);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      glow.addColorStop(0, isHostile ? 'rgba(239, 68, 68, 0.92)' : 'rgba(251, 191, 36, 0.85)');
      glow.addColorStop(0.5, isHostile ? 'rgba(239, 68, 68, 0.32)' : 'rgba(251, 191, 36, 0.24)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function paintSatelliteLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number,
  reliefStep: number
): void {
  const texScale = width / 2048;

  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0.0, '#09182e');
  oceanGrad.addColorStop(0.18, '#0b2240');
  oceanGrad.addColorStop(0.5, '#0e3058');
  oceanGrad.addColorStop(0.82, '#0b2240');
  oceanGrad.addColorStop(1.0, '#09182e');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  const oceanBloomCount = width <= 1024 ? 90 : 200;
  for (let i = 0; i < oceanBloomCount; i++) {
    const rx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * width;
    const ry = (Math.cos(i * 78.233) * 0.5 + 0.5) * height;
    const rad = Math.max(12, (40 + (i % 7) * 28) * texScale);
    const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    g.addColorStop(0, 'rgba(22, 82, 134, 0.16)');
    g.addColorStop(1, 'rgba(22, 82, 134, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  ctx.save();
  traceAllCountries(ctx, countries, width, height);
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, 12 * texScale);
  ctx.strokeStyle = 'rgba(14, 116, 144, 0.28)';
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, 4 * texScale);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
  ctx.stroke();
  ctx.restore();

  const landGrad = ctx.createLinearGradient(0, 0, 0, height);
  landGrad.addColorStop(0.0, '#CBD5E1');
  landGrad.addColorStop(0.14, '#2F5E4D');
  landGrad.addColorStop(0.28, '#28644B');
  landGrad.addColorStop(0.37, '#5B6D46');
  landGrad.addColorStop(0.45, '#1D6244');
  landGrad.addColorStop(0.55, '#1E6445');
  landGrad.addColorStop(0.65, '#4F6D47');
  landGrad.addColorStop(0.8, '#2E584A');
  landGrad.addColorStop(0.91, '#B8C7D6');
  landGrad.addColorStop(1.0, '#E2E8F0');

  traceAllCountries(ctx, countries, width, height);
  ctx.fillStyle = landGrad;
  ctx.fill('evenodd');

  ctx.save();
  ctx.clip('evenodd');
  const aridZones: Array<[number, number, number, string]> = [
    [23, 12, 130 * texScale, 'rgba(164, 134, 86, 0.48)'],
    [24, 46, 75 * texScale, 'rgba(172, 138, 86, 0.5)'],
    [41, 63, 72 * texScale, 'rgba(142, 122, 82, 0.4)'],
    [42, 102, 68 * texScale, 'rgba(148, 128, 86, 0.38)'],
    [-25, 134, 65 * texScale, 'rgba(164, 114, 70, 0.48)'],
    [35, -110, 52 * texScale, 'rgba(148, 120, 80, 0.36)'],
  ];
  for (const [lat, lng, rad, fill] of aridZones) {
    const cx = lngToX(lng, width);
    const cy = latToY(lat, height);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(8, rad));
    g.addColorStop(0, fill);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  const noisePuffs = width <= 1024 ? 140 : 420;
  for (let i = 0; i < noisePuffs; i++) {
    const rx = ((i * 733) % 2048) * texScale;
    const ry = ((i * 397) % 1024) * texScale;
    const rad = Math.max(6, (18 + (i % 6) * 14) * texScale);
    const isLight = i % 2 === 0;
    const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    g.addColorStop(0, isLight ? 'rgba(255, 255, 255, 0.08)' : 'rgba(6, 20, 14, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }
  for (let y = 0; y < height; y += reliefStep) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += reliefStep) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (elev > 0.18) {
        const rockAlpha = Math.min(0.62, (elev - 0.18) * 0.78);
        ctx.fillStyle =
          elev > 0.64
            ? `rgba(226, 232, 240, ${Math.min(0.84, (elev - 0.56) * 1.65)})`
            : `rgba(116, 108, 96, ${rockAlpha})`;
        ctx.fillRect(x, y, reliefStep, reliefStep);
      }
    }
  }
  ctx.restore();
  paintBordersAndCities(ctx, countries, width, height, 'rgba(186, 230, 253, 0.34)', 0.9, 'rgba(56, 189, 248, 0.06)', true);
}

export function paintTopoLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number,
  reliefStep: number
): void {
  const texScale = width / 2048;
  const topoOcean = ctx.createLinearGradient(0, 0, 0, height);
  topoOcean.addColorStop(0.0, '#0d263e');
  topoOcean.addColorStop(0.5, '#134066');
  topoOcean.addColorStop(1.0, '#0d263e');
  ctx.fillStyle = topoOcean;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  traceAllCountries(ctx, countries, width, height);
  ctx.lineWidth = Math.max(3, 10 * texScale);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.stroke();
  ctx.fillStyle = '#3f6e49';
  ctx.fill('evenodd');
  ctx.clip('evenodd');
  for (let y = 0; y < height; y += reliefStep) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += reliefStep) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (Math.abs(lat) > 68) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.fillRect(x, y, reliefStep, reliefStep);
      } else if (elev > 0.06) {
        if (elev > 0.68) {
          ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
        } else if (elev > 0.42) {
          ctx.fillStyle = 'rgba(156, 108, 72, 0.85)';
        } else if (elev > 0.2) {
          ctx.fillStyle = 'rgba(181, 152, 92, 0.78)';
        } else {
          ctx.fillStyle = 'rgba(116, 154, 92, 0.55)';
        }
        ctx.fillRect(x, y, reliefStep, reliefStep);
      }
    }
  }
  ctx.restore();
  paintBordersAndCities(ctx, countries, width, height, 'rgba(248, 250, 252, 0.45)', 0.95, 'rgba(125, 211, 252, 0.14)', true);
}

export function paintTacticalLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number,
  reliefStep: number
): void {
  ctx.fillStyle = '#071222';
  ctx.fillRect(0, 0, width, height);
  traceAllCountries(ctx, countries, width, height);
  ctx.fillStyle = '#15253a';
  ctx.fill('evenodd');
  ctx.save();
  ctx.clip('evenodd');
  const tacStep = Math.max(4, reliefStep);
  for (let y = 0; y < height; y += tacStep) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += tacStep) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (elev > 0.15) {
        ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.28, elev * 0.32)})`;
        ctx.fillRect(x, y, tacStep, tacStep);
      }
    }
  }
  ctx.restore();
  paintBordersAndCities(ctx, countries, width, height, 'rgba(34, 211, 238, 0.72)', 1.25, 'rgba(56, 189, 248, 0.16)', true);
}

export function paintRoughnessLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number
): void {
  ctx.fillStyle = '#424242';
  ctx.fillRect(0, 0, width, height);
  traceAllCountries(ctx, countries, width, height);
  ctx.fillStyle = '#D8D8D8';
  ctx.fill('evenodd');
}

export function paintBumpLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number,
  reliefStep: number
): Uint8Array {
  const texScale = width / 2048;
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, width, height);
  traceAllCountries(ctx, countries, width, height);
  ctx.fillStyle = '#7A7A7A';
  ctx.fill('evenodd');
  ctx.save();
  ctx.clip('evenodd');
  const step = Math.max(4, reliefStep);
  for (let y = 0; y < height; y += step) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += step) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (elev > 0.08) {
        const lum = Math.min(255, Math.round(122 + elev * 133));
        ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
        ctx.fillRect(x, y, step, step);
      }
    }
  }
  ctx.restore();
  ctx.lineWidth = Math.max(1, 2.2 * texScale);
  ctx.strokeStyle = '#525252';
  ctx.stroke();

  // Extract lightweight 1-byte-per-pixel luminance relief grid for fast terrain queries
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const lumGrid = new Uint8Array(width * height);
  for (let i = 0; i < lumGrid.length; i++) {
    lumGrid[i] = rgba[i * 4];
  }
  return lumGrid;
}

const EXTRA_METRO_HUBS: Array<[number, number, number]> = [
  [51.5, -0.1, 14], [48.8, 2.3, 13], [52.5, 13.4, 13], [45.4, 9.2, 11],
  [40.4, -3.7, 10], [50.1, 8.6, 11], [55.7, 37.6, 15], [59.9, 30.3, 10],
  [40.7, -74.0, 17], [41.8, -87.6, 14], [34.0, -118.2, 16], [37.7, -122.4, 12],
  [29.7, -95.3, 14], [32.7, -96.8, 12], [43.6, -79.3, 11], [19.4, -99.1, 15],
  [-23.5, -46.6, 15], [-34.6, -58.4, 12], [30.0, 31.2, 14], [6.5, 3.3, 11],
  [-26.2, 28.0, 11], [25.2, 55.2, 12], [24.7, 46.6, 12], [35.6, 51.3, 13],
  [28.6, 77.2, 16], [19.0, 72.8, 15], [13.0, 80.2, 11], [23.8, 90.4, 12],
  [39.9, 116.4, 17], [31.2, 121.4, 18], [22.3, 114.1, 16], [30.6, 104.0, 13],
  [35.6, 139.6, 18], [34.6, 135.5, 14], [37.5, 126.9, 15], [13.7, 100.5, 13],
  [1.35, 103.8, 12], [-6.2, 106.8, 13], [-33.8, 151.2, 12], [-37.8, 144.9, 11],
];

export function paintNightLightsLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  width: number,
  height: number
): void {
  const texScale = width / 2048;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  traceAllCountries(ctx, countries, width, height);
  ctx.clip('evenodd');

  for (const [lat, lng, radius] of EXTRA_METRO_HUBS) {
    const x = lngToX(lng, width);
    const y = latToY(lat, height);
    const scaledR = Math.max(4, radius * texScale);
    const g = ctx.createRadialGradient(x, y, 0, x, y, scaledR);
    g.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
    g.addColorStop(0.35, 'rgba(245, 158, 11, 0.55)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, scaledR, 0, Math.PI * 2);
    ctx.fill();

    const subPts = width <= 1024 ? 6 : 14;
    for (let s = 0; s < subPts; s++) {
      const ang = s * 2.39996 + lat;
      const dist = (4 + ((s * 7) % (radius * 1.45))) * texScale;
      const sx = x + Math.cos(ang) * dist;
      const sy = y + Math.sin(ang) * dist * 0.72;
      ctx.fillStyle = s % 3 === 0 ? 'rgba(253, 224, 71, 0.8)' : 'rgba(251, 146, 60, 0.65)';
      ctx.fillRect(sx, sy, Math.max(1, 1.4 * texScale), Math.max(1, 1.4 * texScale));
    }
  }

  for (const city of WORLD_LOCATIONS) {
    const cx = lngToX(city.lng, width);
    const cy = latToY(city.lat, height);
    const cityGlowR = Math.max(3.5, 10 * texScale);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cityGlowR);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
    g.addColorStop(0.5, 'rgba(245, 158, 11, 0.45)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, cityGlowR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function paintNightOpsLayer(
  ctx: Canvas2DContextLike,
  countries: ReturnType<typeof getCountryFeatures>,
  nightSource: HTMLCanvasElement | OffscreenCanvas | ImageBitmap,
  width: number,
  height: number
): void {
  ctx.fillStyle = '#040812';
  ctx.fillRect(0, 0, width, height);
  traceAllCountries(ctx, countries, width, height);
  ctx.fillStyle = '#0b1324';
  ctx.fill('evenodd');
  ctx.drawImage(nightSource, 0, 0);
  paintBordersAndCities(ctx, countries, width, height, 'rgba(56, 189, 248, 0.35)', 0.9, 'rgba(56, 189, 248, 0.07)', false);
}

export function paintPlanetaryClouds(
  ctx: Canvas2DContextLike,
  width: number,
  height: number,
  isUpperCirrus: boolean
): void {
  const texScale = width / 1024;
  ctx.clearRect(0, 0, width, height);

  const count =
    width <= 1024
      ? isUpperCirrus
        ? 220
        : 310
      : isUpperCirrus
      ? 560
      : 760;

  for (let i = 0; i < count; i++) {
    const seedA = Math.sin((i + (isUpperCirrus ? 913 : 0)) * 12.9898) * 43758.5453;
    const randA = seedA - Math.floor(seedA);
    const seedB = Math.cos((i + (isUpperCirrus ? 419 : 0)) * 78.233) * 19341.123;
    const randB = seedB - Math.floor(seedB);
    const seedC = Math.sin((i + 17) * 39.425) * 28411.71;
    const randC = seedC - Math.floor(seedC);

    const x = randA * width;
    const bandChoice = i % 5;
    let lat = 0;
    if (bandChoice === 0) lat = (randB - 0.5) * 16;
    else if (bandChoice === 1) lat = 34 + randB * 28;
    else if (bandChoice === 2) lat = -34 - randB * 28;
    else if (bandChoice === 3) lat = (randB - 0.5) * 145;
    else lat = (randB > 0.5 ? 1 : -1) * (58 + randC * 20);

    const y = ((90 - lat) / 180) * height;
    const rx = (isUpperCirrus ? 34 + (i % 9) * 15 : 22 + (i % 8) * 12) * texScale;
    const ry = (isUpperCirrus ? 5 + (i % 4) * 3 : 8 + (i % 6) * 4.5) * texScale;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((randA - 0.5) * (isUpperCirrus ? 0.25 : 0.55));
    const grad = ctx.createRadialGradient(0, 0, Math.max(1, 2 * texScale), 0, 0, rx);
    const alpha = isUpperCirrus
      ? 0.14 + randC * 0.1
      : bandChoice === 3
      ? 0.15
      : 0.25 + randC * 0.1;
    grad.addColorStop(0, `rgba(248, 250, 252, ${alpha})`);
    grad.addColorStop(0.5, `rgba(226, 232, 240, ${alpha * 0.58})`);
    grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = grad;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const cells = getGlobalCloudBelts();
  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c];
    const cx = ((cell.lng + 180) / 360) * width;
    const cy = ((90 - cell.lat) / 180) * height;
    const rad = (cell.radiusDeg / 180) * height * (isUpperCirrus ? 1.35 : 1.18);
    const tint = cell.kind === 'storm' && !isUpperCirrus ? '203, 213, 225' : '248, 250, 252';
    const armCount = isUpperCirrus ? 6 : 8;

    for (let arm = 0; arm < armCount; arm++) {
      const angle = (arm / armCount) * Math.PI * 2 + (isUpperCirrus ? 0.35 : 0);
      const spiralR = rad * (isUpperCirrus ? 0.42 : 0.3);
      const ax = cx + Math.cos(angle) * spiralR;
      const ay = cy + Math.sin(angle) * spiralR * 0.78;
      const puffRad = rad * (isUpperCirrus ? 0.62 : 0.56);
      const g = ctx.createRadialGradient(ax, ay, Math.max(1, 2 * texScale), ax, ay, puffRad);
      const str = (isUpperCirrus ? 0.26 : 0.36) * cell.intensity;
      g.addColorStop(0, `rgba(${tint}, ${str})`);
      g.addColorStop(0.55, `rgba(${tint}, ${str * 0.45})`);
      g.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ax, ay, puffRad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
