import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Fuel,
  Globe,
  Headphones,
  LifeBuoy,
  MousePointer2,
  Music,
  Pause,
  Plane,
  Play,
  Radio,
  RotateCcw,
  Satellite,
  ShieldCheck,
  Sliders,
  Sun,
  Sunrise,
  Moon,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import fighterJetImg from './assets/images/unit_fighter_jet_1795944838687.jpg';
import attackHeliImg from './assets/images/unit_attack_heli_1795944839913.jpg';
import stealthDroneImg from './assets/images/unit_stealth_drone_1795944839827.jpg';
import airlinerImg from './assets/images/unit_airliner_1795944838951.jpg';
import {
  EarthSnakeCanvas,
  type CameraMode,
  type ControlMode,
  type GameStatus,
  type TelemetrySnapshot,
  type TimeOfDayMode,
  type TouchJoystickVisual,
} from './components/EarthSnakeCanvas';
import { FactionFlag } from './components/FactionFlag';
import { RwrRadar } from './components/RwrRadar';
import {
  FACTIONS,
  FACTION_LIST,
  getCraftCategoryLabel,
  type AirlinerBrand,
  type CraftType,
  type FactionId,
} from './geo/factions';
import { MISSIONS, MISSION_LIST, type MissionId } from './geo/missions';
import { getFriendlyCities, type WorldLocation } from './geo/worldData';
import { soundEngine, type SoundboardClipId } from './audio/soundEngine';
import { hapticsEngine } from './audio/haptics';
import { loadCareerStats, recordSortieResult, type CareerStats } from './storage/careerStore';

function compassLabel(deg: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
  ];
  return dirs[Math.round(deg / 22.5) % 16];
}

const SOUNDBOARD_PADS: {
  id: SoundboardClipId;
  label: string;
  keyHint: string;
  accent: string;
  haptic: () => void;
}[] = [
  { id: 'afterburner', label: 'Afterburner', keyHint: 'SHIFT', accent: 'border-amber-400/60 text-amber-200', haptic: () => hapticsEngine.boostEngage() },
  { id: 'vulcan', label: 'Vulcan 20mm', keyHint: 'SPACE / LMB', accent: 'border-orange-400/60 text-orange-200', haptic: () => hapticsEngine.cannonBurst() },
  { id: 'lock', label: 'RWR Lock', keyHint: 'ALERT', accent: 'border-rose-400/60 text-rose-200', haptic: () => hapticsEngine.warning() },
  { id: 'missile', label: 'AGM Fox-2', keyHint: 'G / RMB', accent: 'border-cyan-400/60 text-cyan-200', haptic: () => hapticsEngine.missileLaunch() },
  { id: 'bomb', label: 'JDAM Bomb', keyHint: 'B', accent: 'border-amber-500/60 text-amber-200', haptic: () => hapticsEngine.bombDrop() },
  { id: 'roll', label: 'Barrel Roll', keyHint: 'R', accent: 'border-sky-400/60 text-sky-200', haptic: () => hapticsEngine.rollEvade() },
  { id: 'escort', label: 'Escort Radio', keyHint: 'T', accent: 'border-emerald-400/60 text-emerald-200', haptic: () => hapticsEngine.escortPing() },
  { id: 'refuel', label: 'Mid-Air Refuel', keyHint: 'TANKER', accent: 'border-teal-400/60 text-teal-200', haptic: () => hapticsEngine.refuelPulse() },
];

export default function App() {
  const [status, setStatus] = useState<GameStatus>('idle');
  const [factionId, setFactionId] = useState<FactionId>('usa');
  const [missionId, setMissionId] = useState<MissionId>('home');
  const [craftType, setCraftType] = useState<CraftType>('jet');
  const [airlinerBrand, setAirlinerBrand] = useState<AirlinerBrand>('boeing');
  const [timeOfDayMode, setTimeOfDayMode] = useState<TimeOfDayMode>('sunset');
  const [cameraMode, setCameraMode] = useState<CameraMode>('follow');
  const [controlMode] = useState<ControlMode>('arcade');
  const [speedMultiplier] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [musicMuted, setMusicMuted] = useState<boolean>(false);
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(true);
  const [soundboardOpen, setSoundboardOpen] = useState<boolean>(false);
  const [cleanViewMode, setCleanViewMode] = useState<boolean>(false);
  const [mouseSteerEnabled, setMouseSteerEnabled] = useState<boolean>(true);

  const [graceSecLeft, setGraceSecLeft] = useState<number>(0);
  const [freestyleSafe, setFreestyleSafe] = useState<boolean>(false);
  const [hoverActive, setHoverActive] = useState<boolean>(false);

  const [resetSignal, setResetSignal] = useState<number>(0);
  const [orbitalStrikeSignal, setOrbitalStrikeSignal] = useState<number>(0);
  const [groundAttackSignal, setGroundAttackSignal] = useState<number>(0);
  const [asatFireSignal, setAsatFireSignal] = useState<number>(0);
  const [rollSignal, setRollSignal] = useState<number>(0);
  const [bombDropSignal, setBombDropSignal] = useState<number>(0);
  const [callEscortSignal, setCallEscortSignal] = useState<number>(0);
  const [clearWaypointSignal] = useState<number>(0);

  const [joystickVisual, setJoystickVisual] = useState<TouchJoystickVisual | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [finalStats, setFinalStats] = useState<TelemetrySnapshot | null>(null);
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [alertBanner, setAlertBanner] = useState<{
    text: string;
    tone: 'oil' | 'sam' | 'levelup' | 'starlink' | 'asat';
  } | null>(null);

  const activeFaction = FACTIONS[factionId];
  const activeMission = MISSIONS[missionId];
  const homeCity = useMemo(() => getFriendlyCities(factionId)[0], [factionId]);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number }>(() => ({
    lat: homeCity?.lat ?? 38.89,
    lng: homeCity?.lng ?? -77.03,
  }));

  const steerInputRef = useRef<number>(0);
  const climbInputRef = useRef<number>(0);
  const boostRef = useRef<boolean>(false);
  const cannonFireRef = useRef<boolean>(false);
  const hoverRef = useRef<boolean>(false);
  const keysHeldRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = useCallback(
    (text: string, tone: 'oil' | 'sam' | 'levelup' | 'starlink' | 'asat') => {
      setAlertBanner({ text, tone });
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setAlertBanner(null), 2600);
    },
    []
  );

  const toggleHoverMode = useCallback(() => {
    setHoverActive((prev) => {
      const next = !prev;
      hoverRef.current = next;
      return next;
    });
  }, []);

  const cycleLightingMode = useCallback(() => {
    setTimeOfDayMode((prev) =>
      prev === 'sunset' ? 'day' : prev === 'day' ? 'night' : 'sunset'
    );
  }, []);

  const updateSteerFromKeys = useCallback(() => {
    const { left, right } = keysHeldRef.current;
    steerInputRef.current = (right ? 1 : 0) - (left ? 1 : 0);
  }, []);

  const updateClimbFromKeys = useCallback(() => {
    const { up, down } = keysHeldRef.current;
    climbInputRef.current = (up ? 1 : 0) - (down ? 1 : 0);
  }, []);

  // Sync procedural soundtrack with flight playback and mute settings
  useEffect(() => {
    if (status === 'playing' && !muted && !musicMuted) {
      soundEngine.startSoundtrack();
    } else {
      soundEngine.stopSoundtrack();
    }
  }, [status, muted, musicMuted]);

  useEffect(() => {
    if (status !== 'playing') {
      cannonFireRef.current = false;
      boostRef.current = false;
    }
  }, [status]);

  // International Standard Flight & Combat Controls:
  // W / ArrowUp = Climb Up | S / ArrowDown = Dive Down | A / ArrowLeft = Bank Left | D / ArrowRight = Bank Right
  // Shift = Afterburner Boost | Space / C = Vulcan Cannon | G / Enter = Missile | B = Bomb | R = Barrel Roll
  // V = Hover | E = Wing Strike | F = ASAT | T = Call Friendly Escort & Tanker | M = Mouse Flight | P / Esc = Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          keysHeldRef.current.left = true;
          updateSteerFromKeys();
          break;
        case 'ArrowRight':
        case 'KeyD':
          keysHeldRef.current.right = true;
          updateSteerFromKeys();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'PageUp':
          keysHeldRef.current.up = true;
          updateClimbFromKeys();
          break;
        case 'ArrowDown':
        case 'KeyS':
        case 'PageDown':
          keysHeldRef.current.down = true;
          updateClimbFromKeys();
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          boostRef.current = true;
          if (!e.repeat) hapticsEngine.boostEngage();
          break;
        case 'Space':
          e.preventDefault();
          cannonFireRef.current = true;
          if (!e.repeat) hapticsEngine.cannonBurst();
          break;
        case 'KeyC':
        case 'KeyJ':
          cannonFireRef.current = true;
          if (!e.repeat) hapticsEngine.cannonBurst();
          break;
        case 'KeyR':
          if (!e.repeat) {
            hapticsEngine.rollEvade();
            setRollSignal((n) => n + 1);
          }
          break;
        case 'KeyB':
          if (!e.repeat) {
            hapticsEngine.bombDrop();
            setBombDropSignal((n) => n + 1);
          }
          break;
        case 'KeyE':
          if (!e.repeat) {
            hapticsEngine.fire();
            setOrbitalStrikeSignal((n) => n + 1);
          }
          break;
        case 'KeyG':
        case 'KeyK':
          if (!e.repeat) {
            hapticsEngine.missileLaunch();
            setGroundAttackSignal((n) => n + 1);
          }
          break;
        case 'Enter':
          if (
            !(e.target instanceof HTMLButtonElement) &&
            !(e.target instanceof HTMLAnchorElement)
          ) {
            hapticsEngine.missileLaunch();
            setGroundAttackSignal((n) => n + 1);
          }
          break;
        case 'KeyF':
          if (!e.repeat) {
            hapticsEngine.missileLaunch();
            setAsatFireSignal((n) => n + 1);
          }
          break;
        case 'KeyV':
          if (!e.repeat) toggleHoverMode();
          break;
        case 'KeyT':
          if (!e.repeat) {
            setCallEscortSignal((n) => n + 1);
            showBanner('ESCORT & TANKER INBOUND', 'oil');
          }
          break;
        case 'KeyM':
          if (!e.repeat) {
            setMouseSteerEnabled((prev) => {
              const next = !prev;
              showBanner(next ? 'MOUSE FLIGHT ON' : 'MOUSE FLIGHT OFF', 'starlink');
              return next;
            });
          }
          break;
        case 'KeyP':
        case 'Escape':
          if (!e.repeat) {
            setStatus((prev) =>
              prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev
            );
          }
          break;
        case 'KeyH':
          if (!e.repeat) setCleanViewMode((prev) => !prev);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          keysHeldRef.current.left = false;
          updateSteerFromKeys();
          break;
        case 'ArrowRight':
        case 'KeyD':
          keysHeldRef.current.right = false;
          updateSteerFromKeys();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'PageUp':
          keysHeldRef.current.up = false;
          updateClimbFromKeys();
          break;
        case 'ArrowDown':
        case 'KeyS':
        case 'PageDown':
          keysHeldRef.current.down = false;
          updateClimbFromKeys();
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          boostRef.current = false;
          break;
        case 'Space':
        case 'KeyC':
        case 'KeyJ':
          cannonFireRef.current = false;
          break;
      }
    };

    const onWindowBlur = () => {
      cannonFireRef.current = false;
      boostRef.current = false;
      keysHeldRef.current = { left: false, right: false, up: false, down: false };
      updateSteerFromKeys();
      updateClimbFromKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [updateSteerFromKeys, updateClimbFromKeys, toggleHoverMode, showBanner]);

  useEffect(() => {
    if (status !== 'playing' || freestyleSafe || graceSecLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setGraceSecLeft((prev) => {
        if (prev <= 1) {
          soundEngine.playRadioChirp(factionId);
          hapticsEngine.warning();
          showBanner('MISSION LIVE', 'starlink');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [status, freestyleSafe, graceSecLeft, factionId, showBanner]);

  const handleFactionChange = (nextFaction: FactionId) => {
    setFactionId(nextFaction);
    setFinalStats(null);
    const city = getFriendlyCities(nextFaction)[0];
    if (city) {
      setOriginCoords({ lat: city.lat, lng: city.lng });
    }
    setResetSignal((n) => n + 1);
  };

  const handleMissionChange = (nextMission: MissionId) => {
    setMissionId(nextMission);
    setFinalStats(null);
    setResetSignal((n) => n + 1);
  };

  const handleLaunchOrResume = () => {
    if (status === 'wasted') {
      setFinalStats(null);
      setResetSignal((n) => n + 1);
    }
    if (status === 'idle' || status === 'wasted') {
      setGraceSecLeft(30);
      hapticsEngine.tap();
      soundEngine.playFactionLaunch(factionId, craftType);
    }
    setSoundboardOpen(false);
    setStatus('playing');
  };

  const handleRestart = () => {
    setFinalStats(null);
    setResetSignal((n) => n + 1);
    setGraceSecLeft(30);
    setSoundboardOpen(false);
    hapticsEngine.tap();
    soundEngine.playFactionLaunch(factionId, craftType);
    setStatus('playing');
  };

  const handleAdvanceCampaign = () => {
    const nextId = activeMission.nextMissionId;
    if (!nextId) return;
    setMissionId(nextId);
    setFinalStats(null);
    setResetSignal((n) => n + 1);
    setGraceSecLeft(30);
    hapticsEngine.tap();
    soundEngine.playFactionLaunch(factionId, craftType);
    setStatus('playing');
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleToggleMusic = () => {
    const next = !musicMuted;
    setMusicMuted(next);
    soundEngine.setMusicMuted(next);
  };

  const handleToggleHaptics = () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    hapticsEngine.setEnabled(next);
    if (next) hapticsEngine.tap();
  };

  const handleBeaconCaptured = useCallback(
    (loc: WorldLocation, total: number) => {
      hapticsEngine.collect();
      if (graceSecLeft > 0 && !freestyleSafe) setGraceSecLeft(0);
      showBanner(`${loc.name} (${total}/${MISSIONS[missionId].targetCount})`, 'oil');
    },
    [missionId, showBanner, graceSecLeft, freestyleSafe]
  );

  const handleLevelUp = useCallback(
    (newLevel: 0 | 1 | 2 | 3, aircraftTitle: string) => {
      hapticsEngine.collect();
      showBanner(`TIER ${newLevel} · ${aircraftTitle}`, 'levelup');
    },
    [showBanner]
  );

  const handleTierDowngrade = useCallback(
    (_newLevel: 0 | 1 | 2 | 3, aircraftTitle: string) => {
      hapticsEngine.warning();
      showBanner(`Airframe Step-Down · ${aircraftTitle}`, 'sam');
    },
    [showBanner]
  );

  const handleBaseRepaired = useCallback(
    (baseName: string) => {
      hapticsEngine.collect();
      showBanner(`Refueled & Repaired · ${baseName}`, 'oil');
    },
    [showBanner]
  );

  const handleEscortRefuel = useCallback(
    (baseName: string, mode: 'escort_base' | 'midair_refuel') => {
      hapticsEngine.refuelPulse();
      showBanner(
        mode === 'midair_refuel'
          ? `Tanker Refueling · Escort → ${baseName}`
          : `Escort → ${baseName}`,
        'oil'
      );
    },
    [showBanner]
  );

  const handleNavalDestroyed = useCallback(
    (unitName: string) => {
      hapticsEngine.collect();
      showBanner(`Sunk: ${unitName} (+20% Fuel)`, 'asat');
    },
    [showBanner]
  );

  const handleSamHit = useCallback(
    (cityName: string, _samName: string, remaining: number) => {
      hapticsEngine.warning();
      showBanner(`Hit from ${cityName} · Armor ${remaining}/8`, 'sam');
    },
    [showBanner]
  );

  const handleSamSuppressed = useCallback(
    (cityName: string) => {
      hapticsEngine.collect();
      showBanner(`Suppressed ${cityName}`, 'starlink');
    },
    [showBanner]
  );

  const handleDebrisHit = useCallback(
    (remaining: number) => {
      hapticsEngine.warning();
      showBanner(`Orbital Debris · Armor ${remaining}/8`, 'asat');
    },
    [showBanner]
  );

  const handleStarlinkDestroyed = useCallback(
    (total: number) => {
      hapticsEngine.collect();
      showBanner(`Satellite Hit (#${total})`, 'asat');
    },
    [showBanner]
  );

  const handleRescuePickup = useCallback(
    (zoneName: string) => {
      hapticsEngine.collect();
      showBanner(`Rescue Aboard · ${zoneName}`, 'oil');
    },
    [showBanner]
  );

  const handleRescueComplete = useCallback(
    (baseName: string) => {
      hapticsEngine.victory();
      showBanner(`Rescue Delivered · ${baseName}`, 'levelup');
    },
    [showBanner]
  );

  const handleSupplyCollected = useCallback(
    (kind: 'fuel' | 'ammo' | 'bonus') => {
      hapticsEngine.collect();
      showBanner(
        kind === 'fuel' ? '+Fuel Refill' : kind === 'ammo' ? '+Ordnance Overclock' : '+Bonus Armor',
        'oil'
      );
    },
    [showBanner]
  );

  const handleFriendlyFireWarning = useCallback(
    (targetName: string, penaltyPts: number) => {
      hapticsEngine.warning();
      showBanner(`Allied Target: ${targetName} (-${penaltyPts})`, 'sam');
    },
    [showBanner]
  );

  const handleMissionComplete = useCallback(
    (snapshot: TelemetrySnapshot) => {
      hapticsEngine.victory();
      setStatus('mission_complete');
      setFinalStats(snapshot);
      setCareerStats((prev) =>
        recordSortieResult(prev, {
          score: snapshot.score,
          bombersInLine: snapshot.bombersInLine,
          starlinksDestroyed: snapshot.starlinksDestroyed,
          samsSuppressed: snapshot.samsSuppressed,
          distanceKm: snapshot.distanceKm,
          completedMissionId: missionId !== 'custom' ? missionId : undefined,
        })
      );
    },
    [missionId]
  );

  const handleWasted = useCallback((snapshot: TelemetrySnapshot) => {
    hapticsEngine.warning();
    setStatus('wasted');
    setFinalStats(snapshot);
    setCareerStats((prev) =>
      recordSortieResult(prev, {
        score: snapshot.score,
        bombersInLine: snapshot.bombersInLine,
        starlinksDestroyed: snapshot.starlinksDestroyed,
        samsSuppressed: snapshot.samsSuppressed,
        distanceKm: snapshot.distanceKm,
      })
    );
  }, []);

  const defaultCraftTitle =
    craftType === 'drone'
      ? activeFaction.droneName
      : craftType === 'helicopter'
      ? activeFaction.helicopterName
      : craftType === 'airliner'
      ? airlinerBrand === 'airbus'
        ? 'Airbus A350-900 XWB'
        : 'Boeing 787-9 Dreamliner'
      : activeFaction.level1Jet;

  const activeCraftName = telemetry?.activeAircraftName ?? defaultCraftTitle;
  const activeCraftCategory = getCraftCategoryLabel(craftType);
  const activeCraftImage =
    craftType === 'helicopter'
      ? attackHeliImg
      : craftType === 'drone'
      ? stealthDroneImg
      : craftType === 'airliner'
      ? airlinerImg
      : fighterJetImg;

  const craftCards = useMemo(
    () => [
      {
        id: 'jet' as const,
        category: 'Fighter Jet',
        modelName: activeFaction.level1Jet,
        img: fighterJetImg,
      },
      {
        id: 'helicopter' as const,
        category: 'Attack Heli',
        modelName: activeFaction.helicopterName,
        img: attackHeliImg,
      },
      {
        id: 'drone' as const,
        category: 'Stealth Drone',
        modelName: activeFaction.droneName,
        img: stealthDroneImg,
      },
      {
        id: 'airliner' as const,
        category: 'Airliner',
        modelName: airlinerBrand === 'airbus' ? 'Airbus A350-900' : 'Boeing 787-9',
        img: airlinerImg,
      },
    ],
    [activeFaction, airlinerBrand]
  );

  const fuelPct = Math.round(telemetry?.fuelPct ?? 100);
  const altPct = Math.min(100, Math.round(((telemetry?.altitudeKm ?? 10) / 78) * 100));
  const spdPct = Math.min(100, Math.round(((telemetry?.speedKmh ?? 950) / 2200) * 100));
  const integrity = telemetry?.integrity ?? 8;
  const maxIntegrity = telemetry?.maxIntegrity ?? 8;
  const TimeIcon = timeOfDayMode === 'sunset' ? Sunrise : timeOfDayMode === 'day' ? Sun : Moon;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#050912] text-slate-100 select-none">
      {/* Full-Viewport 4K 3D Earth Sphere */}
      <EarthSnakeCanvas
        status={status}
        factionId={factionId}
        missionId={missionId}
        craftType={craftType}
        airlinerBrand={airlinerBrand}
        timeOfDayMode={timeOfDayMode}
        graceActive={graceSecLeft > 0 || freestyleSafe}
        mouseSteerEnabled={mouseSteerEnabled}
        controlMode={controlMode}
        cameraMode={cameraMode}
        speedMultiplier={speedMultiplier}
        originCoords={originCoords}
        liveGpsCoords={null}
        steerInputRef={steerInputRef}
        climbInputRef={climbInputRef}
        boostRef={boostRef}
        cannonFireRef={cannonFireRef}
        hoverRef={hoverRef}
        resetSignal={resetSignal}
        orbitalStrikeSignal={orbitalStrikeSignal}
        groundAttackSignal={groundAttackSignal}
        asatFireSignal={asatFireSignal}
        rollSignal={rollSignal}
        bombDropSignal={bombDropSignal}
        callEscortSignal={callEscortSignal}
        clearWaypointSignal={clearWaypointSignal}
        onTelemetry={setTelemetry}
        onBeaconCaptured={handleBeaconCaptured}
        onLevelUp={handleLevelUp}
        onTierDowngrade={handleTierDowngrade}
        onBaseRepaired={handleBaseRepaired}
        onNavalDestroyed={handleNavalDestroyed}
        onEscortRefuel={handleEscortRefuel}
        onJoystickVisual={setJoystickVisual}
        onSamHit={handleSamHit}
        onSamSuppressed={handleSamSuppressed}
        onDebrisHit={handleDebrisHit}
        onStarlinkDestroyed={handleStarlinkDestroyed}
        onRescuePickup={handleRescuePickup}
        onRescueComplete={handleRescueComplete}
        onSupplyCollected={handleSupplyCollected}
        onFriendlyFireWarning={handleFriendlyFireWarning}
        onMissionComplete={handleMissionComplete}
        onWasted={handleWasted}
      />

      {/* Mouse Flight Center Aim Crosshair */}
      {status === 'playing' && mouseSteerEnabled && cameraMode === 'follow' && !cleanViewMode && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative h-7 w-7 opacity-45">
            <span className="absolute left-1/2 top-0 h-2 w-px -translate-x-1/2 bg-cyan-300" />
            <span className="absolute left-1/2 bottom-0 h-2 w-px -translate-x-1/2 bg-cyan-300" />
            <span className="absolute top-1/2 left-0 h-px w-2 -translate-y-1/2 bg-cyan-300" />
            <span className="absolute top-1/2 right-0 h-px w-2 -translate-y-1/2 bg-cyan-300" />
          </div>
        </div>
      )}

      {/* Screen-space Near-Space ASAT Target Bracket */}
      {status === 'playing' && telemetry?.asatBracket?.visible && (
        <div
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${telemetry.asatBracket.xPct}%`,
            top: `${telemetry.asatBracket.yPct}%`,
          }}
        >
          <div className="relative h-12 w-12">
            <span className="absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-amber-400" />
            <span className="absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-amber-400" />
            <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-amber-400" />
            <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-amber-400" />
          </div>
          <div className="mt-1 text-center font-mono text-[10px] font-bold text-amber-300 bg-[#050912]/90 px-1.5 py-0.5 rounded whitespace-nowrap">
            ASAT · F
          </div>
        </div>
      )}

      {/* Air Traffic Callsigns */}
      {status === 'playing' &&
        !cleanViewMode &&
        telemetry?.airTrafficLabels?.map((label) => (
          <div
            key={label.id}
            className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-full pb-2"
            style={{ left: `${label.xPct}%`, top: `${label.yPct}%` }}
          >
            <div
              className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${
                label.isRare
                  ? 'border-amber-400/75 bg-[#080E1A]/90 text-amber-300'
                  : 'border-cyan-400/45 bg-[#080E1A]/85 text-cyan-200'
              }`}
            >
              {label.callsign}
            </div>
          </div>
        ))}

      {/* Top Header: Idle Craft Identity OR Arcade Flight Dashboard */}
      {status === 'idle' ? (
        <header className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-10 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/12 bg-[#070C18]/92 px-3.5 py-2 shadow-xl">
            <FactionFlag faction={factionId} className="w-7 h-4.5 border border-white/25 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                {defaultCraftTitle}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-300">
                {activeCraftCategory} · {activeFaction.shortName}
                {careerStats.bestScore > 0 ? ` · BEST ${careerStats.bestScore.toLocaleString()}` : ''}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleLightingMode}
              aria-label="Lighting"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-[#070C18]/92 px-3 text-xs font-semibold text-amber-300 hover:border-amber-400/60"
            >
              <TimeIcon className="h-4 w-4" />
              <span className="capitalize">{timeOfDayMode}</span>
            </button>
            <button
              type="button"
              onClick={() => setSoundboardOpen((v) => !v)}
              aria-label="Audio and Soundboard"
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                soundboardOpen
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/12 bg-[#070C18]/92 text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span className="hidden sm:inline">Audio</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#070C18]/92 text-slate-300 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </header>
      ) : (
        <header className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-10 flex flex-wrap items-start justify-between gap-2">
          {/* Top-Left Minimalist Powerful Arcade Dashboard */}
          <div className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-white/12 bg-[#070C18]/92 px-3.5 py-2.5 shadow-2xl min-w-[270px] sm:min-w-[330px]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FactionFlag faction={factionId} className="w-6 h-4 border border-white/25 shrink-0" />
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                    {activeCraftName}
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-300">
                    {activeCraftCategory} · {activeFaction.shortName}
                    {hoverActive ? ' · HOVER' : ''}
                  </div>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-[9px] uppercase tracking-widest text-slate-400">SCORE</div>
                <div className="text-sm font-extrabold text-amber-300">
                  {(telemetry?.score ?? 0).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Crisp High-Contrast Arcade Telemetry Bars */}
            <div className="grid grid-cols-4 gap-2 text-[10px] font-mono tabular-nums">
              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>ALT</span>
                  <strong className={telemetry?.radarClear ? 'text-emerald-300' : 'text-white'}>
                    {telemetry?.altitudeKm ?? 10}k
                  </strong>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${altPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>SPD</span>
                  <strong className="text-sky-200">{telemetry?.speedKmh ?? 950}</strong>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-sky-400 transition-all duration-150" style={{ width: `${spdPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>FUEL</span>
                  <strong
                    className={
                      telemetry?.escortRefueling
                        ? 'text-emerald-300'
                        : telemetry?.isGliding
                        ? 'text-rose-400'
                        : telemetry?.isLowFuel
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }
                  >
                    {fuelPct}%
                  </strong>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      telemetry?.isGliding
                        ? 'bg-rose-500'
                        : telemetry?.isLowFuel
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, fuelPct))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>ARMOR</span>
                  <strong className={integrity <= 2 ? 'text-rose-400' : 'text-cyan-200'}>
                    {integrity}/{maxIntegrity}
                  </strong>
                </div>
                <div className="grid grid-cols-8 gap-0.5 pt-0.5">
                  {Array.from({ length: maxIntegrity }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1 rounded-xs ${
                        idx < integrity
                          ? integrity <= 2
                            ? 'bg-rose-500'
                            : 'bg-cyan-400'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right Compact Target Bearing + Action Bar + Prominent Pause */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 rounded-xl border border-white/12 bg-[#070C18]/92 px-3 py-2 shadow-2xl">
              <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums pr-1">
                <Compass
                  className={`h-3.5 w-3.5 shrink-0 ${
                    telemetry?.hintBeamMode === 'refuel' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span className="font-sans font-semibold text-white truncate max-w-[125px] sm:max-w-[180px]">
                  {telemetry?.hintBeamMode === 'refuel'
                    ? `Refuel: ${telemetry?.nearestBaseName ?? 'Oil Field'}`
                    : telemetry?.target.name ?? 'Target'}
                </span>
                <span className="text-slate-300">
                  {telemetry ? `${telemetry.targetDistanceKm.toLocaleString()}km` : '—'}
                </span>
                {telemetry && (
                  <span className="hidden sm:inline text-cyan-300">
                    {compassLabel(telemetry.targetBearingDeg)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCallEscortSignal((n) => n + 1);
                  showBanner('ESCORT & TANKER INBOUND', 'oil');
                }}
                title="Call Friendly Escort & Refuel Tanker (T)"
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  telemetry?.escortActive
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-slate-900/80 text-slate-200 hover:border-emerald-400/60'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Escort (T)</span>
              </button>

              <button
                type="button"
                onClick={() => setMouseSteerEnabled((v) => !v)}
                title="Toggle Mouse Flight Control (M)"
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  mouseSteerEnabled
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-slate-900/80 text-slate-300'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Mouse (M)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFreestyleSafe((v) => !v);
                  if (graceSecLeft > 0) setGraceSecLeft(0);
                }}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  freestyleSafe || graceSecLeft > 0
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-slate-900/80 text-slate-300'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {freestyleSafe ? 'Safe' : graceSecLeft > 0 ? `${graceSecLeft}s` : 'Safe'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleLightingMode}
                aria-label="Cycle Lighting"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900/80 text-amber-300 hover:border-amber-400"
              >
                <TimeIcon className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCameraMode((m) => (m === 'follow' ? 'orbit' : 'follow'))}
                aria-label="Camera Mode"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                  cameraMode === 'orbit'
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-slate-900/80 text-slate-300'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setSoundboardOpen((v) => !v)}
                aria-label="Audio and Soundboard"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                  soundboardOpen
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/15 bg-slate-900/80 text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setCleanViewMode((v) => !v)}
                aria-label="Clean View"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900/80 text-slate-300 hover:text-white"
              >
                {cleanViewMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>

              {status === 'playing' && (
                <button
                  type="button"
                  onClick={() => setStatus('paused')}
                  aria-label="Pause Game"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-400/75 bg-amber-500/20 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
                >
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pause</span>
                </button>
              )}
            </div>

            {/* Single Priority Alert */}
            {telemetry?.samLockCity ? (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-rose-500/70 bg-rose-950/95 px-2.5 py-1 text-xs font-semibold text-rose-200 shadow-lg">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>SAM Lock: {telemetry.samLockCity} · Roll (R)</span>
              </div>
            ) : telemetry?.escortRefueling ? (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-emerald-400/80 bg-emerald-950/95 px-2.5 py-1 text-xs font-semibold text-emerald-200 shadow-lg">
                <Fuel className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>Tanker Refueling · Escort → {telemetry.escortBaseName ?? 'Allied Hub'}</span>
              </div>
            ) : telemetry?.carryingRescue ? (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-emerald-400/75 bg-emerald-950/95 px-2.5 py-1 text-xs font-semibold text-emerald-200 shadow-lg">
                <LifeBuoy className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>Rescue Aboard → {telemetry.nearestBaseName ?? 'Hub'}</span>
              </div>
            ) : telemetry?.isLowFuel ? (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-950/95 px-2.5 py-1 text-xs font-semibold text-amber-200 shadow-lg">
                <Fuel className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Low Fuel · Escort Inbound</span>
              </div>
            ) : telemetry?.starlinkLocked && telemetry.canShootStarlink ? (
              <div className="pointer-events-none flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-950/95 px-2.5 py-1 text-xs font-semibold text-amber-200 shadow-lg">
                <Satellite className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Satellite Locked · F</span>
              </div>
            ) : null}
          </div>
        </header>
      )}

      {/* Slim Corner Launch Bar on Idle with Clear Craft Thumbnails & Exact Names */}
      {status === 'idle' && (
        <div className="pointer-events-auto fixed bottom-3 left-3 right-3 sm:right-auto sm:bottom-5 sm:left-5 sm:w-[460px] z-20 rounded-2xl border border-white/12 bg-[#070C18]/92 p-3 shadow-2xl space-y-2.5">
          {/* Row 1: Direct Visual Flag Selector */}
          <div className="grid grid-cols-6 gap-1.5">
            {FACTION_LIST.map((f) => {
              const active = f.id === factionId;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleFactionChange(f.id)}
                  title={f.name}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-1.5 transition-all ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 ring-1 ring-cyan-400/40'
                      : 'border-white/10 bg-[#0D1526]/90 hover:border-white/30'
                  }`}
                >
                  <FactionFlag faction={f.id} className="w-7 h-4.5 border border-white/20" />
                  <span className="text-[10px] font-bold text-slate-200">{f.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Row 2: 4 Studio Craft Cards with Exact Model Names */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {craftCards.map((card) => {
              const selected = craftType === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setCraftType(card.id)}
                  className={`group overflow-hidden rounded-xl border text-left transition-all ${
                    selected
                      ? 'border-cyan-400 bg-cyan-500/18 ring-1 ring-cyan-400/45'
                      : 'border-white/10 bg-[#0D1526]/90 hover:border-white/30'
                  }`}
                >
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-950">
                    <img
                      src={card.img}
                      alt={card.modelName}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[9px] font-mono uppercase tracking-wider text-cyan-300">
                      {card.category}
                    </div>
                    <div className="text-[11px] font-bold text-white truncate">
                      {card.modelName}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {craftType === 'airliner' && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAirlinerBrand('boeing')}
                className={`h-8 rounded-lg border text-xs font-semibold ${
                  airlinerBrand === 'boeing'
                    ? 'border-sky-400 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-[#0D1526] text-slate-400'
                }`}
              >
                <Plane className="inline h-3.5 w-3.5 mr-1" />
                Boeing 787-9
              </button>
              <button
                type="button"
                onClick={() => setAirlinerBrand('airbus')}
                className={`h-8 rounded-lg border text-xs font-semibold ${
                  airlinerBrand === 'airbus'
                    ? 'border-cyan-400 bg-cyan-500/25 text-white'
                    : 'border-white/10 bg-[#0D1526] text-slate-400'
                }`}
              >
                <Plane className="inline h-3.5 w-3.5 mr-1" />
                Airbus A350-900
              </button>
            </div>
          )}

          {/* Row 3: Theater + Safe + Launch */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Theater"
              value={missionId}
              onChange={(e) => handleMissionChange(e.target.value as MissionId)}
              className="min-w-0 flex-1 h-10 rounded-xl border border-white/10 bg-[#0D1526] px-2.5 text-xs font-medium text-emerald-300 focus:border-emerald-400 focus:outline-none"
            >
              {MISSION_LIST.filter((m) => m.id !== 'custom').map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setFreestyleSafe((v) => !v)}
              className={`inline-flex h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold whitespace-nowrap ${
                freestyleSafe
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/12 bg-[#0D1526] text-slate-300'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Safe</span>
            </button>

            <button
              type="button"
              onClick={handleLaunchOrResume}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Fly</span>
            </button>
          </div>
        </div>
      )}

      {/* Virtual Dual-Finger / Swipe Gesture Joystick Feedback (No Button Clutter) */}
      {status === 'playing' && joystickVisual?.active && (
        <div
          className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${joystickVisual.originX}px`, top: `${joystickVisual.originY}px` }}
        >
          <div
            className={`relative h-28 w-28 rounded-full border-2 ${
              joystickVisual.boost
                ? 'border-amber-400/80 bg-amber-500/12'
                : 'border-cyan-400/60 bg-cyan-500/10'
            }`}
          >
            <span
              className={`absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                joystickVisual.boost
                  ? 'border-amber-300 bg-amber-400/70'
                  : 'border-cyan-200 bg-cyan-400/65'
              }`}
              style={{
                transform: `translate(calc(-50% + ${joystickVisual.dx}px), calc(-50% + ${joystickVisual.dy}px))`,
              }}
            />
          </div>
        </div>
      )}

      {/* Brief Toast Alert */}
      {alertBanner && (
        <div
          className={`pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-lg border px-3.5 py-1 text-xs font-semibold shadow-lg whitespace-nowrap ${
            alertBanner.tone === 'sam'
              ? 'border-rose-500/70 bg-rose-950/95 text-rose-200'
              : alertBanner.tone === 'levelup'
              ? 'border-amber-400/70 bg-amber-950/95 text-amber-200'
              : alertBanner.tone === 'asat'
              ? 'border-orange-400/70 bg-orange-950/95 text-orange-200'
              : alertBanner.tone === 'starlink'
              ? 'border-cyan-400/70 bg-cyan-950/95 text-cyan-200'
              : 'border-emerald-500/50 bg-[#0B1220]/95 text-emerald-300'
          }`}
        >
          {alertBanner.text}
        </div>
      )}

      {/* Corner RWR Radar Scope */}
      {(status === 'playing' || status === 'paused') && !cleanViewMode && (
        <div className="pointer-events-none fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-10">
          <RwrRadar radar={telemetry?.radar} samLockActive={Boolean(telemetry?.samLockCity)} />
        </div>
      )}

      {/* Audio, Soundtrack & Interactive Soundboard Drawer */}
      {soundboardOpen && (
        <div className="pointer-events-auto fixed top-20 right-3 sm:right-5 z-30 w-[320px] sm:w-[360px] rounded-2xl border border-white/15 bg-[#070C18]/96 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 text-cyan-400" />
              <h3 className="font-display text-sm font-bold text-white">Soundtrack & Soundboard</h3>
            </div>
            <button
              type="button"
              onClick={() => setSoundboardOpen(false)}
              aria-label="Close Soundboard"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleToggleMusic}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                !musicMuted && !muted
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/10 bg-[#0D1526] text-slate-400'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span>Music</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                !muted
                  ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/10 bg-[#0D1526] text-slate-400'
              }`}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>SFX</span>
            </button>

            <button
              type="button"
              onClick={handleToggleHaptics}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                hapticsEnabled
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-[#0D1526] text-slate-400'
              }`}
            >
              <Vibrate className="h-3.5 w-3.5" />
              <span>Haptics</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {SOUNDBOARD_PADS.map((pad) => (
              <button
                key={pad.id}
                type="button"
                onClick={() => {
                  pad.haptic();
                  soundEngine.playSoundboardClip(pad.id, factionId);
                }}
                className={`flex flex-col items-start rounded-xl border bg-[#0D1526] px-2.5 py-2 text-left transition-colors hover:bg-slate-800 ${pad.accent}`}
              >
                <span className="text-xs font-bold text-white">{pad.label}</span>
                <span className="text-[10px] font-mono opacity-80">{pad.keyHint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Paused / Mission Complete / Defeat Modal */}
      {(status === 'paused' || status === 'mission_complete' || status === 'wasted') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#03060D]/55">
          <div className="pointer-events-auto w-full max-w-lg rounded-2xl border border-white/15 bg-[#070C18]/96 p-5 shadow-2xl">
            {status === 'paused' && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={activeCraftImage}
                      alt={activeCraftName}
                      className="h-12 w-20 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FactionFlag faction={factionId} className="w-6 h-4 border border-slate-600 shrink-0" />
                        <h2 className="font-display text-xl font-bold text-white truncate">
                          {activeCraftName}
                        </h2>
                      </div>
                      <div className="text-xs font-mono text-cyan-300">
                        {activeCraftCategory} · PAUSED
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-white/10 bg-[#0D1526] p-3 text-[11px] font-mono text-slate-300 space-y-1.5">
                  <div>
                    <strong className="text-white">Flight:</strong> W/S or ↑/↓ Climb/Dive · A/D or ←/→ Bank · Shift Boost · Wheel Zoom/Alt
                  </div>
                  <div>
                    <strong className="text-white">Mouse & Pad:</strong> Mouse Steer (M) · LMB Vulcan · RMB Missile · Mid-Drag Orbit · Gamepad Ready
                  </div>
                  <div>
                    <strong className="text-white">Combat & Support:</strong> Space/C Cannon · G Missile · B Bomb · R Roll · E Wing · T Escort/Refuel
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleMusic}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                      !musicMuted && !muted
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-[#0D1526] text-slate-300'
                    }`}
                  >
                    <Music className="h-3.5 w-3.5" />
                    <span>{musicMuted ? 'Music Off' : 'Music On'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMouseSteerEnabled((v) => !v)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                      mouseSteerEnabled
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                        : 'border-white/10 bg-[#0D1526] text-slate-300'
                    }`}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    <span>{mouseSteerEnabled ? 'Mouse Aim On' : 'Mouse Aim Off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundboardOpen((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-[#0D1526] px-3 text-xs font-semibold text-slate-200 hover:border-cyan-400/60"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Soundboard</span>
                  </button>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSignal((n) => n + 1);
                      setStatus('idle');
                    }}
                    className="h-10 rounded-xl border border-white/10 bg-[#0D1526] px-3.5 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Menu
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 px-3.5 text-xs font-medium text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLaunchOrResume}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Resume</span>
                  </button>
                </div>
              </>
            )}

            {status === 'mission_complete' && finalStats && (
              <>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <Award className="h-4 w-4" />
                    <span>{activeMission.name}</span>
                  </span>
                  <FactionFlag faction={factionId} className="w-7 h-4.5 border border-slate-600" />
                </div>
                <h2 className="mt-2 font-display text-3xl font-bold text-emerald-300">
                  MISSION COMPLETE
                </h2>
                <div className="mt-1 text-xs font-mono text-cyan-300">{finalStats.activeAircraftName}</div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-[#0D1526] p-3 font-mono tabular-nums text-center">
                  <div>
                    <div className="text-[11px] text-slate-400">Score</div>
                    <div className="text-lg font-bold text-amber-400">
                      {finalStats.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Targets</div>
                    <div className="text-lg font-bold text-cyan-300">
                      {finalStats.samsSuppressed + finalStats.navalDestroyed}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Distance</div>
                    <div className="text-lg font-semibold text-emerald-400">
                      {finalStats.distanceKm.toLocaleString()}km
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFinalStats(null);
                      setStatus('playing');
                    }}
                    className="h-10 rounded-xl border border-white/10 bg-slate-800 px-3.5 text-xs font-medium text-slate-200"
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="h-10 rounded-xl border border-white/10 bg-slate-800 px-3.5 text-xs font-medium text-slate-200"
                  >
                    Replay
                  </button>
                  {activeMission.nextMissionId && (
                    <button
                      type="button"
                      onClick={handleAdvanceCampaign}
                      className="inline-flex h-10 items-center gap-1 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </>
            )}

            {status === 'wasted' && finalStats && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-400">Sortie Down</span>
                  <FactionFlag faction={factionId} className="w-7 h-4.5 border border-slate-600" />
                </div>
                <h2 className="mt-2 font-display text-3xl font-extrabold text-rose-500">
                  SORTIE LOST
                </h2>
                <div className="mt-1 text-xs font-mono text-cyan-300">{finalStats.activeAircraftName}</div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-[#0D1526] p-3 font-mono tabular-nums text-center">
                  <div>
                    <div className="text-[11px] text-slate-400">Score</div>
                    <div className="text-lg font-bold text-amber-400">
                      {finalStats.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Beacons</div>
                    <div className="text-lg font-bold text-emerald-400">
                      {finalStats.beaconsCollected}/{finalStats.missionGoalCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Distance</div>
                    <div className="text-lg font-semibold text-slate-200">
                      {finalStats.distanceKm.toLocaleString()}km
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSignal((n) => n + 1);
                      setStatus('idle');
                    }}
                    className="h-10 rounded-xl border border-white/10 bg-[#0D1526] px-4 text-xs font-medium text-slate-200"
                  >
                    Menu
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-500 px-5 text-sm font-semibold text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Redeploy</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
