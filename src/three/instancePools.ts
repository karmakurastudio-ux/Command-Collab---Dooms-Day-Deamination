import * as THREE from 'three';
import type { AirTrafficSeed } from '../geo/worldData';
import { GLOBE_RADIUS, latLngToVec3 } from '../geo/worldData';

// Shared pre-allocated scratch math objects (zero allocations in per-frame updates)
const _up = new THREE.Vector3(0, 1, 0);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _subMat = new THREE.Matrix4();
const _localPos = new THREE.Vector3();
const _localQuat = new THREE.Quaternion();
const _localScl = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _clr = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

// ---------------------------------------------------------------------------
// 1. Instanced Global Commercial & VIP Airliner Fleet Pool (4 Draw Calls)
// ---------------------------------------------------------------------------
export interface AirlinerTrafficSlot {
  seed: AirTrafficSeed;
  startDir: THREE.Vector3;
  endDir: THREE.Vector3;
  posDir: THREE.Vector3;
  headDir: THREE.Vector3;
  phase: number;
  baseScale: number;
}

export class InstancedAirlinerPool {
  public readonly group = new THREE.Group();
  public readonly slots: AirlinerTrafficSlot[] = [];

  private readonly fuseMesh: THREE.InstancedMesh;
  private readonly wingMesh: THREE.InstancedMesh;
  private readonly tailMesh: THREE.InstancedMesh;
  private readonly vipRingMesh: THREE.InstancedMesh;

  private readonly fuseGeo: THREE.BufferGeometry;
  private readonly wingGeo: THREE.BufferGeometry;
  private readonly tailGeo: THREE.BufferGeometry;
  private readonly vipGeo: THREE.BufferGeometry;

  private readonly fuseMat: THREE.MeshStandardMaterial;
  private readonly wingMat: THREE.MeshStandardMaterial;
  private readonly tailMat: THREE.MeshStandardMaterial;
  private readonly vipMat: THREE.MeshBasicMaterial;

  constructor(seeds: AirTrafficSeed[]) {
    const count = Math.max(1, seeds.length);

    this.fuseGeo = new THREE.CapsuleGeometry(0.085, 0.96, 6, 12);
    this.fuseGeo.rotateX(Math.PI / 2);
    this.fuseGeo.translate(0, 0.24, 0);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.05, 0.16);
    wingShape.lineTo(0.84, -0.24);
    wingShape.lineTo(0.78, -0.35);
    wingShape.lineTo(0.05, -0.14);
    wingShape.lineTo(-0.05, -0.14);
    wingShape.lineTo(-0.78, -0.35);
    wingShape.lineTo(-0.84, -0.24);
    wingShape.lineTo(-0.05, 0.16);
    wingShape.closePath();
    this.wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.02,
      bevelEnabled: false,
    });
    this.wingGeo.rotateX(Math.PI / 2);
    this.wingGeo.translate(0, 0.23, 0);

    this.tailGeo = new THREE.BoxGeometry(0.025, 0.28, 0.22);
    this.tailGeo.translate(0, 0.37, -0.45);

    this.vipGeo = new THREE.TorusGeometry(0.95, 0.016, 6, 28);
    this.vipGeo.rotateX(Math.PI / 2);
    this.vipGeo.translate(0, 0.24, 0);

    this.fuseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.28,
    });
    this.wingMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.6,
      roughness: 0.32,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.45,
      roughness: 0.3,
    });
    this.vipMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
    });

    this.fuseMesh = new THREE.InstancedMesh(this.fuseGeo, this.fuseMat, count);
    this.wingMesh = new THREE.InstancedMesh(this.wingGeo, this.wingMat, count);
    this.tailMesh = new THREE.InstancedMesh(this.tailGeo, this.tailMat, count);
    this.vipRingMesh = new THREE.InstancedMesh(this.vipGeo, this.vipMat, count);

    for (const im of [this.fuseMesh, this.wingMesh, this.tailMesh, this.vipRingMesh]) {
      im.frustumCulled = false;
      im.castShadow = false;
      this.group.add(im);
    }

    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      const startDir = latLngToVec3(seed.startLat, seed.startLng, 1).normalize();
      const endDir = latLngToVec3(seed.endLat, seed.endLng, 1).normalize();
      const headDir = endDir.clone().addScaledVector(startDir, -endDir.dot(startDir)).normalize();
      const baseScale = seed.kind === 'private_jet' ? 0.48 : 0.72;

      this.slots.push({
        seed,
        startDir,
        endDir,
        posDir: startDir.clone(),
        headDir,
        phase: (i * 0.37) % 2,
        baseScale,
      });

      const fuseTint = seed.kind === 'airforce_one' ? 0xf8fafc : seed.kind === 'private_jet' ? 0xf1f5f9 : 0xf8fafc;
      const tailTint =
        seed.kind === 'airforce_one'
          ? 0x0369a1
          : seed.kind === 'airbusA350'
          ? 0x2563eb
          : seed.kind === 'private_jet'
          ? 0xd97706
          : 0x0284c7;

      this.fuseMesh.setColorAt(i, _clr.setHex(fuseTint));
      this.tailMesh.setColorAt(i, _clr.setHex(tailTint));
      this.wingMesh.setColorAt(i, _clr.setHex(0xcbd5e1));
      this.vipRingMesh.setColorAt(i, _clr.setHex(seed.isRare ? 0x38bdf8 : 0x000000));
    }

    if (this.fuseMesh.instanceColor) this.fuseMesh.instanceColor.needsUpdate = true;
    if (this.tailMesh.instanceColor) this.tailMesh.instanceColor.needsUpdate = true;
    if (this.wingMesh.instanceColor) this.wingMesh.instanceColor.needsUpdate = true;
    if (this.vipRingMesh.instanceColor) this.vipRingMesh.instanceColor.needsUpdate = true;
  }

  public update(
    elapsed: number,
    cameraPos: THREE.Vector3,
    altToWorldRadius: (km: number) => number
  ): void {
    const cullDistSq = 48 * 48; // 3-tier LOD far horizon cull
    const lodSimpleDistSq = 28 * 28; // Tier 2: hide tail/VIP halo far out

    for (let i = 0; i < this.slots.length; i++) {
      const tr = this.slots[i];
      const cycle = (tr.phase + elapsed * 0.032 * tr.seed.speedScale) % 2;
      const frac = cycle <= 1 ? cycle : 2 - cycle;

      _tmpV1.copy(tr.posDir);
      tr.posDir.lerpVectors(tr.startDir, tr.endDir, frac).normalize();
      tr.headDir.copy(tr.posDir).sub(_tmpV1);
      tr.headDir.addScaledVector(tr.posDir, -tr.headDir.dot(tr.posDir));
      if (tr.headDir.lengthSq() > 1e-9) {
        tr.headDir.normalize();
      } else {
        tr.headDir.copy(tr.endDir).addScaledVector(tr.posDir, -tr.endDir.dot(tr.posDir)).normalize();
      }

      const radius = altToWorldRadius(tr.seed.altitudeKm);
      _pos.copy(tr.posDir).multiplyScalar(radius);

      const camDistSq = _pos.distanceToSquared(cameraPos);
      if (camDistSq > cullDistSq) {
        this.fuseMesh.setMatrixAt(i, _zeroMat);
        this.wingMesh.setMatrixAt(i, _zeroMat);
        this.tailMesh.setMatrixAt(i, _zeroMat);
        this.vipRingMesh.setMatrixAt(i, _zeroMat);
        continue;
      }

      _yAxis.copy(tr.posDir).normalize();
      _zAxis.copy(tr.headDir).addScaledVector(_yAxis, -tr.headDir.dot(_yAxis)).normalize();
      _xAxis.crossVectors(_yAxis, _zAxis).normalize();
      _mat.makeBasis(_xAxis, _yAxis, _zAxis);
      _quat.setFromRotationMatrix(_mat);
      _scl.setScalar(tr.baseScale);
      _mat.compose(_pos, _quat, _scl);

      this.fuseMesh.setMatrixAt(i, _mat);
      this.wingMesh.setMatrixAt(i, _mat);
      if (camDistSq < lodSimpleDistSq) {
        this.tailMesh.setMatrixAt(i, _mat);
        this.vipRingMesh.setMatrixAt(i, tr.seed.kind === 'airforce_one' ? _mat : _zeroMat);
      } else {
        this.tailMesh.setMatrixAt(i, _zeroMat);
        this.vipRingMesh.setMatrixAt(i, _zeroMat);
      }
    }

    this.fuseMesh.instanceMatrix.needsUpdate = true;
    this.wingMesh.instanceMatrix.needsUpdate = true;
    this.tailMesh.instanceMatrix.needsUpdate = true;
    this.vipRingMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.fuseGeo.dispose();
    this.wingGeo.dispose();
    this.tailGeo.dispose();
    this.vipGeo.dispose();
    this.fuseMat.dispose();
    this.wingMat.dispose();
    this.tailMat.dispose();
    this.vipMat.dispose();
  }
}

// ---------------------------------------------------------------------------
// 2. Instanced Explosion Pool (Zero Allocations During Combat)
// ---------------------------------------------------------------------------
interface ExplosionSlot {
  active: boolean;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scaleMult: number;
  age: number;
  maxAge: number;
}

const MAX_EXPLOSIONS = 14;
const SPARKS_PER_EXPLOSION = 10;

export class InstancedExplosionPool {
  public readonly group = new THREE.Group();
  private readonly slots: ExplosionSlot[] = [];
  private readonly sparkDirs: THREE.Vector3[] = [];

  private readonly ringGeo: THREE.BufferGeometry;
  private readonly coreGeo: THREE.BufferGeometry;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly sparkMat: THREE.MeshBasicMaterial;

  private readonly ringMesh: THREE.InstancedMesh;
  private readonly coreMesh: THREE.InstancedMesh;
  private readonly sparkMesh: THREE.InstancedMesh;
  private cursor = 0;

  constructor() {
    this.ringGeo = new THREE.RingGeometry(0.16, 0.28, 22);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.coreGeo = new THREE.SphereGeometry(0.22, 10, 10);
    this.sparkGeo = new THREE.SphereGeometry(0.048, 6, 6);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, MAX_EXPLOSIONS);
    this.coreMesh = new THREE.InstancedMesh(this.coreGeo, this.coreMat, MAX_EXPLOSIONS);
    this.sparkMesh = new THREE.InstancedMesh(
      this.sparkGeo,
      this.sparkMat,
      MAX_EXPLOSIONS * SPARKS_PER_EXPLOSION
    );

    for (const im of [this.ringMesh, this.coreMesh, this.sparkMesh]) {
      im.frustumCulled = false;
      this.group.add(im);
    }

    for (let i = 0; i < SPARKS_PER_EXPLOSION; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / SPARKS_PER_EXPLOSION);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      this.sparkDirs.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        ).normalize()
      );
    }

    for (let i = 0; i < MAX_EXPLOSIONS; i++) {
      this.slots.push({
        active: false,
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scaleMult: 1,
        age: 0,
        maxAge: 0.85,
      });
      this.ringMesh.setMatrixAt(i, _zeroMat);
      this.coreMesh.setMatrixAt(i, _zeroMat);
      this.ringMesh.setColorAt(i, _clr.setHex(0xfbbf24));
      this.coreMesh.setColorAt(i, _clr.setHex(0xfef3c7));
      for (let s = 0; s < SPARKS_PER_EXPLOSION; s++) {
        const sIdx = i * SPARKS_PER_EXPLOSION + s;
        this.sparkMesh.setMatrixAt(sIdx, _zeroMat);
        this.sparkMesh.setColorAt(sIdx, _clr.setHex(0xfbbf24));
      }
    }
  }

  public spawn(worldPos: THREE.Vector3, colorHex: number, scaleMult: number = 1): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_EXPLOSIONS;
    const slot = this.slots[idx];
    slot.active = true;
    slot.pos.copy(worldPos);
    _tmpV1.copy(worldPos).normalize();
    slot.quat.setFromUnitVectors(_up, _tmpV1);
    slot.scaleMult = scaleMult;
    slot.age = 0;
    slot.maxAge = 0.85;

    this.ringMesh.setColorAt(idx, _clr.setHex(colorHex));
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    for (let s = 0; s < SPARKS_PER_EXPLOSION; s++) {
      const sIdx = idx * SPARKS_PER_EXPLOSION + s;
      this.sparkMesh.setColorAt(sIdx, _clr.setHex(s % 2 === 0 ? colorHex : 0xfbbf24));
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  public clear(): void {
    for (let i = 0; i < MAX_EXPLOSIONS; i++) {
      this.slots[i].active = false;
      this.ringMesh.setMatrixAt(i, _zeroMat);
      this.coreMesh.setMatrixAt(i, _zeroMat);
      for (let s = 0; s < SPARKS_PER_EXPLOSION; s++) {
        this.sparkMesh.setMatrixAt(i * SPARKS_PER_EXPLOSION + s, _zeroMat);
      }
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;
    this.coreMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_EXPLOSIONS; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;
      anyChanged = true;
      slot.age += dt;
      const p = slot.age / slot.maxAge;
      if (p >= 1) {
        slot.active = false;
        this.ringMesh.setMatrixAt(i, _zeroMat);
        this.coreMesh.setMatrixAt(i, _zeroMat);
        for (let s = 0; s < SPARKS_PER_EXPLOSION; s++) {
          this.sparkMesh.setMatrixAt(i * SPARKS_PER_EXPLOSION + s, _zeroMat);
        }
        continue;
      }

      const ringScl = slot.scaleMult * (1 + p * 5.2);
      _scl.setScalar(ringScl);
      _mat.compose(slot.pos, slot.quat, _scl);
      this.ringMesh.setMatrixAt(i, _mat);

      const coreFade = Math.max(0.001, (1 - p) * (1 + p * 2.2) * slot.scaleMult);
      _scl.setScalar(coreFade);
      _mat.compose(slot.pos, slot.quat, _scl);
      this.coreMesh.setMatrixAt(i, _mat);

      const sparkSpread = p * 1.35 * slot.scaleMult;
      const sparkScale = Math.max(0.01, (1 - p) * slot.scaleMult);
      for (let s = 0; s < SPARKS_PER_EXPLOSION; s++) {
        _localPos.copy(this.sparkDirs[s]).applyQuaternion(slot.quat).multiplyScalar(sparkSpread).add(slot.pos);
        _localScl.setScalar(sparkScale);
        _subMat.compose(_localPos, slot.quat, _localScl);
        this.sparkMesh.setMatrixAt(i * SPARKS_PER_EXPLOSION + s, _subMat);
      }
    }

    if (anyChanged) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      this.coreMesh.instanceMatrix.needsUpdate = true;
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.ringGeo.dispose();
    this.coreGeo.dispose();
    this.sparkGeo.dispose();
    this.ringMat.dispose();
    this.coreMat.dispose();
    this.sparkMat.dispose();
  }
}

// ---------------------------------------------------------------------------
// 3. Instanced Salvage Crate Pool (Zero Runtime Allocation)
// ---------------------------------------------------------------------------
export interface SalvagePodSlot {
  active: boolean;
  posDir: THREE.Vector3;
  ttl: number;
  spinAngle: number;
}

const MAX_SALVAGE_PODS = 8;

export class InstancedSalvagePool {
  public readonly group = new THREE.Group();
  public readonly slots: SalvagePodSlot[] = [];

  private readonly crateGeo: THREE.BufferGeometry;
  private readonly haloGeo: THREE.BufferGeometry;
  private readonly padGeo: THREE.BufferGeometry;
  private readonly crateMat: THREE.MeshStandardMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly padMat: THREE.MeshBasicMaterial;

  private readonly crateMesh: THREE.InstancedMesh;
  private readonly haloMesh: THREE.InstancedMesh;
  private readonly padMesh: THREE.InstancedMesh;
  private cursor = 0;

  constructor() {
    this.crateGeo = new THREE.BoxGeometry(0.22, 0.16, 0.22);
    this.crateGeo.translate(0, 0.36, 0);
    this.haloGeo = new THREE.TorusGeometry(0.28, 0.022, 6, 20);
    this.haloGeo.translate(0, 0.36, 0);
    this.padGeo = new THREE.RingGeometry(0.22, 0.3, 20);
    this.padGeo.rotateX(-Math.PI / 2);
    this.padGeo.translate(0, 0.02, 0);

    this.crateMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.7,
      metalness: 0.75,
      roughness: 0.25,
    });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.padMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.crateMesh = new THREE.InstancedMesh(this.crateGeo, this.crateMat, MAX_SALVAGE_PODS);
    this.haloMesh = new THREE.InstancedMesh(this.haloGeo, this.haloMat, MAX_SALVAGE_PODS);
    this.padMesh = new THREE.InstancedMesh(this.padGeo, this.padMat, MAX_SALVAGE_PODS);

    for (const im of [this.crateMesh, this.haloMesh, this.padMesh]) {
      im.frustumCulled = false;
      this.group.add(im);
    }

    for (let i = 0; i < MAX_SALVAGE_PODS; i++) {
      this.slots.push({
        active: false,
        posDir: new THREE.Vector3(0, 1, 0),
        ttl: 0,
        spinAngle: 0,
      });
      this.crateMesh.setMatrixAt(i, _zeroMat);
      this.haloMesh.setMatrixAt(i, _zeroMat);
      this.padMesh.setMatrixAt(i, _zeroMat);
    }
  }

  public spawn(unitDir: THREE.Vector3): void {
    let slotIdx = this.slots.findIndex((s) => !s.active);
    if (slotIdx < 0) {
      slotIdx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_SALVAGE_PODS;
    }
    const slot = this.slots[slotIdx];
    slot.active = true;
    slot.posDir.copy(unitDir).normalize();
    slot.ttl = 45;
    slot.spinAngle = 0;
  }

  public release(index: number): void {
    const slot = this.slots[index];
    if (!slot) return;
    slot.active = false;
    slot.ttl = 0;
    this.crateMesh.setMatrixAt(index, _zeroMat);
    this.haloMesh.setMatrixAt(index, _zeroMat);
    this.padMesh.setMatrixAt(index, _zeroMat);
    this.crateMesh.instanceMatrix.needsUpdate = true;
    this.haloMesh.instanceMatrix.needsUpdate = true;
    this.padMesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    for (let i = 0; i < MAX_SALVAGE_PODS; i++) {
      this.slots[i].active = false;
      this.crateMesh.setMatrixAt(i, _zeroMat);
      this.haloMesh.setMatrixAt(i, _zeroMat);
      this.padMesh.setMatrixAt(i, _zeroMat);
    }
    this.crateMesh.instanceMatrix.needsUpdate = true;
    this.haloMesh.instanceMatrix.needsUpdate = true;
    this.padMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_SALVAGE_PODS; i++) {
      const sp = this.slots[i];
      if (!sp.active) continue;
      dirty = true;
      sp.ttl -= dt;
      if (sp.ttl <= 0) {
        sp.active = false;
        this.crateMesh.setMatrixAt(i, _zeroMat);
        this.haloMesh.setMatrixAt(i, _zeroMat);
        this.padMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      sp.spinAngle += dt * 1.9;
      _pos.copy(sp.posDir).multiplyScalar(GLOBE_RADIUS + 0.14);
      _quat.setFromUnitVectors(_up, sp.posDir);
      _scl.setScalar(1.28);
      _mat.compose(_pos, _quat, _scl);
      this.haloMesh.setMatrixAt(i, _mat);
      this.padMesh.setMatrixAt(i, _mat);

      _localQuat.setFromAxisAngle(_up, sp.spinAngle);
      _quat.multiply(_localQuat);
      _mat.compose(_pos, _quat, _scl);
      this.crateMesh.setMatrixAt(i, _mat);
    }

    if (dirty) {
      this.crateMesh.instanceMatrix.needsUpdate = true;
      this.haloMesh.instanceMatrix.needsUpdate = true;
      this.padMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.crateGeo.dispose();
    this.haloGeo.dispose();
    this.padGeo.dispose();
    this.crateMat.dispose();
    this.haloMat.dispose();
    this.padMat.dispose();
  }
}

// ---------------------------------------------------------------------------
// 4. Instanced Missile, Ordnance & Flare Pool (Zero Runtime Allocation)
// ---------------------------------------------------------------------------
const MAX_INSTANCED_MISSILES = 48;
const MAX_INSTANCED_FLARES = 24;

export type PooledMissileKind = 'sam' | 'orbital' | 'asat' | 'agm' | 'bomb';

export interface PooledMissileSlot {
  active: boolean;
  kind: PooledMissileKind;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
}

export interface PooledFlareSlot {
  active: boolean;
  posDir: THREE.Vector3;
  driftDir: THREE.Vector3;
  radius: number;
  age: number;
  maxAge: number;
}

export class InstancedOrdnancePool {
  public readonly group = new THREE.Group();
  public readonly flares: PooledFlareSlot[] = [];

  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly noseGeo: THREE.BufferGeometry;
  private readonly finGeo: THREE.BufferGeometry;
  private readonly flameGeo: THREE.BufferGeometry;
  private readonly flareGeo: THREE.BufferGeometry;

  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly noseMat: THREE.MeshStandardMaterial;
  private readonly finMat: THREE.MeshStandardMaterial;
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly flareMat: THREE.MeshBasicMaterial;

  private readonly bodyMesh: THREE.InstancedMesh;
  private readonly noseMesh: THREE.InstancedMesh;
  private readonly finMesh: THREE.InstancedMesh;
  private readonly flameMesh: THREE.InstancedMesh;
  private readonly flareMesh: THREE.InstancedMesh;

  private readonly renderQueue: PooledMissileSlot[] = [];
  private flareCursor = 0;

  constructor() {
    this.bodyGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.3, 8);
    this.bodyGeo.rotateX(Math.PI / 2);

    this.noseGeo = new THREE.ConeGeometry(0.034, 0.1, 8);
    this.noseGeo.rotateX(Math.PI / 2);
    this.noseGeo.translate(0, 0, 0.2);

    // Cruciform rear stabilizer fins (4 radial fins around tail section)
    this.finGeo = new THREE.CylinderGeometry(0.032, 0.088, 0.09, 4, 1);
    this.finGeo.rotateY(Math.PI / 4);
    this.finGeo.rotateX(Math.PI / 2);
    this.finGeo.translate(0, 0, -0.115);

    this.flameGeo = new THREE.ConeGeometry(0.036, 0.22, 6);
    this.flameGeo.rotateX(-Math.PI / 2);
    this.flameGeo.translate(0, 0, -0.25);

    this.flareGeo = new THREE.SphereGeometry(0.085, 8, 8);

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.65,
      roughness: 0.28,
    });
    this.noseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x334155,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    this.finMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.75,
      roughness: 0.32,
    });
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.flareMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
    });

    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, MAX_INSTANCED_MISSILES);
    this.noseMesh = new THREE.InstancedMesh(this.noseGeo, this.noseMat, MAX_INSTANCED_MISSILES);
    this.finMesh = new THREE.InstancedMesh(this.finGeo, this.finMat, MAX_INSTANCED_MISSILES);
    this.flameMesh = new THREE.InstancedMesh(this.flameGeo, this.flameMat, MAX_INSTANCED_MISSILES);
    this.flareMesh = new THREE.InstancedMesh(this.flareGeo, this.flareMat, MAX_INSTANCED_FLARES);

    for (const im of [this.bodyMesh, this.noseMesh, this.finMesh, this.flameMesh, this.flareMesh]) {
      im.frustumCulled = false;
      this.group.add(im);
    }

    for (let i = 0; i < MAX_INSTANCED_MISSILES; i++) {
      this.renderQueue.push({
        active: false,
        kind: 'sam',
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scale: 1,
      });
      this.bodyMesh.setMatrixAt(i, _zeroMat);
      this.noseMesh.setMatrixAt(i, _zeroMat);
      this.finMesh.setMatrixAt(i, _zeroMat);
      this.flameMesh.setMatrixAt(i, _zeroMat);
      this.noseMesh.setColorAt(i, _clr.setHex(0xef4444));
      this.flameMesh.setColorAt(i, _clr.setHex(0xf97316));
    }

    for (let i = 0; i < MAX_INSTANCED_FLARES; i++) {
      this.flares.push({
        active: false,
        posDir: new THREE.Vector3(0, 1, 0),
        driftDir: new THREE.Vector3(),
        radius: GLOBE_RADIUS,
        age: 0,
        maxAge: 2.2,
      });
      this.flareMesh.setMatrixAt(i, _zeroMat);
    }
  }

  private queueCursor = 0;

  public beginFrame(): void {
    this.queueCursor = 0;
  }

  public pushMissileInstance(
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    kind: PooledMissileKind,
    scale: number = 1
  ): void {
    if (this.queueCursor >= MAX_INSTANCED_MISSILES) return;
    const idx = this.queueCursor++;
    const slot = this.renderQueue[idx];
    slot.active = true;
    slot.kind = kind;
    slot.pos.copy(pos);
    slot.quat.copy(quat);
    slot.scale = scale;

    _scl.setScalar(scale);
    _mat.compose(pos, quat, _scl);
    this.bodyMesh.setMatrixAt(idx, _mat);
    this.noseMesh.setMatrixAt(idx, _mat);
    this.finMesh.setMatrixAt(idx, _mat);
    this.flameMesh.setMatrixAt(idx, kind === 'bomb' ? _zeroMat : _mat);

    const noseColor =
      kind === 'orbital'
        ? 0x22d3ee
        : kind === 'asat'
        ? 0xf43f5e
        : kind === 'bomb'
        ? 0xf59e0b
        : 0xef4444;
    const flameColor = kind === 'orbital' ? 0x38bdf8 : 0xf97316;
    this.noseMesh.setColorAt(idx, _clr.setHex(noseColor));
    this.flameMesh.setColorAt(idx, _clr.setHex(flameColor));
  }

  public endFrame(): void {
    for (let i = this.queueCursor; i < MAX_INSTANCED_MISSILES; i++) {
      if (this.renderQueue[i].active) {
        this.renderQueue[i].active = false;
      }
      this.bodyMesh.setMatrixAt(i, _zeroMat);
      this.noseMesh.setMatrixAt(i, _zeroMat);
      this.finMesh.setMatrixAt(i, _zeroMat);
      this.flameMesh.setMatrixAt(i, _zeroMat);
    }
    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.noseMesh.instanceMatrix.needsUpdate = true;
    this.finMesh.instanceMatrix.needsUpdate = true;
    this.flameMesh.instanceMatrix.needsUpdate = true;
    if (this.noseMesh.instanceColor) this.noseMesh.instanceColor.needsUpdate = true;
    if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.needsUpdate = true;
  }

  public spawnFlare(posDir: THREE.Vector3, driftDir: THREE.Vector3, radius: number): void {
    const idx = this.flareCursor;
    this.flareCursor = (this.flareCursor + 1) % MAX_INSTANCED_FLARES;
    const f = this.flares[idx];
    f.active = true;
    f.posDir.copy(posDir).normalize();
    f.driftDir.copy(driftDir);
    f.radius = radius;
    f.age = 0;
    f.maxAge = 2.2;
  }

  public clearAll(): void {
    this.queueCursor = 0;
    this.endFrame();
    for (let i = 0; i < MAX_INSTANCED_FLARES; i++) {
      this.flares[i].active = false;
      this.flareMesh.setMatrixAt(i, _zeroMat);
    }
    this.flareMesh.instanceMatrix.needsUpdate = true;
  }

  public updateFlares(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_INSTANCED_FLARES; i++) {
      const fl = this.flares[i];
      if (!fl.active) continue;
      dirty = true;
      fl.age += dt;
      if (fl.age >= fl.maxAge) {
        fl.active = false;
        this.flareMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      fl.posDir.addScaledVector(fl.driftDir, dt).normalize();
      fl.radius = Math.max(GLOBE_RADIUS + 0.12, fl.radius - dt * 0.35);
      _pos.copy(fl.posDir).multiplyScalar(fl.radius);
      _quat.identity();
      _scl.setScalar(Math.max(0.2, 1 - fl.age / fl.maxAge));
      _mat.compose(_pos, _quat, _scl);
      this.flareMesh.setMatrixAt(i, _mat);
    }
    if (dirty) {
      this.flareMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.bodyGeo.dispose();
    this.noseGeo.dispose();
    this.finGeo.dispose();
    this.flameGeo.dispose();
    this.flareGeo.dispose();
    this.bodyMat.dispose();
    this.noseMat.dispose();
    this.finMat.dispose();
    this.flameMat.dispose();
    this.flareMat.dispose();
  }
}

// ---------------------------------------------------------------------------
// 5. Instanced Cannon Tracers & AAA Flak Airburst Pool (2 Draw Calls)
// ---------------------------------------------------------------------------
const MAX_TRACERS = 128;
const MAX_FLAK_PUFFS = 48;

export class InstancedCannonPool {
  public readonly group = new THREE.Group();

  private readonly tracerGeo: THREE.BufferGeometry;
  private readonly flakPuffGeo: THREE.BufferGeometry;
  private readonly tracerMat: THREE.MeshBasicMaterial;
  private readonly flakPuffMat: THREE.MeshBasicMaterial;

  private readonly tracerMesh: THREE.InstancedMesh;
  private readonly flakPuffMesh: THREE.InstancedMesh;

  private tracerCursor = 0;
  private puffCursor = 0;

  constructor() {
    this.tracerGeo = new THREE.CylinderGeometry(0.015, 0.008, 0.28, 6);
    this.tracerGeo.rotateX(Math.PI / 2);

    this.flakPuffGeo = new THREE.IcosahedronGeometry(0.14, 1);

    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.flakPuffMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    this.tracerMesh = new THREE.InstancedMesh(this.tracerGeo, this.tracerMat, MAX_TRACERS);
    this.flakPuffMesh = new THREE.InstancedMesh(this.flakPuffGeo, this.flakPuffMat, MAX_FLAK_PUFFS);

    for (const im of [this.tracerMesh, this.flakPuffMesh]) {
      im.frustumCulled = false;
      this.group.add(im);
    }

    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracerMesh.setMatrixAt(i, _zeroMat);
      this.tracerMesh.setColorAt(i, _clr.setHex(0xfbbf24));
    }
    for (let i = 0; i < MAX_FLAK_PUFFS; i++) {
      this.flakPuffMesh.setMatrixAt(i, _zeroMat);
    }
  }

  public beginFrame(): void {
    this.tracerCursor = 0;
    this.puffCursor = 0;
  }

  public pushTracerInstance(
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    colorHex: number,
    scale: number = 1
  ): void {
    if (this.tracerCursor >= MAX_TRACERS) return;
    const idx = this.tracerCursor++;
    _scl.setScalar(scale);
    _mat.compose(pos, quat, _scl);
    this.tracerMesh.setMatrixAt(idx, _mat);
    this.tracerMesh.setColorAt(idx, _clr.setHex(colorHex));
  }

  public pushFlakPuffInstance(pos: THREE.Vector3, scale: number): void {
    if (this.puffCursor >= MAX_FLAK_PUFFS) return;
    const idx = this.puffCursor++;
    _quat.identity();
    _scl.setScalar(scale);
    _mat.compose(pos, _quat, _scl);
    this.flakPuffMesh.setMatrixAt(idx, _mat);
  }

  public endFrame(): void {
    for (let i = this.tracerCursor; i < MAX_TRACERS; i++) {
      this.tracerMesh.setMatrixAt(i, _zeroMat);
    }
    for (let i = this.puffCursor; i < MAX_FLAK_PUFFS; i++) {
      this.flakPuffMesh.setMatrixAt(i, _zeroMat);
    }
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    this.flakPuffMesh.instanceMatrix.needsUpdate = true;
    if (this.tracerMesh.instanceColor) this.tracerMesh.instanceColor.needsUpdate = true;
  }

  public clear(): void {
    this.beginFrame();
    this.endFrame();
  }

  public dispose(): void {
    this.tracerGeo.dispose();
    this.flakPuffGeo.dispose();
    this.tracerMat.dispose();
    this.flakPuffMat.dispose();
  }
}

