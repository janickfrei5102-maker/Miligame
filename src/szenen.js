import * as THREE from 'three';
import { stuhl } from './wohnung.js';

// Tageszeiten, Taetigkeiten der NPCs, Licht und Requisiten.

const SOFA_ROT = 100.8; // Sofa und Doppelbett stehen schraeg an der Ostwand, Blick nach Westen

// ------------------------------------------------------------ Tageszeiten
// start: Uhrzeit (Stunde), zu der eine Runde in dieser Tageszeit beginnt
export const ZEITEN = {
  morgen: {
    name: 'Morgen', gewicht: 1, start: 7,
    himmel: '#f6dcc0', boden: '#a8b38c', hemi: 1.2,
    sonne: { farbe: '#ffcf9a', staerke: 2.0, pos: [16, 7, 4] },
    lampen: [],
  },
  tag: {
    name: 'Tag', gewicht: 3, start: 10,
    himmel: '#bfe0ef', boden: '#9db38a', hemi: 1.5,
    sonne: { farbe: '#fff1dc', staerke: 2.2, pos: [-6, 14, 16] },
    lampen: [],
  },
  abend: {
    name: 'Abend', gewicht: 2, start: 19.5,
    himmel: '#3d3f6b', boden: '#4a4a5a', hemi: 0.45,
    sonne: { farbe: '#ff9a62', staerke: 0.5, pos: [-16, 5, 8] },
    lampen: ['stehlampe'],
  },
  nacht: {
    name: 'Nacht', gewicht: 1, start: 23,
    himmel: '#141a33', boden: '#20243a', hemi: 0.22,
    sonne: { farbe: '#9fb4ff', staerke: 0.45, pos: [-8, 14, -6] },
    lampen: ['nachtlicht'],
  },
};

export function zeitZuStunde(stunde) {
  const h = ((stunde % 24) + 24) % 24;
  if (h >= 22.5 || h < 6.5) return 'nacht';
  if (h < 9) return 'morgen';
  if (h < 19) return 'tag';
  return 'abend';
}

const LAMPEN = {
  stehlampe: { pos: [7.85, 1.45, 6.85], farbe: '#ffd9a0', staerke: 6, weite: 7 },
  nachtlicht: { pos: [5.45, 0.35, 0.35], farbe: '#ffb070', staerke: 1.2, weite: 3.5 },
  fernseher: { pos: [3.2, 0.95, 7.35], farbe: '#9cc8ff', staerke: 2.5, weite: 4.5 },
  kuechenlicht: { pos: [0.2, 1.25, 10.5], farbe: '#ffe2b8', staerke: 4, weite: 5 },
  leselampe: { pos: [8.4, 0.95, 2.95], farbe: '#ffd9a0', staerke: 2, weite: 3.5 },
  klavierlampe: { pos: [0.6, 1.4, 2.4], farbe: '#ffe2b8', staerke: 2.5, weite: 3.5 },
};

// ------------------------------------------------------------ Taetigkeiten
// platz:   belegter Ort (zwei NPCs nie gleich)
// zustand: Animationszustand (npc-anim.js); pose: einfache Ersatzpose
// sitz:    Sitzhoehe; liege: Liegehoehe; fuss: Fussende beim Liegen (lokal z)
// ziel:    [x, z, y, radius] Stelle, an der Mili stoert, wenn sie dort ist (Blickfeld)
export const TOCHTER = [
  { id: 'spielkueche', name: 'kocht an der Spielküche', zeiten: ['morgen', 'tag'], gewicht: 3, platz: 'spielkueche', x: 2.6, z: 9.35, rot: 90, zustand: 'spielen', pose: 'stehen', ziel: [2.05, 9.35, 0.55, 0.4] },
  { id: 'rutschauto', name: 'fährt Rutschauto', zeiten: ['tag'], gewicht: 3, platz: 'wohnen-mitte', x: 4.0, z: 8.3, rot: -60, zustand: 'rutschauto', pose: 'rutschauto', faehrt: true },
  { id: 'malen', name: 'malt am Salontisch', zeiten: ['tag'], gewicht: 3, platz: 'salontisch', x: 5.75, z: 8.35, rot: -110, zustand: 'malen', pose: 'knien', prop: 'malblatt', ziel: [6.15, 8.2, 0.48, 0.35] },
  { id: 'bauen', name: 'baut einen Turm', zeiten: ['tag'], gewicht: 2, platz: 'teppich', x: 5.55, z: 7.55, rot: 160, zustand: 'spielen', pose: 'knien', prop: 'bauturm', ziel: [5.43, 7.2, 0, 0.35], turm: true },
  { id: 'korb', name: 'spielt im Wäschekorb', zeiten: ['tag'], gewicht: 1, platz: 'waeschekorb', x: 6.55, z: 9.75, rot: 80, zustand: 'sitzen', pose: 'sitzen', sitz: 0.12, prop: 'korbleer' },
  { id: 'buch', name: 'schaut ein Bilderbuch an', zeiten: ['tag'], gewicht: 2, platz: 'sofa-sued', x: 7.05, z: 8.55, rot: SOFA_ROT, zustand: 'buch', pose: 'sitzen', sitz: 0.56, prop: 'buch' },
  { id: 'essen', name: 'isst', zeiten: ['morgen', 'tag'], gewicht: 2, platz: 'hochstuhl', x: 4.0, z: 10.55, rot: 90, zustand: 'essen', pose: 'sitzen', sitz: 0.49, gemeinsam: 'essen', ziel: [2.95, 10.9, 0.76, 0.75] },
  { id: 'hoehle', name: 'spielt in der Deckenhöhle', zeiten: ['tag'], gewicht: 1, platz: 'kinderzimmer', x: 3.5, z: 3.55, rot: 180, zustand: 'spielen', pose: 'knien', ziel: [3.45, 3.25, 0, 0.5] },
  { id: 'klavier', name: 'klimpert auf dem Klavier', zeiten: ['tag'], gewicht: 0.5, platz: 'klavier', x: 0.95, z: 2.65, rot: 90, zustand: 'spielen', pose: 'stehen', ziel: [0.5, 2.65, 0.75, 0.5] },
  { id: 'schlafen', name: 'schläft', zeiten: ['abend', 'nacht'], gewicht: 1, platz: 'kinderbett', x: 5.15, z: 1.2, rot: 0, zustand: 'schlafen', pose: 'liegen', liege: 0.56, fuss: 0.62, decke: [0.8, 0.95], schlaeft: true, ziel: [5.15, 0.9, 0.55, 0.6] },
];

export const MUTTER = [
  { id: 'kochen', name: 'kocht', zeiten: ['morgen', 'tag', 'abend'], gewicht: 3, platz: 'herd', x: 0.45, z: 10.95, rot: 0, zustand: 'kochen', pose: 'arme', lampen: ['kuechenlicht'], ziel: [0.45, 11.6, 0.94, 0.45] },
  { id: 'abwaschen', name: 'wäscht ab', zeiten: ['morgen', 'tag', 'abend'], gewicht: 2, platz: 'spuele', x: -0.4, z: 10.95, rot: 0, zustand: 'abwaschen', pose: 'arme', lampen: ['kuechenlicht'], ziel: [-0.4, 11.6, 0.94, 0.45] },
  { id: 'essen', name: 'isst', zeiten: ['morgen', 'tag'], gewicht: 0, platz: 'esstisch', x: 2.75, z: 10.25, rot: 0, zustand: 'essen', pose: 'sitzen', sitz: 0.47, gemeinsam: 'essen', ziel: [2.95, 10.9, 0.76, 0.75] },
  { id: 'waesche', name: 'faltet Wäsche', zeiten: ['tag', 'abend'], gewicht: 2, platz: 'sofa-nord', x: 7.25, z: 7.45, rot: SOFA_ROT, zustand: 'waesche', pose: 'sitzen', sitz: 0.56, prop: 'waeschestapel', ziel: [7.1, 6.9, 0.6, 0.4] },
  { id: 'fernsehen', name: 'sieht fern', zeiten: ['abend'], gewicht: 4, platz: 'sofa-nord', x: 7.25, z: 7.45, rot: SOFA_ROT, zustand: 'fernsehen', pose: 'sitzen', sitz: 0.56, lampen: ['fernseher'], tv: true, ziel: [4.0, 7.35, 0, 0.7] },
  { id: 'arbeiten', name: 'arbeitet am Schreibtisch', zeiten: ['tag'], gewicht: 2, platz: 'schreibtisch', x: 1.6, z: 3.0, rot: -90, zustand: 'arbeiten', pose: 'sitzen', sitz: 0.53, ziel: [2.05, 3.0, 0.75, 0.45] },
  { id: 'klavier', name: 'spielt Klavier', zeiten: ['tag', 'abend'], gewicht: 1, platz: 'klavier', x: 0.85, z: 2.65, rot: 90, zustand: 'klavier', pose: 'sitzen', sitz: 0.52, lampen: ['klavierlampe'], ziel: [0.5, 2.65, 0.75, 0.5] },
  { id: 'giessen', name: 'giesst die Pflanzen auf dem Balkon', zeiten: ['morgen', 'tag'], gewicht: 1, platz: 'balkon', x: 6.25, z: 11.35, rot: 30, zustand: 'giessen', pose: 'stehen', draussen: true },
  { id: 'lesen', name: 'liest im Bett', zeiten: ['abend'], gewicht: 1, platz: 'doppelbett', x: 7.55, z: 4.1, rot: SOFA_ROT, zustand: 'buch', pose: 'liegen', liege: 0.6, fuss: 0.95, decke: [1.4, 1.0], lampen: ['leselampe'], ziel: [7.55, 4.1, 0.58, 0.9] },
  { id: 'schlafen', name: 'schläft', zeiten: ['nacht'], gewicht: 1, platz: 'doppelbett', x: 7.55, z: 4.1, rot: SOFA_ROT, zustand: 'schlafen', pose: 'liegen', liege: 0.6, fuss: 0.95, decke: [1.4, 1.1], schlaeft: true, ziel: [7.55, 4.1, 0.58, 0.9] },
];

// Sonderaufgabe: Katzenklo putzen
export const PUTZEN = { id: 'putzen', name: 'putzt das Katzenklo', zeiten: [], gewicht: 0, platz: 'katzenklo', x: 1.35, z: 1.05, rot: 180, zustand: 'putzen', pose: 'arme' };

export const MILI_PLAETZE = [
  { platz: 'teppich-mili', x: 5.75, z: 8.75, rot: 15 },
  { platz: 'gang', x: 1.2, z: 4.95, rot: 30 },
  { platz: 'kueche-boden', x: 0.9, z: 10.1, rot: -20 },
  { platz: 'katzenklo', x: 1.3, z: 1.05, rot: 10 },
  { platz: 'kratzbaum', x: 6.75, z: 9.95, rot: -30 },
  { platz: 'vor-tv', x: 3.5, z: 7.2, rot: -60 },
];

// ------------------------------------------------------------ Zufall und Auswahl
export function zufall(seed) {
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

export function gewichtet(liste, r) {
  const summe = liste.reduce((a, e) => a + e.gewicht, 0);
  if (summe <= 0) return liste[Math.floor(r() * liste.length)];
  let x = r() * summe;
  for (const e of liste) {
    x -= e.gewicht;
    if (x <= 0) return e;
  }
  return liste[liste.length - 1];
}

// Neue Taetigkeit fuer einen NPC waehlen, passend zur Tageszeit und ohne Platzkonflikt.
export function waehleTaetigkeit(wer, zeitKey, r, { besetzt = [], ohne = [] } = {}) {
  const liste = (wer === 'mutter' ? MUTTER : TOCHTER).filter(
    (t) => !t.gemeinsam && t.zeiten.includes(zeitKey) && !besetzt.includes(t.platz) && !ohne.includes(t.id),
  );
  return liste.length ? gewichtet(liste, r) : null;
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
  return { zeit: zeitKey, tochter, mutter, mili, seed };
}

// ------------------------------------------------------------ Ersatzposen
// Werden genutzt, solange keine Animationen (npc-anim.js) geladen sind.
const HUEFTE = { mutter: 0.79, tochter: 0.32 };

export function setzePose(npc, art, t = {}) {
  const hip = HUEFTE[npc.name] ?? 0.5;
  const g = (n) => npc.getObjectByName(n);
  const [ll, lr, al, ar, head] = ['legLeft', 'legRight', 'armLeft', 'armRight', 'head'].map(g);
  npc.position.set(0, 0, 0);
  npc.rotation.set(0, 0, 0);
  for (const j of [ll, lr, al, ar, head]) j?.rotation.set(0, 0, 0);
  if (art === 'sitzen' || art === 'rutschauto') {
    const beine = art === 'rutschauto' ? -1.0 : -Math.PI / 2;
    ll.rotation.x = lr.rotation.x = beine;
    al.rotation.x = ar.rotation.x = -0.7;
    npc.position.y = (t.sitz ?? (art === 'rutschauto' ? 0.33 : 0.5)) - hip;
    npc.position.z = -0.12;
  } else if (art === 'knien') {
    ll.rotation.x = lr.rotation.x = Math.PI / 2;
    al.rotation.x = ar.rotation.x = -0.9;
    npc.position.y = 0.09 - hip;
    if (head) head.rotation.x = 0.25;
  } else if (art === 'liegen') {
    npc.rotation.x = -Math.PI / 2;
    npc.position.set(0, (t.liege ?? 0.6) + 0.1, t.fuss ?? 0.8);
    if (al) al.rotation.z = 0.15;
    if (ar) ar.rotation.z = -0.15;
  } else if (art === 'arme') {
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

export function baueProp(id) {
  const g = new THREE.Group();
  g.name = `prop-${id}`;
  if (id === 'malblatt') {
    const blatt = kiste(0.3, 0.004, 0.21, '#fdfcf7');
    blatt.position.set(0, 0.5, 0.42);
    g.add(blatt);
    ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71'].forEach((c, i) => {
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
      k.name = 'turmstein';
      k.position.set((i % 2) * 0.01, 0.04 + i * 0.08, 0.35);
      k.rotation.y = i * 0.3;
      g.add(k);
    });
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

// ------------------------------------------------------------ Licht
// lichter: Map key -> PointLight (wird angepasst). extraLampen: [[key, auchTagsueber]]
export function setzeLicht(zeitKey, { scene, hemi, sonne, lichter, extraLampen = [] }) {
  const zeit = ZEITEN[zeitKey];
  scene.background = new THREE.Color(zeit.himmel);
  if (scene.fog) scene.fog.color.set(zeit.himmel);
  hemi.color.set(zeit.sonne.farbe).lerp(new THREE.Color('#ffffff'), 0.5);
  hemi.groundColor.set(zeit.boden);
  hemi.intensity = zeit.hemi;
  sonne.color.set(zeit.sonne.farbe);
  sonne.intensity = zeit.sonne.staerke;
  sonne.position.set(zeit.sonne.pos[0] + 4, zeit.sonne.pos[1], zeit.sonne.pos[2] + 6);
  const dunkel = zeitKey === 'abend' || zeitKey === 'nacht';
  const gewuenscht = new Set(zeit.lampen);
  for (const [key, immer] of extraLampen) if (dunkel || immer) gewuenscht.add(key);
  for (const [key, licht] of lichter) {
    if (!gewuenscht.has(key)) {
      lichter.delete(key);
      licht.removeFromParent();
    }
  }
  for (const key of gewuenscht) {
    if (lichter.has(key)) continue;
    const l = LAMPEN[key];
    const p = new THREE.PointLight(l.farbe, l.staerke, l.weite, 1.6);
    p.position.set(...l.pos);
    scene.add(p);
    lichter.set(key, p);
  }
}

// ------------------------------------------------------------ Taetigkeit am Ort einrichten / aufraeumen
// Gibt eine Funktion zurueck, die alles wieder entfernt.
export function richteTaetigkeitEin(t, wer, { wohnung, huelle, extra }) {
  const weg = [];
  if (t.decke) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(t.decke[0], 0.12, t.decke[1]), m(wer === 'tochter' ? '#c6bde0' : '#ece2cf', { roughness: 1 }));
    d.position.set(0, t.liege + 0.15, (t.fuss ?? 0.8) - t.decke[1] / 2 - 0.02);
    d.castShadow = true;
    huelle.add(d);
    weg.push(() => d.removeFromParent());
  }
  if (t.prop && t.prop !== 'korbleer') {
    const p = baueProp(t.prop);
    huelle.add(p);
    weg.push(() => p.removeFromParent());
  }
  if (t.prop === 'korbleer') {
    const korb = wohnung.getObjectByName('waeschekorb');
    const teile = korb ? korb.children.slice(1) : [];
    teile.forEach((c) => (c.visible = false));
    weg.push(() => teile.forEach((c) => (c.visible = true)));
  }
  if (t.tv) {
    const tv = wohnung.getObjectByName('tvBild');
    if (tv) {
      tv.material.emissive.set('#7fb4ff');
      tv.material.emissiveIntensity = 0.9;
      weg.push(() => (tv.material.emissiveIntensity = 0));
    }
  }
  if (t.gemeinsam === 'essen' && wer === 'mutter') {
    const tisch = wohnung.getObjectByName('esstisch');
    const oben = [];
    tisch?.traverse((o) => o.name === 'stuhlOben' && oben.push(o));
    oben.forEach((o) => (o.visible = false));
    const g = new THREE.Group();
    const st = stuhl(false);
    st.position.set(2.75, 0, 10.4);
    g.add(st);
    const gedeck = (x, z, farbe) => {
      const teller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 24), m('#fbfaf6', { roughness: 0.3 }));
      teller.position.set(x, 0.77, z);
      teller.castShadow = true;
      g.add(teller);
      const essen = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), m(farbe));
      essen.scale.y = 0.4;
      essen.position.set(x, 0.79, z);
      g.add(essen);
    };
    gedeck(2.75, 10.72, '#f2c46d');
    gedeck(3.5, 10.85, '#e8836b');
    extra.add(g);
    weg.push(() => {
      g.removeFromParent();
      oben.forEach((o) => (o.visible = true));
    });
  }
  return () => weg.forEach((f) => f());
}
