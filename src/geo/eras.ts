import type { FactionId } from './factions';

export type EraId = 'present' | 'past_ww1' | 'past_ww2' | 'future_ww3';
export type AircraftTier = 0 | 1 | 2 | 3;

export interface EraConfig {
  id: EraId;
  group: 'Past' | 'Present' | 'Future';
  label: string;
  shortLabel: string;
  isEasterEgg: boolean;
  subtitle: string;
  loreNote: string;
  speedScale: number;
  samDensityMult: number;
  navalFlavor: 'modern' | 'ww1' | 'ww2';
  orbitalLabel: string;
  tierNames: Record<AircraftTier, string>;
}

export const ERAS: Record<EraId, EraConfig> = {
  present: {
    id: 'present',
    group: 'Present',
    label: 'Present · Oil & Orbital Flashpoint',
    shortLabel: 'Present Era',
    isEasterEgg: false,
    subtitle: 'Modern multi-domain conflict across oil lanes, SAM rings, carriers & Starlink.',
    loreNote:
      'High-yield energy corridors fuel fifth-generation fighters while spy and relay satellites paint surface threats across oceans and mountain ranges.',
    speedScale: 1.0,
    samDensityMult: 1.0,
    navalFlavor: 'modern',
    orbitalLabel: 'Spy & Starlink Paint',
    tierNames: {
      0: 'Light Recon Prop (Cessna)',
      1: 'Workhorse Multirole Fighter',
      2: '5th-Gen Stealth Jet',
      3: 'Heavy Stealth Bomber Wing',
    },
  },
  past_ww1: {
    id: 'past_ww1',
    group: 'Past',
    label: 'WW1 Easter Egg · Biplane & Zeppelin Skies',
    shortLabel: 'WW1 Chrono-Rift',
    isEasterEgg: true,
    subtitle: 'Fragile biplanes, rigid Zeppelin airships, coastal dreadnoughts & trench flak.',
    loreNote:
      'Chrono-Rift anomaly shifts the Earth theater to 1917. Slower prop crossings test endurance while coastal dreadnoughts slug it out in narrow seas.',
    speedScale: 0.72,
    samDensityMult: 0.78,
    navalFlavor: 'ww1',
    orbitalLabel: 'Recon Balloon Paint',
    tierNames: {
      0: 'Light Scout Monoplane',
      1: 'Twin-Wing Biplane',
      2: 'Triplane Ace Interceptor',
      3: 'Imperial Zeppelin Airship',
    },
  },
  past_ww2: {
    id: 'past_ww2',
    group: 'Past',
    label: 'WW2 Easter Egg · Spitfire & Carrier Fleets',
    shortLabel: 'WW2 Chrono-Rift',
    isEasterEgg: true,
    subtitle: 'Classic prop dogfighters, U-boat naval hunts, and heavy strategic bomber formations.',
    loreNote:
      'World War II strategic air-sea escalation. Hunt surfaced submarines over the Atlantic and Pacific and climb back from liaison props into Spitfire and B-17 wings.',
    speedScale: 0.84,
    samDensityMult: 0.9,
    navalFlavor: 'ww2',
    orbitalLabel: 'Long-Range Radar Paint',
    tierNames: {
      0: 'Liaison Prop (Grasshopper)',
      1: 'Spitfire / Mustang Warbird',
      2: 'Twin-Boom Heavy Escort',
      3: 'Strategic Heavy Bomber',
    },
  },
  future_ww3: {
    id: 'future_ww3',
    group: 'Future',
    label: 'WW3 Easter Egg · Total Global Escalation',
    shortLabel: 'WW3 Escalation',
    isEasterEgg: true,
    subtitle: 'Hypersonic sixth-gen strike wings, dense SAM nets & relentless orbital painting.',
    loreNote:
      'Total global escalation across every ocean and continent. Dense air-defense umbrellas reward aggressive orbital target painting and salvaged rival weapon pods.',
    speedScale: 1.18,
    samDensityMult: 1.24,
    navalFlavor: 'modern',
    orbitalLabel: 'Orbital Strike Constellation',
    tierNames: {
      0: 'Emergency Reserve Prop',
      1: '6th-Gen Tactical Strike',
      2: 'Hypersonic Stealth Lead',
      3: 'Raider Orbital Bomber Wing',
    },
  },
};

export const ERA_LIST: EraConfig[] = [
  ERAS.present,
  ERAS.past_ww1,
  ERAS.past_ww2,
  ERAS.future_ww3,
];

export interface RivalMatchupPreset {
  id: string;
  label: string;
  playerFaction: FactionId;
  allyFactions: FactionId[];
  rivalSummary: string;
  recommendedEra: EraId;
}

export const RIVAL_MATCHUPS: RivalMatchupPreset[] = [
  {
    id: 'us_vs_china',
    label: 'US vs. China',
    playerFaction: 'usa',
    allyFactions: ['japan', 'eu'],
    rivalSummary: 'Pacific & South China Sea oil lanes · Carrier & ASAT escalation',
    recommendedEra: 'present',
  },
  {
    id: 'russia_vs_nato',
    label: 'Russia vs. NATO / EU',
    playerFaction: 'russia',
    allyFactions: ['china'],
    rivalSummary: 'Arctic shipping corridors & European air defenses',
    recommendedEra: 'present',
  },
  {
    id: 'eu_defense',
    label: 'EU / NATO Coalition',
    playerFaction: 'eu',
    allyFactions: ['usa', 'japan'],
    rivalSummary: 'Canard-delta interceptors defending North Atlantic & Gulf shipping',
    recommendedEra: 'present',
  },
  {
    id: 'dragon_spear',
    label: 'Eastern Orbital Axis',
    playerFaction: 'china',
    allyFactions: ['russia', 'dprk'],
    rivalSummary: 'Multi-domain Island Chain push with ASAT near-space dominance',
    recommendedEra: 'future_ww3',
  },
];

export type CustomRegionId = 'global' | 'hormuz' | 'arctic' | 'pacific' | 'europe' | 'gps';

export interface CustomMissionConfig {
  title: string;
  regionId: CustomRegionId;
  threatLevel: 'low' | 'medium' | 'high';
  targetCount: number;
  enableNaval: boolean;
  enableOrbital: boolean;
  startTier: AircraftTier;
}

export const DEFAULT_CUSTOM_MISSION: CustomMissionConfig = {
  title: 'Custom Global Theater',
  regionId: 'pacific',
  threatLevel: 'medium',
  targetCount: 6,
  enableNaval: true,
  enableOrbital: true,
  startTier: 1,
};

export const CUSTOM_REGION_CENTERS: Record<
  CustomRegionId,
  { label: string; lat: number; lng: number; radiusKm: number }
> = {
  global: { label: 'Full Globe', lat: 30, lng: 15, radiusKm: 12000 },
  hormuz: { label: 'Persian Gulf & Hormuz', lat: 26.5, lng: 56.2, radiusKm: 2400 },
  arctic: { label: 'Arctic Sea Lanes', lat: 73.5, lng: 18.0, radiusKm: 2900 },
  pacific: { label: 'Western Pacific & S. China Sea', lat: 18.0, lng: 122.0, radiusKm: 3200 },
  europe: { label: 'North Atlantic & Europe', lat: 51.0, lng: 6.0, radiusKm: 2800 },
  gps: { label: 'My Real-World GPS Sector', lat: 37.77, lng: -122.41, radiusKm: 2800 },
};
