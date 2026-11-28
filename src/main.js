import * as THREE from 'three';
import { buildWohnung, MILI_START, NPC_START } from './wohnung.js';
import { createMutter, createTochter } from './npcs.js';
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
scene.add(new THREE.HemisphereLight('#fff6e8', '#9db38a', 1.5));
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

scene.add(buildWohnung());

const mili = createMili();
mili.position.set(MILI_START.x, 0.02, MILI_START.z);
mili.rotation.y = -THREE.MathUtils.degToRad(MILI_START.rotDeg);
mili.scale.setScalar(1.6); // im Spiel etwas groesser als real, damit man sie am Handy gut sieht
scene.add(mili);

const npcs = { mutter: createMutter(), tochter: createTochter() };
for (const [key, obj] of Object.entries(npcs)) {
  const p = NPC_START[key];
  obj.position.set(p.x, 0, p.z);
  obj.rotation.y = -THREE.MathUtils.degToRad(p.rotDeg);
  scene.add(obj);
}

// Kamera: Uebersicht von schraeg oben (Sueden), oder Nahansicht auf Mili mit ?view=mili
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 100);
function setView() {
  const view = params.get('view') || 'overview';
  const aspect = window.innerWidth / window.innerHeight;
  if (view === 'kueche') {
    camera.position.set(1.0, 3.0, 8.6);
    camera.lookAt(0.6, 0.7, 11.0);
  } else if (view === 'mili') {
    camera.position.set(MILI_START.x - 0.4, 2.3, MILI_START.z + 1.55);
    camera.lookAt(MILI_START.x, 0.35, MILI_START.z - 0.1);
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
