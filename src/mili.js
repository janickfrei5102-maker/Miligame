// Mili - the cat character, built only from primitive geometries.
// Units: meters. Y is up, the cat faces +Z. Sitting pose, origin on the floor
// between the front paws. Total height ~0.42 m (ear tips).
//
// Usage:
//   import { createMili } from './mili.js';
//   const mili = createMili();
//   scene.add(mili);
//   mili.getObjectByName('head').rotation.y = 0.3; // animate head
//   mili.getObjectByName('tail').rotation.y = 0.1; // animate tail

import * as THREE from 'three';

const COLORS = {
  fur: 0xf0d8bc,
  white: 0xfbf1e4,
  stripe: 0xa8846a,
  earOuterTip: 0xb48f74,
  earInner: 0xefb3ab,
  iris: 0xbfe5cb,
  pupil: 0x1a1512,
  nose: 0xe79c98,
  mouth: 0x6b3f3c,
  whisker: 0xffffff,
  tail: 0xc4a283,
  tailRing: 0x8a6a55,
  tailTip: 0x2e2420,
};

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75,
    metalness: 0,
    ...opts,
  });
}

function mesh(geometry, material, name) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

// Ellipsoid helpers for placing features on the head surface.
const HEAD_R = 0.085;
const HEAD_SCALE = new THREE.Vector3(1.04, 0.96, 1.02);

// yaw: rotation around Y (0 = straight forward, + = toward +X)
// pitch: elevation (0 = equator, + = up)
function headDir(yaw, pitch) {
  return new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
}

function headSurface(yaw, pitch, lift = 0) {
  const d = headDir(yaw, pitch);
  const p = new THREE.Vector3(
    d.x * HEAD_R * HEAD_SCALE.x,
    d.y * HEAD_R * HEAD_SCALE.y,
    d.z * HEAD_R * HEAD_SCALE.z,
  );
  // ellipsoid normal
  const n = new THREE.Vector3(
    p.x / (HEAD_SCALE.x * HEAD_SCALE.x),
    p.y / (HEAD_SCALE.y * HEAD_SCALE.y),
    p.z / (HEAD_SCALE.z * HEAD_SCALE.z),
  ).normalize();
  p.addScaledVector(n, lift);
  return { p, n };
}

function orientTo(obj, normal) {
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
}

// Cone with vertex-color gradient from base color to tip color.
function gradientCone(radius, height, baseColor, tipColor, start = 0.35) {
  const g = new THREE.ConeGeometry(radius, height, 24, 6);
  const pos = g.attributes.position;
  const colors = [];
  const a = new THREE.Color(baseColor);
  const b = new THREE.Color(tipColor);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + height / 2) / height; // 0 base .. 1 tip
    const k = THREE.MathUtils.smoothstep(t, start, 1.0);
    c.copy(a).lerp(b, k);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

function buildBody(group) {
  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);

  // Main body: one smooth, slim lathe column (gently tapering toward the neck)
  const profile = [
    [0.0, 0.0], [0.04, 0.004], [0.06, 0.022], [0.068, 0.055], [0.068, 0.095],
    [0.062, 0.145], [0.054, 0.195], [0.046, 0.245], [0.04, 0.285], [0.035, 0.315], [0.0, 0.33],
  ];
  const curve2 = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const lathePts = curve2.getPoints(48);
  lathePts[0].set(0, 0);
  lathePts[lathePts.length - 1].x = 0;
  const torso = mesh(new THREE.LatheGeometry(lathePts, 48), fur, 'torso');
  torso.scale.set(1.0, 1.0, 1.05);
  torso.position.set(0, 0.008, -0.03);
  torso.rotation.x = 0.1; // lean the chest slightly forward
  group.add(torso);

  // Slender neck connecting chest and head
  const neck = mesh(new THREE.CapsuleGeometry(0.034, 0.05, 8, 20), fur, 'neck');
  neck.position.set(0, 0.29, 0.008);
  neck.rotation.x = 0.25;
  group.add(neck);

  // Haunches (folded hind legs), only slightly visible
  for (const s of [-1, 1]) {
    const h = mesh(new THREE.SphereGeometry(0.046, 28, 20), fur, 'haunch');
    h.scale.set(0.55, 0.88, 1.12);
    h.position.set(s * 0.05, 0.046, -0.03);
    group.add(h);
    // hind foot peeking out beside the front legs
    const f = mesh(new THREE.SphereGeometry(0.017, 20, 14), white, 'hindPaw');
    f.scale.set(0.9, 0.6, 1.6);
    f.position.set(s * 0.054, 0.01, 0.022);
    group.add(f);
  }

  // White chest / bib (narrow)
  const bib = mesh(new THREE.SphereGeometry(0.04, 28, 20), white, 'chest');
  bib.scale.set(0.9, 1.9, 0.6);
  bib.position.set(0, 0.215, 0.034);
  bib.rotation.x = 0.15;
  group.add(bib);

  const belly = mesh(new THREE.SphereGeometry(0.034, 24, 16), white, 'belly');
  belly.scale.set(1.0, 1.2, 0.6);
  belly.position.set(0, 0.075, 0.032);
  group.add(belly);

  // Front legs: thin, straight, upright, side by side
  for (const s of [-1, 1]) {
    const leg = mesh(new THREE.CapsuleGeometry(0.0145, 0.17, 8, 16), fur, 'frontLeg');
    leg.position.set(s * 0.02, 0.1, 0.041);
    leg.rotation.x = -0.1; // top tucked into the chest, paw forward
    group.add(leg);
    // white "sock" on the lower front leg
    const sock = mesh(new THREE.CapsuleGeometry(0.0148, 0.035, 8, 16), white, 'frontSock');
    sock.position.set(s * 0.02, 0.034, 0.048);
    sock.rotation.x = -0.1;
    group.add(sock);

    // Front paws: small neat ovals
    const paw = mesh(new THREE.SphereGeometry(0.0175, 24, 16), white, 'frontPaw');
    paw.scale.set(1.0, 0.62, 1.4);
    paw.position.set(s * 0.02, 0.011, 0.056);
    group.add(paw);
  }
}

function buildHead() {
  const head = new THREE.Group();
  head.name = 'head';
  // pivot roughly at the neck; head geometry sits above/in front of it
  head.position.set(0, 0.3, 0.03);

  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);
  const center = new THREE.Vector3(0, 0.025, 0.0); // head sphere center in head space

  const skull = mesh(new THREE.SphereGeometry(HEAD_R, 40, 32), fur, 'skull');
  skull.scale.copy(HEAD_SCALE);
  skull.position.copy(center);
  head.add(skull);

  // Cheek fluff
  for (const s of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.034, 24, 18), fur, 'cheek');
    cheek.scale.set(1.0, 0.85, 0.95);
    cheek.position.set(center.x + s * 0.044, center.y - 0.03, center.z + 0.034);
    head.add(cheek);
  }

  // Muzzle (two white pads) and chin
  for (const s of [-1, 1]) {
    const pad = mesh(new THREE.SphereGeometry(0.019, 20, 16), white, 'muzzle');
    pad.scale.set(1.0, 0.85, 0.9);
    pad.position.set(center.x + s * 0.0135, center.y - 0.035, center.z + 0.078);
    head.add(pad);
  }
  const chin = mesh(new THREE.SphereGeometry(0.02, 20, 14), white, 'chin');
  chin.scale.set(0.9, 0.7, 0.9);
  chin.position.set(center.x, center.y - 0.052, center.z + 0.064);
  head.add(chin);
  // white lower face blending into muzzle
  const face = mesh(new THREE.SphereGeometry(0.045, 24, 18), white, 'lowerFace');
  face.scale.set(0.95, 0.78, 0.8);
  face.position.set(center.x, center.y - 0.03, center.z + 0.045);
  head.add(face);

  // Nose: small pink rounded triangle (inverted cone)
  const noseMat = mat(COLORS.nose, { roughness: 0.55 });
  const nose = mesh(new THREE.ConeGeometry(0.0105, 0.012, 3), noseMat, 'nose');
  nose.rotation.set(Math.PI / 2 - 0.35, 0, Math.PI);
  nose.scale.set(1.0, 1.0, 0.55);
  nose.position.set(center.x, center.y - 0.017, center.z + 0.091);
  head.add(nose);
  const noseTip = mesh(new THREE.SphereGeometry(0.0065, 14, 10), noseMat, 'noseTip');
  noseTip.scale.set(1.5, 0.9, 0.9);
  noseTip.position.set(center.x, center.y - 0.0145, center.z + 0.0915);
  head.add(noseTip);

  // Small open mouth (astonished)
  const mouth = mesh(new THREE.SphereGeometry(0.0062, 14, 10), mat(COLORS.mouth), 'mouth');
  mouth.scale.set(1.0, 1.15, 0.5);
  mouth.position.set(center.x, center.y - 0.047, center.z + 0.079);
  head.add(mouth);

  // Eyes: big, pale mint, looking slightly upward
  const irisMat = mat(COLORS.iris, { roughness: 0.25, emissive: 0x0d2014, emissiveIntensity: 0.4 });
  const pupilMat = mat(COLORS.pupil, { roughness: 0.2 });
  const glintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0,
  });
  const lidMat = mat(COLORS.stripe);
  for (const s of [-1, 1]) {
    const { p, n } = headSurface(s * 0.43, 0.1, -0.006);
    const eye = new THREE.Group();
    eye.name = s < 0 ? 'eyeRight' : 'eyeLeft';
    eye.position.copy(p).add(center);
    orientTo(eye, n);
    head.add(eye);

    // thin dark rim around the eye
    const rim = mesh(new THREE.SphereGeometry(0.0235, 28, 20), lidMat, 'eyeRim');
    rim.scale.set(1.0, 1.08, 0.42);
    eye.add(rim);
    const iris = mesh(new THREE.SphereGeometry(0.0215, 28, 20), irisMat, 'iris');
    iris.scale.set(1.0, 1.08, 0.5);
    iris.position.z = 0.0015;
    eye.add(iris);
    // pupil shifted upward -> looking up; large-ish and round -> astonished
    const pupil = mesh(new THREE.SphereGeometry(0.0115, 20, 16), pupilMat, 'pupil');
    pupil.scale.set(0.85, 1.05, 0.35);
    pupil.position.set(-s * 0.001, 0.0045, 0.0097);
    eye.add(pupil);
    const glint = mesh(new THREE.SphereGeometry(0.0035, 12, 8), glintMat, 'eyeHighlight');
    glint.position.set(s * 0.005, 0.011, 0.0118);
    eye.add(glint);
    const glint2 = mesh(new THREE.SphereGeometry(0.0016, 10, 8), glintMat, 'eyeHighlight2');
    glint2.position.set(-s * 0.004, -0.003, 0.0118);
    eye.add(glint2);
  }

  // Ears: large and pointed; outside darker toward the tips, pink inside
  const earOuterMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  const earInnerMat = mat(COLORS.earInner, { roughness: 0.8 });
  const earOuterGeo = gradientCone(0.036, 0.075, COLORS.fur, COLORS.earOuterTip, 0.25);
  const earInnerGeo = new THREE.ConeGeometry(0.025, 0.058, 20, 1);
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.name = s < 0 ? 'earRight' : 'earLeft';
    ear.position.set(center.x + s * 0.05, center.y + 0.062, center.z - 0.008);
    ear.rotation.set(-0.12, s * -0.3, s * -0.32);
    head.add(ear);

    const outer = mesh(earOuterGeo, earOuterMat, 'earOuter');
    outer.scale.set(1.0, 1.0, 0.45);
    outer.position.y = 0.032;
    ear.add(outer);
    const inner = mesh(earInnerGeo, earInnerMat, 'earInner');
    inner.scale.set(1.0, 1.0, 0.3);
    inner.position.set(0, 0.027, 0.008);
    ear.add(inner);
    // small fur tuft inside the ear
    const tuft = mesh(new THREE.ConeGeometry(0.008, 0.03, 8), white, 'earTuft');
    tuft.position.set(-s * 0.006, 0.016, 0.012);
    tuft.rotation.z = s * 0.4;
    ear.add(tuft);
  }

  // Tabby stripes on the forehead: thin tubes following the skull surface
  const stripeMat = mat(COLORS.stripe, { roughness: 0.8 });
  const stripes = [
    // [yaw, pitchStart, pitchEnd, radius]
    [0.0, 0.42, 1.05, 0.0028],
    [-0.12, 0.45, 0.95, 0.0024],
    [0.12, 0.45, 0.95, 0.0024],
    [-0.25, 0.42, 0.78, 0.002],
    [0.25, 0.42, 0.78, 0.002],
  ];
  for (const [yaw, p0, p1, r] of stripes) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const pitch = p0 + (p1 - p0) * (i / 8);
      // stripes fan slightly outward toward the top
      const y = yaw * (1 + 0.5 * (i / 8));
      pts.push(headSurface(y, pitch, 0.0005).p.add(center));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 16, r, 6, false);
    taperTube(g, curve, 16, 6, (t) => Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) * 0.8 + 0.2);
    const st = mesh(g, stripeMat, 'stripe');
    head.add(st);
  }
  // Whiskers: 3 per side, long white thin cylinders
  const whiskerMat = mat(COLORS.whisker, { roughness: 0.5 });
  const whiskerLen = 0.1;
  const whiskerGeo = new THREE.CylinderGeometry(0.0006, 0.0011, whiskerLen, 5);
  whiskerGeo.translate(0, whiskerLen / 2, 0); // base at origin
  whiskerGeo.rotateZ(-Math.PI / 2); // point along +X
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = mesh(whiskerGeo, whiskerMat, 'whisker');
      w.position.set(center.x + s * 0.022, center.y - 0.03 - i * 0.004, center.z + 0.08);
      w.scale.x = s; // mirror
      // fan out: slightly back and up/down
      w.rotation.order = 'YZX';
      w.rotation.y = s * 0.28;
      w.rotation.z = s * (0.14 - i * 0.12);
      head.add(w);
    }
  }

  // Head slightly smaller relative to the body: scale an inner model group so
  // the animatable 'head' group itself keeps scale 1.
  const model = new THREE.Group();
  model.name = 'headModel';
  model.scale.setScalar(0.9);
  while (head.children.length) model.add(head.children[0]);
  head.add(model);

  return head;
}

// Scale each ring of a TubeGeometry around its curve point by taper(t).
function taperTube(geometry, curve, tubularSegments, radialSegments, taper) {
  const pos = geometry.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, c);
    const k = taper(t);
    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

function buildTail() {
  const tail = new THREE.Group();
  tail.name = 'tail';
  // pivot at the tail root (back of the body, low)
  tail.position.set(0, 0.03, -0.095);

  const R = 0.0115;
  // Tail curve in tail-local space: comes out of the back, drops to the floor,
  // and curls around the right side (+X) toward the front paws.
  const pts = [
    new THREE.Vector3(0.0, 0.02, 0.03),
    new THREE.Vector3(0.012, 0.0, -0.03),
    new THREE.Vector3(0.06, -0.0185, -0.06),
    new THREE.Vector3(0.115, -0.0185, -0.03),
    new THREE.Vector3(0.14, -0.0185, 0.05),
    new THREE.Vector3(0.132, -0.0185, 0.135),
    new THREE.Vector3(0.1, -0.0185, 0.195),
    new THREE.Vector3(0.055, -0.019, 0.215),
    new THREE.Vector3(0.028, -0.02, 0.2),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const TS = 120;
  const RS = 16;
  const geo = new THREE.TubeGeometry(curve, TS, R, RS, false);
  const taper = (t) => 1.0 - 0.35 * t;
  taperTube(geo, curve, TS, RS, taper);

  // Vertex colors: base tail color, brown rings, almost black tip
  const base = new THREE.Color(COLORS.tail);
  const ring = new THREE.Color(COLORS.tailRing);
  const tip = new THREE.Color(COLORS.tailTip);
  const body = new THREE.Color(COLORS.fur);
  const c = new THREE.Color();
  const colors = [];
  const ringCenters = [0.28, 0.38, 0.48, 0.58, 0.67, 0.76];
  for (let i = 0; i <= TS; i++) {
    const t = i / TS;
    // blend from body color at root to tail color
    c.copy(body).lerp(base, THREE.MathUtils.smoothstep(t, 0.0, 0.2));
    for (const rc of ringCenters) {
      const d = Math.abs(t - rc);
      const w = 1 - THREE.MathUtils.smoothstep(d, 0.016, 0.026);
      if (w > 0) c.lerp(ring, w);
    }
    c.lerp(tip, THREE.MathUtils.smoothstep(t, 0.84, 0.9));
    for (let j = 0; j <= RS; j++) colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const tailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  tail.add(mesh(geo, tailMat, 'tailTube'));

  // Rounded tip cap
  const end = curve.getPointAt(1);
  const cap = mesh(new THREE.SphereGeometry(R * taper(1), 16, 12), mat(COLORS.tailTip), 'tailTip');
  cap.position.copy(end);
  tail.add(cap);

  return tail;
}

export function createMili() {
  const mili = new THREE.Group();
  mili.name = 'mili';

  buildBody(mili);
  mili.add(buildHead());
  mili.add(buildTail());

  mili.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return mili;
}

export default createMili;
