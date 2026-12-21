-- Beispieldaten für die Testumgebung (slz-gymro-staging). Niemals auf die Live-Datenbank anwenden.
-- Erneut ausführen setzt die Testdaten zurück. Braucht Migration 0002 (Spalte admin, Tabelle log).

DELETE FROM log;
DELETE FROM shifts;
DELETE FROM closures;
DELETE FROM people;

INSERT INTO people (id, grp, name, color, admin) VALUES
  -- Montag
  ('test-mo-bilal',  'montag',   'Bilal',   9, 0),
  ('test-mo-clara',  'montag',   'Clara',  20, 0),
  ('test-mo-jonas',  'montag',   'Jonas',  11, 0),
  ('test-mo-yasmin', 'montag',   'Yasmin',  4, 0),
  -- Mittwoch
  ('test-mi-elif',   'mittwoch', 'Elif',   13, 0),
  ('test-mi-lena',   'mittwoch', 'Lena',   12, 0),
  ('test-mi-ole',    'mittwoch', 'Ole',    16, 0),
  -- Freitag (zwei Annas: Namen mit Kürzel)
  ('test-anna-k',    'freitag',  'Anna K.', 1, 0),
  ('test-anna-s',    'freitag',  'Anna S.',17, 0),
  ('test-ben',       'freitag',  'Ben',     2, 0),
  ('test-carla',     'freitag',  'Carla',   3, 0),
  ('test-david',     'freitag',  'David',   4, 0),
  ('test-eva',       'freitag',  'Eva',     5, 0),
  ('test-paul',      'freitag',  'Paul',   16, 1),
  -- Springer
  ('test-jakob',     'springer', 'Jakob',  19, 0),
  ('test-marie',     'springer', 'Marie',  24, 0),
  -- Admin ohne eigene Schichten am Freitag
  ('test-rita',      'mittwoch', 'Rita',   21, 1);

INSERT INTO shifts (grp, date, slot, person_id) VALUES
  ('montag',   '2027-01-11', 0, 'test-mo-bilal'),
  ('montag',   '2027-01-18', 1, 'test-mo-clara'),
  ('mittwoch', '2027-01-13', 0, 'test-mi-elif'),
  ('mittwoch', '2027-01-13', 1, 'test-jakob'),
  ('freitag',  '2027-01-08', 0, 'test-anna-k'),
  ('freitag',  '2027-01-08', 1, 'test-ben'),
  ('freitag',  '2027-01-15', 0, 'test-carla'),
  ('freitag',  '2027-01-22', 1, 'test-david'),
  ('freitag',  '2027-01-29', 0, 'test-eva'),
  ('freitag',  '2027-01-29', 1, 'test-marie'),
  ('freitag',  '2027-02-05', 0, 'test-paul');

INSERT INTO closures (grp, date, reason) VALUES
  ('freitag', '2027-02-12', 'Pädagogischer Tag');
