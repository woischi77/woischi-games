# Woischi Games

Werbefreie Puzzle-Spielesammlung als Web-App für das iPhone (Home-Bildschirm, Vollbild, offline spielbar).

## Spiele
| Spiel | Status |
|---|---|
| Paket-Sortierer – Pakete nach Farben stapeln, unendlich viele Level | fertig |
| Parkplatz-Chaos – Autos ausparken (Pfeilrichtung) und farblich auf die Transporter verladen, 5 Wartplätze, unendlich viele Level | fertig |
| Einsteigen, bitte! – Busse in Pfeilrichtung (8 Richtungen) ausparken, Fahrgast-Schlange steigt farbweise ein; VIP-Platz, Zusatzplätze, ?-Busse, Depots, Förderband, Helfer (Kran, Mischen, Platz +), unendlich viele Level | fertig |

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
