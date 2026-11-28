import type { BadgeId, ContrailId, LiveryId } from '../cosmetics/cosmetics';
import type { MissionId } from '../geo/missions';

export interface CareerStats {
  bestScore: number;
  bestBombers: number;
  totalStarlinks: number;
  totalSamsSuppressed: number;
  bestDistanceKm: number;
  completedMissions: Partial<Record<MissionId, boolean>>;
}

export interface CosmeticLoadoutPrefs {
  activeLiveryId: LiveryId;
  activeContrailId: ContrailId;
  activeBadgeId: BadgeId;
}

const CAREER_STORAGE_KEY = 'terraserpent_career_v1';
const LEGACY_BEST_KEY = 'terraserpent_raptor_best_v1';
const COSMETICS_STORAGE_KEY = 'skysnake_cosmetics_v1';

const DEFAULT_CAREER: CareerStats = {
  bestScore: 0,
  bestBombers: 0,
  totalStarlinks: 0,
  totalSamsSuppressed: 0,
  bestDistanceKm: 0,
  completedMissions: {},
};

const DEFAULT_COSMETICS: CosmeticLoadoutPrefs = {
  activeLiveryId: 'standard',
  activeContrailId: 'cyan_mach',
  activeBadgeId: 'cadet_wings',
};

export function loadCareerStats(): CareerStats {
  try {
    let legacyBest = 0;
    const legacyRaw = localStorage.getItem(LEGACY_BEST_KEY);
    if (legacyRaw) {
      legacyBest = Number(legacyRaw) || 0;
    }

    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_CAREER, bestScore: legacyBest };
    }

    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      bestScore: Math.max(legacyBest, Number(parsed.bestScore) || 0),
      bestBombers: Number(parsed.bestBombers) || 0,
      totalStarlinks: Number(parsed.totalStarlinks) || 0,
      totalSamsSuppressed: Number(parsed.totalSamsSuppressed) || 0,
      bestDistanceKm: Number(parsed.bestDistanceKm) || 0,
      completedMissions:
        parsed.completedMissions && typeof parsed.completedMissions === 'object'
          ? parsed.completedMissions
          : {},
    };
  } catch {
    return { ...DEFAULT_CAREER };
  }
}

export function saveCareerStats(next: CareerStats): void {
  try {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadCosmeticPrefs(): CosmeticLoadoutPrefs {
  try {
    const raw = localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COSMETICS };
    const parsed = JSON.parse(raw) as Partial<CosmeticLoadoutPrefs>;
    return {
      activeLiveryId: parsed.activeLiveryId || 'standard',
      activeContrailId: parsed.activeContrailId || 'cyan_mach',
      activeBadgeId: parsed.activeBadgeId || 'cadet_wings',
    };
  } catch {
    return { ...DEFAULT_COSMETICS };
  }
}

export function saveCosmeticPrefs(next: CosmeticLoadoutPrefs): void {
  try {
    localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function recordSortieResult(
  prev: CareerStats,
  params: {
    score: number;
    bombersInLine: number;
    starlinksDestroyed: number;
    samsSuppressed?: number;
    distanceKm?: number;
    completedMissionId?: MissionId;
  }
): CareerStats {
  const next: CareerStats = {
    bestScore: Math.max(prev.bestScore, params.score),
    bestBombers: Math.max(prev.bestBombers, params.bombersInLine),
    totalStarlinks: prev.totalStarlinks + params.starlinksDestroyed,
    totalSamsSuppressed: prev.totalSamsSuppressed + (params.samsSuppressed ?? 0),
    bestDistanceKm: Math.max(prev.bestDistanceKm, params.distanceKm ?? 0),
    completedMissions: {
      ...prev.completedMissions,
      ...(params.completedMissionId ? { [params.completedMissionId]: true } : {}),
    },
  };
  saveCareerStats(next);
  return next;
}
