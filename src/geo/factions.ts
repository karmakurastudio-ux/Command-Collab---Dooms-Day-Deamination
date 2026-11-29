export type FactionId = 'usa' | 'eu' | 'china' | 'japan' | 'russia' | 'dprk';
export type CraftType = 'jet' | 'helicopter' | 'drone' | 'airliner';
export type AirlinerBrand = 'boeing' | 'airbus';

export interface FactionAudioSignature {
  radioNotesHz: [number, number, number];
  engineBaseHz: number;
  rotorBladeHz: number;
  ordnancePitchHz: number;
}

export interface FactionConfig {
  id: FactionId;
  name: string;
  shortName: string;
  commanderTitle: string;
  commanderCallsign: string;
  doctrineSummary: string;
  level1Jet: string;
  level2Jet: string;
  level3Title: string;
  droneName: string;
  helicopterName: string;
  airlinerName: string;
  tankName: string;
  vesselName: string;
  resourceName: string;
  samSystemName: string; // Opposing SAM system deployed by hostile cities
  canShootStarlink: boolean;
  accentHex: number;
  jetPrimaryHex: number;
  jetSecondaryHex: number;
  audioSignature: FactionAudioSignature;
  hostileCityIds: string[];
  friendlyCityIds: string[];
}

export const FACTIONS: Record<FactionId, FactionConfig> = {
  usa: {
    id: 'usa',
    name: 'United States',
    shortName: 'USA',
    commanderTitle: 'Gen. Marcus Vance',
    commanderCallsign: 'EAGLE ACTUAL',
    doctrineSummary: 'Stealth air supremacy, Apache gunships & B-2 strategic wing.',
    level1Jet: 'F-22 Raptor',
    level2Jet: 'F-35 Lightning II',
    level3Title: 'F-35 + B-21 Wing',
    droneName: 'X-47B Stealth Drone',
    helicopterName: 'AH-64E Apache',
    airlinerName: 'Boeing 787-9 Dreamliner',
    tankName: 'M1A2 Abrams',
    vesselName: 'Nimitz Strike Carrier',
    resourceName: 'Oil & Logistics Hub',
    samSystemName: 'S-400 Triumf',
    canShootStarlink: false,
    accentHex: 0x3b82f6,
    jetPrimaryHex: 0x64748b,
    jetSecondaryHex: 0x1e293b,
    audioSignature: {
      radioNotesHz: [587.33, 880, 1174.66],
      engineBaseHz: 92,
      rotorBladeHz: 15.5,
      ordnancePitchHz: 480,
    },
    hostileCityIds: ['moscow', 'tehran', 'pyongyang', 'beijing', 'damascus', 'minsk', 'havana', 'caracas'],
    friendlyCityIds: ['sf', 'houston', 'nyc', 'london', 'tokyo', 'riyadh', 'dubai', 'oslo', 'sydney', 'seoul', 'singapore', 'paris', 'berlin', 'reykjavik', 'anchorage', 'honolulu'],
  },
  eu: {
    id: 'eu',
    name: 'EU Coalition',
    shortName: 'EU',
    commanderTitle: 'Cmdr. Elena Laurent',
    commanderCallsign: 'AEGIS EUROPA',
    doctrineSummary: 'Canard-delta interceptors, Tiger gunships & nEUROn UCAVs.',
    level1Jet: 'Eurofighter Typhoon',
    level2Jet: 'Dassault Rafale F4',
    level3Title: 'Rafale + nEUROn Wing',
    droneName: 'nEUROn Stealth Drone',
    helicopterName: 'EC665 Tiger HAD',
    airlinerName: 'Airbus A350-900 XWB',
    tankName: 'Leopard 2A7',
    vesselName: 'Horizon Frigate',
    resourceName: 'Energy Grid Hub',
    samSystemName: 'S-400 / Buk-M3',
    canShootStarlink: false,
    accentHex: 0x2563eb,
    jetPrimaryHex: 0x94a3b8,
    jetSecondaryHex: 0x1e3a8a,
    audioSignature: {
      radioNotesHz: [659.25, 987.77, 1318.51],
      engineBaseHz: 102,
      rotorBladeHz: 17.2,
      ordnancePitchHz: 540,
    },
    hostileCityIds: ['moscow', 'minsk', 'tehran', 'damascus', 'pyongyang', 'beijing', 'caracas'],
    friendlyCityIds: ['paris', 'berlin', 'london', 'oslo', 'lisbon', 'athens', 'reykjavik', 'istanbul', 'nyc', 'sf', 'tokyo', 'cairo', 'singapore', 'sydney'],
  },
  china: {
    id: 'china',
    name: 'China',
    shortName: 'CHN',
    commanderTitle: 'Adm. Wei Chen',
    commanderCallsign: 'DRAGON COMMAND',
    doctrineSummary: 'Long-range J-20 strike, Z-10 gunships & Near-Space ASAT capability.',
    level1Jet: 'Chengdu J-20',
    level2Jet: 'Shenyang J-35',
    level3Title: 'J-35 + GJ-11 Wing',
    droneName: 'GJ-11 Sharp Sword Drone',
    helicopterName: 'CAIC Z-10',
    airlinerName: 'Airbus A350 / C929',
    tankName: 'Type 99A MBT',
    vesselName: 'Type 003 Carrier',
    resourceName: 'Supply Convoy',
    samSystemName: 'Patriot PAC-3 / THAAD',
    canShootStarlink: true,
    accentHex: 0xef4444,
    jetPrimaryHex: 0x334155,
    jetSecondaryHex: 0x7f1d1d,
    audioSignature: {
      radioNotesHz: [523.25, 659.25, 783.99],
      engineBaseHz: 96,
      rotorBladeHz: 16.4,
      ordnancePitchHz: 440,
    },
    hostileCityIds: ['tokyo', 'seoul', 'sf', 'nyc', 'london', 'sydney', 'honolulu', 'paris'],
    friendlyCityIds: ['beijing', 'moscow', 'tehran', 'pyongyang', 'singapore', 'mumbai', 'dubai', 'riyadh', 'cairo', 'nairobi', 'lagos', 'rio', 'caracas', 'minsk'],
  },
  japan: {
    id: 'japan',
    name: 'Japan',
    shortName: 'JPN',
    commanderTitle: 'Adm. Kenji Takahashi',
    commanderCallsign: 'PACIFIC AEGIS',
    doctrineSummary: 'Maritime F-2/F-X strike wings, Ninja gunships & Aegis escorts.',
    level1Jet: 'Mitsubishi F-2',
    level2Jet: 'F-35J / F-X',
    level3Title: 'F-X + Loyal Wingman',
    droneName: 'F-X Wingman Drone',
    helicopterName: 'OH-1 / AH-64DJP',
    airlinerName: 'Boeing 787-10 ANA',
    tankName: 'Type 10 Hitomaru',
    vesselName: 'Izumo Helicopter Destroyer',
    resourceName: 'LNG / Oil Tanker',
    samSystemName: 'HQ-9 / S-400',
    canShootStarlink: false,
    accentHex: 0xe11d48,
    jetPrimaryHex: 0x1d4ed8,
    jetSecondaryHex: 0x0f172a,
    audioSignature: {
      radioNotesHz: [783.99, 987.77, 1174.66],
      engineBaseHz: 108,
      rotorBladeHz: 18.0,
      ordnancePitchHz: 590,
    },
    hostileCityIds: ['beijing', 'pyongyang', 'moscow', 'tehran', 'minsk', 'damascus'],
    friendlyCityIds: ['tokyo', 'seoul', 'singapore', 'sydney', 'auckland', 'honolulu', 'sf', 'nyc', 'london', 'paris', 'mumbai', 'dubai', 'reykjavik'],
  },
  russia: {
    id: 'russia',
    name: 'Russia',
    shortName: 'RUS',
    commanderTitle: 'Gen. Viktor Volkov',
    commanderCallsign: 'ARCTIC BEAR HQ',
    doctrineSummary: 'Su-57 supercruise, Ka-52 coaxial gunships & ASAT missiles.',
    level1Jet: 'Sukhoi Su-57 Felon',
    level2Jet: 'Su-75 Checkmate',
    level3Title: 'Su-75 + Okhotnik Wing',
    droneName: 'S-70 Okhotnik Drone',
    helicopterName: 'Ka-52 Alligator',
    airlinerName: 'Airbus A330 / Il-96',
    tankName: 'T-90M Proryv',
    vesselName: 'Kirov Battlecruiser',
    resourceName: 'Arctic Crude Depot',
    samSystemName: 'Patriot PAC-3 / NASAMS',
    canShootStarlink: true,
    accentHex: 0x0ea5e9,
    jetPrimaryHex: 0x475569,
    jetSecondaryHex: 0x0284c7,
    audioSignature: {
      radioNotesHz: [440, 523.25, 659.25],
      engineBaseHz: 84,
      rotorBladeHz: 13.8,
      ordnancePitchHz: 370,
    },
    hostileCityIds: ['nyc', 'sf', 'london', 'berlin', 'paris', 'oslo', 'tokyo', 'seoul'],
    friendlyCityIds: ['moscow', 'minsk', 'tehran', 'damascus', 'beijing', 'havana', 'caracas', 'cairo', 'mumbai', 'dubai', 'istanbul'],
  },
  dprk: {
    id: 'dprk',
    name: 'North Korea',
    shortName: 'PRK',
    commanderTitle: 'Marshal Pak Tae-ho',
    commanderCallsign: 'IRON SPEAR HQ',
    doctrineSummary: 'Fast MiG interceptors, Mi-24 Hind gunships & ASAT counter-space.',
    level1Jet: 'MiG-29 Fulcrum',
    level2Jet: 'MiG-31BM Foxhound',
    level3Title: 'MiG-31 + Saetbyol Wing',
    droneName: 'Saetbyol-4 Stealth Drone',
    helicopterName: 'Mi-24D Hind',
    airlinerName: 'Boeing 747 / Il-62M',
    tankName: 'Chonma-2 MBT',
    vesselName: 'Patrol Corvette',
    resourceName: 'Strategic Fuel Cache',
    samSystemName: 'Patriot PAC-3 / THAAD',
    canShootStarlink: true,
    accentHex: 0xf43f5e,
    jetPrimaryHex: 0x475569,
    jetSecondaryHex: 0x1e3a8a,
    audioSignature: {
      radioNotesHz: [392, 466.16, 587.33],
      engineBaseHz: 88,
      rotorBladeHz: 14.2,
      ordnancePitchHz: 340,
    },
    hostileCityIds: ['seoul', 'tokyo', 'honolulu', 'sf', 'nyc', 'london', 'sydney', 'oslo'],
    friendlyCityIds: ['pyongyang', 'beijing', 'moscow', 'tehran', 'damascus', 'minsk', 'havana', 'caracas', 'cairo'],
  },
};

export const FACTION_LIST: FactionConfig[] = [
  FACTIONS.usa,
  FACTIONS.russia,
  FACTIONS.china,
  FACTIONS.dprk,
  FACTIONS.eu,
  FACTIONS.japan,
];

export type OrdnanceType = 'bomb' | 'agm' | 'flare';

/**
 * Stealth jets use internal belly bomb bays; non-stealth jets & helicopters fire wing/stub-wing AGMs;
 * unarmed Boeing & Airbus commercial airliners deploy defensive countermeasure flares.
 */
export function getAircraftOrdnanceMode(
  factionId: FactionId,
  tier: 0 | 1 | 2 | 3,
  craftType: CraftType = 'jet'
): OrdnanceType {
  if (craftType === 'airliner') {
    return 'flare';
  }
  if (craftType === 'drone') {
    return 'bomb';
  }
  if (craftType === 'helicopter' || tier === 0) {
    return 'agm';
  }
  if (factionId === 'usa' || factionId === 'china' || factionId === 'russia') {
    return 'bomb';
  }
  if (factionId === 'japan' && tier >= 2) {
    return 'bomb';
  }
  return 'agm';
}

export function getCraftCategoryLabel(craftType: CraftType): string {
  switch (craftType) {
    case 'jet':
      return 'Fighter Jet';
    case 'helicopter':
      return 'Attack Helicopter';
    case 'drone':
      return 'Stealth Drone';
    case 'airliner':
      return 'Airliner';
  }
}

export type CommanderEvent =
  | 'launch'
  | 'capture'
  | 'levelup'
  | 'sam_lock'
  | 'sam_suppressed'
  | 'asat_kill'
  | 'low_fuel'
  | 'friendly_fire'
  | 'rescue_pickup'
  | 'rescue_complete'
  | 'supply_pickup'
  | 'escort_inbound'
  | 'refuel_complete'
  | 'victory'
  | 'defeat';

export function getCommanderCallout(
  factionId: FactionId,
  event: CommanderEvent,
  detail?: string
): string {
  const f = FACTIONS[factionId];
  const prefix = f.commanderCallsign;
  switch (event) {
    case 'launch':
      return `${prefix}: Airborne${detail ? ` over ${detail}` : ''}. Capture corridors and avoid friendly traffic.`;
    case 'capture':
      return `${prefix}: Secured${detail ? ` ${detail}` : ' objective'}. Fuel topped off and wing reinforced.`;
    case 'levelup':
      return `${prefix}: Clearance granted — ${detail ?? f.level2Jet} deployed.`;
    case 'sam_lock':
      return `${prefix}: SAM lock (${detail ?? 'hostile'})! Climb 45+ km, boost, or strike (G/E).`;
    case 'sam_suppressed':
      return `${prefix}: ${detail ?? 'SAM'} radar suppressed. Corridor open.`;
    case 'asat_kill':
      return `${prefix}: Orbital node neutralized. Fuel recovered.`;
    case 'low_fuel':
      return `${prefix}: Low fuel! Escort tanker inbound or follow beam to allied base.`;
    case 'friendly_fire':
      return `${prefix}: HOLD FIRE! ${detail ?? 'Friendly traffic'} is protected — zero damage, points deducted.`;
    case 'rescue_pickup':
      return `${prefix}: Survivors aboard from ${detail ?? 'distress zone'}! Return to any friendly base.`;
    case 'rescue_complete':
      return `${prefix}: Rescue airlift complete at ${detail ?? 'allied hub'}! Civilian & crew lives saved.`;
    case 'supply_pickup':
      return `${prefix}: Supply drop recovered (${detail ?? 'Fuel & Ordnance'}).`;
    case 'escort_inbound':
      return `${prefix}: Friendly escort & tanker on your wing — guiding toward ${detail ?? 'allied base'}.`;
    case 'refuel_complete':
      return `${prefix}: Mid-air escort fuel transfer complete.`;
    case 'victory':
      return `${prefix}: Theater secured. Ready for next sector.`;
    case 'defeat':
      return `${prefix}: Signal lost. Regroup and launch fresh sortie.`;
  }
}
