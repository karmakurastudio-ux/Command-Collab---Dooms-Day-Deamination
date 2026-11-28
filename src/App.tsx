import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  Fuel,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Navigation,
  Palette,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Satellite,
  Share2,
  Shield,
  Smartphone,
  Target,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  EarthSnakeCanvas,
  type CameraMode,
  type ControlMode,
  type GameStatus,
  type TelemetrySnapshot,
} from './components/EarthSnakeCanvas';
import { CommsSidebar } from './components/CommsSidebar';
import { FactionFlag } from './components/FactionFlag';
import { RwrRadar } from './components/RwrRadar';
import {
  FACTIONS,
  FACTION_LIST,
  getCommanderCallout,
  type FactionId,
} from './geo/factions';
import { MISSIONS, MISSION_LIST, type MissionId } from './geo/missions';
import { formatCoord, getFriendlyCities, type WorldLocation } from './geo/worldData';
import { soundEngine } from './audio/soundEngine';
import {
  BADGE_LIST,
  BADGES,
  CONTRAIL_LIST,
  LIVERY_LIST,
  type BadgeId,
  type ContrailId,
  type LiveryId,
} from './cosmetics/cosmetics';
import {
  loadCareerStats,
  loadCosmeticPrefs,
  recordSortieResult,
  saveCareerStats,
  saveCosmeticPrefs,
  type CareerStats,
  type CosmeticLoadoutPrefs,
} from './storage/careerStore';
import {
  saveCommanderCloudState,
  signInWithGoogleCommander,
  signOutCommander,
  subscribeCommanderAuth,
  syncAndLoadCommanderProfile,
} from './firebase/commanderCloud';
import {
  SQUAD_ROLE_LIST,
  SQUAD_ROLES,
  WAR_ROOM_PRESETS,
  type ChatMessage,
  type RtcSignalPayload,
  type SquadRoleId,
} from './multiplayer/types';
import { useWarRoomSocket } from './multiplayer/useWarRoomSocket';

function compassLabel(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

export default function App() {
  const [status, setStatus] = useState<GameStatus>('idle');
  const [factionId, setFactionId] = useState<FactionId>('usa');
  const [missionId, setMissionId] = useState<MissionId>('home');
  const [controlMode, setControlMode] = useState<ControlMode>('arcade');
  const [cameraMode, setCameraMode] = useState<CameraMode>('follow');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [orbitalStrikeSignal, setOrbitalStrikeSignal] = useState<number>(0);
  const [groundAttackSignal, setGroundAttackSignal] = useState<number>(0);
  const [asatFireSignal, setAsatFireSignal] = useState<number>(0);

  const activeFaction = FACTIONS[factionId];
  const activeMission = MISSIONS[missionId];
  const factionCities = useMemo(() => getFriendlyCities(factionId), [factionId]);

  // Geolocation state
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number }>({
    lat: 37.7749,
    lng: -122.4194,
  });
  const [selectedCityId, setSelectedCityId] = useState<string>('sf');
  const [liveGpsCoords, setLiveGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'locked' | 'unavailable'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string>('Base: San Francisco');
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);

  const [playMode, setPlayMode] = useState<'solo' | 'multiplayer'>('multiplayer');
  const [cosmetics, setCosmetics] = useState<CosmeticLoadoutPrefs>(() => loadCosmeticPrefs());
  const [cosmeticTab, setCosmeticTab] = useState<'livery' | 'contrail' | 'badge'>('livery');
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [aiRadioEnabled, setAiRadioEnabled] = useState<boolean>(false);
  const [aiRadioNote, setAiRadioNote] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [finalStats, setFinalStats] = useState<TelemetrySnapshot | null>(null);
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [tiltEnabled, setTiltEnabled] = useState<boolean>(false);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [commanderCallout, setCommanderCallout] = useState<string>(() =>
    getCommanderCallout('usa', 'launch')
  );
  const [alertBanner, setAlertBanner] = useState<{
    text: string;
    tone: 'oil' | 'sam' | 'levelup' | 'starlink' | 'asat';
  } | null>(null);

  // Multiplayer War Room, Squad Role & Comms Sidebar State
  const [callsign, setCallsign] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('skysnake_callsign_v1');
      if (saved && saved.trim()) return saved.trim().slice(0, 22);
    } catch {
      // Ignore storage error
    }
    return `EAGLE-${Math.floor(10 + Math.random() * 89)}`;
  });
  const [roomId, setRoomId] = useState<string>('global-alpha');
  const [squadRole, setSquadRole] = useState<SquadRoleId>('strike');
  const [commsOpen, setCommsOpen] = useState<boolean>(false);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [rtcSignalQueue, setRtcSignalQueue] = useState<
    { fromId: string; payload: RtcSignalPayload }[]
  >([]);
  const prevMsgCountRef = useRef<number>(0);

  const latestSyncRef = useRef({
    callsign,
    factionId,
    cosmetics,
    careerStats,
  });
  latestSyncRef.current = {
    callsign,
    factionId,
    cosmetics,
    careerStats,
  };

  useEffect(() => {
    const unsubscribe = subscribeCommanderAuth(async (user) => {
      setCloudUser(user);
      if (!user) return;
      try {
        const snap = latestSyncRef.current;
        const merged = await syncAndLoadCommanderProfile(user, {
          callsign: snap.callsign,
          displayName: user.displayName || snap.callsign,
          preferredFaction: snap.factionId,
          activeLiveryId: snap.cosmetics.activeLiveryId,
          activeContrailId: snap.cosmetics.activeContrailId,
          activeBadgeId: snap.cosmetics.activeBadgeId,
          careerStats: snap.careerStats,
        });
        setCareerStats(merged.careerStats);
        saveCareerStats(merged.careerStats);
        const nextCosmetics: CosmeticLoadoutPrefs = {
          activeLiveryId: merged.activeLiveryId,
          activeContrailId: merged.activeContrailId,
          activeBadgeId: merged.activeBadgeId,
        };
        setCosmetics(nextCosmetics);
        saveCosmeticPrefs(nextCosmetics);
        if (merged.callsign) {
          setCallsign(merged.callsign);
          try {
            localStorage.setItem('skysnake_callsign_v1', merged.callsign);
          } catch {
            // Ignore local storage failure
          }
        }
        setCloudNotice('Cloud Commander profile synced');
      } catch (err) {
        setCloudNotice(
          err instanceof Error
            ? 'Cloud sync notice: check connection or permissions.'
            : 'Cloud sync unavailable; playing with local profile.'
        );
      }
    });
    return unsubscribe;
  }, []);

  const persistCloudIfSignedIn = useCallback(
    async (
      nextCareer: CareerStats,
      nextCosmetics: CosmeticLoadoutPrefs,
      nextCallsign: string,
      nextFaction: FactionId
    ) => {
      if (!cloudUser) return;
      try {
        await saveCommanderCloudState(cloudUser, {
          callsign: nextCallsign,
          displayName: cloudUser.displayName || nextCallsign,
          preferredFaction: nextFaction,
          activeLiveryId: nextCosmetics.activeLiveryId,
          activeContrailId: nextCosmetics.activeContrailId,
          activeBadgeId: nextCosmetics.activeBadgeId,
          careerStats: nextCareer,
        });
      } catch {
        setCloudNotice('Cloud save deferred — local progress saved.');
      }
    },
    [cloudUser]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setCloudNotice(null);
    try {
      await signInWithGoogleCommander();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('popup-closed-by-user')) {
        setCloudNotice('Sign-in cancelled — continuing as guest pilot.');
      } else {
        setCloudNotice('Google Sign-In unavailable right now — continuing as guest.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutCommander();
      setCloudNotice('Signed out — playing as guest pilot.');
    } catch {
      setCloudNotice('Could not sign out cleanly.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const requestAiCommanderLine = useCallback(
    async (
      event: string,
      detail?: string,
      overrideFaction?: FactionId,
      overrideMission?: MissionId,
      snapOverride?: TelemetrySnapshot | null
    ) => {
      if (!aiRadioEnabled) return;
      const f = FACTIONS[overrideFaction ?? factionId];
      const m = MISSIONS[overrideMission ?? missionId];
      const snap = snapOverride ?? telemetry;
      try {
        const res = await fetch('/api/commander-radio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commanderCallsign: f.commanderCallsign,
            factionName: f.name,
            missionName: m.name,
            event,
            detail: detail || '',
            territory: snap?.territory || 'Global Airspace',
            beaconsCollected: snap?.beaconsCollected ?? 0,
            targetCount: snap?.missionGoalCount ?? m.targetCount,
            bombersInLine: snap?.bombersInLine ?? 0,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok) {
          setAiRadioNote(data.error || 'AI Commander Radio unavailable.');
          return;
        }
        if (data.text) {
          setAiRadioNote(null);
          setCommanderCallout(data.text);
        }
      } catch {
        setAiRadioNote('AI Commander Radio network error — using coalition comms.');
      }
    },
    [aiRadioEnabled, factionId, missionId, telemetry]
  );

  const steerInputRef = useRef<number>(0);
  const climbInputRef = useRef<number>(0);
  const boostRef = useRef<boolean>(false);
  const tiltZeroRef = useRef<number | null>(null);
  const keysHeldRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const watchIdRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const updateSteerFromKeys = useCallback(() => {
    const { left, right } = keysHeldRef.current;
    steerInputRef.current = (right ? 1 : 0) - (left ? 1 : 0);
  }, []);

  const updateClimbFromKeys = useCallback(() => {
    const { up, down } = keysHeldRef.current;
    climbInputRef.current = (up ? 1 : 0) - (down ? 1 : 0);
  }, []);

  const showBanner = useCallback(
    (text: string, tone: 'oil' | 'sam' | 'levelup' | 'starlink' | 'asat') => {
      setAlertBanner({ text, tone });
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => {
        setAlertBanner(null);
      }, 3100);
    },
    []
  );

  const handleCallsignChange = useCallback((next: string) => {
    const cleaned = next.slice(0, 22);
    setCallsign(cleaned);
    try {
      if (cleaned.trim()) localStorage.setItem('skysnake_callsign_v1', cleaned.trim());
    } catch {
      // Ignore storage failure
    }
  }, []);

  const handleSelectLivery = useCallback(
    (id: LiveryId) => {
      const next: CosmeticLoadoutPrefs = { ...cosmetics, activeLiveryId: id };
      setCosmetics(next);
      saveCosmeticPrefs(next);
      void persistCloudIfSignedIn(careerStats, next, callsign, factionId);
    },
    [cosmetics, careerStats, callsign, factionId, persistCloudIfSignedIn]
  );

  const handleSelectContrail = useCallback(
    (id: ContrailId) => {
      const next: CosmeticLoadoutPrefs = { ...cosmetics, activeContrailId: id };
      setCosmetics(next);
      saveCosmeticPrefs(next);
      void persistCloudIfSignedIn(careerStats, next, callsign, factionId);
    },
    [cosmetics, careerStats, callsign, factionId, persistCloudIfSignedIn]
  );

  const handleSelectBadge = useCallback(
    (id: BadgeId) => {
      const next: CosmeticLoadoutPrefs = { ...cosmetics, activeBadgeId: id };
      setCosmetics(next);
      saveCosmeticPrefs(next);
      void persistCloudIfSignedIn(careerStats, next, callsign, factionId);
    },
    [cosmetics, careerStats, callsign, factionId, persistCloudIfSignedIn]
  );

  const handleIncomingCallout = useCallback(
    (msg: ChatMessage) => {
      soundEngine.playRadioChirp();
      const shortFac = FACTIONS[msg.factionId].shortName;
      setCommanderCallout(`${msg.senderCallsign} (${shortFac}): ${msg.text}`);
      showBanner(`${msg.senderCallsign}: ${msg.text}`, 'starlink');
    },
    [showBanner]
  );

  const handleRtcSignal = useCallback((fromId: string, payload: RtcSignalPayload) => {
    setRtcSignalQueue((prev) => [...prev, { fromId, payload }]);
  }, []);

  const shiftRtcSignal = useCallback(() => {
    setRtcSignalQueue((prev) => prev.slice(1));
  }, []);

  const {
    connectionState,
    selfId,
    players: roomPlayers,
    remotePlayers,
    messages: chatMessages,
    roomSummaries,
    sendChatMessage,
    sendVoiceState,
    sendRtcSignal,
  } = useWarRoomSocket({
    enabled: playMode === 'multiplayer',
    roomId,
    callsign,
    factionId,
    role: squadRole,
    missionId,
    status,
    lat: telemetry?.lat ?? originCoords.lat,
    lng: telemetry?.lng ?? originCoords.lng,
    headingDeg: telemetry?.headingDeg ?? 45,
    altitudeKm: telemetry?.altitudeKm ?? 10,
    aircraftName: telemetry?.activeAircraftName ?? activeFaction.level1Jet,
    jetLevel: telemetry?.jetLevel ?? 1,
    onIncomingCallout: handleIncomingCallout,
    onRtcSignal: handleRtcSignal,
  });

  useEffect(() => {
    if (commsOpen) {
      setUnreadChatCount(0);
    } else if (chatMessages.length > prevMsgCountRef.current) {
      const added = chatMessages.length - prevMsgCountRef.current;
      setUnreadChatCount((c) => Math.min(99, c + added));
    }
    prevMsgCountRef.current = chatMessages.length;
  }, [chatMessages.length, commsOpen]);

  // Request live browser geolocation
  const requestGeolocation = useCallback((relaunchSortie: boolean = false) => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsMessage('Geolocation unavailable in this browser');
      return;
    }

    setGpsStatus('locating');
    setGpsMessage('Acquiring GPS fix...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLiveGpsCoords({ lat, lng });
        setOriginCoords({ lat, lng });
        setSelectedCityId('gps');
        setMissionId('home');
        setGpsAccuracyM(Math.round(pos.coords.accuracy));
        setGpsStatus('locked');
        setGpsMessage(`GPS Locked · ${formatCoord(lat, 'N', 'S')}, ${formatCoord(lng, 'E', 'W')}`);
        soundEngine.playGpsLock();
        if (relaunchSortie) {
          setResetSignal((n) => n + 1);
        }
      },
      (err) => {
        setGpsStatus('unavailable');
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission declined · Using allied base'
            : 'GPS signal unavailable · Using allied base';
        setGpsMessage(reason);
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 15000,
      }
    );

    if (watchIdRef.current === null) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setLiveGpsCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setGpsAccuracyM(Math.round(pos.coords.accuracy));
          setGpsStatus('locked');
        },
        () => {},
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
        }
      );
    }
  }, []);

  useEffect(() => {
    if ('permissions' in navigator && 'geolocation' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (perm.state === 'granted') {
            requestGeolocation(true);
          }
        })
        .catch(() => {});
    }
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [requestGeolocation]);

  const triggerOrbitalStrike = useCallback(() => {
    setOrbitalStrikeSignal((n) => n + 1);
  }, []);

  const triggerGroundAttack = useCallback(() => {
    setGroundAttackSignal((n) => n + 1);
  }, []);

  const triggerAsatFire = useCallback(() => {
    setAsatFireSignal((n) => n + 1);
  }, []);

  const handleToggleTilt = useCallback(async () => {
    if (tiltEnabled) {
      setTiltEnabled(false);
      tiltZeroRef.current = null;
      steerInputRef.current = 0;
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      showBanner('Tilt steering requires a device orientation sensor', 'starlink');
      return;
    }
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient.requestPermission === 'function') {
      try {
        const perm = await devOrient.requestPermission();
        if (perm !== 'granted') {
          showBanner('Motion sensor permission declined · Use touch or keys', 'sam');
          return;
        }
      } catch {
        showBanner('Motion sensor permission unavailable on this device', 'sam');
        return;
      }
    }
    tiltZeroRef.current = null;
    setTiltEnabled(true);
    showBanner('Tilt steering active · Hold device comfortably to fly', 'starlink');
  }, [tiltEnabled, showBanner]);

  const handleRecenterTilt = useCallback(() => {
    tiltZeroRef.current = null;
    showBanner('Tilt neutral angle recentered', 'starlink');
  }, [showBanner]);

  useEffect(() => {
    if (!tiltEnabled || status !== 'playing') return;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (keysHeldRef.current.left || keysHeldRef.current.right) return;
      const angle = window.screen?.orientation?.angle ?? 0;
      let rawRoll = 0;
      if (angle === 90) rawRoll = e.beta ?? 0;
      else if (angle === -90 || angle === 270) rawRoll = -(e.beta ?? 0);
      else if (angle === 180) rawRoll = -(e.gamma ?? 0);
      else rawRoll = e.gamma ?? 0;

      if (tiltZeroRef.current === null) {
        tiltZeroRef.current = rawRoll;
      }
      const delta = rawRoll - tiltZeroRef.current;
      const deadzone = 4;
      if (Math.abs(delta) <= deadzone) {
        steerInputRef.current = 0;
        return;
      }
      const signed = delta > 0 ? delta - deadzone : delta + deadzone;
      steerInputRef.current = Math.max(-1, Math.min(1, signed / 24));
    };

    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      if (!keysHeldRef.current.left && !keysHeldRef.current.right) {
        steerInputRef.current = 0;
      }
    };
  }, [tiltEnabled, status]);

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
        case 'KeyQ':
        case 'PageUp':
          keysHeldRef.current.up = true;
          updateClimbFromKeys();
          break;
        case 'KeyZ':
        case 'PageDown':
          keysHeldRef.current.down = true;
          updateClimbFromKeys();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'ShiftLeft':
        case 'ShiftRight':
          boostRef.current = true;
          break;
        case 'KeyE':
          setOrbitalStrikeSignal((n) => n + 1);
          break;
        case 'KeyG':
          setGroundAttackSignal((n) => n + 1);
          break;
        case 'KeyF':
          setAsatFireSignal((n) => n + 1);
          break;
        case 'Space':
          e.preventDefault();
          setStatus((prev) => {
            if (prev === 'playing') return 'paused';
            if (prev === 'paused' || prev === 'idle') return 'playing';
            return prev;
          });
          break;
        case 'KeyH':
          setDockCollapsed((prev) => !prev);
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
        case 'KeyQ':
        case 'PageUp':
          keysHeldRef.current.up = false;
          updateClimbFromKeys();
          break;
        case 'KeyZ':
        case 'PageDown':
          keysHeldRef.current.down = false;
          updateClimbFromKeys();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'ShiftLeft':
        case 'ShiftRight':
          boostRef.current = false;
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [updateSteerFromKeys, updateClimbFromKeys]);

  const handleFactionChange = (nextFaction: FactionId) => {
    setFactionId(nextFaction);
    setFinalStats(null);
    const nextCities = getFriendlyCities(nextFaction);
    if (selectedCityId !== 'gps' || !liveGpsCoords) {
      const homeCity = nextCities[0];
      if (homeCity) {
        setSelectedCityId(homeCity.id);
        setOriginCoords({ lat: homeCity.lat, lng: homeCity.lng });
        setGpsMessage(`Base: ${homeCity.name}, ${homeCity.country}`);
      }
    }
    setResetSignal((n) => n + 1);
  };

  const handleMissionChange = (nextMission: MissionId) => {
    setMissionId(nextMission);
    setFinalStats(null);
    setResetSignal((n) => n + 1);
  };

  const handleCityChange = (cityId: string) => {
    setSelectedCityId(cityId);
    if (cityId === 'gps' && liveGpsCoords) {
      setOriginCoords(liveGpsCoords);
      setGpsMessage(
        `GPS Locked · ${formatCoord(liveGpsCoords.lat, 'N', 'S')}, ${formatCoord(liveGpsCoords.lng, 'E', 'W')}`
      );
      setResetSignal((n) => n + 1);
      return;
    }
    const found = factionCities.find((c) => c.id === cityId) ?? getFriendlyCities(factionId)[0];
    if (found) {
      setOriginCoords({ lat: found.lat, lng: found.lng });
      setGpsMessage(`Base: ${found.name}, ${found.country}`);
      setResetSignal((n) => n + 1);
    }
  };

  const handleStartOrResume = () => {
    if (status === 'wasted') {
      setFinalStats(null);
      setResetSignal((n) => n + 1);
    }
    if (status === 'idle' || status === 'wasted') {
      setCommanderCallout(getCommanderCallout(factionId, 'launch', MISSIONS[missionId].name));
      void requestAiCommanderLine('launch', MISSIONS[missionId].name);
    }
    setStatus('playing');
  };

  const handleContinueEndless = () => {
    setFinalStats(null);
    setStatus('playing');
  };

  const handleRestart = () => {
    setFinalStats(null);
    setResetSignal((n) => n + 1);
    setCommanderCallout(getCommanderCallout(factionId, 'launch', MISSIONS[missionId].name));
    void requestAiCommanderLine('launch', MISSIONS[missionId].name);
    setStatus('playing');
  };

  const handleAdvanceCampaignMission = () => {
    const nextId = activeMission.nextMissionId;
    if (!nextId) return;
    setMissionId(nextId);
    setFinalStats(null);
    setResetSignal((n) => n + 1);
    setCommanderCallout(getCommanderCallout(factionId, 'launch', MISSIONS[nextId].name));
    void requestAiCommanderLine('launch', MISSIONS[nextId].name, factionId, nextId);
    setStatus('playing');
  };

  const handleCopyRunSummary = useCallback(async (snapshot: TelemetrySnapshot, won: boolean) => {
    const faction = FACTIONS[factionId];
    const mission = MISSIONS[missionId];
    const sectorsOverflown =
      snapshot.countriesVisited.length > 0
        ? snapshot.countriesVisited.slice(0, 6).join(', ')
        : snapshot.territory;
    const summaryText = [
      `SkySnake: Operation Global Horizon — ${won ? 'MISSION COMPLETED' : 'SORTIE LOST'}`,
      `Commander: ${faction.commanderTitle} (${faction.name}) · ${snapshot.activeAircraftName}`,
      `Theater: ${mission.shortLabel} (${mission.storyPhase})`,
      `Influence: ${snapshot.score.toLocaleString()} | Objectives: ${snapshot.beaconsCollected}/${snapshot.missionGoalCount} | Escort Wing: ${snapshot.bombersInLine}x ${faction.bomberName}`,
      `SAMs Suppressed: ${snapshot.samsSuppressed} | Starlinks Hit: ${snapshot.starlinksDestroyed} | Distance: ${snapshot.distanceKm.toLocaleString()} km`,
      `Airspace Traversed: ${sectorsOverflown}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2400);
    } catch {
      showBanner('Summary ready — clipboard permission unavailable in this view', 'starlink');
    }
  }, [factionId, missionId, showBanner]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleBeaconCaptured = useCallback(
    (loc: WorldLocation, total: number) => {
      setCommanderCallout(getCommanderCallout(factionId, 'capture', loc.name));
      showBanner(
        `Secured ${FACTIONS[factionId].resourceName}: ${loc.name} (${total}/${MISSIONS[missionId].targetCount}) · +1 Armor`,
        'oil'
      );
    },
    [factionId, missionId, showBanner]
  );

  const handleLevelUp = useCallback(
    (newLevel: 2 | 3, aircraftTitle: string) => {
      setCommanderCallout(getCommanderCallout(factionId, 'levelup', aircraftTitle));
      void requestAiCommanderLine('levelup', aircraftTitle);
      showBanner(
        `TIER ${newLevel} CLEARANCE: ${aircraftTitle} · Escort Wing Bonus & Speed Boost`,
        'levelup'
      );
    },
    [factionId, showBanner, requestAiCommanderLine]
  );

  const handleSamHit = useCallback(
    (cityName: string, samName: string, remaining: number) => {
      setCommanderCallout(getCommanderCallout(factionId, 'sam_lock', cityName));
      showBanner(`${samName} Hit from ${cityName} · Armor ${remaining}/5`, 'sam');
    },
    [factionId, showBanner]
  );

  const handleSamSuppressed = useCallback(
    (cityName: string) => {
      setCommanderCallout(getCommanderCallout(factionId, 'sam_suppressed', cityName));
      void requestAiCommanderLine('sam_suppressed', cityName);
      showBanner(`${cityName} SAM Radar Suppressed — Air Corridor Open`, 'starlink');
    },
    [factionId, showBanner, requestAiCommanderLine]
  );

  const handleStarlinkDestroyed = useCallback(
    (totalDestroyed: number) => {
      setCommanderCallout(getCommanderCallout(factionId, 'asat_kill'));
      void requestAiCommanderLine('asat_kill', `Satellite #${totalDestroyed}`);
      showBanner(
        `Starlink Satellite Destroyed (#${totalDestroyed}) · +250 Influence · Escort Wing +1`,
        'asat'
      );
    },
    [factionId, showBanner, requestAiCommanderLine]
  );

  const handleDebrisHit = useCallback(
    (remaining: number) => {
      showBanner(`Kessler Orbital Debris Impact · Armor ${remaining}/5`, 'asat');
    },
    [showBanner]
  );

  const handleMissionComplete = useCallback(
    (snapshot: TelemetrySnapshot) => {
      setCommanderCallout(getCommanderCallout(factionId, 'victory'));
      void requestAiCommanderLine('victory', MISSIONS[missionId].name, factionId, missionId, snapshot);
      setStatus('mission_complete');
      setFinalStats(snapshot);
      setCareerStats((prev) => {
        const next = recordSortieResult(prev, {
          score: snapshot.score,
          bombersInLine: snapshot.bombersInLine,
          starlinksDestroyed: snapshot.starlinksDestroyed,
          samsSuppressed: snapshot.samsSuppressed,
          distanceKm: snapshot.distanceKm,
          completedMissionId: missionId,
        });
        void persistCloudIfSignedIn(next, cosmetics, callsign, factionId);
        return next;
      });
    },
    [factionId, missionId, cosmetics, callsign, persistCloudIfSignedIn, requestAiCommanderLine]
  );

  const handleWasted = useCallback(
    (snapshot: TelemetrySnapshot) => {
      setCommanderCallout(getCommanderCallout(factionId, 'defeat'));
      void requestAiCommanderLine('defeat', snapshot.territory, factionId, missionId, snapshot);
      setStatus('wasted');
      setFinalStats(snapshot);
      setCareerStats((prev) => {
        const next = recordSortieResult(prev, {
          score: snapshot.score,
          bombersInLine: snapshot.bombersInLine,
          starlinksDestroyed: snapshot.starlinksDestroyed,
          samsSuppressed: snapshot.samsSuppressed,
          distanceKm: snapshot.distanceKm,
        });
        void persistCloudIfSignedIn(next, cosmetics, callsign, factionId);
        return next;
      });
    },
    [factionId, missionId, cosmetics, callsign, persistCloudIfSignedIn, requestAiCommanderLine]
  );

  const handleSimulateGpsStep = () => {
    const base = liveGpsCoords || originCoords;
    const bearing = Math.random() * 360;
    const dLat = Math.cos((bearing * Math.PI) / 180) * 1.8;
    const dLng = Math.sin((bearing * Math.PI) / 180) * 1.8;
    const nextLat = Math.max(-80, Math.min(80, base.lat + dLat));
    const nextLng = ((base.lng + dLng + 540) % 360) - 180;
    setLiveGpsCoords({ lat: nextLat, lng: nextLng });
    setGpsStatus('locked');
    setGpsMessage(
      `GPS Waypoint · ${formatCoord(nextLat, 'N', 'S')}, ${formatCoord(nextLng, 'E', 'W')}`
    );
    soundEngine.playGpsLock();
  };

  const strikeReady = (telemetry?.strikeCooldownSec ?? 0) === 0;
  const groundReady =
    Boolean(telemetry?.groundTargetCity) && (telemetry?.groundAttackCooldownSec ?? 0) === 0;
  const ordnanceShort = telemetry?.ordnanceType === 'bomb' ? 'Bomb' : 'AGM';
  const asatReady =
    Boolean(telemetry?.canShootStarlink && telemetry?.starlinkLocked) &&
    (telemetry?.asatCooldownSec ?? 0) === 0;
  const currentGoalCount = telemetry?.missionGoalCount ?? activeMission.targetCount;
  const fuelPct = Math.round(telemetry?.fuelPct ?? 100);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#050912] text-slate-100 select-none">
      {/* Full-viewport 3D Earth Canvas */}
      <EarthSnakeCanvas
        status={status}
        factionId={factionId}
        missionId={missionId}
        squadRole={squadRole}
        liveryId={cosmetics.activeLiveryId}
        contrailId={cosmetics.activeContrailId}
        remotePlayers={remotePlayers}
        controlMode={controlMode}
        cameraMode={cameraMode}
        speedMultiplier={speedMultiplier}
        originCoords={originCoords}
        liveGpsCoords={liveGpsCoords}
        steerInputRef={steerInputRef}
        climbInputRef={climbInputRef}
        boostRef={boostRef}
        resetSignal={resetSignal}
        orbitalStrikeSignal={orbitalStrikeSignal}
        groundAttackSignal={groundAttackSignal}
        asatFireSignal={asatFireSignal}
        onTelemetry={setTelemetry}
        onBeaconCaptured={handleBeaconCaptured}
        onLevelUp={handleLevelUp}
        onSamHit={handleSamHit}
        onSamSuppressed={handleSamSuppressed}
        onDebrisHit={handleDebrisHit}
        onStarlinkDestroyed={handleStarlinkDestroyed}
        onMissionComplete={handleMissionComplete}
        onWasted={handleWasted}
      />

      {/* Collapsible Multiplayer War Room Chat, Headset Mic & Optional Cam Sidebar */}
      <CommsSidebar
        open={commsOpen}
        onToggleOpen={() => setCommsOpen((prev) => !prev)}
        unreadCount={unreadChatCount}
        playMode={playMode}
        onPlayModeChange={setPlayMode}
        aiRadioEnabled={aiRadioEnabled}
        onToggleAiRadio={() => {
          setAiRadioEnabled((prev) => !prev);
          setAiRadioNote(null);
        }}
        aiRadioNote={aiRadioNote}
        connectionState={connectionState}
        selfId={selfId}
        roomId={roomId}
        onRoomChange={setRoomId}
        roomSummaries={roomSummaries}
        factionId={factionId}
        role={squadRole}
        onRoleChange={setSquadRole}
        players={roomPlayers}
        messages={chatMessages}
        onSendChat={sendChatMessage}
        onVoiceStateChange={sendVoiceState}
        onSendRtcSignal={sendRtcSignal}
        rtcSignalQueue={rtcSignalQueue}
        onShiftRtcSignal={shiftRtcSignal}
      />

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
          <div className="mt-1 text-center font-mono text-[10px] font-bold tracking-wider text-amber-300 bg-[#050912]/80 px-1.5 py-0.5 rounded whitespace-nowrap">
            ASAT LOCK · F
          </div>
        </div>
      )}

      {/* Top HUD Bar — adapts cleanly from 5-inch phones to 100-inch displays */}
      <header className="pointer-events-none absolute top-2 left-2 right-2 sm:top-4 sm:left-4 sm:right-4 2xl:top-6 2xl:left-6 2xl:right-6 z-10 flex flex-wrap items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left Faction + Aircraft + Altitude + Fuel + Telemetry */}
        <div className="pointer-events-auto rounded-xl border border-slate-800 bg-[#080E1A]/94 px-3 py-2 sm:px-4 sm:py-3 2xl:px-5 2xl:py-3.5 shadow-lg max-w-full">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <FactionFlag faction={factionId} className="w-6 h-4 sm:w-7 sm:h-4.5 border border-slate-600/80" />
            <div className="flex flex-wrap items-baseline gap-2 sm:gap-2.5">
              <h1 className="font-display text-sm sm:text-lg 2xl:text-xl font-bold tracking-tight text-white whitespace-nowrap">
                {telemetry?.activeAircraftName ?? activeFaction.level1Jet}
              </h1>
              <span className="text-[11px] sm:text-xs font-mono font-semibold text-cyan-300">
                LVL {telemetry?.jetLevel ?? 1}
              </span>
              <span className="hidden sm:inline text-xs font-mono text-emerald-300">
                {SQUAD_ROLES[squadRole].shortName}
              </span>
              <span className={`hidden sm:inline text-[11px] font-mono font-semibold ${BADGES[cosmetics.activeBadgeId].accentClass.split(' ')[0]}`}>
                {BADGES[cosmetics.activeBadgeId].shortLabel}
              </span>
              <span className="hidden md:inline text-xs 2xl:text-sm text-slate-400">
                {playMode === 'solo' ? 'SOLO' : 'WAR ROOM'} · {activeMission.shortLabel} · {telemetry ? telemetry.territory : 'Earth Sphere'}
              </span>
            </div>
          </div>

          <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 text-[11px] sm:text-xs 2xl:text-sm font-mono tabular-nums text-slate-300">
            <span className="hidden md:inline">
              {telemetry
                ? `${formatCoord(telemetry.lat, 'N', 'S')} ${formatCoord(telemetry.lng, 'E', 'W')}`
                : `${formatCoord(originCoords.lat, 'N', 'S')} ${formatCoord(originCoords.lng, 'E', 'W')}`}
            </span>
            <span className="hidden md:inline text-slate-600" aria-hidden="true">
              /
            </span>
            <span
              className={
                telemetry?.altitudeBand === 'NEAR-SPACE'
                  ? 'text-amber-300 font-semibold'
                  : telemetry?.altitudeBand === 'STRATOSPHERE'
                  ? 'text-cyan-300 font-semibold'
                  : 'text-slate-200'
              }
            >
              {telemetry?.altitudeBand ?? 'LOW ALT'} {telemetry?.altitudeKm ?? 10} km
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <span>
              <span className="hidden sm:inline">Influence </span>
              <strong className="text-amber-400 font-semibold">{telemetry?.score ?? 0}</strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <span>
              Obj{' '}
              <strong className="text-emerald-400 font-semibold">
                {telemetry?.beaconsCollected ?? 0}/{currentGoalCount}
              </strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <span>
              Wing{' '}
              <strong className="text-sky-300 font-semibold">{telemetry?.bombersInLine ?? 0}</strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <span className="inline-flex items-center gap-1">
              <Shield className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                <strong
                  className={
                    (telemetry?.integrity ?? 5) <= 1 ? 'text-rose-400 font-semibold' : 'text-cyan-300 font-semibold'
                  }
                >
                  {telemetry?.integrity ?? 5}/{telemetry?.maxIntegrity ?? 5}
                </strong>
              </span>
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Fuel
                className={`h-3.5 w-3.5 ${
                  telemetry?.isGliding
                    ? 'text-rose-400'
                    : telemetry?.isLowFuel
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              />
              <span className="w-10 sm:w-14 h-1.5 rounded-full bg-slate-800 overflow-hidden inline-block">
                <span
                  className={`block h-full transition-all duration-150 ${
                    telemetry?.isGliding
                      ? 'bg-rose-500'
                      : telemetry?.isLowFuel
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{ width: `${fuelPct}%` }}
                />
              </span>
              <strong
                className={
                  telemetry?.isGliding
                    ? 'text-rose-400 font-semibold'
                    : telemetry?.isLowFuel
                    ? 'text-amber-300 font-semibold'
                    : 'text-emerald-300 font-semibold'
                }
              >
                {telemetry?.isGliding ? 'GLIDE' : `${fuelPct}%`}
              </strong>
            </span>
          </div>

          {/* Extra Desktop / Large-Screen Tactical Telemetry */}
          <div className="hidden lg:flex mt-1.5 items-center gap-3 text-[11px] 2xl:text-xs font-mono tabular-nums text-slate-400 border-t border-slate-800/80 pt-1.5">
            <span>
              Airspeed{' '}
              <strong className="text-slate-200">{(telemetry?.speedKmh ?? 950).toLocaleString()} km/h</strong>
            </span>
            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Pitch{' '}
              <strong className="text-slate-200">
                {(telemetry?.pitchDeg ?? 0) > 0 ? `+${telemetry?.pitchDeg}` : (telemetry?.pitchDeg ?? 0)}°
              </strong>
            </span>
            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Ordnance{' '}
              <strong className="text-cyan-300">
                {telemetry?.ordnanceType === 'bomb' ? 'Internal Bay Bomb' : 'Wing Pylon AGM'}
              </strong>
            </span>
            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Envelope{' '}
              <strong className="text-slate-200">{telemetry?.groundStrikeRangeKm ?? 1250} km</strong>
              {(telemetry?.escortBonusSec ?? 0) > 0 && (
                <span className="text-sky-300"> (+{telemetry?.escortBonusSec}s Wing)</span>
              )}
            </span>
            {telemetry?.groundTargetCity && (
              <>
                <span className="text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-amber-300 font-semibold">
                  SAM Lock: {telemetry.groundTargetCity}
                </span>
              </>
            )}
          </div>

          {/* Command Radio Feed (visible on tablets/desktop/large displays without blocking center globe) */}
          {status === 'playing' && (
            <div className="hidden md:flex mt-1.5 items-center gap-2 text-[11px] 2xl:text-xs text-slate-300 border-t border-slate-800/60 pt-1.5 max-w-[540px] truncate">
              <Radio className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{commanderCallout}</span>
            </div>
          )}
        </div>

        {/* Top-Right Starlink Laser Target + Ground / ASAT / Fuel / SAM Warnings */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2">
          <div className="pointer-events-auto rounded-xl border border-slate-800 bg-[#080E1A]/94 px-3 py-2 sm:px-4 sm:py-3 2xl:px-5 2xl:py-3.5 text-right shadow-lg">
            <div className="flex items-center justify-end gap-2 text-[11px] sm:text-xs 2xl:text-sm text-slate-400">
              <Satellite className="hidden sm:inline h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline text-cyan-300 font-medium">Starlink Laser</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                ·
              </span>
              <Droplets className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                <span className="hidden sm:inline">{activeFaction.resourceName}: </span>
                <strong className="text-slate-100 font-medium">
                  {telemetry ? `${telemetry.target.name}, ${telemetry.target.country}` : 'Scanning...'}
                </strong>
              </span>
            </div>

            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center justify-end gap-2 sm:gap-3 text-[11px] sm:text-xs 2xl:text-sm font-mono tabular-nums text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Compass className="h-3.5 w-3.5 text-amber-400" />
                {telemetry ? `${telemetry.targetDistanceKm.toLocaleString()} km` : '— km'}
                {telemetry
                  ? ` · ${telemetry.targetBearingDeg}° ${compassLabel(telemetry.targetBearingDeg)}`
                  : ''}
              </span>
              {telemetry && telemetry.altitudeKm > 32 && (
                <span className="text-amber-300 font-sans font-medium">
                  Dive (Z) &lt;32 km
                </span>
              )}
              <span className="hidden xl:inline text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className={`hidden xl:inline ${gpsStatus === 'locked' ? 'text-cyan-300' : 'text-slate-400'}`}>
                {gpsStatus === 'locked'
                  ? `GPS ${gpsAccuracyM ? `±${gpsAccuracyM}m` : 'Locked'}`
                  : gpsMessage}
              </span>
              {status === 'playing' && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={triggerGroundAttack}
                    disabled={!groundReady}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      groundReady
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : 'border-slate-700 bg-slate-900 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Target className="h-3 w-3" />
                    <span>
                      {(telemetry?.groundAttackCooldownSec ?? 0) > 0
                        ? `${ordnanceShort} ${telemetry?.groundAttackCooldownSec}s`
                        : telemetry?.groundTargetCity
                        ? `${ordnanceShort} (G)`
                        : 'In Range (G)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={triggerOrbitalStrike}
                    disabled={!strikeReady}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      strikeReady
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                        : 'border-slate-700 bg-slate-900 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="h-3 w-3" />
                    <span>
                      {strikeReady
                        ? 'Strike (E)'
                        : `Starlink ${telemetry?.strikeCooldownSec ?? 0}s`}
                    </span>
                  </button>

                  {activeFaction.canShootStarlink && (
                    <button
                      type="button"
                      onClick={triggerAsatFire}
                      disabled={!asatReady}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        asatReady
                          ? 'border-rose-400/80 bg-rose-500/25 text-rose-100 hover:bg-rose-500/40'
                          : 'border-slate-700 bg-slate-900 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Flame className="h-3 w-3" />
                      <span>
                        {telemetry?.starlinkLocked
                          ? (telemetry.asatCooldownSec > 0
                              ? `ASAT ${telemetry.asatCooldownSec}s`
                              : 'ASAT (F)')
                          : '45+ km ASAT'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {telemetry?.isGliding && (
            <div className="pointer-events-none flex items-center gap-2 rounded-lg border border-rose-500/80 bg-rose-950/95 px-3 py-1.5 text-xs font-semibold text-rose-200 shadow-lg">
              <Fuel className="h-3.5 w-3.5 text-rose-400" />
              <span>FUEL EXHAUSTED · GLIDING DESCENT — CAPTURE NEXT OBJECTIVE</span>
            </div>
          )}

          {telemetry?.isLowFuel && !telemetry?.isGliding && (
            <div className="pointer-events-none flex items-center gap-2 rounded-lg border border-amber-400/70 bg-amber-950/95 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
              <Fuel className="h-3.5 w-3.5 text-amber-400" />
              <span>LOW FUEL ({fuelPct}%) · REFUEL AT ALLIED HUB</span>
            </div>
          )}

          {telemetry?.starlinkLocked && telemetry.canShootStarlink && (
            <div className="pointer-events-none flex items-center gap-2 rounded-lg border border-amber-400/70 bg-amber-950/95 px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
              <Satellite className="h-3.5 w-3.5 text-amber-400" />
              <span>Starlink Satellite Locked in Near-Space · Press F to Fire ASAT</span>
            </div>
          )}

          {telemetry?.samLockCity && (
            <div className="pointer-events-none flex items-center gap-2 rounded-lg border border-rose-500/70 bg-rose-950/95 px-3.5 py-1.5 text-xs font-semibold text-rose-200 shadow-lg">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              <span>
                {telemetry.samSystemName} Lock: {telemetry.samLockCity}
                {telemetry.activeMissiles > 0
                  ? ` · ${telemetry.activeMissiles} Incoming Missile${telemetry.activeMissiles > 1 ? 's' : ''} (Climb 55+ km or Boost)`
                  : ''}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Toast Alert Banner */}
      {alertBanner && (
        <div
          className={`pointer-events-none absolute top-28 left-1/2 z-20 -translate-x-1/2 rounded-lg border px-4 py-2 text-sm font-medium shadow-lg whitespace-nowrap ${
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

      {/* Tactical Corner RWR Radar Scope */}
      {(status === 'playing' || status === 'paused') && (
        <div className="fixed bottom-24 left-2 sm:left-4 z-10 md:bottom-24 2xl:bottom-28 2xl:left-6">
          <RwrRadar radar={telemetry?.radar} samLockActive={Boolean(telemetry?.samLockCity)} />
        </div>
      )}

      {/* Ergonomic Corner Thumb Controls during active flight */}
      {status === 'playing' && (
        <div className="pointer-events-none fixed bottom-24 right-2 sm:right-4 z-10 flex flex-col items-end gap-2 md:bottom-24 2xl:bottom-28 2xl:right-6">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {controlMode === 'gps' && (
              <button
                type="button"
                onClick={handleSimulateGpsStep}
                className="pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-[#0B1220]/92 px-3 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-950/70 whitespace-nowrap shrink-0"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Shift GPS</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Climb Altitude"
              onPointerDown={() => {
                climbInputRef.current = 1;
              }}
              onPointerUp={() => {
                climbInputRef.current = 0;
              }}
              onPointerLeave={() => {
                climbInputRef.current = 0;
              }}
              onPointerCancel={() => {
                climbInputRef.current = 0;
              }}
              className="pointer-events-auto flex h-11 items-center gap-1 rounded-xl border border-sky-500/45 bg-[#0B1220]/92 px-3 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 active:bg-sky-950/60 whitespace-nowrap shrink-0"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>Climb</span>
            </button>
            <button
              type="button"
              aria-label="Dive Altitude"
              onPointerDown={() => {
                climbInputRef.current = -1;
              }}
              onPointerUp={() => {
                climbInputRef.current = 0;
              }}
              onPointerLeave={() => {
                climbInputRef.current = 0;
              }}
              onPointerCancel={() => {
                climbInputRef.current = 0;
              }}
              className="pointer-events-auto flex h-11 items-center gap-1 rounded-xl border border-sky-500/45 bg-[#0B1220]/92 px-3 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 active:bg-sky-950/60 whitespace-nowrap shrink-0"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              <span>Dive</span>
            </button>
            <button
              type="button"
              onClick={triggerGroundAttack}
              disabled={!groundReady}
              className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                groundReady
                  ? 'border-amber-400/70 bg-amber-950/90 text-amber-200 hover:bg-amber-900'
                  : 'border-slate-800 bg-[#0B1220]/80 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>
                {(telemetry?.groundAttackCooldownSec ?? 0) > 0
                  ? `${telemetry?.groundAttackCooldownSec}s`
                  : `${ordnanceShort} (G)`}
              </span>
            </button>
            {activeFaction.canShootStarlink && (
              <button
                type="button"
                onClick={triggerAsatFire}
                disabled={!asatReady}
                className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  asatReady
                    ? 'border-rose-400/80 bg-rose-950/90 text-rose-200 hover:bg-rose-900'
                    : 'border-slate-800 bg-[#0B1220]/80 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>{asatReady ? 'ASAT (F)' : '45+km'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={triggerOrbitalStrike}
              disabled={!strikeReady}
              className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                strikeReady
                  ? 'border-cyan-500/50 bg-[#0B1220]/92 text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-800 bg-[#0B1220]/80 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{strikeReady ? 'Strike (E)' : `${telemetry?.strikeCooldownSec ?? 0}s`}</span>
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              aria-label="Bank Left"
              onPointerDown={() => {
                steerInputRef.current = -1;
              }}
              onPointerUp={() => {
                steerInputRef.current = 0;
              }}
              onPointerLeave={() => {
                steerInputRef.current = 0;
              }}
              onPointerCancel={() => {
                steerInputRef.current = 0;
              }}
              className="pointer-events-auto flex h-11 min-w-[70px] items-center justify-center rounded-xl border border-slate-700 bg-[#0B1220]/92 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500 hover:text-white active:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              ← Left
            </button>
            <button
              type="button"
              aria-label="Afterburner Boost"
              onPointerDown={() => {
                boostRef.current = true;
              }}
              onPointerUp={() => {
                boostRef.current = false;
              }}
              onPointerLeave={() => {
                boostRef.current = false;
              }}
              onPointerCancel={() => {
                boostRef.current = false;
              }}
              className="pointer-events-auto flex h-11 min-w-[74px] items-center justify-center rounded-xl border border-amber-500/45 bg-[#0B1220]/92 px-3 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400 active:bg-amber-950/60 whitespace-nowrap shrink-0"
            >
              Boost
            </button>
            <button
              type="button"
              aria-label="Bank Right"
              onPointerDown={() => {
                steerInputRef.current = 1;
              }}
              onPointerUp={() => {
                steerInputRef.current = 0;
              }}
              onPointerLeave={() => {
                steerInputRef.current = 0;
              }}
              onPointerCancel={() => {
                steerInputRef.current = 0;
              }}
              className="pointer-events-auto flex h-11 min-w-[70px] items-center justify-center rounded-xl border border-slate-700 bg-[#0B1220]/92 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500 hover:text-white active:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Right →
            </button>
          </div>
        </div>
      )}

      {/* Center Overlays: Idle / Paused / Mission Completed / Wasted */}
      {(status === 'idle' ||
        status === 'paused' ||
        status === 'mission_complete' ||
        status === 'wasted') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-4">
          <div className="pointer-events-auto w-full max-w-2xl 2xl:max-w-3xl max-h-[86vh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#080E1A]/96 p-4 sm:p-5 shadow-2xl">
            {status === 'idle' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2 text-cyan-300 font-medium">
                    <Radio className="h-3.5 w-3.5" />
                    <span>Operation Global Horizon · {activeMission.storyPhase}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <FactionFlag faction={factionId} className="w-7 h-4.5 border border-slate-600" />
                    <span className="font-semibold text-slate-200">
                      {activeFaction.commanderTitle} · {activeFaction.commanderCallsign}
                    </span>
                  </div>
                </div>

                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  SkySnake: Global Command
                </h2>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-300">
                  {activeFaction.doctrineSummary}
                </p>

                {/* Optional Google Sign-In & Cloud Commander Profile */}
                <div className="mt-3 rounded-xl border border-slate-800 bg-[#0D1526] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserIcon className="h-4 w-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {cloudUser
                          ? `${cloudUser.displayName || callsign} · Cloud Profile Active`
                          : `Guest Pilot (${callsign})`}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {cloudNotice ||
                          (cloudUser
                            ? 'Medals, career stats, and unlocked liveries sync across devices.'
                            : 'Optional Google Sign-In saves campaign medals & liveries to cloud.')}
                      </div>
                    </div>
                  </div>
                  {cloudUser ? (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleGoogleSignOut}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500 whitespace-nowrap shrink-0"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleGoogleSignIn}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>{authBusy ? 'Signing In...' : 'Sign In with Google'}</span>
                    </button>
                  )}
                </div>

                {/* Solo Campaign vs. Live War Room Mode Switch & Squad Role */}
                <div className="mt-3 rounded-xl border border-cyan-500/30 bg-[#0D1526] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-lg bg-[#080E1A] p-0.5 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPlayMode('solo')}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          playMode === 'solo'
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Solo Campaign
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayMode('multiplayer')}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          playMode === 'multiplayer'
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Live War Room
                      </button>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-300">
                      {playMode === 'solo'
                        ? 'Solo · +2 AI Escort Wingmen'
                        : `${roomPlayers.length} Live in Room${
                            roomPlayers.length < 3 ? ` · +${3 - roomPlayers.length} AI Escort` : ''
                          }`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                      <span>Pilot Callsign</span>
                      <input
                        type="text"
                        value={callsign}
                        onChange={(e) => handleCallsignChange(e.target.value)}
                        maxLength={22}
                        placeholder="EAGLE-1"
                        className="rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </label>

                    {playMode === 'multiplayer' ? (
                      <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                        <span>Active War Theater Room</span>
                        <select
                          value={
                            WAR_ROOM_PRESETS.some((r) => r.id === roomId) ? roomId : '__custom__'
                          }
                          onChange={(e) => {
                            if (e.target.value !== '__custom__') setRoomId(e.target.value);
                          }}
                          className="rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                        >
                          {WAR_ROOM_PRESETS.map((preset) => {
                            const summary = roomSummaries.find((s) => s.roomId === preset.id);
                            const count = summary?.playerCount ?? 0;
                            return (
                              <option key={preset.id} value={preset.id}>
                                {preset.name} ({count} online)
                              </option>
                            );
                          })}
                          {!WAR_ROOM_PRESETS.some((r) => r.id === roomId) && (
                            <option value="__custom__">Custom: {roomId}</option>
                          )}
                        </select>
                      </label>
                    ) : (
                      <div className="flex flex-col justify-center rounded-lg border border-slate-800 bg-[#080E1A] px-2.5 py-1.5 text-[11px] text-slate-300">
                        <span className="font-semibold text-sky-300">Solo Flight Wing</span>
                        <span className="text-[10px] text-slate-400">
                          Allied AI wingmen fly formation &amp; defend airspace offline.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 3 Squad Roles */}
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {SQUAD_ROLE_LIST.map((r) => {
                      const active = r.id === squadRole;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSquadRole(r.id)}
                          className={`rounded-lg border p-2 text-left transition-colors ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/15 text-white'
                              : 'border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                            <span className="truncate">{r.name}</span>
                          </div>
                          <div className="mt-0.5 text-[10px] leading-tight text-cyan-300">
                            {r.perkLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Room Roster Strip (Multiplayer) or Solo Comms Deck shortcut */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
                    {playMode === 'multiplayer' ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-300">
                        <span className="text-slate-400">Deployed:</span>
                        {roomPlayers.slice(0, 4).map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#080E1A] px-1.5 py-0.5 font-mono text-[10px]"
                          >
                            <FactionFlag faction={p.factionId} className="w-3.5 h-2.5" />
                            <span>{p.callsign}</span>
                          </span>
                        ))}
                        {roomPlayers.length > 4 && (
                          <span className="font-mono text-[10px] text-slate-400">
                            +{roomPlayers.length - 4} more
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 text-[11px]">
                        AI Commander Radio is toggleable inside Comms Deck (Off by default).
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setCommsOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap"
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>{playMode === 'solo' ? 'Open Comms & AI Radio' : 'Open Comms & Mic'}</span>
                    </button>
                  </div>
                </div>

                {/* 6-Faction Grid */}
                <div className="mt-3.5">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    Select Command Faction (6 Global Coalitions)
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {FACTION_LIST.map((f) => {
                      const active = f.id === factionId;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleFactionChange(f.id)}
                          className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-cyan-400 bg-cyan-500/15 text-white'
                              : 'border-slate-800 bg-[#0D1526] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <FactionFlag faction={f.id} className="w-6 h-4 border border-slate-700" />
                              <span className="font-semibold text-xs text-white">{f.name}</span>
                            </div>
                            {f.canShootStarlink && (
                              <span className="font-mono text-[10px] font-semibold text-amber-300">
                                ASAT
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-slate-200 leading-tight">
                            {f.level1Jet} → {f.level2Jet}
                          </div>
                          <div className="text-[10px] text-rose-400/90 leading-tight">
                            Enemy SAM: {f.samSystemName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Career Record & Earned Campaign Medals Summary */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0D1526] px-3 py-2 text-xs font-mono tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
                    <span>
                      Best <strong className="text-amber-400">{careerStats.bestScore.toLocaleString()}</strong>
                    </span>
                    <span className="text-slate-600">/</span>
                    <span>
                      SAMs Hit <strong className="text-cyan-300">{careerStats.totalSamsSuppressed}</strong>
                    </span>
                    <span className="text-slate-600">/</span>
                    <span>
                      Max Wing <strong className="text-sky-300">{careerStats.bestBombers}</strong>
                    </span>
                    <span className="text-slate-600">/</span>
                    <span>
                      Starlinks <strong className="text-orange-300">{careerStats.totalStarlinks}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-300">
                    <Award className="h-3.5 w-3.5 text-amber-400" />
                    <span>
                      {MISSION_LIST.filter((m) => careerStats.completedMissions[m.id]).length}/5 Campaign Acts
                    </span>
                  </div>
                </div>

                {/* Milestone-Unlocked Jet Liveries, Contrails & Commander Badges */}
                <div className="mt-3 rounded-xl border border-slate-800 bg-[#0D1526] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Palette className="h-3.5 w-3.5 text-cyan-300" />
                      <span>Milestone Hangar Cosmetics (Equal Stats)</span>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg bg-[#080E1A] p-0.5 border border-slate-800">
                      {(['livery', 'contrail', 'badge'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setCosmeticTab(tab)}
                          className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                            cosmeticTab === tab
                              ? 'bg-cyan-500/20 text-cyan-200'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tab === 'livery' ? 'Liveries' : tab === 'contrail' ? 'Contrails' : 'Badges'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {cosmeticTab === 'livery' && (
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {LIVERY_LIST.map((liv) => {
                        const unlocked = liv.isUnlocked(careerStats);
                        const equipped = cosmetics.activeLiveryId === liv.id;
                        return (
                          <button
                            key={liv.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectLivery(liv.id)}
                            className={`flex flex-col items-start gap-1 rounded-lg border p-2 text-left transition-colors ${
                              equipped
                                ? 'border-cyan-400 bg-cyan-500/15 text-white'
                                : unlocked
                                ? 'border-slate-800 bg-[#080E1A] text-slate-200 hover:border-slate-600'
                                : 'border-slate-800/70 bg-[#070B14] text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span
                                className="h-2.5 w-5 rounded-sm border border-slate-600"
                                style={{ backgroundColor: liv.swatchHex }}
                              />
                              {!unlocked ? (
                                <Lock className="h-3 w-3 text-slate-500" />
                              ) : equipped ? (
                                <span className="font-mono text-[9px] text-cyan-300">EQUIPPED</span>
                              ) : null}
                            </div>
                            <div className="text-[11px] font-semibold leading-tight">{liv.name}</div>
                            <div className="text-[9px] text-slate-400 leading-tight">{liv.unlockHint}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {cosmeticTab === 'contrail' && (
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {CONTRAIL_LIST.map((trail) => {
                        const unlocked = trail.isUnlocked(careerStats);
                        const equipped = cosmetics.activeContrailId === trail.id;
                        return (
                          <button
                            key={trail.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectContrail(trail.id)}
                            className={`flex flex-col items-start gap-1 rounded-lg border p-2 text-left transition-colors ${
                              equipped
                                ? 'border-emerald-400 bg-emerald-500/15 text-white'
                                : unlocked
                                ? 'border-slate-800 bg-[#080E1A] text-slate-200 hover:border-slate-600'
                                : 'border-slate-800/70 bg-[#070B14] text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span
                                className="h-2 w-6 rounded-full"
                                style={{ backgroundColor: trail.swatchHex }}
                              />
                              {!unlocked ? (
                                <Lock className="h-3 w-3 text-slate-500" />
                              ) : equipped ? (
                                <span className="font-mono text-[9px] text-emerald-300">ACTIVE</span>
                              ) : null}
                            </div>
                            <div className="text-[11px] font-semibold leading-tight">{trail.name}</div>
                            <div className="text-[9px] text-slate-400 leading-tight">{trail.unlockHint}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {cosmeticTab === 'badge' && (
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {BADGE_LIST.map((badge) => {
                        const unlocked = badge.isUnlocked(careerStats);
                        const equipped = cosmetics.activeBadgeId === badge.id;
                        return (
                          <button
                            key={badge.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectBadge(badge.id)}
                            className={`flex flex-col items-start gap-0.5 rounded-lg border p-2 text-left transition-colors ${
                              equipped
                                ? 'border-amber-400 bg-amber-500/15 text-white'
                                : unlocked
                                ? 'border-slate-800 bg-[#080E1A] text-slate-200 hover:border-slate-600'
                                : 'border-slate-800/70 bg-[#070B14] text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold">{badge.name}</span>
                              {!unlocked ? (
                                <Lock className="h-3 w-3 text-slate-500" />
                              ) : equipped ? (
                                <Award className="h-3 w-3 text-amber-400" />
                              ) : null}
                            </div>
                            <div className="text-[9px] text-slate-400">{badge.unlockHint}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sequential 5-Mission Campaign Selector */}
                <div className="mt-3">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    Sequential Global Campaign (Acts I–V)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                    {MISSION_LIST.map((m) => {
                      const active = m.id === missionId;
                      const earnedMedal = Boolean(careerStats.completedMissions[m.id]);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleMissionChange(m.id)}
                          className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition-colors ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/15 text-white'
                              : 'border-slate-800 bg-[#0D1526] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between text-[11px] font-mono font-bold text-emerald-300">
                            <span className="inline-flex items-center gap-1">
                              <span>{m.code}</span>
                              {earnedMedal && <Award className="h-3 w-3 text-amber-400" />}
                            </span>
                            <span>{m.targetCount} OBJ</span>
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold leading-tight text-slate-100">
                            {m.name}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400 leading-tight">
                            {m.defenseLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Chapter Storyline & Terrain Intelligence Dossier */}
                <div className="mt-3 rounded-xl border border-slate-800 bg-[#0D1526] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-300">
                      Act {activeMission.chapter}: {activeMission.name}
                    </span>
                    <span className="text-slate-400">{activeMission.winConditionLabel}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {activeMission.narrativeBrief}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 border-t border-slate-800/80 pt-1.5">
                    <span>
                      Terrain: <strong className="text-slate-200 font-medium">{activeMission.terrainFocus}</strong>
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>
                      Threats: <strong className="text-rose-300 font-medium">{activeMission.threatSummary}</strong>
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-[#0D1526] p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-300">
                      {activeMission.useOriginCoords ? 'Home Airspace GPS' : `Staging Airfield`}
                    </span>
                    <button
                      type="button"
                      onClick={() => requestGeolocation(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 whitespace-nowrap shrink-0"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      <span>{gpsStatus === 'locating' ? 'Locating...' : 'Use My GPS'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="launch-city" className="text-xs text-slate-400">
                      Allied launch base
                    </label>
                    <select
                      id="launch-city"
                      value={selectedCityId}
                      onChange={(e) => handleCityChange(e.target.value)}
                      className="max-w-[230px] rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                    >
                      {liveGpsCoords && <option value="gps">My Live GPS Location</option>}
                      {factionCities.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}, {loc.country}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-xs font-mono tabular-nums text-slate-400">
                    {activeMission.useOriginCoords ? gpsMessage : activeMission.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">
                    A/D: Bank · Q/Z: Climb/Dive · W/Shift: Boost · G: Bomb/AGM · E: Strike · F: ASAT
                  </span>
                  <button
                    type="button"
                    onClick={handleStartOrResume}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Launch Sortie</span>
                  </button>
                </div>
              </>
            )}

            {status === 'paused' && (
              <>
                <div className="flex items-center gap-2.5">
                  <FactionFlag faction={factionId} className="w-7 h-4.5 border border-slate-600" />
                  <h2 className="font-display text-2xl font-bold text-white">Sortie Paused</h2>
                </div>
                <p className="mt-1.5 text-sm text-slate-300">
                  {telemetry?.activeAircraftName ?? activeFaction.level1Jet} ·{' '}
                  {activeMission.shortLabel} · {telemetry?.altitudeBand ?? 'LOW ALT'} ({telemetry?.altitudeKm ?? 10} km)
                </p>
                <div className="mt-5 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restart</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartOrResume}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Resume</span>
                  </button>
                </div>
              </>
            )}

            {status === 'mission_complete' && finalStats && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <Award className="h-4 w-4" />
                    <span>
                      {activeFaction.name} · {activeMission.storyPhase} Secured
                    </span>
                  </div>
                  <FactionFlag faction={factionId} className="w-8 h-5 border border-slate-600" />
                </div>

                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-emerald-300">
                  MISSION COMPLETED
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  {getCommanderCallout(factionId, 'victory')}
                </p>

                <div className="mt-3.5 rounded-xl border border-emerald-500/30 bg-[#0D1526] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                    <span>Escort Wing Formation (+{finalStats.escortBonusSec}s SAM Suppression Bonus)</span>
                    <span className="font-mono font-semibold text-sky-300">
                      {finalStats.bombersInLine} × {activeFaction.bomberName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {Array.from({ length: Math.max(1, finalStats.bombersInLine) }).map((_, i) => (
                      <svg
                        key={i}
                        viewBox="0 0 32 20"
                        className="h-5 w-8 text-sky-300"
                        aria-hidden="true"
                      >
                        <polygon
                          points="16,2 31,15 23,15 16,11 9,15 1,15"
                          fill="currentColor"
                        />
                      </svg>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-[#0D1526] p-4 font-mono tabular-nums sm:grid-cols-4">
                  <div>
                    <div className="text-xs font-sans text-slate-400">Influence</div>
                    <div className="mt-0.5 text-lg font-bold text-amber-400">
                      {finalStats.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">SAMs Suppressed</div>
                    <div className="mt-0.5 text-lg font-bold text-cyan-300">
                      {finalStats.samsSuppressed}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">Distance Flown</div>
                    <div className="mt-0.5 text-lg font-semibold text-emerald-400">
                      {finalStats.distanceKm.toLocaleString()} km
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">Starlinks Hit</div>
                    <div className="mt-0.5 text-lg font-semibold text-orange-300">
                      {finalStats.starlinksDestroyed}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0D1526] px-3.5 py-2 text-xs">
                  <span className="text-slate-400">Campaign Progression</span>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono">
                    {MISSION_LIST.map((m) => {
                      const earned = Boolean(careerStats.completedMissions[m.id]);
                      return (
                        <span
                          key={m.id}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            earned
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                              : 'border-slate-800 bg-slate-900 text-slate-500'
                          }`}
                        >
                          <Award className="h-3 w-3" />
                          <span>{m.code}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyRunSummary(finalStats, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap shrink-0"
                  >
                    {copiedSummary ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                    <span>{copiedSummary ? 'Copied Debrief!' : 'Share Run Summary'}</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleContinueEndless}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Continue Patrol</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Replay</span>
                    </button>
                    {activeMission.nextMissionId && (
                      <button
                        type="button"
                        onClick={handleAdvanceCampaignMission}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
                      >
                        <span>Next: {MISSIONS[activeMission.nextMissionId].code}</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {status === 'wasted' && finalStats && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-rose-400">
                    {finalStats.endReason === 'sam'
                      ? `Shot Down by Enemy ${finalStats.samSystemName}`
                      : finalStats.endReason === 'debris'
                      ? 'Destroyed by Kessler Orbital Debris'
                      : 'Out of Fuel — Forced Glide Crash'}
                  </span>
                  <FactionFlag faction={factionId} className="w-8 h-5 border border-slate-600" />
                </div>

                <h2 className="mt-1 font-display text-4xl font-extrabold tracking-widest text-rose-500">
                  SORTIE LOST
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  {getCommanderCallout(factionId, 'defeat')} ({finalStats.territory}:{' '}
                  {formatCoord(finalStats.lat, 'N', 'S')}, {formatCoord(finalStats.lng, 'E', 'W')})
                </p>

                <div className="mt-4 rounded-xl border border-rose-500/25 bg-[#0D1526] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                    <span>Escort Wing Deployed</span>
                    <span className="font-mono font-semibold text-slate-200">
                      {finalStats.bombersInLine} × {activeFaction.bomberName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {finalStats.bombersInLine > 0 ? (
                      Array.from({ length: finalStats.bombersInLine }).map((_, i) => (
                        <svg
                          key={i}
                          viewBox="0 0 32 20"
                          className="h-4 w-7 text-rose-400/80"
                          aria-hidden="true"
                        >
                          <polygon
                            points="16,2 31,15 23,15 16,11 9,15 1,15"
                            fill="currentColor"
                          />
                        </svg>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">
                        Secure regional objectives or shoot down Starlink satellites to deploy escort bombers
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-[#0D1526] p-4 font-mono tabular-nums sm:grid-cols-4">
                  <div>
                    <div className="text-xs font-sans text-slate-400">Influence</div>
                    <div className="mt-0.5 text-lg font-bold text-amber-400">
                      {finalStats.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">SAMs Suppressed</div>
                    <div className="mt-0.5 text-lg font-bold text-cyan-300">
                      {finalStats.samsSuppressed}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">Objectives</div>
                    <div className="mt-0.5 text-lg font-semibold text-emerald-400">
                      {finalStats.beaconsCollected}/{finalStats.missionGoalCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-sans text-slate-400">Distance Flown</div>
                    <div className="mt-0.5 text-lg font-semibold text-slate-200">
                      {finalStats.distanceKm.toLocaleString()} km
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleCopyRunSummary(finalStats, false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap shrink-0"
                  >
                    {copiedSummary ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                    <span>{copiedSummary ? 'Copied Debrief!' : 'Share Run Summary'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Redeploy Squadron</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 z-20 -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
        style={{ maxWidth: 'min(1120px, 96vw)' }}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#080E1A]/95 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide Controls (H)</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-[#080E1A]/95 px-3.5 py-2.5 shadow-xl">
          <div className="flex items-center gap-1.5">
            {status === 'playing' ? (
              <button
                type="button"
                onClick={() => setStatus('paused')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartOrResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{status === 'paused' ? 'Resume' : 'Fly'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              title="Restart Sortie"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-800" aria-hidden="true" />

          {/* Faction & Mission Selectors in Dock */}
          <div className="flex items-center gap-1.5">
            <FactionFlag faction={factionId} className="w-5 h-3.5 border border-slate-700" />
            <select
              aria-label="Coalition Team"
              value={factionId}
              onChange={(e) => handleFactionChange(e.target.value as FactionId)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {FACTION_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName} · {f.level1Jet}
                </option>
              ))}
            </select>

            <select
              aria-label="Mission Theater"
              value={missionId}
              onChange={(e) => handleMissionChange(e.target.value as MissionId)}
              className="max-w-[165px] rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-emerald-300 focus:border-emerald-400 focus:outline-none"
            >
              {MISSION_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="h-5 w-px bg-slate-800" aria-hidden="true" />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => requestGeolocation(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap shrink-0"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Locate Me</span>
            </button>

            <select
              aria-label="Allied Base City"
              value={selectedCityId}
              onChange={(e) => handleCityChange(e.target.value)}
              className="max-w-[125px] rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              {liveGpsCoords && <option value="gps">My Live GPS</option>}
              {factionCities.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="h-5 w-px bg-slate-800" aria-hidden="true" />

          <div className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setControlMode('arcade')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                controlMode === 'arcade'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Arcade
            </button>
            <button
              type="button"
              onClick={() => {
                setControlMode('gps');
                if (!liveGpsCoords) requestGeolocation(false);
              }}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                controlMode === 'gps'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              GPS
            </button>
          </div>

          <div className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setCameraMode('follow')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cameraMode === 'follow'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Chase
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('orbit')}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cameraMode === 'orbit'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Orbit
            </button>
          </div>

          <div className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800 font-mono tabular-nums">
            {[1, 1.5, 2].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeedMultiplier(spd)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  speedMultiplier === spd
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTilt}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tiltEnabled
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>{tiltEnabled ? 'Tilt ON' : 'Tilt'}</span>
            </button>
            {tiltEnabled && (
              <button
                type="button"
                onClick={handleRecenterTilt}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400 whitespace-nowrap shrink-0"
              >
                Zero
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
