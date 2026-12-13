/*
 * API für den SLZ Schichtplan (Cloudflare Pages Functions + D1).
 *
 * Bindings / Variablen:
 *   DB              D1-Datenbank
 *   ACCESS_CODE     Zugangscode für alle (Secret)
 *   ADMIN_PASSWORD  Passwort zum Entfernen von Personen (Secret)
 *
 * Jede Anfrage braucht den Header „X-Access-Code“.
 */

const GROUP = 'freitag';
const SLOTS = 2;
const COLORS = 8;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status, error) => json({ error }, status);

// Vergleich in konstanter Zeit, damit der Code nicht über Antwortzeiten erraten werden kann
async function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

async function body(request) {
  try { return await request.json(); } catch { return {}; }
}

const cleanName = (n) => (typeof n === 'string' ? n.trim().slice(0, 40) : '');
const cleanColor = (c) => (Number.isInteger(c) && c >= 1 && c <= COLORS ? c : null);

async function state(db) {
  const [people, shifts, closures] = await db.batch([
    db.prepare('SELECT id, name, color FROM people WHERE grp = ? ORDER BY created_at, name').bind(GROUP),
    db.prepare('SELECT date, slot, person_id AS personId, freed FROM shifts WHERE grp = ?').bind(GROUP),
    db.prepare('SELECT date, reason FROM closures WHERE grp = ?').bind(GROUP),
  ]);
  return { people: people.results, shifts: shifts.results, closures: closures.results };
}

export async function onRequest({ request, env, params }) {
  if (!env.DB) return fail(500, 'Datenbank ist nicht verbunden.');
  if (!env.ACCESS_CODE) return fail(500, 'Zugangscode ist nicht eingerichtet.');
  if (!(await same(request.headers.get('x-access-code') || '', env.ACCESS_CODE))) return fail(401, 'Falscher Zugangscode.');

  const db = env.DB;
  const path = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const [res, a, b] = path;
  const m = request.method;

  try {
    // GET /api/state
    if (res === 'state' && m === 'GET') return json(await state(db));

    // PUT /api/shifts/:date/:slot  { personId: string | null }
    if (res === 'shifts' && m === 'PUT') {
      const slot = Number(b);
      if (!DATE.test(a || '') || !Number.isInteger(slot) || slot < 0 || slot >= SLOTS) return fail(400, 'Ungültige Schicht.');
      const { personId = null } = await body(request);
      if (personId !== null) {
        const p = await db.prepare('SELECT id FROM people WHERE id = ? AND grp = ?').bind(personId, GROUP).first();
        if (!p) return fail(404, 'Person nicht gefunden.');
      }
      await db
        .prepare(
          `INSERT INTO shifts (grp, date, slot, person_id, freed) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT (grp, date, slot) DO UPDATE SET person_id = ?4, freed = ?5, updated_at = datetime('now')`,
        )
        .bind(GROUP, a, slot, personId, personId === null ? 1 : 0)
        .run();
      return json(await state(db));
    }

    // PUT /api/closures/:date { reason }   DELETE /api/closures/:date
    if (res === 'closures' && DATE.test(a || '')) {
      if (m === 'PUT') {
        const { reason } = await body(request);
        const r = (typeof reason === 'string' && reason.trim().slice(0, 80)) || 'ohne Angabe';
        await db.batch([
          db
            .prepare(
              `INSERT INTO closures (grp, date, reason) VALUES (?1, ?2, ?3)
               ON CONFLICT (grp, date) DO UPDATE SET reason = ?3, updated_at = datetime('now')`,
            )
            .bind(GROUP, a, r),
          db.prepare('DELETE FROM shifts WHERE grp = ? AND date = ?').bind(GROUP, a),
        ]);
        return json(await state(db));
      }
      if (m === 'DELETE') {
        await db.prepare('DELETE FROM closures WHERE grp = ? AND date = ?').bind(GROUP, a).run();
        return json(await state(db));
      }
    }

    // POST /api/people { name, color }
    if (res === 'people' && !a && m === 'POST') {
      const { name, color } = await body(request);
      const n = cleanName(name);
      if (!n) return fail(400, 'Name fehlt.');
      await db.prepare('INSERT INTO people (id, grp, name, color) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), GROUP, n, cleanColor(color) || 1).run();
      return json(await state(db), 201);
    }

    // PATCH /api/people/:id { name?, color? }   DELETE /api/people/:id (X-Admin-Password)
    if (res === 'people' && a) {
      if (m === 'PATCH') {
        const { name, color } = await body(request);
        const n = cleanName(name);
        const c = cleanColor(color);
        const r = await db
          .prepare('UPDATE people SET name = COALESCE(?1, name), color = COALESCE(?2, color) WHERE id = ?3 AND grp = ?4')
          .bind(n || null, c, a, GROUP)
          .run();
        if (!r.meta.changes) return fail(404, 'Person nicht gefunden.');
        return json(await state(db));
      }
      if (m === 'DELETE') {
        if (!env.ADMIN_PASSWORD || !(await same(request.headers.get('x-admin-password') || '', env.ADMIN_PASSWORD))) {
          return fail(403, 'Passwort stimmt nicht.');
        }
        await db.batch([
          db.prepare('UPDATE shifts SET person_id = NULL, freed = 1 WHERE grp = ? AND person_id = ?').bind(GROUP, a),
          db.prepare('DELETE FROM people WHERE id = ? AND grp = ?').bind(a, GROUP),
        ]);
        return json(await state(db));
      }
    }

    return fail(404, 'Unbekannte Anfrage.');
  } catch (e) {
    return fail(500, 'Serverfehler.');
  }
}
