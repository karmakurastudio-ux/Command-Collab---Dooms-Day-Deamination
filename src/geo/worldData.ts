import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-50m.json';
import { FACTIONS, type FactionId } from './factions';
import { MISSIONS, type MissionId } from './missions';

export const EARTH_RADIUS_KM = 6371;
export const GLOBE_RADIUS = 28;

export type CityAlliance = 'friendly' | 'hostile';

export interface WorldLocation {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  kind: 'city' | 'landmark' | 'gps';
  alliance: CityAlliance;
}

export const WORLD_LOCATIONS: WorldLocation[] = [
  // Friendly / Allied Oil & Influence Hubs
  { id: 'sf', name: 'San Francisco', country: 'United States', lat: 37.7749, lng: -122.4194, kind: 'city', alliance: 'friendly' },
  { id: 'houston', name: 'Houston', country: 'United States', lat: 29.7604, lng: -95.3698, kind: 'city', alliance: 'friendly' },
  { id: 'nyc', name: 'New York', country: 'United States', lat: 40.7128, lng: -74.006, kind: 'city', alliance: 'friendly' },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503, kind: 'city', alliance: 'friendly' },
  { id: 'london', name: 'London', country: 'United Kingdom', lat: 51.5072, lng: -0.1276, kind: 'city', alliance: 'friendly' },
  { id: 'paris', name: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522, kind: 'city', alliance: 'friendly' },
  { id: 'riyadh', name: 'Riyadh', country: 'Saudi Arabia', lat: 24.7136, lng: 46.6753, kind: 'city', alliance: 'friendly' },
  { id: 'dubai', name: 'Abu Dhabi', country: 'United Arab Emirates', lat: 24.4539, lng: 54.3773, kind: 'city', alliance: 'friendly' },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', lat: 30.0444, lng: 31.2357, kind: 'city', alliance: 'friendly' },
  { id: 'sydney', name: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093, kind: 'city', alliance: 'friendly' },
  { id: 'rio', name: 'Rio de Janeiro', country: 'Brazil', lat: -22.9068, lng: -43.1729, kind: 'city', alliance: 'friendly' },
  { id: 'reykjavik', name: 'Reykjavik', country: 'Iceland', lat: 64.1466, lng: -21.9426, kind: 'city', alliance: 'friendly' },
  { id: 'oslo', name: 'Oslo', country: 'Norway', lat: 59.9139, lng: 10.7522, kind: 'city', alliance: 'friendly' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198, kind: 'city', alliance: 'friendly' },
  { id: 'mumbai', name: 'Mumbai', country: 'India', lat: 19.076, lng: 72.8777, kind: 'city', alliance: 'friendly' },
  { id: 'seoul', name: 'Seoul', country: 'South Korea', lat: 37.5665, lng: 126.978, kind: 'city', alliance: 'friendly' },
  { id: 'istanbul', name: 'Istanbul', country: 'Turkey', lat: 41.0082, lng: 28.9784, kind: 'city', alliance: 'friendly' },
  { id: 'nairobi', name: 'Nairobi', country: 'Kenya', lat: -1.2921, lng: 36.8219, kind: 'city', alliance: 'friendly' },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', lat: 6.5244, lng: 3.3792, kind: 'city', alliance: 'friendly' },
  { id: 'toronto', name: 'Calgary', country: 'Canada', lat: 51.0447, lng: -114.0719, kind: 'city', alliance: 'friendly' },
  { id: 'anchorage', name: 'Prudhoe Bay', country: 'United States', lat: 70.2553, lng: -148.3372, kind: 'landmark', alliance: 'friendly' },
  { id: 'berlin', name: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.405, kind: 'city', alliance: 'friendly' },
  { id: 'mexico', name: 'Mexico City', country: 'Mexico', lat: 19.4326, lng: -99.1332, kind: 'city', alliance: 'friendly' },
  { id: 'lima', name: 'Lima', country: 'Peru', lat: -12.0464, lng: -77.0428, kind: 'city', alliance: 'friendly' },
  { id: 'buenosaires', name: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lng: -58.3816, kind: 'city', alliance: 'friendly' },
  { id: 'capetown', name: 'Cape Town', country: 'South Africa', lat: -33.9249, lng: 18.4241, kind: 'city', alliance: 'friendly' },
  { id: 'honolulu', name: 'Honolulu', country: 'United States', lat: 21.3069, lng: -157.8583, kind: 'landmark', alliance: 'friendly' },
  { id: 'auckland', name: 'Auckland', country: 'New Zealand', lat: -36.8485, lng: 174.7633, kind: 'city', alliance: 'friendly' },
  { id: 'lisbon', name: 'Lisbon', country: 'Portugal', lat: 38.7223, lng: -9.1393, kind: 'city', alliance: 'friendly' },
  { id: 'athens', name: 'Athens', country: 'Greece', lat: 37.9838, lng: 23.7275, kind: 'city', alliance: 'friendly' },

  // Unfriendly / Contested Cities with Active SAM Air Defenses
  { id: 'moscow', name: 'Moscow', country: 'Russia', lat: 55.7558, lng: 37.6173, kind: 'city', alliance: 'hostile' },
  { id: 'tehran', name: 'Tehran', country: 'Iran', lat: 35.6892, lng: 51.389, kind: 'city', alliance: 'hostile' },
  { id: 'pyongyang', name: 'Pyongyang', country: 'North Korea', lat: 39.0392, lng: 125.7625, kind: 'city', alliance: 'hostile' },
  { id: 'beijing', name: 'Beijing', country: 'China', lat: 39.9042, lng: 116.4074, kind: 'city', alliance: 'hostile' },
  { id: 'damascus', name: 'Damascus', country: 'Syria', lat: 33.5138, lng: 36.2765, kind: 'city', alliance: 'hostile' },
  { id: 'minsk', name: 'Minsk', country: 'Belarus', lat: 53.9006, lng: 27.559, kind: 'city', alliance: 'hostile' },
  { id: 'havana', name: 'Havana', country: 'Cuba', lat: 23.1136, lng: -82.3666, kind: 'city', alliance: 'hostile' },
  { id: 'caracas', name: 'Caracas', country: 'Venezuela', lat: 10.4806, lng: -66.9036, kind: 'city', alliance: 'hostile' },
];

export const FRIENDLY_LOCATIONS = WORLD_LOCATIONS.filter((l) => l.alliance === 'friendly');
export const HOSTILE_SAM_CITIES = WORLD_LOCATIONS.filter((l) => l.alliance === 'hostile');

export interface CountryFeature {
  name: string;
  polygons: number[][][][]; // MultiPolygon coordinate rings [poly][ring][pt][lng, lat]
  bbox: { minLng: number; maxLng: number; minLat: number; maxLat: number };
}

let cachedFeatures: CountryFeature[] | null = null;

export function getCountryFeatures(): CountryFeature[] {
  if (cachedFeatures) return cachedFeatures;

  const topo = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const geo = feature(topo, topo.objects.countries);

  const list: CountryFeature[] = [];
  for (const feat of geo.features) {
    const name = feat.properties?.name || 'Territory';
    const geom = feat.geometry;
    if (!geom) continue;

    let polygons: number[][][][] = [];
    if (geom.type === 'Polygon') {
      polygons = [geom.coordinates as number[][][]];
    } else if (geom.type === 'MultiPolygon') {
      polygons = geom.coordinates as number[][][][];
    }

    let minLng = 180;
    let maxLng = -180;
    let minLat = 90;
    let maxLat = -90;

    for (const poly of polygons) {
      for (const ring of poly) {
        for (const pt of ring) {
          if (pt[0] < minLng) minLng = pt[0];
          if (pt[0] > maxLng) maxLng = pt[0];
          if (pt[1] < minLat) minLat = pt[1];
          if (pt[1] > maxLat) maxLat = pt[1];
        }
      }
    }

    list.push({
      name,
      polygons,
      bbox: { minLng, maxLng, minLat, maxLat },
    });
  }

  cachedFeatures = list;
  return list;
}

/**
 * Converts (lat, lng) in degrees to 3D Cartesian coordinates matching
 * Three.js SphereGeometry equirectangular UV orientation.
 */
export function latLngToVec3(
  latDeg: number,
  lngDeg: number,
  radius: number = GLOBE_RADIUS,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lng = THREE.MathUtils.degToRad(lngDeg);
  const cosLat = Math.cos(lat);
  out.set(
    radius * cosLat * Math.cos(lng),
    radius * Math.sin(lat),
    -radius * cosLat * Math.sin(lng)
  );
  return out;
}

/**
 * Converts a 3D surface vector back to (lat, lng) in degrees.
 */
export function vec3ToLatLng(vec: THREE.Vector3): { lat: number; lng: number } {
  const len = vec.length() || 1;
  const yNorm = THREE.MathUtils.clamp(vec.y / len, -1, 1);
  const lat = THREE.MathUtils.radToDeg(Math.asin(yNorm));
  const lng = THREE.MathUtils.radToDeg(Math.atan2(-vec.z, vec.x));
  return { lat, lng };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = THREE.MathUtils.degToRad(lat2 - lat1);
  const dLng = THREE.MathUtils.degToRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(THREE.MathUtils.degToRad(lat1)) *
      Math.cos(THREE.MathUtils.degToRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const phi1 = THREE.MathUtils.degToRad(lat1);
  const phi2 = THREE.MathUtils.degToRad(lat2);
  const dLambda = THREE.MathUtils.degToRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const brng = THREE.MathUtils.radToDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

export function destinationLatLng(
  latDeg: number,
  lngDeg: number,
  bearingDegrees: number,
  distanceKm: number
): { lat: number; lng: number } {
  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = THREE.MathUtils.degToRad(bearingDegrees);
  const phi1 = THREE.MathUtils.degToRad(latDeg);
  const lambda1 = THREE.MathUtils.degToRad(lngDeg);

  const sinPhi2 =
    Math.sin(phi1) * Math.cos(delta) +
    Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(THREE.MathUtils.clamp(sinPhi2, -1, 1));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2);
  const lambda2 = lambda1 + Math.atan2(y, x);

  const lng = ((THREE.MathUtils.radToDeg(lambda2) + 540) % 360) - 180;
  return {
    lat: THREE.MathUtils.radToDeg(phi2),
    lng,
  };
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    // Skip antimeridian wrap edges
    if (Math.abs(xi - xj) > 180) continue;

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng: number, lat: number, rings: number[][][]): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

function inferOceanName(lat: number, lng: number): string {
  if (lat > 66.5) return 'Arctic Ocean';
  if (lat < -60) return 'Southern Ocean';
  if (lat >= 30 && lat <= 46 && lng >= -6 && lng <= 37) return 'Mediterranean Sea';
  if (lat >= 9 && lat <= 26 && lng >= -88 && lng <= -60) return 'Caribbean Sea';
  if (lat >= 12 && lat <= 30 && lng >= 32 && lng <= 44) return 'Red Sea';

  if (lng >= 20 && lng <= 120 && lat < 30) {
    return 'Indian Ocean';
  }
  if (lng > -75 && lng < 20) {
    return lat >= 0 ? 'North Atlantic Ocean' : 'South Atlantic Ocean';
  }
  return lat >= 0 ? 'North Pacific Ocean' : 'South Pacific Ocean';
}

export interface GeoContext {
  territory: string;
  isOcean: boolean;
  nearestCity: WorldLocation;
  distanceToCityKm: number;
}

export function lookupGeoContext(lat: number, lng: number): GeoContext {
  const features = getCountryFeatures();
  let matchedCountry: string | null = null;

  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    if (
      lng < f.bbox.minLng ||
      lng > f.bbox.maxLng ||
      lat < f.bbox.minLat ||
      lat > f.bbox.maxLat
    ) {
      continue;
    }
    for (let p = 0; p < f.polygons.length; p++) {
      if (pointInPolygon(lng, lat, f.polygons[p])) {
        matchedCountry = f.name;
        break;
      }
    }
    if (matchedCountry) break;
  }

  let nearestCity = WORLD_LOCATIONS[0];
  let bestDist = Infinity;
  for (let i = 0; i < WORLD_LOCATIONS.length; i++) {
    const loc = WORLD_LOCATIONS[i];
    const d = haversineKm(lat, lng, loc.lat, loc.lng);
    if (d < bestDist) {
      bestDist = d;
      nearestCity = loc;
    }
  }

  return {
    territory: matchedCountry || inferOceanName(lat, lng),
    isOcean: matchedCountry === null,
    nearestCity,
    distanceToCityKm: Math.round(bestDist),
  };
}

export function formatCoord(value: number, posChar: string, negChar: string): string {
  const dir = value >= 0 ? posChar : negChar;
  return `${Math.abs(value).toFixed(2)}°${dir}`;
}

export interface NavalPatrolSeed {
  id: string;
  name: string;
  kind: 'carrier' | 'submarine' | 'dreadnought' | 'destroyer';
  lat: number;
  lng: number;
}

export const GLOBAL_NAVAL_ZONES: NavalPatrolSeed[] = [
  { id: 'nv-hormuz', name: 'Gulf Carrier Task Force', kind: 'carrier', lat: 25.4, lng: 57.6 },
  { id: 'nv-arabian', name: 'Arabian Sea Attack Sub', kind: 'submarine', lat: 18.5, lng: 63.2 },
  { id: 'nv-scs-1', name: 'South China Sea Carrier', kind: 'carrier', lat: 14.8, lng: 114.6 },
  { id: 'nv-scs-2', name: 'Luzon Strait Attack Sub', kind: 'submarine', lat: 20.1, lng: 120.2 },
  { id: 'nv-tokyo', name: 'Sagami Aegis Destroyer', kind: 'destroyer', lat: 33.8, lng: 140.9 },
  { id: 'nv-barents', name: 'Barents Sea Ballistic Sub', kind: 'submarine', lat: 72.8, lng: 36.5 },
  { id: 'nv-giuk', name: 'GIUK Gap Escort Fleet', kind: 'carrier', lat: 62.5, lng: -12.4 },
  { id: 'nv-atlantic', name: 'North Atlantic Wolfpack Sub', kind: 'submarine', lat: 43.2, lng: -34.0 },
  { id: 'nv-norfolk', name: 'Atlantic Escort Destroyer', kind: 'destroyer', lat: 36.5, lng: -71.5 },
  { id: 'nv-pacific', name: 'Mid-Pacific Strike Group', kind: 'carrier', lat: 28.4, lng: 158.0 },
  { id: 'nv-med', name: 'Eastern Med Task Force', kind: 'destroyer', lat: 34.4, lng: 25.5 },
];

export function getNavalPatrolSeeds(
  missionId: MissionId,
  eraNavalFlavor: 'modern' | 'ww1' | 'ww2' = 'modern'
): NavalPatrolSeed[] {
  const mapKind = (k: NavalPatrolSeed['kind']): NavalPatrolSeed['kind'] => {
    if (eraNavalFlavor === 'ww1') return 'dreadnought';
    if (eraNavalFlavor === 'ww2' && (k === 'carrier' || k === 'destroyer')) {
      return Math.random() > 0.5 ? 'carrier' : 'dreadnought';
    }
    return k;
  };
  let pool = GLOBAL_NAVAL_ZONES;
  if (missionId === 'hormuz') {
    pool = GLOBAL_NAVAL_ZONES.filter((n) => n.id.includes('hormuz') || n.id.includes('arabian') || n.id.includes('med'));
  } else if (missionId === 'arctic') {
    pool = GLOBAL_NAVAL_ZONES.filter((n) => n.id.includes('barents') || n.id.includes('giuk') || n.id.includes('atlantic'));
  } else if (missionId === 'island_chain') {
    pool = GLOBAL_NAVAL_ZONES.filter((n) => n.id.includes('scs') || n.id.includes('pacific') || n.id.includes('tokyo'));
  }
  if (pool.length === 0) pool = GLOBAL_NAVAL_ZONES;
  return pool.map((n) => ({ ...n, kind: mapKind(n.kind) }));
}

export interface GroundUnitSeed {
  id: string;
  kind: 'tank' | 'radar' | 'convoy';
  lat: number;
  lng: number;
  alliance: CityAlliance;
}

export const GLOBAL_GROUND_UNITS: GroundUnitSeed[] = [
  { id: 'gu-sf', kind: 'convoy', lat: 37.9, lng: -121.6, alliance: 'friendly' },
  { id: 'gu-hou', kind: 'tank', lat: 30.2, lng: -95.8, alliance: 'friendly' },
  { id: 'gu-nyc', kind: 'radar', lat: 40.9, lng: -74.5, alliance: 'friendly' },
  { id: 'gu-lon', kind: 'radar', lat: 51.7, lng: -0.6, alliance: 'friendly' },
  { id: 'gu-ber', kind: 'tank', lat: 52.3, lng: 13.9, alliance: 'friendly' },
  { id: 'gu-par', kind: 'convoy', lat: 48.6, lng: 2.8, alliance: 'friendly' },
  { id: 'gu-riy', kind: 'tank', lat: 24.9, lng: 46.1, alliance: 'friendly' },
  { id: 'gu-tok', kind: 'radar', lat: 35.9, lng: 139.2, alliance: 'friendly' },
  { id: 'gu-seo', kind: 'tank', lat: 37.8, lng: 127.2, alliance: 'friendly' },
  { id: 'gu-mos', kind: 'tank', lat: 55.5, lng: 37.1, alliance: 'hostile' },
  { id: 'gu-teh', kind: 'radar', lat: 35.4, lng: 51.8, alliance: 'hostile' },
  { id: 'gu-bei', kind: 'tank', lat: 40.1, lng: 116.1, alliance: 'hostile' },
  { id: 'gu-pyo', kind: 'convoy', lat: 39.2, lng: 126.1, alliance: 'hostile' },
  { id: 'gu-min', kind: 'tank', lat: 53.6, lng: 27.9, alliance: 'hostile' },
  { id: 'gu-dam', kind: 'radar', lat: 33.7, lng: 36.6, alliance: 'hostile' },
];

export interface HeliPatrolSeed {
  id: string;
  factionId: FactionId;
  lat: number;
  lng: number;
}

export const GLOBAL_HELI_PATROLS: HeliPatrolSeed[] = [
  { id: 'hp-usa', factionId: 'usa', lat: 36.5, lng: -119.5 },
  { id: 'hp-eu', factionId: 'eu', lat: 49.5, lng: 7.2 },
  { id: 'hp-rus', factionId: 'russia', lat: 56.2, lng: 39.2 },
  { id: 'hp-chn', factionId: 'china', lat: 37.8, lng: 117.4 },
  { id: 'hp-jpn', factionId: 'japan', lat: 35.2, lng: 138.4 },
  { id: 'hp-prk', factionId: 'dprk', lat: 38.6, lng: 126.4 },
];

export function getFriendlyCities(
  factionId: FactionId,
  allyFactions: FactionId[] = []
): WorldLocation[] {
  const ids = new Set<string>(FACTIONS[factionId].friendlyCityIds);
  for (const ally of allyFactions) {
    for (const cId of FACTIONS[ally].friendlyCityIds) {
      ids.add(cId);
    }
  }
  const matches = WORLD_LOCATIONS.filter((l) => ids.has(l.id));
  return matches.length > 0 ? matches : FRIENDLY_LOCATIONS;
}

export function getHostileSamCities(
  factionId: FactionId,
  allyFactions: FactionId[] = []
): WorldLocation[] {
  const allySet = new Set<FactionId>([factionId, ...allyFactions]);
  const ids = new Set(
    FACTIONS[factionId].hostileCityIds.filter((cId) => {
      // Do not keep a city hostile if it's a core capital/hub of an active ally
      for (const ally of allySet) {
        if (FACTIONS[ally].friendlyCityIds[0] === cId) return false;
      }
      return true;
    })
  );
  const matches = WORLD_LOCATIONS.filter((l) => ids.has(l.id));
  return matches.length > 0 ? matches : HOSTILE_SAM_CITIES;
}

export function getMissionSamCities(
  factionId: FactionId,
  missionId: MissionId,
  allyFactions: FactionId[] = []
): WorldLocation[] {
  const base = [...getHostileSamCities(factionId, allyFactions)];
  const isEasternCoalition = factionId === 'russia' || factionId === 'china' || factionId === 'dprk';

  if (missionId === 'hormuz') {
    base.push(
      isEasternCoalition
        ? { id: 'hormuz-west-sam', name: 'Al Dhafra', country: 'Persian Gulf', lat: 24.25, lng: 54.55, kind: 'city', alliance: 'hostile' }
        : { id: 'hormuz-east-sam', name: 'Bandar Abbas', country: 'Strait of Hormuz', lat: 27.19, lng: 56.28, kind: 'city', alliance: 'hostile' }
    );
  } else if (missionId === 'arctic') {
    base.push(
      isEasternCoalition
        ? { id: 'arctic-west-sam', name: 'Pituffik', country: 'Greenland', lat: 76.53, lng: -68.7, kind: 'landmark', alliance: 'hostile' }
        : { id: 'arctic-east-sam', name: 'Murmansk', country: 'Arctic Sector', lat: 68.96, lng: 33.08, kind: 'city', alliance: 'hostile' }
    );
  } else if (missionId === 'island_chain') {
    base.push(
      isEasternCoalition
        ? { id: 'scs-west-sam', name: 'Kadena', country: 'Okinawa', lat: 26.35, lng: 127.77, kind: 'city', alliance: 'hostile' }
        : { id: 'scs-east-sam', name: 'Spratly Sector', country: 'South China Sea', lat: 9.55, lng: 112.88, kind: 'landmark', alliance: 'hostile' }
    );
  }

  return base;
}

function isSafeFromSam(
  lat: number,
  lng: number,
  factionId: FactionId,
  missionId: MissionId,
  allyFactions: FactionId[] = []
): boolean {
  return getMissionSamCities(factionId, missionId, allyFactions).every(
    (sam) => haversineKm(lat, lng, sam.lat, sam.lng) > 880
  );
}

export function pickNextBeaconLocation(
  headLat: number,
  headLng: number,
  originLat: number,
  originLng: number,
  collectedCount: number,
  mode: 'arcade' | 'gps',
  factionId: FactionId = 'usa',
  missionId: MissionId = 'home',
  customCenter?: { lat: number; lng: number; radiusKm: number },
  allyFactions: FactionId[] = []
): WorldLocation {
  const faction = FACTIONS[factionId];
  const mission = MISSIONS[missionId];
  const friendlyCities = getFriendlyCities(factionId, allyFactions);

  if (mode === 'gps' && missionId === 'home') {
    for (let attempt = 0; attempt < 6; attempt++) {
      const angle = (collectedCount * 137.5 + attempt * 55 + Math.random() * 45) % 360;
      const distKm = 450 + (collectedCount % 4) * 350 + Math.random() * 250;
      const target = destinationLatLng(originLat, originLng, angle, distKm);
      if (isSafeFromSam(target.lat, target.lng, factionId, missionId, allyFactions) || attempt === 5) {
        const ctx = lookupGeoContext(target.lat, target.lng);
        const label = ctx.isOcean
          ? `${ctx.territory} Offshore ${faction.resourceName}`
          : `${ctx.territory} ${faction.resourceName}`;
        return {
          id: `gps-oil-${collectedCount}-${Date.now()}`,
          name: label,
          country: ctx.territory,
          lat: target.lat,
          lng: target.lng,
          kind: 'landmark',
          alliance: 'friendly',
        };
      }
    }
  }

  if (missionId === 'custom' && customCenter && customCenter.radiusKm < 6000) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = (collectedCount * 137.5 + attempt * 47 + Math.random() * 35) % 360;
      const distKm = 550 + ((collectedCount + attempt) % 3) * (customCenter.radiusKm * 0.28);
      const dest = destinationLatLng(customCenter.lat, customCenter.lng, angle, distKm);
      if (isSafeFromSam(dest.lat, dest.lng, factionId, missionId, allyFactions) || attempt === 7) {
        const ctx = lookupGeoContext(dest.lat, dest.lng);
        return {
          id: `custom-obj-${collectedCount}-${Date.now()}`,
          name: `${ctx.isOcean ? ctx.territory : ctx.nearestCity.name} ${faction.resourceName}`,
          country: ctx.territory,
          lat: dest.lat,
          lng: dest.lng,
          kind: 'landmark',
          alliance: 'friendly',
        };
      }
    }
  }

  // Regional theater missions (Hormuz, Polar Drift, Island Chain) keep targets inside their combat zone
  if (missionId === 'hormuz' || missionId === 'arctic' || missionId === 'island_chain') {
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = (collectedCount * 137.5 + attempt * 47 + Math.random() * 35) % 360;
      const distKm = 650 + ((collectedCount + attempt) % 3) * (mission.regionRadiusKm * 0.28);
      const dest = destinationLatLng(mission.centerLat, mission.centerLng, angle, distKm);
      if (isSafeFromSam(dest.lat, dest.lng, factionId, missionId, allyFactions) || attempt === 7) {
        const ctx = lookupGeoContext(dest.lat, dest.lng);
        return {
          id: `${missionId}-obj-${collectedCount}-${Date.now()}`,
          name: `${ctx.isOcean ? ctx.territory : ctx.nearestCity.name} ${faction.resourceName}`,
          country: ctx.territory,
          lat: dest.lat,
          lng: dest.lng,
          kind: 'landmark',
          alliance: 'friendly',
        };
      }
    }
  }

  // First 2 pickups in Home/Global spawn regionally around current position for immediate action
  if (collectedCount < 2) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const angle = (collectedCount * 115 + 35 + attempt * 60) % 360;
      const distKm = 1500 + collectedCount * 900;
      const dest = destinationLatLng(headLat, headLng, angle, distKm);
      if (isSafeFromSam(dest.lat, dest.lng, factionId, missionId, allyFactions) || attempt === 5) {
        const ctx = lookupGeoContext(dest.lat, dest.lng);
        const isFriendlyNear = friendlyCities.some((fc) => fc.id === ctx.nearestCity.id);
        return {
          id: `regional-oil-${collectedCount}-${Date.now()}`,
          name:
            ctx.distanceToCityKm < 1200 && isFriendlyNear
              ? `${ctx.nearestCity.name} ${faction.resourceName}`
              : `${ctx.territory} ${faction.resourceName}`,
          country: ctx.territory,
          lat: dest.lat,
          lng: dest.lng,
          kind: 'landmark',
          alliance: 'friendly',
        };
      }
    }
  }

  // Pick a friendly hub at a rewarding great-circle distance
  const candidates = friendlyCities.filter((loc) => {
    const d = haversineKm(headLat, headLng, loc.lat, loc.lng);
    return d > 2000 && d < 12000;
  });
  const pool = candidates.length > 0 ? candidates : friendlyCities;
  return pool[Math.floor(Math.random() * pool.length)];
}

export type AirTrafficKind = 'airforce_one' | 'private_jet' | 'boeing787' | 'airbusA350';

export interface AirTrafficSeed {
  id: string;
  callsign: string;
  label: string;
  kind: AirTrafficKind;
  isRare: boolean;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  altitudeKm: number;
  speedScale: number;
}

export const GLOBAL_AIR_TRAFFIC: AirTrafficSeed[] = [
  {
    id: 'af1-vip',
    callsign: 'AIR FORCE ONE',
    label: 'VC-25A Air Force One',
    kind: 'airforce_one',
    isRare: true,
    startLat: 38.9,
    startLng: -77.0,
    endLat: 51.5,
    endLng: -0.1,
    altitudeKm: 13,
    speedScale: 1.04,
  },
  {
    id: 'g700-vip',
    callsign: 'EXEC G700',
    label: 'Gulfstream G700 Private Jet',
    kind: 'private_jet',
    isRare: true,
    startLat: 37.7,
    startLng: -122.4,
    endLat: 35.6,
    endLng: 139.6,
    altitudeKm: 15,
    speedScale: 1.12,
  },
  {
    id: 'b787-atl',
    callsign: 'BOEING 787',
    label: 'Boeing 787-9 Dreamliner',
    kind: 'boeing787',
    isRare: false,
    startLat: 40.7,
    startLng: -74.0,
    endLat: 48.8,
    endLng: 2.3,
    altitudeKm: 11.5,
    speedScale: 0.96,
  },
  {
    id: 'a350-eurasia',
    callsign: 'AIRBUS A350',
    label: 'Airbus A350-900 XWB',
    kind: 'airbusA350',
    isRare: false,
    startLat: 50.1,
    startLng: 8.6,
    endLat: 24.45,
    endLng: 54.37,
    altitudeKm: 12,
    speedScale: 0.95,
  },
  {
    id: 'b787-pac',
    callsign: 'BOEING 787-10',
    label: 'Boeing 787 Pacific Express',
    kind: 'boeing787',
    isRare: false,
    startLat: 35.67,
    startLng: 139.65,
    endLat: 1.35,
    endLng: 103.82,
    altitudeKm: 11.8,
    speedScale: 0.94,
  },
  {
    id: 'a350-south',
    callsign: 'AIRBUS A350-1000',
    label: 'Airbus A350 Atlantic',
    kind: 'airbusA350',
    isRare: false,
    startLat: -22.9,
    startLng: -43.17,
    endLat: 38.72,
    endLng: -9.14,
    altitudeKm: 12.2,
    speedScale: 0.92,
  },
];

export interface RescueZoneSeed {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export const GLOBAL_RESCUE_ZONES: RescueZoneSeed[] = [
  { id: 'res-hormuz', name: 'Gulf Maritime Distress Beacon', lat: 26.2, lng: 56.4 },
  { id: 'res-med', name: 'Aegean Sea Airlift Zone', lat: 36.1, lng: 25.4 },
  { id: 'res-scs', name: 'Luzon Strait Rescue Zone', lat: 19.2, lng: 119.5 },
  { id: 'res-giuk', name: 'North Atlantic Rescue Beacon', lat: 60.8, lng: -15.2 },
  { id: 'res-pacific', name: 'Mid-Pacific Coast Guard Zone', lat: 29.5, lng: -145.2 },
  { id: 'res-japan', name: 'Philippine Sea Evacuation Zone', lat: 28.4, lng: 134.8 },
];

export function pickSupplyPickupLocation(
  headLat: number,
  headLng: number,
  indexSeed: number
): { lat: number; lng: number } {
  const angle = (indexSeed * 117 + Math.random() * 65) % 360;
  const distKm = 650 + (indexSeed % 3) * 420 + Math.random() * 280;
  return destinationLatLng(headLat, headLng, angle, distKm);
}

export interface OilFieldSeed {
  id: string;
  name: string;
  offshore: boolean;
  lat: number;
  lng: number;
}

export const GLOBAL_OIL_FIELDS: OilFieldSeed[] = [
  { id: 'oil-gulf', name: 'Gulf of Mexico Offshore Rig', offshore: true, lat: 27.6, lng: -92.8 },
  { id: 'oil-houston', name: 'Permian & Houston Refinery', offshore: false, lat: 30.8, lng: -97.4 },
  { id: 'oil-prudhoe', name: 'Prudhoe Bay Oil Field', offshore: false, lat: 70.1, lng: -148.5 },
  { id: 'oil-northsea', name: 'North Sea Brent Platform', offshore: true, lat: 58.6, lng: 2.2 },
  { id: 'oil-ghawar', name: 'Ghawar Super-Field', offshore: false, lat: 25.4, lng: 49.2 },
  { id: 'oil-adnoc', name: 'Zakum Offshore Oil Field', offshore: true, lat: 24.8, lng: 53.7 },
  { id: 'oil-baku', name: 'Caspian Offshore Rig', offshore: true, lat: 40.2, lng: 50.6 },
  { id: 'oil-maracaibo', name: 'Orinoco & Maracaibo Field', offshore: false, lat: 9.8, lng: -71.2 },
  { id: 'oil-bonny', name: 'Niger Delta Offshore Rig', offshore: true, lat: 4.1, lng: 6.4 },
  { id: 'oil-siberian', name: 'West Siberian Crude Field', offshore: false, lat: 61.2, lng: 73.4 },
  { id: 'oil-scs', name: 'South China Sea Platform', offshore: true, lat: 19.6, lng: 114.2 },
];

export interface NavalBaseSeed {
  id: string;
  name: string;
  lat: number;
  lng: number;
  alliance: CityAlliance;
}

export const GLOBAL_NAVAL_BASES: NavalBaseSeed[] = [
  { id: 'nb-norfolk', name: 'Norfolk Naval Base', lat: 36.94, lng: -76.33, alliance: 'friendly' },
  { id: 'nb-sandiego', name: 'San Diego Naval Base', lat: 32.68, lng: -117.15, alliance: 'friendly' },
  { id: 'nb-pearl', name: 'Pearl Harbor Naval Base', lat: 21.35, lng: -157.95, alliance: 'friendly' },
  { id: 'nb-yokosuka', name: 'Yokosuka Naval Base', lat: 35.29, lng: 139.67, alliance: 'friendly' },
  { id: 'nb-portsmouth', name: 'Portsmouth Naval Base', lat: 50.8, lng: -1.1, alliance: 'friendly' },
  { id: 'nb-brest', name: 'Brest Naval Base', lat: 48.38, lng: -4.49, alliance: 'friendly' },
  { id: 'nb-singapore', name: 'Changi Naval Base', lat: 1.32, lng: 104.02, alliance: 'friendly' },
  { id: 'nb-sydney', name: 'Garden Island Fleet Base', lat: -33.86, lng: 151.23, alliance: 'friendly' },
  { id: 'nb-murmansk', name: 'Severomorsk Northern Fleet', lat: 69.07, lng: 33.42, alliance: 'hostile' },
  { id: 'nb-qingdao', name: 'Qingdao Submarine Base', lat: 36.07, lng: 120.38, alliance: 'hostile' },
  { id: 'nb-bandar', name: 'Bandar Abbas Naval Base', lat: 27.14, lng: 56.21, alliance: 'hostile' },
];

export type CapitalLandmarkStyle =
  | 'eiffel'
  | 'bigben'
  | 'nyc_spire'
  | 'burj'
  | 'kremlin'
  | 'tokyo_tower'
  | 'beijing_zun'
  | 'pyramids'
  | 'opera'
  | 'washington'
  | 'tower_cluster';

export interface CapitalLandmarkSeed {
  id: string;
  name: string;
  style: CapitalLandmarkStyle;
  lat: number;
  lng: number;
}

export const GLOBAL_CAPITAL_LANDMARKS: CapitalLandmarkSeed[] = [
  { id: 'lm-dc', name: 'Washington Capitol & Obelisk', style: 'washington', lat: 38.89, lng: -77.03 },
  { id: 'lm-nyc', name: 'Manhattan Skyline Spire', style: 'nyc_spire', lat: 40.71, lng: -74.01 },
  { id: 'lm-paris', name: 'Eiffel Tower · Paris', style: 'eiffel', lat: 48.86, lng: 2.29 },
  { id: 'lm-london', name: 'Big Ben & Shard · London', style: 'bigben', lat: 51.5, lng: -0.12 },
  { id: 'lm-berlin', name: 'Fernsehturm · Berlin', style: 'tower_cluster', lat: 52.52, lng: 13.41 },
  { id: 'lm-moscow', name: 'Kremlin Towers · Moscow', style: 'kremlin', lat: 55.75, lng: 37.62 },
  { id: 'lm-dubai', name: 'Burj Khalifa · Dubai', style: 'burj', lat: 25.2, lng: 55.27 },
  { id: 'lm-cairo', name: 'Giza Pyramids · Cairo', style: 'pyramids', lat: 29.98, lng: 31.13 },
  { id: 'lm-tokyo', name: 'Tokyo Skytree · Tokyo', style: 'tokyo_tower', lat: 35.71, lng: 139.81 },
  { id: 'lm-beijing', name: 'Capital Towers · Beijing', style: 'beijing_zun', lat: 39.91, lng: 116.46 },
  { id: 'lm-seoul', name: 'Lotte World Tower · Seoul', style: 'burj', lat: 37.51, lng: 127.1 },
  { id: 'lm-sydney', name: 'Sydney Opera Harbor', style: 'opera', lat: -33.86, lng: 151.21 },
  { id: 'lm-singapore', name: 'Marina Bay Towers', style: 'tower_cluster', lat: 1.28, lng: 103.86 },
  { id: 'lm-riyadh', name: 'Kingdom Spire · Riyadh', style: 'nyc_spire', lat: 24.71, lng: 46.67 },
  { id: 'lm-rio', name: 'Rio Peak & Harbor Towers', style: 'tower_cluster', lat: -22.95, lng: -43.21 },
];


