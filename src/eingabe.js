// Touch-Steuerung (Joystick links, Tasten rechts) und Tastatur.

export function erzeugeEingabe(root) {
  const zustand = {
    x: 0, // -1..1 (rechts)
    y: 0, // -1..1 (nach vorne = oben am Bildschirm)
    sprung: false, // einmalig gedrueckt (wird nach dem Lesen zurueckgesetzt)
    aktion: false,
    aktionGehalten: false,
    rennen: false,
  };

  // ---------------------------------------------------- Joystick
  const zone = document.createElement('div');
  zone.className = 'joy-zone';
  const basis = document.createElement('div');
  basis.className = 'joy-basis';
  const knopf = document.createElement('div');
  knopf.className = 'joy-knopf';
  basis.appendChild(knopf);
  zone.appendChild(basis);
  root.appendChild(zone);

  let joyId = null;
  let ox = 0;
  let oy = 0;
  const RADIUS = 56;
  const zeigeBasis = (x, y, sichtbar) => {
    basis.style.transform = `translate(${x - 70}px, ${y - 70}px)`;
    basis.style.opacity = sichtbar ? '1' : '0.45';
  };
  const ruhe = () => {
    const r = zone.getBoundingClientRect();
    zeigeBasis(r.left + 100, r.bottom - 110, false);
    knopf.style.transform = 'translate(0px, 0px)';
  };
  zone.addEventListener('pointerdown', (e) => {
    if (joyId !== null) return;
    joyId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    ox = e.clientX;
    oy = e.clientY;
    zeigeBasis(ox, oy, true);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    knopf.style.transform = `translate(${dx}px, ${dy}px)`;
    zustand.x = dx / RADIUS;
    zustand.y = -dy / RADIUS;
    e.preventDefault();
  });
  const los = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    zustand.x = zustand.y = 0;
    ruhe();
  };
  zone.addEventListener('pointerup', los);
  zone.addEventListener('pointercancel', los);
  window.addEventListener('resize', ruhe);
  requestAnimationFrame(ruhe);

  // ---------------------------------------------------- Tasten
  const tasten = document.createElement('div');
  tasten.className = 'tasten';
  const aktionBtn = taste('aktion', 'Miau');
  const furzBtn = taste('furz', '💨<br>Furz');
  const sprungBtn = taste('sprung', 'Sprung');
  tasten.append(furzBtn, aktionBtn, sprungBtn);
  root.appendChild(tasten);

  function taste(art, text) {
    const b = document.createElement('button');
    b.className = `taste taste-${art}`;
    b.innerHTML = `<span>${text}</span>`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.classList.add('gedrueckt');
      if (art === 'sprung') zustand.sprung = true;
      if (art === 'furz') zustand.furz = true;
      if (art === 'aktion') {
        zustand.aktion = true;
        zustand.aktionGehalten = true;
      }
    });
    const hoch = () => {
      b.classList.remove('gedrueckt');
      if (art === 'aktion') zustand.aktionGehalten = false;
    };
    b.addEventListener('pointerup', hoch);
    b.addEventListener('pointercancel', hoch);
    b.addEventListener('pointerleave', hoch);
    return b;
  }

  // ---------------------------------------------------- Tastatur
  const gedrueckt = new Set();
  const tastatur = () => {
    const x = (gedrueckt.has('ArrowRight') || gedrueckt.has('KeyD') ? 1 : 0) - (gedrueckt.has('ArrowLeft') || gedrueckt.has('KeyA') ? 1 : 0);
    const y = (gedrueckt.has('ArrowUp') || gedrueckt.has('KeyW') ? 1 : 0) - (gedrueckt.has('ArrowDown') || gedrueckt.has('KeyS') ? 1 : 0);
    if (joyId === null) {
      const d = Math.hypot(x, y) || 1;
      const f = gedrueckt.has('ShiftLeft') || gedrueckt.has('ShiftRight') ? 1 : 0.6;
      zustand.x = (x / d) * f;
      zustand.y = (y / d) * f;
    }
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    gedrueckt.add(e.code);
    if (e.code === 'Space') zustand.sprung = true;
    if (e.code === 'KeyF') zustand.furz = true;
    if (['KeyE', 'Enter', 'KeyJ'].includes(e.code)) {
      zustand.aktion = true;
      zustand.aktionGehalten = true;
    }
    tastatur();
  });
  window.addEventListener('keyup', (e) => {
    gedrueckt.delete(e.code);
    if (['KeyE', 'Enter', 'KeyJ'].includes(e.code)) zustand.aktionGehalten = false;
    tastatur();
  });
  window.addEventListener('blur', () => {
    gedrueckt.clear();
    tastatur();
  });

  return {
    zustand,
    // Einmal-Ereignisse abholen
    hole() {
      const r = { sprung: zustand.sprung, aktion: zustand.aktion, furz: zustand.furz };
      zustand.sprung = zustand.aktion = zustand.furz = false;
      return r;
    },
    setzeAktion(text) {
      const s = aktionBtn.querySelector('span');
      if (s.textContent !== text) s.textContent = text;
    },
    // Fuellstand 0..1: wie weit der naechste Furz bereit ist
    setzeFurz(anteil) {
      const bereit = anteil >= 1;
      furzBtn.classList.toggle('bereit', bereit);
      furzBtn.style.setProperty('--ladung', `${Math.round(anteil * 100)}%`);
    },
    sichtbar(an) {
      zone.style.display = tasten.style.display = an ? '' : 'none';
    },
  };
}
