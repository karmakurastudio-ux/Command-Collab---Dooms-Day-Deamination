import * as THREE from 'three';
import { getGlobalCloudBelts } from '../geo/weather';
import { GLOBE_RADIUS, latLngToVec3 } from '../geo/worldData';
import type { GraphicsBackend } from './assetPipeline';
import { paintPlanetaryClouds } from './earthPainter';

export interface CloudSystemHandle {
  group: THREE.Group;
  cloudSphere: THREE.Mesh;
  cirrusSphere: THREE.Mesh;
  cloudClusters: THREE.InstancedMesh;
  localWisps: THREE.InstancedMesh;
  localWispMat: THREE.MeshBasicMaterial;
  upgradeCloudBitmaps?: () => void;
  updateLocalWisps: (
    dt: number,
    posDir: THREE.Vector3,
    headingDir: THREE.Vector3,
    flightRadius: number,
    cloudCover: number,
    turbulence: number,
    isStormOrBlizzard: boolean,
    sunDir?: THREE.Vector3,
    altitudeKm?: number
  ) => void;
  dispose: () => void;
}

interface PuffSeed {
  posDir: THREE.Vector3;
  tangent: THREE.Vector3;
  bitangent: THREE.Vector3;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  altOffset: number;
  isStorm: boolean;
  isAnvilTop: boolean;
}

interface LocalWispState {
  aheadAngle: number;
  lateralAngle: number;
  radialOffset: number;
  scale: number;
  speedMult: number;
}

const _up = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _clr = new THREE.Color();
const _dayCloudClr = new THREE.Color(0xf1f5f9);
const _sunsetCloudClr = new THREE.Color(0xfdba74);
const _nightCloudClr = new THREE.Color(0x334155);
const _stormCloudClr = new THREE.Color(0x94a3b8);
const _defaultSunDir = new THREE.Vector3(0.6, 0.4, 0.7).normalize();

function createPlanetaryCloudTexture(
  maxAnisotropy: number,
  targetWidth: number,
  isUpperCirrus: boolean
): THREE.CanvasTexture {
  const width = targetWidth >= 2048 ? 2048 : 1024;
  const height = width / 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  paintPlanetaryClouds(ctx, width, height, isUpperCirrus);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createSoftPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 0.5, y: 0.52, r: 0.42, a: 0.85 },
    { x: 0.35, y: 0.56, r: 0.3, a: 0.62 },
    { x: 0.65, y: 0.56, r: 0.3, a: 0.62 },
    { x: 0.48, y: 0.38, r: 0.32, a: 0.72 },
  ];
  for (const l of lobes) {
    const lx = l.x * size;
    const ly = l.y * size;
    const lr = l.r * size;
    const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, lr);
    g.addColorStop(0, `rgba(255, 255, 255, ${l.a})`);
    g.addColorStop(0.48, `rgba(236, 244, 252, ${l.a * 0.48})`);
    g.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function applySunScatteringShader(
  mat: THREE.MeshStandardMaterial,
  sunDirUniform: { value: THREE.Vector3 },
  altUniform: { value: number },
  baseOpacity: number
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = sunDirUniform;
    shader.uniforms.uAltNorm = altUniform;
    shader.uniforms.uBaseOpacity = { value: baseOpacity };

    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        'varying vec3 vCloudWorldNormal;\nvarying vec3 vCloudWorldPos;\nvoid main() {'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCloudWorldNormal = normalize(mat3(modelMatrix) * objectNormal);\nvCloudWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform vec3 uSunDir;\nuniform float uAltNorm;\nuniform float uBaseOpacity;\nvarying vec3 vCloudWorldNormal;\nvarying vec3 vCloudWorldPos;\nvoid main() {'
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 nSun = normalize(uSunDir);
        vec3 nW = normalize(vCloudWorldNormal);
        float sunDot = dot(nW, nSun);
        float twilight = smoothstep(-0.22, 0.02, sunDot) * (1.0 - smoothstep(0.02, 0.28, sunDot));
        float dayAmt = smoothstep(-0.08, 0.28, sunDot);
        vec3 viewV = normalize(cameraPosition - vCloudWorldPos);
        float forwardMie = pow(max(0.0, dot(-viewV, nSun)), 3.0);
        vec3 dayTint = vec3(0.97, 0.99, 1.0);
        vec3 duskTint = vec3(1.0, 0.62, 0.32) + vec3(0.22, 0.08, 0.02) * forwardMie;
        vec3 nightTint = vec3(0.10, 0.16, 0.28);
        vec3 scatTint = mix(nightTint, dayTint, dayAmt);
        scatTint = mix(scatTint, duskTint, twilight * 0.85);
        diffuseColor.rgb *= scatTint;
        diffuseColor.a *= uBaseOpacity * mix(1.0, 0.82, uAltNorm);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 nSunE = normalize(uSunDir);
        float sunDotE = dot(normalize(vCloudWorldNormal), nSunE);
        float twilightE = smoothstep(-0.18, 0.0, sunDotE) * (1.0 - smoothstep(0.0, 0.24, sunDotE));
        totalEmissiveRadiance += vec3(0.45, 0.22, 0.08) * twilightE * diffuseColor.a;`
      );
  };
}

export async function createDynamicCloudSystemAsync(
  maxAnisotropy: number = 4,
  bootTexWidth: number = 1024,
  backend: GraphicsBackend = 'webgl2'
): Promise<CloudSystemHandle> {
  const group = new THREE.Group();
  const sunDirVec = _defaultSunDir.clone();
  const sunDirUniform = { value: sunDirVec };
  const altUniform = { value: 0.1 };

  let cloudTex: THREE.Texture = createPlanetaryCloudTexture(maxAnisotropy, bootTexWidth, false);
  let cirrusTex: THREE.Texture = createPlanetaryCloudTexture(maxAnisotropy, bootTexWidth, true);

  const cloudSphereGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.28, 96, 64);
  const cirrusSphereGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.45, 72, 48);

  let cloudSphereMat: THREE.Material;
  let cirrusSphereMat: THREE.Material;
  let syncWebGpuUniforms: ((sun: THREE.Vector3, alt: number) => void) | null = null;

  if (backend === 'webgpu') {
    const webgpu = await import('three/webgpu');
    const tsl = await import('three/tsl');

    const uSunNode = tsl.uniform(sunDirVec);
    const uAltNode = tsl.uniform(0.1);
    const cloudMapNode = tsl.texture(cloudTex);
    const cirrusMapNode = tsl.texture(cirrusTex);

    const buildCloudNodeMat = (texNode: typeof cloudMapNode, baseOpacity: number) => {
      const mat = new webgpu.MeshStandardNodeMaterial({
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        roughness: 0.94,
        metalness: 0.0,
      });

      const nSun = tsl.normalize(uSunNode);
      const nW = tsl.normalize(tsl.normalWorld);
      const sunDot = tsl.dot(nW, nSun);
      const twilight = tsl
        .smoothstep(-0.22, 0.02, sunDot)
        .mul(tsl.float(1.0).sub(tsl.smoothstep(0.02, 0.28, sunDot)));
      const dayAmt = tsl.smoothstep(-0.08, 0.28, sunDot);
      const viewV = tsl.normalize(tsl.cameraPosition.sub(tsl.positionWorld));
      const forwardMie = tsl.pow(tsl.max(0.0, tsl.dot(viewV.negate(), nSun)), 3.0);

      const dayTint = tsl.vec3(0.97, 0.99, 1.0);
      const duskTint = tsl.vec3(1.0, 0.62, 0.32).add(tsl.vec3(0.22, 0.08, 0.02).mul(forwardMie));
      const nightTint = tsl.vec3(0.1, 0.16, 0.28);
      const scatTint = tsl.mix(tsl.mix(nightTint, dayTint, dayAmt), duskTint, twilight.mul(0.85));

      const sampled = texNode;
      mat.colorNode = sampled.rgb.mul(scatTint);
      mat.opacityNode = sampled.a.mul(tsl.float(baseOpacity)).mul(tsl.mix(1.0, 0.82, uAltNode));
      mat.emissiveNode = tsl.vec3(0.45, 0.22, 0.08).mul(twilight).mul(sampled.a);
      return mat;
    };

    cloudSphereMat = buildCloudNodeMat(cloudMapNode, 0.64);
    cirrusSphereMat = buildCloudNodeMat(cirrusMapNode, 0.36);

    syncWebGpuUniforms = (sun, alt) => {
      uSunNode.value.copy(sun).normalize();
      uAltNode.value = alt;
    };
  } else {
    const stdCloud = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      roughness: 0.94,
      metalness: 0.0,
    });
    applySunScatteringShader(stdCloud, sunDirUniform, altUniform, 1.0);
    cloudSphereMat = stdCloud;

    const stdCirrus = new THREE.MeshStandardMaterial({
      map: cirrusTex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      roughness: 0.92,
      metalness: 0.0,
    });
    applySunScatteringShader(stdCirrus, sunDirUniform, altUniform, 0.85);
    cirrusSphereMat = stdCirrus;
  }

  const cloudSphere = new THREE.Mesh(cloudSphereGeo, cloudSphereMat);
  cloudSphere.renderOrder = 2;
  group.add(cloudSphere);

  const cirrusSphere = new THREE.Mesh(cirrusSphereGeo, cirrusSphereMat);
  cirrusSphere.renderOrder = 3;
  group.add(cirrusSphere);

  // 3. Multi-Tier 3D Volumetric Cloud Banks (InstancedMesh over planetary weather belts)
  const cells = getGlobalCloudBelts();
  const puffsPerCell = 12;
  const totalPuffs = cells.length * puffsPerCell;
  const puffGeo = new THREE.IcosahedronGeometry(0.46, 1);
  const puffMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const cloudClusters = new THREE.InstancedMesh(puffGeo, puffMat, totalPuffs);
  cloudClusters.frustumCulled = false;
  cloudClusters.renderOrder = 4;

  const puffSeeds: PuffSeed[] = [];
  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c];
    for (let k = 0; k < puffsPerCell; k++) {
      const idx = c * puffsPerCell + k;
      const isAnvilTop = k >= 9;
      const angle = (k / puffsPerCell) * Math.PI * 2 + c * 0.73;
      const spread = (isAnvilTop ? 0.14 : k % 3 === 0 ? 0.2 : 0.44) * cell.radiusDeg;
      const pLat = THREE.MathUtils.clamp(cell.lat + Math.sin(angle) * spread * 0.72, -84, 84);
      const pLng = cell.lng + Math.cos(angle) * spread;
      const pDir = latLngToVec3(pLat, pLng, 1).normalize();
      const tangent = new THREE.Vector3().crossVectors(_up, pDir);
      if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0);
      tangent.normalize();
      const bitangent = new THREE.Vector3().crossVectors(pDir, tangent).normalize();

      const baseScale = cell.kind === 'storm' ? 1.58 : 1.24;
      const seed: PuffSeed = {
        posDir: pDir,
        tangent,
        bitangent,
        scaleX: baseScale * (isAnvilTop ? 0.72 : 0.9 + ((idx * 37) % 10) * 0.08),
        scaleY: (isAnvilTop ? 0.42 : 0.28) + ((idx * 19) % 5) * 0.055,
        scaleZ: baseScale * (isAnvilTop ? 0.72 : 0.85 + ((idx * 53) % 10) * 0.07),
        altOffset: (isAnvilTop ? 0.48 : 0.31) + ((idx * 23) % 5) * 0.04,
        isStorm: cell.kind === 'storm',
        isAnvilTop,
      };
      puffSeeds.push(seed);

      _clr.setHex(seed.isStorm && !seed.isAnvilTop ? 0x94a3b8 : 0xf1f5f9);
      cloudClusters.setColorAt(idx, _clr);

      _yAxis.copy(seed.posDir);
      _zAxis.copy(seed.bitangent);
      _xAxis.copy(seed.tangent);
      _mat.makeBasis(_xAxis, _yAxis, _zAxis);
      _quat.setFromRotationMatrix(_mat);
      _pos.copy(seed.posDir).multiplyScalar(GLOBE_RADIUS + seed.altOffset);
      _scl.set(seed.scaleX, seed.scaleY, seed.scaleZ);
      _mat.compose(_pos, _quat, _scl);
      cloudClusters.setMatrixAt(idx, _mat);
    }
  }
  cloudClusters.instanceMatrix.needsUpdate = true;
  if (cloudClusters.instanceColor) cloudClusters.instanceColor.needsUpdate = true;
  cloudClusters.computeBoundingSphere();
  group.add(cloudClusters);

  // 4. Local Volumetric Flythrough Clouds around player aircraft
  const WISP_COUNT = 32;
  const wispTex = createSoftPuffTexture();
  const wispGeo = new THREE.PlaneGeometry(1.32, 0.76);
  const localWispMat = new THREE.MeshBasicMaterial({
    map: wispTex,
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const localWisps = new THREE.InstancedMesh(wispGeo, localWispMat, WISP_COUNT);
  localWisps.frustumCulled = false;
  localWisps.renderOrder = 5;

  const wispStates: LocalWispState[] = Array.from({ length: WISP_COUNT }, (_, i) => ({
    aheadAngle: -0.04 + (i / WISP_COUNT) * 0.19,
    lateralAngle: ((i % 9) - 4) * 0.02,
    radialOffset: ((i % 6) - 2.5) * 0.16,
    scale: 0.72 + (i % 5) * 0.34,
    speedMult: 0.65 + (i % 5) * 0.17,
  }));
  group.add(localWisps);

  const updateLocalWisps = (
    dt: number,
    posDir: THREE.Vector3,
    headingDir: THREE.Vector3,
    flightRadius: number,
    cloudCover: number,
    turbulence: number,
    isStormOrBlizzard: boolean,
    sunDir?: THREE.Vector3,
    altitudeKm: number = 10
  ) => {
    cloudSphere.rotation.y += dt * 0.0042;
    cirrusSphere.rotation.y += dt * 0.0062;
    cloudClusters.rotation.y += dt * 0.0042;

    if (sunDir) {
      sunDirVec.copy(sunDir).normalize();
    }
    const nextAltNorm = THREE.MathUtils.clamp((altitudeKm - 2) / 74, 0, 1);
    altUniform.value = nextAltNorm;
    if (syncWebGpuUniforms) {
      syncWebGpuUniforms(sunDirVec, nextAltNorm);
    }

    const targetOpacity =
      cloudCover > 0.2 && altitudeKm < 26
        ? THREE.MathUtils.clamp((cloudCover - 0.16) * 0.62 + turbulence * 0.2, 0, 0.64)
        : 0;
    localWispMat.opacity = THREE.MathUtils.damp(localWispMat.opacity, targetOpacity, 5, dt);

    const localSunDot = THREE.MathUtils.clamp(posDir.dot(sunDirVec), -1, 1);
    const dayWeight = THREE.MathUtils.smoothstep(localSunDot, -0.1, 0.3);
    const twilightWeight =
      THREE.MathUtils.smoothstep(localSunDot, -0.22, 0.02) *
      (1 - THREE.MathUtils.smoothstep(localSunDot, 0.02, 0.26));

    _clr.copy(_nightCloudClr).lerp(isStormOrBlizzard ? _stormCloudClr : _dayCloudClr, dayWeight);
    _clr.lerp(_sunsetCloudClr, twilightWeight * 0.72);
    localWispMat.color.lerp(_clr, 1 - Math.exp(-4 * dt));

    if (localWispMat.opacity <= 0.01) {
      localWisps.visible = false;
      return;
    }
    localWisps.visible = true;

    _xAxis.crossVectors(headingDir, posDir).normalize();
    _yAxis.copy(posDir).normalize();

    for (let i = 0; i < WISP_COUNT; i++) {
      const w = wispStates[i];
      w.aheadAngle -= dt * (0.12 + turbulence * 0.095) * w.speedMult;
      if (w.aheadAngle < -0.05) {
        w.aheadAngle = 0.14 + (i % 4) * 0.016;
      }

      _pos
        .copy(posDir)
        .addScaledVector(headingDir, w.aheadAngle)
        .addScaledVector(_xAxis, w.lateralAngle)
        .normalize()
        .multiplyScalar(flightRadius + w.radialOffset);

      _zAxis.copy(headingDir);
      _mat.makeBasis(_xAxis, _yAxis, _zAxis);
      _quat.setFromRotationMatrix(_mat);
      _scl.set(w.scale * (1 + turbulence * 0.45), w.scale * 0.88, w.scale);
      _mat.compose(_pos, _quat, _scl);
      localWisps.setMatrixAt(i, _mat);
    }
    localWisps.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    cloudSphereGeo.dispose();
    cloudSphereMat.dispose();
    cloudTex.dispose();
    cirrusSphereGeo.dispose();
    cirrusSphereMat.dispose();
    cirrusTex.dispose();
    puffGeo.dispose();
    puffMat.dispose();
    wispGeo.dispose();
    localWispMat.dispose();
    wispTex.dispose();
  };

  return {
    group,
    cloudSphere,
    cirrusSphere,
    cloudClusters,
    localWisps,
    localWispMat,
    updateLocalWisps,
    dispose,
  };
}
