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

## Hinweise

- Vorschau (`develop`) und Produktion teilen sich die D1-Datenbank.
- Deploys laufen automatisch per GitHub Action bei Push auf `main` (Produktion, inkl. D1-Migrationen) und `develop` (Vorschau). Manuell geht es weiter mit `npm run deploy`.
