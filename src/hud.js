// Anzeige: Punkte, Uhrzeit, Balken, Meldungen, Start- und Endbildschirm.

export function erzeugeHud(root) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="hud-oben">
      <div class="hud-punkte"><span class="stern">★</span><span class="wert">0</span></div>
      <div class="hud-zeit"><span class="uhr">10:00</span><span class="tz">Tag</span></div>
      <div class="hud-knoepfe">
        <button class="knopf-ton" aria-label="Ton">🔊</button>
        <button class="knopf-zoom" aria-label="Zoom">🔍</button>
      </div>
    </div>
    <div class="hud-balken">
      ${balken('energie', '⚡', 'Energie')}
      ${balken('klo', '💩', 'Klo')}
      ${balken('mutter', '👩', 'Mama')}
      ${balken('tochter', '👧', 'Kind')}
    </div>
    <div class="hud-meldung"></div>
  `;
  root.appendChild(el);

  function balken(key, icon, text) {
    return `<div class="balken balken-${key}" title="${text}">
      <span class="icon">${icon}</span>
      <div class="spur"><div class="fuellung"></div></div>
    </div>`;
  }

  const $ = (s) => el.querySelector(s);
  const fuell = {
    energie: $('.balken-energie .fuellung'),
    klo: $('.balken-klo .fuellung'),
    mutter: $('.balken-mutter .fuellung'),
    tochter: $('.balken-tochter .fuellung'),
  };
  const meldung = $('.hud-meldung');
  let meldungTimer = 0;

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  root.appendChild(overlay);

  return {
    knopfTon: $('.knopf-ton'),
    knopfZoom: $('.knopf-zoom'),
    setze({ punkte, uhr, tageszeit, energie, klo, mutter, tochter, mutterStufe }) {
      $('.hud-punkte .wert').textContent = Math.floor(punkte);
      $('.hud-zeit .uhr').textContent = uhr;
      $('.hud-zeit .tz').textContent = tageszeit;
      fuell.energie.style.width = `${energie}%`;
      fuell.klo.style.width = `${klo}%`;
      fuell.mutter.style.width = `${mutter}%`;
      fuell.tochter.style.width = `${tochter}%`;
      el.querySelector('.balken-klo').classList.toggle('alarm', klo > 85);
      el.querySelector('.balken-energie').classList.toggle('voll', energie >= 100);
      el.querySelector('.balken-energie').classList.toggle('leer', energie < 15);
      const b = el.querySelector('.balken-mutter');
      b.dataset.stufe = mutterStufe;
      el.querySelector('.balken-tochter').classList.toggle('alarm', tochter > 85);
    },
    melde(text, dauer = 2.5) {
      meldung.textContent = text;
      meldung.classList.add('sichtbar');
      meldungTimer = dauer;
    },
    update(dt) {
      if (meldungTimer > 0) {
        meldungTimer -= dt;
        if (meldungTimer <= 0) meldung.classList.remove('sichtbar');
      }
    },
    sichtbar(an) {
      el.style.display = an ? '' : 'none';
    },
    zeigeStart({ titel, text, knopf, onStart }) {
      overlay.innerHTML = `
        <div class="karte">
          <h1>${titel}</h1>
          <div class="text">${text}</div>
          <button class="los">${knopf}</button>
        </div>`;
      overlay.classList.add('sichtbar');
      overlay.querySelector('.los').addEventListener('click', () => {
        overlay.classList.remove('sichtbar');
        onStart();
      }, { once: true });
    },
  };
}
