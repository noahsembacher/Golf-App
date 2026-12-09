# Birdie Book · by noahsembacher

Golf-App (PWA) mit Scorekarte für Gut Freiberg. Logo: `logo.svg` (Icons daraus als PNG).

Private, inoffizielle Web-App (PWA) für Runden am Golfplatz Gut Freiberg.

- Scorekarte mit Par, HCP-Reihenfolge, Längen sowie CR/Slope für alle vier Abschläge
- Spielformen: Zählspiel, Stableford, Matchplay, Vierball/Best Ball, Scramble (2er, 4er, Texas), Vierer, Greensome, Chapman, Skins
- Spielvorgabe nach WHS, Vorgabeschläge pro Loch automatisch
- Statistik pro Loch (Putts, Abschlag, GIR, Strafschläge, Bunker, Up and Down) mit Auswertung und Verlauf
- Anmeldung mit Google oder E-Mail (Firebase Auth), Runden und Profil online in Firestore, offline zuerst lokal und später synchronisiert; lokale Runden werden beim ersten Login übernommen
- Range Games: Wedge Challenge, Distanz-Leiter und Allround. Abstände je Spiel per Bereich (von/bis, Schrittweite) oder zufällig, Bälle bzw. Versuche einstellbar (gespeichert im Profil unter `rg`). Pro Ball geflogene Distanz oder Abweichung eintragen, Punkte nach Abweichung in % des Abstands (2/5/8/12/15 % = 5/4/3/2/1). Jede Session als eigenes Dokument `users/<uid>/data/g…` mit `{game, date, cfg, sh, fin, score, max}` (vorbereitet für den Vergleich mit Freunden)
- Verlauf mit inoffizieller Handicap-Schätzung (WHS Score Differentials) und Statistik pro Loch
- GPS: Schlaglänge messen (Start am Ball, Distanz live, als Drive-Länge eintragen); Bildschirm bleibt während der Runde an (Profil)
- Letzte Mitspieler mit einem Tipp hinzufügen, Notizen pro Runde, Ergebnis als Text teilen
- GPS-Karte (Satellitenbild Esri, Leaflet in `vendor/`): Standort, Distanz zum Grün vorne/Mitte/hinten, Messpunkt; Grünpunkte misst man selbst ein (Profil `gr`)
- Plätze: Gut Freiberg und Almenland fest eingebaut (`CRS` in index.html). Alle Plätze in Österreich aus OpenStreetMap: `tools/osm-at.mjs` baut `data/at/courses.json` (Liste) und `data/at/c/<id>.json` (Bahnen, Par/HCP wo eingetragen, Grüns mit vorne/Mitte/hinten und Umriss). Läuft als GitHub Action (`.github/workflows/plaetze.yml`) monatlich und bei Änderungen am Skript. Daten © OpenStreetMap-Mitwirkende, ODbL
- Fehlende Scorekarten (Par, HCP, Längen, CR/Slope) tragen Spieler in der App ein; geteilt über Firestore `courses/<id>` `{j, n, by, upd}` (lesen und schreiben für alle Angemeldeten, kein Löschen)
- Runden speichern `crs` (Platz-ID) und bei nicht eingebauten Plätzen eine Kopie der Scorekarte `cs`
- Gesamtkonzept und Roadmap: `KONZEPT.md`
- Live-Stand per geheimem Link teilen (`?live=<code>`), Flightpartner sehen Stand und Scorekarte ohne Anmeldung

## Firebase
- Zugangsdaten in `firebase-config.js` (nicht geheim), Sicherheitsregeln in `firestore.rules` (in der Firebase-Konsole unter Firestore → Regeln einfügen)
- `fb.js` ist das gebündelte Firebase-SDK, Quelle `tools/fb-src.js`. Neu bauen: `npm i firebase esbuild && npx esbuild tools/fb-src.js --bundle --minify --format=iife --outfile=fb.js`
- Daten: `users/<uid>/data/<id>` mit `{j: JSON, upd}`; gelöschte Runden als Grabstein `{del:1}`; Live-Stand unter `live/<code>`

## Starten
Reine statische Seite, kein Build nötig. Lokal: `npx serve .` oder `python3 -m http.server`.
Hosting gratis z. B. über GitHub Pages (Settings → Pages → Branch `main`, Ordner `/`).

## Marshal (Regel-Assistent, eigenes Modul)
- Ordner `marshal/`: `regeln.js` = Regelwissen (Golfregeln 2023 in eigenen Worten, Regelnummern, Strafen, geführte Fragen, Platz-Hinweise), `marshal.js` = Oberfläche, `ki.js` = KI-Fragen (gebündelt aus `tools/ki-src.js`).
- Die App bindet ihn nur über Knöpfe mit `data-marshal` (optional `data-crs`, `data-crsn`) ein; sonst keine Abhängigkeiten. Inhalte ändern = nur `marshal/regeln.js` bearbeiten.
- Offline: alles außer KI. KI (Firebase AI Logic, Gemini Developer API, Gratis-Kontingent) wird erst beim ersten KI-Klick geladen, max. 40 Fragen pro Gerät und Tag.
- KI neu bauen: `npm i firebase esbuild && npx esbuild tools/ki-src.js --bundle --minify --format=iife --outfile=marshal/ki.js`
