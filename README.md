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
- Gesetzliche Feiertage in NRW werden berechnet und ausgegraut. Schulferien trägt man in `config.ferien` in `src/ts/slz/config.ts` ein.
- Dark Mode folgt der Systemeinstellung (`prefers-color-scheme`).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Markup inklusive aller `<template>`-Elemente für Liste und Sheets |
| `src/ts/` | TypeScript: `humans/` wiederverwendbare Helfer, `slz/` Projektmodule |
| `src/styles/` | SCSS nach ITCSS (settings, tools, generic, elements, components, utilities) |
| `public/` | Statische Dateien, die Vite unverändert nach `dist/` kopiert |
| `functions/api/[[path]].ts` | API als Cloudflare Pages Function |
| `migrations/` | Datenbankschema für Cloudflare D1 |
| `wrangler.toml` | Pages-Konfiguration mit D1-Binding `DB` |

Die Design-Tokens in `src/styles/settings/_settings.tokens.scss` entsprechen den Figma-Variablen der Collection „SLZ E“ mit den Modi Light und Dark.

### Konventionen

Übernommen aus studio-voile (`HTML-CSS-GUIDE.md`, `TYPESCRIPT-GUIDE.md`):

- **CSS:** ITCSS-Schichten, BEM (`.block__element--modifier`), Zustände als `is-*`, Werte aus Custom Properties, `rem` und logische Properties, Animationen nur bei `prefers-reduced-motion: no-preference`.
- **Markup:** Semantisches HTML, natives `<dialog>` für Sheets, Labels für alle Felder, Markup in `<template>` statt in JavaScript-Strings.
- **TypeScript:** Jedes Modul ist ein Singleton (`getInstance()`), Module sprechen über PubSub miteinander (`store.updated`, `sheet.requested`, `toast.show`), DOM-Hooks als `.js-*`, Logging nur im Dev-Modus über `cInfo()` und Co.
- **Format:** 4 Leerzeichen, Prettier (`npm run format`).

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

`npm run dev` startet Vite auf <http://localhost:5173> (mit Hot Reload) und die API mit Wrangler auf Port 8788. Vite leitet `/api` dorthin weiter. Den fertigen Build prüft `npm run preview` auf <http://localhost:8788>.

## Deploy

Gehostet auf Cloudflare Pages, Projekt `slz-gymro`, mit D1-Datenbank `slz-gymro`.

### Automatisch (GitHub Actions)

Jeder Push deployt über [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

| Branch | Ziel |
|---|---|
| `main` | <https://slz-gymro.pages.dev>, vorher werden die D1-Migrationen eingespielt |
| `develop` | <https://develop.slz-gymro.pages.dev> |
| Pull Requests | nur Build, kein Deploy |

Einmalig nötig ist das Repository-Secret `CLOUDFLARE_API_TOKEN`:

1. In Cloudflare unter *My Profile › API Tokens › Create Token › Custom token* einen Token anlegen mit
   - *Account › Cloudflare Pages › Edit*
   - *Account › D1 › Edit*
   - *Account Resources:* nur das private Konto
2. In GitHub unter *Settings › Secrets and variables › Actions* als `CLOUDFLARE_API_TOKEN` speichern.

### Manuell

```sh
npx wrangler login
npm run db:migrate        # Migrationen auf die echte Datenbank
npm run deploy            # Build + Branch main → slz-gymro.pages.dev
npm run deploy:develop    # Build + Branch develop → develop.slz-gymro.pages.dev
```

### Secrets

Einmalig pro Umgebung (Produktion und Vorschau):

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
