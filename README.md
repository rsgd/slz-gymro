# SLZ Schichtplan

Ein einfacher Schichtplan für das Schüler-Selbstlernzentrum (SLZ). Eltern oder Helfende tragen sich für feste Termine in Schichten ein: Jede Gruppe hat ihren Wochentag (Montag bis Freitag) mit einer Früh- und einer Spätschicht. Springer helfen an allen Tagen aus. Es gibt keine Accounts und keine persönlichen Passwörter: Alle teilen sich einen Zugangscode, die Admins zusätzlich ein Admin-Passwort.

Die App läuft im Browser und lässt sich wie eine App auf dem Handy installieren.

<p>
  <img src="docs/screenshots/plan.png" width="230" alt="Schichtplan einer Gruppe mit offenen und besetzten Schichten">
  <img src="docs/screenshots/eintragen.png" width="230" alt="Freie Schicht: selbst übernehmen oder jemand anderen eintragen">
  <img src="docs/screenshots/menue.png" width="230" alt="Menü eines Mitglieds: Profil bearbeiten, Datenschutz, Abmelden">
</p>

## Gruppen und Rollen

| | Sieht | Darf |
|---|---|---|
| **Nur ansehen** (Zugangscode, „Überspringen“) | Plan einer Gruppe oder aller Tage | nichts ändern; wer etwas eintragen will, wird nach dem Namen gefragt |
| **Mitglied einer Gruppe** | Termine des eigenen Wochentags | sich und andere der Gruppe eintragen, Schichten freigeben, Termine schließen, eigenes Profil ändern |
| **Springer** | Termine aller Gruppen, Datum mit Wochentag („Fr 05.02.“) | sich an jedem Tag selbst eintragen |
| **Admin** (Admin-Passwort) | wie die eigene Gruppe | zusätzlich Personen anlegen, bearbeiten, entfernen und das Änderungsprotokoll lesen |

Jede Person gehört zu genau einer Gruppe oder ist Springer. Die Gruppe legt ein Admin fest. In einer Schicht stehen nur Personen der Gruppe dieses Tages oder Springer.

## Was die App kann

### Für alle

- **Anmelden:** Zugangscode eingeben, dann „In welcher Gruppe bist du?“ (nur Gruppen mit Personen) und „Wer bist du?“. Das Gerät merkt sich die Auswahl. „Überspringen“ öffnet den Plan nur zum Ansehen. Es gibt keine Geräte-Kennung.
- **Termine:** Die nächsten sechs Monate, gruppiert nach Monat. Jeder Termin ist eine Karte mit seinen Schichten und Uhrzeiten.
- **Eintragen:** Freie Schicht antippen und selbst übernehmen oder jemand anderen aus der Gruppe eintragen. Konfetti bestätigt das.
- **Ändern:** Besetzte Schicht antippen, um die Person zu wechseln oder die Schicht wieder freizugeben.
- **Kalender:** In der eigenen Schicht trägt „Zum Kalender hinzufügen“ den Termin in den Kalender ein (Apple, Google, Outlook). Der Eintrag ist eine Kopie: Wer die Schicht später abgibt, löscht ihn selbst.
- **Termine schließen:** Über `···` an einem Termin lässt er sich mit Grund schließen (z. B. pädagogischer Tag) und später wieder öffnen. Das gilt nur für die Gruppe dieses Tages.
- **Filter:** Unten wählt man zwischen allen Schichten, den eigenen und den offenen. „Meine“ und „Offen“ zeigen eine kompakte Liste, „Meine“ nur mit gewählter Person.
- **Menü (`···` oben):** Profil bearbeiten (Name und Farbe), Datenschutz, Abmelden. Nach dem Abmelden fragt die App wieder nach Code und Person.
- **Farben:** Jede Person hat eine eigene Farbe, innerhalb einer Gruppe ist keine doppelt. Zur Auswahl stehen nur die freien Farben, nach Farbton sortiert (24 Farben, alle mit schwarzer Schrift lesbar).
- **Begrüßung:** Oben stehen Gruppe und eine Begrüßung mit Namen, bei jedem Besuch eine andere (auch wenn die App länger als eine Stunde im Hintergrund war).
- **Feiertage und Ferien:** Werden automatisch ausgegraut, siehe unten.
- **App und Dark Mode:** Im Browser „Zum Home-Bildschirm hinzufügen“ installiert die App. Hell und dunkel folgen der Einstellung des Geräts.

### Für Admins

Admins sind Mitglieder ihrer Gruppe mit einer zusätzlichen Aufgabe: Sie pflegen die Personenliste. Im Plan selbst dürfen sie dasselbe wie alle anderen ihrer Gruppe, also keine Schichten fremder Gruppen besetzen.

| | Mitglied | Admin |
|---|---|---|
| Anmelden | Zugangscode, dann Gruppe und Name | Admin-Passwort, dann Name aus der Liste der Admins |
| Schichten der eigenen Gruppe eintragen, freigeben, Termine schließen | ja | ja |
| Eigenes Profil (Name, Farbe) | ja | ja |
| Personen anlegen und entfernen | nein | ja |
| Name, Farbe, Gruppe und Rolle anderer ändern | nein | ja |
| Änderungsprotokoll lesen | nein | ja |

Für andere tauchen Admins nicht unter „Wer bist du?“ auf, stehen aber zum Eintragen in ihrer Gruppe bereit. Mit dem normalen Zugangscode kann sich niemand als Admin ausgeben: Wer als Admin geführt wird, kann nur mit dem Admin-Passwort handeln.

<p>
  <img src="docs/screenshots/menue-admin.png" width="230" alt="Menü eines Admins mit Person hinzufügen, Personen verwalten und Änderungsprotokoll">
  <img src="docs/screenshots/personen.png" width="230" alt="Personen verwalten: Liste einer Gruppe">
  <img src="docs/screenshots/protokoll.png" width="230" alt="Änderungsprotokoll nach Tagen">
</p>

Das Menü der Admins hat zusätzlich:

- **Person hinzufügen:** Name, Gruppe (Mo–Fr oder Springer), Rolle (Mitglied oder Admin) und Farbe. Gleiche Vornamen in einer Gruppe bekommen ein Kürzel („Anna K.“).
- **Personen verwalten:** Liste je Gruppe. Über `···` lassen sich Name, Gruppe, Rolle und Farbe ändern oder die Person entfernen. Ihre kommenden Schichten werden dann wieder frei.
- **Änderungsprotokoll:** Wer hat wann was geändert (eintragen, freigeben, schließen, Personen), nach Tagen und Gruppen. Einträge älter als ein Monat löscht die App automatisch.

**Erster Admin:** Gibt es noch keinen Admin, zeigt die Admin-Anmeldung alle Personen. Wer sich dort auswählt, wird Admin.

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
| Gruppen (Name, Titel, Wochentag), Schichten und Uhrzeiten, Monate im Voraus, extra freie Tage, Begrüßungen | `src/ts/slz/config.ts` |
| Gruppen (`GROUPS`), Bundesland für die Schulferien (`FERIEN_REGION`, z. B. `DE-BY`, `DE-HE`), Anzahl der Schichten, Name und Uhrzeiten für die Kalenderdatei (gleich wie oben) | `functions/api/[[path]].ts` |
| Gesetzliche Feiertage (falls nicht NRW) | `holidays()` in `src/ts/slz/calendar.ts` |
| Datenschutz-Text | `tpl-sheet-privacy` in `index.html` |
| App-Name und Icon | `public/manifest.webmanifest`, `public/icons/` |
| Projekt- und Datenbankname | `wrangler.toml` und die `db:*`-Befehle in `package.json` |

### 2. Datenbank und Projekt anlegen

```sh
npm install
npx wrangler login
npx wrangler d1 create mein-schichtplan     # die ausgegebene database_id in wrangler.toml eintragen
npm run db:migrate                          # Tabellen anlegen (alle Dateien in migrations/)
npm run deploy                              # bauen und veröffentlichen
```

### 3. Zugangscode und Admin-Passwort setzen

```sh
npx wrangler pages secret put ACCESS_CODE --project-name mein-schichtplan
npx wrangler pages secret put ADMIN_PASSWORD --project-name mein-schichtplan
```

Den Zugangscode bekommen alle. Das Admin-Passwort nur die Admins. Es muss sich vom Zugangscode unterscheiden, sonst gibt die App niemandem Admin-Rechte.

### Automatisch veröffentlichen

Optional lässt sich das Cloudflare-Projekt mit einem Git-Repository verbinden (*Workers & Pages › Projekt › Settings › Builds*). Dann baut Cloudflare bei jedem Push selbst: Build-Befehl `npm run build`, Ausgabeordner `dist`. Der Haupt-Branch geht live, andere Branches bekommen eine eigene Vorschau-Adresse. Datenbank-Änderungen (`migrations/`) muss man weiterhin per `npm run db:migrate` einspielen.

## Lokal ausprobieren

```sh
npm install
cp .dev.vars.example .dev.vars   # Zugangscode und Admin-Passwort für lokal
npm run db:migrate:local
npm run dev
```

Die App läuft dann auf <http://localhost:5173>, mit den Codes aus `.dev.vars` (Vorlage: `1234` und `admin`). Den fertigen Build zeigt `npm run preview` auf <http://localhost:8788>.

## Technik

- **Frontend:** HTML, TypeScript und SCSS, gebaut mit Vite, ohne Framework.
- **Backend:** Eine Cloudflare Pages Function (`functions/api/[[path]].ts`) mit einer D1-Datenbank (SQLite).
- **Offline:** Ein Service Worker hält die App bereit, der zuletzt geladene Plan liegt auf dem Gerät (`localStorage`) und wird gelöscht, sobald der Zugangscode nicht mehr stimmt. Ohne Verbindung kann man den Plan lesen, aber nichts ändern.
- **Rechte:** Die API prüft alles selbst: Zugangscode oder Admin-Passwort (`X-Access-Code`), die gewählte Person (`X-Person-Id`), ob sie zur Gruppe des Tages gehört und ob sie nur ihr eigenes Profil ändert. Ohne Person ist nur Lesen erlaubt.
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

Alle Anfragen außer der Kalenderdatei brauchen den Header `X-Access-Code` (Zugangscode oder Admin-Passwort). Ändernde Anfragen brauchen außerdem `X-Person-Id` mit der gewählten Person, Admins dürfen ohne.

| Methode | Pfad | Zweck | Wer |
|---|---|---|---|
| `GET` | `/api/ics/:datum/:slot` | Eine Schicht als Kalenderdatei (.ics), ohne Daten aus der Datenbank | alle, ohne Code |
| `GET` | `/api/state` | Personen aller Gruppen, kommende Schichten, geschlossene Termine, Schulferien, `admin` | alle |
| `PUT` | `/api/shifts/:datum/:slot` | Schicht besetzen (`{ personId, expectedId }`) oder freigeben (`{ personId: null, expectedId }`) | mit Person |
| `PUT` / `DELETE` | `/api/closures/:datum` | Termin schließen (`{ reason }`) oder wieder öffnen | mit Person |
| `PATCH` | `/api/people/:id` | Name oder Farbe ändern; Admins auch `grp` und `admin` | eigene Person, Admins |
| `POST` | `/api/people` | Person anlegen (`{ name, color, grp, admin }`) | Admins |
| `DELETE` | `/api/people/:id` | Person entfernen, kommende Schichten werden frei | Admins |
| `GET` | `/api/log?grp=` | Änderungsprotokoll, optional nur eine Gruppe | Admins |

Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).

## Lizenz

[MIT](LICENSE) © Raffael Stüken. Die App darf frei genutzt, angepasst und weitergegeben werden. Der Urheberhinweis und der Lizenztext müssen in Kopien erhalten bleiben.
