/*
 * SLZ Schichtplan – klickbarer Prototyp (Vanilla JS, ohne Build).
 * Daten liegen nur im localStorage des Geräts. Für den echten Betrieb
 * kommt später eine gemeinsame Datenhaltung (z. B. Cloudflare D1) dazu.
 */
(() => {
  const CONFIG = {
    group: 'Freitagsgruppe',
    shifts: ['Früh', 'Spät'],
    weekday: 5, // Freitag
    from: [2027, 1, 1], // Monat 0-basiert: 1 = Februar
    to: [2027, 3, 30],
    // Platzhalter, bis der Ferienkalender NRW angebunden ist
    holidays: { '2027-03-26': 'Osterferien NRW', '2027-04-02': 'Osterferien NRW' },
    // Prototyp: Passwort zum Entfernen von Personen
    adminPassword: 'slz',
  };
  const TAG_COUNT = 8;
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const STORE = 'slz-proto-v1';
  const ME = 'slz-me';

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const label = (k) => { const [, m, d] = k.split('-'); return `${d}.${m}.`; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);

  function fridays() {
    const out = [];
    const d = new Date(...CONFIG.from);
    const end = new Date(...CONFIG.to);
    while (d.getDay() !== CONFIG.weekday) d.setDate(d.getDate() + 1);
    for (; d <= end; d.setDate(d.getDate() + 7)) out.push(iso(d));
    return out;
  }

  function seed() {
    const people = ['Anna', 'Ben', 'Carla', 'David', 'Eva', 'Farid', 'Gül', 'Hannah'].map((name, i) => ({ id: 'p' + (i + 1), name, color: i + 1 }));
    const p = Object.fromEntries(people.map((x) => [x.name, x.id]));
    const days = {};
    for (const k of fridays()) days[k] = { s: [null, null] };
    const set = (k, a, b) => { if (days[k]) days[k].s = [a ? p[a] : null, b ? p[b] : null]; };
    set('2027-02-05', 'Anna', 'Ben');
    set('2027-02-19', null, 'Carla');
    set('2027-02-26', null, 'David');
    set('2027-03-05', 'Eva', null);
    set('2027-03-12', 'Anna', 'Farid');
    set('2027-04-09', 'Gül', 'Hannah');
    set('2027-04-16', null, 'Ben');
    set('2027-04-23', 'Carla', 'Eva');
    days['2027-02-12'].closed = 'Pädagogischer Tag';
    days['2027-02-26'].freed = [true, false];
    return { people, days };
  }

  let state;
  try { state = JSON.parse(localStorage.getItem(STORE)) || seed(); } catch { state = seed(); }
  for (const k of fridays()) if (!state.days[k]) state.days[k] = { s: [null, null] };
  let me = null;
  try { me = localStorage.getItem(ME); } catch { /* ohne Speicher */ }
  if (!state.people.some((p) => p.id === me)) me = (state.people.find((p) => p.name === 'Eva') || state.people[0] || {}).id || null;
  let filter = 'all';
  const folded = new Set();

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); localStorage.setItem(ME, me || ''); } catch { /* ohne Speicher */ } };
  const person = (id) => state.people.find((p) => p.id === id);
  const tag = (id) => { const p = person(id); return p ? `<span class="tag" style="background:var(--tag-${p.color})">${esc(p.name)}</span>` : ''; };
  const TRI = '<svg class="tri" viewBox="0 0 10 7" aria-hidden="true"><path d="M5 7 0 0h10z"/></svg>';

  function render() {
    const mp = person(me);
    $('hello').textContent = mp ? `Hallo ${mp.name}` : 'Wer bist du?';
    const keys = Object.keys(state.days).sort();
    const visible = (k) => {
      const d = state.days[k];
      if (filter === 'all') return true;
      if (d.closed || CONFIG.holidays[k]) return false;
      return filter === 'mine' ? d.s.includes(me) : d.s.includes(null);
    };
    let html = '';
    for (const m of [...new Set(keys.map((k) => k.slice(0, 7)))]) {
      const all = keys.filter((k) => k.startsWith(m));
      const list = all.filter(visible);
      if (!list.length) continue;
      const open = all.filter((k) => !state.days[k].closed && !CONFIG.holidays[k]).reduce((a, k) => a + state.days[k].s.filter((x) => !x).length, 0);
      const [y, mm] = m.split('-');
      const f = folded.has(m);
      html += `<section><button type="button" class="month" data-month="${m}" aria-expanded="${!f}"><span>${MONTHS[+mm - 1]} ${y}</span><span class="right">${open ? open + ' offen' : 'alles besetzt'}${TRI}</span></button>`;
      if (!f) {
        html += '<div class="days">';
        for (const k of list) {
          const d = state.days[k];
          const hol = CONFIG.holidays[k];
          const off = d.closed || hol;
          html += `<div class="day"><button type="button" class="day-head${off ? ' off' : ''}" data-day="${k}"${hol ? ' disabled' : ''}><span>${label(k)}</span>${hol ? '<span>Ferien</span>' : '<span class="dots" aria-label="Termin-Optionen">···</span>'}</button>`;
          if (off) html += `<div class="shift off">${esc(d.closed ? 'Geschlossen · ' + d.closed : hol)}</div>`;
          else d.s.forEach((w, j) => {
            if (filter === 'mine' && w !== me) return;
            if (filter === 'open' && w) return;
            const again = !w && d.freed && d.freed[j];
            html += `<button type="button" class="shift${w ? ' taken' : ''}" data-key="${k}" data-j="${j}"><span class="left">${CONFIG.shifts[j]}${again ? '<span class="sec">wieder frei</span>' : ''}</span>${w ? tag(w) : '<span class="sec">Eintragen</span>'}</button>`;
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
  const open = (html) => { $('sheet').innerHTML = html; $('sheet').classList.add('on'); $('scrim').classList.add('on'); };
  const close = () => { $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); };
  const title = (t, right = '') => `<div class="title"><h2 id="sheet-title">${t}</h2>${right}</div>`;
  const btn = (txt, act, cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${txt}</button>`;
  const chips = (act, skip) => `<div class="chips">${state.people.filter((p) => p.id !== skip).map((p) => `<button type="button" class="tag" style="background:var(--tag-${p.color})" data-act="${act}" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>`;
  const swatches = () => `<div class="swatches">${Array.from({ length: TAG_COUNT }, (_, i) => `<button type="button" style="background:var(--tag-${i + 1})" data-act="pick" data-c="${i + 1}" aria-pressed="${pick === i + 1}" aria-label="Farbe ${i + 1}"></button>`).join('')}</div>`;
  const cancel = btn('Abbrechen', 'close');
  const shiftTitle = () => `${label(ctx.key)} · ${CONFIG.shifts[ctx.j]}`;

  const sheets = {
    shift() {
      const w = state.days[ctx.key].s[ctx.j];
      if (!w) {
        const mine = me ? `<button type="button" class="row" data-act="set" data-id="${me}"><span>Ich übernehme</span>${tag(me)}</button><div class="label">Jemand anderen eintragen</div>` : '<div class="label">Wer übernimmt?</div>';
        open(title(shiftTitle()) + mine + chips('set', me) + cancel);
      } else {
        open(title(shiftTitle(), tag(w)) + btn('Person ändern', 'change') + btn('Schicht freigeben', 'free') + cancel);
      }
    },
    change() { open(title(shiftTitle()) + chips('set') + cancel); },
    day() {
      const d = state.days[ctx.key];
      if (d.closed) open(title(`${label(ctx.key)} · Geschlossen`) + btn('Termin wieder öffnen', 'reopen') + cancel);
      else open(title(`${label(ctx.key)} · Termin schließen`) + '<input class="field" id="reason" placeholder="Grund, z. B. Schulfest" autocomplete="off"><div class="gap"></div>' + btn('Termin schließen', 'closeday') + cancel);
    },
    me() { open(title('Wer bist du?') + chips('me') + btn('Personen verwalten', 'people', 'link') + cancel); },
    people() {
      pick = 1;
      const rows = state.people.map((p) => `<div class="row person">${tag(p.id)}<button type="button" class="dots" data-act="edit" data-id="${p.id}" aria-label="${esc(p.name)} bearbeiten">···</button></div>`).join('');
      open(title('Personen verwalten') + rows + '<div class="label">Person hinzufügen</div><input class="field" id="pname" placeholder="Name" autocomplete="off">' + swatches() + '<div class="gap"></div>' + btn('Hinzufügen', 'add') + btn('Fertig', 'close'));
    },
    edit() {
      const p = person(ctx.id); pick = p.color;
      open(title('Person bearbeiten', tag(p.id)) + `<input class="field" id="ename" value="${esc(p.name)}" autocomplete="off">` + swatches() + '<div class="gap"></div>' + btn('Speichern', 'saveperson') + btn('Entfernen', 'remove') + btn('Abbrechen', 'people'));
    },
    remove(err) {
      open(title('Person entfernen', tag(ctx.id)) + '<input class="field" id="pw" type="password" placeholder="Passwort" autocomplete="off">' + (err ? '<div class="error">Passwort stimmt nicht.</div>' : '') + '<div class="gap"></div>' + btn('Entfernen', 'confirmremove') + btn('Abbrechen', 'edit'));
    },
  };

  const actions = {
    close,
    set(b) { const d = state.days[ctx.key]; d.s[ctx.j] = b.dataset.id; if (d.freed) d.freed[ctx.j] = false; return true; },
    change: () => sheets.change(),
    free() { const d = state.days[ctx.key]; d.s[ctx.j] = null; d.freed = d.freed || [false, false]; d.freed[ctx.j] = true; return true; },
    closeday() { const d = state.days[ctx.key]; d.closed = $('reason').value.trim() || 'ohne Angabe'; d.s = [null, null]; return true; },
    reopen() { delete state.days[ctx.key].closed; return true; },
    me(b) { me = b.dataset.id; return true; },
    people: () => sheets.people(),
    edit(b) { if (b.dataset.id) ctx.id = b.dataset.id; sheets.edit(); },
    pick(b) { pick = +b.dataset.c; for (const s of b.parentNode.children) s.setAttribute('aria-pressed', s === b); },
    add() {
      const name = $('pname').value.trim();
      if (name) { state.people.push({ id: 'p' + Date.now().toString(36), name, color: pick }); save(); render(); }
      sheets.people();
    },
    saveperson() { const p = person(ctx.id); const n = $('ename').value.trim(); if (n) p.name = n; p.color = pick; save(); render(); sheets.people(); },
    remove: () => sheets.remove(),
    confirmremove() {
      if ($('pw').value !== CONFIG.adminPassword) { sheets.remove(true); return; }
      state.people = state.people.filter((p) => p.id !== ctx.id);
      for (const d of Object.values(state.days)) d.s = d.s.map((x) => (x === ctx.id ? null : x));
      if (me === ctx.id) me = null;
      save(); render(); sheets.people();
    },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.f) {
      filter = b.dataset.f;
      for (const x of $('nav').children) x.setAttribute('aria-pressed', x === b);
      render(); window.scrollTo({ top: 0 }); return;
    }
    if (b.dataset.month) { const m = b.dataset.month; folded.has(m) ? folded.delete(m) : folded.add(m); render(); return; }
    if (b.dataset.key) { ctx = { key: b.dataset.key, j: +b.dataset.j }; sheets.shift(); return; }
    if (b.dataset.day) { ctx = { key: b.dataset.day }; sheets.day(); return; }
    if (b.id === 'head') { sheets.me(); return; }
    const a = b.dataset.act;
    if (a && actions[a] && actions[a](b) === true) { save(); close(); render(); }
  });
  $('scrim').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  render();
})();
