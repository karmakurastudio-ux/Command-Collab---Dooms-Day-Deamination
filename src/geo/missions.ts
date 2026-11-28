export type MissionId = 'home' | 'hormuz' | 'arctic' | 'island_chain' | 'global' | 'custom';

export interface MissionConfig {
  id: MissionId;
  chapter: 1 | 2 | 3 | 4 | 5 | 6;
  code: string;
  storyPhase: string;
  name: string;
  shortLabel: string;
  description: string;
  narrativeBrief: string;
  terrainFocus: string;
  threatSummary: string;
  winConditionLabel: string;
  nextMissionId: MissionId | null;
  useOriginCoords: boolean;
  centerLat: number;
  centerLng: number;
  regionRadiusKm: number;
  targetCount: number;
  samCooldownMult: number;
  samRadarMult: number;
  defenseLabel: string;
}

export const MISSIONS: Record<MissionId, MissionConfig> = {
  home: {
    id: 'home',
    chapter: 1,
    code: 'M1',
    storyPhase: 'Act I · Flashpoint Oil & First Contact',
    name: 'Home Airspace',
    shortLabel: 'M1: Home Airspace',
    description: 'Centers on your real-world GPS sector or chosen allied airbase.',
    narrativeBrief:
      'Sudden oil embargoes and rogue strikes ignite border clashes. Establish air superiority over home airspace, link with orbiting spy satellites, refuel at allied hubs, and recover from heavy flak without abrupt defeat.',
    terrainFocus: 'Domestic Coastlines, Oil Hubs & Alpine Corridors (GPS-Centered)',
    threatSummary: 'Regional SAM batteries · Spy & Starlink recon sweeps',
    winConditionLabel: 'Secure 6 logistics & oil hubs below 32 km altitude',
    nextMissionId: 'hormuz',
    useOriginCoords: true,
    centerLat: 37.7749,
    centerLng: -122.4194,
    regionRadiusKm: 3200,
    targetCount: 6,
    samCooldownMult: 1.05,
    samRadarMult: 0.96,
    defenseLabel: 'Standard',
  },
  hormuz: {
    id: 'hormuz',
    chapter: 2,
    code: 'M2',
    storyPhase: 'Act I · Black Gold Chokepoint',
    name: 'Strait of Hormuz',
    shortLabel: 'M2: Black Gold Chokepoint',
    description: 'Persian Gulf oil corridor under coastal SAM rings & naval blockades.',
    narrativeBrief:
      'Whoever controls the Strait of Hormuz pipeline dictates global sortie tempo. Thread mountain ridges, paint hostile naval patrol craft from orbit, salvage stolen missiles, and reopen crude tanker routes.',
    terrainFocus: 'Zagros Ridges, Iranian Plateau & Persian Gulf Shipping Lane',
    threatSummary: 'Coastal SAM domes · Naval patrol ships & submarines',
    winConditionLabel: 'Secure 6 gulf oil hubs while neutralizing naval & SAM threats',
    nextMissionId: 'arctic',
    useOriginCoords: false,
    centerLat: 26.56,
    centerLng: 56.25,
    regionRadiusKm: 2300,
    targetCount: 6,
    samCooldownMult: 0.85,
    samRadarMult: 1.1,
    defenseLabel: 'High SAM',
  },
  arctic: {
    id: 'arctic',
    chapter: 3,
    code: 'M3',
    storyPhase: 'Act II · Deep Blue Hunter',
    name: 'Polar Drift',
    shortLabel: 'M3: Deep Blue Hunter',
    description: 'Arctic sea lanes, submarines under polar ice, and high-latitude orbital relays.',
    narrativeBrief:
      'Skirmishes widen into multi-domain escalation. Rival submarines stalk Arctic tanker lanes beneath high-inclination spy satellites—pair orbital target painting with anti-shipping strikes.',
    terrainFocus: 'Ural & Siberian Ranges, Scandinavian Fjords & Arctic Ocean',
    threatSummary: 'Attack submarines · Polar SAM rings · Orbital relays',
    winConditionLabel: 'Secure 7 polar crude depots across Arctic air & sea corridors',
    nextMissionId: 'island_chain',
    useOriginCoords: false,
    centerLat: 73.5,
    centerLng: 18.0,
    regionRadiusKm: 2900,
    targetCount: 7,
    samCooldownMult: 0.92,
    samRadarMult: 1.06,
    defenseLabel: 'Multi-Domain',
  },
  island_chain: {
    id: 'island_chain',
    chapter: 4,
    code: 'M4',
    storyPhase: 'Act II · Stolen Arsenal',
    name: 'Island Chain',
    shortLabel: 'M4: Stolen Arsenal',
    description: 'Contested Pacific carrier groups, stealth interceptions, and salvaged weapon pods.',
    narrativeBrief:
      'Full carrier groups and layered SAM umbrellas clash across the First Island Chain. Raid rival ships and airfields for salvaged hardware, climb from workhorse jets into stealth bombers, or test Chrono-Rift eras in the Era Drawer.',
    terrainFocus: 'East Asian Rim, Himalayan Approaches & Western Pacific',
    threatSummary: 'Carrier strike groups · Submarines · Layered maritime SAMs',
    winConditionLabel: 'Capture 8 forward Pacific hubs & salvage rival weapon pods',
    nextMissionId: 'global',
    useOriginCoords: false,
    centerLat: 15.2,
    centerLng: 115.4,
    regionRadiusKm: 2900,
    targetCount: 8,
    samCooldownMult: 0.82,
    samRadarMult: 1.14,
    defenseLabel: 'Contested',
  },
  global: {
    id: 'global',
    chapter: 5,
    code: 'M5',
    storyPhase: 'Act IV · Global Dominance Endgame',
    name: 'Apex Dominance',
    shortLabel: 'M5: Global Dominance',
    description: 'Full planetary theater across every continent, ocean fleet, and orbital plane.',
    narrativeBrief:
      'With oil pipelines contested and stolen rival tech wired into your hangar, command a decisive global push across Air, Naval, Ground, and Space domains to claim world supremacy.',
    terrainFocus: 'All Continents · Rockies, Alps, Urals, Himalayas & Global Oceans',
    threatSummary: 'Full planetary SAM rings · Multi-ocean fleets · Satellite relays',
    winConditionLabel: 'Secure 10 intercontinental hubs for Global Dominance',
    nextMissionId: null,
    useOriginCoords: false,
    centerLat: 35.0,
    centerLng: 12.0,
    regionRadiusKm: 12000,
    targetCount: 10,
    samCooldownMult: 0.76,
    samRadarMult: 1.2,
    defenseLabel: 'Maximum',
  },
  custom: {
    id: 'custom',
    chapter: 6,
    code: 'CSTM',
    storyPhase: 'Custom Skirmish · Self-Made Mission',
    name: 'Custom Operation',
    shortLabel: 'Custom Theater',
    description: 'Player-configured custom conflict with adjustable threat, naval/orbital layers, and era.',
    narrativeBrief:
      'Custom theater skirmish configured by Theater Command. Choose any era in the Era Drawer, set threat intensity, form coalition alliances, and deploy immediately.',
    terrainFocus: 'User-Selected Global Sector',
    threatSummary: 'Configured Threat Density · Multi-Domain Optional',
    winConditionLabel: 'Secure configured regional objectives',
    nextMissionId: null,
    useOriginCoords: false,
    centerLat: 18.0,
    centerLng: 122.0,
    regionRadiusKm: 3200,
    targetCount: 6,
    samCooldownMult: 1.0,
    samRadarMult: 1.0,
    defenseLabel: 'Custom',
  },
};

export const CAMPAIGN_MISSION_LIST: MissionConfig[] = [
  MISSIONS.home,
  MISSIONS.hormuz,
  MISSIONS.arctic,
  MISSIONS.island_chain,
  MISSIONS.global,
];

export const MISSION_LIST: MissionConfig[] = [
  ...CAMPAIGN_MISSION_LIST,
  MISSIONS.custom,
];
