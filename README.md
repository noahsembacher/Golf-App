# Golf-App · Scorekarte Gut Freiberg

Private, inoffizielle Web-App (PWA) für Runden am Golfplatz Gut Freiberg.

- Scorekarte mit Par, HCP-Reihenfolge, Längen sowie CR/Slope für alle vier Abschläge
- Spielformen: Zählspiel, Stableford, Matchplay, Vierball/Best Ball, Scramble (2er, 4er, Texas), Vierer, Greensome, Chapman, Skins
- Spielvorgabe nach WHS, Vorgabeschläge pro Loch automatisch
- Statistik pro Loch (Putts, Abschlag, GIR, Strafschläge, Bunker, Up and Down) mit Auswertung und Verlauf
- Speichert lokal im Browser (localStorage); Anmeldung und Sync mit Firebase folgen

## Starten
Reine statische Seite, kein Build nötig. Lokal: `npx serve .` oder `python3 -m http.server`.
Hosting gratis z. B. über GitHub Pages (Settings → Pages → Branch `main`, Ordner `/`).
