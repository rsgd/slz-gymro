/**
 * API for the SLZ Schichtplan (Cloudflare Pages Functions + D1)
 *
 * Bindings / variables:
 * - DB              D1 database
 * - ACCESS_CODE     Access code for everyone (secret)
 * - ADMIN_PASSWORD  Password for removing people (secret)
 * - STAGE           Set on the preview ("test"): the app shows a test banner
 *
 * Every request needs the header `X-Access-Code`, except the calendar file
 * (GET /api/ics/:date/:slot), which contains no data from the database.
 */

interface Env {
    DB?: D1Database;
    ACCESS_CODE?: string;
    ADMIN_PASSWORD?: string;
    STAGE?: string;
}

type Body = Record<string, unknown>;

const GROUP = 'freitag';
const SLOTS = 2;
const FERIEN_REGION = 'DE-NW'; // OpenHolidays subdivision code, e.g. DE-BY, DE-HE
const MONTHS_AHEAD = 6; // keep in sync with config.monthsAhead in the frontend

// Calendar entries, keep in sync with config.group / shifts / shiftTimes in the frontend
const GROUP_NAME = 'SLZ Freitagsgruppe';
const SHIFT_NAMES = ['Früh', 'Spät'];
const SHIFT_TIMES = ['09:30–11:30', '11:30–13:30'];
const COLORS = 16;

// Set per request from env.STAGE (the same for the whole deployment)
let stage: string | null = null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const json = (data: unknown, status = 200): Response =>
    new Response(JSON.stringify(data), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
        },
    });

const fail = (status: number, error: string): Response => json({ error }, status);

/**
 * Constant-time comparison, so codes can't be guessed via response times
 */
async function same(a: string, b: string): Promise<boolean> {
    const encoder = new TextEncoder();
    const [x, y] = await Promise.all(
        [a, b].map((s) => crypto.subtle.digest('SHA-256', encoder.encode(s))),
    );
    const u = new Uint8Array(x);
    const v = new Uint8Array(y);
    let diff = 0;
    for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
    return diff === 0;
}

async function readBody(request: Request): Promise<Body> {
    try {
        const body = await request.json();
        return body && typeof body === 'object' ? (body as Body) : {};
    } catch {
        return {};
    }
}

const cleanName = (name: unknown): string =>
    typeof name === 'string' ? name.trim().slice(0, 40) : '';

const cleanColor = (color: unknown): number | null =>
    typeof color === 'number' && Number.isInteger(color) && color >= 1 && color <= COLORS
        ? color
        : null;

interface Ferien {
    from: string;
    to: string;
    name: string;
}

interface OpenHoliday {
    startDate: string;
    endDate: string;
    name?: { language: string; text: string }[];
}

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

/**
 * School holidays from the public OpenHolidays API (openholidaysapi.org)
 *
 * The range runs from the start of the current month to MONTHS_AHEAD + 1 months later,
 * so the URL stays the same for a whole month and Cloudflare can cache it for a day.
 * If the API is down, the app works on without school holidays.
 */
async function ferien(): Promise<Ferien[]> {
    const from = new Date();
    from.setUTCDate(1);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + MONTHS_AHEAD + 1);

    const url = new URL('https://openholidaysapi.org/SchoolHolidays');
    url.search = new URLSearchParams({
        countryIsoCode: FERIEN_REGION.slice(0, 2),
        subdivisionCode: FERIEN_REGION,
        languageIsoCode: 'DE',
        validFrom: isoDay(from),
        validTo: isoDay(to),
    }).toString();

    try {
        const response = await fetch(url, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(3000),
            cf: { cacheTtl: 86400, cacheEverything: true },
        } as RequestInit);
        if (!response.ok) return [];

        const list = (await response.json()) as OpenHoliday[];
        return list.map((item) => ({
            from: item.startDate,
            to: item.endDate,
            name: item.name?.find((n) => n.language === 'DE')?.text ?? 'Ferien',
        }));
    } catch {
        return [];
    }
}

/**
 * Everything the app shows: only upcoming dates, older entries stay in the database
 */
async function state(db: D1Database): Promise<Response> {
    const [[people, shifts, closures], holidays] = await Promise.all([
        db.batch([
            db
                .prepare(
                    'SELECT id, name, color FROM people WHERE grp = ? ORDER BY name COLLATE NOCASE',
                )
                .bind(GROUP),
            db
                .prepare(
                    `SELECT date, slot, person_id AS personId, freed FROM shifts
                     WHERE grp = ? AND date >= date('now', '-1 day')`,
                )
                .bind(GROUP),
            db
                .prepare(
                    `SELECT date, reason FROM closures
                     WHERE grp = ? AND date >= date('now', '-1 day')`,
                )
                .bind(GROUP),
        ]),
        ferien(),
    ]);

    return json({
        people: people.results,
        shifts: shifts.results,
        closures: closures.results,
        ferien: holidays,
        stage,
    });
}

/**
 * Assigns or frees a shift
 *
 * `expectedId` is who had the shift on the sender's screen (null = free). If that is
 * outdated, nothing is saved. The check is part of the INSERT, so two people
 * saving at the same moment can't overwrite each other.
 * Without `expectedId` (app versions before 0.9.0) the last one wins.
 */
async function putShift(db: D1Database, request: Request, date: string, slot: number) {
    const { personId = null, expectedId } = await readBody(request);
    if (personId !== null && typeof personId !== 'string') return fail(400, 'Ungültige Person.');
    if (expectedId !== undefined && expectedId !== null && typeof expectedId !== 'string') {
        return fail(400, 'Ungültige Person.');
    }

    if (personId !== null) {
        const person = await db
            .prepare('SELECT id FROM people WHERE id = ? AND grp = ?')
            .bind(personId, GROUP)
            .first();
        if (!person) return fail(404, 'Person nicht gefunden.');
    }

    // ?6 = expected person, ?7 = 1 skips the check
    const result = await db
        .prepare(
            `INSERT INTO shifts (grp, date, slot, person_id, freed)
             SELECT ?1, ?2, ?3, ?4, ?5
             WHERE NOT EXISTS (SELECT 1 FROM closures WHERE grp = ?1 AND date = ?2)
               AND (?7 = 1 OR ?6 IS (
                   SELECT person_id FROM shifts WHERE grp = ?1 AND date = ?2 AND slot = ?3
               ))
             ON CONFLICT (grp, date, slot)
             DO UPDATE SET person_id = ?4, freed = ?5, updated_at = datetime('now')`,
        )
        .bind(
            GROUP,
            date,
            slot,
            personId,
            personId === null ? 1 : 0,
            expectedId ?? null,
            expectedId === undefined ? 1 : 0,
        )
        .run();

    if (!result.meta.changes) {
        const conflict = await shiftConflict(db, date, slot, personId);
        if (conflict) return fail(409, conflict);
    }

    return state(db);
}

/** Why a shift was not saved; null if it already is the way the sender wants it */
async function shiftConflict(
    db: D1Database,
    date: string,
    slot: number,
    personId: string | null,
): Promise<string | null> {
    const closure = await db
        .prepare('SELECT 1 FROM closures WHERE grp = ? AND date = ?')
        .bind(GROUP, date)
        .first();
    if (closure) return 'Der Termin ist inzwischen geschlossen.';

    const current = await db
        .prepare(
            `SELECT people.id, people.name FROM shifts
             JOIN people ON people.id = shifts.person_id
             WHERE shifts.grp = ? AND shifts.date = ? AND shifts.slot = ?`,
        )
        .bind(GROUP, date, slot)
        .first<{ id: string; name: string }>();

    if ((current?.id ?? null) === personId) return null;
    return current
        ? `Die Schicht hat inzwischen ${current.name} übernommen.`
        : 'Die Schicht ist inzwischen wieder frei.';
}

async function putClosure(db: D1Database, request: Request, date: string) {
    const { reason } = await readBody(request);
    const text = (typeof reason === 'string' && reason.trim().slice(0, 80)) || 'ohne Angabe';

    await db.batch([
        db
            .prepare(
                `INSERT INTO closures (grp, date, reason) VALUES (?1, ?2, ?3)
                 ON CONFLICT (grp, date) DO UPDATE SET reason = ?3, updated_at = datetime('now')`,
            )
            .bind(GROUP, date, text),
        db.prepare('DELETE FROM shifts WHERE grp = ? AND date = ?').bind(GROUP, date),
    ]);

    return state(db);
}

/** Colors in use by other people of the group; each color belongs to one person */
async function usedColors(db: D1Database, exceptId = ''): Promise<Set<number>> {
    const { results } = await db
        .prepare('SELECT color FROM people WHERE grp = ? AND id != ?')
        .bind(GROUP, exceptId)
        .all<{ color: number }>();
    return new Set(results.map((r) => r.color));
}

async function postPerson(db: D1Database, request: Request) {
    const { name, color } = await readBody(request);
    const clean = cleanName(name);
    if (!clean) return fail(400, 'Name fehlt.');

    const used = await usedColors(db);
    const wanted = cleanColor(color);
    if (wanted && used.has(wanted)) return fail(409, 'Diese Farbe ist schon vergeben.');

    const free = Array.from({ length: COLORS }, (_, i) => i + 1).find((c) => !used.has(c));
    const pick = wanted ?? free;
    if (!pick) return fail(409, 'Alle Farben sind vergeben.');

    await db
        .prepare('INSERT INTO people (id, grp, name, color) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), GROUP, clean, pick)
        .run();

    const response = await state(db);
    return new Response(response.body, { status: 201, headers: response.headers });
}

async function patchPerson(db: D1Database, request: Request, id: string) {
    const { name, color } = await readBody(request);
    const wanted = cleanColor(color);
    if (wanted && (await usedColors(db, id)).has(wanted)) {
        return fail(409, 'Diese Farbe ist schon vergeben.');
    }

    const result = await db
        .prepare(
            `UPDATE people SET name = COALESCE(?1, name), color = COALESCE(?2, color)
             WHERE id = ?3 AND grp = ?4`,
        )
        .bind(cleanName(name) || null, cleanColor(color), id, GROUP)
        .run();

    if (!result.meta.changes) return fail(404, 'Person nicht gefunden.');
    return state(db);
}

async function deletePerson(db: D1Database, request: Request, env: Env, id: string) {
    const password = request.headers.get('x-admin-password') ?? '';
    if (!env.ADMIN_PASSWORD || !(await same(password, env.ADMIN_PASSWORD))) {
        return fail(403, 'Passwort stimmt nicht.');
    }

    // Shifts of the removed person become free again
    await db.batch([
        db
            .prepare(
                'UPDATE shifts SET person_id = NULL, freed = 1 WHERE grp = ? AND person_id = ?',
            )
            .bind(GROUP, id),
        db.prepare('DELETE FROM people WHERE id = ? AND grp = ?').bind(id, GROUP),
    ]);

    return state(db);
}

/**
 * One shift as a calendar file (.ics) for "Zum Kalender hinzufügen"
 * Times are local German time (Europe/Berlin, incl. VTIMEZONE for Outlook).
 */
function ics(date: string, slot: number): Response {
    const [start, end] = SHIFT_TIMES[slot].split('–').map((t) => t.replace(':', '') + '00');
    const day = date.replaceAll('-', '');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const name = SHIFT_NAMES[slot];

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//SLZ Schichtplan//DE',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VTIMEZONE',
        'TZID:Europe/Berlin',
        'BEGIN:DAYLIGHT',
        'TZOFFSETFROM:+0100',
        'TZOFFSETTO:+0200',
        'TZNAME:CEST',
        'DTSTART:19700329T020000',
        'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
        'END:DAYLIGHT',
        'BEGIN:STANDARD',
        'TZOFFSETFROM:+0200',
        'TZOFFSETTO:+0100',
        'TZNAME:CET',
        'DTSTART:19701025T030000',
        'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
        'END:STANDARD',
        'END:VTIMEZONE',
        'BEGIN:VEVENT',
        `UID:${GROUP}-${date}-${slot}@slz-schichtplan`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Europe/Berlin:${day}T${start}`,
        `DTEND;TZID=Europe/Berlin:${day}T${end}`,
        `SUMMARY:${GROUP_NAME} · ${name}`,
        `DESCRIPTION:${name}schicht ${SHIFT_TIMES[slot]}`,
        'END:VEVENT',
        'END:VCALENDAR',
    ];

    return new Response(lines.join('\r\n') + '\r\n', {
        headers: {
            'content-type': 'text/calendar; charset=utf-8',
            'content-disposition': `inline; filename="slz-${date}-${name.toLowerCase().replace('ä', 'ae').replace('ü', 'ue')}.ics"`,
            'cache-control': 'no-store',
        },
    });
}

export const onRequest: PagesFunction<Env, 'path'> = async ({ request, env, params }) => {
    const path = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
    const [resource, a = '', b = ''] = path;
    const method = request.method;

    // GET /api/ics/:date/:slot - public, no data from the database
    if (resource === 'ics' && method === 'GET') {
        const slot = Number(b.replace(/\.ics$/, ''));
        if (!DATE.test(a) || !Number.isInteger(slot) || slot < 0 || slot >= SLOTS) {
            return fail(400, 'Ungültige Schicht.');
        }
        return ics(a, slot);
    }

    if (!env.DB) return fail(500, 'Datenbank ist nicht verbunden.');
    if (!env.ACCESS_CODE) return fail(500, 'Zugangscode ist nicht eingerichtet.');

    const code = request.headers.get('x-access-code') ?? '';
    if (!(await same(code, env.ACCESS_CODE))) return fail(401, 'Falscher Zugangscode.');

    const db = env.DB;
    stage = env.STAGE ?? null;

    try {
        // GET /api/state
        if (resource === 'state' && method === 'GET') return await state(db);

        // PUT /api/shifts/:date/:slot  { personId: string | null, expectedId?: string | null }
        if (resource === 'shifts' && method === 'PUT') {
            const slot = Number(b);
            if (!DATE.test(a) || !Number.isInteger(slot) || slot < 0 || slot >= SLOTS) {
                return fail(400, 'Ungültige Schicht.');
            }
            return await putShift(db, request, a, slot);
        }

        // PUT /api/closures/:date { reason }  |  DELETE /api/closures/:date
        if (resource === 'closures' && DATE.test(a)) {
            if (method === 'PUT') return await putClosure(db, request, a);
            if (method === 'DELETE') {
                await db
                    .prepare('DELETE FROM closures WHERE grp = ? AND date = ?')
                    .bind(GROUP, a)
                    .run();
                return await state(db);
            }
        }

        // POST /api/people { name, color }
        if (resource === 'people' && !a && method === 'POST') return await postPerson(db, request);

        // PATCH /api/people/:id { name?, color? }  |  DELETE /api/people/:id
        if (resource === 'people' && a) {
            if (method === 'PATCH') return await patchPerson(db, request, a);
            if (method === 'DELETE') return await deletePerson(db, request, env, a);
        }

        return fail(404, 'Unbekannte Anfrage.');
    } catch {
        return fail(500, 'Serverfehler.');
    }
};
