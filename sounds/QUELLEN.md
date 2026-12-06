# Quellen der Geräusche

Alle Miau-Aufnahmen stammen von Wikimedia Commons und sind gemeinfrei (Public Domain oder CC0). Für das Spiel wurden sie geschnitten, etwa 4 Halbtöne tiefer gestimmt, komprimiert und lauter gemacht.

| Datei | Quelle | Lizenz |
|---|---|---|
| miau-1.mp3 | [Meow of a Siamese cat - freemaster2.wav](https://commons.wikimedia.org/wiki/File:Meow_of_a_Siamese_cat_-_freemaster2.wav) | CC0 |
| miau-2.mp3 | [Maullido de gata hembra joven.ogg](https://commons.wikimedia.org/wiki/File:Maullido_de_gata_hembra_joven.ogg) | CC0 |
| miau-3.mp3, miau-lang.mp3 | [Meow of a pleading cat.oga](https://commons.wikimedia.org/wiki/File:Meow_of_a_pleading_cat.oga) | Public Domain |
| miau-fordernd.mp3, miau-kurz.mp3, miau-serie.mp3 | [GettingOutImpatient.ogg](https://commons.wikimedia.org/wiki/File:GettingOutImpatient.ogg) | Public Domain |

Alle anderen Geräusche und die Musik werden im Browser mit der Web Audio API erzeugt.

## Stimmen der Familie (`stimmen/`)

Eigene Aufnahmen, geschnitten und auf gleiche Lautstärke gebracht.

| Datei | Inhalt | Wird gespielt |
|---|---|---|
| stimmen/mutter-mili-1.mp3, stimmen/mutter-mili-2.mp3 | Mama ruft "Mili!" | wenn Mama schimpft |
| stimmen/kind-jammert-1.mp3 | Das Kind jammert | wenn das Kind sich ärgert oder Mili verscheucht |
| stimmen/kind-weint-1.mp3 | Das Kind weint | solange das Kind weint (geweckt oder Wutanfall), bis Mama es getröstet hat |

Neue Aufnahmen kommen nach `sounds/stimmen/` und werden in `src/audio.js` bei `SAMPLES` eingetragen (`mutterSchimpft`, `kindJammert`, `kindWeint` oder eine neue Gruppe).
