# Birdie Book · Konzept

*by noahsembacher · Stand: Version 10, 8. Dezember 2026*

## Die Idee in einem Satz
Birdie Book ist dein Golf-Notizbuch am Handy: Scorekarte, Statistik, Training und GPS für den Golfclub Gut Freiberg in einer App, kostenlos und ohne Werbung, mit einer Hand am Platz bedienbar.

## Für wen
- **Du** als Spieler: schnell eintragen, danach sehen, wo du Schläge verlierst.
- **Dein Flight**: einer trägt für alle ein, alle sehen den Live-Stand per Link.
- **Deine Freunde** (später): eigene Konten, gegenseitig Runden, Statistik und Range-Ergebnisse vergleichen.

## Grundsätze
1. **Am Platz zuerst**: große Tasten, wenig Tippen, nichts hüpft oder springt, funktioniert auch ohne Netz.
2. **Ehrliche Zahlen**: Vorgaben und Handicap nach WHS gerechnet, Schätzungen klar als Schätzung markiert.
3. **Kostenlos**: GitHub Pages fürs Hosting, Firebase im Gratis-Tarif (Spark), freie Bibliotheken, keine kostenpflichtigen Dienste.
4. **Deine Daten gehören dir**: alles liegt in deinem Konto, jederzeit als Text exportierbar.

## Was es heute kann (Version 9)
| Bereich | Inhalt |
|---|---|
| Scorekarte | Alle 18 Löcher von Gut Freiberg mit Par, HCP, Längen, CR/Slope für 4 Abschläge, Club-Design gelb/blau |
| Spielformen | Zählspiel, Stableford, Matchplay, Vierball, Scramble (2er, 4er, Texas), Vierer, Greensome, Chapman, Skins, jeweils mit automatischer Vorgabe |
| Statistik pro Loch | Putts, Abschlag (links/Fairway/rechts, Länge), GIR, Strafschläge, Bunker, Up and Down |
| Auswertung | Runde im Detail, Vorder-/Rückneun, Notizen, Ergebnis teilen |
| Verlauf | Entwicklung über Runden, Handicap-Schätzung (WHS), Statistik pro Loch auf Gut Freiberg |
| Konto | Google oder E-Mail, online gespeichert, offline zuerst am Handy |
| Live-Stand | Geheimer Link, Flightpartner sehen Stand und Scorekarte ohne Anmeldung |
| Range Games | Wedge Challenge, Distanz-Leiter, Allround mit einstellbaren Abständen und Punkten nach Nähe |
| GPS | Satellitenkarte, eigener Standort, Distanz zum Grün vorne/Mitte/hinten, Messpunkt antippen, Schlaglänge messen |
| Meine Schläger | Schlägerweiten im Profil, die GPS-Karte schlägt den Schläger zur Grünmitte vor |
| Startseite | Überblick mit Handicap-Schätzung, Ø Brutto und Runden, Schnellzugriff auf GPS, Range, Verlauf, Profil |
| Komfort | Highlights nach der Runde, alles als Datei sichern, Bildschirm bleibt während der Runde an, letzte Mitspieler mit einem Tipp, Installation auf dem Startbildschirm |

## GPS: wie es funktioniert
- Das Satellitenbild kommt von Esri World Imagery (kostenlos nutzbar mit Quellenangabe; für große öffentliche Apps verlangt Esri ein kostenloses Entwicklerkonto, für unsere kleine private Nutzung reicht die Quellenangabe).
- Die Kartenbibliothek ist Leaflet (frei, BSD-Lizenz) und liegt direkt im Repo.
- **Grünpunkte**: Die genauen Koordinaten der Grüns von Gut Freiberg gibt es nirgends frei zum Herunterladen (OpenStreetMap war von hier aus nicht erreichbar). Deshalb misst du jedes Grün einmal selbst ein: auf dem Satellitenbild Mitte, vorne und hinten antippen oder auf dem Grün „Ich stehe auf der Grünmitte“ drücken. Das dauert für alle 18 Löcher etwa 10 Minuten am Sofa und gilt dann für immer.
- Die Startansicht der Karte ohne GPS (Platzmitte) ist **geschätzt**; sobald dein Handy den Standort kennt, zeigt die Karte dich.
- Genauigkeit am Handy: meist 3 bis 5 m, die App zeigt die aktuelle Genauigkeit an.

## Datenmodell (Firestore, Projekt golf-app-c69fd)
- `users/<uid>/data/<id>` mit `{j: JSON-Text, upd: Zeitstempel}`
  - `profil`: Name, Handicap, Abschlag, Range-Einstellungen, Grünpunkte (`gr`), Bildschirm-Einstellung
  - `r…`: Runden (Spieler, Schläge, Statistik, Notiz)
  - `g…`: Range-Game-Sessions mit Ergebnis-Zusammenfassung (`score`, `max`)
  - gelöschte Einträge bleiben als `{del:1}`, damit andere Geräte sie nicht zurückholen
- `live/<code>`: geteilter Live-Stand, lesbar mit Link

## Roadmap
1. ✅ Scorekarte, Spielformen, Statistik
2. ✅ Anmeldung und Speichern
3. ✅ Range Games
4. ✅ GPS-Karte (Version 9) → als Nächstes am Platz testen und alle Grüns einmessen
5. **Freunde** (nächster großer Schritt)
   - Freunde per Einladungslink oder Code hinzufügen
   - Jeder sieht die Zusammenfassungen der anderen: Runden, Handicap-Schätzung, Range-Bestwerte
   - Rangliste unter Freunden für Range Games und Stableford-Punkte
   - Braucht neue Firestore-Regeln (Freunde dürfen Zusammenfassungen lesen). Die Regeln müssen in der Firebase-Konsole eingefügt werden, das macht Noah mit einer Schritt-für-Schritt-Anleitung.
   - Gemeinsame Grünpunkte: einmal eingemessen, für alle Freunde nutzbar
6. **Danach (Ideen)**
   - Schlag für Schlag per GPS: jeden Schlag mit Position speichern, daraus Schlägerweiten pro Schläger
   - Schlägerweiten automatisch aus Range und Platz lernen (Durchschnitt und Streuung)
   - Strokes Gained light: wo verlierst du im Vergleich zu deinem Ziel-Handicap Schläge
   - Training aus der Statistik: „Du hast 4 Drei-Putts pro Runde, spiel diese Woche die Putt-Challenge“
   - Weitere Plätze über eine Platzauswahl (Scorekarte als Daten statt fest im Code)
   - Turnier-Modus für den Freundeskreis mit mehreren Flights und gemeinsamer Live-Rangliste
   - Wetter und Wind zum Rundenzeitpunkt automatisch in die Notiz (kostenlose Wetter-API)

## Kosten
- Hosting (GitHub Pages), Firebase Spark, Leaflet, Esri-Bilder: **0 €**
- Optional eigene Domain (z. B. birdiebook.at): etwa 10 bis 15 € im Jahr

## Technik kurz
- Eine einzige Seite (`index.html`) ohne Build-Schritt, Service Worker für Offline und automatische Updates
- Firebase-SDK gebündelt in `fb.js`, Leaflet in `vendor/`
- Logo: `logo.svg` (grünes Feld, offenes Buch, Fahne, Vogel, Ball), daraus die App-Icons
