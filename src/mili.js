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

// Sitting rest pose of the body group (pivot near the hips). The animation
// module moves this group between sitting / standing / lying poses.
export const MILI_SIT_BODY = { x: 0, y: 0.0578, z: -0.025, pitch: 0.1 };

function latheFromProfile(profile, samples = 40, segments = 32) {
  const curve2 = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const pts = curve2.getPoints(samples);
  pts[0].set(0, 0);
  pts[pts.length - 1].x = 0;
  return new THREE.LatheGeometry(pts, segments);
}

// Torso parts, built in root coordinates (sitting pose); attached to rig later.
function buildTorsoParts() {
  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);
  const parts = {};

  // Main body: one smooth, slim lathe column (gently tapering toward the neck).
  // Morph target 0 = "standing" shape (thinner rump, fuller chest) used when the
  // body is horizontal.
  const sitProfile = [
    [0.0, 0.0], [0.04, 0.004], [0.06, 0.022], [0.068, 0.055], [0.068, 0.095],
    [0.062, 0.145], [0.054, 0.195], [0.046, 0.245], [0.04, 0.285], [0.035, 0.315], [0.0, 0.33],
  ];
  const standProfile = [
    [0.0, 0.0], [0.032, 0.006], [0.046, 0.025], [0.053, 0.055], [0.056, 0.095],
    [0.058, 0.145], [0.057, 0.195], [0.051, 0.245], [0.044, 0.285], [0.037, 0.315], [0.0, 0.33],
  ];
  const geo = latheFromProfile(sitProfile);
  const geoStand = latheFromProfile(standProfile);
  geo.morphAttributes.position = [geoStand.attributes.position];
  geo.morphAttributes.normal = [geoStand.attributes.normal];
  const torso = mesh(geo, fur, 'torso');
  torso.scale.set(1.0, 1.0, 1.05);
  torso.position.set(0, 0.008, -0.03);
  torso.rotation.x = 0.1; // lean the chest slightly forward
  parts.torso = torso;

  // Slender neck connecting chest and head
  const neck = mesh(new THREE.CapsuleGeometry(0.034, 0.05, 6, 16), fur, 'neckMesh');
  neck.position.set(0, 0.29, 0.008);
  neck.rotation.x = 0.25;
  parts.neck = neck;

  // White chest / bib (narrow)
  const bib = mesh(new THREE.SphereGeometry(0.04, 24, 16), white, 'chest');
  bib.scale.set(0.9, 1.9, 0.6);
  bib.position.set(0, 0.215, 0.034);
  bib.rotation.x = 0.15;
  parts.bib = bib;

  const belly = mesh(new THREE.SphereGeometry(0.034, 20, 14), white, 'belly');
  belly.scale.set(1.0, 1.2, 0.6);
  belly.position.set(0, 0.075, 0.032);
  parts.belly = belly;
  return parts;
}

// Front leg: pivot at the shoulder. Chain: leg -> elbow -> paw (wrist).
// Rotation 0 everywhere = leg hanging straight down in the parent frame.
function buildFrontLeg(name) {
  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);
  const leg = new THREE.Group();
  leg.name = name;
  const upper = mesh(new THREE.CapsuleGeometry(0.0145, 0.075, 6, 12), fur, 'upperLeg');
  upper.position.y = -0.045;
  leg.add(upper);
  const elbow = new THREE.Group();
  elbow.name = name + 'Elbow';
  elbow.position.y = -0.09;
  leg.add(elbow);
  const fore = mesh(new THREE.CapsuleGeometry(0.0145, 0.075, 6, 12), fur, 'foreLeg');
  fore.position.y = -0.045;
  elbow.add(fore);
  // white "sock" on the lower front leg
  const sock = mesh(new THREE.CapsuleGeometry(0.0148, 0.032, 6, 12), white, 'frontSock');
  sock.position.y = -0.078;
  elbow.add(sock);
  const wrist = new THREE.Group();
  wrist.name = name + 'Paw';
  wrist.position.y = -0.104;
  elbow.add(wrist);
  // Front paw: small neat oval
  const paw = mesh(new THREE.SphereGeometry(0.0175, 18, 12), white, 'frontPaw');
  paw.scale.set(1.0, 0.62, 1.4);
  paw.position.set(0, 0, 0.012);
  wrist.add(paw);
  return leg;
}

// Hind leg: pivot at the hip. Chain: leg (thigh, with the haunch) -> knee
// (tibia) -> hock (metatarsus) -> paw.
function buildHindLeg(name, s) {
  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);
  const leg = new THREE.Group();
  leg.name = name;
  // Haunch: long oval along the thigh (visible as the side bulge when sitting)
  const haunch = mesh(new THREE.SphereGeometry(0.046, 22, 16), fur, 'haunch');
  haunch.scale.set(0.55, 1.12, 0.88);
  haunch.position.set(-s * 0.002, -0.004, 0);
  leg.add(haunch);
  const thigh = mesh(new THREE.CapsuleGeometry(0.017, 0.05, 6, 12), fur, 'thigh');
  thigh.position.y = -0.04;
  leg.add(thigh);
  const knee = new THREE.Group();
  knee.name = name + 'Knee';
  knee.position.y = -0.075;
  leg.add(knee);
  const tibia = mesh(new THREE.CapsuleGeometry(0.0125, 0.06, 6, 10), fur, 'tibia');
  tibia.position.y = -0.04;
  knee.add(tibia);
  const hock = new THREE.Group();
  hock.name = name + 'Hock';
  hock.position.y = -0.08;
  knee.add(hock);
  const meta = mesh(new THREE.CapsuleGeometry(0.011, 0.045, 6, 10), fur, 'metatarsus');
  meta.position.y = -0.03;
  hock.add(meta);
  const toe = new THREE.Group();
  toe.name = name + 'Paw';
  toe.position.y = -0.06;
  hock.add(toe);
  const paw = mesh(new THREE.SphereGeometry(0.017, 18, 12), white, 'hindPaw');
  paw.scale.set(0.9, 0.6, 1.6);
  paw.position.set(0, 0, 0.012);
  toe.add(paw);
  return leg;
}

function buildHead() {
  const head = new THREE.Group();
  head.name = 'head';
  // pivot roughly at the neck; head geometry sits above/in front of it
  head.position.set(0, 0.3, 0.03);

  const fur = mat(COLORS.fur);
  const white = mat(COLORS.white);
  const center = new THREE.Vector3(0, 0.025, 0.0); // head sphere center in head space

  const skull = mesh(new THREE.SphereGeometry(HEAD_R, 32, 24), fur, 'skull');
  skull.scale.copy(HEAD_SCALE);
  skull.position.copy(center);
  head.add(skull);

  // Cheek fluff
  for (const s of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.034, 18, 12), fur, 'cheek');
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
  const face = mesh(new THREE.SphereGeometry(0.045, 18, 12), white, 'lowerFace');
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
  const lidFurMat = mat(COLORS.fur);
  for (const s of [-1, 1]) {
    const { p, n } = headSurface(s * 0.43, 0.1, -0.006);
    const eye = new THREE.Group();
    eye.name = s < 0 ? 'eyeRight' : 'eyeLeft';
    eye.position.copy(p).add(center);
    orientTo(eye, n);
    head.add(eye);

    // thin dark rim around the eye
    const rim = mesh(new THREE.SphereGeometry(0.0235, 20, 14), lidMat, 'eyeRim');
    rim.scale.set(1.0, 1.08, 0.42);
    eye.add(rim);
    const iris = mesh(new THREE.SphereGeometry(0.0215, 20, 14), irisMat, 'iris');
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

    // Eyelid: a fur-colored spherical cap that rotates down over the eye.
    // lid.rotation.x = -1.5 -> open (cap hidden inside the head), +1.45 -> closed.
    const lidSpace = new THREE.Group();
    lidSpace.scale.set(1.0, 1.1, 0.62);
    eye.add(lidSpace);
    const lid = new THREE.Group();
    lid.name = s < 0 ? 'lidRight' : 'lidLeft';
    lid.rotation.x = -1.5;
    lidSpace.add(lid);
    lid.add(mesh(new THREE.SphereGeometry(0.026, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), lidFurMat, 'eyelid'));
    const lash = mesh(new THREE.TorusGeometry(0.0258, 0.0013, 4, 28), lidMat, 'lidLine');
    lash.rotation.x = Math.PI / 2;
    lid.add(lash);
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
    ear.userData.baseRotation = ear.rotation.clone();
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

export const MILI_TAIL_BONES = 10;
const TAIL_SEG = 0.036;

// Skinned tail: a straight tapered tube along -Z with a chain of bones
// (named tailBone0..N). The rest curl is produced by bone rotations.
function buildTail() {
  const tail = new THREE.Group();
  tail.name = 'tail';
  // pivot at the tail root (back of the body, low)
  tail.position.set(0, 0.03, -0.095);

  const N = MILI_TAIL_BONES;
  const L = N * TAIL_SEG;
  const R = 0.0115;
  const geo = new THREE.CylinderGeometry(R * 0.65, R, L, 10, N * 4, true);
  geo.translate(0, L / 2, 0);
  geo.rotateX(-Math.PI / 2); // +Y -> -Z : tube runs from z=0 to z=-L

  const pos = geo.attributes.position;
  const skinIndex = [];
  const skinWeight = [];
  const colors = [];
  const base = new THREE.Color(COLORS.tail);
  const ring = new THREE.Color(COLORS.tailRing);
  const tip = new THREE.Color(COLORS.tailTip);
  const body = new THREE.Color(COLORS.fur);
  const c = new THREE.Color();
  const ringCenters = [0.3, 0.4, 0.5, 0.6, 0.69, 0.78];
  for (let i = 0; i < pos.count; i++) {
    const d = -pos.getZ(i); // distance along the tail
    const f = Math.min(N - 1e-4, Math.max(0, d / TAIL_SEG));
    const k = Math.floor(f);
    const w = f - k;
    skinIndex.push(k, Math.min(N, k + 1), 0, 0);
    skinWeight.push(1 - w, w, 0, 0);
    const t = d / L;
    c.copy(body).lerp(base, THREE.MathUtils.smoothstep(t, 0.0, 0.2));
    for (const rc of ringCenters) {
      const ww = 1 - THREE.MathUtils.smoothstep(Math.abs(t - rc), 0.017, 0.028);
      if (ww > 0) c.lerp(ring, ww);
    }
    c.lerp(tip, THREE.MathUtils.smoothstep(t, 0.86, 0.92));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const bones = [];
  for (let i = 0; i <= N; i++) {
    const b = new THREE.Bone();
    b.name = 'tailBone' + i;
    b.position.set(0, 0, i === 0 ? 0 : -TAIL_SEG);
    if (i > 0) bones[i - 1].add(b);
    bones.push(b);
  }
  const tailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  const skinned = new THREE.SkinnedMesh(geo, tailMat);
  skinned.name = 'tailTube';
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.add(bones[0]);
  skinned.updateMatrixWorld(true); // bones must be at rest when binding
  skinned.bind(new THREE.Skeleton(bones));
  tail.add(skinned);

  // Rounded caps at both ends
  const cap = mesh(new THREE.SphereGeometry(R * 0.65, 12, 8), mat(COLORS.tailTip), 'tailTip');
  bones[N].add(cap);
  const rootCap = mesh(new THREE.SphereGeometry(R, 12, 8), mat(COLORS.fur), 'tailRoot');
  bones[0].add(rootCap);

  // Default curl (sitting): down to the floor and around the right side
  applyTailCurl(bones, -0.5, -1.35, (i) => (i === 1 ? 0.48 : 0.0), (i) => (i === 1 ? 0 : -0.34));
  return tail;
}

function applyTailCurl(bones, up, side, fx, fy) {
  bones[0].rotation.set(up, side, 0, 'YXZ');
  for (let i = 1; i < bones.length; i++) bones[i].rotation.set(fx(i), fy(i), 0, 'YXZ');
}

/**
 * Rig overview (all names usable with getObjectByName):
 *   mili (root, moved by the game)
 *   └ body            pivot near the hips; rotation.x = body pitch (0.1 sitting, ~1.37 standing)
 *     ├ bodyFur       torso / chest / belly (scale for puffed fur)
 *     ├ neck          └ head (pivot at the neck) └ headModel (eyes, ears, lids...)
 *     ├ legFrontLeft / legFrontRight   (shoulder) → …Elbow → …Paw
 *     ├ legBackLeft / legBackRight     (hip) → …Knee → …Hock → …Paw
 *     └ tail          skinned tube, bones tailBone0..10
 * "Left" = the cat's own left = +X.
 */
export function createMili() {
  const mili = new THREE.Group();
  mili.name = 'mili';

  const body = new THREE.Group();
  body.name = 'body';
  body.position.set(MILI_SIT_BODY.x, MILI_SIT_BODY.y, MILI_SIT_BODY.z);
  body.rotation.x = MILI_SIT_BODY.pitch;
  mili.add(body);
  const bodyFur = new THREE.Group();
  bodyFur.name = 'bodyFur';
  body.add(bodyFur);
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.2, 0);
  body.add(neck);
  mili.updateMatrixWorld(true);

  // Torso parts were designed in root space for the sitting pose: attach keeps
  // their world transform while re-parenting them into the rig.
  const parts = buildTorsoParts();
  for (const k of ['torso', 'bib', 'belly']) {
    mili.add(parts[k]);
    mili.updateMatrixWorld(true);
    bodyFur.attach(parts[k]);
  }
  mili.add(parts.neck);
  mili.updateMatrixWorld(true);
  neck.attach(parts.neck);

  const head = buildHead();
  mili.add(head);
  mili.updateMatrixWorld(true);
  neck.attach(head);

  const tail = buildTail();
  mili.add(tail);
  mili.updateMatrixWorld(true);
  body.attach(tail);

  // Legs: pivots placed at world-space joint positions of the sitting pose
  for (const s of [1, -1]) {
    const side = s > 0 ? 'Left' : 'Right';
    const P = MILI_SIT_BODY.pitch;
    const fl = buildFrontLeg('legFront' + side);
    fl.position.copy(body.worldToLocal(new THREE.Vector3(s * 0.02, 0.205, 0.03)));
    // default sitting pose (same values as 'sitzen' in mili-anim.js)
    fl.rotation.x = -0.133 - P;
    fl.getObjectByName('legFront' + side + 'Paw').rotation.x = 0.133;
    body.add(fl);
    const hl = buildHindLeg('legBack' + side, s);
    hl.position.copy(body.worldToLocal(new THREE.Vector3(s * 0.05, 0.05, -0.03)));
    hl.rotation.x = -1.5 - P;
    hl.getObjectByName('legBack' + side + 'Knee').rotation.x = 2.74;
    hl.getObjectByName('legBack' + side + 'Hock').rotation.x = -2.69;
    hl.getObjectByName('legBack' + side + 'Paw').rotation.x = 1.45;
    body.add(hl);
  }

  mili.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return mili;
}

export default createMili;
