/*
 * SLZ Schichtplan – Client (Vanilla JS, ohne Build).
 * Daten kommen aus /api (Cloudflare Pages Functions + D1).
 */
(() => {
  const CONFIG = {
    shifts: ['Früh', 'Spät'],
    weekday: 5, // Freitag
    weeksAhead: 20, // so viele Wochen ab heute anzeigen
    // Schulferien NRW als Zeiträume [von, bis] (inklusive). Feiertage werden berechnet.
    ferien: [],
  };
  const TAG_COUNT = 8;
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const KEY_CODE = 'slz-code';
  const KEY_ME = 'slz-me';

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const label = (k) => { const [, m, d] = k.split('-'); return `${d}.${m}.`; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ohne Speicher */ } },
  };

  // Gesetzliche Feiertage NRW
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  const holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const e = easter(y);
    const rel = (n) => { const d = new Date(e); d.setDate(d.getDate() + n); return iso(d); };
    holidayCache[y] = {
      [`${y}-01-01`]: 'Neujahr', [rel(-2)]: 'Karfreitag', [rel(1)]: 'Ostermontag', [`${y}-05-01`]: 'Tag der Arbeit',
      [rel(39)]: 'Christi Himmelfahrt', [rel(50)]: 'Pfingstmontag', [rel(60)]: 'Fronleichnam',
      [`${y}-10-03`]: 'Tag der Deutschen Einheit', [`${y}-11-01`]: 'Allerheiligen',
      [`${y}-12-25`]: '1. Weihnachtstag', [`${y}-12-26`]: '2. Weihnachtstag',
    };
    return holidayCache[y];
  }
  function offDay(k) {
    const h = holidays(+k.slice(0, 4))[k];
    if (h) return h;
    for (const [from, to] of CONFIG.ferien) if (k >= from && k <= to) return 'Ferien';
    return null;
  }

  function dates() {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    while (d.getDay() !== CONFIG.weekday) d.setDate(d.getDate() + 1);
    return Array.from({ length: CONFIG.weeksAhead }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i * 7); return iso(x); });
  }

  // Zustand
  let data = { people: [], shifts: [], closures: [] };
  let me = store.get(KEY_ME);
  let filter = 'all';
  let loaded = false;
  const folded = new Set();

  const person = (id) => data.people.find((p) => p.id === id);
  const shiftAt = (k, j) => data.shifts.find((s) => s.date === k && s.slot === j) || {};
  const closedAt = (k) => (data.closures.find((c) => c.date === k) || {}).reason;

  // API
  class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  async function api(method, path, payload, headers = {}) {
    const res = await fetch('/api/' + path, {
      method,
      headers: { 'x-access-code': store.get(KEY_CODE) || '', ...(payload ? { 'content-type': 'application/json' } : {}), ...headers },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    let out = {};
    try { out = await res.json(); } catch { /* leere Antwort */ }
    if (!res.ok) throw new ApiError(res.status, out.error || 'Das hat nicht geklappt.');
    return out;
  }
  async function run(method, path, payload, headers) {
    try {
      data = await api(method, path, payload, headers);
      if (!person(me)) setMe(null);
      render();
      return true;
    } catch (e) {
      if (e.status === 401) { store.set(KEY_CODE, null); sheets.code(); return false; }
      if (e.status === 403) throw e;
      toast(e.message);
      return false;
    }
  }
  async function load() {
    if (!store.get(KEY_CODE)) { sheets.code(); return; }
    const ok = await run('GET', 'state');
    if (ok) { loaded = true; render(); if (!person(me)) sheets.me(); }
  }

  function setMe(id) { me = id; store.set(KEY_ME, id); }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 3200);
  }

  const tag = (id) => { const p = person(id); return p ? `<span class="tag" style="background:var(--tag-${p.color})">${esc(p.name)}</span>` : ''; };
  const TRI = '<svg class="tri" viewBox="0 0 10 7" aria-hidden="true"><path d="M5 7 0 0h10z"/></svg>';

  function render() {
    const mp = person(me);
    $('hello').textContent = mp ? `Hallo ${mp.name}` : 'Wer bist du?';
    if (!loaded) { $('list').innerHTML = ''; return; }
    const keys = dates();
    const who = (k, j) => shiftAt(k, j).personId || null;
    const isOff = (k) => closedAt(k) || offDay(k);
    const visible = (k) => {
      if (filter === 'all') return true;
      if (isOff(k)) return false;
      return CONFIG.shifts.some((_, j) => (filter === 'mine' ? who(k, j) === me : !who(k, j)));
    };
    let html = '';
    for (const m of [...new Set(keys.map((k) => k.slice(0, 7)))]) {
      const all = keys.filter((k) => k.startsWith(m));
      const list = all.filter(visible);
      if (!list.length) continue;
      const open = all.filter((k) => !isOff(k)).reduce((a, k) => a + CONFIG.shifts.filter((_, j) => !who(k, j)).length, 0);
      const [y, mm] = m.split('-');
      const f = folded.has(m);
      html += `<section><button type="button" class="month" data-month="${m}" aria-expanded="${!f}"><span>${MONTHS[+mm - 1]} ${y}</span><span class="right">${open ? open + ' offen' : 'alles besetzt'}${TRI}</span></button>`;
      if (!f) {
        html += '<div class="days">';
        for (const k of list) {
          const closed = closedAt(k);
          const hol = !closed && offDay(k);
          html += `<div class="day"><button type="button" class="day-head${closed || hol ? ' off' : ''}" data-day="${k}"${hol ? ' disabled' : ''}><span>${label(k)}</span>${hol ? '' : '<span class="dots" aria-label="Termin-Optionen">···</span>'}</button>`;
          if (closed) html += `<div class="shift off">Geschlossen · ${esc(closed)}</div>`;
          else if (hol) html += `<div class="shift off">${esc(hol)}</div>`;
          else CONFIG.shifts.forEach((name, j) => {
            const s = shiftAt(k, j);
            const w = s.personId || null;
            if (filter === 'mine' && w !== me) return;
            if (filter === 'open' && w) return;
            html += `<button type="button" class="shift${w ? ' taken' : ''}" data-key="${k}" data-j="${j}"><span class="left">${name}${!w && s.freed ? '<span class="sec">wieder frei</span>' : ''}</span>${w ? tag(w) : '<span class="sec">Eintragen</span>'}</button>`;
          });
          html += '</div>';
        }
        html += '</div>';
      }
      html += '</section>';
    }
    $('list').innerHTML = html || '<p class="empty">Keine Termine für diesen Filter.</p>';
  }

  // Sheets
  let ctx = {};
  let pick = 1;
  let locked = false; // Code-Sheet lässt sich nicht wegklicken
  const open = (html, opts = {}) => {
    locked = !!opts.locked;
    $('sheet').innerHTML = html;
    $('sheet').classList.add('on');
    $('scrim').classList.add('on');
    const first = $('sheet').querySelector('input');
    if (first) setTimeout(() => first.focus(), 260);
  };
  const close = () => { if (locked) return; $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); };
  const forceClose = () => { locked = false; close(); };
  const title = (t, right = '') => `<div class="title"><h2 id="sheet-title">${t}</h2>${right}</div>`;
  const btn = (txt, act, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${txt}</button>`;
  const chips = (act, skip) => `<div class="chips">${data.people.filter((p) => p.id !== skip).map((p) => `<button type="button" class="tag" style="background:var(--tag-${p.color})" data-act="${act}" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>`;
  const swatches = () => `<div class="swatches">${Array.from({ length: TAG_COUNT }, (_, i) => `<button type="button" style="background:var(--tag-${i + 1})" data-act="pick" data-c="${i + 1}" aria-pressed="${pick === i + 1}" aria-label="Farbe ${i + 1}"></button>`).join('')}</div>`;
  const cancel = btn('Abbrechen', 'close');
  const shiftTitle = () => `${label(ctx.key)} · ${CONFIG.shifts[ctx.j]}`;

  const sheets = {
    code(err) {
      open(title('Zugangscode') + `<form data-form="code"><input class="field" id="code" type="password" inputmode="text" autocomplete="current-password" placeholder="Code">` + (err ? `<div class="error">${esc(err)}</div>` : '') + '<div class="gap"></div>' + '<button type="submit" class="btn">Weiter</button></form>', { locked: true });
    },
    shift() {
      const w = shiftAt(ctx.key, ctx.j).personId;
      if (!w) {
        const mine = person(me) ? `<button type="button" class="row" data-act="set" data-id="${me}"><span>Ich übernehme</span>${tag(me)}</button><div class="label">Jemand anderen eintragen</div>` : '<div class="label">Wer übernimmt?</div>';
        open(title(shiftTitle()) + mine + chips('set', me) + cancel);
      } else {
        open(title(shiftTitle(), tag(w)) + btn('Person ändern', 'change') + btn('Schicht freigeben', 'free') + cancel);
      }
    },
    change() { open(title(shiftTitle()) + chips('set') + cancel); },
    day() {
      if (closedAt(ctx.key)) open(title(`${label(ctx.key)} · Geschlossen`) + btn('Termin wieder öffnen', 'reopen') + cancel);
      else open(title(`${label(ctx.key)} · Termin schließen`) + '<input class="field" id="reason" placeholder="Grund, z. B. Schulfest" autocomplete="off" maxlength="80"><div class="gap"></div>' + btn('Termin schließen', 'closeday') + cancel);
    },
    me() {
      const list = data.people.length ? chips('me') : '<div class="label">Noch keine Personen angelegt.</div>';
      open(title('Wer bist du?') + list + btn('Personen verwalten', 'people', 'link') + cancel);
    },
    people() {
      pick = 1;
      const rows = data.people.map((p) => `<div class="row person">${tag(p.id)}<button type="button" class="dots" data-act="edit" data-id="${p.id}" aria-label="${esc(p.name)} bearbeiten">···</button></div>`).join('');
      open(title('Personen verwalten') + rows + '<div class="label">Person hinzufügen</div><input class="field" id="pname" placeholder="Name" autocomplete="off" maxlength="40">' + swatches() + '<div class="gap"></div>' + btn('Hinzufügen', 'add') + btn('Fertig', 'close'));
    },
    edit() {
      const p = person(ctx.id);
      if (!p) return sheets.people();
      pick = p.color;
      open(title('Person bearbeiten', tag(p.id)) + `<input class="field" id="ename" value="${esc(p.name)}" autocomplete="off" maxlength="40">` + swatches() + '<div class="gap"></div>' + btn('Speichern', 'saveperson') + btn('Entfernen', 'remove') + btn('Abbrechen', 'people'));
    },
    remove(err) {
      open(title('Person entfernen', tag(ctx.id)) + '<input class="field" id="pw" type="password" placeholder="Passwort" autocomplete="off">' + (err ? `<div class="error">${esc(err)}</div>` : '') + '<div class="gap"></div>' + btn('Entfernen', 'confirmremove') + btn('Abbrechen', 'edit'));
    },
  };

  const actions = {
    close,
    async set(b) { forceClose(); await run('PUT', `shifts/${ctx.key}/${ctx.j}`, { personId: b.dataset.id }); },
    change: () => sheets.change(),
    async free() { forceClose(); await run('PUT', `shifts/${ctx.key}/${ctx.j}`, { personId: null }); },
    async closeday() { const reason = $('reason').value.trim(); forceClose(); await run('PUT', `closures/${ctx.key}`, { reason }); },
    async reopen() { forceClose(); await run('DELETE', `closures/${ctx.key}`); },
    me(b) { setMe(b.dataset.id); forceClose(); render(); },
    people: () => sheets.people(),
    edit(b) { if (b.dataset.id) ctx.id = b.dataset.id; sheets.edit(); },
    pick(b) { pick = +b.dataset.c; for (const s of b.parentNode.children) s.setAttribute('aria-pressed', s === b); },
    async add() {
      const name = $('pname').value.trim();
      if (!name) { $('pname').focus(); return; }
      if (await run('POST', 'people', { name, color: pick })) {
        if (!person(me)) { const p = data.people.find((x) => x.name === name); if (p) setMe(p.id); render(); }
        sheets.people();
      }
    },
    async saveperson() {
      const name = $('ename').value.trim();
      if (await run('PATCH', `people/${ctx.id}`, { name, color: pick })) sheets.people();
    },
    remove: () => sheets.remove(),
    async confirmremove() {
      try {
        if (await run('DELETE', `people/${ctx.id}`, null, { 'x-admin-password': $('pw').value })) sheets.people();
      } catch (e) { sheets.remove(e.message); }
    },
  };

  document.addEventListener('submit', async (e) => {
    if (e.target.dataset.form !== 'code') return;
    e.preventDefault();
    const code = $('code').value.trim();
    if (!code) return;
    store.set(KEY_CODE, code);
    try {
      data = await api('GET', 'state');
      loaded = true;
      forceClose();
      if (!person(me)) setMe(null);
      render();
      if (!person(me)) setTimeout(() => sheets.me(), 280);
    } catch (err) {
      store.set(KEY_CODE, null);
      sheets.code(err.status === 401 ? 'Der Code stimmt nicht.' : err.message);
    }
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.type === 'submit') return;
    if (b.dataset.f) {
      filter = b.dataset.f;
      for (const x of $('nav').children) x.setAttribute('aria-pressed', x === b);
      render(); window.scrollTo({ top: 0 }); return;
    }
    if (!loaded && !b.dataset.act) return;
    if (b.dataset.month) { const m = b.dataset.month; folded.has(m) ? folded.delete(m) : folded.add(m); render(); return; }
    if (b.dataset.key) { ctx = { key: b.dataset.key, j: +b.dataset.j }; sheets.shift(); return; }
    if (b.dataset.day) { ctx = { key: b.dataset.day }; sheets.day(); return; }
    if (b.id === 'head') { sheets.me(); return; }
    const a = b.dataset.act;
    if (a && actions[a]) {
      b.disabled = true;
      try { await actions[a](b); } finally { b.disabled = false; }
    }
  });
  $('scrim').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  // Beim Zurückkehren in den Tab neu laden, damit Änderungen anderer sichtbar werden
  document.addEventListener('visibilitychange', () => { if (!document.hidden && loaded) run('GET', 'state'); });

  render();
  load();
})();
