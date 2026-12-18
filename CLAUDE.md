# CLAUDE.md

Schichtplan für das Schüler-Selbstlernzentrum. Vite + TypeScript + SCSS im Frontend, Cloudflare Pages Functions + D1 im Backend. Details stehen in der README.

## Befehle

```bash
npm run dev        # Vite (5173) + API über Wrangler (8788)
npm run build      # tsc (Frontend + Functions) und vite build nach dist/
npm run preview    # Build lokal mit Wrangler auf 8788
npm run deploy     # Build und Deploy auf main (slz-gymro.pages.dev)
```

## Konventionen

Gleiche Konventionen wie studio-voile (`HTML-CSS-GUIDE.md`, `TYPESCRIPT-GUIDE.md` dort):

- SCSS nach ITCSS unter `src/styles/`, BEM, Zustände `is-*`, keine Styles auf `.js-*`
- Werte nur über Tokens aus `settings/_settings.tokens.scss` (= Figma-Variablen „SLZ E“, Light und Dark)
- `rem`, logische Properties, Animationen im `animate()`-Mixin
- Markup in `index.html` als `<template>`, nicht in JS-Strings; Slots über `[data-slot]`
- TS-Module als Singletons mit `static #instance` und `getInstance()`, Kommunikation über PubSub (`component.action`)
- 4 Leerzeichen, Prettier

## Live-Betrieb: Produktivdaten schützen

Die App ist seit 0.7.0 im echten Einsatz. In der D1-Datenbank stehen echte Personen und Schichten. Deshalb:

- **Vorschau (`develop`) und Produktion teilen sich derzeit dieselbe D1-Datenbank.** Alles, was auf der Vorschau eingetragen, freigegeben oder gelöscht wird, ist live. Auf der Vorschau nur lesend testen, bis es eine eigene Staging-Datenbank gibt.
- Schreibende Tests (Eintragen, Freigeben, Personen anlegen/löschen, Schließen) nur lokal (`npm run dev`, lokale D1) oder gegen eine Staging-Datenbank.
- Kein `wrangler d1 execute --remote` und kein `npm run db:migrate` gegen die Produktionsdatenbank ohne ausdrückliches OK im Chat. Vorher ein Backup ziehen (`wrangler d1 export slz-gymro --remote --output backup-<datum>.sql`) und die Migration zuerst lokal bzw. auf Staging ausführen.
- Migrationen nur abwärtskompatibel (Spalten/Tabellen ergänzen, nichts umbenennen oder löschen), weil Code und Datenbank getrennt ausgerollt werden. Aufräumen erst in einem späteren Release.
- Merge nach `main` (= Produktion) nur, wenn der User es im Chat ausdrücklich verlangt. Feature-Arbeit auf `develop` oder Feature-Branches.
- Notfall: D1 Time Travel stellt die Datenbank auf einen Zeitpunkt der letzten 30 Tage zurück (`wrangler d1 time-travel restore`).

## Hinweise

- Cloudflare Pages baut automatisch per Git-Integration: Push auf `main` → Produktion, jeder andere Branch → Vorschau-URL. D1-Migrationen von Hand mit `npm run db:migrate`.
