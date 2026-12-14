/* ============================================================================
   autoclockout.js — patch STAYIN (owner 12/9): "employees that log in and out by their CRM … if they close computer to
   leave that day after 5 unless they are still active it will count as logging out so they don't have to click logout
   everyday it will do it for them".

   Runs inside x10-scheduled.js (every 2 minutes). Nothing new runs in the browser; nothing is texted or e-mailed.

   WHO: hourly people only — the pay record decides (payrollProfiles payType, else the people list's payType, else an
     hourly rate with no salary), never a name. Salaried, owners, commission, day rate, no pay type: never touched.
   WHAT: a time-clock entry still open (clocked in, no clock-out, not typed in by the office, not a 🚨 call-out) for today
     (Central) once it is 5:00 PM Central or later, or for yesterday at any time:
       · the person's last CRM activity that day = the newest minute in the 👥 Team activity rows
         (gc_kv gc_activity_<day>__<e-mail>, every device of theirs — written by the page every 5 min and when it is hidden)
       · no row / no minute that day → nothing is done (it cannot be known)
       · active within the last N minutes (Payroll → Settings "autoOutIdleMin", default 30) → nothing (still working)
       · otherwise clocked out AT THE LAST ACTIVITY (never before 5:00 PM, never before the clock-in), marked
         autoOut: true, autoOutWhy "auto clock-out (left after 5 PM)", autoOutLast (the last activity), updatedAt now —
         the office sees it in 🕐 Timesheets and edits it like any entry (an edit marks it manual: never touched again).
     The entry is changed where it lives: gc_kv "timesheets" (payroll writers) and / or "gc_timeclock_<e-mail>" (crew who
     keep their own punches) — compare-and-set on updated_at, so nobody's save is lost. A "timesheets" kept in pieces
     (chunked) is not edited (its pieces carry signatures); the crew row still is.
   KEPT RIGHT: a page left open from before (it still holds the entry "open") can later write its own clock-out over this
     one; if there was no CRM activity near that later time it is put back (at most 5 times), if there was, theirs stands.
   THE NOTE: the next morning (6 AM Central or later) the person gets one To-Do of their own: "⏱ You were clocked out
     automatically at 5:42 PM — fix it if that's wrong". Not when the office already changed the entry.
   RECORD: every auto clock-out is kept in the lead-inbox store "gc_auto_clockout_log_<yyyy-mm>" (service only; archived,
     never purged).
   WHEN: the entries are looked at from 5 PM to midnight and 6–7 AM (yesterday's left-overs); the notes 6 AM – noon.
   SWITCH: ⚡ Automations "auto_clockout" (default ON, owner 12/9). OFF → "held: would have done N", nothing changes.
   TEXT CLOCK-OUT (patch TEXTOUT, owner 12/9 — _lib/textclockout.js): an hourly person who texted "out" / "out 5" to the GrayCo
     Text number has outByText: true on the entry and a row in "gc_text_clockout_log_<yyyy-mm>". Their word beats this file:
     an entry clocked out by text is never auto clocked out, never "put back" to an auto time, and gets no morning note; a
     stale page writing over it is put back to the texted time (at most 5 times). Only an office edit (manual) beats it.
   PATCH PAYREVIEW (owner decision 12/14, review 7 #6 — replaces "at the last activity"): no CRM activity AFTER 5 PM → clocked out AT
     5:00 PM (decided once the idle minutes after 5 PM have passed, or the next morning for yesterday) and a "⏱ Check clock-out" card goes
     on ✅ Approvals for the office (_lib/payreview-srv.js clockoutReview). Someone who clocked in at / after 5 PM is NEVER clocked out —
     a card only (the next morning, if still open); someone with CRM activity after 5 PM is not clocked out either (card the next morning).
     No activity row at all that day counts as "no activity after 5 PM" (the card lets the office fix it). The rule: _lib/payreview.js forgotOut.
   ============================================================================ */
'use strict';
const PR = require('./payreview.js');
const TZ = 'America/Chicago';
const LOG_KEY = 'gc_auto_clockout_log', TEXT_LOG = 'gc_text_clockout_log', TS_KEY = 'timesheets', TC_PFX = 'gc_timeclock_', ACT_PFX = 'gc_activity_';
const END_MIN = 17 * 60, DEF_IDLE = 30, NOTE_HM = '06:00', NOTE_END = '12:00', MAX_RESTORE = 5;
function logKey(day){ return LOG_KEY + '_' + s(day).slice(0, 7); }   /* one row a month: small to read every 2 minutes */
function textLogKey(day){ return TEXT_LOG + '_' + s(day).slice(0, 7); }   /* patch TEXTOUT: the clock-outs texted in (archived, never purged) */
const WHY = 'auto clock-out (left after 5 PM)';
const FLAG_KEY = 'gc_clockout_flags';   /* patch PAYREVIEW: the flag-only entries already put on a card (one row a month, archived) */
function flagKey(day){ return FLAG_KEY + '_' + s(day).slice(0, 7); }
const NOT_HOURLY = { salary: 1, owner: 1, owner_draw: 1, commission: 1, salary_commission: 1, overhead_split: 1, revenue_pct: 1, custom: 1, day_rate: 1 };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function pad(n){ return ('0' + n).slice(-2); }

/* the company clock (America/Chicago) */
function wall(t){
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date(t)).forEach(function(x){ p[x.type] = x.value; });
  const h = (+p.hour) % 24, m = +p.minute;
  return { day: p.year + '-' + p.month + '-' + p.day, min: h * 60 + m, hm: pad(h) + ':' + pad(m) };
}
function addDays(ymd, n){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(ymd)); if (!m) return ''; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 864e5).toISOString().slice(0, 10); }
function toMin(hm){ const m = /^(\d{1,2}):(\d{2})/.exec(s(hm)); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
function roundUpHalf(min){ return Math.min(1439, (Math.floor(min / 30) + 1) * 30); }
function hmOf(min){ min = Math.max(0, Math.min(1439, Math.round(min))); return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
function ampm(hm){ const v = toMin(hm); if (!isFinite(v)) return s(hm); const h = Math.floor(v / 60), m = v % 60; return ((h % 12) || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function dayLabel(ymd){ try { return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', timeZone: 'UTC' }); } catch (e) { return ymd; } }

/* the keys, exactly as the page writes them */
function actSlug(email){ return low(email).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80); }   /* TEAMACT slug() */
function tcSlug(email){ return low(email).replace(/[^a-z0-9]/g, '_'); }                                         /* the time clock's tcKey() */
function actKey(day, email){ return ACT_PFX + day + '__' + actSlug(email); }

/* Payroll → Settings "autoOutIdleMin": 10 … 240 minutes, 30 when not set */
function idleMinOf(settings){ const n = Math.round(Number(obj(settings).autoOutIdleMin)); return isFinite(n) && n > 0 ? Math.max(10, Math.min(240, n)) : DEF_IDLE; }

/* hourly — from the pay record, never a name */
function profileOf(u, profiles){
  const id = s(u.id), em = low(u.email), nm = low(u.name);
  return arr(profiles).filter(function(p){ return (id && s(p.userId) === id) || (em && low(p.email) === em) || (nm && low(p.name) === nm); })
    .sort(function(a, b){ return s(b.updatedAt) < s(a.updatedAt) ? -1 : 1; })[0] || null;
}
function isHourly(u, profiles){
  if (!u || u.active === false || !/@/.test(s(u.email))) return false;
  const p = profileOf(u, profiles), pp = low(p && p.payType), up = low(u.payType);
  if (pp) return pp === 'hourly';
  if (up) return up === 'hourly' || (!NOT_HOURLY[up] && Number(u.hourlyRate) > 0 && !(Number(u.salary) > 0));
  return Number(u.hourlyRate) > 0 && !(Number(u.salary) > 0);
}
/* the person an entry belongs to: the time clock stores the signed-in name (or the e-mail's first part) */
function personOfUser(name, people){
  const n = low(name); if (!n) return null;
  return people.filter(function(u){ return low(u.name) === n || low(u.email) === n || low(u.email).split('@')[0] === n; })[0] || null;
}
/* the newest active minute of that day, every device (null when none) */
function lastActMin(row, day){
  let best = -1;
  Object.keys(obj(obj(row).d)).forEach(function(k){
    const d = obj(row.d[k]);
    s(d.m).split(',').forEach(function(p){ const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(p.trim()); if (m) { const v = +(m[2] || m[1]); if (v < 1440 && v > best) best = v; } });
    const t = Date.parse(s(d.last)); if (isFinite(t)) { const w = wall(t); if (w.day === day && w.min > best) best = w.min; }
  });
  return best >= 0 ? best : null;
}
function isOpen(e){ return !!(e && e.id && s(e.clockIn) && !s(e.clockOut) && !e.manual && !e.emergency); }

/* ── gc_kv (service key): read rows, compare-and-set one row ── */
function make(deps){
  deps = deps || {};
  const nowMs = function(){ return typeof deps.now === 'function' ? deps.now() : Date.now(); };
  const nowIso = function(){ return new Date(nowMs()).toISOString(); };
  async function rows(q){
    const r = await deps.sb('gc_kv?select=key,value,updated_at&' + q);
    if (!r || !r.ok) throw new Error('gc_kv read ' + (r && r.status));
    const j = await r.json(); return Array.isArray(j) ? j : [];
  }
  async function row(key){ const l = await rows('key=eq.' + encodeURIComponent(key)); return l[0] || null; }
  /* change one list row: fn(list) → number of entries changed (0: nothing written). The row keeps its shape (text or JSON). */
  async function editList(key, fn){
    for (let i = 0; i < 5; i++) {
      const r = await row(key); if (!r) return 0;
      const wasText = typeof r.value === 'string', list = arr(r.value);
      if (!list.length) return 0;
      const n = fn(list); if (!n) return 0;
      const body = JSON.stringify({ value: wasText ? JSON.stringify(list) : list, updated_at: nowIso() });
      const w = await deps.sb('gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(s(r.updated_at)),
        { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: body });
      if (w && w.ok) { const back = await w.json().catch(function(){ return []; }); if (Array.isArray(back) && back.length) return n; }
      else if (w && w.status >= 500) throw new Error('gc_kv write ' + w.status);
      await new Promise(function(res){ setTimeout(res, 100 + 150 * i); });
    }
    throw new Error(key + ' was busy');
  }
  async function chunked(key, mainRow){
    const m = await row(key + '__manifest'); if (!m) return false;
    const v = obj(m.value);
    return !!(v.chunked && v.count > 0 && (!mainRow || s(m.updated_at) >= s(mainRow.updated_at)));
  }

  /* everything one run needs: people, pay records, the setting, every time-clock list */
  async function load(){
    const base = await rows('key=in.(' + ['users', 'payrollProfiles', 'payrollSettings', TS_KEY].map(function(k){ return '"' + k + '"'; }).join(',') + ')');
    const by = {}; base.forEach(function(r){ by[r.key] = r; });
    const tc = await rows('key=like.' + encodeURIComponent(TC_PFX + '*'));
    const users = arr(by.users && by.users.value), profiles = arr(by.payrollProfiles && by.payrollProfiles.value);
    const hourly = users.filter(function(u){ return isHourly(u, profiles); });
    const lists = [];
    const tsChunked = await chunked(TS_KEY, by[TS_KEY] || null);
    if (by[TS_KEY] && !tsChunked) lists.push({ key: TS_KEY, list: arr(by[TS_KEY].value) });
    tc.forEach(function(r){ if (/^gc_timeclock_[a-z0-9_]+$/.test(s(r.key))) lists.push({ key: r.key, list: arr(r.value) }); });
    return { users: users, hourly: hourly, idleMin: idleMinOf(by.payrollSettings && by.payrollSettings.value), lists: lists, tsChunked: tsChunked };
  }
  /* the hourly person an entry belongs to */
  function ownerOf(L, key, e, hourly){
    if (key !== TS_KEY) { const sl = key.slice(TC_PFX.length); return hourly.filter(function(u){ return tcSlug(u.email) === sl; })[0] || null; }
    return personOfUser(e.user, hourly);
  }
  const actCache = {};
  async function actMin(day, email){
    const k = actKey(day, email);
    if (!(k in actCache)) { const r = await row(k); actCache[k] = r ? lastActMin({ d: obj(r.value).d }, day) : null; }
    return actCache[k];
  }
  /* write one change to every list holding that entry id */
  async function apply(D, id, change){
    const where = [];
    for (const L of D.lists) {
      if (!L.list.some(function(e){ return e && s(e.id) === id; })) continue;
      const n = await editList(L.key, function(list){ let c = 0; list.forEach(function(e){ if (e && s(e.id) === id && change(e)) c++; }); return c; });
      if (n) where.push(L.key);
    }
    return where;
  }

  /* the clock-out an entry should get now (null: none) */
  async function decide(D, e, person, today, nowMin){
    if (!isOpen(e)) return null;
    const day = s(e.date);
    if (day !== today && day !== addDays(today, -1)) return null;      /* today and yesterday only — older days are the office's */
    if (day === today && nowMin < END_MIN) return null;                /* before 5 PM nothing happens */
    const last = await actMin(day, person.email);
    /* patch PAYREVIEW (owner 12/14): no activity after 5 PM → out AT 5:00 PM + an office card; clocked in at / after 5 PM or worked late → card only */
    const d = PR.forgotOut(e, last, today, nowMin, D.idleMin);
    if (!d) return { skip: last != null && last >= END_MIN ? 'active' : 'wait' };
    if (d.flagOnly) return { flagOnly: d.flagOnly, why: d.why, last: last == null ? '' : hmOf(last) };
    return { out: d.out, last: last == null ? '' : hmOf(last), why: d.why };
  }

  async function logRead(days, keyOf){
    keyOf = keyOf || logKey;
    const keys = []; days.forEach(function(d){ const k = keyOf(d); if (keys.indexOf(k) < 0) keys.push(k); });
    let out = []; for (const k of keys) out = out.concat(arr(await deps.logGet(k)));
    return out;
  }
  async function notes(w, today, at, rep){
    /* 3. the next morning: one To-Do of their own */
    if (w.hm >= NOTE_HM && w.hm < NOTE_END && deps.todo) {
      const fresh = (await logRead([today, addDays(today, -7)])).filter(function(r){ return !r.noted && !r.superseded && r.date && r.date < today && r.date >= addDays(today, -7) && /@/.test(s(r.email)); });
      for (const r of fresh) {
        const id = 'autoout_' + r.date + '_' + s(r.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
        const task = { id: id, kind: 'auto_clockout', label: '⏱ You were clocked out automatically at ' + ampm(r.out) + ' — fix it if that\'s wrong',
          note: dayLabel(r.date) + (r.rule === '5pm' ? ': you were still clocked in after 5 PM with no CRM activity after 5 PM, so the time clock clocked you out at ' + ampm(r.out) + ' (the office was asked to check it)'
            : ': you were still clocked in after 5 PM with no CRM activity for ' + (r.idleMin || DEF_IDLE) + ' minutes, so the time clock clocked you out at ' + ampm(r.out) +
            (r.last && r.last !== r.out ? ' (your last CRM activity was ' + ampm(r.last) + ', rounded up to the next half hour)' : '')) + '. If that is wrong, tell the office the right time — they fix it in 🕐 Timesheets.',
          assignees: [r.email], assignee: r.name, forUser: r.email, personal: true, shared: false, due: today, addedBy: 'CRM (automatic)', addedAt: at, createdAt: at, updatedAt: at, done: false, entryId: r.id, entryDate: r.date };
        let okT = false; try { const x = await deps.todo(task); okT = !!(x && x.ok); } catch (e) {}
        if (!okT) continue;
        rep.notes++;
        await deps.logCas(logKey(r.date), function(v){ const l = arr(v); l.forEach(function(q){ if (q.id === r.id && q.date === r.date) q.noted = at; }); return l; });
      }
    }
  }
  /* patch TEXTOUT: a texted clock-out written over (a page left open from before saved its own copy) → put back, at most 5 times;
     the office's edit stands (the row is closed as superseded "office") */
  async function textGuard(D, texted, at, rep){
    rep.textChecked = 0; rep.textRestored = 0;
    for (const rec of texted) {
      const copies = []; D.lists.forEach(function(L){ L.list.forEach(function(x){ if (x && s(x.id) === s(rec.id)) copies.push(x); }); });
      if (!copies.length) continue;
      rep.textChecked++;
      const office = copies.some(function(x){ return x.manual; });
      const off = copies.some(function(x){ return !(x.outByText && s(x.clockOut) === rec.out); });
      if (!office && !off) continue;
      if (!office && (+rec.restored || 0) >= MAX_RESTORE) continue;
      if (!office) {
        const where = await apply(D, s(rec.id), function(e){ if (e.manual || (e.outByText && s(e.clockOut) === rec.out)) return false;
          Object.assign(e, { clockOut: rec.out, outByText: true, outTextAt: rec.at, autoOut: false, updatedAt: at, savedAt: at });
          if (rec.autoWas && !e.autoOutWas) e.autoOutWas = rec.autoWas; return true; });
        if (where.length) rep.textRestored++;
      }
      await deps.logCas(textLogKey(rec.date), function(v){ const l = arr(v); l.forEach(function(r){ if (r.id === rec.id && r.date === rec.date) {
        if (office) { r.superseded = 'office'; r.supersededAt = at; } else { r.restored = (+r.restored || 0) + 1; r.restoredAt = at; } } }); return l; });
    }
  }
  async function run(opt){
    opt = opt || {};
    const t = nowMs(), w = wall(t), today = w.day, yday = addDays(today, -1), at = nowIso();
    const rep = { ok: true, at: w.day + ' ' + w.hm, checked: 0, out: 0, active: 0, noActivity: 0, restored: 0, kept: 0, notes: 0 };
    const inWin = w.min >= END_MIN || (w.hm >= NOTE_HM && w.hm < '07:00') || !!opt.always;
    /* patch TEXTOUT: today's / yesterday's clock-outs texted in (one small row a month) */
    const texted = (await logRead([today, yday], textLogKey)).filter(function(r){ return r && r.id && !r.superseded && (r.date === today || r.date === yday); });
    const byText = {}; texted.forEach(function(r){ byText[s(r.id)] = r; });
    if (!inWin && !texted.length) { await notes(w, today, at, rep); rep.idle = true; return rep; }
    const D = await load();
    rep.idleMin = D.idleMin; if (D.tsChunked) rep.timesheetsChunked = true;
    if (texted.length) await textGuard(D, texted, at, rep);
    if (!inWin) { await notes(w, today, at, rep); rep.idle = true; return rep; }
    /* 1. open entries of hourly people */
    const due = [], flags = [];   /* patch PAYREVIEW: flags = never clocked out, a card only */
    for (const L of D.lists) for (const e of L.list) {
      if (!isOpen(e) || e.outByText || byText[s(e.id)]) continue;   /* patch TEXTOUT: their texted clock-out stands (textGuard puts it back) */
      const person = ownerOf(L, L.key, e, D.hourly); if (!person) continue;
      rep.checked++;
      const d = await decide(D, e, person, today, w.min);
      if (!d) continue;
      if (d.skip === 'active') { rep.active++; continue; }
      if (d.skip) { rep.noActivity++; continue; }
      if (d.flagOnly) { if (!flags.some(function(x){ return x.id === s(e.id); })) flags.push({ id: s(e.id), e: e, person: person, flag: d.flagOnly, why: d.why }); continue; }   /* patch PAYREVIEW */
      if (!due.some(function(x){ return x.id === s(e.id); })) due.push({ id: s(e.id), e: e, person: person, out: d.out, last: d.last, why: d.why });
    }
    /* 2. auto clock-outs put on before that a stale page wrote over */
    const log = await logRead([today, yday]);
    const fix = [];
    for (const rec of log) {
      if (rec.superseded || (rec.date !== today && rec.date !== yday)) continue;
      const copies = []; D.lists.forEach(function(L){ L.list.forEach(function(x){ if (x && s(x.id) === rec.id) copies.push(x); }); });
      if (!copies.length) continue;
      if (copies.some(function(x){ return x.manual; })) { fix.push({ rec: rec, kind: 'office' }); continue; }   /* the office changed it: theirs stands, no note */
      if (byText[s(rec.id)] || copies.some(function(x){ return x.outByText; })) { fix.push({ rec: rec, kind: 'text' }); continue; }   /* patch TEXTOUT: they texted their clock-out: theirs stands, no note */
      const e = copies.filter(function(x){ return s(x.clockOut) && s(x.clockOut) !== rec.out; })
        .sort(function(a, b){ return s(b.updatedAt) < s(a.updatedAt) ? -1 : 1; })[0];
      if (!e) continue;                                                     /* open → step 1; ours → fine */
      const later = toMin(e.clockOut), last = await actMin(rec.date, rec.email);
      if (last != null && isFinite(later) && last >= later - D.idleMin) fix.push({ rec: rec, kind: 'kept', e: e });   /* they really were working then */
      else if ((+rec.restored || 0) < MAX_RESTORE) fix.push({ rec: rec, kind: 'restore' });
    }
    if ((due.length || fix.some(function(f){ return f.kind === 'restore'; })) && deps.isOn && !(await deps.isOn())) {
      rep.held = due.length + fix.filter(function(f){ return f.kind === 'restore'; }).length;
      if (deps.held) await deps.held(rep.held, due.slice(0, 3).map(function(x){ return s(x.person.name) + ' ' + x.e.date + ' → ' + x.out; }));
      return rep;
    }
    for (const x of due) {
      const ch = function(e){ if (!isOpen(e) || e.outByText) return false;
        Object.assign(e, { clockOut: x.out, autoOut: true, autoOutWhy: WHY, autoOutLast: x.last, autoOutAt: at, autoOutIdleMin: D.idleMin, updatedAt: at, savedAt: at }); return true; };
      const where = await apply(D, x.id, ch);
      if (!where.length) continue;
      rep.out++;
      await deps.logCas(logKey(x.e.date), function(v){
        const l = arr(v), i = l.findIndex(function(r){ return r && r.id === x.id && r.date === x.e.date; });
        const rec = { id: x.id, email: low(x.person.email), name: s(x.person.name), date: s(x.e.date), clockIn: s(x.e.clockIn), out: x.out, last: x.last, idleMin: D.idleMin, at: at, where: where, rule: '5pm' };
        if (i >= 0) l[i] = Object.assign({}, l[i], rec, { restored: (+l[i].restored || 0) + 1 }); else l.push(rec);
        return l;
      });
      /* patch PAYREVIEW: the office checks it (one card per entry — the card's fixed id keeps it to one) */
      if (deps.card) { try { if (await deps.card({ id: x.id, email: x.person.email, name: x.person.name, date: s(x.e.date), clockIn: s(x.e.clockIn), out: x.out, flag: 'auto_5pm', why: x.why || 'no CRM activity after 5 PM' })) rep.cards = (rep.cards || 0) + 1; } catch (e) {} }
    }
    /* patch PAYREVIEW: never clocked out (clocked in at / after 5 PM, or worked late) — a card for the office, once */
    if (flags.length && deps.card) {
      const seen = arr(await deps.logGet(flagKey(today))).concat(arr(await deps.logGet(flagKey(yday))));
      for (const f of flags) {
        if (seen.some(function(r){ return r && r.id === f.id && r.date === s(f.e.date); })) continue;
        let ok = false; try { ok = await deps.card({ id: f.id, email: f.person.email, name: f.person.name, date: s(f.e.date), clockIn: s(f.e.clockIn), out: '', flag: f.flag, why: f.why }); } catch (e) {}
        if (!ok) continue;
        rep.flagged = (rep.flagged || 0) + 1;
        await deps.logCas(flagKey(today), function(v){ const l = arr(v); l.push({ id: f.id, date: s(f.e.date), email: low(f.person.email), flag: f.flag, at: at }); return l; });
      }
    }
    for (const f of fix) {
      if (f.kind === 'restore') {
        const where = await apply(D, f.rec.id, function(e){ if (e.manual || e.outByText || s(e.clockOut) === f.rec.out) return false;
          Object.assign(e, { clockOut: f.rec.out, autoOut: true, autoOutWhy: WHY, autoOutLast: f.rec.last, updatedAt: at, savedAt: at }); return true; });
        if (where.length) rep.restored++;
        await deps.logCas(logKey(f.rec.date), function(v){ const l = arr(v); l.forEach(function(r){ if (r.id === f.rec.id && r.date === f.rec.date) { r.restored = (+r.restored || 0) + 1; r.restoredAt = at; } }); return l; });
      } else {
        if (f.kind === 'kept') { rep.kept++; const theirs = s(f.e.clockOut);
          await apply(D, f.rec.id, function(e){ if (e.manual || (!e.autoOut && s(e.clockOut) === theirs)) return false; e.clockOut = theirs; e.autoOut = false; e.autoOutWas = f.rec.out; e.updatedAt = at; e.savedAt = at; return true; }); }
        await deps.logCas(logKey(f.rec.date), function(v){ const l = arr(v); l.forEach(function(r){ if (r.id === f.rec.id && r.date === f.rec.date) { r.superseded = f.kind; r.supersededAt = at; } }); return l; });
      }
    }
    await notes(w, today, at, rep);
    return rep;
  }
  return { run: run, load: load, decide: decide, apply: apply, ownerOf: ownerOf, logRead: logRead };
}

module.exports = { textLogKey: textLogKey, TEXT_LOG: TEXT_LOG, isOpen: isOpen, toMin: toMin, hmOf: hmOf, TS_KEY: TS_KEY, MAX_RESTORE: MAX_RESTORE, roundUpHalf: roundUpHalf, make: make, logKey: logKey, wall: wall, isHourly: isHourly, idleMinOf: idleMinOf, lastActMin: lastActMin, actKey: actKey, tcSlug: tcSlug, ampm: ampm, addDays: addDays, WHY: WHY, LOG_KEY: LOG_KEY, DEF_IDLE: DEF_IDLE };
