# Changelog

## Unveröffentlicht

- Testumgebung: Vorschauen (`develop`, Feature-Branches) nutzen eine eigene Datenbank `slz-gymro-staging` mit Beispieldaten und zeigen oben das Band „Testumgebung“
- `npm run db:migrate:staging` und `npm run db:seed:staging`
- Alle Gruppen (Mo–Fr) und Springer in einer App: nach dem Zugangscode „In welcher Gruppe bist du?“ (nur Gruppen mit Personen), dann „Wer bist du?“. „Überspringen“ heißt nur ansehen; wer etwas ändern will, wird nach dem Namen gefragt
- Springer sehen alle Tage mit Gruppen, Datum mit Wochentag („Fr 05.02.“), in schmalen Zeilen ohne Uhrzeit
- Eintragen nur für Personen der Gruppe des Tages und Springer
- Admins: Admin-Passwort statt Code, dann Admin auswählen. Person hinzufügen (Name, Gruppe, Rolle, Farbe), Personen verwalten, Änderungsprotokoll (12 Monate)
- Alle anderen ändern nur das eigene Profil (Name, Farbe)
- Menü (···): Profil bearbeiten, Datenschutz, Abmelden; „Abbrechen“ immer ganz unten
- Farben: 8 neue ruhige Farben (24 insgesamt), es erscheinen nur die in der Gruppe freien Farben, nach Farbton sortiert
- Gleiche Vornamen in einer Gruppe mit Kürzel („Anna K.“)
- Migration `0002_groups_admins_log.sql`: Spalte `people.admin`, Tabelle `log`

## 0.9.2 – 2026-12-17

- „Meine Schichten“: Jede eigene Schicht trägt rechts einen Kreis in der eigenen Farbe
- Filter unten: Beim Wechsel blendet die neue Liste sanft ein und zieht sich leicht nach oben (aus bei „Bewegung reduzieren“)
- „Wer bist du?“ direkt nach dem Zugangscode: „Überspringen“ statt „Abbrechen“, ohne „Personen verwalten“ (außer es gibt noch keine Personen)
- Begrüßung wechselt auch, wenn die App länger als eine Stunde im Hintergrund war, und nie zweimal hintereinander dieselbe
- Weniger Begrüßungen: Hi, Grüezi, Bonjour, Merhaba, Salam, Shalom, Jambo, Aloha und Namaste entfallen

## 0.9.1 – 2026-12-15

- Filter unten: „Meine Schichten“ erscheint in der eigenen Farbe, wie das Namens-Tag
- Freie Schicht: zuerst nur „Schicht übernehmen“ und „Jemand anderen eintragen“, die Namen erscheinen erst nach dem Antippen
- Termin schließen: Beispiel im Eingabefeld heißt „schulfrei“

## 0.9.0 – 2026-12-15

- Der Plan lässt sich offline lesen: Der zuletzt geladene Stand liegt auf dem Gerät und erscheint sofort beim Öffnen, danach wird er aktualisiert
- Ohne Verbindung steht unter dem Kopf „Offline · Stand 14:32“; ist sie wieder da, lädt der Plan von selbst neu
- Stimmt der Zugangscode nicht mehr, wird der gespeicherte Plan vom Gerät gelöscht
- Schichten werden nicht mehr gegenseitig überschrieben: War jemand schneller, erscheint z. B. „Die Schicht hat inzwischen Eva übernommen.“ und der Plan lädt neu
- Schrift Inter liegt in der App statt bei Google Fonts
- Toast so breit wie die Spalte und in denselben Farben wie der Filter unten, in Light und Dark Mode
- Erinnerung, den Termin auch im Kalender zu löschen, entfällt
- Ohne Verbindung erscheint eine deutsche Meldung statt der technischen des Browsers
- Fehler beim Hinzufügen, Bearbeiten und Entfernen von Personen stehen direkt in der Karte, nicht als Toast dahinter

## 0.8.0 – 2026-12-13

- „Zum Kalender hinzufügen“ in der Karte der eigenen Schicht: auf iPhone/Mac öffnet sich der Kalender-Dialog, auf Android Google Kalender mit vorausgefülltem Termin, sonst wird eine .ics-Datei geladen
- Neuer API-Pfad `GET /api/ics/:datum/:slot` (ohne Zugangscode, enthält keine Daten aus der Datenbank)
- Wer die eigene Schicht freigibt oder abgibt, wird erinnert, den Termin auch im Kalender zu löschen
- iOS: Karten bleiben bei offener Tastatur unten angedockt (folgen dem sichtbaren Bereich)
- Uhrzeiten brechen nicht mehr um (z. B. im Karten-Titel)
- Freigegebene Schicht: das Namens-Tag löst sich auf, „Eintragen“ blendet an derselben Stelle ein (aus bei „Bewegung reduzieren“)
- Tage ohne Öffnung (Feiertage, Ferien, geschlossen) sind einzeilig wie die kompakte Liste und stehen im neuen dritten Grauwert (`text-tertiary`)
- Personen stehen überall alphabetisch (Auswahl, Personenliste)
- Sticky Monat wieder deckender (82 %, wie der Filter unten), Blur bleibt

## 0.7.0 – 2026-12-13

- Hinweis „wieder frei“ entfällt
- Monatskopf zeigt „X Schichten offen“
- „Früh“/„Spät“ im selben hellen Ton wie die Uhrzeit
- Filter unten: der aktive Eintrag heißt „Alle Schichten“, „Meine Schichten“ oder „Offene Schichten“
- Sticky Monat und Filter unten: transparenter, etwas dunkler, weniger Blur – der Inhalt dahinter bleibt erkennbar; der Filter bleibt weiß mit grauem aktiven Eintrag, nur durchscheinend
- Schicht-Karten: Titel wie die kompakte Zeile (Datum, Schicht, Uhrzeit); Button „Schicht selbst übernehmen“ in der eigenen Farbe
- Eingabefelder in den Karten werden nicht mehr automatisch fokussiert (keine Tastatur beim Öffnen)
- Tabellenziffern, damit Uhrzeiten und Daten sauber untereinander stehen
- Kompakte Liste: hat ein Datum zwei Schichten, steht es nur einmal da, die Trennlinie beginnt erst beim Schichtnamen
- „Früh“ und „Spät“ haben eine Mindestbreite (36px), damit die Uhrzeiten bündig untereinander stehen
- Neues Schicht-Icon (Figma: icon/Tageszeit): Kreis mit gefüllter linker (Früh) bzw. rechter (Spät) Hälfte, überall vor „Früh“/„Spät“ – auch in der kompakten Liste und im Karten-Titel
- Begrüßung oben wechselt zufällig pro Besuch (Moin, Servus, Hola, Bonjour, Salam …)
- Kleine Konfetti-Animation, wenn eine Schicht übernommen wird (aus bei „Bewegung reduzieren“)
- Schulferien kommen automatisch aus der OpenHolidays API (Region in `FERIEN_REGION`), Cloudflare speichert sie einen Tag zwischen; ausgegraute Ferien zeigen ihren Namen
- Termine sechs Monate im Voraus statt 20 Wochen; die API liefert nur kommende Termine, ältere bleiben in der Datenbank
- README für andere SLZ-Gruppen umgeschrieben (Einrichtung der eigenen Kopie)

## 0.6.1 – 2026-12-13

- Schicht-Icon überarbeitet (kleiner, grau, 4px Abstand zum Namen)
- Kompakte Tags auch in den Karten-Titeln und bei „Ich übernehme“; Auswahl-Chips und Personenliste behalten die volle Größe

## 0.6.0 – 2026-12-13

- Installierbar als App (PWA): Manifest, App-Icon „SLZ“ auf Türkis, Service Worker für den Start ohne Netz (die API wird nie zwischengespeichert)
- Eigenes Schicht-Icon (Viertelkreis) statt Pfeil
- Tage stehen 4px auseinander, wie Monat und erster Tag
- „Personen verwalten“ ist ein normaler Button
- Zweites Farbset (Luzern): 16 Farben, jede Farbe gehört nur einer Person (Server prüft das)

## 0.5.0 – 2026-12-13

- Kompakte Liste für die Filter „Meine“ und „Offen“: eine Karte pro Monat, eine Zeile pro Schicht mit Datum, Schicht und Uhrzeit
- Überschrift heißt jetzt „SLZ Freitagsgruppe“
- Monate sind nicht mehr einklappbar und nutzen dieselbe Überschrift-Formatierung wie der Kopf
- Mehr Abstand zwischen Kopf und erstem Monat, Filterleiste näher am unteren Rand

## 0.4.0 – 2026-12-13

- Jeder Tag ist eine Karte: Datum und Schichten, getrennt durch feine Linien
- Schichten zeigen Pfeil und Uhrzeit (Früh 09:30–11:30, Spät 11:30–13:30)
- Tags in der Übersicht kleiner und bündig mit der Linie; Auswahl-Chips behalten ihre Größe

## 0.3.1 – 2026-12-13

- Deployment über die Git-Integration von Cloudflare Pages statt GitHub Actions

## 0.3.0 – 2026-12-13

- Automatisches Deployment per GitHub Actions: `main` → Produktion, `develop` → Vorschau
- Pull Requests werden gebaut und geprüft

## 0.2.1 – 2026-12-13

- Beim Öffnen eines Sheets bekommt nicht mehr der erste Tag den Fokusrahmen

## 0.2.0 – 2026-12-13

- Dark Mode nach Figma-Hauptentwurf E, folgt der Systemeinstellung
- Umbau auf Vite, TypeScript und SCSS nach den Konventionen von studio-voile
- Sheets als native `<dialog>`-Elemente, Markup in `<template>`-Elementen
- API als getypte Pages Function in TypeScript

## 0.1.0 – 2026-12-13

- Erste Version: Schichtplan für Freitage mit Früh- und Spätschicht
- Eintragen, Freigeben, Termin schließen, Filter Alle/Meine/Offen
- Personen verwalten (Name, Farbe, Entfernen mit Passwort)
- Zugangscode statt Login
- Backend mit Cloudflare Pages Functions und D1
- Feiertage NRW werden berechnet
