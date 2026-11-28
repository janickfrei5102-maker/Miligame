# Mili

Ein Browserspiel für das Handy: Man spielt die Katze Mili und nervt Mama und Kind, bis sie ausrasten. Rastet Mama aus, fliegt Mili raus.

Spielidee, Wohnung, Figuren und Regeln stehen in [GAME.md](GAME.md).

## Spielen

Nach dem Einrichten von GitHub Pages läuft das Spiel unter:

https://janickfrei5102-maker.github.io/Miligame/

### GitHub Pages einrichten (einmalig)

1. Im Repository auf **Settings → Pages** gehen.
2. Bei **Source** "Deploy from a branch" wählen.
3. Bei **Branch** `ccr-7559a941-rpvl7h` und Ordner `/ (root)` wählen, dann **Save**.
4. Nach ein bis zwei Minuten ist die Seite unter der Adresse oben erreichbar. Jeder neue Push auf diesen Branch aktualisiert sie automatisch.

### Lokal starten

Das Spiel braucht einen kleinen Webserver, weil es JavaScript-Module lädt:

```
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen.

## Steuerung

| Handy | Tastatur | Wirkung |
|---|---|---|
| links wischen | WASD / Pfeile, Shift = rennen | laufen |
| Sprung | Leertaste | springen |
| Aktion | E oder Enter | je nach Ort: runterwerfen, Schoss, anschmeissen, in Kiste, kacken … |
| Zoomies! | Z | erscheint bei voller Energie |
| 🔍 | | Übersicht der ganzen Wohnung |

## Adressparameter zum Testen

- `?zeit=abend` Tageszeit erzwingen (`morgen`, `tag`, `abend`, `nacht`)
- `?seed=16` bestimmte Startsituation wiederholen
- `?direkt` ohne Startbildschirm loslegen

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/wohnung.js` | Wohnung nach dem Grundriss, alle Möbel |
| `src/mili.js`, `src/mili-anim.js` | Mili und ihre Animationen |
| `src/npcs.js`, `src/npc-anim.js` | Mutter und Tochter, Animationen und Gesichter |
| `src/szenen.js` | Tageszeiten, Tätigkeiten, Licht, Requisiten |
| `src/spiel.js` | Spiellogik: Bewegung, Aktionen, NPC-Verhalten, Balken, Rauswurf |
| `src/kollision.js` | Kollision und Wegfindung |
| `src/gegenstaende.js` | Dinge zum Runterwerfen |
| `src/effects.js`, `src/audio.js` | Effekte (Gestank, Blasen, Punkte) und Sound |
| `src/eingabe.js`, `src/hud.js` | Touch-Steuerung und Anzeige |

three.js wird vom CDN geladen, es gibt keinen Build-Schritt.
