-- Beispieldaten für die Testumgebung (slz-gymro-staging). Niemals auf die Live-Datenbank anwenden.
-- Erneut ausführen setzt die Testdaten zurück.

DELETE FROM shifts;
DELETE FROM closures;
DELETE FROM people;

INSERT INTO people (id, grp, name, color) VALUES
  ('test-anna',  'freitag', 'Anna',  1),
  ('test-ben',   'freitag', 'Ben',   2),
  ('test-carla', 'freitag', 'Carla', 3),
  ('test-david', 'freitag', 'David', 4),
  ('test-eva',   'freitag', 'Eva',   5),
  ('test-fynn',  'freitag', 'Fynn',  6);

INSERT INTO shifts (grp, date, slot, person_id) VALUES
  ('freitag', '2027-01-08', 0, 'test-anna'),
  ('freitag', '2027-01-08', 1, 'test-ben'),
  ('freitag', '2027-01-15', 0, 'test-carla'),
  ('freitag', '2027-01-22', 1, 'test-david'),
  ('freitag', '2027-01-29', 0, 'test-eva'),
  ('freitag', '2027-01-29', 1, 'test-fynn'),
  ('freitag', '2027-02-05', 0, 'test-anna');

INSERT INTO closures (grp, date, reason) VALUES
  ('freitag', '2027-02-12', 'Pädagogischer Tag');
