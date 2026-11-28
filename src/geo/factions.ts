export type FactionId = 'usa' | 'eu' | 'china' | 'japan' | 'russia' | 'dprk';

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
  bomberName: string;
  resourceName: string;
  samSystemName: string; // Opposing SAM system deployed by hostile cities
  canShootStarlink: boolean;
  accentHex: number;
  jetPrimaryHex: number;
  jetSecondaryHex: number;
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
    doctrineSummary: 'Stealth air supremacy, internal JDAM bays & B-2 strategic wing.',
    level1Jet: 'F-22 Raptor',
    level2Jet: 'F-35 Lightning II',
    level3Title: 'F-35 + B-2 Wing',
    bomberName: 'B-2 Spirit',
    resourceName: 'Oil & Logistics Hub',
    samSystemName: 'S-400 Triumf',
    canShootStarlink: false,
    accentHex: 0x3b82f6,
    jetPrimaryHex: 0x64748b,
    jetSecondaryHex: 0x1e293b,
    hostileCityIds: ['moscow', 'tehran', 'pyongyang', 'beijing', 'damascus', 'minsk', 'havana', 'caracas'],
    friendlyCityIds: ['sf', 'houston', 'nyc', 'london', 'tokyo', 'riyadh', 'dubai', 'oslo', 'sydney', 'seoul', 'singapore', 'paris', 'berlin', 'reykjavik', 'anchorage', 'honolulu'],
  },
  eu: {
    id: 'eu',
    name: 'EU Coalition',
    shortName: 'EU',
    commanderTitle: 'Cmdr. Elena Laurent',
    commanderCallsign: 'AEGIS EUROPA',
    doctrineSummary: 'Canard-delta interceptors, wing-pylon AGM barrages & nEUROn UCAVs.',
    level1Jet: 'Eurofighter Typhoon',
    level2Jet: 'Dassault Rafale F4',
    level3Title: 'Rafale + nEUROn Wing',
    bomberName: 'nEUROn Stealth',
    resourceName: 'Energy Grid Hub',
    samSystemName: 'S-400 / Buk-M3',
    canShootStarlink: false,
    accentHex: 0x2563eb,
    jetPrimaryHex: 0x94a3b8,
    jetSecondaryHex: 0x1e3a8a,
    hostileCityIds: ['moscow', 'minsk', 'tehran', 'damascus', 'pyongyang', 'beijing', 'caracas'],
    friendlyCityIds: ['paris', 'berlin', 'london', 'oslo', 'lisbon', 'athens', 'reykjavik', 'istanbul', 'nyc', 'sf', 'tokyo', 'cairo', 'singapore', 'sydney'],
  },
  china: {
    id: 'china',
    name: 'China',
    shortName: 'CHN',
    commanderTitle: 'Adm. Wei Chen',
    commanderCallsign: 'DRAGON COMMAND',
    doctrineSummary: 'Long-range J-20 stealth strike, H-20 bombers & Near-Space ASAT capability.',
    level1Jet: 'Chengdu J-20',
    level2Jet: 'Shenyang J-35',
    level3Title: 'J-35 + H-20 Wing',
    bomberName: 'Xian H-20',
    resourceName: 'Supply Convoy',
    samSystemName: 'Patriot PAC-3 / THAAD',
    canShootStarlink: true,
    accentHex: 0xef4444,
    jetPrimaryHex: 0x334155,
    jetSecondaryHex: 0x7f1d1d,
    hostileCityIds: ['tokyo', 'seoul', 'sf', 'nyc', 'london', 'sydney', 'honolulu', 'paris'],
    friendlyCityIds: ['beijing', 'moscow', 'tehran', 'pyongyang', 'singapore', 'mumbai', 'dubai', 'riyadh', 'cairo', 'nairobi', 'lagos', 'rio', 'caracas', 'minsk'],
  },
  japan: {
    id: 'japan',
    name: 'Japan',
    shortName: 'JPN',
    commanderTitle: 'Adm. Kenji Takahashi',
    commanderCallsign: 'PACIFIC AEGIS',
    doctrineSummary: 'Maritime strike transitions from F-2 pylon AGMs to F-X stealth bays.',
    level1Jet: 'Mitsubishi F-2',
    level2Jet: 'F-35J / F-X',
    level3Title: 'F-X + Stealth Wing',
    bomberName: 'F-X Stealth Wing',
    resourceName: 'LNG / Oil Tanker',
    samSystemName: 'HQ-9 / S-400',
    canShootStarlink: false,
    accentHex: 0xe11d48,
    jetPrimaryHex: 0x1d4ed8,
    jetSecondaryHex: 0x0f172a,
    hostileCityIds: ['beijing', 'pyongyang', 'moscow', 'tehran', 'minsk', 'damascus'],
    friendlyCityIds: ['tokyo', 'seoul', 'singapore', 'sydney', 'auckland', 'honolulu', 'sf', 'nyc', 'london', 'paris', 'mumbai', 'dubai', 'reykjavik'],
  },
  russia: {
    id: 'russia',
    name: 'Russia',
    shortName: 'RUS',
    commanderTitle: 'Gen. Viktor Volkov',
    commanderCallsign: 'ARCTIC BEAR HQ',
    doctrineSummary: 'High-altitude Su-57 supercruise, PAK DA wings & anti-satellite missiles.',
    level1Jet: 'Sukhoi Su-57 Felon',
    level2Jet: 'Su-75 Checkmate',
    level3Title: 'Su-75 + PAK DA Wing',
    bomberName: 'PAK DA Bomber',
    resourceName: 'Arctic Crude Depot',
    samSystemName: 'Patriot PAC-3 / NASAMS',
    canShootStarlink: true,
    accentHex: 0x0ea5e9,
    jetPrimaryHex: 0x475569,
    jetSecondaryHex: 0x0284c7,
    hostileCityIds: ['nyc', 'sf', 'london', 'berlin', 'paris', 'oslo', 'tokyo', 'seoul'],
    friendlyCityIds: ['moscow', 'minsk', 'tehran', 'damascus', 'beijing', 'havana', 'caracas', 'cairo', 'mumbai', 'dubai', 'istanbul'],
  },
  dprk: {
    id: 'dprk',
    name: 'North Korea',
    shortName: 'PRK',
    commanderTitle: 'Marshal Pak Tae-ho',
    commanderCallsign: 'IRON SPEAR HQ',
    doctrineSummary: 'Fast MiG interceptor runs, pylon AGMs & orbital counter-space strikes.',
    level1Jet: 'MiG-29 Fulcrum',
    level2Jet: 'MiG-31BM Foxhound',
    level3Title: 'MiG-31 + H-6 Stealth Wing',
    bomberName: 'H-6K Stealth Wing',
    resourceName: 'Strategic Fuel Cache',
    samSystemName: 'Patriot PAC-3 / THAAD',
    canShootStarlink: true,
    accentHex: 0xf43f5e,
    jetPrimaryHex: 0x475569,
    jetSecondaryHex: 0x1e3a8a,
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

export type OrdnanceType = 'bomb' | 'agm';

/**
 * Stealth jets (F-22, F-35, J-20, J-35, Su-57, Su-75, F-35J/F-X) use internal belly bomb bays;
 * non-stealth/multirole strike jets (Typhoon, Rafale, F-2, MiG-29, MiG-31) launch powered AGMs from under-wing pylons.
 */
export function getAircraftOrdnanceMode(factionId: FactionId, tier: 0 | 1 | 2 | 3): OrdnanceType {
  if (tier === 0) {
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

export type CommanderEvent =
  | 'launch'
  | 'capture'
  | 'levelup'
  | 'sam_lock'
  | 'sam_suppressed'
  | 'asat_kill'
  | 'low_fuel'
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
      return `${prefix}: Squadron airborne${detail ? ` over ${detail}` : ''}. Secure supply corridors and suppress hostile SAM batteries.`;
    case 'capture':
      return `${prefix}: Resupply secured${detail ? ` at ${detail}` : ''}. Escort wing reinforced and fuel tanks topped off.`;
    case 'levelup':
      return `${prefix}: Airframe clearance granted — ${detail ?? f.level2Jet} deployed with full escort formation.`;
    case 'sam_lock':
      return `${prefix}: Radar lock from ${detail ?? 'enemy SAM'}! Climb past 55 km, pop afterburners, or strike with ordnance (G/E).`;
    case 'sam_suppressed':
      return `${prefix}: Direct hit on ${detail ?? 'enemy radar'}! Air defense corridor clear—press the advance.`;
    case 'asat_kill':
      return `${prefix}: Orbital relay neutralized! Escort squadron expanded and reserve fuel recovered.`;
    case 'low_fuel':
      return `${prefix}: Bingo fuel alert! Drop below 32 km and capture the next logistics hub immediately.`;
    case 'victory':
      return `${prefix}: Theater secured. Command authorizes immediate redeployment to the next operational sector.`;
    case 'defeat':
      return `${prefix}: Signal lost over hostile airspace. Regroup squadrons and launch a fresh tactical sortie.`;
  }
}
