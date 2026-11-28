// Procedural animation for the human NPCs (Mutter, Tochter) built in npcs.js.
//
//   import { animateNpc, setGesicht, haendePosition, NPC_ZUSTAENDE } from './npc-anim.js';
//   animateNpc(npc, 'sitzen', dt, { sitzHoehe: 0.47 });   // every frame
//   setGesicht(npc, 'genervt');                            // optional; null = back to automatic
//   const { links, rechts } = haendePosition(npc);        // world positions of the palms
//
// The caller places a wrapper group in the world; animateNpc only sets npc.position /
// npc.rotation (local to that wrapper) and the joint rotations.
//
// Local placement conventions (wrapper space, character faces +Z):
//   standing / walking states: feet on the floor at the origin.
//   sitting states: buttocks at (0, info.sitzHoehe ?? 0.47, 0), thighs toward +Z, shins
//     down to the floor (feet dangle if the seat is too high, e.g. the high chair).
//   'knien' (and kneeling activities): knees at the origin, shins backward on the floor.
//   'liegen' / 'schlafen' / 'aufwachen': lying on the back, body centered at the origin
//     along Z, head toward -Z, back at height info.liegeHoehe ?? 0.6.
//   'rutschauto': seat at info.sitzHoehe ?? 0.33.
//   Kid 'wutanfall': lying on the floor (info.liegeHoehe ?? 0), head toward -Z.
//
// Info fields (all optional): speed (m/s, laufen/rennen/tragen), sitzHoehe, liegeHoehe,
//   haltung ('stehen' | 'sitzen' | 'knien') to override the posture of an activity,
//   intensitaet (0..1+, schuetteln / wutanfall / verscheuchen), gesicht (face override for
//   this call), autoGesicht (false = never set faces automatically), blendDauer (s).

import * as THREE from 'three';

export const NPC_ZUSTAENDE = [
  'stehen', 'laufen', 'rennen', 'sitzen', 'knien', 'liegen', 'schlafen', 'aufwachen',
  'kochen', 'abwaschen', 'waesche', 'fernsehen', 'essen', 'malen', 'spielen', 'buch',
  'arbeiten', 'klavier', 'giessen', 'putzen', 'schuetteln', 'verscheuchen', 'wegschieben',
  'genervt', 'wuetend', 'wutanfall', 'tragen', 'rutschauto',
];

export const NPC_GESICHTER = ['neutral', 'froh', 'genervt', 'wuetend', 'weinen', 'schlafen', 'erschrocken', 'ekel'];

const { sin, cos, abs, max, min, PI, atan2, hypot, acos } = Math;
const TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));

// ---------------------------------------------------------------------------
// Part lookup (cached per NPC; nothing with object references goes into userData)
// ---------------------------------------------------------------------------
const cache = new WeakMap();

const FALLBACK_DIMS = {
  art: 'mutter', hipY: 0.79, thigh: 0.318, shin: 0.472, sitzOffset: 0.072, liegeOffset: 0.115,
  hoehe: 1.56, shoulderY: 1.175, hipX: 0.068, shinR: 0.047, armSpread: 0.1, armSwing: 0.02,
};

function teile(npc) {
  let a = cache.get(npc);
  if (a) return a;
  const g = (n) => npc.getObjectByName(n);
  const d = { ...FALLBACK_DIMS, ...(npc.userData.npcDims ?? {}) };
  const eyes = [];
  const brows = [];
  for (const [side, s] of [['Left', 1], ['Right', -1]]) {
    const lid = g('lid' + side);
    eyes.push({
      s,
      ball: g('eyeBall' + side),
      glints: [g('eyeGlint' + side), g('eyeGlint2' + side)].filter(Boolean),
      lid,
      lidSkin: g('lidSkin' + side),
      lash: g('lash' + side),
      tear: g('tear' + side),
    });
    brows.push({ s, pivot: g('brow' + side) });
  }
  for (const e of eyes) if (e.ball) e.ballScale = e.ball.scale.clone();
  const mouth = g('mouth');
  a = {
    d,
    kind: d.art,
    head: g('head'),
    armL: g('armLeft'), armR: g('armRight'),
    foreL: g('forearmLeft'), foreR: g('forearmRight'),
    legL: g('legLeft'), legR: g('legRight'),
    shinL: g('shinLeft'), shinR: g('shinRight'),
    footL: g('footLeft'), footR: g('footRight'),
    handL: g('handLeft'), handR: g('handRight'),
    face: {
      eyes, brows,
      smile: g('mouthSmile'), open: g('mouthOpen'),
      mouthSize: mouth?.userData.size ?? 0.017,
    },
    zustand: null, t: 0, zeit: 0, phase: 0,
    von: null, out: null, blend: 1, blendDauer: 0.4,
    gesicht: null, gesichtZiel: 'neutral', manuell: null,
    blinkIn: 1 + Math.random() * 3, blinkT: -1,
    seed: Math.random() * 100,
  };
  cache.set(npc, a);
  return a;
}

// ---------------------------------------------------------------------------
// Pose: plain numbers, all limb angles in the body frame.
//   H*: hip center (between the hip joints) in wrapper space, P: body pitch (+ = lean
//   forward), roll, yaw. Legs: l?x hip pitch (- = forward), l?z spread, k? knee
//   (+ = bend), f? ankle. Arms: a?x shoulder pitch (- = forward), a?y twist, a?z spread
//   (+ = outward, mirrored for the right side), e? elbow (- = bend), e?z forearm bend
//   toward the body. h*: head (hx + = nod down, hy + = turn to own left, hz tilt).
// ---------------------------------------------------------------------------
const KEYS = [
  'Hx', 'Hy', 'Hz', 'P', 'roll', 'yaw',
  'lLx', 'lLz', 'kL', 'fL', 'lRx', 'lRz', 'kR', 'fR',
  'aLx', 'aLy', 'aLz', 'eL', 'eLz', 'aRx', 'aRy', 'aRz', 'eR', 'eRz',
  'hx', 'hy', 'hz',
];

function grundPose(a) {
  const d = a.d;
  return {
    Hx: 0, Hy: d.hipY, Hz: 0, P: 0, roll: 0, yaw: 0,
    lLx: 0, lLz: 0, kL: 0, fL: 0, lRx: 0, lRz: 0, kR: 0, fR: 0,
    aLx: d.armSwing, aLy: 0, aLz: d.armSpread, eL: -0.05, eLz: 0,
    aRx: d.armSwing, aRy: 0, aRz: d.armSpread, eR: -0.05, eRz: 0,
    hx: 0, hy: 0, hz: 0,
  };
}

const _e = new THREE.Euler();
const _v = new THREE.Vector3();

function anwenden(a, npc, p) {
  const d = a.d;
  npc.rotation.set(p.P, p.yaw, p.roll, 'YXZ');
  _v.set(0, d.hipY, 0).applyEuler(npc.rotation);
  npc.position.set(p.Hx - _v.x, p.Hy - _v.y, p.Hz - _v.z);
  a.legL?.rotation.set(p.lLx, 0, p.lLz);
  a.legR?.rotation.set(p.lRx, 0, -p.lRz);
  if (a.shinL) a.shinL.rotation.x = p.kL;
  if (a.shinR) a.shinR.rotation.x = p.kR;
  if (a.footL) a.footL.rotation.x = p.fL;
  if (a.footR) a.footR.rotation.x = p.fR;
  a.armL?.rotation.set(p.aLx, p.aLy, p.aLz);
  a.armR?.rotation.set(p.aRx, -p.aRy, -p.aRz);
  a.foreL?.rotation.set(p.eL, 0, -p.eLz);
  a.foreR?.rotation.set(p.eR, 0, p.eRz);
  a.head?.rotation.set(p.hx, p.hy, p.hz);
}

// --- leg helpers (2D in the sagittal plane, world angles) --------------------
// Drop (down) and forward reach of the sole for thigh angle th and knee kn.
function fk(d, th, kn) {
  return {
    y: d.thigh * cos(th) + d.shin * cos(th + kn),
    z: -(d.thigh * sin(th) + d.shin * sin(th + kn)),
  };
}

// Two-bone IK from the hip to a foot target (dy < 0 = below the hip). Knee points forward.
function ik(d, dy, dz) {
  const L1 = d.thigh, L2 = d.shin;
  let dist = hypot(dy, dz);
  const alpha = atan2(-dz, -dy);
  if (dist >= (L1 + L2) * 0.999) return { th: alpha, kn: 0, gestreckt: true };
  dist = max(dist, abs(L1 - L2) + 1e-3);
  const beta = acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
  const th = alpha - beta;
  const kY = -L1 * cos(th), kZ = -L1 * sin(th);
  const sh = atan2(-(dz - kZ), -(dy - kY));
  return { th, kn: sh - th, gestreckt: false };
}

// Set a leg from world angles; footWorld 0 = sole flat on the floor.
function bein(p, side, th, kn, footWorld = 0) {
  if (side === 'L') { p.lLx = th - p.P; p.kL = kn; p.fL = footWorld - th - kn; }
  else { p.lRx = th - p.P; p.kR = kn; p.fR = footWorld - th - kn; }
}

// Lift the hip so the lower foot stands on the floor (standing states).
function erden(a, p, extra = 0) {
  const l = fk(a.d, p.lLx + p.P, p.kL).y;
  const r = fk(a.d, p.lRx + p.P, p.kR).y;
  p.Hy = max(l, r) + extra;
}

// ---------------------------------------------------------------------------
// Base postures
// ---------------------------------------------------------------------------
function stehen(a, info) {
  const p = grundPose(a);
  const T = a.zeit + a.seed;
  const atem = sin(T * 1.7);
  p.aLx += 0.02 * atem;
  p.aRx += 0.02 * atem;
  p.roll = 0.012 * sin(T * 0.5);
  p.hy = 0.18 * sin(T * 0.31) * sstep(0.2, 0.7, abs(sin(T * 0.13)));
  p.hx = 0.03 * sin(T * 0.23);
  p.lLz = p.lRz = 0.02;
  erden(a, p);
  return p;
}

function sitzen(a, info, opts = {}) {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit + a.seed;
  const h = info.sitzHoehe ?? opts.hoehe ?? 0.47;
  p.Hy = h + d.sitzOffset;
  p.Hz = 0;
  p.P = opts.P ?? 0.03;
  const footZ = opts.fussZ ?? d.thigh * 1.05 + d.hipY * 0.04;
  for (const side of ['L', 'R']) {
    const r = ik(d, -p.Hy, footZ - p.Hz);
    if (r.gestreckt) {
      // seat too high: thighs on the seat, shins dangling (gently swinging for the kid)
      const sw = (a.kind === 'tochter' ? 0.22 : 0.06) * sin(T * 2.2 + (side === 'L' ? 0 : 2.4));
      bein(p, side, -1.45, 1.3 + sw, 0.3);
    } else {
      bein(p, side, r.th, r.kn, 0);
    }
  }
  p.lLz = p.lRz = 0.05;
  const atem = sin(T * 1.5);
  // hands resting on the thighs
  p.aLx = p.aRx = -0.22 - p.P + 0.015 * atem;
  p.eL = p.eR = -0.8;
  p.aLz = p.aRz = d.armSpread + 0.05;
  p.hy = 0.15 * sin(T * 0.29) * sstep(0.3, 0.8, abs(sin(T * 0.11)));
  return p;
}

function knien(a, info) {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit + a.seed;
  const th = -0.18;
  p.P = 0;
  // knee joint sits one shin radius above the origin; the hip is above/behind it
  p.Hy = d.shinR + d.thigh * cos(th);
  p.Hz = d.thigh * sin(th);
  bein(p, 'L', th, PI / 2 - th, PI);
  bein(p, 'R', th, PI / 2 - th, PI);
  p.lLz = p.lRz = 0.08;
  const atem = sin(T * 1.6);
  p.aLx = p.aRx = -0.12 + 0.015 * atem;
  p.eL = p.eR = -0.55;
  p.aLz = p.aRz = d.armSpread + 0.08;
  p.hx = 0.1;
  return p;
}

function liegen(a, info, opts = {}) {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit + a.seed;
  const h = info.liegeHoehe ?? opts.hoehe ?? 0.6;
  p.P = -PI / 2;
  p.Hy = h + d.liegeOffset;
  p.Hz = d.hoehe / 2 - d.hipY;
  const atem = sin(T * (opts.atem ?? 1.4));
  p.lLx = p.lRx = 0;
  p.kL = p.kR = 0.08;
  p.fL = p.fR = 0.35;
  p.lLz = p.lRz = 0.06;
  p.aLx = p.aRx = 0.02 + 0.02 * atem;
  p.aLz = p.aRz = d.armSpread + 0.12;
  p.eL = p.eR = -0.25;
  p.hx = info.kissen ?? 0.22;
  return p;
}

// Activity posture with optional override via info.haltung
function haltung(a, info, standard, opts) {
  const h = info.haltung ?? standard;
  if (h === 'sitzen') return sitzen(a, info, opts);
  if (h === 'knien') return knien(a, info);
  return stehen(a, info);
}

// Upright lean while standing: keep legs vertical in the world.
function lehnen(a, p, P, knie = 0) {
  p.P = P;
  const r = ik(a.d, -(a.d.hipY - knie), 0.02);
  bein(p, 'L', r.th, r.kn, 0);
  bein(p, 'R', r.th, r.kn, 0);
  erden(a, p);
}

// ---------------------------------------------------------------------------
// Locomotion
// ---------------------------------------------------------------------------
function gehen(a, info, dt, o) {
  const d = a.d;
  const p = grundPose(a);
  const v = max(0, info.speed ?? o.vStandard);
  const k = clamp(v / 0.12, 0, 1);
  const A = clamp(0.12 + o.ampProV * v / o.vRef, 0.1, o.ampMax) * k;
  const schritt = max(2 * d.hipY * sin(max(A, 0.1)), 0.05);
  a.phase += dt * PI * v / schritt;
  const ph = a.phase;
  p.P = o.lean * k;
  for (const [side, q] of [['L', ph], ['R', ph + PI]]) {
    const th = -A * sin(q);
    const kn = 0.04 + A * o.knie * max(0, cos(q)) + (o.run ? 0.25 * k : 0);
    bein(p, side, th, kn, 0);
    // relax the ankle: toes point with the shin a little
    if (side === 'L') p.fL = -(th + kn) * 0.6; else p.fR = -(th + kn) * 0.6;
  }
  p.lLz = p.lRz = 0.02;
  erden(a, p, o.run ? 0.035 * k * abs(sin(ph)) : 0);
  const sw = o.arme * A * sin(ph);
  p.aLx = d.armSwing + sw;
  p.aRx = d.armSwing - sw;
  p.eL = o.ellbogen - 0.15 * max(0, -sin(ph)) * k;
  p.eR = o.ellbogen - 0.15 * max(0, sin(ph)) * k;
  p.aLz = p.aRz = d.armSpread + (o.run ? 0.08 : 0);
  p.yaw = 0.05 * A * sin(ph);
  p.roll = 0.03 * A * sin(ph);
  p.hx = -p.P * 0.5;
  return p;
}

const GEHEN = {
  mutter: { vStandard: 1.0, vRef: 1.0, ampProV: 0.24, ampMax: 0.5, knie: 1.7, lean: 0.04, arme: 0.9, ellbogen: -0.22 },
  tochter: { vStandard: 0.6, vRef: 0.6, ampProV: 0.28, ampMax: 0.55, knie: 1.7, lean: 0.03, arme: 1.0, ellbogen: -0.25 },
};
const RENNEN = {
  mutter: { vStandard: 2.6, vRef: 2.6, ampProV: 0.48, ampMax: 0.65, knie: 1.6, lean: 0.22, arme: 1.3, ellbogen: -1.5, run: true },
  tochter: { vStandard: 1.6, vRef: 1.6, ampProV: 0.5, ampMax: 0.7, knie: 1.7, lean: 0.18, arme: 1.4, ellbogen: -1.4, run: true },
};

// Stomping in place (legs alternately lifted and slammed down).
function stampfen(a, p, takt, hoch = 1) {
  const T = a.zeit;
  for (const [side, off] of [['L', 0], ['R', 0.5]]) {
    const u = (T * takt + off) % 1;
    const lift = u < 0.45 ? sin(PI * u / 0.45) ** 1.5 * hoch : 0;
    const th = -0.55 * lift;
    const kn = 1.15 * lift;
    bein(p, side, th, kn, 0);
  }
  erden(a, p);
}

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------
const Z = {};

Z.stehen = (a, info) => stehen(a, info);
Z.sitzen = (a, info) => sitzen(a, info);
Z.knien = (a, info) => knien(a, info);
Z.laufen = (a, info, dt) => gehen(a, info, dt, GEHEN[a.kind] ?? GEHEN.mutter);
Z.rennen = (a, info, dt) => gehen(a, info, dt, RENNEN[a.kind] ?? RENNEN.mutter);

Z.liegen = (a, info) => {
  const p = liegen(a, info);
  const T = a.zeit + a.seed;
  p.hy = 0.12 * sin(T * 0.3);
  return p;
};

Z.schlafen = (a, info) => {
  const p = liegen(a, info, { atem: 0.9 });
  const T = a.zeit + a.seed;
  p.hy = 0.32;
  p.hz = 0.08;
  // one hand on the belly
  p.aRx = -0.2 + 0.02 * sin(T * 0.9);
  p.aRz = a.d.armSpread + 0.1;
  p.eR = -0.5;
  p.eRz = 1.4;
  p.kL = 0.25; p.lLx = -0.12;
  return p;
};

Z.aufwachen = (a, info) => {
  const d = a.d;
  const t = a.t;
  const h = info.liegeHoehe ?? 0.6;
  const p = liegen(a, info);
  // jolt upright within ~0.35 s with a slight overshoot
  const e = clamp(t / 0.35, 0, 1);
  const back = 1.70158;
  const ob = 1 + (back + 1) * (e - 1) ** 3 + back * (e - 1) ** 2;
  const Pz = -0.12;
  p.P = -PI / 2 + (PI / 2 + Pz) * ob;
  p.Hy = lerp(h + d.liegeOffset, h + d.sitzOffset, smooth(e));
  // legs stay along the bed
  const thW = -PI / 2 + 0.06;
  bein(p, 'L', thW, 0.12, -PI / 2 + 0.4);
  bein(p, 'R', thW, 0.18, -PI / 2 + 0.4);
  p.lLz = p.lRz = 0.06;
  const schreck = 1 - sstep(0.9, 1.6, t);
  const T = a.zeit;
  // startled: hands up and out; then annoyed: hands to the lap, head shaking
  p.aLx = lerp(-0.42 - p.P, -0.7, schreck);
  p.aRx = lerp(-0.42 - p.P, -0.7, schreck);
  p.aLz = p.aRz = lerp(d.armSpread + 0.05, 0.75, schreck);
  p.eL = p.eR = lerp(-0.6, -1.5, schreck);
  const genervt = sstep(1.3, 1.8, t);
  p.hx = lerp(0.1, -0.15, schreck) + 0.12 * genervt;
  p.hy = genervt * 0.22 * sin(T * 7) * (0.6 + 0.4 * sin(T * 0.9));
  p.hz = genervt * 0.08;
  p.roll = 0.02 * sin(t * 40) * schreck * (1 - e * 0.5);
  return p;
};

Z.kochen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'stehen');
  const T = a.zeit;
  const w = TAU * 0.8;
  if ((info.haltung ?? 'stehen') === 'stehen') lehnen(a, p, 0.06);
  p.aRx = -0.7 - p.P + 0.08 * sin(w * T);
  p.aRz = d.armSpread - 0.05 + 0.13 * cos(w * T);
  p.aRy = 0.1;
  p.eR = -1.05 + 0.06 * sin(w * T);
  p.aLx = -0.45 - p.P;
  p.aLz = d.armSpread + 0.18;
  p.eL = -1.0;
  p.hx = 0.35;
  p.hy = -0.12 + 0.04 * sin(T * 0.4);
  return p;
};

Z.abwaschen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'stehen');
  const T = a.zeit;
  const w = TAU * 1.4;
  if ((info.haltung ?? 'stehen') === 'stehen') lehnen(a, p, 0.14);
  p.aRx = -0.62 - p.P + 0.09 * sin(w * T);
  p.aRz = d.armSpread - 0.08 + 0.1 * cos(w * T);
  p.eR = -0.95 + 0.1 * cos(w * T);
  p.aLx = -0.6 - p.P + 0.03 * sin(T * 1.1);
  p.aLz = d.armSpread - 0.1;
  p.eL = -1.05;
  p.hx = 0.42;
  p.hy = 0.04 * sin(T * 0.5);
  return p;
};

Z.waesche = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { hoehe: 0.47 });
  const T = a.zeit;
  const u = (T / 3.2) % 1;
  const lift = 0.5 - 0.5 * cos(TAU * u);
  const zusammen = sin(PI * u) ** 2;
  p.aLx = p.aRx = -0.5 - p.P - 0.55 * lift;
  p.eL = p.eR = -0.6 - 0.75 * lift;
  p.aLz = p.aRz = d.armSpread + 0.22 - 0.42 * zusammen;
  p.yaw = 0.14 * sin(TAU * u - 1.2);
  p.hx = 0.42 - 0.12 * lift;
  p.hy = -p.yaw * 0.5;
  return p;
};

Z.fernsehen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { P: -0.24, hoehe: 0.47 });
  const T = a.zeit + a.seed;
  // lean back (P < 0), one arm on the armrest, the other on the lap
  p.aLx = -0.38 - p.P + 0.015 * sin(T * 1.2);
  p.eL = -0.95;
  p.aLz = d.armSpread + 0.02;
  p.aRx = -0.1 - p.P * 0.5;
  p.aRz = d.armSpread + 0.42;
  p.eR = -0.55;
  p.hx = 0.18 + 0.04 * sin(T * 0.21);
  p.hz = 0.05 + 0.04 * sin(T * 0.17);
  p.hy = 0.04 * sin(T * 0.27);
  return p;
};

Z.essen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { P: 0.08 });
  const T = a.zeit + a.seed;
  const u = (T / 3.0) % 1;
  const m = sstep(0.12, 0.38, u) - sstep(0.55, 0.82, u);
  // spoon from the plate to the mouth
  p.aRx = lerp(-0.62, -0.98, m) - p.P;
  p.aRz = lerp(d.armSpread + 0.02, d.armSpread - 0.4, m);
  p.aRy = lerp(0, 0.35, m);
  p.eR = lerp(-0.7, -2.35, m);
  // the other forearm rests on the table
  p.aLx = -0.75 - p.P;
  p.aLz = d.armSpread - 0.02;
  p.eL = -0.75;
  const kau = sstep(0.42, 0.5, u) * (1 - sstep(0.9, 1.0, u));
  p.hx = 0.18 - 0.15 * m + 0.03 * kau * sin(T * 14);
  a.kauen = m > 0.85 ? 0.6 : kau * (0.5 + 0.5 * sin(T * 12)) * 0.5;
  return p;
};

Z.malen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'knien');
  const T = a.zeit;
  const P = 0.28;
  if ((info.haltung ?? 'knien') === 'stehen') lehnen(a, p, 0.18);
  else {
    // lean forward around the hip; thighs stay where they are in the world
    const thL = p.lLx + p.P, thR = p.lRx + p.P;
    p.P = (info.haltung ?? 'knien') === 'sitzen' ? 0.15 : P;
    p.lLx = thL - p.P; p.lRx = thR - p.P;
  }
  p.aRx = -0.85 - p.P + 0.08 * sin(T * 7.3) + 0.05 * sin(T * 2.1);
  p.aRz = d.armSpread - 0.08 + 0.12 * sin(T * 5.1) + 0.06 * sin(T * 1.3);
  p.eR = -0.65 + 0.08 * sin(T * 6.1);
  p.aLx = -0.75 - p.P;
  p.aLz = d.armSpread - 0.05;
  p.eL = -1.0;
  p.hx = 0.42;
  p.hy = -0.1 + 0.06 * sin(T * 0.7);
  return p;
};

Z.spielen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, a.kind === 'tochter' ? 'knien' : 'stehen');
  const T = a.zeit;
  const w = TAU * 1.3;
  p.aLx = -0.75 - p.P + 0.18 * sin(w * T);
  p.aRx = -0.75 - p.P + 0.18 * sin(w * T + 2.2);
  p.aLz = d.armSpread - 0.08 + 0.1 * sin(w * 0.7 * T);
  p.aRz = d.armSpread - 0.08 + 0.1 * sin(w * 0.7 * T + 1.3);
  p.eL = -0.95 + 0.25 * sin(w * T + 1);
  p.eR = -0.95 + 0.25 * sin(w * T + 3);
  p.hx = 0.32 + 0.05 * sin(T * 1.1);
  p.hy = 0.15 * sin(T * 0.6);
  p.hz = 0.08 * sin(T * 0.9);
  return p;
};

Z.buch = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { P: 0.02 });
  const T = a.zeit + a.seed;
  const u = (T / 6) % 1;
  const blaettern = sstep(0.8, 0.88, u) - sstep(0.9, 0.98, u);
  p.aLx = p.aRx = -0.55 - p.P;
  p.eL = p.eR = -1.45;
  p.aLz = p.aRz = d.armSpread - 0.32;
  p.aLy = p.aRy = 0.2;
  p.aRz += 0.35 * blaettern;
  p.eR += 0.3 * blaettern;
  p.hx = 0.42;
  p.hy = 0.05 * sin(T * 0.6);
  return p;
};

Z.arbeiten = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { P: 0.1 });
  const T = a.zeit;
  p.aLx = p.aRx = -0.55 - p.P;
  p.aLz = p.aRz = d.armSpread - 0.06;
  p.eL = -1.2 + 0.05 * sin(T * 17);
  p.eR = -1.2 + 0.05 * sin(T * 15 + 1.7);
  p.aLx += 0.02 * sin(T * 11);
  p.aRx += 0.02 * sin(T * 13 + 0.5);
  p.hx = 0.08 + 0.03 * sin(T * 0.4);
  p.hy = 0.05 * sin(T * 0.23);
  return p;
};

Z.klavier = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen', { P: 0.06 });
  const T = a.zeit;
  const lauf = sin(T * 1.1);
  p.P += 0.04 * sin(T * 1.6);
  p.roll = 0.05 * sin(T * 0.8);
  p.aLx = -0.72 - p.P + 0.05 * sin(T * 9);
  p.aRx = -0.72 - p.P + 0.05 * sin(T * 8 + 1);
  p.aLz = d.armSpread + 0.05 + 0.12 * lauf;
  p.aRz = d.armSpread + 0.05 - 0.12 * lauf * 0.8;
  p.eL = -0.9 + 0.08 * sin(T * 10);
  p.eR = -0.9 + 0.08 * sin(T * 11 + 2);
  p.hx = 0.25;
  p.hz = -p.roll * 0.6;
  p.hy = 0.08 * sin(T * 0.5);
  return p;
};

Z.giessen = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'stehen');
  const T = a.zeit;
  if ((info.haltung ?? 'stehen') === 'stehen') lehnen(a, p, 0.08);
  p.aRx = -1.05 - p.P + 0.06 * sin(T * 0.7);
  p.aRz = d.armSpread + 0.05 + 0.14 * sin(T * 0.45);
  p.aRy = -0.25;
  p.eR = -0.3;
  p.aLx = -0.25 - p.P;
  p.aLz = d.armSpread + 0.08;
  p.eL = -0.7;
  p.hx = 0.38;
  p.hy = -0.2 + 0.12 * sin(T * 0.45);
  return p;
};

Z.putzen = (a, info) => {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  const P = 0.85;
  p.P = P;
  p.Hy = d.hipY * 0.8;
  p.Hz = -0.07;
  for (const side of ['L', 'R']) {
    const r = ik(d, -p.Hy, 0.05 - p.Hz);
    bein(p, side, r.th, r.kn, 0);
  }
  p.lLz = p.lRz = 0.1;
  const w = TAU * 1.6;
  p.aRx = -P - 0.5 + 0.3 * sin(w * T);
  p.aRz = d.armSpread + 0.1 + 0.08 * cos(w * T);
  p.eR = -0.35 - 0.15 * cos(w * T);
  p.aLx = -P - 0.15;
  p.aLz = d.armSpread + 0.25;
  p.eL = -0.75;
  p.hx = -0.35;
  p.hy = 0.06 * sin(T * 0.8);
  p.roll = 0.03 * sin(w * T);
  return p;
};

Z.schuetteln = (a, info) => {
  if (a.kind === 'tochter') return kindSchuetteln(a, info);
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  const k = info.intensitaet ?? 1;
  const w = TAU * (5 + 3 * min(k, 1.5));
  p.P = 0.16;
  // slight squat for grip
  for (const side of ['L', 'R']) {
    const r = ik(d, -d.hipY * 0.93, 0.06);
    bein(p, side, r.th, r.kn, 0);
  }
  p.lLz = p.lRz = 0.12;
  erden(a, p);
  const s = sin(w * T);
  const c = cos(w * T);
  const hoch = a.kind === 'tochter' ? -0.75 : -1.0;
  p.aLx = p.aRx = hoch - p.P * 0.3 + 0.18 * k * s;
  p.aLz = d.armSpread - 0.12 + 0.07 * k * c;
  p.aRz = d.armSpread - 0.12 - 0.07 * k * c;
  p.eL = p.eR = -0.45 - 0.2 * k * s;
  p.Hz = 0.025 * k * s;
  p.Hy += 0.01 * k * abs(c);
  p.roll = 0.05 * k * c;
  p.yaw = 0.04 * k * c;
  p.hx = 0.1 + 0.06 * k * s;
  p.hy = 0.12 * k * sin(w * 0.5 * T);
  p.hz = -p.roll;
  return p;
};

// Daughter shooing the cat: big downward swipes with both arms, stamping one foot,
// little hops, leaning toward the cat, head shaking and shouting. Readable from far away.
function kindVerscheuchen(a, info) {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  const k = clamp(info.intensitaet ?? 1, 0, 1.5);
  const takt = 1.9 + 0.8 * k; // swipes per second
  const u = (T * takt) % 1;
  // swipe: arms snap up (0..0.35), then slam down toward the cat (0.35..0.6), hold, repeat
  const hoch = sstep(0, 0.22, u) * (1 - sstep(0.45, 0.62, u));
  p.P = 0.18 + 0.2 * k * (1 - hoch) ;
  // stamping: right foot lifts while the arms go up and slams down with the swipe
  const lift = hoch * (0.6 + 0.4 * k);
  bein(p, 'L', 0, 0.03, 0);
  bein(p, 'R', -0.7 * lift, 1.4 * lift, 0);
  p.lLz = 0.1; p.lRz = 0.14;
  erden(a, p);
  // every second beat a little hop with both feet
  const hopU = (T * takt * 0.5) % 1;
  const hop = hopU > 0.5 ? max(0, sin(TAU * (hopU - 0.5))) : 0;
  p.Hy += 0.045 * k * hop;
  if (hop > 0) {
    p.kL += 0.5 * hop; p.fL = -0.4 * hop;
  }
  const flap = 0.25 * sin(TAU * takt * 2 * T) * (1 - hoch); // fast flapping while down
  p.aLx = p.aRx = lerp(-0.7, -2.7, hoch) - p.P * 0.6 + flap * k;
  p.aLz = d.armSpread + 0.25 + 0.35 * hoch;
  p.aRz = d.armSpread + 0.25 + 0.35 * hoch;
  p.eL = p.eR = -0.25 - 0.35 * hoch;
  p.aLy = p.aRy = 0.2;
  p.Hz = 0.04 * k * (1 - hoch);
  // head: shaking "no" and nodding into the swipe
  p.hx = 0.25 * (1 - hoch) - 0.15 * hoch;
  p.hy = (0.25 + 0.2 * k) * sin(TAU * 3.1 * T);
  p.hz = 0.08 * sin(TAU * 1.7 * T);
  p.roll = 0.06 * k * sin(TAU * 1.3 * T);
  a.kauen = 0.4 + 0.6 * (0.5 + 0.5 * sin(TAU * 4 * T)); // shouting
  return p;
}

// Daughter shaking a box / doll pram the cat sits in: squat, lean far forward, grip low
// (box ~0.1-0.35 m high, ~0.45 m in front) and shake with the whole body.
function kindSchuetteln(a, info) {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  const k = clamp(info.intensitaet ?? 1, 0, 1.6);
  const w = TAU * (5 + 3.5 * min(k, 1.5));
  const s = sin(w * T), c = cos(w * T);
  const ruck = sin(w * 0.5 * T + 0.7); // slower whole-body heave
  p.P = 0.78 + 0.06 * k * ruck;
  p.Hy = d.hipY * 0.8;
  p.Hz = -0.03 + 0.03 * k * s;
  for (const [side, fz] of [['L', 0.06], ['R', 0.0]]) {
    const r = ik(d, -p.Hy, fz - p.Hz);
    bein(p, side, r.th, r.kn, 0);
  }
  p.lLz = p.lRz = 0.2;
  p.Hy += 0.012 * k * abs(c);
  // arms reach down/forward to the rim and pump push-pull
  const greif = info.griffWinkel ?? -1.05; // world angle of the arms (- = forward)
  p.aLx = p.aRx = greif - p.P - 0.22 * k * s;
  p.aLz = d.armSpread - 0.12 + 0.1 * k * c;
  p.aRz = d.armSpread - 0.12 - 0.1 * k * c;
  p.eL = p.eR = -0.25 + 0.2 * k * s;
  p.roll = 0.12 * k * c;
  p.yaw = 0.08 * k * ruck;
  p.hx = -0.55 + 0.1 * k * s; // look at the cat
  p.hy = 0.15 * k * sin(w * 0.5 * T);
  p.hz = -p.roll * 1.2 + 0.08 * k * s;
  a.kauen = 0.3 + 0.5 * k * (0.5 + 0.5 * sin(TAU * 3 * T));
  return p;
}

Z.verscheuchen = (a, info) => {
  if (a.kind === 'tochter' && (info.haltung ?? 'stehen') === 'stehen') return kindVerscheuchen(a, info);
  const d = a.d;
  const p = haltung(a, info, 'stehen');
  const T = a.zeit;
  const k = info.intensitaet ?? 1;
  const w = TAU * 2.6;
  if ((info.haltung ?? 'stehen') === 'stehen') lehnen(a, p, 0.1);
  const f = 0.5 + 0.5 * sin(w * T);
  p.aLx = p.aRx = -0.85 - p.P * 0.5 - 0.12 * k * f;
  p.aLz = d.armSpread + 0.05;
  p.aRz = d.armSpread + 0.05;
  p.eL = p.eR = -0.35 - 0.95 * k * f;
  p.hx = 0.05;
  p.hy = 0.08 * sin(T * 1.3);
  return p;
};

Z.wegschieben = (a, info) => {
  const d = a.d;
  const p = haltung(a, info, 'sitzen');
  const T = a.zeit;
  const u = (T / 1.5) % 1;
  const rein = sstep(0.0, 0.3, u) * (1 - sstep(0.4, 0.6, u));
  const raus = sstep(0.38, 0.62, u) * (1 - sstep(0.75, 1.0, u));
  p.aRx = -0.55 - p.P - 0.25 * raus;
  p.aRz = d.armSpread - 0.3 * rein + 0.45 * raus;
  p.aRy = 0.25 * rein;
  p.eR = -1.25 * rein - 0.35 * raus - 0.5 * (1 - rein - raus);
  p.hx = 0.35;
  p.hy = -0.1 - 0.15 * raus;
  p.yaw = -0.06 * raus;
  return p;
};

function haendeInDieHueften(a, p) {
  const d = a.d;
  const kid = a.kind === 'tochter';
  p.aLx = p.aRx = 0.12 - p.P;
  p.aLz = p.aRz = kid ? 0.95 : 0.78;
  p.aLy = p.aRy = -0.35;
  p.eL = p.eR = -0.35;
  p.eLz = p.eRz = kid ? 2.0 : 1.95;
}

Z.genervt = (a, info) => {
  const p = stehen(a, info);
  const T = a.zeit;
  haendeInDieHueften(a, p);
  const env = 0.55 + 0.45 * sin(T * 0.9);
  p.hy = 0.28 * sin(TAU * 1.5 * T) * env;
  p.hz = 0.08;
  p.hx = 0.05;
  p.roll = 0.03;
  // tapping foot
  p.fR = -0.28 * max(0, sin(TAU * 2.4 * T));
  return p;
};

Z.wuetend = (a, info) => {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  p.P = 0.2;
  stampfen(a, p, 1.4, 1);
  p.lLz = p.lRz = 0.08;
  const pump = sin(TAU * 1.4 * T);
  p.aLx = -0.15 - p.P * 0.5 + 0.18 * pump;
  p.aRx = -0.15 - p.P * 0.5 - 0.18 * pump;
  p.aLz = p.aRz = d.armSpread + 0.22;
  p.eL = p.eR = -1.35;
  p.hx = -0.2;
  p.hy = 0.08 * sin(TAU * 0.7 * T);
  return p;
};

Z.wutanfall = (a, info) => {
  const d = a.d;
  const T = a.zeit;
  const k = info.intensitaet ?? 1;
  if (a.kind === 'tochter') {
    // on the floor on the back, kicking and flailing
    const p = liegen(a, info, { hoehe: 0 });
    const w = TAU * 2.3;
    p.P = -PI / 2 + 0.04 * sin(w * T);
    p.roll = 0.2 * k * sin(TAU * 0.9 * T);
    p.lLx = -0.55 - 0.55 * k * sin(w * T);
    p.lRx = -0.55 - 0.55 * k * sin(w * T + PI);
    p.kL = 0.5 + 0.7 * max(0, cos(w * T));
    p.kR = 0.5 + 0.7 * max(0, cos(w * T + PI));
    p.fL = p.fR = 0.2;
    p.lLz = p.lRz = 0.2;
    p.aLx = -1.3 - 1.0 * k * sin(w * 0.85 * T + 1);
    p.aRx = -1.3 - 1.0 * k * sin(w * 0.85 * T + 2.8);
    p.aLz = d.armSpread + 0.45 + 0.4 * sin(w * 1.1 * T);
    p.aRz = d.armSpread + 0.45 + 0.4 * sin(w * 1.1 * T + 1.9);
    p.eL = -0.4 - 0.4 * sin(w * T);
    p.eR = -0.4 - 0.4 * sin(w * T + 1.3);
    p.hy = 0.5 * sin(TAU * 1.2 * T);
    p.hx = 0.18;
    p.Hy += 0.015 * k * abs(sin(w * T));
    return p;
  }
  // mother: arms up in the air, stomping
  const p = grundPose(a);
  p.P = -0.04;
  stampfen(a, p, 1.9, 1.1);
  const w = TAU * 3;
  p.aLx = -2.65 + 0.2 * k * sin(w * T);
  p.aRx = -2.65 + 0.2 * k * sin(w * T + 1.6);
  p.aLz = p.aRz = 0.38;
  p.eL = -0.45 - 0.3 * sin(w * T);
  p.eR = -0.45 - 0.3 * sin(w * T + 1.6);
  p.hx = -0.25;
  p.hy = 0.15 * sin(TAU * 1.1 * T);
  return p;
};

Z.tragen = (a, info, dt) => {
  const d = a.d;
  const o = { ...(GEHEN[a.kind] ?? GEHEN.mutter), arme: 0 };
  const p = gehen(a, { ...info, speed: info.speed ?? 0.8 * o.vStandard }, dt, o);
  const kid = a.kind === 'tochter';
  p.aLx = p.aRx = (kid ? -0.75 : -0.55) - p.P;
  p.aLz = p.aRz = d.armSpread - (kid ? 0.25 : 0.14);
  p.eL = p.eR = kid ? -1.05 : -1.25;
  p.hx = 0.12;
  return p;
};

Z.rutschauto = (a, info) => {
  const d = a.d;
  const p = grundPose(a);
  const T = a.zeit;
  const h = info.sitzHoehe ?? 0.33;
  p.Hy = h + d.sitzOffset;
  const w = TAU * 1.1;
  p.P = 0.14 + 0.05 * sin(2 * w * T);
  for (const [side, off] of [['L', 0], ['R', PI]]) {
    const q = w * T + off;
    const fz = d.thigh * 0.6 + d.hipY * 0.35 * sin(q);
    const fy = 0.03 * max(0, cos(q)) * d.hipY * 3;
    const r = ik(d, -p.Hy + fy, fz);
    bein(p, side, r.th, r.gestreckt ? 0.12 : r.kn, 0);
  }
  p.lLz = p.lRz = 0.12;
  // hands on the steering wheel
  p.aLx = p.aRx = -0.95 - p.P;
  p.aLz = p.aRz = d.armSpread - 0.1;
  p.eL = p.eR = -0.7;
  p.hx = -0.05;
  p.hy = 0.08 * sin(T * 0.7);
  return p;
};

// Default face per state (used unless setGesicht() or info.gesicht says otherwise)
function standardGesicht(a, zustand) {
  const kid = a.kind === 'tochter';
  switch (zustand) {
    case 'schlafen': return 'schlafen';
    case 'aufwachen': return a.t < 1.3 ? 'erschrocken' : 'genervt';
    case 'fernsehen': case 'essen': case 'malen': case 'spielen': case 'buch':
    case 'klavier': case 'giessen': case 'rutschauto': return 'froh';
    case 'putzen': return 'ekel';
    case 'schuetteln': return kid ? 'wuetend' : 'genervt';
    case 'verscheuchen': return kid ? 'wuetend' : 'genervt';
    case 'wegschieben': case 'genervt': return 'genervt';
    case 'wuetend': return 'wuetend';
    case 'wutanfall': return kid ? 'weinen' : 'wuetend';
    default: return 'neutral';
  }
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------
export function animateNpc(npc, zustand, dt, info = {}) {
  const a = teile(npc);
  dt = clamp(dt || 0, 0, 0.1);
  if (!Z[zustand]) zustand = 'stehen';
  if (zustand !== a.zustand) {
    a.von = a.out ? { ...a.out } : null;
    a.blend = a.von ? 0 : 1;
    a.blendDauer = info.blendDauer ?? (zustand === 'aufwachen' ? 0.12 : 0.4);
    a.zustand = zustand;
    a.t = 0;
  } else {
    a.t += dt;
  }
  a.zeit += dt;
  a.kauen = 0;
  const ziel = Z[zustand](a, info, dt);
  let out = ziel;
  if (a.blend < 1 && a.von) {
    a.blend = min(1, a.blend + dt / a.blendDauer);
    const k = smooth(a.blend);
    out = {};
    for (const key of KEYS) out[key] = lerp(a.von[key], ziel[key], k);
  }
  a.out = out;
  anwenden(a, npc, out);

  let gesicht = a.manuell;
  if (info.gesicht) gesicht = info.gesicht;
  if (!gesicht) gesicht = info.autoGesicht === false ? a.gesichtZiel : standardGesicht(a, zustand);
  a.gesichtZiel = gesicht;
  gesichtUpdate(a, dt);
}

// ---------------------------------------------------------------------------
// Face
// ---------------------------------------------------------------------------
// brow: inner ends up (+) / down (-); lift: raise (m); lid: 0 open .. 1 closed;
// curve: mouth arc 1 smile .. -1 frown; open: mouth opening 0..1; w: mouth width;
// tear: crying drops; eye: eye size; tilt: mouth tilt; asym: own-left brow higher.
const FACE_KEYS = ['brow', 'lift', 'lid', 'curve', 'open', 'w', 'tear', 'eye', 'tilt', 'asym'];
const GESICHT = {
  neutral: { brow: 0, lift: 0, lid: 0.04, curve: 1, open: 0, w: 1, tear: 0, eye: 1, tilt: 0, asym: 0 },
  froh: { brow: -0.05, lift: 0.004, lid: 0, curve: 1.3, open: 0, w: 1.3, tear: 0, eye: 1, tilt: 0, asym: 0 },
  genervt: { brow: -0.22, lift: -0.002, lid: 0.48, curve: -0.4, open: 0, w: 0.9, tear: 0, eye: 1, tilt: 0.12, asym: 0.3 },
  wuetend: { brow: -0.6, lift: -0.003, lid: 0.22, curve: -1, open: 0.35, w: 1.1, tear: 0, eye: 1, tilt: 0, asym: 0 },
  weinen: { brow: 0.6, lift: 0.002, lid: 0.62, curve: -1, open: 0.95, w: 1.35, tear: 1, eye: 1, tilt: 0, asym: 0 },
  schlafen: { brow: 0.05, lift: -0.001, lid: 1, curve: 0.6, open: 0, w: 0.9, tear: 0, eye: 1, tilt: 0, asym: 0 },
  erschrocken: { brow: 0.45, lift: 0.006, lid: 0, curve: 0, open: 0.85, w: 0.72, tear: 0, eye: 1.18, tilt: 0, asym: 0 },
  ekel: { brow: -0.35, lift: -0.001, lid: 0.45, curve: -0.85, open: 0.3, w: 1.2, tear: 0, eye: 1, tilt: 0.25, asym: 0.45 },
};
const GESICHT_KIND = {
  neutral: { curve: 0, open: 0.75 },
  froh: { curve: 1.1, open: 0.95 },
  schlafen: { curve: 0, open: 0.22 },
  genervt: { open: 0.15 },
  wuetend: { open: 0.6 },
};

function gesichtZiel(a, name) {
  const base = GESICHT[name] ?? GESICHT.neutral;
  if (a.kind === 'tochter') return { ...base, ...(GESICHT_KIND[name] ?? {}) };
  return base;
}

/**
 * Set the face expression ('neutral','froh','genervt','wuetend','weinen','schlafen',
 * 'erschrocken','ekel'). It blends in over the next animateNpc() calls and stays until
 * setGesicht(npc, null) hands control back to the automatic per-state face.
 * sofort = true applies it immediately (also without animateNpc).
 */
export function setGesicht(npc, ausdruck, sofort = false) {
  const a = teile(npc);
  a.manuell = ausdruck && GESICHT[ausdruck] ? ausdruck : null;
  if (a.manuell) a.gesichtZiel = a.manuell;
  if (sofort) {
    a.gesicht = { ...gesichtZiel(a, a.gesichtZiel) };
    gesichtUpdate(a, 0);
  }
}

function gesichtUpdate(a, dt) {
  const ziel = gesichtZiel(a, a.gesichtZiel);
  if (!a.gesicht) a.gesicht = { ...ziel };
  const g = a.gesicht;
  const k = 1 - Math.exp(-dt * 9);
  for (const key of FACE_KEYS) g[key] = lerp(g[key], ziel[key], k);

  // blinking
  if (a.blinkT >= 0) {
    a.blinkT += dt;
    if (a.blinkT > 0.16) a.blinkT = -1;
  } else if ((a.blinkIn -= dt) <= 0) {
    a.blinkT = 0;
    a.blinkIn = 2 + Math.random() * 4;
  }
  const blink = a.blinkT >= 0 ? sin(PI * a.blinkT / 0.16) : 0;
  const zu = clamp(max(g.lid, blink), 0, 1);

  const f = a.face;
  for (const e of f.eyes) {
    if (e.ball && e.ballScale) e.ball.scale.set(e.ballScale.x * g.eye, e.ballScale.y * g.eye, e.ballScale.z);
    for (const gl of e.glints) gl.visible = zu < 0.55;
    if (e.lidSkin && e.lid) {
      const H = e.lid.userData.height ?? 0.04;
      e.lid.position.y = (e.lid.userData.topY ?? 0.02) * g.eye;
      e.lidSkin.visible = zu > 0.02;
      e.lidSkin.scale.y = max(1e-4, zu * H * g.eye);
      if (e.lash) {
        const restY = e.lash.userData.restY ?? 0;
        e.lash.position.y = lerp(restY, -H * 0.97 * g.eye, zu);
        e.lash.visible = !!e.lash.userData.always || zu > 0.35;
      }
    }
    if (e.tear) {
      e.tear.visible = g.tear > 0.5;
      if (e.tear.visible) {
        const u = (a.zeit * 1.1 + (e.s > 0 ? 0 : 0.45)) % 1;
        e.tear.position.y = e.tear.userData.restY - u * f.mouthSize * 2.2;
        e.tear.scale.setScalar(0.6 + 0.6 * sin(PI * u));
      }
    }
  }
  for (const b of f.brows) {
    if (!b.pivot) continue;
    const ang = g.brow + (b.s > 0 ? g.asym : -g.asym * 0.3);
    b.pivot.rotation.z = -b.s * ang;
    b.pivot.position.y = g.lift + (b.s > 0 ? g.asym * 0.003 : 0);
  }
  const ms = f.mouthSize;
  const open = clamp(g.open + (a.kauen ?? 0) * 0.5, 0, 1.2);
  if (f.smile) {
    const c = g.curve;
    f.smile.visible = abs(c) > 0.08;
    f.smile.scale.set(g.w, (c < 0 ? -1 : 1) * max(abs(c), 0.22), 1);
    // smile below an open mouth, frown above it
    f.smile.position.y = (c >= 0 ? -1 : 1) * open * ms * 0.55;
    f.smile.rotation.z = g.tilt;
  }
  if (f.open) {
    f.open.visible = open > 0.04;
    f.open.scale.set(g.w, max(1e-3, open), 1);
    f.open.rotation.z = g.tilt;
  }
}

/** World positions of both palms: { links, rechts } (Vector3, fresh objects or `ziel`). */
export function haendePosition(npc, ziel = null) {
  const a = teile(npc);
  const out = ziel ?? { links: new THREE.Vector3(), rechts: new THREE.Vector3() };
  if (a.handL) a.handL.getWorldPosition(out.links); else npc.getWorldPosition(out.links);
  if (a.handR) a.handR.getWorldPosition(out.rechts); else npc.getWorldPosition(out.rechts);
  return out;
}
