import * as THREE from 'three';
import { stuhl } from './wohnung.js';

// Startsituationen: Tageszeit, Taetigkeit der NPCs, Milis Startplatz.
// Jede Runde wird zufaellig gewaehlt, muss aber stimmig sein
// (z.B. Kind schlaeft am Abend, zwei NPCs nie auf demselben Platz).

// Sofa und Bett stehen schraeg an der Ostwand; Blickrichtung nach Westen.
const SOFA_ROT = 100.8;

// ------------------------------------------------------------ Tageszeiten
export const ZEITEN = {
  morgen: {
    name: 'Morgen', gewicht: 1,
    himmel: '#f6dcc0', boden: '#a8b38c', hemi: 1.2,
    sonne: { farbe: '#ffcf9a', staerke: 2.0, pos: [16, 7, 4] },
    lampen: [],
  },
  tag: {
    name: 'Tag', gewicht: 3,
    himmel: '#bfe0ef', boden: '#9db38a', hemi: 1.5,
    sonne: { farbe: '#fff1dc', staerke: 2.2, pos: [-6, 14, 16] },
    lampen: [],
  },
  abend: {
    name: 'Abend', gewicht: 2,
    himmel: '#3d3f6b', boden: '#4a4a5a', hemi: 0.45,
    sonne: { farbe: '#ff9a62', staerke: 0.5, pos: [-16, 5, 8] },
    lampen: ['stehlampe'],
  },
  nacht: {
    name: 'Nacht', gewicht: 1,
    himmel: '#141a33', boden: '#20243a', hemi: 0.22,
    sonne: { farbe: '#9fb4ff', staerke: 0.45, pos: [-8, 14, -6] },
    lampen: ['nachtlicht'],
  },
};

const LAMPEN = {
  stehlampe: { pos: [7.85, 1.45, 6.85], farbe: '#ffd9a0', staerke: 6, weite: 7 },
  nachtlicht: { pos: [5.45, 0.35, 0.35], farbe: '#ffb070', staerke: 1.2, weite: 3.5 },
  fernseher: { pos: [3.2, 0.95, 7.35], farbe: '#9cc8ff', staerke: 2.5, weite: 4.5 },
  kuechenlicht: { pos: [0.2, 1.25, 10.5], farbe: '#ffe2b8', staerke: 4, weite: 5 },
  leselampe: { pos: [8.4, 0.95, 2.95], farbe: '#ffd9a0', staerke: 2, weite: 3.5 },
  klavierlampe: { pos: [0.6, 1.4, 2.4], farbe: '#ffe2b8', staerke: 2.5, weite: 3.5 },
};

// ------------------------------------------------------------ Taetigkeiten
// platz: belegter Ort (zwei NPCs nie gleich). pose: stehen | sitzen | knien | liegen | rutschauto.
// y: Sitz- bzw. Liegehoehe. lampen: zusaetzliche Lichter bei Abend/Nacht.
export const TOCHTER = [
  { id: 'spielkueche', name: 'kocht an der Spielküche', zeiten: ['morgen', 'tag'], gewicht: 3, platz: 'spielkueche', x: 2.6, z: 9.35, rot: 90, pose: 'stehen' },
  { id: 'rutschauto', name: 'fährt Rutschauto', zeiten: ['tag'], gewicht: 3, platz: 'wohnen-mitte', x: 4.0, z: 8.3, rot: -60, pose: 'rutschauto' },
  { id: 'malen', name: 'malt am Salontisch', zeiten: ['tag'], gewicht: 3, platz: 'salontisch', x: 5.75, z: 8.35, rot: -110, pose: 'knien', prop: 'malblatt' },
  { id: 'bauen', name: 'baut einen Bauklötze-Turm', zeiten: ['tag'], gewicht: 2, platz: 'teppich', x: 5.55, z: 7.55, rot: 160, pose: 'knien', prop: 'bauturm' },
  { id: 'korb', name: 'spielt im Wäschekorb', zeiten: ['tag'], gewicht: 1, platz: 'waeschekorb', x: 6.55, z: 9.75, rot: 80, pose: 'sitzen', y: 0.12, prop: 'korbleer' },
  { id: 'buch', name: 'schaut ein Bilderbuch an', zeiten: ['tag'], gewicht: 2, platz: 'sofa-sued', x: 7.05, z: 8.55, rot: SOFA_ROT, pose: 'sitzen', y: 0.56, prop: 'buch' },
  { id: 'essen', name: 'isst im Hochstuhl', zeiten: ['morgen', 'tag'], gewicht: 2, platz: 'hochstuhl', x: 4.0, z: 10.55, rot: 90, pose: 'sitzen', y: 0.49, gemeinsam: 'essen' },
  { id: 'hoehle', name: 'spielt in der Deckenhöhle', zeiten: ['tag'], gewicht: 1, platz: 'kinderzimmer', x: 3.5, z: 3.55, rot: 180, pose: 'knien' },
  { id: 'klavier', name: 'klimpert auf dem Klavier', zeiten: ['tag'], gewicht: 0.5, platz: 'klavier', x: 0.95, z: 2.65, rot: 90, pose: 'stehen' },
  { id: 'schlafen', name: 'schläft', zeiten: ['abend', 'nacht'], gewicht: 1, platz: 'kinderbett', x: 5.15, z: 1.2, rot: 0, pose: 'liegen', y: 0.56, fuss: 0.62, decke: [0.8, 0.95] },
];

export const MUTTER = [
  { id: 'kochen', name: 'kocht', zeiten: ['morgen', 'tag', 'abend'], gewicht: 3, platz: 'herd', x: 0.45, z: 10.95, rot: 0, pose: 'stehen', lampen: ['kuechenlicht'] },
  { id: 'abwaschen', name: 'wäscht ab', zeiten: ['morgen', 'tag', 'abend'], gewicht: 2, platz: 'spuele', x: -0.4, z: 10.95, rot: 0, pose: 'stehen', lampen: ['kuechenlicht'] },
  { id: 'essen', name: 'isst mit der Tochter', zeiten: ['morgen', 'tag'], gewicht: 0, platz: 'esstisch', x: 2.75, z: 10.25, rot: 0, pose: 'sitzen', y: 0.47, gemeinsam: 'essen' },
  { id: 'waesche', name: 'faltet Wäsche', zeiten: ['tag', 'abend'], gewicht: 2, platz: 'sofa-nord', x: 7.25, z: 7.45, rot: SOFA_ROT, pose: 'sitzen', y: 0.56, prop: 'waeschestapel' },
  { id: 'fernsehen', name: 'sieht fern', zeiten: ['abend'], gewicht: 4, platz: 'sofa-nord', x: 7.25, z: 7.45, rot: SOFA_ROT, pose: 'sitzen', y: 0.56, lampen: ['fernseher'], tv: true },
  { id: 'arbeiten', name: 'arbeitet am Schreibtisch', zeiten: ['tag'], gewicht: 2, platz: 'schreibtisch', x: 1.5, z: 3.0, rot: -90, pose: 'sitzen', y: 0.53 },
  { id: 'klavier', name: 'spielt Klavier', zeiten: ['tag', 'abend'], gewicht: 1, platz: 'klavier', x: 0.95, z: 2.65, rot: 90, pose: 'sitzen', y: 0.52, lampen: ['klavierlampe'] },
  { id: 'giessen', name: 'giesst die Pflanzen auf dem Balkon', zeiten: ['morgen', 'tag'], gewicht: 1, platz: 'balkon', x: 6.25, z: 11.35, rot: 30, pose: 'stehen' },
  { id: 'lesen', name: 'liest im Bett', zeiten: ['abend'], gewicht: 1, platz: 'doppelbett', x: 7.55, z: 4.1, rot: SOFA_ROT, pose: 'liegen', y: 0.6, fuss: 0.95, decke: [1.4, 1.0], lampen: ['leselampe'] },
  { id: 'schlafen', name: 'schläft', zeiten: ['nacht'], gewicht: 1, platz: 'doppelbett', x: 7.55, z: 4.1, rot: SOFA_ROT, pose: 'liegen', y: 0.6, fuss: 0.95, decke: [1.4, 1.1] },
];

const MILI_PLAETZE = [
  { platz: 'teppich-mili', x: 5.75, z: 8.75, rot: 15 },
  { platz: 'gang', x: 1.2, z: 4.95, rot: 30 },
  { platz: 'kueche-boden', x: 0.9, z: 10.1, rot: -20 },
  { platz: 'katzenklo', x: 1.3, z: 1.05, rot: 10 },
  { platz: 'kratzbaum', x: 6.75, z: 9.95, rot: -30 },
  { platz: 'vor-tv', x: 3.5, z: 7.2, rot: -60 },
];

// ------------------------------------------------------------ Auswahl
function zufall(seed) {
  // mulberry32: auch aufeinanderfolgende Seeds ergeben unabhaengige Folgen
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gewichtet(liste, r) {
  const summe = liste.reduce((a, e) => a + e.gewicht, 0);
  let x = r() * summe;
  for (const e of liste) {
    x -= e.gewicht;
    if (x <= 0) return e;
  }
  return liste[liste.length - 1];
}

export function waehleSzene({ seed = Date.now(), zeit } = {}) {
  const r = zufall(seed);
  const zeitKey = zeit && ZEITEN[zeit] ? zeit : gewichtet(Object.entries(ZEITEN).map(([k, v]) => ({ k, gewicht: v.gewicht })), r).k;
  const tochter = gewichtet(TOCHTER.filter((t) => t.zeiten.includes(zeitKey)), r);
  // Gemeinsame Taetigkeiten (Essen) machen beide zusammen
  const mutter = tochter.gemeinsam
    ? MUTTER.find((t) => t.gemeinsam === tochter.gemeinsam)
    : gewichtet(MUTTER.filter((t) => !t.gemeinsam && t.zeiten.includes(zeitKey) && t.platz !== tochter.platz && !(tochter.platz === 'sofa-sued' && t.platz === 'sofa-nord' && t.id === 'waesche')), r);
  const belegt = new Set([tochter.platz, mutter.platz]);
  const freie = MILI_PLAETZE.filter((p) => !belegt.has(p.platz) && !(p.platz === 'teppich-mili' && ['malen', 'bauen'].includes(tochter.id)));
  const mili = freie[Math.floor(r() * freie.length)];
  return { zeit: zeitKey, tochter, mutter, mili };
}

// ------------------------------------------------------------ Posen
const HUEFTE = { mutter: 0.79, tochter: 0.32 };

function setzePose(npc, art, t) {
  const inner = npc;
  const hip = HUEFTE[npc.name];
  const g = (n) => inner.getObjectByName(n);
  const [ll, lr, al, ar, head] = ['legLeft', 'legRight', 'armLeft', 'armRight', 'head'].map(g);
  inner.position.set(0, 0, 0);
  inner.rotation.set(0, 0, 0);
  if (art === 'sitzen' || art === 'rutschauto') {
    const beine = art === 'rutschauto' ? -1.0 : -Math.PI / 2;
    ll.rotation.x = lr.rotation.x = beine;
    al.rotation.x = ar.rotation.x = -0.7;
    inner.position.y = (t.y ?? (art === 'rutschauto' ? 0.33 : 0.5)) - hip;
    inner.position.z = -0.12;
  } else if (art === 'knien') {
    ll.rotation.x = lr.rotation.x = Math.PI / 2;
    al.rotation.x = ar.rotation.x = -0.9;
    inner.position.y = 0.09 - hip;
    if (head) head.rotation.x = 0.25;
  } else if (art === 'liegen') {
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(0, t.y + 0.1, t.fuss ?? 0.8);
    al.rotation.z = 0.15;
    ar.rotation.z = -0.15;
  } else if (t.id === 'kochen' || t.id === 'abwaschen') {
    al.rotation.x = ar.rotation.x = -0.9;
  }
}

// ------------------------------------------------------------ Requisiten
function m(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });
}
function kiste(w, h, d, color) {
  const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(color));
  k.castShadow = true;
  k.receiveShadow = true;
  return k;
}

function baueProp(id) {
  const g = new THREE.Group();
  if (id === 'malblatt') {
    const blatt = kiste(0.3, 0.004, 0.21, '#fdfcf7');
    blatt.position.set(0, 0.5, 0.42);
    g.add(blatt);
    const farben = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71'];
    farben.forEach((c, i) => {
      const stift = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.09, 8), m(c));
      stift.rotation.z = Math.PI / 2;
      stift.rotation.y = i * 0.6;
      stift.position.set(-0.2 + i * 0.03, 0.51, 0.5 + i * 0.02);
      g.add(stift);
    });
    const kritzel = kiste(0.12, 0.002, 0.08, '#f49ac1');
    kritzel.position.set(0.04, 0.503, 0.4);
    g.add(kritzel);
  } else if (id === 'bauturm') {
    const farben = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#9b59b6'];
    farben.forEach((c, i) => {
      const k = kiste(0.08, 0.08, 0.08, c);
      k.position.set((i % 2) * 0.01, 0.04 + i * 0.08, 0.35);
      k.rotation.y = i * 0.3;
      g.add(k);
    });
    for (let i = 0; i < 4; i++) {
      const k = kiste(0.08, 0.08, 0.08, farben[i]);
      k.position.set(-0.25 + i * 0.12, 0.04, 0.5 + (i % 2) * 0.1);
      k.rotation.y = i;
      g.add(k);
    }
  } else if (id === 'buch') {
    const buch = kiste(0.24, 0.02, 0.18, '#ff8f6b');
    buch.position.set(0, 0.62, 0.2);
    buch.rotation.x = -0.6;
    g.add(buch);
  } else if (id === 'waeschestapel') {
    ['#e9dcd6', '#9da3aa', '#2a2a2a', '#f3d3cf'].forEach((c, i) => {
      const w = kiste(0.3, 0.04, 0.25, c);
      w.position.set(0, 0.6 + i * 0.04, -0.55);
      w.rotation.y = i * 0.15;
      g.add(w);
    });
  }
  return g;
}

// ------------------------------------------------------------ Anwenden
// Setzt Licht, NPC-Positionen, Posen und Requisiten. Gibt die erzeugten Objekte zurueck.
export function wendeSzeneAn(szene, { scene, wohnung, hemi, sonne, npcs, mili }) {
  const zeit = ZEITEN[szene.zeit];
  scene.background = new THREE.Color(zeit.himmel);
  if (scene.fog) scene.fog.color.set(zeit.himmel);
  hemi.color.set(zeit.sonne.farbe).lerp(new THREE.Color('#ffffff'), 0.5);
  hemi.groundColor.set(zeit.boden);
  hemi.intensity = zeit.hemi;
  sonne.color.set(zeit.sonne.farbe);
  sonne.intensity = zeit.sonne.staerke;
  sonne.position.set(zeit.sonne.pos[0] + 4, zeit.sonne.pos[1], zeit.sonne.pos[2] + 6);

  const extra = new THREE.Group();
  extra.name = 'szene';
  scene.add(extra);

  const dunkel = szene.zeit === 'abend' || szene.zeit === 'nacht';
  const lampen = new Set(zeit.lampen);
  for (const t of [szene.mutter, szene.tochter]) {
    if (t.lampen && (dunkel || t.tv)) t.lampen.forEach((l) => lampen.add(l));
  }
  for (const key of lampen) {
    const l = LAMPEN[key];
    const p = new THREE.PointLight(l.farbe, l.staerke, l.weite, 1.6);
    p.position.set(...l.pos);
    extra.add(p);
  }

  for (const [name, t] of [['mutter', szene.mutter], ['tochter', szene.tochter]]) {
    const npc = npcs[name];
    const huelle = new THREE.Group();
    huelle.name = `${name}-platz`;
    huelle.position.set(t.x, 0, t.z);
    huelle.rotation.y = -THREE.MathUtils.degToRad(t.rot);
    huelle.add(npc);
    setzePose(npc, t.pose, t);
    if (t.decke) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(t.decke[0], 0.12, t.decke[1]), m(name === 'tochter' ? '#c6bde0' : '#ece2cf', { roughness: 1 }));
      d.position.set(0, t.y + 0.15, (t.fuss ?? 0.8) - t.decke[1] / 2 - 0.02);
      d.castShadow = true;
      huelle.add(d);
    }
    if (t.prop) huelle.add(baueProp(t.prop));
    extra.add(huelle);

    if (t.pose === 'rutschauto') {
      const auto = wohnung.getObjectByName('rutschauto');
      if (auto) {
        auto.position.set(t.x, 0, t.z);
        auto.rotation.y = huelle.rotation.y + Math.PI / 2;
      }
    }
    if (t.prop === 'korbleer') {
      const korb = wohnung.getObjectByName('waeschekorb');
      if (korb) korb.children.slice(1).forEach((c) => (c.visible = false));
    }
  }

  // Beim Essen: Stuehle vom Tisch, Stuhl fuer die Mutter, Teller und Becher
  if (szene.mutter.gemeinsam === 'essen') {
    const tisch = wohnung.getObjectByName('esstisch');
    tisch?.traverse((o) => { if (o.name === 'stuhlOben') o.visible = false; });
    const st = stuhl(false);
    st.position.set(2.75, 0, 10.4);
    extra.add(st);
    const gedeck = (x, z, farbe) => {
      const teller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 24), m('#fbfaf6', { roughness: 0.3 }));
      teller.position.set(x, 0.77, z);
      teller.castShadow = true;
      extra.add(teller);
      const essen = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), m(farbe));
      essen.scale.y = 0.4;
      essen.position.set(x, 0.79, z);
      extra.add(essen);
      const becher = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 16), m('#cfe8f2', { transparent: true, opacity: 0.7, roughness: 0.1 }));
      becher.position.set(x + 0.16, 0.81, z - 0.05);
      becher.castShadow = true;
      extra.add(becher);
    };
    gedeck(2.75, 10.72, '#f2c46d');
    gedeck(3.5, 10.85, '#e8836b');
  }

  // Fernseher an oder aus
  const tv = wohnung.getObjectByName('tvBild');
  if (tv) {
    const an = szene.mutter.tv;
    tv.material.emissive.set(an ? '#7fb4ff' : '#000000');
    tv.material.emissiveIntensity = an ? 0.9 : 0;
  }

  mili.position.set(szene.mili.x, 0.02, szene.mili.z);
  mili.rotation.y = -THREE.MathUtils.degToRad(szene.mili.rot);
  return extra;
}
