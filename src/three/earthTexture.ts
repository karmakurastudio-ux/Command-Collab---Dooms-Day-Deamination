import * as THREE from 'three';
import { getCountryFeatures } from '../geo/worldData';
import { scheduleIdleTask } from './assetPipeline';
import {
  paintBordersAndCities,
  paintBumpLayer,
  paintNightLightsLayer,
  paintNightOpsLayer,
  paintRoughnessLayer,
  paintSatelliteLayer,
  paintTacticalLayer,
  paintTopoLayer,
} from './earthPainter';

export { sampleMountainElevation } from './earthPainter';

export type MapLayerMode = 'satellite' | 'topo' | 'tactical' | 'night';

export interface EarthTextures {
  colorMap: THREE.Texture;
  layerMaps: Record<MapLayerMode, THREE.Texture>;
  roughnessMap: THREE.Texture;
  bumpMap: THREE.Texture;
  nightMap: THREE.Texture;
  getLayerTexture: (mode: MapLayerMode) => THREE.Texture;
  sampleTerrainRelief: (lat: number, lng: number) => number;
  startBackgroundUpgrade: (
    targetEarthWidth: number,
    targetCloudWidth: number,
    onUpgraded: () => void
  ) => void;
  dispose: () => void;
}

function makeCanvasTexture(
  source: HTMLCanvasElement,
  maxAnisotropy: number,
  srgb: boolean
): THREE.Texture {
  const tex = new THREE.CanvasTexture(source);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Direct, Fail-Safe Earth Texture Pipeline:
 * Boots synchronously on standard HTMLCanvasElement (zero OffscreenCanvas / Worker failures),
 * then asynchronously blends NASA Blue Marble photography onto the 2048x1024 sphere.
 */
export function createEarthTextures(
  maxAnisotropy: number = 4,
  bootWidth: number = 2048
): EarthTextures {
  const width = bootWidth >= 2048 ? 2048 : 1024;
  const height = width / 2;
  const reliefStep = width <= 1024 ? 5 : 4;
  const countries = getCountryFeatures();

  const satCanvas = document.createElement('canvas');
  satCanvas.width = width;
  satCanvas.height = height;
  paintSatelliteLayer(satCanvas.getContext('2d')!, countries, width, height, reliefStep);
  let satelliteMap = makeCanvasTexture(satCanvas, maxAnisotropy, true);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  paintRoughnessLayer(roughCanvas.getContext('2d')!, countries, width, height);
  const roughnessMap = makeCanvasTexture(roughCanvas, maxAnisotropy, false);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const reliefGrid = paintBumpLayer(bumpCanvas.getContext('2d')!, countries, width, height, reliefStep);
  const bumpMap = makeCanvasTexture(bumpCanvas, maxAnisotropy, false);

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = width;
  nightCanvas.height = height;
  paintNightLightsLayer(nightCanvas.getContext('2d')!, countries, width, height);
  const nightMap = makeCanvasTexture(nightCanvas, maxAnisotropy, true);

  let topoMap: THREE.Texture | null = null;
  let tacticalMap: THREE.Texture | null = null;
  let nightOpsMap: THREE.Texture | null = null;

  const ensureLazyLayer = (mode: MapLayerMode): THREE.Texture => {
    if (mode === 'satellite') return satelliteMap;
    if (mode === 'topo') {
      if (!topoMap) {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        paintTopoLayer(c.getContext('2d')!, countries, width, height, reliefStep);
        topoMap = makeCanvasTexture(c, maxAnisotropy, true);
      }
      return topoMap;
    }
    if (mode === 'tactical') {
      if (!tacticalMap) {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        paintTacticalLayer(c.getContext('2d')!, countries, width, height, reliefStep);
        tacticalMap = makeCanvasTexture(c, maxAnisotropy, true);
      }
      return tacticalMap;
    }
    if (!nightOpsMap) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      paintNightOpsLayer(c.getContext('2d')!, countries, nightCanvas, width, height);
      nightOpsMap = makeCanvasTexture(c, maxAnisotropy, true);
    }
    return nightOpsMap;
  };

  let disposed = false;
  let cancelIdle: (() => void) | null = null;

  const texturesObj: EarthTextures = {
    colorMap: satelliteMap,
    layerMaps: {
      satellite: satelliteMap,
      topo: satelliteMap,
      tactical: satelliteMap,
      night: satelliteMap,
    },
    roughnessMap,
    bumpMap,
    nightMap,
    getLayerTexture: (mode: MapLayerMode) => {
      const tex = ensureLazyLayer(mode);
      texturesObj.layerMaps[mode] = tex;
      return tex;
    },
    sampleTerrainRelief: (lat: number, lng: number): number => {
      const px = Math.max(0, Math.min(width - 1, Math.round(((lng + 180) / 360) * (width - 1))));
      const py = Math.max(0, Math.min(height - 1, Math.round(((90 - lat) / 180) * (height - 1))));
      const val = reliefGrid[py * width + px];
      if (val <= 36) return 0;
      return (val - 36) / 219;
    },
    startBackgroundUpgrade: (targetEarthWidth, _targetCloudWidth, onUpgraded) => {
      if (disposed || typeof Image === 'undefined') return;
      cancelIdle = scheduleIdleTask(() => {
        if (disposed) return;
        const blueMarbleImg = new Image();
        blueMarbleImg.crossOrigin = 'anonymous';
        blueMarbleImg.onload = () => {
          if (disposed) return;
          try {
            const blendWidth = Math.min(4096, Math.max(width, targetEarthWidth >= 4096 ? 4096 : 2048));
            const blendHeight = blendWidth / 2;
            const blendCanvas = document.createElement('canvas');
            blendCanvas.width = blendWidth;
            blendCanvas.height = blendHeight;
            const bCtx = blendCanvas.getContext('2d');
            if (!bCtx) return;
            bCtx.imageSmoothingEnabled = true;
            bCtx.imageSmoothingQuality = 'high';
            bCtx.drawImage(blueMarbleImg, 0, 0, blendWidth, blendHeight);
            paintBordersAndCities(
              bCtx,
              countries,
              blendWidth,
              blendHeight,
              'rgba(186, 230, 253, 0.34)',
              0.92,
              null,
              true
            );
            const oldSat = satelliteMap;
            const mergedSat = makeCanvasTexture(blendCanvas, maxAnisotropy, true);
            satelliteMap = mergedSat;
            texturesObj.colorMap = mergedSat;
            texturesObj.layerMaps.satellite = mergedSat;
            onUpgraded();
            oldSat.dispose();
          } catch {
            // Keep procedural Natural Earth texture smoothly
          }
        };
        blueMarbleImg.src =
          'https://unpkg.com/three-globe@2.41.12/example/img/earth-blue-marble.jpg';
      }, 220);
    },
    dispose: () => {
      disposed = true;
      cancelIdle?.();
      cancelIdle = null;
      satelliteMap.dispose();
      topoMap?.dispose();
      tacticalMap?.dispose();
      nightOpsMap?.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      nightMap.dispose();
    },
  };

  return texturesObj;
}
