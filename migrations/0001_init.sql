-- SLZ Schichtplan: Grundschema

CREATE TABLE IF NOT EXISTS people (
  id         TEXT PRIMARY KEY,
  grp        TEXT NOT NULL DEFAULT 'freitag',
  name       TEXT NOT NULL,
  color      INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Eine Zeile pro Schicht, die je angefasst wurde.
-- person_id NULL + freed = 1 bedeutet „wieder frei“.
CREATE TABLE IF NOT EXISTS shifts (
  grp        TEXT NOT NULL DEFAULT 'freitag',
  date       TEXT NOT NULL,
  slot       INTEGER NOT NULL,
  person_id  TEXT REFERENCES people(id) ON DELETE SET NULL,
  freed      INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (grp, date, slot)
);

CREATE TABLE IF NOT EXISTS closures (
  grp        TEXT NOT NULL DEFAULT 'freitag',
  date       TEXT NOT NULL,
  reason     TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (grp, date)
);
