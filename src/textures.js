import * as THREE from 'three';

// Prozedurale Bodentexturen. Die UVs der Boeden sind in Metern,
// deshalb gibt `metersPerTile` an, wie viele Meter eine Kachel abdeckt.

function canvasTexture(size, metersPerTile, draw) {
  const c = document.createElement('canvas');
  c.width = size[0];
  c.height = size[1];
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metersPerTile[0], 1 / metersPerTile[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Deterministischer Zufall, damit die Texturen bei jedem Laden gleich aussehen.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return `#${c.getHexString()}`;
}

// Parkett im Wuerfelmuster (Wohnen, Vorplatz). Eine Kachel = 2x2 Wuerfel = 0.48 m.
export function parkett() {
  const r = rng(7);
  return canvasTexture([256, 256], [0.48, 0.48], (g, w) => {
    const half = w / 2;
    const strips = 5;
    const sw = half / strips;
    for (let by = 0; by < 2; by++) {
      for (let bx = 0; bx < 2; bx++) {
        const horizontal = (bx + by) % 2 === 0;
        for (let i = 0; i < strips; i++) {
          g.fillStyle = shade('#c98a45', (r() - 0.5) * 0.08);
          if (horizontal) g.fillRect(bx * half, by * half + i * sw, half, sw);
          else g.fillRect(bx * half + i * sw, by * half, sw, half);
          g.strokeStyle = 'rgba(90,50,20,0.35)';
          g.lineWidth = 1.5;
          if (horizontal) g.strokeRect(bx * half, by * half + i * sw, half, sw);
          else g.strokeRect(bx * half + i * sw, by * half, sw, half);
        }
      }
    }
    // Holzmaserung
    g.globalAlpha = 0.08;
    for (let i = 0; i < 120; i++) {
      g.fillStyle = r() > 0.5 ? '#ffffff' : '#5a3412';
      g.fillRect(r() * w, r() * w, 1 + r() * 10, 1);
    }
    g.globalAlpha = 1;
  });
}

// Heller Laminat in Holzoptik (Zimmer 1-3). Kachel 1.2 m x 0.8 m (4 Dielenreihen).
export function laminat() {
  const r = rng(11);
  return canvasTexture([512, 344], [1.2, 0.8], (g, w, h) => {
    const rows = 4;
    const rh = h / rows;
    for (let i = 0; i < rows; i++) {
      const off = (i * 0.37 % 1) * w;
      for (let k = -2; k < 3; k++) {
        const x = off + k * w * 0.6;
        g.fillStyle = shade('#ddb37a', (r() - 0.5) * 0.07);
        g.fillRect(x, i * rh, w * 0.6, rh);
        g.strokeStyle = 'rgba(120,80,40,0.35)';
        g.lineWidth = 2;
        g.strokeRect(x, i * rh, w * 0.6, rh);
      }
    }
    g.globalAlpha = 0.1;
    for (let i = 0; i < 160; i++) {
      g.fillStyle = r() > 0.5 ? '#ffffff' : '#7a5228';
      g.fillRect(r() * w, r() * h, 8 + r() * 40, 1);
    }
    g.globalAlpha = 1;
  });
}

// Graue Plaettli (Kueche), Kachel 0.3 m.
export function plaettli(color = '#a9b1b8', grout = '#8c949b', size = 0.3) {
  return canvasTexture([128, 128], [size, size], (g, w) => {
    g.fillStyle = grout;
    g.fillRect(0, 0, w, w);
    g.fillStyle = color;
    g.fillRect(3, 3, w - 6, w - 6);
    const grad = g.createLinearGradient(0, 0, w, w);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0.05)');
    g.fillStyle = grad;
    g.fillRect(3, 3, w - 6, w - 6);
  });
}

// Balkonroste in Rot und Grau, Kachel 0.8 m (2x2 Roste).
export function balkonRost() {
  return canvasTexture([256, 256], [0.8, 0.8], (g, w) => {
    const half = w / 2;
    const cols = ['#a56a52', '#62676d'];
    for (let by = 0; by < 2; by++) {
      for (let bx = 0; bx < 2; bx++) {
        const horizontal = (bx + by) % 2 === 0;
        g.fillStyle = cols[(bx + by) % 2];
        g.fillRect(bx * half, by * half, half, half);
        g.strokeStyle = 'rgba(0,0,0,0.25)';
        g.lineWidth = 2;
        for (let i = 1; i < 6; i++) {
          g.beginPath();
          if (horizontal) {
            g.moveTo(bx * half, by * half + (i * half) / 6);
            g.lineTo(bx * half + half, by * half + (i * half) / 6);
          } else {
            g.moveTo(bx * half + (i * half) / 6, by * half);
            g.lineTo(bx * half + (i * half) / 6, by * half + half);
          }
          g.stroke();
        }
      }
    }
  });
}

// Grob gewebter grauer Teppich, Kachel 0.1 m.
export function teppich() {
  return canvasTexture([64, 64], [0.1, 0.1], (g, w) => {
    g.fillStyle = '#bdb6aa';
    g.fillRect(0, 0, w, w);
    g.fillStyle = '#a69f92';
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if ((x + y) % 2 === 0) g.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.15)';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillRect(x * 16 + 3, y * 16 + 3, 10, 3);
  });
}

// Wiese ausserhalb der Wohnung, Kachel 2 m.
export function wiese() {
  const r = rng(3);
  return canvasTexture([256, 256], [2, 2], (g, w) => {
    g.fillStyle = '#8fbf6a';
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() > 0.5 ? '#9fcd78' : '#7fae5c';
      g.fillRect(r() * w, r() * w, 2, 5);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r() > 0.5 ? '#d9a441' : '#c2703a';
      g.beginPath();
      g.arc(r() * w, r() * w, 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}
