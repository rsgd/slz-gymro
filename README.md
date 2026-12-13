# SLZ Schichtplan

Schichtplan für das Schüler-Selbstlernzentrum (SLZ) der Freitagsgruppe. Eltern tragen sich pro Freitag in die Früh- oder Spätschicht ein. Es gibt keine Accounts, nur einen gemeinsamen Zugangscode.

**Live:** <https://slz-gymro.pages.dev>  
**Design:** Figma „SLZ ROKI“, Seite „Hauptentwurf E“

## Funktionen

- Freitage der nächsten 20 Wochen, gruppiert nach Monat. Die Monate bleiben beim Scrollen oben stehen und lassen sich einklappen.
- Freie Schicht antippen: selbst übernehmen oder jemand anderen eintragen.
- Besetzte Schicht antippen: Person ändern oder die Schicht freigeben, danach steht dort „wieder frei“.
- `···` am Tag: Termin mit Grund schließen (z. B. Schulfest) oder wieder öffnen.
- Filter unten: Alle, Meine, Offen.
- „Hallo …“ im Kopf: eigenen Namen wählen (wird pro Gerät gemerkt) und Personen verwalten, also hinzufügen, Name und Farbe ändern oder mit Passwort entfernen.
- Gesetzliche Feiertage in NRW werden berechnet und ausgegraut. Schulferien trägt man in `CONFIG.ferien` in `public/js/app.js` ein.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `public/` | Statisches Frontend (HTML, CSS, Vanilla JS, ohne Build) |
| `functions/api/[[path]].js` | API als Cloudflare Pages Function |
| `migrations/` | Datenbankschema für Cloudflare D1 |
| `wrangler.toml` | Pages-Konfiguration mit D1-Binding `DB` |

Die CSS-Variablen in `public/css/app.css` entsprechen den Figma-Variablen der Collection „SLZ E“.

### API

Alle Anfragen brauchen den Header `X-Access-Code`.

| Methode | Pfad | Zweck |
|---|---|---|
| `GET` | `/api/state` | Personen, Schichten und geschlossene Termine |
| `PUT` | `/api/shifts/:datum/:slot` | Schicht besetzen (`{ personId }`) oder freigeben (`{ personId: null }`) |
| `PUT` / `DELETE` | `/api/closures/:datum` | Termin schließen (`{ reason }`) oder wieder öffnen |
| `POST` | `/api/people` | Person anlegen (`{ name, color }`) |
| `PATCH` | `/api/people/:id` | Name oder Farbe ändern |
| `DELETE` | `/api/people/:id` | Person entfernen, braucht zusätzlich `X-Admin-Password` |

## Lokal entwickeln

```sh
npm install
cp .dev.vars.example .dev.vars   # Zugangscode und Admin-Passwort für lokal
npm run db:migrate:local
npm run dev
```

Dann <http://localhost:8788> öffnen.

## Deploy

Gehostet auf Cloudflare Pages, Projekt `slz-gymro`, mit D1-Datenbank `slz-gymro`.

```sh
npx wrangler login
npm run db:migrate        # Migrationen auf die echte Datenbank
npm run deploy            # Branch main → slz-gymro.pages.dev
npm run deploy:develop    # Branch develop → develop.slz-gymro.pages.dev
```

Secrets setzt man einmalig pro Umgebung:

```sh
npx wrangler pages secret put ACCESS_CODE --project-name slz-gymro
npx wrangler pages secret put ADMIN_PASSWORD --project-name slz-gymro
```

## Branches und Versionen

- `main`: Produktion
- `develop`: Entwicklung, wird nach `main` gemergt

Die Version steht in `package.json` und folgt [SemVer](https://semver.org/lang/de/). Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).

## Lizenz

[MIT](LICENSE)
