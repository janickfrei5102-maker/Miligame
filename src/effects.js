// Cartoon-Effekte fuer Mili: Stinkwolke, Zzz, Wutdampf, Sprechblasen, Punkte, Krach, Herzen, Traenen.
// Alles mit THREE.Sprite + CanvasTexture. Geteilte Texturen werden einmal gebaut,
// Text-Texturen pro Effekt und beim Ende wieder freigegeben.
import * as THREE from 'three';

const FONT = '"Fredoka One","Fredoka","Baloo 2","Nunito","Arial Rounded MT Bold","Comic Sans MS","Trebuchet MS",sans-serif';
const DUNKEL = '#3a2d2a';

// ---------------------------------------------------------------- Canvas-Helfer

function leinwand(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

function zuTextur(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function herzPfad(ctx, cx, cy, s) {
  // klassische Herzkurve, s = halbe Breite
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const px = cx + (x / 17) * s;
    const py = cy - (y / 17) * s - s * 0.08;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function sternPfad(ctx, cx, cy, ra, ri, zacken, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < zacken * 2; i++) {
    const r = i % 2 === 0 ? ra : ri;
    const a = rot + (i / (zacken * 2)) * Math.PI * 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------- Geteilte Texturen

const bauer = {
  wolke() {
    // Wolkenform aus Kreisen: weiss mit grauem Rand, wird per material.color eingefaerbt
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    const kreise = [[64, 70, 34], [40, 76, 24], [88, 76, 25], [52, 50, 24], [78, 52, 22], [64, 88, 24]];
    ctx.fillStyle = '#9a9a9a';
    for (const [x, y, r] of kreise) { ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.fill(); }
    const g = ctx.createLinearGradient(0, 20, 0, 115);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d6d6d6');
    ctx.fillStyle = g;
    for (const [x, y, r] of kreise) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(48, 46, 11, 7, -0.5, 0, Math.PI * 2); ctx.fill();
    return zuTextur(c);
  },
  stinkpuff() {
    // eigene gruene Puff-Wolke: kraeftiger Rand, halbtransparente Fuellung
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    const kreise = [[64, 70, 32], [38, 76, 22], [90, 76, 23], [50, 50, 22], [78, 50, 22], [64, 90, 22]];
    ctx.fillStyle = 'rgba(70,140,35,0.95)';
    for (const [x, y, r] of kreise) { ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of kreise) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createRadialGradient(56, 52, 6, 64, 70, 58);
    g.addColorStop(0, 'rgba(205,250,140,0.75)');
    g.addColorStop(1, 'rgba(140,215,80,0.55)');
    ctx.fillStyle = g;
    for (const [x, y, r] of kreise) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(46, 44, 10, 6, -0.5, 0, Math.PI * 2); ctx.fill();
    return zuTextur(c);
  },
  weich() {
    // weicher runder Puff fuer die Stinkwolke (Innenleben)
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    const g = ctx.createRadialGradient(56, 54, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(235,235,235,0.85)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return zuTextur(c);
  },
  linie() {
    // gewellte Stinklinie, an den Enden ausgeblendet
    const W = 64, H = 256;
    const [c, ctx] = leinwand(W, H);
    const pfad = () => {
      ctx.beginPath();
      for (let y = 18; y <= H - 18; y += 4) {
        const x = W / 2 + Math.sin((y / H) * Math.PI * 2 * 2.2) * 15;
        if (y === 18) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    };
    pfad(); ctx.strokeStyle = '#3f7a22'; ctx.lineWidth = 15; ctx.stroke();
    pfad(); ctx.strokeStyle = '#9fe060'; ctx.lineWidth = 7; ctx.stroke();
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.25, 'rgba(0,0,0,1)');
    g.addColorStop(0.75, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    return zuTextur(c);
  },
  fliege() {
    const S = 64;
    const [c, ctx] = leinwand(S, S);
    ctx.fillStyle = 'rgba(220,240,255,0.85)'; ctx.strokeStyle = '#555';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(22, 22, 12, 8, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(42, 22, 12, 8, 0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.ellipse(32, 38, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
    return zuTextur(c);
  },
  z() {
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    ctx.font = `900 108px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 20; ctx.strokeStyle = '#ffffff'; ctx.strokeText('Z', 64, 68);
    ctx.lineWidth = 10; ctx.strokeStyle = '#2b3d78'; ctx.strokeText('Z', 64, 68);
    const g = ctx.createLinearGradient(0, 20, 0, 110);
    g.addColorStop(0, '#d6ecff'); g.addColorStop(1, '#7fb6ff');
    ctx.fillStyle = g; ctx.fillText('Z', 64, 68);
    return zuTextur(c);
  },
  ader() {
    // Wut-Ader-Symbol (vier gebogene Ecken)
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    const cx = 64, cy = 64, L = 46, g = 13;
    const teil = (sx, sy) => {
      ctx.beginPath();
      ctx.moveTo(cx + sx * g, cy + sy * L);
      ctx.quadraticCurveTo(cx + sx * g * 0.15, cy + sy * g * 0.15, cx + sx * L, cy + sy * g);
    };
    const alle = (farbe, breite) => {
      ctx.strokeStyle = farbe; ctx.lineWidth = breite;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { teil(sx, sy); ctx.stroke(); }
    };
    alle('#ffffff', 26);
    alle('#c4121f', 16);
    alle('#ff4b4b', 8);
    return zuTextur(c);
  },
  stern() {
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    sternPfad(ctx, 64, 66, 56, 25, 5);
    ctx.lineWidth = 14; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = '#d98200'; ctx.stroke();
    const g = ctx.createLinearGradient(0, 10, 0, 120);
    g.addColorStop(0, '#fff6a0'); g.addColorStop(1, '#ffc81e');
    ctx.fillStyle = g; ctx.fill();
    return zuTextur(c);
  },
  blitz() {
    // Comic-Aufprall-Zacken
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    sternPfad(ctx, 64, 64, 60, 30, 10, 0.2);
    ctx.lineWidth = 6; ctx.strokeStyle = '#ff9a1f'; ctx.stroke();
    ctx.fillStyle = '#fff3b0'; ctx.fill();
    sternPfad(ctx, 64, 64, 36, 18, 10, 0.5);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    return zuTextur(c);
  },
  herz() {
    const S = 128;
    const [c, ctx] = leinwand(S, S);
    herzPfad(ctx, 64, 68, 50);
    ctx.lineWidth = 14; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = '#b3123e'; ctx.stroke();
    const g = ctx.createLinearGradient(0, 20, 0, 120);
    g.addColorStop(0, '#ff8fb0'); g.addColorStop(1, '#ff2e63');
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(42, 46, 10, 6, -0.6, 0, Math.PI * 2); ctx.fill();
    return zuTextur(c);
  },
  traene() {
    // Tropfen: runde Seite unten, Spitze oben
    const S = 64;
    const [c, ctx] = leinwand(S, S);
    const cx = 32, cy = 40, r = 16;
    const pfad = () => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 6, Math.PI + Math.PI / 6, false);
      ctx.lineTo(cx, cy - r * 2);
      ctx.closePath();
    };
    pfad(); ctx.lineWidth = 8; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    pfad(); ctx.lineWidth = 4; ctx.strokeStyle = '#1f6fc4'; ctx.stroke();
    const g = ctx.createLinearGradient(0, 8, 0, 58);
    g.addColorStop(0, '#bfe6ff'); g.addColorStop(1, '#4aa8ff');
    pfad(); ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(26, 38, 4, 6, 0.3, 0, Math.PI * 2); ctx.fill();
    return zuTextur(c);
  },
};

// ---------------------------------------------------------------- Text-Texturen (pro Effekt)

function textFarbe(text) {
  if (text === '♥') return '#ff2e63';
  if (text === '?' ) return '#2f6fe0';
  if (text === '#@!') return '#d0262a';
  if (/^!+$/.test(text)) return '#ff5226';
  return DUNKEL;
}

function blasenTextur(text, art) {
  const fs = text.length <= 3 ? 104 : 76;
  const mess = leinwand(4, 4)[1];
  mess.font = `900 ${fs}px ${FONT}`;
  const tw = text === '♥' ? 90 : mess.measureText(text).width;
  const bw = Math.max(Math.ceil(tw + 70), 160), bh = 150, tail = 50, m = 14;
  const W = bw + m * 2, H = bh + tail + m * 2;
  const [c, ctx] = leinwand(W, H);
  const x = m, y = m;
  let spitze; // Ankerpunkt (unten) relativ zur Canvas

  if (art === 'denken') {
    // Gedankenwolke: Ellipse aus Buckeln + zwei kleine Kreise
    const buckel = [];
    const n = Math.max(7, Math.round(bw / 34));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      buckel.push([x + bw / 2 + Math.cos(a) * (bw / 2 - 26), y + bh / 2 + Math.sin(a) * (bh / 2 - 26), 30]);
    }
    const klein = [[x + bw * 0.3, y + bh + 14, 13], [x + bw * 0.22, y + bh + tail - 6, 8]];
    ctx.fillStyle = DUNKEL;
    for (const [bx, by, r] of [...buckel, ...klein]) { ctx.beginPath(); ctx.arc(bx, by, r + 6, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(x + bw / 2, y + bh / 2, bw / 2 - 20 + 6, bh / 2 - 20 + 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const [bx, by, r] of [...buckel, ...klein]) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(x + bw / 2, y + bh / 2, bw / 2 - 20, bh / 2 - 20, 0, 0, Math.PI * 2); ctx.fill();
    spitze = [x + bw * 0.2, H - m + 4];
  } else {
    const r = 56;
    const t0 = x + Math.min(bw * 0.5, 110), t1 = x + Math.min(bw * 0.24, 46);
    const tip = [x + Math.min(bw * 0.16, 30), y + bh + tail];
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + bw, y, x + bw, y + bh, r);
    ctx.arcTo(x + bw, y + bh, x, y + bh, r);
    ctx.lineTo(t0, y + bh);
    ctx.quadraticCurveTo(t0 - 20, y + bh + tail * 0.6, tip[0], tip[1]);
    ctx.quadraticCurveTo(t1 + 6, y + bh + tail * 0.4, t1, y + bh);
    ctx.arcTo(x, y + bh, x, y, r);
    ctx.arcTo(x, y, x + bw, y, r);
    ctx.closePath();
    ctx.lineWidth = 12; ctx.strokeStyle = DUNKEL; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    // kleiner Glanz
    ctx.fillStyle = 'rgba(230,240,255,1)';
    ctx.beginPath(); ctx.ellipse(x + 34, y + 30, 14, 8, -0.4, 0, Math.PI * 2); ctx.fill();
    spitze = tip;
  }

  const tx = x + bw / 2, ty = y + bh / 2 + 4;
  if (text === '♥') {
    herzPfad(ctx, tx, ty + 4, 46);
    ctx.lineWidth = 7; ctx.strokeStyle = '#9e0f36'; ctx.stroke();
    ctx.fillStyle = '#ff2e63'; ctx.fill();
  } else {
    ctx.font = `900 ${fs}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const farbe = textFarbe(text);
    if (farbe !== DUNKEL) { ctx.lineWidth = 9; ctx.strokeStyle = DUNKEL; ctx.strokeText(text, tx, ty); }
    ctx.fillStyle = farbe; ctx.fillText(text, tx, ty);
  }
  return { tex: zuTextur(c), w: W, h: H, anker: [spitze[0] / W, 1 - spitze[1] / H] };
}

function punkteTextur(text, farbe) {
  const fs = 96;
  const mess = leinwand(4, 4)[1];
  mess.font = `900 ${fs}px ${FONT}`;
  const tw = mess.measureText(text).width;
  const W = Math.ceil(tw + 60), H = 140;
  const [c, ctx] = leinwand(W, H);
  ctx.font = `900 ${fs}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 22; ctx.strokeStyle = DUNKEL; ctx.strokeText(text, W / 2, H / 2 + 4);
  ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.strokeText(text, W / 2, H / 2 + 4);
  ctx.fillStyle = farbe; ctx.fillText(text, W / 2, H / 2 + 4);
  // Glanzstreifen oben
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, 0, W, H * 0.42);
  return { tex: zuTextur(c), w: W, h: H };
}

// ---------------------------------------------------------------- Hauptfunktion

export function createEffects(scene, opts = {}) {
  const texCache = {};
  const tex = (name) => texCache[name] || (texCache[name] = bauer[name]());
  const aktiv = new Set();
  const blasenProObjekt = new WeakMap();

  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const rechts = new THREE.Vector3(1, 0, 0); // Kamera-Rechts, wird in update gesetzt
  const kamPos = new THREE.Vector3(0, 5, 10);
  let kamera = null;

  function sprite(map, { depthTest = true, ui = false, farbe = 0xffffff, opacity = 1 } = {}) {
    const mat = new THREE.SpriteMaterial({
      map, color: farbe, transparent: true, opacity, depthWrite: false, depthTest,
      toneMapped: false, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.renderOrder = ui ? 1000 : 10;
    s.frustumCulled = false;
    scene.add(s);
    return s;
  }
  function weg(s) {
    scene.remove(s);
    s.material.dispose();
  }

  // Groessenfaktor fuer UI-artige Sprites: bleibt auch aus der Uebersicht lesbar
  function uiFaktor(pos) {
    const d = pos.distanceTo(kamPos);
    return (api.uiSkala ?? 1) * Math.max(1, d / 4);
  }
  // milder Faktor fuer Figuren-Effekte (Zzz, Herzen, Dampf, Traenen)
  function figFaktor(pos) {
    const d = pos.distanceTo(kamPos);
    return Math.pow(Math.max(1, d / 5), 0.6);
  }

  function anker(obj, offsetY, out) {
    if (obj.isVector3) out.copy(obj); else obj.getWorldPosition(out);
    out.y += offsetY;
    return out;
  }

  // Kleines Partikel-Set
  class Teilchen {
    constructor() { this.liste = []; }
    neu(map, spriteOpts, props) {
      const p = { s: sprite(map, spriteOpts), alter: 0, leben: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), ...props };
      this.liste.push(p);
      return p;
    }
    schritt(dt, fn) {
      for (let i = this.liste.length - 1; i >= 0; i--) {
        const p = this.liste[i];
        p.alter += dt;
        const t = p.alter / p.leben;
        if (t >= 1) { weg(p.s); this.liste.splice(i, 1); continue; }
        fn(p, t, dt);
      }
    }
    leeren() { for (const p of this.liste) weg(p.s); this.liste.length = 0; }
    get anzahl() { return this.liste.length; }
  }

  function starte(e) { aktiv.add(e); return e; }
  // Handle mit stop(): sanftes Ausklingen
  function handle(e, extra = {}) {
    extra.stop = () => { e.stopp = true; };
    Object.defineProperty(extra, 'aktiv', { get: () => aktiv.has(e), enumerable: true });
    return extra;
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const glatt = (t) => t * t * (3 - 2 * t);
  const ausEin = (t, a, b) => Math.min(1, t / a) * Math.min(1, (1 - t) / b);
  const popKurve = (t) => { // 0..1 mit Ueberschwinger
    if (t >= 1) return 1;
    return 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  };

  // ------------------------------------------------ Stinkwolke
  function stinkwolke(position, staerke = 1) {
    const h = { position: position.clone(), staerke };
    const puffs = [];
    const NP = 11;
    for (let i = 0; i < NP; i++) {
      const weich = i >= 8;
      puffs.push({
        s: sprite(weich ? tex('weich') : tex('stinkpuff'), { farbe: weich ? 0x8fd14f : 0xffffff, opacity: 0 }),
        a: (i / NP) * Math.PI * 2 + rand(-0.3, 0.3),
        r: weich ? rand(0.0, 0.3) : rand(0.5, 0.78),
        hy: weich ? rand(0.25, 0.45) : rand(0.12, 0.5),
        gr: weich ? rand(0.75, 0.95) : rand(0.38, 0.52),
        w: rand(0.15, 0.35) * (Math.random() < 0.5 ? -1 : 1),
        ph: rand(0, 6.28),
        op: weich ? 0.3 : 0.9,
      });
    }
    const linien = new Teilchen();
    const fliegen = [0, 1].map((i) => ({ s: sprite(tex('fliege'), { opacity: 0 }), ph: i * 3.1, sp: rand(3, 4.5) }));
    let R = 1.5 * Math.max(0, staerke), zeit = 0, fade = 0, naechste = 0;

    const e = {
      update(dt) {
        zeit += dt;
        const st = Math.max(0, h.staerke);
        const ziel = Math.min(3, 1.5 * st);
        R += (ziel - R) * Math.min(1, dt * 2);
        fade = e.stopp ? Math.max(0, fade - dt * 1.4) : Math.min(1, fade + dt * 1.5);
        const sicht = fade * Math.min(1, st * 2);
        const H = Math.min(R * 0.55, 1.3);
        const c = h.position;
        for (const p of puffs) {
          p.a += p.w * dt;
          const puls = 1 + 0.1 * Math.sin(zeit * 2.2 + p.ph);
          p.s.position.set(
            c.x + Math.cos(p.a) * p.r * R,
            c.y + p.hy * H * 2 + Math.sin(zeit * 1.3 + p.ph) * 0.05 * R,
            c.z + Math.sin(p.a) * p.r * R);
          const g = p.gr * R * puls;
          p.s.scale.set(g, g, 1);
          p.s.material.opacity = p.op * sicht;
          p.s.material.rotation = Math.sin(zeit * 0.4 + p.ph) * 0.15;
        }
        // Stinklinien steigen auf
        naechste -= dt;
        if (!e.stopp && sicht > 0.05 && naechste <= 0 && linien.anzahl < 3 + Math.round(st * 3)) {
          naechste = rand(0.25, 0.5) / Math.max(0.5, st);
          const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 0.55 * R;
          linien.neu(tex('linie'), { opacity: 0 }, {
            leben: rand(1.8, 2.6), ph: rand(0, 6.28),
            ox: Math.cos(a) * r, oz: Math.sin(a) * r, oy: H * rand(0.6, 1.1),
            gr: rand(0.85, 1.15),
          });
        }
        linien.schritt(dt, (p, t) => {
          const lh = Math.min(0.8, 0.4 + R * 0.2) * p.gr;
          p.s.position.set(
            c.x + p.ox + Math.sin(zeit * 3 + p.ph) * 0.05,
            c.y + p.oy + t * 0.9 * p.gr + lh * 0.3,
            c.z + p.oz);
          p.s.scale.set(lh * 0.25, lh, 1);
          p.s.material.rotation = Math.sin(zeit * 2.5 + p.ph) * 0.18;
          p.s.material.opacity = Math.sin(Math.PI * t) * sicht;
        });
        for (const f of fliegen) {
          f.ph += dt * f.sp;
          const fr = R * 0.45;
          f.s.position.set(c.x + Math.cos(f.ph) * fr, c.y + H * 1.2 + Math.sin(f.ph * 2.3) * 0.15, c.z + Math.sin(f.ph) * fr);
          f.s.scale.set(0.09, 0.09, 1);
          f.s.material.opacity = st > 0.4 ? sicht : 0;
        }
        return !(e.stopp && fade <= 0);
      },
      dispose() {
        for (const p of puffs) weg(p.s);
        for (const f of fliegen) weg(f.s);
        linien.leeren();
      },
    };
    starte(e);
    return handle(e, h);
  }

  // ------------------------------------------------ Zzz
  function zzz(object3d, offsetY = 0.5) {
    const zs = new Teilchen();
    let naechste = 0;
    const e = {
      update(dt) {
        naechste -= dt;
        if (!e.stopp && naechste <= 0) {
          naechste = 0.85;
          anker(object3d, offsetY, _v);
          zs.neu(tex('z'), { ui: false }, { leben: 2.6, start: _v.clone(), dir: rechts.clone(), ph: rand(0, 6) });
        }
        anker(object3d, offsetY, _w);
        zs.schritt(dt, (p, t) => {
          // Start folgt dem Objekt leicht, damit die Zs beim Schlafen am Kopf bleiben
          p.start.lerp(_w, Math.min(1, dt * 2));
          const seit = 0.08 + t * 0.35 + Math.sin(t * 6 + p.ph) * 0.04;
          p.s.position.copy(p.start).addScaledVector(p.dir, seit);
          p.s.position.y += t * 0.55;
          const g = (0.16 + t * 0.22) * figFaktor(p.start);
          p.s.scale.set(g, g, 1);
          p.s.material.rotation = -0.25 + Math.sin(t * 5 + p.ph) * 0.2;
          p.s.material.opacity = ausEin(t, 0.12, 0.35);
        });
        return !(e.stopp && zs.anzahl === 0);
      },
      dispose() { zs.leeren(); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Wutdampf
  function wutDampf(object3d, offsetY = 0.3) {
    const dampf = new Teilchen();
    const ader = sprite(tex('ader'), { depthTest: false, ui: true, opacity: 0 });
    let zeit = 0, naechste = 0, seite = 1, fade = 0;
    const e = {
      update(dt) {
        zeit += dt;
        fade = e.stopp ? Math.max(0, fade - dt * 4) : Math.min(1, fade + dt * 6);
        anker(object3d, offsetY, _w);
        const ff = figFaktor(_w);
        // Stoesse: 1.1 s pusten, 0.5 s Pause
        const zyklus = zeit % 1.6;
        naechste -= dt;
        if (!e.stopp && zyklus < 1.1 && naechste <= 0) {
          naechste = 0.09;
          seite = -seite;
          const dir = rechts.clone().multiplyScalar(seite);
          dampf.neu(tex('wolke'), {}, {
            leben: rand(0.55, 0.8),
            pos: _w.clone().addScaledVector(dir, 0.1),
            vel: dir.multiplyScalar(rand(0.5, 0.8)).add(_v.set(0, rand(0.9, 1.3), 0)),
            g0: rand(0.08, 0.12), rot: rand(-1, 1),
          });
        }
        dampf.schritt(dt, (p, t) => {
          p.vel.multiplyScalar(1 - dt * 2.2);
          p.pos.addScaledVector(p.vel, dt);
          p.s.position.copy(p.pos);
          const g = (p.g0 + t * 0.3) * ff;
          p.s.scale.set(g, g, 1);
          p.s.material.rotation = p.rot * t;
          p.s.material.opacity = 0.95 * Math.min(1, t / 0.08) * (1 - t * t);
        });
        // Ader pocht
        const puls = 1 + 0.3 * Math.pow(Math.abs(Math.sin(zeit * 7)), 3);
        const g = 0.2 * puls * fade * ff;
        ader.position.copy(_w).addScaledVector(rechts, 0.17 * ff);
        ader.position.y += 0.1 * ff;
        ader.scale.set(g, g, 1);
        ader.material.opacity = fade;
        return !(e.stopp && fade <= 0 && dampf.anzahl === 0);
      },
      dispose() { dampf.leeren(); weg(ader); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Sprech-/Denkblase
  function blase(object3d, text = '!', offsetY = 0.5, dauer = 1.8, optionen = {}) {
    const alt = blasenProObjekt.get(object3d);
    if (alt) alt.stop();
    const { tex: t, w, h, anker: ak } = blasenTextur(String(text), optionen.art);
    const s = sprite(t, { depthTest: false, ui: true });
    s.center.set(ak[0], ak[1]);
    const basis = (optionen.groesse ?? 0.34);
    let zeit = 0, aus = -1;
    const e = {
      update(dt) {
        zeit += dt;
        if (aus < 0 && (e.stopp || zeit >= dauer)) aus = 0;
        let k;
        if (aus >= 0) { aus += dt; k = Math.max(0, 1 - aus / 0.14); k = k * (1 + 0.25 * Math.sin(aus * 20)); }
        else k = popKurve(Math.min(1, zeit / 0.28));
        anker(object3d, offsetY, s.position);
        s.position.addScaledVector(rechts, 0.06);
        const f = uiFaktor(s.position);
        const wackel = 1 + 0.03 * Math.sin(zeit * 9);
        const hh = basis * f * k * wackel;
        s.scale.set(hh * (w / h), hh, 1);
        s.material.rotation = Math.sin(zeit * 3) * 0.04;
        return !(aus >= 0.14);
      },
      dispose() {
        weg(s); t.dispose();
        if (blasenProObjekt.get(object3d) === hd) blasenProObjekt.delete(object3d);
      },
    };
    starte(e);
    const hd = handle(e);
    blasenProObjekt.set(object3d, hd);
    return hd;
  }

  // ------------------------------------------------ Punkte-Popup
  function punkte(position, text = '+10', farbe = '#ffd23f') {
    const { tex: t, w, h } = punkteTextur(String(text), farbe);
    const s = sprite(t, { depthTest: false, ui: true });
    const start = (position.isVector3 ? position.clone() : position.getWorldPosition(new THREE.Vector3()));
    let zeit = 0;
    const L = 1.4;
    const e = {
      update(dt) {
        zeit += dt;
        const tt = Math.min(1, zeit / L);
        const f = uiFaktor(start);
        s.position.copy(start);
        s.position.y += (1 - Math.pow(1 - tt, 3)) * 0.6 * f;
        const k = popKurve(Math.min(1, zeit / 0.25));
        const hh = 0.2 * f * k;
        s.scale.set(hh * (w / h), hh, 1);
        s.material.opacity = tt < 0.6 ? 1 : 1 - (tt - 0.6) / 0.4;
        return !(tt >= 1 || e.stopp);
      },
      dispose() { weg(s); t.dispose(); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Krach (Aufprall)
  function krach(position, staerke = 1) {
    const p0 = position.clone();
    const staub = new Teilchen(), sterne = new Teilchen();
    const n = Math.round(6 + staerke * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      staub.neu(tex('wolke'), { farbe: 0xe6d6bd }, {
        leben: rand(0.6, 0.9), pos: p0.clone().add(_v.set(0, 0.05, 0)),
        vel: new THREE.Vector3(Math.cos(a), rand(0.15, 0.4), Math.sin(a)).multiplyScalar(rand(0.9, 1.4) * Math.sqrt(staerke)),
        g0: rand(0.12, 0.18) * Math.sqrt(staerke), rot: rand(-2, 2),
      });
    }
    const ns = Math.round(4 + staerke * 2);
    for (let i = 0; i < ns; i++) {
      const a = (i / ns) * Math.PI * 2 + rand(-0.3, 0.3);
      sterne.neu(tex('stern'), {}, {
        leben: rand(0.7, 0.95), pos: p0.clone().add(_v.set(0, 0.1, 0)),
        vel: new THREE.Vector3(Math.cos(a) * rand(0.7, 1.2), rand(2.0, 2.8), Math.sin(a) * rand(0.7, 1.2)).multiplyScalar(Math.sqrt(staerke)),
        g0: rand(0.09, 0.13), rot: rand(-8, 8),
      });
    }
    const blitz = sprite(tex('blitz'), { opacity: 1 });
    blitz.position.copy(p0).y += 0.12;
    let zeit = 0;
    const e = {
      update(dt) {
        zeit += dt;
        staub.schritt(dt, (p, t) => {
          p.vel.multiplyScalar(1 - dt * 4);
          p.pos.addScaledVector(p.vel, dt);
          const g = p.g0 * (1 + t * 2.2);
          p.s.position.copy(p.pos);
          p.s.position.y += g * 0.35; // nicht im Boden versinken
          p.s.scale.set(g, g, 1);
          p.s.material.rotation = p.rot * t;
          p.s.material.opacity = 0.9 * (1 - t);
        });
        sterne.schritt(dt, (p, t, d) => {
          p.vel.y -= 7 * d;
          p.pos.addScaledVector(p.vel, d);
          if (p.pos.y < p0.y + 0.03) { p.pos.y = p0.y + 0.03; p.vel.y *= -0.4; p.vel.x *= 0.6; p.vel.z *= 0.6; }
          p.s.position.copy(p.pos);
          const g = p.g0 * popKurve(Math.min(1, t * 6)) * (t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1);
          p.s.scale.set(g, g, 1);
          p.s.material.rotation = p.rot * t;
        });
        const bt = zeit / 0.2;
        if (blitz.visible) {
          if (bt >= 1) blitz.visible = false;
          const g = (0.25 + bt * 0.35) * Math.sqrt(staerke);
          blitz.scale.set(g, g, 1);
          blitz.material.opacity = 1 - bt;
        }
        return staub.anzahl + sterne.anzahl > 0;
      },
      dispose() { staub.leeren(); sterne.leeren(); weg(blitz); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Herzen
  function herzen(object3d, offsetY = 0.45, anzahl = 5) {
    const hz = new Teilchen();
    const plan = [];
    for (let i = 0; i < anzahl; i++) plan.push({ t: i * 0.14, ox: rand(-0.18, 0.18), oz: rand(-0.1, 0.1) });
    let zeit = 0;
    const e = {
      update(dt) {
        zeit += dt;
        while (plan.length && plan[0].t <= zeit && !e.stopp) {
          const q = plan.shift();
          anker(object3d, offsetY, _v);
          hz.neu(tex('herz'), {}, {
            leben: rand(1.2, 1.6), ox: q.ox, oz: q.oz, ph: rand(0, 6.28), g0: rand(0.17, 0.23),
          });
        }
        if (e.stopp) plan.length = 0;
        anker(object3d, offsetY, _w);
        const ff = figFaktor(_w);
        hz.schritt(dt, (p, t) => {
          p.s.position.copy(_w).addScaledVector(rechts, p.ox + Math.sin(t * 9 + p.ph) * 0.05);
          p.s.position.z += p.oz;
          p.s.position.y += glatt(Math.min(1, t * 1.3)) * 0.6 * ff;
          const g = ff * p.g0 * popKurve(Math.min(1, t * 5)) * (t > 0.75 ? 1 - (t - 0.75) / 0.25 * 0.6 : 1);
          p.s.scale.set(g, g, 1);
          p.s.material.rotation = Math.sin(t * 7 + p.ph) * 0.25;
          p.s.material.opacity = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
        });
        return plan.length > 0 || hz.anzahl > 0;
      },
      dispose() { hz.leeren(); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Traenen (Wutanfall)
  function traenen(object3d, offsetY = 0.35) {
    const tr = new Teilchen();
    let naechste = 0, seite = 1;
    const ndcA = new THREE.Vector3(), ndcB = new THREE.Vector3();
    const e = {
      update(dt) {
        naechste -= dt;
        anker(object3d, offsetY, _w);
        if (!e.stopp && naechste <= 0) {
          naechste = rand(0.05, 0.09);
          seite = -seite;
          const dir = rechts.clone().multiplyScalar(seite);
          tr.neu(tex('traene'), {}, {
            leben: rand(0.7, 1.0),
            pos: _w.clone().addScaledVector(dir, 0.07),
            vel: dir.multiplyScalar(rand(0.9, 1.5)).add(_v.set(0, rand(0.9, 1.5), 0)),
            g0: rand(0.09, 0.12) * figFaktor(_w),
          });
        }
        tr.schritt(dt, (p, t, d) => {
          p.vel.y -= 5.5 * d;
          p.pos.addScaledVector(p.vel, d);
          p.s.position.copy(p.pos);
          const g = p.g0 * Math.min(1, t * 8);
          p.s.scale.set(g, g * 1.15, 1);
          p.s.material.opacity = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
          if (kamera) {
            ndcA.copy(p.pos).project(kamera);
            ndcB.copy(p.pos).addScaledVector(p.vel, 0.02).project(kamera);
            const asp = kamera.aspect || 1;
            p.s.material.rotation = Math.atan2(ndcB.y - ndcA.y, (ndcB.x - ndcA.x) * asp) + Math.PI / 2;
          }
        });
        return !(e.stopp && tr.anzahl === 0);
      },
      dispose() { tr.leeren(); },
    };
    starte(e);
    return handle(e);
  }

  // ------------------------------------------------ Frame-Update
  function update(dt, camera) {
    dt = Math.min(dt, 0.1);
    if (camera) {
      kamera = camera;
      camera.updateMatrixWorld();
      rechts.setFromMatrixColumn(camera.matrixWorld, 0);
      rechts.y = 0;
      if (rechts.lengthSq() < 1e-6) rechts.set(1, 0, 0);
      rechts.normalize();
      camera.getWorldPosition(kamPos);
    }
    for (const e of aktiv) {
      let lebt;
      try { lebt = e.update(dt); } catch (err) { console.error('effects:', err); lebt = false; }
      if (lebt === false) { e.dispose(); aktiv.delete(e); }
    }
  }

  function alleStoppen() {
    for (const e of aktiv) e.dispose();
    aktiv.clear();
  }
  function dispose() {
    alleStoppen();
    for (const k of Object.keys(texCache)) { texCache[k].dispose(); delete texCache[k]; }
  }

  const api = {
    uiSkala: opts.uiSkala ?? 1,
    stinkwolke, zzz, wutDampf, blase, punkte, krach, herzen, traenen,
    update, alleStoppen, dispose,
    get anzahl() { return aktiv.size; },
  };
  return api;
}
