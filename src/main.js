import * as THREE from 'three';
import { buildWohnung } from './wohnung.js';
import { createMili } from './mili.js';
import { createMutter, createTochter } from './npcs.js';
import { waehleSzene, ZEITEN } from './szenen.js';
import { baueKollision } from './kollision.js';
import { erzeugeGegenstaende } from './gegenstaende.js';
import { erzeugeEingabe } from './eingabe.js';
import { erzeugeHud } from './hud.js';
import { Spiel } from './spiel.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const MILI_SKALA = 1.15; // etwas groesser als real, damit sie am Handy erkennbar bleibt

// Optionale Module (Animationen): fehlen sie, laeuft das Spiel mit einfachen Posen.
async function optional(pfad) {
  try {
    return await import(pfad);
  } catch (e) {
    console.warn(`Modul ${pfad} nicht geladen:`, e.message);
    return {};
  }
}
const [miliAnim, npcAnim] = await Promise.all([optional('./mili-anim.js'), optional('./npc-anim.js')]);

// ---------------------------------------------------------------- Renderer und Szene
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('spiel').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bfe0ef', 45, 110);
const hemi = new THREE.HemisphereLight('#fff6e8', '#9db38a', 1.5);
scene.add(hemi);
const sonne = new THREE.DirectionalLight('#fff1dc', 2.2);
sonne.target.position.set(4, 0, 6);
sonne.castShadow = true;
sonne.shadow.mapSize.set(2048, 2048);
Object.assign(sonne.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
sonne.shadow.bias = -0.0004;
sonne.shadow.normalBias = 0.02;
scene.add(sonne, sonne.target);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120);
function groesse() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 1 ? 50 : 40;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', groesse);
groesse();

const wohnung = buildWohnung();
scene.add(wohnung);
const kollision = baueKollision(wohnung, { ignorieren: ['treppenhaus', 'katzennetz'] });

const ui = document.getElementById('ui');
const eingabe = erzeugeEingabe(ui);
const hud = erzeugeHud(ui);
const fx = createEffects(scene);
const audio = createAudio();

// ---------------------------------------------------------------- Runde
let spiel = null;
let laeuft = false;

function neueRunde() {
  if (spiel) {
    spiel.extra.removeFromParent();
    spiel.gegenGruppe?.removeFromParent();
    for (const l of spiel.lichter.values()) l.removeFromParent();
    if (spiel.tuerCollider) kollision.dynamisch.delete(spiel.tuerCollider);
    for (const N of Object.values(spiel.n)) {
      N.aufraeumen?.();
      if (N.collider) kollision.dynamisch.delete(N.collider);
    }
    fx.alleStoppen?.();
    const auto = wohnung.getObjectByName('rutschauto');
    auto?.position.set(3.95, 0, 6.95);
  }
  const seed = params.has('seed') ? Number(params.get('seed')) : Date.now();
  const szene = waehleSzene({ seed, zeit: gewaehlteZeit === 'zufall' ? undefined : gewaehlteZeit });
  const extra = new THREE.Group();
  extra.name = 'runde';
  scene.add(extra);
  const gegen = erzeugeGegenstaende(scene, kollision);
  const mili = createMili();
  mili.scale.setScalar(MILI_SKALA);
  extra.add(mili);
  spiel = new Spiel({
    scene, camera, wohnung, kollision, extra, mili,
    npcs: { mutter: createMutter(), tochter: createTochter() },
    gegen, fx, audio, hud, eingabe, szene,
    licht: { hemi, sonne },
    anim: {
      mili: miliAnim.animateMili,
      npc: npcAnim.animateNpc,
      gesicht: npcAnim.setGesicht,
      haende: npcAnim.haendePosition,
    },
  });
  spiel.gegenGruppe = gegen.gruppe ?? scene.getObjectByName('gegenstaende');
  spiel.onEnde = zeigeEnde;
  window.__spiel = spiel;
  spiel.kameraZiel.copy(spiel.m.pos);
  spiel.kamera(10);
  return szene;
}

// Tageszeit fuer die Runde: am Startbildschirm waehlbar, wird gemerkt
const ZEIT_WAHL = [['morgen', '🌅 Morgen'], ['tag', '☀️ Tag'], ['abend', '🌆 Abend'], ['nacht', '🌙 Nacht'], ['zufall', '🎲 Zufall']];
let gewaehlteZeit = params.get('zeit') || (() => {
  try {
    return localStorage.getItem('mili-zeit');
  } catch (e) {
    return null;
  }
})() || 'tag';

function zeitWahl() {
  return `<div class="zeitwahl">${ZEIT_WAHL.map(([k, t]) => `<button data-zeit="${k}" class="${k === gewaehlteZeit ? 'aktiv' : ''}">${t}</button>`).join('')}</div>`;
}

// Startkarte mit Tageszeit-Auswahl; ein Klick auf eine Tageszeit baut die Runde neu
function zeigeStartKarte(titel, zusatz, knopf) {
  const szene = neueRunde();
  hud.zeigeStart({ titel, text: zusatz + zeitWahl() + beschreibe(szene) + (titel === 'Mili' ? HILFE : ''), knopf, onStart: starte });
  document.querySelectorAll('.zeitwahl button').forEach((b) => b.addEventListener('click', () => {
    gewaehlteZeit = b.dataset.zeit;
    try {
      localStorage.setItem('mili-zeit', gewaehlteZeit);
    } catch (e) {
      /* kein Speicher */
    }
    zeigeStartKarte(titel, zusatz, knopf);
  }));
}

function beschreibe(szene) {
  return `<p><b>${ZEITEN[szene.zeit].name}.</b> Mama ${szene.mutter.name}, das Kind ${szene.tochter.name}.</p>`;
}

const HILFE = `
  <p>Du bist <b>Mili</b>. Nerv Mama und das Kind, so viel du kannst. Aber pass auf: Rastet Mama aus, fliegst du raus.</p>
  <ul>
    <li><b>Links wischen:</b> laufen (weit wischen = rennen)</li>
    <li><b>Sprung:</b> auf Sofa, Tisch, Betten, Kratzbaum</li>
    <li><b>Aktion:</b> je nach Ort runterwerfen, auf den Schoss, anschmeissen, in Kisten sitzen, aufs Katzenklo …</li>
    <li><b>💨 Furz:</b> stinkt alle in der Nähe voll</li>
  </ul>
  <p class="klein">Tastatur: WASD/Pfeile, Leertaste, E, F für Furz, Shift zum Rennen</p>`;

function starte() {
  audio.unlock?.();
  audio.musik?.(true);
  laeuft = true;
  eingabe.sichtbar(true);
  hud.sichtbar(true);
}

function zeigeStart() {
  laeuft = false;
  eingabe.sichtbar(false);
  hud.sichtbar(false);
  zeigeStartKarte('Mili', '', 'Los gehts!');
}

function zeigeEnde({ punkte, rekord, neu }) {
  laeuft = false;
  eingabe.sichtbar(false);
  hud.zeigeStart({
    titel: 'Rausgeworfen!',
    text: `<p>Mama hat Mili ins Treppenhaus gesetzt. Draussen. Igitt.</p>
      <p class="gross">★ ${punkte}</p>
      <p>${neu ? 'Neuer Rekord!' : `Rekord: ${rekord}`}</p>`,
    knopf: 'Nochmal',
    onStart: () => zeigeStartKarte('Neue Runde', '', 'Los gehts!'),
  });
}

hud.knopfTon.addEventListener('click', () => {
  const stumm = hud.knopfTon.textContent === '🔊';
  hud.knopfTon.textContent = stumm ? '🔇' : '🔊';
  audio.stumm?.(stumm);
});
hud.knopfZoom.addEventListener('click', () => {
  if (spiel) spiel.kameraZoom = spiel.kameraZoom === 1 ? 0 : 1;
});

// ---------------------------------------------------------------- Schleife
const uhr = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(uhr.getDelta(), 0.05);
  if (spiel) {
    if (laeuft || spiel.vorbei) spiel.update(dt);
    else {
      spiel.animieren(dt);
      spiel.kamera(dt);
    }
  }
  fx.update(dt, camera);
  renderer.render(scene, camera);
});

if (params.has('direkt')) {
  neueRunde();
  starte();
} else zeigeStart();
window.__bereit = true;
