# SLZ Schichtplan

Ein einfacher Schichtplan für Gruppen im Schüler-Selbstlernzentrum (SLZ). Eltern oder Helfende tragen sich für feste Termine in Schichten ein, zum Beispiel jeden Freitag in eine Früh- und eine Spätschicht. Es gibt keine Accounts und keine persönlichen Passwörter: Die Gruppe teilt sich einen Zugangscode.

Die App läuft im Browser und lässt sich wie eine App auf dem Handy installieren. Jede Gruppe betreibt ihre eigene Kopie mit eigenem Code und eigener Datenbank.

## Was die App kann

- **Termine:** Zeigt die Termine der nächsten sechs Monate, gruppiert nach Monat. Jeder Termin ist eine Karte mit seinen Schichten und Uhrzeiten.
- **Eintragen:** Freie Schicht antippen und selbst übernehmen oder jemand anderen eintragen. Eine kleine Konfetti-Animation bestätigt das.
- **Ändern:** Besetzte Schicht antippen, um die Person zu wechseln oder die Schicht wieder freizugeben.
- **Kalender:** In der eigenen Schicht trägt „Zum Kalender hinzufügen“ den Termin in den Kalender ein (Apple, Google, Outlook). Der Eintrag ist eine Kopie: Wer die Schicht später abgibt, löscht ihn selbst.
- **Termine schließen:** Über `···` an einem Termin lässt er sich mit Grund schließen (z. B. schulfrei) und später wieder öffnen.
- **Filter:** Unten wählt man zwischen allen Schichten, den eigenen und den offenen. „Meine“ und „Offen“ zeigen eine kompakte Liste.
- **Personen:** Jede Person hat eine eigene Farbe, keine Farbe ist doppelt vergeben (16 Farben). Personen lassen sich anlegen und bearbeiten. Entfernen braucht ein zusätzliches Admin-Passwort.
- **„Wer bin ich?“:** Jedes Gerät merkt sich, wer es benutzt. Oben steht dann eine Begrüßung mit Namen, bei jedem Besuch eine andere (auch wenn die App länger als eine Stunde im Hintergrund war).
- **Feiertage und Ferien:** Werden automatisch ausgegraut, siehe unten.
- **App und Dark Mode:** Im Browser „Zum Home-Bildschirm hinzufügen“ installiert die App. Hell und dunkel folgen der Einstellung des Geräts.

## Termine, Feiertage und Ferien

Die App zeigt alle Termine ab heute bis sechs Monate im Voraus. Vergangene Termine verschwinden aus der Ansicht, bleiben aber in der Datenbank erhalten.

**Gesetzliche Feiertage** berechnet die App selbst, ohne etwas zu laden. Voreingestellt sind die Feiertage in Nordrhein-Westfalen.

**Schulferien** kommen automatisch aus dem öffentlichen Kalender der [OpenHolidays API](https://www.openholidaysapi.org) (kostenlos, ohne Anmeldung). So muss niemand die Ferien jedes Jahr nachtragen:

- Beim Öffnen der App holt der Server die Ferien für den angezeigten Zeitraum.
- Cloudflare speichert die Antwort einen Tag lang zwischen. Die OpenHolidays API wird also höchstens einmal am Tag gefragt, nicht bei jedem Aufruf.
- Ist der Kalender nicht erreichbar, funktioniert die App weiter, nur ohne ausgegraute Ferien.
- Zusätzliche freie Tage, die in keinem Kalender stehen (z. B. bewegliche Ferientage der Schule), kann man in der Konfiguration ergänzen.

Bei jedem Öffnen lädt die App den aktuellen Stand (Personen, Schichten, geschlossene Termine, Ferien) frisch vom Server. Schichten werden nie auf dem Gerät zwischengespeichert, damit alle immer denselben Stand sehen.

## Für die eigene Gruppe einrichten

Voraussetzung ist ein kostenloses Konto bei [Cloudflare](https://dash.cloudflare.com) (Pages und D1-Datenbank) und [Node.js](https://nodejs.org) ab Version 22.

### 1. Anpassen

| Was | Wo |
|---|---|
| Name der Gruppe, Wochentag, Schichten und Uhrzeiten, Monate im Voraus, extra freie Tage, Begrüßungen | `src/ts/slz/config.ts` |
| Bundesland für die Schulferien (`FERIEN_REGION`, z. B. `DE-BY`, `DE-HE`), Anzahl der Schichten, Name und Uhrzeiten für die Kalenderdatei (gleich wie oben) | `functions/api/[[path]].ts` |
| Gesetzliche Feiertage (falls nicht NRW) | `holidays()` in `src/ts/slz/calendar.ts` |
| Überschrift und Seitentitel | `index.html` |
| App-Name und Icon | `public/manifest.webmanifest`, `public/icons/` |
| Projekt- und Datenbankname | `wrangler.toml` und die `db:*`-Befehle in `package.json` |

### 2. Datenbank und Projekt anlegen

```sh
npm install
npx wrangler login
npx wrangler d1 create mein-schichtplan     # die ausgegebene database_id in wrangler.toml eintragen
npm run db:migrate                          # Tabellen anlegen
npm run deploy                              # bauen und veröffentlichen
```

### 3. Zugangscode und Admin-Passwort setzen

```sh
npx wrangler pages secret put ACCESS_CODE --project-name mein-schichtplan
npx wrangler pages secret put ADMIN_PASSWORD --project-name mein-schichtplan
```

Den Zugangscode bekommt die ganze Gruppe. Das Admin-Passwort braucht nur, wer Personen entfernen darf.

### Automatisch veröffentlichen

Optional lässt sich das Cloudflare-Projekt mit einem Git-Repository verbinden (*Workers & Pages › Projekt › Settings › Builds*). Dann baut Cloudflare bei jedem Push selbst: Build-Befehl `npm run build`, Ausgabeordner `dist`. Der Haupt-Branch geht live, andere Branches bekommen eine eigene Vorschau-Adresse. Datenbank-Änderungen (`migrations/`) muss man weiterhin per `npm run db:migrate` einspielen.

## Lokal ausprobieren

```sh
npm install
cp .dev.vars.example .dev.vars   # Zugangscode und Admin-Passwort für lokal
npm run db:migrate:local
npm run dev
```

Die App läuft dann auf <http://localhost:5173>. Den fertigen Build zeigt `npm run preview` auf <http://localhost:8788>.

## Technik

- **Frontend:** HTML, TypeScript und SCSS, gebaut mit Vite, ohne Framework.
- **Backend:** Eine Cloudflare Pages Function (`functions/api/[[path]].ts`) mit einer D1-Datenbank (SQLite).
- **Offline:** Ein Service Worker hält die App bereit, der zuletzt geladene Plan liegt auf dem Gerät (`localStorage`) und wird gelöscht, sobald der Zugangscode nicht mehr stimmt. Ohne Verbindung kann man den Plan lesen, aber nichts ändern.
- **Gleichzeitige Änderungen:** Die App schickt mit, wer die Schicht zuletzt hatte (`expectedId`). Ist das überholt, speichert die API nichts und antwortet mit `409`.

| Ordner | Inhalt |
|---|---|
| `index.html` | Markup, inklusive aller Vorlagen (`<template>`) |
| `src/ts/` | Programmlogik |
| `src/styles/` | Gestaltung; Farben und Abstände in `settings/_settings.tokens.scss` |
| `public/` | Icons, Manifest, Service Worker |
| `functions/` | API |
| `migrations/` | Datenbankschema |

### API

Alle Anfragen außer der Kalenderdatei brauchen den Header `X-Access-Code`.

| Methode | Pfad | Zweck |
|---|---|---|
| `GET` | `/api/ics/:datum/:slot` | Eine Schicht als Kalenderdatei (.ics), ohne Zugangscode, ohne Daten aus der Datenbank |
| `GET` | `/api/state` | Personen, kommende Schichten, geschlossene Termine und Schulferien |
| `PUT` | `/api/shifts/:datum/:slot` | Schicht besetzen (`{ personId, expectedId }`) oder freigeben (`{ personId: null, expectedId }`) |
| `PUT` / `DELETE` | `/api/closures/:datum` | Termin schließen (`{ reason }`) oder wieder öffnen |
| `POST` | `/api/people` | Person anlegen (`{ name, color }`) |
| `PATCH` | `/api/people/:id` | Name oder Farbe ändern |
| `DELETE` | `/api/people/:id` | Person entfernen, braucht zusätzlich `X-Admin-Password` |

Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).

## Lizenz

[MIT](LICENSE)
