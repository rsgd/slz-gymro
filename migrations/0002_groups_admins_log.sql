-- SLZ Schichtplan: Gruppen, Admins und Änderungsprotokoll
-- Nur ergänzend (abwärtskompatibel): bestehende Personen bleiben in ihrer Gruppe ('freitag').
-- Gruppen: montag, dienstag, mittwoch, donnerstag, freitag, springer

ALTER TABLE people ADD COLUMN admin INTEGER NOT NULL DEFAULT 0;

-- Wer hat wann was geändert. Nur für Admins sichtbar, Einträge älter als 12 Monate löscht die API.
CREATE TABLE IF NOT EXISTS log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL DEFAULT (datetime('now')),
  grp        TEXT NOT NULL,
  actor_id   TEXT,
  actor_name TEXT NOT NULL,
  text       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS log_at ON log (at);
