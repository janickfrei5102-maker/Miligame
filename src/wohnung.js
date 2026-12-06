import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as tex from './textures.js';

// Wohnung 721, nachgebaut nach dem technischen Grundriss.
// Koordinaten in Metern: x nach rechts (Osten), z nach unten im Plan (Sueden), y nach oben.
// Ursprung = Innenecke oben links von Zimmer 1.

export const WALL_H = 1.3; // Waende als Schnitt (Cutaway), damit man von oben hineinsieht

// ---------------------------------------------------------------- Materialien
const mats = {};
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
  return mats[key];
}
const M = {
  wall: () => mat('#f3eee6'),
  wallTop: () => mat('#cfc6b8'),
  glass: () => mat('#cfe8f2', { transparent: true, opacity: 0.35, roughness: 0.1 }),
  frame: () => mat('#fbfbf8'),
  white: () => mat('#f7f5f0'),
  oak: () => mat('#c9965c'),
  lightOak: () => mat('#dcb27c'),
  grey: () => mat('#c9c9c3'),
  dark: () => mat('#2a2b2e', { roughness: 0.4 }),
  steel: () => mat('#c3c7cb', { metalness: 0.5, roughness: 0.35 }),
};

// ---------------------------------------------------------------- Helfer
function box(w, h, d, material, r = 0.03) {
  const radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(radius, 0.001)), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, material, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sphere(r, material, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), material);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
// Objekt an Position (x, z) stellen, um rot Grad gedreht.
// Vorderseite bei 0 Grad = +z (Sueden). 90 = Blick nach Westen, -90 = Blick nach Osten, 180 = Blick nach Norden.
function place(obj, x, z, rotDeg = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = -THREE.MathUtils.degToRad(rotDeg);
  return obj;
}
// Teil in einer Gruppe positionieren (Hoehe = Unterkante).
function at(parent, mesh, x, yBottom, z, h) {
  mesh.position.set(x, yBottom + h / 2, z);
  parent.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Raeume (Bodenpolygone)
export const ROOMS = {
  zimmer1: { name: 'Klavierzimmer', floor: 'laminat', pts: [[0, 0], [2.4, 0], [2.4, 4.15], [0, 4.15]] },
  zimmer2: { name: 'Kinderzimmer', floor: 'laminat', pts: [[2.6, 0], [5.73, 0], [5.73, 4.15], [2.6, 4.15]] },
  zimmer3: { name: 'Schlafzimmer', floor: 'laminat', pts: [[5.73, 1.95], [9.0, 2.65], [8.2, 6.77], [4.45, 5.98], [4.45, 4.25], [5.73, 4.25]] },
  vorplatz: { name: 'Vorplatz', floor: 'parkett', pts: [[-0.1, 4.25], [4.45, 4.25], [4.45, 5.98], [1.73, 5.98], [1.73, 9.1], [0.55, 9.1], [0.55, 5.68], [-0.1, 5.68]] },
  wc: { name: 'WC', floor: 'bad', pts: [[-1.45, 5.68], [0.55, 5.68], [0.55, 6.92], [-1.45, 6.92]] },
  bad: { name: 'Bad', floor: 'bad', pts: [[-1.45, 6.92], [0.55, 6.92], [0.55, 9.1], [-1.45, 9.1]] },
  kueche: { name: 'Küche', floor: 'kueche', pts: [[-1.45, 9.1], [1.73, 9.1], [1.73, 11.95], [-1.45, 11.95]] },
  wohnen: { name: 'Wohnen/Essen', floor: 'parkett', pts: [[2.47, 5.98], [4.45, 5.98], [8.2, 6.77], [7.49, 10.4], [4.73, 10.4], [4.13, 11.95], [1.73, 11.95], [1.73, 8.5], [2.47, 8.5]] },
  balkon: { name: 'Balkon', floor: 'balkon', outside: true, pts: [[4.73, 10.4], [7.49, 10.4], [7.15, 12.2], [4.06, 12.2], [4.13, 11.95]] },
};

// ---------------------------------------------------------------- Waende
// [ax, az, bx, bz, dicke, oeffnungen]; Oeffnung = [von, bis, typ] in Metern ab Punkt A.
const WALLS = [
  // Aussenwaende
  [-0.15, -0.15, 5.88, -0.15, 0.3, [[0.7, 2.1, 'window'], [3.4, 5.2, 'window']]],
  [-0.15, -0.15, -0.15, 4.25, 0.3],
  [5.88, -0.15, 5.88, 1.97, 0.3],
  [5.73, 1.8, 9.15, 2.53, 0.3, [[0.9, 2.9, 'window']]],
  [9.15, 2.53, 7.64, 10.42, 0.3],
  [7.49, 10.4, 4.73, 10.4, 0.18, [[0.35, 1.25, 'glass'], [1.25, 2.3, 'glass']]],
  [4.73, 10.4, 4.13, 11.95, 0.3],
  [4.13, 12.1, -1.6, 12.1, 0.3, [[1.1, 2.6, 'window'], [3.5, 4.7, 'window']]],
  [-1.6, 12.1, -1.6, 5.6, 0.3],
  [-1.6, 5.6, 0.55, 5.6, 0.18],
  [-0.15, 5.6, -0.15, 4.25, 0.25, [[0.3, 1.2, 'entry']]],
  // Innenwaende
  [2.5, 0, 2.5, 4.2, 0.2],
  [0, 4.2, 5.73, 4.2, 0.12, [[1.5, 2.25, 'door'], [3.25, 4.05, 'door']]],
  [5.73, 1.95, 5.73, 4.2, 0.12],
  [4.45, 4.2, 4.45, 5.98, 0.12, [[0.2, 1.05, 'door']]],
  [4.45, 5.98, 8.2, 6.77, 0.12],
  [2.47, 5.98, 4.45, 5.98, 0.12, [[0.55, 1.45, 'door']]],
  [0.55, 5.6, 0.55, 9.1, 0.12, [[0.45, 1.1, 'door'], [2.45, 3.2, 'door']]],
  [-1.45, 6.92, 0.55, 6.92, 0.12],
  [-1.45, 9.1, 1.73, 9.1, 0.12, [[2.1, 2.95, 'door']]],
  [1.73, 9.1, 1.73, 11.95, 0.12, [[1.3, 2.25, 'door']]],
  // Balkon: seitliche Wand und Bruestung
  [7.64, 10.42, 7.3, 12.3, 0.25],
  [4.13, 11.95, 4.06, 12.3, 0.25],
];

function buildWall(a, b, t, openings = []) {
  const g = new THREE.Group();
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);
  const ops = [...openings].sort((p, q) => p[0] - q[0]);
  const piece = (s, e, y0, y1, material) => {
    if (e - s < 0.01 || y1 - y0 < 0.01) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(e - s, y1 - y0, t), material);
    m.position.set((s + e) / 2, (y0 + y1) / 2, 0);
    m.userData.wand = true;
    m.castShadow = material !== M.glass();
    m.receiveShadow = true;
    g.add(m);
  };
  let cur = 0;
  for (const [s, e, type] of ops) {
    piece(cur, s, 0, WALL_H, M.wall());
    if (type === 'window') {
      piece(s, e, 0, 0.85, M.wall());
      piece(s, e, 0.85, 0.9, M.frame());
      const gl = new THREE.Mesh(new THREE.BoxGeometry(e - s, WALL_H - 0.9, 0.03), M.glass());
      gl.position.set((s + e) / 2, 0.9 + (WALL_H - 0.9) / 2, 0);
      gl.userData.wand = true;
      g.add(gl);
    } else if (type === 'glass') {
      piece(s, e, 0, 0.06, M.frame());
      const gl = new THREE.Mesh(new THREE.BoxGeometry(e - s - 0.04, WALL_H - 0.06, 0.03), M.glass());
      gl.position.set((s + e) / 2, 0.06 + (WALL_H - 0.06) / 2, 0);
      gl.userData.wand = true;
      g.add(gl);
      piece(e - 0.03, e + 0.03, 0, WALL_H, M.frame());
    } else if (type === 'entry') {
      // Wohnungstuer, geschlossen, dunkles Holz
      const door = new THREE.Mesh(new THREE.BoxGeometry(e - s, WALL_H, t * 0.6), mat('#8a6448'));
      door.position.set((s + e) / 2, WALL_H / 2, 0);
      door.userData.wand = true;
      door.castShadow = true;
      g.add(door);
    }
    cur = e;
  }
  piece(cur, len, 0, WALL_H, M.wall());
  // Kappe oben, damit der Schnitt sichtbar ist
  const cap = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, t + 0.002), M.wallTop());
  cap.position.set(len / 2, WALL_H + 0.01, 0);
  g.add(cap);
  // Kappen ueber Oeffnungen wieder entfernen
  for (const [s, e, type] of ops) {
    if (type === 'door' || type === 'entry') {
      const gap = new THREE.Mesh(new THREE.BoxGeometry(e - s, 0.03, t + 0.01), mat('#000000', { colorWrite: false }));
      gap.position.set((s + e) / 2, WALL_H + 0.01, 0);
      gap.renderOrder = -1;
      g.remove(gap);
    }
  }
  g.position.set(a[0], 0, a[1]);
  g.rotation.y = -angle;
  return g;
}

// Kappen ueber Tueren: einfacher ist, die Kappe pro Mauerstueck zu setzen.
function buildWallClean(a, b, t, openings = []) {
  const g = buildWall(a, b, t, openings);
  // Kappe neu nur ueber massiven Teilen
  const cap = g.children.find((c) => c.material === M.wallTop());
  g.remove(cap);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let cur = 0;
  const ops = [...openings].sort((p, q) => p[0] - q[0]);
  const addCap = (s, e) => {
    if (e - s < 0.01) return;
    const c = new THREE.Mesh(new THREE.BoxGeometry(e - s, 0.02, t + 0.002), M.wallTop());
    c.position.set((s + e) / 2, WALL_H + 0.01, 0);
    g.add(c);
  };
  for (const [s, e, type] of ops) {
    addCap(cur, s);
    if (type === 'window' || type === 'glass') addCap(s, e);
    cur = e;
  }
  addCap(cur, len);
  return g;
}

function buildFloor(room) {
  const shape = new THREE.Shape(room.pts.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(Math.PI / 2);
  const t = {
    parkett: tex.parkett,
    laminat: tex.laminat,
    kueche: () => tex.plaettli('#a9b1b8', '#8c949b', 0.3),
    bad: () => tex.plaettli('#d7dde2', '#b5bcc2', 0.2),
    balkon: tex.balkonRost,
  }[room.floor]();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: room.floor === 'parkett' ? 0.45 : 0.7, side: THREE.DoubleSide }));
  m.position.y = 0.002;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- Moebel
// Jede Funktion baut ein Objekt mit Ursprung am Boden in der Mitte, Vorderseite = +z.

function sofa() {
  const g = new THREE.Group();
  const fab = mat('#d3d2cc', { roughness: 0.95 });
  const fabD = mat('#c4c3bd', { roughness: 0.95 });
  at(g, box(2.2, 0.42, 0.9, fab, 0.08), 0, 0.12, 0, 0.42);
  at(g, box(2.2, 0.45, 0.22, fabD, 0.08), 0, 0.5, -0.34, 0.45);
  for (const sx of [-1.02, 1.02]) at(g, box(0.18, 0.3, 0.9, fabD, 0.07), sx, 0.5, 0, 0.3);
  for (let i = 0; i < 3; i++) at(g, box(0.66, 0.12, 0.62, fab, 0.06), -0.68 + i * 0.68, 0.54, 0.08, 0.12);
  // Recamiere am rechten Ende (von vorne gesehen)
  at(g, box(0.85, 0.42, 0.75, fab, 0.08), 0.62, 0.12, 0.8, 0.42);
  at(g, box(0.8, 0.12, 0.7, fab, 0.06), 0.62, 0.54, 0.8, 0.12);
  // Holzbeine
  for (const [lx, lz] of [[-1.0, -0.35], [1.0, -0.35], [-1.0, 0.35], [0.95, 1.08], [0.3, 1.08]]) at(g, cyl(0.025, 0.018, 0.12, M.lightOak(), 10), lx, 0, lz, 0.12);
  // Kissen mit Ginkgo-Muster, Decken
  const k = box(0.42, 0.38, 0.14, mat('#efe2d0', { roughness: 1 }), 0.06);
  k.rotation.x = -0.25;
  at(g, k, -0.75, 0.62, -0.15, 0.38);
  const k2 = k.clone();
  at(g, k2, 0.6, 0.62, -0.15, 0.38);
  const decke = box(0.7, 0.08, 0.6, mat('#e9edf2', { roughness: 1 }), 0.04);
  decke.rotation.y = 0.3;
  at(g, decke, 0.55, 0.66, 0.55, 0.08);
  return g;
}

function salontisch() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.22);
  shape.quadraticCurveTo(0, -0.3, 0.55, -0.22);
  shape.quadraticCurveTo(0.62, -0.18, 0.5, -0.05);
  shape.quadraticCurveTo(0.2, 0.25, -0.05, 0.27);
  shape.quadraticCurveTo(-0.45, 0.2, -0.6, -0.12);
  shape.quadraticCurveTo(-0.62, -0.2, -0.55, -0.22);
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), M.lightOak());
  top.rotation.x = Math.PI / 2;
  top.position.y = 0.45;
  top.castShadow = true;
  g.add(top);
  for (const [x, z] of [[-0.42, -0.14], [0.42, -0.14], [0, 0.18]]) {
    const leg = cyl(0.02, 0.014, 0.42, M.lightOak(), 8);
    leg.position.set(x, 0.21, z);
    leg.rotation.set(z > 0 ? 0.12 : -0.12, 0, x > 0 ? -0.1 : x < 0 ? 0.1 : 0);
    g.add(leg);
  }
  // Konsole auf dem Tisch
  at(g, box(0.25, 0.02, 0.1, M.dark(), 0.01), -0.05, 0.49, -0.05, 0.02);
  return g;
}

function teppich(w, d) {
  const t = tex.teppich();
  const geo = new THREE.BoxGeometry(w, 0.012, d);
  // UVs in Meter umrechnen
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.position.y = 0.008;
  m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function stehlampe() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leg = cyl(0.015, 0.015, 1.3, M.lightOak(), 8);
    const a = (i / 3) * Math.PI * 2;
    leg.position.set(Math.cos(a) * 0.12, 0.64, Math.sin(a) * 0.12);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
    g.add(leg);
  }
  at(g, cyl(0.23, 0.23, 0.32, mat('#fbf8f0', { emissive: '#fff1d0', emissiveIntensity: 0.25 }), 32), 0, 1.25, 0, 0.32);
  return g;
}

function sideboard() {
  const g = new THREE.Group();
  at(g, box(1.4, 0.75, 0.42, M.white(), 0.015), 0, 0.08, 0, 0.75);
  at(g, box(1.42, 0.03, 0.44, M.oak(), 0.01), 0, 0.83, 0, 0.03);
  for (const x of [-0.35, 0.35]) at(g, box(0.02, 0.6, 0.01, mat('#e6e3dc'), 0.003), x, 0.15, 0.215, 0.6);
  for (const [x, z] of [[-0.65, -0.17], [0.65, -0.17], [-0.65, 0.17], [0.65, 0.17]]) at(g, cyl(0.02, 0.02, 0.08, M.dark(), 8), x, 0, z, 0.08);
  // Uhr und Korb
  const uhr = box(0.24, 0.18, 0.05, M.dark(), 0.01);
  uhr.rotation.x = -0.2;
  at(g, uhr, -0.35, 0.86, 0, 0.18);
  at(g, cyl(0.13, 0.11, 0.1, mat('#8a6a4a'), 16), -0.6, 0.86, 0, 0.1);
  return g;
}

function pflanze(h = 1.2, potColor = '#efe9df', leaf = '#5f9e4f') {
  const g = new THREE.Group();
  at(g, cyl(0.12, 0.1, 0.22, mat(potColor), 16), 0, 0, 0, 0.22);
  const l = mat(leaf, { roughness: 0.8 });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const s = sphere(0.1 + (i % 3) * 0.03, l, 1.4, 0.6, 0.8);
    s.position.set(Math.cos(a) * 0.12, 0.3 + (i / 7) * (h - 0.35), Math.sin(a) * 0.12);
    s.rotation.y = a;
    g.add(s);
  }
  at(g, cyl(0.012, 0.012, h - 0.2, mat('#5b7a3a'), 6), 0, 0.2, 0, h - 0.2);
  return g;
}

function kratzbaum() {
  const g = new THREE.Group();
  const plush = mat('#efe6d3', { roughness: 1 });
  const sisal = mat('#d9c08c', { roughness: 1 });
  at(g, cyl(0.28, 0.3, 0.04, M.lightOak(), 32), 0, 0, 0, 0.04);
  at(g, cyl(0.05, 0.05, 2.2, sisal, 16), 0, 0.04, 0, 2.2);
  // Hoehle unten
  const hoehle = cyl(0.22, 0.22, 0.34, plush, 32);
  at(g, hoehle, 0, 0.32, 0, 0.34);
  const loch = cyl(0.11, 0.11, 0.05, mat('#4a4038'), 24);
  loch.rotation.x = Math.PI / 2;
  loch.position.set(0, 0.48, 0.21);
  g.add(loch);
  // Liegeschalen
  for (const [y, off] of [[1.05, 0.18], [1.5, -0.12], [1.95, 0.1]]) {
    const schale = cyl(0.24, 0.2, 0.09, plush, 32);
    at(g, schale, off, y, 0.05, 0.09);
    const rand = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 10, 32), plush);
    rand.rotation.x = Math.PI / 2;
    rand.position.set(off, y + 0.1, 0.05);
    rand.castShadow = true;
    g.add(rand);
  }
  return g;
}

function haiHoehleMitHaus() {
  const g = new THREE.Group();
  // Katzenhaus No.1, dunkelgrau mit weissem Rand
  const dunkel = mat('#3e4249', { roughness: 0.95 });
  at(g, box(0.42, 0.42, 0.42, dunkel, 0.08), 0, 0, 0, 0.42);
  const rand = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24, Math.PI), mat('#f4f1ea', { roughness: 1 }));
  rand.position.set(0, 0.12, 0.215);
  g.add(rand);
  const tuer = box(0.2, 0.14, 0.02, mat('#1d1f23'), 0.01);
  at(g, tuer, 0, 0.0, 0.205, 0.14);
  const schild = makeLabel('No.1', '#3e4249', '#f4f1ea', 0.26, 0.1);
  schild.position.set(0, 0.32, 0.213);
  g.add(schild);
  // Pfosten und Haifisch-Hoehle
  at(g, cyl(0.04, 0.04, 0.25, mat('#3a3a3a'), 12), 0, 0.42, 0, 0.25);
  const hai = new THREE.Group();
  const grauHai = mat('#9aa1a8', { roughness: 0.95 });
  hai.add(sphere(0.26, grauHai, 1, 0.72, 1.1));
  const maul = sphere(0.16, mat('#2c2f33'), 1.1, 0.55, 0.5);
  maul.position.set(0, -0.02, 0.24);
  hai.add(maul);
  for (let i = 0; i < 6; i++) {
    for (const yy of [0.06, -0.09]) {
      const zahn = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 6), M.white());
      zahn.position.set(-0.12 + i * 0.048, yy, 0.28);
      zahn.rotation.z = yy > 0 ? Math.PI : 0;
      hai.add(zahn);
    }
  }
  const flosse = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), grauHai);
  flosse.position.set(0, 0.22, -0.05);
  flosse.castShadow = true;
  hai.add(flosse);
  for (const x of [-0.09, 0.09]) {
    const auge = sphere(0.022, M.dark());
    auge.position.set(x * 1.6, 0.1, 0.2);
    hai.add(auge);
  }
  hai.position.y = 0.67 + 0.16;
  g.add(hai);
  return g;
}

function makeLabel(text, bg, fg, w, h) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = Math.round((256 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(c.height * 0.7)}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
}

function waeschekorb() {
  const g = new THREE.Group();
  const pink = mat('#e23f8f', { roughness: 0.5 });
  at(g, box(0.55, 0.3, 0.4, pink, 0.05), 0, 0, 0, 0.3);
  const w1 = box(0.3, 0.12, 0.25, mat('#2a2a2a', { roughness: 1 }), 0.05);
  w1.rotation.y = 0.4;
  at(g, w1, -0.08, 0.26, 0, 0.12);
  at(g, box(0.25, 0.1, 0.22, mat('#e9dcd6', { roughness: 1 }), 0.05), 0.12, 0.27, 0.04, 0.1);
  at(g, box(0.2, 0.09, 0.2, mat('#9da3aa', { roughness: 1 }), 0.05), 0.02, 0.32, -0.06, 0.09);
  return g;
}

function futterstelle() {
  const g = new THREE.Group();
  at(g, box(0.6, 0.01, 0.4, mat('#e8e6e2'), 0.005), 0, 0, 0, 0.01);
  at(g, cyl(0.12, 0.13, 0.16, M.white(), 24), -0.14, 0.01, 0, 0.16);
  at(g, cyl(0.07, 0.07, 0.01, mat('#9fd4ec', { roughness: 0.1 }), 20), -0.14, 0.17, 0, 0.01);
  at(g, cyl(0.08, 0.07, 0.06, mat('#f2a7bf', { roughness: 0.4 }), 20), 0.16, 0.01, 0.02, 0.06);
  return g;
}

export function stuhl(upsideDown = false) {
  const g = new THREE.Group();
  at(g, box(0.42, 0.05, 0.42, mat('#5c5a58', { roughness: 1 }), 0.02), 0, 0.44, 0, 0.05);
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) at(g, box(0.035, 0.44, 0.035, M.oak(), 0.008), x, 0, z, 0.44);
  at(g, box(0.4, 0.3, 0.035, M.oak(), 0.01), 0, 0.49, -0.19, 0.3);
  if (upsideDown) {
    g.rotation.x = Math.PI;
    const wrap = new THREE.Group();
    g.position.y = 0.5;
    wrap.add(g);
    return wrap;
  }
  return g;
}

function esstisch() {
  const g = new THREE.Group();
  at(g, box(1.4, 0.04, 0.85, M.oak(), 0.01), 0, 0.72, 0, 0.04);
  for (const [x, z] of [[-0.64, -0.36], [0.64, -0.36], [-0.64, 0.36], [0.64, 0.36]]) at(g, box(0.07, 0.72, 0.07, M.oak(), 0.01), x, 0, z, 0.72);
  // Flasche
  at(g, cyl(0.035, 0.035, 0.25, mat('#dfeff5', { transparent: true, opacity: 0.6, roughness: 0.1 }), 12), 0.1, 0.76, 0.05, 0.25);
  return g;
}

// Stokke Tripp Trapp: 79 cm hoch, 49 cm tief, 46 cm breit, Buche natur.
// Seitenteile als schraeges "L": langer Holm leicht nach vorne geneigt, Kufe nach hinten am Boden.
// Sitz- und Fussplatte stecken in Nuten zwischen den Holmen, oben zwei Rueckenlehnen-Bretter.
function trippTrapp() {
  const g = new THREE.Group();
  const holz = mat('#d8b07c', { roughness: 0.55 });
  const neigung = 0.17; // Holm kippt mit dem oberen Ende nach vorne (+z)
  for (const x of [-0.205, 0.205]) {
    const holm = box(0.03, 0.8, 0.075, holz, 0.012);
    holm.rotation.x = neigung;
    holm.position.set(x, 0.39, -0.06);
    holm.castShadow = true;
    g.add(holm);
    // Kufe am Boden nach hinten
    at(g, box(0.03, 0.035, 0.46, holz, 0.012), x, 0, -0.2, 0.035);
    // Nuten (dunkle Striche) andeuten
    for (let i = 0; i < 5; i++) {
      const n = box(0.032, 0.006, 0.05, mat('#b38a58'), 0.002);
      n.rotation.x = neigung;
      n.position.set(x, 0.12 + i * 0.1, -0.06 + Math.tan(neigung) * (0.12 + i * 0.1 - 0.39));
      g.add(n);
    }
  }
  // Sitzplatte und Fussplatte ragen nach vorne
  at(g, box(0.41, 0.022, 0.28, holz, 0.008), 0, 0.445, 0.07, 0.022);
  at(g, box(0.41, 0.022, 0.3, holz, 0.008), 0, 0.2, 0.1, 0.022);
  // Rueckenlehne: zwei leicht gebogene Bretter oben
  for (const y of [0.6, 0.7]) {
    const lehne = box(0.41, 0.055, 0.018, holz, 0.008);
    lehne.position.set(0, y, -0.06 + Math.tan(neigung) * (y - 0.39) - 0.02);
    lehne.rotation.x = neigung;
    lehne.castShadow = true;
    g.add(lehne);
  }
  return g;
}

function tvMoebel() {
  const g = new THREE.Group();
  at(g, box(1.6, 0.48, 0.45, M.white(), 0.015), 0, 0.1, 0, 0.48);
  at(g, box(1.62, 0.03, 0.47, M.oak(), 0.01), 0, 0.58, 0, 0.03);
  at(g, box(0.02, 0.4, 0.01, mat('#e3e0d8'), 0.003), 0, 0.14, 0.226, 0.4);
  for (const [x, z] of [[-0.75, -0.18], [0.75, -0.18], [-0.75, 0.18], [0.75, 0.18]]) at(g, cyl(0.015, 0.015, 0.1, M.steel(), 8), x, 0, z, 0.1);
  // Fernseher
  const bild = at(g, box(1.25, 0.72, 0.05, new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.3 }), 0.01), 0, 0.7, -0.05, 0.72);
  bild.name = 'tvBild';
  at(g, box(0.5, 0.02, 0.2, M.dark(), 0.005), 0, 0.61, -0.02, 0.02);
  at(g, box(0.04, 0.1, 0.04, M.dark(), 0.005), 0, 0.62, -0.05, 0.1);
  // Rosa Rucksack
  at(g, box(0.3, 0.12, 0.2, mat('#f06aa8', { roughness: 0.9 }), 0.05), 0.35, 0.61, 0.08, 0.12);
  return g;
}

function hochschrank() {
  const g = new THREE.Group();
  at(g, box(0.6, 1.9, 0.45, M.white(), 0.01), 0, 0, 0, 1.9);
  at(g, box(0.56, 0.5, 0.01, M.oak(), 0.003), 0, 0.85, 0.226, 0.5);
  return g;
}

function saugroboter() {
  const g = new THREE.Group();
  at(g, box(0.35, 0.5, 0.42, M.white(), 0.05), 0, 0, -0.1, 0.5);
  at(g, box(0.4, 0.02, 0.35, mat('#e6e6e6'), 0.01), 0, 0, 0.2, 0.02);
  at(g, cyl(0.17, 0.17, 0.09, M.white(), 32), 0, 0.02, 0.25, 0.09);
  at(g, cyl(0.04, 0.04, 0.02, mat('#d0d0d0'), 16), 0, 0.11, 0.25, 0.02);
  const led = sphere(0.012, mat('#6fc3ff', { emissive: '#6fc3ff', emissiveIntensity: 1 }));
  led.position.set(0, 0.42, 0.115);
  g.add(led);
  return g;
}

function spielkueche() {
  const g = new THREE.Group();
  at(g, box(0.75, 0.55, 0.32, M.white(), 0.02), 0, 0, 0, 0.55);
  at(g, box(0.75, 0.5, 0.06, mat('#fff7e8'), 0.01), 0, 0.55, -0.13, 0.5);
  at(g, box(0.75, 0.08, 0.2, mat('#f3c94b'), 0.01), 0, 1.0, -0.06, 0.08);
  at(g, box(0.25, 0.2, 0.02, mat('#2b2b2b', { transparent: true, opacity: 0.6 }), 0.005), -0.15, 0.15, 0.165, 0.2);
  for (const [x, c] of [[-0.18, '#e74c3c'], [0.15, '#f4c542']]) at(g, cyl(0.06, 0.06, 0.03, mat(c), 16), x, 0.55, 0.02, 0.03);
  at(g, cyl(0.08, 0.06, 0.05, mat('#e8e8e8'), 16), 0.15, 0.58, 0.02, 0.05);
  // Grill daneben
  const grill = new THREE.Group();
  at(grill, box(0.4, 0.12, 0.25, mat('#6f747a'), 0.02), 0, 0.55, 0, 0.12);
  for (const x of [-0.17, 0.17]) at(grill, box(0.03, 0.55, 0.03, M.white(), 0.005), x, 0, 0, 0.55);
  at(grill, box(0.35, 0.02, 0.22, mat('#2b2b2b'), 0.005), 0, 0.25, 0, 0.02);
  at(grill, sphere(0.04, mat('#e74c3c')), -0.05, 0.67, 0, 0.08);
  at(grill, sphere(0.035, mat('#7cc36b')), 0.08, 0.67, 0.02, 0.07);
  grill.position.set(0.62, 0, 0);
  g.add(grill);
  return g;
}

function rutschauto() {
  const g = new THREE.Group();
  const rot = mat('#e3342f', { roughness: 0.35 });
  at(g, box(0.62, 0.2, 0.28, rot, 0.09), 0, 0.12, 0, 0.2);
  at(g, box(0.2, 0.18, 0.26, rot, 0.08), -0.15, 0.3, 0, 0.18);
  at(g, box(0.06, 0.12, 0.3, mat('#222'), 0.02), 0.22, 0.3, 0, 0.12);
  for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) {
    const r = cyl(0.07, 0.07, 0.05, M.dark(), 16);
    r.rotation.x = Math.PI / 2;
    r.position.set(x, 0.07, z);
    g.add(r);
  }
  return g;
}

function haengeOrchidee() {
  const g = new THREE.Group();
  at(g, cyl(0.006, 0.006, 0.5, mat('#f2ede4'), 4), 0, 1.6, 0, 0.5);
  at(g, cyl(0.09, 0.07, 0.12, mat('#f2ede4'), 12), 0, 1.48, 0, 0.12);
  for (let i = 0; i < 4; i++) {
    const b = sphere(0.06, mat('#4f7d3a'), 1.6, 0.4, 0.7);
    b.position.set(Math.cos(i * 1.6) * 0.08, 1.62, Math.sin(i * 1.6) * 0.08);
    b.rotation.y = i * 1.6;
    g.add(b);
  }
  for (let i = 0; i < 5; i++) {
    const bl = sphere(0.03, mat('#d660b3'));
    bl.position.set(0.05 + i * 0.02, 1.75 + i * 0.03, 0);
    g.add(bl);
  }
  return g;
}

// ---- Zimmer 1: Klavierzimmer
function klavier() {
  const g = new THREE.Group();
  const holz = mat('#d6a464', { roughness: 0.4 });
  at(g, box(1.45, 1.15, 0.38, holz, 0.02), 0, 0, -0.1, 1.15);
  at(g, box(1.4, 0.05, 0.22, holz, 0.01), 0, 0.68, 0.18, 0.05);
  at(g, box(1.3, 0.025, 0.14, mat('#fbf8f0', { roughness: 0.3 }), 0.004), 0, 0.73, 0.16, 0.025);
  for (let i = 0; i < 26; i++) {
    if ([2, 6, 9, 13, 16, 20, 23].includes(i % 28)) continue;
    at(g, box(0.025, 0.02, 0.08, M.dark(), 0.003), -0.62 + i * 0.05, 0.75, 0.13, 0.02);
  }
  // Bank
  at(g, box(0.8, 0.06, 0.34, mat('#4a2f37', { roughness: 0.9 }), 0.02), 0, 0.46, 0.52, 0.06);
  for (const [x, z] of [[-0.35, 0.38], [0.35, 0.38], [-0.35, 0.66], [0.35, 0.66]]) at(g, box(0.05, 0.46, 0.05, holz, 0.01), x, 0, z, 0.46);
  // Lampe, Orchidee, Bild
  at(g, cyl(0.06, 0.08, 0.02, M.dark(), 16), -0.45, 1.15, -0.1, 0.02);
  const arm = cyl(0.01, 0.01, 0.4, M.dark(), 6);
  arm.rotation.z = 0.9;
  at(g, arm, -0.3, 1.2, -0.1, 0.4);
  const orch = pflanze(0.55, '#e7ecef', '#4f7d3a');
  orch.position.set(0.45, 1.15, -0.1);
  orch.scale.setScalar(0.7);
  g.add(orch);
  for (let i = 0; i < 4; i++) at(g, sphere(0.035, mat('#f7e8f0')), 0.5 + i * 0.03, 1.55 + i * 0.04, -0.05, 0.07);
  return g;
}

function katzenklo() {
  const g = new THREE.Group();
  at(g, box(0.55, 0.18, 0.42, mat('#f1f1ee', { roughness: 0.4 }), 0.05), 0, 0, 0, 0.18);
  const haube = sphere(0.27, mat('#f7f7f4', { roughness: 0.4 }), 1, 0.7, 0.8);
  haube.position.y = 0.18;
  g.add(haube);
  const ein = cyl(0.09, 0.09, 0.05, mat('#7a7a7a'), 20);
  ein.rotation.x = Math.PI / 2;
  ein.position.set(0, 0.26, 0.2);
  g.add(ein);
  return g;
}

function aquariumKommode() {
  const g = new THREE.Group();
  at(g, box(0.8, 0.75, 0.42, M.white(), 0.015), 0, 0, 0, 0.75);
  at(g, box(0.82, 0.03, 0.44, M.oak(), 0.01), 0, 0.75, 0, 0.03);
  const glas = box(0.6, 0.38, 0.3, mat('#7fc6d9', { transparent: true, opacity: 0.55, roughness: 0.05 }), 0.005);
  at(g, glas, 0, 0.78, 0, 0.38);
  at(g, box(0.58, 0.05, 0.28, mat('#d6c39a'), 0.005), 0, 0.79, 0, 0.05);
  for (const [x, y, c] of [[-0.1, 0.95, '#ff8f3d'], [0.12, 1.02, '#ffb347'], [0.02, 0.9, '#ff6f61']]) {
    const f = sphere(0.025, mat(c), 1.6, 1, 0.6);
    f.position.set(x, y, 0);
    g.add(f);
  }
  for (const x of [-0.2, 0.2]) at(g, cyl(0.01, 0.02, 0.25, mat('#3f8a3a'), 6), x, 0.84, -0.05, 0.25);
  at(g, box(0.62, 0.04, 0.32, M.white(), 0.01), 0, 1.16, 0, 0.04);
  at(g, cyl(0.15, 0.1, 0.08, M.steel(), 24), 0, 1.2, 0, 0.08);
  return g;
}

function schreibtisch() {
  const g = new THREE.Group();
  at(g, box(1.1, 0.03, 0.6, mat('#efe6d6'), 0.01), 0, 0.72, 0, 0.03);
  for (const [x, z] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) at(g, box(0.04, 0.72, 0.04, M.white(), 0.005), x, 0, z, 0.72);
  at(g, box(0.4, 0.02, 0.3, mat('#9ec1e8'), 0.005), -0.15, 0.75, 0, 0.02);
  at(g, box(0.25, 0.02, 0.32, mat('#f5d0e0'), 0.005), 0.25, 0.75, 0.05, 0.02);
  at(g, cyl(0.04, 0.04, 0.1, mat('#e0e0e0'), 12), 0.42, 0.75, -0.2, 0.1);
  // Buerostuhl
  const st = new THREE.Group();
  at(st, cyl(0.24, 0.24, 0.03, mat('#333'), 5), 0, 0.03, 0, 0.03);
  at(st, cyl(0.025, 0.025, 0.4, M.steel(), 8), 0, 0.06, 0, 0.4);
  at(st, box(0.45, 0.07, 0.45, mat('#3a3a3c'), 0.03), 0, 0.46, 0, 0.07);
  at(st, box(0.42, 0.45, 0.05, mat('#3a3a3c'), 0.03), 0, 0.55, 0.22, 0.45);
  st.position.set(0, 0, 0.45);
  g.add(st);
  return g;
}

function pflanzenregal() {
  const g = new THREE.Group();
  at(g, box(0.4, 0.02, 0.7, mat('#2b2b2b'), 0.005), 0, 0.25, 0, 0.02);
  at(g, box(0.4, 0.02, 0.7, mat('#2b2b2b'), 0.005), 0, 0.55, 0, 0.02);
  for (const [x, z] of [[-0.18, -0.33], [0.18, -0.33], [-0.18, 0.33], [0.18, 0.33]]) at(g, cyl(0.01, 0.01, 0.57, mat('#2b2b2b'), 6), x, 0, z, 0.57);
  for (const [y, z] of [[0.27, -0.2], [0.27, 0.15], [0.57, -0.15], [0.57, 0.2]]) {
    const p = pflanze(0.45, '#e9eef0', '#4f8a43');
    p.scale.setScalar(0.6);
    p.position.set(0, y, z);
    g.add(p);
  }
  return g;
}

// ---- Zimmer 2: Kinderzimmer
function kinderbett() {
  const g = new THREE.Group();
  at(g, box(0.98, 0.3, 2.05, M.white(), 0.02), 0, 0.1, 0, 0.3);
  at(g, box(0.9, 0.14, 1.95, mat('#c6bde0', { roughness: 1 }), 0.05), 0, 0.4, 0, 0.14);
  at(g, box(0.98, 0.25, 0.05, M.white(), 0.01), 0, 0.4, -1.0, 0.25);
  at(g, box(0.05, 0.2, 1.4, M.white(), 0.01), -0.47, 0.4, 0.2, 0.2);
  for (const [x, z] of [[-0.45, -1.0], [0.45, -1.0], [-0.45, 1.0], [0.45, 1.0]]) at(g, box(0.06, 0.1, 0.06, M.lightOak(), 0.01), x, 0, z, 0.1);
  // Pluesch: Pandas, Hase
  const panda = (x, z, s) => {
    const p = new THREE.Group();
    p.add(sphere(0.09, M.white()));
    const kopf = sphere(0.07, M.white());
    kopf.position.set(0, 0.11, 0.02);
    p.add(kopf);
    for (const ex of [-0.05, 0.05]) {
      const ohr = sphere(0.025, M.dark());
      ohr.position.set(ex, 0.17, 0.01);
      p.add(ohr);
      const fleck = sphere(0.02, M.dark());
      fleck.position.set(ex * 0.6, 0.12, 0.08);
      p.add(fleck);
    }
    p.scale.setScalar(s);
    p.position.set(x, 0.6, z);
    g.add(p);
  };
  panda(0.1, 0.5, 1.2);
  panda(-0.2, 0.75, 1);
  panda(0.25, 0.1, 0.9);
  at(g, sphere(0.1, mat('#9a6b44')), -0.15, 0.54, 0.25, 0.2);
  at(g, sphere(0.09, mat('#7cd36a')), 0.2, 0.54, -0.2, 0.18);
  at(g, sphere(0.12, M.white(), 1.2, 0.8, 1), 0.1, 0.54, -0.75, 0.2);
  return g;
}

function laufgitter() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const c = cv.getContext('2d');
  c.fillStyle = '#f7ead6';
  c.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = '#f2a07b';
    c.fillRect(i * 64 + 8, 34, 48, 10);
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(i * 64 + 32, 24, 11, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#222';
    c.beginPath();
    c.arc(i * 64 + 24, 14, 4, 0, Math.PI * 2);
    c.arc(i * 64 + 40, 14, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#6fae5c';
    c.fillRect(i * 64, 52, 64, 12);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  const s = 1.2;
  for (const [x, z, r] of [[0, -s / 2, 0], [0, s / 2, 0], [-s / 2, 0, Math.PI / 2], [s / 2, 0, Math.PI / 2]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(s, 0.62, 0.03), pm);
    p.position.set(x, 0.31, z);
    p.rotation.y = r;
    p.castShadow = true;
    g.add(p);
  }
  at(g, box(1.1, 0.03, 1.1, mat('#cde6f5', { roughness: 1 }), 0.01), 0, 0, 0, 0.03);
  return g;
}

function deckenhoehle() {
  const g = new THREE.Group();
  // Waeschestaender darunter
  for (const x of [-0.55, 0.55]) at(g, box(0.02, 0.9, 0.02, M.steel(), 0.005), x, 0, 0, 0.9);
  // Graue Decke als zeltartiges Tuch
  const geo = new THREE.PlaneGeometry(1.3, 1.1, 20, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = 0.9 - Math.pow(Math.abs(y) / 0.55, 1.6) * 0.85 + Math.sin(x * 6) * 0.03;
    pos.setXYZ(i, x, Math.max(z, 0.02), y);
  }
  geo.computeVertexNormals();
  const decke = new THREE.Mesh(geo, mat('#a8adb3', { roughness: 1, side: THREE.DoubleSide }));
  decke.castShadow = true;
  decke.receiveShadow = true;
  g.add(decke);
  return g;
}

function kommode(w = 0.9, h = 0.9, d = 0.45) {
  const g = new THREE.Group();
  at(g, box(w, h, d, M.white(), 0.015), 0, 0.04, 0, h);
  for (let i = 0; i < 4; i++) at(g, box(w - 0.06, 0.01, 0.01, mat('#e3e0d8'), 0.003), 0, 0.04 + (h / 4) * (i + 1) - 0.01, d / 2, 0.01);
  return g;
}

function ballon(color, height) {
  const g = new THREE.Group();
  at(g, cyl(0.003, 0.003, height - 0.15, mat('#666'), 4), 0, 0, 0, height - 0.15);
  const b = sphere(0.15, mat(color, { roughness: 0.25 }), 1, 1.15, 1);
  b.position.y = height;
  g.add(b);
  return g;
}

function spielzeugXylophon() {
  const g = new THREE.Group();
  at(g, box(0.6, 0.7, 0.4, M.white(), 0.015), 0, 0, 0, 0.7);
  at(g, box(0.62, 0.03, 0.42, M.lightOak(), 0.01), 0, 0.7, 0, 0.03);
  const farben = ['#e74c3c', '#f39c12', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];
  farben.forEach((c, i) => at(g, box(0.05, 0.02, 0.18 - i * 0.015, mat(c), 0.005), -0.15 + i * 0.06, 0.74, 0, 0.02));
  return g;
}

// ---- Zimmer 3: Schlafzimmer
function doppelbett() {
  const g = new THREE.Group();
  const rahmen = mat('#efe9e1');
  at(g, box(1.7, 0.3, 2.1, rahmen, 0.02), 0, 0.12, 0, 0.3);
  at(g, box(1.62, 0.18, 2.0, mat('#a9d3e7', { roughness: 1 }), 0.06), 0, 0.4, 0.02, 0.18);
  at(g, box(1.7, 0.6, 0.06, rahmen, 0.015), 0, 0.12, -1.05, 0.6);
  for (const [x, z] of [[-0.8, -1.0], [0.8, -1.0], [-0.8, 1.0], [0.8, 1.0]]) at(g, box(0.07, 0.12, 0.07, rahmen, 0.01), x, 0, z, 0.12);
  for (const x of [-0.42, 0.42]) {
    const k = box(0.6, 0.12, 0.4, mat('#f3efe7', { roughness: 1 }), 0.06);
    k.rotation.x = -0.15;
    at(g, k, x, 0.58, -0.78, 0.12);
  }
  // Zerwuehlte Decke
  const geo = new THREE.PlaneGeometry(1.5, 1.3, 24, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setXYZ(i, x, 0.62 + Math.sin(x * 5 + y * 3) * 0.05 + Math.cos(y * 7) * 0.03, y);
  }
  geo.computeVertexNormals();
  const decke = new THREE.Mesh(geo, mat('#ece2cf', { roughness: 1, side: THREE.DoubleSide }));
  decke.position.z = 0.3;
  decke.castShadow = true;
  g.add(decke);
  return g;
}

function nachttisch() {
  const g = new THREE.Group();
  at(g, box(0.42, 0.45, 0.38, M.lightOak(), 0.015), 0, 0.03, 0, 0.45);
  at(g, box(0.38, 0.18, 0.02, M.white(), 0.005), 0, 0.08, 0.19, 0.18);
  at(g, cyl(0.07, 0.07, 0.02, M.lightOak(), 12), 0, 0.48, 0, 0.02);
  for (let i = 0; i < 3; i++) {
    const b = cyl(0.008, 0.008, 0.25, M.lightOak(), 6);
    b.position.set(Math.cos(i * 2.1) * 0.04, 0.6, Math.sin(i * 2.1) * 0.04);
    g.add(b);
  }
  at(g, cyl(0.09, 0.09, 0.16, mat('#fbf8f0', { emissive: '#fff1d0', emissiveIntensity: 0.2 }), 20), 0, 0.68, 0, 0.16);
  return g;
}

function schiebeschrank(w = 2.2) {
  const g = new THREE.Group();
  at(g, box(w, 1.95, 0.6, M.white(), 0.01), 0, 0, 0, 1.95);
  at(g, box(w / 2 - 0.02, 1.85, 0.02, mat('#e3c9a3'), 0.004), w / 4, 0.05, 0.31, 1.85);
  at(g, box(0.02, 1.85, 0.03, mat('#3a2f2a'), 0.004), 0, 0.05, 0.32, 1.85);
  return g;
}

// ---- WC, Bad
function toilette() {
  const g = new THREE.Group();
  const w = mat('#fbfbfa', { roughness: 0.2 });
  at(g, box(0.4, 0.5, 0.12, w, 0.02), 0, 0.25, -0.22, 0.5);
  const s = sphere(0.19, w, 1, 0.55, 1.3);
  s.position.set(0, 0.3, 0.05);
  g.add(s);
  const deckel = sphere(0.18, w, 1, 0.08, 1.25);
  deckel.position.set(0, 0.42, 0.05);
  g.add(deckel);
  return g;
}

function lavabo(w = 0.5, doppelt = false) {
  const g = new THREE.Group();
  const keramik = mat('#fbfbfa', { roughness: 0.2 });
  at(g, box(w, 0.16, 0.42, keramik, 0.06), 0, 0.72, 0, 0.16);
  const n = doppelt ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i - 0.5) * (w / 2);
    at(g, cyl(0.13, 0.13, 0.01, mat('#d6e8ef', { roughness: 0.1 }), 20), x, 0.88, 0.02, 0.01);
    at(g, cyl(0.015, 0.015, 0.12, M.steel(), 8), x, 0.88, -0.16, 0.12);
  }
  return g;
}

function badewanne() {
  const g = new THREE.Group();
  const keramik = mat('#fbfbfa', { roughness: 0.2 });
  at(g, box(1.7, 0.55, 0.75, keramik, 0.06), 0, 0, 0, 0.55);
  at(g, box(1.55, 0.02, 0.6, mat('#9fd4ec', { roughness: 0.05, transparent: true, opacity: 0.85 }), 0.01), 0, 0.5, 0, 0.02);
  // Quietscheente
  const ente = new THREE.Group();
  ente.add(sphere(0.06, mat('#ffd23f', { roughness: 0.3 }), 1.2, 0.8, 1));
  const kopf = sphere(0.04, mat('#ffd23f', { roughness: 0.3 }));
  kopf.position.set(0.05, 0.06, 0);
  ente.add(kopf);
  const schnabel = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.04, 8), mat('#ff8f3d'));
  schnabel.rotation.z = -Math.PI / 2;
  schnabel.position.set(0.1, 0.06, 0);
  ente.add(schnabel);
  ente.position.set(0.3, 0.55, 0.05);
  g.add(ente);
  // Duschvorhang
  const vh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.2, 12, 1), mat('#f5f5f2', { side: THREE.DoubleSide, roughness: 1 }));
  const p = vh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 18) * 0.03);
  vh.geometry.computeVertexNormals();
  vh.position.set(-0.3, 1.15, 0.37);
  g.add(vh);
  return g;
}

function toepfchen() {
  const g = new THREE.Group();
  at(g, box(0.28, 0.18, 0.32, M.white(), 0.08), 0, 0, 0, 0.18);
  at(g, cyl(0.08, 0.08, 0.01, mat('#888'), 16), 0, 0.18, 0, 0.01);
  return g;
}

// ---- Kueche
function kuechenzeile(w, withSink = false, withHob = false) {
  const g = new THREE.Group();
  at(g, box(w, 0.86, 0.6, M.white(), 0.01), 0, 0.04, 0, 0.86);
  at(g, box(w + 0.01, 0.04, 0.62, mat('#7d7f82', { roughness: 0.6 }), 0.005), 0, 0.9, 0, 0.04);
  const n = Math.max(1, Math.round(w / 0.6));
  for (let i = 1; i < n; i++) at(g, box(0.008, 0.8, 0.01, mat('#e2dfd8'), 0.002), -w / 2 + (w / n) * i, 0.06, 0.3, 0.8);
  if (withSink) {
    at(g, box(0.5, 0.02, 0.4, M.steel(), 0.04), withSink, 0.93, 0, 0.02);
    at(g, cyl(0.015, 0.015, 0.25, M.steel(), 8), withSink, 0.94, -0.24, 0.25);
  }
  if (withHob) {
    at(g, box(0.58, 0.01, 0.5, M.dark(), 0.005), withHob, 0.94, 0, 0.01);
    at(g, box(0.56, 0.55, 0.02, M.dark(), 0.005), withHob, 0.15, 0.3, 0.55);
  }
  return g;
}

function hochschrankKueche(w) {
  const g = new THREE.Group();
  at(g, box(w, 2.0, 0.6, M.white(), 0.01), 0, 0, 0, 2.0);
  // Kuehlschranktuer mit Kinderzeichnungen
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#fbfaf7';
  c.fillRect(0, 0, 128, 256);
  const farben = ['#f49ac1', '#8fd18b', '#7fc6d9', '#f7c46c', '#c49af4', '#ff9a8a'];
  for (let i = 0; i < 6; i++) {
    c.fillStyle = '#ffffff';
    const x = 10 + (i % 2) * 58;
    const y = 30 + Math.floor(i / 2) * 70;
    c.fillRect(x, y, 52, 62);
    c.fillStyle = farben[i];
    c.beginPath();
    c.arc(x + 26, y + 28, 16, 0, Math.PI * 2);
    c.fill();
    c.fillRect(x + 10, y + 46, 32, 6);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const tuer = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  tuer.position.set(-w / 2 + 0.3, 1.05, 0.301);
  g.add(tuer);
  return g;
}

function lernturm() {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) at(g, box(0.04, 0.9, 0.04, M.white(), 0.01), x, 0, z, 0.9);
  at(g, box(0.44, 0.03, 0.44, M.white(), 0.01), 0, 0.45, 0, 0.03);
  at(g, box(0.44, 0.03, 0.2, M.white(), 0.01), 0, 0.2, 0.15, 0.03);
  at(g, box(0.3, 0.005, 0.22, mat('#ffd6e7'), 0.002), 0, 0.485, 0, 0.005);
  return g;
}

function wasserkocherUndCo() {
  const g = new THREE.Group();
  at(g, cyl(0.08, 0.09, 0.22, M.dark(), 16), -0.25, 0, 0, 0.22);
  at(g, cyl(0.14, 0.14, 0.24, M.steel(), 20), 0.1, 0, 0, 0.24);
  at(g, cyl(0.045, 0.04, 0.1, mat('#f2ede4'), 12), 0.35, 0, 0.1, 0.1);
  return g;
}

// ---- Balkon
function balkonSessel() {
  const g = new THREE.Group();
  const geflecht = mat('#7d8086', { roughness: 0.9 });
  at(g, box(0.62, 0.08, 0.6, geflecht, 0.02), 0, 0.32, 0, 0.08);
  const lehne = box(0.62, 0.55, 0.06, geflecht, 0.02);
  lehne.rotation.x = -0.25;
  at(g, lehne, 0, 0.38, -0.3, 0.55);
  for (const x of [-0.32, 0.32]) at(g, box(0.04, 0.05, 0.6, M.dark(), 0.01), x, 0.55, 0, 0.05);
  for (const [x, z] of [[-0.3, -0.27], [0.3, -0.27], [-0.3, 0.27], [0.3, 0.27]]) at(g, box(0.03, 0.34, 0.03, M.dark(), 0.005), x, 0, z, 0.34);
  return g;
}

function balkonTisch() {
  const g = new THREE.Group();
  at(g, cyl(0.3, 0.3, 0.02, mat('#b9bec3', { metalness: 0.3, roughness: 0.4 }), 32), 0, 0.55, 0, 0.02);
  at(g, cyl(0.02, 0.02, 0.55, M.dark(), 8), 0, 0, 0, 0.55);
  at(g, cyl(0.2, 0.2, 0.02, M.dark(), 16), 0, 0, 0, 0.02);
  return g;
}

function lampions(a, b) {
  const g = new THREE.Group();
  const farben = ['#f28b82', '#a8e6a3', '#fbe38e'];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const y = 1.25 - Math.sin(t * Math.PI) * 0.18;
    const l = sphere(0.07, mat(farben[i % 3], { emissive: farben[i % 3], emissiveIntensity: 0.35, roughness: 0.6 }));
    l.position.set(x, y, z);
    g.add(l);
  }
  return g;
}

function katzennetz(pts) {
  const g = new THREE.Group();
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const c = cv.getContext('2d');
  c.strokeStyle = 'rgba(30,30,30,0.7)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(64, 64);
  c.moveTo(64, 0);
  c.lineTo(0, 64);
  c.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const tt = t.clone();
    tt.repeat.set(len / 0.1, WALL_H / 0.1);
    tt.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, WALL_H), new THREE.MeshStandardMaterial({ map: tt, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set((ax + bx) / 2, WALL_H / 2, (az + bz) / 2);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    g.add(m);
    // Pfosten
    at(g, cyl(0.025, 0.025, WALL_H, M.steel(), 8), ax, 0, az, WALL_H);
  }
  // Bruestung unten
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), M.steel());
    r.position.set((ax + bx) / 2, 0.95, (az + bz) / 2);
    r.rotation.y = -Math.atan2(bz - az, bx - ax);
    g.add(r);
    const p = new THREE.Mesh(new THREE.BoxGeometry(len, 0.5, 0.03), mat('#8e9399'));
    p.position.set((ax + bx) / 2, 0.25, (az + bz) / 2);
    p.rotation.y = r.rotation.y;
    p.castShadow = true;
    g.add(p);
  }
  return g;
}

function hochbeet() {
  const g = new THREE.Group();
  at(g, box(1.0, 0.6, 0.4, mat('#4a4e54'), 0.01), 0, 0.2, 0, 0.6);
  for (const [x, z] of [[-0.45, -0.15], [0.45, -0.15], [-0.45, 0.15], [0.45, 0.15]]) at(g, box(0.04, 0.2, 0.04, mat('#4a4e54'), 0.005), x, 0, z, 0.2);
  for (let i = 0; i < 5; i++) {
    const p = pflanze(0.6, '#4a4e54', i % 2 ? '#8aa84f' : '#6e8d3e');
    p.scale.setScalar(0.7);
    p.position.set(-0.36 + i * 0.18, 0.62, 0);
    g.add(p);
  }
  return g;
}

function kinderstuhl(color) {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.5 });
  at(g, box(0.3, 0.04, 0.3, m, 0.02), 0, 0.3, 0, 0.04);
  at(g, box(0.3, 0.25, 0.04, m, 0.02), 0, 0.34, -0.13, 0.25);
  for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) at(g, cyl(0.025, 0.025, 0.3, m, 8), x, 0, z, 0.3);
  return g;
}

// ---- Vorplatz
function fussmatte() {
  const g = new THREE.Group();
  at(g, box(0.5, 0.015, 0.8, mat('#6f5747', { roughness: 1 }), 0.005), 0, 0, 0, 0.015);
  return g;
}

function einbauschrank() {
  const g = new THREE.Group();
  at(g, box(0.72, WALL_H, 2.5, mat('#f1ece2'), 0.01), 0, 0, 0, WALL_H).userData.wand = true;
  return g;
}

function puppenwagen() {
  const g = new THREE.Group();
  const lila = mat('#9b6fd0', { roughness: 0.6 });
  const lilaHell = mat('#c7a8ec', { roughness: 0.8 });
  // Wanne
  at(g, box(0.32, 0.18, 0.5, lila, 0.07), 0, 0.3, 0, 0.18);
  at(g, box(0.28, 0.03, 0.44, lilaHell, 0.01), 0, 0.46, 0, 0.03);
  // Verdeck
  const verdeck = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lila);
  verdeck.scale.set(1, 0.9, 0.8);
  verdeck.position.set(0, 0.48, -0.15);
  verdeck.rotation.x = -0.4;
  verdeck.castShadow = true;
  g.add(verdeck);
  // Gestell, Griff, Raeder
  for (const x of [-0.15, 0.15]) {
    at(g, box(0.015, 0.3, 0.015, M.steel(), 0.004), x, 0.05, -0.18, 0.3);
    at(g, box(0.015, 0.3, 0.015, M.steel(), 0.004), x, 0.05, 0.18, 0.3);
    const holm = box(0.015, 0.4, 0.015, M.steel(), 0.004);
    holm.rotation.x = 0.45;
    at(g, holm, x, 0.42, 0.33, 0.4);
  }
  const griff = cyl(0.015, 0.015, 0.32, mat('#3a2a44'), 8);
  griff.rotation.z = Math.PI / 2;
  griff.position.set(0, 0.8, 0.42);
  g.add(griff);
  for (const [x, z] of [[-0.16, -0.18], [0.16, -0.18], [-0.16, 0.18], [0.16, 0.18]]) {
    const r = cyl(0.055, 0.055, 0.025, M.dark(), 16);
    r.rotation.z = Math.PI / 2;
    r.position.set(x, 0.055, z);
    g.add(r);
  }
  // Puppe
  const kopf = sphere(0.045, mat('#f3d2bb'));
  kopf.position.set(0, 0.5, -0.1);
  g.add(kopf);
  return g;
}

function spielkiste(farbe = '#7cc6e8') {
  const g = new THREE.Group();
  at(g, box(0.5, 0.3, 0.36, mat(farbe, { roughness: 0.55 }), 0.04), 0, 0, 0, 0.3);
  at(g, box(0.44, 0.02, 0.3, mat('#3b3b3b'), 0.005), 0, 0.29, 0, 0.02);
  // Spielzeug, das herausschaut
  at(g, sphere(0.06, mat('#f1c40f')), -0.12, 0.27, 0.02, 0.12);
  at(g, box(0.08, 0.08, 0.08, mat('#e74c3c'), 0.01), 0.08, 0.27, -0.05, 0.08);
  at(g, sphere(0.05, M.white()), 0.13, 0.28, 0.07, 0.1);
  return g;
}

// ---------------------------------------------------------------- Aufbau
// Wandwinkel (Grad) fuer Moebel an schraegen Waenden
const ANG_OST = THREE.MathUtils.radToDeg(Math.atan2(10.42 - 2.53, 7.64 - 9.15)) - 90; // Ostwand
const ANG_Z3 = THREE.MathUtils.radToDeg(Math.atan2(6.77 - 5.98, 8.2 - 4.45)); // Wand Schlafzimmer/Wohnen

export function buildWohnung() {
  const root = new THREE.Group();

  // Umgebung: Wiese und Treppenhaus
  const wieseTex = tex.wiese();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: wieseTex, roughness: 1 }));
  wieseTex.repeat.set(30, 30);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(4, -0.01, 6);
  ground.receiveShadow = true;
  root.add(ground);

  const treppe = new THREE.Group();
  treppe.name = 'treppenhaus';
  const beton = mat('#c9ccd0', { roughness: 0.9 });
  at(treppe, box(1.9, 0.02, 4.0, mat('#b5b9be'), 0.005), 0, 0, 0, 0.02);
  for (let i = 0; i < 7; i++) at(treppe, box(1.0, 0.17 * (i + 1), 0.28, beton, 0.01), -0.4, 0, -1.9 + i * 0.28, 0.17 * (i + 1));
  treppe.position.set(-1.1, 0, 2.2);
  root.add(treppe);

  // Boeden
  for (const room of Object.values(ROOMS)) root.add(buildFloor(room));

  // Waende
  for (const [ax, az, bx, bz, t, ops] of WALLS) root.add(buildWallClean([ax, az], [bx, bz], t, ops));
  // Einbauschrank zwischen Vorplatz und Wohnen
  root.add(place(einbauschrank(), 2.1, 7.24));

  // Katzennetz am Balkon
  const netz = katzennetz([[7.49, 10.4], [7.15, 12.2], [4.06, 12.2], [4.13, 11.95]]);
  netz.name = 'katzennetz';
  root.add(netz);

  const add = (obj, x, z, rot = 0, y = 0) => root.add(place(obj, x, z, rot, y));

  // --- Wohnen / Essen
  add(teppich(2.0, 2.7), 6.25, 8.15, ANG_OST);
  add(sofa(), 7.35, 8.0, ANG_OST + 90);
  add(salontisch(), 5.3, 7.75, ANG_OST + 90);
  add(stehlampe(), 7.85, 6.85);
  add(sideboard(), 5.75, 6.62, ANG_Z3);
  add(pflanze(1.1), 6.85, 6.85);
  const auto = rutschauto();
  auto.name = 'rutschauto';
  add(auto, 3.95, 6.95, 10);
  const kb = kratzbaum();
  kb.name = 'kratzbaum';
  add(kb, 7.05, 10.05);
  const haus = haiHoehleMitHaus();
  haus.name = 'katzenhaus';
  add(haus, 7.25, 9.45, ANG_OST + 90);
  const korb = waeschekorb();
  korb.name = 'waeschekorb';
  add(korb, 6.55, 9.75, -15);
  add(futterstelle(), 6.3, 10.12);
  // Esstisch laengs zum Fenster, Stuehle stehen am Boden
  const tisch = esstisch();
  tisch.name = 'esstisch';
  add(tisch, 3.1, 11.05, 90);
  add(stuhl(false), 2.4, 10.7, -90);
  add(stuhl(false), 2.4, 11.4, -90);
  add(stuhl(false), 3.8, 11.4, 90);
  const tt = trippTrapp();
  tt.name = 'trippTrapp';
  add(tt, 3.8, 10.7, 90);
  add(haengeOrchidee(), 2.05, 11.75);
  add(haengeOrchidee(), 3.9, 11.7);
  add(tvMoebel(), 2.72, 7.35, -90);
  add(hochschrank(), 2.75, 6.35, -90);
  add(saugroboter(), 2.72, 8.25, -90);
  add(spielkueche(), 2.0, 9.35, -90);
  const wagen = puppenwagen();
  wagen.name = 'puppenwagen';
  add(wagen, 3.65, 9.55, -35);
  const kiste1 = spielkiste('#7cc6e8');
  kiste1.name = 'spielkiste-wohnen';
  add(kiste1, 4.8, 6.3, 12);
  const kiste2 = spielkiste('#f6a5c0');
  kiste2.name = 'spielkiste-kinderzimmer';
  add(kiste2, 4.55, 3.6, 180);

  // --- Kueche
  add(hochschrankKueche(1.5), -1.15, 10.35, -90);
  add(kuechenzeile(2.4, 0.15, -0.75), -0.25, 11.65, 180);
  add(kuechenzeile(1.3), -0.2, 9.4);
  add(wasserkocherUndCo(), -0.2, 9.45, 0, 0.94);
  add(lernturm(), 1.3, 9.75);

  // --- Bad und WC
  add(badewanne(), -0.6, 8.7, 0);
  add(lavabo(0.9, true), -1.2, 7.85, -90);
  add(toilette(), -1.2, 7.25, -90);
  add(toepfchen(), -0.55, 7.4, 30);
  add(toilette(), -1.2, 6.3, -90);
  add(lavabo(0.45), 0.2, 5.95, 0);

  // --- Vorplatz
  add(fussmatte(), 0.35, 4.95);

  // --- Zimmer 1: Klavierzimmer
  add(klavier(), 0.3, 2.65, -90);
  add(pflanzenregal(), 0.3, 1.35);
  add(katzenklo(), 1.0, 0.35);
  add(katzenklo(), 1.6, 0.35);
  add(aquariumKommode(), 2.1, 1.4, 90);
  add(schreibtisch(), 2.05, 3.0, 90);

  // --- Zimmer 2: Kinderzimmer
  add(kinderbett(), 5.15, 1.2, 0);
  add(laufgitter(), 3.75, 1.3);
  add(kommode(1.0, 0.9, 0.45), 2.88, 1.6, -90);
  add(spielzeugXylophon(), 5.35, 3.55, 90);
  add(ballon('#f0428f', 1.1), 4.55, 2.3);
  add(ballon('#8e5bd6', 1.0), 5.35, 2.7);

  // --- Zimmer 3: Schlafzimmer (Kopfteil an der Ostwand, Fenster an der Nordwand)
  add(doppelbett(), 7.55, 4.1, ANG_OST + 90);
  add(nachttisch(), 8.4, 2.95, ANG_OST + 90);
  add(nachttisch(), 8.15, 5.2, ANG_OST + 90);
  add(schiebeschrank(2.2), 6.0, 5.95, ANG_Z3 + 180);

  // --- Balkon
  add(balkonSessel(), 4.85, 10.95, 100);
  add(balkonSessel(), 4.6, 11.75, 80);
  add(balkonTisch(), 5.45, 11.4);
  add(hochbeet(), 6.0, 12.0, 0);
  add(pflanze(1.3, '#d8c6a8', '#4f8a43'), 6.95, 11.75);
  add(pflanze(1.0, '#5a5f66', '#6aa84f'), 7.05, 10.85);
  add(kinderstuhl('#7cc36b'), 5.3, 12.0, 10);
  add(kinderstuhl('#b8d4e6'), 6.65, 11.35, -30);
  root.add(lampions([4.6, 10.6], [7.3, 11.6]));

  return root;
}
