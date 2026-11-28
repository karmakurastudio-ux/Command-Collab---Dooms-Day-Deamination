import type { FactionId } from '../geo/factions';
import type { MissionId } from '../geo/missions';

export type SquadRoleId = 'strike' | 'asat' | 'recon';
export type ChatChannel = 'team' | 'global';
export type PlayerFlightStatus = 'idle' | 'playing' | 'paused' | 'mission_complete' | 'wasted';

export interface SquadRoleConfig {
  id: SquadRoleId;
  shortName: string;
  name: string;
  summary: string;
  perkLabel: string;
}

export const SQUAD_ROLES: Record<SquadRoleId, SquadRoleConfig> = {
  strike: {
    id: 'strike',
    shortName: 'Strike Lead',
    name: 'Strike / Bomber Lead',
    summary: 'Leads ground SAM suppression, precision ordnance drops, and objective captures.',
    perkLabel: '+25% SAM & Objective Score · Faster Ground Reload',
  },
  asat: {
    id: 'asat',
    shortName: 'Orbital ASAT',
    name: 'Orbital Interceptor (ASAT)',
    summary: 'Climbs into near-space (55+ km) to hunt Starlink nodes and clear orbital relays.',
    perkLabel: '+22% Climb Rate · Faster ASAT & Strike Cooldowns',
  },
  recon: {
    id: 'recon',
    shortName: 'Recon & Escort',
    name: 'Recon & Logistics Escort',
    summary: 'Sweeps wide flanks, spots threats early, and extends logistics endurance.',
    perkLabel: '+25% Strike & Radar Envelope · 15% Fuel Savings',
  },
};

export const SQUAD_ROLE_LIST: SquadRoleConfig[] = [
  SQUAD_ROLES.strike,
  SQUAD_ROLES.asat,
  SQUAD_ROLES.recon,
];

export interface WarRoomPreset {
  id: string;
  name: string;
  regionLabel: string;
  recommendedMission: MissionId;
}

export const WAR_ROOM_PRESETS: WarRoomPreset[] = [
  {
    id: 'global-alpha',
    name: 'Global Alpha Theater',
    regionLabel: 'All Sectors',
    recommendedMission: 'global',
  },
  {
    id: 'home-sector',
    name: 'Home Airspace Command',
    regionLabel: 'Regional / GPS',
    recommendedMission: 'home',
  },
  {
    id: 'hormuz-ops',
    name: 'Hormuz Crisis Room',
    regionLabel: 'Persian Gulf',
    recommendedMission: 'hormuz',
  },
  {
    id: 'arctic-watch',
    name: 'Arctic Watch Room',
    regionLabel: 'Polar Corridor',
    recommendedMission: 'arctic',
  },
  {
    id: 'pacific-chain',
    name: 'Pacific Island Chain',
    regionLabel: 'S. China Sea',
    recommendedMission: 'island_chain',
  },
];

export interface TacticalCalloutItem {
  id: string;
  category: 'strike' | 'orbital' | 'support';
  shortLabel: string;
  message: string;
}

export const TACTICAL_CALLOUTS: TacticalCalloutItem[] = [
  {
    id: 'strike-sam',
    category: 'strike',
    shortLabel: 'Striking SAM',
    message: 'Target designated — striking ground SAM now!',
  },
  {
    id: 'focus-ads',
    category: 'strike',
    shortLabel: 'Concentrate Fire',
    message: 'Concentrate fire on hostile air defenses!',
  },
  {
    id: 'climb-asat',
    category: 'orbital',
    shortLabel: 'Near-Space ASAT',
    message: 'Climbing to near-space for Starlink intercept!',
  },
  {
    id: 'orbital-clear',
    category: 'orbital',
    shortLabel: 'Node Neutralized',
    message: 'Orbital node neutralized — pushing forward!',
  },
  {
    id: 'low-fuel',
    category: 'support',
    shortLabel: 'Low Fuel',
    message: 'Low fuel — heading for resupply!',
  },
  {
    id: 'need-cover',
    category: 'support',
    shortLabel: 'Need Cover',
    message: 'Need cover on my flank!',
  },
  {
    id: 'regroup-obj',
    category: 'support',
    shortLabel: 'Regroup OBJ',
    message: 'Regrouping on mission objective!',
  },
];

export interface RemotePlayerState {
  id: string;
  callsign: string;
  factionId: FactionId;
  role: SquadRoleId;
  missionId: MissionId;
  lat: number;
  lng: number;
  headingDeg: number;
  altitudeKm: number;
  aircraftName: string;
  jetLevel: 1 | 2 | 3;
  micMuted: boolean;
  speaking: boolean;
  cameraOn: boolean;
  status: PlayerFlightStatus;
  joinedAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  channel: ChatChannel;
  senderId: string;
  senderCallsign: string;
  factionId: FactionId;
  role: SquadRoleId;
  text: string;
  isCallout: boolean;
  timestamp: number;
}

export type RtcSignalPayload =
  | { kind: 'offer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'answer'; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

export type ClientWsEvent =
  | {
      type: 'room:join';
      roomId: string;
      callsign: string;
      factionId: FactionId;
      role: SquadRoleId;
      missionId: MissionId;
      lat: number;
      lng: number;
      altitudeKm: number;
      aircraftName: string;
      jetLevel: 1 | 2 | 3;
      status: PlayerFlightStatus;
    }
  | {
      type: 'player:telemetry';
      lat: number;
      lng: number;
      headingDeg: number;
      altitudeKm: number;
      aircraftName: string;
      jetLevel: 1 | 2 | 3;
      status: PlayerFlightStatus;
      role: SquadRoleId;
      factionId: FactionId;
      missionId: MissionId;
      callsign: string;
    }
  | {
      type: 'voice:state';
      micMuted: boolean;
      speaking: boolean;
      cameraOn: boolean;
    }
  | {
      type: 'chat:send';
      id: string;
      channel: ChatChannel;
      text: string;
      isCallout: boolean;
    }
  | {
      type: 'rtc:signal';
      toId: string;
      payload: RtcSignalPayload;
    };

export type ServerWsEvent =
  | {
      type: 'room:state';
      selfId: string;
      roomId: string;
      players: RemotePlayerState[];
      messages: ChatMessage[];
    }
  | {
      type: 'player:joined';
      player: RemotePlayerState;
    }
  | {
      type: 'player:updated';
      player: RemotePlayerState;
    }
  | {
      type: 'player:left';
      playerId: string;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    }
  | {
      type: 'rtc:signal';
      fromId: string;
      payload: RtcSignalPayload;
    };
