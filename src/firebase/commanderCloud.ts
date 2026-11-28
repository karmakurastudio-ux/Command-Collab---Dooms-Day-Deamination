import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { BadgeId, ContrailId, LiveryId } from '../cosmetics/cosmetics';
import type { FactionId } from '../geo/factions';
import type { MissionId } from '../geo/missions';
import type { CareerStats } from '../storage/careerStore';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface CommanderCloudData {
  callsign: string;
  displayName: string;
  preferredFaction: FactionId;
  activeLiveryId: LiveryId;
  activeContrailId: ContrailId;
  activeBadgeId: BadgeId;
  careerStats: CareerStats;
}

const VALID_FACTIONS = new Set<FactionId>(['usa', 'eu', 'china', 'japan', 'russia', 'dprk']);
const VALID_LIVERIES = new Set<LiveryId>(['standard', 'arctic_ghost', 'solar_gold', 'night_obsidian']);
const VALID_CONTRAILS = new Set<ContrailId>([
  'cyan_mach',
  'emerald_plasma',
  'amber_flare',
  'crimson_afterburn',
]);
const VALID_BADGES = new Set<BadgeId>([
  'cadet_wings',
  'home_shield',
  'gulf_spear',
  'polar_star',
  'pacific_aegis',
  'global_apex',
]);
const MISSION_KEYS: MissionId[] = ['home', 'hormuz', 'arctic', 'island_chain', 'global'];

function sanitizeMissionMap(
  raw: unknown
): Partial<Record<MissionId, boolean>> {
  const out: Partial<Record<MissionId, boolean>> = {};
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const k of MISSION_KEYS) {
      if (obj[k] === true) out[k] = true;
    }
  }
  return out;
}

function sanitizeCommanderPayload(
  uid: string,
  input: CommanderCloudData
) {
  const safeCallsign = input.callsign.trim().slice(0, 22) || 'COMMANDER';
  const safeDisplayName = input.displayName.trim().slice(0, 64);
  return {
    uid,
    callsign: safeCallsign,
    displayName: safeDisplayName,
    preferredFaction: VALID_FACTIONS.has(input.preferredFaction) ? input.preferredFaction : 'usa',
    activeLiveryId: VALID_LIVERIES.has(input.activeLiveryId) ? input.activeLiveryId : 'standard',
    activeContrailId: VALID_CONTRAILS.has(input.activeContrailId)
      ? input.activeContrailId
      : 'cyan_mach',
    activeBadgeId: VALID_BADGES.has(input.activeBadgeId) ? input.activeBadgeId : 'cadet_wings',
    bestScore: Math.min(100000000, Math.max(0, Math.trunc(input.careerStats.bestScore || 0))),
    bestBombers: Math.min(100, Math.max(0, Math.trunc(input.careerStats.bestBombers || 0))),
    totalStarlinks: Math.min(
      1000000,
      Math.max(0, Math.trunc(input.careerStats.totalStarlinks || 0))
    ),
    totalSamsSuppressed: Math.min(
      1000000,
      Math.max(0, Math.trunc(input.careerStats.totalSamsSuppressed || 0))
    ),
    bestDistanceKm: Math.min(
      100000000,
      Math.max(0, Math.trunc(input.careerStats.bestDistanceKm || 0))
    ),
    completedMissions: sanitizeMissionMap(input.careerStats.completedMissions),
  };
}

export function subscribeCommanderAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleCommander(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutCommander(): Promise<void> {
  await signOut(auth);
}

export async function syncAndLoadCommanderProfile(
  user: User,
  localState: CommanderCloudData
): Promise<CommanderCloudData> {
  const docPath = `commanders/${user.uid}`;
  const docRef = doc(db, 'commanders', user.uid);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!snap.exists()) {
    const clean = sanitizeCommanderPayload(user.uid, {
      ...localState,
      displayName: user.displayName || localState.displayName || localState.callsign,
    });
    try {
      await setDoc(docRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
    return {
      callsign: clean.callsign,
      displayName: clean.displayName,
      preferredFaction: clean.preferredFaction,
      activeLiveryId: clean.activeLiveryId,
      activeContrailId: clean.activeContrailId,
      activeBadgeId: clean.activeBadgeId,
      careerStats: {
        bestScore: clean.bestScore,
        bestBombers: clean.bestBombers,
        totalStarlinks: clean.totalStarlinks,
        totalSamsSuppressed: clean.totalSamsSuppressed,
        bestDistanceKm: clean.bestDistanceKm,
        completedMissions: clean.completedMissions,
      },
    };
  }

  const remote = snap.data() as Record<string, unknown>;
  const remoteMissions = sanitizeMissionMap(remote.completedMissions);
  const localMissions = sanitizeMissionMap(localState.careerStats.completedMissions);
  const mergedMissions: Partial<Record<MissionId, boolean>> = {
    ...remoteMissions,
    ...localMissions,
  };

  const merged: CommanderCloudData = {
    callsign:
      typeof remote.callsign === 'string' && remote.callsign.trim()
        ? remote.callsign.trim().slice(0, 22)
        : localState.callsign,
    displayName:
      user.displayName ||
      (typeof remote.displayName === 'string' ? remote.displayName : '') ||
      localState.displayName,
    preferredFaction:
      typeof remote.preferredFaction === 'string' &&
      VALID_FACTIONS.has(remote.preferredFaction as FactionId)
        ? (remote.preferredFaction as FactionId)
        : localState.preferredFaction,
    activeLiveryId:
      typeof remote.activeLiveryId === 'string' &&
      VALID_LIVERIES.has(remote.activeLiveryId as LiveryId)
        ? (remote.activeLiveryId as LiveryId)
        : localState.activeLiveryId,
    activeContrailId:
      typeof remote.activeContrailId === 'string' &&
      VALID_CONTRAILS.has(remote.activeContrailId as ContrailId)
        ? (remote.activeContrailId as ContrailId)
        : localState.activeContrailId,
    activeBadgeId:
      typeof remote.activeBadgeId === 'string' &&
      VALID_BADGES.has(remote.activeBadgeId as BadgeId)
        ? (remote.activeBadgeId as BadgeId)
        : localState.activeBadgeId,
    careerStats: {
      bestScore: Math.max(Number(remote.bestScore) || 0, localState.careerStats.bestScore),
      bestBombers: Math.max(Number(remote.bestBombers) || 0, localState.careerStats.bestBombers),
      totalStarlinks: Math.max(
        Number(remote.totalStarlinks) || 0,
        localState.careerStats.totalStarlinks
      ),
      totalSamsSuppressed: Math.max(
        Number(remote.totalSamsSuppressed) || 0,
        localState.careerStats.totalSamsSuppressed
      ),
      bestDistanceKm: Math.max(
        Number(remote.bestDistanceKm) || 0,
        localState.careerStats.bestDistanceKm
      ),
      completedMissions: mergedMissions,
    },
  };

  const clean = sanitizeCommanderPayload(user.uid, merged);
  try {
    await updateDoc(docRef, {
      callsign: clean.callsign,
      displayName: clean.displayName,
      preferredFaction: clean.preferredFaction,
      activeLiveryId: clean.activeLiveryId,
      activeContrailId: clean.activeContrailId,
      activeBadgeId: clean.activeBadgeId,
      bestScore: clean.bestScore,
      bestBombers: clean.bestBombers,
      totalStarlinks: clean.totalStarlinks,
      totalSamsSuppressed: clean.totalSamsSuppressed,
      bestDistanceKm: clean.bestDistanceKm,
      completedMissions: clean.completedMissions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  return merged;
}

export async function saveCommanderCloudState(
  user: User,
  nextState: CommanderCloudData
): Promise<void> {
  const docPath = `commanders/${user.uid}`;
  const docRef = doc(db, 'commanders', user.uid);
  const clean = sanitizeCommanderPayload(user.uid, nextState);
  try {
    await updateDoc(docRef, {
      callsign: clean.callsign,
      displayName: clean.displayName,
      preferredFaction: clean.preferredFaction,
      activeLiveryId: clean.activeLiveryId,
      activeContrailId: clean.activeContrailId,
      activeBadgeId: clean.activeBadgeId,
      bestScore: clean.bestScore,
      bestBombers: clean.bestBombers,
      totalStarlinks: clean.totalStarlinks,
      totalSamsSuppressed: clean.totalSamsSuppressed,
      bestDistanceKm: clean.bestDistanceKm,
      completedMissions: clean.completedMissions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
