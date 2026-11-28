import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FACTIONS, getAircraftOrdnanceMode, type FactionId, type OrdnanceType } from '../geo/factions';
import {
  CUSTOM_REGION_CENTERS,
  DEFAULT_CUSTOM_MISSION,
  ERAS,
  type AircraftTier,
  type CustomMissionConfig,
  type EraId,
} from '../geo/eras';
import { MISSIONS, type MissionId } from '../geo/missions';
import {
  bearingDeg,
  getFriendlyCities,
  getMissionSamCities,
  getNavalPatrolSeeds,
  GLOBE_RADIUS,
  haversineKm,
  latLngToVec3,
  lookupGeoContext,
  pickNextBeaconLocation,
  vec3ToLatLng,
  type WorldLocation,
} from '../geo/worldData';
import { createEarthTextures } from '../three/earthTexture';
import {
  createAirToGroundMissile,
  createAsatMissile,
  createAtmosphereMesh,
  createBaseRepairRing,
  createExplosionBurst,
  createFighterJet,
  createGravityBomb,
  createHomeGpsPin,
  createKesslerDebrisCloud,
  createNavalUnit,
  createOilCollectible,
  createOrbitalDropMissile,
  createSalvageCrate,
  createSamMissile,
  createSamSite,
  createStarfield,
  createStarlinkSatellite,
  createStealthBomber,
  createWaypointPin,
  type ExplosionBurstHandle,
  type FighterJetHandle,
  type NavalUnitHandle,
  type SamSiteHandle,
  type StarlinkHandle,
} from '../three/proceduralModels';
import type { RadarPayload } from './RwrRadar';
import { soundEngine } from '../audio/soundEngine';
import { CONTRAILS, LIVERIES, type ContrailId, type LiveryId } from '../cosmetics/cosmetics';
import type { RemotePlayerState, SquadRoleId } from '../multiplayer/types';

export type GameStatus = 'idle' | 'playing' | 'paused' | 'mission_complete' | 'wasted';
export type ControlMode = 'arcade' | 'gps';
export type CameraMode = 'follow' | 'orbit';
export type AltitudeBand = 'LOW ALT' | 'STRATOSPHERE' | 'NEAR-SPACE';

export interface AsatScreenBracket {
  xPct: number;
  yPct: number;
  visible: boolean;
}

export interface TelemetrySnapshot {
  lat: number;
  lng: number;
  headingDeg: number;
  territory: string;
  isOcean: boolean;
  nearestCity: string;
  distanceToCityKm: number;
  score: number;
  length: number;
  distanceKm: number;
  beaconsCollected: number;
  missionGoalCount: number;
  jetLevel: AircraftTier;
  eraId: EraId;
  activeAircraftName: string;
  bombersInLine: number;
  altitudeKm: number;
  altitudeBand: AltitudeBand;
  pitchDeg: number;
  speedKmh: number;
  fuelPct: number;
  isLowFuel: boolean;
  isGliding: boolean;
  ordnanceType: OrdnanceType;
  groundTargetCity: string | null;
  navalTargetName: string | null;
  paintedTargetName: string | null;
  nearestBaseName: string | null;
  nearestBaseDistKm: number;
  salvageCount: number;
  navalDestroyed: number;
  overclockSec: number;
  downgradeCount: number;
  waypoint: { lat: number; lng: number } | null;
  groundStrikeRangeKm: number;
  groundAttackCooldownSec: number;
  escortBonusSec: number;
  samsSuppressed: number;
  canShootStarlink: boolean;
  starlinkLocked: boolean;
  asatBracket: AsatScreenBracket | null;
  starlinksDestroyed: number;
  asatCooldownSec: number;
  integrity: number;
  maxIntegrity: number;
  samLockCity: string | null;
  samSystemName: string;
  activeMissiles: number;
  strikeCooldownSec: number;
  endReason?: 'sam' | 'debris' | 'fuel' | 'completed';
  target: WorldLocation;
  targetDistanceKm: number;
  targetBearingDeg: number;
  countriesVisited: string[];
  radar: RadarPayload;
}

export interface EarthSnakeCanvasProps {
  status: GameStatus;
  factionId: FactionId;
  missionId: MissionId;
  eraId?: EraId;
  customConfig?: CustomMissionConfig;
  allyFactions?: FactionId[];
  squadRole?: SquadRoleId;
  liveryId?: LiveryId;
  contrailId?: ContrailId;
  remotePlayers?: RemotePlayerState[];
  controlMode: ControlMode;
  cameraMode: CameraMode;
  speedMultiplier: number;
  originCoords: { lat: number; lng: number };
  liveGpsCoords: { lat: number; lng: number } | null;
  steerInputRef: React.MutableRefObject<number>;
  climbInputRef: React.MutableRefObject<number>;
  boostRef: React.MutableRefObject<boolean>;
  resetSignal: number;
  orbitalStrikeSignal: number;
  groundAttackSignal: number;
  asatFireSignal: number;
  clearWaypointSignal?: number;
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onBeaconCaptured: (location: WorldLocation, totalBeacons: number) => void;
  onLevelUp: (newLevel: AircraftTier, aircraftTitle: string) => void;
  onTierDowngrade?: (newLevel: AircraftTier, aircraftTitle: string, source: string) => void;
  onSalvageCollected?: (totalSalvage: number, boostedTier: AircraftTier) => void;
  onBaseRepaired?: (baseName: string, restoredTier: AircraftTier) => void;
  onNavalDestroyed?: (unitName: string, totalNaval: number) => void;
  onWaypointSet?: (lat: number, lng: number) => void;
  onSamHit: (cityName: string, samName: string, remainingIntegrity: number) => void;
  onSamSuppressed: (cityName: string) => void;
  onDebrisHit: (remainingIntegrity: number) => void;
  onStarlinkDestroyed: (totalDestroyed: number) => void;
  onMissionComplete: (snapshot: TelemetrySnapshot) => void;
  onWasted: (finalSnapshot: TelemetrySnapshot) => void;
}

const MAX_BODY_SEGMENTS = 120;
const MAX_BOMBERS = 6;
const TRAIL_CAPACITY = 2600;
const TRAIL_STEP_RAD = 0.007;
const SEGMENT_TRAIL_STRIDE = 4;
const INITIAL_SEGMENTS = 10;
const MAX_INTEGRITY = 4;
const SAM_RADAR_RAD = 0.115;
const SAM_DANGER_WORLD_RADIUS = GLOBE_RADIUS * SAM_RADAR_RAD;
const MAX_ACTIVE_MISSILES = 4;
const STARLINK_COUNT = 18;
const STARLINK_RADIUS = GLOBE_RADIUS * 1.15;

// Pre-allocated math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _bankQuat = new THREE.Quaternion();
const _pitchQuat = new THREE.Quaternion();
const _pitchLocalAxis = new THREE.Vector3(1, 0, 0);
const _rollLocalAxis = new THREE.Vector3(0, 0, 1);
const _projVec = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _color = new THREE.Color();

interface ActiveSamMissile {
  mesh: THREE.Group;
  posDir: THREE.Vector3;
  headingDir: THREE.Vector3;
  age: number;
  maxLife: number;
  sourceCity: string;
}

interface StarlinkOrbitState {
  handle: StarlinkHandle;
  inclination: number;
  ascNode: number;
  phase: number;
  speed: number;
  worldPos: THREE.Vector3;
  destroyedTimer: number;
}

interface ActiveDropMissile {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  progress: number;
  duration: number;
  isStrike: boolean;
  strikeCity?: string;
  strikeNavalId?: string;
}

interface ActiveAsatMissile {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  predictedTargetPos: THREE.Vector3;
  satIndex: number;
  progress: number;
  duration: number;
}

interface ActiveGroundOrdnance {
  mesh: THREE.Group;
  mode: OrdnanceType;
  startPos: THREE.Vector3;
  forwardDir: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetCity?: string;
  targetNavalId?: string;
  suppressionSec: number;
  progress: number;
  duration: number;
}

interface KesslerDebrisState {
  mesh: THREE.Group;
  posDir: THREE.Vector3;
  driftAxis: THREE.Vector3;
  speed: number;
  ttl: number;
  radius: number;
}

export const EarthSnakeCanvas: React.FC<EarthSnakeCanvasProps> = ({
  status,
  factionId,
  missionId,
  eraId = 'present',
  customConfig = DEFAULT_CUSTOM_MISSION,
  allyFactions = [],
  squadRole = 'strike',
  liveryId = 'standard',
  contrailId = 'cyan_mach',
  remotePlayers = [],
  controlMode,
  cameraMode,
  speedMultiplier,
  originCoords,
  liveGpsCoords,
  steerInputRef,
  climbInputRef,
  boostRef,
  resetSignal,
  orbitalStrikeSignal,
  groundAttackSignal,
  asatFireSignal,
  clearWaypointSignal = 0,
  onTelemetry,
  onBeaconCaptured,
  onLevelUp,
  onTierDowngrade,
  onSalvageCollected,
  onBaseRepaired,
  onNavalDestroyed,
  onWaypointSet,
  onSamHit,
  onSamSuppressed,
  onDebrisHit,
  onStarlinkDestroyed,
  onMissionComplete,
  onWasted,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const propsRef = useRef({
    status,
    factionId,
    missionId,
    eraId,
    customConfig,
    allyFactions,
    squadRole,
    liveryId,
    contrailId,
    remotePlayers,
    controlMode,
    cameraMode,
    speedMultiplier,
    originCoords,
    liveGpsCoords,
    onTelemetry,
    onBeaconCaptured,
    onLevelUp,
    onTierDowngrade,
    onSalvageCollected,
    onBaseRepaired,
    onNavalDestroyed,
    onWaypointSet,
    onSamHit,
    onSamSuppressed,
    onDebrisHit,
    onStarlinkDestroyed,
    onMissionComplete,
    onWasted,
  });
  propsRef.current = {
    status,
    factionId,
    missionId,
    eraId,
    customConfig,
    allyFactions,
    squadRole,
    liveryId,
    contrailId,
    remotePlayers,
    controlMode,
    cameraMode,
    speedMultiplier,
    originCoords,
    liveGpsCoords,
    onTelemetry,
    onBeaconCaptured,
    onLevelUp,
    onTierDowngrade,
    onSalvageCollected,
    onBaseRepaired,
    onNavalDestroyed,
    onWaypointSet,
    onSamHit,
    onSamSuppressed,
    onDebrisHit,
    onStarlinkDestroyed,
    onMissionComplete,
    onWasted,
  };

  const simRef = useRef<{
    reset: () => void;
    syncOriginPin: () => void;
    rebuildFactionAssets: () => void;
    applyCosmetics: () => void;
    triggerOrbitalStrike: () => void;
    triggerGroundAttack: () => void;
    triggerAsatFire: () => void;
    clearWaypoint: () => void;
  } | null>(null);

  const allyKey = allyFactions.join(',');
  const customKey = `${customConfig.regionId}:${customConfig.threatLevel}:${customConfig.targetCount}:${customConfig.enableNaval}:${customConfig.enableOrbital}:${customConfig.startTier}`;

  useEffect(() => {
    simRef.current?.reset();
  }, [resetSignal]);

  useEffect(() => {
    simRef.current?.syncOriginPin();
  }, [originCoords.lat, originCoords.lng]);

  useEffect(() => {
    simRef.current?.rebuildFactionAssets();
    simRef.current?.reset();
  }, [factionId, missionId, eraId, allyKey, customKey]);

  useEffect(() => {
    simRef.current?.applyCosmetics();
  }, [liveryId, contrailId]);

  useEffect(() => {
    if (orbitalStrikeSignal > 0) {
      simRef.current?.triggerOrbitalStrike();
    }
  }, [orbitalStrikeSignal]);

  useEffect(() => {
    if (groundAttackSignal > 0) {
      simRef.current?.triggerGroundAttack();
    }
  }, [groundAttackSignal]);

  useEffect(() => {
    if (asatFireSignal > 0) {
      simRef.current?.triggerAsatFire();
    }
  }, [asatFireSignal]);

  useEffect(() => {
    if (clearWaypointSignal > 0) {
      simRef.current?.clearWaypoint();
    }
  }, [clearWaypointSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL2 rendering context could not be initialized on this device.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Graphics context paused. Restoring Earth viewport...');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene & Lighting
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050912);
    scene.fog = new THREE.FogExp2(0x050912, 0.0026);

    const computeResponsiveFov = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      if (aspect < 0.85) return THREE.MathUtils.clamp(62 - aspect * 8, 52, 62);
      if (aspect > 2.0) return 45;
      return 48;
    };
    let viewportWidth = container.clientWidth;
    let viewportHeight = Math.max(container.clientHeight, 1);

    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(viewportWidth, viewportHeight),
      viewportWidth / viewportHeight,
      0.1,
      360
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x050a14, 0.55);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
    sunLight.position.set(42, 22, 34);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 115;
    const d = 26;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-36, -15, -34);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = GLOBE_RADIUS + 4.0;
    controls.maxDistance = GLOBE_RADIUS + 42;
    controls.rotateSpeed = 0.65;
    controls.enabled = false;

    // Larger 3D Earth Globe + True Terrain/Mountain Vertex Relief + Day-Night City Lights
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const earthTextures = createEarthTextures(maxAniso);
    const sunDirUniform = { value: sunLight.position.clone().normalize() };
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 160, 112);

    // Displace landmasses & mountain belts in 3D geometry so Rockies, Alps, Urals, Himalayas, and Siberia stand proud
    const earthPosAttr = earthGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < earthPosAttr.count; i++) {
      _v1.fromBufferAttribute(earthPosAttr, i);
      const { lat, lng } = vec3ToLatLng(_v1);
      const relief = earthTextures.sampleTerrainRelief(lat, lng);
      if (relief > 0) {
        _v1.normalize().multiplyScalar(GLOBE_RADIUS + relief * 0.34);
        earthPosAttr.setXYZ(i, _v1.x, _v1.y, _v1.z);
      }
    }
    earthPosAttr.needsUpdate = true;
    earthGeo.computeVertexNormals();

    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTextures.colorMap,
      roughnessMap: earthTextures.roughnessMap,
      bumpMap: earthTextures.bumpMap,
      bumpScale: 0.16,
      metalness: 0.08,
      roughness: 0.9,
    });
    earthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = sunDirUniform;
      shader.uniforms.uNightMap = { value: earthTextures.nightMap };
      shader.vertexShader = shader.vertexShader
        .replace(
          'void main() {',
          'varying vec2 vEarthUv;\nvarying vec3 vWorldNormalEarth;\nvoid main() {'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvEarthUv = uv;\nvWorldNormalEarth = normalize(mat3(modelMatrix) * objectNormal);'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          'uniform vec3 uSunDir;\nuniform sampler2D uNightMap;\nvarying vec2 vEarthUv;\nvarying vec3 vWorldNormalEarth;\nvoid main() {'
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float sunDot = dot(normalize(vWorldNormalEarth), normalize(uSunDir));
          float nightFactor = smoothstep(0.18, -0.22, sunDot);
          vec3 cityGlow = texture2D(uNightMap, vEarthUv).rgb * nightFactor * 1.45;
          totalEmissiveRadiance += cityGlow;`
        );
    };
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.receiveShadow = true;
    scene.add(earthMesh);

    const atmosphereMesh = createAtmosphereMesh(GLOBE_RADIUS);
    scene.add(atmosphereMesh);

    const orbitRingGeo = new THREE.TorusGeometry(GLOBE_RADIUS * 1.12, 0.022, 8, 160);
    orbitRingGeo.rotateX(Math.PI / 2);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    scene.add(orbitRing);

    const starfield = createStarfield(1600);
    scene.add(starfield);

    // Starlink Constellation (3 inclined orbital planes)
    const starlinkSats: StarlinkOrbitState[] = [];
    for (let i = 0; i < STARLINK_COUNT; i++) {
      const planeIdx = i % 3;
      const satInPlane = Math.floor(i / 3);
      const handle = createStarlinkSatellite();
      handle.group.scale.setScalar(1.35);
      scene.add(handle.group);
      starlinkSats.push({
        handle,
        inclination: THREE.MathUtils.degToRad(38 + planeIdx * 24),
        ascNode: THREE.MathUtils.degToRad(planeIdx * 120),
        phase: (satInPlane / (STARLINK_COUNT / 3)) * Math.PI * 2,
        speed: 0.16 + planeIdx * 0.02,
        worldPos: new THREE.Vector3(),
        destroyedTimer: 0,
      });
    }

    // Starlink Objective Laser Beam (from closest overhead satellite down to next objective)
    const laserPositions = new Float32Array(6);
    const laserGeo = new THREE.BufferGeometry();
    laserGeo.setAttribute('position', new THREE.BufferAttribute(laserPositions, 3));
    const laserMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
    });
    const starlinkLaser = new THREE.Line(laserGeo, laserMat);
    starlinkLaser.frustumCulled = false;
    scene.add(starlinkLaser);

    // ASAT Lock Targeting Line (from fighter to locked Starlink satellite)
    const asatLinePositions = new Float32Array(6);
    const asatLineGeo = new THREE.BufferGeometry();
    asatLineGeo.setAttribute('position', new THREE.BufferAttribute(asatLinePositions, 3));
    const asatLineMat = new THREE.LineBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.85,
    });
    const asatTargetLine = new THREE.Line(asatLineGeo, asatLineMat);
    asatTargetLine.frustumCulled = false;
    asatTargetLine.visible = false;
    scene.add(asatTargetLine);

    // ASAT Missile Exhaust Trail Line
    const asatTrailPositions = new Float32Array(6);
    const asatTrailGeo = new THREE.BufferGeometry();
    asatTrailGeo.setAttribute('position', new THREE.BufferAttribute(asatTrailPositions, 3));
    const asatTrailMat = new THREE.LineBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.9,
    });
    const asatTrailLine = new THREE.Line(asatTrailGeo, asatTrailMat);
    asatTrailLine.frustumCulled = false;
    asatTrailLine.visible = false;
    scene.add(asatTrailLine);

    const dropMissiles: ActiveDropMissile[] = [];
    const activeAsatMissiles: ActiveAsatMissile[] = [];
    const activeGroundOrdnance: ActiveGroundOrdnance[] = [];
    const activeExplosions: ExplosionBurstHandle[] = [];
    const kesslerDebris: KesslerDebrisState[] = [];

    // Lead Fighter Jet + Faction Stealth Bomber Escort Line + Wingtip Vapor Trails + Contrail Wake
    let jetLevel: AircraftTier =
      propsRef.current.missionId === 'custom' ? propsRef.current.customConfig.startTier : 1;
    const initLivery = LIVERIES[propsRef.current.liveryId]?.overrideColors ?? null;
    const initContrail = CONTRAILS[propsRef.current.contrailId];
    let leadJet: FighterJetHandle = createFighterJet(
      propsRef.current.factionId,
      jetLevel,
      initLivery,
      initContrail?.primaryHex,
      propsRef.current.eraId
    );
    leadJet.group.scale.setScalar(1.22);
    scene.add(leadJet.group);

    const VAPOR_COUNT = 44;
    const leftVaporArr = new Float32Array(VAPOR_COUNT * 3);
    const rightVaporArr = new Float32Array(VAPOR_COUNT * 3);
    const leftVaporGeo = new THREE.BufferGeometry();
    const rightVaporGeo = new THREE.BufferGeometry();
    leftVaporGeo.setAttribute('position', new THREE.BufferAttribute(leftVaporArr, 3));
    rightVaporGeo.setAttribute('position', new THREE.BufferAttribute(rightVaporArr, 3));
    const vaporMat = new THREE.LineBasicMaterial({
      color: initContrail?.tailHex ?? 0xe0f2fe,
      transparent: true,
      opacity: 0.42,
    });
    const leftVaporLine = new THREE.Line(leftVaporGeo, vaporMat);
    const rightVaporLine = new THREE.Line(rightVaporGeo, vaporMat);
    leftVaporLine.frustumCulled = false;
    rightVaporLine.frustumCulled = false;
    scene.add(leftVaporLine, rightVaporLine);
    let vaporSampleCount = 0;

    const stealthBombers: THREE.Group[] = [];
    const syncBomberMeshes = (accentHex: number, fId: FactionId) => {
      const liv = LIVERIES[propsRef.current.liveryId]?.overrideColors ?? null;
      while (stealthBombers.length > 0) {
        scene.remove(stealthBombers.pop()!);
      }
      for (let i = 0; i < MAX_BOMBERS; i++) {
        const bomber = createStealthBomber(accentHex, fId, liv);
        bomber.scale.setScalar(1.12);
        bomber.visible = false;
        scene.add(bomber);
        stealthBombers.push(bomber);
      }
    };
    syncBomberMeshes(FACTIONS[propsRef.current.factionId].accentHex, propsRef.current.factionId);

    const segGeo = new THREE.CylinderGeometry(0.055, 0.095, 0.22, 10);
    segGeo.rotateX(Math.PI / 2);
    const segMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.25,
      roughness: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    const wakeInstanced = new THREE.InstancedMesh(segGeo, segMat, MAX_BODY_SEGMENTS);
    wakeInstanced.frustumCulled = false;
    const applyContrailColors = () => {
      const trail = CONTRAILS[propsRef.current.contrailId] ?? CONTRAILS.cyan_mach;
      vaporMat.color.setHex(trail.tailHex);
      const tailClr = new THREE.Color(trail.tailHex);
      for (let i = 0; i < MAX_BODY_SEGMENTS; i++) {
        const t = i / MAX_BODY_SEGMENTS;
        if (i % 6 === 5) {
          _color.setHex(0xf59e0b);
        } else {
          _color.setHex(trail.primaryHex).lerp(tailClr, Math.min(1, t * 1.5));
        }
        wakeInstanced.setColorAt(i, _color);
      }
      if (wakeInstanced.instanceColor) wakeInstanced.instanceColor.needsUpdate = true;
    };
    applyContrailColors();
    scene.add(wakeInstanced);

    const oilTarget = createOilCollectible();
    oilTarget.group.scale.setScalar(1.28);
    scene.add(oilTarget.group);

    const homePin = createHomeGpsPin();
    homePin.group.scale.setScalar(1.2);
    scene.add(homePin.group);

    // Faction-specific Hostile SAM Batteries, Friendly Repair Bases, Naval Patrols, Salvage Pods & Waypoint
    interface SamSiteState {
      city: WorldLocation;
      posDir: THREE.Vector3;
      handle: SamSiteHandle;
      cooldown: number;
      suppressedTimer: number;
    }
    interface BaseRepairState {
      city: WorldLocation;
      posDir: THREE.Vector3;
      mesh: THREE.Group;
      cooldown: number;
    }
    interface NavalPatrolState {
      id: string;
      name: string;
      kind: 'carrier' | 'submarine' | 'dreadnought';
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
      handle: NavalUnitHandle;
      destroyedTimer: number;
      submerged: boolean;
      phase: number;
    }
    interface SalvagePodState {
      posDir: THREE.Vector3;
      mesh: THREE.Group;
      ttl: number;
    }

    let samSites: SamSiteState[] = [];
    let baseRepairSites: BaseRepairState[] = [];
    let navalPatrols: NavalPatrolState[] = [];
    const salvagePods: SalvagePodState[] = [];
    const activeMissiles: ActiveSamMissile[] = [];

    const waypointPin = createWaypointPin();
    waypointPin.scale.setScalar(1.3);
    waypointPin.visible = false;
    scene.add(waypointPin);
    let activeWaypoint: { lat: number; lng: number; posDir: THREE.Vector3 } | null = null;

    // Orbital Target Painting Beam (Cyan designator from Spy/Starlink down to painted SAM/Naval threat)
    const paintBeamPositions = new Float32Array(6);
    const paintBeamGeo = new THREE.BufferGeometry();
    paintBeamGeo.setAttribute('position', new THREE.BufferAttribute(paintBeamPositions, 3));
    const paintBeamMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    const paintBeamLine = new THREE.Line(paintBeamGeo, paintBeamMat);
    paintBeamLine.frustumCulled = false;
    paintBeamLine.visible = false;
    scene.add(paintBeamLine);
    let paintedTarget: { name: string; posDir: THREE.Vector3; timer: number } | null = null;

    const clearMissiles = () => {
      while (activeMissiles.length > 0) {
        scene.remove(activeMissiles.pop()!.mesh);
      }
      while (dropMissiles.length > 0) {
        scene.remove(dropMissiles.pop()!.mesh);
      }
      while (activeAsatMissiles.length > 0) {
        scene.remove(activeAsatMissiles.pop()!.mesh);
      }
      while (activeGroundOrdnance.length > 0) {
        scene.remove(activeGroundOrdnance.pop()!.mesh);
      }
      while (activeExplosions.length > 0) {
        scene.remove(activeExplosions.pop()!.group);
      }
      while (kesslerDebris.length > 0) {
        scene.remove(kesslerDebris.pop()!.mesh);
      }
      while (salvagePods.length > 0) {
        scene.remove(salvagePods.pop()!.mesh);
      }
      asatTrailLine.visible = false;
      paintBeamLine.visible = false;
    };

    const spawnExplosion = (worldPos: THREE.Vector3, colorHex: number, scaleMult: number = 1) => {
      const burst = createExplosionBurst(colorHex);
      burst.group.position.copy(worldPos);
      _v1.copy(worldPos).normalize();
      burst.group.quaternion.setFromUnitVectors(_up, _v1);
      burst.group.scale.setScalar(scaleMult);
      scene.add(burst.group);
      activeExplosions.push(burst);
    };

    const spawnSalvagePod = (unitDir: THREE.Vector3) => {
      if (salvagePods.length >= 6) {
        scene.remove(salvagePods.shift()!.mesh);
      }
      const mesh = createSalvageCrate();
      mesh.scale.setScalar(1.22);
      mesh.position.copy(unitDir).multiplyScalar(GLOBE_RADIUS + 0.14);
      mesh.quaternion.setFromUnitVectors(_up, unitDir);
      scene.add(mesh);
      salvagePods.push({
        posDir: unitDir.clone().normalize(),
        mesh,
        ttl: 45,
      });
    };

    const getEffectiveThreatMult = (mId: MissionId, eId: EraId): number => {
      const eraMult = ERAS[eId].samDensityMult;
      if (mId !== 'custom') return eraMult;
      const lvl = propsRef.current.customConfig.threatLevel;
      const customMult = lvl === 'low' ? 0.72 : lvl === 'high' ? 1.32 : 1.0;
      return eraMult * customMult;
    };

    const rebuildSamSites = (fId: FactionId, mId: MissionId, eId: EraId, allies: FactionId[]) => {
      for (const s of samSites) {
        scene.remove(s.handle.group);
      }
      const radarScale = MISSIONS[mId].samRadarMult * getEffectiveThreatMult(mId, eId);
      samSites = getMissionSamCities(fId, mId, allies).map((city) => {
        const handle = createSamSite(SAM_DANGER_WORLD_RADIUS * radarScale);
        handle.group.scale.setScalar(1.22);
        const pDir = latLngToVec3(city.lat, city.lng, 1).normalize();
        handle.group.position.copy(pDir).multiplyScalar(GLOBE_RADIUS + 0.14);
        handle.group.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(handle.group);
        return {
          city,
          posDir: pDir,
          handle,
          cooldown: 0.7,
          suppressedTimer: 0,
        };
      });
    };

    const rebuildBaseRepairSites = (fId: FactionId, allies: FactionId[]) => {
      for (const b of baseRepairSites) {
        scene.remove(b.mesh);
      }
      baseRepairSites = getFriendlyCities(fId, allies)
        .slice(0, 8)
        .map((city) => {
          const mesh = createBaseRepairRing();
          mesh.scale.setScalar(1.18);
          const pDir = latLngToVec3(city.lat, city.lng, 1).normalize();
          mesh.position.copy(pDir).multiplyScalar(GLOBE_RADIUS + 0.13);
          mesh.quaternion.setFromUnitVectors(_up, pDir);
          scene.add(mesh);
          return {
            city,
            posDir: pDir,
            mesh,
            cooldown: 0,
          };
        });
    };

    const rebuildNavalPatrols = (mId: MissionId, eId: EraId) => {
      for (const n of navalPatrols) {
        scene.remove(n.handle.group);
      }
      if (mId === 'custom' && !propsRef.current.customConfig.enableNaval) {
        navalPatrols = [];
        return;
      }
      navalPatrols = getNavalPatrolSeeds(mId, ERAS[eId].navalFlavor).map((seed, idx) => {
        const handle = createNavalUnit(seed.kind);
        handle.group.scale.setScalar(1.25);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        const northRef = new THREE.Vector3(0, 1, 0);
        const eastRef = new THREE.Vector3().crossVectors(northRef, pDir).normalize();
        const head = eastRef.clone().addScaledVector(northRef, idx % 2 === 0 ? 0.35 : -0.35).normalize();
        handle.group.position.copy(pDir).multiplyScalar(GLOBE_RADIUS + 0.08);
        scene.add(handle.group);
        return {
          id: seed.id,
          name: seed.name,
          kind: seed.kind,
          posDir: pDir,
          headDir: head,
          handle,
          destroyedTimer: 0,
          submerged: false,
          phase: idx * 1.3,
        };
      });
    };

    const swapLeadJet = (fId: FactionId, tier: AircraftTier, eId: EraId = propsRef.current.eraId) => {
      scene.remove(leadJet.group);
      const liv = LIVERIES[propsRef.current.liveryId]?.overrideColors ?? null;
      const trail = CONTRAILS[propsRef.current.contrailId];
      leadJet = createFighterJet(fId, tier, liv, trail?.primaryHex, eId);
      leadJet.group.scale.setScalar(1.22);
      scene.add(leadJet.group);
    };

    // Live Multiplayer Peer Jets + Friendly AI Escort Support Squadron
    interface PeerJetEntry {
      handle: FighterJetHandle;
      factionId: FactionId;
      jetLevel: 1 | 2 | 3;
      curPosDir: THREE.Vector3;
      curHeadDir: THREE.Vector3;
      curAltKm: number;
    }
    const peerJets = new Map<string, PeerJetEntry>();
    const aiEscortJets: {
      handle: FighterJetHandle;
      factionId: FactionId;
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
    }[] = [];

    const syncAiEscortMeshes = (fId: FactionId, eId: EraId = propsRef.current.eraId) => {
      while (aiEscortJets.length > 0) {
        scene.remove(aiEscortJets.pop()!.handle.group);
      }
      for (let i = 0; i < 2; i++) {
        const handle = createFighterJet(fId, 1, null, undefined, eId);
        handle.group.scale.setScalar(0.95);
        handle.group.visible = false;
        scene.add(handle.group);
        aiEscortJets.push({
          handle,
          factionId: fId,
          posDir: new THREE.Vector3(0, 1, 0),
          headDir: new THREE.Vector3(1, 0, 0),
        });
      }
    };
    syncAiEscortMeshes(propsRef.current.factionId, propsRef.current.eraId);

    rebuildSamSites(
      propsRef.current.factionId,
      propsRef.current.missionId,
      propsRef.current.eraId,
      propsRef.current.allyFactions
    );
    rebuildBaseRepairSites(propsRef.current.factionId, propsRef.current.allyFactions);
    rebuildNavalPatrols(propsRef.current.missionId, propsRef.current.eraId);

    // Great-Circle Guidance Arc toward Next Objective
    const ARC_POINTS = 32;
    const arcPositions = new Float32Array(ARC_POINTS * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    const arcMat = new THREE.LineDashedMaterial({
      color: 0x10b981,
      dashSize: 0.28,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.8,
    });
    const guideArc = new THREE.Line(arcGeo, arcMat);
    guideArc.frustumCulled = false;
    scene.add(guideArc);

    // Surface Shockwave Ring
    const waveGeo = new THREE.RingGeometry(0.18, 0.28, 32);
    waveGeo.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shockwave = new THREE.Mesh(waveGeo, waveMat);
    shockwave.visible = false;
    scene.add(shockwave);
    let waveAge = 99;

    // Simulation State
    const posDir = new THREE.Vector3();
    const headingDir = new THREE.Vector3();
    const oilPosDir = new THREE.Vector3();
    const trailBuffer: THREE.Vector3[] = Array.from(
      { length: TRAIL_CAPACITY },
      () => new THREE.Vector3(0, 1, 0)
    );
    const trailRadiusBuffer = new Float32Array(TRAIL_CAPACITY);
    trailRadiusBuffer.fill(GLOBE_RADIUS);
    let trailHead = 0;
    let trailCount = 0;
    let accumArcSinceSample = 0;

    let altitudeKm = 10;
    let pitchAngle = 0;
    let currentSpeedKmh = 950;
    let fuelPct = 100;
    let isGliding = false;
    let lowFuelWarnTimer = 0;
    let samLockWarnTimer = 0;
    let groundAttackCooldown = 0;
    let pylonPodsFired = 0;
    let bayFlashTimer = 0;
    let samsSuppressedCount = 0;
    let segmentCount = INITIAL_SEGMENTS;
    let score = 0;
    let distanceKm = 0;
    let beaconsCollected = 0;
    let bombersInLine = 0;
    let starlinksDestroyed = 0;
    let lockedStarlinkIdx = -1;
    let asatCooldown = 0;
    let integrity = MAX_INTEGRITY;
    let invulnTimer = 0;
    let bankAngle = 0;
    let combo = 0;
    let lastCaptureTime = 0;
    let samLockCity: string | null = null;
    let groundTargetCity: string | null = null;
    let navalTargetName: string | null = null;
    let salvageCount = 0;
    let navalDestroyedCount = 0;
    let overclockSec = 0;
    let downgradeCount = 0;
    let nearestBaseName: string | null = null;
    let nearestBaseDistKm = 0;
    let missionCompletedTriggered = false;
    let starlinkDropCooldown = 1.8;
    let orbitalStrikeCooldown = 0;
    let closestSatRef: StarlinkOrbitState = starlinkSats[0];
    let shakeTrauma = 0;
    let hitStopTimer = 0;

    const getMissionStartCoords = () => {
      const mId = propsRef.current.missionId;
      if (mId === 'custom') {
        const reg = propsRef.current.customConfig.regionId;
        if (reg === 'gps') return propsRef.current.originCoords;
        const center = CUSTOM_REGION_CENTERS[reg];
        return { lat: center.lat, lng: center.lng };
      }
      const m = MISSIONS[mId];
      if (m.useOriginCoords) return propsRef.current.originCoords;
      return { lat: m.centerLat, lng: m.centerLng };
    };

    const getCustomCenterParam = () => {
      if (propsRef.current.missionId !== 'custom') return undefined;
      const reg = propsRef.current.customConfig.regionId;
      if (reg === 'gps') {
        return {
          lat: propsRef.current.originCoords.lat,
          lng: propsRef.current.originCoords.lng,
          radiusKm: 2800,
        };
      }
      const c = CUSTOM_REGION_CENTERS[reg];
      return { lat: c.lat, lng: c.lng, radiusKm: c.radiusKm };
    };

    const getGoalCount = (): number =>
      propsRef.current.missionId === 'custom'
        ? propsRef.current.customConfig.targetCount
        : MISSIONS[propsRef.current.missionId].targetCount;

    const isOrbitalEnabled = (): boolean =>
      propsRef.current.missionId !== 'custom' || propsRef.current.customConfig.enableOrbital;

    const startPt = getMissionStartCoords();
    let currentTarget: WorldLocation = pickNextBeaconLocation(
      startPt.lat,
      startPt.lng,
      startPt.lat,
      startPt.lng,
      0,
      propsRef.current.controlMode,
      propsRef.current.factionId,
      propsRef.current.missionId,
      getCustomCenterParam(),
      propsRef.current.allyFactions
    );
    const visitedCountriesSet = new Set<string>();
    let lastTelemetryTime = -1;
    let currentGeoCtx = lookupGeoContext(startPt.lat, startPt.lng);

    const placeObjectOnGlobe = (obj: THREE.Object3D, unitDir: THREE.Vector3, radius: number) => {
      obj.position.copy(unitDir).multiplyScalar(radius);
      obj.quaternion.setFromUnitVectors(_up, unitDir);
    };

    const syncOriginPin = () => {
      const { lat, lng } = propsRef.current.originCoords;
      latLngToVec3(lat, lng, 1, _v1).normalize();
      placeObjectOnGlobe(homePin.group, _v1, GLOBE_RADIUS);
    };

    const placeOilTarget = (loc: WorldLocation) => {
      latLngToVec3(loc.lat, loc.lng, 1, oilPosDir).normalize();
      placeObjectOnGlobe(oilTarget.group, oilPosDir, GLOBE_RADIUS + 0.14);
    };

    const altToWorldRadius = (altKm: number): number =>
      GLOBE_RADIUS + 0.38 + Math.max(0, (altKm - 8) * 0.034);

    const getAltitudeBand = (altKm: number): AltitudeBand => {
      if (altKm >= 55) return 'NEAR-SPACE';
      if (altKm >= 19) return 'STRATOSPHERE';
      return 'LOW ALT';
    };

    const pushTrailPoint = (dir: THREE.Vector3, worldRadius: number) => {
      trailHead = (trailHead + 1) % TRAIL_CAPACITY;
      trailBuffer[trailHead].copy(dir);
      trailRadiusBuffer[trailHead] = worldRadius;
      if (trailCount < TRAIL_CAPACITY) trailCount++;
    };

    const getTrailPoint = (stepsBack: number, out: THREE.Vector3): boolean => {
      if (stepsBack >= trailCount) return false;
      const idx = (trailHead - stepsBack + TRAIL_CAPACITY) % TRAIL_CAPACITY;
      out.copy(trailBuffer[idx]);
      return true;
    };

    const getTrailRadius = (stepsBack: number): number => {
      if (stepsBack >= trailCount) return GLOBE_RADIUS;
      const idx = (trailHead - stepsBack + TRAIL_CAPACITY) % TRAIL_CAPACITY;
      return trailRadiusBuffer[idx];
    };

    const orientCraftOnGlobe = (
      obj: THREE.Object3D,
      unitPos: THREE.Vector3,
      unitHeading: THREE.Vector3,
      rollRad: number,
      radius: number = GLOBE_RADIUS,
      pitchRad: number = 0
    ) => {
      _yAxis.copy(unitPos).normalize();
      _zAxis.copy(unitHeading).normalize();
      _xAxis.crossVectors(_yAxis, _zAxis).normalize();
      _zAxis.crossVectors(_xAxis, _yAxis).normalize();

      _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
      _quat.setFromRotationMatrix(_mat4);
      if (Math.abs(pitchRad) > 0.001) {
        _pitchQuat.setFromAxisAngle(_pitchLocalAxis, -pitchRad);
        _quat.multiply(_pitchQuat);
      }
      if (Math.abs(rollRad) > 0.001) {
        _bankQuat.setFromAxisAngle(_rollLocalAxis, rollRad);
        _quat.multiply(_bankQuat);
      }
      obj.position.copy(unitPos).multiplyScalar(radius);
      obj.quaternion.copy(_quat);
    };

    const getStrikeRangeRad = (altKm: number, pitchRad: number): number => {
      const roleMult = propsRef.current.squadRole === 'recon' ? 1.25 : 1.0;
      const paintMult = paintedTarget && paintedTarget.timer > 0 ? 1.35 : 1.0;
      return (
        (0.18 + ((altKm - 8) / 70) * 0.22 + (pitchRad < -0.05 ? 0.06 : 0) + bombersInLine * 0.02) *
        roleMult *
        paintMult
      );
    };

    const pushWingtipVapor = () => {
      leadJet.group.updateMatrixWorld(true);
      _v1.copy(leadJet.leftWingtipLocal);
      leadJet.group.localToWorld(_v1);
      _v2.copy(leadJet.rightWingtipLocal);
      leadJet.group.localToWorld(_v2);

      if (vaporSampleCount === 0) {
        for (let i = 0; i < VAPOR_COUNT; i++) {
          leftVaporArr[i * 3] = _v1.x;
          leftVaporArr[i * 3 + 1] = _v1.y;
          leftVaporArr[i * 3 + 2] = _v1.z;
          rightVaporArr[i * 3] = _v2.x;
          rightVaporArr[i * 3 + 1] = _v2.y;
          rightVaporArr[i * 3 + 2] = _v2.z;
        }
        vaporSampleCount = VAPOR_COUNT;
      } else {
        leftVaporArr.copyWithin(3, 0, (VAPOR_COUNT - 1) * 3);
        leftVaporArr[0] = _v1.x;
        leftVaporArr[1] = _v1.y;
        leftVaporArr[2] = _v1.z;

        rightVaporArr.copyWithin(3, 0, (VAPOR_COUNT - 1) * 3);
        rightVaporArr[0] = _v2.x;
        rightVaporArr[1] = _v2.y;
        rightVaporArr[2] = _v2.z;
      }
      leftVaporGeo.attributes.position.needsUpdate = true;
      rightVaporGeo.attributes.position.needsUpdate = true;
    };

    const getActiveAircraftTitle = (): string => {
      const eId = propsRef.current.eraId;
      if (jetLevel === 0 || eId === 'past_ww1' || eId === 'past_ww2') {
        return ERAS[eId].tierNames[jetLevel];
      }
      const f = FACTIONS[propsRef.current.factionId];
      if (jetLevel === 1) return f.level1Jet;
      if (jetLevel === 2) return f.level2Jet;
      return f.level3Title;
    };

    const updateVisuals = (recordVapor: boolean = false) => {
      const jetRadius = altToWorldRadius(altitudeKm);
      orientCraftOnGlobe(leadJet.group, posDir, headingDir, bankAngle, jetRadius, pitchAngle);
      leadJet.group.visible = invulnTimer <= 0 || Math.floor(invulnTimer * 16) % 2 === 0;

      if (recordVapor) {
        pushWingtipVapor();
      }

      const isBoost = boostRef.current && !isGliding;
      const isClimb = climbInputRef.current > 0 && !isGliding;
      const pulse = isBoost || isClimb ? 1 + Math.sin(performance.now() * 0.04) * 0.16 : 1;
      const plumeLength = isGliding
        ? 0.22
        : isBoost
        ? 2.55 * pulse
        : isClimb
        ? 1.55 * pulse
        : 1.0;
      const plumeWidth = isGliding ? 0.5 : isBoost ? 1.28 : 1.0;
      leadJet.leftPlume.scale.set(plumeWidth, plumeWidth, plumeLength);
      leadJet.rightPlume.scale.set(plumeWidth, plumeWidth, plumeLength);

      vaporMat.opacity = isGliding
        ? 0.14
        : Math.min(
            0.78,
            0.26 + (isBoost ? 0.28 : 0) + Math.abs(bankAngle) * 0.42 + Math.abs(pitchAngle) * 0.45
          );

      // Update belly bay flash indicator or visible pylon missile pods
      if (leadJet.bayDoor) {
        leadJet.bayDoor.scale.x = bayFlashTimer > 0 ? 1.75 : 1.0;
      }
      if (leadJet.pylonPods.length > 0) {
        leadJet.pylonPods.forEach((pod, idx) => {
          pod.visible = groundAttackCooldown <= 0 || idx >= pylonPodsFired;
        });
      }

      // Update Stealth Bombers flying in escort formation behind lead fighter
      for (let b = 0; b < stealthBombers.length; b++) {
        const bomber = stealthBombers[b];
        if (b < bombersInLine) {
          const stepsBack = (b + 1) * 16;
          if (getTrailPoint(stepsBack, _v1) && getTrailPoint(Math.max(0, stepsBack - 1), _v2)) {
            _zAxis.copy(_v2).sub(_v1);
            _zAxis.addScaledVector(_v1, -_zAxis.dot(_v1)).normalize();
            if (_zAxis.lengthSq() < 0.01) _zAxis.copy(headingDir);
            orientCraftOnGlobe(
              bomber,
              _v1,
              _zAxis,
              bankAngle * 0.45,
              getTrailRadius(stepsBack),
              pitchAngle * 0.45
            );
            bomber.visible = true;
          } else {
            bomber.visible = false;
          }
        } else {
          bomber.visible = false;
        }
      }

      // Update contrail / influence wake instances
      wakeInstanced.count = Math.min(segmentCount, MAX_BODY_SEGMENTS);
      for (let i = 0; i < wakeInstanced.count; i++) {
        const stepsBack = (i + 1) * SEGMENT_TRAIL_STRIDE;
        let segRad = jetRadius;
        if (!getTrailPoint(stepsBack, _v1)) {
          _v1.copy(posDir).addScaledVector(headingDir, -0.011 * stepsBack).normalize();
        } else {
          segRad = getTrailRadius(stepsBack);
        }
        if (!getTrailPoint(Math.max(0, stepsBack - 1), _v2)) {
          _v2.copy(posDir);
        }
        _yAxis.copy(_v1).normalize();
        _zAxis.copy(_v2).sub(_v1);
        if (_zAxis.lengthSq() < 1e-8) {
          _zAxis.copy(headingDir);
        }
        _zAxis.addScaledVector(_yAxis, -_zAxis.dot(_yAxis)).normalize();
        _xAxis.crossVectors(_yAxis, _zAxis).normalize();

        _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
        _quat.setFromRotationMatrix(_mat4);

        const taper = 1.0 - (i / Math.max(wakeInstanced.count, 1)) * 0.55;
        _scale.set(taper, taper, taper);
        _v3.copy(_v1).multiplyScalar(segRad + 0.22);
        _mat4.compose(_v3, _quat, _scale);
        wakeInstanced.setMatrixAt(i, _mat4);
      }
      wakeInstanced.instanceMatrix.needsUpdate = true;

      // Update Great-Circle Guidance Arc toward Waypoint (if set) or Next Objective
      const guideDir = activeWaypoint ? activeWaypoint.posDir : oilPosDir;
      arcMat.color.setHex(activeWaypoint ? 0xfbbf24 : 0x10b981);
      const dot = THREE.MathUtils.clamp(posDir.dot(guideDir), -1, 1);
      const totalAngle = Math.acos(dot);
      const arcSpan = Math.min(totalAngle, 0.65);
      const posAttr = arcGeo.getAttribute('position') as THREE.BufferAttribute;

      if (totalAngle > 0.03) {
        guideArc.visible = true;
        _v2.copy(guideDir).addScaledVector(posDir, -dot);
        if (_v2.lengthSq() > 1e-8) {
          _v2.normalize();
          for (let i = 0; i < ARC_POINTS; i++) {
            const frac = i / (ARC_POINTS - 1);
            const theta = 0.04 + frac * Math.max(0.01, arcSpan - 0.04);
            _v3
              .copy(posDir)
              .multiplyScalar(Math.cos(theta))
              .addScaledVector(_v2, Math.sin(theta))
              .multiplyScalar(GLOBE_RADIUS + 0.16);
            posAttr.setXYZ(i, _v3.x, _v3.y, _v3.z);
          }
          posAttr.needsUpdate = true;
          guideArc.computeLineDistances();
        }
      } else {
        guideArc.visible = false;
      }
    };

    const _radarRight = new THREE.Vector3();
    const _radarTangent = new THREE.Vector3();
    const projectToRadar = (unitDir: THREE.Vector3, rangeRad: number): { x: number; y: number; inRange: boolean } => {
      const dot = THREE.MathUtils.clamp(posDir.dot(unitDir), -1, 1);
      const ang = Math.acos(dot);
      _radarTangent.copy(unitDir).addScaledVector(posDir, -dot);
      if (_radarTangent.lengthSq() < 1e-8) {
        return { x: 0, y: 0, inRange: true };
      }
      _radarTangent.normalize();
      const right = _radarTangent.dot(_radarRight);
      const fwd = _radarTangent.dot(headingDir);
      const normDist = ang / rangeRad;
      return {
        x: right * normDist,
        y: fwd * normDist,
        inRange: ang <= rangeRad,
      };
    };

    const buildSnapshot = (
      forceGeoLookup: boolean,
      endReason?: 'sam' | 'debris' | 'fuel' | 'completed'
    ): TelemetrySnapshot => {
      const { lat, lng } = vec3ToLatLng(posDir);
      if (forceGeoLookup) {
        currentGeoCtx = lookupGeoContext(lat, lng);
        if (!currentGeoCtx.isOcean) {
          visitedCountriesSet.add(currentGeoCtx.territory);
        }
      }
      const targetDist = haversineKm(lat, lng, currentTarget.lat, currentTarget.lng);
      const brng = bearingDeg(lat, lng, currentTarget.lat, currentTarget.lng);
      const faction = FACTIONS[propsRef.current.factionId];
      const mission = MISSIONS[propsRef.current.missionId];
      const strikeRangeRad = getStrikeRangeRad(altitudeKm, pitchAngle);

      // Compute 2D Screen-Space ASAT Target Bracket if Starlink locked in Near-Space
      let asatBracket: AsatScreenBracket | null = null;
      if (lockedStarlinkIdx >= 0 && starlinkSats[lockedStarlinkIdx]) {
        _projVec.copy(starlinkSats[lockedStarlinkIdx].worldPos).project(camera);
        if (_projVec.z < 1) {
          const xPct = (_projVec.x * 0.5 + 0.5) * 100;
          const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
          const visible = xPct > 5 && xPct < 95 && yPct > 8 && yPct < 88;
          asatBracket = { xPct, yPct, visible };
        }
      }

      // Compute fighter compass heading degrees (0 = North, 90 = East)
      const northVec = _v1.set(0, 1, 0).addScaledVector(posDir, -posDir.y);
      if (northVec.lengthSq() < 1e-6) northVec.set(0, 0, 1);
      northVec.normalize();
      const eastVec = _v2.crossVectors(northVec, posDir).normalize();
      const fwdN = headingDir.dot(northVec);
      const fwdE = headingDir.dot(eastVec);
      const computedHeadingDeg = (Math.round(THREE.MathUtils.radToDeg(Math.atan2(fwdE, fwdN))) + 360) % 360;

      // Build Heading-Up RWR Radar Payload
      const radarRangeRad = propsRef.current.squadRole === 'recon' ? 0.90 : 0.72;
      _radarRight.crossVectors(headingDir, posDir).normalize();
      const targetProj = projectToRadar(oilPosDir, radarRangeRad);

      const radarSams = samSites
        .map((sam) => {
          const p = projectToRadar(sam.posDir, radarRangeRad);
          return p.inRange
            ? { x: p.x, y: p.y, suppressed: sam.suppressedTimer > 0 }
            : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarMissiles = activeMissiles
        .map((m) => {
          const p = projectToRadar(m.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarStarlinks = starlinkSats
        .map((sat, idx) => {
          if (sat.destroyedTimer > 0) return null;
          _v1.copy(sat.worldPos).normalize();
          const p = projectToRadar(_v1, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y, locked: idx === lockedStarlinkIdx } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarDebris = kesslerDebris
        .map((deb) => {
          const p = projectToRadar(deb.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarNaval = navalPatrols
        .map((nav) => {
          if (nav.destroyedTimer > 0) return null;
          const p = projectToRadar(nav.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarSquadmates: { x: number; y: number }[] = [];
      for (const peerEntry of peerJets.values()) {
        const p = projectToRadar(peerEntry.curPosDir, radarRangeRad);
        if (p.inRange) radarSquadmates.push({ x: p.x, y: p.y });
      }
      for (const ai of aiEscortJets) {
        if (!ai.handle.group.visible) continue;
        const p = projectToRadar(ai.posDir, radarRangeRad);
        if (p.inRange) radarSquadmates.push({ x: p.x, y: p.y });
      }

      return {
        lat,
        lng,
        headingDeg: computedHeadingDeg,
        territory: currentGeoCtx.territory,
        isOcean: currentGeoCtx.isOcean,
        nearestCity: currentGeoCtx.nearestCity.name,
        distanceToCityKm: currentGeoCtx.distanceToCityKm,
        score,
        length: segmentCount,
        distanceKm: Math.round(distanceKm),
        beaconsCollected,
        missionGoalCount: getGoalCount(),
        jetLevel,
        eraId: propsRef.current.eraId,
        activeAircraftName: getActiveAircraftTitle(),
        bombersInLine,
        altitudeKm: Math.round(altitudeKm),
        altitudeBand: getAltitudeBand(altitudeKm),
        pitchDeg: Math.round(THREE.MathUtils.radToDeg(pitchAngle)),
        speedKmh: currentSpeedKmh,
        fuelPct: Math.max(0, Math.round(fuelPct)),
        isLowFuel: fuelPct > 0 && fuelPct <= 22,
        isGliding,
        ordnanceType: getAircraftOrdnanceMode(propsRef.current.factionId, jetLevel),
        groundTargetCity,
        navalTargetName,
        paintedTargetName: paintedTarget && paintedTarget.timer > 0 ? paintedTarget.name : null,
        nearestBaseName,
        nearestBaseDistKm: Math.round(nearestBaseDistKm),
        salvageCount,
        navalDestroyed: navalDestroyedCount,
        overclockSec: Math.ceil(overclockSec),
        downgradeCount,
        waypoint: activeWaypoint ? { lat: activeWaypoint.lat, lng: activeWaypoint.lng } : null,
        groundStrikeRangeKm: Math.round(strikeRangeRad * 6371),
        groundAttackCooldownSec: Math.ceil(groundAttackCooldown),
        escortBonusSec: bombersInLine * 2,
        samsSuppressed: samsSuppressedCount,
        canShootStarlink: faction.canShootStarlink && isOrbitalEnabled(),
        starlinkLocked: lockedStarlinkIdx >= 0,
        asatBracket,
        starlinksDestroyed,
        asatCooldownSec: Math.ceil(asatCooldown),
        integrity,
        maxIntegrity: MAX_INTEGRITY,
        samLockCity,
        samSystemName: faction.samSystemName,
        activeMissiles: activeMissiles.length,
        strikeCooldownSec: Math.ceil(orbitalStrikeCooldown),
        endReason,
        target: currentTarget,
        targetDistanceKm: Math.round(targetDist),
        targetBearingDeg: Math.round(brng),
        countriesVisited: Array.from(visitedCountriesSet),
        radar: {
          target: { x: targetProj.x, y: targetProj.y },
          sams: radarSams,
          missiles: radarMissiles,
          starlinks: isOrbitalEnabled() ? radarStarlinks : [],
          debris: radarDebris,
          squadmates: radarSquadmates,
          naval: radarNaval,
        },
      };
    };

    const emitTelemetry = (
      forceGeoLookup: boolean,
      endReason?: 'sam' | 'debris' | 'fuel' | 'completed'
    ) => {
      propsRef.current.onTelemetry(buildSnapshot(forceGeoLookup, endReason));
    };

    const spawnOrbitalDrop = (
      fromSat: THREE.Vector3,
      toSurfacePos: THREE.Vector3,
      isStrike: boolean,
      strikeCity?: string,
      strikeNavalId?: string
    ) => {
      const mesh = createOrbitalDropMissile();
      mesh.position.copy(fromSat);
      _v1.copy(toSurfacePos).sub(fromSat).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), _v1);
      scene.add(mesh);
      dropMissiles.push({
        mesh,
        startPos: fromSat.clone(),
        targetPos: toSurfacePos.clone(),
        progress: 0,
        duration: isStrike ? 0.65 : 1.05,
        isStrike,
        strikeCity,
        strikeNavalId,
      });
    };

    const triggerOrbitalStrike = () => {
      if (propsRef.current.status !== 'playing' || orbitalStrikeCooldown > 0) return;

      let targetSam: SamSiteState | null = null;
      let targetNaval: NavalPatrolState | null = null;
      let bestAng = 0.56;
      for (const sam of samSites) {
        if (sam.suppressedTimer > 0) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sam.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetSam = sam;
        }
      }
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nav.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetNaval = nav;
          targetSam = null;
        }
      }

      const strikePoint = targetSam
        ? targetSam.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.05)
        : targetNaval
        ? targetNaval.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.05)
        : oilPosDir.clone().multiplyScalar(GLOBE_RADIUS + 0.05);

      // Paint highest-priority surface or naval threat with Orbital Spy / Starlink Laser for 10s
      if (targetSam) {
        paintedTarget = {
          name: targetSam.city.name,
          posDir: targetSam.posDir.clone(),
          timer: 10.0,
        };
      } else if (targetNaval) {
        paintedTarget = {
          name: targetNaval.name,
          posDir: targetNaval.posDir.clone(),
          timer: 10.0,
        };
      }

      let bestSat = starlinkSats[0];
      let bestDistSq = Infinity;
      for (const s of starlinkSats) {
        if (s.destroyedTimer > 0) continue;
        const dSq = s.worldPos.distanceToSquared(strikePoint);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSat = s;
        }
      }

      const baseCd = propsRef.current.squadRole === 'asat' ? 3.7 : 5.0;
      orbitalStrikeCooldown = overclockSec > 0 ? baseCd * 0.55 : baseCd;
      soundEngine.playOrbitalStrike();
      spawnOrbitalDrop(bestSat.worldPos, strikePoint, true, targetSam?.city.name, targetNaval?.id);
      emitTelemetry(false);
    };

    const triggerGroundAttack = () => {
      if (propsRef.current.status !== 'playing' || groundAttackCooldown > 0) return;
      const mode = getAircraftOrdnanceMode(propsRef.current.factionId, jetLevel);
      const maxRangeRad = getStrikeRangeRad(altitudeKm, pitchAngle);

      let targetSam: SamSiteState | null = null;
      let targetNaval: NavalPatrolState | null = null;
      let bestAng = maxRangeRad;
      for (const sam of samSites) {
        if (sam.suppressedTimer > 0) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sam.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetSam = sam;
        }
      }
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0 || nav.submerged) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nav.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetNaval = nav;
          targetSam = null;
        }
      }

      const targetSurface = targetSam
        ? targetSam.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06)
        : targetNaval
        ? targetNaval.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06)
        : posDir
            .clone()
            .multiplyScalar(Math.cos(0.18))
            .addScaledVector(headingDir, Math.sin(0.18))
            .normalize()
            .multiplyScalar(GLOBE_RADIUS + 0.06);

      const jetRadius = altToWorldRadius(altitudeKm);
      const spawnPos = posDir.clone().multiplyScalar(jetRadius + 0.14);

      if (mode === 'agm' && leadJet.pylonPods.length > 0) {
        const podIdx = pylonPodsFired % leadJet.pylonPods.length;
        leadJet.group.updateMatrixWorld(true);
        leadJet.pylonPods[podIdx].getWorldPosition(spawnPos);
        pylonPodsFired = Math.min(leadJet.pylonPods.length, pylonPodsFired + 1);
      } else {
        bayFlashTimer = 0.45;
      }

      const mesh = mode === 'bomb' ? createGravityBomb() : createAirToGroundMissile();
      mesh.position.copy(spawnPos);
      _v1.copy(targetSurface).sub(spawnPos).normalize();
      mesh.quaternion.setFromUnitVectors(_zAxis.set(0, 0, 1), _v1);
      scene.add(mesh);

      const altBonus = altitudeKm >= 19 ? 4 : 0;
      const diveBonus = pitchAngle < -0.05 ? 3 : 0;
      const overclockMult = overclockSec > 0 ? 1.5 : 1.0;

      activeGroundOrdnance.push({
        mesh,
        mode,
        startPos: spawnPos,
        forwardDir: headingDir.clone(),
        targetPos: targetSurface,
        targetCity: targetSam?.city.name,
        targetNavalId: targetNaval?.id,
        suppressionSec: (12 + altBonus + diveBonus + bombersInLine * 2) * overclockMult,
        progress: 0,
        duration: mode === 'bomb' ? 0.85 : 0.62,
      });

      const baseGroundCd = propsRef.current.squadRole === 'strike' ? 1.6 : 2.8;
      groundAttackCooldown = overclockSec > 0 ? baseGroundCd * 0.55 : baseGroundCd;
      if (mode === 'bomb') {
        soundEngine.playBombDrop();
      } else {
        soundEngine.playAgmLaunch();
      }
      emitTelemetry(false);
    };

    const triggerAsatFire = () => {
      const faction = FACTIONS[propsRef.current.factionId];
      if (
        propsRef.current.status !== 'playing' ||
        !faction.canShootStarlink ||
        asatCooldown > 0 ||
        lockedStarlinkIdx < 0
      ) {
        return;
      }

      const targetSat = starlinkSats[lockedStarlinkIdx];
      if (!targetSat || targetSat.destroyedTimer > 0) return;

      // Predict satellite orbital intercept point ahead along its inclined orbital track
      const flightDuration = 0.46;
      const futureTheta = targetSat.phase + (clock.elapsedTime + flightDuration) * targetSat.speed;
      const cosT = Math.cos(futureTheta);
      const sinT = Math.sin(futureTheta);
      const cosI = Math.cos(targetSat.inclination);
      const sinI = Math.sin(targetSat.inclination);
      const cosO = Math.cos(targetSat.ascNode);
      const sinO = Math.sin(targetSat.ascNode);
      const xOrb = STARLINK_RADIUS * cosT;
      const yOrb = STARLINK_RADIUS * sinT * sinI;
      const zOrb = STARLINK_RADIUS * sinT * cosI;
      const predictedPos = new THREE.Vector3(
        xOrb * cosO - zOrb * sinO,
        yOrb,
        xOrb * sinO + zOrb * cosO
      );

      const startPos = posDir.clone().multiplyScalar(altToWorldRadius(altitudeKm) + 0.28);
      const missileMesh = createAsatMissile();
      missileMesh.position.copy(startPos);
      _v1.copy(predictedPos).sub(startPos).normalize();
      missileMesh.quaternion.setFromUnitVectors(_up, _v1);
      scene.add(missileMesh);

      activeAsatMissiles.push({
        mesh: missileMesh,
        startPos,
        predictedTargetPos: predictedPos,
        satIndex: lockedStarlinkIdx,
        progress: 0,
        duration: flightDuration,
      });

      asatCooldown = propsRef.current.squadRole === 'asat' ? 1.85 : 2.6;
      soundEngine.playAsatFire();
      emitTelemetry(false);
    };

    const clearWaypoint = () => {
      activeWaypoint = null;
      waypointPin.visible = false;
      emitTelemetry(false);
    };

    const resetSimulation = () => {
      const {
        controlMode: mode,
        factionId: fId,
        missionId: mId,
        eraId: eId,
        customConfig: cCfg,
        allyFactions: allies,
      } = propsRef.current;
      const orig = getMissionStartCoords();
      latLngToVec3(orig.lat, orig.lng, 1, posDir).normalize();

      _v1.set(0, 1, 0);
      if (Math.abs(posDir.y) > 0.95) _v1.set(0, 0, 1);
      headingDir.crossVectors(_v1, posDir).normalize();
      _v2.crossVectors(posDir, headingDir).normalize();
      headingDir.addScaledVector(_v2, 0.35).normalize();

      altitudeKm = 10;
      pitchAngle = 0;
      currentSpeedKmh = Math.round(950 * ERAS[eId].speedScale);
      fuelPct = 100;
      isGliding = false;
      lowFuelWarnTimer = 0;
      samLockWarnTimer = 0;
      groundAttackCooldown = 0;
      pylonPodsFired = 0;
      bayFlashTimer = 0;
      samsSuppressedCount = 0;
      navalTargetName = null;
      salvageCount = 0;
      navalDestroyedCount = 0;
      overclockSec = 0;
      downgradeCount = 0;
      paintedTarget = null;
      activeWaypoint = null;
      waypointPin.visible = false;
      vaporSampleCount = 0;
      trailHead = 0;
      trailCount = 0;
      accumArcSinceSample = 0;
      const prefillCount = INITIAL_SEGMENTS * SEGMENT_TRAIL_STRIDE + 8;
      for (let i = prefillCount; i >= 0; i--) {
        const backAngle = i * TRAIL_STEP_RAD;
        _v3
          .copy(posDir)
          .multiplyScalar(Math.cos(backAngle))
          .addScaledVector(headingDir, -Math.sin(backAngle))
          .normalize();
        pushTrailPoint(_v3, GLOBE_RADIUS + 0.38);
      }

      const targetStartTier: AircraftTier = mId === 'custom' ? cCfg.startTier : 1;
      if (jetLevel !== targetStartTier) {
        jetLevel = targetStartTier;
        swapLeadJet(fId, targetStartTier, eId);
      }
      segmentCount = INITIAL_SEGMENTS;
      score = 0;
      distanceKm = 0;
      beaconsCollected = 0;
      bombersInLine = 0;
      starlinksDestroyed = 0;
      lockedStarlinkIdx = -1;
      asatCooldown = 0;
      integrity = MAX_INTEGRITY;
      invulnTimer = 0;
      bankAngle = 0;
      combo = 0;
      samLockCity = null;
      groundTargetCity = null;
      missionCompletedTriggered = false;
      orbitalStrikeCooldown = 0;
      starlinkDropCooldown = 1.8;
      shakeTrauma = 0;
      hitStopTimer = 0;
      visitedCountriesSet.clear();
      waveAge = 99;
      shockwave.visible = false;
      asatTargetLine.visible = false;
      clearMissiles();
      const orbitalActive = isOrbitalEnabled();
      for (const sat of starlinkSats) {
        sat.destroyedTimer = 0;
        sat.handle.group.visible = orbitalActive;
      }
      for (const sam of samSites) {
        sam.cooldown = 0.8;
        sam.suppressedTimer = 0;
        sam.handle.dangerRing.visible = true;
      }
      for (const base of baseRepairSites) {
        base.cooldown = 0;
      }
      for (const nav of navalPatrols) {
        nav.destroyedTimer = 0;
        nav.handle.group.visible = true;
      }

      currentTarget = pickNextBeaconLocation(
        orig.lat,
        orig.lng,
        orig.lat,
        orig.lng,
        0,
        mode,
        fId,
        mId,
        getCustomCenterParam(),
        allies
      );
      placeOilTarget(currentTarget);
      syncOriginPin();
      updateVisuals(true);
      emitTelemetry(true);

      camera.position
        .copy(posDir)
        .multiplyScalar(GLOBE_RADIUS + 11.5)
        .addScaledVector(headingDir, -7.8);
      camera.up.copy(posDir);
      camera.lookAt(posDir.clone().multiplyScalar(GLOBE_RADIUS));
      controls.target.set(0, 0, 0);
      controls.update();
    };

    const rebuildFactionAssets = () => {
      const fId = propsRef.current.factionId;
      const mId = propsRef.current.missionId;
      const eId = propsRef.current.eraId;
      const allies = propsRef.current.allyFactions;
      jetLevel = mId === 'custom' ? propsRef.current.customConfig.startTier : 1;
      pylonPodsFired = 0;
      swapLeadJet(fId, jetLevel, eId);
      syncBomberMeshes(FACTIONS[fId].accentHex, fId);
      syncAiEscortMeshes(fId, eId);
      applyContrailColors();
      rebuildSamSites(fId, mId, eId, allies);
      rebuildBaseRepairSites(fId, allies);
      rebuildNavalPatrols(mId, eId);
    };

    const applyCosmetics = () => {
      const fId = propsRef.current.factionId;
      swapLeadJet(fId, jetLevel, propsRef.current.eraId);
      syncBomberMeshes(FACTIONS[fId].accentHex, fId);
      applyContrailColors();
    };

    simRef.current = {
      reset: resetSimulation,
      syncOriginPin,
      rebuildFactionAssets,
      applyCosmetics,
      triggerOrbitalStrike,
      triggerGroundAttack,
      triggerAsatFire,
      clearWaypoint,
    };

    resetSimulation();

    // Globe Click-to-Set-Waypoint Raycaster (ignores drags > 6px)
    const raycaster = new THREE.Raycaster();
    const pointerDownPos = { x: 0, y: 0 };
    const pointerNdc = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (propsRef.current.status !== 'playing') return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(earthMesh, false);
      if (hits.length > 0) {
        const hitDir = hits[0].point.clone().normalize();
        const coords = vec3ToLatLng(hitDir);
        activeWaypoint = { lat: coords.lat, lng: coords.lng, posDir: hitDir };
        placeObjectOnGlobe(waypointPin, hitDir, GLOBE_RADIUS + 0.14);
        waypointPin.visible = true;
        soundEngine.playGpsLock();
        propsRef.current.onWaypointSet?.(coords.lat, coords.lng);
        emitTelemetry(false);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      viewportWidth = container.clientWidth;
      viewportHeight = Math.max(container.clientHeight, 1);
      camera.fov = computeResponsiveFov(viewportWidth, viewportHeight);
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(viewportWidth, viewportHeight);
    };
    window.addEventListener('resize', handleResize);

    // Main Animation & Geodesic Loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const _prevArcPos = new THREE.Vector3();
    const _arcLoft = new THREE.Vector3();

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const {
        status: curStatus,
        factionId: curFaction,
        missionId: curMission,
        controlMode: curMode,
        cameraMode: curCamMode,
        speedMultiplier: speedMult,
        liveGpsCoords: gps,
      } = propsRef.current;

      // Slow natural planetary day-night rotation (~180s cycle)
      const sunOrbit = elapsed * ((Math.PI * 2) / 180) + 0.72;
      sunLight.position.set(Math.cos(sunOrbit) * 48, 22, Math.sin(sunOrbit) * 48);
      sunDirUniform.value.copy(sunLight.position).normalize();

      // Hit-stop punch for major combat impacts (brief ~55ms pause before continuing)
      const inHitStop = hitStopTimer > 0;
      if (inHitStop) {
        hitStopTimer = Math.max(0, hitStopTimer - dt);
      }

      const curEra = propsRef.current.eraId;
      const orbitalActive = isOrbitalEnabled();

      // 1. Update Starlink Constellation Orbits & Laser Designator to Next Objective
      const targetSurfacePos = _v3.copy(oilPosDir).multiplyScalar(GLOBE_RADIUS + 0.55);
      let bestSat = starlinkSats[0];
      let bestSatDistSq = Infinity;

      for (let i = 0; i < starlinkSats.length; i++) {
        const sat = starlinkSats[i];
        if (!orbitalActive) {
          sat.handle.group.visible = false;
          continue;
        }
        if (sat.destroyedTimer > 0) {
          sat.destroyedTimer = Math.max(0, sat.destroyedTimer - dt);
          if (sat.destroyedTimer <= 0) {
            sat.handle.group.visible = true;
          }
        } else {
          sat.handle.group.visible = true;
        }

        const theta = sat.phase + elapsed * sat.speed;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const cosI = Math.cos(sat.inclination);
        const sinI = Math.sin(sat.inclination);
        const cosO = Math.cos(sat.ascNode);
        const sinO = Math.sin(sat.ascNode);

        const xOrb = STARLINK_RADIUS * cosT;
        const yOrb = STARLINK_RADIUS * sinT * sinI;
        const zOrb = STARLINK_RADIUS * sinT * cosI;

        sat.worldPos.set(
          xOrb * cosO - zOrb * sinO,
          yOrb,
          xOrb * sinO + zOrb * cosO
        );
        sat.handle.group.position.copy(sat.worldPos);
        sat.handle.group.lookAt(0, 0, 0);
        sat.handle.group.rotateX(Math.PI / 2);

        if (sat.destroyedTimer <= 0) {
          const dSq = sat.worldPos.distanceToSquared(targetSurfacePos);
          if (dSq < bestSatDistSq) {
            bestSatDistSq = dSq;
            bestSat = sat;
          }
        }
      }
      closestSatRef = bestSat;

      // Update Starlink laser beam targeting next objective
      if (orbitalActive && closestSatRef.destroyedTimer <= 0) {
        starlinkLaser.visible = true;
        const lAttr = laserGeo.getAttribute('position') as THREE.BufferAttribute;
        lAttr.setXYZ(0, closestSatRef.worldPos.x, closestSatRef.worldPos.y, closestSatRef.worldPos.z);
        lAttr.setXYZ(1, targetSurfacePos.x, targetSurfacePos.y, targetSurfacePos.z);
        lAttr.needsUpdate = true;
        laserMat.opacity = 0.48 + 0.36 * Math.sin(elapsed * 6.0);
      } else {
        starlinkLaser.visible = false;
      }

      // Orbital Target Painting Beam (from nearest active satellite down to painted SAM/Naval threat)
      if (paintedTarget && paintedTarget.timer > 0) {
        paintedTarget.timer = Math.max(0, paintedTarget.timer - dt);
        if (paintedTarget.timer > 0 && closestSatRef.destroyedTimer <= 0) {
          const pSurf = _v1.copy(paintedTarget.posDir).multiplyScalar(GLOBE_RADIUS + 0.14);
          const pAttr = paintBeamGeo.getAttribute('position') as THREE.BufferAttribute;
          pAttr.setXYZ(0, closestSatRef.worldPos.x, closestSatRef.worldPos.y, closestSatRef.worldPos.z);
          pAttr.setXYZ(1, pSurf.x, pSurf.y, pSurf.z);
          pAttr.needsUpdate = true;
          paintBeamMat.opacity = 0.6 + 0.35 * Math.sin(elapsed * 12);
          paintBeamLine.visible = true;
        } else {
          paintBeamLine.visible = false;
        }
      } else {
        paintBeamLine.visible = false;
      }

      // Periodic Starlink missile drop along laser beam onto objective
      starlinkDropCooldown -= dt;
      if (
        orbitalActive &&
        starlinkDropCooldown <= 0 &&
        curStatus === 'playing' &&
        closestSatRef.destroyedTimer <= 0
      ) {
        starlinkDropCooldown = 2.6;
        spawnOrbitalDrop(closestSatRef.worldPos, targetSurfacePos, false);
      }

      // Animate falling Starlink drop missiles along curved ballistic arc
      for (let i = dropMissiles.length - 1; i >= 0; i--) {
        const dm = dropMissiles[i];
        if (!inHitStop) {
          dm.progress += dt / dm.duration;
        }
        if (dm.progress >= 1) {
          if (dm.isStrike) {
            waveMat.color.setHex(0x22d3ee);
            _v1.copy(dm.targetPos).normalize();
            placeObjectOnGlobe(shockwave, _v1, GLOBE_RADIUS + 0.05);
            shockwave.scale.setScalar(1);
            shockwave.visible = true;
            waveAge = 0;
            spawnExplosion(dm.targetPos, 0x22d3ee, 1.35);
            shakeTrauma = Math.min(1, shakeTrauma + 0.42);

            if (dm.strikeCity) {
              const hitSam = samSites.find((s) => s.city.name === dm.strikeCity);
              if (hitSam) {
                hitSam.suppressedTimer = 12.0 + bombersInLine * 2;
                hitSam.handle.dangerRing.visible = false;
                samsSuppressedCount += 1;
                score += 150;
                if (samsSuppressedCount % 2 === 1) {
                  spawnSalvagePod(hitSam.posDir);
                }
                propsRef.current.onSamSuppressed(hitSam.city.name);
              }
            } else if (dm.strikeNavalId) {
              const hitNav = navalPatrols.find((n) => n.id === dm.strikeNavalId);
              if (hitNav && hitNav.destroyedTimer <= 0) {
                hitNav.destroyedTimer = 28;
                hitNav.handle.group.visible = false;
                navalDestroyedCount += 1;
                score += 200;
                fuelPct = Math.min(100, fuelPct + 20);
                isGliding = false;
                spawnSalvagePod(hitNav.posDir);
                propsRef.current.onNavalDestroyed?.(hitNav.name, navalDestroyedCount);
              }
            }
          }
          scene.remove(dm.mesh);
          dropMissiles.splice(i, 1);
          continue;
        }
        _prevArcPos.copy(dm.mesh.position);
        _arcLoft.copy(dm.startPos).add(dm.targetPos).normalize();
        const loft = Math.sin(dm.progress * Math.PI) * 0.95;
        dm.mesh.position.lerpVectors(dm.startPos, dm.targetPos, dm.progress).addScaledVector(_arcLoft, loft);
        _v1.copy(dm.mesh.position).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          dm.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), _v1);
        }
      }

      // Animate Active ASAT Anti-Satellite Missiles along predicted orbital intercept + trail
      if (activeAsatMissiles.length === 0) {
        asatTrailLine.visible = false;
      }
      for (let i = activeAsatMissiles.length - 1; i >= 0; i--) {
        const am = activeAsatMissiles[i];
        if (!inHitStop) {
          am.progress += dt / am.duration;
        }
        const sat = starlinkSats[am.satIndex];
        if (!sat) {
          scene.remove(am.mesh);
          activeAsatMissiles.splice(i, 1);
          continue;
        }
        if (am.progress >= 1) {
          if (sat.destroyedTimer <= 0) {
            sat.destroyedTimer = 16.0;
            sat.handle.group.visible = false;
            starlinksDestroyed += 1;
            score += 250;
            fuelPct = Math.min(100, fuelPct + 25);
            isGliding = false;
            bombersInLine = Math.min(MAX_BOMBERS, beaconsCollected + starlinksDestroyed);
            segmentCount = Math.min(segmentCount + 3, MAX_BODY_SEGMENTS);

            spawnExplosion(sat.worldPos, 0xf97316, 1.75);
            soundEngine.playSatelliteDestroy();
            shakeTrauma = Math.min(1, shakeTrauma + 0.45);
            hitStopTimer = 0.055;

            // Spawn avoidable Kessler orbital debris cloud in Near-Space band
            const debDir = sat.worldPos.clone().normalize();
            const debAxis = _v2.crossVectors(debDir, headingDir).normalize();
            if (debAxis.lengthSq() < 0.01) debAxis.set(0, 1, 0);
            const debMesh = createKesslerDebrisCloud();
            const debRadius = altToWorldRadius(58);
            placeObjectOnGlobe(debMesh, debDir, debRadius);
            scene.add(debMesh);
            kesslerDebris.push({
              mesh: debMesh,
              posDir: debDir,
              driftAxis: debAxis.clone(),
              speed: 0.045,
              ttl: 28,
              radius: debRadius,
            });

            if (bombersInLine >= 5 && jetLevel < 3) {
              jetLevel = 3;
              swapLeadJet(curFaction, 3);
              soundEngine.playLevelUp();
              spawnExplosion(
                posDir.clone().multiplyScalar(altToWorldRadius(altitudeKm) + 0.25),
                0xfbbf24,
                1.4
              );
              propsRef.current.onLevelUp(3, FACTIONS[curFaction].level3Title);
            }
            propsRef.current.onStarlinkDestroyed(starlinksDestroyed);
            emitTelemetry(false);
          }
          scene.remove(am.mesh);
          activeAsatMissiles.splice(i, 1);
          continue;
        }
        _prevArcPos.copy(am.mesh.position);
        _arcLoft.copy(am.startPos).normalize();
        const loft = Math.sin(am.progress * Math.PI) * 0.72;
        _v2.lerpVectors(am.predictedTargetPos, sat.worldPos, am.progress);
        am.mesh.position.lerpVectors(am.startPos, _v2, am.progress).addScaledVector(_arcLoft, loft);
        _v1.copy(am.mesh.position).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          am.mesh.quaternion.setFromUnitVectors(_up, _v1);
        }
        const tAttr = asatTrailGeo.getAttribute('position') as THREE.BufferAttribute;
        tAttr.setXYZ(0, am.startPos.x, am.startPos.y, am.startPos.z);
        tAttr.setXYZ(1, am.mesh.position.x, am.mesh.position.y, am.mesh.position.z);
        tAttr.needsUpdate = true;
        asatTrailLine.visible = true;
      }

      // Animate Gravity Bombs (ballistic inheritance) & Powered Air-to-Ground Missiles
      for (let i = activeGroundOrdnance.length - 1; i >= 0; i--) {
        const go = activeGroundOrdnance[i];
        if (!inHitStop) {
          go.progress += dt / go.duration;
        }
        if (go.progress >= 1) {
          waveMat.color.setHex(go.mode === 'bomb' ? 0xf59e0b : 0xf97316);
          _v1.copy(go.targetPos).normalize();
          placeObjectOnGlobe(shockwave, _v1, GLOBE_RADIUS + 0.05);
          shockwave.scale.setScalar(1);
          shockwave.visible = true;
          waveAge = 0;
          spawnExplosion(go.targetPos, go.mode === 'bomb' ? 0xf59e0b : 0xf97316, 1.45);
          shakeTrauma = Math.min(1, shakeTrauma + 0.45);

          if (go.targetCity) {
            const hitSam = samSites.find((s) => s.city.name === go.targetCity);
            if (hitSam) {
              hitSam.suppressedTimer = go.suppressionSec;
              hitSam.handle.dangerRing.visible = false;
              samsSuppressedCount += 1;
              const strikeMult = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
              score += Math.round((180 + bombersInLine * 25) * strikeMult);
              if (samsSuppressedCount % 2 === 1) {
                spawnSalvagePod(hitSam.posDir);
              }
              propsRef.current.onSamSuppressed(hitSam.city.name);
            }
          } else if (go.targetNavalId) {
            const hitNav = navalPatrols.find((n) => n.id === go.targetNavalId);
            if (hitNav && hitNav.destroyedTimer <= 0) {
              hitNav.destroyedTimer = 28;
              hitNav.handle.group.visible = false;
              navalDestroyedCount += 1;
              score += 220;
              fuelPct = Math.min(100, fuelPct + 20);
              isGliding = false;
              spawnSalvagePod(hitNav.posDir);
              propsRef.current.onNavalDestroyed?.(hitNav.name, navalDestroyedCount);
            }
          }
          scene.remove(go.mesh);
          activeGroundOrdnance.splice(i, 1);
          continue;
        }

        _prevArcPos.copy(go.mesh.position);
        const p = go.progress;
        if (go.mode === 'bomb') {
          // Ballistic forward drift + accelerating drop
          const dropEase = p * p;
          const forwardDrift = Math.sin(p * Math.PI) * 0.42;
          go.mesh.position
            .lerpVectors(go.startPos, go.targetPos, dropEase)
            .addScaledVector(go.forwardDir, forwardDrift);
        } else {
          // Powered AGM shallow tactical cruise arc toward SAM dome
          _arcLoft.copy(go.startPos).add(go.targetPos).normalize();
          const agmLoft = Math.sin(p * Math.PI) * 0.36;
          go.mesh.position.lerpVectors(go.startPos, go.targetPos, p).addScaledVector(_arcLoft, agmLoft);
        }
        _v1.copy(go.mesh.position).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          go.mesh.quaternion.setFromUnitVectors(_rollLocalAxis, _v1);
        }
      }

      // Animate & Expire Kessler Orbital Debris Clusters
      for (let i = kesslerDebris.length - 1; i >= 0; i--) {
        const deb = kesslerDebris[i];
        deb.ttl -= dt;
        if (deb.ttl <= 0) {
          scene.remove(deb.mesh);
          kesslerDebris.splice(i, 1);
          continue;
        }
        _quat.setFromAxisAngle(deb.driftAxis, deb.speed * dt);
        deb.posDir.applyQuaternion(_quat).normalize();
        placeObjectOnGlobe(deb.mesh, deb.posDir, deb.radius);
        deb.mesh.rotateY(elapsed * 0.65);
        if (deb.ttl < 4) {
          deb.mesh.scale.setScalar(Math.max(0.15, deb.ttl / 4));
        }
      }

      // Animate 3D Explosion Rings & Spark Bursts
      for (let i = activeExplosions.length - 1; i >= 0; i--) {
        const exp = activeExplosions[i];
        exp.age += dt;
        const p = exp.age / exp.maxAge;
        if (p >= 1) {
          scene.remove(exp.group);
          activeExplosions.splice(i, 1);
          continue;
        }
        exp.ring.scale.setScalar(1 + p * 5.2);
        (exp.ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
        exp.core.scale.setScalar(1 + p * 2.2);
        (exp.core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p * 1.4);
        for (const sp of exp.sparks) {
          sp.mesh.position.copy(sp.dir).multiplyScalar(p * 1.35);
          (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p;
        }
      }

      // 2. Animate Oil Target, Home Pin, SAM Radars & Orbit Ring
      oilTarget.outerRing.rotation.y += dt * 1.4;
      oilTarget.outerRing.rotation.x = Math.sin(elapsed * 1.1) * 0.45;
      oilTarget.dropCore.rotation.y += dt * 1.8;
      oilTarget.dropCore.position.y = 0.58 + Math.sin(elapsed * 2.8) * 0.05;
      oilTarget.pulseRing.scale.setScalar(1 + 0.14 * Math.sin(elapsed * 3.5));
      homePin.halo.rotation.z += dt * 1.1;
      orbitRing.rotation.z += dt * 0.04;

      for (const sam of samSites) {
        if (sam.suppressedTimer > 0) {
          sam.suppressedTimer = Math.max(0, sam.suppressedTimer - dt);
          if (sam.suppressedTimer <= 0) {
            sam.handle.dangerRing.visible = true;
          }
        } else {
          sam.handle.turret.rotation.y += dt * 0.9;
        }
      }

      // Animate Ocean Naval Patrols (Surface carriers/dreadnoughts & diving submarines)
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0) {
          nav.destroyedTimer = Math.max(0, nav.destroyedTimer - dt);
          if (nav.destroyedTimer <= 0) {
            nav.handle.group.visible = true;
          }
          continue;
        }
        if (nav.kind === 'submarine') {
          nav.submerged = Math.sin(elapsed * 0.45 + nav.phase) < -0.35;
        } else {
          nav.submerged = false;
        }
        const shipStep = 0.0085 * dt;
        _quat.setFromAxisAngle(nav.posDir, Math.sin(elapsed * 0.16 + nav.phase) * 0.22 * dt);
        nav.headDir.applyQuaternion(_quat);
        nav.headDir.addScaledVector(nav.posDir, -nav.headDir.dot(nav.posDir)).normalize();
        _v1.copy(nav.posDir).multiplyScalar(Math.cos(shipStep)).addScaledVector(nav.headDir, Math.sin(shipStep));
        _v2.copy(nav.headDir).multiplyScalar(Math.cos(shipStep)).addScaledVector(nav.posDir, -Math.sin(shipStep));
        nav.posDir.copy(_v1).normalize();
        nav.headDir.copy(_v2).addScaledVector(nav.posDir, -_v2.dot(nav.posDir)).normalize();
        const shipRad = nav.submerged ? GLOBE_RADIUS + 0.01 : GLOBE_RADIUS + 0.09;
        orientCraftOnGlobe(nav.handle.group, nav.posDir, nav.headDir, 0, shipRad);
        nav.handle.group.visible = !nav.submerged;
        nav.handle.radarOrPeriscope.rotation.y += dt * 2.2;
      }

      // Animate & Expire Salvage Pods + Waypoint Diamond
      for (let i = salvagePods.length - 1; i >= 0; i--) {
        const sp = salvagePods[i];
        sp.ttl -= dt;
        if (sp.ttl <= 0) {
          scene.remove(sp.mesh);
          salvagePods.splice(i, 1);
          continue;
        }
        sp.mesh.children[0].rotation.y += dt * 1.9;
      }
      if (waypointPin.visible) {
        waypointPin.children[2].rotation.y += dt * 2.4;
      }

      // Spin propeller on piston-engine aircraft (Tier 0 / WW1 / WW2)
      if (leadJet.propSpinner) {
        leadJet.propSpinner.rotation.z += dt * (boostRef.current ? 48 : 30);
      }

      if (waveAge < 0.75) {
        waveAge += dt;
        const p = waveAge / 0.75;
        shockwave.scale.setScalar(1 + p * 4.5);
        waveMat.opacity = (1 - p) * 0.85;
        if (waveAge >= 0.75) shockwave.visible = false;
      }

      // 3. Active Flight Simulation (paused briefly during hit-stop punch)
      if (curStatus === 'playing' && !inHitStop) {
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (orbitalStrikeCooldown > 0) orbitalStrikeCooldown = Math.max(0, orbitalStrikeCooldown - dt);
        if (groundAttackCooldown > 0) {
          groundAttackCooldown = Math.max(0, groundAttackCooldown - dt);
          if (groundAttackCooldown <= 0) pylonPodsFired = 0;
        }
        if (bayFlashTimer > 0) bayFlashTimer = Math.max(0, bayFlashTimer - dt);
        if (asatCooldown > 0) asatCooldown = Math.max(0, asatCooldown - dt);
        if (overclockSec > 0) overclockSec = Math.max(0, overclockSec - dt);
        if (lowFuelWarnTimer > 0) lowFuelWarnTimer = Math.max(0, lowFuelWarnTimer - dt);
        if (samLockWarnTimer > 0) samLockWarnTimer = Math.max(0, samLockWarnTimer - dt);
        for (const base of baseRepairSites) {
          if (base.cooldown > 0) base.cooldown = Math.max(0, base.cooldown - dt);
        }

        // Continuous Fuel Burn & Gliding Descent when fuel hits 0%
        const wantBoost = boostRef.current && fuelPct > 0;
        const climbInput = climbInputRef.current;
        const reconFuelMult = propsRef.current.squadRole === 'recon' ? 0.85 : 1.0;
        const burnRate =
          (1.1 + (wantBoost ? 1.35 : 0) + (climbInput > 0 ? 0.5 : 0)) * reconFuelMult;
        if (fuelPct > 0) {
          fuelPct = Math.max(0, fuelPct - burnRate * dt);
        }
        isGliding = fuelPct <= 0;

        if (fuelPct > 0 && fuelPct <= 22 && lowFuelWarnTimer <= 0) {
          lowFuelWarnTimer = 2.6;
          soundEngine.playLowFuelWarning();
        }

        // Altitude climb / dive / unpowered glide descent + realistic nose pitch
        let targetPitch = 0;
        const climbRate = propsRef.current.squadRole === 'asat' ? 34 : 28;
        if (isGliding) {
          altitudeKm = Math.max(3, altitudeKm - 3.6 * dt);
          targetPitch = -0.22; // -12.6 deg unpowered sink pitch
        } else if (climbInput !== 0) {
          altitudeKm = THREE.MathUtils.clamp(altitudeKm + climbInput * climbRate * dt, 8, 78);
          targetPitch = climbInput * 0.4; // +/- 23 deg climb/dive pitch
        }
        pitchAngle = THREE.MathUtils.damp(pitchAngle, targetPitch, 7, dt);

        // Longer Strategic Circumnavigation scaled by Era (WW1 slower, WW3 faster) + Stratosphere/Boost
        const altSpeedBonus =
          altitudeKm >= 55 ? 1.25 : altitudeKm >= 19 ? 1.35 : 0.94;
        const altTurnBonus =
          altitudeKm >= 55 ? 0.86 : altitudeKm >= 19 ? 1.02 : 1.24;
        const levelSpeedBonus =
          jetLevel === 0 ? 0.82 : jetLevel === 1 ? 1.0 : jetLevel === 2 ? 1.08 : 1.16;
        const eraSpeedScale = ERAS[curEra].speedScale;
        const glideSpeedMult = isGliding ? 0.74 : 1.0;
        const baseAngularSpeed =
          0.068 *
          speedMult *
          eraSpeedScale *
          levelSpeedBonus *
          altSpeedBonus *
          glideSpeedMult *
          (wantBoost ? 1.85 : 1.0);
        currentSpeedKmh = Math.round((baseAngularSpeed / 0.068) * 950);
        const turnSpeed = 2.05 * (0.85 + speedMult * 0.25) * altTurnBonus * (isGliding ? 0.82 : 1.0);

        let steer = steerInputRef.current;
        if (curMode === 'gps' && gps && Math.abs(steer) < 0.05) {
          latLngToVec3(gps.lat, gps.lng, 1, _v1).normalize();
          const distToGps = Math.acos(THREE.MathUtils.clamp(posDir.dot(_v1), -1, 1));
          if (distToGps > 0.015) {
            _v2.copy(_v1).addScaledVector(posDir, -posDir.dot(_v1)).normalize();
            _v3.crossVectors(headingDir, posDir).normalize();
            const rightComponent = _v2.dot(_v3);
            const forwardComponent = _v2.dot(headingDir);
            const angleErr = Math.atan2(rightComponent, forwardComponent);
            steer = THREE.MathUtils.clamp(angleErr * 1.4, -1, 1);
          }
        } else if (activeWaypoint && Math.abs(steer) < 0.05) {
          const distToWp = Math.acos(THREE.MathUtils.clamp(posDir.dot(activeWaypoint.posDir), -1, 1));
          if (distToWp <= 0.04) {
            activeWaypoint = null;
            waypointPin.visible = false;
          } else {
            _v2.copy(activeWaypoint.posDir).addScaledVector(posDir, -posDir.dot(activeWaypoint.posDir)).normalize();
            _v3.crossVectors(headingDir, posDir).normalize();
            const rightComponent = _v2.dot(_v3);
            const forwardComponent = _v2.dot(headingDir);
            const angleErr = Math.atan2(rightComponent, forwardComponent);
            steer = THREE.MathUtils.clamp(angleErr * 1.25, -0.85, 0.85);
          }
        }

        const targetBank = steer * 0.62;
        bankAngle = THREE.MathUtils.damp(bankAngle, targetBank, 9, dt);

        if (Math.abs(steer) > 0.001) {
          _quat.setFromAxisAngle(posDir, -steer * turnSpeed * dt);
          headingDir.applyQuaternion(_quat);
          headingDir.addScaledVector(posDir, -headingDir.dot(posDir)).normalize();
        }

        const stepAngle = baseAngularSpeed * dt;
        _v1
          .copy(posDir)
          .multiplyScalar(Math.cos(stepAngle))
          .addScaledVector(headingDir, Math.sin(stepAngle));
        _v2
          .copy(headingDir)
          .multiplyScalar(Math.cos(stepAngle))
          .addScaledVector(posDir, -Math.sin(stepAngle));

        posDir.copy(_v1).normalize();
        headingDir.copy(_v2).addScaledVector(posDir, -_v2.dot(posDir)).normalize();

        distanceKm += stepAngle * 6371;
        accumArcSinceSample += stepAngle;
        const flightRadius = altToWorldRadius(altitudeKm);

        while (accumArcSinceSample >= TRAIL_STEP_RAD) {
          accumArcSinceSample -= TRAIL_STEP_RAD;
          pushTrailPoint(posDir, flightRadius);
        }

        // Crash if unpowered glide descends to ground threshold (4 km)
        if (isGliding && altitudeKm <= 4.1) {
          soundEngine.playCrash();
          shakeTrauma = 0.92;
          spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.2), 0xf97316, 1.8);
          const snap = buildSnapshot(true, 'fuel');
          propsRef.current.onTelemetry(snap);
          propsRef.current.onWasted(snap);
          renderer.render(scene, camera);
          if (isSoftwareGl) afterDraw(tick);
          else frameId = requestAnimationFrame(tick);
          return;
        }

        // Anti-Starlink Lock (Russia, China, North Korea at high altitude >= 45 km / NEAR-SPACE)
        const factionCfg = FACTIONS[curFaction];
        if (orbitalActive && factionCfg.canShootStarlink && altitudeKm >= 45) {
          let bestIdx = -1;
          let bestDot = 0.85;
          for (let sIdx = 0; sIdx < starlinkSats.length; sIdx++) {
            const s = starlinkSats[sIdx];
            if (s.destroyedTimer > 0) continue;
            _v1.copy(s.worldPos).normalize();
            const d = posDir.dot(_v1);
            if (d > bestDot) {
              bestDot = d;
              bestIdx = sIdx;
            }
          }
          lockedStarlinkIdx = bestIdx;
          if (bestIdx >= 0) {
            const s = starlinkSats[bestIdx];
            const jetPos = _v1.copy(posDir).multiplyScalar(flightRadius + 0.25);
            const aAttr = asatLineGeo.getAttribute('position') as THREE.BufferAttribute;
            aAttr.setXYZ(0, jetPos.x, jetPos.y, jetPos.z);
            aAttr.setXYZ(1, s.worldPos.x, s.worldPos.y, s.worldPos.z);
            aAttr.needsUpdate = true;
            asatTargetLine.visible = true;
          } else {
            asatTargetLine.visible = false;
          }
        } else {
          lockedStarlinkIdx = -1;
          asatTargetLine.visible = false;
        }

        // Check Ground & Naval Attack Lock Target within Strike Envelope
        const strikeRangeRad = getStrikeRangeRad(altitudeKm, pitchAngle);
        let bestGroundSam: string | null = null;
        let bestGroundAng = strikeRangeRad;
        for (const sam of samSites) {
          if (sam.suppressedTimer > 0) continue;
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sam.posDir), -1, 1));
          if (ang < bestGroundAng) {
            bestGroundAng = ang;
            bestGroundSam = sam.city.name;
          }
        }
        groundTargetCity = bestGroundSam;

        let bestNavalTarget: string | null = null;
        let bestNavAng = strikeRangeRad;
        for (const nav of navalPatrols) {
          if (nav.destroyedTimer > 0 || nav.submerged) continue;
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nav.posDir), -1, 1));
          if (ang < bestNavAng) {
            bestNavAng = ang;
            bestNavalTarget = nav.name;
          }
        }
        navalTargetName = bestNavalTarget;

        // Track nearest friendly Airbase Repair/Refuel Pad & Auto-Repair if close & below 34 km
        let closestBaseName: string | null = null;
        let closestBaseAng = Infinity;
        for (const base of baseRepairSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(base.posDir), -1, 1));
          if (ang < closestBaseAng) {
            closestBaseAng = ang;
            closestBaseName = base.city.name;
          }
          if (ang < 0.072 && altitudeKm <= 34 && base.cooldown <= 0 && (fuelPct < 92 || integrity < MAX_INTEGRITY || jetLevel < 2)) {
            base.cooldown = 25;
            fuelPct = Math.min(100, fuelPct + 45);
            integrity = Math.min(MAX_INTEGRITY, integrity + 2);
            isGliding = false;
            if (jetLevel < 2) {
              jetLevel = (jetLevel + 1) as AircraftTier;
              swapLeadJet(curFaction, jetLevel, curEra);
              soundEngine.playLevelUp();
            } else {
              soundEngine.playCollect(1);
            }
            propsRef.current.onBaseRepaired?.(base.city.name, jetLevel);
            emitTelemetry(true);
          }
        }
        nearestBaseName = closestBaseName;
        nearestBaseDistKm = Number.isFinite(closestBaseAng) ? closestBaseAng * 6371 : 0;

        // Check Salvage Pod Pickups (stolen enemy hardware -> tier recovery + weapon overclock)
        for (let i = salvagePods.length - 1; i >= 0; i--) {
          const sp = salvagePods[i];
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sp.posDir), -1, 1));
          if (ang < 0.056 && altitudeKm <= 36) {
            salvageCount += 1;
            overclockSec = Math.max(overclockSec, 12);
            fuelPct = Math.min(100, fuelPct + 25);
            integrity = Math.min(MAX_INTEGRITY, integrity + 1);
            isGliding = false;
            score += 180;
            if (jetLevel < 3) {
              jetLevel = (jetLevel + 1) as AircraftTier;
              swapLeadJet(curFaction, jetLevel, curEra);
              soundEngine.playLevelUp();
            } else {
              soundEngine.playCollect(2);
            }
            spawnExplosion(sp.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.25), 0xfbbf24, 1.15);
            scene.remove(sp.mesh);
            salvagePods.splice(i, 1);
            propsRef.current.onSalvageCollected?.(salvageCount, jetLevel);
            emitTelemetry(true);
          }
        }

        // Check Hostile SAM Radar Engagement & Launch Missiles (Near-Space >= 55km evades SAM radar!)
        const missionCfg = MISSIONS[curMission];
        const threatScale = getEffectiveThreatMult(curMission, curEra);
        const effectiveSamRadar =
          altitudeKm >= 55
            ? 0
            : altitudeKm >= 19
            ? SAM_RADAR_RAD * missionCfg.samRadarMult * threatScale * 0.65
            : SAM_RADAR_RAD * missionCfg.samRadarMult * threatScale;

        let lockingCity: string | null = null;
        for (const sam of samSites) {
          if (sam.suppressedTimer > 0) continue;
          sam.cooldown = Math.max(0, sam.cooldown - dt);
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sam.posDir), -1, 1));
          if (effectiveSamRadar > 0 && ang < effectiveSamRadar) {
            lockingCity = sam.city.name;
            sam.handle.dangerRing.scale.setScalar(1 + 0.06 * Math.sin(elapsed * 10));
            if (sam.cooldown <= 0 && activeMissiles.length < MAX_ACTIVE_MISSILES) {
              sam.cooldown = (3.2 * missionCfg.samCooldownMult) / Math.max(0.7, threatScale);
              const missileMesh = createSamMissile();
              const mPos = sam.posDir.clone();
              const mHead = posDir
                .clone()
                .addScaledVector(mPos, -posDir.dot(mPos))
                .normalize();
              if (mHead.lengthSq() < 0.01) mHead.copy(headingDir);
              orientCraftOnGlobe(missileMesh, mPos, mHead, 0, GLOBE_RADIUS);
              scene.add(missileMesh);
              activeMissiles.push({
                mesh: missileMesh,
                posDir: mPos,
                headingDir: mHead,
                age: 0,
                maxLife: 4.3,
                sourceCity: sam.city.name,
              });
              soundEngine.playSamLaunch();
            }
          } else {
            sam.handle.dangerRing.scale.setScalar(1);
          }
        }
        if (lockingCity && samLockWarnTimer <= 0) {
          samLockWarnTimer = 1.45;
          soundEngine.playSamLockWarning();
        }
        samLockCity = lockingCity;

        // Update Active Homing SAM Missiles (No Fast-Fail: downgrades Tier 3 -> 2 -> 1 -> 0 before defeat)
        let samWasted = false;
        for (let i = activeMissiles.length - 1; i >= 0; i--) {
          const m = activeMissiles[i];
          m.age += dt;
          if (m.age >= m.maxLife) {
            scene.remove(m.mesh);
            activeMissiles.splice(i, 1);
            continue;
          }

          _v1.copy(posDir).addScaledVector(m.posDir, -posDir.dot(m.posDir));
          if (_v1.lengthSq() > 1e-8) {
            _v1.normalize();
            _v2.crossVectors(m.headingDir, m.posDir).normalize();
            const rightErr = _v1.dot(_v2);
            const fwdErr = _v1.dot(m.headingDir);
            const turnErr = Math.atan2(rightErr, fwdErr);
            const clampedTurn = THREE.MathUtils.clamp(turnErr, -1.75 * dt, 1.75 * dt);
            _quat.setFromAxisAngle(m.posDir, -clampedTurn);
            m.headingDir.applyQuaternion(_quat);
            m.headingDir.addScaledVector(m.posDir, -m.headingDir.dot(m.posDir)).normalize();
          }

          const mStep = 0.145 * speedMult * dt;
          _v1
            .copy(m.posDir)
            .multiplyScalar(Math.cos(mStep))
            .addScaledVector(m.headingDir, Math.sin(mStep));
          _v2
            .copy(m.headingDir)
            .multiplyScalar(Math.cos(mStep))
            .addScaledVector(m.posDir, -Math.sin(mStep));
          m.posDir.copy(_v1).normalize();
          m.headingDir.copy(_v2).addScaledVector(m.posDir, -_v2.dot(m.posDir)).normalize();

          const arcLoft = Math.sin(Math.min(1, m.age / 2.2) * Math.PI) * 0.65;
          const mRadius = THREE.MathUtils.lerp(GLOBE_RADIUS + 0.14, flightRadius, Math.min(1, m.age / 1.4)) + arcLoft;
          orientCraftOnGlobe(m.mesh, m.posDir, m.headingDir, 0, mRadius);
          const arcPitch = Math.cos(Math.min(1, m.age / 2.2) * Math.PI) * -0.28;
          m.mesh.rotateX(arcPitch);

          const hitAng = Math.acos(THREE.MathUtils.clamp(posDir.dot(m.posDir), -1, 1));
          if (hitAng < 0.024 && altitudeKm < 55) {
            scene.remove(m.mesh);
            activeMissiles.splice(i, 1);

            if (invulnTimer <= 0) {
              integrity -= 1;
              invulnTimer = 2.0;
              waveMat.color.setHex(0xef4444);
              placeObjectOnGlobe(shockwave, posDir, GLOBE_RADIUS + 0.06);
              shockwave.scale.setScalar(1);
              shockwave.visible = true;
              waveAge = 0;
              spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.2), 0xef4444, 1.4);
              shakeTrauma = Math.min(1, shakeTrauma + 0.65);
              hitStopTimer = 0.055;

              if (integrity <= 0) {
                if (jetLevel > 0) {
                  jetLevel = (jetLevel - 1) as AircraftTier;
                  downgradeCount += 1;
                  integrity = 3;
                  invulnTimer = 2.4;
                  swapLeadJet(curFaction, jetLevel, curEra);
                  soundEngine.playSamImpact();
                  propsRef.current.onTierDowngrade?.(jetLevel, getActiveAircraftTitle(), m.sourceCity);
                  emitTelemetry(true);
                } else {
                  samWasted = true;
                  break;
                }
              } else {
                soundEngine.playSamImpact();
                propsRef.current.onSamHit(
                  m.sourceCity,
                  FACTIONS[curFaction].samSystemName,
                  integrity
                );
                emitTelemetry(true);
              }
            }
          }
        }

        // Check Kessler Orbital Debris Hazard Collision in Near-Space (>= 46 km)
        let debrisWasted = false;
        if (!samWasted && altitudeKm >= 46 && invulnTimer <= 0) {
          for (let i = kesslerDebris.length - 1; i >= 0; i--) {
            const deb = kesslerDebris[i];
            const debAng = Math.acos(THREE.MathUtils.clamp(posDir.dot(deb.posDir), -1, 1));
            if (debAng < 0.042) {
              integrity -= 1;
              invulnTimer = 2.0;
              shakeTrauma = Math.min(1, shakeTrauma + 0.58);
              hitStopTimer = 0.055;
              spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.22), 0xf97316, 1.45);
              scene.remove(deb.mesh);
              kesslerDebris.splice(i, 1);

              if (integrity <= 0) {
                if (jetLevel > 0) {
                  jetLevel = (jetLevel - 1) as AircraftTier;
                  downgradeCount += 1;
                  integrity = 3;
                  invulnTimer = 2.4;
                  swapLeadJet(curFaction, jetLevel, curEra);
                  soundEngine.playSamImpact();
                  propsRef.current.onTierDowngrade?.(jetLevel, getActiveAircraftTitle(), 'Orbital Debris');
                  emitTelemetry(true);
                } else {
                  debrisWasted = true;
                }
              } else {
                soundEngine.playSamImpact();
                propsRef.current.onDebrisHit(integrity);
                emitTelemetry(true);
              }
              break;
            }
          }
        }

        updateVisuals(true);

        if (samWasted || debrisWasted) {
          soundEngine.playCrash();
          shakeTrauma = 0.92;
          spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.25), 0xef4444, 1.9);
          const snap = buildSnapshot(true, debrisWasted ? 'debris' : 'sam');
          propsRef.current.onTelemetry(snap);
          propsRef.current.onWasted(snap);
          renderer.render(scene, camera);
          if (isSoftwareGl) afterDraw(tick);
          else frameId = requestAnimationFrame(tick);
          return;
        }

        // Check Objective Resupply Capture (must be below 32 km altitude) + Repair Armor + Refuel + Level Up + Escort Wing
        const oilAngle = Math.acos(THREE.MathUtils.clamp(posDir.dot(oilPosDir), -1, 1));
        if (oilAngle < 0.04 && altitudeKm <= 32) {
          if (elapsed - lastCaptureTime < 18) {
            combo = Math.min(combo + 1, 8);
          } else {
            combo = 1;
          }
          lastCaptureTime = elapsed;
          beaconsCollected += 1;
          fuelPct = Math.min(100, fuelPct + 55);
          integrity = Math.min(MAX_INTEGRITY, integrity + 1);
          isGliding = false;
          segmentCount = Math.min(segmentCount + 4, MAX_BODY_SEGMENTS);
          const capBonus = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
          score += Math.round(100 * combo * capBonus);

          // Deploy more Stealth Bombers in escort formation behind lead jet
          bombersInLine = Math.min(MAX_BOMBERS, beaconsCollected + starlinksDestroyed);

          // Level Up: recover from Tier 0 -> 1 immediately, Tier 2 at 3 obj, Tier 3 at 5+ wing
          if (jetLevel === 0) {
            jetLevel = 1;
            swapLeadJet(curFaction, 1, curEra);
            soundEngine.playLevelUp();
            spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.25), 0xfbbf24, 1.2);
            propsRef.current.onLevelUp(1, getActiveAircraftTitle());
          } else if (beaconsCollected === 3 && jetLevel < 2) {
            jetLevel = 2;
            swapLeadJet(curFaction, 2, curEra);
            soundEngine.playLevelUp();
            spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.25), 0xfbbf24, 1.25);
            propsRef.current.onLevelUp(2, getActiveAircraftTitle());
          } else if (bombersInLine >= 5 && jetLevel < 3) {
            jetLevel = 3;
            swapLeadJet(curFaction, 3, curEra);
            soundEngine.playLevelUp();
            spawnExplosion(posDir.clone().multiplyScalar(flightRadius + 0.25), 0xfbbf24, 1.5);
            propsRef.current.onLevelUp(3, getActiveAircraftTitle());
          } else {
            soundEngine.playCollect(combo);
          }

          waveMat.color.setHex(0x10b981);
          placeObjectOnGlobe(shockwave, oilPosDir, GLOBE_RADIUS + 0.04);
          shockwave.scale.setScalar(1);
          shockwave.visible = true;
          waveAge = 0;

          const capturedLoc = currentTarget;
          const { lat, lng } = vec3ToLatLng(posDir);
          const orig = getMissionStartCoords();
          currentTarget = pickNextBeaconLocation(
            lat,
            lng,
            orig.lat,
            orig.lng,
            beaconsCollected,
            curMode,
            curFaction,
            curMission,
            getCustomCenterParam(),
            propsRef.current.allyFactions
          );
          placeOilTarget(currentTarget);
          propsRef.current.onBeaconCaptured(capturedLoc, beaconsCollected);

          if (beaconsCollected >= getGoalCount() && !missionCompletedTriggered) {
            missionCompletedTriggered = true;
            const snap = buildSnapshot(true, 'completed');
            propsRef.current.onTelemetry(snap);
            propsRef.current.onMissionComplete(snap);
          } else {
            emitTelemetry(true);
          }
        }

        if (elapsed - lastTelemetryTime > 0.2) {
          lastTelemetryTime = elapsed;
          emitTelemetry(true);
        }
      } else if (curStatus === 'idle') {
        if (curCamMode === 'follow') {
          const idleAngle = elapsed * 0.08;
          _v1.copy(posDir).multiplyScalar(GLOBE_RADIUS + 18.5);
          _v2.crossVectors(_up, posDir).normalize();
          if (_v2.lengthSq() < 0.01) _v2.set(1, 0, 0);
          _v1.addScaledVector(_v2, Math.sin(idleAngle) * 4.2);
          camera.position.lerp(_v1, 1 - Math.exp(-3 * dt));
          camera.up.lerp(_up, 1 - Math.exp(-3 * dt)).normalize();
          camera.lookAt(0, 0, 0);
        }
      }

      // Camera Update (altitude-aware framing + screen-size adaptive distance + trauma shake)
      if (curCamMode === 'orbit') {
        controls.enabled = true;
        controls.update();
      } else {
        controls.enabled = false;
        if (curStatus !== 'idle') {
          const aspect = viewportWidth / Math.max(viewportHeight, 1);
          const screenDistScale =
            aspect < 0.85 ? 1.18 : viewportWidth >= 1920 ? 0.93 : 1.0;
          const altOffset = altToWorldRadius(altitudeKm) - GLOBE_RADIUS;
          const camBoost = boostRef.current && !isGliding;
          const camDist =
            (GLOBE_RADIUS + altOffset + (camBoost ? 11.2 : 9.8)) * screenDistScale;
          const trailLag = (camBoost ? 7.4 : 6.4) * screenDistScale;
          _camDesired
            .copy(posDir)
            .multiplyScalar(camDist)
            .addScaledVector(headingDir, -trailLag);

          _camDesired
            .normalize()
            .multiplyScalar((GLOBE_RADIUS + altOffset + 10.6) * screenDistScale);

          const dampAlpha = 1 - Math.exp(-5.5 * dt);
          camera.position.lerp(_camDesired, dampAlpha);
          camera.up.lerp(posDir, dampAlpha).normalize();

          _camLook
            .copy(posDir)
            .multiplyScalar(GLOBE_RADIUS + altOffset * 0.88)
            .addScaledVector(headingDir, 2.4);
          camera.lookAt(_camLook);
        }
      }

      if (shakeTrauma > 0.001) {
        const mag = shakeTrauma * shakeTrauma * 0.36;
        _v1.set(Math.sin(elapsed * 53.1), Math.cos(elapsed * 47.7), Math.sin(elapsed * 61.3)).multiplyScalar(mag);
        camera.position.add(_v1);
        shakeTrauma = Math.max(0, shakeTrauma - dt * 1.65);
      }

      // Sync & render live remote War Room pilots + AI escort flank aircraft
      const liveRemote = propsRef.current.remotePlayers;
      const seenPeerIds = new Set<string>();
      for (const peer of liveRemote) {
        seenPeerIds.add(peer.id);
        let entry = peerJets.get(peer.id);
        if (!entry || entry.factionId !== peer.factionId || entry.jetLevel !== peer.jetLevel) {
          if (entry) scene.remove(entry.handle.group);
          const handle = createFighterJet(peer.factionId, peer.jetLevel);
          handle.group.scale.setScalar(1.06);
          scene.add(handle.group);
          const initPos = latLngToVec3(peer.lat, peer.lng, 1).normalize();
          const hRad = THREE.MathUtils.degToRad(peer.headingDeg);
          const nVec = new THREE.Vector3(0, 1, 0).addScaledVector(initPos, -initPos.y).normalize();
          const eVec = new THREE.Vector3().crossVectors(nVec, initPos).normalize();
          const initHead = nVec.multiplyScalar(Math.cos(hRad)).addScaledVector(eVec, Math.sin(hRad)).normalize();
          entry = {
            handle,
            factionId: peer.factionId,
            jetLevel: peer.jetLevel,
            curPosDir: initPos,
            curHeadDir: initHead,
            curAltKm: peer.altitudeKm,
          };
          peerJets.set(peer.id, entry);
        }
        latLngToVec3(peer.lat, peer.lng, 1, _v1).normalize();
        const hRad = THREE.MathUtils.degToRad(peer.headingDeg);
        const northV = _v2.set(0, 1, 0).addScaledVector(_v1, -_v1.y);
        if (northV.lengthSq() < 1e-6) northV.set(0, 0, 1);
        northV.normalize();
        const eastV = _v3.crossVectors(northV, _v1).normalize();
        const targetHead = northV.multiplyScalar(Math.cos(hRad)).addScaledVector(eastV, Math.sin(hRad)).normalize();
        const lerpAlpha = 1 - Math.exp(-8 * dt);
        entry.curPosDir.lerp(_v1, lerpAlpha).normalize();
        entry.curHeadDir.lerp(targetHead, lerpAlpha).addScaledVector(entry.curPosDir, -entry.curHeadDir.dot(entry.curPosDir)).normalize();
        entry.curAltKm = THREE.MathUtils.lerp(entry.curAltKm, peer.altitudeKm, lerpAlpha);
        orientCraftOnGlobe(entry.handle.group, entry.curPosDir, entry.curHeadDir, 0, altToWorldRadius(entry.curAltKm));
        entry.handle.group.visible = peer.status === 'playing' || peer.status === 'paused';
      }
      for (const [id, entry] of peerJets.entries()) {
        if (!seenPeerIds.has(id)) {
          scene.remove(entry.handle.group);
          peerJets.delete(id);
        }
      }

      // Friendly AI Escort wingmen support theater whenever fewer than 2 human peers are online
      const aiActiveCount = liveRemote.length < 2 && curStatus === 'playing' ? 2 - liveRemote.length : 0;
      for (let idx = 0; idx < aiEscortJets.length; idx++) {
        const ai = aiEscortJets[idx];
        if (idx >= aiActiveCount) {
          ai.handle.group.visible = false;
          continue;
        }
        ai.handle.group.visible = true;
        const wingAngle = elapsed * 0.24 + idx * Math.PI;
        const flankRight = _v2.crossVectors(headingDir, posDir).normalize();
        const lateralOffset = (idx === 0 ? 0.085 : -0.095) + Math.sin(wingAngle) * 0.025;
        const foreOffset = (idx === 0 ? -0.055 : 0.045) + Math.cos(wingAngle) * 0.02;
        ai.posDir
          .copy(posDir)
          .addScaledVector(flankRight, lateralOffset)
          .addScaledVector(headingDir, foreOffset)
          .normalize();
        ai.headDir
          .copy(headingDir)
          .addScaledVector(ai.posDir, -headingDir.dot(ai.posDir))
          .normalize();
        const aiAlt = Math.max(10, altitudeKm + (idx === 0 ? 3 : -2));
        orientCraftOnGlobe(ai.handle.group, ai.posDir, ai.headDir, Math.sin(wingAngle) * 0.22, altToWorldRadius(aiAlt));
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      earthTextures.dispose();
      segGeo.dispose();
      segMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      laserGeo.dispose();
      laserMat.dispose();
      paintBeamGeo.dispose();
      paintBeamMat.dispose();
      asatLineGeo.dispose();
      asatLineMat.dispose();
      asatTrailGeo.dispose();
      asatTrailMat.dispose();
      leftVaporGeo.dispose();
      rightVaporGeo.dispose();
      vaporMat.dispose();
      waveGeo.dispose();
      waveMat.dispose();
      orbitRingGeo.dispose();
      orbitRingMat.dispose();
      atmosphereMesh.geometry.dispose();
      (atmosphereMesh.material as THREE.Material).dispose();
      starfield.geometry.dispose();
      (starfield.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050912]">
      <div ref={mountRef} className="w-full h-full" />
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060B14]/95 p-6">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#0B1220] p-6 text-center">
            <h2 className="font-display text-xl font-semibold text-white">
              3D Earth Viewport Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
};
