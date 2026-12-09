/* ============================================================================
   textclockout.js — patch TEXTOUT (owner 12/9): "Hourly employees can also text the Grayco text if they are clocking out in
   case they go somewhere at 4 for us etc they can text and it will override what the CRM automatically detected so if they
   stop at 345 and go somewhere and clock out at 5 it'll count until 5 if that's the case it marks exact time they say they
   are clocking out that won't round up".

   Called by missed-call.js for every text in to a GrayCo number, BEFORE the staff text commands (portal codes, lead codes,
   LSA, the 30-minute relay) — so "out" is never relayed to a customer. STOP and the Owners' commands run before it.

   WHO: the sender's phone is the phone / cell on ONE active staff record (the users list) and that person is HOURLY by the
     pay record (the same isHourly() as the auto clock-out — never a name). Anyone else → null (the text goes on as before).
   WHAT (the whole text, nothing else in it):
       out · clock out · clockout · clocking out · clocked out · off the clock   (+ "I'm", "now", "at" / "@" allowed)
       optionally a time: out 5 · out 5pm · out 5:00 p.m. · clock out at 4:45 · clocked out 445 · out at 17:00
     no time → the minute the text arrived (Central). A stated time is used EXACTLY (never rounded). A bare hour is read for
     the work day: of 5 AM / 5 PM the latest one after the clock-in and not more than 15 minutes ahead. Before the clock-in
     or more than 15 minutes ahead → a helpful answer, nothing changed.
   WHICH ENTRY: today's (Central); before 7 AM yesterday's when it is still open, auto clocked out or texted (yesterday needs a
     time). The open one first, else the latest one of that day. Clocked out by the auto clock-out, by the page closing or by
     an earlier text → replaced (outByText: true, outTextAt, outTextSaid, outBefore = the time it replaced, autoOutWas when it
     was an auto clock-out, autoOut: false). Typed in / edited by the office (manual) → never touched ("the office already set
     your time — call them to change it"). A 🚨 call-out is not this.
   THE AUTO CLOCK-OUT: its log row is closed (superseded "text") so no morning To-Do; a To-Do already made is withdrawn
     (marked done, kept). autoclockout.js never overrides a texted clock-out and puts it back if a stale page writes over it.
   ANSWER: ONE text back to that phone (a direct answer to their own text, any hour, tagged 'staff'):
       "✓ Clocked out at 5:00 PM (Tue 12/9). If that's wrong, text the right time like: out 4:45"
     Nothing is sent to anyone else.
   RECORD: lead-inbox store "gc_text_clockout_log_<yyyy-mm>" (one row per entry, every text kept in its history; archived,
     never purged). No phone numbers are written to it.
   ============================================================================ */
'use strict';
const ACO = require('./autoclockout.js');
const SEEN_KEY = 'gc_text_clockout_seen', SEEN_MS = 2 * 864e5, AHEAD = 15, MORNING = '07:00';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function dayShort(ymd){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(ymd)); if (!m) return s(ymd);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return wd + ' ' + (+m[2]) + '/' + (+m[3]); }

/* ── the words: null = not a clock-out text; { time: null } = now; { time: { h, m, mer, fixed } } ── */
const HEAD = /^(?:(?:i'?m|i\s+am|im)\s+)?(?:clock(?:ing|ed)?[\s-]*out|off\s+the\s+clock|out)(?=$|[\s@])\s*(?:now\b)?\s*(?:(?:at|@)\s*)?(.*)$/i;
function parseTime(t){
  t = low(t).replace(/\s+/g, ' ').replace(/\./g, '').trim();
  let m = /^(\d{1,2}):(\d{2}) ?(am|pm|a|p)?$/.exec(t), h, mi, mer, fixed = false;
  if (m) { h = +m[1]; mi = +m[2]; mer = m[3] || ''; fixed = m[1].length === 2 && m[1][0] === '0'; }
  else if ((m = /^(\d{3,4}) ?(am|pm|a|p)?$/.exec(t))) { h = Math.floor(+m[1] / 100); mi = +m[1] % 100; mer = m[2] || ''; fixed = m[1].length === 4 && m[1][0] === '0'; }
  else if ((m = /^(\d{1,2}) ?(am|pm|a|p)?$/.exec(t))) { h = +m[1]; mi = 0; mer = m[2] || ''; }
  else return null;
  if (mi > 59 || h > 23) return null;
  if (mer) { if (h < 1 || h > 12) return null; return { h: (h % 12) + (mer[0] === 'p' ? 12 : 0), m: mi, mer: mer[0], fixed: true }; }
  if (h > 12 || h === 0 || fixed) return { h: h, m: mi, mer: '', fixed: true };
  return { h: h, m: mi, mer: '', fixed: false };
}
function parse(body){
  const t = s(body).replace(/[.!\s]+$/, '').replace(/\s+/g, ' ');
  if (!t || t.length > 40) return null;
  const m = HEAD.exec(t); if (!m) return null;
  const rest = s(m[1]);
  if (!rest) return { time: null };
  const time = parseTime(rest);
  return time ? { time: time } : null;
}
/* the minute of the day a parsed time means: { min } or { why: 'before' | 'ahead', min } */
function resolve(time, inMin, nowMin, isToday){
  const cands = time.fixed ? [time.h] : (time.h === 12 ? [12] : [time.h % 12, (time.h % 12) + 12]);
  const mins = cands.map(function(h){ return h * 60 + time.m; });
  const okMin = function(v){ return v > inMin && (!isToday || v <= nowMin + AHEAD); };
  const good = mins.filter(okMin).sort(function(a, b){ return b - a; });
  if (good.length) return { min: good[0] };
  const notAhead = mins.filter(function(v){ return !isToday || v <= nowMin + AHEAD; });
  if (!notAhead.length) return { why: 'ahead', min: Math.min.apply(null, mins) };
  return { why: 'before', min: Math.max.apply(null, notAhead) };
}

function make(deps){
  deps = deps || {};
  const nowMs = function(){ return typeof deps.now === 'function' ? deps.now() : Date.now(); };
  const A = ACO.make({ now: nowMs, sb: deps.sb, logGet: deps.logGet, logCas: deps.logCas });

  /* the hourly person whose phone this is (exactly one staff record), else null */
  function personOf(D, ph){
    const hits = D.users.filter(function(u){ return u && u.active !== false && /@/.test(s(u.email)) && [u.phone, u.cell, u.mobile, u.cellPhone].map(phone10).indexOf(ph) >= 0; });
    const emails = hits.map(function(u){ return low(u.email); }).filter(function(e, i, a){ return a.indexOf(e) === i; });
    if (emails.length !== 1) return null;
    return D.hourly.filter(function(u){ return low(u.email) === emails[0]; })[0] || null;
  }
  /* this person's entries, one view per id (the newest copy), each with every copy */
  function entriesOf(D, person){
    const by = {};
    D.lists.forEach(function(L){ L.list.forEach(function(e){
      if (!e || !e.id || e.emergency) return;
      const o = A.ownerOf(L, L.key, e, D.hourly); if (!o || low(o.email) !== low(person.email)) return;
      const k = s(e.id), v = by[k] || (by[k] = { id: k, copies: [], e: e });
      v.copies.push(e); if (s(e.updatedAt) > s(v.e.updatedAt)) v.e = e;
    }); });
    return Object.keys(by).map(function(k){ const v = by[k]; v.manual = v.copies.some(function(x){ return x.manual; }); v.open = !v.manual && ACO.isOpen(v.e); return v; });
  }
  function pick(list, day){
    const of = list.filter(function(v){ return s(v.e.date) === day; }).sort(function(a, b){ return s(b.e.clockIn) < s(a.e.clockIn) ? -1 : 1; });
    return of.filter(function(v){ return v.open; })[0] || of[0] || null;
  }
  async function claim(sid, at){
    if (!sid) return true;
    let fresh = false;
    await deps.logCas(SEEN_KEY, function(v){ const o = obj(v); if (o[sid]) return undefined; const t = nowMs(); Object.keys(o).forEach(function(k){ if (!(t - Date.parse(o[k]) < SEEN_MS)) delete o[k]; }); o[sid] = at; fresh = true; return o; });
    return fresh;
  }

  /* → null (not this; the text goes on as before) or { handled: true, textOut: …, reply: text } */
  async function handle(ph, body, sid){
    ph = phone10(ph); if (ph.length !== 10) return null;
    const cmd = parse(body); if (!cmd) return null;
    const D = await A.load();
    const person = personOf(D, ph); if (!person) return null;
    const t = nowMs(), at = new Date(t).toISOString(), w = ACO.wall(t), today = w.day, yday = ACO.addDays(today, -1);
    if (!(await claim(s(sid), at))) return { handled: true, textOut: 'already handled', reply: '' };
    const out = { handled: true, staff: low(person.email), staffName: s(person.name) };
    const list = entriesOf(D, person);
    let v = pick(list, today), day = today;
    if (w.hm < MORNING) { const y = pick(list, yday); if (y && (y.open || y.e.autoOut || y.e.outByText) && !(v && v.open)) { v = y; day = yday; } }
    const isToday = day === today;
    if (!v) return Object.assign(out, { textOut: 'not clocked in', reply: 'GrayCo: you\'re not clocked in today (' + dayShort(today) + ') — nothing changed.' });
    if (v.manual) return Object.assign(out, { textOut: 'office', reply: 'GrayCo: the office already set your time for ' + dayShort(day) + ' — call them to change it.' });
    const inMin = ACO.toMin(v.e.clockIn);
    let min;
    if (!cmd.time) {
      if (!isToday) return Object.assign(out, { textOut: 'need a time', reply: 'GrayCo: you\'re still clocked in from ' + dayShort(day) + ' — text the time you stopped, like: out 5:30pm' });
      min = w.min;
      if (isFinite(inMin) && min <= inMin) return Object.assign(out, { textOut: 'before', reply: 'GrayCo: you clocked in at ' + ACO.ampm(ACO.hmOf(inMin)) + ' — nothing changed. Text the time you stopped, like: out 4:45' });
    } else {
      const r = resolve(cmd.time, isFinite(inMin) ? inMin : -1, w.min, isToday);
      if (r.why === 'ahead') return Object.assign(out, { textOut: 'ahead', reply: 'GrayCo: ' + ACO.ampm(ACO.hmOf(r.min)) + ' is more than 15 minutes from now — nothing changed. Text "out" when you leave, or the time you stopped, like: out 4:45' });
      if (r.why) return Object.assign(out, { textOut: 'before', reply: 'GrayCo: ' + ACO.ampm(ACO.hmOf(r.min)) + ' is before you clocked in (' + ACO.ampm(ACO.hmOf(inMin)) + ', ' + dayShort(day) + ') — nothing changed. Text the time you stopped, like: out 4:45' });
      min = r.min;
    }
    const hm = ACO.hmOf(min), said = s(body).slice(0, 40);
    const prev = s(v.e.clockOut), autoWas = v.e.autoOut ? prev : s(v.e.autoOutWas);
    let where = [];
    try {
      where = await A.apply(D, v.id, function(e){
        if (e.manual || e.emergency) return false;
        if (e.outByText && s(e.clockOut) === hm && s(e.outTextAt) === at) return false;
        const was = s(e.clockOut);
        if (was && !e.outByText && !s(e.outBefore)) e.outBefore = was;
        if (e.autoOut && was) e.autoOutWas = was;
        Object.assign(e, { clockOut: hm, outByText: true, outTextAt: at, outTextSaid: said, autoOut: false, updatedAt: at, savedAt: at });
        return true;
      });
    } catch (e) { where = []; }
    if (!where.length) return Object.assign(out, { textOut: 'not saved', reply: 'GrayCo: the time clock didn\'t save that — text it again in a minute.' });
    /* the record (archived, never purged) */
    await deps.logCas(ACO.textLogKey(day), function(val){
      const l = arr(val), i = l.findIndex(function(r){ return r && r.id === v.id && r.date === day; });
      const rec = { id: v.id, email: low(person.email), name: s(person.name), date: day, clockIn: s(v.e.clockIn), out: hm, said: said, at: at, where: where, autoWas: autoWas || '', before: prev };
      if (i >= 0) { const o = l[i]; l[i] = Object.assign({}, o, rec, { history: arr(o.history).concat([{ out: o.out, said: o.said, at: o.at }]), restored: 0 }); delete l[i].superseded; }
      else l.push(rec);
      return l;
    });
    /* the auto clock-out: no morning note; a note already made is withdrawn (kept, marked done) */
    let noted = '';
    await deps.logCas(ACO.logKey(day), function(val){
      const l = arr(val); let c = 0;
      l.forEach(function(r){ if (r && r.id === v.id && r.date === day && r.superseded !== 'text') { if (r.noted) noted = 'autoout_' + r.date + '_' + s(r.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); r.superseded = 'text'; r.supersededAt = at; c++; } });
      return c ? l : undefined;
    });
    if (noted && deps.withdrawTodo) { try { out.todoWithdrawn = !!(await deps.withdrawTodo(noted, at)); } catch (e) {} }
    return Object.assign(out, { textOut: 'clocked out', date: day, out: hm, replaced: prev || '', autoWas: autoWas || '', where: where,
      reply: '✓ Clocked out at ' + ACO.ampm(hm) + ' (' + dayShort(day) + '). If that\'s wrong, text the right time like: out 4:45' });
  }
  return { handle: handle };
}

/* the live wiring (missed-call.js): gc_kv through the lead inbox's service client, the record in the lead-inbox store,
   the To-Do list through the portal core */
function live(now){
  const L = function(){ return require('../bid-inbox.js')._lib; };
  return make({ now: now, sb: function(p, o){ return L().sb(p, o); }, logGet: function(k){ return L().kvGet(k); }, logCas: function(k, f){ return L().kvCas(k, f); },
    withdrawTodo: async function(id, at){
      const r = await require('../portal.js')._core.kvListUpdate('gc_office_tasks', function(l){
        const t = l.filter(function(x){ return x && s(x.id) === id; })[0];
        if (!t || t.done) return null;
        Object.assign(t, { done: true, doneAt: at, doneBy: 'CRM (clocked out by text)', withdrawn: 'clocked out by text', updatedAt: at });
        return { list: l, check: function(a){ return a.some(function(x){ return x && s(x.id) === id && x.done; }); } };
      });
      return r && r.ok && !r.unchanged;
    } });
}

module.exports = { parse: parse, parseTime: parseTime, resolve: resolve, make: make, live: live, dayShort: dayShort, SEEN_KEY: SEEN_KEY };
