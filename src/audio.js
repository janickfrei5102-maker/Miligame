// Alle Geraeusche fuer Mili, nur mit der Web Audio API synthetisiert (keine Audiodateien).
// Vor unlock() sind alle Funktionen No-ops (musik/schnurren merken sich nur den Wunsch).
//
// Optional fuer Tests: createAudio({ context: new OfflineAudioContext(...), vorlauf: 8 })

const VOKALE = {
  a: [800, 1250], e: [480, 1900], i: [320, 2500], o: [520, 900], u: [360, 720], ae: [650, 1700],
};

export function createAudio(opts = {}) {
  let ctx = null, master = null, sfx = null, musikBus = null, rauschen = null;
  let lautstaerke = opts.lautstaerke ?? 0.8, istStumm = false;
  let musikWunsch = false, schnurrWunsch = false;
  let musikTimer = null, musikNaechste = 0, musikSchritt = 0;
  let schnurrKnoten = null;
  const offline = !!opts.context;
  const VORLAUF = opts.vorlauf ?? 0.35;

  function aufbauen(c) {
    ctx = c;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = istStumm ? 0 : lautstaerke;
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.7; sfx.connect(master);
    musikBus = ctx.createGain(); musikBus.gain.value = 0.18; musikBus.connect(master);
    const len = Math.floor(ctx.sampleRate * 1.5);
    rauschen = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (offline) aufbauen(opts.context);

  const bereit = () => !!ctx && (offline || ctx.state === 'running');
  const jetzt = () => ctx.currentTime + 0.01;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ------------------------------------------------ Bausteine

  function huelle(param, t, a, spitze, dauer, ende = 0.0001) {
    param.cancelScheduledValues(t);
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(spitze, t + a);
    param.exponentialRampToValueAtTime(ende, t + Math.max(a + 0.01, dauer));
  }

  // einfacher Ton mit Huellkurve und optionalem Glissando
  function ton({ f, f2, t = jetzt(), dauer = 0.2, typ = 'sine', vol = 0.3, a = 0.005, ziel = sfx, glide, detune = 0 }) {
    const o = ctx.createOscillator();
    o.type = typ;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide ?? dauer));
    o.detune.value = detune;
    const g = ctx.createGain();
    huelle(g.gain, t, a, vol, dauer);
    o.connect(g); g.connect(ziel);
    o.start(t); o.stop(t + dauer + 0.05);
    return { o, g };
  }

  function rauschStoss({ t = jetzt(), dauer = 0.2, typ = 'bandpass', f = 1500, f2, Q = 1, vol = 0.3, a = 0.003, ziel = sfx }) {
    const s = ctx.createBufferSource();
    s.buffer = rauschen;
    const fi = ctx.createBiquadFilter();
    fi.type = typ; fi.Q.value = Q;
    fi.frequency.setValueAtTime(f, t);
    if (f2) fi.frequency.exponentialRampToValueAtTime(f2, t + dauer);
    const g = ctx.createGain();
    huelle(g.gain, t, a, vol, dauer);
    s.connect(fi); fi.connect(g); g.connect(ziel);
    s.start(t, Math.random() * 0.5); s.stop(t + dauer + 0.05);
    return { s, fi, g };
  }

  // Stimme mit zwei Formanten: f0 = [[zeit, freq], ...], vokale = [[zeit, 'a'], ...]
  function stimme({ t = jetzt(), dauer, f0, vokale, faktor = 1, vol = 0.3, typ = 'sawtooth', vibrato = 0, vibRate = 6, a = 0.02, ziel = sfx, hell = 4000 }) {
    const o = ctx.createOscillator();
    o.type = typ;
    o.frequency.setValueAtTime(f0[0][1], t);
    for (let i = 1; i < f0.length; i++) o.frequency.exponentialRampToValueAtTime(f0[i][1], t + f0[i][0] * dauer);
    let lfo = null;
    if (vibrato) {
      lfo = ctx.createOscillator(); lfo.frequency.value = vibRate;
      const lg = ctx.createGain(); lg.gain.value = vibrato;
      lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t); lfo.stop(t + dauer + 0.05);
    }
    const env = ctx.createGain();
    huelle(env.gain, t, a, vol, dauer);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hell;
    env.connect(lp); lp.connect(ziel);
    const formanten = [0, 1].map((k) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = k === 0 ? 5 : 8;
      const v0 = VOKALE[vokale[0][1]];
      bp.frequency.setValueAtTime(v0[k] * faktor, t);
      for (let i = 1; i < vokale.length; i++) {
        bp.frequency.linearRampToValueAtTime(VOKALE[vokale[i][1]][k] * faktor, t + vokale[i][0] * dauer);
      }
      const g = ctx.createGain(); g.gain.value = k === 0 ? 2.2 : 1.4;
      o.connect(bp); bp.connect(g); g.connect(env);
      return bp;
    });
    // etwas trockener Klang fuer Koerper
    const dry = ctx.createGain(); dry.gain.value = 0.12;
    o.connect(dry); dry.connect(env);
    o.start(t); o.stop(t + dauer + 0.05);
    return { o, env, formanten };
  }

  // ------------------------------------------------ Katze

  // ------------------------------------------------ Aufnahmen (sounds/*.mp3)
  // Mili hat eine laute, tiefe Stimme: echte Miau-Aufnahmen, tiefer gestimmt.
  const SAMPLES = {
    normal: ['miau-1', 'miau-2', 'miau-3'],
    fordernd: ['miau-fordernd', 'miau-lang'],
    kurz: ['miau-kurz'],
    lang: ['miau-lang'],
    serie: ['miau-serie'],
    // Echte Stimmen der Familie (sounds/stimmen). Neue Aufnahmen einfach hier eintragen.
    mutterSchimpft: ['stimmen/mutter-mili-1', 'stimmen/mutter-mili-2'],
    kindJammert: ['stimmen/kind-jammert-1'],
    kindWeint: ['stimmen/kind-weint-1'],
  };
  const STIMMEN = new Set(['mutterSchimpft', 'kindJammert', 'kindWeint']);
  let stimmeBis = 0; // Nie zwei Stimmen gleichzeitig, egal ob Mama oder Kind
  const puffer = {};
  let samplesGeladen = null;
  function ladeSamples() {
    if (samplesGeladen || offline || !ctx) return samplesGeladen;
    const basis = opts.soundPfad ?? new URL('../sounds/', import.meta.url).href;
    const namen = [...new Set(Object.values(SAMPLES).flat())];
    samplesGeladen = Promise.all(namen.map((n) => fetch(`${basis}${n}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((b) => new Promise((ok, fehl) => ctx.decodeAudioData(b, ok, fehl)))
      .then((buf) => { puffer[n] = buf; })
      .catch((e) => console.warn('Sound fehlt:', n, e?.message))));
    return samplesGeladen;
  }
  let letzteAufnahme = '';
  function spieleAufnahme(art) {
    const liste = (SAMPLES[art] ?? SAMPLES.normal).filter((n) => puffer[n]);
    if (!liste.length) return null;
    let name = liste[Math.floor(Math.random() * liste.length)];
    if (liste.length > 1 && name === letzteAufnahme) name = liste[(liste.indexOf(name) + 1) % liste.length];
    letzteAufnahme = name;
    const src = ctx.createBufferSource();
    src.buffer = puffer[name];
    src.playbackRate.value = STIMMEN.has(art) ? 1 : rand(0.94, 1.04);
    const g = ctx.createGain();
    g.gain.value = STIMMEN.has(art) ? 1.25 : art === 'kurz' ? 1.0 : 1.35;
    src.connect(g);
    g.connect(sfx);
    src.start(jetzt());
    return { stop: () => { try { src.stop(); } catch (e) { /* schon fertig */ } }, dauer: src.buffer.duration };
  }

  // Aufnahme einer Person abspielen. Gibt null zurueck, wenn keine Aufnahme da ist
  // oder dieselbe Person gerade noch spricht (dann soll der Aufrufer nichts anderes abspielen).
  let aktuelleStimme = null;
  let weinSchleife = null;
  function stimme(art) {
    if (!bereit()) return null;
    if (weinSchleife || ctx.currentTime < stimmeBis) return { laeuft: true };
    const a = spieleAufnahme(art);
    if (a) {
      stimmeBis = ctx.currentTime + a.dauer + 1.5;
      aktuelleStimme = a;
    }
    return a;
  }

  // Das Kind weint: sofort und ohne Pause, bis weinen(false). Unterbricht andere Stimmen.
  function weinen(an) {
    if (!an) {
      if (weinSchleife) {
        weinSchleife.stop();
        weinSchleife = null;
        if (ctx) stimmeBis = ctx.currentTime + 0.5;
      }
      return false;
    }
    if (!bereit()) return false;
    if (weinSchleife) return true;
    const buf = puffer['stimmen/kind-weint-1'];
    if (!buf) return false;
    aktuelleStimme?.stop?.();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 1.2;
    src.connect(g);
    g.connect(sfx);
    src.start(jetzt());
    weinSchleife = { stop: () => { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); src.stop(ctx.currentTime + 0.4); } catch (e) { /* schon aus */ } } };
    return true;
  }

  function miau(art = 'normal') {
    if (!bereit()) return;
    const aufnahme = spieleAufnahme(art);
    if (aufnahme) return aufnahme;
    if (art === 'lang' || art === 'serie') art = 'fordernd';
    const t = jetzt();
    if (art === 'kurz') {
      // "mrrp?"
      stimme({ t, dauer: 0.22, f0: [[0, 560], [0.6, 760], [1, 820]], vokale: [[0, 'u'], [0.5, 'e'], [1, 'i']], faktor: 1.35, vol: 0.5, vibrato: 25, vibRate: 30, a: 0.015 });
    } else if (art === 'fordernd') {
      // "mi-AAAUUU" laenger, lauter, quengelig
      const s = rand(0.95, 1.05);
      stimme({ t, dauer: 0.16, f0: [[0, 700 * s], [1, 820 * s]], vokale: [[0, 'i'], [1, 'e']], faktor: 1.4, vol: 0.28 });
      stimme({ t: t + 0.13, dauer: 0.85, f0: [[0, 780 * s], [0.3, 1020 * s], [0.75, 900 * s], [1, 560 * s]], vokale: [[0, 'e'], [0.3, 'a'], [0.75, 'a'], [1, 'u']], faktor: 1.4, vol: 0.4, vibrato: 14, vibRate: 7 });
    } else {
      const s = rand(0.92, 1.08);
      stimme({ t, dauer: 0.55, f0: [[0, 620 * s], [0.35, 860 * s], [1, 540 * s]], vokale: [[0, 'i'], [0.35, 'a'], [1, 'u']], faktor: 1.4, vol: 0.55, vibrato: 8, vibRate: 6 });
    }
  }

  function schnurrenStarten() {
    const t = jetzt();
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 0.6);
    out.connect(sfx);
    // Rumpeln: Saegezahn ~26 Hz + gefiltertes Rauschen, amplitudenmoduliert
    const s = ctx.createBufferSource(); s.buffer = rauschen; s.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.7;
    const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 27;
    const sawG = ctx.createGain(); sawG.gain.value = 0.35;
    const am = ctx.createGain(); am.gain.value = 0.25;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 26;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.22;
    lfo.connect(lfoG); lfoG.connect(am.gain);
    // Atmen: langsames Auf und Ab
    const atem = ctx.createGain(); atem.gain.value = 0.7;
    const alfo = ctx.createOscillator(); alfo.frequency.value = 0.55;
    const alfoG = ctx.createGain(); alfoG.gain.value = 0.3;
    alfo.connect(alfoG); alfoG.connect(atem.gain);
    s.connect(lp); saw.connect(sawG); sawG.connect(lp);
    lp.connect(am); am.connect(atem); atem.connect(out);
    for (const n of [s, saw, lfo, alfo]) n.start(t);
    schnurrKnoten = { out, quellen: [s, saw, lfo, alfo] };
  }

  function schnurren(an) {
    schnurrWunsch = !!an;
    if (!bereit()) return;
    if (an && !schnurrKnoten) schnurrenStarten();
    else if (!an && schnurrKnoten) {
      const { out, quellen } = schnurrKnoten;
      schnurrKnoten = null;
      const t = jetzt();
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      for (const q of quellen) q.stop(t + 0.45);
      setTimeout(() => out.disconnect(), 600);
    }
  }

  // ------------------------------------------------ Objekte

  function krach(staerke = 1) {
    if (!bereit()) return;
    const t = jetzt();
    const st = Math.max(0.2, Math.min(2, staerke));
    // dumpfer Aufschlag
    ton({ t, f: 150, f2: 45, dauer: 0.25, vol: 0.5 * Math.min(1, st), glide: 0.18 });
    // Klirren / Rascheln
    rauschStoss({ t, dauer: 0.18 + 0.15 * st, typ: 'bandpass', f: 2600, f2: 900, Q: 0.8, vol: 0.32 * st });
    rauschStoss({ t, dauer: 0.06, typ: 'highpass', f: 4000, Q: 0.5, vol: 0.2 * st });
    // klappernde Einzelteile
    const n = Math.round(2 + st * 3);
    for (let i = 0; i < n; i++) {
      const tt = t + 0.03 + i * rand(0.04, 0.09) + Math.random() * 0.03;
      const f = rand(900, 2400);
      ton({ t: tt, f, dauer: 0.09, typ: 'triangle', vol: 0.12 * Math.min(1, st) * (1 - i / (n + 1)) });
      ton({ t: tt, f: f * 2.76, dauer: 0.05, vol: 0.05 * Math.min(1, st) });
    }
  }

  function plopp() {
    if (!bereit()) return;
    const t = jetzt();
    ton({ t, f: 320, f2: 110, dauer: 0.13, vol: 0.35, glide: 0.1 });
    rauschStoss({ t, dauer: 0.07, typ: 'lowpass', f: 900, vol: 0.12 });
  }

  function sprung() {
    if (!bereit()) return;
    const t = jetzt();
    ton({ t, f: 280, f2: 980, dauer: 0.17, typ: 'triangle', vol: 0.4, glide: 0.15 });
    rauschStoss({ t, dauer: 0.12, typ: 'bandpass', f: 1500, f2: 3500, Q: 1.5, vol: 0.08 });
  }

  // ------------------------------------------------ Kind

  function kreischen() {
    if (stimme('kindJammert')) return;
    if (!bereit()) return;
    const t = jetzt();
    // "WAAAH-aaah!" zwei Silben, wackelnde Tonhoehe, nicht zu schrill
    stimme({ t, dauer: 0.75, typ: 'sawtooth', f0: [[0, 520], [0.2, 760], [0.7, 720], [1, 560]], vokale: [[0, 'ae'], [0.25, 'a'], [1, 'a']], faktor: 1.2, vol: 0.32, vibrato: 30, vibRate: 9, hell: 2600, a: 0.04 });
    stimme({ t: t + 0.72, dauer: 0.6, typ: 'sawtooth', f0: [[0, 640], [0.3, 700], [1, 420]], vokale: [[0, 'a'], [1, 'o']], faktor: 1.2, vol: 0.26, vibrato: 40, vibRate: 11, hell: 2400, a: 0.03 });
  }

  function kichern() {
    if (!bereit()) return;
    const t = jetzt();
    const n = 5 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.12;
      const f = 820 - i * 30 + rand(-20, 20);
      stimme({ t: tt, dauer: 0.08, typ: 'triangle', f0: [[0, f * 1.1], [1, f]], vokale: [[0, 'i'], [1, 'i']], faktor: 1.25, vol: 0.28, a: 0.006, hell: 5000 });
      rauschStoss({ t: tt, dauer: 0.06, typ: 'bandpass', f: 3000, Q: 2, vol: 0.05 });
    }
  }

  // ------------------------------------------------ Mutter (Animalese-Gebrabbel)

  function brabbeln({ t, silben, basis, spanne, tempo = 0.085, vol = 0.22, kontur = 0, typ = 'square' }) {
    const vok = Object.keys(VOKALE);
    for (let i = 0; i < silben; i++) {
      const tt = t + i * tempo + rand(0, 0.015);
      const k = i / Math.max(1, silben - 1);
      const f = basis * Math.pow(2, (rand(-spanne, spanne) + kontur * k) / 12);
      const d = tempo * rand(0.7, 0.95);
      const v = vok[Math.floor(Math.random() * vok.length)];
      stimme({ t: tt, dauer: d, typ, f0: [[0, f], [1, f * rand(0.88, 1.08)]], vokale: [[0, v], [1, v]], faktor: 1.05, vol, a: 0.006, hell: 3200 });
    }
    return t + silben * tempo;
  }

  function schimpfen() {
    if (stimme('mutterSchimpft')) return;
    if (!bereit()) return;
    const t = jetzt();
    const ende = brabbeln({ t, silben: 7 + Math.floor(Math.random() * 4), basis: 260, spanne: 4, kontur: 3, vol: 0.2 });
    brabbeln({ t: ende + 0.12, silben: 4, basis: 300, spanne: 3, kontur: -5, vol: 0.2 });
  }

  function seufzen() {
    if (!bereit()) return;
    const t = jetzt();
    rauschStoss({ t, dauer: 1.1, typ: 'bandpass', f: 1300, f2: 420, Q: 1.2, vol: 0.18, a: 0.15 });
    stimme({ t: t + 0.05, dauer: 0.9, typ: 'triangle', f0: [[0, 250], [1, 150]], vokale: [[0, 'a'], [1, 'o']], vol: 0.12, a: 0.12, hell: 1500 });
  }

  function ausraster() {
    if (!bereit()) return;
    const t = jetzt();
    // Knurren
    const knurr = ctx.createOscillator(); knurr.type = 'sawtooth'; knurr.frequency.setValueAtTime(95, t);
    knurr.frequency.linearRampToValueAtTime(130, t + 1.4);
    const kg = ctx.createGain(); huelle(kg.gain, t, 0.1, 0.18, 1.5);
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 22;
    const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    knurr.connect(lp); lp.connect(am); am.connect(kg); kg.connect(sfx);
    knurr.start(t); lfo.start(t); knurr.stop(t + 1.6); lfo.stop(t + 1.6);
    // schnelles, lautes Gebrabbel mit steigender Tonhoehe
    const e = brabbeln({ t: t + 0.1, silben: 14, basis: 240, spanne: 3, kontur: 9, tempo: 0.07, vol: 0.27, typ: 'sawtooth' });
    // Schlussschrei + Stampfen
    stimme({ t: e, dauer: 0.45, f0: [[0, 420], [0.3, 520], [1, 330]], vokale: [[0, 'a'], [1, 'o']], vol: 0.3, vibrato: 20, vibRate: 10, hell: 2600 });
    ton({ t: e + 0.4, f: 120, f2: 40, dauer: 0.3, vol: 0.5, glide: 0.2 });
    rauschStoss({ t: e + 0.4, dauer: 0.15, typ: 'lowpass', f: 500, vol: 0.3 });
  }

  // ------------------------------------------------ Comic

  function kacken() {
    if (!bereit()) return;
    const t = jetzt();
    // brummendes "pfrrt" mit schneller Amplitudenmodulation
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(130, t);
    o.frequency.linearRampToValueAtTime(95, t + 0.25);
    o.frequency.linearRampToValueAtTime(170, t + 0.38);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(28, t);
    lfo.frequency.linearRampToValueAtTime(40, t + 0.38);
    const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    const g = ctx.createGain(); huelle(g.gain, t, 0.02, 0.32, 0.42);
    o.connect(lp); lp.connect(am); am.connect(g); g.connect(sfx);
    o.start(t); lfo.start(t); o.stop(t + 0.5); lfo.stop(t + 0.5);
    rauschStoss({ t, dauer: 0.35, typ: 'bandpass', f: 600, Q: 2, vol: 0.1 });
    // quietschiges Ende
    ton({ t: t + 0.36, f: 700, f2: 1500, dauer: 0.12, typ: 'sine', vol: 0.18, glide: 0.1 });
  }

  function stinkt() {
    if (!bereit()) return;
    const t = jetzt();
    // "bwoiinng": Glissando nach unten mit abklingendem, breitem Vibrato
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(360, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.7);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(90, t); lg.gain.exponentialRampToValueAtTime(3, t + 0.75);
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain(); huelle(g.gain, t, 0.01, 0.35, 0.8);
    o.connect(g); g.connect(sfx);
    o.start(t); lfo.start(t); o.stop(t + 0.85); lfo.stop(t + 0.85);
    // "Iiih"
    stimme({ t: t + 0.05, dauer: 0.5, typ: 'sawtooth', f0: [[0, 340], [1, 290]], vokale: [[0, 'i'], [1, 'e']], faktor: 1.1, vol: 0.1, hell: 3000 });
  }

  function punkte() {
    if (!bereit()) return;
    const t = jetzt();
    [1046.5, 1318.5, 1568].forEach((f, i) => {
      ton({ t: t + i * 0.06, f, dauer: 0.35, vol: 0.16 });
      ton({ t: t + i * 0.06, f: f * 2, dauer: 0.15, typ: 'triangle', vol: 0.04 });
    });
  }

  function verloren() {
    if (!bereit()) return;
    const t = jetzt();
    const noten = [293.66, 277.18, 261.63, 246.94];
    noten.forEach((f, i) => {
      const tt = t + i * 0.5;
      const lang = i === 3;
      const d = lang ? 1.3 : 0.45;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, tt);
      if (lang) {
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
        const lg = ctx.createGain(); lg.gain.setValueAtTime(0, tt); lg.gain.linearRampToValueAtTime(6, tt + 0.4);
        lfo.connect(lg); lg.connect(o.frequency); lfo.start(tt); lfo.stop(tt + d + 0.05);
        o.frequency.linearRampToValueAtTime(f * 0.97, tt + d);
      }
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
      // "wah": Filter oeffnet und schliesst
      lp.frequency.setValueAtTime(300, tt);
      lp.frequency.linearRampToValueAtTime(1400, tt + 0.12);
      lp.frequency.linearRampToValueAtTime(500, tt + d);
      const g = ctx.createGain(); huelle(g.gain, tt, 0.03, 0.26, d);
      o.connect(lp); lp.connect(g); g.connect(sfx);
      o.start(tt); o.stop(tt + d + 0.05);
    });
  }

  // ------------------------------------------------ Musik

  // C - Am - F - G, 8 Achtel pro Takt, Tempo 92
  const ACHTEL = 60 / 92 / 2;
  const AKKORDE = [
    { bass: 130.81, toene: [261.63, 329.63, 392.0, 523.25] },
    { bass: 110.0, toene: [220.0, 261.63, 329.63, 440.0] },
    { bass: 87.31, toene: [261.63, 349.23, 440.0, 523.25] },
    { bass: 98.0, toene: [246.94, 293.66, 392.0, 493.88] },
  ];
  const SKALA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]; // C-Pentatonik
  // feste kleine Melodie (Index in SKALA, -1 = Pause), 4 Takte x 8 Achtel, plus Variante
  const MELODIE = [
    [2, -1, 3, -1, 4, -1, 3, 2], [0, -1, -1, -1, 1, 2, -1, -1],
    [3, -1, 2, -1, 0, -1, 1, 2], [1, -1, -1, -1, -1, -1, -1, -1],
    [2, -1, 3, 4, 5, -1, 4, -1], [2, -1, 0, -1, 1, -1, 2, -1],
    [0, -1, 1, -1, 2, 3, -1, 2], [1, -1, 0, -1, -1, -1, -1, -1],
  ];
  const ANSCHLAG = [1, 0, 0.6, 0.5, 0, 0.5, 0.8, 0.4]; // Ukulele-Strum-Muster

  function zupfen(t, f, vol) {
    // Ukulele-artig: Dreieck + Obertons, schnell abklingend, Tiefpass
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.01;
    const g = ctx.createGain(); huelle(g.gain, t, 0.004, vol, 0.45);
    const g2 = ctx.createGain(); huelle(g2.gain, t, 0.002, vol * 0.4, 0.12);
    o.connect(g); o2.connect(g2); g.connect(musikBus); g2.connect(musikBus);
    o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.2);
  }
  function marimba(t, f, vol) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 4;
    const g = ctx.createGain(); huelle(g.gain, t, 0.003, vol, 0.6);
    const g2 = ctx.createGain(); huelle(g2.gain, t, 0.002, vol * 0.35, 0.07);
    o.connect(g); o2.connect(g2); g.connect(musikBus); g2.connect(musikBus);
    o.start(t); o2.start(t); o.stop(t + 0.65); o2.stop(t + 0.12);
  }

  function musikSchritt1(t) {
    const takt = Math.floor(musikSchritt / 8), achtel = musikSchritt % 8;
    const ak = AKKORDE[takt % 4];
    const swing = achtel % 2 === 1 ? ACHTEL * 0.12 : 0;
    const tt = t + swing;
    // Bass auf 1 und 5
    if (achtel === 0 || achtel === 4) {
      ton({ t: tt, f: ak.bass, dauer: 0.5, vol: 0.5, a: 0.01, ziel: musikBus });
    }
    // Ukulele-Strum: Toene leicht versetzt (abwaerts/aufwaerts)
    const st = ANSCHLAG[achtel];
    if (st > 0) {
      const auf = achtel % 2 === 1;
      ak.toene.forEach((f, i) => {
        const k = auf ? ak.toene.length - 1 - i : i;
        zupfen(tt + k * 0.012, f, 0.09 * st);
      });
    }
    // Marimba-Melodie
    const m = MELODIE[takt % 8][achtel];
    if (m >= 0) marimba(tt, SKALA[m], 0.28);
    musikSchritt++;
  }

  function musikTick() {
    if (!ctx) return;
    const grenze = ctx.currentTime + VORLAUF;
    if (musikNaechste < ctx.currentTime) musikNaechste = ctx.currentTime + 0.05;
    while (musikNaechste < grenze) {
      musikSchritt1(musikNaechste);
      musikNaechste += ACHTEL;
    }
  }

  function musik(an) {
    musikWunsch = !!an;
    if (!bereit()) return;
    if (an && !musikTimer) {
      musikNaechste = ctx.currentTime + 0.1;
      musikSchritt = 0;
      musikBus.gain.cancelScheduledValues(ctx.currentTime);
      musikBus.gain.setValueAtTime(0.18, ctx.currentTime);
      musikTick();
      musikTimer = setInterval(musikTick, 100);
    } else if (!an && musikTimer) {
      clearInterval(musikTimer); musikTimer = null;
      // bereits geplante Noten leise ausblenden
      const t = ctx.currentTime;
      musikBus.gain.setValueAtTime(musikBus.gain.value, t);
      musikBus.gain.linearRampToValueAtTime(0, t + 0.3);
      setTimeout(() => { if (!musikTimer && musikBus) musikBus.gain.setValueAtTime(0.18, ctx.currentTime); }, 900);
    }
  }

  // ------------------------------------------------ Steuerung

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return Promise.resolve(false);
        aufbauen(new AC());
      }
      if (offline) return Promise.resolve(true);
      const p = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
      ladeSamples();
      return p.then(() => {
        if (musikWunsch && !musikTimer) musik(true);
        if (schnurrWunsch && !schnurrKnoten) schnurren(true);
        return true;
      }).catch(() => false);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function setLautstaerke(v) {
    lautstaerke = Math.max(0, Math.min(1, Number(v) || 0));
    if (master && !istStumm) master.gain.setTargetAtTime(lautstaerke, ctx.currentTime, 0.03);
  }
  function stumm(b = true) {
    istStumm = !!b;
    if (master) master.gain.setTargetAtTime(istStumm ? 0 : lautstaerke, ctx.currentTime, 0.03);
  }

  // Jede Soundfunktion faengt Fehler ab, damit das Spiel nie wegen Audio abstuerzt
  const sicher = (fn) => (...args) => { try { return fn(...args); } catch (e) { console.warn('audio:', e); } };

  return {
    unlock,
    miau: sicher(miau), stimme: sicher(stimme), weinen: sicher(weinen), schnurren: sicher(schnurren), krach: sicher(krach), plopp: sicher(plopp),
    sprung: sicher(sprung), kreischen: sicher(kreischen), kichern: sicher(kichern),
    schimpfen: sicher(schimpfen), seufzen: sicher(seufzen), ausraster: sicher(ausraster),
    kacken: sicher(kacken), stinkt: sicher(stinkt), punkte: sicher(punkte), verloren: sicher(verloren),
    musik: sicher(musik), setLautstaerke, stumm,
    get bereit() { return bereit(); },
    get context() { return ctx; },
  };
}
