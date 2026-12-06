import * as THREE from 'three';

// Kollision und Wegfindung.
// Jedes statische Mesh der Wohnung wird zu einem Quader mit Grundriss (4 Punkte in x/z)
// und Hoehe yMin..yMax. Waende reichen bis zur Decke. Daraus ergeben sich:
// - boden(x, z, y): auf welcher Hoehe Mili an dieser Stelle steht
// - blockiert(x, z, y, hoehe): ob ein Koerper dort hineinlaeuft
// - ein Raster fuer die Wegfindung der NPCs (A*)

const ZELLE = 0.5; // Raster fuer schnelle Suche

export function baueKollision(wohnung, { ignorieren = [] } = {}) {
  wohnung.updateMatrixWorld(true);
  const collider = [];
  const box = new THREE.Box3();
  const ecken = Array.from({ length: 8 }, () => new THREE.Vector3());

  wohnung.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (ignorieren.some((n) => istTeilVon(obj, n))) return;
    if (obj.material?.transparent && !obj.userData.wand && obj.material.opacity < 0.5 && !istTeilVon(obj, 'katzennetz')) return;
    const geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    box.copy(geo.boundingBox);
    const { min, max } = box;
    let i = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) ecken[i++].set(x, y, z).applyMatrix4(obj.matrixWorld);
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const e of ecken) {
      yMin = Math.min(yMin, e.y);
      yMax = Math.max(yMax, e.y);
    }
    if (yMax < 0.03 && !obj.userData.wand) return; // Boeden, Teppiche
    const poly = huelle2D(ecken);
    const flaeche = polyFlaeche(poly);
    if (flaeche < 0.004 && !obj.userData.wand) return; // duenne Stangen, Deko
    if (obj.userData.wand) yMax = 99;
    collider.push({ poly, yMin, yMax, mesh: obj, wand: !!obj.userData.wand, bbox: polyBox(poly) });
  });

  // Raeumlicher Index
  const index = new Map();
  const key = (ix, iz) => `${ix},${iz}`;
  collider.forEach((c, n) => {
    for (let ix = Math.floor(c.bbox.minX / ZELLE); ix <= Math.floor(c.bbox.maxX / ZELLE); ix++) {
      for (let iz = Math.floor(c.bbox.minZ / ZELLE); iz <= Math.floor(c.bbox.maxZ / ZELLE); iz++) {
        const k = key(ix, iz);
        if (!index.has(k)) index.set(k, []);
        index.get(k).push(n);
      }
    }
  });
  const kandidaten = (x, z) => index.get(key(Math.floor(x / ZELLE), Math.floor(z / ZELLE))) || [];

  // Zusaetzliche dynamische Collider (z.B. Schoss einer sitzenden Person, geschlossene Tuer)
  const dynamisch = new Set();

  function alle(x, z) {
    const liste = kandidaten(x, z).map((n) => collider[n]);
    for (const d of dynamisch) liste.push(d);
    return liste;
  }

  // Hoechste Oberflaeche unter (x, z), die nicht hoeher als y + stufe liegt.
  function boden(x, z, y = 0, stufe = 0.12) {
    let h = 0;
    for (const c of alle(x, z)) {
      if (c.wand || c.yMax > y + stufe || c.yMax <= h) continue;
      if (punktInPoly(x, z, c.poly)) h = c.yMax;
    }
    return h;
  }

  // Wuerde ein Koerper mit Radius r an (x, z) auf Hoehe y mit Hoehe hoehe anstossen?
  function blockiert(x, z, y, hoehe, r = 0.12, stufe = 0.12) {
    const punkte = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]];
    for (const [dx, dz] of punkte) {
      for (const c of alle(x + dx, z + dz)) {
        if (c.yMin >= y + hoehe || c.yMax <= y + stufe) continue;
        if (punktInPoly(x + dx, z + dz, c.poly)) return c;
      }
    }
    return null;
  }

  return { collider, boden, blockiert, dynamisch, raster: baueRaster(collider) };
}

function istTeilVon(obj, name) {
  for (let o = obj; o; o = o.parent) if (o.name === name) return true;
  return false;
}

// ---------------------------------------------------------------- Geometrie
function huelle2D(punkte3) {
  const p = punkte3.map((v) => [v.x, v.z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const unten = [];
  for (const q of p) {
    while (unten.length >= 2 && kreuz(unten[unten.length - 2], unten[unten.length - 1], q) <= 1e-9) unten.pop();
    unten.push(q);
  }
  const oben = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (oben.length >= 2 && kreuz(oben[oben.length - 2], oben[oben.length - 1], q) <= 1e-9) oben.pop();
    oben.push(q);
  }
  return unten.slice(0, -1).concat(oben.slice(0, -1));
}

function polyFlaeche(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

function polyBox(poly) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function punktInPoly(x, z, poly) {
  let drin = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) drin = !drin;
  }
  return drin;
}

// Kreis-Collider als Polygon (fuer dynamische Hindernisse)
export function kreisPoly(x, z, r, n = 10) {
  return Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r]);
}

// ---------------------------------------------------------------- Wegfindung
const RASTER = { x0: -1.8, z0: -0.4, schritt: 0.15, nx: 76, nz: 88 };

function baueRaster(collider) {
  const { x0, z0, schritt, nx, nz } = RASTER;
  const frei = new Uint8Array(nx * nz);
  const radius = 0.15;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * schritt;
      const z = z0 + iz * schritt;
      let ok = true;
      for (const c of collider) {
        if (c.yMin > 1.2 || c.yMax < 0.12) continue;
        const b = c.bbox;
        if (x < b.minX - radius || x > b.maxX + radius || z < b.minZ - radius || z > b.maxZ + radius) continue;
        if (punktInPoly(x, z, c.poly) || abstandPoly(x, z, c.poly) < radius) {
          ok = false;
          break;
        }
      }
      frei[iz * nx + ix] = ok ? 1 : 0;
    }
  }
  // Nur Zellen behalten, die von der Wohnungsmitte aus erreichbar sind (draussen faellt weg)
  const erreichbar = new Uint8Array(nx * nz);
  const start = Math.round((8.0 - z0) / schritt) * nx + Math.round((4.0 - x0) / schritt);
  const stapel = [start];
  erreichbar[start] = 1;
  while (stapel.length) {
    const i = stapel.pop();
    const ix = i % nx;
    const iz = Math.floor(i / nx);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const jx = ix + dx;
      const jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
      const j = jz * nx + jx;
      if (frei[j] && !erreichbar[j]) {
        erreichbar[j] = 1;
        stapel.push(j);
      }
    }
  }
  return { ...RASTER, frei: erreichbar };
}

function abstandPoly(x, z, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return d;
}

function zuZelle(r, x, z) {
  return [Math.round((x - r.x0) / r.schritt), Math.round((z - r.z0) / r.schritt)];
}

function naechsteFreie(r, ix, iz) {
  for (let rad = 0; rad < 12; rad++) {
    for (let dz = -rad; dz <= rad; dz++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
        const x = ix + dx;
        const z = iz + dz;
        if (x >= 0 && z >= 0 && x < r.nx && z < r.nz && r.frei[z * r.nx + x]) return [x, z];
      }
    }
  }
  return null;
}

// A* auf dem Raster. Gibt Liste von Punkten [x, z] zurueck (ohne Startpunkt) oder null.
export function findeWeg(raster, von, nach, sperren = []) {
  const r = raster;
  const s = naechsteFreie(r, ...zuZelle(r, von[0], von[1]));
  const g = naechsteFreie(r, ...zuZelle(r, nach[0], nach[1]));
  if (!s || !g) return null;
  const istGesperrt = (ix, iz) => {
    const x = r.x0 + ix * r.schritt;
    const z = r.z0 + iz * r.schritt;
    return sperren.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr);
  };
  const N = r.nx * r.nz;
  const kosten = new Float32Array(N).fill(Infinity);
  const vorher = new Int32Array(N).fill(-1);
  const zu = (ix, iz) => iz * r.nx + ix;
  const start = zu(...s);
  const ziel = zu(...g);
  kosten[start] = 0;
  const offen = [[0, start]];
  const h = (i) => Math.hypot((i % r.nx) - g[0], Math.floor(i / r.nx) - g[1]);
  const nachbarn = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let schritte = 0;
  while (offen.length && schritte++ < 20000) {
    // kleine Liste: lineare Suche nach dem Minimum genuegt
    let bi = 0;
    for (let i = 1; i < offen.length; i++) if (offen[i][0] < offen[bi][0]) bi = i;
    const [, akt] = offen.splice(bi, 1)[0];
    if (akt === ziel) break;
    const ax = akt % r.nx;
    const az = Math.floor(akt / r.nx);
    for (const [dx, dz, c] of nachbarn) {
      const nx = ax + dx;
      const nz = az + dz;
      if (nx < 0 || nz < 0 || nx >= r.nx || nz >= r.nz) continue;
      const ni = zu(nx, nz);
      if (!r.frei[ni] || (ni !== ziel && istGesperrt(nx, nz))) continue;
      if (dx && dz && (!r.frei[zu(ax + dx, az)] || !r.frei[zu(ax, az + dz)])) continue;
      const k = kosten[akt] + c;
      if (k < kosten[ni]) {
        kosten[ni] = k;
        vorher[ni] = akt;
        offen.push([k + h(ni), ni]);
      }
    }
  }
  if (vorher[ziel] === -1 && start !== ziel) return null;
  const weg = [];
  for (let i = ziel; i !== start && i !== -1; i = vorher[i]) weg.push([r.x0 + (i % r.nx) * r.schritt, r.z0 + Math.floor(i / r.nx) * r.schritt]);
  weg.reverse();
  // Weg glaetten: jeden zweiten Punkt weglassen, Ziel behalten
  return weg.filter((_, i) => i % 2 === 1 || i === weg.length - 1);
}
