const DAY = 864e5;
const MANUAL = ['Talking', 'Visit', 'Offer', 'Committed', 'Not a fit'];
const CLOSED = ['Committed', 'Not a fit'];
// read from mail: a coach reply that is a clear no, and the grad school's own application emails
const DECLINE = /not looking to add|roster is (completely )?full|(don.t|do not) have (any )?(available )?(roster )?(spots|room)|no (roster )?spots (available|left|open)|unable to (accommodate|recruit|offer)|best of luck (with|in) your search|(will|are) not (be )?(able to )?(recruit|offer|add)ing? you/i;
const GRADMAIL = [['Admitted', /you('ve| have) been admitted|offer of admission|congratulations[^.]{0,60}admi/i],
  ['Denied', /regret to inform|unable to offer you admission|not able to offer you admission/i],
  ['Applied', /application (has been |was )?(submitted|received)|received your (completed )?application|application is complete|thank you for (submitting|applying)/i],
  ['Started', /application started|started (an|your) application|starting (an|your) application/i]];
const GRADLABEL = { Admitted: 'Admitted', Denied: 'Not admitted', Applied: 'Application submitted', Started: 'Application started' };
const GRAD = ['', 'Planning', 'Applied', 'Admitted', 'Denied'];
let S = null, sortKey = 'rank', sortDir = 1, filterText = '', filterStage = '';
const openDraft = {};
let lastHash = null;

const $ = s => document.querySelector(s);
// marks: "51.48", "1:52.30" or "7.45" (meters). Field events and multis count up, everything else counts down.
const FIELD = /^(HJ|PV|LJ|TJ|SP|DT|HT|JT|WT|Hep|Dec|Pent|High|Pole|Long|Triple|Shot|Discus|Hammer|Jav|Weight)/i;
const EVENTS = ['60', '100', '200', '400', '800', '1500', 'Mile', '3000', '5000', '10000', '3000SC', '60H', '100H', '110H', '400H',
  'HJ', 'PV', 'LJ', 'TJ', 'SP', 'DT', 'HT', 'JT', 'WT', 'Pent', 'Hep', 'Dec'];
const ev = () => S.settings.event || '';
const up = (e = ev()) => FIELD.test(e);
// look: theme and accent live in this browser; index.html applies them before first paint
const ACCENTS = [['Gold', '#e8ae3a'], ['Track red', '#e0603a'], ['Blue', '#4f8fe8'], ['Green', '#3fb47a'], ['Purple', '#9b7be8'], ['Pink', '#e2669b']];
const accent = () => localStorage.accent || '#e8ae3a';
const dark = () => document.documentElement.dataset.theme !== 'light';
function applyLook() {
  const t = localStorage.theme || 'system', a = accent(), de = document.documentElement;
  de.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  de.style.setProperty('--accent', a);
  const [r, g, b] = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  de.style.setProperty('--on-accent', .2126 * r + .7152 * g + .0722 * b > .18 ? '#17130a' : '#fff'); // dark text on light accents
  const ic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${a}"/><g fill="none" stroke="${getComputedStyle(de).getPropertyValue('--on-accent').trim()}" stroke-width="1.5" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="7"/><rect x="4.75" y="7.75" width="14.5" height="8.5" rx="4.25"/><rect x="7.5" y="10.5" width="9" height="3" rx="1.5"/></g></svg>`;
  document.querySelector('link[rel=icon]').href = 'data:image/svg+xml,' + encodeURIComponent(ic);
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (!localStorage.theme || localStorage.theme === 'system') { applyLook(); if (S) render(); } });
applyLook();
const markVal = v => { const m = String(v ?? '').trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (m[1] ? +m[1] * 60 : 0) + +m[2] : null; };
const better = (a, b, e) => up(e) ? a > b : a < b;
const showMark = (v, e) => v == null ? '—' : up(e) ? String(+v.toFixed(2)) : clock(v);
const diff = (a, b) => Math.abs(a - b).toFixed(2);
// about six round steps between mn and mx
function niceTicks(mn, mx) {
  const st = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => (mx - mn) / s <= 6) || 2000;
  const lo = Math.floor(mn / st) * st, hi = Math.max(Math.ceil(mx / st) * st, lo + st);
  return { lo, hi, st, ticks: Array.from({ length: Math.round((hi - lo) / st) + 1 }, (_, i) => +(lo + i * st).toFixed(2)) };
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  schools: '<path d="M4 21V9l8-5 8 5v12"/><path d="M9 21v-6h6v6"/>',
  grad: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3.5 2.5 8.5 2.5 12 0v-5"/>',
  mail: '<rect x="3" y="5" width="18" height="14"/><path d="M3 7l9 6 9-6"/>',
  marks: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  calendar: '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
};
const icon = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;
const fmt = ts => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const ago = ts => { const d = Math.floor((Date.now() - ts) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1800); };

async function post(path, body = {}) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1' }, body: JSON.stringify(body) });
  if (!r.ok) { toast('Save failed: ' + (await r.text())); throw new Error(path); }
  await load();
}
let DL = { programs: {} }; // researched grad deadlines, see deadlines.json
fetch('/deadlines.json').then(r => r.ok ? r.json() : DL).then(d => { DL = d; if (S) render(); }).catch(() => {});
let RES = { results: [] }; // your race results (e.g. copied from TFRRS), see results.json
fetch('/results.json').then(r => r.ok ? r.json() : RES).then(d => { RES = d; for (const r of RES.results) r.secs ??= markVal(r.mark); if (S) { derive(); render(); } }).catch(() => {});
const dlFor = p => DL.programs[`${S.by[p.school_id]?.name}|${p.program}`];
async function load() {
  S = await (await fetch('/api/state')).json();
  derive();
  render();
}

// ---------- derived facts per school
function derive() {
  const mine = RES.results.filter(r => r.event === ev()).map(r => r.secs);
  if (mine.length) { // a better result in your event becomes the PR everywhere
    const b = up() ? Math.max(...mine) : Math.min(...mine), cur = markVal(S.settings.pr);
    if (cur == null || better(b, cur)) S.settings.pr = showMark(b);
  }
  S.pr = markVal(S.settings.pr);
  const cadence = +S.settings.cadence_days || 7, now = Date.now();
  const by = {};
  for (const s of S.schools) by[s.id] = Object.assign(s, { contacts: [], mail: [], other: [], logs: [], programs: [] });
  S.contacts.forEach(c => by[c.school_id]?.contacts.push(c));
  S.messages.forEach(m => by[m.school_id]?.[m.is_coach ? 'mail' : 'other'].push(m));
  S.logs.forEach(l => by[l.school_id]?.logs.push(l));
  S.programs.forEach(p => by[p.school_id]?.programs.push(p));
  S.by = by;
  for (const s of S.schools) {
    const outs = s.mail.filter(m => m.direction === 'out'), ins = s.mail.filter(m => m.direction === 'in');
    s.declined = DECLINE.test(ins.at(-1)?.body || '');
    s.auto = s.declined ? 'Not a fit' : ins.length ? 'Replied' : outs.length ? 'Emailed' : 'Not contacted';
    s.stageNow = s.stage || s.auto;
    s.unseen = ins.filter(m => !m.seen).length;
    s.lastOut = outs.at(-1)?.ts || 0;
    s.lastIn = ins.at(-1)?.ts || 0;
    s.lastLog = s.logs.filter(l => l.kind !== 'note').at(-1)?.ts || 0; // notes aren't contact with the coach
    s.lastActivity = Math.max(s.lastOut, s.lastIn, s.lastLog);
    s.followups = Math.max(0, outs.length - 1);
    s.needsReply = s.lastIn > s.lastOut && s.lastIn > s.lastLog && !CLOSED.includes(s.stageNow);
    const paused = s.snooze_until && new Date(s.snooze_until + 'T23:59') > now;
    s.dueAt = s.lastActivity + cadence * DAY;
    s.followDue = !!outs.length && !s.needsReply && !paused && !CLOSED.includes(s.stageNow) && now >= s.dueAt;
    s.paused = paused;
    const order = ['Admitted', 'Applied', 'Planning', 'Denied'];
    s.gradMail = null;
    for (const [st, re] of GRADMAIL) {
      const m = s.other.findLast(m => re.test(m.subject + ' ' + (m.body || '').slice(0, 400)));
      if (m) { s.gradMail = { status: st, m }; break; }
    }
    s.portal = null; // your application login, taken from the grad school's emails (skip tracking and unsubscribe links)
    if (s.gradMail) for (const m of [...s.other].reverse()) for (const u of (m.body || '').match(/https?:\/\/[^\s<>")\]]+/g) || []) {
      try { const x = new URL(u); if (!s.portal && /apply|engage|admission|login|account/i.test(x.hostname + x.pathname) && !/^(click|view|cloud|trk)\.|listserv|optout|unsubscribe|preferences/i.test(x.href))
        s.portal = x.origin + x.pathname + (x.search && !x.search.includes('=') ? x.search : ''); } catch {}
    }
    s.grad = order.find(st => s.programs.some(p => p.status === st)) || s.gradMail?.status || '';
    const near = x => S.pr && Math.abs(x - S.pr) / S.pr < .12;
    const mark = ins.map(m => ((m.body || '').match(/\b(?:\d{1,2}:)?\d{1,3}\.\d{1,2}\b/g) || []).map(markVal).find(near)).filter(Boolean).at(-1);
    s.mailTarget = mark ?? null; // a mark near your PR that a coach named; your own target_mark wins
    s.preferred = s.programs.find(p => p.use === 'Preferred');
  }
}

// every "Month D, YYYY" date in a program's deadline text, as {date, label}
function deadlines(p) {
  const r = dlFor(p);
  if (r) return r.dates.map(d => ({ date: new Date(d.date + 'T12:00').getTime(), label: d.label, kind: d.kind, assumed: r.year_assumed }));
  const txt = `${p.deadline_text || ''}. ${p.deadline_details || ''}`, out = [];
  for (const m of txt.matchAll(/(?:([A-Z][\w ]{0,40}?):\s*)?((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})/g)) {
    const d = new Date(m[2]);
    if (!isNaN(d)) out.push({ date: d.getTime(), label: (m[1] || '').trim() });
  }
  return out;
}

// ---------- drafts
const norm = t => t.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').toLowerCase();
function fill(text, s) {
  const c = coachFor(s);
  return text.replace(/\{coach\}/g, c ? c.name.trim().split(/\s+/).at(-1) : '[name]')
    .replace(/\{school\}/g, s.name).replace(/\{pr\}/g, S.settings.pr || '[PR]').replace(/\{name\}/g, S.settings.name || '[name]')
    .replace(/\{event\}/g, ev() || '[event]').replace(/\{term\}/g, S.settings.term || '[term]').replace(/\{home\}/g, S.settings.home_school || '[your school]')
    .replace(/\{major\}/g, s.preferred?.program || s.major || '[program]')
    .replace(/\{first\}/g, s.mail.find(m => m.direction === 'out') ? fmt(s.mail.find(m => m.direction === 'out').ts) : '[date]');
}
function coachFor(s) {
  const lastTo = s.mail.filter(m => m.direction === 'out').at(-1)?.to_addrs.split(', ')[0];
  return s.contacts.find(c => lastTo && c.email.toLowerCase() === lastTo) || s.contacts.find(c => c.email) || s.contacts[0];
}
function nextFollowup(s) {
  const sent = norm(s.mail.filter(m => m.direction === 'out').map(m => m.body).join(' '));
  const fu = TEMPLATES.filter(t => t.kind === 'followup');
  return fu.find(t => { const q = norm(fill(t.body, s)).split(/(?<=[.!?]) /).at(-1); return !sent.includes(q.slice(0, 60)); }) || fu[0];
}
function compose(t, s) {
  const coach = coachFor(s), name = coach ? `Coach ${coach.name.trim().split(/\s+/).at(-1)}` : 'Coach [name]';
  return `Hello ${name},\n\n${fill(t.body, s)}\n\n${fill(SIGNATURES[t.signature || 'short'], s)}`;
}
function gmailThread(id) { return `https://mail.google.com/mail/${S.settings.me ? '?authuser=' + encodeURIComponent(S.settings.me) : 'u/0/'}#all/${id}`; }
function gmailCompose(to, su) { return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(su)}`; }

// ---------- views
function render() {
  const view = (location.hash.slice(1) || 'today').split('/');
  const reply = S.schools.filter(s => s.needsReply).length, due = S.schools.filter(s => s.followDue).length;
  const g = S.gmail;
  const sync = !g.has_client ? 'Gmail not set up' : !g.connected ? 'Gmail not connected' : g.running ? (g.note || 'Syncing…')
    : g.error ? 'Sync problem' : g.last_sync ? `Synced ${new Date(g.last_sync * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Waiting to sync';
  const nv = (k, label, count = '', on = view[0] === k) => `<a href="#${k}" class="${on ? 'on' : ''}">${icon(k)}${label}<span class="count">${count || ''}</span></a>`;
  $('#nav').innerHTML = `<div class="brand"><span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="7"/><rect x="4.75" y="7.75" width="14.5" height="8.5" rx="4.25"/><rect x="7.5" y="10.5" width="9" height="3" rx="1.5"/></svg></span><div>Recruiting${S.demo ? ' <span class="pill">Demo</span>' : ''}<span>${S.pr == null ? 'Set up in Settings' : `${esc(ev())} PR ${esc(S.settings.pr)}`}</span></div></div>
    <button class="search" data-cmdk>${icon('search')}Search<kbd>Ctrl K</kbd></button>
    ${nv('today', 'Today', reply + due)}${nv('schools', 'Schools', S.schools.length, view[0] === 'schools' || view[0] === 'school')}
    ${nv('grad', 'College apps', S.schools.filter(s => s.gradMail || s.programs.some(p => p.status)).length)}
    ${nv('mail', 'Mail', S.messages.filter(m => m.is_coach && m.direction === 'in' && !m.seen).length)}
    ${nv('marks', 'Marks')}${nv('map', 'Map')}${nv('calendar', 'Calendar')}${nv('settings', 'Settings')}
    <div class="foot"><a class="sync ${g.error || !g.connected ? 'err' : ''}" href="#settings">${esc(sync)}</a>
    <button class="theme" data-theme-toggle title="Switch to ${dark() ? 'light' : 'dark'} mode" aria-label="Switch to ${dark() ? 'light' : 'dark'} mode">${icon(dark() ? 'sun' : 'moon')}</button></div>`;
  $('#schoolnames').innerHTML = S.schools.map(s => `<option value="${esc(s.name)}">`).join('');
  const v = !S.settings.name ? settings : { today, schools, school: () => school(+view[1]), grad, mail, marks, map, calendar: () => calendar(view[1]), settings }[view[0]] || today;
  $('#view').innerHTML = v();
  if (location.hash !== lastHash) { if (lastHash !== null) scrollTo(0, 0); lastHash = location.hash; }
  if (view[0] === 'school') schoolOpened(+view[1]);
}

function row(s, right, extra = '') {
  return `<div class="row"><div><a class="name" href="#school/${s.id}">${esc(s.name)}</a><div class="meta">#${s.rank} · ${esc(s.conference)}</div></div>
    <div>${extra}</div><div>${right}</div></div>`;
}
function section(title, note, items) {
  return `<h2>${title} <span class="muted">${note}</span></h2><div class="list">${items.length ? items.join('') : '<div class="empty">Nothing here</div>'}</div>`;
}

// ---------- grad deadlines shared by Today, College apps and Calendar
function allDeadlines() { // every parsed deadline for preferred programs and ones you're working on
  const out = [];
  for (const s of S.schools) for (const p of s.programs) {
    if (!(p.use === 'Preferred' || p.status === 'Planning') || ['Applied', 'Admitted', 'Denied'].includes(p.status)) continue;
    for (const d of deadlines(p)) out.push({ s, p, ...d });
  }
  return out;
}
const nextDeadline = p => deadlines(p).filter(d => d.date >= Date.now() - DAY).sort((a, b) => a.date - b.date)[0];
const stat = (label, n, note = '', cls = '') => `<div class="stat ${cls}"><span>${label}</span><b>${n}</b>${note ? `<span>${note}</span>` : ''}</div>`;
const open = s => `<a href="#school/${s.id}"><button>Open</button></a>`;

function today() {
  const sc = S.schools, now = Date.now(), items = [];
  const add = (rank, ts, s, tag, detail, action) => items.push({ rank, ts, html: row(s, action, `${tag} ${detail}`) });
  for (const s of sc) {
    if (s.needsReply) {
      const m = s.mail.filter(m => m.direction === 'in').at(-1);
      add(0, -m.ts, s, `<span class="pill hot">Reply</span>${s.unseen ? ' <span class="pill new">New</span>' : ''}`,
        `<span class="meta">${esc(m.from_name || m.from_addr)} · ${fmt(m.ts)}</span><div class="snip">${esc(m.body || m.snippet)}</div>`, open(s));
    }
    if (s.waiting_on && !CLOSED.includes(s.stageNow)) add(1, 0, s, '<span class="pill hot">They’re waiting</span>', esc(s.waiting_on), open(s));
    if (s.followDue) add(3, s.lastActivity, s, '<span class="pill due">Follow up</span>',
      `<span class="meta">Last contact ${ago(s.lastActivity)} · ${s.followups} follow-up${s.followups === 1 ? '' : 's'} sent · ${esc(s.stageNow)}</span>`,
      `<button data-draft="${s.id}">Draft follow-up</button>`);
    if (s.auto === 'Not contacted' && !s.stage) add(5, s.rank, s, '<span class="pill">First email</span>', '<span class="meta">No email found yet</span>',
      `<button data-draft="${s.id}" data-tpl="First email (full intro)">Draft first email</button>`);
  }
  const seen = new Set();
  for (const d of allDeadlines().filter(d => d.date >= now - DAY && d.date < now + 75 * DAY).sort((a, b) => a.date - b.date)) {
    if (seen.has(d.p.id)) continue; // only each program's next deadline
    seen.add(d.p.id);
    const soon = d.date < now + 21 * DAY;
    add(soon ? 2 : 4, d.date, d.s, `<span class="pill ${soon ? 'due' : ''}">App deadline ${fmt(d.date)}</span>`,
      `${esc(d.p.program)}${d.label ? ` <span class="meta">· ${esc(d.label)}</span>` : ''}`, '<a href="#grad"><button>College apps</button></a>');
  }
  items.sort((a, b) => a.rank - b.rank || a.ts - b.ts);
  const n = r => items.filter(i => i.rank === r).length;
  const emailed = sc.filter(s => s.auto !== 'Not contacted').length, replied = sc.filter(s => s.mail.some(m => m.direction === 'in')).length;
  return `<h1>Today</h1><p class="sub">${emailed} of ${sc.length} schools emailed · ${replied} replied · ${sc.filter(s => s.stageNow === 'Talking').length} talking · ${sc.filter(s => s.stageNow === 'Not a fit').length} said no</p>
    <div class="stats">${stat('Replies to answer', n(0), '', 'key')}${stat('Coaches waiting on you', n(1))}${stat('Follow-ups due', n(3))}${stat('App deadlines, 75 days', n(2) + n(4), n(2) ? `${n(2)} within 3 weeks` : '')}</div>
    ${funnel()}
    <h2>To do <span class="muted">most urgent first</span></h2>
    <div class="list">${items.map(i => i.html).join('') || '<div class="empty">All caught up</div>'}</div>`;
}

// ---------- recruiting funnel, all read from mail and stages
function funnel() {
  const sc = S.schools, has = (s, d) => s.mail.some(m => m.direction === d);
  const talking = s => ['Talking', 'Visit', 'Offer', 'Committed'].includes(s.stageNow);
  const steps = [['Schools', sc.length], ['Emailed', sc.filter(s => has(s, 'out')).length], ['Replied', sc.filter(s => has(s, 'in')).length],
    ['Talking', sc.filter(talking).length], ['Offer', sc.filter(s => ['Offer', 'Committed'].includes(s.stageNow)).length]];
  const bars = steps.map(([label, n], i) => { const w = Math.max(n / (steps[0][1] || 1) * 100, n ? 3 : 0); return `<div class="fstep ${label === 'Talking' ? 'lead' : ''}"><span class="muted">${label}</span>
    <span class="bar"><i style="width:${w}%"></i><b style="left:${w < 15 ? `calc(${w}% + 8px)` : '10px'}">${n}</b></span>
    <span class="rate">${i > 1 ? `${steps[i - 1][1] ? Math.round(n / steps[i - 1][1] * 100) : 0}%` : ''}</span></div>`; }).join('');
  const waits = sc.map(s => { const o = s.mail.find(m => m.direction === 'out'), r = o && s.mail.find(m => m.direction === 'in' && m.ts > o.ts); return r ? (r.ts - o.ts) / DAY : null; })
    .filter(d => d != null).sort((a, b) => a - b);
  const median = waits.length ? waits[Math.floor(waits.length / 2)] : null;
  const confs = Object.entries(Object.groupBy(sc.filter(s => has(s, 'out')), s => s.conference))
    .map(([c, l]) => ({ c, sent: l.length, rep: l.filter(s => has(s, 'in')).length })).sort((a, b) => b.rep / b.sent - a.rep / a.sent || b.sent - a.sent);
  return `<div class="split"><div class="card"><h3>Recruiting funnel <span class="faint">· share of the step before</span></h3><div class="funnel">${bars}</div></div>
    <div class="card"><h3>Reply rate by conference</h3>${confs.map((x, i) => `<div class="conf ${i === 0 ? 'top' : ''}"><span>${esc(x.c)}</span>
      <span class="thin"><i style="width:${x.rep / x.sent * 100}%"></i></span><span class="num small muted" style="text-align:right">${x.rep}/${x.sent}</span></div>`).join('')}
      <p class="small muted" style="margin:12px 0 0">Coaches take a median of <span class="num">${median == null ? '—' : median < 1 ? '<1' : Math.round(median)}</span> day${Math.round(median) === 1 ? '' : 's'} to reply to a first email</p></div></div>`;
}

// ---------- grad applications
let gradAll = false, gradQ = '';
function grad() {
  const now = Date.now();
  const apps = S.schools.filter(s => s.gradMail || s.programs.some(p => p.status)).sort((a, b) => a.rank - b.rank);
  const appRows = apps.map(s => {
    const g = s.gradMail, picked = s.programs.filter(p => p.status);
    const status = g ? `<span class="pill ${g.status === 'Admitted' ? 'good' : g.status === 'Denied' ? 'hot' : ''}">${GRADLABEL[g.status]}</span> <span class="meta">${fmt(g.m.ts)} · ${esc(g.m.subject)}</span>` : '';
    const progs = picked.map(p => `<div class="small">${esc(p.program)}: ${esc(p.status)}</div>`).join('');
    const actions = `<span class="acts">${s.portal ? `<a href="${esc(s.portal)}" target="_blank" rel="noopener"><button class="primary">Open application</button></a>` : ''}
      ${g ? `<a href="${gmailThread(g.m.thread_id)}" target="_blank" rel="noopener"><button>Email</button></a>` : ''}</span>`;
    return row(s, actions, status + progs);
  });
  const q = gradQ.toLowerCase();
  const progs = S.programs.map(p => ({ p, s: S.by[p.school_id], next: nextDeadline(p) }))
    .filter(({ p, s }) => s && (gradAll || p.use === 'Preferred' || p.status) && (!q || `${s.name} ${p.program}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.next?.date ?? 9e15) - (b.next?.date ?? 9e15) || a.s.rank - b.s.rank);
  const trs = progs.map(({ p, s, next }) => `<tr><td><a href="#school/${s.id}">${esc(s.name)}</a></td>
    <td><a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.program)}</a>${gradAll && p.use === 'Preferred' ? ' <span class="pill good">Preferred</span>' : ''}</td>
    <td>${next ? `<span class="num ${next.date < now + 21 * DAY ? 'due' : ''}">${fmt(next.date)}</span>${next.label ? `<div class="small muted">${esc(next.label)}</div>` : ''}` : `<span class="small muted">${esc(p.deadline_text) || '—'}</span>`}</td>
    <td class="small muted">${dlInfo(p)}</td><td class="small muted">${esc(p.assessment)}</td>
    <td><select data-prog="${p.id}" aria-label="Status for ${esc(p.program)}">${GRAD.map(g => `<option value="${g}" ${p.status === g ? 'selected' : ''}>${g || '—'}</option>`).join('')}</select></td></tr>`).join('');
  const dated = S.programs.filter(p => (gradAll || p.use === 'Preferred') && nextDeadline(p)).length;
  return `<h1>College applications</h1><p class="sub">Status comes from the schools’ own admissions emails. Pick a status by hand only to override it.</p>
    <h2>Your applications <span class="muted">${apps.length}</span></h2>
    <div class="list">${appRows.join('') || '<div class="empty">No application emails yet</div>'}</div>
    <h2>${gradAll ? 'All programs' : 'Preferred programs'} <span class="muted">${progs.length} · ${dated} with an upcoming date · deadlines checked ${DL.checked ? fmt(new Date(DL.checked + 'T12:00')) : '—'}</span></h2>
    <div class="filters"><input id="gq" placeholder="Search school or program" value="${esc(gradQ)}" aria-label="Search programs">
      <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="gradall" ${gradAll ? 'checked' : ''}> Show all ${S.programs.length} programs</label></div>
    <div class="tablewrap"><table class="plain"><thead><tr><th>School</th><th>Program</th><th>Next deadline</th><th>All dates</th><th>Odds</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table></div>`;
}

function dlInfo(p) {
  const r = dlFor(p);
  if (!r) return esc(p.deadline_status);
  const now = Date.now(), ds = deadlines(p), fin = ds.find(d => d.kind === 'final');
  const list = ds.map(d => `<div class="${d.date < now ? 'faint' : ''}"><span class="num">${fmt(d.date)}</span> ${esc(d.label)}${d.date < now ? ' (passed)' : ''}</div>`).join('');
  return `${list || '<div>No date posted</div>'}${r.year_assumed ? '<div class="due">Year assumed from a yearly date</div>' : ''}${r.note ? `<div>${esc(r.note)}</div>` : ''}
    ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Deadline page</a>` : ''}`;
}

// ---------- all mail
let mailF = 'coach', mailQ = '';
const MAILF = {
  coach: ['All coach mail', m => m.is_coach], in: ['Coach replies', m => m.is_coach && m.direction === 'in'], out: ['Sent by you', m => m.direction === 'out'],
  no: ['Said no', m => m.is_coach && m.direction === 'in' && DECLINE.test(m.body || '')], other: ['Other school mail', m => !m.is_coach],
};
function mail() {
  const q = mailQ.toLowerCase();
  const list = S.messages.filter(MAILF[mailF][1]).filter(m => !q || `${S.by[m.school_id]?.name} ${m.from_name} ${m.from_addr} ${m.subject} ${m.body}`.toLowerCase().includes(q)).reverse();
  const items = list.slice(0, 300).map(m => {
    const s = S.by[m.school_id], who = m.direction === 'out' ? `To ${m.to_addrs.split(', ')[0]}` : (m.from_name || m.from_addr);
    return `<li class="${m.direction === 'in' && m.is_coach ? 'in' : ''}"><div class="mrow">
      <span class="num faint">${fmt(m.ts)}</span><a class="name" href="#school/${s?.id}">${esc(s?.name)}</a>
      <span class="who">${esc(who)}${m.direction === 'in' && m.is_coach && !m.seen ? ' <span class="pill new">New</span>' : ''}</span>
      <a class="small" href="${gmailThread(m.thread_id)}" target="_blank" rel="noopener">Gmail</a></div>
      <div class="subj">${esc(m.subject)}</div><div class="body mailbody clamp" data-expand>${esc(m.body || m.snippet)}</div></li>`;
  }).join('');
  return `<h1>Mail</h1><p class="sub">${S.messages.length} emails since August · click an email to expand it</p>
    <div class="filters"><span class="chips">${Object.entries(MAILF).map(([k, [t, f]]) => `<button data-mailf="${k}" class="${mailF === k ? 'on' : ''}">${t} <span class="faint num">${S.messages.filter(f).length}</span></button>`).join('')}</span>
      <input id="mq" placeholder="Search mail" value="${esc(mailQ)}" aria-label="Search mail" style="flex:1 1 200px"></div>
    <ul class="tl list">${items || '<li class="muted">No emails match</li>'}</ul>${list.length > 300 ? `<p class="small muted">Showing the newest 300 of ${list.length}</p>` : ''}`;
}

// ---------- marks
function marks() {
  const pr = S.pr, U = up(), term = S.settings.term || 'next season';
  if (pr == null) return `<h1>Marks</h1><p class="sub">Add your event and PR in <a href="#settings">Settings</a> to compare yourself with each team.</p>${races()}`;
  const rows = S.schools.filter(s => !CLOSED.includes(s.stageNow)).map(s => ({ s, now: markVal(s.roster_best), fall: markVal(s.fall_best), tgt: s.target_mark ?? s.mailTarget }))
    .filter(r => r.fall || r.now || r.tgt).sort((a, b) => ((b.tgt ?? b.fall ?? b.now) - (a.tgt ?? a.fall ?? a.now)) * (U ? -1 : 1));
  const vals = rows.flatMap(r => [r.now, r.fall, r.tgt]).filter(Boolean).concat(pr);
  const { lo, hi, ticks } = niceTicks(Math.min(...vals), Math.max(...vals)), x = v => ((v - lo) / (hi - lo) * 100).toFixed(2) + '%';
  const grid = ticks.map(t => `<i class="tick" style="left:${x(t)}"></i>`).join('') + `<i class="prline" style="left:${x(pr)}"></i>`;
  const lead = rows.filter(r => r.fall && better(pr, r.fall)).length, targets = rows.filter(r => r.tgt).sort((a, b) => (b.tgt - a.tgt) * (U ? -1 : 1));
  const toGo = t => better(pr, t) || pr === t ? 'target met' : `${diff(pr, t)} to target`;
  const gap = r => r.tgt ? toGo(r.tgt) : r.fall ? `${diff(pr, r.fall)} ${better(pr, r.fall) ? 'ahead' : 'behind'}` : `${diff(pr, r.now)} ${better(pr, r.now) ? 'ahead' : 'behind'} now`;
  const chart = rows.map((r, i) => `<a class="mk" href="#school/${r.s.id}"><span class="ln">${i + 1}</span><span class="nm">${esc(r.s.name)}</span><span class="track">${grid}
      ${r.now ? `<i class="d now" style="left:${x(r.now)}" data-tip="${esc(r.s.name)} · team best now ${showMark(r.now)}"></i>` : ''}
      ${r.fall ? `<i class="d fall" style="left:${x(r.fall)}" data-tip="${esc(r.s.name)} · best returning ${esc(term)} ${showMark(r.fall)}"></i>` : ''}
      ${r.tgt ? `<i class="d tgt" style="left:${x(r.tgt)}" data-tip="${esc(r.s.name)} · coach’s target ${showMark(+r.tgt)}"></i>` : ''}</span>
      <span class="num small ${r.tgt || (r.fall && better(pr, r.fall)) ? '' : 'muted'}">${gap(r)}</span></a>`).join('');
  const confs = S.conferences.map(c => `<tr><td>${esc(c.name)}</td><td class="num">${esc(c.eighth)}</td><td class="num">${esc(c.slowest_prelim)}</td><td class="num">${esc(c.place)}</td><td class="small muted">${esc(c.outlook)}</td></tr>`).join('');
  return `<h1>Marks</h1><p class="sub">Your PR against each team’s ${esc(ev())} group and what coaches have asked for</p>
    <div class="stats">${stat('Your PR', showMark(pr))}${stat('Teams where you’d be the best returner', lead, `of ${rows.filter(r => r.fall).length} with roster data`)}
      ${stat('Closest coach target', targets[0] ? showMark(+targets[0].tgt) : '—', targets[0] ? `${esc(targets[0].s.name)} · ${toGo(targets[0].tgt)}` : '')}
      ${stat('Coach targets known', targets.length)}</div>
    ${races()}
    <h2>Where you fit <span class="muted">open schools, easiest spots first</span></h2>
    ${rows.length ? `<div class="card markchart"><div class="legend small muted"><span><i class="d fall"></i> Best returning ${esc(term)}</span><span><i class="d now"></i> Team best now</span>
      <span><i class="d tgt"></i> Coach’s target</span><span><i class="prkey"></i> Your PR</span><span style="margin-left:auto">${U ? '← shorter · farther →' : '← faster · slower →'}</span></div>
      <div class="mk axis"><span></span><span></span><span class="track">${ticks.map(t => `<span class="num faint" style="left:${x(t)}">${showMark(t).replace(/\.00$/, '')}</span>`).join('')}</span><span></span></div>
      ${chart}</div>` : '<p class="muted">Add team bests or coach targets on a school’s page to see where you fit.</p>'}
    ${confs ? `<h2>Conference finals</h2>
    <div class="tablewrap"><table class="plain"><thead><tr><th>Conference</th><th>8th in final</th><th>Slowest finalist prelim</th><th>Your place at ${showMark(pr)}</th><th>Outlook</th></tr></thead><tbody>${confs}</tbody></table></div>` : ''}`;
}

// ---------- race results from TFRRS
let resEv = '';
const clock = v => v >= 60 ? `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}` : v.toFixed(2);
function races() {
  const all = RES.results;
  if (!all.length) return '';
  const evs = [...new Set(all.map(r => r.event))].sort((a, b) => (a === ev() ? -1 : b === ev() ? 1 : a.localeCompare(b, 'en', { numeric: true })));
  if (!evs.includes(resEv)) resEv = evs[0];
  const U = up(resEv), pts = all.filter(r => r.event === resEv).map(r => ({ ...r, t: new Date(r.date + 'T12:00').getTime() })).sort((a, b) => a.t - b.t);
  const best = U ? Math.max(...pts.map(p => p.secs)) : Math.min(...pts.map(p => p.secs)), pr = pts.find(p => p.secs === best);
  const W = 900, H = 260, L = 56, R = 24, T = 20, B = 32;
  // races evenly spaced and grouped by season, so the off-season doesn't stretch the line
  const season = t => { const d = new Date(t), m = d.getMonth(); return m === 11 || m < 2 ? `${d.getFullYear() + (m === 11 ? 1 : 0)} indoor` : `${d.getFullYear()} outdoor`; };
  pts.forEach((p, i) => { p.season = season(p.t); p.i = i; });
  const { lo, hi, ticks } = niceTicks(Math.min(...pts.map(p => p.secs)), Math.max(...pts.map(p => p.secs)));
  const X = t => L + 24 + (pts.length < 2 ? .5 : t / (pts.length - 1)) * (W - L - R - 48), Y = v => T + (U ? hi - v : v - lo) / (hi - lo) * (H - T - B); // better is higher
  const grid = [];
  for (const v of ticks) grid.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${showMark(v, resEv).replace(/\.00$/, '')}</text>`);
  const groups = Object.values(Object.groupBy(pts, p => p.season));
  groups.forEach((g, k) => {
    if (k) { const x = (X(g[0].i) + X(g[0].i - 1)) / 2; grid.push(`<line class="grid" x1="${x}" x2="${x}" y1="${T}" y2="${H - B}"/>`); }
    grid.push(`<text x="${(X(g[0].i) + X(g.at(-1).i)) / 2}" y="${H - 10}" text-anchor="middle">${g[0].season}</text>`);
  });
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.secs).toFixed(1)}`).join('');
  const dots = pts.map(p => `<g data-tip="${p.mark}${p === pr ? ' · PR' : ''} · ${esc(p.meet)} · ${fmt(p.t)} ${new Date(p.t).getFullYear()}${p.place ? ' · ' + esc(p.place) : ''}"><circle class="hit" cx="${X(p.i)}" cy="${Y(p.secs)}" r="14"/><circle class="pt ${p === pr ? 'pr' : ''}" cx="${X(p.i)}" cy="${Y(p.secs)}" r="${p === pr ? 6 : 4.5}"/></g>`).join('');
  const lx = X(pr.i), anchor = lx > W - 220 ? 'end' : 'start';
  const rows = [...pts].reverse().map(p => `<tr class="${p === pr ? 'pr' : ''}"><td class="num muted">${fmt(p.t)} ${new Date(p.t).getFullYear()}</td><td>${esc(p.meet)}</td>
    <td><span class="num">${p.mark}</span>${p === pr ? ' <span class="pill hot">PR</span>' : ''}</td><td class="muted">${esc(p.place)}</td></tr>`).join('');
  return `<h2>Race results <span class="muted">${all.length} results${RES.checked ? ` · checked ${fmt(new Date(RES.checked + 'T12:00'))}` : ''}${RES.source ? ` · <a href="${esc(RES.source)}" target="_blank" rel="noopener">Profile</a>` : ''}</span></h2>
    <div class="card prog-chart"><div class="filters" style="margin:0 0 8px;align-items:center"><span class="chips">${evs.map(e => `<button data-resev="${e}" class="${e === resEv ? 'on' : ''}">${e}</button>`).join('')}</span>
      <span class="small muted" style="margin-left:auto">${pts.length} races · best <span class="num" style="color:var(--accent)">${pr.mark}</span> at ${esc(pr.meet)}, ${fmt(pr.t)} ${new Date(pr.t).getFullYear()}</span></div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${resEv} times over time">${grid.join('')}
        <line class="prl" x1="${L}" x2="${W - R}" y1="${Y(best)}" y2="${Y(best)}"/>
        <path class="ln" d="${line}"/>${dots}
        <text class="tl2" x="${lx + (anchor === 'end' ? -10 : 10)}" y="${Y(best) - 8}" text-anchor="${anchor}">PR ${pr.mark}</text></svg></div>
    <details class="card" style="padding:0"><summary style="padding:12px 16px;cursor:pointer" class="small muted">All ${resEv} results</summary>
      <table class="plain"><thead><tr><th>Date</th><th>Meet</th><th>Mark</th><th>Place</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}

// ---------- map
// campus locations (lat, lon) for common schools; a school's own lat/lon wins
const GEO = { Colorado: [40.007, -105.266], Pittsburgh: [40.444, -79.953], 'Iowa State': [42.026, -93.648], Rutgers: [40.5, -74.447],
  Cincinnati: [39.132, -84.515], Minnesota: [44.974, -93.228], Michigan: [42.278, -83.738], Houston: [29.72, -95.342], 'Oklahoma State': [36.127, -97.073],
  'Georgia Tech': [33.776, -84.398], Iowa: [41.661, -91.536], Kansas: [38.954, -95.255], Wisconsin: [43.076, -89.412], Illinois: [40.102, -88.227],
  Baylor: [31.547, -97.114], 'Notre Dame': [41.703, -86.239], Virginia: [38.034, -78.508], 'Ohio State': [40.007, -83.03], Maryland: [38.986, -76.943],
  Washington: [47.655, -122.308], California: [37.872, -122.259], Stanford: [37.427, -122.17], 'NC State': [35.785, -78.682], Clemson: [34.678, -82.837],
  'Penn State': [40.798, -77.86], 'Kansas State': [39.191, -96.581], 'Miss State': [33.455, -88.789], Missouri: [38.94, -92.328], 'North Carolina': [35.905, -79.047],
  Nebraska: [40.82, -96.7], 'Arizona State': [33.424, -111.928], 'Boston College': [42.336, -71.169], Louisville: [38.212, -85.758], Oklahoma: [35.206, -97.445],
  'Ole Miss': [34.365, -89.538], Purdue: [40.424, -86.921], 'South Carolina': [33.996, -81.027], 'Wake Forest': [36.135, -80.277], 'Miami (Fla.)': [25.722, -80.279],
  'Michigan State': [42.725, -84.481], 'Virginia Tech': [37.228, -80.423], Arizona: [32.232, -110.951], UCLA: [34.069, -118.445], Indiana: [39.168, -86.523],
  'Texas Tech': [33.584, -101.875], TCU: [32.71, -97.363], Kentucky: [38.031, -84.504], Syracuse: [43.038, -76.134], Alabama: [33.214, -87.539], Duke: [36.001, -78.938],
  BYU: [40.252, -111.649], USC: [34.022, -118.285], LSU: [30.413, -91.18], Florida: [29.644, -82.355], Texas: [30.285, -97.734], Auburn: [32.603, -85.487],
  'Texas A&M': [30.619, -96.339], Arkansas: [36.068, -94.175], 'Florida State': [30.442, -84.298], Georgia: [33.948, -83.377], Oregon: [44.045, -123.072], Tennessee: [35.951, -83.93] };
// rough outline of the lower 48 as [lon, lat]; only used to place the dot grid
const US = [[-124.7, 48.4], [-124.1, 46.9], [-123.9, 45.5], [-124.1, 44], [-124.5, 42.8], [-124.2, 41.8], [-124.4, 40.4], [-123.8, 39.7], [-123, 38], [-122.5, 37.7],
  [-121.9, 36.6], [-121.3, 35.6], [-120.6, 34.6], [-119.2, 34.2], [-118.5, 34], [-117.9, 33.6], [-117.1, 32.5], [-114.7, 32.7], [-111.1, 31.33], [-108.2, 31.33],
  [-108.2, 31.78], [-106.5, 31.78], [-105, 30.7], [-104.4, 29.6], [-103.1, 29], [-102.4, 29.8], [-101.4, 29.8], [-100.3, 28.3], [-99.5, 27.5], [-99.1, 26.4],
  [-97.4, 25.9], [-97.2, 27], [-97.4, 27.8], [-96.6, 28.6], [-95, 29.3], [-93.8, 29.7], [-92, 29.6], [-90.9, 29.1], [-89.4, 29], [-89.6, 30.2], [-88.1, 30.4],
  [-86.5, 30.4], [-85.3, 29.7], [-84, 30.1], [-83, 29.1], [-82.6, 27.8], [-81.8, 26.1], [-81.1, 25.2], [-80.4, 25.2], [-80, 26.7], [-80.6, 28.4], [-81.3, 30],
  [-81.4, 31], [-80.9, 32], [-79.2, 33.2], [-78, 33.9], [-76.6, 34.7], [-75.5, 35.2], [-75.9, 36.6], [-75.9, 37.1], [-75.2, 38], [-75.1, 38.8], [-74.9, 38.9],
  [-74, 39.8], [-74, 40.5], [-73.7, 40.9], [-72, 41.3], [-71, 41.5], [-70, 41.7], [-70.6, 42.6], [-70.7, 43.1], [-70, 43.8], [-68.5, 44.3], [-67, 44.8],
  [-67.8, 47.1], [-69.2, 47.4], [-70, 46.7], [-71.5, 45], [-74.7, 45], [-76.3, 44.2], [-79, 43.3], [-79, 42.9], [-80.5, 42.1], [-83.4, 41.7], [-82.5, 42.6],
  [-82.4, 43], [-82.5, 43.6], [-82.9, 44], [-83.9, 43.6], [-83.3, 44.3], [-83.4, 45], [-84.7, 45.8], [-85.6, 45.2], [-86.3, 44.2], [-86.5, 43], [-86.3, 42.2],
  [-87, 41.7], [-87.6, 41.9], [-87.8, 42.5], [-87.9, 43.4], [-87.5, 44.5], [-87.6, 45.1], [-86.8, 45.8], [-85.5, 46], [-84.7, 46], [-84.4, 46.5], [-85, 46.8],
  [-86.6, 46.4], [-88, 47.4], [-89.6, 46.8], [-92.1, 46.7], [-89.6, 48], [-91, 48.2], [-93.5, 48.6], [-95.2, 49], [-123.3, 49], [-123.2, 48.2]];
const proj = (lat, lon) => { // Albers equal-area, the usual US map projection
  const r = Math.PI / 180, p1 = 29.5 * r, p2 = 45.5 * r, n = (Math.sin(p1) + Math.sin(p2)) / 2, C = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  const rho = f => Math.sqrt(C - 2 * n * Math.sin(f)) / n, th = n * (lon + 96) * r, r0 = rho(37.5 * r), rr = rho(lat * r);
  return [470 + 1000 * rr * Math.sin(th), 300 - 1000 * (r0 - rr * Math.cos(th))];
};
let LAND = null;
function land() {
  if (LAND) return LAND;
  const poly = US.map(([lo, la]) => proj(la, lo)), inside = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const dots = [];
  for (let y = 0; y < 600; y += 9) for (let x = 0; x < 960; x += 9) if (inside(x, y)) dots.push(`<circle class="land" cx="${x}" cy="${y}" r="1.6"/>`);
  return LAND = dots.join('');
}
// filled = a conversation exists, hollow = none; shape keeps "replied" and "said no" apart for red-green colorblind readers
const MAPK = [['talk', 'Talking or further', 'var(--accent)', s => ['Talking', 'Visit', 'Offer', 'Committed'].includes(s.stageNow)],
  ['rep', 'Replied', 'var(--good)', s => s.stageNow === 'Replied'], ['em', 'Emailed, no reply yet', 'var(--pin-em)', s => s.stageNow === 'Emailed'],
  ['no', 'Said no or not a fit', 'var(--bad)', s => s.stageNow === 'Not a fit', 1], ['nc', 'Not contacted', 'var(--pin-nc)', s => s.stageNow === 'Not contacted', 1]];
let mapF = '';
const where = s => s.lat != null && s.lon != null ? [s.lat, s.lon] : GEO[s.name];
function map() {
  const kind = s => MAPK.find(k => k[3](s)) || MAPK[2];
  const sc = S.schools.filter(where).sort((a, b) => MAPK.indexOf(kind(b)) - MAPK.indexOf(kind(a))); // warmest drawn last, on top
  const pins = sc.map(s => { const [x, y] = proj(...where(s)), k = kind(s), dim = mapF && mapF !== k[0];
    return `<a href="#school/${s.id}" aria-label="${esc(s.name)}, ${esc(s.stageNow)}" data-tip="${esc(s.name)} · ${esc(s.stageNow)}" style="opacity:${dim ? .15 : 1}"><circle class="hit" cx="${x}" cy="${y}" r="11"/>${k[4]
      ? `<circle class="s" cx="${x}" cy="${y}" r="4.5" style="fill:var(--surface);stroke:${k[2]}" stroke-width="2"/>`
      : `<circle class="s" cx="${x}" cy="${y}" r="5" style="fill:${k[2]};stroke:var(--surface)" stroke-width="2"/>`}</a>`; }).join('');
  const labels = sc.filter(s => ['talk', 'rep'].includes(kind(s)[0]) && (!mapF || mapF === kind(s)[0])).map(s => { const [x, y] = proj(...where(s)); return `<text x="${x + 8}" y="${y + 4}">${esc(s.name)}</text>`; }).join('');
  const hl = S.settings.home_lat ? [+S.settings.home_lat, +S.settings.home_lon] : GEO[S.settings.home_school], [hx, hy] = hl ? proj(...hl) : [];
  const home = !hl ? '' : `<circle cx="${hx}" cy="${hy}" r="9" style="fill:none;stroke:var(--ink)" stroke-width="1.5"/><circle cx="${hx}" cy="${hy}" r="2.5" style="fill:var(--ink)"/><text x="${hx + 12}" y="${hy + 16}" style="fill:var(--ink)">${esc(S.settings.home_school || 'Home')}</text>`;
  const missing = S.schools.length - sc.length;
  const pick = mapF ? sc.filter(s => kind(s)[0] === mapF).sort((a, b) => a.rank - b.rank) : [];
  return `<h1>Map</h1><p class="sub">Every school on your list, colored by where things stand. Click a dot to open the school.${missing ? ` ${missing} school${missing === 1 ? ' has' : 's have'} no location yet: add one on the school’s page.` : ''}</p>
    <div class="mapwrap"><div class="card map"><svg viewBox="0 30 960 560" role="img" aria-label="Map of schools">${land()}${home}${pins}${labels}</svg></div>
    <div><div class="key">${MAPK.map(([k, label, color, , k4]) => `<button data-mapf="${k}" class="${mapF === k ? 'on' : ''}"><span class="dot ${k4 ? 'ring' : ''}" style="background:${color};border-color:${color}"></span>${label}<span class="num faint">${S.schools.filter(s => kind(s)[0] === k).length}</span></button>`).join('')}</div>
      ${pick.length ? `<div class="list" style="margin-top:12px">${pick.map(s => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto;padding:8px 12px"><a class="name" href="#school/${s.id}">${esc(s.name)}</a><span class="meta">${esc(s.conference)}</span></div>`).join('')}</div>`
        : '<p class="small muted" style="margin:12px 4px">Click a group to highlight it and list its schools</p>'}</div></div>`;
}

// ---------- calendar
function calEvents() {
  const ev = [], t0 = new Date().setHours(12, 0, 0, 0);
  for (const d of allDeadlines()) ev.push({ date: d.date, kind: 'deadline', s: d.s, text: `${d.p.program} deadline${d.label ? ' (' + d.label + ')' : ''}` });
  for (const s of S.schools) {
    if (s.paused) ev.push({ date: new Date(s.snooze_until + 'T12:00').getTime(), kind: 'follow', s, text: 'Check back in (follow-ups paused until today)' });
    else if (s.mail.some(m => m.direction === 'out') && !s.needsReply && !CLOSED.includes(s.stageNow)) ev.push({ date: Math.max(s.dueAt, t0), kind: 'follow', s, text: s.dueAt < t0 ? 'Follow-up overdue' : 'Follow-up due' });
    for (const m of s.mail.filter(m => m.direction === 'in')) ev.push({ date: m.ts, kind: 'reply', s, text: `${m.from_name || 'Coach'} replied` });
    for (const l of s.logs.filter(l => l.kind !== 'note')) ev.push({ date: l.ts, kind: 'call', s, text: `${l.kind[0].toUpperCase() + l.kind.slice(1)}: ${l.text}` });
  }
  return ev;
}
const dayKey = t => new Date(t).toLocaleDateString('en-CA');
function calendar(sel) {
  const todayK = dayKey(Date.now()), [y, mo] = (sel || todayK).split('-').map(Number);
  const first = new Date(y, mo - 1, 1), start = new Date(y, mo - 1, 1 - first.getDay());
  const by = {};
  for (const e of calEvents()) (by[dayKey(e.date)] ||= []).push(e);
  const order = { deadline: 0, reply: 1, call: 2, follow: 3 };
  Object.values(by).forEach(l => l.sort((a, b) => order[a.kind] - order[b.kind]));
  const selK = sel?.length === 10 ? sel : (todayK.startsWith(sel || todayK.slice(0, 7)) ? todayK : null);
  const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const k = dayKey(d), evs = by[k] || [];
    return `<a class="day ${d.getMonth() !== mo - 1 ? 'out' : ''} ${k === todayK ? 'today' : ''} ${k === selK ? 'sel' : ''}" href="#calendar/${k}">
      <span class="dn num">${d.getDate()}</span>${evs.slice(0, 3).map(e => `<span class="ev ${e.kind}" title="${esc(e.text)}">${esc(e.s.name)}</span>`).join('')}
      ${evs.length > 3 ? `<span class="more">+${evs.length - 3} more</span>` : ''}</a>`;
  }).join('');
  const dayList = selK ? (by[selK] || []).map(e => row(e.s, open(e.s), `<span class="ev ${e.kind}" style="display:inline-block">${{ deadline: 'App deadline', reply: 'Reply', call: 'Call / visit', follow: 'Follow-up' }[e.kind]}</span> ${esc(e.text)}`)) : [];
  return `<h1>Calendar</h1><p class="sub">App deadlines, coach replies, calls and follow-ups</p>
    <div class="filters" style="align-items:center"><a href="#calendar/${ym(new Date(y, mo - 2, 1))}"><button aria-label="Previous month">←</button></a>
      <strong style="min-width:140px;text-align:center">${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
      <a href="#calendar/${ym(new Date(y, mo, 1))}"><button aria-label="Next month">→</button></a><a href="#calendar"><button>Today</button></a>
      <span class="legend small muted" style="margin-left:auto"><span class="ev deadline">App deadline</span><span class="ev reply">Coach replied</span><span class="ev call">Call / visit</span><span class="ev follow">Follow-up</span></span>
      <button data-ics>Export deadlines (.ics)</button></div>
    <div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dow">${d}</div>`).join('')}${cells}</div>
    ${selK ? section(new Date(selK + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), '', dayList) : ''}`;
}
function icsFile() {
  const now = Date.now() - DAY, d8 = t => dayKey(t).replace(/-/g, ''), escI = t => t.replace(/[\\,;]/g, m => '\\' + m);
  const uid = e => `${e.kind}-${e.s.id}-${d8(e.date)}-${e.text.replace(/\W+/g, '').slice(0, 40)}@recruiting.local`;
  const ev = [...new Map(calEvents().filter(e => e.date >= now && (e.kind === 'deadline' || (e.kind === 'follow' && e.s.paused))).map(e => [uid(e), e])).values()];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Recruiting tracker//EN', ...ev.flatMap(e => ['BEGIN:VEVENT',
    `UID:${uid(e)}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d8(e.date)}`, `SUMMARY:${escI(`${e.s.name}: ${e.text}`)}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
}

function schools() {
  const pr = S.pr;
  const stages = ['Not contacted', 'Emailed', 'Replied', ...MANUAL];
  let list = S.schools.filter(s => (!filterStage || s.stageNow === filterStage) &&
    (!filterText || `${s.name} ${s.conference} ${s.contacts.map(c => c.name).join(' ')}`.toLowerCase().includes(filterText.toLowerCase())));
  const key = { rank: s => s.rank, name: s => s.name, conf: s => s.conference, stage: s => stages.indexOf(s.stageNow), grad: s => s.grad,
    last: s => -s.lastActivity, target: s => s.target_mark ?? s.mailTarget ?? 1e9 }[sortKey];
  list = list.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * sortDir);
  const th = (k, t) => `<th data-sort="${k}" aria-sort="${sortKey === k ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${t}${sortKey === k ? (sortDir > 0 ? ' ↑' : ' ↓') : ''}</th>`;
  return `<h1>Schools</h1>${addSchool()}
    ${S.schools.length ? '' : '<p class="muted">No schools yet. Add one above, or import a CSV with a <span class="num">school</span> column (optional: conference, coach, email, role, team_best, returning_best, program, notes, lat, lon).</p>'}
    <div class="filters"><input id="q" placeholder="Search school, conference, coach" value="${esc(filterText)}" aria-label="Search">
      <select id="stagef" aria-label="Stage"><option value="">All stages</option>${stages.map(s => `<option ${s === filterStage ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <span class="muted small" style="align-self:center">${list.length} shown</span></div>
    <div class="tablewrap"><table><thead><tr>${th('rank', '#')}${th('name', 'School')}${th('conf', 'Conf.')}${th('stage', 'Stage')}${th('grad', 'College app')}${th('last', 'Last contact')}${th('target', 'Coach target')}<th>Next</th></tr></thead><tbody>
    ${list.map(s => `<tr data-go="${s.id}"><td class="num muted">${s.rank}</td><td><a class="name" href="#school/${s.id}" style="color:inherit;text-decoration:none;font-weight:550">${esc(s.name)}</a>${s.unseen ? ' <span class="pill new">New</span>' : ''}</td>
      <td class="muted" style="white-space:nowrap">${esc(s.conference)}</td><td style="white-space:nowrap">${esc(s.stageNow)}</td><td>${s.grad ? `<span class="pill ${s.grad === 'Admitted' ? 'good' : ''}">${s.grad}</span>` : ''}</td>
      <td class="muted">${s.lastActivity ? fmt(s.lastActivity) : '—'}</td>
      <td class="num">${(s.target_mark ?? s.mailTarget) ? `${showMark(+(s.target_mark ?? s.mailTarget))}${pr != null ? ` <span class="faint">(${better(pr, s.target_mark ?? s.mailTarget) ? 'met' : diff(pr, s.target_mark ?? s.mailTarget) + ' to go'})</span>` : ''}` : ''}</td>
      <td>${s.needsReply ? '<span class="pill hot">Reply</span>' : s.followDue ? '<span class="pill due">Follow up</span>' : s.paused ? '<span class="pill">Paused</span>' : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
}

function addSchool() {
  return `<form class="filters" id="addSchool" autocomplete="off"><input name="school" placeholder="School" aria-label="School" required>
    <input name="conference" placeholder="Conference" aria-label="Conference"><input name="coach" placeholder="Coach" aria-label="Coach">
    <input name="email" type="email" placeholder="Coach email" aria-label="Coach email"><button class="primary">Add school</button>
    <label class="button" style="cursor:pointer"><input type="file" id="csv" accept=".csv,text/csv" hidden>Import CSV</label></form>`;
}
// small CSV reader: quoted fields, commas and newlines inside quotes
function parseCSV(text) {
  const rows = [[]]; let f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; rows.at(-1).push(f); f = ''; rows.push([]); }
    else f += c;
  }
  rows.at(-1).push(f);
  const [head, ...body] = rows.filter(r => r.some(v => v.trim()));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase().replace(/ /g, '_'), r[i] ?? ''])));
}

function school(id) {
  const s = S.by[id];
  if (!s) return '<h1>Not found</h1>';
  const pr = S.pr, tgt = s.target_mark ?? s.mailTarget, term = S.settings.term || 'next season', conf = S.conferences.find(c => c.name === s.conference);
  const items = [...s.mail.map(m => ({ ...m, t: 'mail' })), ...s.logs.map(l => ({ ...l, t: 'log' })), ...s.other.map(m => ({ ...m, t: 'other' }))].sort((a, b) => b.ts - a.ts);
  const next = s.needsReply ? ['hot', 'Coach wrote last, your move'] : s.paused ? ['', `Follow-ups paused until ${fmt(new Date(s.snooze_until + 'T12:00'))}`]
    : s.declined && !s.stage ? ['', 'Coach said no in their last email'] : CLOSED.includes(s.stageNow) ? ['', `Marked ${s.stageNow}`] : s.followDue ? ['due', `Follow-up due, last contact ${ago(s.lastActivity)}`]
    : s.lastActivity ? ['', `Next follow-up ${fmt(s.dueAt)}`] : ['due', 'Not emailed yet'];
  const tpl = openDraft[id];
  return `<h1>${esc(s.name)}</h1><p class="sub">${[`#${s.rank} on your list`, s.conference, s.tier].filter(Boolean).map(esc).join(' · ')}</p>
  <div class="school"><div>
    <div class="card next ${next[0]}"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
      <span>${next[1]}</span><span style="display:flex;gap:8px">
      <select data-field="stage" data-id="${id}" aria-label="Stage"><option value="">${s.auto} (auto)</option>${MANUAL.map(m => `<option ${s.stage === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <button data-draft="${id}">Draft email</button></span></div>
      ${tpl ? draftBox(s, tpl) : ''}</div>
    <form class="card" data-logfor="${id}" style="display:flex;gap:8px;flex-wrap:wrap" autocomplete="off">
      <select name="kind" aria-label="Type"><option value="call">Call</option><option value="text">Text</option><option value="visit">Visit</option><option value="note">Note</option></select>
      <input name="text" placeholder="Log a call, text or note for ${esc(s.name)}" style="flex:1 1 200px" required aria-label="What happened">
      <input name="date" type="date" value="${new Date().toLocaleDateString('en-CA')}" aria-label="Date"><button>Log</button></form>
    <h2>Timeline <span class="muted">${s.mail.length} emails · ${s.logs.length} calls/notes${s.other.length ? ` · ${s.other.length} other mail` : ''}</span></h2>
    <ul class="tl list">${items.map(timelineItem).join('') || '<li class="muted">Nothing yet. Emails show up here after Gmail syncs.</li>'}</ul>
  </div><div>
    <div class="card"><h3>Marks</h3><div class="kv">
      <span>Your PR</span><span class="v">${showMark(pr)}</span>
      ${conf ? `<span>8th in ${esc(conf.name)} final</span><span class="v">${esc(conf.eighth)}</span><span>Your place at ${showMark(pr)}</span><span class="v">${esc(conf.place)}</span>` : ''}
    </div>
    <div class="field" style="margin-top:12px"><label for="rb">Team best now in ${esc(ev() || 'your event')}</label><input id="rb" class="num" data-field="roster_best" data-id="${id}" value="${esc(s.roster_best)}"></div>
    <div class="field"><label for="fb">Best returning ${esc(term)}</label><input id="fb" class="num" data-field="fall_best" data-id="${id}" value="${esc(s.fall_best)}"></div>
    <div class="field"><label for="tm">Coach’s target mark${tgt && pr != null ? ` · ${better(pr, tgt) ? 'met' : diff(pr, tgt) + ' to go'}` : ''}${s.target_mark == null && tgt ? ' · from email' : ''}</label>
      <input id="tm" class="num" data-field="target_mark" data-id="${id}" value="${tgt != null ? showMark(+tgt) : ''}" placeholder="${esc(S.settings.pr || '')}"></div>
    <div class="field"><label for="tn">What they said about it</label><input id="tn" data-field="target_note" data-id="${id}" value="${esc(s.target_note)}"></div></div>
    <div class="card"><h3>Tracking</h3>
      <div class="field"><label for="wo">Coach is waiting on (from you)</label><input id="wo" data-field="waiting_on" data-id="${id}" value="${esc(s.waiting_on)}" placeholder="e.g. unofficial transcript"></div>
      <div class="field"><label for="su">Pause follow-ups until</label><input id="su" type="date" data-field="snooze_until" data-id="${id}" value="${esc(s.snooze_until)}"></div>
      <div class="field"><label for="no">Notes</label><textarea id="no" rows="4" data-field="notes" data-id="${id}">${esc(s.notes)}</textarea></div></div>
    <div class="card"><h3>Contacts</h3>${s.contacts.map(c => `<div class="contact"><div><div>${esc(c.name) || '<span class="muted">No name</span>'}${c.auto ? ' <span class="pill">from email</span>' : ''}</div>
      <div class="small muted">${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : 'no email'}${c.role ? ' · ' + esc(c.role) : ''}</div></div>
      <button class="link small" data-delcontact="${c.id}" aria-label="Remove ${esc(c.name)}">Remove</button></div>`).join('')}
      <form data-addcontact="${id}" style="display:grid;gap:6px;margin-top:10px" autocomplete="off"><input name="name" placeholder="Name" aria-label="Name">
        <input name="email" type="email" placeholder="Email" aria-label="Email"><input name="role" placeholder="Role" aria-label="Role"><button>Add contact</button></form></div>
    <div class="card"><h3>Programs</h3>${s.gradMail ? `<p class="small" style="margin:0 0 8px">From email: ${GRADLABEL[s.gradMail.status]} ${fmt(s.gradMail.m.ts)} <span class="muted">· ${esc(s.gradMail.m.subject)}</span></p>` : ''}${s.programs.map(p => `<div class="prog"><div style="display:flex;justify-content:space-between;gap:8px">
      <div><a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.program)}</a> ${p.use === 'Preferred' ? '<span class="pill good">Preferred</span>' : ''}</div>
      <select data-prog="${p.id}" aria-label="Status for ${esc(p.program)}">${GRAD.map(g => `<option value="${g}" ${p.status === g ? 'selected' : ''}>${g || '—'}</option>`).join('')}</select></div>
      <div class="small muted">${dlFor(p) ? dlInfo(p) : esc(p.deadline_text)}${p.assessment ? `<div>${esc(p.assessment)}</div>` : ''}</div>
      ${p.deadline_details ? `<details class="small muted"><summary>Deadline details</summary>${esc(p.deadline_details)}</details>` : ''}
      <button class="link small" data-delprog="${p.id}">Remove</button></div>`).join('')}
      <form data-addprog="${id}" style="display:grid;gap:6px;margin-top:10px" autocomplete="off"><input name="program" placeholder="Program, e.g. MS Finance" aria-label="Program" required>
        <input name="deadline_date" type="date" aria-label="Deadline"><input name="source" type="url" placeholder="Program link" aria-label="Program link"><button>Add program</button></form></div>
    <div class="card small"><h3>School</h3>${s.reason ? `<p style="margin:0 0 6px">${esc(s.reason)}</p>` : ''}
      ${s.roster_url ? `<p style="margin:0 0 6px"><a href="${esc(s.roster_url)}" target="_blank" rel="noopener">Official roster</a></p>` : ''}
      <div class="field"><label for="sc">Conference</label><input id="sc" data-field="conference" data-id="${id}" value="${esc(s.conference)}"></div>
      <div class="field"><label>Campus location for the map (latitude, longitude)</label><span style="display:flex;gap:6px">
        <input class="num" data-field="lat" data-id="${id}" value="${esc(s.lat ?? '')}" placeholder="${esc(GEO[s.name]?.[0] ?? '39.25')}" aria-label="Latitude">
        <input class="num" data-field="lon" data-id="${id}" value="${esc(s.lon ?? '')}" placeholder="${esc(GEO[s.name]?.[1] ?? '-76.71')}" aria-label="Longitude"></span></div>
      <button class="link small" data-delschool="${id}">Remove ${esc(s.name)} and its history</button></div>
  </div></div>`;
}

function timelineItem(i) {
  if (i.t === 'log') return `<li class="log"><span class="who">${i.kind[0].toUpperCase() + i.kind.slice(1)}</span> <span class="when">${fmt(i.ts)}</span>
    <button class="link small" data-dellog="${i.id}" style="float:right">Delete</button><div class="body">${esc(i.text)}</div></li>`;
  const out = i.direction === 'out', body = i.body || i.snippet;
  return `<li class="${i.t === 'other' ? 'other' : out ? 'out' : 'in'}"><span class="who">${out ? 'You' : esc(i.from_name || i.from_addr)}</span>
    <span class="when">${i.t === 'other' ? 'Other mail · ' : ''}${fmt(i.ts)}${out ? ' · to ' + esc(i.to_addrs) : ''}</span>
    <a class="small" style="float:right" href="${gmailThread(i.thread_id)}" target="_blank" rel="noopener">Gmail</a>
    ${i.t === 'other' ? `<div class="small">${esc(i.subject)}</div>` : `<div class="body clamp" data-expand>${esc(body)}</div>`}</li>`;
}

function draftBox(s, tplName) {
  const t = TEMPLATES.find(t => t.name === tplName) || nextFollowup(s);
  const coach = coachFor(s), thread = s.mail.filter(m => m.direction === 'out').at(-1)?.thread_id;
  const subject = fill(t.subject || S.settings.subject || '{term} Transfer | {name} | {pr} {event}', s);
  const groups = [['Follow-ups', 'followup'], ['Other', 'other']];
  return `<div class="draft"><div class="field"><label for="tpl">Template</label><select id="tpl" data-tplfor="${s.id}">
    ${groups.map(([g, k]) => `<optgroup label="${g}">${TEMPLATES.filter(x => x.kind === k).map(x => `<option ${x.name === t.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <textarea id="draftText" rows="10" aria-label="Draft">${esc(compose(t, s))}</textarea>
    <div class="bar"><button class="primary" data-copy>Copy</button>
      ${thread && t.kind === 'followup' ? `<a href="${gmailThread(thread)}" target="_blank" rel="noopener"><button>Open thread in Gmail to reply</button></a>`
        : `<a href="${gmailCompose(coach?.email || '', subject)}" target="_blank" rel="noopener"><button>New email in Gmail</button></a>`}
      <button class="link" data-closedraft="${s.id}">Close</button></div>
    <p class="small muted" style="margin:6px 0 0">Copy, then paste into Gmail. Fill in anything in [brackets]. This app never sends mail.</p></div>`;
}

function settings() {
  const g = S.gmail;
  const status = !g.has_client ? 'Not set up yet. Follow the Gmail steps in README.md (about 15 minutes, once), then come back here.'
    : !g.connected ? 'Set up, not connected' : g.error ? `Connected, last sync failed: ${g.error}` : g.running ? `Connected. ${g.note || 'Syncing…'}` : g.last_sync ? `Connected as ${S.settings.me || 'you'}. Last sync ${new Date(g.last_sync * 1000).toLocaleString()}, ${g.added} new.` : 'Connected. First sync running…';
  const v = k => esc(S.settings[k] ?? ''), fld = (k, label, attrs = '') => `<div class="field"><label for="f_${k}">${label}</label><input id="f_${k}" name="${k}" value="${v(k)}" ${attrs}></div>`;
  const you = `<form class="card" id="settingsForm" style="max-width:620px"><h3>You</h3>
    ${fld('name', 'Your name', 'required autocomplete="name"')}
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">${fld('event', 'Main event', 'list="events" placeholder="800" required')}${fld('pr', 'PR', 'class="num" placeholder="1:52.30 or 7.45" required')}${fld('term', 'Transfer term', 'placeholder="Fall 2027"')}</div>
    <datalist id="events">${EVENTS.map(e => `<option value="${e}">`).join('')}</datalist>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${fld('home_school', 'Current school')}${fld('home_domain', 'Its email domain', 'placeholder="myschool.edu"')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${fld('home_lat', 'Its latitude (optional, for the map)', 'class="num"')}${fld('home_lon', 'Its longitude', 'class="num"')}</div>
    ${fld('subject', 'First-email subject', `placeholder="{term} Transfer | {name} | {pr} {event}"`)}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${fld('cadence_days', 'Follow up after this many days', 'type="number" min="1" placeholder="7"')}${fld('sync_from', 'Read Gmail from', 'type="date"')}</div>
    <button class="primary">Save</button></form>`;
  if (!S.settings.name) return `<h1>Welcome</h1><p class="sub">Tell the app who you are. Everything stays on this computer. Next, add schools on the Schools page and connect Gmail in Settings.</p>${you}`;
  return `<h1>Settings</h1>
  <div class="card" style="max-width:620px"><h3>Gmail (read-only)</h3><p style="margin:0 0 10px">${esc(status)}</p>
    <div style="display:flex;gap:8px">${g.has_client ? `<a href="/oauth/start"><button class="${g.connected ? '' : 'primary'}">${g.connected ? 'Reconnect Gmail' : 'Connect Gmail'}</button></a>` : ''}
    ${g.connected ? '<button data-sync>Sync now</button>' : ''}</div>
    <p class="small muted" style="margin:10px 0 0">Checks every 5 minutes while the app is running. It only reads mail to and from the coaches’ schools, and it can’t send, delete or change anything.</p></div>
  ${you}${look()}${quit()}`;
}

function look() {
  const t = localStorage.theme || 'system', a = accent();
  return `<div class="card" style="max-width:620px"><h3>Look</h3>
    <div class="field"><label>Theme</label><div class="seg">${['system', 'light', 'dark'].map(k => `<button data-theme-set="${k}" class="${t === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
    <div class="field"><label for="accentPick">Accent color</label><div class="swatches">${ACCENTS.map(([name, c]) => `<button data-accent="${c}" class="${a === c ? 'on' : ''}" style="background:${c}" title="${name}" aria-label="${name}"></button>`).join('')}
      <input type="color" id="accentPick" value="${a}" aria-label="Custom accent color" title="Custom color"></div></div>
    <p class="small muted" style="margin:0">Saved in this browser.</p></div>`;
}
function quit() {
  return `<div class="card" style="max-width:620px"><h3>Stop the app</h3><p style="margin:0 0 10px">The app keeps running in the background after you close this tab, so Gmail stays in sync. Open it again from the desktop shortcut.</p><button data-quit>Stop the app</button></div>`;
}

function schoolOpened(id) {
  if (S.by[id]?.unseen) post('seen/' + id);
}

// ---------- events
document.addEventListener('input', e => { if (e.target.id === 'accentPick') { localStorage.accent = e.target.value; applyLook(); document.querySelectorAll('[data-accent]').forEach(b => b.classList.toggle('on', b.dataset.accent === e.target.value)); } });
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-theme-toggle],[data-theme-set],[data-accent],[data-quit],[data-draft],[data-closedraft],[data-copy],[data-delcontact],[data-dellog],[data-delschool],[data-delprog],[data-sync],[data-go],[data-sort],[data-expand],[data-mailf],[data-ics],[data-resev],[data-cmdk],[data-mapf]');
  if (!t) return;
  const d = t.dataset;
  if ('themeToggle' in d) { localStorage.theme = dark() ? 'light' : 'dark'; applyLook(); return render(); }
  if (d.themeSet) { localStorage.theme = d.themeSet; applyLook(); return render(); }
  if (d.accent) { localStorage.accent = d.accent; applyLook(); return render(); }
  if ('quit' in d) { await post('quit'); document.body.innerHTML = '<main><h1>Stopped</h1><p class="sub">The app is closed. Open it again from the desktop shortcut.</p></main>'; return; }
  if (d.draft) { openDraft[d.draft] = d.tpl || nextFollowup(S.by[d.draft]).name; location.hash = 'school/' + d.draft; render(); }
  else if (d.closedraft) { delete openDraft[d.closedraft]; render(); }
  else if ('copy' in d) { await navigator.clipboard.writeText($('#draftText').value); toast('Copied'); }
  else if (d.delcontact) { if (confirm('Remove this contact?')) post(`contact/${d.delcontact}/delete`); }
  else if (d.dellog) { if (confirm('Delete this entry?')) post(`log/${d.dellog}/delete`); }
  else if (d.delprog) { if (confirm('Remove this program?')) post(`program/${d.delprog}/delete`); }
  else if (d.delschool) { if (confirm(`Remove ${S.by[d.delschool].name} with its contacts, emails and notes? This can’t be undone.`)) { await post(`school/${d.delschool}/delete`); location.hash = 'schools'; } }
  else if ('sync' in d) { await post('sync'); toast('Syncing…'); setTimeout(load, 4000); }
  else if (d.go && !e.target.closest('a')) location.hash = 'school/' + d.go;
  else if (d.sort) { sortDir = sortKey === d.sort ? -sortDir : 1; sortKey = d.sort; render(); }
  else if ('expand' in d) t.classList.toggle('clamp');
  else if (d.mailf) { mailF = d.mailf; render(); }
  else if (d.resev) { resEv = d.resev; render(); }
  else if ('cmdk' in d) openCmdk();
  else if (d.mapf != null) { mapF = mapF === d.mapf ? '' : d.mapf; render(); }
  else if ('ics' in d) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsFile()], { type: 'text/calendar' }));
    a.download = 'recruiting-deadlines.ics'; a.click(); URL.revokeObjectURL(a.href);
  }
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (d.field) {
    let v = t.value.trim();
    if (d.field === 'target_mark') { v = v === '' ? null : markVal(v); if (v === null && t.value.trim()) return toast('Use a mark like 50.60 or 1:52.30'); }
    if (d.field === 'lat' || d.field === 'lon') { v = v === '' ? null : parseFloat(v); if (Number.isNaN(v)) return toast('Use a number like 39.25'); }
    post('school/' + d.id, { [d.field]: v }).then(() => toast('Saved'));
  } else if (d.prog) post('program/' + d.prog, { status: t.value });
  else if (d.tplfor) { openDraft[d.tplfor] = t.value; render(); }
  else if (t.id === 'csv' && t.files[0]) {
    const rows = parseCSV(await t.files[0].text());
    if (!rows.length || !('school' in rows[0])) return toast('The CSV needs a header row with a "school" column');
    const r = await fetch('/api/schools', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1' }, body: JSON.stringify({ rows }) });
    if (!r.ok) return toast('Import failed: ' + (await r.text()));
    toast(`Added ${(await r.json()).added} schools`); load();
  }
});
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'q') filterText = e.target.value; else if (id === 'mq') mailQ = e.target.value; else if (id === 'gq') gradQ = e.target.value; else return;
  rerenderKeepFocus(id);
});
document.addEventListener('change', e => {
  if (e.target.id === 'stagef') { filterStage = e.target.value; render(); }
  if (e.target.id === 'gradall') { gradAll = e.target.checked; render(); }
});
function rerenderKeepFocus(id) { const pos = $('#' + id).selectionStart; render(); const q = $('#' + id); q.focus(); q.setSelectionRange(pos, pos); }

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, data = Object.fromEntries(new FormData(f));
  if (f.id === 'logbar') {
    const s = S.schools.find(s => s.name.toLowerCase() === data.school.trim().toLowerCase());
    if (!s) return toast('Pick a school from the list');
    await post('log', { school_id: s.id, kind: data.kind, text: data.text });
    f.reset(); toast(`Logged for ${s.name}`);
  } else if (f.dataset.logfor) {
    const ts = data.date === new Date().toLocaleDateString('en-CA') ? null : new Date(data.date + 'T12:00').getTime();
    await post('log', { school_id: +f.dataset.logfor, kind: data.kind, text: data.text, ts });
    toast('Logged');
  } else if (f.dataset.addcontact) {
    if (!data.name && !data.email) return toast('Add a name or email');
    await post('contact', { school_id: +f.dataset.addcontact, ...data });
  } else if (f.id === 'settingsForm') {
    if (markVal(data.pr) == null) return toast('PR must be a mark like 52.40 or 1:52.30');
    const first = !S.settings.name;
    await post('settings', data); toast('Saved');
    if (first) location.hash = 'schools';
  } else if (f.id === 'addSchool') {
    await post('schools', { rows: [data] }); f.reset(); toast(`Added ${data.school}`);
  } else if (f.dataset.addprog) {
    await post('program', { school_id: +f.dataset.addprog, ...data }); toast('Added');
  }
});

// ---------- quick search (Ctrl+K)
const PAGES = [['today', 'Today'], ['schools', 'Schools'], ['grad', 'College apps'], ['mail', 'Mail'], ['marks', 'Marks'], ['map', 'Map'], ['calendar', 'Calendar'], ['settings', 'Settings']];
let cmdItems = [], cmdSel = 0;
function cmdResults(q) {
  q = q.trim().toLowerCase();
  const hit = t => (t || '').toLowerCase().indexOf(q), out = [];
  const add = (score, k, t, sub, href) => out.push({ score, k, t, sub, href });
  if (!q) {
    S.schools.filter(s => s.needsReply).forEach(s => add(0, 'Reply', s.name, `${s.conference} · coach wrote last`, `#school/${s.id}`));
    PAGES.forEach(([h, t]) => add(1, 'Page', t, '', '#' + h));
    return out;
  }
  PAGES.forEach(([h, t]) => { const i = hit(t); if (i >= 0) add(i ? 3 : 1, 'Page', t, '', '#' + h); });
  S.schools.forEach(s => { const i = hit(s.name), j = hit(s.conference); if (i >= 0 || j >= 0) add(i === 0 ? 0 : i > 0 ? 2 : 4, 'School', s.name, `${s.conference} · ${s.stageNow}`, `#school/${s.id}`); });
  S.contacts.forEach(c => { if (hit(c.name) >= 0 || hit(c.email) >= 0) add(hit(c.name) === 0 ? 1 : 3, 'Coach', c.name || c.email, `${S.by[c.school_id]?.name || ''} · ${c.email || ''}`, `#school/${c.school_id}`); });
  S.messages.filter(m => m.is_coach && (hit(m.subject) >= 0 || hit(m.from_name) >= 0 || hit(m.body) >= 0)).slice(-8).reverse()
    .forEach(m => add(5, 'Email', `${S.by[m.school_id]?.name || ''} · ${m.direction === 'out' ? 'You' : m.from_name || m.from_addr}`, `${fmt(m.ts)} · ${(m.body || m.snippet || '').replace(/\s+/g, ' ').slice(0, 80)}`, `#school/${m.school_id}`));
  return out.sort((a, b) => a.score - b.score).slice(0, 14);
}
function drawCmdk() {
  cmdItems = cmdResults($('#cmdq').value);
  cmdSel = Math.min(cmdSel, Math.max(cmdItems.length - 1, 0));
  $('#cmdl').innerHTML = cmdItems.map((r, i) => `<li class="${i === cmdSel ? 'on' : ''}" data-ci="${i}"><span class="k">${r.k}</span><span class="t">${esc(r.t)}${r.sub ? `<span>${esc(r.sub)}</span>` : ''}</span></li>`).join('')
    || '<li><span class="k"></span><span class="t muted">Nothing matches</span></li>';
  $('#cmdl li.on')?.scrollIntoView({ block: 'nearest' });
}
function openCmdk() { $('#cmdk').classList.add('show'); $('#cmdq').value = ''; cmdSel = 0; drawCmdk(); $('#cmdq').focus(); }
function closeCmdk() { $('#cmdk').classList.remove('show'); }
function goCmdk(i) { const r = cmdItems[i]; if (!r) return; closeCmdk(); location.hash = r.href; }
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return $('#cmdk').classList.contains('show') ? closeCmdk() : openCmdk(); }
  if (!$('#cmdk').classList.contains('show')) return;
  if (e.key === 'Escape') closeCmdk();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cmdSel = (cmdSel + (e.key === 'ArrowDown' ? 1 : -1) + cmdItems.length) % Math.max(cmdItems.length, 1); drawCmdk(); }
  else if (e.key === 'Enter') { e.preventDefault(); goCmdk(cmdSel); }
});
$('#cmdq').addEventListener('input', () => { cmdSel = 0; drawCmdk(); });
$('#cmdk').addEventListener('click', e => { const li = e.target.closest('[data-ci]'); if (li) goCmdk(+li.dataset.ci); else if (e.target.id === 'cmdk') closeCmdk(); });

window.addEventListener('hashchange', render);
load();
setInterval(() => { if (!document.querySelector('textarea:focus, input:focus')) load(); }, 60000);

// hover/focus tooltip for chart marks with data-tip
const tip = document.getElementById('tip');
const showTip = (el, x, y) => { tip.textContent = el.dataset.tip; tip.classList.add('show');
  const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(x + 14, innerWidth - w - 8) + 'px'; tip.style.top = (y - h - 12 < 8 ? y + 18 : y - h - 12) + 'px'; };
document.addEventListener('mousemove', e => { const el = e.target.closest?.('[data-tip]'); el ? showTip(el, e.clientX, e.clientY) : tip.classList.remove('show'); });
document.addEventListener('focusin', e => { const el = e.target.closest?.('[data-tip]'); if (!el) return tip.classList.remove('show'); const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); });
addEventListener('hashchange', () => tip.classList.remove('show'));
