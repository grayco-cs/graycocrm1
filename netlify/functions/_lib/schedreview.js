/* netlify/functions/_lib/schedreview.js — patch SCHEDREVIEW (owner 12/13, the scheduling review decisions 2, 3 and 4).

   1. THE PM'S DECISIONS FROM THE APPROVALS INBOX (decision 2). Every sub pick / change is a card (_lib/subsched.js cardSync, kind
      sub_sched_pick; _lib/schedsync.js reqCard, kind sub_sched_change). _lib/apprinbox.js act() calls onInboxDecision(card, decision,
      who) here: approve → the same staff path as the CRM's 📅 Sub schedules / 📅 Schedule changes (subsched.decide / schedsync.staff),
      reject → declined with a short note to the sub's portal thread. Move = Schedule → 📅 Sub schedules → 📅 Move (other days).

   2. THE WEATHER FORECAST (decision 3). forecast(points): Open-Meteo (free, no key; api.open-meteo.com) daily forecast for up to 8
      map points, read server side only (sched-review.js op 'weather', staff sign-in), cached per point (rounded to 0.25°) for 3 hours
      in this instance and in gc_kv "gc_weather_cache" — no browser timer ever calls it: the CRM asks when a person opens the Schedule
      (and on ↻). Each day is classed: storm (thunder codes 95–99) · rain (codes 51–67 / 80–82, or ≥ 60 % chance) · snow / ice
      (71–77 / 85–86) · wind (gusts ≥ 35 mph). Read only: nothing moves until a person applies a 🌧 Weather day.

   3. THE WEATHER-DAY NOTE (decision 4). When a person saves a 🌧 Weather day, the CRM asks for ONE note card (op 'wxnote'): the
      affected subs (each sees ONLY their own moved work, on their own job) and the affected customers (only rows the customer may see —
      schedsync.custVisible — with neutral titles: never a sub / crew name, never a price). Nothing is sent until the PM approves it
      in the Approvals inbox. On approve: each sub gets it in their job thread (the sub-notice gate decides portal / text / e-mail);
      each customer in their portal thread — but while ⏸ data-entry mode is on (until January 8, 2027) the customer copies are HELD
      (gc_kv "gc_wxnote_held") and released by cust-release.js only once data-entry mode is off AND the new dates are still ahead;
      a held note whose dates have passed is archived, never sent. Rejected → nothing goes. Every outcome is logged on the card. */
'use strict';
const CACHE_KEY = 'gc_weather_cache', HELD_KEY = 'gc_wxnote_held';
const TTL_MS = 3 * 3600e3, MAX_POINTS = 8;
const OFFICE = { lat: 35.15, lon: -90.05, label: 'Memphis area' };   /* fallback point when a job has no map point */
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n) : t; }
function okDay(v){ return /^\d{4}-\d{2}-\d{2}$/.test(s(v)); }
function md(d){ if (!okDay(d)) return s(d); const x = new Date(d + 'T12:00:00Z'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); }
function hash(t){ let h = 5381; t = String(t); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function todayC(ms){ try { return new Date(ms == null ? Date.now() : ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }

/* ── dependencies (tests swap them) ── */
const D = {
  now: function(){ return Date.now(); },
  fetch: function(u, o){ return fetch(u, o); },
  core: function(){ return require('../portal.js')._core; },
  pa: function(){ return require('../portal-access.js')._schedReview; },
  ib: function(){ return require('./apprinbox.js'); },
  paused: async function(){ try { return !!(await require('./pause.js').isPaused()); } catch (e) { return true; } },
  kvGet: async function(k){ try { const v = await D.core().kvRead([k]); return v ? v[k] : null; } catch (e) { return null; } },
  kvSet: async function(k, value){
    const url = String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
    const key = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '');
    if (!key) return false;
    const r = await fetch(url + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: k, value: JSON.stringify(value), updated_at: new Date().toISOString() }) }).catch(function(){ return null; });
    return !!(r && r.ok);
  },
  kvListUpdate: function(k, f){ return D.core().kvListUpdate(k, f); }
};

/* ════ 1. the inbox decision ════ */
const DECLINE_NOTE = 'Your PM could not approve this as entered — message your PM in the portal to pick other days.';
async function onInboxDecision(card, dec, who){
  const m = obj(card && card.meta), me = s(who && who.name) || low(who && who.email) || 'GrayCo';
  if (dec !== 'approved' && dec !== 'rejected') return { ok: true, skipped: dec };
  if (m.what === 'subsched') {
    const dp = await D.pa().deps();
    return require('./subsched.js').decide({ op: dec === 'approved' ? 'approve' : 'decline', id: s(m.entryId), note: DECLINE_NOTE, fromCard: true }, me, dp.sched);
  }
  if (m.what === 'schedreq') {
    const dp = await D.pa().deps();
    return require('./schedsync.js').staff({ op: dec === 'approved' ? 'approve' : 'decline', id: s(m.reqId), note: dec === 'approved' ? '' : DECLINE_NOTE, fromCard: true }, who, me, dp.sy);
  }
  if (m.what === 'wxnote') return dec === 'approved' ? wxSend(card, me) : { ok: true, sent: 0, why: 'not approved — nothing was sent' };
  return { ok: false, error: 'unknown card' };
}

/* ════ 2. the forecast ════ */
const MEM = {};
function round(v){ return Math.round(Number(v) * 4) / 4; }
function ptKey(p){ return round(p.lat).toFixed(2) + ',' + round(p.lon).toFixed(2); }
function okPt(p){ const a = Number(p && p.lat), b = Number(p && p.lon); return isFinite(a) && isFinite(b) && a > 18 && a < 50 && b > -125 && b < -65; }   /* the lower 48 only */
function classify(code, prob, gust, rainIn){
  code = Number(code); prob = Number(prob) || 0; gust = Number(gust) || 0;
  if (code >= 95 && code <= 99) return { kind: 'storm', bad: true, label: '⛈ Storms' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: 'snow', bad: true, label: '🌨 Snow / ice' };
  if (((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) && prob >= 40 || prob >= 60) return { kind: 'rain', bad: prob >= 60 || Number(rainIn) >= 0.25, label: '🌧 Rain' };
  if (gust >= 35) return { kind: 'wind', bad: true, label: '💨 Wind' };
  if (code >= 45 && code <= 48) return { kind: 'fog', bad: false, label: '🌫 Fog' };
  if (code >= 1 && code <= 3) return { kind: 'cloud', bad: false, label: code === 3 ? '☁ Cloudy' : '⛅ Partly cloudy' };
  return { kind: 'clear', bad: false, label: '☀ Clear' };
}
function daysOf(j){
  const d = obj(j && j.daily), t = Array.isArray(d.time) ? d.time : [];
  return t.map(function(day, i){
    const g = function(k){ const a = d[k]; return Array.isArray(a) ? a[i] : null; };
    const c = classify(g('weather_code'), g('precipitation_probability_max'), g('wind_gusts_10m_max'), g('precipitation_sum'));
    return { day: s(day), code: Number(g('weather_code')), rainPct: Math.round(Number(g('precipitation_probability_max')) || 0), rainIn: Math.round((Number(g('precipitation_sum')) || 0) * 100) / 100,
      gust: Math.round(Number(g('wind_gusts_10m_max')) || 0), hi: Math.round(Number(g('temperature_2m_max'))), lo: Math.round(Number(g('temperature_2m_min'))), kind: c.kind, bad: c.bad, label: c.label };
  }).filter(function(x){ return okDay(x.day); });
}
function url(pts){
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + pts.map(function(p){ return round(p.lat).toFixed(2); }).join(',') + '&longitude=' + pts.map(function(p){ return round(p.lon).toFixed(2); }).join(',') +
    '&daily=weather_code,precipitation_probability_max,precipitation_sum,wind_gusts_10m_max,temperature_2m_max,temperature_2m_min&timezone=America%2FChicago&forecast_days=7&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch';
}
async function forecast(points, opts){
  opts = opts || {};
  const now = D.now();
  let pts = (Array.isArray(points) ? points : []).filter(okPt).map(function(p){ return { lat: Number(p.lat), lon: Number(p.lon), key: ptKey(p) }; });
  if (!pts.length) pts = [{ lat: OFFICE.lat, lon: OFFICE.lon, key: ptKey(OFFICE), office: true }];
  const uniq = {}; pts.forEach(function(p){ if (!uniq[p.key]) uniq[p.key] = p; }); pts = Object.keys(uniq).slice(0, MAX_POINTS).map(function(k){ return uniq[k]; });
  let stored = null;
  const fresh = function(e){ return e && now - (Date.parse(e.at) || 0) < TTL_MS && Array.isArray(e.days) && e.days.length; };
  const need = pts.filter(function(p){ return opts.force || !fresh(MEM[p.key]); });
  if (need.length && !opts.force) { stored = obj(await D.kvGet(CACHE_KEY)); need.forEach(function(p){ if (fresh(stored[p.key])) MEM[p.key] = stored[p.key]; }); }
  const ask = pts.filter(function(p){ return opts.force || !fresh(MEM[p.key]); });
  let err = '';
  if (ask.length) {
    try {
      const r = await D.fetch(url(ask), { headers: { Accept: 'application/json', 'User-Agent': 'GrayCo-CRM-schedule' } });
      if (!r || !r.ok) throw new Error('forecast service answered ' + (r && r.status));
      let j = await r.json(); if (!Array.isArray(j)) j = [j];
      const at = new Date(now).toISOString();
      ask.forEach(function(p, i){ const days = daysOf(j[i]); if (days.length) MEM[p.key] = { at: at, days: days }; });
      try { if (!stored) stored = obj(await D.kvGet(CACHE_KEY)); ask.forEach(function(p){ if (MEM[p.key]) stored[p.key] = MEM[p.key]; });
        Object.keys(stored).forEach(function(k){ if (now - (Date.parse(stored[k] && stored[k].at) || 0) > 2 * 864e5) delete stored[k]; }); await D.kvSet(CACHE_KEY, stored); } catch (e) {}
    } catch (e) { err = clip(e && e.message, 120) || 'forecast unavailable'; }
  }
  const out = pts.map(function(p){ const e = MEM[p.key] || (stored && stored[p.key]); return { key: p.key, lat: round(p.lat), lon: round(p.lon), office: !!p.office, at: e ? s(e.at) : '', days: e ? e.days : [] }; });
  return { ok: out.some(function(x){ return x.days.length; }), source: 'Open-Meteo (open-meteo.com)', points: out, error: out.some(function(x){ return x.days.length; }) ? '' : (err || 'No forecast yet.'), office: OFFICE };
}

/* ════ 3. the weather-day note ════ */
function subOf(row, subs){
  const id = s(row.subId || row.schedSubId);
  if (id) { const hit = subs.find(function(x){ return s(x.id) === id; }); if (hit) return hit; }
  const nm = low(row.vendor || row.subName || row.schedSubName || row.sub);
  if (!nm) return null;
  return subs.find(function(x){ return [x.company, x.name].map(low).filter(Boolean).some(function(n){ return n === nm; }); }) || null;
}
/* body: { day, jobs: [{ pid, moves: [{ id, t, a, a2, b, b2 }] }] } → the note texts (built from the CRM's own records) */
function buildNotes(data, body){
  const SY = require('./schedsync.js'), day = s(body && body.day);
  if (!okDay(day)) return { error: 'Pick the weather day.' };
  const subs = arr(data.subs).concat(arr(data.vendors)).filter(function(x){ return x.id && x.deleted !== true; });
  const rows = {}; arr(data.schedule).forEach(function(r){ if (r && r.id != null) rows[s(r.id)] = r; });
  const notes = [], jobsSeen = [];
  arr(body && body.jobs).slice(0, 40).forEach(function(J){
    const pid = s(J.pid), p = arr(data.projects).find(function(x){ return s(x.id) === pid; }); if (!p) return;
    const names = SY.otherNames(p, data, null).concat(arr(data.users).map(function(u){ return s(u && u.name); }).filter(function(n){ return n.length >= 3; }));
    const bySub = {}, cust = [];
    arr(J.moves).slice(0, 80).forEach(function(m){
      const r = rows[s(m.id)]; if (!r || s(r.pid || r.projectId || r.jobId) !== pid || !okDay(s(m.a2).slice(0, 10))) return;
      const a2 = s(m.a2).slice(0, 10), b2 = okDay(s(m.b2).slice(0, 10)) ? s(m.b2).slice(0, 10) : '', when = md(a2) + (b2 && b2 !== a2 ? '–' + md(b2) : '');
      const sb = subOf(r, subs);
      if (sb) { const k = s(sb.id); (bySub[k] = bySub[k] || { sub: sb, lines: [] }).lines.push(clip(SY.neutral(r.title, names.filter(function(n){ return low(n) !== low(sb.company) && low(n) !== low(sb.name); })) || 'Your work', 60) + ' → ' + when); }
      if (SY.custVisible(r)) cust.push({ t: clip(SY.neutral(r.title, names), 60) || 'Scheduled work', when: when });
    });
    const place = s(p.address).split(',')[0] || s(p.name);
    Object.keys(bySub).forEach(function(k){
      const x = bySub[k], es = low(x.sub.lang) === 'es';
      const text = es ? 'GrayCo — día de lluvia (' + md(day) + ') en ' + place + ': ' + x.lines.slice(0, 6).join('; ') + '. ¿Preguntas? Escríbale a su PM en el portal.'
        : 'GrayCo weather update — ' + md(day) + ' is a weather day at ' + place + ': ' + x.lines.slice(0, 6).join('; ') + '. Questions? Message your PM in the portal.';
      notes.push({ to: 'sub', pid: pid, subId: k, who: clip(x.sub.company || x.sub.name, 80), text: clip(text, 600), first: s(arr(J.moves)[0] && arr(J.moves)[0].a2).slice(0, 10) });
    });
    if (cust.length && /\S/.test(s(p.client || p.customer || p.clientName))) {
      const uniq = {}; cust.forEach(function(c){ uniq[c.t + '|' + c.when] = c; });
      const L = Object.keys(uniq).map(function(k){ return uniq[k]; }).slice(0, 4);
      const text = 'GrayCo schedule update: because of the weather on ' + md(day) + ', ' + L.map(function(c){ return c.t + ' moves to ' + c.when; }).join('; ') + '. Your project manager will keep you posted.';
      notes.push({ to: 'customer', pid: pid, who: 'Customer — ' + clip(p.name, 60), text: clip(text, 500), last: L.reduce(function(m, c){ return c.when > m ? c.when : m; }, ''), dates: cust.map(function(c){ return c; }).length });
    }
    jobsSeen.push(clip(p.name, 60));
  });
  return { day: day, notes: notes, jobs: jobsSeen };
}
async function wxCard(body, who){
  const dp = await D.pa().deps(), b = buildNotes(dp.data, body);
  if (b.error) return { ok: false, error: b.error };
  if (!b.notes.length) return { ok: true, card: null, notes: [], why: 'No sub or customer is affected by these moves — nothing to send.' };
  const nS = b.notes.filter(function(n){ return n.to === 'sub'; }).length, nC = b.notes.length - nS;
  const key = 'wxnote:' + b.day + ':' + hash(JSON.stringify(b.notes.map(function(n){ return [n.to, n.pid, n.subId, n.text]; })));
  let pmEmail = '';
  try { const p = arr(dp.data.projects).find(function(x){ return s(x.id) === s(arr(body.jobs)[0] && arr(body.jobs)[0].pid); }); const pm = p ? dp.pmOf(p) : null; if (pm && /@/.test(s(pm.email))) pmEmail = low(pm.email); } catch (e) {}
  const r = await D.ib().addCard({ key: key, kind: 'weather_day_note', title: '🌧 Weather day ' + md(b.day) + ' — note to ' + [nS ? nS + ' sub' + (nS === 1 ? '' : 's') : '', nC ? nC + ' customer' + (nC === 1 ? '' : 's') : ''].filter(Boolean).join(' + '),
    sub: clip(b.notes[0].text, 120), jobId: s(arr(body.jobs)[0] && arr(body.jobs)[0].pid), roles: pmEmail && b.jobs.length === 1 ? ['pm'] : ['pm', 'admin'], pmEmail: b.jobs.length === 1 ? pmEmail : '',
    where: 'Approvals inbox', onApprove: 'Sends this one short note: each sub sees only their own moved work; each customer only their dates (no sub names, no prices).' + (nC ? ' Customer copies wait while data-entry mode is on (until ' + require('./startday.js').LABEL + ').' : ''),
    handler: 'schedreview.js', meta: { what: 'wxnote', day: b.day, by: s(who && (who.name || who.email)), notes: b.notes } });
  return { ok: !!(r && r.ok), card: r && r.key, notes: b.notes, error: r && r.error };
}
async function wxSend(card, me){
  const m = obj(card.meta), notes = arr(m.notes), dp = await D.pa().deps(), paused = await D.paused(), out = { ok: true, subs: 0, customers: 0, held: 0, failed: 0 };
  for (const n of notes) {
    try {
      if (n.to === 'sub' && n.subId) { await dp.sched.msgInsert(n.pid, 's:' + n.subId, 'gc', me, '🌧 ' + n.text, [], { kind: 'schedule_change', ctx: { workAt: okDay(n.first) ? n.first + 'T13:00:00Z' : '' } }); out.subs++; }
      else if (n.to === 'customer') {
        if (paused) { await holdCust(n, card, me); out.held++; }
        else { await dp.sched.msgInsert(n.pid, 'c', 'gc', me, n.text, [], { auto: true }); out.customers++; }
      }
    } catch (e) { out.failed++; }
  }
  return out;
}
async function holdCust(n, card, me){
  const rec = { id: 'WXH' + hash(card.key + '|' + n.pid), pid: n.pid, text: n.text, last: s(n.last), day: s(obj(card.meta).day), card: card.key, by: me, at: new Date(D.now()).toISOString(), status: 'held' };
  return D.kvListUpdate(HELD_KEY, function(l){ if (l.some(function(x){ return x && x.id === rec.id; })) return null; return { list: l.concat([rec]).slice(-500), check: function(a){ return a.some(function(x){ return x && x.id === rec.id; }); } }; });
}
/* patch NEWONLY: the start day — customer notes still waiting from before never go. → the list for the office */
async function dropBefore(ms, why){
  const old = x => x && x.status === 'held' && !(Date.parse(s(x.at)) >= ms), cur = await D.core().kvListRead(HELD_KEY); let l = []; if (!cur) throw new Error('the weather notes could not be read'); if (!cur.list.some(old)) return l;
  const r = await D.kvListUpdate(HELD_KEY, function(a){ l = []; a.forEach(function(x){ if (!old(x)) return; l.push({ at: x.at, who: '', what: x.text }); x.status = 'archived'; x.why = why; x.doneAt = new Date(D.now()).toISOString(); }); return l.length ? { list: a } : null; });
  if (!r || !r.ok) throw new Error('the weather notes could not be written'); return l;
}
/* cust-release.js (the existing 10-minute customer clock, no new timer): once data-entry mode is off, each held customer note whose
   weather day is still today or later goes to the customer's portal thread; an older one is archived ("dates passed"), never sent */
async function releaseHeld(){
  if (await D.paused()) return { skipped: 'data-entry mode' };
  const cur = await D.core().kvListRead(HELD_KEY); if (!cur || !cur.list.some(function(x){ return x && x.status === 'held'; })) return { n: 0 };
  const today = todayC(D.now()), go = [];
  const r = await D.kvListUpdate(HELD_KEY, function(l){
    let ch = false;
    l.forEach(function(x){ if (!x || x.status !== 'held') return; ch = true; if (s(x.day) >= today) { x.status = 'sending'; go.push(Object.assign({}, x)); } else { x.status = 'archived'; x.why = 'the dates passed while data-entry mode was on'; } x.doneAt = new Date(D.now()).toISOString(); });
    return ch ? { list: l } : null;
  });
  if (!r || !r.ok) return { error: 'busy' };
  let sent = 0; const dp = go.length ? await D.pa().deps() : null;
  for (const x of go) { try { await dp.sched.msgInsert(x.pid, 'c', 'gc', x.by || 'GrayCo', x.text, [], { auto: true }); sent++; } catch (e) {} }
  return { sent: sent };
}

module.exports = { D, CACHE_KEY, HELD_KEY, OFFICE, onInboxDecision, forecast, classify, daysOf, buildNotes, wxCard, wxSend, dropBefore, releaseHeld, ptKey };
