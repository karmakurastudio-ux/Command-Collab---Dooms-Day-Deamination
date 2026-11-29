import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type GraphicsBackend = 'webgpu' | 'webgl2';

export interface OptimalRendererHandle {
  backend: GraphicsBackend;
  domElement: HTMLCanvasElement;
  rawRenderer: THREE.WebGLRenderer | import('three/webgpu').WebGPURenderer;
  maxAnisotropy: number;
  maxTextureSize: number;
  setPixelRatio: (dpr: number) => void;
  setSize: (width: number, height: number) => void;
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  compile: (scene: THREE.Scene, camera: THREE.Camera) => void;
  applyRoomEnvironment: (scene: THREE.Scene) => { dispose: () => void };
  getWebGLContext: () => WebGL2RenderingContext | null;
  dispose: () => void;
}

const MAX_DPR = 1.5;

export function getCappedPixelRatio(isSoftwareGl: boolean): number {
  if (isSoftwareGl) return 1;
  return Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, MAX_DPR);
}

/**
 * Initializes stable Three.js WebGL2 (WebGLRenderer) by default with clean
 * low-spec fallback and DPR capped at 1.5 for 60–120 FPS reliability.
 */
export async function createOptimalRenderer(
  isSoftwareGl: boolean,
  initialWidth: number,
  initialHeight: number
): Promise<OptimalRendererHandle> {
  const cappedDpr = getCappedPixelRatio(isSoftwareGl);
  const safeW = Math.max(1, Math.round(initialWidth));
  const safeH = Math.max(1, Math.round(initialHeight));

  let webgl: THREE.WebGLRenderer;
  let effectiveSoftwareGl = isSoftwareGl;
  try {
    webgl = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    });
  } catch {
    effectiveSoftwareGl = true;
    webgl = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'default',
    });
  }

  webgl.domElement.style.width = '100%';
  webgl.domElement.style.height = '100%';
  webgl.domElement.style.display = 'block';
  webgl.outputColorSpace = THREE.SRGBColorSpace;
  webgl.toneMapping = THREE.ACESFilmicToneMapping;
  webgl.toneMappingExposure = 1.15;
  webgl.setPixelRatio(effectiveSoftwareGl ? 1 : cappedDpr);
  webgl.setSize(safeW, safeH, false);
  webgl.shadowMap.enabled = !effectiveSoftwareGl;
  webgl.shadowMap.type = THREE.PCFSoftShadowMap;

  const maxAnisotropy = Math.min(8, Math.max(1, webgl.capabilities.getMaxAnisotropy()));
  const maxTextureSize = webgl.capabilities.maxTextureSize || 4096;

  return {
    backend: 'webgl2',
    domElement: webgl.domElement,
    rawRenderer: webgl,
    maxAnisotropy,
    maxTextureSize,
    setPixelRatio: (dpr: number) =>
      webgl.setPixelRatio(effectiveSoftwareGl ? 1 : Math.min(dpr, MAX_DPR)),
    setSize: (w: number, h: number) =>
      webgl.setSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), false),
    render: (scene, camera) => webgl.render(scene, camera),
    compile: (scene, camera) => {
      if (!effectiveSoftwareGl) {
        try {
          webgl.compile(scene, camera);
        } catch {
          // Ignore optional shader pre-compile warning; tick will render normally
        }
      }
    },
    applyRoomEnvironment: (scene) => {
      try {
        const pmrem = new THREE.PMREMGenerator(webgl);
        const roomEnv = new RoomEnvironment();
        const envTarget = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envTarget.texture;
        roomEnv.dispose();
        pmrem.dispose();
        return { dispose: () => envTarget.dispose() };
      } catch {
        return { dispose: () => {} };
      }
    },
    getWebGLContext: () => webgl.getContext() as WebGL2RenderingContext,
    dispose: () => webgl.dispose(),
  };
}

/**
 * Compressed asset loader stack supporting KTX2 Basis Universal textures
 * and Draco + Meshopt compressed .glb aircraft/environment meshes.
 */
export interface CompressedAssetLoaders {
  gltfLoader: GLTFLoader;
  ktx2Loader: KTX2Loader;
  dracoLoader: DRACOLoader;
  loadCompressedGlb: (url: string) => Promise<THREE.Group | null>;
  loadKtx2Texture: (url: string) => Promise<THREE.CompressedTexture | null>;
  dispose: () => void;
}

const BASIS_CDN = 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/basis/';
const DRACO_CDN = 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/';

export function createCompressedAssetLoaders(
  rendererHandle: OptimalRendererHandle
): CompressedAssetLoaders {
  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath(BASIS_CDN);
  ktx2Loader.setWorkerLimit(2);
  try {
    ktx2Loader.detectSupport(rendererHandle.rawRenderer as THREE.WebGLRenderer);
  } catch {
    // Non-fatal if KTX2 capability detection is unavailable
  }

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_CDN);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setKTX2Loader(ktx2Loader);
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const loadCompressedGlb = async (url: string): Promise<THREE.Group | null> => {
    try {
      const gltf = await gltfLoader.loadAsync(url);
      return gltf.scene;
    } catch {
      return null;
    }
  };

  const loadKtx2Texture = async (url: string): Promise<THREE.CompressedTexture | null> => {
    try {
      const tex = await ktx2Loader.loadAsync(url);
      tex.anisotropy = rendererHandle.maxAnisotropy;
      return tex;
    } catch {
      return null;
    }
  };

  return {
    gltfLoader,
    ktx2Loader,
    dracoLoader,
    loadCompressedGlb,
    loadKtx2Texture,
    dispose: () => {
      ktx2Loader.dispose();
      dracoLoader.dispose();
    },
  };
}

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'bumpMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
] as const;

/**
 * Recursively disposes geometries, materials, and owned textures across an Object3D subtree.
 * Leaves shared textures untouched when marked `userData.sharedTexture = true`.
 */
export function disposeObject3D(
  root: THREE.Object3D | null | undefined,
  removeFromParent: boolean = true
): void {
  if (!root) return;
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (!mat) return;
    const mats = Array.isArray(mat) ? mat : [mat];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || disposedMats.has(m)) continue;
      disposedMats.add(m);
      const record = m as unknown as Record<string, unknown>;
      for (const k of TEXTURE_KEYS) {
        const tex = record[k] as THREE.Texture | undefined;
        if (tex && typeof tex.dispose === 'function' && !tex.userData?.sharedTexture) {
          tex.dispose();
        }
      }
      m.dispose();
    }
  });

  if (removeFromParent && root.parent) {
    root.parent.remove(root);
  }
}

/**
 * Wraps a detailed Object3D inside a 3-tier distance THREE.LOD:
 * Tier 0 (near): full composite mesh
 * Tier 1 (mid): simplified silhouette
 * Tier 2 (far): compact tactical marker / hidden past horizon
 */
export function createThreeTierLod(
  fullDetail: THREE.Object3D,
  midRadius: number = 0.22,
  accentColorHex: number = 0x38bdf8,
  nearDist: number = 14,
  midDist: number = 28,
  farDist: number = 46
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(fullDetail, 0);

  const midMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(midRadius, 0),
    new THREE.MeshStandardMaterial({
      color: accentColorHex,
      emissive: accentColorHex,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.4,
    })
  );
  midMesh.position.y = midRadius * 0.9;
  lod.addLevel(midMesh, nearDist);

  const farMesh = new THREE.Mesh(
    new THREE.BoxGeometry(midRadius * 0.75, midRadius * 0.75, midRadius * 0.75),
    new THREE.MeshBasicMaterial({
      color: accentColorHex,
      transparent: true,
      opacity: 0.78,
    })
  );
  farMesh.position.y = midRadius * 0.8;
  lod.addLevel(farMesh, midDist);

  // Farther than horizon culling threshold -> empty lightweight Group so draw call drops to 0
  const culledPlaceholder = new THREE.Group();
  culledPlaceholder.visible = false;
  lod.addLevel(culledPlaceholder, farDist);

  return lod;
}

/**
 * Schedules background optimization work cleanly when the main thread is idle.
 */
export function scheduleIdleTask(fn: () => void, timeoutMs: number = 350): () => void {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    const id = (window as Window & {
      requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback: (handle: number) => void;
    }).requestIdleCallback(fn, { timeout: timeoutMs });
    return () => {
      (window as Window & { cancelIdleCallback: (handle: number) => void }).cancelIdleCallback(id);
    };
  }
  const tid = globalThis.setTimeout(fn, 24);
  return () => globalThis.clearTimeout(tid);
}
