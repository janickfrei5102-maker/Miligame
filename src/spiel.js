import * as THREE from 'three';
import { findeWeg, kreisPoly, punktInPoly } from './kollision.js';
import {
  ZEITEN, zeitZuStunde, MUTTER, TOCHTER, PUTZEN, zufall, waehleTaetigkeit,
  setzeLicht, richteTaetigkeitEin, setzePose,
} from './szenen.js';

// ============================================================ Spielwerte
const W = {
  gravitation: 14,
  sprung: 5.6,
  gehen: 1.0,
  rennen: 1.9,
  miliHoehe: 0.32,
  miliRadius: 0.11,
  uhrTempo: 1 / 60, // 1 s Spielzeit = 1 Minute auf der Uhr
  kloRate: 100 / 150, // Kotdrang voll nach 2.5 Minuten
  energieVerlust: 2.5,
  furzPause: 8, // Sekunden bis zum naechsten Furz
  energieRuhezeit: 3,
  nervAbbau: 1.5,
  nervRuhezeit: 5,
};

const KISTEN = [
  { name: 'spielkiste-wohnen', y: 0.12, besitzer: 'tochter', text: 'Spielkiste' },
  { name: 'spielkiste-kinderzimmer', y: 0.12, besitzer: 'tochter', text: 'Spielkiste' },
  { name: 'puppenwagen', y: 0.33, besitzer: 'tochter', text: 'Puppenwagen' },
  { name: 'waeschekorb', y: 0.1, besitzer: 'tochter', text: 'Wäschekorb' },
];
const VERSTECKE = [
  { name: 'Katzenhaus', x: 7.25, z: 9.45, y: 0.05 },
  { name: 'Kratzbaumhöhle', x: 7.05, z: 10.05, y: 0.33 },
];
const FENSTER = [
  [5.3, 10.2, 0], [6.3, 10.2, 0], [0.1, 11.75, 0.94], [5.15, 0.4, 0.55], [1.3, 0.3, 0.4], [3.1, 11.6, 0.76], [8.3, 2.9, 0.48],
];
const SCHLAFPLAETZE = [
  { x: 7.3, z: 8.0, r: 1.25, yMin: 0.45, text: 'Sofa' },
  { x: 7.55, z: 4.1, r: 1.2, yMin: 0.45, text: 'Bett' },
  { x: 5.15, z: 1.2, r: 1.0, yMin: 0.4, text: 'Kinderbett' },
  { x: 7.05, z: 10.05, r: 0.5, yMin: 0.95, text: 'Kratzbaum' },
];
const KLO = [[1.0, 0.35], [1.6, 0.35]];
// Wo die Mutter Mili nicht duldet (Tisch, Arbeitsflaechen)
const MUTTER_VERBOTEN = [
  { poly: [[2.6, 10.3], [3.6, 10.3], [3.6, 11.8], [2.6, 11.8]], yMin: 0.6, text: 'Esstisch' },
  { poly: [[-1.5, 11.3], [1.05, 11.3], [1.05, 12.0], [-1.5, 12.0]], yMin: 0.6, text: 'Arbeitsfläche' },
  { poly: [[-0.9, 9.1], [0.5, 9.1], [0.5, 9.75], [-0.9, 9.75]], yMin: 0.6, text: 'Arbeitsfläche' },
];
const EINGANG = { x: 0.35, z: 4.9 };

// Stoerungen, bei denen Mama schimpft bzw. das Kind jammert (nicht beim blossen Miauen)
const GEZIELT = new Set(['schoss', 'trampeln', 'anschmeissen', 'turm', 'blick', 'furz']);

const SITZ_ZUSTAENDE = new Set(['sitzen', 'essen', 'waesche', 'fernsehen', 'buch', 'arbeiten', 'klavier']);

function rnd(r, a, b) {
  return a + r() * (b - a);
}
function d2(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

// ============================================================ Spiel
export class Spiel {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.r = zufall((ctx.szene.seed ?? Date.now()) + 99);
    this.uhr = ZEITEN[ctx.szene.zeit].start;
    this.zeitKey = ctx.szene.zeit;
    this.punkte = 0;
    this.zeit = 0;
    this.vorbei = false;
    this.stinker = [];
    this.lichter = new Map();
    this.kameraZoom = 1;
    this.kameraZiel = new THREE.Vector3();

    // ---- Mili
    const s = ctx.szene.mili;
    this.m = {
      pos: new THREE.Vector3(s.x, 0, s.z),
      vy: 0,
      yaw: -THREE.MathUtils.degToRad(s.rot),
      amBoden: true,
      zustand: 'frei',
      anim: 'sitzen',
      animTimer: 0,
      energie: 70,
      klo: 15 + this.r() * 30,
      kloAlarm: 0,
      letzterGewinn: 0,
      landen: 0,
      ziel: null,
      miauCd: 0,
      festhalten: 0,
    };

    // ---- NPCs
    this.n = {};
    for (const key of ['mutter', 'tochter']) {
      const huelle = new THREE.Group();
      huelle.name = `${key}-platz`;
      huelle.add(ctx.npcs[key]);
      this.extra.add(huelle);
      this.n[key] = {
        key,
        modell: ctx.npcs[key],
        huelle,
        t: null,
        modus: 'taetigkeit',
        weg: null,
        danach: null,
        dauer: 60,
        nerv: key === 'mutter' ? 10 : 5,
        letzteStoerung: -99,
        aufraeumen: null,
        reaktion: null,
        gesicht: 'neutral',
        jagdCd: 0,
        timer: 0,
        nervSchlaf: 0,
        geschwindigkeit: key === 'mutter' ? 1.25 : 0.9,
        blockiert: 0,
        bemerkt: 0,
        poseAlt: '',
        hoehe: key === 'mutter' ? 1.6 : 0.9,
      };
    }
    this.nehmeEin(this.n.mutter, ctx.szene.mutter, true);
    this.nehmeEin(this.n.tochter, ctx.szene.tochter, true);
    this.lichtAktualisieren();
  }

  // ================================================================ Hauptschleife
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.zeit += dt;
    if (!this.vorbei) {
      this.uhrUpdate(dt);
      this.miliUpdate(dt);
      for (const N of Object.values(this.n)) this.npcUpdate(N, dt);
      this.stoerungenUpdate(dt);
    } else {
      this.rauswurfUpdate(dt);
    }
    this.gegen.update(dt, (g, staerke) => this.aufprall(g, staerke));
    this.stinkUpdate(dt);
    this.animieren(dt);
    this.kamera(dt);
    this.hudUpdate(dt);
  }

  // ================================================================ Uhr und Tageszeit
  uhrUpdate(dt) {
    this.uhr += dt * W.uhrTempo;
    if (this.uhr >= 24) this.uhr -= 24;
    const neu = zeitZuStunde(this.uhr);
    if (neu !== this.zeitKey) {
      this.zeitKey = neu;
      this.hud.melde(`${ZEITEN[neu].name}`);
      this.lichtAktualisieren();
      const M = this.n.mutter;
      const T = this.n.tochter;
      if (neu === 'abend') this.neueTaetigkeit(T, TOCHTER.find((t) => t.id === 'schlafen'));
      if (neu === 'nacht') this.neueTaetigkeit(M, MUTTER.find((t) => t.id === 'schlafen'));
      if (neu === 'morgen') {
        this.neueTaetigkeit(M, null);
        this.neueTaetigkeit(T, null);
      }
    }
  }

  lichtAktualisieren() {
    const extra = [];
    for (const N of Object.values(this.n)) {
      const t = N.t;
      if (t?.lampen && N.modus === 'taetigkeit') t.lampen.forEach((l) => extra.push([l, !!t.tv]));
    }
    setzeLicht(this.zeitKey, { scene: this.scene, hemi: this.licht.hemi, sonne: this.licht.sonne, lichter: this.lichter, extraLampen: extra });
  }

  // ================================================================ Mili
  miliUpdate(dt) {
    const m = this.m;
    const ein = this.eingabe.hole();
    const st = this.eingabe.zustand;
    m.miauCd -= dt;
    m.animTimer -= dt;
    if (m.zzz && !['schlafen', 'erschoepft'].includes(m.zustand)) {
      m.zzz.stop?.();
      m.zzz = null;
    }
    if (m.landen > 0) m.landen -= dt;

    // ---- Balken
    m.klo = Math.min(100, m.klo + dt * W.kloRate * (m.zustand === 'schlafen' ? 1.5 : 1));
    const ruht = ['schlafen', 'starren', 'versteck', 'kiste', 'schoss'].includes(m.zustand);
    if (!ruht && this.zeit - m.letzterGewinn > W.energieRuhezeit) m.energie -= W.energieVerlust * dt;
    if (m.zustand === 'schlafen') m.energie += 2.5 * dt;
    if (m.zustand === 'starren') m.energie += 3.5 * dt;
    if (m.zustand === 'versteck') m.energie += 2 * dt;
    if (m.zustand === 'kiste') m.energie += 5 * dt;
    if (m.zustand === 'schoss') m.energie += 5 * dt;
    m.energie = THREE.MathUtils.clamp(m.energie, 0, 100);
    if (m.energie <= 0 && m.zustand === 'frei' && m.amBoden) {
      m.zustand = 'erschoepft';
      m.timer = 6;
      this.hud.melde('Mili ist erschöpft eingeschlafen');
      m.zzz = this.fx?.zzz?.(this.mili, 0.55);
    }
    // ---- Kotdrang
    if (m.klo >= 100) {
      if (m.kloAlarm === 0) this.hud.melde('Mili muss dringend aufs Klo!', 3);
      m.kloAlarm += dt;
      // Mili kackt nur ins Katzenklo. Haelt sie es zu lange aus, pupst sie unfreiwillig.
      if (m.kloAlarm > 8) {
        m.kloAlarm = 0.01;
        this.furz(true);
      }
    }
    m.furzCd = Math.max(0, (m.furzCd ?? 0) - dt);
    this.eingabe.setzeFurz?.(1 - m.furzCd / W.furzPause);
    if (ein.furz) this.furz(false);

    // ---- Zustaende mit festem Platz
    if (m.zustand === 'getragen' || m.zustand === 'raus') return;
    if (m.zustand === 'erschoepft') {
      m.timer -= dt;
      m.anim = 'schlafen';
      if (m.timer <= 0) {
        m.zustand = 'frei';
        m.energie = 25;
      }
      return;
    }
    if (m.zustand === 'kacken') {
      m.timer -= dt;
      m.anim = 'kacken';
      if (m.timer <= 0) m.zustand = 'frei';
      return;
    }
    if (m.zustand === 'aktion') {
      if (m.animTimer <= 0) m.zustand = 'frei';
      else return;
    }
    const bewegt = Math.hypot(st.x, st.y) > 0.2;
    if (['schoss', 'kiste', 'schlafen', 'starren', 'versteck'].includes(m.zustand)) {
      if (m.zustand === 'kiste' && m.festhalten > 0) {
        // wird geschuettelt: Aktion = festkrallen
        if (ein.aktion) {
          m.festhalten = Math.min(m.festhalten + 0.7, 8);
          this.fx?.blase?.(this.mili, '!!', 0.7, 0.5);
        }
        this.haltePlatz();
        return;
      }
      if (bewegt || ein.sprung || ein.aktion) {
        this.verlassePlatz(ein.sprung || bewegt);
      } else {
        this.haltePlatz();
        return;
      }
    }

    // ---- Freie Bewegung
    const tempo = Math.hypot(st.x, st.y) > 0.85 ? W.rennen : W.gehen;
    const ix = st.x;
    const iz = -st.y;
    const staerke = Math.min(1, Math.hypot(ix, iz));
    let vx = 0;
    let vz = 0;
    if (staerke > 0.15) {
      vx = (ix / staerke) * tempo * staerke;
      vz = (iz / staerke) * tempo * staerke;
      const ziel = Math.atan2(vx, vz);
      let d = ziel - m.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      m.yaw += d * Math.min(1, dt * 12);
    }
    this.bewege(m, vx * dt, vz * dt);

    // Sprung und Schwerkraft
    if (ein.sprung && m.amBoden) {
      m.vy = W.sprung;
      m.amBoden = false;
      this.audio?.sprung?.();
    }
    const kb = this.kollision;
    if (!m.amBoden) {
      m.vy -= W.gravitation * dt;
      m.pos.y += m.vy * dt;
      const b = kb.boden(m.pos.x, m.pos.z, m.pos.y);
      if (m.vy <= 0 && m.pos.y <= b) {
        m.pos.y = b;
        m.vy = 0;
        m.amBoden = true;
        m.landen = 0.15;
        this.audio?.plopp?.();
      }
    } else {
      const b = kb.boden(m.pos.x, m.pos.z, m.pos.y);
      if (b < m.pos.y - 0.03) {
        m.amBoden = false;
        m.vy = 0;
      } else m.pos.y = b;
    }
    if (m.pos.y < -0.5) m.pos.y = 0;

    // Animation
    const v = Math.hypot(vx, vz);
    if (!m.amBoden) m.anim = 'sprung';
    else if (m.landen > 0) m.anim = 'landen';
    else if (v > 2.2) m.anim = 'rennen';
    else if (v > 0.2) m.anim = 'laufen';
    else if (m.animTimer <= 0) m.anim = 'sitzen';
    m.tempo = v;

    // ---- Aktion
    const k = this.kontext();
    this.eingabe.setzeAktion(k.label);
    if (ein.aktion) this.fuehreAus(k);
  }

  bewege(m, dx, dz) {
    const kb = this.kollision;
    const h = W.miliHoehe;
    if (dx && !kb.blockiert(m.pos.x + dx, m.pos.z, m.pos.y, h, W.miliRadius)) m.pos.x += dx;
    if (dz && !kb.blockiert(m.pos.x, m.pos.z + dz, m.pos.y, h, W.miliRadius)) m.pos.z += dz;
  }

  haltePlatz() {
    const m = this.m;
    const z = m.ziel;
    if (!z) return;
    if (m.zustand === 'schoss') {
      const N = z.npc;
      const p = N.huelle.localToWorld(new THREE.Vector3(0, (N.t?.sitz ?? 0.5) + 0.12, 0.24));
      m.pos.copy(p);
      m.yaw = N.huelle.rotation.y + Math.PI / 2;
      m.anim = 'liegen';
    } else if (m.zustand === 'kiste') {
      const o = z.obj.getWorldPosition(new THREE.Vector3());
      m.pos.set(o.x, z.y, o.z);
      m.anim = m.festhalten > 0 ? 'festkrallen' : 'sitzen';
    } else if (m.zustand === 'versteck') {
      m.anim = 'schlafen';
    } else if (m.zustand === 'starren') {
      m.anim = 'starren';
    } else if (m.zustand === 'schlafen') {
      m.anim = 'schlafen';
    }
  }

  verlassePlatz(springen) {
    const m = this.m;
    const vorher = m.zustand;
    if (vorher === 'schoss' || vorher === 'kiste') {
      const raus = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)).multiplyScalar(0.55);
      const nx = m.pos.x + raus.x;
      const nz = m.pos.z + raus.z;
      if (!this.kollision.blockiert(nx, nz, 0, W.miliHoehe, W.miliRadius)) {
        m.pos.x = nx;
        m.pos.z = nz;
      }
    }
    if (vorher === 'versteck') this.mili.visible = true;
    if (vorher === 'schoss') this.audio?.schnurren?.(false);
    m.zustand = 'frei';
    m.ziel = null;
    m.festhalten = 0;
    if (springen) {
      m.vy = 3.2;
      m.amBoden = false;
    } else {
      m.amBoden = false;
    }
  }

  // ---------------------------------------------------------------- Kontextaktion
  kontext() {
    const m = this.m;
    const p = m.pos;
    // Katzenklo
    if (m.klo > 20 && p.y < 0.6 && KLO.some(([x, z]) => d2(p.x, p.z, x, z) < 0.75)) return { art: 'klo', label: 'Kacken' };
    // Gegenstand herunterwerfen
    let best = null;
    let bd = 0.6;
    for (const g of this.gegen.liste) {
      if (g.zustand !== 'steht' && g.zustand !== 'liegt') continue;
      const gp = g.obj.position;
      if (gp.y < 0.2) continue;
      const d = d2(p.x, p.z, gp.x, gp.z);
      if (d < bd && Math.abs(gp.y - p.y) < 0.4) {
        bd = d;
        best = g;
      }
    }
    if (best) return { art: 'werfen', label: 'Runterwerfen', g: best };
    // NPCs
    let nahe = null;
    let nd = 1.2;
    for (const N of Object.values(this.n)) {
      if (N.t?.draussen && N.modus === 'taetigkeit') continue;
      const q = N.huelle.position;
      const d = d2(p.x, p.z, q.x, q.z);
      if (d < nd) {
        nd = d;
        nahe = N;
      }
    }
    if (nahe) {
      const sitzt = nahe.modus === 'taetigkeit' && SITZ_ZUSTAENDE.has(nahe.t?.zustand) && nahe.t?.pose !== 'liegen';
      const liegt = nahe.modus === 'taetigkeit' && nahe.t?.pose === 'liegen';
      if (sitzt && nd < 1.1) return { art: 'schoss', label: 'Auf den Schoss', N: nahe };
      if (liegt && p.y > 0.35) return { art: 'trampeln', label: 'Draufspringen', N: nahe };
      if (!liegt && nd < 0.95 && p.y < 0.5) return { art: 'anschmeissen', label: 'Anschmeissen', N: nahe };
    }
    // Kisten
    for (const k of KISTEN) {
      const obj = this.wohnung.getObjectByName(k.name);
      if (!obj) continue;
      const o = obj.getWorldPosition(new THREE.Vector3());
      if (d2(p.x, p.z, o.x, o.z) < 0.65 && p.y < 0.6) {
        if (k.name === 'waeschekorb' && this.n.tochter.t?.id === 'korb' && this.n.tochter.modus === 'taetigkeit') continue;
        return { art: 'kiste', label: `In ${k.text}`, k, obj };
      }
    }
    for (const v of VERSTECKE) if (d2(p.x, p.z, v.x, v.z) < 0.7 && Math.abs(p.y - v.y) < 0.5) return { art: 'versteck', label: 'Verstecken', v };
    for (const f of FENSTER) if (d2(p.x, p.z, f[0], f[1]) < 0.65 && Math.abs(p.y - f[2]) < 0.25) return { art: 'starren', label: 'Rausstarren', f };
    for (const s of SCHLAFPLAETZE) if (d2(p.x, p.z, s.x, s.z) < s.r && p.y >= s.yMin) return { art: 'schlafen', label: 'Schlafen', s };
    const serie = this.zeit - (m.letztesMiau ?? -99) < 3 ? Math.min((m.miauSerie ?? 0) + 1, 3) : 0;
    return { art: 'miau', label: ['Miau', 'Miau!', 'Lauter!', 'MIAAAU!'][serie] };
  }

  fuehreAus(k) {
    const m = this.m;
    switch (k.art) {
      case 'klo':
        this.kacken(true);
        break;
      case 'werfen': {
        const g = k.g;
        const dir = new THREE.Vector3(g.obj.position.x - m.pos.x, 0, g.obj.position.z - m.pos.z);
        if (dir.lengthSq() < 0.0001) dir.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
        dir.normalize();
        m.yaw = Math.atan2(dir.x, dir.z);
        this.gegen.schubsen(g, dir);
        this.aktionAnim('pfote', 0.5);
        break;
      }
      case 'schoss': {
        m.zustand = 'schoss';
        m.ziel = { npc: k.N, takt: 0 };
        m.amBoden = true;
        this.audio?.schnurren?.(true);
        this.stoere(k.N, 6, 'schoss');
        k.N.schossAnzahl = (k.N.schossAnzahl ?? 0) + 1;
        this.haare(k.N, 4);
        this.pruefeHaarBonus(k.N);
        break;
      }
      case 'trampeln':
        this.aktionAnim('stehen', 0.6);
        m.vy = 2.6;
        m.amBoden = false;
        this.stoere(k.N, 12, 'trampeln');
        this.audio?.miau?.('fordernd');
        break;
      case 'anschmeissen': {
        const q = k.N.huelle.position;
        m.yaw = Math.atan2(q.x - m.pos.x, q.z - m.pos.z);
        this.aktionAnim('anschmiegen', 1.2);
        const bonus = ['kochen', 'abwaschen'].includes(k.N.t?.id) && k.N.modus === 'taetigkeit' ? 5 : 0;
        this.stoere(k.N, 9 + bonus, 'anschmeissen');
        this.audio?.miau?.(this.r() < 0.5 ? 'fordernd' : 'kurz');
        break;
      }
      case 'kiste':
        m.zustand = 'kiste';
        m.ziel = { obj: k.obj, y: k.k.y, besitzer: k.k.besitzer, text: k.k.text };
        m.amBoden = true;
        this.gewinn(3);
        break;
      case 'versteck':
        m.zustand = 'versteck';
        m.ziel = k.v;
        m.pos.set(k.v.x, k.v.y, k.v.z);
        this.mili.visible = false;
        this.hud.melde(`Mili versteckt sich (${k.v.name})`, 1.5);
        break;
      case 'starren':
        m.zustand = 'starren';
        m.ziel = k.f;
        m.yaw = k.f[1] > 10 ? 0 : Math.PI;
        if (k.f[1] > 6 && k.f[0] < 1) m.yaw = 0;
        this.fx?.blase?.(this.mili, '♥', 0.75, 1.2);
        break;
      case 'schlafen':
        m.zustand = 'schlafen';
        m.ziel = k.s;
        m.zzz = this.fx?.zzz?.(this.mili, 0.5);
        break;
      default:
        if (m.miauCd <= 0) {
          // Penetrantes Miauen: wer schnell hintereinander miaut, wird lauter und nerviger.
          m.miauSerie = this.zeit - (m.letztesMiau ?? -99) < 3 ? (m.miauSerie ?? 0) + 1 : 0;
          m.letztesMiau = this.zeit;
          const stufe = Math.min(m.miauSerie, 3);
          const art = ['normal', 'normal', 'fordernd', 'lang'][stufe];
          const ton = this.audio?.miau?.(art);
          m.miauCd = Math.max(0.8, Math.min(ton?.dauer ?? 1, 2) * 0.8);
          this.fx?.blase?.(this.mili, ['Miau', 'MIAU', 'MIAAAU!', 'MIAAAAAAU!!'][stufe], 0.72, 1.0);
          const reichweite = 5 + stufe * 1.5; // Milis Stimme ist laut und traegt weit
          for (const N of Object.values(this.n)) {
            const q = N.huelle.position;
            const d = d2(m.pos.x, m.pos.z, q.x, q.z);
            if (d < reichweite) this.stoere(N, (N.t?.schlaeft ? 4 : 2) * (1 + stufe), 'miau');
          }
        }
    }
  }

  aktionAnim(anim, dauer) {
    this.m.zustand = 'aktion';
    this.m.anim = anim;
    this.m.animTimer = dauer;
  }

  // Bonus: Wer oft auf dem Schoss sass (3-mal oder 12 Sekunden), hat die Kleider voller Katzenhaare
  pruefeHaarBonus(N) {
    if (N.haarBonus || !((N.schossAnzahl ?? 0) >= 3 || (N.schossZeit ?? 0) >= 12)) return;
    N.haarBonus = true;
    this.haare(N, 45);
    this.gewinn(100, null, N.huelle.position);
    this.hud.melde(`Bonus: ${N.key === 'mutter' ? 'Mama' : 'Kind'} hat die ganzen Kleider voll Haare!`, 3);
    this.nerv(N, 12);
    this.sprich(N, true);
    this.fx?.blase?.(N.modell, 'Igitt, Haare!', N.hoehe + 0.25, 1.6);
  }

  // Cremefarbene Katzenhaare auf Brust und Schoss eines NPCs (bleiben fuer die ganze Runde)
  haare(N, anzahl) {
    if (!this.haarGeo) {
      this.haarGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.035, 3);
      this.haarMat = [new THREE.MeshStandardMaterial({ color: '#f3e3cc', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#d9bf9f', roughness: 1 })];
    }
    const gross = N.key === 'mutter';
    const brustY = gross ? [0.95, 1.2] : [0.38, 0.55];
    const breite = gross ? 0.15 : 0.11;
    const vorne = gross ? 0.12 : 0.11;
    for (let i = 0; i < anzahl; i++) {
      const h = new THREE.Mesh(this.haarGeo, this.haarMat[i % 2]);
      h.position.set((this.r() - 0.5) * 2 * breite, brustY[0] + this.r() * (brustY[1] - brustY[0]), vorne + this.r() * 0.02);
      h.rotation.set(this.r() * 3, this.r() * 3, this.r() * 3);
      N.modell.add(h);
    }
  }

  // Furz: kleine Stinkwolke, die von selbst verfliegt
  furz(unfreiwillig) {
    const m = this.m;
    if (!unfreiwillig && m.furzCd > 0) return;
    if (['getragen', 'raus'].includes(m.zustand)) return;
    if (!unfreiwillig) m.furzCd = W.furzPause;
    const hinten = new THREE.Vector3(-Math.sin(m.yaw), 0, -Math.cos(m.yaw)).multiplyScalar(0.25);
    this.neuerStink(m.pos.x + hinten.x, m.pos.z + hinten.z, unfreiwillig ? 0.8 : 0.65, 'furz');
    this.audio?.furz?.() ?? this.audio?.kacken?.();
    this.fx?.blase?.(this.mili, 'Pfff!', 0.6, 0.9);
    this.gewinn(5, unfreiwillig ? 'Mili hält es kaum noch aus!' : null);
  }

  kacken(aufKlo) {
    const m = this.m;
    if (m.zustand === 'versteck') this.mili.visible = true;
    if (m.zustand === 'schoss') this.audio?.schnurren?.(false);
    m.zustand = 'kacken';
    m.timer = 2.5;
    m.ziel = null;
    m.klo = 0;
    m.kloAlarm = 0;
    this.audio?.kacken?.();
    setTimeout(() => this.audio?.stinkt?.(), 1200);
    if (aufKlo) {
      this.neuerStink(1.3, 0.6, 1, 'klo');
      this.gewinn(30, 'Geschäft erledigt', m.pos);
    } else {
      const haufen = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.6 }));
      haufen.scale.y = 0.6;
      haufen.position.set(m.pos.x - Math.sin(m.yaw) * 0.2, m.pos.y + 0.03, m.pos.z - Math.cos(m.yaw) * 0.2);
      this.extra.add(haufen);
      this.neuerStink(haufen.position.x, haufen.position.z, 1.8, 'unfall', haufen);
      this.gewinn(60, 'Unfall!', m.pos);
      this.hud.melde('Oh nein, ein Unfall!', 2);
    }
  }

  // ================================================================ Punkte, Energie, Nerven
  gewinn(n, text, pos) {
    const mult = this.m.energie > 60 ? 2 : 1;
    this.punkte += n * mult;
    this.m.letzterGewinn = this.zeit;
    this.m.energie = Math.min(100, this.m.energie + n * 0.7);
    if (text || n >= 8) {
      const p = (pos ?? this.m.pos).clone();
      p.y += 0.7;
      this.fx?.punkte?.(p, `+${Math.round(n * mult)}`, mult > 1 ? '#ffb02e' : '#ffffff');
    }
    if (text) this.hud.melde(text, 1.5);
  }

  nerv(N, menge) {
    if (this.vorbei) return;
    N.nerv = Math.min(100, N.nerv + menge);
    N.letzteStoerung = this.zeit;
    if (N.t?.schlaeft && N.modus === 'taetigkeit') N.nervSchlaf += menge;
  }

  // Stoerung durch Mili: nervt den NPC und bringt Punkte und Energie
  stoere(N, menge, art) {
    if (this.vorbei) return;
    if (N.modus === 'wutanfall' || N.modus === 'rauswurf') return;
    this.nerv(N, menge);
    this.gewinn(menge);
    if (GEZIELT.has(art) && !(N.t?.schlaeft && N.modus === 'taetigkeit')) this.sprich(N);
    if (N.modus === 'taetigkeit' && !N.t?.schlaeft) {
      const z = N.key === 'mutter' ? (N.nerv > 40 ? 'genervt' : 'verscheuchen') : 'verscheuchen';
      if (!N.reaktion || N.reaktion.timer < 0.3) {
        N.reaktion = { zustand: art === 'schoss' ? 'wegschieben' : z, timer: 1.3 };
        this.fx?.blase?.(N.modell, N.key === 'mutter' ? (N.nerv > 60 ? '#@!' : '!') : '!!', N.hoehe + 0.25, 1.0);
      }
    }
  }

  // Stimme eines NPCs (echte Aufnahmen). Nur bei gezieltem Nerven, hoechstens alle paar Sekunden
  // pro Person; dass nie Mama und Kind gleichzeitig sprechen, regelt audio.js.
  sprich(N, wichtig = false) {
    if ((N.stimmeAb ?? 0) > this.zeit && !wichtig) return;
    N.stimmeAb = this.zeit + 6;
    if (N.key === 'mutter') this.audio?.schimpfen?.();
    else this.audio?.kreischen?.(0.5);
  }

  // Laufende Stoerungen (Blickfeld, Schoss, verbotene Plaetze, Schlafende)
  stoerungenUpdate(dt) {
    const m = this.m;
    const p = m.pos;
    for (const N of Object.values(this.n)) {
      // Nerv baut sich ab
      if (this.zeit - N.letzteStoerung > W.nervRuhezeit && N.modus !== 'wutanfall') {
        N.nerv = Math.max(0, N.nerv - W.nervAbbau * dt * (m.zustand === 'schlafen' ? 1.6 : 1));
      }
      if (N.modus !== 'taetigkeit') continue;
      const t = N.t;
      // Blickfeld: Mili sitzt da, wo der NPC hinschauen oder hinlangen will
      if (t?.ziel && m.zustand !== 'versteck') {
        const [zx, zz, zy, zr] = t.ziel;
        if (d2(p.x, p.z, zx, zz) < zr && Math.abs(p.y - zy) < 0.45) {
          this.nerv(N, (t.schlaeft ? 5 : 6) * dt);
          this.gewinn(6 * dt);
          N.blickTakt = (N.blickTakt ?? 0) - dt;
          if (N.blickTakt <= 0) {
            N.blickTakt = 2.2;
            this.stoere(N, 3, 'blick');
          }
          if (t.turm && !N.turmUm) this.turmUmwerfen(N);
        }
      }
      // Schoss
      if (m.zustand === 'schoss' && m.ziel?.npc === N) {
        this.nerv(N, (N.key === 'mutter' ? 4 : 6) * dt);
        this.gewinn(4 * dt);
        N.schossZeit = (N.schossZeit ?? 0) + dt;
        this.pruefeHaarBonus(N);
        m.ziel.takt += dt;
        if (m.ziel.takt > 3.5) {
          m.ziel.takt = 0;
          if (N.nerv > 35) {
            N.reaktion = { zustand: 'wegschieben', timer: 1.2 };
            this.verlassePlatz(true);
            this.hud.melde(N.key === 'mutter' ? 'Mama schiebt Mili weg' : 'Das Kind schubst Mili weg', 1.5);
          } else this.fx?.herzen?.(this.mili);
        }
      }
      // Schlafende: Mili auf dem Bett in der Naehe
      if (t?.schlaeft && p.y > 0.35 && d2(p.x, p.z, N.huelle.position.x, N.huelle.position.z) < 1.1 && m.zustand !== 'schlafen') {
        this.nerv(N, 4 * dt);
        this.gewinn(3 * dt);
      }
      if (t?.schlaeft && N.nervSchlaf > 18) {
        N.nervSchlaf = 0;
        this.aufwachen(N);
      }
    }

    // Mutter duldet Mili nicht auf Tisch und Arbeitsflaeche
    const M = this.n.mutter;
    const verboten = MUTTER_VERBOTEN.find((v) => p.y >= v.yMin && punktInPoly(p.x, p.z, v.poly));
    if (verboten && this.istWach(M) && m.zustand !== 'getragen') {
      const d = d2(p.x, p.z, M.huelle.position.x, M.huelle.position.z);
      if (d < 6) {
        this.nerv(M, 3 * dt);
        this.gewinn(3 * dt);
        M.tischZeit = (M.tischZeit ?? 0) + dt;
        if (M.tischZeit > 3.5 && ['taetigkeit'].includes(M.modus)) {
          M.tischZeit = 0;
          this.runterholen(M);
        }
      }
    } else M.tischZeit = 0;

    // Tochter: Mili in ihrer Kiste
    const T = this.n.tochter;
    if (m.zustand === 'kiste' && m.ziel?.besitzer === 'tochter' && this.istWach(T) && T.modus === 'taetigkeit' && m.festhalten <= 0) {
      const o = m.ziel.obj.getWorldPosition(new THREE.Vector3());
      if (d2(o.x, o.z, T.huelle.position.x, T.huelle.position.z) < 8) {
        T.bemerkt += dt;
        if (T.bemerkt > 1.5) {
          T.bemerkt = 0;
          this.schuetteln(T, o);
        }
      }
    } else T.bemerkt = 0;

    // Stufen der Mutter
    if (M.nerv >= 100 && M.modus !== 'rauswurf') this.rauswurf();
    else if (M.nerv >= 70 && this.istWach(M) && M.jagdCd <= 0 && ['taetigkeit', 'gehen'].includes(M.modus) && !M.istTragend) this.jagen(M);
    M.jagdCd -= dt;

    // Wutanfall der Tochter
    if (T.nerv >= 100 && T.modus !== 'wutanfall' && !T.weint) this.wutanfall(T);
    // Weinendes Kind: Mama kommt, sobald sie frei ist. Das Weinen ist immer wieder zu hoeren.
    if (T.weint && !T.troester) this.mamaKommt(T);
    if (T.weint && !T.weintHoerbar) {
      // Ersatz ohne Aufnahme: kuenstliches Weinen in Abstaenden
      T.weinTakt -= dt;
      if (T.weinTakt <= 0) {
        T.weinTakt = 4;
        this.audio?.kreischen?.(1);
      }
    }
  }

  istWach(N) {
    return !(N.t?.schlaeft && N.modus === 'taetigkeit') && N.modus !== 'wutanfall';
  }

  turmUmwerfen(N) {
    N.turmUm = true;
    const prop = N.huelle.getObjectByName('prop-bauturm');
    prop?.children.forEach((k, i) => {
      k.position.set(k.position.x + (i - 2) * 0.12, 0.04, k.position.z + 0.15 + (i % 2) * 0.12);
      k.rotation.set(i, i * 0.7, 0.4);
    });
    this.fx?.krach?.(this.m.pos.clone());
    this.audio?.krach?.(0.6);
    this.stoere(N, 25, 'turm');
    this.hud.melde('Der Turm ist umgefallen!', 1.5);
  }

  aufprall(g, staerke) {
    const p = g.obj.position.clone();
    this.fx?.krach?.(p);
    this.audio?.krach?.(Math.min(1, staerke / 5));
    if (g.gezaehlt) return;
    g.gezaehlt = true;
    this.gewinn(g.wert, `${g.name} runtergeworfen`, p);
    for (const N of Object.values(this.n)) {
      const d = d2(p.x, p.z, N.huelle.position.x, N.huelle.position.z);
      const faktor = N.key === g.besitzer ? 0.7 : 0.3;
      if (N.t?.schlaeft && N.modus === 'taetigkeit') {
        if (d < 5) this.nerv(N, g.wert * 0.4);
      } else if (d < 9) {
        this.nerv(N, g.wert * faktor);
        if (d < 5) this.stoere(N, 0.01, 'krach');
      }
    }
  }

  // ================================================================ Gestank
  neuerStink(x, z, staerke, art, haufen) {
    const handle = this.fx?.stinkwolke?.(new THREE.Vector3(x, 0.3, z), staerke);
    this.stinker.push({ x, z, staerke, art, handle, haufen, alter: 0, putzer: false, getroffen: new Set(), start: staerke });
  }

  stinkUpdate(dt) {
    const M = this.n.mutter;
    for (const s of [...this.stinker]) {
      s.alter += dt;
      // Ein Furz verfliegt nach etwa 12 Sekunden von selbst
      if (s.art === 'furz') {
        s.staerke = s.start * Math.max(0, 1 - Math.max(0, s.alter - 8) / 5);
        if (s.handle) s.handle.staerke = s.staerke;
        if (s.alter > 13) {
          s.handle?.stop?.();
          this.stinker = this.stinker.filter((x) => x !== s);
          continue;
        }
      }
      const r = 1.6 + s.staerke;
      for (const N of Object.values(this.n)) {
        const d = d2(s.x, s.z, N.huelle.position.x, N.huelle.position.z);
        if (d < r && this.istWach(N)) {
          this.nerv(N, (N.key === 'mutter' ? 3 : 1.5) * s.staerke * dt);
          if (s.art === 'furz') this.gewinn(2 * dt);
          N.ekel = 0.5;
          if (s.art === 'furz' && !s.getroffen.has(N)) {
            s.getroffen.add(N);
            this.stoere(N, 6, 'furz');
            this.fx?.blase?.(N.modell, 'Bäh!', N.hoehe + 0.25, 1.2);
          }
        }
      }
      // Mutter geht putzen (einen Furz muss man nicht putzen)
      if (s.art !== 'furz' && !s.putzer && this.istWach(M) && M.modus === 'taetigkeit' && !this.vorbei) {
        const d = d2(s.x, s.z, M.huelle.position.x, M.huelle.position.z);
        if (s.alter > 6 || d < r + 1) {
          s.putzer = true;
          this.putzen(M, s);
        }
      }
    }
  }

  // ================================================================ NPC-Verhalten
  npcUpdate(N, dt) {
    N.timer -= dt;
    if (N.zzz && !(N.modus === 'taetigkeit' && N.t?.schlaeft)) {
      N.zzz.stop?.();
      N.zzz = null;
    }
    if (N.dampf && !['jagen', 'tragen', 'rauswurf'].includes(N.modus)) {
      N.dampf.stop?.();
      N.dampf = null;
    }
    if (N.reaktion) {
      N.reaktion.timer -= dt;
      if (N.reaktion.timer <= 0) N.reaktion = null;
    }
    if (N.ekel > 0) N.ekel -= dt;
    switch (N.modus) {
      case 'taetigkeit':
        N.dauer -= dt;
        if (N.t?.faehrt) this.rutschautoFahren(N, dt);
        if (N.dauer <= 0 && !N.t?.schlaeft) this.neueTaetigkeit(N, null);
        break;
      case 'gehen':
        this.folgeWeg(N, dt);
        break;
      case 'einnehmen': {
        const k = Math.min(1, dt / Math.max(0.05, N.timer + dt));
        const t = N.zielPlatz;
        N.huelle.position.x += (t.x - N.huelle.position.x) * k;
        N.huelle.position.z += (t.z - N.huelle.position.z) * k;
        const zr = -THREE.MathUtils.degToRad(t.rot);
        let d = zr - N.huelle.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        N.huelle.rotation.y += d * k;
        if (N.timer <= 0) this.nehmeEin(N, t, true);
        break;
      }
      case 'jagen':
        this.jagenUpdate(N, dt);
        break;
      case 'tragen':
      case 'rauswurf':
        this.folgeWeg(N, dt);
        break;
      case 'schuetteln':
        if (N.weg) this.folgeWeg(N, dt);
        else this.schuettelnUpdate(N, dt);
        break;
      case 'putzen':
        if (N.weg) this.folgeWeg(N, dt);
        else if (N.timer <= 0) this.fertigGeputzt(N);
        break;
      case 'wutanfall':
        if (N.timer <= 0) this.hoertAufZuWeinen(N);
        break;
      case 'troesten':
        if (N.weg) this.folgeWeg(N, dt);
        else if (N.timer <= 0) this.fertigGetroestet(N);
        break;
      case 'aufwachen':
        if (N.key === 'tochter' && N.weint) {
          if (N.timer <= 0) this.hoertAufZuWeinen(N);
          break;
        }
        if (N.timer <= 0) {
          if (N.key === 'mutter' && N.nerv >= 70) this.jagen(N);
          else this.nehmeEin(N, N.t, true);
        }
        break;
      case 'warten':
        if (N.timer <= 0) this.neueTaetigkeit(N, N.t);
        break;
      default:
        break;
    }
  }

  // Neue Taetigkeit starten (t = null: zufaellig waehlen)
  neueTaetigkeit(N, t) {
    const andere = N.key === 'mutter' ? this.n.tochter : this.n.mutter;
    if (!t) {
      // Gemeinsames Essen
      if (N.key === 'tochter' && ['morgen', 'tag'].includes(this.zeitKey) && this.r() < 0.2 && andere.modus === 'taetigkeit' && this.istWach(andere) && !andere.t?.draussen) {
        this.neueTaetigkeit(andere, MUTTER.find((x) => x.id === 'essen'));
        t = TOCHTER.find((x) => x.id === 'essen');
      } else {
        const besetzt = [andere.t?.platz].filter(Boolean);
        if (andere.t?.platz === 'sofa-sued') besetzt.push('sofa-nord');
        if (andere.t?.platz === 'sofa-nord') besetzt.push('sofa-sued');
        t = waehleTaetigkeit(N.key, this.zeitKey, this.r, { besetzt, ohne: [N.t?.id] }) ?? waehleTaetigkeit(N.key, this.zeitKey, this.r, { besetzt });
      }
      if (!t) return;
    }
    // Wer gerade gemeinsam isst und die Taetigkeit wechselt, beendet das Essen fuer beide
    if (N.t?.gemeinsam && !t.gemeinsam && andere.t?.gemeinsam && andere.modus === 'taetigkeit') {
      N.t = null;
      setTimeout(() => this.neueTaetigkeit(andere, null), 10);
    }
    this.aufraeumen(N);
    N.t = t;
    N.turmUm = false;
    const [zx, zz] = this.zugang(t);
    this.geheZu(N, zx, zz, { danach: () => this.einnehmen(N, t) });
  }

  // Von wo ein NPC an seinen Platz tritt: bei Sitz-, Knie- und Liegeplaetzen ein Stueck davor,
  // damit er nicht quer durch Sofa, Bett oder Tisch zum Platz gleitet.
  zugang(t) {
    if (t.zugang) return t.zugang;
    // Abstand entlang der Blickrichtung: Sitzende kommen von vorne, Liegende vom Fussende,
    // Kniende von hinten (vor ihnen steht der Tisch oder das Spielzeug)
    const abstand = { sitzen: 0.85, liegen: 1.5, knien: -0.6, rutschauto: -0.6 }[t.pose];
    if (!abstand) return [t.x, t.z];
    const r = THREE.MathUtils.degToRad(t.rot);
    return [t.x - Math.sin(r) * abstand, t.z + Math.cos(r) * abstand];
  }

  aufraeumen(N) {
    if (N.aufraeumen) {
      N.aufraeumen();
      N.aufraeumen = null;
    }
    if (this.m.zustand === 'schoss' && this.m.ziel?.npc === N) this.verlassePlatz(true);
  }

  einnehmen(N, t) {
    N.modus = 'einnehmen';
    N.zielPlatz = t;
    N.timer = 0.6;
  }

  nehmeEin(N, t, sofort) {
    if (sofort) {
      N.huelle.position.set(t.x, 0, t.z);
      N.huelle.rotation.y = -THREE.MathUtils.degToRad(t.rot);
    }
    if (N.t !== t || !N.aufraeumen) {
      this.aufraeumen(N);
      N.t = t;
      N.aufraeumen = richteTaetigkeitEin(t, N.key, { wohnung: this.wohnung, huelle: N.huelle, extra: this.extra });
    }
    N.modus = 'taetigkeit';
    N.weg = null;
    N.dauer = rnd(this.r, 45, 90);
    N.nervSchlaf = 0;
    if (t.schlaeft && !N.zzz) N.zzz = this.fx?.zzz?.(N.modell, N.key === 'mutter' ? 0.9 : 0.7);
    this.lichtAktualisieren();
  }

  geheZu(N, x, z, { danach = null, rennen = false, modus = 'gehen', exakt = true } = {}) {
    if (N.modus === 'taetigkeit' && N.aufraeumen) this.aufraeumen(N);
    const p = N.huelle.position;
    const mp = this.m.pos;
    const sperren = this.m.zustand === 'frei' && mp.y < 0.3 && N.blockiert > 2 ? [[mp.x, mp.z, 0.55]] : [];
    const weg = findeWeg(this.kollision.raster, [p.x, p.z], [x, z], sperren);
    N.modus = modus;
    N.rennen = rennen;
    N.danach = danach;
    N.wegZiel = [x, z];
    if (!weg) {
      // Kein Weg (z.B. Balkon): direkt hinstellen
      N.weg = null;
      p.set(x, 0, z);
      if (danach) danach();
      return;
    }
    // Ziel in einem Moebel (z.B. Sofa-Sitz) nur anlaufen, wenn ausdruecklich gewuenscht
    if (exakt) weg.push([x, z]);
    N.weg = weg;
  }

  folgeWeg(N, dt) {
    if (!N.weg || !N.weg.length) {
      N.weg = null;
      const f = N.danach;
      N.danach = null;
      if (f) f();
      return;
    }
    const p = N.huelle.position;
    const [zx, zz] = N.weg[0];
    const dx = zx - p.x;
    const dz = zz - p.z;
    const d = Math.hypot(dx, dz);
    // Mili im Weg?
    const m = this.m;
    if (m.zustand !== 'getragen' && m.zustand !== 'versteck' && m.pos.y < 0.35 && !['jagen', 'rauswurf', 'troesten'].includes(N.modus)) {
      const mx = m.pos.x - p.x;
      const mz = m.pos.z - p.z;
      const md = Math.hypot(mx, mz);
      if (md < 0.65 && d > 0.01 && (mx * dx + mz * dz) / (md * d) > 0.3) {
        N.blockiert += dt;
        this.nerv(N, 5 * dt);
        this.gewinn(5 * dt);
        if (!N.reaktion) {
          N.reaktion = { zustand: N.key === 'mutter' ? 'genervt' : 'verscheuchen', timer: 1.0 };
          this.fx?.blase?.(N.modell, N.key === 'mutter' ? 'Mili!!' : '!!', N.hoehe + 0.25, 1.0);
          this.sprich(N);
        }
        if (N.blockiert > 2.5) {
          const [wx, wz] = N.wegZiel;
          N.blockiert = 2.6;
          this.geheZu(N, wx, wz, { danach: N.danach, rennen: N.rennen, modus: N.modus });
          N.blockiert = 0;
        }
        N.laeuft = 0;
        return;
      }
    }
    N.blockiert = Math.max(0, N.blockiert - dt);
    const v = N.geschwindigkeit * (N.rennen ? 1.9 : 1) * (N.modus === 'rauswurf' ? 2.1 : 1);
    if (d < v * dt + 0.02) {
      p.x = zx;
      p.z = zz;
      N.weg.shift();
    } else {
      p.x += (dx / d) * v * dt;
      p.z += (dz / d) * v * dt;
      const ziel = Math.atan2(dx, dz);
      let w = ziel - N.huelle.rotation.y;
      w = Math.atan2(Math.sin(w), Math.cos(w));
      N.huelle.rotation.y += w * Math.min(1, dt * 10);
    }
    N.laeuft = v;
  }

  rutschautoFahren(N, dt) {
    if (!N.fahrWeg || !N.fahrWeg.length) {
      const ziele = [[3.4, 7.0], [4.5, 8.9], [3.0, 9.0], [4.2, 6.6], [1.1, 6.5], [1.1, 8.6], [3.3, 4.9]];
      const [x, z] = ziele[Math.floor(this.r() * ziele.length)];
      const p = N.huelle.position;
      N.fahrWeg = findeWeg(this.kollision.raster, [p.x, p.z], [x, z]) ?? [];
    }
    const gespeichert = N.weg;
    N.weg = N.fahrWeg;
    const modus = N.modus;
    this.folgeWeg(N, dt * 0.8);
    N.modus = modus;
    N.fahrWeg = N.weg ?? [];
    N.weg = gespeichert;
    const auto = this.wohnung.getObjectByName('rutschauto');
    if (auto) {
      auto.position.set(N.huelle.position.x, 0, N.huelle.position.z);
      auto.rotation.y = N.huelle.rotation.y - Math.PI / 2;
    }
  }

  // ---------------------------------------------------------------- Reaktionen
  aufwachen(N) {
    N.modus = 'aufwachen';
    N.timer = 3.5;
    this.fx?.blase?.(N.modell, N.key === 'mutter' ? '#@!' : '😭', N.hoehe * 0.5 + 0.6, 1.5);
    if (N.key === 'tochter') {
      this.weinen(N);
      this.nerv(this.n.mutter, 12);
      this.hud.melde('Das Kind ist aufgewacht und weint!', 2);
      this.gewinn(20);
    } else {
      this.sprich(N, true);
      this.hud.melde('Mama ist aufgewacht!', 2);
      this.gewinn(20);
    }
  }

  wutanfall(T) {
    this.aufraeumen(T);
    T.modus = 'wutanfall';
    T.weg = null;
    this.legeFreiHin(T);
    this.weinen(T);
    this.hud.melde('WUTANFALL!', 2.5);
    this.gewinn(150, null, T.huelle.position);
    this.nerv(this.n.mutter, 20);
  }

  // Das Kind legt sich fuer den Wutanfall auf den Boden: einen Platz suchen, an dem es
  // mit dem ganzen Koerper (ca. 0.9 m) frei liegt und nicht in einem Moebel steckt.
  legeFreiHin(T) {
    const p = T.huelle.position;
    const kb = this.kollision;
    const frei = (x, z, yaw) => {
      for (const l of [-0.45, -0.2, 0.05, 0.3, 0.5]) {
        for (const q of [-0.14, 0.14]) {
          const px = x + Math.sin(yaw) * l + Math.cos(yaw) * q;
          const pz = z + Math.cos(yaw) * l - Math.sin(yaw) * q;
          if (kb.blockiert(px, pz, 0, 0.35, 0.05, 0.03)) return false;
        }
      }
      return true;
    };
    for (const r of [0, 0.3, 0.6, 0.9, 1.2, 1.6]) {
      for (let i = 0; i < (r === 0 ? 1 : 12); i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        for (let k = 0; k < 8; k++) {
          const yaw = T.huelle.rotation.y + (k * Math.PI) / 4;
          if (frei(x, z, yaw)) {
            p.set(x, 0, z);
            T.huelle.rotation.y = yaw;
            return;
          }
        }
      }
    }
  }

  // Das Kind weint, bis Mama es getroestet hat (hoechstens 25 s).
  weinen(T) {
    T.weint = true;
    T.timer = 25;
    T.troester = false;
    T.traenen?.stop?.();
    T.traenen = this.fx?.traenen?.(T.modell, T.modus === 'wutanfall' ? 0.6 : 0.8);
    T.weinTakt = 0;
    T.weintHoerbar = !!this.audio?.weinen?.(true);
    this.mamaKommt(T);
  }

  hoertAufZuWeinen(T) {
    T.weint = false;
    T.troester = false;
    this.audio?.weinen?.(false);
    T.traenen?.stop?.();
    T.traenen = null;
    T.nerv = Math.min(T.nerv, 25);
    const M = this.n.mutter;
    if (M.modus === 'troesten') this.fertigGetroestet(M, true);
    // Zurueck ins Bett, wenn Schlafenszeit ist, sonst etwas Neues spielen
    if (['abend', 'nacht'].includes(this.zeitKey)) this.neueTaetigkeit(T, TOCHTER.find((t) => t.id === 'schlafen'));
    else this.neueTaetigkeit(T, null);
  }

  // Mama laesst alles stehen und geht zum weinenden Kind
  mamaKommt(T) {
    const M = this.n.mutter;
    if (this.vorbei || T.troester) return;
    if (['jagen', 'tragen', 'rauswurf', 'troesten'].includes(M.modus) || M.istTragend) return;
    T.troester = true;
    if (M.t?.schlaeft && M.modus === 'taetigkeit') {
      this.fx?.blase?.(M.modell, '?!', M.hoehe * 0.5 + 0.6, 1.2);
      this.nerv(M, 8);
    }
    M.vorTrost = M.t;
    this.aufraeumen(M);
    M.t = null;
    const k = T.huelle.position;
    const p = M.huelle.position;
    const dir = new THREE.Vector3(p.x - k.x, 0, p.z - k.z);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
    dir.normalize().multiplyScalar(0.6);
    this.hud.melde('Mama kommt das Kind trösten', 2);
    this.geheZu(M, k.x + dir.x, k.z + dir.z, {
      modus: 'troesten',
      rennen: true,
      exakt: false,
      danach: () => {
        M.weg = null;
        M.modus = 'troesten';
        M.timer = 4.5;
        M.huelle.rotation.y = Math.atan2(k.x - M.huelle.position.x, k.z - M.huelle.position.z);
        this.fx?.herzen?.(T.modell);
      },
    });
    M.modus = 'troesten';
  }

  fertigGetroestet(M, vomKind = false) {
    const T = this.n.tochter;
    M.modus = 'warten';
    if (!vomKind && T.weint) this.hoertAufZuWeinen(T);
    const vorher = M.vorTrost;
    M.vorTrost = null;
    if (this.zeitKey === 'nacht') this.neueTaetigkeit(M, MUTTER.find((t) => t.id === 'schlafen'));
    else this.neueTaetigkeit(M, vorher && !vorher.gemeinsam && vorher.zeiten.includes(this.zeitKey) ? vorher : null);
  }

  runterholen(M) {
    const m = this.m;
    const tp = m.pos.clone();
    this.geheZu(M, tp.x, tp.z, {
      modus: 'tragen',
      exakt: false,
      danach: () => {
        // Mili auf den Boden neben die Mutter setzen
        const p = M.huelle.position;
        const seite = new THREE.Vector3(Math.cos(M.huelle.rotation.y), 0, -Math.sin(M.huelle.rotation.y)).multiplyScalar(0.7);
        let nx = p.x + seite.x;
        let nz = p.z + seite.z;
        if (this.kollision.blockiert(nx, nz, 0, W.miliHoehe, W.miliRadius)) {
          nx = p.x;
          nz = p.z;
        }
        if (this.m.zustand !== 'versteck' && d2(p.x, p.z, this.m.pos.x, this.m.pos.z) < 1.6) {
          if (this.m.zustand === 'schoss' || this.m.zustand === 'kiste') this.verlassePlatz(false);
          this.m.pos.set(nx, 0, nz);
          this.m.vy = 0;
          this.m.amBoden = true;
          this.m.zustand = 'frei';
          this.nerv(M, 6);
          this.gewinn(6);
          M.reaktion = { zustand: 'genervt', timer: 1.5 };
          this.sprich(M, true);
          this.fx?.blase?.(M.modell, 'Runter da!', M.hoehe + 0.25, 1.4);
        }
        this.neueTaetigkeit(M, M.t?.gemeinsam ? M.t : M.t);
      },
    });
  }

  schuetteln(T, o) {
    const p = T.huelle.position;
    const dir = new THREE.Vector3(p.x - o.x, 0, p.z - o.z).normalize().multiplyScalar(0.55);
    this.fx?.blase?.(T.modell, 'Nein!!', T.hoehe + 0.25, 1.2);
    this.sprich(T, true);
    const merke = T.t;
    this.aufraeumen(T);
    T.t = merke;
    this.geheZu(T, o.x + dir.x, o.z + dir.z, {
      modus: 'schuetteln',
      exakt: false,
      danach: () => {
        T.weg = null;
        T.modus = 'schuetteln';
        T.huelle.rotation.y = Math.atan2(o.x - T.huelle.position.x, o.z - T.huelle.position.z);
        if (this.m.zustand === 'kiste') this.m.festhalten = 2.5;
        else this.neueTaetigkeit(T, merke);
      },
    });
    T.modus = 'schuetteln';
  }

  schuettelnUpdate(T, dt) {
    const m = this.m;
    if (m.zustand !== 'kiste' || m.festhalten <= 0) {
      this.neueTaetigkeit(T, T.t);
      return;
    }
    m.festhalten -= dt;
    this.nerv(T, 9 * dt);
    this.gewinn(5 * dt);
    m.energie = Math.min(100, m.energie + 4 * dt);
    if (m.ziel?.obj) {
      m.ziel.obj.rotation.z = Math.sin(this.zeit * 30) * 0.12;
    }
    if (m.festhalten <= 0) {
      if (m.ziel?.obj) m.ziel.obj.rotation.z = 0;
      this.verlassePlatz(true);
      this.hud.melde('Rausgeschüttelt!', 1.5);
      this.fx?.blase?.(this.mili, '!?', 0.7, 0.8);
      this.neueTaetigkeit(T, T.t);
    }
  }

  putzen(M, s) {
    const ziel = s.art === 'klo' ? [1.35, 1.05] : [s.x + 0.4, s.z + 0.3];
    this.fx?.blase?.(M.modell, 'Bäh!', M.hoehe + 0.25, 1.4);
    this.audio?.seufzen?.();
    const merke = M.t;
    this.aufraeumen(M);
    M.t = merke;
    M.putztStink = s;
    this.geheZu(M, ziel[0], ziel[1], {
      modus: 'putzen',
      exakt: false,
      danach: () => {
        M.weg = null;
        M.modus = 'putzen';
        M.timer = 5;
        M.huelle.rotation.y = Math.atan2(s.x - M.huelle.position.x, s.z - M.huelle.position.z);
      },
    });
    M.modus = 'putzen';
  }

  fertigGeputzt(M) {
    const s = M.putztStink;
    if (s) {
      s.handle?.stop?.();
      s.haufen?.removeFromParent();
      this.stinker = this.stinker.filter((x) => x !== s);
      M.putztStink = null;
      this.nerv(M, 5);
    }
    this.neueTaetigkeit(M, M.t?.schlaeft ? null : M.t);
  }

  // ---------------------------------------------------------------- Jagd und Rauswurf
  jagen(M) {
    this.aufraeumen(M);
    M.modus = 'jagen';
    M.timer = 12;
    M.weg = null;
    M.neuplanen = 0;
    M.jagdCd = 25;
    this.hud.melde('Mama ist wütend und jagt Mili!', 2);
    M.dampf?.stop?.();
    M.dampf = this.fx?.wutDampf?.(M.modell, M.hoehe + 0.1);
    this.sprich(M, true);
  }

  jagenUpdate(M, dt) {
    const m = this.m;
    if (M.timer <= 0 || m.zustand === 'versteck') {
      if (m.zustand === 'versteck') {
        this.hud.melde('Mama findet Mili nicht', 1.5);
        this.nerv(M, -10);
      }
      this.neueTaetigkeit(M, null);
      return;
    }
    M.neuplanen -= dt;
    if (M.neuplanen <= 0 || !M.weg) {
      M.neuplanen = 0.6;
      const p = M.huelle.position;
      M.weg = findeWeg(this.kollision.raster, [p.x, p.z], [m.pos.x, m.pos.z]) ?? [];
      M.rennen = true;
    }
    const modus = M.modus;
    this.folgeWeg(M, dt);
    M.modus = modus;
    const p = M.huelle.position;
    if (d2(p.x, p.z, m.pos.x, m.pos.z) < 0.75 && m.pos.y < 1.3 && m.zustand !== 'getragen') {
      this.fangen(M, 'koerbchen');
    }
  }

  fangen(M, wohin) {
    const m = this.m;
    if (m.zustand === 'schoss' || m.zustand === 'kiste') this.verlassePlatz(false);
    this.mili.visible = true;
    m.zustand = 'getragen';
    m.anim = 'getragen';
    M.istTragend = true;
    this.audio?.miau?.('kurz');
    if (wohin === 'koerbchen') {
      // Erwischt: Mama traegt Mili zu ihrem Katzenhaus und setzt sie dort ab
      this.hud.melde('Erwischt! Ab ins Körbchen!', 2);
      this.geheZu(M, 6.3, 9.1, {
        modus: 'tragen',
        exakt: false,
        danach: () => {
          M.istTragend = false;
          m.pos.set(6.8, 0, 9.35);
          m.yaw = Math.PI / 2;
          m.vy = 0;
          m.amBoden = true;
          m.zustand = 'aktion';
          m.anim = 'sitzen';
          m.animTimer = 1.5;
          this.nerv(M, -25);
          this.fx?.blase?.(M.modell, 'Bleib da!', M.hoehe + 0.25, 1.4);
          this.neueTaetigkeit(M, null);
        },
      });
      M.rennen = false;
    } else {
      this.geheZu(M, EINGANG.x, EINGANG.z, {
        modus: 'rauswurf',
        danach: () => {
          M.istTragend = false;
          this.ende();
        },
      });
    }
  }

  rauswurf() {
    const M = this.n.mutter;
    this.aufraeumen(M);
    M.modus = 'rauswurf';
    M.weg = null;
    this.mili.visible = true;
    if (this.m.zustand === 'versteck' || this.m.zustand === 'kiste' || this.m.zustand === 'schoss') this.verlassePlatz(false);
    this.hud.melde('MAMA RASTET AUS!', 3);
    M.dampf?.stop?.();
    M.dampf = this.fx?.wutDampf?.(M.modell, M.hoehe + 0.1);
    this.audio?.ausraster?.();
    const m = this.m;
    // Mama holt Mili, egal wo sie ist
    const p = M.huelle.position;
    M.weg = findeWeg(this.kollision.raster, [p.x, p.z], [m.pos.x, m.pos.z]) ?? [];
    M.danach = () => this.fangen(M, 'raus');
    M.rennen = true;
  }

  rauswurfUpdate(dt) {
    this.endeTimer -= dt;
    const m = this.m;
    m.anim = 'entsetzt';
  }

  ende() {
    this.vorbei = true;
    this.endeTimer = 2.5;
    const m = this.m;
    m.zustand = 'raus';
    m.pos.set(-0.9, 0, 4.85);
    m.yaw = Math.PI / 2;
    m.anim = 'entsetzt';
    this.audio?.verloren?.();
    this.audio?.schnurren?.(false);
    this.audio?.weinen?.(false);
    this.fx?.blase?.(this.mili, '!!!', 0.7, 3);
    let rekord = 0;
    try {
      rekord = Number(localStorage.getItem('mili-rekord') || 0);
      if (this.punkte > rekord) localStorage.setItem('mili-rekord', String(Math.floor(this.punkte)));
    } catch (e) {
      /* kein Speicher verfuegbar */
    }
    const neu = this.punkte > rekord;
    setTimeout(() => this.onEnde?.({ punkte: Math.floor(this.punkte), rekord: Math.max(rekord, Math.floor(this.punkte)), neu }), 2500);
  }

  // ================================================================ Darstellung
  animieren(dt) {
    const m = this.m;
    // NPC-Koerper als Hindernis fuer Mili
    for (const N of Object.values(this.n)) {
      if (N.collider) this.kollision.dynamisch.delete(N.collider);
      N.collider = null;
      const steht = N.modus !== 'taetigkeit' || ['stehen', 'arme'].includes(N.t?.pose);
      if (steht && !N.t?.draussen) {
        const p = N.huelle.position;
        N.collider = { poly: kreisPoly(p.x, p.z, N.key === 'mutter' ? 0.22 : 0.17), yMin: 0, yMax: N.hoehe };
        this.kollision.dynamisch.add(N.collider);
      }
    }

    // Mili
    if (m.zustand === 'getragen') {
      const M = this.n.mutter;
      const h = this.anim.haende?.(M.modell);
      if (h?.links) m.pos.copy(h.links).add(h.rechts).multiplyScalar(0.5).add(new THREE.Vector3(0, -0.3, 0));
      else m.pos.copy(M.huelle.localToWorld(new THREE.Vector3(0, 0.75, 0.35)));
      m.yaw = M.huelle.rotation.y;
    }
    this.mili.position.copy(m.pos);
    this.mili.rotation.y = m.yaw;
    if (this.anim.mili) this.anim.mili(this.mili, m.anim, dt, { speed: m.tempo ?? 0, vy: m.vy });
    else {
      const head = this.mili.getObjectByName('head');
      const tail = this.mili.getObjectByName('tail');
      if (head) head.rotation.y = Math.sin(this.zeit * 0.7) * 0.25;
      if (tail) tail.rotation.y = Math.sin(this.zeit * (m.tempo > 0.2 ? 6 : 1.6)) * 0.15;
      this.mili.position.y += m.tempo > 0.2 ? Math.abs(Math.sin(this.zeit * 12)) * 0.03 : 0;
    }

    // NPCs
    for (const N of Object.values(this.n)) {
      const { zustand, gesicht } = this.npcZustand(N);
      if (this.anim.npc) {
        this.anim.npc(N.modell, zustand, dt, { speed: N.laeuft ?? 0, sitzHoehe: zustand === 'rutschauto' ? 0.22 : N.t?.sitz, liegeHoehe: N.t?.liege, intensitaet: N.modus === 'wutanfall' ? 1.3 : 1 });
        this.anim.gesicht?.(N.modell, gesicht === 'neutral' ? null : gesicht);
      } else {
        const pose = this.ersatzPose(N, zustand);
        if (pose !== N.poseAlt) {
          setzePose(N.modell, pose, N.t ?? {});
          N.poseAlt = pose;
        }
        if (zustand === 'laufen' || zustand === 'rennen' || zustand === 'tragen') {
          const s = Math.sin(this.zeit * (zustand === 'rennen' ? 14 : 9));
          const ll = N.modell.getObjectByName('legLeft');
          const lr = N.modell.getObjectByName('legRight');
          if (ll && lr) {
            ll.rotation.x = s * 0.5;
            lr.rotation.x = -s * 0.5;
          }
        }
      }
      N.laeuft = 0;
    }
  }

  npcZustand(N) {
    let gesicht = 'neutral';
    if (N.nerv > 40) gesicht = 'genervt';
    if (N.nerv > 70) gesicht = 'wuetend';
    if (N.ekel > 0) gesicht = 'ekel';
    let zustand = N.t?.zustand ?? 'stehen';
    if (N.modus === 'gehen' || (N.modus === 'schuetteln' && N.weg) || (N.modus === 'putzen' && N.weg)) zustand = N.laeuft > 0 ? 'laufen' : 'stehen';
    if (N.modus === 'einnehmen') zustand = 'stehen';
    if (N.modus === 'jagen') {
      zustand = N.laeuft > 0 ? 'rennen' : 'wuetend';
      gesicht = 'wuetend';
    }
    if (N.modus === 'tragen' || N.modus === 'rauswurf') {
      zustand = N.istTragend ? 'tragen' : 'rennen';
      gesicht = 'wuetend';
    }
    if (N.modus === 'schuetteln' && !N.weg) {
      zustand = 'schuetteln';
      gesicht = 'wuetend';
    }
    if (N.modus === 'putzen' && !N.weg) {
      zustand = 'putzen';
      gesicht = 'ekel';
    }
    if (N.modus === 'troesten') {
      zustand = N.weg ? (N.laeuft > 0 ? 'rennen' : 'stehen') : 'knien';
      gesicht = N.weg ? 'erschrocken' : 'froh';
    }
    if (N.modus === 'wutanfall') {
      zustand = 'wutanfall';
      gesicht = 'weinen';
    }
    if (N.modus === 'aufwachen') {
      zustand = 'aufwachen';
      gesicht = N.key === 'tochter' ? 'weinen' : 'wuetend';
    }
    if (N.modus === 'taetigkeit' && N.t?.schlaeft) gesicht = 'schlafen';
    if (N.modus === 'taetigkeit' && N.reaktion) zustand = SITZ_ZUSTAENDE.has(N.t?.zustand) && N.reaktion.zustand !== 'wegschieben' ? N.t.zustand : N.reaktion.zustand;
    if (N.modus === 'taetigkeit' && N.reaktion?.zustand === 'wegschieben') zustand = 'wegschieben';
    if (N.modus === 'taetigkeit' && N.t?.faehrt) zustand = 'rutschauto';
    return { zustand, gesicht };
  }

  ersatzPose(N, zustand) {
    if (['laufen', 'rennen', 'tragen', 'wuetend', 'genervt', 'verscheuchen', 'schuetteln', 'stehen', 'aufwachen'].includes(zustand)) return zustand === 'schuetteln' || zustand === 'tragen' ? 'arme' : 'stehen';
    if (zustand === 'wutanfall') return N.key === 'tochter' ? 'liegen' : 'arme';
    if (zustand === 'putzen') return 'arme';
    if (zustand === 'wegschieben') return N.t?.pose ?? 'stehen';
    return N.t?.pose ?? 'stehen';
  }

  kamera(dt) {
    const m = this.m;
    const z = this.kameraZoom;
    const ziel = this.kameraZiel.lerp(new THREE.Vector3(m.pos.x, m.pos.y * 0.5, m.pos.z), 1 - Math.exp(-6 * dt));
    const aspect = this.camera.aspect;
    let dist;
    if (z === 0) dist = aspect < 1 ? 26 : 20;
    else dist = aspect < 1 ? 7.4 : 6.2;
    const pitch = THREE.MathUtils.degToRad(z === 0 ? 62 : 55);
    const zielPos = new THREE.Vector3(ziel.x, ziel.y + Math.sin(pitch) * dist, ziel.z + Math.cos(pitch) * dist);
    if (z === 0) zielPos.set(3.75, Math.sin(pitch) * dist, 6.3 + Math.cos(pitch) * dist);
    this.camera.position.lerp(zielPos, 1 - Math.exp(-4 * dt));
    const blick = z === 0 ? new THREE.Vector3(3.75, 0, 6.3) : ziel;
    this.camera.lookAt(blick);
  }

  hudUpdate(dt) {
    this.hud.update(dt);
    this.hudTakt = (this.hudTakt ?? 0) - dt;
    if (this.hudTakt > 0) return;
    this.hudTakt = 0.1;
    const h = Math.floor(this.uhr);
    const min = Math.floor((this.uhr - h) * 60);
    const M = this.n.mutter;
    this.hud.setze({
      punkte: this.punkte,
      uhr: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      tageszeit: ZEITEN[this.zeitKey].name,
      energie: this.m.energie,
      klo: this.m.klo,
      mutter: M.nerv,
      tochter: this.n.tochter.nerv,
      mutterStufe: M.nerv >= 70 ? 'wuetend' : M.nerv >= 40 ? 'genervt' : 'entspannt',
    });
  }
}
