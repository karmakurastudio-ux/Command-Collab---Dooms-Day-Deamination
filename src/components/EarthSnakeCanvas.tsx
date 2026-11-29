import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  FACTIONS,
  getAircraftOrdnanceMode,
  type AirlinerBrand,
  type CraftType,
  type FactionId,
  type OrdnanceType,
} from '../geo/factions';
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
  GLOBAL_AIR_TRAFFIC,
  GLOBAL_CAPITAL_LANDMARKS,
  GLOBAL_GROUND_UNITS,
  GLOBAL_HELI_PATROLS,
  GLOBAL_NAVAL_BASES,
  GLOBAL_OIL_FIELDS,
  GLOBAL_RESCUE_ZONES,
  GLOBE_RADIUS,
  haversineKm,
  latLngToVec3,
  lookupGeoContext,
  pickNextBeaconLocation,
  pickSupplyPickupLocation,
  vec3ToLatLng,
  type CityAlliance,
  type WorldLocation,
} from '../geo/worldData';
import { createEarthTextures, type MapLayerMode } from '../three/earthTexture';
import { sampleLocationWeather, type WeatherSnapshot } from '../geo/weather';
import {
  createCompressedAssetLoaders,
  createOptimalRenderer,
  createThreeTierLod,
  disposeObject3D,
  getCappedPixelRatio,
  scheduleIdleTask,
  type OptimalRendererHandle,
} from '../three/assetPipeline';
import {
  InstancedAirlinerPool,
  InstancedCannonPool,
  InstancedExplosionPool,
  InstancedOrdnancePool,
  InstancedSalvagePool,
} from '../three/instancePools';
import {
  createAaaSite,
  createAtmosphereSystemAsync,
  createBaseRepairRing,
  createCapitalLandmark,
  createCommercialAirliner,
  createFighterJet,
  createFlyableStealthDrone,
  createGroundVehicleUnit,
  createHelicopter,
  createHomeGpsPin,
  createKesslerDebrisCloud,
  createNavalBaseComplex,
  createNavalUnit,
  createOilCollectible,
  createOilFieldComplex,
  createSamSite,
  createStarfield,
  createStarlinkSatellite,
  createSupplyPickupMesh,
  createTankerAircraft,
  createWaypointPin,
  type AaaSiteHandle,
  type CommercialAirlinerVariant,
  type FighterJetHandle,
  type GroundVehicleHandle,
  type NavalBaseHandle,
  type NavalUnitHandle,
  type OilFieldHandle,
  type SamSiteHandle,
  type StarlinkHandle,
} from '../three/proceduralModels';
import type { RadarPayload } from './RwrRadar';
import { soundEngine } from '../audio/soundEngine';
import { hapticsEngine } from '../audio/haptics';
import { CONTRAILS, LIVERIES, type ContrailId, type LiveryId } from '../cosmetics/cosmetics';
import type { RemotePlayerState, SquadRoleId } from '../multiplayer/types';

export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night';

export interface TouchJoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  boost: boolean;
  fingers: number;
}

export type GameStatus = 'idle' | 'playing' | 'paused' | 'mission_complete' | 'wasted';
export type ControlMode = 'arcade' | 'gps';
export type CameraMode = 'follow' | 'orbit';
export type AltitudeBand = 'LOW ALT' | 'STRATOSPHERE' | 'NEAR-SPACE';

export interface AsatScreenBracket {
  xPct: number;
  yPct: number;
  visible: boolean;
}

export interface AirTrafficLabel {
  id: string;
  callsign: string;
  isRare: boolean;
  xPct: number;
  yPct: number;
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
  distanceKm: number;
  beaconsCollected: number;
  missionGoalCount: number;
  jetLevel: AircraftTier;
  eraId: EraId;
  airlinerBrand: AirlinerBrand;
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
  carryingRescue: boolean;
  rescuesCompleted: number;
  rescueTargetName: string | null;
  airTrafficLabels: AirTrafficLabel[];
  waypoint: { lat: number; lng: number } | null;
  groundStrikeRangeKm: number;
  groundAttackCooldownSec: number;
  escortBonusSec: number;
  samsSuppressed: number;
  missilesIntercepted: number;
  canShootStarlink: boolean;
  starlinkLocked: boolean;
  asatBracket: AsatScreenBracket | null;
  starlinksDestroyed: number;
  asatCooldownSec: number;
  integrity: number;
  maxIntegrity: number;
  samLockCity: string | null;
  aaaLockCity: string | null;
  radarClear: boolean;
  hoverActive: boolean;
  rollActive: boolean;
  hintBeamMode: 'refuel' | 'target';
  escortActive: boolean;
  escortRefueling: boolean;
  escortBaseName: string | null;
  mouseSteerActive: boolean;
  samSystemName: string;
  activeMissiles: number;
  strikeCooldownSec: number;
  endReason?: 'sam' | 'debris' | 'fuel' | 'completed';
  target: WorldLocation;
  targetDistanceKm: number;
  targetBearingDeg: number;
  countriesVisited: string[];
  timeOfDayBand: 'DAYLIGHT' | 'DAWN / DUSK' | 'NIGHT';
  weather: WeatherSnapshot;
  radar: RadarPayload;
}

export interface EarthSnakeCanvasProps {
  status: GameStatus;
  factionId: FactionId;
  missionId: MissionId;
  eraId?: EraId;
  craftType?: CraftType;
  airlinerBrand?: AirlinerBrand;
  mapLayer?: MapLayerMode;
  timeOfDayMode?: TimeOfDayMode;
  graceActive?: boolean;
  mouseSteerEnabled?: boolean;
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
  cannonFireRef: React.MutableRefObject<boolean>;
  hoverRef?: React.MutableRefObject<boolean>;
  resetSignal: number;
  orbitalStrikeSignal: number;
  groundAttackSignal: number;
  asatFireSignal: number;
  rollSignal?: number;
  bombDropSignal?: number;
  callEscortSignal?: number;
  clearWaypointSignal?: number;
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onBeaconCaptured: (location: WorldLocation, totalBeacons: number) => void;
  onLevelUp: (newLevel: AircraftTier, aircraftTitle: string) => void;
  onTierDowngrade?: (newLevel: AircraftTier, aircraftTitle: string, source: string) => void;
  onSalvageCollected?: (totalSalvage: number, boostedTier: AircraftTier) => void;
  onBaseRepaired?: (baseName: string, restoredTier: AircraftTier) => void;
  onNavalDestroyed?: (unitName: string, totalNaval: number) => void;
  onEscortRefuel?: (baseName: string, mode: 'escort_base' | 'midair_refuel') => void;
  onWaypointSet?: (lat: number, lng: number) => void;
  onJoystickVisual?: (visual: TouchJoystickVisual | null) => void;
  onSamHit: (cityName: string, samName: string, remainingIntegrity: number) => void;
  onSamSuppressed: (cityName: string) => void;
  onDebrisHit: (remainingIntegrity: number) => void;
  onStarlinkDestroyed: (totalDestroyed: number) => void;
  onRescuePickup?: (zoneName: string) => void;
  onRescueComplete?: (baseName: string, totalRescues: number) => void;
  onSupplyCollected?: (kind: 'fuel' | 'ammo' | 'bonus') => void;
  onFriendlyFireWarning?: (targetName: string, penaltyPts: number) => void;
  onMissionComplete: (snapshot: TelemetrySnapshot) => void;
  onWasted: (finalSnapshot: TelemetrySnapshot) => void;
}

const MAX_INTEGRITY = 8;
const SAM_RADAR_RAD = 0.115;
const SAM_DANGER_WORLD_RADIUS = GLOBE_RADIUS * SAM_RADAR_RAD;
const MAX_ACTIVE_MISSILES = 4;
const STARLINK_COUNT = 18;
const STARLINK_RADIUS = GLOBE_RADIUS * 1.15;

// Pre-allocated math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _down = new THREE.Vector3(0, -1, 0);
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _quat2 = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _bankQuat = new THREE.Quaternion();
const _pitchQuat = new THREE.Quaternion();
const _pitchLocalAxis = new THREE.Vector3(1, 0, 0);
const _rollLocalAxis = new THREE.Vector3(0, 0, 1);
const _projVec = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _fogColor = new THREE.Color();
const _skyScatterColor = new THREE.Color();
const _baseFogColor = new THREE.Color(0x050912);
const _daySkyColor = new THREE.Color(0x163868);
const _twilightSkyColor = new THREE.Color(0x3a1f32);
const _stormFogColor = new THREE.Color(0x16243a);
const _blizzardFogColor = new THREE.Color(0x1e2e45);
const _sunKeyDayColor = new THREE.Color(0xfffbeb);
const _sunKeyTwilightColor = new THREE.Color(0xfb923c);
const _rimDayColor = new THREE.Color(0x38bdf8);
const _rimTwilightColor = new THREE.Color(0xf97316);

interface ActiveSamMissile {
  posDir: THREE.Vector3;
  headingDir: THREE.Vector3;
  worldPos: THREE.Vector3;
  quat: THREE.Quaternion;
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
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  quat: THREE.Quaternion;
  progress: number;
  duration: number;
  isStrike: boolean;
  strikeCity?: string;
  strikeNavalId?: string;
}

interface ActiveAsatMissile {
  startPos: THREE.Vector3;
  predictedTargetPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  quat: THREE.Quaternion;
  satIndex: number;
  progress: number;
  duration: number;
}

interface ActiveGroundOrdnance {
  mode: OrdnanceType;
  startPos: THREE.Vector3;
  forwardDir: THREE.Vector3;
  targetPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  quat: THREE.Quaternion;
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
  craftType = 'jet',
  airlinerBrand = 'boeing',
  mapLayer = 'satellite',
  timeOfDayMode = 'sunset',
  graceActive = false,
  mouseSteerEnabled = true,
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
  cannonFireRef,
  hoverRef,
  resetSignal,
  orbitalStrikeSignal,
  groundAttackSignal,
  asatFireSignal,
  rollSignal = 0,
  bombDropSignal = 0,
  callEscortSignal = 0,
  clearWaypointSignal = 0,
  onTelemetry,
  onBeaconCaptured,
  onLevelUp,
  onTierDowngrade,
  onSalvageCollected,
  onBaseRepaired,
  onNavalDestroyed,
  onEscortRefuel,
  onWaypointSet,
  onJoystickVisual,
  onSamHit,
  onSamSuppressed,
  onDebrisHit,
  onStarlinkDestroyed,
  onRescuePickup,
  onRescueComplete,
  onSupplyCollected,
  onFriendlyFireWarning,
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
    craftType,
    airlinerBrand,
    mapLayer,
    timeOfDayMode,
    graceActive,
    mouseSteerEnabled,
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
    onEscortRefuel,
    onWaypointSet,
    onJoystickVisual,
    onSamHit,
    onSamSuppressed,
    onDebrisHit,
    onStarlinkDestroyed,
    onRescuePickup,
    onRescueComplete,
    onSupplyCollected,
    onFriendlyFireWarning,
    onMissionComplete,
    onWasted,
  });
  propsRef.current = {
    status,
    factionId,
    missionId,
    eraId,
    craftType,
    airlinerBrand,
    mapLayer,
    timeOfDayMode,
    graceActive,
    mouseSteerEnabled,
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
    onEscortRefuel,
    onWaypointSet,
    onJoystickVisual,
    onSamHit,
    onSamSuppressed,
    onDebrisHit,
    onStarlinkDestroyed,
    onRescuePickup,
    onRescueComplete,
    onSupplyCollected,
    onFriendlyFireWarning,
    onMissionComplete,
    onWasted,
  };

  const simRef = useRef<{
    reset: () => void;
    syncOriginPin: () => void;
    rebuildFactionAssets: () => void;
    applyCosmetics: () => void;
    swapCraftLive: () => void;
    setMapLayer: (layer: MapLayerMode) => void;
    triggerOrbitalStrike: () => void;
    triggerGroundAttack: () => void;
    triggerAsatFire: () => void;
    triggerRoll: () => void;
    triggerBombDrop: () => void;
    triggerEscortCall: () => void;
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
    simRef.current?.swapCraftLive();
  }, [craftType, airlinerBrand]);

  useEffect(() => {
    simRef.current?.setMapLayer(mapLayer);
  }, [mapLayer]);

  useEffect(() => {
    simRef.current?.applyCosmetics();
  }, [liveryId, contrailId]);

  useEffect(() => {
    if (status !== 'playing') {
      soundEngine.stopFlightAudio();
    }
  }, [status]);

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
    if (rollSignal > 0) {
      simRef.current?.triggerRoll();
    }
  }, [rollSignal]);

  useEffect(() => {
    if (bombDropSignal > 0) {
      simRef.current?.triggerBombDrop();
    }
  }, [bombDropSignal]);

  useEffect(() => {
    if (callEscortSignal > 0) {
      simRef.current?.triggerEscortCall();
    }
  }, [callEscortSignal]);

  useEffect(() => {
    if (clearWaypointSignal > 0) {
      simRef.current?.clearWaypoint();
    }
  }, [clearWaypointSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let cleanupFn: (() => void) | null = null;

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

    async function initEngine() {
      if (!container || disposed) return;

      let viewportWidth = Math.max(container.clientWidth || window.innerWidth || 1280, 1);
      let viewportHeight = Math.max(container.clientHeight || window.innerHeight || 720, 1);

      let rendererHandle: OptimalRendererHandle;
      try {
        rendererHandle = await createOptimalRenderer(isSoftwareGl, viewportWidth, viewportHeight);
      } catch {
        if (!disposed) {
          setWebglError('WebGL2 rendering context could not be initialized on this device.');
        }
        return;
      }

      if (disposed) {
        rendererHandle.dispose();
        return;
      }

      const renderer = rendererHandle;
      const assetLoaders = createCompressedAssetLoaders(renderer);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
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

      const camera = new THREE.PerspectiveCamera(
        computeResponsiveFov(viewportWidth, viewportHeight),
        viewportWidth / viewportHeight,
        0.1,
        420
      );

      const envHandle = renderer.applyRoomEnvironment(scene);

      const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x050a14, 0.55);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
      sunLight.position.set(48, 26, 38);
      sunLight.castShadow = !isSoftwareGl;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 6;
      sunLight.shadow.camera.far = 140;
      const d = 38;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
      rimLight.position.set(-42, -18, -38);
      scene.add(rimLight);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = GLOBE_RADIUS + 5.0;
      controls.maxDistance = GLOBE_RADIUS + 56;
      controls.rotateSpeed = 0.65;
      controls.enabled = false;

      // Progressive Boot: fast 1024x512 base Earth texture synchronously (~20ms),
      // upgrading asynchronously to full 4K (4096x2048) crisp tiles without clouds.
      const maxAniso = renderer.maxAnisotropy;
      const targetTextureWidth = isSoftwareGl
        ? 2048
        : Math.min(4096, renderer.maxTextureSize);
      const earthTextures = createEarthTextures(maxAniso, 1024);
      const sunDirUniform = { value: sunLight.position.clone().normalize() };
      const uNightMapUniform = { value: earthTextures.nightMap };
      const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 192, 136);

      // Displace landmasses & mountain belts in 3D geometry so Rockies, Alps, Urals, Himalayas stand proud
      const earthPosAttr = earthGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < earthPosAttr.count; i++) {
        _v1.fromBufferAttribute(earthPosAttr, i);
        const { lat, lng } = vec3ToLatLng(_v1);
        const relief = earthTextures.sampleTerrainRelief(lat, lng);
        if (relief > 0) {
          _v1.normalize().multiplyScalar(GLOBE_RADIUS + relief * 0.42);
          earthPosAttr.setXYZ(i, _v1.x, _v1.y, _v1.z);
        }
      }
      earthPosAttr.needsUpdate = true;
      earthGeo.computeVertexNormals();

      const initialEarthMap = earthTextures.getLayerTexture(propsRef.current.mapLayer);
      let earthMat: THREE.Material;
      let applyEarthLayerTexture: (tex: THREE.Texture) => void;
      let syncEarthUpgradedTextures: () => void;

      if (renderer.backend === 'webgpu') {
        const webgpu = await import('three/webgpu');
        const tsl = await import('three/tsl');

        const uSunNode = tsl.uniform(sunDirUniform.value);
        const colorTexNode = tsl.texture(initialEarthMap);
        const roughTexNode = tsl.texture(earthTextures.roughnessMap);
        const nightTexNode = tsl.texture(earthTextures.nightMap);

        const nodeMat = new webgpu.MeshStandardNodeMaterial({
          bumpMap: earthTextures.bumpMap,
          bumpScale: 0.24,
          metalness: 0.08,
          roughness: 0.88,
        });
        nodeMat.colorNode = colorTexNode;
        nodeMat.roughnessNode = roughTexNode;

        const nWorld = tsl.normalize(tsl.normalWorld);
        const nSun = tsl.normalize(uSunNode);
        const sunDot = tsl.dot(nWorld, nSun);
        const nightFactor = tsl.smoothstep(0.18, -0.22, sunDot);
        nodeMat.emissiveNode = nightTexNode.rgb.mul(nightFactor).mul(1.45);

        earthMat = nodeMat;
        applyEarthLayerTexture = (tex) => {
          colorTexNode.value = tex;
        };
        syncEarthUpgradedTextures = () => {
          colorTexNode.value = earthTextures.getLayerTexture(propsRef.current.mapLayer);
          roughTexNode.value = earthTextures.roughnessMap;
          nightTexNode.value = earthTextures.nightMap;
          nodeMat.bumpMap = earthTextures.bumpMap;
          nodeMat.needsUpdate = true;
          uSunNode.value.copy(sunDirUniform.value);
        };
      } else {
        const stdMat = new THREE.MeshStandardMaterial({
          map: initialEarthMap,
          roughnessMap: earthTextures.roughnessMap,
          bumpMap: earthTextures.bumpMap,
          bumpScale: 0.24,
          metalness: 0.08,
          roughness: 0.88,
        });
        stdMat.onBeforeCompile = (shader) => {
          shader.uniforms.uSunDir = sunDirUniform;
          shader.uniforms.uNightMap = uNightMapUniform;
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
        earthMat = stdMat;
        applyEarthLayerTexture = (tex) => {
          if (stdMat.map !== tex) {
            stdMat.map = tex;
            stdMat.needsUpdate = true;
          }
        };
        syncEarthUpgradedTextures = () => {
          stdMat.map = earthTextures.getLayerTexture(propsRef.current.mapLayer);
          stdMat.roughnessMap = earthTextures.roughnessMap;
          stdMat.bumpMap = earthTextures.bumpMap;
          uNightMapUniform.value = earthTextures.nightMap;
          stdMat.needsUpdate = true;
        };
      }

      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      earthMesh.receiveShadow = true;
      scene.add(earthMesh);

      earthTextures.startBackgroundUpgrade(targetTextureWidth, Math.min(2048, targetTextureWidth), () => {
        if (disposed) return;
        syncEarthUpgradedTextures();
      });

      const atmosphereSystem = await createAtmosphereSystemAsync(GLOBE_RADIUS, renderer.backend);
      if (disposed) {
        atmosphereSystem.dispose();
        earthGeo.dispose();
        earthMat.dispose();
        earthTextures.dispose();
        assetLoaders.dispose();
        envHandle.dispose();
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        return;
      }
      scene.add(atmosphereSystem.group);

      const orbitRingGeo = new THREE.TorusGeometry(GLOBE_RADIUS * 1.12, 0.022, 8, 128);
      orbitRingGeo.rotateX(Math.PI / 2);
      const orbitRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
      });
      const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
      scene.add(orbitRing);

      const starfield = createStarfield(1400);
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
    const kesslerDebris: KesslerDebrisState[] = [];

    const explosionPool = new InstancedExplosionPool();
    scene.add(explosionPool.group);
    const salvagePool = new InstancedSalvagePool();
    scene.add(salvagePool.group);
    const ordnancePool = new InstancedOrdnancePool();
    scene.add(ordnancePool.group);
    const cannonPool = new InstancedCannonPool();
    scene.add(cannonPool.group);
    const airlinerPool = new InstancedAirlinerPool(GLOBAL_AIR_TRAFFIC);
    scene.add(airlinerPool.group);

    // Starlink Constellation Hinting Beams (3 overhead directional beams toward Refuel or Target Beacons)
    const hintBeams: { line: THREE.Line; geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial }[] = [];
    for (let i = 0; i < 3; i++) {
      const hPositions = new Float32Array(6);
      const hGeo = new THREE.BufferGeometry();
      hGeo.setAttribute('position', new THREE.BufferAttribute(hPositions, 3));
      const hMat = new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.42,
      });
      const hLine = new THREE.Line(hGeo, hMat);
      hLine.frustumCulled = false;
      hLine.visible = false;
      scene.add(hLine);
      hintBeams.push({ line: hLine, geo: hGeo, mat: hMat });
    }

    // Solo Lead Aircraft (Fighter Jet / Stealth Drone / Attack Helicopter / Commercial Airliner)
    let jetLevel: AircraftTier =
      propsRef.current.missionId === 'custom' ? propsRef.current.customConfig.startTier : 1;
    const leadScaleForCraft = (ct: CraftType): number =>
      ct === 'airliner' ? 0.88 : ct === 'drone' ? 0.84 : ct === 'helicopter' ? 0.80 : 0.78;
    const buildLeadCraft = (
      fId: FactionId,
      tier: AircraftTier,
      eId: EraId
    ): FighterJetHandle => {
      const liv = LIVERIES[propsRef.current.liveryId]?.overrideColors ?? null;
      const trail = CONTRAILS[propsRef.current.contrailId];
      if (propsRef.current.craftType === 'drone') {
        return createFlyableStealthDrone(fId, liv, trail?.primaryHex);
      }
      if (propsRef.current.craftType === 'helicopter') {
        return createHelicopter(fId, tier, liv, trail?.primaryHex);
      }
      if (propsRef.current.craftType === 'airliner') {
        const variant: CommercialAirlinerVariant =
          propsRef.current.airlinerBrand === 'airbus'
            ? 'airbusA350'
            : tier >= 2
            ? 'boeing747'
            : 'boeing787';
        return createCommercialAirliner(variant, fId, liv, trail?.primaryHex);
      }
      return createFighterJet(fId, tier, liv, trail?.primaryHex, eId);
    };
    const initContrail = CONTRAILS[propsRef.current.contrailId];
    let leadJet: FighterJetHandle = buildLeadCraft(
      propsRef.current.factionId,
      jetLevel,
      propsRef.current.eraId
    );
    leadJet.group.scale.setScalar(leadScaleForCraft(propsRef.current.craftType));
    scene.add(leadJet.group);

    const VAPOR_COUNT = 56;
    const leftVaporArr = new Float32Array(VAPOR_COUNT * 3);
    const rightVaporArr = new Float32Array(VAPOR_COUNT * 3);
    const leftVaporGeo = new THREE.BufferGeometry();
    const rightVaporGeo = new THREE.BufferGeometry();
    leftVaporGeo.setAttribute('position', new THREE.BufferAttribute(leftVaporArr, 3));
    rightVaporGeo.setAttribute('position', new THREE.BufferAttribute(rightVaporArr, 3));
    const vaporMat = new THREE.LineBasicMaterial({
      color: initContrail?.tailHex ?? 0xe0f2fe,
      transparent: true,
      opacity: 0.44,
    });
    const leftVaporLine = new THREE.Line(leftVaporGeo, vaporMat);
    const rightVaporLine = new THREE.Line(rightVaporGeo, vaporMat);
    leftVaporLine.frustumCulled = false;
    rightVaporLine.frustumCulled = false;
    scene.add(leftVaporLine, rightVaporLine);

    const CONTRAIL_COUNT = 64;
    const leftContrailArr = new Float32Array(CONTRAIL_COUNT * 3);
    const rightContrailArr = new Float32Array(CONTRAIL_COUNT * 3);
    const leftContrailGeo = new THREE.BufferGeometry();
    const rightContrailGeo = new THREE.BufferGeometry();
    leftContrailGeo.setAttribute('position', new THREE.BufferAttribute(leftContrailArr, 3));
    rightContrailGeo.setAttribute('position', new THREE.BufferAttribute(rightContrailArr, 3));
    const contrailMat = new THREE.LineBasicMaterial({
      color: initContrail?.primaryHex ?? 0x38bdf8,
      transparent: true,
      opacity: 0.36,
    });
    const leftContrailLine = new THREE.Line(leftContrailGeo, contrailMat);
    const rightContrailLine = new THREE.Line(rightContrailGeo, contrailMat);
    leftContrailLine.frustumCulled = false;
    rightContrailLine.frustumCulled = false;
    scene.add(leftContrailLine, rightContrailLine);
    let vaporSampleCount = 0;

    let rostersHydrated = false;

    const applyContrailColors = () => {
      const trail = CONTRAILS[propsRef.current.contrailId] ?? CONTRAILS.cyan_mach;
      vaporMat.color.setHex(trail.tailHex);
      contrailMat.color.setHex(trail.primaryHex);
    };
    applyContrailColors();

    const oilTarget = createOilCollectible();
    oilTarget.group.scale.setScalar(1.35);
    scene.add(oilTarget.group);

    const homePin = createHomeGpsPin();
    homePin.group.scale.setScalar(1.25);
    scene.add(homePin.group);

    // Faction-specific Hostile SAM & AAA Batteries, Friendly Repair Bases, Naval Patrols, Ground Vehicles, AI Helis & Salvage Pods
    interface SamSiteState {
      city: WorldLocation;
      posDir: THREE.Vector3;
      handle: SamSiteHandle;
      lod: THREE.LOD;
      cooldown: number;
      suppressedTimer: number;
      hp: number;
    }
    interface AaaSiteState {
      city: WorldLocation;
      posDir: THREE.Vector3;
      handle: AaaSiteHandle;
      lod: THREE.LOD;
      cooldown: number;
      suppressedTimer: number;
      hp: number;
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
      kind: 'carrier' | 'submarine' | 'dreadnought' | 'destroyer';
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
      handle: NavalUnitHandle;
      lod: THREE.LOD;
      destroyedTimer: number;
      submerged: boolean;
      phase: number;
      hp: number;
    }
    interface GroundUnitState {
      kind: 'tank' | 'radar' | 'convoy';
      alliance: CityAlliance;
      anchorDir: THREE.Vector3;
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
      phase: number;
      handle: GroundVehicleHandle;
      lod: THREE.LOD;
      suppressedTimer: number;
      hp: number;
    }
    interface HeliPatrolState {
      factionId: FactionId;
      anchorDir: THREE.Vector3;
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
      phase: number;
      handle: FighterJetHandle;
      lod: THREE.LOD;
      suppressedTimer: number;
      hp: number;
    }
    interface ActiveCannonRound {
      posDir: THREE.Vector3;
      headingDir: THREE.Vector3;
      radius: number;
      radialVel: number;
      angSpeed: number;
      age: number;
      maxLife: number;
      isEnemyFlak: boolean;
      colorHex: number;
      sourceName: string;
    }
    interface ActiveFlakPuff {
      pos: THREE.Vector3;
      age: number;
      maxAge: number;
    }

    interface OilFieldState {
      name: string;
      offshore: boolean;
      posDir: THREE.Vector3;
      handle: OilFieldHandle;
      lod: THREE.LOD;
      cooldown: number;
      phase: number;
    }
    interface NavalBaseState {
      name: string;
      alliance: CityAlliance;
      posDir: THREE.Vector3;
      handle: NavalBaseHandle;
      lod: THREE.LOD;
      cooldown: number;
    }

    let samSites: SamSiteState[] = [];
    let aaaSites: AaaSiteState[] = [];
    let baseRepairSites: BaseRepairState[] = [];
    let navalPatrols: NavalPatrolState[] = [];
    let groundUnits: GroundUnitState[] = [];
    let heliPatrols: HeliPatrolState[] = [];
    let oilFieldSites: OilFieldState[] = [];
    let navalBaseSites: NavalBaseState[] = [];
    let capitalLandmarkLods: THREE.LOD[] = [];
    const activeMissiles: ActiveSamMissile[] = [];
    const cannonRounds: ActiveCannonRound[] = [];
    const flakPuffs: ActiveFlakPuff[] = [];
    const lodNodes: THREE.LOD[] = [];

    // Mission Bonus / Fuel / Ammo Supply Crates (4 active around forward airspaces)
    interface SupplyPickupState {
      kind: 'fuel' | 'ammo' | 'bonus';
      posDir: THREE.Vector3;
      mesh: THREE.Group;
    }
    const supplyPickups: SupplyPickupState[] = [];

    // Rescue Distress Zones (2 active zones for Airliner & Helicopter/Jet Rescue Missions)
    interface RescueZoneState {
      id: string;
      name: string;
      posDir: THREE.Vector3;
      mesh: THREE.Group;
      zoneIndex: number;
    }
    const rescueZones: RescueZoneState[] = [];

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
      activeMissiles.length = 0;
      dropMissiles.length = 0;
      activeAsatMissiles.length = 0;
      activeGroundOrdnance.length = 0;
      cannonRounds.length = 0;
      flakPuffs.length = 0;
      ordnancePool.clearAll();
      cannonPool.clear();
      explosionPool.clear();
      salvagePool.clear();
      while (kesslerDebris.length > 0) {
        disposeObject3D(kesslerDebris.pop()!.mesh, true);
      }
      asatTrailLine.visible = false;
      paintBeamLine.visible = false;
    };

    const spawnExplosion = (worldPos: THREE.Vector3, colorHex: number, scaleMult: number = 1) => {
      explosionPool.spawn(worldPos, colorHex, scaleMult);
    };

    const spawnSalvagePod = (unitDir: THREE.Vector3) => {
      salvagePool.spawn(unitDir);
    };

    const getEffectiveThreatMult = (mId: MissionId, eId: EraId): number => {
      const eraMult = ERAS[eId].samDensityMult;
      if (mId !== 'custom') return eraMult;
      const lvl = propsRef.current.customConfig.threatLevel;
      const customMult = lvl === 'low' ? 0.72 : lvl === 'high' ? 1.32 : 1.0;
      return eraMult * customMult;
    };

    const surfaceRadiusAt = (lat: number, lng: number, lift: number = 0.02): number =>
      GLOBE_RADIUS + earthTextures.sampleTerrainRelief(lat, lng) * 0.42 + lift;

    const syncLodList = () => {
      lodNodes.length = 0;
      for (const s of samSites) lodNodes.push(s.lod);
      for (const a of aaaSites) lodNodes.push(a.lod);
      for (const n of navalPatrols) lodNodes.push(n.lod);
      for (const g of groundUnits) lodNodes.push(g.lod);
      for (const h of heliPatrols) lodNodes.push(h.lod);
      for (const o of oilFieldSites) lodNodes.push(o.lod);
      for (const nb of navalBaseSites) lodNodes.push(nb.lod);
      for (const lm of capitalLandmarkLods) lodNodes.push(lm);
    };

    const rebuildSamSites = (fId: FactionId, mId: MissionId, eId: EraId, allies: FactionId[]) => {
      for (const s of samSites) {
        disposeObject3D(s.lod, true);
      }
      for (const a of aaaSites) {
        disposeObject3D(a.lod, true);
      }
      const radarScale = MISSIONS[mId].samRadarMult * getEffectiveThreatMult(mId, eId);
      const missionCities = getMissionSamCities(fId, mId, allies);
      samSites = missionCities.map((city) => {
        const handle = createSamSite(SAM_DANGER_WORLD_RADIUS * radarScale);
        handle.group.scale.setScalar(2.1);
        const lod = createThreeTierLod(handle.group, 0.34, 0xef4444, 48, 90, 150);
        const pDir = latLngToVec3(city.lat, city.lng, 1).normalize();
        lod.position.copy(pDir).multiplyScalar(surfaceRadiusAt(city.lat, city.lng, 0.03));
        lod.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(lod);
        return {
          city,
          posDir: pDir,
          handle,
          lod,
          cooldown: 0.7,
          suppressedTimer: 0,
          hp: 3,
        };
      });

      // Spawn perimeter SPAAG Anti-Aircraft (AAA) batteries guarding key hostile sectors (<24 km ceiling)
      aaaSites = missionCities.slice(0, 10).map((city, idx) => {
        const handle = createAaaSite(GLOBE_RADIUS * 0.085);
        handle.group.scale.setScalar(2.0);
        const lod = createThreeTierLod(handle.group, 0.28, 0xf97316, 48, 90, 150);
        const baseDir = latLngToVec3(city.lat, city.lng, 1).normalize();
        _v2.crossVectors(_up, baseDir);
        if (_v2.lengthSq() < 0.01) _v2.set(1, 0, 0);
        _v2.normalize();
        _v3.crossVectors(baseDir, _v2).normalize();
        const sideAng = idx % 2 === 0 ? 0.028 : -0.028;
        const pDir = baseDir.clone().addScaledVector(_v2, sideAng).addScaledVector(_v3, 0.018).normalize();
        const ll = vec3ToLatLng(pDir);
        lod.position.copy(pDir).multiplyScalar(surfaceRadiusAt(ll.lat, ll.lng, 0.03));
        lod.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(lod);
        return {
          city,
          posDir: pDir,
          handle,
          lod,
          cooldown: 0.45,
          suppressedTimer: 0,
          hp: 2,
        };
      });
      syncLodList();
    };

    const rebuildBaseRepairSites = (fId: FactionId, allies: FactionId[]) => {
      for (const b of baseRepairSites) {
        disposeObject3D(b.mesh, true);
      }
      baseRepairSites = getFriendlyCities(fId, allies)
        .slice(0, 8)
        .map((city) => {
          const mesh = createBaseRepairRing();
          mesh.scale.setScalar(2.15);
          const pDir = latLngToVec3(city.lat, city.lng, 1).normalize();
          mesh.position.copy(pDir).multiplyScalar(surfaceRadiusAt(city.lat, city.lng, 0.025));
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
        disposeObject3D(n.lod, true);
      }
      if (mId === 'custom' && !propsRef.current.customConfig.enableNaval) {
        navalPatrols = [];
        syncLodList();
        return;
      }
      navalPatrols = getNavalPatrolSeeds(mId, ERAS[eId].navalFlavor).map((seed, idx) => {
        const handle = createNavalUnit(seed.kind);
        handle.group.scale.setScalar(2.45);
        const lod = createThreeTierLod(handle.group, 0.36, 0x0ea5e9, 50, 94, 155);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        _v2.crossVectors(_up, pDir).normalize();
        const head = _v2.clone().addScaledVector(_up, idx % 2 === 0 ? 0.35 : -0.35).normalize();
        lod.position.copy(pDir).multiplyScalar(GLOBE_RADIUS + 0.08);
        scene.add(lod);
        return {
          id: seed.id,
          name: seed.name,
          kind: seed.kind,
          posDir: pDir,
          headDir: head,
          handle,
          lod,
          destroyedTimer: 0,
          submerged: false,
          phase: idx * 1.3,
          hp: 5,
        };
      });
      syncLodList();
    };

    const rebuildGroundAndHeliPatrols = (fId: FactionId) => {
      for (const g of groundUnits) {
        disposeObject3D(g.lod, true);
      }
      for (const hp of heliPatrols) {
        disposeObject3D(hp.lod, true);
      }
      const factionAccent = FACTIONS[fId].accentHex;
      groundUnits = GLOBAL_GROUND_UNITS.map((seed, idx) => {
        const accent = seed.alliance === 'hostile' ? 0xef4444 : factionAccent;
        const handle = createGroundVehicleUnit(seed.kind, accent);
        handle.group.scale.setScalar(2.05);
        const lod = createThreeTierLod(handle.group, 0.28, accent, 46, 86, 145);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        _v2.crossVectors(_up, pDir).normalize();
        const head = _v2.clone().addScaledVector(_up, idx % 2 === 0 ? 0.45 : -0.45).normalize();
        lod.position.copy(pDir).multiplyScalar(surfaceRadiusAt(seed.lat, seed.lng, 0.02));
        scene.add(lod);
        return {
          kind: seed.kind,
          alliance: seed.alliance,
          anchorDir: pDir.clone(),
          posDir: pDir,
          headDir: head,
          phase: idx * 1.15,
          handle,
          lod,
          suppressedTimer: 0,
          hp: 2,
        };
      });

      heliPatrols = GLOBAL_HELI_PATROLS.map((seed, idx) => {
        const handle = createHelicopter(seed.factionId, 1);
        handle.group.scale.setScalar(0.78);
        const lod = createThreeTierLod(handle.group, 0.24, FACTIONS[seed.factionId].accentHex, 46, 86, 145);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        const eastRef = new THREE.Vector3().crossVectors(_up, pDir).normalize();
        scene.add(lod);
        return {
          factionId: seed.factionId,
          anchorDir: pDir.clone(),
          posDir: pDir,
          headDir: eastRef,
          phase: idx * 1.05,
          handle,
          lod,
          suppressedTimer: 0,
          hp: 2,
        };
      });
      syncLodList();
    };

    const swapLeadJet = (fId: FactionId, tier: AircraftTier, eId: EraId = propsRef.current.eraId) => {
      disposeObject3D(leadJet.group, true);
      leadJet = buildLeadCraft(fId, tier, eId);
      leadJet.group.scale.setScalar(leadScaleForCraft(propsRef.current.craftType));
      scene.add(leadJet.group);
    };

    // Live Multiplayer Peer Jets + Friendly AI Escort Fighter & Aerial Refueling Tanker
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
      role: 'escort' | 'tanker';
      handle: FighterJetHandle;
      factionId: FactionId;
      posDir: THREE.Vector3;
      headDir: THREE.Vector3;
    }[] = [];

    const refuelLinePositions = new Float32Array(6);
    const refuelLineGeo = new THREE.BufferGeometry();
    refuelLineGeo.setAttribute('position', new THREE.BufferAttribute(refuelLinePositions, 3));
    const refuelLineMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
    });
    const refuelLine = new THREE.Line(refuelLineGeo, refuelLineMat);
    refuelLine.frustumCulled = false;
    refuelLine.visible = false;
    scene.add(refuelLine);

    const syncAiEscortMeshes = (fId: FactionId, eId: EraId = propsRef.current.eraId) => {
      while (aiEscortJets.length > 0) {
        disposeObject3D(aiEscortJets.pop()!.handle.group, true);
      }
      if (!rostersHydrated) return;
      const wingHandle = createFighterJet(fId, 1, null, undefined, eId);
      wingHandle.group.scale.setScalar(0.68);
      wingHandle.group.visible = false;
      scene.add(wingHandle.group);
      aiEscortJets.push({
        role: 'escort',
        handle: wingHandle,
        factionId: fId,
        posDir: new THREE.Vector3(0, 1, 0),
        headDir: new THREE.Vector3(1, 0, 0),
      });

      const tankerHandle = createTankerAircraft(fId);
      tankerHandle.group.scale.setScalar(0.78);
      tankerHandle.group.visible = false;
      scene.add(tankerHandle.group);
      aiEscortJets.push({
        role: 'tanker',
        handle: tankerHandle,
        factionId: fId,
        posDir: new THREE.Vector3(0, 1, 0),
        headDir: new THREE.Vector3(1, 0, 0),
      });
    };

    const rebuildWorldLandmarks = () => {
      for (const o of oilFieldSites) disposeObject3D(o.lod, true);
      for (const nb of navalBaseSites) disposeObject3D(nb.lod, true);
      for (const lm of capitalLandmarkLods) disposeObject3D(lm, true);

      oilFieldSites = GLOBAL_OIL_FIELDS.map((seed, idx) => {
        const handle = createOilFieldComplex(seed.offshore);
        handle.group.scale.setScalar(2.55);
        const lod = createThreeTierLod(handle.group, 0.36, 0xf59e0b, 50, 94, 155);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        const rad = seed.offshore ? GLOBE_RADIUS + 0.04 : surfaceRadiusAt(seed.lat, seed.lng, 0.02);
        lod.position.copy(pDir).multiplyScalar(rad);
        lod.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(lod);
        return {
          name: seed.name,
          offshore: seed.offshore,
          posDir: pDir,
          handle,
          lod,
          cooldown: 0,
          phase: idx * 0.9,
        };
      });

      navalBaseSites = GLOBAL_NAVAL_BASES.map((seed) => {
        const allySide: 'friendly' | 'hostile' = seed.alliance === 'hostile' ? 'hostile' : 'friendly';
        const handle = createNavalBaseComplex(allySide);
        handle.group.scale.setScalar(2.45);
        const lod = createThreeTierLod(handle.group, 0.36, allySide === 'hostile' ? 0xf43f5e : 0x38bdf8, 50, 94, 155);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        lod.position.copy(pDir).multiplyScalar(surfaceRadiusAt(seed.lat, seed.lng, 0.025));
        lod.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(lod);
        return {
          name: seed.name,
          alliance: seed.alliance,
          posDir: pDir,
          handle,
          lod,
          cooldown: 0,
        };
      });

      capitalLandmarkLods = GLOBAL_CAPITAL_LANDMARKS.map((seed) => {
        const lmGroup = createCapitalLandmark(seed.style);
        lmGroup.scale.setScalar(2.65);
        const lod = createThreeTierLod(lmGroup, 0.34, 0xfbbf24, 52, 96, 160);
        const pDir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        lod.position.copy(pDir).multiplyScalar(surfaceRadiusAt(seed.lat, seed.lng, 0.02));
        lod.quaternion.setFromUnitVectors(_up, pDir);
        scene.add(lod);
        return lod;
      });
      syncLodList();
    };

    const hydrateInactiveRosters = () => {
      if (rostersHydrated || disposed) return;
      rostersHydrated = true;
      const { factionId: fId, missionId: mId, eraId: eId, allyFactions: allies } = propsRef.current;
      syncAiEscortMeshes(fId, eId);
      rebuildSamSites(fId, mId, eId, allies);
      rebuildBaseRepairSites(fId, allies);
      rebuildNavalPatrols(mId, eId);
      rebuildGroundAndHeliPatrols(fId);
      rebuildWorldLandmarks();
    };
    const cancelRosterIdle = scheduleIdleTask(hydrateInactiveRosters, 80);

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
    const clock = new THREE.Clock();
    const posDir = new THREE.Vector3();
    const headingDir = new THREE.Vector3();
    const oilPosDir = new THREE.Vector3();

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
    let missilesInterceptedCount = 0;
    let cannonCooldown = 0;
    let cannonBarrelToggle = 0;
    let friendlyWarnCooldown = 0;
    let score = 0;
    let distanceKm = 0;
    let beaconsCollected = 0;
    let starlinksDestroyed = 0;
    let lockedStarlinkIdx = -1;
    let asatCooldown = 0;
    let integrity = MAX_INTEGRITY;
    let invulnTimer = 0;
    let bankAngle = 0;
    let rollOverTimer = 0;
    let rollOverDir = 1;
    let hintBeamMode: 'refuel' | 'target' = 'target';
    let escortActiveTimer = 0;
    let escortRefuelingActive = false;
    let escortBaseName: string | null = null;
    let refuelToastCooldown = 0;
    let combo = 0;
    let lastCaptureTime = 0;
    let samLockCity: string | null = null;
    let aaaLockCity: string | null = null;
    let groundTargetCity: string | null = null;
    let navalTargetName: string | null = null;
    let salvageCount = 0;
    let navalDestroyedCount = 0;
    let overclockSec = 0;
    let downgradeCount = 0;
    let carryingRescue = false;
    let rescuesCompleted = 0;
    let nearestBaseName: string | null = null;
    let nearestBaseDistKm = 0;
    let missionCompletedTriggered = false;
    let starlinkDropCooldown = 1.8;
    let orbitalStrikeCooldown = 0;
    let closestSatRef: StarlinkOrbitState = starlinkSats[0];
    let shakeTrauma = 0;
    let hitStopTimer = 0;
    let camDistOffset = 0;
    let camElevOffset = 0;
    const mouseSteer = { x: 0, y: 0, active: false };
    let mouseCannonHeld = false;
    let gamepadPrevButtons = 0;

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
    let currentWeather: WeatherSnapshot = sampleLocationWeather(
      startPt.lat,
      startPt.lng,
      10,
      0,
      currentGeoCtx.isOcean,
      earthTextures.sampleTerrainRelief(startPt.lat, startPt.lng)
    );
    let smoothedTurbulence = currentWeather.turbulence;
    let smoothedCloudCover = currentWeather.cloudCover;
    let lightningFlashTimer = 0;
    let nextLightningCooldown = 3.2;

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
      if (altKm >= 45) return 'NEAR-SPACE';
      if (altKm >= 19) return 'STRATOSPHERE';
      return 'LOW ALT';
    };

    const rebuildSupplyAndRescueZones = (headLat: number, headLng: number) => {
      while (supplyPickups.length > 0) {
        disposeObject3D(supplyPickups.pop()!.mesh, true);
      }
      const kinds: Array<'fuel' | 'ammo' | 'bonus'> = ['fuel', 'ammo', 'bonus', 'fuel'];
      for (let i = 0; i < kinds.length; i++) {
        const pt = pickSupplyPickupLocation(headLat, headLng, i + 1);
        const dir = latLngToVec3(pt.lat, pt.lng, 1).normalize();
        const mesh = createSupplyPickupMesh(kinds[i]);
        mesh.scale.setScalar(1.15);
        placeObjectOnGlobe(mesh, dir, surfaceRadiusAt(pt.lat, pt.lng, 0.08));
        scene.add(mesh);
        supplyPickups.push({ kind: kinds[i], posDir: dir, mesh });
      }

      while (rescueZones.length > 0) {
        disposeObject3D(rescueZones.pop()!.mesh, true);
      }
      for (let r = 0; r < 2; r++) {
        const seed = GLOBAL_RESCUE_ZONES[r % GLOBAL_RESCUE_ZONES.length];
        const dir = latLngToVec3(seed.lat, seed.lng, 1).normalize();
        const mesh = createSupplyPickupMesh('rescue');
        mesh.scale.setScalar(1.25);
        placeObjectOnGlobe(mesh, dir, GLOBE_RADIUS + 0.09);
        scene.add(mesh);
        rescueZones.push({
          id: seed.id,
          name: seed.name,
          posDir: dir,
          mesh,
          zoneIndex: r % GLOBAL_RESCUE_ZONES.length,
        });
      }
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
        (0.18 + ((altKm - 8) / 70) * 0.22 + (pitchRad < -0.05 ? 0.06 : 0)) *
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

      // Twin engine exhaust contrails (replaces legacy snake segment trail)
      leadJet.leftPlume.getWorldPosition(_v1);
      leadJet.rightPlume.getWorldPosition(_v2);
      if (vaporSampleCount === 0) {
        for (let i = 0; i < CONTRAIL_COUNT; i++) {
          leftContrailArr[i * 3] = _v1.x;
          leftContrailArr[i * 3 + 1] = _v1.y;
          leftContrailArr[i * 3 + 2] = _v1.z;
          rightContrailArr[i * 3] = _v2.x;
          rightContrailArr[i * 3 + 1] = _v2.y;
          rightContrailArr[i * 3 + 2] = _v2.z;
        }
        vaporSampleCount = 1;
      } else {
        leftContrailArr.copyWithin(3, 0, (CONTRAIL_COUNT - 1) * 3);
        leftContrailArr[0] = _v1.x;
        leftContrailArr[1] = _v1.y;
        leftContrailArr[2] = _v1.z;

        rightContrailArr.copyWithin(3, 0, (CONTRAIL_COUNT - 1) * 3);
        rightContrailArr[0] = _v2.x;
        rightContrailArr[1] = _v2.y;
        rightContrailArr[2] = _v2.z;
      }
      leftContrailGeo.attributes.position.needsUpdate = true;
      rightContrailGeo.attributes.position.needsUpdate = true;
    };

    const getActiveAircraftTitle = (): string => {
      if (propsRef.current.craftType === 'drone') {
        return FACTIONS[propsRef.current.factionId].droneName;
      }
      if (propsRef.current.craftType === 'helicopter') {
        return FACTIONS[propsRef.current.factionId].helicopterName;
      }
      if (propsRef.current.craftType === 'airliner') {
        return propsRef.current.airlinerBrand === 'airbus'
          ? 'Airbus A350-900 XWB'
          : jetLevel >= 2
          ? 'Boeing 747-8 Intercontinental'
          : 'Boeing 787-9 Dreamliner';
      }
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

      const isHeli = propsRef.current.craftType === 'helicopter';
      const isAirliner = propsRef.current.craftType === 'airliner';
      vaporMat.opacity = isHeli
        ? 0.14
        : isGliding
        ? 0.14
        : Math.min(
            0.78,
            (isAirliner ? 0.22 : 0.26) +
              (isBoost ? 0.28 : 0) +
              Math.abs(bankAngle) * 0.42 +
              Math.abs(pitchAngle) * 0.45
          );
      contrailMat.opacity = isHeli ? 0.12 : isGliding ? 0.1 : isBoost ? 0.52 : 0.34;

      // Update belly bay flash indicator or visible pylon missile pods
      if (leadJet.bayDoor) {
        leadJet.bayDoor.scale.x = bayFlashTimer > 0 ? 1.75 : 1.0;
      }
      if (leadJet.pylonPods.length > 0) {
        leadJet.pylonPods.forEach((pod, idx) => {
          pod.visible = groundAttackCooldown <= 0 || idx >= pylonPodsFired;
        });
      }

      // Solo player aircraft — no trailing stealth bomber formation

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

      const radarAaa = aaaSites
        .map((aaa) => {
          const p = projectToRadar(aaa.posDir, radarRangeRad);
          return p.inRange
            ? { x: p.x, y: p.y, suppressed: aaa.suppressedTimer > 0 }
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

      const radarRescues = rescueZones
        .map((rz) => {
          const p = projectToRadar(rz.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarPickups = supplyPickups
        .map((sp) => {
          const p = projectToRadar(sp.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      const radarAirTraffic = airlinerPool.slots
        .map((tr) => {
          const p = projectToRadar(tr.posDir, radarRangeRad);
          return p.inRange ? { x: p.x, y: p.y, rare: tr.seed.isRare } : null;
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      // Project visible live Commercial / Air Force One / Private Jet labels onto viewport
      const airTrafficLabels: AirTrafficLabel[] = [];
      for (const tr of airlinerPool.slots) {
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(tr.posDir), -1, 1));
        if (ang > 0.72) continue;
        _v1.copy(tr.posDir).multiplyScalar(altToWorldRadius(tr.seed.altitudeKm) + 0.35);
        _projVec.copy(_v1).project(camera);
        if (_projVec.z < 1) {
          const xPct = (_projVec.x * 0.5 + 0.5) * 100;
          const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
          if (xPct > 6 && xPct < 94 && yPct > 8 && yPct < 86) {
            airTrafficLabels.push({
              id: tr.seed.id,
              callsign: tr.seed.callsign,
              isRare: tr.seed.isRare,
              xPct,
              yPct,
            });
          }
        }
      }

      let rescueTargetName: string | null = null;
      let bestResAng = Infinity;
      for (const rz of rescueZones) {
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(rz.posDir), -1, 1));
        if (ang < bestResAng) {
          bestResAng = ang;
          rescueTargetName = rz.name;
        }
      }

      const snapSunDot = posDir.dot(sunDirUniform.value);
      const timeOfDayBand: TelemetrySnapshot['timeOfDayBand'] =
        snapSunDot > 0.18 ? 'DAYLIGHT' : snapSunDot > -0.18 ? 'DAWN / DUSK' : 'NIGHT';

      return {
        lat,
        lng,
        headingDeg: computedHeadingDeg,
        territory: currentGeoCtx.territory,
        isOcean: currentGeoCtx.isOcean,
        nearestCity: currentGeoCtx.nearestCity.name,
        distanceToCityKm: currentGeoCtx.distanceToCityKm,
        score,
        distanceKm: Math.round(distanceKm),
        beaconsCollected,
        missionGoalCount: getGoalCount(),
        jetLevel,
        eraId: propsRef.current.eraId,
        airlinerBrand: propsRef.current.airlinerBrand,
        activeAircraftName: getActiveAircraftTitle(),
        bombersInLine: 0,
        altitudeKm: Math.round(altitudeKm),
        altitudeBand: getAltitudeBand(altitudeKm),
        pitchDeg: Math.round(THREE.MathUtils.radToDeg(pitchAngle)),
        speedKmh: currentSpeedKmh,
        fuelPct: Math.max(0, Math.round(fuelPct)),
        isLowFuel: fuelPct > 0 && fuelPct <= 22,
        isGliding,
        ordnanceType: getAircraftOrdnanceMode(propsRef.current.factionId, jetLevel, propsRef.current.craftType),
        groundTargetCity,
        navalTargetName,
        paintedTargetName: paintedTarget && paintedTarget.timer > 0 ? paintedTarget.name : null,
        nearestBaseName,
        nearestBaseDistKm: Math.round(nearestBaseDistKm),
        salvageCount,
        navalDestroyed: navalDestroyedCount,
        overclockSec: Math.ceil(overclockSec),
        downgradeCount,
        carryingRescue,
        rescuesCompleted,
        rescueTargetName,
        airTrafficLabels,
        waypoint: activeWaypoint ? { lat: activeWaypoint.lat, lng: activeWaypoint.lng } : null,
        groundStrikeRangeKm: Math.round(strikeRangeRad * 6371),
        groundAttackCooldownSec: Math.ceil(groundAttackCooldown),
        escortBonusSec: escortActiveTimer > 0 ? 6 : 0,
        samsSuppressed: samsSuppressedCount,
        missilesIntercepted: missilesInterceptedCount,
        canShootStarlink: faction.canShootStarlink && isOrbitalEnabled(),
        starlinkLocked: lockedStarlinkIdx >= 0,
        asatBracket,
        starlinksDestroyed,
        asatCooldownSec: Math.ceil(asatCooldown),
        integrity,
        maxIntegrity: MAX_INTEGRITY,
        samLockCity,
        aaaLockCity,
        radarClear: altitudeKm >= 45,
        hoverActive: Boolean(hoverRef?.current),
        rollActive: rollOverTimer > 0,
        hintBeamMode,
        escortActive: escortActiveTimer > 0 || fuelPct < 45 || isGliding,
        escortRefueling: escortRefuelingActive,
        escortBaseName,
        mouseSteerActive: mouseSteer.active && propsRef.current.mouseSteerEnabled,
        samSystemName: faction.samSystemName,
        activeMissiles: activeMissiles.length,
        strikeCooldownSec: Math.ceil(orbitalStrikeCooldown),
        endReason,
        target: currentTarget,
        targetDistanceKm: Math.round(targetDist),
        targetBearingDeg: Math.round(brng),
        countriesVisited: Array.from(visitedCountriesSet),
        timeOfDayBand,
        weather: currentWeather,
        radar: {
          target: { x: targetProj.x, y: targetProj.y },
          sams: radarSams,
          aaa: radarAaa,
          missiles: radarMissiles,
          starlinks: isOrbitalEnabled() ? radarStarlinks : [],
          debris: radarDebris,
          squadmates: radarSquadmates,
          naval: radarNaval,
          rescues: radarRescues,
          pickups: radarPickups,
          airTraffic: radarAirTraffic,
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
      _v1.copy(toSurfacePos).sub(fromSat).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis.set(0, 0, 1), _v1);
      dropMissiles.push({
        startPos: fromSat.clone(),
        targetPos: toSurfacePos.clone(),
        worldPos: fromSat.clone(),
        quat,
        progress: 0,
        duration: isStrike ? 0.65 : 1.05,
        isStrike,
        strikeCity,
        strikeNavalId,
      });
    };

    const findProtectedFriendlyInCone = (rangeRad: number): string | null => {
      const checkUnit = (unitDir: THREE.Vector3, label: string): string | null => {
        const dot = THREE.MathUtils.clamp(posDir.dot(unitDir), -1, 1);
        const ang = Math.acos(dot);
        if (ang > rangeRad) return null;
        _v1.copy(unitDir).addScaledVector(posDir, -dot);
        if (_v1.lengthSq() < 1e-8) return label;
        _v1.normalize();
        if (_v1.dot(headingDir) > 0.35 || ang < 0.08) return label;
        return null;
      };
      for (const tr of airlinerPool.slots) {
        const hit = checkUnit(tr.posDir, tr.seed.callsign);
        if (hit) return hit;
      }
      for (const ai of aiEscortJets) {
        if (!ai.handle.group.visible) continue;
        const hit = checkUnit(ai.posDir, 'Allied Wingman');
        if (hit) return hit;
      }
      for (const peer of peerJets.values()) {
        if (!peer.handle.group.visible) continue;
        const hit = checkUnit(peer.curPosDir, 'Squadron Ally');
        if (hit) return hit;
      }
      for (const b of baseRepairSites) {
        const hit = checkUnit(b.posDir, `${b.city.name} Allied Hub`);
        if (hit) return hit;
      }
      return null;
    };

    const triggerOrbitalStrike = () => {
      if (propsRef.current.status !== 'playing' || orbitalStrikeCooldown > 0) return;
      if (propsRef.current.craftType === 'airliner') {
        triggerGroundAttack();
        return;
      }
      hydrateInactiveRosters();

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

      if (!targetSam && !targetNaval) {
        const friendlyInCone = findProtectedFriendlyInCone(0.24);
        if (friendlyInCone) {
          score = Math.max(0, score - 150);
          soundEngine.playFriendlyFireWarning();
          propsRef.current.onFriendlyFireWarning?.(friendlyInCone, 150);
          emitTelemetry(false);
          return;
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
      hydrateInactiveRosters();
      const mode = getAircraftOrdnanceMode(propsRef.current.factionId, jetLevel, propsRef.current.craftType);

      // Commercial Airliner Mode deploys defensive IR Countermeasure Flares to spoof active SAM missiles
      if (mode === 'flare') {
        const jetRadius = altToWorldRadius(altitudeKm);
        const flankRight = _v2.crossVectors(headingDir, posDir).normalize();
        for (const side of [-1, 0, 1]) {
          _v3
            .copy(headingDir)
            .multiplyScalar(-0.08)
            .addScaledVector(flankRight, side * 0.06);
          ordnancePool.spawnFlare(posDir, _v3, jetRadius);
        }
        // Spoof nearby incoming SAM missiles within 0.22 rad
        for (let i = activeMissiles.length - 1; i >= 0; i--) {
          const m = activeMissiles[i];
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(m.posDir), -1, 1));
          if (ang < 0.22) {
            _v1.copy(m.posDir).multiplyScalar(jetRadius + 0.1);
            spawnExplosion(_v1, 0xfbbf24, 0.85);
            activeMissiles.splice(i, 1);
          }
        }
        groundAttackCooldown = 2.4;
        soundEngine.playFactionOrdnance(propsRef.current.factionId, 'flare', 'airliner');
        emitTelemetry(false);
        return;
      }

      const maxRangeRad = getStrikeRangeRad(altitudeKm, pitchAngle);

      let targetSam: SamSiteState | null = null;
      let targetAaa: AaaSiteState | null = null;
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
      for (const aaa of aaaSites) {
        if (aaa.suppressedTimer > 0) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(aaa.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetAaa = aaa;
          targetSam = null;
        }
      }
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0 || nav.submerged) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nav.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          targetNaval = nav;
          targetSam = null;
          targetAaa = null;
        }
      }

      // Friendly-fire protection: friendly traffic & hubs cannot be harmed; firing on them deducts points and warns
      if (!targetSam && !targetAaa && !targetNaval) {
        const friendlyInCone = findProtectedFriendlyInCone(0.24);
        if (friendlyInCone) {
          score = Math.max(0, score - 150);
          soundEngine.playFriendlyFireWarning();
          propsRef.current.onFriendlyFireWarning?.(friendlyInCone, 150);
          emitTelemetry(false);
          return;
        }
      }

      const targetSurface = targetSam
        ? targetSam.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06)
        : targetAaa
        ? targetAaa.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06)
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

      _v1.copy(targetSurface).sub(spawnPos).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis.set(0, 0, 1), _v1);

      const altBonus = altitudeKm >= 19 ? 4 : 0;
      const diveBonus = pitchAngle < -0.05 ? 3 : 0;
      const overclockMult = overclockSec > 0 ? 1.5 : 1.0;

      activeGroundOrdnance.push({
        mode,
        startPos: spawnPos.clone(),
        forwardDir: headingDir.clone(),
        targetPos: targetSurface,
        worldPos: spawnPos,
        quat,
        targetCity: targetSam?.city.name ?? (targetAaa ? `AAA:${targetAaa.city.name}` : undefined),
        targetNavalId: targetNaval?.id,
        suppressionSec: (12 + altBonus + diveBonus) * overclockMult,
        progress: 0,
        duration: mode === 'bomb' ? 0.85 : 0.62,
      });

      const baseGroundCd = propsRef.current.squadRole === 'strike' ? 1.6 : 2.8;
      groundAttackCooldown = overclockSec > 0 ? baseGroundCd * 0.55 : baseGroundCd;
      soundEngine.playFactionOrdnance(propsRef.current.factionId, mode, propsRef.current.craftType);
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
      _v1.copy(predictedPos).sub(startPos).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis.set(0, 0, 1), _v1);

      activeAsatMissiles.push({
        startPos: startPos.clone(),
        predictedTargetPos: predictedPos,
        worldPos: startPos,
        quat,
        satIndex: lockedStarlinkIdx,
        progress: 0,
        duration: flightDuration,
      });

      asatCooldown = propsRef.current.squadRole === 'asat' ? 1.85 : 2.6;
      soundEngine.playAsatFire(propsRef.current.factionId);
      emitTelemetry(false);
    };

    const triggerRoll = () => {
      if (propsRef.current.status !== 'playing' || rollOverTimer > 0) return;
      rollOverTimer = 0.72;
      rollOverDir = steerInputRef.current < -0.1 ? -1 : 1;
      invulnTimer = Math.max(invulnTimer, 0.95);
      // Break active SAM locks cleanly on barrel roll evasion!
      for (let i = activeMissiles.length - 1; i >= 0; i--) {
        const m = activeMissiles[i];
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(m.posDir), -1, 1));
        if (ang < 0.22) {
          spawnExplosion(m.worldPos, 0xfbbf24, 0.85);
          activeMissiles.splice(i, 1);
          missilesInterceptedCount += 1;
        }
      }
      soundEngine.playFactionOrdnance(propsRef.current.factionId, 'flare', propsRef.current.craftType);
      emitTelemetry(false);
    };

    const triggerBombDrop = () => {
      if (propsRef.current.status !== 'playing') return;
      hydrateInactiveRosters();
      const jetRadius = altToWorldRadius(altitudeKm);
      const flankRight = _v2.crossVectors(headingDir, posDir).normalize();

      // Drop 2 JDAM / Gravity Bombs ahead-below aircraft or onto closest hostile threat below
      let aimTarget: THREE.Vector3 | null = null;
      let hitSamCity: string | undefined;
      let hitNavalId: string | undefined;
      const strikeRangeRad = Math.max(0.22, getStrikeRangeRad(altitudeKm, pitchAngle));

      let bestAng = strikeRangeRad;
      for (const sam of samSites) {
        if (sam.suppressedTimer > 0) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sam.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          aimTarget = sam.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06);
          hitSamCity = sam.city.name;
          hitNavalId = undefined;
        }
      }
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0 || nav.submerged) continue;
        const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nav.posDir), -1, 1));
        if (ang < bestAng) {
          bestAng = ang;
          aimTarget = nav.posDir.clone().multiplyScalar(GLOBE_RADIUS + 0.06);
          hitNavalId = nav.id;
          hitSamCity = undefined;
        }
      }

      const defaultDropDir = posDir
        .clone()
        .multiplyScalar(Math.cos(0.11))
        .addScaledVector(headingDir, Math.sin(0.11))
        .normalize();

      const dropCenter = aimTarget ?? defaultDropDir.multiplyScalar(GLOBE_RADIUS + 0.06);
      bayFlashTimer = 0.55;

      for (const lateralSide of [-0.025, 0.025]) {
        const startPos = posDir
          .clone()
          .multiplyScalar(jetRadius - 0.08)
          .addScaledVector(flankRight, lateralSide);
        const endPos = dropCenter.clone().addScaledVector(flankRight, lateralSide * 0.45);
        _v1.copy(endPos).sub(startPos).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis.set(0, 0, 1), _v1);
        activeGroundOrdnance.push({
          mode: 'bomb',
          startPos,
          forwardDir: headingDir.clone(),
          targetPos: endPos,
          worldPos: startPos.clone(),
          quat,
          targetCity: lateralSide < 0 ? hitSamCity : undefined,
          targetNavalId: lateralSide < 0 ? hitNavalId : undefined,
          suppressionSec: 16,
          progress: 0,
          duration: 0.72,
        });
      }

      soundEngine.playFactionOrdnance(propsRef.current.factionId, 'bomb', propsRef.current.craftType);
      emitTelemetry(false);
    };

    const triggerEscortCall = () => {
      if (propsRef.current.status !== 'playing') return;
      hydrateInactiveRosters();
      escortActiveTimer = 26;
      refuelToastCooldown = 0;
      soundEngine.playEscortRadio(propsRef.current.factionId);
      hapticsEngine.escortPing();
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

      const isHeli = propsRef.current.craftType === 'helicopter';
      const isAirliner = propsRef.current.craftType === 'airliner';
      altitudeKm = isHeli ? 4 : isAirliner ? 11 : 10;
      pitchAngle = 0;
      currentSpeedKmh = isHeli ? 310 : isAirliner ? 880 : Math.round(950 * ERAS[eId].speedScale);
      fuelPct = 100;
      isGliding = false;
      lowFuelWarnTimer = 0;
      samLockWarnTimer = 0;
      groundAttackCooldown = 0;
      pylonPodsFired = 0;
      bayFlashTimer = 0;
      samsSuppressedCount = 0;
      missilesInterceptedCount = 0;
      cannonCooldown = 0;
      cannonBarrelToggle = 0;
      friendlyWarnCooldown = 0;
      navalTargetName = null;
      salvageCount = 0;
      navalDestroyedCount = 0;
      overclockSec = 0;
      downgradeCount = 0;
      carryingRescue = false;
      rescuesCompleted = 0;
      paintedTarget = null;
      activeWaypoint = null;
      waypointPin.visible = false;
      vaporSampleCount = 0;

      const targetStartTier: AircraftTier = mId === 'custom' ? cCfg.startTier : 1;
      if (jetLevel !== targetStartTier) {
        jetLevel = targetStartTier;
        swapLeadJet(fId, targetStartTier, eId);
      }
      score = 0;
      distanceKm = 0;
      beaconsCollected = 0;
      starlinksDestroyed = 0;
      lockedStarlinkIdx = -1;
      asatCooldown = 0;
      integrity = MAX_INTEGRITY;
      invulnTimer = 0;
      bankAngle = 0;
      rollOverTimer = 0;
      escortActiveTimer = 0;
      escortRefuelingActive = false;
      escortBaseName = null;
      refuelToastCooldown = 0;
      refuelLine.visible = false;
      mouseSteer.x = 0;
      mouseSteer.y = 0;
      mouseSteer.active = false;
      mouseCannonHeld = false;
      combo = 0;
      samLockCity = null;
      aaaLockCity = null;
      groundTargetCity = null;
      missionCompletedTriggered = false;
      orbitalStrikeCooldown = 0;
      starlinkDropCooldown = 1.8;
      shakeTrauma = 0;
      hitStopTimer = 0;
      camDistOffset = 0;
      camElevOffset = 0;
      visitedCountriesSet.clear();
      waveAge = 99;
      shockwave.visible = false;
      asatTargetLine.visible = false;
      clearMissiles();
      if (propsRef.current.status === 'playing') {
        hydrateInactiveRosters();
      }
      rebuildSupplyAndRescueZones(orig.lat, orig.lng);
      const orbitalActive = isOrbitalEnabled();
      for (const sat of starlinkSats) {
        sat.destroyedTimer = 0;
        sat.handle.group.visible = orbitalActive;
      }
      for (const sam of samSites) {
        sam.cooldown = 0.8;
        sam.suppressedTimer = 0;
        sam.hp = 3;
        sam.handle.dangerRing.visible = true;
      }
      for (const aaa of aaaSites) {
        aaa.cooldown = 0.5;
        aaa.suppressedTimer = 0;
        aaa.hp = 2;
        aaa.handle.dangerRing.visible = true;
      }
      for (const base of baseRepairSites) {
        base.cooldown = 0;
      }
      for (const oilF of oilFieldSites) {
        oilF.cooldown = 0;
      }
      for (const nb of navalBaseSites) {
        nb.cooldown = 0;
      }
      for (const nav of navalPatrols) {
        nav.destroyedTimer = 0;
        nav.hp = 5;
        nav.handle.group.visible = true;
      }
      for (const gu of groundUnits) {
        gu.suppressedTimer = 0;
        gu.hp = 2;
        gu.lod.visible = true;
      }
      for (const hp of heliPatrols) {
        hp.suppressedTimer = 0;
        hp.hp = 2;
        hp.lod.visible = true;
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
      currentGeoCtx = lookupGeoContext(orig.lat, orig.lng);
      currentWeather = sampleLocationWeather(
        orig.lat,
        orig.lng,
        10,
        clock.elapsedTime,
        currentGeoCtx.isOcean,
        earthTextures.sampleTerrainRelief(orig.lat, orig.lng)
      );
      smoothedTurbulence = currentWeather.turbulence;
      smoothedCloudCover = currentWeather.cloudCover;
      lightningFlashTimer = 0;
      placeOilTarget(currentTarget);
      syncOriginPin();
      updateVisuals(true);
      emitTelemetry(true);

      camera.position
        .copy(posDir)
        .multiplyScalar(GLOBE_RADIUS + 11.2)
        .addScaledVector(headingDir, -5.2);
      camera.up.copy(posDir);
      _camLook
        .copy(posDir)
        .multiplyScalar(GLOBE_RADIUS + 0.4)
        .addScaledVector(headingDir, 4.2);
      camera.lookAt(_camLook);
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
      applyContrailColors();
      if (rostersHydrated) {
        syncAiEscortMeshes(fId, eId);
        rebuildSamSites(fId, mId, eId, allies);
        rebuildBaseRepairSites(fId, allies);
        rebuildNavalPatrols(mId, eId);
        rebuildGroundAndHeliPatrols(fId);
      }
    };

    const applyCosmetics = () => {
      const fId = propsRef.current.factionId;
      swapLeadJet(fId, jetLevel, propsRef.current.eraId);
      applyContrailColors();
    };

    const swapCraftLive = () => {
      const fId = propsRef.current.factionId;
      pylonPodsFired = 0;
      vaporSampleCount = 0;
      swapLeadJet(fId, jetLevel, propsRef.current.eraId);
      if (propsRef.current.craftType === 'helicopter' && altitudeKm > 18) {
        altitudeKm = 6;
      } else if (propsRef.current.craftType === 'airliner') {
        altitudeKm = THREE.MathUtils.clamp(altitudeKm, 6, 16);
      } else if (
        (propsRef.current.craftType === 'jet' || propsRef.current.craftType === 'drone') &&
        altitudeKm < 8
      ) {
        altitudeKm = 10;
      }
      updateVisuals(true);
      emitTelemetry(false);
    };

    const setMapLayer = (layer: MapLayerMode) => {
      const nextTex = earthTextures.getLayerTexture(layer);
      applyEarthLayerTexture(nextTex);
    };

    simRef.current = {
      reset: resetSimulation,
      syncOriginPin,
      rebuildFactionAssets,
      applyCosmetics,
      swapCraftLive,
      setMapLayer,
      triggerOrbitalStrike,
      triggerGroundAttack,
      triggerAsatFire,
      triggerRoll,
      triggerBombDrop,
      triggerEscortCall,
      clearWaypoint,
    };

    resetSimulation();

    // Multi-Touch 2-Finger Virtual Joystick + Single-Finger Swipe / Short Tap / Double Tap / Long Press + Haptics
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    interface PointerTrack {
      x: number;
      y: number;
      startX: number;
      startY: number;
      downAt: number;
    }
    const activePointers = new Map<number, PointerTrack>();
    let twoFingerAnchor: {
      x: number;
      y: number;
      initDist: number;
      downAt: number;
      moved: boolean;
    } | null = null;
    let longPressTimer: number | null = null;
    let singleTapTimer: number | null = null;
    let lastTapAt = 0;
    let singleLongBoost = false;
    let singleDragged = false;

    const placeWaypointFromClient = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(earthMesh, false);
      if (hits.length > 0) {
        const hitDir = hits[0].point.clone().normalize();
        const coords = vec3ToLatLng(hitDir);
        activeWaypoint = { lat: coords.lat, lng: coords.lng, posDir: hitDir };
        placeObjectOnGlobe(waypointPin, hitDir, GLOBE_RADIUS + 0.14);
        waypointPin.visible = true;
        soundEngine.playGpsLock();
        hapticsEngine.tap();
        propsRef.current.onWaypointSet?.(coords.lat, coords.lng);
        emitTelemetry(false);
      }
    };

    const clearLongPressTimer = () => {
      if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const resetTouchFlightControls = () => {
      clearLongPressTimer();
      steerInputRef.current = 0;
      climbInputRef.current = 0;
      if (singleLongBoost || twoFingerAnchor) {
        boostRef.current = false;
      }
      if (mouseCannonHeld) {
        mouseCannonHeld = false;
        cannonFireRef.current = false;
      }
      singleLongBoost = false;
      singleDragged = false;
      twoFingerAnchor = null;
      propsRef.current.onJoystickVisual?.(null);
    };

    const rightDrag = {
      active: false,
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      moved: false,
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleWheel = (e: WheelEvent) => {
      if (propsRef.current.cameraMode === 'orbit') return;
      e.preventDefault();
      const deltaSign = Math.sign(e.deltaY);
      if (deltaSign === 0) return;

      if (!e.shiftKey && propsRef.current.status === 'playing') {
        const isHeli = propsRef.current.craftType === 'helicopter';
        const isAirliner = propsRef.current.craftType === 'airliner';
        const minAltKm = isHeli ? 1.5 : isAirliner ? 5 : 8;
        const maxAltKm = isHeli ? 18 : isAirliner ? 28 : 78;
        altitudeKm = THREE.MathUtils.clamp(altitudeKm - deltaSign * 2.5, minAltKm, maxAltKm);
      }
      camDistOffset = THREE.MathUtils.clamp(
        camDistOffset + deltaSign * (e.shiftKey ? 1.5 : 0.65),
        -3.5,
        18.0
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (
        e.pointerType === 'mouse' &&
        (e.button === 1 || (e.altKey && e.button === 0)) &&
        propsRef.current.cameraMode === 'follow'
      ) {
        rightDrag.active = true;
        rightDrag.pointerId = e.pointerId;
        rightDrag.lastX = e.clientX;
        rightDrag.lastY = e.clientY;
        rightDrag.moved = false;
        return;
      }

      if (e.pointerType === 'mouse' && propsRef.current.status === 'playing' && propsRef.current.cameraMode === 'follow') {
        if (e.button === 2) {
          if (FACTIONS[propsRef.current.factionId].canShootStarlink && lockedStarlinkIdx >= 0) {
            triggerAsatFire();
          } else {
            triggerGroundAttack();
          }
          hapticsEngine.missileLaunch();
          return;
        }
        if (e.button === 0) {
          mouseCannonHeld = true;
          cannonFireRef.current = true;
          hapticsEngine.cannonBurst();
          return;
        }
      }

      activePointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        downAt: performance.now(),
      });

      if (propsRef.current.status !== 'playing' || propsRef.current.cameraMode === 'orbit') {
        return;
      }

      if (e.pointerType === 'mouse') {
        return;
      }

      if (activePointers.size === 2) {
        // Two fingers down -> initialize dual-finger analog joystick anchor
        clearLongPressTimer();
        if (singleTapTimer !== null) {
          window.clearTimeout(singleTapTimer);
          singleTapTimer = null;
        }
        singleLongBoost = false;
        singleDragged = false;
        const pts = Array.from(activePointers.values());
        const cx = (pts[0].x + pts[1].x) * 0.5;
        const cy = (pts[0].y + pts[1].y) * 0.5;
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        twoFingerAnchor = {
          x: cx,
          y: cy,
          initDist: dist,
          downAt: performance.now(),
          moved: false,
        };
        hapticsEngine.tap();
        propsRef.current.onJoystickVisual?.({
          active: true,
          originX: cx,
          originY: cy,
          dx: 0,
          dy: 0,
          boost: false,
          fingers: 2,
        });
      } else if (activePointers.size === 1) {
        singleLongBoost = false;
        singleDragged = false;
        clearLongPressTimer();
        const downX = e.clientX;
        const downY = e.clientY;
        longPressTimer = window.setTimeout(() => {
          if (activePointers.size === 1 && !singleDragged && propsRef.current.status === 'playing') {
            singleLongBoost = true;
            boostRef.current = true;
            hapticsEngine.boostEngage();
            propsRef.current.onJoystickVisual?.({
              active: true,
              originX: downX,
              originY: downY,
              dx: 0,
              dy: 0,
              boost: true,
              fingers: 1,
            });
          }
        }, 260);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (rightDrag.active && e.pointerId === rightDrag.pointerId) {
        const dx = e.clientX - rightDrag.lastX;
        const dy = e.clientY - rightDrag.lastY;
        rightDrag.lastX = e.clientX;
        rightDrag.lastY = e.clientY;
        if (Math.hypot(dx, dy) > 1.5) {
          rightDrag.moved = true;
        }
        camElevOffset = THREE.MathUtils.clamp(camElevOffset + dy * 0.0055, -0.24, 0.95);
        camDistOffset = THREE.MathUtils.clamp(camDistOffset - dx * 0.025, -3.5, 18.0);
        return;
      }

      if (
        e.pointerType === 'mouse' &&
        propsRef.current.mouseSteerEnabled &&
        propsRef.current.status === 'playing' &&
        propsRef.current.cameraMode === 'follow'
      ) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          const dz = 0.085;
          const mx = Math.abs(nx) < dz ? 0 : (nx - Math.sign(nx) * dz) / (1 - dz);
          const my = Math.abs(ny) < dz ? 0 : (ny - Math.sign(ny) * dz) / (1 - dz);
          mouseSteer.x = THREE.MathUtils.clamp(mx, -1, 1);
          mouseSteer.y = THREE.MathUtils.clamp(-my, -1, 1);
          mouseSteer.active = true;
        }
        return;
      }

      const tracked = activePointers.get(e.pointerId);
      if (!tracked) return;
      tracked.x = e.clientX;
      tracked.y = e.clientY;

      if (propsRef.current.status !== 'playing' || propsRef.current.cameraMode === 'orbit') {
        return;
      }

      if (activePointers.size === 2 && twoFingerAnchor) {
        const pts = Array.from(activePointers.values());
        const cx = (pts[0].x + pts[1].x) * 0.5;
        const cy = (pts[0].y + pts[1].y) * 0.5;
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const dx = cx - twoFingerAnchor.x;
        const dy = cy - twoFingerAnchor.y;
        if (Math.hypot(dx, dy) > 10) {
          twoFingerAnchor.moved = true;
        }
        const deadzone = 8;
        const adjDx = Math.abs(dx) < deadzone ? 0 : dx > 0 ? dx - deadzone : dx + deadzone;
        const adjDy = Math.abs(dy) < deadzone ? 0 : dy > 0 ? dy - deadzone : dy + deadzone;
        steerInputRef.current = THREE.MathUtils.clamp(adjDx / 68, -1, 1);
        climbInputRef.current = THREE.MathUtils.clamp(-adjDy / 68, -1, 1);

        const spreadBoost = dist - twoFingerAnchor.initDist > 34;
        if (spreadBoost && !boostRef.current) {
          hapticsEngine.boostEngage();
        }
        boostRef.current = spreadBoost;

        propsRef.current.onJoystickVisual?.({
          active: true,
          originX: twoFingerAnchor.x,
          originY: twoFingerAnchor.y,
          dx: THREE.MathUtils.clamp(dx, -68, 68),
          dy: THREE.MathUtils.clamp(dy, -68, 68),
          boost: spreadBoost,
          fingers: 2,
        });
      } else if (activePointers.size === 1 && !twoFingerAnchor) {
        const dx = e.clientX - tracked.startX;
        const dy = e.clientY - tracked.startY;
        const moveMag = Math.hypot(dx, dy);
        if (moveMag > 12) {
          singleDragged = true;
          clearLongPressTimer();
          steerInputRef.current = THREE.MathUtils.clamp(dx / 76, -1, 1);
          climbInputRef.current = THREE.MathUtils.clamp(-dy / 76, -1, 1);
          propsRef.current.onJoystickVisual?.({
            active: true,
            originX: tracked.startX,
            originY: tracked.startY,
            dx: THREE.MathUtils.clamp(dx, -72, 72),
            dy: THREE.MathUtils.clamp(dy, -72, 72),
            boost: singleLongBoost,
            fingers: 1,
          });
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (rightDrag.active && e.pointerId === rightDrag.pointerId) {
        if (!rightDrag.moved) {
          camDistOffset = 0;
          camElevOffset = 0;
        }
        rightDrag.active = false;
        rightDrag.pointerId = -1;
        return;
      }

      if (e.pointerType === 'mouse' && e.button === 0 && mouseCannonHeld) {
        mouseCannonHeld = false;
        cannonFireRef.current = false;
        return;
      }

      const tracked = activePointers.get(e.pointerId);
      const wasTwoFinger = Boolean(twoFingerAnchor && activePointers.size >= 2);
      const anchorSnapshot = twoFingerAnchor ? { ...twoFingerAnchor } : null;
      activePointers.delete(e.pointerId);

      if (propsRef.current.status !== 'playing') {
        resetTouchFlightControls();
        return;
      }

      if (propsRef.current.cameraMode === 'orbit') {
        if (tracked) {
          const dx = e.clientX - tracked.startX;
          const dy = e.clientY - tracked.startY;
          if (dx * dx + dy * dy <= 36) {
            placeWaypointFromClient(e.clientX, e.clientY);
          }
        }
        return;
      }

      if (e.pointerType === 'mouse') {
        return;
      }

      if (wasTwoFinger && anchorSnapshot) {
        const elapsedMs = performance.now() - anchorSnapshot.downAt;
        if (!anchorSnapshot.moved && elapsedMs < 240) {
          triggerOrbitalStrike();
          hapticsEngine.fire();
        }
        if (activePointers.size === 0) {
          resetTouchFlightControls();
        } else {
          twoFingerAnchor = null;
          steerInputRef.current = 0;
          climbInputRef.current = 0;
          boostRef.current = false;
          propsRef.current.onJoystickVisual?.(null);
        }
        return;
      }

      clearLongPressTimer();
      const wasDragged = singleDragged;
      const wasLongBoost = singleLongBoost;
      resetTouchFlightControls();

      if (tracked && !wasDragged && !wasLongBoost) {
        const now = performance.now();
        if (now - lastTapAt <= 290) {
          // Double Tap -> Fire Ordnance / Flares / ASAT
          if (singleTapTimer !== null) {
            window.clearTimeout(singleTapTimer);
            singleTapTimer = null;
          }
          lastTapAt = 0;
          if (FACTIONS[propsRef.current.factionId].canShootStarlink && lockedStarlinkIdx >= 0) {
            triggerAsatFire();
          } else {
            triggerGroundAttack();
          }
          hapticsEngine.fire();
        } else {
          // Short Tap -> Place Flight Waypoint after double-tap check window
          lastTapAt = now;
          const tapX = e.clientX;
          const tapY = e.clientY;
          if (singleTapTimer !== null) window.clearTimeout(singleTapTimer);
          singleTapTimer = window.setTimeout(() => {
            singleTapTimer = null;
            if (propsRef.current.status === 'playing') {
              placeWaypointFromClient(tapX, tapY);
            }
          }, 220);
        }
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      if (rightDrag.active && e.pointerId === rightDrag.pointerId) {
        rightDrag.active = false;
        rightDrag.pointerId = -1;
      }
      if (e.pointerType === 'mouse' && mouseCannonHeld) {
        mouseCannonHeld = false;
        cannonFireRef.current = false;
      }
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        resetTouchFlightControls();
      }
    };

    const handleMouseLeave = () => {
      mouseSteer.x = 0;
      mouseSteer.y = 0;
      mouseSteer.active = false;
      if (mouseCannonHeld) {
        mouseCannonHeld = false;
        cannonFireRef.current = false;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerCancel);
    renderer.domElement.addEventListener('mouseleave', handleMouseLeave);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', handleContextMenu);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container || disposed) return;
      viewportWidth = Math.max(container.clientWidth || window.innerWidth || 1280, 1);
      viewportHeight = Math.max(container.clientHeight || window.innerHeight || 720, 1);
      camera.fov = computeResponsiveFov(viewportWidth, viewportHeight);
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getCappedPixelRatio(isSoftwareGl));
      renderer.setSize(viewportWidth, viewportHeight);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    // Main Animation & Geodesic Loop
    let frameId = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getWebGLContext();
      if (!gl) {
        frameId = requestAnimationFrame(cb);
        return;
      }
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

      // Dynamic Time-of-Day Solar Angle ("Chasing the Sunset" keeps flight warmly lit across the globe!)
      const todMode = propsRef.current.timeOfDayMode;
      if (todMode === 'sunset') {
        const refDir = _v1.copy(posDir).normalize();
        const tangentRight = _v2.crossVectors(headingDir, refDir).normalize();
        _v3
          .copy(refDir)
          .multiplyScalar(0.38)
          .addScaledVector(headingDir, 0.86)
          .addScaledVector(tangentRight, 0.34)
          .normalize();
        sunLight.position.lerp(_v3.multiplyScalar(56), curStatus === 'idle' ? 1 : 1 - Math.exp(-4.0 * dt));
      } else if (curStatus === 'idle' && todMode === 'auto') {
        const refDir = _v1.copy(posDir).normalize();
        const tangentRight = _v2.crossVectors(headingDir, refDir).normalize();
        const sunOrbit = elapsed * 0.045;
        _v3
          .copy(refDir)
          .multiplyScalar(0.76)
          .addScaledVector(tangentRight, 0.56 * Math.cos(sunOrbit) + 0.18)
          .addScaledVector(headingDir, 0.32 + 0.18 * Math.sin(sunOrbit))
          .normalize();
        sunLight.position.copy(_v3.multiplyScalar(56));
      } else if (todMode === 'auto') {
        const sunOrbit = elapsed * ((Math.PI * 2) / 180) + 0.72;
        sunLight.position.set(Math.cos(sunOrbit) * 48, 22, Math.sin(sunOrbit) * 48);
      } else {
        const refDir = _v1.copy(posDir).normalize();
        if (todMode === 'day') {
          _v3.copy(refDir).multiplyScalar(0.92).addScaledVector(headingDir, 0.32).normalize();
        } else {
          _v3.copy(refDir).multiplyScalar(-0.88).addScaledVector(headingDir, -0.35).normalize();
        }
        sunLight.position.lerp(_v3.multiplyScalar(54), 1 - Math.exp(-3.5 * dt));
      }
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

      // Starlink Hinting Beacons: point from closest overhead satellites to Refuel Zone (<45% fuel) or Target Beacon
      const needRefuelHint = fuelPct < 45 || isGliding;
      hintBeamMode = needRefuelHint ? 'refuel' : 'target';
      let hintDestDir: THREE.Vector3 = oilPosDir;
      if (needRefuelHint) {
        let bestRefuelAng = Infinity;
        for (const base of baseRepairSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(base.posDir), -1, 1));
          if (ang < bestRefuelAng) {
            bestRefuelAng = ang;
            hintDestDir = base.posDir;
          }
        }
        for (const oilF of oilFieldSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(oilF.posDir), -1, 1));
          if (ang < bestRefuelAng) {
            bestRefuelAng = ang;
            hintDestDir = oilF.posDir;
          }
        }
        for (const nb of navalBaseSites) {
          if (nb.alliance === 'hostile') continue;
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nb.posDir), -1, 1));
          if (ang < bestRefuelAng) {
            bestRefuelAng = ang;
            hintDestDir = nb.posDir;
          }
        }
      }
      const hintSurfacePt = _v4.copy(hintDestDir).multiplyScalar(GLOBE_RADIUS + 0.32);
      const hintBeamColor = needRefuelHint ? 0x10b981 : 0xfbbf24;
      for (let hIdx = 0; hIdx < hintBeams.length; hIdx++) {
        const hb = hintBeams[hIdx];
        const sat = starlinkSats[(hIdx * 5) % starlinkSats.length];
        if (curStatus === 'playing' && orbitalActive && sat && sat.destroyedTimer <= 0) {
          hb.line.visible = true;
          hb.mat.color.setHex(hintBeamColor);
          hb.mat.opacity = 0.3 + 0.28 * Math.sin(elapsed * 5 + hIdx * 1.4);
          const attr = hb.geo.getAttribute('position') as THREE.BufferAttribute;
          attr.setXYZ(0, sat.worldPos.x, sat.worldPos.y, sat.worldPos.z);
          attr.setXYZ(1, hintSurfacePt.x, hintSurfacePt.y, hintSurfacePt.z);
          attr.needsUpdate = true;
        } else {
          hb.line.visible = false;
        }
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

      ordnancePool.beginFrame();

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
                hitSam.suppressedTimer = 12.0;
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
                hitNav.lod.visible = false;
                navalDestroyedCount += 1;
                score += 200;
                fuelPct = Math.min(100, fuelPct + 20);
                isGliding = false;
                spawnSalvagePod(hitNav.posDir);
                propsRef.current.onNavalDestroyed?.(hitNav.name, navalDestroyedCount);
              }
            }
          }
          dropMissiles.splice(i, 1);
          continue;
        }
        _prevArcPos.copy(dm.worldPos);
        _arcLoft.copy(dm.startPos).add(dm.targetPos).normalize();
        const loft = Math.sin(dm.progress * Math.PI) * 0.95;
        dm.worldPos.lerpVectors(dm.startPos, dm.targetPos, dm.progress).addScaledVector(_arcLoft, loft);
        _v1.copy(dm.worldPos).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          dm.quat.setFromUnitVectors(_rollLocalAxis, _v1);
        }
        ordnancePool.pushMissileInstance(dm.worldPos, dm.quat, 'orbital', 1.0);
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

            if (beaconsCollected + starlinksDestroyed >= 5 && jetLevel < 3) {
              jetLevel = 3;
              swapLeadJet(curFaction, 3);
              soundEngine.playLevelUp(curFaction);
              _v4.copy(posDir).multiplyScalar(altToWorldRadius(altitudeKm) + 0.25);
              spawnExplosion(_v4, 0xfbbf24, 1.4);
              propsRef.current.onLevelUp(3, FACTIONS[curFaction].level3Title);
            }
            propsRef.current.onStarlinkDestroyed(starlinksDestroyed);
            emitTelemetry(false);
          }
          activeAsatMissiles.splice(i, 1);
          continue;
        }
        _prevArcPos.copy(am.worldPos);
        _arcLoft.copy(am.startPos).normalize();
        const loft = Math.sin(am.progress * Math.PI) * 0.72;
        _v2.lerpVectors(am.predictedTargetPos, sat.worldPos, am.progress);
        am.worldPos.lerpVectors(am.startPos, _v2, am.progress).addScaledVector(_arcLoft, loft);
        _v1.copy(am.worldPos).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          am.quat.setFromUnitVectors(_rollLocalAxis, _v1);
        }
        ordnancePool.pushMissileInstance(am.worldPos, am.quat, 'asat', 1.15);
        const tAttr = asatTrailGeo.getAttribute('position') as THREE.BufferAttribute;
        tAttr.setXYZ(0, am.startPos.x, am.startPos.y, am.startPos.z);
        tAttr.setXYZ(1, am.worldPos.x, am.worldPos.y, am.worldPos.z);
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

          if (go.mode === 'bomb') {
            // Generous bomb blast radius catches nearby SAMs, AAA, warships & hostile armor
            const impactDir = _v1.copy(go.targetPos).normalize();
            const strikeMult = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
            for (const sam of samSites) {
              if (sam.suppressedTimer > 0) continue;
              const ang = Math.acos(THREE.MathUtils.clamp(impactDir.dot(sam.posDir), -1, 1));
              if (ang < 0.055 || sam.city.name === go.targetCity) {
                sam.suppressedTimer = go.suppressionSec;
                sam.hp = 3;
                sam.handle.dangerRing.visible = false;
                samsSuppressedCount += 1;
                score += Math.round(180 * strikeMult);
                if (samsSuppressedCount % 2 === 1) spawnSalvagePod(sam.posDir);
                propsRef.current.onSamSuppressed(sam.city.name);
              }
            }
            for (const aaa of aaaSites) {
              if (aaa.suppressedTimer > 0) continue;
              const ang = Math.acos(THREE.MathUtils.clamp(impactDir.dot(aaa.posDir), -1, 1));
              if (ang < 0.055 || `AAA:${aaa.city.name}` === go.targetCity) {
                aaa.suppressedTimer = go.suppressionSec;
                aaa.hp = 2;
                aaa.handle.dangerRing.visible = false;
                samsSuppressedCount += 1;
                score += Math.round(150 * strikeMult);
                propsRef.current.onSamSuppressed(`${aaa.city.name} AAA`);
              }
            }
            for (const nav of navalPatrols) {
              if (nav.destroyedTimer > 0 || nav.submerged) continue;
              const ang = Math.acos(THREE.MathUtils.clamp(impactDir.dot(nav.posDir), -1, 1));
              if (ang < 0.06 || nav.id === go.targetNavalId) {
                nav.destroyedTimer = 28;
                nav.hp = 5;
                nav.lod.visible = false;
                navalDestroyedCount += 1;
                score += 220;
                fuelPct = Math.min(100, fuelPct + 20);
                isGliding = false;
                spawnSalvagePod(nav.posDir);
                propsRef.current.onNavalDestroyed?.(nav.name, navalDestroyedCount);
              }
            }
            for (const gu of groundUnits) {
              if (gu.alliance !== 'hostile' || gu.suppressedTimer > 0) continue;
              const ang = Math.acos(THREE.MathUtils.clamp(impactDir.dot(gu.posDir), -1, 1));
              if (ang < 0.055) {
                gu.suppressedTimer = 24;
                gu.hp = 2;
                gu.lod.visible = false;
                score += 110;
              }
            }
          } else if (go.targetCity) {
            if (go.targetCity.startsWith('AAA:')) {
              const aaaCityName = go.targetCity.slice(4);
              const hitAaa = aaaSites.find((a) => a.city.name === aaaCityName);
              if (hitAaa) {
                hitAaa.suppressedTimer = go.suppressionSec;
                hitAaa.hp = 2;
                hitAaa.handle.dangerRing.visible = false;
                samsSuppressedCount += 1;
                const strikeMult = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
                score += Math.round(150 * strikeMult);
                propsRef.current.onSamSuppressed(`${hitAaa.city.name} AAA`);
              }
            } else {
              const hitSam = samSites.find((s) => s.city.name === go.targetCity);
              if (hitSam) {
                hitSam.suppressedTimer = go.suppressionSec;
                hitSam.hp = 3;
                hitSam.handle.dangerRing.visible = false;
                samsSuppressedCount += 1;
                const strikeMult = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
                score += Math.round(180 * strikeMult);
                if (samsSuppressedCount % 2 === 1) {
                  spawnSalvagePod(hitSam.posDir);
                }
                propsRef.current.onSamSuppressed(hitSam.city.name);
              }
            }
          } else if (go.targetNavalId) {
            const hitNav = navalPatrols.find((n) => n.id === go.targetNavalId);
            if (hitNav && hitNav.destroyedTimer <= 0) {
              hitNav.destroyedTimer = 28;
              hitNav.hp = 5;
              hitNav.lod.visible = false;
              navalDestroyedCount += 1;
              score += 220;
              fuelPct = Math.min(100, fuelPct + 20);
              isGliding = false;
              spawnSalvagePod(hitNav.posDir);
              propsRef.current.onNavalDestroyed?.(hitNav.name, navalDestroyedCount);
            }
          }
          activeGroundOrdnance.splice(i, 1);
          continue;
        }

        _prevArcPos.copy(go.worldPos);
        const p = go.progress;
        if (go.mode === 'bomb') {
          const dropEase = p * p;
          const forwardDrift = Math.sin(p * Math.PI) * 0.42;
          go.worldPos
            .lerpVectors(go.startPos, go.targetPos, dropEase)
            .addScaledVector(go.forwardDir, forwardDrift);
        } else {
          _arcLoft.copy(go.startPos).add(go.targetPos).normalize();
          const agmLoft = Math.sin(p * Math.PI) * 0.36;
          go.worldPos.lerpVectors(go.startPos, go.targetPos, p).addScaledVector(_arcLoft, agmLoft);
        }
        _v1.copy(go.worldPos).sub(_prevArcPos);
        if (_v1.lengthSq() > 1e-6) {
          _v1.normalize();
          go.quat.setFromUnitVectors(_rollLocalAxis, _v1);
        }
        ordnancePool.pushMissileInstance(go.worldPos, go.quat, go.mode === 'bomb' ? 'bomb' : 'agm', 1.0);
      }

      // Animate & Expire Kessler Orbital Debris Clusters
      for (let i = kesslerDebris.length - 1; i >= 0; i--) {
        const deb = kesslerDebris[i];
        deb.ttl -= dt;
        if (deb.ttl <= 0) {
          disposeObject3D(deb.mesh, true);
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

      // Animate Pooled 3D Explosion Rings & Spark Bursts
      explosionPool.update(dt);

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
            sam.hp = 3;
            sam.handle.dangerRing.visible = true;
          }
        } else {
          sam.handle.turret.rotation.y += dt * 0.9;
        }
      }

      for (const aaa of aaaSites) {
        if (aaa.suppressedTimer > 0) {
          aaa.suppressedTimer = Math.max(0, aaa.suppressedTimer - dt);
          if (aaa.suppressedTimer <= 0) {
            aaa.hp = 2;
            aaa.handle.dangerRing.visible = true;
          }
        } else {
          aaa.handle.radarDish.rotation.z += dt * 3.2;
          aaa.handle.turret.rotation.y += dt * 1.15;
        }
      }

      // Animate Ocean Naval Patrols (3-tier LOD surface carriers/dreadnoughts & submarines)
      for (const nav of navalPatrols) {
        if (nav.destroyedTimer > 0) {
          nav.destroyedTimer = Math.max(0, nav.destroyedTimer - dt);
          if (nav.destroyedTimer <= 0) {
            nav.hp = 5;
            nav.lod.visible = true;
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
        orientCraftOnGlobe(nav.lod, nav.posDir, nav.headDir, 0, shipRad);
        nav.lod.visible = !nav.submerged;
        nav.handle.radarOrPeriscope.rotation.y += dt * 2.2;
      }

      // Animate Ground Military Vehicles
      for (const gu of groundUnits) {
        if (gu.suppressedTimer > 0) {
          gu.suppressedTimer = Math.max(0, gu.suppressedTimer - dt);
          if (gu.suppressedTimer <= 0) {
            gu.hp = 2;
            gu.lod.visible = true;
          }
          continue;
        }
        if (gu.kind === 'radar') {
          const ll = vec3ToLatLng(gu.posDir);
          orientCraftOnGlobe(gu.lod, gu.posDir, gu.headDir, 0, surfaceRadiusAt(ll.lat, ll.lng, 0.02));
          if (gu.handle.turretOrDish) {
            gu.handle.turretOrDish.rotation.y += dt * 1.9;
          }
        } else {
          const step = 0.0028 * dt;
          _quat.setFromAxisAngle(gu.posDir, Math.sin(elapsed * 0.28 + gu.phase) * 0.45 * dt);
          gu.headDir.applyQuaternion(_quat);
          gu.headDir.addScaledVector(gu.posDir, -gu.headDir.dot(gu.posDir)).normalize();
          _v1.copy(gu.posDir).multiplyScalar(Math.cos(step)).addScaledVector(gu.headDir, Math.sin(step));
          gu.posDir.copy(_v1).normalize();
          if (Math.acos(THREE.MathUtils.clamp(gu.posDir.dot(gu.anchorDir), -1, 1)) > 0.03) {
            _v2.copy(gu.anchorDir).addScaledVector(gu.posDir, -gu.anchorDir.dot(gu.posDir)).normalize();
            gu.headDir.lerp(_v2, 0.15).normalize();
          }
          const ll = vec3ToLatLng(gu.posDir);
          orientCraftOnGlobe(gu.lod, gu.posDir, gu.headDir, 0, surfaceRadiusAt(ll.lat, ll.lng, 0.02));
          if (gu.handle.turretOrDish) {
            gu.handle.turretOrDish.rotation.y = Math.sin(elapsed * 0.6 + gu.phase) * 0.4;
          }
        }
      }

      // Animate AI Country Helicopter Patrols (with spinning main & tail/coaxial rotors)
      for (const hp of heliPatrols) {
        if (hp.suppressedTimer > 0) {
          hp.suppressedTimer = Math.max(0, hp.suppressedTimer - dt);
          if (hp.suppressedTimer <= 0) {
            hp.hp = 2;
            hp.lod.visible = true;
          }
          continue;
        }
        const patrolAng = elapsed * 0.24 + hp.phase;
        const northRef = _v1.set(0, 1, 0).addScaledVector(hp.anchorDir, -hp.anchorDir.y).normalize();
        const eastRef = _v2.crossVectors(northRef, hp.anchorDir).normalize();
        hp.posDir
          .copy(hp.anchorDir)
          .addScaledVector(eastRef, Math.cos(patrolAng) * 0.045)
          .addScaledVector(northRef, Math.sin(patrolAng) * 0.045)
          .normalize();
        hp.headDir
          .copy(eastRef)
          .multiplyScalar(-Math.sin(patrolAng))
          .addScaledVector(northRef, Math.cos(patrolAng))
          .addScaledVector(hp.posDir, -hp.headDir.dot(hp.posDir))
          .normalize();
        const ll = vec3ToLatLng(hp.posDir);
        orientCraftOnGlobe(hp.lod, hp.posDir, hp.headDir, 0.12, surfaceRadiusAt(ll.lat, ll.lng, 0.42), -0.06);
        if (hp.handle.mainRotor) hp.handle.mainRotor.rotateY(dt * 26);
        if (hp.handle.coaxialRotor) hp.handle.coaxialRotor.rotateY(-dt * 26);
        if (hp.handle.tailRotor) hp.handle.tailRotor.rotateY(dt * 38);
      }

      // Update Instanced Global Air Traffic & Pooled Flares + Salvage Pods
      airlinerPool.update(elapsed, camera.position, altToWorldRadius);
      ordnancePool.updateFlares(dt);
      salvagePool.update(dt);

      // Animate Oil Fields (pumpjacks & flare flames) and Naval Bases (radar domes)
      for (const oilF of oilFieldSites) {
        if (oilF.cooldown > 0) oilF.cooldown = Math.max(0, oilF.cooldown - dt);
        oilF.handle.flareFlame.scale.set(
          0.9 + Math.sin(elapsed * 18 + oilF.phase) * 0.16,
          0.85 + Math.cos(elapsed * 23 + oilF.phase) * 0.28,
          0.9 + Math.sin(elapsed * 15 + oilF.phase) * 0.16
        );
        if (oilF.handle.pumpArm) {
          oilF.handle.pumpArm.rotation.x = Math.sin(elapsed * 2.1 + oilF.phase) * 0.22;
        }
      }
      for (const nb of navalBaseSites) {
        if (nb.cooldown > 0) nb.cooldown = Math.max(0, nb.cooldown - dt);
        nb.handle.radarDome.rotation.y += dt * 1.6;
      }

      // Animate Supply Pickups & Rescue Zones
      for (const sp of supplyPickups) {
        if (sp.mesh.children[1]) {
          sp.mesh.children[1].rotation.y += dt * 2.2;
        }
      }
      for (const rz of rescueZones) {
        if (rz.mesh.children[1]) {
          rz.mesh.children[1].rotation.y += dt * 1.8;
        }
      }

      // Animate Waypoint Diamond (salvage pods are updated & expired inside salvagePool.update)
      if (waypointPin.visible) {
        waypointPin.children[2].rotation.y += dt * 2.4;
      }

      // Spin propeller or helicopter rotors
      if (leadJet.propSpinner) {
        leadJet.propSpinner.rotation.z += dt * (boostRef.current ? 48 : 30);
      }
      if (leadJet.mainRotor) {
        leadJet.mainRotor.rotateY(dt * (boostRef.current ? 34 : 24));
      }
      if (leadJet.coaxialRotor) {
        leadJet.coaxialRotor.rotateY(-dt * (boostRef.current ? 34 : 24));
      }
      if (leadJet.tailRotor) {
        leadJet.tailRotor.rotateY(dt * (boostRef.current ? 48 : 36));
      }

      if (waveAge < 0.75) {
        waveAge += dt;
        const p = waveAge / 0.75;
        shockwave.scale.setScalar(1 + p * 4.5);
        waveMat.opacity = (1 - p) * 0.85;
        if (waveAge >= 0.75) shockwave.visible = false;
      }

      // Sample local atmosphere & clear-sky lighting without clouds or storm occlusion
      const curLatLng = vec3ToLatLng(posDir);
      const terrainRelief = earthTextures.sampleTerrainRelief(curLatLng.lat, curLatLng.lng);
      currentWeather = sampleLocationWeather(
        curLatLng.lat,
        curLatLng.lng,
        altitudeKm,
        elapsed,
        currentGeoCtx.isOcean,
        terrainRelief
      );
      smoothedTurbulence = THREE.MathUtils.damp(smoothedTurbulence, currentWeather.turbulence * 0.25, 3.2, dt);
      smoothedCloudCover = 0;

      // Dynamic Atmospheric Scattering + Clear Horizon Lighting adjusted for Altitude & Time of Day
      const altNorm = THREE.MathUtils.clamp((altitudeKm - 2) / 74, 0, 1);
      const localSunDot = THREE.MathUtils.clamp(posDir.dot(sunDirUniform.value), -1, 1);
      const dayFactor = THREE.MathUtils.smoothstep(localSunDot, -0.14, 0.36);
      const twilightFactor =
        THREE.MathUtils.smoothstep(localSunDot, -0.26, 0.02) *
        (1 - THREE.MathUtils.smoothstep(localSunDot, 0.02, 0.30));
      const lowAltScatter = 1 - THREE.MathUtils.smoothstep(altNorm, 0.14, 0.65);

      atmosphereSystem.update(sunDirUniform.value, altNorm, 0.12);

      const fogExp = scene.fog as THREE.FogExp2;
      const spaceFogBase = THREE.MathUtils.lerp(0.0021, 0.0007, altNorm);
      fogExp.density = THREE.MathUtils.damp(fogExp.density, spaceFogBase, 2.5, dt);

      _skyScatterColor
        .copy(_baseFogColor)
        .lerp(_daySkyColor, dayFactor * lowAltScatter * 0.72)
        .lerp(_twilightSkyColor, twilightFactor * lowAltScatter * 0.85);
      _fogColor.copy(_skyScatterColor);
      fogExp.color.lerp(_fogColor, 1 - Math.exp(-3.2 * dt));
      (scene.background as THREE.Color).copy(_skyScatterColor).lerp(_baseFogColor, 0.35 + altNorm * 0.65);

      const starOpacity = THREE.MathUtils.clamp(
        0.92 - dayFactor * lowAltScatter * 0.48,
        0.38,
        0.95
      );
      (starfield.material as THREE.PointsMaterial).opacity = THREE.MathUtils.damp(
        (starfield.material as THREE.PointsMaterial).opacity,
        starOpacity,
        3,
        dt
      );

      sunLight.color.copy(_sunKeyDayColor).lerp(_sunKeyTwilightColor, todMode === 'sunset' ? 0.42 : twilightFactor * 0.72);
      rimLight.color.copy(_rimDayColor).lerp(_rimTwilightColor, todMode === 'sunset' ? 0.45 : twilightFactor * 0.82);

      const sunsetBoost = todMode === 'sunset' ? 0.35 : 0;
      sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, 2.65, 3, dt);
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        0.68 + dayFactor * lowAltScatter * 0.18 + sunsetBoost,
        3,
        dt
      );

      // 3. Active Flight Simulation (paused briefly during hit-stop punch)
      cannonPool.beginFrame();
      if (curStatus === 'playing' && !inHitStop) {
        if (escortActiveTimer > 0) escortActiveTimer = Math.max(0, escortActiveTimer - dt);
        if (refuelToastCooldown > 0) refuelToastCooldown = Math.max(0, refuelToastCooldown - dt);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (orbitalStrikeCooldown > 0) orbitalStrikeCooldown = Math.max(0, orbitalStrikeCooldown - dt);
        if (groundAttackCooldown > 0) {
          groundAttackCooldown = Math.max(0, groundAttackCooldown - dt);
          if (groundAttackCooldown <= 0) pylonPodsFired = 0;
        }
        if (cannonCooldown > 0) cannonCooldown = Math.max(0, cannonCooldown - dt);
        if (friendlyWarnCooldown > 0) friendlyWarnCooldown = Math.max(0, friendlyWarnCooldown - dt);
        if (bayFlashTimer > 0) bayFlashTimer = Math.max(0, bayFlashTimer - dt);
        if (asatCooldown > 0) asatCooldown = Math.max(0, asatCooldown - dt);
        if (overclockSec > 0) overclockSec = Math.max(0, overclockSec - dt);
        if (lowFuelWarnTimer > 0) lowFuelWarnTimer = Math.max(0, lowFuelWarnTimer - dt);
        if (samLockWarnTimer > 0) samLockWarnTimer = Math.max(0, samLockWarnTimer - dt);
        for (const base of baseRepairSites) {
          if (base.cooldown > 0) base.cooldown = Math.max(0, base.cooldown - dt);
        }

        // Poll standard international Gamepad controls (Xbox / PlayStation / Generic HID)
        let padSteer = 0;
        let padClimb = 0;
        let padBoost = false;
        let padFire = false;
        const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
        if (pads) {
          for (let gIdx = 0; gIdx < pads.length; gIdx++) {
            const gp = pads[gIdx];
            if (!gp) continue;
            const ax0 = Math.abs(gp.axes[0] ?? 0) > 0.14 ? (gp.axes[0] ?? 0) : 0;
            const ax1 = Math.abs(gp.axes[1] ?? 0) > 0.14 ? -(gp.axes[1] ?? 0) : 0;
            if (Math.abs(ax0) > Math.abs(padSteer)) padSteer = ax0;
            if (Math.abs(ax1) > Math.abs(padClimb)) padClimb = ax1;
            const bA = Boolean(gp.buttons[0]?.pressed);
            const bB = Boolean(gp.buttons[1]?.pressed);
            const bX = Boolean(gp.buttons[2]?.pressed);
            const bY = Boolean(gp.buttons[3]?.pressed);
            const bLB = Boolean(gp.buttons[4]?.pressed);
            const bRB = Boolean(gp.buttons[5]?.pressed);
            const bLT = (gp.buttons[6]?.value ?? 0) > 0.45;
            const bRT = (gp.buttons[7]?.value ?? 0) > 0.45;
            if (bA || bRT) padFire = true;
            if (bLT) padBoost = true;
            const mask = (bB ? 1 : 0) | (bX ? 2 : 0) | (bY ? 4 : 0) | (bLB ? 8 : 0) | (bRB ? 16 : 0);
            if ((mask & 1) && !(gamepadPrevButtons & 1)) { triggerGroundAttack(); hapticsEngine.missileLaunch(); }
            if ((mask & 2) && !(gamepadPrevButtons & 2)) { triggerBombDrop(); hapticsEngine.bombDrop(); }
            if ((mask & 4) && !(gamepadPrevButtons & 4)) { triggerEscortCall(); }
            if ((mask & 8) && !(gamepadPrevButtons & 8)) { triggerRoll(); hapticsEngine.rollEvade(); }
            if ((mask & 16) && !(gamepadPrevButtons & 16)) { triggerOrbitalStrike(); hapticsEngine.fire(); }
            gamepadPrevButtons = mask;
            break;
          }
        } else {
          gamepadPrevButtons = 0;
        }

        const effectiveSteerInput =
          Math.abs(steerInputRef.current) > 0.04
            ? steerInputRef.current
            : Math.abs(padSteer) > 0.04
            ? padSteer
            : propsRef.current.mouseSteerEnabled && mouseSteer.active && curCamMode === 'follow'
            ? mouseSteer.x
            : 0;
        const effectiveClimbInput =
          Math.abs(climbInputRef.current) > 0.04
            ? climbInputRef.current
            : Math.abs(padClimb) > 0.04
            ? padClimb
            : propsRef.current.mouseSteerEnabled && mouseSteer.active && curCamMode === 'follow'
            ? mouseSteer.y
            : 0;

        // Continuous Fuel Burn & Safe Reserve Glide (Fail-Safe: never hard-crashes from fuel alone)
        const isHovering = Boolean(hoverRef?.current) && propsRef.current.craftType !== 'airliner';
        const wantBoost = (boostRef.current || padBoost) && fuelPct > 0 && !isHovering;
        const climbInput = effectiveClimbInput;
        const reconFuelMult = propsRef.current.squadRole === 'recon' ? 0.85 : 1.0;
        const hoverFuelMult = isHovering ? 0.55 : 1.0;
        const burnRate =
          (0.85 + (wantBoost ? 1.15 : 0) + (climbInput > 0 ? 0.42 : 0)) * reconFuelMult * hoverFuelMult;
        if (propsRef.current.graceActive) {
          fuelPct = Math.max(95, fuelPct);
          isGliding = false;
        } else {
          if (fuelPct > 0) {
            fuelPct = Math.max(0, fuelPct - burnRate * dt);
          }
          isGliding = fuelPct <= 0;
        }

        if (fuelPct > 0 && fuelPct <= 22 && lowFuelWarnTimer <= 0) {
          lowFuelWarnTimer = 2.6;
          soundEngine.playLowFuelWarning();
        }

        // Atmospheric turbulence harmonics (active below 24 km cloud tops)
        const turbRollWave = Math.sin(elapsed * 5.7) * 0.55 + Math.sin(elapsed * 11.3 + 1.1) * 0.45;
        const turbPitchWave = Math.cos(elapsed * 4.3 + 0.6) * 0.6 + Math.sin(elapsed * 9.1) * 0.4;

        // Altitude climb / dive / fail-safe glide floor + nose pitch + terrain cushion
        const isHeli = propsRef.current.craftType === 'helicopter';
        const isAirliner = propsRef.current.craftType === 'airliner';
        let targetPitch = 0;
        const climbRate = isHeli ? 14 : isAirliner ? 16 : propsRef.current.squadRole === 'asat' ? 34 : 28;
        const minAltKm = Math.max(isHeli ? 1.8 : isAirliner ? 5 : 6.5, 2.2 + terrainRelief * 8.0);
        const maxAltKm = isHeli ? 18 : isAirliner ? 28 : 78;
        if (isGliding) {
          // Soft reserve floor: keeps flying safely toward nearest Oil Field or Allied Base!
          if (altitudeKm > minAltKm + 1.5) {
            altitudeKm = Math.max(minAltKm + 1.5, altitudeKm - 2.4 * dt);
            targetPitch = -0.14;
          } else if (climbInput > 0) {
            altitudeKm = THREE.MathUtils.clamp(altitudeKm + climbInput * climbRate * 0.55 * dt, minAltKm, 18);
            targetPitch = 0.14;
          } else {
            altitudeKm = Math.max(minAltKm + 1.5, altitudeKm);
            targetPitch = 0;
          }
        } else if (climbInput !== 0) {
          altitudeKm = THREE.MathUtils.clamp(altitudeKm + climbInput * climbRate * dt, minAltKm, maxAltKm);
          targetPitch = climbInput * (isHeli || isAirliner ? 0.24 : 0.4);
        } else if (isHeli && wantBoost) {
          targetPitch = -0.11;
        }
        altitudeKm = Math.max(altitudeKm, minAltKm);
        targetPitch += turbPitchWave * smoothedTurbulence * 0.14;
        pitchAngle = THREE.MathUtils.damp(pitchAngle, targetPitch, 7, dt);

        // Longer Strategic Circumnavigation scaled by Era, Craft Type, Near-Space/Boost, Hover & Weather
        const altSpeedBonus =
          altitudeKm >= 45 ? 1.25 : altitudeKm >= 19 ? 1.35 : 0.94;
        const altTurnBonus =
          altitudeKm >= 45 ? 0.88 : altitudeKm >= 19 ? 1.02 : 1.24;
        const levelSpeedBonus =
          jetLevel === 0 ? 0.82 : jetLevel === 1 ? 1.0 : jetLevel === 2 ? 1.08 : 1.16;
        const craftSpeedScale = isHeli ? 0.56 : isAirliner ? 0.86 : 1.0;
        const craftTurnScale = isHeli ? 1.42 : isAirliner ? 0.78 : 1.0;
        const eraSpeedScale = ERAS[curEra].speedScale;
        const glideSpeedMult = isGliding ? 0.82 : 1.0;
        const weatherSpeedMult = 1 - smoothedTurbulence * 0.11;
        const weatherTurnMult = 1 - smoothedTurbulence * 0.22;
        const hoverSpeedMult = isHovering ? (isHeli ? 0.08 : 0.16) : 1.0;
        const baseAngularSpeed =
          0.068 *
          speedMult *
          eraSpeedScale *
          craftSpeedScale *
          levelSpeedBonus *
          altSpeedBonus *
          glideSpeedMult *
          weatherSpeedMult *
          hoverSpeedMult *
          (wantBoost ? (isHeli ? 1.55 : isAirliner ? 1.38 : 1.85) : 1.0);
        currentSpeedKmh = isHeli
          ? Math.round((baseAngularSpeed / 0.038) * 310)
          : isAirliner
          ? Math.round((baseAngularSpeed / 0.058) * 890)
          : Math.round((baseAngularSpeed / 0.068) * 950);
        const turnSpeed =
          2.05 *
          (0.85 + speedMult * 0.25) *
          craftTurnScale *
          altTurnBonus *
          weatherTurnMult *
          (isGliding ? 0.9 : 1.0);

        soundEngine.updateFlightAudio(
          true,
          propsRef.current.craftType,
          wantBoost,
          curEra,
          curFaction,
          altitudeKm,
          smoothedTurbulence
        );
        soundEngine.setSoundtrackIntensity(
          0.35 +
            (wantBoost ? 0.25 : 0) +
            (samLockCity || aaaLockCity ? 0.25 : 0) +
            (cannonFireRef.current || padFire ? 0.2 : 0)
        );

        let steer = effectiveSteerInput;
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

        // Stuck-safe polar gimbal cushion: gently steers away from extreme +/-83 deg poles
        if (Math.abs(curLatLng.lat) > 83 && Math.abs(steer) < 0.1) {
          _v1.set(0, curLatLng.lat > 0 ? -1 : 1, 0).addScaledVector(posDir, -(curLatLng.lat > 0 ? -posDir.y : posDir.y)).normalize();
          _v2.crossVectors(headingDir, posDir).normalize();
          steer = THREE.MathUtils.clamp(_v1.dot(_v2) * 0.9, -0.7, 0.7);
        }

        // Freestyle 360 Barrel Roll overlay on bankAngle
        const targetBank = steer * 0.62 + turbRollWave * smoothedTurbulence * 0.42;
        if (rollOverTimer > 0) {
          rollOverTimer = Math.max(0, rollOverTimer - dt);
          const frac = 1 - rollOverTimer / 0.72;
          bankAngle = targetBank + rollOverDir * frac * Math.PI * 2;
        } else {
          bankAngle = THREE.MathUtils.damp(bankAngle, targetBank, 9, dt);
        }

        if (Math.abs(steer) > 0.001) {
          _quat.setFromAxisAngle(posDir, -steer * turnSpeed * dt);
          headingDir.applyQuaternion(_quat);
          headingDir.addScaledVector(posDir, -headingDir.dot(posDir)).normalize();
        }

        // Atmospheric crosswind shear & gust drift inside clouds/storms
        if (smoothedTurbulence > 0.08) {
          const windRad = THREE.MathUtils.degToRad(currentWeather.windBearingDeg);
          const nVec = _v1.set(0, 1, 0).addScaledVector(posDir, -posDir.y);
          if (nVec.lengthSq() < 1e-6) nVec.set(0, 0, 1);
          nVec.normalize();
          const eVec = _v2.crossVectors(nVec, posDir).normalize();
          _v3
            .copy(nVec)
            .multiplyScalar(Math.cos(windRad))
            .addScaledVector(eVec, Math.sin(windRad))
            .normalize();
          const shearDrift =
            (0.012 * (currentWeather.windSpeedKmh / 100) + turbRollWave * 0.006) *
            smoothedTurbulence *
            dt;
          posDir.addScaledVector(_v3, shearDrift).normalize();
          headingDir.addScaledVector(_v3, shearDrift * 0.65).addScaledVector(posDir, -headingDir.dot(posDir)).normalize();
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
        const flightRadius = altToWorldRadius(altitudeKm);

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
          if (ang < 0.072 && altitudeKm <= 34) {
            if (carryingRescue) {
              carryingRescue = false;
              rescuesCompleted += 1;
              score += 400;
              fuelPct = Math.min(100, fuelPct + 40);
              integrity = Math.min(MAX_INTEGRITY, integrity + 1);
              isGliding = false;
              soundEngine.playRescueComplete();
              _v4.copy(base.posDir).multiplyScalar(GLOBE_RADIUS + 0.28);
              spawnExplosion(_v4, 0x34d399, 1.35);
              propsRef.current.onRescueComplete?.(base.city.name, rescuesCompleted);
              emitTelemetry(true);
            }
            if (base.cooldown <= 0 && (fuelPct < 92 || integrity < MAX_INTEGRITY || jetLevel < 2)) {
              base.cooldown = 25;
              fuelPct = Math.min(100, fuelPct + 45);
              integrity = Math.min(MAX_INTEGRITY, integrity + 2);
              isGliding = false;
              if (jetLevel < 2) {
                jetLevel = (jetLevel + 1) as AircraftTier;
                swapLeadJet(curFaction, jetLevel, curEra);
                soundEngine.playLevelUp(curFaction);
              } else {
                soundEngine.playCollect(1, curFaction);
              }
              propsRef.current.onBaseRepaired?.(base.city.name, jetLevel);
              emitTelemetry(true);
            }
          }
        }
        nearestBaseName = closestBaseName;
        nearestBaseDistKm = Number.isFinite(closestBaseAng) ? closestBaseAng * 6371 : 0;

        // Check Mission Supply Pickups (Fuel / Ammo / Bonus Crates)
        const curCoords = vec3ToLatLng(posDir);
        for (let i = 0; i < supplyPickups.length; i++) {
          const sp = supplyPickups[i];
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(sp.posDir), -1, 1));
          if (ang < 0.048 && altitudeKm <= 34) {
            if (sp.kind === 'fuel') {
              fuelPct = Math.min(100, fuelPct + 35);
              isGliding = false;
              score += 100;
            } else if (sp.kind === 'ammo') {
              groundAttackCooldown = 0;
              orbitalStrikeCooldown = 0;
              overclockSec = Math.max(overclockSec, 10);
              score += 120;
            } else {
              score += 250;
              integrity = Math.min(MAX_INTEGRITY, integrity + 1);
            }
            soundEngine.playSupplyPickup(sp.kind);
            _v4.copy(sp.posDir).multiplyScalar(GLOBE_RADIUS + 0.25);
            spawnExplosion(_v4, 0x34d399, 1.05);
            propsRef.current.onSupplyCollected?.(sp.kind);

            const nextPt = pickSupplyPickupLocation(curCoords.lat, curCoords.lng, Math.floor(elapsed) + i + 3);
            sp.posDir.copy(latLngToVec3(nextPt.lat, nextPt.lng, 1).normalize());
            placeObjectOnGlobe(sp.mesh, sp.posDir, surfaceRadiusAt(nextPt.lat, nextPt.lng, 0.08));
            emitTelemetry(false);
          }
        }

        // Check Rescue Distress Beacons (fly low to pick up survivors, return to any friendly base)
        if (!carryingRescue) {
          for (const rz of rescueZones) {
            const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(rz.posDir), -1, 1));
            if (ang < 0.052 && altitudeKm <= 30) {
              carryingRescue = true;
              soundEngine.playRescuePickup();
              _v4.copy(rz.posDir).multiplyScalar(GLOBE_RADIUS + 0.25);
              spawnExplosion(_v4, 0xf97316, 1.15);
              propsRef.current.onRescuePickup?.(rz.name);
              rz.zoneIndex = (rz.zoneIndex + 2) % GLOBAL_RESCUE_ZONES.length;
              const nextSeed = GLOBAL_RESCUE_ZONES[rz.zoneIndex];
              rz.id = nextSeed.id;
              rz.name = nextSeed.name;
              rz.posDir.copy(latLngToVec3(nextSeed.lat, nextSeed.lng, 1).normalize());
              placeObjectOnGlobe(rz.mesh, rz.posDir, GLOBE_RADIUS + 0.09);
              emitTelemetry(true);
              break;
            }
          }
        }

        // Check Salvage Pod Pickups (stolen enemy hardware -> tier recovery + weapon overclock)
        for (let i = 0; i < salvagePool.slots.length; i++) {
          const sp = salvagePool.slots[i];
          if (!sp.active) continue;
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
              soundEngine.playLevelUp(curFaction);
            } else {
              soundEngine.playCollect(2, curFaction);
            }
            _v4.copy(sp.posDir).multiplyScalar(GLOBE_RADIUS + 0.25);
            spawnExplosion(_v4, 0xfbbf24, 1.15);
            salvagePool.release(i);
            propsRef.current.onSalvageCollected?.(salvageCount, jetLevel);
            emitTelemetry(true);
          }
        }

        // Check Proximity Auto-Refuel at Oil Fields & Allied Naval Bases
        for (const oilF of oilFieldSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(oilF.posDir), -1, 1));
          if (ang < 0.056 && altitudeKm <= 36) {
            fuelPct = Math.min(100, fuelPct + 14 * dt);
            isGliding = false;
            if (oilF.cooldown <= 0 && (fuelPct < 90 || integrity < MAX_INTEGRITY)) {
              oilF.cooldown = 18;
              fuelPct = Math.min(100, fuelPct + 35);
              integrity = Math.min(MAX_INTEGRITY, integrity + 1);
              score += 100;
              soundEngine.playSupplyPickup('fuel');
              _v4.copy(oilF.posDir).multiplyScalar(GLOBE_RADIUS + 0.25);
              spawnExplosion(_v4, 0xf59e0b, 1.0);
              propsRef.current.onSupplyCollected?.('fuel');
            }
          }
        }
        for (const nb of navalBaseSites) {
          if (nb.alliance === 'hostile') continue;
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(nb.posDir), -1, 1));
          if (ang < 0.068 && altitudeKm <= 34) {
            fuelPct = Math.min(100, fuelPct + 18 * dt);
            isGliding = false;
            if (nb.cooldown <= 0 && (fuelPct < 92 || integrity < MAX_INTEGRITY)) {
              nb.cooldown = 22;
              fuelPct = Math.min(100, fuelPct + 45);
              integrity = Math.min(MAX_INTEGRITY, integrity + 2);
              soundEngine.playCollect(1, curFaction);
              propsRef.current.onBaseRepaired?.(nb.name, jetLevel);
            }
          }
        }

        // Check Hostile SAM Radar Engagement & Launch Missiles (Disabled during Freestyle Grace, Barrel Roll, & Near-Space >= 45 km)
        const missionCfg = MISSIONS[curMission];
        const threatScale = getEffectiveThreatMult(curMission, curEra);
        const weatherMask = !currentWeather.altitudeClear ? 1 - smoothedCloudCover * 0.14 : 1;
        const heliMask = isHeli && altitudeKm < 4.5 ? 0.52 : 1.0;
        const stealthMask = propsRef.current.craftType === 'drone' ? 0.5 : 1.0;
        const effectiveSamRadar =
          propsRef.current.graceActive || altitudeKm >= 45 || rollOverTimer > 0
            ? 0
            : altitudeKm >= 19
            ? SAM_RADAR_RAD * missionCfg.samRadarMult * threatScale * 0.65 * weatherMask * stealthMask
            : SAM_RADAR_RAD * missionCfg.samRadarMult * threatScale * weatherMask * heliMask * stealthMask;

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
              const mPos = sam.posDir.clone();
              const mHead = posDir
                .clone()
                .addScaledVector(mPos, -posDir.dot(mPos))
                .normalize();
              if (mHead.lengthSq() < 0.01) mHead.copy(headingDir);
              _yAxis.copy(mPos).normalize();
              _zAxis.copy(mHead).normalize();
              _xAxis.crossVectors(_yAxis, _zAxis).normalize();
              _zAxis.crossVectors(_xAxis, _yAxis).normalize();
              _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
              _quat.setFromRotationMatrix(_mat4);
              activeMissiles.push({
                posDir: mPos,
                headingDir: mHead,
                worldPos: mPos.clone().multiplyScalar(GLOBE_RADIUS),
                quat: _quat.clone(),
                age: 0,
                maxLife: 4.3,
                sourceCity: sam.city.name,
              });
              soundEngine.playSamLaunch(curFaction);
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

        // Hostile AAA Flak Batteries (Engages ONLY below 24 km ceiling; rotates turret & fires tracer flak)
        let activeAaaCity: string | null = null;
        const effectiveAaaRange =
          propsRef.current.graceActive || altitudeKm >= 24 ? 0 : 0.085 * threatScale;
        for (const aaa of aaaSites) {
          if (aaa.suppressedTimer > 0) continue;
          aaa.cooldown = Math.max(0, aaa.cooldown - dt);
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(aaa.posDir), -1, 1));
          if (effectiveAaaRange > 0 && ang < effectiveAaaRange) {
            activeAaaCity = aaa.city.name;
            aaa.handle.dangerRing.scale.setScalar(1 + 0.08 * Math.sin(elapsed * 14));
            _v1.copy(posDir).addScaledVector(aaa.posDir, -posDir.dot(aaa.posDir));
            if (_v1.lengthSq() > 1e-8) {
              _v1.normalize();
              // Aim turret horizontally in AAA local frame
              _xAxis.set(1, 0, 0).applyQuaternion(aaa.lod.quaternion);
              _zAxis.set(0, 0, 1).applyQuaternion(aaa.lod.quaternion);
              aaa.handle.turret.rotation.y = Math.atan2(_v1.dot(_xAxis), _v1.dot(_zAxis));
              aaa.handle.barrels.rotation.x = -THREE.MathUtils.clamp(0.45 + (altitudeKm / 24) * 0.72, 0.35, 1.25);

              if (aaa.cooldown <= 0 && cannonRounds.length < 110) {
                aaa.cooldown = 0.44;
                const leadAng = 0.28;
                const aimHeading = _v2
                  .copy(_v1)
                  .addScaledVector(headingDir, leadAng * 0.22)
                  .addScaledVector(aaa.posDir, -_v2.dot(aaa.posDir))
                  .normalize();
                const startRad = GLOBE_RADIUS + 0.24;
                const timeToIntercept = Math.max(0.25, ang / 0.34);
                cannonRounds.push({
                  posDir: aaa.posDir.clone(),
                  headingDir: aimHeading,
                  radius: startRad,
                  radialVel: (flightRadius - startRad) / timeToIntercept,
                  angSpeed: 0.34,
                  age: 0,
                  maxLife: Math.min(0.85, timeToIntercept + 0.14),
                  isEnemyFlak: true,
                  colorHex: 0xf97316,
                  sourceName: `${aaa.city.name} AAA`,
                });
                soundEngine.playFlakBurst();
              }
            }
          } else {
            aaa.handle.dangerRing.scale.setScalar(1);
          }
        }
        aaaLockCity = activeAaaCity;

        // Shooter Twin Cannons (Space / C / LMB / Gamepad A or RT): Shoots down incoming SAMs & attacks threats
        if ((cannonFireRef.current || padFire) && !isAirliner && cannonCooldown <= 0 && cannonRounds.length < 116) {
          cannonCooldown = overclockSec > 0 ? 0.055 : 0.082;
          cannonBarrelToggle = 1 - cannonBarrelToggle;
          const flankRight = _v5.crossVectors(headingDir, posDir).normalize();
          const barrelSide = cannonBarrelToggle === 0 ? -0.011 : 0.011;
          const muzzleDir = _v6
            .copy(posDir)
            .addScaledVector(flankRight, barrelSide)
            .addScaledVector(headingDir, 0.014)
            .normalize();

          // Soft boresight assist within forward 16 deg cone onto closest threat
          let shotDir: THREE.Vector3 | null = null;
          let targetRadius = flightRadius + Math.sin(pitchAngle) * 2.2;
          let bestConeAng = 0.28;
          let bestDistAng = 0.28;

          const considerTarget = (tDir: THREE.Vector3, tRad: number, weight: number) => {
            const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(tDir), -1, 1));
            if (ang > bestConeAng || ang < 1e-4) return;
            _v1.copy(tDir).addScaledVector(posDir, -posDir.dot(tDir));
            if (_v1.lengthSq() < 1e-8) return;
            _v1.normalize();
            const fwdDot = _v1.dot(headingDir);
            if (fwdDot > 0.45 && ang * weight < bestDistAng) {
              bestDistAng = ang * weight;
              shotDir = _v1.clone();
              targetRadius = tRad;
            }
          };

          for (const m of activeMissiles) considerTarget(m.posDir, m.worldPos.length(), 0.7);
          for (const sam of samSites) {
            if (sam.suppressedTimer <= 0) considerTarget(sam.posDir, GLOBE_RADIUS + 0.16, 1.0);
          }
          for (const aaa of aaaSites) {
            if (aaa.suppressedTimer <= 0) considerTarget(aaa.posDir, GLOBE_RADIUS + 0.16, 0.95);
          }
          for (const hp of heliPatrols) {
            const isHostileHeli =
              hp.factionId !== curFaction && !propsRef.current.allyFactions.includes(hp.factionId);
            if (isHostileHeli && hp.suppressedTimer <= 0) considerTarget(hp.posDir, GLOBE_RADIUS + 0.45, 0.9);
          }
          for (const gu of groundUnits) {
            if (gu.alliance === 'hostile' && gu.suppressedTimer <= 0) {
              considerTarget(gu.posDir, GLOBE_RADIUS + 0.12, 1.05);
            }
          }
          for (const nav of navalPatrols) {
            if (nav.destroyedTimer <= 0 && !nav.submerged) considerTarget(nav.posDir, GLOBE_RADIUS + 0.14, 1.0);
          }

          if (!shotDir && friendlyWarnCooldown <= 0) {
            const friendlyHit = findProtectedFriendlyInCone(0.16);
            if (friendlyHit) {
              friendlyWarnCooldown = 1.6;
              score = Math.max(0, score - 50);
              soundEngine.playFriendlyFireWarning();
              propsRef.current.onFriendlyFireWarning?.(friendlyHit, 50);
            }
          }

          const finalAim = shotDir ?? headingDir.clone();
          const boltAngSpeed = 0.42;
          const timeToTarget = shotDir
            ? Math.max(0.12, Math.acos(THREE.MathUtils.clamp(muzzleDir.dot(finalAim), -1, 1)) > 0 ? bestDistAng / boltAngSpeed : 0.25)
            : 0.45;
          const radVel = shotDir
            ? (targetRadius - flightRadius) / Math.max(0.14, timeToTarget)
            : Math.sin(pitchAngle) * 4.2 - 1.4;

          cannonRounds.push({
            posDir: muzzleDir,
            headingDir: finalAim,
            radius: flightRadius,
            radialVel: radVel,
            angSpeed: boltAngSpeed,
            age: 0,
            maxLife: 0.85,
            isEnemyFlak: false,
            colorHex: overclockSec > 0 ? 0x38bdf8 : 0xfbbf24,
            sourceName: 'Player Cannon',
          });
          soundEngine.playCannonBurst(curFaction);
        }

        // Advance Active Cannon Bolts & AAA Flak Shells + Mid-Air Missile Intercepts
        let cannonWasted = false;
        for (let i = cannonRounds.length - 1; i >= 0; i--) {
          const r = cannonRounds[i];
          r.age += dt;
          if (r.age >= r.maxLife || r.radius <= GLOBE_RADIUS + 0.02) {
            if (r.isEnemyFlak && flakPuffs.length < 44) {
              flakPuffs.push({
                pos: r.posDir.clone().multiplyScalar(Math.max(GLOBE_RADIUS + 0.15, r.radius)),
                age: 0,
                maxAge: 0.65,
              });
            }
            cannonRounds.splice(i, 1);
            continue;
          }

          const rStep = r.angSpeed * dt;
          _v1.copy(r.posDir).multiplyScalar(Math.cos(rStep)).addScaledVector(r.headingDir, Math.sin(rStep));
          _v2.copy(r.headingDir).multiplyScalar(Math.cos(rStep)).addScaledVector(r.posDir, -Math.sin(rStep));
          r.posDir.copy(_v1).normalize();
          r.headingDir.copy(_v2).addScaledVector(r.posDir, -_v2.dot(r.posDir)).normalize();
          r.radius = Math.max(GLOBE_RADIUS + 0.04, r.radius + r.radialVel * dt);

          _v3.copy(r.posDir).multiplyScalar(r.radius);
          _yAxis.copy(r.posDir).normalize();
          _zAxis.copy(r.headingDir).normalize();
          _xAxis.crossVectors(_yAxis, _zAxis).normalize();
          _zAxis.crossVectors(_xAxis, _yAxis).normalize();
          _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
          _qTmp.setFromRotationMatrix(_mat4);

          if (!r.isEnemyFlak) {
            let consumed = false;

            // 1. Shoot down incoming SAM missiles in mid-air!
            for (let mIdx = activeMissiles.length - 1; mIdx >= 0; mIdx--) {
              const m = activeMissiles[mIdx];
              const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(m.posDir), -1, 1));
              if (ang < 0.028 && Math.abs(r.radius - m.worldPos.length()) < 1.25) {
                spawnExplosion(m.worldPos, 0xfbbf24, 1.05);
                activeMissiles.splice(mIdx, 1);
                missilesInterceptedCount += 1;
                score += 65;
                soundEngine.playMissileIntercept();
                consumed = true;
                break;
              }
            }

            // 2. Surface & low-air threats (SAMs, AAA, Enemy Helis, Hostile Armor, Naval Vessels)
            if (!consumed && r.radius <= GLOBE_RADIUS + 1.05) {
              for (const sam of samSites) {
                if (sam.suppressedTimer > 0) continue;
                const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(sam.posDir), -1, 1));
                if (ang < 0.032) {
                  sam.hp -= 1;
                  spawnExplosion(_v3, 0xf97316, 0.72);
                  if (sam.hp <= 0) {
                    sam.suppressedTimer = 12;
                    sam.hp = 3;
                    sam.handle.dangerRing.visible = false;
                    samsSuppressedCount += 1;
                    score += 150;
                    spawnExplosion(_v3, 0xef4444, 1.35);
                    if (samsSuppressedCount % 2 === 1) spawnSalvagePod(sam.posDir);
                    propsRef.current.onSamSuppressed(sam.city.name);
                  }
                  consumed = true;
                  break;
                }
              }
            }

            if (!consumed && r.radius <= GLOBE_RADIUS + 1.05) {
              for (const aaa of aaaSites) {
                if (aaa.suppressedTimer > 0) continue;
                const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(aaa.posDir), -1, 1));
                if (ang < 0.032) {
                  aaa.hp -= 1;
                  spawnExplosion(_v3, 0xfb923c, 0.7);
                  if (aaa.hp <= 0) {
                    aaa.suppressedTimer = 14;
                    aaa.hp = 2;
                    aaa.handle.dangerRing.visible = false;
                    samsSuppressedCount += 1;
                    score += 120;
                    fuelPct = Math.min(100, fuelPct + 10);
                    spawnExplosion(_v3, 0xf97316, 1.25);
                    propsRef.current.onSamSuppressed(`${aaa.city.name} AAA`);
                  }
                  consumed = true;
                  break;
                }
              }
            }

            if (!consumed && Math.abs(r.radius - (GLOBE_RADIUS + 0.5)) < 1.1) {
              for (const hp of heliPatrols) {
                if (hp.suppressedTimer > 0) continue;
                const isHostileHeli =
                  hp.factionId !== curFaction && !propsRef.current.allyFactions.includes(hp.factionId);
                if (!isHostileHeli) continue;
                const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(hp.posDir), -1, 1));
                if (ang < 0.032) {
                  hp.hp -= 1;
                  spawnExplosion(_v3, 0xfbbf24, 0.72);
                  if (hp.hp <= 0) {
                    hp.suppressedTimer = 24;
                    hp.lod.visible = false;
                    score += 130;
                    fuelPct = Math.min(100, fuelPct + 10);
                    spawnExplosion(_v3, 0xf97316, 1.25);
                  }
                  consumed = true;
                  break;
                }
              }
            }

            if (!consumed && r.radius <= GLOBE_RADIUS + 1.0) {
              for (const gu of groundUnits) {
                if (gu.alliance !== 'hostile' || gu.suppressedTimer > 0) continue;
                const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(gu.posDir), -1, 1));
                if (ang < 0.03) {
                  gu.hp -= 1;
                  spawnExplosion(_v3, 0xf59e0b, 0.65);
                  if (gu.hp <= 0) {
                    gu.suppressedTimer = 22;
                    gu.lod.visible = false;
                    score += 90;
                    fuelPct = Math.min(100, fuelPct + 8);
                    spawnExplosion(_v3, 0xf97316, 1.15);
                  }
                  consumed = true;
                  break;
                }
              }
            }

            if (!consumed && r.radius <= GLOBE_RADIUS + 1.05) {
              for (const nav of navalPatrols) {
                if (nav.destroyedTimer > 0 || nav.submerged) continue;
                const ang = Math.acos(THREE.MathUtils.clamp(r.posDir.dot(nav.posDir), -1, 1));
                if (ang < 0.036) {
                  nav.hp -= 1;
                  spawnExplosion(_v3, 0xf97316, 0.75);
                  if (nav.hp <= 0) {
                    nav.destroyedTimer = 28;
                    nav.lod.visible = false;
                    navalDestroyedCount += 1;
                    score += 220;
                    fuelPct = Math.min(100, fuelPct + 20);
                    isGliding = false;
                    spawnExplosion(_v3, 0xf97316, 1.5);
                    spawnSalvagePod(nav.posDir);
                    propsRef.current.onNavalDestroyed?.(nav.name, navalDestroyedCount);
                  }
                  consumed = true;
                  break;
                }
              }
            }

            if (consumed) {
              cannonRounds.splice(i, 1);
              continue;
            }
          } else {
            // Enemy AAA Flak Proximity Airburst against Player below 24 km
            const hitAng = Math.acos(THREE.MathUtils.clamp(posDir.dot(r.posDir), -1, 1));
            if (
              hitAng < 0.022 &&
              Math.abs(r.radius - flightRadius) < 0.75 &&
              altitudeKm < 24 &&
              !propsRef.current.graceActive
            ) {
              if (flakPuffs.length < 44) {
                flakPuffs.push({ pos: _v3.clone(), age: 0, maxAge: 0.65 });
              }
              cannonRounds.splice(i, 1);
              if (invulnTimer <= 0) {
                integrity -= 1;
                invulnTimer = 1.6;
                spawnExplosion(_v3, 0xf97316, 1.15);
                shakeTrauma = Math.min(1, shakeTrauma + 0.52);
                if (integrity <= 0) {
                  if (jetLevel > 0) {
                    jetLevel = (jetLevel - 1) as AircraftTier;
                    downgradeCount += 1;
                    integrity = 3;
                    invulnTimer = 2.2;
                    swapLeadJet(curFaction, jetLevel, curEra);
                    soundEngine.playSamImpact();
                    propsRef.current.onTierDowngrade?.(jetLevel, getActiveAircraftTitle(), r.sourceName);
                    emitTelemetry(true);
                  } else {
                    cannonWasted = true;
                    break;
                  }
                } else {
                  soundEngine.playSamImpact();
                  propsRef.current.onSamHit(r.sourceName, 'Dual-35mm AAA Flak', integrity);
                  emitTelemetry(true);
                }
              }
              continue;
            }
          }

          cannonPool.pushTracerInstance(_v3, _qTmp, r.colorHex, r.isEnemyFlak ? 0.95 : 1.05);
        }

        // Render expanding AAA Flak Airburst Puffs
        for (let i = flakPuffs.length - 1; i >= 0; i--) {
          const fp = flakPuffs[i];
          fp.age += dt;
          if (fp.age >= fp.maxAge) {
            flakPuffs.splice(i, 1);
            continue;
          }
          const puffScale = 0.6 + (fp.age / fp.maxAge) * 1.9;
          cannonPool.pushFlakPuffInstance(fp.pos, puffScale);
        }

        // Update Active Homing SAM Missiles (No Fast-Fail: downgrades Tier 3 -> 2 -> 1 -> 0 before defeat)
        let samWasted = cannonWasted;
        for (let i = activeMissiles.length - 1; i >= 0; i--) {
          const m = activeMissiles[i];
          m.age += dt;
          if (m.age >= m.maxLife) {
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
          _yAxis.copy(m.posDir).normalize();
          _zAxis.copy(m.headingDir).normalize();
          _xAxis.crossVectors(_yAxis, _zAxis).normalize();
          _zAxis.crossVectors(_xAxis, _yAxis).normalize();
          _mat4.makeBasis(_xAxis, _yAxis, _zAxis);
          m.quat.setFromRotationMatrix(_mat4);
          const arcPitch = Math.cos(Math.min(1, m.age / 2.2) * Math.PI) * -0.28;
          _pitchQuat.setFromAxisAngle(_pitchLocalAxis, arcPitch);
          m.quat.multiply(_pitchQuat);
          m.worldPos.copy(m.posDir).multiplyScalar(mRadius);

          const hitAng = Math.acos(THREE.MathUtils.clamp(posDir.dot(m.posDir), -1, 1));
          if (hitAng < 0.024 && altitudeKm < 45) {
            activeMissiles.splice(i, 1);

            if (invulnTimer <= 0) {
              integrity -= 1;
              invulnTimer = 2.0;
              waveMat.color.setHex(0xef4444);
              placeObjectOnGlobe(shockwave, posDir, GLOBE_RADIUS + 0.06);
              shockwave.scale.setScalar(1);
              shockwave.visible = true;
              waveAge = 0;
              _v4.copy(posDir).multiplyScalar(flightRadius + 0.2);
              spawnExplosion(_v4, 0xef4444, 1.4);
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
          } else {
            ordnancePool.pushMissileInstance(m.worldPos, m.quat, 'sam', 1.0);
          }
        }

        // Check Kessler Orbital Debris Hazard Collision in Near-Space (>= 46 km)
        let debrisWasted = false;
        if (!samWasted && !propsRef.current.graceActive && altitudeKm >= 46 && invulnTimer <= 0) {
          for (let i = kesslerDebris.length - 1; i >= 0; i--) {
            const deb = kesslerDebris[i];
            const debAng = Math.acos(THREE.MathUtils.clamp(posDir.dot(deb.posDir), -1, 1));
            if (debAng < 0.042) {
              integrity -= 1;
              invulnTimer = 2.0;
              shakeTrauma = Math.min(1, shakeTrauma + 0.58);
              hitStopTimer = 0.055;
              _v4.copy(posDir).multiplyScalar(flightRadius + 0.22);
              spawnExplosion(_v4, 0xf97316, 1.45);
              disposeObject3D(deb.mesh, true);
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
          soundEngine.stopFlightAudio();
          soundEngine.playCrash();
          shakeTrauma = 0.92;
          _v4.copy(posDir).multiplyScalar(flightRadius + 0.25);
          spawnExplosion(_v4, 0xef4444, 1.9);
          const snap = buildSnapshot(true, debrisWasted ? 'debris' : 'sam');
          propsRef.current.onTelemetry(snap);
          propsRef.current.onWasted(snap);
          ordnancePool.endFrame();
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
          const capBonus = propsRef.current.squadRole === 'strike' ? 1.25 : 1.0;
          score += Math.round(100 * combo * capBonus);

          // Solo Airframe Progression (No trailing bomber snake formation)
          // Level Up: recover from Tier 0 -> 1 immediately, Tier 2 at 3 obj, Tier 3 at 5+ captures
          if (jetLevel === 0) {
            jetLevel = 1;
            swapLeadJet(curFaction, 1, curEra);
            soundEngine.playLevelUp(curFaction);
            _v4.copy(posDir).multiplyScalar(flightRadius + 0.25);
            spawnExplosion(_v4, 0xfbbf24, 1.2);
            propsRef.current.onLevelUp(1, getActiveAircraftTitle());
          } else if (beaconsCollected === 3 && jetLevel < 2) {
            jetLevel = 2;
            swapLeadJet(curFaction, 2, curEra);
            soundEngine.playLevelUp(curFaction);
            _v4.copy(posDir).multiplyScalar(flightRadius + 0.25);
            spawnExplosion(_v4, 0xfbbf24, 1.25);
            propsRef.current.onLevelUp(2, getActiveAircraftTitle());
          } else if (beaconsCollected + starlinksDestroyed >= 5 && jetLevel < 3) {
            jetLevel = 3;
            swapLeadJet(curFaction, 3, curEra);
            soundEngine.playLevelUp(curFaction);
            _v4.copy(posDir).multiplyScalar(flightRadius + 0.25);
            spawnExplosion(_v4, 0xfbbf24, 1.5);
            propsRef.current.onLevelUp(3, getActiveAircraftTitle());
          } else {
            soundEngine.playCollect(combo, curFaction);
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
            soundEngine.stopFlightAudio();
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
      } else {
        for (let i = 0; i < activeMissiles.length; i++) {
          const m = activeMissiles[i];
          ordnancePool.pushMissileInstance(m.worldPos, m.quat, 'sam', 1.0);
        }
        soundEngine.stopFlightAudio();
        if (curStatus === 'idle' && curCamMode === 'follow') {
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

      // Camera Update (mouse wheel height & right-drag perspective up/down for Near-Space 4K overlooks)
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
          const nearSpaceScale = Math.max(0, altitudeKm - 36) * 0.085;
          const radialLift = (10.6 + camDistOffset + nearSpaceScale + camElevOffset * 5.2) * screenDistScale;
          const elevFactor = THREE.MathUtils.clamp(1 - camElevOffset * 0.78, 0.14, 1.38);
          const trailLag = (camBoost ? 5.6 : 4.8) * screenDistScale * elevFactor;
          _camDesired
            .copy(posDir)
            .multiplyScalar(GLOBE_RADIUS + altOffset + radialLift)
            .addScaledVector(headingDir, -trailLag);

          _camDesired
            .normalize()
            .multiplyScalar(GLOBE_RADIUS + altOffset + radialLift);

          const dampAlpha = 1 - Math.exp(-5.5 * dt);
          camera.position.lerp(_camDesired, dampAlpha);
          camera.up.lerp(posDir, dampAlpha).normalize();

          const lookFwd = 4.2 * elevFactor + (camElevOffset < 0 ? -camElevOffset * 9.0 : 0);
          const lookRadialOffset =
            altOffset * THREE.MathUtils.clamp(0.78 - camElevOffset * 0.42, 0.25, 0.96);
          _camLook
            .copy(posDir)
            .multiplyScalar(GLOBE_RADIUS + lookRadialOffset)
            .addScaledVector(headingDir, lookFwd);
          camera.lookAt(_camLook);
        }
      }

      if (shakeTrauma > 0.001 || (curStatus === 'playing' && smoothedTurbulence > 0.18 && curCamMode === 'follow')) {
        const combatShake = shakeTrauma * shakeTrauma * 0.36;
        const turbShake = curStatus === 'playing' && curCamMode === 'follow' ? smoothedTurbulence * 0.055 : 0;
        const mag = combatShake + turbShake;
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
          if (entry) disposeObject3D(entry.handle.group, true);
          const handle = createFighterJet(peer.factionId, peer.jetLevel);
          handle.group.scale.setScalar(0.54);
          scene.add(handle.group);
          const initPos = latLngToVec3(peer.lat, peer.lng, 1).normalize();
          const hRad = THREE.MathUtils.degToRad(peer.headingDeg);
          const nVec = _v2.set(0, 1, 0).addScaledVector(initPos, -initPos.y);
          if (nVec.lengthSq() < 1e-6) nVec.set(0, 0, 1);
          nVec.normalize();
          const eVec = _v3.crossVectors(nVec, initPos).normalize();
          const initHead = nVec.clone().multiplyScalar(Math.cos(hRad)).addScaledVector(eVec, Math.sin(hRad)).normalize();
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
          disposeObject3D(entry.handle.group, true);
          peerJets.delete(id);
        }
      }

      // Friendly NPC Wingman Escort + KC-46/MRTT Aerial Tanker (Guides to Refuel Hubs & Mid-Air Refuels)
      const escortRequested = escortActiveTimer > 0 || fuelPct < 45 || isGliding;
      const aiActiveCount = liveRemote.length < 2 && curStatus === 'playing' ? 2 - liveRemote.length : 0;
      let nearestEscortHubDir: THREE.Vector3 | null = null;
      let nearestEscortHubName: string | null = null;
      if (curStatus === 'playing' && escortRequested) {
        let bestHubAng = Infinity;
        for (const base of baseRepairSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(base.posDir), -1, 1));
          if (ang < bestHubAng) {
            bestHubAng = ang;
            nearestEscortHubDir = base.posDir;
            nearestEscortHubName = base.city.name;
          }
        }
        for (const oilF of oilFieldSites) {
          const ang = Math.acos(THREE.MathUtils.clamp(posDir.dot(oilF.posDir), -1, 1));
          if (ang < bestHubAng) {
            bestHubAng = ang;
            nearestEscortHubDir = oilF.posDir;
            nearestEscortHubName = oilF.name;
          }
        }
      }
      escortBaseName = nearestEscortHubName;

      let activeTankerPos: THREE.Vector3 | null = null;
      const flankRight = _v2.crossVectors(headingDir, posDir).normalize();
      for (let idx = 0; idx < aiEscortJets.length; idx++) {
        const ai = aiEscortJets[idx];
        const shouldShow = curStatus === 'playing' && (idx < aiActiveCount || escortRequested);
        if (!shouldShow) {
          ai.handle.group.visible = false;
          continue;
        }
        ai.handle.group.visible = true;
        if (ai.role === 'tanker' && escortRequested) {
          // Tanker flies slightly ahead-right, nudging lead heading gently toward nearest Allied Hub / Oil Field
          ai.posDir
            .copy(posDir)
            .addScaledVector(headingDir, 0.045)
            .addScaledVector(flankRight, 0.022)
            .normalize();
          if (nearestEscortHubDir) {
            _v3.copy(nearestEscortHubDir).addScaledVector(ai.posDir, -nearestEscortHubDir.dot(ai.posDir));
            if (_v3.lengthSq() > 1e-6) {
              _v3.normalize();
              ai.headDir.copy(headingDir).lerp(_v3, 0.48).addScaledVector(ai.posDir, -ai.headDir.dot(ai.posDir)).normalize();
            } else {
              ai.headDir.copy(headingDir);
            }
          } else {
            ai.headDir.copy(headingDir);
          }
          const tankerAlt = Math.max(8, altitudeKm + 1.2);
          orientCraftOnGlobe(ai.handle.group, ai.posDir, ai.headDir, 0, altToWorldRadius(tankerAlt));
          activeTankerPos = ai.handle.group.position;
        } else {
          const wingAngle = elapsed * 0.24 + idx * Math.PI;
          const lateralOffset = (idx === 0 ? 0.092 : -0.102) + Math.sin(wingAngle) * 0.024;
          const foreOffset = (idx === 0 ? -0.055 : 0.05) + Math.cos(wingAngle) * 0.02;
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
      }

      if (curStatus === 'playing' && escortRequested && activeTankerPos && fuelPct < 98) {
        escortRefuelingActive = true;
        fuelPct = Math.min(100, fuelPct + 14 * dt);
        isGliding = false;
        const rAttr = refuelLineGeo.getAttribute('position') as THREE.BufferAttribute;
        rAttr.setXYZ(0, activeTankerPos.x, activeTankerPos.y, activeTankerPos.z);
        rAttr.setXYZ(1, leadJet.group.position.x, leadJet.group.position.y, leadJet.group.position.z);
        rAttr.needsUpdate = true;
        refuelLineMat.opacity = 0.55 + 0.35 * Math.sin(elapsed * 12);
        refuelLine.visible = true;
        if (refuelToastCooldown <= 0) {
          refuelToastCooldown = 3.2;
          soundEngine.playRefuelTransfer();
          hapticsEngine.refuelPulse();
          propsRef.current.onEscortRefuel?.(nearestEscortHubName ?? 'Tanker Rendezvous', 'midair_refuel');
        }
      } else {
        escortRefuelingActive = false;
        refuelLine.visible = false;
      }

      for (let i = 0; i < lodNodes.length; i++) {
        lodNodes[i].update(camera);
      }

      ordnancePool.endFrame();
      cannonPool.endFrame();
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

    cleanupFn = () => {
      cancelRosterIdle();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearLongPressTimer();
      if (singleTapTimer !== null) {
        window.clearTimeout(singleTapTimer);
        singleTapTimer = null;
      }
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerCancel);
      renderer.domElement.removeEventListener('mouseleave', handleMouseLeave);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      soundEngine.stopFlightAudio();
      controls.dispose();
      clearMissiles();
      while (supplyPickups.length > 0) disposeObject3D(supplyPickups.pop()!.mesh, true);
      while (rescueZones.length > 0) disposeObject3D(rescueZones.pop()!.mesh, true);
      while (samSites.length > 0) disposeObject3D(samSites.pop()!.lod, true);
      while (aaaSites.length > 0) disposeObject3D(aaaSites.pop()!.lod, true);
      while (baseRepairSites.length > 0) disposeObject3D(baseRepairSites.pop()!.mesh, true);
      while (navalPatrols.length > 0) disposeObject3D(navalPatrols.pop()!.lod, true);
      while (groundUnits.length > 0) disposeObject3D(groundUnits.pop()!.lod, true);
      while (heliPatrols.length > 0) disposeObject3D(heliPatrols.pop()!.lod, true);
      while (oilFieldSites.length > 0) disposeObject3D(oilFieldSites.pop()!.lod, true);
      while (navalBaseSites.length > 0) disposeObject3D(navalBaseSites.pop()!.lod, true);
      while (capitalLandmarkLods.length > 0) disposeObject3D(capitalLandmarkLods.pop()!, true);
      for (const hb of hintBeams) {
        scene.remove(hb.line);
        hb.geo.dispose();
        hb.mat.dispose();
      }
      scene.remove(refuelLine);
      refuelLineGeo.dispose();
      refuelLineMat.dispose();
      while (aiEscortJets.length > 0) disposeObject3D(aiEscortJets.pop()!.handle.group, true);
      for (const entry of peerJets.values()) {
        disposeObject3D(entry.handle.group, true);
      }
      peerJets.clear();
      for (const sat of starlinkSats) {
        disposeObject3D(sat.handle.group, true);
      }
      disposeObject3D(leadJet.group, true);
      disposeObject3D(oilTarget.group, true);
      disposeObject3D(homePin.group, true);
      disposeObject3D(waypointPin, true);

      explosionPool.dispose();
      salvagePool.dispose();
      ordnancePool.dispose();
      cannonPool.dispose();
      airlinerPool.dispose();

      earthGeo.dispose();
      earthMat.dispose();
      earthTextures.dispose();
      atmosphereSystem.dispose();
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
      leftContrailGeo.dispose();
      rightContrailGeo.dispose();
      contrailMat.dispose();
      waveGeo.dispose();
      waveMat.dispose();
      orbitRingGeo.dispose();
      orbitRingMat.dispose();
      starfield.geometry.dispose();
      (starfield.material as THREE.Material).dispose();
      assetLoaders.dispose();
      envHandle.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    }

    void initEngine().catch((err) => {
      console.error('3D Earth initialization failed:', err);
      if (!disposed) {
        setWebglError(
          err instanceof Error
            ? `3D Earth initialization failed: ${err.message}`
            : '3D Earth viewport failed to initialize.'
        );
      }
    });

    return () => {
      disposed = true;
      cleanupFn?.();
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050912]">
      <div ref={mountRef} className="w-full h-full touch-none" />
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
