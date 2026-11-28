import * as THREE from 'three';
import { getCountryFeatures, WORLD_LOCATIONS } from '../geo/worldData';

export interface EarthTextures {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  sampleTerrainRelief: (lat: number, lng: number) => number;
  dispose: () => void;
}

interface MountainBelt {
  lat1: number;
  lng1: number;
  lat2: number;
  lng2: number;
  widthDeg: number;
  peak: number;
}

const MOUNTAIN_BELTS: MountainBelt[] = [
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

function lngToX(lng: number, width: number): number {
  return ((lng + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function traceRing(ctx: CanvasRenderingContext2D, ring: number[][], width: number, height: number): void {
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

export function createEarthTextures(maxAnisotropy: number = 4): EarthTextures {
  const width = 2048;
  const height = 1024;
  const countries = getCountryFeatures();

  // 1. Albedo Color Map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  // Bathymetric ocean base gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0.0, '#081529');
  oceanGrad.addColorStop(0.18, '#0A1E38');
  oceanGrad.addColorStop(0.5, '#0D2B4E');
  oceanGrad.addColorStop(0.82, '#0A1E38');
  oceanGrad.addColorStop(1.0, '#081529');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle bathymetric oceanic depth bands
  for (let i = 0; i < 200; i++) {
    const rx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * width;
    const ry = (Math.cos(i * 78.233) * 0.5 + 0.5) * height;
    const rad = 40 + (i % 7) * 28;
    const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    g.addColorStop(0, 'rgba(18, 66, 114, 0.16)');
    g.addColorStop(1, 'rgba(18, 66, 114, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  // Latitude & Longitude Graticule (every 15 degrees)
  ctx.lineWidth = 1;
  for (let lng = -165; lng <= 180; lng += 15) {
    const x = lngToX(lng, width);
    ctx.strokeStyle = lng === 0 ? 'rgba(56, 189, 248, 0.25)' : 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = latToY(lat, height);
    ctx.strokeStyle = lat === 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Continental shelf halo
  ctx.save();
  ctx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(ctx, ring, width, height);
      }
    }
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(14, 116, 144, 0.28)';
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.stroke();
  ctx.restore();

  // Landmass biome gradient fill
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

  ctx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(ctx, ring, width, height);
      }
    }
  }
  ctx.fillStyle = landGrad;
  ctx.fill('evenodd');

  // Arid desert / steppe belts + mountain ridges clipped to landmasses
  ctx.save();
  ctx.clip('evenodd');

  const aridZones: Array<[number, number, number, string]> = [
    [23, 12, 130, 'rgba(154, 124, 78, 0.42)'], // Sahara
    [24, 46, 75, 'rgba(166, 132, 82, 0.46)'], // Arabia
    [41, 63, 72, 'rgba(138, 118, 78, 0.36)'], // Central Asian Steppe
    [42, 102, 68, 'rgba(146, 125, 84, 0.35)'], // Gobi
    [-25, 134, 65, 'rgba(158, 110, 68, 0.44)'], // Australian Outback
    [35, -110, 52, 'rgba(144, 116, 78, 0.32)'], // US Southwest
  ];
  for (const [lat, lng, rad, fill] of aridZones) {
    const cx = lngToX(lng, width);
    const cy = latToY(lat, height);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, fill);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  for (let i = 0; i < 420; i++) {
    const rx = (i * 733) % width;
    const ry = (i * 397) % height;
    const rad = 18 + (i % 6) * 14;
    const isLight = i % 2 === 0;
    const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad);
    g.addColorStop(0, isLight ? 'rgba(255, 255, 255, 0.08)' : 'rgba(6, 20, 14, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  // Paint mountain ranges (alpine rock + snow peaks) onto albedo canvas
  for (let y = 0; y < height; y += 3) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += 3) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (elev > 0.18) {
        const rockAlpha = Math.min(0.62, (elev - 0.18) * 0.78);
        ctx.fillStyle =
          elev > 0.64
            ? `rgba(226, 232, 240, ${Math.min(0.82, (elev - 0.56) * 1.65)})`
            : `rgba(116, 108, 96, ${rockAlpha})`;
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }
  ctx.restore();

  // Country borders & coastlines
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = 'rgba(148, 210, 235, 0.36)';
  ctx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(ctx, ring, width, height);
      }
    }
  }
  ctx.stroke();

  // World city beacons baked gently on map surface
  for (const city of WORLD_LOCATIONS) {
    const cx = lngToX(city.lng, width);
    const cy = latToY(city.lat, height);
    const isHostile = city.alliance === 'hostile';
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, isHostile ? 9 : 6);
    glow.addColorStop(0, isHostile ? 'rgba(239, 68, 68, 0.95)' : 'rgba(251, 191, 36, 0.88)');
    glow.addColorStop(0.5, isHostile ? 'rgba(239, 68, 68, 0.38)' : 'rgba(251, 191, 36, 0.28)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, isHostile ? 9 : 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Roughness Map (Oceans glossy ~0.26, Land matte ~0.84)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#424242';
  rCtx.fillRect(0, 0, width, height);
  rCtx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(rCtx, ring, width, height);
      }
    }
  }
  rCtx.fillStyle = '#D8D8D8';
  rCtx.fill('evenodd');

  // 3. Bump Map (Raised continents + Mountain Ridge Relief)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, width, height);
  bCtx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(bCtx, ring, width, height);
      }
    }
  }
  bCtx.fillStyle = '#7A7A7A';
  bCtx.fill('evenodd');
  bCtx.save();
  bCtx.clip('evenodd');
  for (let y = 0; y < height; y += 4) {
    const lat = 90 - (y / height) * 180;
    for (let x = 0; x < width; x += 4) {
      const lng = (x / width) * 360 - 180;
      const elev = sampleMountainElevation(lat, lng);
      if (elev > 0.08) {
        const lum = Math.min(255, Math.round(122 + elev * 133));
        bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
        bCtx.fillRect(x, y, 4, 4);
      }
    }
  }
  bCtx.restore();
  bCtx.lineWidth = 2.5;
  bCtx.strokeStyle = '#525252';
  bCtx.stroke();

  const bumpImageData = bCtx.getImageData(0, 0, width, height).data;
  const sampleTerrainRelief = (lat: number, lng: number): number => {
    const px = Math.max(0, Math.min(width - 1, Math.round(((lng + 180) / 360) * (width - 1))));
    const py = Math.max(0, Math.min(height - 1, Math.round(((90 - lat) / 180) * (height - 1))));
    const val = bumpImageData[(py * width + px) * 4];
    if (val <= 36) return 0; // Ocean remains completely smooth
    return (val - 36) / 219;
  };

  // 4. Night City Lights Map (clipped cleanly to landmasses so oceans stay dark)
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = width;
  nightCanvas.height = height;
  const nCtx = nightCanvas.getContext('2d')!;
  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, width, height);

  nCtx.save();
  nCtx.beginPath();
  for (const feat of countries) {
    for (const poly of feat.polygons) {
      for (const ring of poly) {
        traceRing(nCtx, ring, width, height);
      }
    }
  }
  nCtx.clip('evenodd');

  const extraMetroHubs: Array<[number, number, number]> = [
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

  for (const [lat, lng, radius] of extraMetroHubs) {
    const x = lngToX(lng, width);
    const y = latToY(lat, height);
    const g = nCtx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
    g.addColorStop(0.35, 'rgba(245, 158, 11, 0.55)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    nCtx.fillStyle = g;
    nCtx.beginPath();
    nCtx.arc(x, y, radius, 0, Math.PI * 2);
    nCtx.fill();

    for (let s = 0; s < 14; s++) {
      const ang = (s * 2.39996) + lat;
      const dist = 4 + ((s * 7) % (radius * 1.45));
      const sx = x + Math.cos(ang) * dist;
      const sy = y + Math.sin(ang) * dist * 0.72;
      nCtx.fillStyle = s % 3 === 0 ? 'rgba(253, 224, 71, 0.8)' : 'rgba(251, 146, 60, 0.65)';
      nCtx.fillRect(sx, sy, 1.4, 1.4);
    }
  }

  for (const city of WORLD_LOCATIONS) {
    const cx = lngToX(city.lng, width);
    const cy = latToY(city.lat, height);
    const g = nCtx.createRadialGradient(cx, cy, 0, cx, cy, 10);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
    g.addColorStop(0.5, 'rgba(245, 158, 11, 0.45)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nCtx.fillStyle = g;
    nCtx.beginPath();
    nCtx.arc(cx, cy, 10, 0, Math.PI * 2);
    nCtx.fill();
  }
  nCtx.restore();

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.anisotropy = maxAnisotropy;
  nightMap.wrapS = THREE.RepeatWrapping;
  nightMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    colorMap,
    roughnessMap,
    bumpMap,
    nightMap,
    sampleTerrainRelief,
    dispose: () => {
      colorMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      nightMap.dispose();
    },
  };
}
