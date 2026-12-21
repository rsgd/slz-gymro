/**
 * API for the SLZ Schichtplan (Cloudflare Pages Functions + D1)
 *
 * Bindings / variables:
 * - DB              D1 database
 * - ACCESS_CODE     Access code for everyone (secret)
 * - ADMIN_PASSWORD  Admin password (secret), works as access code with admin rights
 * - STAGE           Set on the preview ("test"): the app shows a test banner
 *
 * Every request needs the header `X-Access-Code` (access code or admin password),
 * except the calendar file (GET /api/ics/:date/:slot), which contains no data from the database.
 * Changes also need `X-Person-Id`: who makes the change, written to the change log.
 * People marked as admin can only act with the admin password.
 */

interface Env {
    DB?: D1Database;
    ACCESS_CODE?: string;
    ADMIN_PASSWORD?: string;
    STAGE?: string;
}

type Body = Record<string, unknown>;

interface Person {
    id: string;
    name: string;
    color: number;
    grp: string;
    admin: number;
}

/** One request: database, rights and who is acting */
interface Ctx {
    db: D1Database;
    /** Logged in with the admin password */
    isAdmin: boolean;
    /** Person from `X-Person-Id`, null = not chosen (read only, unless admin) */
    actor: Person | null;
}

// Groups: one per weekday plus "Springer" (no own day, can help on every day).
// Keep in sync with config.groups in the frontend.
const GROUPS: Record<string, { name: string; weekday: number | null }> = {
    montag: { name: 'SLZ Montagsgruppe', weekday: 1 },
    dienstag: { name: 'SLZ Dienstagsgruppe', weekday: 2 },
    mittwoch: { name: 'SLZ Mittwochsgruppe', weekday: 3 },
    donnerstag: { name: 'SLZ Donnerstagsgruppe', weekday: 4 },
    freitag: { name: 'SLZ Freitagsgruppe', weekday: 5 },
    springer: { name: 'SLZ Springer', weekday: null },
};
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const SLOTS = 2;
const FERIEN_REGION = 'DE-NW'; // OpenHolidays subdivision code, e.g. DE-BY, DE-HE
const MONTHS_AHEAD = 6; // keep in sync with config.monthsAhead in the frontend

// Calendar entries, keep in sync with config.shifts / shiftTimes in the frontend
const SHIFT_NAMES = ['Früh', 'Spät'];
const SHIFT_TIMES = ['09:30–11:30', '11:30–13:30'];
const COLORS = 24;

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
    typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';

const cleanColor = (color: unknown): number | null =>
    typeof color === 'number' && Number.isInteger(color) && color >= 1 && color <= COLORS
        ? color
        : null;

const cleanGroup = (grp: unknown): string | null =>
    typeof grp === 'string' && grp in GROUPS ? grp : null;

/** Group whose day this is; null on weekends */
function groupOfDate(date: string): string | null {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    return Object.keys(GROUPS).find((key) => GROUPS[key].weekday === weekday) ?? null;
}

/** "Fr 12.03." */
function dayText(date: string): string {
    const [, month, day] = date.split('-');
    return `${WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]} ${day}.${month}.`;
}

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
 * Everything the app shows, for all groups: only upcoming dates,
 * older entries stay in the database
 */
async function state(ctx: Ctx, status = 200): Promise<Response> {
    const { db } = ctx;
    const [[people, shifts, closures], holidays] = await Promise.all([
        db.batch([
            db.prepare(
                'SELECT id, name, color, grp, admin FROM people ORDER BY name COLLATE NOCASE',
            ),
            db.prepare(
                `SELECT date, slot, person_id AS personId, freed FROM shifts
                 WHERE date >= date('now', '-1 day')`,
            ),
            db.prepare(
                `SELECT date, reason FROM closures
                 WHERE date >= date('now', '-1 day')`,
            ),
        ]),
        ferien(),
    ]);

    return json(
        {
            people: (people.results as unknown as Person[]).map((p) => ({
                ...p,
                admin: Boolean(p.admin),
            })),
            shifts: shifts.results,
            closures: closures.results,
            ferien: holidays,
            admin: ctx.isAdmin,
            stage,
        },
        status,
    );
}

/* Change log */

function logEntry(ctx: Ctx, grp: string, text: string): D1PreparedStatement {
    const name = ctx.actor?.name ?? (ctx.isAdmin ? 'Admin' : 'Unbekannt');
    return ctx.db
        .prepare('INSERT INTO log (grp, actor_id, actor_name, text) VALUES (?, ?, ?, ?)')
        .bind(grp, ctx.actor?.id ?? null, name, text);
}

/** Entries older than 12 months are deleted with every new entry */
function logCleanup(ctx: Ctx): D1PreparedStatement {
    return ctx.db.prepare("DELETE FROM log WHERE at < datetime('now', '-12 months')");
}

async function writeLog(ctx: Ctx, grp: string, text: string): Promise<void> {
    await ctx.db.batch([logEntry(ctx, grp, text), logCleanup(ctx)]);
}

async function getLog(ctx: Ctx, url: URL): Promise<Response> {
    const grp = cleanGroup(url.searchParams.get('grp'));
    const query = grp
        ? ctx.db.prepare('SELECT * FROM log WHERE grp = ? ORDER BY id DESC LIMIT 300').bind(grp)
        : ctx.db.prepare('SELECT * FROM log ORDER BY id DESC LIMIT 300');
    const { results } = await query.all<{
        at: string;
        grp: string;
        actor_id: string | null;
        actor_name: string;
        text: string;
    }>();

    return json({
        log: results.map((r) => ({
            at: r.at,
            grp: r.grp,
            actorId: r.actor_id,
            actorName: r.actor_name,
            text: r.text,
        })),
    });
}

/* Shifts and days */

async function findPerson(db: D1Database, id: unknown): Promise<Person | null> {
    if (typeof id !== 'string' || !id) return null;
    return db
        .prepare('SELECT id, name, color, grp, admin FROM people WHERE id = ?')
        .bind(id)
        .first<Person>();
}

/**
 * Assigns or frees a shift
 *
 * `expectedId` is who had the shift on the sender's screen (null = free). If that is
 * outdated, nothing is saved. The check is part of the INSERT, so two people
 * saving at the same moment can't overwrite each other.
 * Without `expectedId` (app versions before 0.9.0) the last one wins.
 * Only people of the day's group and Springer can take a shift.
 */
async function putShift(ctx: Ctx, request: Request, date: string, slot: number) {
    const { db } = ctx;
    const grp = groupOfDate(date);
    if (!grp) return fail(400, 'An Wochenenden gibt es keine Schichten.');

    const { personId = null, expectedId } = await readBody(request);
    if (personId !== null && typeof personId !== 'string') return fail(400, 'Ungültige Person.');
    if (expectedId !== undefined && expectedId !== null && typeof expectedId !== 'string') {
        return fail(400, 'Ungültige Person.');
    }

    const person = personId === null ? null : await findPerson(db, personId);
    if (personId !== null) {
        if (!person) return fail(404, 'Person nicht gefunden.');
        if (person.grp !== grp && person.grp !== 'springer') {
            return fail(400, `${person.name} gehört nicht zu dieser Gruppe.`);
        }
    }

    const before = expectedId ? await findPerson(db, expectedId) : null;
    const what = `${dayText(date)} ${SHIFT_NAMES[slot]}`;
    const text =
        person === null
            ? before && before.id !== ctx.actor?.id
                ? `${before.name} aus ${what} ausgetragen`
                : `${what} freigegeben`
            : person.id === ctx.actor?.id
              ? `${what} übernommen`
              : `${person.name} für ${what} eingetragen`;

    // ?6 = expected person, ?7 = 1 skips the check
    const [result] = await db.batch([
        db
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
                grp,
                date,
                slot,
                personId,
                personId === null ? 1 : 0,
                expectedId ?? null,
                expectedId === undefined ? 1 : 0,
            ),
    ]);

    if (!result.meta.changes) {
        const conflict = await shiftConflict(db, grp, date, slot, personId);
        if (conflict) return fail(409, conflict);
        return state(ctx);
    }

    await writeLog(ctx, grp, text);
    return state(ctx);
}

/** Why a shift was not saved; null if it already is the way the sender wants it */
async function shiftConflict(
    db: D1Database,
    grp: string,
    date: string,
    slot: number,
    personId: string | null,
): Promise<string | null> {
    const closure = await db
        .prepare('SELECT 1 FROM closures WHERE grp = ? AND date = ?')
        .bind(grp, date)
        .first();
    if (closure) return 'Der Termin ist inzwischen geschlossen.';

    const current = await db
        .prepare(
            `SELECT people.id, people.name FROM shifts
             JOIN people ON people.id = shifts.person_id
             WHERE shifts.grp = ? AND shifts.date = ? AND shifts.slot = ?`,
        )
        .bind(grp, date, slot)
        .first<{ id: string; name: string }>();

    if ((current?.id ?? null) === personId) return null;
    return current
        ? `Die Schicht hat inzwischen ${current.name} übernommen.`
        : 'Die Schicht ist inzwischen wieder frei.';
}

async function putClosure(ctx: Ctx, request: Request, date: string) {
    const { db } = ctx;
    const grp = groupOfDate(date);
    if (!grp) return fail(400, 'An Wochenenden gibt es keine Schichten.');

    const { reason } = await readBody(request);
    const text = (typeof reason === 'string' && reason.trim().slice(0, 80)) || 'ohne Angabe';

    await db.batch([
        db
            .prepare(
                `INSERT INTO closures (grp, date, reason) VALUES (?1, ?2, ?3)
                 ON CONFLICT (grp, date) DO UPDATE SET reason = ?3, updated_at = datetime('now')`,
            )
            .bind(grp, date, text),
        db.prepare('DELETE FROM shifts WHERE grp = ? AND date = ?').bind(grp, date),
        logEntry(ctx, grp, `${dayText(date)} geschlossen: ${text}`),
        logCleanup(ctx),
    ]);

    return state(ctx);
}

async function deleteClosure(ctx: Ctx, date: string) {
    const { db } = ctx;
    const grp = groupOfDate(date);
    if (!grp) return fail(400, 'An Wochenenden gibt es keine Schichten.');

    const [result] = await db.batch([
        db.prepare('DELETE FROM closures WHERE grp = ? AND date = ?').bind(grp, date),
    ]);
    if (result.meta.changes) await writeLog(ctx, grp, `${dayText(date)} wieder geöffnet`);
    return state(ctx);
}

/* People */

/** Colors in use by other people of the group; within a group each color belongs to one person */
async function usedColors(db: D1Database, grp: string, exceptId = ''): Promise<Set<number>> {
    const { results } = await db
        .prepare('SELECT color FROM people WHERE grp = ? AND id != ?')
        .bind(grp, exceptId)
        .all<{ color: number }>();
    return new Set(results.map((r) => r.color));
}

/** Names are unique within a group, e.g. "Anna K." and "Anna S." */
async function nameTaken(db: D1Database, grp: string, name: string, exceptId = '') {
    const row = await db
        .prepare('SELECT 1 FROM people WHERE grp = ? AND name = ? COLLATE NOCASE AND id != ?')
        .bind(grp, name, exceptId)
        .first();
    return Boolean(row);
}

const NAME_TAKEN = 'Den Namen gibt es in der Gruppe schon. Bitte mit Kürzel, z. B. „Anna K.“';

async function postPerson(ctx: Ctx, request: Request) {
    const { db } = ctx;
    const { name, color, grp, admin } = await readBody(request);
    const clean = cleanName(name);
    const group = cleanGroup(grp);
    if (!clean) return fail(400, 'Name fehlt.');
    if (!group) return fail(400, 'Bitte eine Gruppe wählen.');
    if (await nameTaken(db, group, clean)) return fail(409, NAME_TAKEN);

    const used = await usedColors(db, group);
    const wanted = cleanColor(color);
    if (wanted && used.has(wanted)) return fail(409, 'Diese Farbe ist in der Gruppe schon vergeben.');

    const free = Array.from({ length: COLORS }, (_, i) => i + 1).find((c) => !used.has(c));
    const pick = wanted ?? free;
    if (!pick) return fail(409, 'Alle Farben der Gruppe sind vergeben.');

    await db.batch([
        db
            .prepare('INSERT INTO people (id, grp, name, color, admin) VALUES (?, ?, ?, ?, ?)')
            .bind(crypto.randomUUID(), group, clean, pick, admin === true ? 1 : 0),
        logEntry(ctx, group, `${clean} hinzugefügt${admin === true ? ' (Admin)' : ''}`),
        logCleanup(ctx),
    ]);

    return state(ctx, 201);
}

/**
 * Everyone can change name and color of their own person,
 * admins can change everybody, incl. group and admin role
 */
async function patchPerson(ctx: Ctx, request: Request, id: string) {
    const { db, isAdmin } = ctx;
    const person = await findPerson(db, id);
    if (!person) return fail(404, 'Person nicht gefunden.');

    const own = ctx.actor?.id === id;
    if (!isAdmin && !own) return fail(403, 'Du kannst nur dein eigenes Profil ändern.');

    const body = await readBody(request);
    const name = cleanName(body.name) || person.name;
    const grp = (isAdmin && cleanGroup(body.grp)) || person.grp;
    const admin = isAdmin && typeof body.admin === 'boolean' ? Number(body.admin) : person.admin;
    const color = cleanColor(body.color) ?? person.color;

    if (await nameTaken(db, grp, name, id)) return fail(409, NAME_TAKEN);
    if ((await usedColors(db, grp, id)).has(color)) {
        return fail(409, 'Diese Farbe ist in der Gruppe schon vergeben.');
    }

    const changes: string[] = [];
    if (name !== person.name) changes.push(`Name ${person.name} → ${name}`);
    if (color !== person.color) changes.push('Farbe');
    if (grp !== person.grp) changes.push(`Gruppe → ${GROUPS[grp].name.replace('SLZ ', '')}`);
    if (admin !== person.admin) changes.push(admin ? 'ist jetzt Admin' : 'ist kein Admin mehr');

    const statements = [
        db
            .prepare('UPDATE people SET name = ?, color = ?, grp = ?, admin = ? WHERE id = ?')
            .bind(name, color, grp, admin, id),
    ];
    if (changes.length) {
        const who = own ? 'Profil' : name;
        statements.push(logEntry(ctx, grp, `${who} geändert: ${changes.join(', ')}`), logCleanup(ctx));
    }
    await db.batch(statements);

    return state(ctx);
}

async function deletePerson(ctx: Ctx, id: string) {
    const { db } = ctx;
    const person = await findPerson(db, id);
    if (!person) return fail(404, 'Person nicht gefunden.');

    // Shifts of the removed person become free again
    const [freed] = await db.batch([
        db
            .prepare(
                `UPDATE shifts SET person_id = NULL, freed = 1
                 WHERE person_id = ? AND date >= date('now', '-1 day')`,
            )
            .bind(id),
        db.prepare('DELETE FROM people WHERE id = ?').bind(id),
    ]);

    const count = freed.meta.changes;
    const suffix = count === 1 ? ', 1 Schicht wieder offen' : count ? `, ${count} Schichten wieder offen` : '';
    await writeLog(ctx, person.grp, `${person.name} entfernt${suffix}`);

    return state(ctx);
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
    const grp = groupOfDate(date) ?? 'slz';
    const groupName = GROUPS[grp]?.name ?? 'SLZ';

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
        `UID:${grp}-${date}-${slot}@slz-schichtplan`,
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Europe/Berlin:${day}T${start}`,
        `DTEND;TZID=Europe/Berlin:${day}T${end}`,
        `SUMMARY:${groupName} · ${name}`,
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
    // An admin password equal to the access code would make everyone an admin: then no admins at all
    const adminPassword = env.ADMIN_PASSWORD && env.ADMIN_PASSWORD !== env.ACCESS_CODE ? env.ADMIN_PASSWORD : '';
    const isAdmin = Boolean(adminPassword) && (await same(code, adminPassword));
    if (!isAdmin && !(await same(code, env.ACCESS_CODE))) {
        return fail(401, 'Falscher Zugangscode.');
    }

    const db = env.DB;
    stage = env.STAGE ?? null;

    try {
        // Who is acting. Admin people only count with the admin password
        // (reading still works, the app then forgets the person).
        const person = await findPerson(db, request.headers.get('x-person-id'));
        const actor = person?.admin && !isAdmin ? null : person;
        const ctx: Ctx = { db, isAdmin, actor };

        // GET /api/state
        if (resource === 'state' && method === 'GET') return await state(ctx);

        // GET /api/log?grp= - admins only
        if (resource === 'log' && method === 'GET') {
            if (!isAdmin) return fail(403, 'Nur für Admins.');
            return await getLog(ctx, new URL(request.url));
        }

        // Everything below changes data: only with a chosen person (or as admin)
        if (method !== 'GET' && !actor && !isAdmin) {
            return fail(403, 'Bitte wähle zuerst, wer du bist.');
        }

        // PUT /api/shifts/:date/:slot  { personId: string | null, expectedId?: string | null }
        if (resource === 'shifts' && method === 'PUT') {
            const slot = Number(b);
            if (!DATE.test(a) || !Number.isInteger(slot) || slot < 0 || slot >= SLOTS) {
                return fail(400, 'Ungültige Schicht.');
            }
            return await putShift(ctx, request, a, slot);
        }

        // PUT /api/closures/:date { reason }  |  DELETE /api/closures/:date
        if (resource === 'closures' && DATE.test(a)) {
            if (method === 'PUT') return await putClosure(ctx, request, a);
            if (method === 'DELETE') return await deleteClosure(ctx, a);
        }

        // POST /api/people { name, color, grp, admin } - admins only
        if (resource === 'people' && !a && method === 'POST') {
            if (!isAdmin) return fail(403, 'Nur Admins können Personen hinzufügen.');
            return await postPerson(ctx, request);
        }

        // PATCH /api/people/:id { name?, color?, grp?, admin? }  |  DELETE /api/people/:id
        if (resource === 'people' && a) {
            if (method === 'PATCH') return await patchPerson(ctx, request, a);
            if (method === 'DELETE') {
                if (!isAdmin) return fail(403, 'Nur Admins können Personen entfernen.');
                return await deletePerson(ctx, a);
            }
        }

        return fail(404, 'Unbekannte Anfrage.');
    } catch {
        return fail(500, 'Serverfehler.');
    }
};
