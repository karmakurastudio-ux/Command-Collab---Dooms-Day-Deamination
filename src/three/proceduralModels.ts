import * as THREE from 'three';
import { FACTIONS, getAircraftOrdnanceMode, type FactionId } from '../geo/factions';
import type { AircraftTier, EraId } from '../geo/eras';

export interface FighterJetHandle {
  group: THREE.Group;
  leftPlume: THREE.Mesh;
  rightPlume: THREE.Mesh;
  propSpinner: THREE.Group | null;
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
  const singleCenterTail =
    factionId === 'eu' || (factionId === 'japan' && tier === 1);

  // 1. Faction-specific fuselage profile
  const fuseShape = new THREE.Shape();
  const noseLen =
    factionId === 'china'
      ? 0.66
      : factionId === 'dprk' && isUpgraded
      ? 0.64
      : isUpgraded
      ? 0.6
      : 0.56;
  const shoulderW = isTwinBoom ? 0.175 : isUpgraded ? 0.16 : 0.145;
  const tailW = isTwinBoom ? 0.145 : 0.095;

  fuseShape.moveTo(0, noseLen);
  fuseShape.lineTo(0.082, 0.29);
  fuseShape.lineTo(shoulderW, 0.06);
  fuseShape.lineTo(shoulderW - 0.015, -0.35);
  fuseShape.lineTo(tailW, -0.45);
  fuseShape.lineTo(-tailW, -0.45);
  fuseShape.lineTo(-(shoulderW - 0.015), -0.35);
  fuseShape.lineTo(-shoulderW, 0.06);
  fuseShape.lineTo(-0.082, 0.29);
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

  // 2. Main Wing Planform (swept delta vs trapezoidal stealth vs swept LERX)
  const wingSpan = tier === 3 ? 0.72 : tier === 2 ? 0.62 : 0.55;
  const tipZ = isDeltaPlane ? -0.32 : factionId === 'dprk' ? -0.24 : -0.15;
  const tipChordBack = isDeltaPlane ? -0.42 : -0.28;

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.08, isDeltaPlane ? 0.06 : 0.16);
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

  // Leading-edge team accent strake
  const edgeGeo = new THREE.BoxGeometry(wingSpan * 0.65, 0.012, 0.028);
  const rightEdge = new THREE.Mesh(edgeGeo, accentMat);
  rightEdge.position.set(wingSpan * 0.52, flightY + 0.015, (tipZ + 0.08) * 0.5);
  rightEdge.rotation.y = isDeltaPlane ? -0.58 : -0.42;
  const leftEdge = new THREE.Mesh(edgeGeo, accentMat);
  leftEdge.position.set(-wingSpan * 0.52, flightY + 0.015, (tipZ + 0.08) * 0.5);
  leftEdge.rotation.y = isDeltaPlane ? 0.58 : 0.42;
  group.add(leftEdge, rightEdge);

  // Optional Forward Canards (EU Typhoon/Rafale & China J-20)
  if (hasCanards) {
    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.08, 0.28);
    canardShape.lineTo(0.26, 0.17);
    canardShape.lineTo(0.23, 0.1);
    canardShape.lineTo(0.08, 0.15);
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
    stabShape.lineTo(tier === 3 ? 0.36 : 0.32, -0.42);
    stabShape.lineTo(tier === 3 ? 0.31 : 0.28, -0.51);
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
  vTailShape.lineTo(-0.21, 0);
  vTailShape.lineTo(-0.27, singleCenterTail ? 0.25 : 0.22);
  vTailShape.lineTo(-0.14, singleCenterTail ? 0.26 : 0.22);
  vTailShape.closePath();

  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, { depth: 0.016, bevelEnabled: false });
  vTailGeo.rotateY(-Math.PI / 2);

  if (singleCenterTail) {
    const centerTail = new THREE.Mesh(vTailGeo, accentMat);
    centerTail.position.set(0, flightY + 0.03, -0.24);
    group.add(centerTail);
  } else {
    const cantAngle = factionId === 'dprk' ? 0.14 : 0.48;
    const tailX = isTwinBoom ? 0.12 : 0.092;
    const leftVTail = new THREE.Mesh(vTailGeo, factionId === 'dprk' ? accentMat : stealthMat);
    leftVTail.position.set(-tailX, flightY + 0.03, -0.22);
    leftVTail.rotation.z = cantAngle;

    const rightVTail = new THREE.Mesh(vTailGeo, factionId === 'dprk' ? accentMat : stealthMat);
    rightVTail.position.set(tailX, flightY + 0.03, -0.22);
    rightVTail.rotation.z = -cantAngle;
    group.add(leftVTail, rightVTail);
  }

  // 6. Gold-tinted stealth canopy + Tier 2 EOTS chin targeting pod
  const canopyGeo = new THREE.SphereGeometry(0.072, 16, 12);
  canopyGeo.scale(0.82, 0.72, 2.35);
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: isUpgraded ? 0xfbbf24 : 0xf59e0b,
    emissive: tier === 3 ? 0xf59e0b : 0x78350f,
    emissiveIntensity: tier === 3 ? 0.8 : 0.4,
    metalness: 0.45,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, flightY + 0.082, 0.17);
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
    eots.position.set(0, flightY - 0.032, 0.35);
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
      new THREE.TorusGeometry(0.62, 0.018, 8, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.56,
      })
    );
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.set(0, flightY, -0.04);
    group.add(auraRing);
  }

  // 7 & 8. Twin Engine Nozzles + Dual Afterburner Plumes on every jet
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.48,
  });
  const plumeGeo = new THREE.ConeGeometry(0.034, 0.26, 10);
  plumeGeo.rotateX(-Math.PI / 2);
  plumeGeo.translate(0, 0, -0.13);
  const plumeMat = new THREE.MeshBasicMaterial({
    color: plumeHex ?? (isUpgraded ? 0xfbbf24 : 0x38bdf8),
    transparent: true,
    opacity: 0.92,
  });

  const nozzleSep = isTwinBoom ? 0.088 : 0.052;
  const nozzleGeo = new THREE.CylinderGeometry(0.04, 0.034, 0.09, 10);
  nozzleGeo.rotateX(Math.PI / 2);
  const leftNozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
  leftNozzle.position.set(-nozzleSep, flightY, -0.45);
  const rightNozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
  rightNozzle.position.set(nozzleSep, flightY, -0.45);
  group.add(leftNozzle, rightNozzle);

  const leftPlume = new THREE.Mesh(plumeGeo, plumeMat);
  leftPlume.position.set(-nozzleSep, flightY, -0.485);
  const rightPlume = new THREE.Mesh(plumeGeo, plumeMat);
  rightPlume.position.set(nozzleSep, flightY, -0.485);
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
    leftWingtipLocal: new THREE.Vector3(-wingTipX, flightY + 0.01, wingTipZ),
    rightWingtipLocal: new THREE.Vector3(wingTipX, flightY + 0.01, wingTipZ),
    pylonPods,
    bayDoor,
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
 * Composite 6-part Surface-to-Air Missile (SAM) battery for unfriendly cities (S-400 / Patriot / HQ-9).
 */
export function createSamSite(dangerRadiusWorld: number): SamSiteHandle {
  const group = new THREE.Group();

  const padGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.06, 8);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.4,
    roughness: 0.75,
  });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.03;
  group.add(pad);

  const ringGeo = new THREE.RingGeometry(dangerRadiusWorld - 0.03, dangerRadiusWorld, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dangerRing = new THREE.Mesh(ringGeo, ringMat);
  dangerRing.position.y = 0.025;
  group.add(dangerRing);

  const turret = new THREE.Group();
  turret.position.y = 0.08;
  group.add(turret);

  const turretBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.65, roughness: 0.42 })
  );
  turret.add(turretBase);

  const tubeGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.26, 8);
  tubeGeo.rotateX(Math.PI / 4);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    metalness: 0.72,
    roughness: 0.38,
  });
  const offsets = [
    [-0.045, 0.08],
    [0.045, 0.08],
    [-0.045, 0.14],
    [0.045, 0.14],
  ];
  for (const [ox, oy] of offsets) {
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.set(ox, oy, 0.02);
    turret.add(tube);
  }

  const radarGeo = new THREE.BoxGeometry(0.14, 0.09, 0.025);
  const radarMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    metalness: 0.8,
    roughness: 0.25,
  });
  const radarDish = new THREE.Mesh(radarGeo, radarMat);
  radarDish.position.set(0, 0.22, -0.06);
  turret.add(radarDish);

  return { group, turret, radarDish, dangerRing };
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

/**
 * Fresnel atmospheric scattering rim shell around the Earth sphere.
 */
export function createAtmosphereMesh(radius: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius * 1.055, 64, 48);
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(0.66 - dot(vNormal, vViewDir), 3.2);
        vec3 col = mix(vec3(0.08, 0.45, 0.88), vec3(0.22, 0.78, 0.96), fresnel);
        gl_FragColor = vec4(col, clamp(fresnel * 0.72, 0.0, 0.75));
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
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
 * Multi-part ocean surface warship / carrier / dreadnought / submarine patrol model.
 */
export function createNavalUnit(
  kind: 'carrier' | 'submarine' | 'dreadnought'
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
    color: kind === 'submarine' ? 0x1e293b : kind === 'dreadnought' ? 0x475569 : 0x334155,
    metalness: 0.72,
    roughness: 0.38,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: kind === 'carrier' ? 0x0f172a : 0x64748b,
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
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.46, 6, 12), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.045;
    group.add(hull);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.14), deckMat);
    tower.position.set(0, 0.1, 0.04);
    group.add(tower);

    radarOrPeriscope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), accentMat);
    radarOrPeriscope.position.set(0, 0.18, 0.06);
    group.add(radarOrPeriscope);
  } else if (kind === 'dreadnought') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.62), hullMat);
    hull.position.y = 0.045;
    group.add(hull);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.16), deckMat);
    bridge.position.set(0, 0.14, 0.02);
    group.add(bridge);

    const turretF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.1), deckMat);
    turretF.position.set(0, 0.1, 0.2);
    const turretA = turretF.clone();
    turretA.position.z = -0.2;
    group.add(turretF, turretA);

    radarOrPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.03), accentMat);
    radarOrPeriscope.position.set(0, 0.24, 0.02);
    group.add(radarOrPeriscope);
  } else {
    // Aircraft Carrier Strike Group Lead
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.68), hullMat);
    hull.position.y = 0.04;
    group.add(hull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.72), deckMat);
    deck.position.y = 0.09;
    group.add(deck);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.026, 0.64), accentMat);
    stripe.position.set(-0.04, 0.092, 0);
    group.add(stripe);

    const island = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.14), hullMat);
    island.position.set(0.09, 0.16, -0.05);
    group.add(island);

    radarOrPeriscope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.03), accentMat);
    radarOrPeriscope.position.set(0.09, 0.25, -0.05);
    group.add(radarOrPeriscope);
  }

  return { group, radarOrPeriscope, wakeRing };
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
 * Glowing cyan/emerald Allied Airbase Repair & Refuel pad marker.
 */
export function createBaseRepairRing(): THREE.Group {
  const group = new THREE.Group();

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.025;
  group.add(padRing);

  const pylon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.1,
    })
  );
  pylon.position.y = 0.16;
  group.add(pylon);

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

