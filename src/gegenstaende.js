import * as THREE from 'three';

// Gegenstaende, die Mili herunterwerfen kann. Sie stehen auf Moebeln;
// die Hoehe wird beim Start aus der Kollision bestimmt.

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts });
}
function mesh(geo, material) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const BAUER = {
  tasse(farbe = '#f4efe6') {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 16), mat(farbe, { roughness: 0.3 }));
    k.position.y = 0.045;
    g.add(k);
    const h = mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 12), mat(farbe, { roughness: 0.3 }));
    h.position.set(0.05, 0.05, 0);
    g.add(h);
    return g;
  },
  glas() {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 16), mat('#d6eef6', { transparent: true, opacity: 0.55, roughness: 0.05 }));
    k.position.y = 0.05;
    g.add(k);
    return g;
  },
  vase() {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 16), mat('#7fb8c9', { roughness: 0.25 }));
    k.position.y = 0.1;
    g.add(k);
    for (let i = 0; i < 3; i++) {
      const b = mesh(new THREE.SphereGeometry(0.035, 10, 8), mat(['#f28b82', '#fbe38e', '#f7a8cd'][i]));
      b.position.set(Math.cos(i * 2) * 0.03, 0.25 + i * 0.02, Math.sin(i * 2) * 0.03);
      g.add(b);
    }
    return g;
  },
  fernbedienung() {
    const g = new THREE.Group();
    const k = mesh(new THREE.BoxGeometry(0.05, 0.02, 0.17), mat('#222326', { roughness: 0.4 }));
    k.position.y = 0.01;
    g.add(k);
    return g;
  },
  stiftebecher() {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 14), mat('#f3c94b'));
    k.position.y = 0.05;
    g.add(k);
    ['#e74c3c', '#3498db', '#2ecc71'].forEach((c, i) => {
      const s = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), mat(c));
      s.position.set(-0.015 + i * 0.015, 0.12, 0);
      s.rotation.z = (i - 1) * 0.2;
      g.add(s);
    });
    return g;
  },
  buch(farbe = '#5b8bd6') {
    const g = new THREE.Group();
    const k = mesh(new THREE.BoxGeometry(0.16, 0.035, 0.22), mat(farbe));
    k.position.y = 0.0175;
    g.add(k);
    return g;
  },
  bilderrahmen() {
    const g = new THREE.Group();
    const k = mesh(new THREE.BoxGeometry(0.16, 0.2, 0.02), mat('#2b2b2b'));
    k.position.y = 0.1;
    k.rotation.x = -0.15;
    g.add(k);
    const b = mesh(new THREE.PlaneGeometry(0.12, 0.15), mat('#e46a6a'));
    b.position.set(0, 0.1, 0.012);
    b.rotation.x = -0.15;
    g.add(b);
    return g;
  },
  teller() {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 20), mat('#fbfaf6', { roughness: 0.3 }));
    k.position.y = 0.01;
    g.add(k);
    return g;
  },
  zahnbecher() {
    const g = new THREE.Group();
    const k = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 12), mat('#f6d55c', { roughness: 0.4 }));
    k.position.y = 0.045;
    g.add(k);
    const b = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), mat('#e85d9e'));
    b.position.set(0.01, 0.11, 0);
    g.add(b);
    return g;
  },
  spielzeug() {
    const g = new THREE.Group();
    const k = mesh(new THREE.SphereGeometry(0.06, 14, 10), mat('#e74c3c', { roughness: 0.4 }));
    k.position.y = 0.06;
    g.add(k);
    return g;
  },
  pflanze() {
    const g = new THREE.Group();
    const t = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 12), mat('#e9e2d6'));
    t.position.y = 0.05;
    g.add(t);
    for (let i = 0; i < 4; i++) {
      const b = mesh(new THREE.SphereGeometry(0.05, 8, 6), mat('#5f9e4f', { roughness: 0.8 }));
      b.scale.set(1.3, 0.6, 0.8);
      b.position.set(Math.cos(i * 1.6) * 0.04, 0.15 + i * 0.02, Math.sin(i * 1.6) * 0.04);
      g.add(b);
    }
    return g;
  },
};

// [name, art, x, z, wert, besitzer] besitzer = wen es nervt, wenn es herunterfaellt
const LISTE = [
  ['Kaffeetasse', 'tasse', 0.95, 11.6, 15, 'mutter'],
  ['Teller', 'teller', -0.95, 11.55, 20, 'mutter'],
  ['Tasse', 'tasse', -0.3, 9.4, 15, 'mutter'],
  ['Vase', 'vase', 5.55, 6.45, 25, 'mutter'],
  ['Fernbedienung', 'fernbedienung', 6.35, 7.95, 10, 'mutter'],
  ['Wasserglas', 'glas', 3.3, 11.05, 15, 'mutter'],
  ['Bilderbuch', 'buch', 2.6, 11.0, 10, 'tochter'],
  ['Stiftebecher', 'stiftebecher', 2.1, 3.35, 15, 'mutter'],
  ['Bilderrahmen', 'bilderrahmen', 0.3, 2.2, 20, 'mutter'],
  ['Wasserglas', 'glas', 8.4, 2.95, 15, 'mutter'],
  ['Buch', 'buch', 8.2, 5.2, 10, 'mutter'],
  ['Zahnbecher', 'zahnbecher', -1.05, 7.75, 10, 'mutter'],
  ['Spielball', 'spielzeug', 2.85, 1.35, 10, 'tochter'],
  ['Spielzeug', 'spielzeug', 5.4, 3.45, 10, 'tochter'],
  ['Fischfutter', 'tasse', 2.1, 1.25, 15, 'mutter'],
  ['Topfpflanze', 'pflanze', 2.6, 7.05, 20, 'mutter'],
];

export function erzeugeGegenstaende(scene, kollision) {
  const gruppe = new THREE.Group();
  gruppe.name = 'gegenstaende';
  scene.add(gruppe);
  const liste = LISTE.map(([name, art, x, z, wert, besitzer], i) => {
    const obj = BAUER[art]();
    const y = kollision.boden(x, z, 5, 0);
    obj.position.set(x, y, z);
    obj.rotation.y = (i * 1.7) % (Math.PI * 2);
    gruppe.add(obj);
    return { name, obj, wert, besitzer, zustand: 'steht', vel: new THREE.Vector3(), spin: new THREE.Vector3(), startY: y };
  });

  // Physik der fallenden Gegenstaende. aufprall(g, staerke) wird beim harten Aufschlag gerufen.
  function update(dt, aufprall) {
    for (const g of liste) {
      if (g.zustand !== 'faellt') continue;
      g.vel.y -= 9.8 * dt;
      const p = g.obj.position;
      p.addScaledVector(g.vel, dt);
      g.obj.rotation.x += g.spin.x * dt;
      g.obj.rotation.z += g.spin.z * dt;
      const boden = kollision.boden(p.x, p.z, p.y + 0.05, 0.05);
      if (p.y <= boden) {
        p.y = boden;
        if (g.vel.y < -2) aufprall(g, -g.vel.y);
        g.vel.y *= -0.25;
        g.vel.x *= 0.5;
        g.vel.z *= 0.5;
        g.spin.multiplyScalar(0.5);
        if (Math.abs(g.vel.y) < 0.6) {
          g.zustand = 'liegt';
          g.obj.rotation.x = Math.round(g.obj.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
          g.obj.rotation.z = Math.PI / 2;
        }
      }
    }
  }

  function schubsen(g, richtung) {
    g.zustand = 'faellt';
    g.vel.set(richtung.x * 1.4, 1.2, richtung.z * 1.4);
    g.spin.set(4 + Math.random() * 4, 0, 3 + Math.random() * 3);
    g.obj.position.addScaledVector(richtung, 0.05);
  }

  return { liste, update, schubsen, gruppe };
}
