# SLZ Schichtplan

Klickbarer Prototyp für die Schichtplanung im Schüler-Selbstlernzentrum: Eltern tragen sich pro Freitag in die Früh- oder Spätschicht ein, ganz ohne Login.

Design: Figma „SLZ ROKI“, Seite **Hauptentwurf E**. Die CSS-Variablen in `css/app.css` entsprechen den Figma-Variablen der Collection „SLZ E“.

## Funktionen

- Termine pro Monat, Monate bleiben beim Scrollen oben stehen und lassen sich einklappen
- Schicht antippen: selbst übernehmen oder jemand anderen eintragen; besetzte Schicht: Person ändern oder freigeben
- `···` am Tag: Termin schließen (mit Grund) oder wieder öffnen
- Filter unten: Alle, Meine, Offen
- „Hallo …“ im Kopf: eigenen Namen wählen, Personen verwalten (Name und Farbe ändern, hinzufügen, mit Passwort entfernen)
- Ferientermine werden ausgegraut (zurzeit Platzhalter in `CONFIG.holidays`)

## Lokal starten

Kein Build nötig, einfach ausliefern:

```sh
python3 -m http.server 8000
```

Dann <http://localhost:8000> öffnen.

## Stand und Grenzen

- **Nur Prototyp:** Alle Daten liegen im `localStorage` des jeweiligen Geräts, andere sehen sie nicht. Gemeinsame Daten kommen mit einem Backend (geplant: Cloudflare Pages Functions + D1).
- **Passwort zum Entfernen** von Personen ist im Prototyp `slz` (siehe `CONFIG.adminPassword` in `js/app.js`).
- **Konfiguration** (Gruppe, Wochentag, Zeitraum, Ferien) steht oben in `js/app.js`.
- Zurücksetzen: `localStorage` der Seite im Browser löschen.

## Deploy (Cloudflare Pages)

Repository verbinden, kein Build-Befehl, Ausgabeverzeichnis `/`.
