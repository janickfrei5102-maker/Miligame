// Human NPCs living in the apartment: the mother ("Mutter") and her 3-year-old
// daughter ("Tochter"). Built only from primitive geometries in the same soft,
// rounded style as Mili.
//
// Units: meters. Y is up, characters face +Z. Origin on the floor between the feet.
//
// Usage:
//   import { createMutter, createTochter } from './npcs.js';
//   const mom = createMutter();   // ~1.55 m tall
//   const kid = createTochter();  // ~0.92 m tall
//   mom.getObjectByName('head').rotation.y = 0.4;
//   mom.getObjectByName('armLeft').rotation.x = -0.8;
//
// Named child groups (pivots at the joints) in both characters:
//   head (neck), armLeft / armRight (shoulders) > forearmLeft / forearmRight (elbows)
//   > handLeft / handRight (markers at the palms), legLeft / legRight (hips)
//   > shinLeft / shinRight (knees) > footLeft / footRight (ankles).
//   Face parts: browLeft/Right, lidLeft/Right, mouthSmile, mouthOpen (see buildFace).
//   "Left" means the character's own left, which is +X when facing +Z.
//   Rotation.x < 0 swings a limb forward; a knee bends with shin.rotation.x > 0,
//   an elbow with forearm.rotation.x < 0. Animation lives in npc-anim.js.
//   root.userData.npcDims holds the leg lengths etc. used by npc-anim.js.

import * as THREE from 'three';

const C = {
  skin: 0xf0cdb0,
  blush: 0xf2a29a,
  eye: 0x3b2316,
  brow: 0x4a3226,
  lips: 0xc9776f,
  mouthDark: 0x7a3a3a,
  tongue: 0xf08f8f,
  hairMom: 0x3a2a22,
  hairHighlight: 0x8f6646,
  hairKid: 0x3d2b22,
  cardigan: 0xf3d3cf,
  top: 0x1d1c1f,
  trousers: 0x2c2c34,
  shoesMom: 0x2a2421,
  kidTop: 0xf2cfc6,
  tutu: 0xf6d6d0,
  tights: 0xf0c3bf,
  kidShoes: 0xe59aa8,
};

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
}

function mesh(geometry, material, name) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

function group(name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
}

// Point + normal on an ellipsoid (radii r) centered at c.
// yaw: around Y (0 = +Z forward, + toward +X); pitch: elevation.
function surface(c, r, yaw, pitch, lift = 0) {
  const d = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
  const p = new THREE.Vector3(d.x * r.x, d.y * r.y, d.z * r.z);
  const n = new THREE.Vector3(p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z)).normalize();
  p.addScaledVector(n, lift).add(c);
  return { p, n };
}

function orient(obj, normal, twist = 0) {
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  if (twist) obj.rotateZ(twist);
}

// Smooth lathe from a list of [radius, y] control points.
function smoothLathe(profile, segments = 48, opts = {}) {
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const pts = curve.getPoints(opts.samples ?? 40);
  if (opts.closeBottom) pts[0].x = 0;
  if (opts.closeTop) pts[pts.length - 1].x = 0;
  const g = new THREE.LatheGeometry(pts, segments, opts.phiStart ?? 0, opts.phiLength ?? Math.PI * 2);
  return { geometry: g, points: pts };
}

// ---------------------------------------------------------------------------
// Face
// ---------------------------------------------------------------------------
// Animatable face parts (looked up by name in npc-anim.js):
//   eyeLeft/Right (oriented on the head surface) > eyeBall*, eyeGlint*, lid* (group,
//   slides down; lidSkin* is a lower half dome scaled in y by the closure), lash*
//   browLeft/Right: pivot group on the surface; rotation.z tilts, position.y raises.
//   mouth (anchor on the surface) > mouthSmile (arc; scale.y > 0 smile, < 0 frown),
//   mouthOpen (dark hole + tongue; scale.y = how open), tearLeft/Right (in eye groups).
function buildFace(head, c, r, o) {
  const eyeMat = mat(C.eye, { roughness: 0.18 });
  const glint = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0,
  });
  const browMat = mat(C.brow);
  const blushMat = mat(C.blush, { transparent: true, opacity: 0.45, depthWrite: false });
  const skin = mat(C.skin);
  const lidGeo = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); // lower half dome
  const tearMat = new THREE.MeshStandardMaterial({
    color: 0x9fd6ff, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.85,
    emissive: 0x3a7fb5, emissiveIntensity: 0.25,
  });

  for (const s of [-1, 1]) {
    const side = s > 0 ? 'Left' : 'Right';
    // Eye: glossy dark oval
    const { p, n } = surface(c, r, s * o.eyeYaw, o.eyePitch, -0.002);
    const eye = group('eye' + side);
    eye.position.copy(p);
    orient(eye, n, s * o.eyeTilt);
    head.add(eye);
    const ball = mesh(new THREE.SphereGeometry(o.eyeSize, 20, 14), eyeMat, 'eyeBall' + side);
    ball.scale.set(o.eyeScale[0], o.eyeScale[1], 0.42);
    eye.add(ball);
    const g1 = mesh(new THREE.SphereGeometry(o.eyeSize * 0.3, 10, 8), glint, 'eyeGlint' + side);
    g1.position.set(s * o.eyeSize * 0.35, o.eyeSize * 0.4, o.eyeSize * 0.38);
    eye.add(g1);
    const g2 = mesh(new THREE.SphereGeometry(o.eyeSize * 0.14, 8, 6), glint, 'eyeGlint2' + side);
    g2.position.set(-s * o.eyeSize * 0.3, -o.eyeSize * 0.35, o.eyeSize * 0.38);
    eye.add(g2);

    // Eyelid: group at the top of the eye; the skin dome hangs down from it.
    const topY = o.eyeSize * o.eyeScale[1] * 1.04;
    const lid = group('lid' + side, 0, topY, 0);
    lid.userData.topY = topY;
    lid.userData.height = topY * 2.05;
    eye.add(lid);
    const lidSkin = mesh(lidGeo, skin, 'lidSkin' + side);
    lidSkin.scale.set(o.eyeSize * o.eyeScale[0] * 1.22, 0.0001, o.eyeSize * 0.74);
    lidSkin.visible = false;
    lid.add(lidSkin);
    // Lash line: rides on the lower edge of the lid (the mother always shows it)
    const lash = mesh(new THREE.CapsuleGeometry(o.eyeSize * 0.16, o.eyeSize * o.eyeScale[0] * 1.7, 3, 6), eyeMat, 'lash' + side);
    lash.rotation.z = Math.PI / 2 - s * 0.12;
    lash.userData.restY = o.eyeSize * o.eyeScale[1] * 0.78 - topY;
    lash.userData.always = !!o.lashLine;
    lash.position.set(s * o.eyeSize * 0.15, lash.userData.restY, o.eyeSize * 0.05);
    lash.visible = !!o.lashLine;
    lid.add(lash);

    // Tear drop (hidden unless crying)
    const tear = mesh(new THREE.SphereGeometry(o.eyeSize * 0.32, 10, 8), tearMat, 'tear' + side);
    tear.scale.set(0.8, 1.25, 0.8);
    tear.position.set(s * o.eyeSize * 0.3, -o.eyeSize * o.eyeScale[1], o.eyeSize * 0.45);
    tear.userData.restY = tear.position.y;
    tear.visible = false;
    tear.castShadow = false;
    eye.add(tear);

    // Eyebrow: thin dark capsule on a pivot that can tilt and lift
    const b = surface(c, r, s * o.eyeYaw * 1.02, o.eyePitch + o.browOffset, 0.001);
    const browAnchor = group('browAnchor' + side);
    browAnchor.position.copy(b.p);
    orient(browAnchor, b.n);
    head.add(browAnchor);
    const browPivot = group('brow' + side);
    browAnchor.add(browPivot);
    const brow = mesh(new THREE.CapsuleGeometry(o.browWidth * 0.12, o.browWidth, 3, 8), browMat, 'browMesh' + side);
    brow.rotation.z = Math.PI / 2 - s * 0.1;
    brow.scale.set(1, 1, 0.5);
    browPivot.add(brow);

    // Blush
    const k = surface(c, r, s * o.eyeYaw * 1.35, o.eyePitch - 0.32, 0.0);
    const blush = mesh(new THREE.SphereGeometry(o.eyeSize * 1.2, 14, 10), blushMat, 'blush');
    blush.scale.set(1.3, 0.75, 0.25);
    blush.position.copy(k.p);
    orient(blush, k.n);
    head.add(blush);
  }

  // Nose: small soft bump
  const nz = surface(c, r, 0, o.nosePitch, -0.004);
  const nose = mesh(new THREE.SphereGeometry(o.noseSize, 14, 10), skin, 'nose');
  nose.scale.set(1.15, 0.85, 0.9);
  nose.position.copy(nz.p);
  head.add(nose);

  // Mouth: anchor on the surface with a smile/frown arc and an open mouth.
  const m = surface(c, r, 0, o.mouthPitch, o.mouthLift ?? 0);
  const mouth = group('mouth');
  mouth.position.copy(m.p);
  orient(mouth, m.n);
  mouth.userData.size = o.mouthSize;
  head.add(mouth);

  const smile = group('mouthSmile');
  mouth.add(smile);
  const arc = mesh(
    new THREE.TorusGeometry(o.mouthSize, o.mouthSize * 0.13, 6, 16, Math.PI * 0.8),
    mat(C.lips, { roughness: 0.6 }),
    'mouthArc',
  );
  arc.rotation.z = Math.PI + Math.PI * 0.1; // arc opening upward -> smile
  arc.position.y = o.mouthSize * 0.65; // center the arc on the anchor so flipping keeps it in place
  smile.add(arc);
  smile.visible = !o.openMouth;

  const open = group('mouthOpen');
  mouth.add(open);
  const hole = mesh(new THREE.SphereGeometry(o.mouthSize, 18, 12), mat(C.mouthDark, { roughness: 0.6 }), 'mouthHole');
  hole.scale.set(1.25, 0.95, 0.35);
  open.add(hole);
  const tongue = mesh(new THREE.SphereGeometry(o.mouthSize * 0.7, 14, 8), mat(C.tongue, { roughness: 0.6 }), 'tongue');
  tongue.scale.set(1.25, 0.6, 0.35);
  tongue.position.set(0, -o.mouthSize * 0.4, o.mouthSize * 0.08);
  open.add(tongue);
  open.visible = !!o.openMouth;
}

// ---------------------------------------------------------------------------
// Limbs
// ---------------------------------------------------------------------------
// Arm hanging down from a shoulder pivot ('armLeft'), with an elbow pivot
// ('forearmLeft') that holds forearm, cuff and hand. 'handLeft' marks the palm.
function buildArm(name, side, pos, o) {
  const sideName = side > 0 ? 'Left' : 'Right';
  const arm = group(name, pos.x, pos.y, pos.z);
  arm.rotation.z = side * o.spread;
  arm.rotation.x = o.swing ?? 0;
  const upper = mesh(new THREE.CapsuleGeometry(o.upperR, o.upperLen, 6, 14), o.sleeve, 'upperArm');
  upper.position.y = -o.upperLen / 2;
  arm.add(upper);
  const elbowY = -o.upperLen - o.upperR * 0.3;
  const forearm = group('forearm' + sideName, 0, elbowY, 0);
  arm.add(forearm);
  const fore = mesh(new THREE.CapsuleGeometry(o.foreR, o.foreLen, 6, 14), o.sleeve, 'forearm');
  fore.position.set(0, -o.foreLen / 2, 0.012);
  fore.rotation.x = -0.12;
  fore.rotation.z = -side * 0.05;
  forearm.add(fore);
  // Elbow cap so the bend stays round
  const elbow = mesh(new THREE.SphereGeometry(Math.max(o.upperR, o.foreR) * 0.98, 12, 8), o.sleeve, 'elbow');
  forearm.add(elbow);
  const wristY = -o.foreLen - o.foreR * 0.4;
  if (o.cuff) {
    const cuff = mesh(new THREE.CylinderGeometry(o.foreR * 1.12, o.foreR * 1.12, o.foreR * 0.9, 14), o.cuff, 'cuff');
    cuff.position.set(-side * 0.004, wristY + o.foreR * 0.6, 0.03);
    cuff.rotation.x = -0.12;
    forearm.add(cuff);
  }
  const hand = mesh(new THREE.SphereGeometry(o.handR, 14, 10), o.skin, 'hand');
  hand.scale.set(0.8, 1.15, 0.65);
  hand.position.set(-side * 0.004, wristY - o.handR * 0.6, 0.03);
  forearm.add(hand);
  const thumb = mesh(new THREE.SphereGeometry(o.handR * 0.38, 8, 6), o.skin, 'thumb');
  thumb.position.set(-side * o.handR * 0.2, wristY - o.handR * 0.25, 0.03 + o.handR * 0.5);
  forearm.add(thumb);
  const marker = new THREE.Object3D();
  marker.name = 'hand' + sideName;
  marker.position.copy(hand.position);
  forearm.add(marker);
  return arm;
}

// Leg from a hip pivot ('legLeft') with a knee pivot ('shinLeft') and an ankle
// pivot ('footLeft') holding the shoe. Rest pose: straight down, sole on the floor.
function buildLeg(name, side, pos, o) {
  const sideName = side > 0 ? 'Left' : 'Right';
  const leg = group(name, pos.x, pos.y, pos.z);
  const thigh = mesh(new THREE.CapsuleGeometry(o.thighR, o.thighLen, 6, 14), o.legMat, 'thigh');
  thigh.position.y = -o.thighLen / 2 - o.thighR * 0.3;
  leg.add(thigh);
  const kneeY = -o.thighLen - o.thighR * 0.3;
  const shinG = group('shin' + sideName, 0, kneeY, 0);
  leg.add(shinG);
  const shin = mesh(new THREE.CapsuleGeometry(o.shinR, o.shinLen, 6, 14), o.shinMat ?? o.legMat, 'shin');
  shin.position.y = -o.shinLen / 2;
  shinG.add(shin);
  // Ankle pivot; floor is at -pos.y in leg space
  const floorY = -pos.y - kneeY;
  const ankleY = floorY + o.shoeR * 1.05;
  const foot = group('foot' + sideName, 0, ankleY, 0);
  shinG.add(foot);
  // Shoe: rounded oval resting on the floor
  const shoe = mesh(new THREE.SphereGeometry(o.shoeR, 16, 12), o.shoeMat, 'shoe');
  shoe.scale.set(0.85, 0.6, 1.55);
  shoe.position.set(side * 0.004, o.shoeR * 0.6 - o.shoeR * 1.05, o.shoeR * 0.45);
  foot.add(shoe);
  if (o.sole) {
    const sole = mesh(new THREE.CylinderGeometry(o.shoeR * 0.86, o.shoeR * 0.86, o.shoeR * 0.22, 16), o.sole, 'sole');
    sole.scale.set(0.85, 1, 1.55);
    sole.position.set(side * 0.004, o.shoeR * 0.11 - o.shoeR * 1.05, o.shoeR * 0.45);
    foot.add(sole);
  }
  return leg;
}

// ---------------------------------------------------------------------------
// Mother
// ---------------------------------------------------------------------------
export function createMutter() {
  const root = group('mutter');
  const skin = mat(C.skin);
  const cardMat = mat(C.cardigan, { roughness: 0.85, side: THREE.DoubleSide });
  const cardSleeve = mat(C.cardigan, { roughness: 0.85 });
  const topMat = mat(C.top, { roughness: 0.8 });
  const trouserMat = mat(C.trousers, { roughness: 0.8 });
  const shoeMat = mat(C.shoesMom, { roughness: 0.55 });

  // --- Torso: black top
  const torsoProfile = [
    [0.0, 0.76], [0.125, 0.78], [0.13, 0.86], [0.112, 0.97], [0.112, 1.04],
    [0.13, 1.12], [0.14, 1.18], [0.11, 1.225], [0.05, 1.25], [0.0, 1.255],
  ];
  const torso = mesh(smoothLathe(torsoProfile, 40).geometry, topMat, 'torso');
  torso.scale.set(1, 1, 0.68);
  root.add(torso);

  // --- Long open cardigan (lathe with a gap at the front)
  const cardProfile = [
    [0.158, 0.6], [0.152, 0.72], [0.145, 0.86], [0.13, 0.97], [0.13, 1.04],
    [0.146, 1.12], [0.155, 1.18], [0.125, 1.228], [0.07, 1.255],
  ];
  const card = mesh(
    smoothLathe(cardProfile, 48, { phiStart: 0.42, phiLength: Math.PI * 2 - 0.84 }).geometry,
    cardMat, 'cardigan',
  );
  card.scale.set(1, 1, 0.74);
  root.add(card);
  // Front edges (button bands) of the open cardigan
  for (const s of [-1, 1]) {
    const pts = cardProfile.slice(0, 8).map(([r, y]) =>
      new THREE.Vector3(Math.sin(s * 0.42) * r, y, Math.cos(0.42) * r * 0.74));
    const band = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.011, 8), cardSleeve, 'cardiganBand');
    band.scale.set(1, 1, 1);
    root.add(band);
  }
  // Collar around the neck
  const collar = mesh(new THREE.TorusGeometry(0.075, 0.018, 10, 32), cardSleeve, 'collar');
  collar.rotation.x = Math.PI / 2 - 0.12;
  collar.scale.set(1.1, 0.8, 1);
  collar.position.set(0, 1.235, -0.008);
  root.add(collar);
  // Pockets
  for (const s of [-1, 1]) {
    const pocket = mesh(new THREE.BoxGeometry(0.07, 0.07, 0.01), cardSleeve, 'pocket');
    const a = s * 0.75;
    pocket.position.set(Math.sin(a) * 0.152, 0.74, Math.cos(a) * 0.152 * 0.74 + 0.004);
    pocket.rotation.y = a * 0.8;
    root.add(pocket);
  }

  // --- Pelvis (trousers)
  const pelvis = mesh(new THREE.SphereGeometry(0.128, 28, 18), trouserMat, 'pelvis');
  pelvis.scale.set(1.0, 0.55, 0.7);
  pelvis.position.y = 0.78;
  root.add(pelvis);

  // --- Neck
  const neck = mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.1, 16), skin, 'neck');
  neck.position.y = 1.26;
  root.add(neck);

  // --- Legs
  const legOpts = {
    thighR: 0.06, thighLen: 0.3, shinR: 0.047, shinLen: 0.38, shoeR: 0.048,
    legMat: trouserMat, shoeMat, sole: mat(0x171412, { roughness: 0.7 }),
  };
  root.add(buildLeg('legLeft', 1, new THREE.Vector3(0.068, 0.79, 0), legOpts));
  root.add(buildLeg('legRight', -1, new THREE.Vector3(-0.068, 0.79, 0), legOpts));

  // --- Arms (long pink cardigan sleeves)
  const armOpts = {
    upperR: 0.042, upperLen: 0.24, foreR: 0.037, foreLen: 0.22, handR: 0.038,
    sleeve: cardSleeve, cuff: cardSleeve, skin, spread: 0.1, swing: 0.02,
  };
  root.add(buildArm('armLeft', 1, new THREE.Vector3(0.158, 1.175, -0.005), armOpts));
  root.add(buildArm('armRight', -1, new THREE.Vector3(-0.158, 1.175, -0.005), armOpts));

  // --- Head
  const head = group('head', 0, 1.235, 0.005);
  root.add(head);
  const c = new THREE.Vector3(0, 0.155, 0.01);
  const r = new THREE.Vector3(0.118, 0.142, 0.125);
  const skull = mesh(new THREE.SphereGeometry(1, 40, 32), skin, 'skull');
  skull.scale.copy(r);
  skull.position.copy(c);
  head.add(skull);
  // softer, slightly narrower jaw/chin
  const jaw = mesh(new THREE.SphereGeometry(1, 32, 24), skin, 'jaw');
  jaw.scale.set(0.08, 0.07, 0.075);
  jaw.position.set(0, c.y - 0.062, c.z + 0.02);
  head.add(jaw);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.022, 14, 10), skin, 'ear');
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(s * r.x * 0.9, c.y - 0.005, c.z - 0.005);
    head.add(ear);
  }

  buildFace(head, c, r, {
    eyeYaw: 0.33, eyePitch: -0.02, eyeSize: 0.0175, eyeScale: [1.25, 0.85], eyeTilt: 0.08,
    lashLine: true, browOffset: 0.2, browWidth: 0.03,
    noseSize: 0.0105, nosePitch: -0.24,
    mouthSize: 0.017, mouthPitch: -0.45, mouthLift: 0.004, openMouth: false,
  });

  buildMomHair(head, c, r);

  // Slightly larger head for villager proportions; scale an inner group so the
  // animatable 'head' group keeps scale 1.
  wrapScaled(head, 1.1);

  root.userData.npcDims = {
    art: 'mutter', hipY: 0.79, thigh: 0.3 + 0.06 * 0.3, shin: 0.79 - 0.318,
    sitzOffset: 0.072, liegeOffset: 0.115, hoehe: 1.56, shoulderY: 1.175, hipX: 0.068,
    shinR: 0.047, armSpread: 0.1, armSwing: 0.02, arm: 0.26, unterarm: 0.25,
  };
  return finalize(root);
}

function buildMomHair(head, c, r) {
  const hair = mat(C.hairMom, { roughness: 0.6 });
  const hairSide = mat(C.hairMom, { roughness: 0.6, side: THREE.DoubleSide });
  const hi = mat(C.hairHighlight, { roughness: 0.55 });
  const hairGroup = group('hair');
  head.add(hairGroup);

  // Cap covering the top of the head, slightly tilted for a side part
  const cap = mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.43), hair, 'hairCap');
  cap.scale.set(r.x * 1.08, r.y * 1.06, r.z * 1.08);
  cap.position.copy(c);
  cap.rotation.x = -0.12; // a bit higher at the forehead
  cap.rotation.z = 0.06;
  hairGroup.add(cap);

  // Hanging hair to the shoulders, open at the face
  const prof = [
    [0.0, 0.163], [0.5, 0.148], [0.84, 0.115], [1.01, 0.07], [1.08, 0.02], [1.09, -0.04], [1.1, -0.1], [1.14, -0.17], [1.19, -0.23], [1.12, -0.252],
  ];
  const { geometry, points } = smoothLathe(prof, 48, {
    phiStart: 1.0, phiLength: Math.PI * 2 - 2.0, samples: 30,
  });
  // Honey-brown highlight streaks as vertex colors (stronger toward the ends)
  {
    const segs = 48;
    const n = points.length;
    const dark = new THREE.Color(C.hairMom);
    const light = new THREE.Color(C.hairHighlight);
    const col = new THREE.Color();
    const streaks = [1.45, 1.95, 2.35, 2.75, 3.3, 3.6, 4.05, 4.45, 4.85];
    const colors = [];
    for (let i = 0; i <= segs; i++) {
      const phi = 1.0 + (i / segs) * (Math.PI * 2 - 2.0);
      let w = 0;
      streaks.forEach((sp, k) => {
        const width = 0.06 + (k % 3) * 0.03;
        w = Math.max(w, Math.exp(-((phi - sp) ** 2) / (2 * width * width)) * (0.55 + (k % 2) * 0.35));
      });
      for (let j = 0; j < n; j++) {
        const t = j / (n - 1); // 0 crown .. 1 ends
        const k = w * THREE.MathUtils.smoothstep(t, 0.25, 0.85);
        col.copy(dark).lerp(light, k);
        colors.push(col.r, col.g, col.b);
      }
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  const curtain = mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide,
  }), 'hairCurtain');
  curtain.scale.set(r.x, 1, r.z);
  curtain.position.copy(c);
  hairGroup.add(curtain);

  // Side-swept fringe over the forehead (part on her right side, -X)
  const fringe = mesh(
    new THREE.SphereGeometry(1, 32, 12, Math.PI * 0.5 - 0.95, 1.75, Math.PI * 0.2, Math.PI * 0.21),
    hairSide, 'fringe',
  );
  fringe.scale.set(r.x * 1.1, r.y * 1.08, r.z * 1.1);
  fringe.position.copy(c);
  fringe.rotation.z = -0.28;
  fringe.rotation.x = -0.05;
  hairGroup.add(fringe);

  // Front locks framing the face, falling past the ears
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const ang = s * (1.0 + 0.02 * t);
      const rr = 1.0 + (1.19 - 1.0) * t;
      pts.push(new THREE.Vector3(
        Math.sin(ang) * rr * r.x, 0.06 - 0.29 * t, Math.cos(ang) * rr * r.z - 0.01 * t,
      ).add(c));
    }
    const lock = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.014, 10), hair, 'hairLock');
    lock.scale.set(1, 1, 1);
    hairGroup.add(lock);
  }

  // A lighter strand in the side-swept fringe
  const fr = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    fr.push(surface(c, new THREE.Vector3(r.x * 1.115, r.y * 1.095, r.z * 1.115), -0.6 + t * 1.25, 0.68 - t * 0.33, 0.0).p);
  }
  hairGroup.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fr), 24, 0.0035, 6),
    mat(0x6e4e38, { roughness: 0.55 }), 'hairHighlight'));
}

// ---------------------------------------------------------------------------
// Daughter
// ---------------------------------------------------------------------------
export function createTochter() {
  const root = group('tochter');
  const skin = mat(C.skin);
  const topMat = mat(C.kidTop, { roughness: 0.85 });
  const tights = mat(C.tights, { roughness: 0.8 });
  const shoeMat = mat(C.kidShoes, { roughness: 0.5 });

  // --- Torso: ribbed long-sleeve top (rounded toddler belly)
  const torsoProfile = [
    [0.0, 0.3], [0.09, 0.31], [0.105, 0.36], [0.108, 0.42], [0.1, 0.5],
    [0.092, 0.55], [0.07, 0.585], [0.03, 0.6], [0.0, 0.602],
  ];
  const torso = mesh(smoothLathe(torsoProfile, 40).geometry, topMat, 'torso');
  torso.scale.set(1, 1, 0.82);
  root.add(torso);
  // Ribs: thin vertical lines on the top
  const ribMat = mat(0xe8bfb5, { roughness: 0.9 });
  for (let i = 0; i < 14; i++) {
    const a = -1.1 + (i / 13) * 2.2;
    const pts = [0.36, 0.42, 0.48, 0.54].map((y) => {
      const rr = y < 0.43 ? 0.108 : 0.108 - (y - 0.43) * 0.13;
      return new THREE.Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr * 0.82);
    });
    const rib = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.0022, 4), ribMat, 'rib');
    root.add(rib);
  }

  // --- Tutu: several translucent ruffled layers
  const layers = [
    { r0: 0.1, r1: 0.215, y0: 0.405, y1: 0.31, op: 0.55 },
    { r0: 0.1, r1: 0.195, y0: 0.415, y1: 0.33, op: 0.6 },
    { r0: 0.1, r1: 0.17, y0: 0.425, y1: 0.35, op: 0.7 },
  ];
  layers.forEach((L, idx) => {
    const prof = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      prof.push(new THREE.Vector2(
        L.r0 + (L.r1 - L.r0) * Math.sin(t * Math.PI / 2),
        L.y0 + (L.y1 - L.y0) * t,
      ));
    }
    const g = new THREE.LatheGeometry(prof, 72);
    // ruffle: wave the radius around the circumference, more at the hem
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(x, z);
      const t = (L.y0 - y) / (L.y0 - L.y1);
      const k = 1 + 0.07 * t * Math.sin(a * 14 + idx * 1.3);
      pos.setXYZ(i, x * k, y + 0.006 * t * Math.sin(a * 9 + idx), z * k * 0.92);
    }
    g.computeVertexNormals();
    const tutu = mesh(g, new THREE.MeshStandardMaterial({
      color: C.tutu, roughness: 0.9, metalness: 0, transparent: true, opacity: L.op,
      side: THREE.DoubleSide, depthWrite: false,
    }), 'tutu');
    tutu.renderOrder = 2 + idx;
    root.add(tutu);
  });
  const waistband = mesh(new THREE.TorusGeometry(0.103, 0.012, 10, 40), mat(0xf0c2bb, { roughness: 0.7 }), 'waistband');
  waistband.rotation.x = Math.PI / 2;
  waistband.scale.set(1, 0.84, 1);
  waistband.position.y = 0.425;
  root.add(waistband);

  // --- Legs (pink tights, short and chubby)
  const legOpts = {
    thighR: 0.04, thighLen: 0.1, shinR: 0.035, shinLen: 0.13, shoeR: 0.037,
    legMat: tights, shoeMat, sole: mat(0xffffff, { roughness: 0.7 }),
  };
  root.add(buildLeg('legLeft', 1, new THREE.Vector3(0.048, 0.32, 0), legOpts));
  root.add(buildLeg('legRight', -1, new THREE.Vector3(-0.048, 0.32, 0), legOpts));

  // --- Arms
  const armOpts = {
    upperR: 0.032, upperLen: 0.09, foreR: 0.029, foreLen: 0.08, handR: 0.03,
    sleeve: topMat, cuff: null, skin, spread: 0.32, swing: 0.05,
  };
  root.add(buildArm('armLeft', 1, new THREE.Vector3(0.098, 0.55, 0), armOpts));
  root.add(buildArm('armRight', -1, new THREE.Vector3(-0.098, 0.55, 0), armOpts));

  // --- Neck
  const neck = mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.05, 16), skin, 'neck');
  neck.position.y = 0.6;
  root.add(neck);

  // --- Head (big and round)
  const head = group('head', 0, 0.59, 0.005);
  root.add(head);
  const c = new THREE.Vector3(0, 0.14, 0.01);
  const r = new THREE.Vector3(0.132, 0.13, 0.126);
  const skull = mesh(new THREE.SphereGeometry(1, 40, 32), skin, 'skull');
  skull.scale.copy(r);
  skull.position.copy(c);
  head.add(skull);
  // chubby cheeks
  for (const s of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.046, 20, 14), skin, 'cheek');
    cheek.position.set(s * 0.058, c.y - 0.052, c.z + 0.062);
    head.add(cheek);
    const ear = mesh(new THREE.SphereGeometry(0.022, 14, 10), skin, 'ear');
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(s * r.x * 0.98, c.y - 0.015, c.z - 0.005);
    head.add(ear);
  }

  buildFace(head, c, r, {
    eyeYaw: 0.34, eyePitch: -0.1, eyeSize: 0.0205, eyeScale: [0.85, 1.05], eyeTilt: 0,
    lashLine: false, browOffset: 0.28, browWidth: 0.022,
    noseSize: 0.0095, nosePitch: -0.31, mouthSize: 0.0165, mouthPitch: -0.5, openMouth: true,
  });

  buildBob(head, c, r);

  root.userData.npcDims = {
    art: 'tochter', hipY: 0.32, thigh: 0.1 + 0.04 * 0.3, shin: 0.32 - 0.112,
    sitzOffset: 0.035, liegeOffset: 0.095, hoehe: 0.92, shoulderY: 0.55, hipX: 0.048,
    shinR: 0.035, armSpread: 0.32, armSwing: 0.05, arm: 0.1, unterarm: 0.1,
  };
  return finalize(root);
}

function buildBob(head, c, r) {
  const hair = mat(C.hairKid, { roughness: 0.6 });
  const hairSide = mat(C.hairKid, { roughness: 0.6, side: THREE.DoubleSide });
  const shine = mat(0x6b4c3b, { roughness: 0.5 });
  const hairGroup = group('hair');
  head.add(hairGroup);

  const cap = mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.47), hair, 'hairCap');
  cap.scale.set(r.x * 1.08, r.y * 1.08, r.z * 1.08);
  cap.position.copy(c);
  cap.rotation.x = -0.18;
  hairGroup.add(cap);

  // Chin-length bob around the sides and back
  const prof = [[1.06, 0.05], [1.08, -0.01], [1.1, -0.06], [1.13, -0.1], [1.15, -0.125], [1.08, -0.135]];
  const bob = mesh(
    smoothLathe(prof, 48, { phiStart: 0.82, phiLength: Math.PI * 2 - 1.64, samples: 20 }).geometry,
    hairSide, 'bob',
  );
  bob.scale.set(r.x, 1, r.z);
  bob.position.copy(c);
  hairGroup.add(bob);
  // Straight bangs over the forehead
  const bangs = mesh(
    new THREE.SphereGeometry(1, 36, 10, Math.PI * 0.5 - 1.0, 2.0, Math.PI * 0.14, Math.PI * 0.27),
    hairSide, 'bangs',
  );
  bangs.scale.set(r.x * 1.1, r.y * 1.1, r.z * 1.12);
  bangs.position.copy(c);
  hairGroup.add(bangs);
  // Tousled tufts on top
  const tufts = [[0.3, 1.25, 0.03], [-0.5, 1.15, 0.028], [2.4, 1.0, 0.03], [-2.2, 1.05, 0.026], [3.1, 0.85, 0.03]];
  for (const [yaw, pitch, sz] of tufts) {
    const { p, n } = surface(c, new THREE.Vector3(r.x * 1.06, r.y * 1.06, r.z * 1.06), yaw, pitch, -0.004);
    const tuft = mesh(new THREE.ConeGeometry(sz * 0.6, sz * 1.6, 8), hair, 'tuft');
    tuft.position.copy(p);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    tuft.rotateZ(0.6 * Math.sign(yaw || 1));
    hairGroup.add(tuft);
  }
  // Uneven bob ends
  for (let i = 0; i < 9; i++) {
    const a = 0.95 + (i / 8) * (Math.PI * 2 - 1.9);
    const tip = mesh(new THREE.ConeGeometry(0.016, 0.022, 8), hair, 'bobTip');
    tip.scale.set(1, 1, 0.5);
    tip.position.set(Math.sin(a) * 1.13 * r.x, c.y - 0.135 - (i % 2) * 0.008, Math.cos(a) * 1.13 * r.z + c.z);
    tip.rotation.set(Math.PI, a, 0);
    hairGroup.add(tip);
  }
}

function wrapScaled(g, k) {
  const model = new THREE.Group();
  model.name = 'headModel';
  model.scale.setScalar(k);
  while (g.children.length) model.add(g.children[0]);
  g.add(model);
}

function finalize(root) {
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return root;
}
