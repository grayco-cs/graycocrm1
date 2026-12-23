/* __GC_PATCH_SCHEDPLUS__ — 📅 SCHEDULE PLUS: the owner's approved scheduling improvements (12/11), built on the job schedule editor of
   patch SCHEDREAD (window._gcSchedRead) and the Schedule tab's 👷 capacity calendar (patch DEPTH2).
   1 · 📋 Templates — "sure but default blank; we choose if we want, no matter the job type, still auto blank". The job schedule editor
       (job → Schedule → ＋ Add to schedule → 🗂 Job schedule) still starts blank / with the job's own entries: nothing is applied by the
       job type. "📋 Use a template…" (optional, always starts on "— none —") offers the saved templates; Preview → "Add these N" puts
       them on the job from a start date the person picks. "💾 Save this job as a template" keeps the job's activities. Stored in gc_kv
       gc_sched_templates (admins, the office, PMs — by role): activity name, duration in work days, phase, offset in work days from the
       start — never dates, prices or people. A template is archived, never purged.
   2 · ↔ Drag to reschedule — drag an entry to another day on the Schedule tab's capacity calendar (week / 4 weeks; desktop drag, phone
       long-press then drag). The drop opens the same delay preview as the job schedule editor: "Move just this" / "Move this and
       everything after it on this job", what moves, a reason, Save → ↩ Undo. Locks are kept: a completed entry (done / complete), a
       sub's own portal day, a locked entry never moves (listed as 🔒 not moved).
   3 · ⚠ Sub double-booking — "some subs have multiple crews": 👷 Crews (default 1) on the sub's card in the Subs tab (staff, by role).
       A sub on more jobs in one day than it has crews → ⚠ on the entry (job schedule editor rows, the Schedule list, the capacity
       calendar) and a ⚠ line after a save. A warning, never a block. Nothing is sent.
   4 · 🌧 Weather day — on the job's Schedule tab and on the Schedule page: pick the day, the jobs and their entries that day (outdoor
       work ticked for you) → each chosen job's picked entries and everything after them move +1 work day (the cascade), logged on the
       job as a delay with the reason "Weather day" (the super's schedule lists it). Preview first, ↩ Undo after.
   6 · 🚗 Drive time — for each person's timed stops on a day: "≈ N min drive · Leave by h:mm" and ⚠ when back-to-back entries leave less
       time than the drive. Straight-line distance × 1.4 at 35 mph, always marked "≈". Map points come only from what the CRM already
       looked up (the job's / entry's own lat-lng, the map's and the leads' saved look-ups, the office's) — no new look-up, no new timer
       that calls the cloud; worked out when the page paints.
   7 · 📱 Sub reminder texts — the sub's own "Text me schedule reminders" switch (bid portal → My Settings, default OFF) is shown on the
       sub's 📱 Schedule texts card here (read only). The texts themselves are the server's existing sub-text clock (sub-texts-scheduled.js):
       only when the staff switch AND the sub's own switch are on, never 6 PM–7 AM, never in ⏸ data-entry mode, never a customer.
   Admins, the office and PMs (by role) change things; no texts / e-mails, no pop-ups (no alert / confirm / prompt), never shows prices.
   Console: window._gcSchedPlus = { state(), locked(r), planMove(), planDrag(), applyMoves(), undo(), planWeather(), crewConflicts(),
            crewsOf(), driveDay(), driveMin(), tplFromJob(), tplDates(), templates(), openDrag(), openWeather(), openDrive() } */
(function(){
'use strict';
if (window.__GC_SCHEDPLUS__) return; window.__GC_SCHEDPLUS__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC schedule plus]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function proj(pid){ return projects().filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail() || 'staff'; } catch (e) { return myEmail() || 'staff'; } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
/* admins, the office and PMs (an APM counts) — by role, never by name (the same rule as the job schedule editor) */
function canUse(){
  if (!myEmail()) return false;
  try { if (W._gcZipImport && typeof W._gcZipImport.canImport === 'function') return !!W._gcZipImport.canImport(); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var r = role(), u = meU();
  return /^(office|admin)|project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(r) || !!(u && (low(u.payType) === 'owner' || /^(office|admin)|project manager/i.test(s(u.role))));
}
function sched(){ return arr(crm().schedule); }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId))); }
function live(r){ return !!r && r.deleted !== true && r.archived !== true && r._deleted !== true && r.draft !== true; }
function tent(r){ return !!r && (r.scope === 'tentative' || r.tentative === true); }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function p2(n){ return (n < 10 ? '0' : '') + n; }
function isoOf(x){ return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); }
function dt(d){ return new Date(d + 'T12:00:00'); }
function today(){ return isoOf(new Date()); }
function wkday(d){ var g = dt(d).getDay(); return g !== 0 && g !== 6; }
function md(d){ if (!d10(d)) return s(d); var x = dt(d); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + (x.getMonth() + 1) + '/' + x.getDate(); }
function addCal(d, n){ var x = dt(d); x.setDate(x.getDate() + n); return isoOf(x); }
function addWork(d, n){ var x = dt(d), step = n < 0 ? -1 : 1, k = Math.abs(n); while (k > 0) { x.setDate(x.getDate() + step); var g = x.getDay(); if (g !== 0 && g !== 6) k--; } return isoOf(x); }
function addDays(d, n, unit){ if (!d10(d) || !n) return d; return unit === 'cal' ? addCal(d, n) : addWork(d, n); }
function calDiff(a, b){ return Math.round((dt(b) - dt(a)) / 864e5); }
function workDiff(a, b){ if (a === b) return 0; var n = 0, step = b > a ? 1 : -1, x = a, g = 0; while (x !== b && g++ < 4000) { x = addCal(x, step); if (wkday(x)) n += step; } return n; }
function workDays(a, b){ var n = 0; for (var x = a, g = 0; x <= (b || a) && g < 800; x = addCal(x, 1), g++) if (wkday(x)) n++; return n; }
function nextWork(d){ var x = d; while (!wkday(x)) x = addCal(x, 1); return x; }
function lsJ(k, dflt){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? dflt : v; } catch (e) { return dflt; } }

/* ── saving (the same path as the job schedule editor) ── */
function writeSched(fn, why){
  try { var fg = W.__gcFG; if (fg && fg.dirty) fg.dirty.schedule = Date.now(); } catch (e) {}
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why || 'schedule'); } catch (e) {}
  var save = function(out){ try { if (W._crm) W._crm.schedule = out; } catch (e) {} try { if (W.idbSet) W.idbSet('schedule', out); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('schedule', out); } catch (e) {} return out; };
  var done = false;
  try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ var out = fn(Array.isArray(prev) ? prev.slice() : sched().slice()); done = true; return save(out); }); } catch (e) { warn(e); }
  if (!done) save(fn(sched().slice()));
  later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
}
function patchJob(p, patch, why){ try { if (typeof W._gcxPatchJob === 'function') W._gcxPatchJob(String(p.id), patch, why); } catch (x) { warn(x); } try { Object.keys(patch).forEach(function(k){ p[k] = patch[k]; }); } catch (x) {} }
function sbBase(){ var u = ''; try { u = localStorage.getItem('grayco_sb_url') || ''; } catch (e) {} return s(u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function sbKey(){ try { return s(localStorage.getItem('grayco_sb_key')); } catch (e) { return ''; } }
function kvGet(key){
  var k = sbKey(); if (!k) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: { apikey: k }, cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  var k = sbKey(); if (!k) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}

/* ═════ locks + the cascade (one rule for the drag, the weather day and the console) ═════ */
var DONE_RX = /\b(done|complete|completed|finished|closed)\b/i;
function lockWhy(r){
  if (!r) return '';
  if (r.locked === true || r.schedLocked === true) return 'locked';
  if (r.done === true || r.completed === true || s(r.completedAt) || s(r.doneAt) || DONE_RX.test(s(r.status))) return 'completed';
  if (/^sub portal$/i.test(s(r.source)) || s(r.subEntryId)) return 'the sub’s own day — they move it in their portal';
  return '';
}
function jobRows(pid){
  return sched().filter(function(r){ return live(r) && pidOf(r) === String(pid) && r.scope !== 'personal' && d10(r.date); })
    .sort(function(a, b){ return d10(a.date) < d10(b.date) ? -1 : d10(a.date) > d10(b.date) ? 1 : s(a.title).localeCompare(s(b.title)); });
}
function endOf(r){ var b = d10(r.endDateSch) || d10(r.endDate); return b && b > d10(r.date) ? b : ''; }
function mv(r, a2, b2, how){ return { id: s(r.id), t: s(r.title), a: d10(r.date), b: endOf(r), a2: a2, b2: b2, how: how || 'move' }; }
/* move one entry n days (work / calendar) — just it, or it and every later entry of its job */
function planMove(pid, rowId, n, unit, scope){
  var rows = jobRows(pid), me = rows.filter(function(r){ return s(r.id) === s(rowId); })[0], out = { moves: [], locked: [] };
  if (!me || !n) return out;
  var d0 = d10(me.date), pick = scope === 'after' ? rows.filter(function(r){ return r === me || d10(r.date) > d0; }) : [me];
  pick.forEach(function(r){
    var why = lockWhy(r); if (why) { out.locked.push({ id: s(r.id), t: s(r.title), a: d10(r.date), why: why }); return; }
    var b = endOf(r); out.moves.push(mv(r, addDays(d10(r.date), n, unit), b ? addDays(b, n, unit) : ''));
  });
  return out;
}
/* a drop on a day → the days to move (work days between two weekdays, else calendar days) */
function planDrag(rowId, toDate, scope){
  var r = sched().filter(function(x){ return x && s(x.id) === s(rowId); })[0]; if (!r || !d10(r.date) || !d10(toDate)) return { moves: [], locked: [], n: 0 };
  var a = d10(r.date), unit = wkday(a) && wkday(toDate) ? 'work' : 'cal', n = unit === 'work' ? workDiff(a, toDate) : calDiff(a, toDate);
  var P = planMove(pidOf(r), r.id, n, unit, scope); P.n = n; P.unit = unit; P.row = r; P.pid = pidOf(r); P.to = toDate; return P;
}
/* 🌧 one weather day on one job: the picked entries on that day + everything after that day move +1 work day; a picked entry already
   under way (started before that day) keeps its start and ends a work day later */
function planWeather(pid, day, ids){
  var rows = jobRows(pid), pick = {}, out = { moves: [], locked: [] }; (ids || []).forEach(function(id){ pick[s(id)] = 1; });
  var any = rows.some(function(r){ return pick[s(r.id)] && d10(r.date) <= day && (endOf(r) || d10(r.date)) >= day; }); if (!any) return out;
  rows.forEach(function(r){
    var a = d10(r.date), b = endOf(r), on = a <= day && (b || a) >= day, take = (pick[s(r.id)] && on) || a > day; if (!take) return;
    var why = lockWhy(r); if (why) { out.locked.push({ id: s(r.id), t: s(r.title), a: a, why: why }); return; }
    if (a < day) out.moves.push(mv(r, a, addWork(b, 1), 'extend'));
    else out.moves.push(mv(r, addWork(a, 1), b ? addWork(b, 1) : ''));
  });
  return out;
}
/* write the moves + log the delay on the job (the super's schedule lists schedDelays) → an undo token */
function applyMoves(pid, moves, rec){
  var p = proj(pid); if (!p || !moves.length) return null;
  var at = nowIso(), by = myName(), map = {}; moves.forEach(function(x){ map[x.id] = x; });
  writeSched(function(list){ return list.map(function(r){ var x = r && map[s(r.id)]; if (!x || !live(r) || pidOf(r) !== String(pid) || lockWhy(r)) return r; return Object.assign({}, r, { date: x.a2 + s(r.date).slice(10), endDateSch: x.b2 || (r.endDateSch && !x.b ? r.endDateSch : ''), movedBy: by, movedAt: at, updatedAt: at }); }); }, 'schedule moved');
  var dl = Object.assign({ id: 'DL_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), by: by, at: at, moved: moves.length, unit: 'work' }, rec || {});
  patchJob(p, { schedDelays: arr(p.schedDelays).concat([dl]).slice(-100) }, 'schedule delay: ' + s(dl.title) + ' ' + (dl.days > 0 ? '+' : '') + dl.days + (dl.unit === 'cal' ? ' calendar' : ' work') + ' days' + (dl.reason ? ' (' + dl.reason + ')' : ''));
  return { pid: String(pid), moves: moves.slice(), recId: dl.id, at: at };
}
function undo(tok){
  if (!tok) return 0; var toks = Array.isArray(tok) ? tok : [tok], n = 0, at = nowIso(), by = myName();
  toks.forEach(function(u){
    var map = {}; u.moves.forEach(function(x){ map[x.id] = x; });
    writeSched(function(list){ return list.map(function(r){ var x = r && map[s(r.id)]; if (!x || !live(r) || d10(r.date) !== x.a2) return r; n++; return Object.assign({}, r, { date: x.a + s(r.date).slice(10), endDateSch: x.b || '', movedBy: by, movedAt: at, updatedAt: at }); }); }, 'schedule move undone');
    var p = proj(u.pid); if (p) patchJob(p, { schedDelays: arr(p.schedDelays).map(function(d){ return d.id === u.recId ? Object.assign({}, d, { undone: true, undoneAt: at, undoneBy: by }) : d; }) }, 'schedule delay undone');
  });
  return n;
}

/* ═════ ⚠ subs with more jobs in a day than crews ═════ */
function subsAll(){ return arr(crm().subs).concat(arr(crm().vendors)); }
function subRec(id, name){ var n = low(name); return subsAll().filter(function(x){ return (id && s(x.id) === s(id)) || (n && (low(x.company) === n || low(x.name) === n)); })[0] || null; }
function subOf(r){
  var id = s(r.schedSubId || r.subId), nm = s(r.schedSubName || r.vendor || r.subName || r.sub);
  if (!id && !nm) return null;
  var rec = subRec(id, nm); return { key: rec ? 'id:' + s(rec.id) : 'n:' + low(nm), id: rec ? s(rec.id) : id, name: rec ? s(rec.company || rec.name) : nm, rec: rec };
}
function crewsOf(rec){ var n = Math.round(+(rec && (rec.crews != null ? rec.crews : rec.crewCount)) || 0); return n >= 1 ? Math.min(n, 50) : 1; }
function spanDays(r){ var a = d10(r.date), b = endOf(r) || a, out = [], g = 0; for (var x = a; x && x <= b && g < 62; x = addCal(x, 1), g++) out.push(x); return out; }
function crewConflicts(list){
  var m = {}, out = [];
  arr(list || sched()).forEach(function(r){
    if (!live(r) || tent(r) || r.scope === 'personal' || !d10(r.date) || !pidOf(r)) return;
    var sb = subOf(r); if (!sb) return;
    spanDays(r).forEach(function(d){ var k = sb.key + '|' + d, c = m[k] || (m[k] = { sb: sb, day: d, jobs: {}, ids: [] }); c.jobs[pidOf(r)] = 1; c.ids.push(s(r.id)); });
  });
  Object.keys(m).forEach(function(k){ var c = m[k], n = Object.keys(c.jobs).length, cr = crewsOf(c.sb.rec); if (n > cr) out.push({ key: c.sb.key, subId: c.sb.id, sub: c.sb.name, day: c.day, n: n, crews: cr, ids: c.ids, pids: Object.keys(c.jobs) }); });
  return out.sort(function(a, b){ return a.day < b.day ? -1 : a.day > b.day ? 1 : a.sub.localeCompare(b.sub); });
}
var CC = { sig: '', idx: {}, list: [] };
function crewIndex(){
  var L = sched(), sig = L.length + ':' + subsAll().map(function(x){ return s(x.id) + crewsOf(x); }).join(',') + ':' + L.reduce(function(a, r){ return a + (r.updatedAt ? s(r.updatedAt).length + s(r.date) + s(r.endDateSch) : 1); }, '').length;
  if (sig === CC.sig) return CC;
  var list = crewConflicts(L), idx = {}; list.forEach(function(c){ c.ids.forEach(function(id){ (idx[id] = idx[id] || []).push(c); }); });
  CC = { sig: sig, idx: idx, list: list }; return CC;
}
function crewText(c){ return c.sub + ' on ' + c.n + ' jobs ' + md(c.day) + ' (' + c.crews + ' crew' + (c.crews === 1 ? '' : 's') + ')'; }
function crewFor(ids){ var C = crewIndex(), seen = {}, out = []; ids.forEach(function(id){ (C.idx[id] || []).forEach(function(c){ var k = c.key + c.day; if (!seen[k]) { seen[k] = 1; out.push(c); } }); }); return out; }
function crewWarnHtml(list){ if (!list.length) return ''; return '<div class="gc-sp-warn" data-sp-crewwarn>⚠ Sub double-booked: ' + list.slice(0, 6).map(function(c){ return esc(crewText(c)); }).join(' · ') + (list.length > 6 ? ' · +' + (list.length - 6) + ' more' : '') + '. A warning only — nothing was blocked; change the crews on the sub’s card (Subs tab).</div>'; }
/* what a planned move would cause (the conflicts on the moved entries' new days) */
function crewAfter(pid, moves){
  var map = {}; moves.forEach(function(x){ map[x.id] = x; });
  var test = sched().map(function(r){ var x = r && map[s(r.id)]; return x ? Object.assign({}, r, { date: x.a2, endDateSch: x.b2 }) : r; });
  var ids = {}; moves.forEach(function(x){ ids[x.id] = 1; });
  return crewConflicts(test).filter(function(c){ return c.ids.some(function(id){ return ids[id]; }); });
}

/* ═════ 🚗 drive time (≈, from the map points the CRM already has) ═════ */
function gk(a){ return low(a).replace(/[^a-z0-9]+/g, ' ').trim(); }
function numLL(la, ln){ la = +la; ln = +ln; return isFinite(la) && isFinite(ln) && la && ln && Math.abs(la) <= 90 && Math.abs(ln) <= 180 ? { lat: la, lng: ln } : null; }
var GEOC = { at: 0, m1: {}, m2: {}, office: null };
function geoCaches(){ if (Date.now() - GEOC.at < 20000) return GEOC; GEOC = { at: Date.now(), m1: lsJ('gcu_geo', {}) || {}, m2: lsJ('gc_leads_geo_v1', {}) || {}, office: lsJ('gc_office_geo_v1', null) }; return GEOC; }
function llOf(o){ if (!o) return null; return numLL(o.geoLat, o.geoLng) || numLL(o.lat, o.lng) || numLL(o.latitude, o.longitude) || numLL(o.lat, o.lon) || (o.geo && numLL(o.geo.lat, o.geo.lng)) || (o.jurisdiction && numLL(o.jurisdiction.lat, o.jurisdiction.lng)) || null; }
function geoAddr(a){ if (!s(a)) return null; var G = geoCaches(), k = gk(a), x = G.m1[k] || G.m2[k]; return x ? numLL(x.lat, x.lng) : null; }
function placeOf(r){ var p = proj(pidOf(r)), a = s(r.address) || s(p && (p.address || p.jobAddress)); return { addr: a, ll: llOf(r) || (s(r.address) ? geoAddr(r.address) : null) || llOf(p) || geoAddr(a), pid: pidOf(r), job: s(p && p.name) }; }
function miles(a, b){ var R = 3958.8, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLn = (b.lng - a.lng) * r, x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLn / 2) * Math.sin(dLn / 2); return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); }
function driveMin(a, b){ if (!a || !b) return null; var mi = miles(a, b) * 1.4; return mi < 0.2 ? 0 : Math.max(1, Math.round(mi / 35 * 60)); }
function tmin(t){ t = low(t).replace(/\s+/g, ''); var m = /^(\d{1,2})(?::(\d{2}))?(a|am|p|pm)?$/.exec(t); if (!m) return null; var h = +m[1], mi = m[2] ? +m[2] : 0; if (h > 23 || mi > 59) return null; if (m[3] && /p/.test(m[3]) && h < 12) h += 12; if (m[3] && /a/.test(m[3]) && h === 12) h = 0; return h * 60 + mi; }
function hm(min){ min = ((min % 1440) + 1440) % 1440; var h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + ':' + p2(m) + (h >= 12 ? ' PM' : ' AM'); }
/* a day → [{ person, stops: [{ id, t, start, end, place, drive, miles, leaveBy, tight, from }] }] */
function driveDay(day){
  var by = {}, G = geoCaches(), office = G.office && numLL(G.office.lat, G.office.lng);
  sched().forEach(function(r){
    if (!live(r) || tent(r) || !d10(r.date)) return;
    var a = d10(r.date), b = endOf(r) || a; if (day < a || day > b) return;
    var st = tmin(r.time); if (st == null) return;
    var who = s(r.assignee) || s(r.schedFor); if (!who) return;
    var en = tmin(r.endTime); if (en == null || en <= st) en = st + 60;
    (by[who] = by[who] || []).push({ id: s(r.id), t: s(r.title), start: st, end: en, place: placeOf(r) });
  });
  return Object.keys(by).sort().map(function(who){
    var L = by[who].sort(function(x, y){ return x.start - y.start; });
    L.forEach(function(x, i){
      var prev = L[i - 1], from = prev ? prev.place : null;
      if (prev) {
        var same = from.pid && from.pid === x.place.pid && gk(from.addr) === gk(x.place.addr);
        x.drive = same ? 0 : driveMin(from.ll, x.place.ll); x.miles = same ? 0 : (from.ll && x.place.ll ? Math.round(miles(from.ll, x.place.ll) * 1.4 * 10) / 10 : null);
        x.from = prev.t; x.gap = x.start - prev.end;
        if (x.drive != null) { x.leaveBy = x.start - x.drive; x.tight = x.gap < x.drive; }
        else x.noMap = !x.place.ll ? x.place.job || x.t : from.job || prev.t;
      } else if (office && x.place.ll) { x.drive = driveMin(office, x.place.ll); x.miles = Math.round(miles(office, x.place.ll) * 1.4 * 10) / 10; x.leaveBy = x.start - x.drive; x.from = 'the office'; }
    });
    return { person: who, stops: L };
  });
}
function driveLine(x){
  if (x.drive == null) return x.noMap ? '<span class="mut">📍 no map point yet for ' + esc(x.noMap) + '</span>' : '';
  return (x.drive === 0 ? 'same place' : '≈ ' + x.drive + ' min drive' + (x.miles ? ' (≈ ' + x.miles + ' mi)' : '')) + ' · <b>Leave by ' + esc(hm(x.leaveBy)) + '</b>' + (x.from ? ' <span class="mut">from ' + esc(x.from) + '</span>' : '') +
    (x.tight ? ' <span class="gc-sp-tight" data-sp-tight>⚠ too tight — ' + (x.gap <= 0 ? 'no time' : 'only ' + x.gap + ' min') + ' after ' + esc(x.from) + ' for a ≈ ' + x.drive + ' min drive</span>' : '');
}

/* ═════ 📋 templates (gc_kv gc_sched_templates) ═════ */
var TPL = { list: null, at: 0, busy: false, pick: '', start: '', preview: null, name: '', msg: '', pid: '' };
var PHASES = ['Start-up', 'Rough-in', 'Finishes', 'Closeout'];
function phaseOf(t){ try { return s(W._gcSchedRead && W._gcSchedRead.phaseOf ? W._gcSchedRead.phaseOf(t) : '') || ''; } catch (e) { return ''; } }
function tplNorm(v){ var L = Array.isArray(v) ? v : (v && Array.isArray(v.list) ? v.list : []); return L.filter(function(t){ return t && s(t.id) && s(t.name) && Array.isArray(t.items); }); }
function tplLoad(force){
  if (TPL.busy || (!force && TPL.list && Date.now() - TPL.at < 120000)) return Promise.resolve(TPL.list || []);
  TPL.busy = true;
  return kvGet('gc_sched_templates').then(function(v){ TPL.busy = false; TPL.list = tplNorm(v); TPL.at = Date.now(); return TPL.list; }, function(){ TPL.busy = false; TPL.list = TPL.list || []; return TPL.list; });
}
function templates(){ return (TPL.list || []).filter(function(t){ return t.archived !== true; }); }
/* a job's activities → template items: name, work days, phase, offset (work days from the first start) — never dates / prices / people */
function tplFromJob(pid){
  var rows = jobRows(pid).filter(function(r){ return !tent(r) && r.source !== 'autokey' && !r._autoBookend && !r.fromOrder && !/^sub portal$/i.test(s(r.source)) && s(r.title); });
  if (!rows.length) return [];
  var s0 = rows.reduce(function(m, r){ return d10(r.date) < m ? d10(r.date) : m; }, d10(rows[0].date)), base = nextWork(s0);
  return rows.map(function(r){ var a = d10(r.date), b = endOf(r) || a, ph = PHASES.indexOf(s(r.schedPhase)) >= 0 ? s(r.schedPhase) : (phaseOf(s(r.title)) || '');
    return { name: s(r.title).replace(/^[⚙📄]\s*/, '').slice(0, 120), days: Math.max(1, workDays(a, b)), phase: ph, offset: Math.max(0, workDiff(base, nextWork(a))) }; });
}
function tplDates(items, start){
  var S = nextWork(start);
  return arr(items).map(function(x){ var off = Math.max(0, Math.round(+x.offset || 0)), n = Math.max(1, Math.round(+x.days || 1)), a = off ? addWork(S, off) : S; return { name: s(x.name), a: a, b: n > 1 ? addWork(a, n - 1) : '', days: n, phase: PHASES.indexOf(s(x.phase)) >= 0 ? s(x.phase) : '' }; });
}
function tplSave(pid, name){
  var items = tplFromJob(pid); if (!items.length) return Promise.resolve({ ok: false, error: 'The job has no activities with dates to save yet.' });
  name = s(name).slice(0, 80); if (!name) return Promise.resolve({ ok: false, error: 'Give the template a name.' });
  var rec = { id: 'TPL_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, items: items, by: myName(), at: nowIso() };
  return kvGet('gc_sched_templates').then(function(v){
    var cur = tplNorm(v), have = {}; cur.forEach(function(t){ have[t.id] = 1; });
    (TPL.list || []).forEach(function(t){ if (!have[t.id]) cur.push(t); });
    cur.push(rec); return kvPut('gc_sched_templates', { v: 1, list: cur }).then(function(ok){ if (ok) { TPL.list = cur; TPL.at = Date.now(); } return { ok: ok, rec: rec, error: ok ? '' : 'Could not save — check the connection.' }; });
  });
}
function tplArchive(id){
  return kvGet('gc_sched_templates').then(function(v){
    var cur = tplNorm(v), at = nowIso(), by = myName(), n = 0;
    cur = cur.map(function(t){ if (t.id !== id || t.archived === true) return t; n++; return Object.assign({}, t, { archived: true, archivedAt: at, archivedBy: by }); });
    if (!n) return false;
    return kvPut('gc_sched_templates', { v: 1, list: cur }).then(function(ok){ if (ok) { TPL.list = cur; TPL.at = Date.now(); } return ok; });
  });
}
function tplApply(pid, tplId, start){
  var p = proj(pid), t = templates().filter(function(x){ return x.id === tplId; })[0]; if (!p || !t || !d10(start)) return 0;
  var by = myName(), at = nowIso(), recs = tplDates(t.items, start).map(function(x, i){
    return { id: 'SB_' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6), pid: String(p.id), title: x.name, desc: x.name, date: x.a, endDateSch: x.b, time: '', endTime: '', type: 'work', assignee: '', vendor: '', address: s(p.address),
      scope: 'company', tentative: false, customerVisible: false, notify: false, source: 'schedbuild', buildMode: 'template', tplId: t.id, by: by, createdBy: by, createdAt: at, updatedAt: at, schedPhase: x.phase || undefined, notes: 'From template “' + t.name + '” (Job schedule)' };
  });
  writeSched(function(list){ return list.concat(recs); }, 'schedule template applied');
  return recs.length;
}

/* ═════ the panel (one at a time: drag move / weather day / drive times) ═════ */
var PN = { el: null, kind: '', st: null };
function css(){
  if (D.getElementById('gc-sp-css')) return;
  var st = D.createElement('style'); st.id = 'gc-sp-css';
  st.textContent = '#gc-sp-ov{position:fixed;inset:0;z-index:100070;background:rgba(15,23,42,.28);display:flex;align-items:flex-start;justify-content:center;padding:40px 12px;overflow:auto;font:13px/1.45 Inter,-apple-system,Arial,sans-serif;color:#1f2937}' +
    '#gc-sp-ov .bx{background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 18px 50px rgba(15,23,42,.18);width:min(720px,100%);padding:14px 16px;box-sizing:border-box}#gc-sp-ov h3{margin:0 0 4px;font-size:16px}' +
    '#gc-sp-ov .mut,.gc-sp-tpl .mut,#gc-sp-drive .mut{color:#64748b;font-size:12px}#gc-sp-ov .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}' +
    '#gc-sp-ov button,.gc-sp-tpl button,#gc-sp-drive button,.gc-sp-crews button,.gc-sp-b{font:600 12px Inter,Arial,sans-serif;border-radius:7px;padding:5px 10px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#334155}' +
    '#gc-sp-ov button.on{background:#eff6ff;border-color:#3b82f6;color:#1d4ed8}#gc-sp-ov button.go,.gc-sp-tpl button.go{background:#16a34a;border-color:#16a34a;color:#fff}#gc-sp-ov button[disabled]{opacity:.5;cursor:not-allowed}' +
    '#gc-sp-ov input,#gc-sp-ov select,.gc-sp-tpl input,.gc-sp-tpl select,#gc-sp-drive input,.gc-sp-crews input{font:13px Inter,Arial,sans-serif;border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;background:#fff;color:#1f2937;max-width:100%;box-sizing:border-box}' +
    '#gc-sp-ov .pv{margin-top:8px;font-size:12.5px;line-height:1.6;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px}#gc-sp-ov .lk{color:#64748b}#gc-sp-ov .ok{margin-top:8px;color:#166534;font-weight:600}' +
    '#gc-sp-ov .job{border-top:1px solid #eef2f7;padding:6px 0}#gc-sp-ov label{display:inline-flex;gap:5px;align-items:center;margin-right:10px}' +
    '.gc-sp-warn{margin-top:8px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:6px 10px;font:600 12px Inter,Arial,sans-serif}' +
    '.gc-sp-chip{display:inline-block;background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:999px;padding:0 7px;font:600 11px Inter,Arial,sans-serif;margin:2px 4px 0 0;white-space:nowrap}' +
    '.gc-sp-lv{display:inline-block;background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:999px;padding:0 7px;font:600 11px Inter,Arial,sans-serif;margin:2px 4px 0 0;white-space:nowrap}.gc-sp-lv.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b}' +
    '.gc-sp-tight{color:#b91c1c;font-weight:600}.gc-sp-tpl{margin:8px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}.gc-sp-tpl .r{display:flex;gap:6px;flex-wrap:wrap;align-items:center}' +
    '#gc-sp-bar{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}#gc-sp-drive{margin:6px 0 10px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;font:13px Inter,Arial,sans-serif;color:#1f2937}' +
    '#gc-sp-drive .per{border-top:1px solid #eef2f7;padding:5px 0}#gc-sp-drive .st{padding:2px 0 2px 10px}.gc-sp-crews{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0}.gc-sp-crews input{width:70px}' +
    '.gc-sp-self{flex-basis:100%;font-size:12px;color:#334155}.gc-sp-self b.on{color:#166534}.gc-sp-self b.off{color:#9a3412}' +
    '.gc-sp-ghost{position:fixed;z-index:100080;pointer-events:none;background:#fff;border:2px solid #16a34a;border-radius:8px;padding:3px 8px;font:600 12px Inter,Arial,sans-serif;box-shadow:0 8px 20px rgba(15,23,42,.2)}.gc-sp-over{outline:2px dashed #16a34a!important;outline-offset:-2px}.dp2-chip.gc-sp-held{opacity:.5}' +
    '@media (max-width:600px){#gc-sp-ov{padding:12px 8px}#gc-sp-ov .bx{padding:12px}}';
  D.head.appendChild(st);
}
function panelOpen(kind, st){
  css(); panelClose();
  var ov = D.createElement('div'); ov.id = 'gc-sp-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-sp-kind', kind);
  ov.innerHTML = '<div class="bx"></div>'; D.body.appendChild(ov);
  ov.addEventListener('click', function(e){ if (e.target === ov) panelClose(); else panelClick(e); });
  ov.addEventListener('input', panelInput); ov.addEventListener('change', panelChange);
  PN = { el: ov, kind: kind, st: st }; panelRender(); return ov;
}
function panelClose(){ if (PN.el && PN.el.parentNode) PN.el.parentNode.removeChild(PN.el); PN = { el: null, kind: '', st: null }; }
function bx(){ return PN.el ? PN.el.querySelector('.bx') : null; }
function movesHtml(P){
  return '<div class="pv" data-sp-preview>' + (P.moves.length ? '<b>What moves (' + P.moves.length + '):</b>' + P.moves.map(function(x){ return '<div data-sp-mv="' + esc(x.id) + '">' + esc(x.t) + ': ' + esc(md(x.a)) + (x.b ? '–' + esc(md(x.b)) : '') + ' → <b>' + esc(md(x.a2)) + (x.b2 ? '–' + esc(md(x.b2)) : '') + '</b>' + (x.how === 'extend' ? ' <span class="mut">(under way — ends a day later)</span>' : '') + '</div>'; }).join('') : '<span class="mut">Nothing to move.</span>') +
    (P.locked.length ? '<div class="lk" data-sp-locked>🔒 Not moved: ' + P.locked.map(function(x){ return esc(x.t) + ' (' + esc(x.why) + ')'; }).join(' · ') + '</div>' : '') + '</div>';
}
function doneHtml(st){ return st.done ? '<div class="ok" data-sp-done>' + esc(st.done) + (st.undo ? ' <button type="button" data-sp-undo>↩ Undo</button>' : '') + '</div>' + (st.warn || '') : ''; }
function panelRender(){
  var b = bx(); if (!b) return; var st = PN.st, h = '';
  if (PN.kind === 'drag') {
    var P = planDrag(st.id, st.to, st.scope), r = P.row || {}, p = proj(P.pid) || {}, lk = lockWhy(r);
    st.P = P;
    h = '<h3>↔ Move ' + esc(s(r.title)) + '</h3><div class="mut">' + esc(s(p.name)) + ' · ' + esc(md(d10(r.date))) + ' → <b>' + esc(md(st.to)) + '</b>' + (P.n ? ' (' + (P.n > 0 ? '+' : '') + P.n + (P.unit === 'cal' ? ' calendar' : ' work') + ' day' + (Math.abs(P.n) === 1 ? '' : 's') + ')' : '') + '</div>';
    if (st.done) h += doneHtml(st);
    else if (lk) h += '<div class="pv" data-sp-lockmsg>🔒 ' + esc(s(r.title)) + ' is ' + esc(lk) + ' — it does not move.</div>';
    else if (!P.n) h += '<div class="pv mut">Same day — nothing to move.</div>';
    else {
      h += '<div class="row"><button type="button" data-sp-scope="one" class="' + (st.scope !== 'after' ? 'on' : '') + '">Move just this</button><button type="button" data-sp-scope="after" class="' + (st.scope === 'after' ? 'on' : '') + '">Move this and everything after it on this job</button></div>' +
        '<div class="row"><input data-sp-why value="' + esc(st.why || '') + '" placeholder="Reason (kept on the job — e.g. inspection moved)" style="flex:1 1 280px"></div>' + movesHtml(P) + crewWarnHtml(crewAfter(P.pid, P.moves)).replace('nothing was blocked', 'nothing will be blocked') +
        '<div class="row"><button type="button" class="go" data-sp-save' + (P.moves.length ? '' : ' disabled') + '>Save the move</button><button type="button" data-sp-close>Cancel</button><span class="mut">Only this job’s entries move. Nobody is told.</span></div>';
    }
    if (st.done || lk || !P.n) h += '<div class="row"><button type="button" data-sp-close>Close</button></div>';
  } else if (PN.kind === 'wx') {
    h = '<h3>🌧 Weather day</h3><div class="mut">The picked entries and everything after them on each picked job move +1 work day; logged on the job as “Weather day”. Nobody is told.</div>';
    if (st.done) h += doneHtml(st) + '<div class="row"><button type="button" data-sp-close>Close</button></div>';
    else {
      h += '<div class="row"><b>Day</b> <input type="date" data-sp-wxday value="' + esc(st.day) + '"></div>';
      var jobs = wxJobs(st), plans = [];
      if (!jobs.length) h += '<div class="pv mut" data-sp-wxnone>No firm entries on ' + esc(md(st.day)) + (st.pid ? ' for this job' : '') + '.</div>';
      jobs.forEach(function(J){
        var on = st.jobs[J.pid] !== false && (st.jobs[J.pid] === true || J.outdoor);
        h += '<div class="job" data-sp-wxjob="' + esc(J.pid) + '"><label><input type="checkbox" data-sp-wxj="' + esc(J.pid) + '"' + (on ? ' checked' : '') + '> <b>' + esc(J.name) + '</b></label>' +
          J.rows.map(function(r){ var k = s(r.id), c = st.rows[k] != null ? st.rows[k] : OUTDOOR_RX.test(s(r.title)), lk = lockWhy(r); return '<label' + (lk ? ' title="' + esc(lk) + '"' : '') + '><input type="checkbox" data-sp-wxr="' + esc(k) + '"' + (c ? ' checked' : '') + (lk ? ' disabled' : '') + '> ' + esc(s(r.title)) + (OUTDOOR_RX.test(s(r.title)) ? ' <span class="mut">outdoor</span>' : '') + (lk ? ' 🔒' : '') + '</label>'; }).join('') + '</div>';
        if (on) { var P2 = planWeather(J.pid, st.day, J.rows.filter(function(r){ var k = s(r.id); return st.rows[k] != null ? st.rows[k] : OUTDOOR_RX.test(s(r.title)); }).map(function(r){ return s(r.id); })); if (P2.moves.length || P2.locked.length) plans.push({ J: J, P: P2 }); }
      });
      st.plans = plans;
      if (plans.length) h += plans.map(function(x){ return '<div data-sp-wxpv="' + esc(x.J.pid) + '"><b>' + esc(x.J.name) + '</b>' + movesHtml(x.P) + '</div>'; }).join('') + crewWarnHtml([].concat.apply([], plans.map(function(x){ return crewAfter(x.J.pid, x.P.moves); }))).replace('nothing was blocked', 'nothing will be blocked');
      h += '<div class="row"><button type="button" class="go" data-sp-wxsave' + (plans.some(function(x){ return x.P.moves.length; }) ? '' : ' disabled') + '>Save the weather day</button><button type="button" data-sp-close>Cancel</button></div>';
    }
  }
  b.innerHTML = h;
}
var OUTDOOR_RX = /roof|site ?work|\bsite\b|excavat|grad(e|ing)|footing|foundation|concrete|slab|pour|paving|asphalt|landscap|exterior|siding|stucco|masonry|brick|gutter|fence|deck|fram(e|ing)|dirt|survey|demo(lition)?\b|dumpster|seal ?coat|striping|\bsod\b|irrigation|underground|trench|building pad|\bpad\b|pier|crane|steel erect|window install|dry.?in/i;
function wxJobs(st){
  var by = {};
  (window._gcPMNoCo && !st.pid ? window._gcPMNoCo.sched(sched()) : sched()).forEach(function(r){
    if (!live(r) || tent(r) || r.scope === 'personal' || !d10(r.date)) return;
    var pid = pidOf(r); if (!pid || (st.pid && pid !== st.pid)) return;
    var a = d10(r.date), b = endOf(r) || a; if (st.day < a || st.day > b) return;
    (by[pid] = by[pid] || []).push(r);
  });
  return Object.keys(by).map(function(pid){ var p = proj(pid); return { pid: pid, name: s(p && p.name) || pid, rows: by[pid], outdoor: by[pid].some(function(r){ return OUTDOOR_RX.test(s(r.title)) && !lockWhy(r); }) }; })
    .filter(function(J){ var p = proj(J.pid); return p && p.deleted !== true && p.archived !== true; }).sort(function(a, b){ return a.name.localeCompare(b.name); });
}
function panelClick(e){
  var t = e.target.closest ? e.target.closest('button') : null; if (!t || !PN.el || !PN.el.contains(t)) return;
  var st = PN.st;
  if (t.hasAttribute('data-sp-close')) { panelClose(); repaintCal(); return; }
  if (t.hasAttribute('data-sp-undo')) { var n = undo(st.undo); st.undo = null; st.done = '↩ Undone — ' + n + ' entr' + (n === 1 ? 'y' : 'ies') + ' back where ' + (n === 1 ? 'it was' : 'they were') + '.'; st.warn = ''; panelRender(); repaintCal(); return; }
  if (!canUse()) return;
  if (t.hasAttribute('data-sp-scope')) { st.scope = t.getAttribute('data-sp-scope'); panelRender(); return; }
  if (t.hasAttribute('data-sp-save') && PN.kind === 'drag') {
    var P = planDrag(st.id, st.to, st.scope); if (!P.moves.length) return;
    var me = P.moves.filter(function(x){ return x.id === s(st.id); })[0] || P.moves[0];
    var tok = applyMoves(P.pid, P.moves, { rowId: s(st.id), title: me.t, days: P.n, unit: P.unit, scope: st.scope === 'after' ? 'after' : 'one', reason: s(st.why).slice(0, 300) || 'Moved on the calendar', from: me.a, to: me.a2, how: 'drag' });
    st.undo = tok; st.done = '✓ ' + me.t + ' moved to ' + md(me.a2) + (P.moves.length > 1 ? ' with ' + (P.moves.length - 1) + ' entr' + (P.moves.length === 2 ? 'y' : 'ies') + ' after it' : '') + (P.locked.length ? ' (' + P.locked.length + ' 🔒 left in place)' : '') + ' — logged on the job. Nobody was told.';
    st.warn = crewWarnHtml(crewFor(P.moves.map(function(x){ return x.id; }))); later(function(){ if (PN.st === st) { st.warn = crewWarnHtml(crewFor(P.moves.map(function(x){ return x.id; }))); panelRender(); } }, 400);
    panelRender(); repaintCal(); return;
  }
  if (t.hasAttribute('data-sp-wxsave') && PN.kind === 'wx') {
    panelRender(); var toks = [], nMv = 0, ids = [];
    (st.plans || []).forEach(function(x){ if (!x.P.moves.length) return; var tk = applyMoves(x.J.pid, x.P.moves, { rowId: x.P.moves[0].id, title: 'Weather day ' + md(st.day) + ' — ' + x.P.moves.length + ' entr' + (x.P.moves.length === 1 ? 'y' : 'ies'), days: 1, unit: 'work', scope: 'after', reason: 'Weather day', day: st.day, from: st.day, to: addWork(st.day, 1), how: 'weather' }); if (tk) { toks.push(tk); nMv += x.P.moves.length; x.P.moves.forEach(function(m){ ids.push(m.id); }); } });
    st.undo = toks.length ? toks : null; st.done = toks.length ? '✓ Weather day ' + md(st.day) + ' logged on ' + toks.length + ' job' + (toks.length === 1 ? '' : 's') + ' — ' + nMv + ' entr' + (nMv === 1 ? 'y' : 'ies') + ' moved +1 work day. Nobody was told.' : 'Nothing moved.';
    later(function(){ if (PN.st === st) { st.warn = crewWarnHtml(crewFor(ids)); panelRender(); } }, 400);
    panelRender(); return;
  }
}
function panelInput(e){ var t = e.target; if (!PN.st || !t) return; if (t.hasAttribute('data-sp-why')) PN.st.why = t.value; }
function panelChange(e){
  var t = e.target, st = PN.st; if (!st || !t) return;
  if (t.hasAttribute('data-sp-wxday') && d10(t.value)) { st.day = t.value; st.rows = {}; st.jobs = {}; panelRender(); return; }
  if (t.hasAttribute('data-sp-wxj')) { st.jobs[t.getAttribute('data-sp-wxj')] = !!t.checked; panelRender(); return; }
  if (t.hasAttribute('data-sp-wxr')) { st.rows[t.getAttribute('data-sp-wxr')] = !!t.checked; panelRender(); return; }
}
function openDrag(id, to){ if (!canUse()) return null; return panelOpen('drag', { id: s(id), to: d10(to), scope: 'one', why: '' }); }
function openWeather(pid, day){ if (!canUse()) return null; return panelOpen('wx', { pid: pid ? String(pid) : '', day: d10(day) || today(), rows: {}, jobs: {} }); }
/* the capacity calendar paints itself again (its own span picker) */
function repaintCal(){ try { var sel = D.querySelector('.dp2-ov select[data-a="span"]'); if (sel) sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }

/* ═════ ↔ drag on the capacity calendar: desktop drag + phone long-press ═════ */
var DG = { id: '', t: null, touch: null, ghost: null, over: null, eat: 0 };
D.addEventListener('dragstart', function(e){ var c = e.target && e.target.closest ? e.target.closest('.dp2-cap .dp2-chip[data-id]') : null; DG.id = c ? c.getAttribute('data-id') : ''; }, true);
D.addEventListener('drop', function(e){
  var td = e.target && e.target.closest ? e.target.closest('.dp2-cap [data-drop]') : null; if (!td || !DG.id) return;
  var id = DG.id, to = s(td.getAttribute('data-drop')).split('|')[1], r = sched().filter(function(x){ return x && s(x.id) === id; })[0];
  if (!canUse()) { if (r && lockWhy(r)) { e.preventDefault(); e.stopPropagation(); DG.id = ''; } return; }   /* others: the calendar's own move, but never a locked entry */
  e.preventDefault(); e.stopPropagation(); DG.id = '';
  if (d10(to)) openDrag(id, to);
}, true);
function cellAt(x, y){ var el = D.elementFromPoint(x, y); return el && el.closest ? el.closest('.dp2-cap [data-drop]') : null; }
function ghostEnd(){ if (DG.ghost) DG.ghost.remove(); DG.ghost = null; if (DG.over) DG.over.classList.remove('gc-sp-over'); DG.over = null; if (DG.touch && DG.touch.chip) DG.touch.chip.classList.remove('gc-sp-held'); }
D.addEventListener('touchstart', function(e){
  var c = e.target && e.target.closest ? e.target.closest('.dp2-cap .dp2-chip[data-id]') : null; if (!c || e.touches.length !== 1) return;
  var t0 = e.touches[0]; DG.touch = { chip: c, id: c.getAttribute('data-id'), x: t0.clientX, y: t0.clientY, on: false };
  if (DG.t) clearTimeout(DG.t);
  DG.t = later(function(){ var T = DG.touch; if (!T) return; T.on = true; c.classList.add('gc-sp-held'); css(); var g = D.createElement('div'); g.className = 'gc-sp-ghost'; g.textContent = '↔ ' + s(c.getAttribute('title') || c.textContent); g.style.left = (T.x + 8) + 'px'; g.style.top = (T.y - 30) + 'px'; D.body.appendChild(g); DG.ghost = g; try { if (navigator.vibrate) navigator.vibrate(15); } catch (x) {} }, 450);
}, { capture: true, passive: true });
D.addEventListener('touchmove', function(e){
  var T = DG.touch; if (!T) return; var p = e.touches[0];
  if (!T.on) { if (Math.abs(p.clientX - T.x) > 10 || Math.abs(p.clientY - T.y) > 10) { clearTimeout(DG.t); DG.touch = null; } return; }
  e.preventDefault(); T.x = p.clientX; T.y = p.clientY;
  if (DG.ghost) { DG.ghost.style.left = (T.x + 8) + 'px'; DG.ghost.style.top = (T.y - 30) + 'px'; }
  var cell = cellAt(T.x, T.y); if (cell !== DG.over) { if (DG.over) DG.over.classList.remove('gc-sp-over'); DG.over = cell; if (cell) cell.classList.add('gc-sp-over'); }
}, { capture: true, passive: false });
D.addEventListener('touchend', function(e){
  var T = DG.touch; clearTimeout(DG.t); if (!T) return; DG.touch = null;
  if (!T.on) return;
  var cell = DG.over || cellAt(T.x, T.y); ghostEnd(); T.chip.classList.remove('gc-sp-held'); DG.eat = Date.now();
  try { e.preventDefault(); } catch (x) {}
  if (cell) { var to = s(cell.getAttribute('data-drop')).split('|')[1]; if (d10(to)) openDrag(T.id, to); }
}, { capture: true, passive: false });
D.addEventListener('touchcancel', function(){ clearTimeout(DG.t); ghostEnd(); DG.touch = null; }, true);
D.addEventListener('click', function(e){ if (DG.eat && Date.now() - DG.eat < 700 && e.target && e.target.closest && e.target.closest('.dp2-cap')) { e.preventDefault(); e.stopPropagation(); DG.eat = 0; } }, true);   /* the long-press is not a tap on the job */

/* ═════ painting (the 1.5 s look at the page — no cloud calls) ═════ */
function onSchedulePage(){ return [].slice.call(D.querySelectorAll('h1')).some(function(h){ return /^Schedule\b/.test(s(h.textContent)); }); }
function schedH1(){ return [].slice.call(D.querySelectorAll('h1')).filter(function(h){ return /^Schedule\b/.test(s(h.textContent)); })[0] || null; }
var DRV = { open: false, day: '' };
try { DRV.open = localStorage.getItem('gc_sp_drive_open') === '1'; } catch (e) {}
function paintBar(){
  var h1 = schedH1(), bar = D.getElementById('gc-sp-bar'), card = D.getElementById('gc-sp-drive');
  if (!h1 || !myEmail()) { if (bar) bar.remove(); if (card) card.remove(); return; }
  css();
  var host = h1.parentNode; if (!host) return;
  if (!bar) { bar = D.createElement('div'); bar.id = 'gc-sp-bar'; bar.setAttribute('data-gc-keep', '1');
    bar.innerHTML = (canUse() ? '<button type="button" class="gc-sp-b" data-sp-wxopen>🌧 Weather day</button>' : '') + '<button type="button" class="gc-sp-b" data-sp-drvopen>🚗 Drive times</button>';
    bar.addEventListener('click', function(e){ var b = e.target.closest ? e.target.closest('button') : null; if (!b) return; if (b.hasAttribute('data-sp-wxopen')) openWeather('', today()); if (b.hasAttribute('data-sp-drvopen')) { DRV.open = !DRV.open; try { localStorage.setItem('gc_sp_drive_open', DRV.open ? '1' : '0'); } catch (x) {} paintDrive(true); } });
  }
  if (bar.parentNode !== host || bar.previousElementSibling !== h1) host.insertBefore(bar, h1.nextSibling);
  paintDrive(false);
}
function paintDrive(force){
  var bar = D.getElementById('gc-sp-bar'), card = D.getElementById('gc-sp-drive');
  if (!bar || !DRV.open) { if (card) card.remove(); return; }
  if (!DRV.day) DRV.day = today();
  var data = driveDay(DRV.day), sig = DRV.day + JSON.stringify(data.map(function(P){ return [P.person, P.stops.map(function(x){ return [x.id, x.start, x.drive, x.leaveBy, x.tight]; })]; }));
  if (!card) { card = D.createElement('div'); card.id = 'gc-sp-drive'; card.setAttribute('data-gc-keep', '1');
    card.addEventListener('click', function(e){ var b = e.target.closest ? e.target.closest('[data-sp-dd]') : null; if (!b) return; DRV.day = addCal(DRV.day, +b.getAttribute('data-sp-dd')); paintDrive(true); });
    card.addEventListener('change', function(e){ if (e.target && e.target.hasAttribute('data-sp-dday') && d10(e.target.value)) { DRV.day = e.target.value; paintDrive(true); } });
  }
  if (card.previousElementSibling !== bar) bar.parentNode.insertBefore(card, bar.nextSibling);
  if (!force && card.__sig === sig) return; card.__sig = sig;
  card.innerHTML = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🚗 Drive times</b><button type="button" data-sp-dd="-1">◀</button><input type="date" data-sp-dday value="' + esc(DRV.day) + '"><button type="button" data-sp-dd="1">▶</button><span class="mut">≈ estimate: straight-line distance × 1.4 at 35 mph, from the map points already in the CRM. Each person’s timed stops.</span></div>' +
    (data.length ? data.map(function(P){ return '<div class="per" data-sp-person="' + esc(P.person) + '"><b>👤 ' + esc(P.person) + '</b>' + P.stops.map(function(x){ return '<div class="st" data-sp-stop="' + esc(x.id) + '">' + esc(hm(x.start)) + ' ' + esc(x.t) + (x.place.job ? ' — ' + esc(x.place.job) : '') + (x.place.addr ? ' <span class="mut">' + esc(x.place.addr.split(',')[0]) + '</span>' : '') + '<br><span>' + driveLine(x) + '</span></div>'; }).join('') + '</div>'; }).join('') : '<div class="mut" data-sp-drvnone>No timed stops with a person on ' + esc(md(DRV.day)) + '.</div>');
}
/* the Schedule list's rows: ⚠ crew chips and 🚗 leave-by on the matching entries (date + title + job) */
function listTable(){ var main = D.querySelector('main') || D.getElementById('root'); if (!main) return null; return [].slice.call(main.querySelectorAll('table')).filter(function(t){ var hs = [].slice.call(t.querySelectorAll('th')).map(function(x){ return s(x.textContent).toUpperCase(); }); return hs.indexOf('DATE') >= 0 && hs.indexOf('TITLE') >= 0 && hs.indexOf('PROJECT') >= 0; })[0] || null; }
function cellText(td){ return s([].slice.call(td.childNodes).filter(function(n){ return !(n.nodeType === 1 && n.classList && (n.classList.contains('gc-sr-from') || n.classList.contains('gc-sp-chip') || n.classList.contains('gc-sp-lv') || n.classList.contains('gc-sp-cell'))); }).map(function(n){ return n.textContent; }).join(' ')); }
function dateCell(t){ var x = new Date(s(t) + ' 12:00'); return isNaN(x) ? '' : isoOf(x); }
function paintList(){
  var tb = listTable(); if (!tb) return;
  var hs = [].slice.call(tb.querySelectorAll('th')).map(function(x){ return s(x.textContent).toUpperCase(); }), iD = hs.indexOf('DATE'), iT = hs.indexOf('TITLE'), iP = hs.indexOf('PROJECT');
  var C = crewIndex(), drive = {}, byDay = {};
  sched().forEach(function(r){ if (!live(r) || !d10(r.date)) return; (byDay[d10(r.date)] = byDay[d10(r.date)] || []).push(r); });
  [].slice.call(tb.querySelectorAll('tbody tr, tr')).forEach(function(tr){
    var tds = tr.querySelectorAll('td'); if (tds.length < hs.length || tds.length <= Math.max(iD, iT, iP)) return;
    var day = dateCell(cellText(tds[iD])); if (!day) return;
    var tt = low(cellText(tds[iT])), pt = low(cellText(tds[iP])), cand = (byDay[day] || []).filter(function(r){ var pn = low(s(proj(pidOf(r)) && proj(pidOf(r)).name)); return low(r.title) && tt.indexOf(low(r.title)) === 0 && (!pn || pt.indexOf(pn) === 0); });   /* other badges may follow the text */
    var ex = cand.filter(function(r){ return low(r.title) === tt; }), rs = ex.length ? ex : cand.sort(function(x, y){ return s(y.title).length - s(x.title).length; }).slice(0, 1);
    var html = '';
    rs.forEach(function(r){ (C.idx[s(r.id)] || []).filter(function(c){ return c.day === day; }).forEach(function(c){ html += '<span class="gc-sp-chip" data-sp-crew="' + esc(r.id) + '" title="' + esc(crewText(c)) + ' — a warning only">⚠ ' + esc(c.sub) + ' double-booked (' + c.n + ' jobs, ' + c.crews + ' crew' + (c.crews === 1 ? '' : 's') + ')</span>'; }); });
    if (rs.length && tmin(rs[0].time) != null) {
      if (!drive[day]) { drive[day] = {}; driveDay(day).forEach(function(P){ P.stops.forEach(function(x){ drive[day][x.id] = x; }); }); }
      var x = drive[day][s(rs[0].id)]; if (x && x.drive != null) html += '<span class="gc-sp-lv' + (x.tight ? ' bad' : '') + '" data-sp-leave="' + esc(rs[0].id) + '" title="≈ straight-line × 1.4 at 35 mph">🚗 Leave by ' + esc(hm(x.leaveBy)) + (x.tight ? ' · ⚠ too tight' : '') + '</span>';
    }
    var have = tds[iT].querySelector('.gc-sp-cell');
    if (!html) { if (have) have.remove(); return; }
    if (have && have.__h === html) return;
    if (!have) { have = D.createElement('div'); have.className = 'gc-sp-cell'; tds[iT].appendChild(have); }
    have.innerHTML = html; have.__h = html;
  });
}
/* the capacity calendar's chips: ⚠ when the sub is over its crews that day */
function paintCal(){
  var chips = D.querySelectorAll('.dp2-cap .dp2-chip[data-id]'); if (!chips.length) return;
  var C = crewIndex();
  [].forEach.call(chips, function(ch){
    var td = ch.closest('[data-drop]'), day = td ? s(td.getAttribute('data-drop')).split('|')[1] : '', hit = (C.idx[ch.getAttribute('data-id')] || []).filter(function(c){ return c.day === day; })[0];
    var b = ch.querySelector('.gc-sp-cb');
    if (hit && !b) { b = D.createElement('b'); b.className = 'gc-sp-cb'; b.textContent = ' ⚠'; b.title = crewText(hit) + ' — a warning only'; ch.appendChild(b); }
    else if (!hit && b) b.remove();
  });
}
/* the job's Schedule tab: 🌧 next to ＋ Add to schedule; in the job schedule editor: 📋 templates, ⚠ on rows, ⚠ after a save */
var LAST = { pid: '', msg: '', html: '' };
function paintJob(){
  var add = D.getElementById('gc-sb-add'), wx = D.getElementById('gc-sp-wx');
  var pid = W._gcOpenProject && W._gcOpenProject.id ? String(W._gcOpenProject.id) : '';
  if (!add || !pid || !canUse()) { if (wx) wx.remove(); return; }
  css();
  if (!wx) { wx = D.createElement('button'); wx.type = 'button'; wx.id = 'gc-sp-wx'; wx.className = 'gc-sr-btn'; wx.setAttribute('data-gc-keep', '1'); wx.textContent = '🌧 Weather day'; wx.style.marginLeft = '6px';
    wx.onclick = function(){ var id = W._gcOpenProject && W._gcOpenProject.id ? String(W._gcOpenProject.id) : ''; if (id) openWeather(id, today()); }; }
  var after = D.getElementById('gc-sb-delays'); after = after && after.parentNode === add.parentNode ? after : add;
  if (wx.previousSibling !== after) add.parentNode.insertBefore(wx, after.nextSibling);
  var pn = D.getElementById('gc-sb-panel'); if (!pn || pn.style.display === 'none') return;
  /* ⚠ on the editor's rows */
  var C = crewIndex();
  [].forEach.call(pn.querySelectorAll('tr[data-sb-id]'), function(tr){
    var id = tr.getAttribute('data-sb-id'), L = C.idx[id] || [], td = tr.querySelector('td'), have = td && td.querySelector('.gc-sp-chip');
    var h = L.slice(0, 3).map(function(c){ return '⚠ ' + c.sub + ' ' + md(c.day) + ': ' + c.n + ' jobs, ' + c.crews + ' crew' + (c.crews === 1 ? '' : 's'); }).join(' · ');
    if (!td) return; if (!h) { if (have) have.remove(); return; }
    if (!have) { have = D.createElement('span'); have.className = 'gc-sp-chip'; have.setAttribute('data-sp-crew', id); td.appendChild(have); }
    if (have.textContent !== h) { have.textContent = h; have.title = 'A warning only — the sub’s crews are set on its card in the Subs tab'; }
  });
  /* ⚠ after a save (the line stays with the save's own message) */
  var msg = pn.querySelector('[data-sb-msg]'), mt = msg ? s(msg.textContent) : '';
  if (msg && LAST.pid === pid && LAST.html && mt.indexOf(LAST.msg) === 0 && !pn.querySelector('[data-sp-crewwarn]')) msg.insertAdjacentHTML('afterend', LAST.html);
  paintTpl(pn, pid);
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-sb-panel [data-sb-saveall], #gc-sb-panel [data-sb-save1], #gc-sb-panel [data-sbd-save]') : null; if (!b) return;
  var pid = W._gcOpenProject && W._gcOpenProject.id ? String(W._gcOpenProject.id) : ''; if (!pid) return;
  later(function(){ var pn = D.getElementById('gc-sb-panel'), msg = pn && pn.querySelector('[data-sb-msg]'); var ids = jobRows(pid).map(function(r){ return s(r.id); }); var L = crewFor(ids);
    LAST = { pid: pid, msg: msg ? s(msg.textContent).slice(0, 40) : '', html: crewWarnHtml(L) }; paintJob(); }, 350);
}, true);   /* capture: the editor repaints (and drops the button) while handling the click */
function paintTpl(pn, pid){
  var tbl = pn.querySelector('[data-sb-bulk]'), box = pn.querySelector('#gc-sp-tpl');
  if (!tbl) { if (box) box.remove(); return; }
  if (TPL.pid !== pid) { TPL.pid = pid; TPL.pick = ''; TPL.start = ''; TPL.preview = null; TPL.msg = ''; TPL.name = ''; }
  if (!TPL.list && !TPL.busy) tplLoad(false).then(function(){ var b2 = pn.querySelector('#gc-sp-tpl'); if (b2) tplRender(b2, pid); });
  if (box && box.isConnected && box.nextElementSibling === tbl.closest('.sbw')) return;
  if (box) box.remove();
  box = D.createElement('div'); box.id = 'gc-sp-tpl'; box.className = 'gc-sp-tpl';
  var w = tbl.closest('.sbw') || tbl; w.parentNode.insertBefore(box, w);
  box.addEventListener('click', tplClick); box.addEventListener('change', tplChange); box.addEventListener('input', function(e){ if (e.target && e.target.hasAttribute('data-sp-tplname')) TPL.name = e.target.value; });
  tplRender(box, pid);
}
function tplRender(box, pid){
  var L = templates(), p = proj(pid), sd = TPL.start || d10(p && (p.startDate || p.start)) || '';
  var h = '<div class="r"><b>📋 Use a template…</b><select data-sp-tplpick><option value="">— none (blank) —</option>' + L.map(function(t){ return '<option value="' + esc(t.id) + '"' + (TPL.pick === t.id ? ' selected' : '') + '>' + esc(t.name) + ' (' + t.items.length + ')</option>'; }).join('') + '</select>' +
    '<span class="mut">start</span><input type="date" data-sp-tplstart value="' + esc(sd) + '"><button type="button" data-sp-tplpv' + (TPL.pick ? '' : ' disabled') + '>Preview</button>' + (TPL.pick ? '<button type="button" data-sp-tplarc title="Archive this template (kept, not deleted)">🗄 Archive</button>' : '') +
    '<span class="mut">' + (TPL.list == null ? 'loading…' : L.length ? 'optional — nothing is added until you pick one and press Add' : 'no templates yet — save a job below') + '</span></div>';
  if (TPL.preview) h += '<div class="r" data-sp-tplprev><div style="flex-basis:100%"><b>These ' + TPL.preview.length + ' would be added:</b>' + TPL.preview.map(function(x){ return '<div>' + esc(x.name) + ' — ' + esc(md(x.a)) + (x.b ? '–' + esc(md(x.b)) : '') + ' <span class="mut">(' + x.days + ' work day' + (x.days === 1 ? '' : 's') + (x.phase ? ' · ' + esc(x.phase) : '') + ')</span></div>'; }).join('') + '</div><button type="button" class="go" data-sp-tpladd>Add these ' + TPL.preview.length + ' to the job schedule</button><button type="button" data-sp-tplx>Cancel</button><span class="mut">Save the table first if you changed it.</span></div>';
  h += '<div class="r"><b>💾 Save this job as a template</b><input data-sp-tplname value="' + esc(TPL.name) + '" placeholder="Template name (e.g. Head Start remodel)" style="flex:1 1 220px"><button type="button" data-sp-tplsave>Save template</button><span class="mut">Keeps the activity names, work days, phases and order — no dates, prices or people.</span></div>';
  if (TPL.msg) h += '<div class="r" data-sp-tplmsg style="color:#166534;font-weight:600">' + esc(TPL.msg) + '</div>';
  box.innerHTML = h;
}
function tplClick(e){
  var b = e.target.closest ? e.target.closest('button') : null, box = D.getElementById('gc-sp-tpl'); if (!b || !box || !canUse()) return;
  var pid = TPL.pid;
  if (b.hasAttribute('data-sp-tplpv')) { var t = templates().filter(function(x){ return x.id === TPL.pick; })[0], sd = box.querySelector('[data-sp-tplstart]').value; if (!t) return; if (!d10(sd)) { TPL.msg = 'Pick the start date first.'; tplRender(box, pid); return; } TPL.start = sd; TPL.preview = tplDates(t.items, sd); TPL.msg = ''; tplRender(box, pid); return; }
  if (b.hasAttribute('data-sp-tplx')) { TPL.preview = null; tplRender(box, pid); return; }
  if (b.hasAttribute('data-sp-tpladd')) {
    var n = tplApply(pid, TPL.pick, TPL.start), nm = (templates().filter(function(x){ return x.id === TPL.pick; })[0] || {}).name || '';
    TPL.preview = null; TPL.pick = ''; TPL.msg = n ? '✓ ' + n + ' activities from “' + nm + '” added to the job schedule — change them in the table.' : 'Nothing added.';
    later(function(){ var m = D.querySelector('#gc-sb-panel [data-sb-mode="bulk"]'); if (m) m.click(); }, 200);   /* the editor reloads the job's rows */
    tplRender(box, pid); return;
  }
  if (b.hasAttribute('data-sp-tplsave')) {
    var name = s(box.querySelector('[data-sp-tplname]').value); b.disabled = true;
    tplSave(pid, name).then(function(r){ TPL.msg = r.ok ? '✓ Saved the template “' + r.rec.name + '” (' + r.rec.items.length + ' activities).' : '⚠ ' + r.error; if (r.ok) TPL.name = ''; var bb = D.getElementById('gc-sp-tpl'); if (bb) tplRender(bb, pid); });
    return;
  }
  if (b.hasAttribute('data-sp-tplarc')) { var id = TPL.pick; tplArchive(id).then(function(ok){ TPL.msg = ok ? '✓ Template archived (kept, not deleted).' : '⚠ Could not archive it.'; TPL.pick = ''; TPL.preview = null; var bb = D.getElementById('gc-sp-tpl'); if (bb) tplRender(bb, pid); }); return; }
}
function tplChange(e){ var t = e.target, box = D.getElementById('gc-sp-tpl'); if (!t || !box) return; if (t.hasAttribute('data-sp-tplpick')) { TPL.pick = t.value; TPL.preview = null; TPL.msg = ''; tplRender(box, TPL.pid); } if (t.hasAttribute('data-sp-tplstart')) TPL.start = t.value; }
/* the Subs tab: 👷 Crews on the picked sub's card; its own 📱 schedule-text choice on the 📱 Schedule texts row */
function paintSubs(){
  var card = D.querySelector('.gcsub-panel .gcsub-card[data-sub]'); if (!card) return;
  var id = card.getAttribute('data-sub'), rec = subRec(id, ''), box = card.querySelector('.gc-sp-crews');
  if (rec && canUse() && (!box || box.getAttribute('data-sp-crews') !== id)) {
    if (box) box.remove(); css();
    box = D.createElement('div'); box.className = 'gc-sp-crews'; box.setAttribute('data-sp-crews', id);
    box.innerHTML = '<b>👷 Crews</b><input type="number" min="1" max="50" step="1" data-sp-crewn value="' + crewsOf(rec) + '" aria-label="Crews"><button type="button" data-sp-crewsave>Save</button><span class="mut" data-sp-crewmsg>Some subs run more than one crew. The schedule warns (never blocks) when this sub is on more jobs in a day than this.</span>';
    box.addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-sp-crewsave]') : null; if (!b || !canUse()) return;
      var n = Math.max(1, Math.min(50, Math.round(+box.querySelector('[data-sp-crewn]').value || 1))), at = nowIso(), by = myName();
      var fn = function(prev){ return arr(prev).map(function(r){ return r && s(r.id) === id ? Object.assign({}, r, { crews: n, crewsBy: by, crewsAt: at, updatedAt: at }) : r; }); };
      try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('sub crews'); } catch (x) {}
      var done = false; try { if (typeof W._setSubs === 'function') { W._setSubs(function(prev){ done = true; return fn(prev); }); } } catch (x) { warn(x); }
      try { if (W._crm) { if (Array.isArray(W._crm.subs)) W._crm.subs = fn(W._crm.subs); } } catch (x) {}
      if (!done) { try { if (W._supaUpsert) W._supaUpsert('subs', arr(crm().subs)); } catch (x) {} }
      later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (x) {} }, 1500);
      CC.sig = ''; var m = box.querySelector('[data-sp-crewmsg]'); if (m) m.textContent = '✓ Saved — ' + n + ' crew' + (n === 1 ? '' : 's') + '.';
    });
    card.appendChild(box);
  }
  /* 📱 the sub's own choice (from the sub-text list the Subs tab already loaded) */
  var row = card.querySelector('.gcst-set[data-gcst]'); if (!row) return;
  var help = row.querySelector('.gcst-help'); if (help && help.textContent.indexOf('(6 PM)') >= 0) help.innerHTML = help.innerHTML.replace('(6 PM)', '(5 PM)').replace('they get a text.', 'they get a text — only when the sub also turned “Text me schedule reminders” on in the bid portal; never 6 PM–7 AM.');
  var ST2 = W._gcSubTexts; if (!ST2 || !ST2.loadList) return;
  ST2.loadList(false).then(function(L){
    if (!row.isConnected) return; var sb = arr(L && L.subs).filter(function(x){ return x.id === row.getAttribute('data-gcst'); })[0] || {};
    var on = sb.self === true, h = 'Their own choice (bid portal → My Settings): 📱 “Text me schedule reminders” — <b class="' + (on ? 'on' : 'off') + '">' + (on ? 'On' : 'Off') + '</b>' + (sb.selfAt ? ' <span class="mut">since ' + esc(s(sb.selfAt).slice(0, 10)) + '</span>' : '') + '. Texts go only when this switch and theirs are both on.';
    var el = row.querySelector('.gc-sp-self'); if (!el) { el = D.createElement('div'); el.className = 'gc-sp-self'; el.setAttribute('data-sp-self', ''); row.appendChild(el); }
    if (el.innerHTML !== h) el.innerHTML = h;
  });
}
function tick(){
  if (D.hidden) return;
  try { if (onSchedulePage()) { paintBar(); paintList(); } else { var b = D.getElementById('gc-sp-bar'); if (b) b.remove(); var c = D.getElementById('gc-sp-drive'); if (c) c.remove(); } } catch (e) { warn(e); }
  try { paintCal(); } catch (e) { warn(e); }
  try { paintJob(); } catch (e) { warn(e); }
  try { paintSubs(); } catch (e) { warn(e); }
}
SI.call(W, tick, 1500);   /* the page only — no cloud call */

W._gcSchedPlus = { locked: lockWhy, planMove: planMove, planDrag: planDrag, applyMoves: applyMoves, undo: undo, planWeather: planWeather, crewConflicts: crewConflicts, crewsOf: crewsOf, crewFor: crewFor,
  driveDay: driveDay, driveMin: driveMin, miles: miles, tplFromJob: tplFromJob, tplDates: tplDates, tplSave: tplSave, tplApply: tplApply, tplArchive: tplArchive, tplLoad: tplLoad, templates: templates,
  openDrag: openDrag, openWeather: openWeather, openDrive: function(day){ DRV.open = true; if (d10(day)) DRV.day = day; paintBar(); paintDrive(true); return !!D.getElementById('gc-sp-drive'); }, close: panelClose, outdoor: function(t){ return OUTDOOR_RX.test(s(t)); },
  addWork: addWork, workDiff: workDiff, canUse: canUse, tick: tick, state: function(){ return { panel: PN.kind, tpl: { n: (TPL.list || []).length, pick: TPL.pick, preview: TPL.preview ? TPL.preview.length : 0 }, crews: crewIndex().list.length, drive: DRV }; } };
try { console.log('[GC] 📅 Schedule plus — templates, drag, crews, weather day, drive time (patch SCHEDPLUS) — _gcSchedPlus.state()'); } catch (e) {}
})();
