import * as THREE from 'three';
import { buildWohnung } from './wohnung.js';
import { createMutter, createTochter } from './npcs.js';
import { waehleSzene, wendeSzeneAn } from './szenen.js';
import { createMili } from './mili.js';

const params = new URLSearchParams(location.search);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe0ef');
scene.fog = new THREE.Fog('#bfe0ef', 45, 110);

// Licht: weicher Himmel plus warme Nachmittagssonne
const hemi = new THREE.HemisphereLight('#fff6e8', '#9db38a', 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
sun.position.set(-6, 14, 16);
sun.target.position.set(4, 0, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -9;
sun.shadow.camera.right = 9;
sun.shadow.camera.top = 9;
sun.shadow.camera.bottom = -9;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

const wohnung = buildWohnung();
scene.add(wohnung);

const mili = createMili();
mili.scale.setScalar(1.6); // im Spiel etwas groesser als real, damit man sie am Handy gut sieht
scene.add(mili);

const npcs = { mutter: createMutter(), tochter: createTochter() };
const szene = waehleSzene({
  seed: params.has('seed') ? Number(params.get('seed')) : Date.now(),
  zeit: params.get('zeit') || undefined,
});
wendeSzeneAn(szene, { scene, wohnung, hemi, sonne: sun, npcs, mili });
console.log(`Szene: ${szene.zeit}, Mutter ${szene.mutter.name}, Tochter ${szene.tochter.name}`);
window.__szene = szene;

// Kamera: Uebersicht von schraeg oben (Sueden), oder Nahansicht auf Mili mit ?view=mili
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 100);
function setView() {
  const view = params.get('view') || 'overview';
  const aspect = window.innerWidth / window.innerHeight;
  const nah = { mili: [mili.position, 0.35], mutter: [scene.getObjectByName('mutter-platz')?.position, 0.7], tochter: [scene.getObjectByName('tochter-platz')?.position, 0.45] }[view];
  if (nah && nah[0]) {
    // Nahansicht von schraeg oben (Sueden)
    const p = nah[0];
    camera.fov = 40;
    camera.position.set(p.x - 0.6, 2.9, p.z + 2.4);
    camera.lookAt(p.x, nah[1], p.z);
  } else {
    // Ganze Wohnung im Bild, auch im Hochformat
    // Abstand so waehlen, dass die ganze Breite (ca. 12 m) ins Bild passt
    camera.fov = aspect < 1 ? 50 : 32;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const dist = Math.max(6.2 / Math.tan(hfov / 2), 7.8 / Math.tan(vfov / 2));
    const target = new THREE.Vector3(3.75, 0, 6.3);
    const dir = new THREE.Vector3(0, Math.sin(THREE.MathUtils.degToRad(62)), Math.cos(THREE.MathUtils.degToRad(62)));
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}
setView();

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  setView();
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  const head = mili.getObjectByName('head');
  const tail = mili.getObjectByName('tail');
  if (head) head.rotation.y = Math.sin(t * 0.7) * 0.25;
  if (tail) tail.rotation.y = Math.sin(t * 1.6) * 0.12;
  renderer.render(scene, camera);
});
window.__ready = true;
