# Woischi Games

Werbefreie Puzzle-Spielesammlung als Web-App für das iPhone (Home-Bildschirm, Vollbild, offline spielbar).

## Spiele
| Spiel | Status |
|---|---|
| Paket-Sortierer – Pakete nach Farben stapeln, unendlich viele Level | fertig |
| Parkplatz-Chaos – Autos ausparken (Pfeilrichtung) und farblich auf die Transporter verladen, 5 Wartplätze, unendlich viele Level | fertig |
| Einsteigen, bitte! – Busse in Pfeilrichtung (8 Richtungen) ausparken, Fahrgast-Schlange steigt farbweise ein; VIP-Platz, Zusatzplätze, ?-Busse, Depots, Förderband, Helfer (Kran, Mischen, Platz +), unendlich viele Level | fertig |
| Sudoku – vier Schwierigkeitsgrade, Notizen, Tipps, gespeicherte Partien | fertig |

## Sudoku

Im Hauptmenü **Sudoku** auswählen. Tippe auf ein Feld und anschließend eine Zahl. Die App markiert zugehörige Zeilen, Spalten und Blöcke. Über die Sudoku-Einstellungen lässt sich die Fehlerkontrolle abschalten und das Design auf Hell, Dunkel oder System umstellen. Die vier Stufen unterscheiden sich in der angestrebten Anzahl freier Felder; die Rätsel sind eindeutig lösbar. Spielstand und Einstellungen werden lokal gespeichert. Beim Verlassen oder Hintergrundwechsel bleibt die Partie erhalten.

Logiktests: `node --test tools/sudoku.test.mjs`.

## Auf dem iPhone installieren
1. Seite in **Safari** öffnen (Adresse siehe GitHub Pages).
2. Teilen-Symbol → **Zum Home-Bildschirm**.
3. App-Symbol „Woischi Games" antippen – startet im Vollbild, funktioniert danach auch offline.

## Veröffentlichen (GitHub Pages)
Repo → Settings → Pages → Source: *Deploy from a branch* → Branch `main`, Ordner `/ (root)` → Save.
Hinweis: Für **private** Repos braucht GitHub Pages ein kostenpflichtiges Konto (GitHub Pro). Alternativ Repo auf öffentlich stellen.

## Aufbau (für Erweiterungen)
```
index.html            App-Rahmen
css/style.css         Gestaltung
js/app.js             Startmenü, Einstellungen, Spielstart
js/games.js           SPIELE-LISTE – hier neue Spiele eintragen
js/core/              Speicher, Töne, Symbole
games/<spiel>/        ein Ordner pro Spiel (game.js + eigene Logik)
sw.js                 Offline-Speicher – bei Updates VERSION erhöhen
```
Neues Spiel: Ordner `games/<id>/game.js` mit `export function start({ screen, stage, store, setSubtitle })` anlegen, Eintrag in `js/games.js` ergänzen, Dateien in `sw.js` aufnehmen.

## Lokal testen (Mac)
Im Projektordner: `python3 -m http.server 8000` → im Browser `http://localhost:8000`.

## Tanjas Spielewelt ❤️

Im Hauptmenü öffnet die Herzkarte Tanjas Auswahl. Das kleine Herz bei „Weitere Spiele folgen“ zeigt Michaels Nachricht. Der Pfeil führt vom Spiel zuerst zur Motiv-, Modus- oder Levelauswahl und dann zurück. Über „Weiterspielen“ öffnet sich die letzte Partie.

- **Malen nach Zahlen** hat zwölf klassische Motive und fünf große Illustrationen. Bei den großen Motiven erscheinen die Zahlen kleiner Flächen beim Hineinzoomen (bis 30×). Gelb markiert die passenden Flächen. „Hilfe“ vergrößert eine offene Fläche. Fertige Bilder bleiben beim erneuten Malen in der Galerie. „PNG & Teilen“ exportiert die großen Illustrationen in Originalgröße (1024 × 1536 oder 1536 × 1024 Pixel). Die anderen Bilder haben eine lange Seite von 1800 Pixeln. In iOS über „Teilen“ und „Bild sichern“ in Fotos übernehmen oder die Bildvorschau gedrückt halten.
- **Blockzauber** speichert jeden Modus getrennt. Tippen dreht, seitliches Wischen verschiebt, langsames Herunterziehen senkt und schnelles Wischen nach unten legt ab. „Parken“ tauscht einmal pro Stein. Nach acht Reihen steigt das Level. Nur im klassischen Modus steigt das Tempo. Der Rekord gilt für alle Modi gemeinsam.
- **Knabberkäfer** zeigt in den ersten fünf Leveln die empfohlenen Käfer mit einem rosafarbenen Ring. Ein Käfer frisst im Uhrzeigersinn pro Linie höchstens das erste erreichbare Feld. Die obere Bank hat fünf Plätze. Ein sechster Rückkehrer beendet den Versuch. „Rückgängig“ stellt den Zustand vor dem letzten Zug wieder her. Beim Verlassen während eines Laufs bleibt der letzte vollständige Zug gespeichert. Nach eigenen Abweichungen empfiehlt die Hilfe einen unmittelbar nützlichen Zug, ohne eine Restlösung zu garantieren.

Töne und, sofern der Browser Vibration unterstützt, Haptik folgen den bisherigen Einstellungen. Die App berücksichtigt den Systemmodus für reduzierte Bewegung. Speicher und Einstellungen liegen unter dem bisherigen lokalen Schlüssel. Die neuen Bereiche heißen `tanja`, `tanja-malen`, `tanja-block` und `tanja-kaefer`.

### Prüfen und auf dem iPhone ausprobieren

Mit Node.js 24 im Projektordner ausführen. Die App selbst braucht keine Node-Installation und keinen Paketmanager.

```sh
node --test tools/tanja.test.mjs
WEBROOT="$(node tools/build.mjs)" && python3 -m http.server 8000 --directory "$WEBROOT"
```

Der zweite Befehl erzeugt einen temporären Ordner mit den öffentlichen Dateien, prüft JavaScript-Syntax und Offline-Liste und startet einen Server im lokalen Netz. Nur in einem vertrauenswürdigen WLAN nutzen. Mac und iPhone ins gleiche WLAN bringen. Auf dem Mac unter Systemeinstellungen → WLAN → Details die IP-Adresse nachsehen. Auf dem iPhone in Safari `http://IP-DES-MAC:8000` öffnen. Im Terminal mit Ctrl+C beenden.

Für die Offline-Installation und das native Teilen die App über HTTPS öffnen. Ein lokaler HTTP-Test über die IP-Adresse hat einen eigenen Spielstand. Für bestehende Spielstände dieselbe Adresse und denselben App-Kontext weiterverwenden. Bei einem Update einmal online öffnen, vollständig laden lassen und neu öffnen. Danach im Flugmodus testen.

### Inhalte ergänzen

1. **Spiel** unter `games/tanja/` anlegen und in `games/tanja/game.js` in das Array `games` eintragen. Der Eintrag liefert eine stabile ID, Name, Beschreibung, Illustration, Fortschritt und Startfunktion. Diese erhält `stage`, `store`, `setSubtitle`, `resume` und `home`. Über `back()` interne Navigation behandeln und bei Erfolg true zurückgeben. Mit `pause()` und `destroy()` bei Bedarf Timer und Gesten aufräumen. Gemeinsame Dialoge und Feedback stehen in `shared.js`.
2. **Motiv** in `motifs.js` vor der Palettenberechnung mit `motif(Name, Kategorie, Schwierigkeit, Hintergrundindex)` beginnen. Schwierigkeit 0 bis 2. `path`, `dot`, `petals` und `flower` nutzen ein 300 × 300 großes Koordinatensystem. Die Zahl muss auf einem sichtbaren Teil der Fläche liegen. Namen und Reihenfolge bestehender Flächen für gespeicherte Bilder stabil halten.
3. **Käferlevel** als JSON-Array mit je `name` und `image` vorbereiten. Das Bild ist eine quadratische Folge zeilenweise gelesener Hex-Ziffern. 0 ist leer, 1 bis c entsprechen der Palette in `beetles.js`. Mit `node tools/kaefer.mjs neue-bilder.json > /tmp/neue-level.js` die Käfer und Lösungen erzeugen. Die neuen Einträge am Ende von `levels.js` ergänzen. Alte Levelnummern nicht verändern. `solution` enthält die nullbasierten Käfer-IDs in Zugfolge, auch für wiederholte Läufe. Der Generator prüft die Lösung mit `move` aus `bites.js`. Nach Änderungen an `LIMIT` alle Lösungen erneut prüfen.
4. Neue ausgelieferte Dateien in `sw.js` aufnehmen, Cache-Version erhöhen und Tests sowie Build wiederholen.

### Eigene Fotos in beiden Spielen

In der Motiv- oder Levelauswahl **＋ Eigenes Foto auswählen** antippen und ein Foto freigeben. Beim Malen Quadrat, Hochformat oder Querformat wählen. Im Rahmen das Bild verschieben und mit zwei Fingern oder dem Regler vergrößern. Über **Comic-Vorschau** das Ergebnis ansehen. Die Detailstufe kann auch in der Vorschau geändert werden. **Ändern** führt zum Ausschnitt zurück. Erst **Ausmalen** bzw. **Losspielen** speichert das neue Spielbild.

| Stufe | Malen nach Zahlen | Knabberkäfer |
|---|---|---|
| Einfach | bis zu 6 Farben | 15 × 15 Felder, bis zu 5 Farben |
| Mittel | bis zu 9 Farben | 20 × 20 Felder, bis zu 7 Farben |
| Schwer | bis zu 13 Farben | 25 × 25 Felder, bis zu 9 Farben |
| Profi | bis zu 32 Farben | – |
| Experte | bis zu 60 Farben | – |

Ein großes Hauptmotiv mit ruhigem Hintergrund und klaren Farbunterschieden funktioniert besonders gut. Die lokale Bildverarbeitung reduziert die Farbpalette, verstärkt Kontraste und zeichnet beim Malen geschlossene Konturen um zusammenhängende Flächen. Einfarbige Ausschnitte benötigen eine andere Auswahl. Die Fotolevel nutzen die reguläre Käferlogik und haben eine eigene Lösungsprüfung. Sie beeinflussen die Freischaltung der 50 festen Level nicht.

Die App lädt keine Bilder hoch. Sie speichert nur das abgeleitete Farbraster und seine Spieleinstellungen lokal unter `woischi-games.photo.v1.` sowie den Fortschritt im jeweiligen Spielstand. Ein eigenes Motiv über **Löschen** entfernen. Dabei bleibt das Original in der Fotomediathek erhalten. Das Löschen der Websitedaten entfernt auch die lokalen Spielbilder und Fortschritte.

### Große Illustrationen vorbereiten

Die fünf eigens generierten Illustrationen liegen als WebP unter `games/tanja/art/`. Jede zugehörige JS-Datei enthält die vorberechnete Farbkarte. Die App erzeugt beim Öffnen die nummerierten Vektorflächen und legt sie über die Illustration. Ein richtiger Tipp legt den entsprechenden Ausschnitt mit allen Schattierungen frei. Nur der sichtbare Bildausschnitt wird vergrößert. Die früheren Motivnummern bleiben unverändert.

Für neue Motive mit dem optionalen Node-Paket `sharp` im Projektordner beispielsweise `node tools/atelier.mjs vorlage.png garten 48 60` ausführen. Die letzten Parameter sind die maximale Farbzahl und die Mindestfläche im verkleinerten Raster. Eine neue, eindeutige ID verwenden. Die ausgegebenen Werte für Flächen und Farben samt ID und Titel in `games/tanja/collection.js` ergänzen. Beide erzeugten Dateien in `sw.js` aufnehmen. Bestehende Karten nicht überschreiben, da die Spielstände ihre Flächennummern verwenden. Für Spiel, Tests und regulären Build ist Sharp nicht erforderlich.

