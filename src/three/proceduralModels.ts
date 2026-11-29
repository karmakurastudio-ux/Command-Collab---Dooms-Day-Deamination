import * as THREE from 'three';
import { FACTIONS, getAircraftOrdnanceMode, type FactionId } from '../geo/factions';
import type { AircraftTier, EraId } from '../geo/eras';
import type { CapitalLandmarkStyle } from '../geo/worldData';

export interface FighterJetHandle {
  group: THREE.Group;
  leftPlume: THREE.Mesh;
  rightPlume: THREE.Mesh;
  propSpinner: THREE.Group | null;
  mainRotor?: THREE.Group | null;
  tailRotor?: THREE.Group | null;
  coaxialRotor?: THREE.Group | null;
  leftWingtipLocal: THREE.Vector3;
  rightWingtipLocal: THREE.Vector3;
  pylonPods: THREE.Mesh[];
  bayDoor: THREE.Mesh | null;
}

export interface LiveryPaletteOverride {
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
}

/**
 * Composite faction aircraft across Eras (WW1, WW2, Present, WW3) & Dynamic Tiers (0..3),
 * with spinning propellers on piston aircraft, twin plumes, wingtip trail anchors, and ordnance bays/pylons.
 */
export function createFighterJet(
  factionId: FactionId,
  tier: AircraftTier = 1,
  liveryOverride: LiveryPaletteOverride | null = null,
  plumeHex?: number,
  eraId: EraId = 'present'
): FighterJetHandle {
  const faction = FACTIONS[factionId];
  const ordnanceMode = getAircraftOrdnanceMode(factionId, tier);
  const group = new THREE.Group();
  const flightY = 0.24;
  const isUpgraded = tier >= 2;

  const primaryColor = liveryOverride ? liveryOverride.primaryHex : faction.jetPrimaryHex;
  const secondaryColor = liveryOverride ? liveryOverride.secondaryHex : faction.jetSecondaryHex;
  const accentColor = liveryOverride ? liveryOverride.accentHex : faction.accentHex;

  const stealthMat = new THREE.MeshStandardMaterial({
    color:
      eraId === 'past_ww1' && !liveryOverride
        ? 0x92400e
        : eraId === 'past_ww2' && !liveryOverride
        ? 0x4b5563
        : tier === 0 && !liveryOverride
        ? 0xe2e8f0
        : primaryColor,
    emissive: tier === 3 ? 0xb45309 : 0x000000,
    emissiveIntensity: tier === 3 ? 0.42 : 0,
    metalness: eraId === 'past_ww1' ? 0.25 : tier === 0 ? 0.35 : isUpgraded ? 0.74 : 0.62,
    roughness: eraId === 'past_ww1' ? 0.68 : tier === 0 ? 0.48 : isUpgraded ? 0.24 : 0.36,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: isUpgraded && !liveryOverride ? 0xf59e0b : secondaryColor,
    emissive: tier === 3 ? 0xd97706 : 0x000000,
    emissiveIntensity: tier === 3 ? 0.48 : 0,
    metalness: isUpgraded ? 0.88 : 0.75,
    roughness: isUpgraded ? 0.2 : 0.48,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: tier === 3 || liveryOverride ? accentColor : 0x000000,
    emissiveIntensity: tier === 3 ? 0.28 : liveryOverride ? 0.14 : 0,
    metalness: 0.65,
    roughness: 0.3,
  });

  const makePropSpinner = (bladeLen: number): THREE.Group => {
    const spinner = new THREE.Group();
    const hub = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 })
    );
    hub.rotation.x = Math.PI / 2;
    spinner.add(hub);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.75,
      roughness: 0.3,
    });
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.028, 0.012), bladeMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, bladeLen, 0.012), bladeMat);
    spinner.add(blade1, blade2);
    return spinner;
  };

  // Helper for invisible/subtle plumes on piston planes so telemetry plume scaling stays valid
  const addPlumes = (sep: number, zPos: number, isPiston: boolean) => {
    const plumeGeo = new THREE.ConeGeometry(isPiston ? 0.016 : 0.034, isPiston ? 0.12 : 0.26, 10);
    plumeGeo.rotateX(-Math.PI / 2);
    plumeGeo.translate(0, 0, isPiston ? -0.06 : -0.13);
    const plumeMat = new THREE.MeshBasicMaterial({
      color: plumeHex ?? (isPiston ? 0x94a3b8 : isUpgraded ? 0xfbbf24 : 0x38bdf8),
      transparent: true,
      opacity: isPiston ? 0.28 : 0.92,
    });
    const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
    leftPlume.position.set(-sep, flightY, zPos);
    const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
    rightPlume.position.set(sep, flightY, zPos);
    group.add(leftPlume, rightPlume);
    return { leftPlume, rightPlume };
  };

  // --- TIER 0: Light Recon Prop (Cessna / Scout Monoplane) ---
  if (tier === 0) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.036, 0.72, 10), stealthMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, flightY + 0.02, 0.02);
    group.add(body);

    const noseCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.14, 10), accentMat);
    noseCowl.rotation.x = Math.PI / 2;
    noseCowl.position.set(0, flightY + 0.02, 0.42);
    group.add(noseCowl);

    const highWing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.024, 0.18), stealthMat);
    highWing.position.set(0, flightY + 0.09, 0.08);
    group.add(highWing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.026, 0.04), accentMat);
    stripe.position.set(0, flightY + 0.092, 0.04);
    group.add(stripe);

    const cabinGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.065, 0.2),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.3 })
    );
    cabinGlass.position.set(0, flightY + 0.055, 0.15);
    group.add(cabinGlass);

    const tailPlane = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.1), darkTrimMat);
    tailPlane.position.set(0, flightY + 0.03, -0.32);
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.12), accentMat);
    vFin.position.set(0, flightY + 0.09, -0.31);
    group.add(tailPlane, vFin);

    const propSpinner = makePropSpinner(0.32);
    propSpinner.position.set(0, flightY + 0.02, 0.5);
    group.add(propSpinner);

    const pylonPods: THREE.Mesh[] = [];
    const podGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8);
    podGeo.rotateX(Math.PI / 2);
    for (const px of [-0.28, 0.28]) {
      const pod = new THREE.Mesh(podGeo, accentMat);
      pod.position.set(px, flightY + 0.055, 0.08);
      group.add(pod);
      pylonPods.push(pod);
    }

    const { leftPlume, rightPlume } = addPlumes(0.03, -0.35, true);
    return {
      group,
      leftPlume,
      rightPlume,
      propSpinner,
      leftWingtipLocal: new THREE.Vector3(-0.55, flightY + 0.09, 0.08),
      rightWingtipLocal: new THREE.Vector3(0.55, flightY + 0.09, 0.08),
      pylonPods,
      bayDoor: null,
    };
  }

  // --- WW1 EASTER EGG: Biplanes / Triplanes / Imperial Zeppelin ---
  if (eraId === 'past_ww1') {
    if (tier === 3) {
      const envelope = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), stealthMat);
      envelope.scale.set(0.95, 0.95, 3.1);
      envelope.position.set(0, flightY + 0.12, 0.02);
      group.add(envelope);

      const gondola = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.42), darkTrimMat);
      gondola.position.set(0, flightY - 0.07, 0.06);
      group.add(gondola);

      const hFin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.18), accentMat);
      hFin.position.set(0, flightY + 0.12, -0.48);
      const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.36, 0.18), accentMat);
      vFin.position.set(0, flightY + 0.12, -0.48);
      group.add(hFin, vFin);

      const auraRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.018, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.56 })
      );
      auraRing.rotation.x = Math.PI / 2;
      auraRing.position.set(0, flightY + 0.04, 0);
      group.add(auraRing);

      const propSpinner = makePropSpinner(0.24);
      propSpinner.position.set(0, flightY - 0.07, 0.29);
      group.add(propSpinner);

      const { leftPlume, rightPlume } = addPlumes(0.08, -0.62, true);
      return {
        group,
        leftPlume,
        rightPlume,
        propSpinner,
        leftWingtipLocal: new THREE.Vector3(-0.22, flightY + 0.12, -0.48),
        rightWingtipLocal: new THREE.Vector3(0.22, flightY + 0.12, -0.48),
        pylonPods: [],
        bayDoor: gondola,
      };
    }

    const span = tier === 2 ? 1.18 : 1.06;
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.72), stealthMat);
    fuse.position.set(0, flightY + 0.02, 0.02);
    group.add(fuse);

    const lowWing = new THREE.Mesh(new THREE.BoxGeometry(span, 0.02, 0.17), stealthMat);
    lowWing.position.set(0, flightY, 0.1);
    const topWing = new THREE.Mesh(new THREE.BoxGeometry(span + 0.06, 0.02, 0.18), accentMat);
    topWing.position.set(0, flightY + 0.14, 0.12);
    group.add(lowWing, topWing);

    if (tier === 2) {
      const midWing = new THREE.Mesh(new THREE.BoxGeometry(span - 0.08, 0.018, 0.15), stealthMat);
      midWing.position.set(0, flightY + 0.07, 0.11);
      group.add(midWing);
    }

    for (const sx of [-0.36, -0.14, 0.14, 0.36]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), darkTrimMat);
      strut.position.set(sx, flightY + 0.07, 0.11);
      group.add(strut);
    }

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, 0.12), darkTrimMat);
    tail.position.set(0, flightY + 0.03, -0.32);
    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.13), accentMat);
    rudder.position.set(0, flightY + 0.09, -0.32);
    group.add(tail, rudder);

    const propSpinner = makePropSpinner(0.32);
    propSpinner.position.set(0, flightY + 0.02, 0.4);
    group.add(propSpinner);

    const { leftPlume, rightPlume } = addPlumes(0.03, -0.34, true);
    return {
      group,
      leftPlume,
      rightPlume,
      propSpinner,
      leftWingtipLocal: new THREE.Vector3(-(span + 0.06) * 0.5, flightY + 0.14, 0.12),
      rightWingtipLocal: new THREE.Vector3((span + 0.06) * 0.5, flightY + 0.14, 0.12),
      pylonPods: [],
      bayDoor: null,
    };
  }

  // --- WW2 EASTER EGG: Spitfire / Mustang / Twin-Boom Escort / Strategic Heavy Bomber ---
  if (eraId === 'past_ww2') {
    if (tier === 3) {
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.048, 0.92, 12), stealthMat);
      fuse.rotation.x = Math.PI / 2;
      fuse.position.set(0, flightY + 0.03, 0.02);
      group.add(fuse);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.03, 0.24), stealthMat);
      wing.position.set(0, flightY + 0.03, 0.1);
      group.add(wing);

      for (const nx of [-0.46, -0.22, 0.22, 0.46]) {
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8), darkTrimMat);
        nac.rotation.x = Math.PI / 2;
        nac.position.set(nx, flightY + 0.03, 0.2);
        group.add(nac);
      }

      const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 0.14), accentMat);
      hStab.position.set(0, flightY + 0.04, -0.39);
      const vStabL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.14), accentMat);
      vStabL.position.set(-0.24, flightY + 0.11, -0.39);
      const vStabR = vStabL.clone();
      vStabR.position.x = 0.24;
      group.add(hStab, vStabL, vStabR);

      const auraRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.018, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.56 })
      );
      auraRing.rotation.x = Math.PI / 2;
      auraRing.position.set(0, flightY + 0.02, 0);
      group.add(auraRing);

      const propSpinner = makePropSpinner(0.32);
      propSpinner.position.set(0, flightY + 0.03, 0.5);
      group.add(propSpinner);

      const { leftPlume, rightPlume } = addPlumes(0.22, -0.38, true);
      return {
        group,
        leftPlume,
        rightPlume,
        propSpinner,
        leftWingtipLocal: new THREE.Vector3(-0.76, flightY + 0.03, 0.1),
        rightWingtipLocal: new THREE.Vector3(0.76, flightY + 0.03, 0.1),
        pylonPods: [],
        bayDoor: wing,
      };
    }

    const span = tier === 2 ? 1.24 : 1.1;
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.84, 12), stealthMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.set(0, flightY + 0.02, 0.02);
    group.add(fuse);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.05, 0.2);
    wingShape.lineTo(span * 0.5, 0.06);
    wingShape.lineTo(span * 0.46, -0.09);
    wingShape.lineTo(0.05, -0.06);
    wingShape.closePath();
    const wingGeoR = new THREE.ExtrudeGeometry(wingShape, { depth: 0.022, bevelEnabled: false });
    wingGeoR.rotateX(Math.PI / 2);
    wingGeoR.translate(0, flightY + 0.01, 0);
    const wingR = new THREE.Mesh(wingGeoR, stealthMat);
    const wingGeoL = wingGeoR.clone();
    wingGeoL.scale(-1, 1, 1);
    const wingL = new THREE.Mesh(wingGeoL, stealthMat);
    group.add(wingL, wingR);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 12, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, roughness: 0.1, metalness: 0.35 })
    );
    canopy.scale.set(0.8, 0.75, 2.0);
    canopy.position.set(0, flightY + 0.075, 0.05);
    group.add(canopy);

    const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.1), darkTrimMat);
    hTail.position.set(0, flightY + 0.025, -0.35);
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.12), accentMat);
    vTail.position.set(0, flightY + 0.095, -0.35);
    group.add(hTail, vTail);

    const propSpinner = makePropSpinner(0.36);
    propSpinner.position.set(0, flightY + 0.02, 0.46);
    group.add(propSpinner);

    const { leftPlume, rightPlume } = addPlumes(0.04, -0.38, true);
    return {
      group,
      leftPlume,
      rightPlume,
      propSpinner,
      leftWingtipLocal: new THREE.Vector3(-span * 0.48, flightY + 0.01, -0.02),
      rightWingtipLocal: new THREE.Vector3(span * 0.48, flightY + 0.01, -0.02),
      pylonPods: [],
      bayDoor: null,
    };
  }

  // --- PRESENT & WW3 MODERN / 6TH-GEN JET SILHOUETTES (Tiers 1..3) ---
  const isDeltaPlane = factionId === 'eu' || (factionId === 'japan' && tier === 1);
  const hasCanards = factionId === 'eu' || (factionId === 'china' && tier === 1);
  const isTwinBoom = factionId === 'russia' || factionId === 'dprk';
  const isUsaStealth = factionId === 'usa';
  const singleCenterTail =
    factionId === 'eu' || (factionId === 'japan' && tier === 1);

  // 1. Faction-specific fuselage profile
  const fuseShape = new THREE.Shape();
  const noseLen =
    factionId === 'china'
      ? 0.68
      : factionId === 'dprk' && isUpgraded
      ? 0.65
      : isUpgraded
      ? 0.61
      : 0.57;
  const shoulderW = factionId === 'russia' ? 0.19 : isTwinBoom ? 0.175 : isUpgraded ? 0.165 : 0.145;
  const tailW = factionId === 'russia' ? 0.155 : isTwinBoom ? 0.14 : 0.095;

  fuseShape.moveTo(0, noseLen);
  fuseShape.lineTo(isUsaStealth || factionId === 'china' ? 0.092 : 0.08, 0.30);
  fuseShape.lineTo(shoulderW, 0.06);
  fuseShape.lineTo(shoulderW - 0.015, -0.35);
  fuseShape.lineTo(tailW, -0.45);
  fuseShape.lineTo(-tailW, -0.45);
  fuseShape.lineTo(-(shoulderW - 0.015), -0.35);
  fuseShape.lineTo(-shoulderW, 0.06);
  fuseShape.lineTo(-(isUsaStealth || factionId === 'china' ? 0.092 : 0.08), 0.30);
  fuseShape.closePath();

  const fuseGeo = new THREE.ExtrudeGeometry(fuseShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  fuseGeo.rotateX(Math.PI / 2);
  fuseGeo.translate(0, flightY + 0.04, 0);
  const fuselage = new THREE.Mesh(fuseGeo, stealthMat);
  fuselage.castShadow = true;
  group.add(fuselage);

  // Sculpted Nose Radome Cone + Chined Cheek Strakes + Dorsal Avionics Spine
  const radomeMat = new THREE.MeshStandardMaterial({
    color: isUpgraded ? 0x1e293b : 0x334155,
    metalness: 0.45,
    roughness: 0.35,
  });
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.30, 12), radomeMat);
  radome.rotation.x = Math.PI / 2;
  radome.scale.set(isUsaStealth ? 1.16 : 1.02, 1.0, 0.72);
  radome.position.set(0, flightY + 0.008, noseLen + 0.08);
  group.add(radome);

  // Pitot probe on non-stealth interceptors (MiG-29/31, Typhoon, F-2)
  if (!isUsaStealth && factionId !== 'china' && factionId !== 'russia') {
    const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.13, 6), darkTrimMat);
    pitot.rotation.x = Math.PI / 2;
    pitot.position.set(0, flightY + 0.008, noseLen + 0.27);
    group.add(pitot);
  }

  // Russia Su-57 characteristic dorsal tail sting between twin engines
  if (factionId === 'russia') {
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 8), stealthMat);
    stinger.rotation.x = -Math.PI / 2;
    stinger.position.set(0, flightY + 0.014, -0.54);
    group.add(stinger);
  }

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.046, 0.56), stealthMat);
  spine.position.set(0, flightY + 0.056, -0.14);
  group.add(spine);

  // Twin Side / Chin / DSI Air Intakes with dark recessed inlet cavities
  const intakeX = isTwinBoom ? 0.128 : factionId === 'china' ? 0.112 : 0.105;
  const intakeGeo = new THREE.BoxGeometry(
    factionId === 'dprk' ? 0.072 : 0.064,
    factionId === 'dprk' ? 0.058 : 0.052,
    0.35
  );
  const inletCavGeo = new THREE.BoxGeometry(0.05, 0.036, 0.02);
  const inletCavMat = new THREE.MeshBasicMaterial({ color: 0x050811 });
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
    intake.position.set(side * intakeX, flightY - (factionId === 'dprk' ? 0.012 : 0.004), 0.08);
    group.add(intake);
    const inletHole = new THREE.Mesh(inletCavGeo, inletCavMat);
    inletHole.position.set(side * intakeX, flightY - (factionId === 'dprk' ? 0.012 : 0.004), 0.256);
    group.add(inletHole);
  }

  // 2. Main Wing Planform (swept delta vs trapezoidal stealth vs swept LERX)
  const wingSpan = tier === 3 ? 0.74 : tier === 2 ? 0.65 : 0.58;
  const tipZ = isDeltaPlane ? -0.32 : factionId === 'dprk' ? -0.24 : -0.14;
  const tipChordBack = isDeltaPlane ? -0.43 : factionId === 'usa' ? -0.30 : -0.28;

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.08, isDeltaPlane ? 0.06 : 0.18);
  wingShape.lineTo(wingSpan, tipZ);
  wingShape.lineTo(wingSpan - 0.055, tipChordBack);
  wingShape.lineTo(0.1, isDeltaPlane ? -0.36 : -0.26);
  wingShape.closePath();

  const wingGeoR = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  wingGeoR.rotateX(Math.PI / 2);
  wingGeoR.translate(0, flightY + 0.01, 0);
  const rightWing = new THREE.Mesh(wingGeoR, stealthMat);
  rightWing.castShadow = true;

  const wingGeoL = wingGeoR.clone();
  wingGeoL.scale(-1, 1, 1);
  const leftWing = new THREE.Mesh(wingGeoL, stealthMat);
  leftWing.castShadow = true;
  group.add(leftWing, rightWing);

  // Leading-edge team accent strake + wingtip missile launch rails
  const edgeGeo = new THREE.BoxGeometry(wingSpan * 0.65, 0.012, 0.028);
  const rightEdge = new THREE.Mesh(edgeGeo, accentMat);
  rightEdge.position.set(wingSpan * 0.52, flightY + 0.015, (tipZ + 0.08) * 0.5);
  rightEdge.rotation.y = isDeltaPlane ? -0.58 : -0.42;
  const leftEdge = new THREE.Mesh(edgeGeo, accentMat);
  leftEdge.position.set(-wingSpan * 0.52, flightY + 0.015, (tipZ + 0.08) * 0.5);
  leftEdge.rotation.y = isDeltaPlane ? 0.58 : 0.42;
  group.add(leftEdge, rightEdge);

  const railGeo = new THREE.BoxGeometry(0.014, 0.016, 0.21);
  const wingMslBodyGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.19, 8);
  wingMslBodyGeo.rotateX(Math.PI / 2);
  const wingMslNoseGeo = new THREE.ConeGeometry(0.012, 0.04, 8);
  wingMslNoseGeo.rotateX(Math.PI / 2);
  const wingMslMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.6, roughness: 0.3 });
  const gunFairingGeo = new THREE.CylinderGeometry(0.009, 0.013, 0.16, 8);
  gunFairingGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, darkTrimMat);
    rail.position.set(side * (wingSpan - 0.025), flightY + 0.008, (tipZ + tipChordBack) * 0.5);
    group.add(rail);

    const wMsl = new THREE.Mesh(wingMslBodyGeo, wingMslMat);
    wMsl.position.set(side * (wingSpan - 0.01), flightY + 0.008, (tipZ + tipChordBack) * 0.5 + 0.02);
    const wNose = new THREE.Mesh(wingMslNoseGeo, accentMat);
    wNose.position.set(side * (wingSpan - 0.01), flightY + 0.008, (tipZ + tipChordBack) * 0.5 + 0.13);
    group.add(wMsl, wNose);

    const gunFairing = new THREE.Mesh(gunFairingGeo, darkTrimMat);
    gunFairing.position.set(side * 0.088, flightY + 0.022, 0.26);
    group.add(gunFairing);
  }

  // Optional Forward Canards (EU Typhoon/Rafale & China J-20)
  if (hasCanards) {
    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.08, 0.31);
    canardShape.lineTo(factionId === 'china' ? 0.30 : 0.27, 0.18);
    canardShape.lineTo(0.24, 0.10);
    canardShape.lineTo(0.08, 0.16);
    canardShape.closePath();

    const cGeoR = new THREE.ExtrudeGeometry(canardShape, { depth: 0.014, bevelEnabled: false });
    cGeoR.rotateX(Math.PI / 2);
    cGeoR.translate(0, flightY + 0.024, 0);
    const rightCanard = new THREE.Mesh(cGeoR, accentMat);
    const cGeoL = cGeoR.clone();
    cGeoL.scale(-1, 1, 1);
    const leftCanard = new THREE.Mesh(cGeoL, accentMat);
    group.add(leftCanard, rightCanard);
  }

  // 3. Horizontal Rear Stabilators (omitted on pure delta EU Typhoon/Rafale)
  if (!isDeltaPlane) {
    const stabShape = new THREE.Shape();
    stabShape.moveTo(0.1, -0.28);
    stabShape.lineTo(tier === 3 ? 0.38 : 0.34, -0.42);
    stabShape.lineTo(tier === 3 ? 0.33 : 0.28, -0.51);
    stabShape.lineTo(0.08, -0.44);
    stabShape.closePath();

    const stabGeoR = new THREE.ExtrudeGeometry(stabShape, { depth: 0.016, bevelEnabled: false });
    stabGeoR.rotateX(Math.PI / 2);
    stabGeoR.translate(0, flightY + 0.005, 0);
    const rightStab = new THREE.Mesh(stabGeoR, darkTrimMat);
    const stabGeoL = stabGeoR.clone();
    stabGeoL.scale(-1, 1, 1);
    const leftStab = new THREE.Mesh(stabGeoL, darkTrimMat);
    group.add(leftStab, rightStab);
  }

  // 4 & 5. Vertical Stabilizers (single center fin vs upright twin MiG tails vs canted stealth twin tails)
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(-0.22, 0);
  vTailShape.lineTo(-0.28, singleCenterTail ? 0.27 : 0.24);
  vTailShape.lineTo(-0.14, singleCenterTail ? 0.28 : 0.24);
  vTailShape.closePath();

  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, { depth: 0.016, bevelEnabled: false });
  vTailGeo.rotateY(-Math.PI / 2);

  if (singleCenterTail) {
    const centerTail = new THREE.Mesh(vTailGeo, accentMat);
    centerTail.position.set(0, flightY + 0.03, -0.24);
    group.add(centerTail);
  } else {
    const cantAngle = factionId === 'dprk' ? 0.12 : factionId === 'china' ? 0.56 : 0.48;
    const tailX = isTwinBoom ? 0.128 : 0.094;
    const leftVTail = new THREE.Mesh(vTailGeo, factionId === 'dprk' ? accentMat : stealthMat);
    leftVTail.position.set(-tailX, flightY + 0.03, -0.22);
    leftVTail.rotation.z = cantAngle;

    const rightVTail = new THREE.Mesh(vTailGeo, factionId === 'dprk' ? accentMat : stealthMat);
    rightVTail.position.set(tailX, flightY + 0.03, -0.22);
    rightVTail.rotation.z = -cantAngle;
    group.add(leftVTail, rightVTail);
  }

  // 6. Gold-tinted stealth bubble canopy + inner pilot/HUD seat + Tier 2 EOTS chin targeting pod
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.046, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
  );
  seat.position.set(0, flightY + 0.068, 0.19);
  group.add(seat);

  const canopyGeo = new THREE.SphereGeometry(0.072, 16, 12);
  canopyGeo.scale(0.8, 0.72, 2.45);
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: isUpgraded ? 0xfbbf24 : 0xf59e0b,
    emissive: tier === 3 ? 0xf59e0b : 0x78350f,
    emissiveIntensity: tier === 3 ? 0.75 : 0.35,
    metalness: 0.42,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, flightY + 0.084, 0.19);
  group.add(canopy);

  if (isUpgraded) {
    const eots = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.036, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.5,
      })
    );
    eots.position.set(0, flightY - 0.034, 0.37);
    group.add(eots);
  }

  // Internal Weapons Bay Panel (stealth jets) vs. External Under-Wing AGM Pylon Pods
  const pylonPods: THREE.Mesh[] = [];
  let bayDoor: THREE.Mesh | null = null;

  if (ordnanceMode === 'bomb') {
    bayDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.015, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.12,
        metalness: 0.78,
        roughness: 0.3,
      })
    );
    bayDoor.position.set(0, flightY - 0.032, -0.04);
    group.add(bayDoor);
  } else {
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.35,
    });
    const podMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: accentColor,
      emissiveIntensity: 0.25,
      metalness: 0.6,
      roughness: 0.28,
    });
    const pylonGeo = new THREE.BoxGeometry(0.02, 0.038, 0.12);
    const podGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8);
    podGeo.rotateX(Math.PI / 2);

    const xs = [-0.42, -0.25, 0.25, 0.42];
    for (const px of xs) {
      const pz = isDeltaPlane ? -0.18 : -0.11;
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(px, flightY - 0.018, pz);
      group.add(pylon);

      const pod = new THREE.Mesh(podGeo, podMat);
      pod.position.set(px, flightY - 0.042, pz + 0.02);
      group.add(pod);
      pylonPods.push(pod);
    }
  }

  // Tier 3 Steady Golden Wing Commander Glow Ring
  if (tier === 3) {
    const auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.016, 8, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.54,
      })
    );
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.set(0, flightY, -0.04);
    group.add(auraRing);
  }

  // 7 & 8. Twin Engine Nozzles (2D rectangular thrust-vector for F-22 USA; circular petals elsewhere)
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.88,
    roughness: 0.38,
  });
  const exhaustRingMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.92,
    roughness: 0.25,
  });
  const plumeGeo = new THREE.ConeGeometry(0.034, 0.26, 10);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.13);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: plumeHex ?? (isUpgraded ? 0xfbbf24 : 0x38bdf8),
    transparent: true,
    opacity: 0.92,
  });

  const nozzleSep = isTwinBoom ? 0.095 : 0.056;
  if (isUsaStealth) {
    const tvcGeo = new THREE.BoxGeometry(0.068, 0.034, 0.11);
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(tvcGeo, nozzleMat);
      nozzle.position.set(side * nozzleSep, flightY, -0.45);
      group.add(nozzle);
    }
  } else {
    const nozzleGeo = new THREE.CylinderGeometry(0.04, 0.034, 0.1, 10);
    nozzleGeo.rotateX(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.035, 0.007, 6, 12);
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
      nozzle.position.set(side * nozzleSep, flightY, -0.45);
      group.add(nozzle);
      const petalRing = new THREE.Mesh(ringGeo, exhaustRingMat);
      petalRing.position.set(side * nozzleSep, flightY, -0.498);
      group.add(petalRing);
    }
  }

  const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
  leftPlume.position.set(-nozzleSep, flightY, -0.5);
  const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
  rightPlume.position.set(nozzleSep, flightY, -0.5);
  group.add(leftPlume, rightPlume);

  // Wingtip Nav Strobes & Local Anchor Coordinates for Wingtip Vapor Trails
  const wingTipX = wingSpan - 0.02;
  const wingTipZ = (tipZ + tipChordBack) * 0.5;
  const navGeo = new THREE.SphereGeometry(0.018, 8, 8);
  const portNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  portNav.position.set(-wingTipX, flightY + 0.01, wingTipZ);
  const stbdNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  stbdNav.position.set(wingTipX, flightY + 0.01, wingTipZ);
  group.add(portNav, stbdNav);

  const scaleMult = tier === 3 ? 1.14 : tier === 2 ? 1.05 : 1.0;
  group.scale.set(scaleMult, 1.0 + (tier - 1) * 0.04, scaleMult);

  return {
    group,
    leftPlume,
    rightPlume,
    propSpinner: null,
    mainRotor: null,
    tailRotor: null,
    coaxialRotor: null,
    leftWingtipLocal: new THREE.Vector3(-wingTipX, flightY + 0.01, wingTipZ),
    rightWingtipLocal: new THREE.Vector3(wingTipX, flightY + 0.01, wingTipZ),
    pylonPods,
    bayDoor,
  };
}

/**
 * Faction-authentic Military Attack & Recon Helicopters:
 * USA AH-64E Apache, Russia Ka-52 Alligator (Coaxial), China Z-10, EU EC665 Tiger, Japan OH-1/AH-64DJP, DPRK Mi-24D Hind.
 */
export function createHelicopter(
  factionId: FactionId,
  tier: AircraftTier = 1,
  liveryOverride: LiveryPaletteOverride | null = null,
  plumeHex?: number
): FighterJetHandle {
  const faction = FACTIONS[factionId];
  const group = new THREE.Group();
  const flightY = 0.24;

  const isCoaxial = factionId === 'russia';
  const isHind = factionId === 'dprk';
  const isFenestron = factionId === 'japan';
  const hasMastSight = factionId === 'eu';

  const primaryColor = liveryOverride
    ? liveryOverride.primaryHex
    : factionId === 'usa'
    ? 0x3f4a3c
    : factionId === 'russia'
    ? 0x374151
    : factionId === 'china'
    ? 0x1f2937
    : factionId === 'eu'
    ? 0x365314
    : factionId === 'japan'
    ? 0x3f6212
    : 0x4d5d43;
  const secondaryColor = liveryOverride ? liveryOverride.secondaryHex : faction.jetSecondaryHex;
  const accentColor = liveryOverride ? liveryOverride.accentHex : faction.accentHex;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    metalness: 0.45,
    roughness: 0.52,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    metalness: 0.65,
    roughness: 0.42,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.55,
    roughness: 0.35,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
  });

  // 1. Armored fuselage cabin
  const cabinW = isHind ? 0.19 : isCoaxial ? 0.18 : 0.145;
  const cabinH = isHind ? 0.16 : 0.14;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, 0.58), bodyMat);
  cabin.position.set(0, flightY + 0.01, 0.04);
  cabin.castShadow = true;
  group.add(cabin);

  // Nose + Stepped Tandem Canopy + Chin FLIR / Cannon
  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(cabinW * 0.58, 0.25, 8), bodyMat);
  noseCone.rotation.x = Math.PI / 2;
  noseCone.position.set(0, flightY - 0.005, 0.43);
  group.add(noseCone);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.86, 0.095, 0.34), canopyMat);
  canopy.position.set(0, flightY + 0.082, 0.17);
  canopy.rotation.x = 0.2;
  group.add(canopy);

  // FLIR electro-optical chin turret + 30mm chain gun barrel
  const flirBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.45, metalness: 0.7 })
  );
  flirBall.position.set(0, flightY - 0.036, 0.44);
  const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.25, 6), darkMat);
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, flightY - 0.07, 0.38);
  group.add(flirBall, gunBarrel);

  // 2. Twin Turboshaft Engine Nacelles flanking rotor mast
  const nacelleGeo = new THREE.CylinderGeometry(0.046, 0.04, 0.34, 10);
  nacelleGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const nac = new THREE.Mesh(nacelleGeo, darkMat);
    nac.position.set(side * (cabinW * 0.65), flightY + 0.09, -0.02);
    group.add(nac);
  }

  // 3. Stub Wings + 4 Rocket/ATGM Pods (fireable via Ground Attack)
  const wingSpan = isHind ? 0.64 : 0.56;
  const stubWing = new THREE.Mesh(new THREE.BoxGeometry(wingSpan, 0.026, 0.13), bodyMat);
  stubWing.position.set(0, flightY + 0.015, 0.06);
  group.add(stubWing);

  const pylonPods: THREE.Mesh[] = [];
  const podMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: accentColor,
    emissiveIntensity: 0.24,
    metalness: 0.6,
    roughness: 0.3,
  });
  const podGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.19, 8);
  podGeo.rotateX(Math.PI / 2);
  for (const px of [-0.22, -0.14, 0.14, 0.22]) {
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.set(px, flightY - 0.014, 0.08);
    group.add(pod);
    pylonPods.push(pod);
  }

  // 4. Tail Boom + Vertical & Horizontal Stabilizers
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.046, 0.56, 8), bodyMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, flightY + 0.025, -0.48);
  group.add(boom);

  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.11), accentMat);
  vFin.position.set(0, flightY + 0.1, -0.73);
  vFin.rotation.x = -0.25;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.075), darkMat);
  hStab.position.set(0, flightY + 0.04, -0.69);
  group.add(vFin, hStab);

  // 5. Skids or Landing Gear
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 6), darkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 0.075, flightY - 0.085, 0.08);
    group.add(skid);
  }

  // 6. Main Rotor Assembly (+ Coaxial Upper Rotor for Russia Ka-52)
  const tipGlowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const makeRotorHub = (bladeCount: number, bladeLen: number): THREE.Group => {
    const rotor = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.045, 10), darkMat);
    rotor.add(hub);
    const bladeGeo = new THREE.BoxGeometry(bladeLen, 0.011, 0.046);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.72, roughness: 0.32 });
    const tipGeo = new THREE.BoxGeometry(0.075, 0.013, 0.048);
    for (let i = 0; i < bladeCount; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.x = bladeLen * 0.5 + 0.02;
      const tip = new THREE.Mesh(tipGeo, tipGlowMat);
      tip.position.x = bladeLen + 0.01;
      arm.add(blade, tip);
      rotor.add(arm);
    }
    return rotor;
  };

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.15, 8), darkMat);
  mast.position.set(0, flightY + 0.125, 0.02);
  group.add(mast);

  const mainRotor = makeRotorHub(isCoaxial ? 3 : isHind || factionId === 'china' ? 5 : 4, 0.78);
  mainRotor.position.set(0, flightY + 0.175, 0.02);
  group.add(mainRotor);

  let coaxialRotor: THREE.Group | null = null;
  let tailRotor: THREE.Group | null = null;

  if (isCoaxial) {
    coaxialRotor = makeRotorHub(3, 0.72);
    coaxialRotor.position.set(0, flightY + 0.24, 0.02);
    group.add(coaxialRotor);
  } else {
    if (isFenestron) {
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16), bodyMat);
      shroud.rotation.y = Math.PI / 2;
      shroud.position.set(0, flightY + 0.1, -0.75);
      group.add(shroud);
    }
    tailRotor = makeRotorHub(4, 0.085);
    tailRotor.rotation.z = Math.PI / 2;
    tailRotor.position.set(isFenestron ? 0 : 0.032, flightY + 0.1, -0.75);
    group.add(tailRotor);
  }

  if (hasMastSight) {
    const mastSight = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), darkMat);
    mastSight.position.set(0, flightY + 0.205, 0.02);
    group.add(mastSight);
  }

  // Subtle turbine exhaust heat plumes (keep scale anchor valid)
  const plumeGeo = new THREE.ConeGeometry(0.02, 0.14, 8);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.07);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: plumeHex ?? 0x94a3b8,
    transparent: true,
    opacity: 0.36,
  });
  const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
  leftPlume.position.set(-cabinW * 0.62, flightY + 0.085, -0.18);
  const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
  rightPlume.position.set(cabinW * 0.62, flightY + 0.085, -0.18);
  group.add(leftPlume, rightPlume);

  if (tier === 3) {
    const auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.015, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45 })
    );
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.set(0, flightY, 0);
    group.add(auraRing);
  }

  const scaleMult = tier === 3 ? 1.12 : tier === 2 ? 1.05 : 1.0;
  group.scale.setScalar(scaleMult);

  return {
    group,
    leftPlume,
    rightPlume,
    propSpinner: null,
    mainRotor,
    tailRotor,
    coaxialRotor,
    leftWingtipLocal: new THREE.Vector3(-wingSpan * 0.5, flightY + 0.015, 0.06),
    rightWingtipLocal: new THREE.Vector3(wingSpan * 0.5, flightY + 0.015, 0.06),
    pylonPods,
    bayDoor: null,
  };
}

/**
 * Faction-distinct Stealth Bombers flying in formation behind the lead fighter.
 */
export function createStealthBomber(
  accentHex: number,
  factionId: FactionId = 'usa',
  liveryOverride: LiveryPaletteOverride | null = null
): THREE.Group {
  const group = new THREE.Group();
  const alt = 0.25;

  const wingShape = new THREE.Shape();
  if (factionId === 'eu') {
    // nEUROn compact kite-chevron UCAV
    wingShape.moveTo(0, 0.26);
    wingShape.lineTo(0.54, -0.16);
    wingShape.lineTo(0.28, -0.26);
    wingShape.lineTo(0, -0.12);
    wingShape.lineTo(-0.28, -0.26);
    wingShape.lineTo(-0.54, -0.16);
    wingShape.closePath();
  } else if (factionId === 'dprk') {
    // H-6K swept-wing long-range bomber
    wingShape.moveTo(0, 0.34);
    wingShape.lineTo(0.09, 0.14);
    wingShape.lineTo(0.58, -0.18);
    wingShape.lineTo(0.5, -0.28);
    wingShape.lineTo(0.12, -0.16);
    wingShape.lineTo(0.07, -0.34);
    wingShape.lineTo(-0.07, -0.34);
    wingShape.lineTo(-0.12, -0.16);
    wingShape.lineTo(-0.5, -0.28);
    wingShape.lineTo(-0.58, -0.18);
    wingShape.lineTo(-0.09, 0.14);
    wingShape.closePath();
  } else if (factionId === 'china' || factionId === 'russia') {
    // Xian H-20 / PAK DA cranked flying-wing strategic bomber
    wingShape.moveTo(0, 0.32);
    wingShape.lineTo(0.66, -0.14);
    wingShape.lineTo(0.48, -0.28);
    wingShape.lineTo(0.18, -0.2);
    wingShape.lineTo(0, -0.26);
    wingShape.lineTo(-0.18, -0.2);
    wingShape.lineTo(-0.48, -0.28);
    wingShape.lineTo(-0.66, -0.14);
    wingShape.closePath();
  } else {
    // B-2 Spirit / F-X sawtooth flying wing
    wingShape.moveTo(0, 0.28);
    wingShape.lineTo(0.62, -0.14);
    wingShape.lineTo(0.46, -0.26);
    wingShape.lineTo(0.24, -0.16);
    wingShape.lineTo(0.09, -0.26);
    wingShape.lineTo(0, -0.18);
    wingShape.lineTo(-0.09, -0.26);
    wingShape.lineTo(-0.24, -0.16);
    wingShape.lineTo(-0.46, -0.26);
    wingShape.lineTo(-0.62, -0.14);
    wingShape.closePath();
  }

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, alt + 0.02, 0);

  const matteStealth = new THREE.MeshStandardMaterial({
    color: liveryOverride
      ? liveryOverride.primaryHex
      : factionId === 'japan'
      ? 0x1e3a8a
      : 0x1e293b,
    metalness: 0.55,
    roughness: 0.42,
  });
  const body = new THREE.Mesh(wingGeo, matteStealth);
  body.castShadow = true;
  group.add(body);

  const nacelleGeo = new THREE.BoxGeometry(0.18, 0.04, 0.22);
  const nacelleMat = new THREE.MeshStandardMaterial({
    color: liveryOverride ? liveryOverride.secondaryHex : 0x334155,
    metalness: 0.65,
    roughness: 0.35,
  });
  const nacelles = new THREE.Mesh(nacelleGeo, nacelleMat);
  nacelles.position.set(0, alt + 0.038, 0.02);
  group.add(nacelles);

  const slitGeo = new THREE.BoxGeometry(0.1, 0.018, 0.05);
  const slitMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.8,
    roughness: 0.12,
  });
  const cockpit = new THREE.Mesh(slitGeo, slitMat);
  cockpit.position.set(0, alt + 0.042, 0.14);
  group.add(cockpit);

  const exhaustGeo = new THREE.BoxGeometry(0.14, 0.018, 0.04);
  const exhaustMat = new THREE.MeshBasicMaterial({
    color: liveryOverride ? liveryOverride.accentHex : accentHex,
  });
  const exhaust = new THREE.Mesh(exhaustGeo, exhaustMat);
  exhaust.position.set(0, alt + 0.02, -0.14);
  group.add(exhaust);

  return group;
}

/**
 * Unpowered guided gravity / JDAM glide bomb dropped from stealth internal belly bays.
 */
export function createGravityBomb(): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.044, 0.3, 10),
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.32,
    })
  );
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.09, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.25,
    })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.19;
  group.add(nose);

  const finGeo = new THREE.BoxGeometry(0.14, 0.008, 0.08);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 });
  const fin1 = new THREE.Mesh(finGeo, finMat);
  fin1.position.z = -0.12;
  const fin2 = new THREE.Mesh(finGeo, finMat);
  fin2.rotation.z = Math.PI / 2;
  fin2.position.z = -0.12;
  group.add(fin1, fin2);

  return group;
}

/**
 * Powered air-to-ground missile launched from under-wing pylons with active rocket flame.
 */
export function createAirToGroundMissile(): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.32, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.65,
      roughness: 0.28,
    })
  );
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.028, 0.08, 10),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.7,
    })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.2;
  group.add(nose);

  const wingGeo = new THREE.BoxGeometry(0.14, 0.008, 0.065);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7 });
  const fin1 = new THREE.Mesh(wingGeo, finMat);
  fin1.position.z = -0.08;
  const fin2 = new THREE.Mesh(wingGeo, finMat);
  fin2.rotation.z = Math.PI / 2;
  fin2.position.z = -0.08;
  group.add(fin1, fin2);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.036, 0.24, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.26;
  group.add(flame);

  return group;
}

export interface StarlinkHandle {
  group: THREE.Group;
  lens: THREE.Mesh;
}

/**
 * Composite 5-part Starlink Satellite floating in LEO above Earth.
 */
export function createStarlinkSatellite(): StarlinkHandle {
  const group = new THREE.Group();

  // 1. Flat phased-array spacecraft bus
  const busGeo = new THREE.BoxGeometry(0.28, 0.045, 0.18);
  const busMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.22,
  });
  const bus = new THREE.Mesh(busGeo, busMat);
  group.add(bus);

  // 2. Extended solar array wing
  const solarGeo = new THREE.BoxGeometry(0.68, 0.014, 0.2);
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    metalness: 0.65,
    roughness: 0.2,
    emissive: 0x0f172a,
  });
  const solar = new THREE.Mesh(solarGeo, solarMat);
  solar.position.set(0.36, 0.04, 0);
  group.add(solar);

  // 3. Solar mast strut
  const strut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6),
    busMat
  );
  strut.rotation.z = Math.PI / 2;
  strut.position.set(0.15, 0.02, 0);
  group.add(strut);

  // 4. Downward laser designator lens
  const lensGeo = new THREE.CylinderGeometry(0.04, 0.055, 0.04, 12);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0, -0.035, 0);
  group.add(lens);

  return { group, lens };
}

/**
 * Composite 4-part orbital laser-guided drop missile descending from Starlink onto target.
 */
export function createOrbitalDropMissile(): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.04, 0.34, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.78,
      roughness: 0.24,
    })
  );
  group.add(body);

  const warhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.04, 0.12, 10),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
    })
  );
  warhead.rotation.x = Math.PI;
  warhead.position.y = -0.23;
  group.add(warhead);

  const finGeo = new THREE.BoxGeometry(0.14, 0.08, 0.012);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.7 });
  const fin1 = new THREE.Mesh(finGeo, finMat);
  fin1.position.y = 0.12;
  const fin2 = new THREE.Mesh(finGeo, finMat);
  fin2.rotation.y = Math.PI / 2;
  fin2.position.y = 0.12;
  group.add(fin1, fin2);

  const thruster = new THREE.Mesh(
    new THREE.ConeGeometry(0.035, 0.2, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  thruster.position.y = 0.26;
  group.add(thruster);

  return group;
}

export interface OilCollectibleHandle {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  dropCore: THREE.Mesh;
  pulseRing: THREE.Mesh;
}

/**
 * Composite 6-part Oil Reserve barrel & floating crude-gold core for friendly cities.
 */
export function createOilCollectible(): OilCollectibleHandle {
  const group = new THREE.Group();

  const padGeo = new THREE.CylinderGeometry(0.2, 0.25, 0.05, 16);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.8,
    roughness: 0.45,
  });
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.position.y = 0.025;
  group.add(padMesh);

  const ringGeo = new THREE.RingGeometry(0.32, 0.41, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pulseRing = new THREE.Mesh(ringGeo, pulseMat);
  pulseRing.position.y = 0.024;
  group.add(pulseRing);

  const drumGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.34, 18);
  const drumMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.75,
    roughness: 0.35,
  });
  const drum = new THREE.Mesh(drumGeo, drumMat);
  drum.position.y = 0.22;
  drum.castShadow = true;
  group.add(drum);

  const bandGeo = new THREE.TorusGeometry(0.138, 0.014, 8, 20);
  bandGeo.rotateX(Math.PI / 2);
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.88,
    roughness: 0.22,
  });
  const topBand = new THREE.Mesh(bandGeo, bandMat);
  topBand.position.y = 0.32;
  const midBand = new THREE.Mesh(bandGeo, bandMat);
  midBand.position.y = 0.22;
  const botBand = new THREE.Mesh(bandGeo, bandMat);
  botBand.position.y = 0.12;
  group.add(topBand, midBand, botBand);

  const outerGeo = new THREE.TorusGeometry(0.3, 0.026, 10, 32);
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.7,
    metalness: 0.85,
    roughness: 0.2,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 0.56;
  group.add(outerRing);

  const dropPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.085, 0.04),
    new THREE.Vector2(0.095, 0.1),
    new THREE.Vector2(0.055, 0.17),
    new THREE.Vector2(0.015, 0.24),
    new THREE.Vector2(0, 0.27),
  ];
  const dropGeo = new THREE.LatheGeometry(dropPoints, 16);
  dropGeo.translate(0, -0.12, 0);
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 1.15,
    metalness: 0.15,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const dropCore = new THREE.Mesh(dropGeo, dropMat);
  dropCore.position.y = 0.58;
  group.add(dropCore);

  return { group, outerRing, dropCore, pulseRing };
}

export interface SamSiteHandle {
  group: THREE.Group;
  turret: THREE.Group;
  radarDish: THREE.Mesh;
  dangerRing: THREE.Mesh;
}

/**
 * True-to-original S-400 / Patriot TELAR Surface-to-Air Missile (SAM) battery:
 * Concrete revetment pad, 8x8 wheeled TEL chassis with cab & outriggers,
 * rotating 4-canister launcher rack with nose caps, and elevated phased-array radar mast.
 */
export function createSamSite(dangerRadiusWorld: number): SamSiteHandle {
  const group = new THREE.Group();

  const padGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.05, 8);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.35,
    roughness: 0.78,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.025;
  group.add(pad);

  const ringGeo = new THREE.RingGeometry(dangerRadiusWorld - 0.032, dangerRadiusWorld, 56);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dangerRing = new THREE.Mesh(ringGeo, ringMat);
  dangerRing.position.y = 0.022;
  group.add(dangerRing);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.52, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.6 });
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.68, roughness: 0.38 });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xfef2f2,
    emissive: 0xdc2626,
    emissiveIntensity: 0.35,
    metalness: 0.4,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.4 });

  // 8x8 TEL Truck Chassis + Cab + 8 Wheels
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.048, 0.34), hullMat);
  chassis.position.set(0, 0.078, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.068, 0.095), hullMat);
  cab.position.set(0, 0.115, 0.115);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.028, 0.015), glassMat);
  windshield.position.set(0, 0.124, 0.16);
  group.add(chassis, cab, windshield);

  const wheelGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-0.12, -0.04, 0.04, 0.12]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.position.set(side * 0.075, 0.052, wz);
      group.add(wheel);
    }
  }

  // Rotating Turret with 4 Angled Missile Canisters + Ribbed Bands + Radar Mast
  const turret = new THREE.Group();
  turret.position.set(0, 0.105, -0.04);
  group.add(turret);

  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.036, 10), darkMat);
  turret.add(turntable);

  const rack = new THREE.Group();
  rack.position.set(0, 0.07, 0);
  rack.rotation.x = -0.68; // ~39 deg firing elevation
  turret.add(rack);

  const tubeGeo = new THREE.CylinderGeometry(0.024, 0.025, 0.28, 10);
  const capGeo = new THREE.ConeGeometry(0.024, 0.052, 10);
  const bandGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.018, 10);
  const offsets: Array<[number, number]> = [
    [-0.048, -0.026],
    [-0.016, -0.026],
    [0.016, -0.026],
    [0.048, -0.026],
  ];
  for (const [ox, oz] of offsets) {
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.set(ox, 0.06, oz);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(ox, 0.22, oz);
    const band = new THREE.Mesh(bandGeo, darkMat);
    band.position.set(ox, 0.02, oz);
    rack.add(tube, cap, band);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.17, 8), darkMat);
  mast.position.set(0, 0.11, -0.09);
  turret.add(mast);

  const radarGeo = new THREE.BoxGeometry(0.15, 0.085, 0.022);
  const radarMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    metalness: 0.82,
    roughness: 0.22,
  });
  const radarDish = new THREE.Mesh(radarGeo, radarMat);
  radarDish.position.set(0, 0.21, -0.09);
  turret.add(radarDish);

  return { group, turret, radarDish, dangerRing };
}

export interface AaaSiteHandle {
  group: THREE.Group;
  turret: THREE.Group;
  barrels: THREE.Group;
  radarDish: THREE.Mesh;
  dangerRing: THREE.Mesh;
}

/**
 * True-to-original Dual-35mm Self-Propelled Anti-Aircraft Artillery (SPAAG / Flak) Battery:
 * Octagonal sandbagged revetment, amber flak envelope ring, tracked armored chassis,
 * rotating armored turret with twin elevated 35mm autocannons + muzzle brakes, and tracking radar.
 */
export function createAaaSite(dangerRadiusWorld: number): AaaSiteHandle {
  const group = new THREE.Group();

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.27, 0.045, 8),
    new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.25, roughness: 0.85 })
  );
  pad.position.y = 0.022;
  group.add(pad);

  const ringGeo = new THREE.RingGeometry(dangerRadiusWorld - 0.025, dangerRadiusWorld, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const dangerRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  dangerRing.position.y = 0.02;
  group.add(dangerRing);

  const armorMat = new THREE.MeshStandardMaterial({ color: 0x3f4d3b, metalness: 0.55, roughness: 0.48 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.4 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.28 });

  // Tracked SPAAG hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.25), armorMat);
  hull.position.set(0, 0.072, 0);
  group.add(hull);
  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.046, 0.26), darkMat);
    track.position.set(side * 0.08, 0.056, 0);
    group.add(track);
  }

  // Rotating Turret + Ammo Pods + Radar + Elevated Twin 35mm Cannons
  const turret = new THREE.Group();
  turret.position.set(0, 0.115, 0);
  group.add(turret);

  const turretHousing = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.058, 0.14), armorMat);
  turret.add(turretHousing);

  for (const side of [-1, 1]) {
    const ammoPod = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.085), darkMat);
    ammoPod.position.set(side * 0.076, 0.008, 0);
    turret.add(ammoPod);
  }

  const barrels = new THREE.Group();
  barrels.position.set(0, 0.015, 0.05);
  barrels.rotation.x = -0.62;
  turret.add(barrels);

  const barrelGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.24, 8);
  barrelGeo.rotateX(Math.PI / 2);
  const muzzleGeo = new THREE.CylinderGeometry(0.014, 0.011, 0.028, 8);
  muzzleGeo.rotateX(Math.PI / 2);
  for (const bx of [-0.072, 0.072]) {
    const barrel = new THREE.Mesh(barrelGeo, gunMat);
    barrel.position.set(bx, 0, 0.11);
    const muzzle = new THREE.Mesh(muzzleGeo, darkMat);
    muzzle.position.set(bx, 0, 0.23);
    barrels.add(barrel, muzzle);
  }

  const radarDish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.018, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 0.85,
      metalness: 0.78,
      roughness: 0.25,
    })
  );
  radarDish.rotation.x = Math.PI / 3;
  radarDish.position.set(0, 0.068, -0.05);
  turret.add(radarDish);

  return { group, turret, barrels, radarDish, dangerRing };
}

/**
 * Composite 4-part active homing SAM missile.
 */
export function createSamMissile(): THREE.Group {
  const group = new THREE.Group();
  const alt = 0.24;

  const bodyGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.28, 10);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.6,
    roughness: 0.3,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = alt;
  group.add(body);

  const coneGeo = new THREE.ConeGeometry(0.03, 0.09, 10);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.7,
    roughness: 0.25,
  });
  const nose = new THREE.Mesh(coneGeo, coneMat);
  nose.position.set(0, alt, 0.18);
  group.add(nose);

  const finGeo = new THREE.BoxGeometry(0.11, 0.008, 0.07);
  const fin1 = new THREE.Mesh(finGeo, coneMat);
  fin1.position.set(0, alt, -0.1);
  const fin2 = new THREE.Mesh(finGeo, coneMat);
  fin2.rotation.z = Math.PI / 2;
  fin2.position.set(0, alt, -0.1);
  group.add(fin1, fin2);

  const flameGeo = new THREE.ConeGeometry(0.032, 0.18, 8);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.09);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.set(0, alt, -0.14);
  group.add(flame);

  return group;
}

/**
 * Composite 5-part GPS Origin Pin marking the player's real-world geolocation.
 */
export function createHomeGpsPin(): { group: THREE.Group; halo: THREE.Mesh } {
  const group = new THREE.Group();

  const baseGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.05, 16);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.8,
    roughness: 0.4,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.025;
  group.add(base);

  const pylonGeo = new THREE.CylinderGeometry(0.02, 0.055, 0.42, 10);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.22,
  });
  const pylon = new THREE.Mesh(pylonGeo, pylonMat);
  pylon.position.y = 0.23;
  group.add(pylon);

  const orbGeo = new THREE.SphereGeometry(0.095, 16, 16);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.y = 0.48;
  group.add(orb);

  const haloGeo = new THREE.TorusGeometry(0.18, 0.018, 8, 24);
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.85,
    roughness: 0.25,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 0.48;
  halo.rotation.x = Math.PI / 2.4;
  group.add(halo);

  const surfaceRingGeo = new THREE.RingGeometry(0.2, 0.25, 24);
  surfaceRingGeo.rotateX(-Math.PI / 2);
  const surfaceRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const surfaceRing = new THREE.Mesh(surfaceRingGeo, surfaceRingMat);
  surfaceRing.position.y = 0.02;
  group.add(surfaceRing);

  return { group, halo };
}

export interface AtmosphereSystemHandle {
  group: THREE.Group;
  update: (sunDir: THREE.Vector3, aircraftAltNorm: number, cloudCover: number) => void;
  dispose: () => void;
}

/**
 * Dual-layer Rayleigh & Mie atmospheric scattering system reacting dynamically
 * to local solar terminator (day/sunset/night), viewing angle, and aircraft altitude.
 * Supports both WebGPU TSL NodeMaterials and WebGL2 ShaderMaterials.
 */
export async function createAtmosphereSystemAsync(
  radius: number,
  backend: 'webgpu' | 'webgl2' = 'webgl2'
): Promise<AtmosphereSystemHandle> {
  const group = new THREE.Group();
  const sunDirVec = new THREE.Vector3(0.6, 0.35, 0.7).normalize();
  const uSunDir = { value: sunDirVec };
  const uAltNorm = { value: 0.12 };
  const uCloudCover = { value: 0.25 };

  const outerGeo = new THREE.SphereGeometry(radius * 1.078, 84, 60);
  const innerGeo = new THREE.SphereGeometry(radius * 1.016, 72, 48);

  let outerMat: THREE.Material;
  let innerMat: THREE.Material;
  let syncWebGpu: ((sun: THREE.Vector3, alt: number, cc: number) => void) | null = null;

  if (backend === 'webgpu') {
    const webgpu = await import('three/webgpu');
    const tsl = await import('three/tsl');

    const sunNode = tsl.uniform(sunDirVec);
    const altNode = tsl.uniform(0.12);
    const ccNode = tsl.uniform(0.25);

    const N = tsl.normalize(tsl.normalWorld);
    const V = tsl.normalize(tsl.cameraPosition.sub(tsl.positionWorld));
    const S = tsl.normalize(sunNode);

    // Outer Rayleigh + Mie Horizon Rim
    const ndotv = tsl.clamp(tsl.dot(N.negate(), V), 0.0, 1.0);
    const limbPower = tsl.mix(2.2, 3.6, altNode);
    const outerFade = tsl.smoothstep(0.0, 0.28, ndotv);
    const rim = outerFade.mul(tsl.pow(tsl.clamp(tsl.float(0.92).sub(ndotv), 0.0, 1.0), limbPower));

    const sunDot = tsl.dot(N, S);
    const dayMask = tsl.smoothstep(-0.18, 0.38, sunDot);
    const twilightMask = tsl
      .smoothstep(-0.3, 0.02, sunDot)
      .mul(tsl.float(1.0).sub(tsl.smoothstep(0.02, 0.34, sunDot)));
    const miePhase = tsl.pow(tsl.max(0.0, tsl.dot(V.negate(), S)), 5.0);

    const dayRayleigh = tsl.mix(tsl.vec3(0.12, 0.48, 0.94), tsl.vec3(0.36, 0.8, 1.0), rim);
    const twilightMie = tsl.mix(
      tsl.vec3(0.96, 0.42, 0.14),
      tsl.vec3(0.92, 0.24, 0.44),
      tsl.float(1.0).sub(rim)
    );
    const nightAirglow = tsl.vec3(0.05, 0.14, 0.32);

    const outerCol = tsl
      .mix(nightAirglow, dayRayleigh, dayMask)
      .toVar();
    const outerColTw = tsl
      .mix(outerCol, twilightMie, tsl.clamp(twilightMask.mul(0.88).add(miePhase.mul(0.45)), 0.0, 1.0))
      .add(tsl.vec3(1.0, 0.56, 0.22).mul(miePhase).mul(0.55).mul(tsl.float(0.4).add(twilightMask.mul(0.6))));

    const hazeBoost = tsl.float(1.0).add(ccNode.mul(0.18));
    const alphaScale = tsl
      .mix(0.86, 0.72, altNode)
      .mul(tsl.float(0.28).add(tsl.float(0.72).mul(tsl.max(dayMask, twilightMask.mul(0.9)))));
    const outerAlpha = tsl.clamp(rim.mul(alphaScale).mul(hazeBoost), 0.0, 0.86);

    const oMat = new webgpu.MeshBasicNodeMaterial({
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    oMat.colorNode = outerColTw;
    oMat.opacityNode = outerAlpha;
    outerMat = oMat;

    // Inner Low-Altitude Aerial Perspective Shell
    const fresnel = tsl.pow(tsl.float(1.0).sub(tsl.max(0.0, tsl.dot(N, V))), 2.6);
    const dayAmt = tsl.smoothstep(-0.14, 0.32, sunDot);
    const innerTwilight = tsl
      .smoothstep(-0.26, 0.02, sunDot)
      .mul(tsl.float(1.0).sub(tsl.smoothstep(0.02, 0.3, sunDot)));
    const innerCol = tsl.mix(
      tsl.mix(tsl.vec3(0.04, 0.1, 0.22), tsl.vec3(0.24, 0.62, 0.98), dayAmt),
      tsl.vec3(0.98, 0.54, 0.24),
      innerTwilight.mul(0.78)
    );
    const altVis = tsl.float(1.0).sub(tsl.smoothstep(0.18, 0.75, altNode));
    const density = tsl.float(0.2).add(ccNode.mul(0.12)).mul(tsl.float(0.45).add(altVis.mul(0.55)));
    const innerAlpha = tsl.clamp(fresnel.mul(density), 0.0, 0.42);

    const iMat = new webgpu.MeshBasicNodeMaterial({
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false,
    });
    iMat.colorNode = innerCol;
    iMat.opacityNode = innerAlpha;
    innerMat = iMat;

    syncWebGpu = (sun, alt, cc) => {
      sunNode.value.copy(sun).normalize();
      altNode.value = alt;
      ccNode.value = cc;
    };
  } else {
    outerMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir,
        uAltNorm,
        uCloudCover,
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uAltNorm;
        uniform float uCloudCover;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 S = normalize(uSunDir);

          float ndotv = clamp(dot(-N, V), 0.0, 1.0);
          float limbPower = mix(2.2, 3.6, uAltNorm);
          float outerFade = smoothstep(0.0, 0.28, ndotv);
          float rim = outerFade * pow(clamp(0.92 - ndotv, 0.0, 1.0), limbPower);

          float sunDot = dot(N, S);
          float dayMask = smoothstep(-0.18, 0.38, sunDot);
          float twilightMask = smoothstep(-0.30, 0.02, sunDot) * (1.0 - smoothstep(0.02, 0.34, sunDot));

          float miePhase = pow(max(0.0, dot(-V, S)), 5.0);

          vec3 dayRayleigh = mix(vec3(0.12, 0.48, 0.94), vec3(0.36, 0.80, 1.0), rim);
          vec3 twilightMie = mix(vec3(0.96, 0.42, 0.14), vec3(0.92, 0.24, 0.44), 1.0 - rim);
          vec3 nightAirglow = vec3(0.05, 0.14, 0.32);

          vec3 col = mix(nightAirglow, dayRayleigh, dayMask);
          col = mix(col, twilightMie, clamp(twilightMask * 0.88 + miePhase * 0.45, 0.0, 1.0));
          col += vec3(1.0, 0.56, 0.22) * miePhase * 0.55 * (0.4 + 0.6 * twilightMask);

          float hazeBoost = 1.0 + uCloudCover * 0.18;
          float alphaScale = mix(0.86, 0.72, uAltNorm) * (0.28 + 0.72 * max(dayMask, twilightMask * 0.9));
          gl_FragColor = vec4(col, clamp(rim * alphaScale * hazeBoost, 0.0, 0.86));
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });

    innerMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir,
        uAltNorm,
        uCloudCover,
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uAltNorm;
        uniform float uCloudCover;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 S = normalize(uSunDir);

          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.6);
          float sunDot = dot(N, S);
          float dayAmt = smoothstep(-0.14, 0.32, sunDot);
          float twilight = smoothstep(-0.26, 0.02, sunDot) * (1.0 - smoothstep(0.02, 0.30, sunDot));

          vec3 dayHaze = vec3(0.24, 0.62, 0.98);
          vec3 duskHaze = vec3(0.98, 0.54, 0.24);
          vec3 nightHaze = vec3(0.04, 0.10, 0.22);

          vec3 col = mix(nightHaze, dayHaze, dayAmt);
          col = mix(col, duskHaze, twilight * 0.78);

          float altVisibility = 1.0 - smoothstep(0.18, 0.75, uAltNorm);
          float density = (0.20 + uCloudCover * 0.12) * (0.45 + 0.55 * altVisibility);
          gl_FragColor = vec4(col, clamp(fresnel * density, 0.0, 0.42));
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false,
    });
  }

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.renderOrder = 6;
  group.add(outerMesh);

  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.renderOrder = 1;
  group.add(innerMesh);

  return {
    group,
    update: (sunDir: THREE.Vector3, aircraftAltNorm: number, cloudCover: number) => {
      const clampedAlt = THREE.MathUtils.clamp(aircraftAltNorm, 0, 1);
      const clampedCc = THREE.MathUtils.clamp(cloudCover, 0, 1);
      sunDirVec.copy(sunDir).normalize();
      uAltNorm.value = clampedAlt;
      uCloudCover.value = clampedCc;
      if (syncWebGpu) {
        syncWebGpu(sunDirVec, clampedAlt, clampedCc);
      }
    },
    dispose: () => {
      outerGeo.dispose();
      outerMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
    },
  };
}

export function createAtmosphereSystem(radius: number): AtmosphereSystemHandle {
  const group = new THREE.Group();
  let innerHandle: AtmosphereSystemHandle | null = null;
  void createAtmosphereSystemAsync(radius, 'webgl2').then((h) => {
    innerHandle = h;
    group.add(h.group);
  });
  return {
    group,
    update: (s, a, c) => innerHandle?.update(s, a, c),
    dispose: () => innerHandle?.dispose(),
  };
}

/**
 * Deep-space multi-magnitude starfield surrounding the globe.
 */
export function createStarfield(count: number = 1400): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 95 + Math.random() * 65;

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = Math.random();
    if (tint < 0.25) tmpColor.setHex(0xbfdbfe);
    else if (tint < 0.75) tmpColor.setHex(0xf8fafc);
    else tmpColor.setHex(0xfef3c7);

    const brightness = 0.55 + Math.random() * 0.45;
    colors[i * 3] = tmpColor.r * brightness;
    colors[i * 3 + 1] = tmpColor.g * brightness;
    colors[i * 3 + 2] = tmpColor.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.35,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  return new THREE.Points(geo, mat);
}

/**
 * Anti-Satellite (ASAT) kinetic interceptor missile launched upward at high altitude.
 */
export function createAsatMissile(): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.036, 0.34, 8),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.72,
      roughness: 0.28,
    })
  );
  body.position.y = 0.17;
  group.add(body);

  const warhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.028, 0.1, 8),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.9,
    })
  );
  warhead.position.y = 0.38;
  group.add(warhead);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.22, 8),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.92,
    })
  );
  flame.rotation.x = Math.PI;
  flame.position.y = -0.1;
  group.add(flame);

  return group;
}

export interface ExplosionBurstHandle {
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  sparks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3 }>;
  age: number;
  maxAge: number;
}

/**
 * Multi-part 3D explosion ring + radial spark burst for SAM hits, satellite kills, and crashes.
 */
export function createExplosionBurst(colorHex: number): ExplosionBurstHandle {
  const group = new THREE.Group();

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.28, 28),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  group.add(core);

  const sparks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3 }> = [];
  const sparkGeo = new THREE.SphereGeometry(0.048, 6, 6);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? colorHex : 0xfbbf24,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 10);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta)
    ).normalize();
    group.add(mesh);
    sparks.push({ mesh, dir });
  }

  return { group, ring, core, sparks, age: 0, maxAge: 0.85 };
}

/**
 * High-altitude Kessler orbital debris cluster spawned when Starlink satellites are destroyed.
 */
export function createKesslerDebrisCloud(): THREE.Group {
  const group = new THREE.Group();

  const warnRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.014, 8, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.45,
    })
  );
  warnRing.rotation.x = Math.PI / 2;
  group.add(warnRing);

  const shardGeo = new THREE.BoxGeometry(0.11, 0.025, 0.065);
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.3,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.65,
    metalness: 0.6,
    roughness: 0.35,
  });

  for (let i = 0; i < 12; i++) {
    const shard = new THREE.Mesh(shardGeo, i % 3 === 0 ? solarMat : metalMat);
    const ang = (i / 12) * Math.PI * 2;
    const rad = 0.14 + (i % 4) * 0.11;
    shard.position.set(
      Math.cos(ang) * rad,
      ((i % 3) - 1) * 0.12,
      Math.sin(ang) * rad
    );
    shard.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    group.add(shard);
  }

  return group;
}

export interface NavalUnitHandle {
  group: THREE.Group;
  radarOrPeriscope: THREE.Mesh;
  wakeRing: THREE.Mesh;
}

/**
 * Multi-part ocean surface warship / carrier / destroyer / dreadnought / submarine patrol model.
 */
export function createNavalUnit(
  kind: 'carrier' | 'submarine' | 'dreadnought' | 'destroyer'
): NavalUnitHandle {
  const group = new THREE.Group();

  const wakeGeo = new THREE.RingGeometry(0.24, 0.34, 24);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeMat = new THREE.MeshBasicMaterial({
    color: kind === 'submarine' ? 0x38bdf8 : 0x93c5fd,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const wakeRing = new THREE.Mesh(wakeGeo, wakeMat);
  wakeRing.position.y = 0.02;
  group.add(wakeRing);

  const hullMat = new THREE.MeshStandardMaterial({
    color:
      kind === 'submarine'
        ? 0x1e293b
        : kind === 'dreadnought'
        ? 0x475569
        : kind === 'destroyer'
        ? 0x64748b
        : 0x334155,
    metalness: 0.72,
    roughness: 0.38,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: kind === 'carrier' ? 0x0f172a : 0x475569,
    metalness: 0.55,
    roughness: 0.48,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xbe123c,
    emissiveIntensity: 0.7,
  });

  let radarOrPeriscope: THREE.Mesh;

  if (kind === 'submarine') {
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.58, 10, 16), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.056;
    group.add(hull);

    // Tall Conning Tower Sail + Sonar/Hatch Stripe + Fairwater Planes + Stern X-Rudders + Bronze Screw
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.145, 0.19), deckMat);
    tower.position.set(0, 0.135, 0.06);
    const towerStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.02, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    towerStripe.position.set(0, 0.185, 0.06);
    const sailPlanes = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.014, 0.055), hullMat);
    sailPlanes.position.set(0, 0.15, 0.08);
    const tailFinV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.095), hullMat);
    tailFinV.position.set(0, 0.065, -0.32);
    const tailFinH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.08), hullMat);
    tailFinH.position.set(0, 0.056, -0.32);
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.022, 0.03, 7),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.22 })
    );
    screw.rotation.x = Math.PI / 2;
    screw.position.set(0, 0.056, -0.37);
    group.add(tower, towerStripe, sailPlanes, tailFinV, tailFinH, screw);

    radarOrPeriscope = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 8), accentMat);
    radarOrPeriscope.position.set(0, 0.23, 0.09);
    group.add(radarOrPeriscope);
  } else if (kind === 'destroyer') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.088, 0.64), hullMat);
    hull.position.y = 0.044;
    group.add(hull);

    const bowTip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 4), hullMat);
    bowTip.rotation.x = Math.PI / 2;
    bowTip.rotation.y = Math.PI / 4;
    bowTip.position.set(0, 0.044, 0.39);
    group.add(bowTip);

    const vlsBlock = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.022, 0.12), deckMat);
    vlsBlock.position.set(0, 0.094, 0.17);
    const gunTurret = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.038, 0.072), deckMat);
    gunTurret.position.set(0, 0.102, 0.28);
    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.11, 6), hullMat);
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, 0.108, 0.34);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.135, 0.20), hullMat);
    bridge.position.set(0, 0.14, 0.01);
    const spyPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.112, 0.048, 0.075),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.22 })
    );
    spyPanel.position.set(0, 0.155, 0.08);
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.086, 0.08), deckMat);
    funnel.position.set(0, 0.14, -0.10);
    const helipad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.016, 0.16), deckMat);
    helipad.position.set(0, 0.09, -0.23);
    const heliCircle = new THREE.Mesh(
      new THREE.RingGeometry(0.028, 0.038, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    heliCircle.rotation.x = -Math.PI / 2;
    heliCircle.position.set(0, 0.1, -0.24);
    group.add(vlsBlock, gunTurret, gunBarrel, bridge, spyPanel, funnel, helipad, heliCircle);

    radarOrPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.038, 0.026), accentMat);
    radarOrPeriscope.position.set(0, 0.24, 0.01);
    group.add(radarOrPeriscope);
  } else if (kind === 'dreadnought') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.102, 0.70), hullMat);
    hull.position.y = 0.05;
    group.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.05, 0.43);
    group.add(bow);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.175, 0.20), deckMat);
    bridge.position.set(0, 0.165, 0.01);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.11, 8), hullMat);
    mast.position.set(0, 0.26, 0.01);
    group.add(bridge, mast);

    const barGeo = new THREE.CylinderGeometry(0.009, 0.01, 0.14, 6);
    barGeo.rotateX(Math.PI / 2);
    for (const tz of [0.22, -0.22]) {
      const turret = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.054, 0.115), deckMat);
      turret.position.set(0, 0.115, tz);
      group.add(turret);
      for (const bx of [-0.022, 0.022]) {
        const b = new THREE.Mesh(barGeo, hullMat);
        b.position.set(bx, 0.12, tz + (tz > 0 ? 0.09 : -0.09));
        group.add(b);
      }
    }

    radarOrPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.044, 0.032), accentMat);
    radarOrPeriscope.position.set(0, 0.32, 0.01);
    group.add(radarOrPeriscope);
  } else {
    // Aircraft Carrier Strike Group Lead: flared hull, wide angled flight deck, bright foul lines, tall island & wing
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.095, 0.78), hullMat);
    hull.position.y = 0.046;
    group.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.046, 0.45);
    group.add(bow);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.88), deckMat);
    deck.position.y = 0.104;
    group.add(deck);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.03, 0.74),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    stripe.position.set(-0.052, 0.106, -0.02);
    stripe.rotation.y = 0.11;
    const centerLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.03, 0.78),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    centerLine.position.set(0.03, 0.106, 0.02);
    group.add(stripe, centerLine);

    const jetDeckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.26 });
    for (const jz of [0.24, 0.08, -0.08, -0.22, -0.34]) {
      const miniJet = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.105, 3), jetDeckMat);
      miniJet.rotation.x = Math.PI / 2;
      miniJet.position.set(-0.095, 0.128, jz);
      group.add(miniJet);
    }

    const island = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.165, 0.18), hullMat);
    island.position.set(0.122, 0.185, -0.05);
    const bridgeGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.03, 0.13),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.1 })
    );
    bridgeGlass.position.set(0.122, 0.238, -0.04);
    group.add(island, bridgeGlass);

    radarOrPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.048, 0.032), accentMat);
    radarOrPeriscope.position.set(0.122, 0.295, -0.05);
    group.add(radarOrPeriscope);
  }

  return { group, radarOrPeriscope, wakeRing };
}

export interface GroundVehicleHandle {
  group: THREE.Group;
  turretOrDish: THREE.Object3D | null;
}

/**
 * Detailed 3D military ground vehicles (MBT tanks with road wheels/skirts/cannon, 6x6 tactical radars, HEMTT convoys).
 */
export function createGroundVehicleUnit(
  kind: 'tank' | 'radar' | 'convoy',
  accentHex: number
): GroundVehicleHandle {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: kind === 'convoy' ? 0x475569 : 0x3f4d3b,
    metalness: 0.45,
    roughness: 0.58,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.5,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.35,
  });

  let turretOrDish: THREE.Object3D | null = null;

  if (kind === 'tank') {
    const tracksL = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.27), darkMat);
    tracksL.position.set(-0.074, 0.024, 0);
    const tracksR = tracksL.clone();
    tracksR.position.x = 0.074;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.052, 0.25), hullMat);
    hull.position.set(0, 0.048, 0);
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.024, 0.065), hullMat);
    glacis.rotation.x = 0.45;
    glacis.position.set(0, 0.056, 0.12);
    group.add(tracksL, tracksR, hull, glacis);

    const turret = new THREE.Group();
    turret.position.set(0, 0.088, 0.01);
    const turretBody = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.042, 0.135), hullMat);
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.036, 0.05), darkMat);
    bustle.position.set(0, 0.004, -0.075);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.24, 8), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.005, 0.15);
    const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.04, 8), hullMat);
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.set(0, 0.005, 0.14);
    const hatchBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.032), accentMat);
    hatchBeacon.position.set(0.022, 0.028, -0.02);
    turret.add(turretBody, bustle, barrel, evacuator, hatchBeacon);
    group.add(turret);
    turretOrDish = turret;
  } else if (kind === 'radar') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.046, 0.26), hullMat);
    chassis.position.set(0, 0.048, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.064, 0.075), darkMat);
    cab.position.set(0, 0.084, 0.085);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.098, 0.024, 0.012),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15 })
    );
    glass.position.set(0, 0.095, 0.122);
    group.add(chassis, cab, glass);
    const wheelGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wz of [-0.085, 0, 0.085]) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.position.set(side * 0.064, 0.024, wz);
        group.add(w);
      }
    }

    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 0.12, -0.05);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.095, 8), darkMat);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.078, 0.024), accentMat);
    dish.position.y = 0.055;
    dishGroup.add(mast, dish);
    group.add(dishGroup);
    turretOrDish = dishGroup;
  } else {
    // 6x6 Armored HEMTT Fuel & Ammo Convoy Truck
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.038, 0.29), darkMat);
    chassis.position.set(0, 0.042, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.066, 0.08), hullMat);
    cab.position.set(0, 0.078, 0.095);
    const tankBed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 12), accentMat);
    tankBed.rotation.x = Math.PI / 2;
    tankBed.position.set(0, 0.086, -0.05);
    group.add(chassis, cab, tankBed);
    const wheelGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wz of [-0.095, -0.015, 0.085]) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.position.set(side * 0.06, 0.022, wz);
        group.add(w);
      }
    }
  }

  return { group, turretOrDish };
}

/**
 * Spinning stolen-tech Salvage Weapon & Repair Pod dropped from defeated naval/ground threats.
 */
export function createSalvageCrate(): THREE.Group {
  const group = new THREE.Group();

  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.16, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.7,
      metalness: 0.75,
      roughness: 0.25,
    })
  );
  crate.position.y = 0.36;
  group.add(crate);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.022, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  ring.position.y = 0.36;
  group.add(ring);

  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.3, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.02;
  group.add(groundRing);

  return group;
}

/**
 * True-to-original Allied Airbase Complex:
 * Illuminated tarmac runway strip with centerline dashes, arched steel aircraft hangar,
 * glass-cab ATC control tower with radar bar, twin fuel tanks, and glowing repair perimeter ring.
 */
export function createBaseRepairRing(): THREE.Group {
  const group = new THREE.Group();

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.4, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.024;
  group.add(padRing);

  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.15 });
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.65 });
  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.1,
    roughness: 0.15,
  });

  // Runway tarmac strip + white centerline dashes
  const runway = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.56), tarmacMat);
  runway.position.set(-0.08, 0.012, 0);
  group.add(runway);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const dashGeo = new THREE.BoxGeometry(0.014, 0.018, 0.055);
  for (const dz of [-0.2, -0.07, 0.06, 0.19]) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(-0.08, 0.014, dz);
    group.add(dash);
  }

  // Arched Aircraft Hangar
  const hangarArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12, 1, false, 0, Math.PI),
    hangarMat
  );
  hangarArch.rotation.z = Math.PI / 2;
  hangarArch.rotation.y = Math.PI / 2;
  hangarArch.position.set(0.11, 0.02, -0.08);
  group.add(hangarArch);

  // Air Traffic Control Tower + Rotating Radar Beacon
  const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, 0.22, 8), hangarMat);
  towerShaft.position.set(0.12, 0.11, 0.11);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.045, 8), towerGlassMat);
  towerCab.position.set(0.12, 0.23, 0.11);
  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.016, 0.014),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  radarBar.position.set(0.12, 0.27, 0.11);
  group.add(towerShaft, towerCab, radarBar);

  // Twin Fuel Tanks
  const tankGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.07, 10);
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.32 });
  for (const tz of [0.05, 0.13]) {
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.position.set(0.18, 0.04, tz - 0.14);
    group.add(tank);
  }

  return group;
}

/**
 * Click-to-fly tactical Waypoint Beacon placed on the 3D Earth globe.
 */
export function createWaypointPin(): THREE.Group {
  const group = new THREE.Group();

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.32, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  group.add(ring);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  stem.position.y = 0.24;
  group.add(stem);

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
    })
  );
  diamond.position.y = 0.52;
  group.add(diamond);

  return group;
}

export type CommercialAirlinerVariant =
  | 'boeing787'
  | 'boeing747'
  | 'airbusA350'
  | 'airforce_one'
  | 'private_jet';

/**
 * Detailed Commercial Airliners (Boeing 787 / 747, Airbus A350), Air Force One VIP, and Executive Private Jet (G700).
 */
export function createCommercialAirliner(
  variant: CommercialAirlinerVariant,
  factionId: FactionId = 'usa',
  liveryOverride: LiveryPaletteOverride | null = null,
  plumeHex?: number
): FighterJetHandle {
  const group = new THREE.Group();
  const flightY = 0.24;
  const isPrivate = variant === 'private_jet';
  const isQuad = variant === 'boeing747' || variant === 'airforce_one';
  const isAirbus = variant === 'airbusA350';
  const isAf1 = variant === 'airforce_one';

  const factionAccent = FACTIONS[factionId]?.accentHex ?? 0x0284c7;
  const bodyColor = liveryOverride
    ? liveryOverride.primaryHex
    : isAf1
    ? 0xf8fafc
    : isPrivate
    ? 0xf1f5f9
    : 0xf8fafc;
  const cheatlineColor = liveryOverride
    ? liveryOverride.accentHex
    : isAf1
    ? 0x0369a1
    : isAirbus
    ? 0x2563eb
    : isPrivate
    ? 0xd97706
    : factionAccent;

  const hullMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: 0.35,
    roughness: 0.28,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: isAf1 ? 0x1e3a8a : isPrivate ? 0x334155 : 0x94a3b8,
    metalness: 0.55,
    roughness: 0.36,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: cheatlineColor,
    metalness: 0.45,
    roughness: 0.3,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.62,
    roughness: 0.32,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.8,
    roughness: 0.3,
  });
  const cockpitGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.4,
    clearcoat: 1.0,
  });

  const fuseR = isPrivate ? 0.056 : isQuad ? 0.095 : 0.084;
  const fuseLen = isPrivate ? 0.84 : isQuad ? 1.24 : 1.14;

  // Main cylindrical fuselage + tapered nose & tail cones
  const fuse = new THREE.Mesh(
    new THREE.CylinderGeometry(fuseR * 0.96, fuseR, fuseLen, 16),
    hullMat
  );
  fuse.rotation.x = Math.PI / 2;
  fuse.position.set(0, flightY + 0.02, 0.02);
  fuse.castShadow = true;
  group.add(fuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(fuseR * 0.95, fuseLen * 0.24, 14), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, flightY + 0.014, fuseLen * 0.5 + fuseLen * 0.12);
  group.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(fuseR * 0.94, fuseLen * 0.25, 14), hullMat);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.set(0, flightY + 0.022, -(fuseLen * 0.5 + fuseLen * 0.1));
  group.add(tailCone);

  // Upper deck hump on Boeing 747 / Air Force One VC-25A
  if (isQuad) {
    const hump = new THREE.Mesh(
      new THREE.CapsuleGeometry(fuseR * 0.64, 0.34, 6, 12),
      hullMat
    );
    hump.rotation.x = Math.PI / 2;
    hump.position.set(0, flightY + fuseR * 0.72, fuseLen * 0.24);
    group.add(hump);
  }

  // Painted cheatline / airline belly & cabin window strip
  const cheatline = new THREE.Mesh(
    new THREE.BoxGeometry(fuseR * 2.04, 0.024, fuseLen * 0.88),
    stripeMat
  );
  cheatline.position.set(0, flightY + 0.012, 0.02);
  group.add(cheatline);

  const belly = new THREE.Mesh(
    new THREE.BoxGeometry(fuseR * 1.45, 0.032, fuseLen * 0.78),
    bellyMat
  );
  belly.position.set(0, flightY - fuseR * 0.68, 0.02);
  group.add(belly);

  // Cockpit glazing (Airbus A350 dark raccoon mask vs wrap-around Boeing windows)
  if (isAirbus) {
    const mask = new THREE.Mesh(new THREE.BoxGeometry(fuseR * 1.35, 0.038, 0.11), darkMetalMat);
    mask.position.set(0, flightY + 0.044, fuseLen * 0.48);
    group.add(mask);
  }
  const cockpitWin = new THREE.Mesh(
    new THREE.BoxGeometry(fuseR * 1.15, 0.028, 0.08),
    cockpitGlassMat
  );
  cockpitWin.position.set(0, flightY + (isQuad ? 0.095 : 0.046), fuseLen * (isQuad ? 0.43 : 0.49));
  group.add(cockpitWin);

  // Swept widebody wings + raked wingtips (787/747) or upward sharklets (A350/G700)
  const wingSpan = isPrivate ? 0.56 : isQuad ? 0.94 : 0.86;
  const wingRootFwd = isPrivate ? 0.06 : 0.18;
  const wingRootAft = isPrivate ? -0.14 : -0.16;
  const tipZ = isPrivate ? -0.18 : -0.26;
  const tipBack = isPrivate ? -0.28 : -0.37;

  const wingShape = new THREE.Shape();
  wingShape.moveTo(fuseR * 0.7, wingRootFwd);
  wingShape.lineTo(wingSpan, tipZ);
  wingShape.lineTo(wingSpan - 0.055, tipBack);
  wingShape.lineTo(fuseR * 0.7, wingRootAft);
  wingShape.closePath();

  const wingGeoR = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  wingGeoR.rotateX(Math.PI / 2);
  wingGeoR.translate(0, flightY - 0.004, 0);
  const rightWing = new THREE.Mesh(wingGeoR, wingMat);
  rightWing.castShadow = true;
  const wingGeoL = wingGeoR.clone();
  wingGeoL.scale(-1, 1, 1);
  const leftWing = new THREE.Mesh(wingGeoL, wingMat);
  leftWing.castShadow = true;
  group.add(leftWing, rightWing);

  // Wingtip sharklets / winglets
  if (isAirbus || isPrivate) {
    const wingletGeo = new THREE.BoxGeometry(0.016, 0.085, 0.075);
    for (const side of [-1, 1]) {
      const wlet = new THREE.Mesh(wingletGeo, stripeMat);
      wlet.position.set(side * (wingSpan - 0.02), flightY + 0.036, (tipZ + tipBack) * 0.5);
      wlet.rotation.z = side * -0.28;
      group.add(wlet);
    }
  }

  // Tailplane + Vertical Tail Fin (+ T-tail on Private Jet)
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(-0.24, 0);
  vFinShape.lineTo(-0.34, isPrivate ? 0.24 : 0.30);
  vFinShape.lineTo(-0.19, isPrivate ? 0.25 : 0.31);
  vFinShape.closePath();
  const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, { depth: 0.018, bevelEnabled: false });
  vFinGeo.rotateY(-Math.PI / 2);
  const vFin = new THREE.Mesh(vFinGeo, stripeMat);
  vFin.position.set(0, flightY + 0.04, -(fuseLen * 0.38));
  group.add(vFin);

  const hStabSpan = isPrivate ? 0.25 : 0.34;
  const hStabY = isPrivate ? flightY + 0.28 : flightY + 0.04;
  const hStabZ = isPrivate ? -(fuseLen * 0.52) : -(fuseLen * 0.48);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(hStabSpan * 2, 0.014, 0.11), wingMat);
  hStab.position.set(0, hStabY, hStabZ);
  group.add(hStab);

  // High-bypass turbofan nacelles (4 under-wing on 747/AF1, 2 under-wing on 787/A350, 2 rear fuselage on G700)
  const nacRadius = isPrivate ? 0.028 : 0.046;
  const nacLen = isPrivate ? 0.18 : 0.22;
  const nacGeo = new THREE.CylinderGeometry(nacRadius, nacRadius * 0.9, nacLen, 12);
  nacGeo.rotateX(Math.PI / 2);
  const nacOffsets: Array<[number, number, number]> = isPrivate
    ? [
        [-0.088, flightY + 0.04, -0.24],
        [0.088, flightY + 0.04, -0.24],
      ]
    : isQuad
    ? [
        [-0.52, flightY - 0.045, -0.04],
        [-0.28, flightY - 0.045, 0.05],
        [0.28, flightY - 0.045, 0.05],
        [0.52, flightY - 0.045, -0.04],
      ]
    : [
        [-0.31, flightY - 0.046, 0.03],
        [0.31, flightY - 0.046, 0.03],
      ];

  for (const [nx, ny, nz] of nacOffsets) {
    const pod = new THREE.Mesh(nacGeo, hullMat);
    pod.position.set(nx, ny, nz);
    group.add(pod);
    const fanRim = new THREE.Mesh(
      new THREE.TorusGeometry(nacRadius * 0.92, 0.007, 6, 12),
      darkMetalMat
    );
    fanRim.position.set(nx, ny, nz + nacLen * 0.5);
    group.add(fanRim);
  }

  // Subtle clean turbofan exhaust plumes
  const plumeGeo = new THREE.ConeGeometry(0.022, 0.15, 8);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.075);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: plumeHex ?? 0xbae6fd,
    transparent: true,
    opacity: 0.34,
  });
  const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
  const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
  if (isPrivate) {
    leftPlume.position.set(-0.088, flightY + 0.04, -0.34);
    rightPlume.position.set(0.088, flightY + 0.04, -0.34);
  } else {
    leftPlume.position.set(-0.31, flightY - 0.046, -0.09);
    rightPlume.position.set(0.31, flightY - 0.046, -0.09);
  }
  group.add(leftPlume, rightPlume);

  // Rare VIP beacon halo on Air Force One & Gulfstream G700
  if (isAf1) {
    const vipRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.014, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    vipRing.rotation.x = Math.PI / 2;
    vipRing.position.set(0, flightY, 0);
    group.add(vipRing);
  }

  // Wingtip nav lights
  const tipX = wingSpan - 0.02;
  const tipAvgZ = (tipZ + tipBack) * 0.5;
  const navGeo = new THREE.SphereGeometry(0.018, 8, 8);
  const portNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  portNav.position.set(-tipX, flightY, tipAvgZ);
  const stbdNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  stbdNav.position.set(tipX, flightY, tipAvgZ);
  group.add(portNav, stbdNav);

  return {
    group,
    leftPlume,
    rightPlume,
    propSpinner: null,
    mainRotor: null,
    tailRotor: null,
    coaxialRotor: null,
    leftWingtipLocal: new THREE.Vector3(-tipX, flightY, tipAvgZ),
    rightWingtipLocal: new THREE.Vector3(tipX, flightY, tipAvgZ),
    pylonPods: [],
    bayDoor: null,
  };
}

/**
 * Incandescent infrared countermeasure flare deployed by commercial airliners to break SAM locks.
 */
export function createCountermeasureFlare(): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.65 })
  );
  group.add(core, halo);
  return group;
}

/**
 * Glowing mission pickup pods: Fuel Canister (emerald), Ammo Pod (amber), Bonus Star (cyan), or Rescue Beacon (orange/emerald).
 */
export function createSupplyPickupMesh(
  kind: 'fuel' | 'ammo' | 'bonus' | 'rescue'
): THREE.Group {
  const group = new THREE.Group();
  const colorHex =
    kind === 'fuel'
      ? 0x10b981
      : kind === 'ammo'
      ? 0xf59e0b
      : kind === 'bonus'
      ? 0x22d3ee
      : 0xf97316;

  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(kind === 'rescue' ? 0.36 : 0.22, kind === 'rescue' ? 0.46 : 0.30, 28),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.025;
  group.add(groundRing);

  const coreMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.9,
    metalness: 0.65,
    roughness: 0.25,
  });

  if (kind === 'rescue') {
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coreMat);
    beacon.position.y = 0.38;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.024, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.38;
    group.add(beacon, halo);
  } else {
    const mesh =
      kind === 'fuel'
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 12), coreMat)
        : kind === 'ammo'
        ? new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), coreMat)
        : new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), coreMat);
    mesh.position.y = 0.34;
    group.add(mesh);
  }

  return group;
}

/**
 * Hero Flyable Stealth Combat Drone (X-47B / GJ-11 / S-70 Okhotnik / nEUROn) with
 * cranked-kite delta flying wing, flush dorsal air intake, glowing cyan EO/IR sensor chin ball,
 * stealth exhaust trough, and twin wingtip trail anchors.
 */
export function createFlyableStealthDrone(
  factionId: FactionId,
  liveryOverride: LiveryPaletteOverride | null = null,
  plumeHex?: number
): FighterJetHandle {
  const faction = FACTIONS[factionId];
  const group = new THREE.Group();
  const flightY = 0.25;

  const bodyHex = liveryOverride
    ? liveryOverride.primaryHex
    : factionId === 'japan'
    ? 0x1e3a8a
    : 0x1e293b;
  const trimHex = liveryOverride ? liveryOverride.secondaryHex : 0x475569;
  const accentHex = liveryOverride ? liveryOverride.accentHex : faction.accentHex;

  const wingShape = new THREE.Shape();
  if (factionId === 'eu') {
    wingShape.moveTo(0, 0.42);
    wingShape.lineTo(0.84, -0.22);
    wingShape.lineTo(0.42, -0.38);
    wingShape.lineTo(0, -0.18);
    wingShape.lineTo(-0.42, -0.38);
    wingShape.lineTo(-0.84, -0.22);
    wingShape.closePath();
  } else {
    wingShape.moveTo(0, 0.44);
    wingShape.lineTo(0.32, 0.14);
    wingShape.lineTo(0.92, -0.20);
    wingShape.lineTo(0.68, -0.38);
    wingShape.lineTo(0.32, -0.22);
    wingShape.lineTo(0.12, -0.36);
    wingShape.lineTo(0, -0.24);
    wingShape.lineTo(-0.12, -0.36);
    wingShape.lineTo(-0.32, -0.22);
    wingShape.lineTo(-0.68, -0.38);
    wingShape.lineTo(-0.92, -0.20);
    wingShape.lineTo(-0.32, 0.14);
    wingShape.closePath();
  }

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);
  wingGeo.translate(0, flightY + 0.025, 0);

  const hullMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    metalness: 0.58,
    roughness: 0.38,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    metalness: 0.75,
    roughness: 0.28,
  });
  const wing = new THREE.Mesh(wingGeo, hullMat);
  wing.castShadow = true;
  group.add(wing);

  // Dorsal spine & flush stealth turbofan intake scoop (no human cockpit — autonomous UCAV)
  const dorsalSpine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.38), trimMat);
  dorsalSpine.position.set(0, flightY + 0.048, 0.04);
  group.add(dorsalSpine);

  const intakeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.026, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  intakeGlow.position.set(0, flightY + 0.056, 0.23);
  group.add(intakeGlow);

  // Cyan Electro-Optical / IR Autonomous Chin Sensor Pod
  const sensorPod = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.3,
      metalness: 0.5,
      roughness: 0.15,
    })
  );
  sensorPod.position.set(0, flightY - 0.028, 0.28);
  group.add(sensorPod);

  // Internal belly rotary bomb bay doors
  const bayDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.02, 0.34),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: accentHex,
      emissiveIntensity: 0.24,
      metalness: 0.78,
      roughness: 0.3,
    })
  );
  bayDoor.position.set(0, flightY - 0.025, -0.02);
  group.add(bayDoor);

  // Low-observable recessed exhaust trough + glowing cyan plumes
  const plumeGeo = new THREE.ConeGeometry(0.036, 0.24, 10);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.12);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: plumeHex ?? 0x22d3ee,
    transparent: true,
    opacity: 0.85,
  });
  const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
  leftPlume.position.set(-0.08, flightY + 0.036, -0.20);
  const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
  rightPlume.position.set(0.08, flightY + 0.036, -0.20);
  group.add(leftPlume, rightPlume);

  const navGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const portNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  portNav.position.set(-0.88, flightY + 0.01, -0.20);
  const stbdNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  stbdNav.position.set(0.88, flightY + 0.01, -0.20);
  group.add(portNav, stbdNav);

  return {
    group,
    leftPlume,
    rightPlume,
    propSpinner: null,
    mainRotor: null,
    tailRotor: null,
    coaxialRotor: null,
    leftWingtipLocal: new THREE.Vector3(-0.88, flightY + 0.01, -0.20),
    rightWingtipLocal: new THREE.Vector3(0.88, flightY + 0.01, -0.20),
    pylonPods: [],
    bayDoor,
  };
}

export const createFlyableStealthBomber = createFlyableStealthDrone;

/**
 * Friendly Military Aerial Refueling Tanker Escort (KC-46 Pegasus / A330 MRTT)
 * with extended refueling boom & emerald proximity link beacon.
 */
export function createTankerAircraft(factionId: FactionId): FighterJetHandle {
  const handle = createCommercialAirliner(
    factionId === 'eu' || factionId === 'china' || factionId === 'russia' ? 'airbusA350' : 'boeing787',
    factionId,
    { primaryHex: 0x64748b, secondaryHex: 0x1e293b, accentHex: 0x10b981 },
    0x34d399
  );
  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.014, 0.44, 6),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.9 })
  );
  boom.rotation.x = Math.PI / 2 + 0.28;
  boom.position.set(0, 0.16, -0.58);
  handle.group.add(boom);
  return handle;
}

export interface OilFieldHandle {
  group: THREE.Group;
  flareFlame: THREE.Mesh;
  pumpArm: THREE.Object3D | null;
}

/**
 * Hyper-realistic 3D Oil Field & Offshore Drilling Platform with truss legs,
 * drilling derrick, nodding pumpjack or helipad, crude storage tanks, and glowing gas flare.
 */
export function createOilFieldComplex(offshore: boolean): OilFieldHandle {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.36 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.35 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.38 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.42 });

  const flareGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  let flareFlame: THREE.Mesh;
  let pumpArm: THREE.Object3D | null = null;

  // Refuel/Industrial Perimeter Ring
  const refuelRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  refuelRing.rotation.x = -Math.PI / 2;
  refuelRing.position.y = 0.02;
  group.add(refuelRing);

  if (offshore) {
    // 4 steel jacket legs + main steel deck + upper module + derrick + helipad + crane + flare boom
    const legGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.16, 8);
    for (const lx of [-0.11, 0.11]) {
      for (const lz of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(legGeo, amberMat);
        leg.position.set(lx, 0.075, lz);
        group.add(leg);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.3), steelMat);
    deck.position.y = 0.155;
    group.add(deck);

    const quarters = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.14), tankMat);
    quarters.position.set(-0.08, 0.205, 0.06);
    const helipad = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 12), darkMat);
    helipad.position.set(-0.15, 0.25, 0.08);
    const heliRing = new THREE.Mesh(
      new THREE.RingGeometry(0.042, 0.055, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    heliRing.rotation.x = -Math.PI / 2;
    heliRing.position.set(-0.15, 0.259, 0.08);
    group.add(quarters, helipad, heliRing);

    const derrick = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 4), amberMat);
    derrick.rotation.y = Math.PI / 4;
    derrick.position.set(0.04, 0.30, -0.02);
    group.add(derrick);

    const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), amberMat);
    craneMast.position.set(0.11, 0.24, 0.11);
    craneMast.rotation.x = 0.55;
    craneMast.rotation.z = -0.35;
    group.add(craneMast);

    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.24, 6), steelMat);
    boom.position.set(0.17, 0.27, -0.14);
    boom.rotation.x = -0.75;
    boom.rotation.z = -0.5;
    group.add(boom);

    flareFlame = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 8), flareGlowMat);
    flareFlame.position.set(0.24, 0.37, -0.22);
    group.add(flareFlame);
  } else {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.32), darkMat);
    pad.position.y = 0.01;
    group.add(pad);

    // Twin industrial crude storage tanks with amber safety bands
    const tankGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.1, 14);
    const bandGeo = new THREE.TorusGeometry(0.07, 0.008, 6, 16);
    bandGeo.rotateX(Math.PI / 2);
    for (const tx of [-0.11, 0.02]) {
      const tank = new THREE.Mesh(tankGeo, tankMat);
      tank.position.set(tx, 0.07, -0.06);
      const band = new THREE.Mesh(bandGeo, amberMat);
      band.position.set(tx, 0.09, -0.06);
      group.add(tank, band);
    }

    // Nodding Pumpjack ("Horsehead")
    const samsonPost = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), amberMat);
    samsonPost.position.set(0.11, 0.09, 0.06);
    group.add(samsonPost);
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0.11, 0.155, 0.06);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.16), steelMat);
    const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.032), darkMat);
    horseHead.position.set(0, -0.015, 0.075);
    beamPivot.add(beam, horseHead);
    group.add(beamPivot);
    pumpArm = beamPivot;

    // Flare stack
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.28, 8), steelMat);
    stack.position.set(-0.14, 0.15, 0.09);
    group.add(stack);
    flareFlame = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.11, 8), flareGlowMat);
    flareFlame.position.set(-0.14, 0.34, 0.09);
    group.add(flareFlame);
  }

  return { group, flareFlame, pumpArm };
}

export interface NavalBaseHandle {
  group: THREE.Group;
  radarDome: THREE.Mesh;
}

/**
 * Hyper-realistic Coastal Naval Base Harbor:
 * Concrete quay & twin piers, gantry cranes, moored patrol warship, fuel depot,
 * coastal surveillance radome, and beacon ring.
 */
export function createNavalBaseComplex(alliance: 'friendly' | 'hostile'): NavalBaseHandle {
  const group = new THREE.Group();
  const isHostile = alliance === 'hostile';
  const accentHex = isHostile ? 0xf43f5e : 0x38bdf8;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.15 });
  const craneMat = new THREE.MeshStandardMaterial({ color: isHostile ? 0xe11d48 : 0xf59e0b, roughness: 0.4, metalness: 0.65 });
  const shipHullMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.68, roughness: 0.38 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.75,
  });

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.41, 32),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.022;
  group.add(ring);

  // Main harbor quay + two long piers
  const quay = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.14), concreteMat);
  quay.position.set(0, 0.016, -0.14);
  group.add(quay);

  for (const px of [-0.12, 0.12]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 0.34), concreteMat);
    pier.position.set(px, 0.014, 0.06);
    group.add(pier);

    // Gantry Crane on pier
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.14, 0.026), craneMat);
    post.position.set(px, 0.095, 0.02);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), craneMat);
    jib.position.set(px, 0.165, 0.06);
    group.add(post, jib);
  }

  // Moored Frigate / Destroyer docked between piers
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.28), shipHullMat);
  hull.position.set(0, 0.024, 0.08);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.09), shipHullMat);
  bridge.position.set(0, 0.068, 0.06);
  group.add(hull, bridge);

  // Coastal Radar Station & Fuel Tanks on Quay
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.12, 8), concreteMat);
  radarMast.position.set(-0.14, 0.08, -0.15);
  const radarDome = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), accentMat);
  radarDome.position.set(-0.14, 0.16, -0.15);
  group.add(radarMast, radarDome);

  const depot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10), shipHullMat);
  depot.position.set(0.14, 0.055, -0.15);
  group.add(depot);

  return { group, radarDome };
}

/**
 * Iconic Multi-Part 3D Capital Towers & Architectural Landmarks.
 */
export function createCapitalLandmark(style: CapitalLandmarkStyle): THREE.Group {
  const group = new THREE.Group();

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.14,
    clearcoat: 1.0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.2, roughness: 0.55 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x78716c, metalness: 0.78, roughness: 0.36 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.55,
    metalness: 0.88,
    roughness: 0.22,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  if (style === 'eiffel') {
    const baseLegs = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 4), ironMat);
    baseLegs.rotation.y = Math.PI / 4;
    baseLegs.position.y = 0.13;
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.14), ironMat);
    deck1.position.y = 0.16;
    const midShaft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), ironMat);
    midShaft.rotation.y = Math.PI / 4;
    midShaft.position.y = 0.32;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, 0.22, 8), ironMat);
    spire.position.y = 0.52;
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), beaconMat);
    light.position.y = 0.64;
    group.add(baseLegs, deck1, midShaft, spire, light);
  } else if (style === 'bigben') {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), stoneMat);
    shaft.position.set(-0.07, 0.19, 0);
    const clockBand = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.068, 0.092), goldMat);
    clockBand.position.set(-0.07, 0.35, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.14, 4), ironMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-0.07, 0.45, 0);
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.58, 4), glassMat);
    shard.rotation.y = Math.PI / 4;
    shard.position.set(0.09, 0.29, 0.02);
    group.add(shaft, clockBand, roof, shard);
  } else if (style === 'burj') {
    const tiers: Array<[number, number, number]> = [
      [0.14, 0.16, 0.08],
      [0.10, 0.24, 0.22],
      [0.068, 0.28, 0.40],
      [0.036, 0.26, 0.58],
    ];
    for (const [r, h, y] of tiers) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h, 6), glassMat);
      seg.position.y = y;
      group.add(seg);
    }
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.018, 0.22, 6), stoneMat);
    needle.position.y = 0.78;
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), beaconMat);
    strobe.position.y = 0.89;
    group.add(needle, strobe);
  } else if (style === 'kremlin') {
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65, metalness: 0.2 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45, metalness: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), brickMat);
    base.position.set(-0.07, 0.13, 0);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), greenMat);
    tent.rotation.y = Math.PI / 4;
    tent.position.set(-0.07, 0.35, 0);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.024, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    star.position.set(-0.07, 0.45, 0);
    const cathedral = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.12), stoneMat);
    cathedral.position.set(0.09, 0.09, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), goldMat);
    dome.position.set(0.09, 0.21, 0);
    group.add(base, tent, star, cathedral, dome);
  } else if (style === 'tokyo_tower') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.65, roughness: 0.35 });
    const legTower = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.46, 6), redMat);
    legTower.position.y = 0.23;
    const obsDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12), glassMat);
    obsDeck.position.y = 0.28;
    const upperDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.032, 12), stoneMat);
    upperDeck.position.y = 0.42;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.22, 8), stoneMat);
    mast.position.y = 0.56;
    group.add(legTower, obsDeck, upperDeck, mast);
  } else if (style === 'pyramids') {
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78, metalness: 0.12 });
    const p1 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 4), sandMat);
    p1.rotation.y = Math.PI / 4;
    p1.position.set(-0.06, 0.12, -0.02);
    const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.19, 4), sandMat);
    p2.rotation.y = Math.PI / 4;
    p2.position.set(0.11, 0.095, 0.07);
    const p3 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 4), sandMat);
    p3.rotation.y = Math.PI / 4;
    p3.position.set(-0.14, 0.06, 0.12);
    group.add(p1, p2, p3);
  } else if (style === 'opera') {
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.24), stoneMat);
    podium.position.y = 0.015;
    group.add(podium);
    for (const [sx, sz, sc] of [[-0.08, 0, 1.0], [0.01, -0.02, 1.2], [0.1, 0.02, 0.9]] as const) {
      const shell = new THREE.Mesh(new THREE.ConeGeometry(0.08 * sc, 0.18 * sc, 8, 1, false, 0, Math.PI), stoneMat);
      shell.rotation.z = -0.35;
      shell.position.set(sx, 0.08 * sc, sz);
      group.add(shell);
    }
  } else if (style === 'washington') {
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.044, 0.42, 4), stoneMat);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.position.set(-0.08, 0.21, 0);
    const capBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.1), stoneMat);
    capBase.position.set(0.09, 0.04, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), stoneMat);
    dome.position.set(0.09, 0.1, 0);
    group.add(obelisk, capBase, dome);
  } else if (style === 'beijing_zun' || style === 'nyc_spire' || style === 'tower_cluster') {
    const mainH = style === 'nyc_spire' ? 0.56 : 0.48;
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.095, mainH, 0.095), glassMat);
    t1.position.set(0, mainH * 0.5, 0);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, mainH * 0.65, 0.075), stoneMat);
    t2.position.set(-0.11, mainH * 0.325, 0.06);
    const t3 = new THREE.Mesh(new THREE.BoxGeometry(0.07, mainH * 0.52, 0.07), glassMat);
    t3.position.set(0.11, mainH * 0.26, -0.05);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.015, 0.18, 8), stoneMat);
    spire.position.set(0, mainH + 0.09, 0);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), beaconMat);
    beacon.position.set(0, mainH + 0.18, 0);
    group.add(t1, t2, t3, spire, beacon);
  }

  return group;
}



