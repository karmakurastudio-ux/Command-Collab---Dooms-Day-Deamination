import type { CareerStats } from '../storage/careerStore';

export type LiveryId = 'standard' | 'arctic_ghost' | 'solar_gold' | 'night_obsidian';
export type ContrailId = 'cyan_mach' | 'emerald_plasma' | 'amber_flare' | 'crimson_afterburn';
export type BadgeId =
  | 'cadet_wings'
  | 'home_shield'
  | 'gulf_spear'
  | 'polar_star'
  | 'pacific_aegis'
  | 'global_apex';

export interface LiveryConfig {
  id: LiveryId;
  name: string;
  unlockHint: string;
  swatchHex: string;
  overrideColors: {
    primaryHex: number;
    secondaryHex: number;
    accentHex: number;
  } | null;
  isUnlocked: (stats: CareerStats) => boolean;
}

export interface ContrailConfig {
  id: ContrailId;
  name: string;
  unlockHint: string;
  swatchHex: string;
  primaryHex: number;
  tailHex: number;
  isUnlocked: (stats: CareerStats) => boolean;
}

export interface BadgeConfig {
  id: BadgeId;
  name: string;
  shortLabel: string;
  unlockHint: string;
  accentClass: string;
  isUnlocked: (stats: CareerStats) => boolean;
}

export const LIVERIES: Record<LiveryId, LiveryConfig> = {
  standard: {
    id: 'standard',
    name: 'Coalition Factory',
    unlockHint: 'Starter Fleet Livery',
    swatchHex: '#64748B',
    overrideColors: null,
    isUnlocked: () => true,
  },
  arctic_ghost: {
    id: 'arctic_ghost',
    name: 'Arctic Ghost',
    unlockHint: 'Clear M3 Polar Drift or fly 25,000+ km',
    swatchHex: '#E2E8F0',
    overrideColors: {
      primaryHex: 0xe2e8f0,
      secondaryHex: 0x38bdf8,
      accentHex: 0x7dd3fc,
    },
    isUnlocked: (s) => Boolean(s.completedMissions.arctic) || s.bestDistanceKm >= 25000,
  },
  solar_gold: {
    id: 'solar_gold',
    name: 'Solar Vanguard',
    unlockHint: 'Clear M2 Hormuz or 1,500+ Influence',
    swatchHex: '#FBBF24',
    overrideColors: {
      primaryHex: 0x334155,
      secondaryHex: 0xb45309,
      accentHex: 0xfbbf24,
    },
    isUnlocked: (s) => Boolean(s.completedMissions.hormuz) || s.bestScore >= 1500,
  },
  night_obsidian: {
    id: 'night_obsidian',
    name: 'Obsidian Stealth',
    unlockHint: 'Suppress 5+ SAMs or clear M5 Apex',
    swatchHex: '#0F172A',
    overrideColors: {
      primaryHex: 0x0f172a,
      secondaryHex: 0x1e293b,
      accentHex: 0x22d3ee,
    },
    isUnlocked: (s) => Boolean(s.completedMissions.global) || s.totalSamsSuppressed >= 5,
  },
};

export const LIVERY_LIST: LiveryConfig[] = [
  LIVERIES.standard,
  LIVERIES.arctic_ghost,
  LIVERIES.solar_gold,
  LIVERIES.night_obsidian,
];

export const CONTRAILS: Record<ContrailId, ContrailConfig> = {
  cyan_mach: {
    id: 'cyan_mach',
    name: 'Mach Cyan',
    unlockHint: 'Standard Supersonic Trail',
    swatchHex: '#38BDF8',
    primaryHex: 0x38bdf8,
    tailHex: 0xe2e8f0,
    isUnlocked: () => true,
  },
  emerald_plasma: {
    id: 'emerald_plasma',
    name: 'Emerald Horizon',
    unlockHint: 'Clear M1: Home Airspace',
    swatchHex: '#10B981',
    primaryHex: 0x10b981,
    tailHex: 0xa7f3d0,
    isUnlocked: (s) => Boolean(s.completedMissions.home),
  },
  amber_flare: {
    id: 'amber_flare',
    name: 'Solar Afterburn',
    unlockHint: 'Deploy 3+ Stealth Wingmen',
    swatchHex: '#F59E0B',
    primaryHex: 0xf59e0b,
    tailHex: 0xfde68a,
    isUnlocked: (s) => s.bestBombers >= 3,
  },
  crimson_afterburn: {
    id: 'crimson_afterburn',
    name: 'Crimson Interceptor',
    unlockHint: 'Hit 2+ Starlinks or clear M4',
    swatchHex: '#F43F5E',
    primaryHex: 0xf43f5e,
    tailHex: 0xfecdd3,
    isUnlocked: (s) => s.totalStarlinks >= 2 || Boolean(s.completedMissions.island_chain),
  },
};

export const CONTRAIL_LIST: ContrailConfig[] = [
  CONTRAILS.cyan_mach,
  CONTRAILS.emerald_plasma,
  CONTRAILS.amber_flare,
  CONTRAILS.crimson_afterburn,
];

export const BADGES: Record<BadgeId, BadgeConfig> = {
  cadet_wings: {
    id: 'cadet_wings',
    name: 'Flight Wings',
    shortLabel: 'Cadet Wings',
    unlockHint: 'Active Pilot Commission',
    accentClass: 'text-slate-300 border-slate-600',
    isUnlocked: () => true,
  },
  home_shield: {
    id: 'home_shield',
    name: 'Home Guardian',
    shortLabel: 'Home Shield',
    unlockHint: 'Clear M1: Home Airspace',
    accentClass: 'text-cyan-300 border-cyan-500/60',
    isUnlocked: (s) => Boolean(s.completedMissions.home),
  },
  gulf_spear: {
    id: 'gulf_spear',
    name: 'Hormuz Spearhead',
    shortLabel: 'Gulf Spear',
    unlockHint: 'Clear M2: Strait of Hormuz',
    accentClass: 'text-amber-300 border-amber-500/60',
    isUnlocked: (s) => Boolean(s.completedMissions.hormuz),
  },
  polar_star: {
    id: 'polar_star',
    name: 'Arctic Navigator',
    shortLabel: 'Polar Star',
    unlockHint: 'Clear M3: Polar Drift',
    accentClass: 'text-sky-300 border-sky-500/60',
    isUnlocked: (s) => Boolean(s.completedMissions.arctic),
  },
  pacific_aegis: {
    id: 'pacific_aegis',
    name: 'Pacific Vanguard',
    shortLabel: 'Pacific Aegis',
    unlockHint: 'Clear M4: Island Chain',
    accentClass: 'text-rose-300 border-rose-500/60',
    isUnlocked: (s) => Boolean(s.completedMissions.island_chain),
  },
  global_apex: {
    id: 'global_apex',
    name: 'Global Horizon Apex',
    shortLabel: 'Global Apex',
    unlockHint: 'Clear M5: Apex Dominance',
    accentClass: 'text-emerald-300 border-emerald-500/60',
    isUnlocked: (s) => Boolean(s.completedMissions.global),
  },
};

export const BADGE_LIST: BadgeConfig[] = [
  BADGES.cadet_wings,
  BADGES.home_shield,
  BADGES.gulf_spear,
  BADGES.polar_star,
  BADGES.pacific_aegis,
  BADGES.global_apex,
];
