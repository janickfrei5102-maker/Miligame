// Procedural animation for Mili (the cat from mili.js).
//
//   import { animateMili, MILI_ZUSTAENDE } from './mili-anim.js';
//   animateMili(mili, 'laufen', dt, { speed: 0.8 });   // every frame
//
// Only child parts are animated (body, neck, head, legs, tail, eyes, ears).
// The root group's position / rotation stay untouched (the game owns them).
// Origin stays on the floor; the cat faces +Z. State changes blend smoothly:
// every state produces a full pose, and poses are mixed with weights that
// fade in/out over ~0.25 s.

import * as THREE from 'three';
import { MILI_SIT_BODY, MILI_TAIL_BONES } from './mili.js';

export const MILI_ZUSTAENDE = [
  'sitzen', 'stehen', 'laufen', 'rennen', 'sprung', 'landen', 'schlafen', 'liegen',
  'anschmiegen', 'pfote', 'festkrallen', 'kacken', 'starren', 'entsetzt', 'zoomies', 'getragen',
];

const NB = MILI_TAIL_BONES + 1;
const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// ---------------------------------------------------------------------------
// Poses. Angles of legs are "world" swing angles measured from straight down,
// positive = toward +Z (forward). The rig converts them using the body pitch,
// so a leg angle of 0 always points at the floor regardless of body pitch.
//   front legs: [upper, forearm, paw]      hind legs: [thigh, tibia, metatarsus, paw]
// P = body pitch (0 = spine vertical, PI/2 = spine horizontal pointing +Z).
// ---------------------------------------------------------------------------
const SIT_FRONT = [0.133, 0.133, 0];
const SIT_HIND = [1.5, -1.24, 1.45, 0];
const STAND = { by: 0.199, bz: -0.16, P: 1.37 };
const STAND_FRONT = [-0.35, 0.35, 0];
const STAND_HIND = [0.5, -0.6, 0.1, 0];

function sitTail(t, swish = 1) {
  const tx = new Array(NB).fill(0);
  const ty = new Array(NB).fill(-0.34);
  tx[0] = -0.5; ty[0] = -1.35; tx[1] = 0.48; ty[1] = 0;
  for (let k = 5; k < NB; k++) ty[k] += swish * 0.16 * Math.sin(t * 1.4 - k * 0.6) * ((k - 4) / 6);
  return { tx, ty };
}

function upTail(t, up = 1.25, sway = 0.06, tipCurl = 0.35) {
  // Root leaves the body diagonally, the tail then bends upward gradually
  // (more bend for a higher tail) and ends in a small forward hook.
  const tx = new Array(NB).fill(0.03 + 0.07 * clamp01(up / 1.3));
  const ty = new Array(NB).fill(0);
  tx[0] = up * 0.62;
  for (let k = 1; k < NB; k++) ty[k] = sway * Math.sin(t * 1.3 - k * 0.45);
  for (let k = NB - 3; k < NB; k++) tx[k] = tipCurl;
  return { tx, ty };
}

function basePose() {
  return {
    bx: 0, by: MILI_SIT_BODY.y, bz: MILI_SIT_BODY.z, P: MILI_SIT_BODY.pitch, roll: 0, sway: 0,
    puff: 1, morph: 0,
    neck: MILI_SIT_BODY.pitch, headUp: 0, headYaw: 0, headRoll: 0,
    fl: SIT_FRONT.slice(), fr: SIT_FRONT.slice(), hl: SIT_HIND.slice(), hr: SIT_HIND.slice(),
    flS: 0, frS: 0, hlS: 0, hrS: 0,
    tx: sitTail(0).tx, ty: sitTail(0).ty, tailPuff: 1,
    earBack: 0, earFwd: 0, lid: 0, eye: 1, pupil: 1, mouth: 0,
  };
}

function standPose(t) {
  const p = basePose();
  Object.assign(p, STAND, { morph: 1, neck: 0.75 });
  p.fl = STAND_FRONT.slice(); p.fr = STAND_FRONT.slice();
  p.hl = STAND_HIND.slice(); p.hr = STAND_HIND.slice();
  Object.assign(p, upTail(t));
  return p;
}

function idleLook(t) {
  return 0.32 * (Math.sin(t * 0.23) * Math.sin(t * 0.41 + 1.0) + 0.4 * Math.sin(t * 0.67));
}

// Walk / run leg cycle on top of a standing pose.
function legCycle(p, phase, offsets, A, lift, frontHigh = 0) {
  const legs = [['hl', offsets[0]], ['fl', offsets[1]], ['hr', offsets[2]], ['fr', offsets[3]]];
  for (const [key, off] of legs) {
    const th = TAU * (phase + off);
    const s = Math.sin(th);
    const sw = Math.max(0, Math.cos(th)); // swing (leg travelling forward, lifted)
    if (key[0] === 'f') {
      // frontHigh: Mili's "marching" habit of lifting the front paws too high
      const a1 = STAND_FRONT[0] + 0.2 + A * s + frontHigh * 0.6 * sw;
      const a2 = STAND_FRONT[1] - 0.2 + A * s - lift * 1.2 * sw - frontHigh * 0.5 * sw;
      p[key] = [a1, a2, a2 * 0.6 - lift * 0.4 * sw];
    } else {
      const h1 = STAND_HIND[0] + A * s;
      const h2 = STAND_HIND[1] + A * 0.5 * s - lift * 0.7 * sw;
      const h3 = STAND_HIND[2] + A * 0.6 * s + lift * 0.5 * sw;
      p[key] = [h1, h2, h3, h3 * 0.5];
    }
  }
}

const POSES = {
  sitzen(t) {
    const p = basePose();
    p.headYaw = idleLook(t);
    p.headUp = 0.05 * Math.sin(t * 0.31);
    p.puff = 1 + 0.01 * Math.sin(t * 2.2);
    Object.assign(p, sitTail(t));
    return p;
  },

  stehen(t) {
    const p = standPose(t);
    p.headYaw = idleLook(t) * 0.8;
    p.puff = 1 + 0.01 * Math.sin(t * 2.2);
    return p;
  },

  laufen(t, A) {
    // Mili's own gait: a sad, clumsy little hop-march ("tapsig"). With every
    // front step the paw is pulled up very high (elbow well above the shoulder,
    // paw near chin height) while the chest hops up; the paw is then put down
    // deliberately and the front body lands with a soft bump. Head low-ish and
    // bobbing, tail drooping, small body sway. Hind legs walk normally.
    const p = standPose(t);
    const sp = A.speed;
    const ph = A.walkPhase;
    const amp = 0.24 + 0.08 * Math.min(sp, 1.5);
    legCycle(p, ph, [0, 0.25, 0.5, 0.75], amp, 0.45); // hind legs (front overwritten below)
    const SW = 0.5; // swing share of the cycle: one front paw is always up
    let hop = 0;
    let bump = 0;
    for (const [key, off, sKey] of [['fl', 0.25, 'flS'], ['fr', 0.75, 'frS']]) {
      const u = (ph + off) % 1;
      if (u < SW) {
        const s = u / SW;
        const lift = Math.sin(Math.PI * s);
        const reach = THREE.MathUtils.smoothstep(s, 0, 1);
        // upper arm swings forward and far UP (elbow above the shoulder line)
        const a1 = -0.5 + 1.0 * reach + 2.2 * lift;
        const a2 = a1 + 0.2 - 1.45 * lift; // forearm angled forward-down -> paw near chin
        p[key] = [a1, a2, a2 - 0.9 * lift]; // toes droop while the paw is in the air
        p[sKey] = 0.32 * lift; // paw goes up beside the face, not through it
        hop = Math.max(hop, Math.sin(Math.PI * Math.min(1, s * 1.1)));
      } else {
        const s = (u - SW) / (1 - SW);
        const a1 = 0.5 - 1.0 * s;
        // deliberate placement: paw lands flat, slight "stomp" at contact
        const stomp = Math.exp(-s * 14);
        bump = Math.max(bump, stomp);
        p[key] = [a1, a1 + 0.2 - 0.15 * (1 - s) + 0.1 * stomp, 0];
      }
    }
    const th = TAU * ph;
    // little hop of the front body with each front step, soft bump on landing
    p.P = STAND.P - 0.2 * hop + 0.04 * bump;
    p.by += 0.02 * hop - 0.01 * bump - 0.004;
    p.roll = 0.07 * Math.sin(th + 0.4);
    p.sway = 0.05 * Math.sin(th);
    p.neck = 1.1;
    p.headUp = -0.12 - 0.12 * bump + 0.04 * hop;
    p.headRoll = 0.06 * Math.sin(th);
    p.earBack = 0.15;
    p.lid = 0.22;
    const tx = new Array(NB).fill(0.035);
    const ty = new Array(NB).fill(0);
    tx[0] = -0.6; // drooping tail, low behind her
    for (let k = 1; k < NB; k++) ty[k] = 0.07 * Math.sin(th - k * 0.45);
    Object.assign(p, { tx, ty });
    return p;
  },

  rennen(t, A) {
    const p = standPose(t);
    const ph = A.gallopPhase;
    legCycle(p, ph, [0.5, 0.0, 0.58, 0.08], 0.75, 0.9, 0.55);
    const th = TAU * ph;
    p.P = STAND.P + 0.13 * Math.sin(th + 0.6);
    p.by = STAND.by + 0.015 * Math.abs(Math.sin(th));
    p.neck = 0.95;
    p.headUp = 0.1 * Math.sin(th);
    p.earBack = 0.4;
    const tl = upTail(t, 0.35, 0.05, 0.1);
    for (let k = 1; k < NB; k++) tl.tx[k] += 0.08 * Math.sin(th - k * 0.5);
    Object.assign(p, tl);
    return p;
  },

  sprung(t, A) {
    const vy = A.vy;
    const k = clamp01(0.5 + vy / 3); // 1 = rising, 0 = falling
    const p = standPose(t);
    const mix = (a, b) => a * k + b * (1 - k);
    p.P = mix(1.12, 1.45);
    p.by = STAND.by + 0.01;
    p.fl = [mix(1.25, 0.75), mix(1.35, 0.35), mix(1.0, 0.1)];
    p.fr = [mix(1.2, 0.7), mix(1.3, 0.3), mix(1.0, 0.1)];
    p.hl = [mix(-0.75, 0.95), mix(-0.95, -0.4), mix(-0.6, 0.45), mix(-0.3, 0.2)];
    p.hr = p.hl.slice();
    p.neck = mix(0.75, 0.95);
    p.headUp = mix(0.25, -0.15);
    p.earBack = mix(0.3, 0.1);
    p.eye = mix(1.05, 1.15);
    const tl = upTail(t, mix(0.25, 0.75), 0.02, 0.1);
    Object.assign(p, tl);
    return p;
  },

  landen(t) {
    const p = standPose(t);
    p.by = STAND.by - 0.045;
    p.P = 1.45;
    p.fl = [-0.7, 0.8, 0]; p.fr = [-0.7, 0.8, 0];
    p.hl = [1.0, -1.15, 0.45, 0]; p.hr = [1.0, -1.15, 0.45, 0];
    p.flS = 0.12; p.frS = 0.12;
    p.puff = 1.06;
    p.neck = 1.0;
    p.headUp = -0.1;
    p.earBack = 0.25;
    p.lid = 0.25;
    Object.assign(p, upTail(t, 0.6, 0.02, 0.2));
    return p;
  },

  schlafen(t) {
    // Curled up on the belly: paws tucked, chin resting low and turned toward
    // the tail, which wraps around the front.
    const p = basePose();
    Object.assign(p, {
      by: 0.055, bz: -0.13, P: Math.PI / 2, roll: 0.3, sway: 0.25, morph: 1,
      neck: 1.45, headUp: -0.35, headYaw: 0.55, headRoll: 0.35,
      fl: [1.45, -1.35, -1.2], fr: [1.45, -1.35, -1.2],
      hl: [1.55, -1.45, 1.5, 1.5], hr: [1.55, -1.45, 1.5, 1.5], hlS: 0.15, hrS: 0.15,
      lid: 1, earBack: 0.15,
    });
    p.puff = 1 + 0.03 * Math.sin(t * 1.6);
    const tx = new Array(NB).fill(0);
    const ty = new Array(NB).fill(0.3);
    // drop from the back to the floor, then curl flat around the body
    tx[0] = -1.4; tx[1] = 0.0; tx[2] = 0.7; tx[3] = 0.7; ty[0] = 1.1; ty[1] = 0; ty[2] = 0;
    for (let k = NB - 3; k < NB; k++) ty[k] = 0.3 + 0.06 * Math.sin(t * 0.8);
    Object.assign(p, { tx, ty });
    return p;
  },

  liegen(t) {
    const p = basePose();
    Object.assign(p, {
      by: 0.062, bz: -0.13, P: Math.PI / 2, roll: 1.35, morph: 1,
      neck: 1.2, headUp: 0.1, headYaw: 0.0, headRoll: -0.9,
      fl: [0.7, 0.9, 0.3], fr: [0.45, 0.8, 0.3],
      hl: [0.6, -0.1, 0.35, 0.2], hr: [0.35, -0.2, 0.3, 0.2],
      lid: 0.45,
    });
    p.puff = 1 + 0.015 * Math.sin(t * 1.9);
    const tx = new Array(NB).fill(0);
    const ty = new Array(NB).fill(0);
    tx[0] = -1.2; tx[1] = 0.6; tx[2] = 0.6;
    for (let k = 3; k < NB; k++) ty[k] = 0.05 + 0.08 * Math.sin(t * 0.9 - k * 0.5);
    Object.assign(p, { tx, ty });
    return p;
  },

  anschmiegen(t) {
    const p = standPose(t);
    const w = Math.sin(t * 2.4);
    p.roll = 0.16 * w;
    p.sway = 0.1 * w;
    p.bz += 0.01 * w;
    p.neck = 1.05;
    p.headUp = -0.05 + 0.08 * Math.sin(t * 2.4 + 0.6);
    p.headRoll = 0.35 * Math.sin(t * 2.4 + 0.4);
    p.headYaw = 0.2 * w;
    p.lid = 0.65;
    p.earBack = 0.2;
    const tl = upTail(t, 1.45, 0.0, 0.15);
    for (let k = NB - 4; k < NB; k++) tl.ty[k] = 0.05 * Math.sin(t * 28 + k * 1.3);
    Object.assign(p, tl);
    return p;
  },

  pfote(t, A) {
    const p = basePose();
    const u = (t * 1.3) % 1;
    const s = Math.pow(Math.sin(Math.PI * u), 2);
    p.P = 0.2;
    p.neck = 0.45;
    p.headUp = -0.35;
    p.headYaw = -0.1;
    p.fr = [SIT_FRONT[0] + 1.35 * s, SIT_FRONT[1] + 1.55 * s, 0.8 * s];
    p.frS = 0.08 * s;
    p.roll = -0.05 * s;
    p.earFwd = 0.6;
    p.eye = 1.08;
    p.pupil = 1.25;
    Object.assign(p, sitTail(t, 2));
    return p;
  },

  festkrallen(t) {
    const p = standPose(t);
    p.by = 0.125;
    p.P = 1.48;
    p.fl = [-0.55, 0.85, 0]; p.fr = [-0.55, 0.85, 0];
    p.flS = 0.5; p.frS = 0.5;
    p.hl = [1.15, -1.3, 0.55, 0]; p.hr = [1.15, -1.3, 0.55, 0];
    p.hlS = 0.35; p.hrS = 0.35;
    p.bx = 0.004 * Math.sin(t * 47);
    p.roll = 0.05 * Math.sin(t * 39);
    p.sway = 0.03 * Math.sin(t * 43);
    p.neck = 1.15;
    p.headUp = 0.25;
    p.eye = 1.3;
    p.pupil = 1.4;
    p.earBack = 0.65;
    p.puff = 1.06;
    const tx = new Array(NB).fill(0.05);
    const ty = new Array(NB).fill(-0.2);
    tx[0] = -0.4; ty[0] = -0.5;
    for (let k = 1; k < NB; k++) ty[k] += 0.04 * Math.sin(t * 31 + k);
    Object.assign(p, { tx, ty });
    return p;
  },

  kacken(t) {
    const p = basePose();
    const tr = 0.006 * Math.sin(t * 30);
    Object.assign(p, {
      by: 0.085, bz: -0.035, P: 0.6, morph: 0.5,
      fl: [0.35, 0.35, 0], fr: [0.35, 0.35, 0],
      hl: [1.35, -1.25, 1.2, 0], hr: [1.35, -1.25, 1.2, 0], hlS: 0.15, hrS: 0.15,
      neck: 0.45, headUp: 0.15, lid: 0.55, earBack: 0.35, eye: 0.95,
    });
    p.roll = tr;
    const tx = new Array(NB).fill(-0.04);
    const ty = new Array(NB).fill(0);
    tx[0] = 0.75;
    for (let k = 1; k < NB; k++) ty[k] = 0.03 * Math.sin(t * 2 - k * 0.4);
    Object.assign(p, { tx, ty });
    return p;
  },

  starren(t) {
    const p = basePose();
    p.headUp = 0.4;
    p.headYaw = 0.08 * Math.sin(t * 0.5);
    p.earFwd = 1;
    p.pupil = 1.3;
    p.eye = 1.05;
    const tl = sitTail(t, 0.3);
    const flick = Math.pow(Math.max(0, Math.sin(t * 0.9)), 4) * 0.7;
    for (let k = NB - 4; k < NB; k++) tl.ty[k] += flick * Math.sin(t * 9 - k * 0.8);
    Object.assign(p, tl);
    return p;
  },

  entsetzt(t) {
    const p = standPose(t);
    p.by = 0.215;
    p.P = 1.3;
    p.fl = [-0.1, 0.1, 0]; p.fr = [-0.1, 0.1, 0];
    p.hl = [0.35, -0.3, 0.05, 0]; p.hr = [0.35, -0.3, 0.05, 0];
    p.flS = 0.1; p.frS = 0.1; p.hlS = 0.1; p.hrS = 0.1;
    p.puff = 1.15;
    p.neck = 0.9;
    p.headUp = 0.05;
    p.earBack = 1;
    p.eye = 1.35;
    p.pupil = 1.45;
    p.mouth = 1;
    p.bx = 0.002 * Math.sin(t * 50);
    const tl = upTail(t, 1.3, 0.015, 0.05);
    tl.tailPuff = 1.8;
    Object.assign(p, tl);
    return p;
  },

  zoomies(t, A) {
    const p = standPose(t);
    const ph = A.gallopPhase;
    legCycle(p, ph, [0.5, 0.0, 0.6, 0.1], 0.95, 1.0);
    const th = TAU * ph;
    p.P = STAND.P + 0.18 * Math.sin(th + 0.6);
    p.by = STAND.by + 0.022 * Math.abs(Math.sin(th));
    p.roll = 0.08 * Math.sin(th * 0.5);
    p.neck = 1.0;
    p.headUp = 0.12 * Math.sin(th);
    p.headRoll = 0.2 * Math.sin(t * 7);
    p.earBack = 1;
    p.eye = 1.25;
    p.pupil = 1.55;
    p.puff = 1.05;
    const tx = new Array(NB).fill(0.05);
    const ty = new Array(NB).fill(0);
    tx[0] = 0.6;
    for (let k = 1; k < NB; k++) ty[k] = 0.35 * Math.sin(t * 9 - k * 0.7);
    Object.assign(p, { tx, ty });
    return p;
  },

  getragen(t) {
    const p = basePose();
    const sw = Math.sin(t * 2.2);
    Object.assign(p, {
      by: 0.23, bz: -0.02, P: 0.0, morph: 0.6, sway: 0.07 * sw, roll: 0.05 * Math.sin(t * 1.7),
      fl: [0.3, 0.2, 0.4], fr: [0.3, 0.2, 0.4], flS: 0.06, frS: 0.06,
      hl: [0.2, -0.05, 0.15, 0.6], hr: [0.2, -0.05, 0.15, 0.6],
      neck: 0.05, headUp: 0.05, headYaw: 0.15 * Math.sin(t * 0.6),
      earBack: 0.4, lid: 0.25,
    });
    const tx = new Array(NB).fill(0.03);
    const ty = new Array(NB).fill(0);
    tx[0] = -1.45;
    for (let k = 1; k < NB; k++) ty[k] = 0.1 * Math.sin(t * 2.2 - k * 0.4);
    Object.assign(p, { tx, ty });
    return p;
  },
};

// ---------------------------------------------------------------------------
// Rig access + per-mili animation state
// ---------------------------------------------------------------------------
function getState(mili) {
  if (mili.userData.miliAnim) return mili.userData.miliAnim;
  const n = (name) => mili.getObjectByName(name);
  const rig = {
    body: n('body'), bodyFur: n('bodyFur'), torso: n('torso'), neck: n('neck'), head: n('head'),
    tail: n('tail'),
    tailBones: Array.from({ length: NB }, (_, i) => n('tailBone' + i)),
    eyes: [n('eyeLeft'), n('eyeRight')],
    lids: [n('lidLeft'), n('lidRight')],
    ears: [n('earLeft'), n('earRight')],
    mouth: n('mouth'),
    pupils: [],
    legs: {},
  };
  mili.traverse((o) => { if (o.name === 'pupil') rig.pupils.push(o); });
  rig.pupilBase = rig.pupils.map((o) => o.scale.clone());
  rig.mouthBase = rig.mouth ? rig.mouth.scale.clone() : null;
  for (const side of ['Left', 'Right']) {
    const f = 'legFront' + side;
    const h = 'legBack' + side;
    rig.legs[f] = [n(f), n(f + 'Elbow'), n(f + 'Paw')];
    rig.legs[h] = [n(h), n(h + 'Knee'), n(h + 'Hock'), n(h + 'Paw')];
  }
  const A = {
    rig,
    t: Math.random() * 100,
    weights: { sitzen: 1 },
    walkPhase: 0,
    gallopPhase: 0,
    speed: 0,
    vy: 0,
    blinkIn: 1 + Math.random() * 3,
    blinkT: 1,
    pose: null,
  };
  mili.userData.miliAnim = A;
  return A;
}

function blendInto(out, p, w) {
  for (const key in p) {
    const v = p[key];
    if (Array.isArray(v)) {
      if (!out[key]) out[key] = new Array(v.length).fill(0);
      for (let i = 0; i < v.length; i++) out[key][i] += v[i] * w;
    } else {
      out[key] = (out[key] || 0) + v * w;
    }
  }
}

function applyFrontLeg(chain, a, P, spread) {
  const [leg, elbow, paw] = chain;
  leg.rotation.set(-a[0] - P, 0, spread);
  elbow.rotation.x = -(a[1] - a[0]);
  paw.rotation.x = -(a[2] - a[1]);
}

function applyHindLeg(chain, a, P, spread) {
  const [leg, knee, hock, paw] = chain;
  leg.rotation.set(-a[0] - P, 0, spread);
  knee.rotation.x = -(a[1] - a[0]);
  hock.rotation.x = -(a[2] - a[1]);
  paw.rotation.x = -(a[3] - a[2]);
}

/**
 * Animate Mili for one frame.
 * @param {THREE.Group} mili   group from createMili()
 * @param {string} zustand     one of MILI_ZUSTAENDE
 * @param {number} dt          frame time in seconds
 * @param {{speed?:number, vy?:number}} info
 */
export function animateMili(mili, zustand, dt, info = {}) {
  const A = getState(mili);
  const R = A.rig;
  dt = Math.min(Math.max(dt || 0, 0), 0.1);
  A.t += dt;
  const t = A.t;
  if (!POSES[zustand]) zustand = 'sitzen';

  // Inputs (smoothed a little so sudden speed changes do not jerk the cycle)
  const sp = info.speed ?? (zustand === 'rennen' ? 3 : zustand === 'zoomies' ? 4 : 0.6);
  A.speed += (sp - A.speed) * (1 - Math.exp(-dt * 6));
  A.vy = info.vy ?? A.vy;
  // plodding cadence: ~1.7 gait cycles/s at the game walk speed of 1.0 m/s
  const walkHz = Math.min(2.4, 0.7 + 1.0 * Math.abs(A.speed));
  const gallopHz = Math.min(4.2, 1.9 + 0.35 * Math.abs(A.speed)) * (zustand === 'zoomies' ? 1.25 : 1);
  A.walkPhase = (A.walkPhase + dt * walkHz) % 1;
  A.gallopPhase = (A.gallopPhase + dt * gallopHz) % 1;

  // State weights: fade the active state in, all others out
  const W = A.weights;
  if (!(zustand in W)) W[zustand] = 0;
  const fast = zustand === 'landen' || zustand === 'sprung' ? 14 : 7;
  const rate = 1 - Math.exp(-dt * fast);
  let sum = 0;
  for (const s in W) {
    W[s] += ((s === zustand ? 1 : 0) - W[s]) * rate;
    if (W[s] < 0.002 && s !== zustand) delete W[s];
    else sum += W[s];
  }

  const pose = {};
  for (const s in W) blendInto(pose, POSES[s](t, A), W[s] / sum);

  // Random blinking
  A.blinkIn -= dt;
  if (A.blinkIn <= 0) {
    A.blinkT = 0;
    A.blinkIn = 2 + Math.random() * 4;
  }
  A.blinkT += dt;
  const blink = A.blinkT < 0.16 ? Math.sin(Math.PI * A.blinkT / 0.16) : 0;

  // ---- apply ----
  const P = pose.P;
  R.body.position.set(pose.bx, pose.by, pose.bz);
  R.body.rotation.set(P, pose.roll, pose.sway);
  R.bodyFur.scale.set(pose.puff, 1, pose.puff);
  if (R.torso.morphTargetInfluences) R.torso.morphTargetInfluences[0] = clamp01(pose.morph);

  R.neck.rotation.x = pose.neck - P;
  R.head.rotation.set(-pose.headUp - pose.neck, pose.headYaw, pose.headRoll);

  applyFrontLeg(R.legs.legFrontLeft, pose.fl, P, pose.flS);
  applyFrontLeg(R.legs.legFrontRight, pose.fr, P, -pose.frS);
  applyHindLeg(R.legs.legBackLeft, pose.hl, P, pose.hlS);
  applyHindLeg(R.legs.legBackRight, pose.hr, P, -pose.hrS);

  // Tail root is kept world-aligned (cancels body pitch/roll/sway), so tail
  // poses are independent of the body orientation. Bones use YXZ order:
  // yaw (ty) is applied around the up axis of the parent, then pitch (tx).
  R.tail.quaternion.copy(R.body.quaternion).invert();
  for (let i = 0; i < NB; i++) R.tailBones[i].rotation.set(pose.tx[i], pose.ty[i], 0, 'YXZ');
  R.tailBones[0].scale.set(pose.tailPuff, pose.tailPuff, 1);

  const lid = clamp01(Math.max(pose.lid, blink));
  for (const l of R.lids) {
    l.rotation.x = -1.5 + lid * 2.95;
    l.visible = lid > 0.02;
  }
  for (const e of R.eyes) e.scale.setScalar(pose.eye);
  R.pupils.forEach((pu, i) => {
    const b = R.pupilBase[i];
    pu.scale.set(b.x * pose.pupil, b.y * pose.pupil, b.z);
  });
  R.ears.forEach((ear, i) => {
    const s = i === 0 ? 1 : -1;
    const b = ear.userData.baseRotation;
    ear.rotation.set(
      b.x - 0.75 * pose.earBack + 0.25 * pose.earFwd,
      b.y + s * 0.5 * pose.earBack - s * 0.15 * pose.earFwd,
      b.z - s * 0.85 * pose.earBack,
    );
  });
  if (R.mouth) R.mouth.scale.set(R.mouthBase.x * (1 + 0.4 * pose.mouth), R.mouthBase.y * (1 + 1.3 * pose.mouth), R.mouthBase.z);

  A.pose = pose;
}

export default animateMili;
