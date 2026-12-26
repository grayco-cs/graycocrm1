/* netlify/functions/_lib/staffquiet.js — patch AWAY / QUIET (owner 11/16: "From 9 [PM] – 6 [AM] only call-outs and emergency
   notifications go through; all else wait until 7 AM").
   ONE quiet window for every staff notification (default 9 PM → 7 AM Central; Admin: 🏖 Away & notifications → 🌙 Quiet hours,
   gc_kv "gc_staff_quiet" = { on, from: 21, to: 7 }):
     • inside it only emergencies / call-outs go (a 🚨 emergency lead, the on-call call-out chain, anything the sender tags
       'emergency' — custquiet.run('emergency') — or marks { emergency: true });
     • everything else (approval pings, digests / reminders, the 24-hour escalation, lead / bid / sub alerts, the automatic staff
       e-mails) is HELD here: gc_kv "gc_staff_quiet_held" = [{ id, email, kind: 'push' | 'mail', title, body, url, subject, html, at }];
     • at the end of the window (7:00 AM; the 5-minute approval run, appr-ping-scheduled.js) each person gets ONE bundled
       notification: one push "🌙 N overnight: …" (or, with no phone, one staff e-mail listing them), plus — when e-mails were held —
       one staff e-mail carrying them all. _lib/apprping.js folds that person's new approvals into the same push.
   Staff texts (_lib/smsalert.js) keep their own overnight list (held there, sent at 7 AM / when the office opens).
   QUIET6 (owner 12/8: "No texts after 6 PM for any employees unless emergency; admin can get them up to 9 PM for their company"):
   the window starts by TIER — employees (everyone not Owner tier, Executives included) at fromEmp (default 6 PM), Owners
   (_lib/owners.js admins(): an active admin who is not an Executive — by role, never a name) at from (default 9 PM); the morning
   end (to, 7 AM) and the Saturday / Sunday rules are shared. GrayCo's companies (Construction / Mitigation / Environmental) have the
   same Owners, so "their company" = every GrayCo message. quiet(ms, set) with no tier = the Owners' window (the staff e-mails,
   which the rule does not cover, keep it); quiet(ms, set, 'emp' | 'owner') / quietFor(ms, set, email, owners) per person.
   Tests: D.now, D.owners. */
'use strict';
const KEY = 'gc_staff_quiet', HELD = 'gc_staff_quiet_held';
const DEF = { on: true, from: 21, fromEmp: 18, to: 7, sat: true, sun: true };   /* QUIET6: from = Owners, fromEmp = employees */   /* QUIETSAT (owner 11/22): "I shouldn't get any on Saturdays unless emergencies" — all of Saturday is quiet; QUIETSUN (owner 11/23): "Sundays quiet too" */
const D = {
  now: function(){ return Date.now(); },
  /* QUIET6: the Owner-tier e-mails { email: true } (the people list + gc_staff, as smsalert reads them) */
  owners: async function(){ const P = await require('./smsalert.js')._D.people(); const m = {}; require('./owners.js').admins(P && P.users, P && P.staff).forEach(function(x){ m[low(x.email)] = true; }); return m; }
};
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function hourOk(v, d){ const n = parseInt(v, 10); return isFinite(n) && n >= 0 && n <= 23 ? n : d; }
function clean(v){ v = obj(v); return { on: v.on !== false, from: hourOk(v.from, DEF.from), fromEmp: hourOk(v.fromEmp, DEF.fromEmp), to: hourOk(v.to, DEF.to), sat: v.sat !== false, sun: v.sun !== false }; }
function core(){ return require('../portal.js')._core; }
function hourC(ms){ try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)), 10) % 24; } catch (e) { return new Date(ms - 6 * 3600e3).getUTCHours(); } }
/* pure: inside the window? */
function dayC(ms){ try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short' }).format(new Date(ms)); } catch (e) { return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(ms - 6 * 3600e3).getUTCDay()]; } }
function quiet(ms, set, tier){ set = set || DEF; if (set.on === false) return false; const wd = (set.sat !== false || set.sun !== false) ? dayC(ms) : ''; if ((set.sat !== false && wd === 'Sat') || (set.sun !== false && wd === 'Sun')) return true;   /* QUIETSAT + QUIETSUN */
  const from = tier === 'emp' ? hourOk(set.fromEmp, DEF.fromEmp) : set.from;   /* QUIET6: employees from 6 PM, Owners (and no tier) from 9 PM */
  if (from === set.to) return false; const h = hourC(ms); return from > set.to ? (h >= from || h < set.to) : (h >= from && h < set.to); }
/* QUIET6: this person's tier → 'owner' | 'emp' (owners = { email: true } from owners()) */
function tierOf(email, owners){ return owners && owners[low(email)] ? 'owner' : 'emp'; }
function quietFor(ms, set, email, owners){ return quiet(ms, set, tierOf(email, owners)); }
/* the Owner-tier map, cached a minute; it cannot be read → {} (everyone an employee: the earlier, stricter window) */
let OCACHE = null;
async function owners(){
  if (OCACHE && Date.now() - OCACHE.at < 60e3) return OCACHE.v;
  let v = {}; try { v = (await D.owners()) || {}; } catch (e) { v = {}; }
  OCACHE = { at: Date.now(), v: v }; return v;
}
/* is it quiet now for this person (by their tier)? */
function X(){ return module.exports; }   /* tests may swap settings / owners on the module */
async function isQuietFor(email, ms){ return quietFor(ms == null ? D.now() : ms, await X().settings(), email, await X().owners()); }
/* split people into { quiet: [...], go: [...] } by their tier */
async function split(emails, ms){
  const t = ms == null ? D.now() : ms, set = await X().settings(), ow = await X().owners(), out = { quiet: [], go: [] };
  (Array.isArray(emails) ? emails : [emails]).forEach(function(e){ (quietFor(t, set, e, ow) ? out.quiet : out.go).push(e); });
  return out;
}
/* pure: is this an emergency / call-out (always goes)? */
function emergency(o){
  o = o || {};
  if (o.emergency === true) return true;
  try { if (require('./custquiet.js').tag() === 'emergency') return true; } catch (e) {}
  return /🚨|\bemergenc|\bcall[- ]?out\b|\bon[- ]?call\b/i.test([o.title, o.subject, o.tag, o.kind].map(s).join(' '));
}
let CACHE = null;
async function settings(force){
  if (!force && CACHE && Date.now() - CACHE.at < 60e3) return CACHE.v;
  /* no row = the default (9 PM → 7 AM); the setting cannot be READ (database down) = not quiet, as before this patch —
     a notification that goes at night is better than one that is lost */
  /* QUIET6: a row saved before 12/8 has no fromEmp → the 6 PM default */
  let v = DEF; try { v = clean((await core().kvRead([KEY]))[KEY]); } catch (e) { v = Object.assign(clean(null), { on: false, unread: true }); }
  CACHE = { at: Date.now(), v: v }; return v;
}
async function save(v, by){
  const nv = Object.assign(clean(v), { setBy: low(by), setAt: new Date(D.now()).toISOString() });
  const C = core();
  const r = await fetch(C.sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: C.H({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KEY, value: nv, updated_at: new Date().toISOString() }) });
  CACHE = null;
  if (!r || !r.ok) throw new Error('gc_kv write ' + (r && r.status));
  return nv;
}
async function isQuiet(ms){ return quiet(ms == null ? D.now() : ms, await settings()); }
/* hold one notification per person (kept 3 days, at most 600) */
async function hold(emails, rec){
  const at = new Date(D.now()).toISOString();
  const add = (Array.isArray(emails) ? emails : [emails]).map(low).filter(Boolean).filter(function(e, i, a){ return a.indexOf(e) === i; }).map(function(e, i){
    return { id: 'H' + D.now().toString(36) + i + Math.random().toString(36).slice(2, 6), email: e, kind: rec.kind === 'mail' ? 'mail' : 'push', title: s(rec.title).slice(0, 140), body: s(rec.body).slice(0, 240), url: s(rec.url).slice(0, 600), subject: s(rec.subject).slice(0, 240), html: s(rec.html).slice(0, 60000), at: at };
  });
  if (!add.length) return { held: 0 };
  const cut = new Date(D.now() - 3 * 864e5).toISOString();
  const r = await core().kvListUpdate(HELD, function(l){ return { list: l.filter(function(x){ return x && s(x.at) >= cut; }).concat(add).slice(-600), check: function(l2){ return add.every(function(a){ return l2.some(function(x){ return x && x.id === a.id; }); }); } }; });
  return { held: r && r.ok ? add.length : 0 };
}
/* take what is held for these people → { email: [recs] }. HELDKEEP: taken = marked (taking: the time), not removed — deliver() removes what really
   went (settle), so nothing is lost when the push / e-mail service does not answer. A mark older than 20 minutes = that run was cut off: taken again. */
const TAKE_MS = 20 * 60e3, TRIES = 3, WAIT = [4, 30];
async function take(emails){
  const fn = typeof emails === 'function' ? emails : null;   /* QUIET6: or a test (email) → take it */
  const want = emails && !fn ? (Array.isArray(emails) ? emails : [emails]).map(low) : null, out = {}, t = D.now();
  const r = await core().kvListUpdate(HELD, function(l){
    Object.keys(out).forEach(function(k){ delete out[k]; });
    let n = 0;
    const list = l.map(function(x){
      if (!x || !(fn ? fn(low(x.email)) : (!want || want.indexOf(low(x.email)) >= 0)) || +x.after > t || t - (+x.taking || 0) < TAKE_MS) return x;
      const y = Object.assign({ id: 'H' + t.toString(36) + n }, x, { taking: t }); n++; (out[low(x.email)] = out[low(x.email)] || []).push(y); return y;
    });
    if (!n) return null;
    return { list: list, check: function(l2){ return Object.keys(out).every(function(e){ return out[e].every(function(a){ return l2.some(function(x){ return x && x.id === a.id && x.taking === t; }); }); }); } };
  });
  if (!r || !r.ok) return {};
  return out;
}
/* after the try: what went leaves the list; what did not go is held again (after 4 and 30 minutes), the third time an Office To-Do says so */
async function settle(email, recs, went, pushed){
  recs = (recs || []).filter(function(x){ return x && x.id; }); if (!recs.length) return;
  const ok = {}, all = {}; went.forEach(function(x){ ok[x.id] = 1; }); recs.forEach(function(x){ all[x.id] = 1; }); let lost = [];
  await core().kvListUpdate(HELD, function(l){
    lost = [];
    const list = l.map(function(x){
      if (!x || !all[x.id]) return x; if (ok[x.id]) return null;
      const n = (+x.n || 0) + 1; if (n >= TRIES) { lost.push(x); return null; }
      const y = Object.assign({}, x, { n: n, after: D.now() + WAIT[n - 1] * 60e3 }); delete y.taking; if (pushed) y.pushed = 1; return y;
    }).filter(Boolean);
    return { list: list, check: function(l2){ return recs.every(function(a){ const x = l2.find(function(y){ return y && y.id === a.id; }); return !x || !x.taking; }); } };
  });
  if (lost.length) { try { await core().officeTodo('heldmail_' + recs[0].id, '📨 ' + (lost.length === 1 ? 'A message' : lost.length + ' messages') + ' from overnight could not reach ' + low(email) + ' — tell them', 'Tried ' + TRIES + ' times. ' + lines(lost).join(' · ').slice(0, 1500)); } catch (e) {} }
}
/* one push line per held thing */
function lines(recs){ return (recs || []).map(function(x){ return s(x.title || x.subject); }).filter(Boolean); }
/* the morning bundle for everybody not already served (apprping folds its approvals in first) */
async function flush(opts){
  opts = opts || {};
  const now = opts.now == null ? D.now() : opts.now;
  const set = await X().settings();
  if (quiet(now, set, 'owner') && quiet(now, set, 'emp')) return { ok: true, quiet: true };
  const ow = await X().owners();   /* QUIET6: between 6 and 9 PM an Owner's may go, an employee's waits for 7 AM */
  const got = await take(function(e){ return !quietFor(now, set, e, ow); }), rep = { ok: true, people: 0, pushed: 0, mailed: 0 };
  for (const e of Object.keys(got)) { rep.people++; const d = await deliver(e, got[e], [], opts.base); rep.pushed += d.pushed; rep.mailed += d.mailed; }
  return rep;
}
/* ONE notification for this person: their held things + (from apprping) their new approvals; e-mails held → one e-mail with them all */
async function deliver(email, recs, approvals, base){
  base = s(base) || (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '');
  const A = require('./auto-common.js'), SP = require('./staffpush.js');
  const all = lines(approvals).concat(lines(recs)), n = all.length;
  const out = { pushed: 0, mailed: 0, how: 'none' };
  if (!n) return out;
  const one = n === 1 ? ((approvals && approvals[0]) || recs[0]) : null;
  const title = n === 1 ? (approvals && approvals.length ? '✅ Approval waiting' : s(recs[0].title || recs[0].subject).slice(0, 100) || 'GrayCo CRM') : '🌙 ' + n + ' waiting from overnight';
  const body = n === 1 ? (approvals && approvals.length ? s(approvals[0].title) : s(recs[0].body || recs[0].subject)) : all.slice(0, 4).map(function(t){ return t.slice(0, 60); }).join(' · ') + (n > 4 ? ' · +' + (n - 4) + ' more' : '');
  const url = one ? (s(one.url || one.link) || base + '/#apx=mine') : base + '/#apx=mine';
  const again = (recs || []).length > 0 && !(approvals && approvals.length) && recs.every(function(x){ return x.pushed; });   /* HELDKEEP: the phone had it already, only its e-mail did not go */
  const p = again ? { to: [low(email)] } : await SP.send([email], { title: title, body: body, url: url, tag: 'gc-morning', count: n }, { noAway: true, noQuiet: true });
  if (p && Array.isArray(p.to) && p.to.indexOf(low(email)) >= 0) { out.pushed = 1; out.how = 'push'; }
  const mails = (recs || []).filter(function(x){ return x.kind === 'mail' && s(x.html); });
  if (mails.length || !out.pushed) {
    const html = A.shell(mails.length === 1 && !out.pushed ? s(mails[0].subject) : '🌙 From overnight (held until 7 AM): ' + n,
      (out.pushed ? '' : '<ul style="padding-left:18px">' + all.slice(0, 60).map(function(t){ return '<li>' + A.esc(t) + '</li>'; }).join('') + '</ul><p><a href="' + A.esc(base + '/#apx=mine') + '">Open my approvals</a></p>') +
      mails.map(function(m){ return '<hr style="border:none;border-top:1px solid #E2DCCD;margin:14px 0"><div style="font-weight:bold;margin-bottom:6px">' + A.esc(m.subject) + '</div>' + m.html; }).join(''));
    const subj = mails.length === 1 && !out.pushed && n === 1 ? s(mails[0].subject) : '🌙 ' + n + ' from overnight — GrayCo CRM';
    const r = await A.staffMail(email, subj, html, { noAway: true, noQuiet: true });
    if (r && r.ok) { out.mailed = 1; if (out.how === 'none') out.how = 'email'; }
    if (r && r.skipped === 'no staff address') { await settle(email, recs, recs || [], false); return out; }   /* not on the team any more */
  }
  await settle(email, recs, out.mailed ? (recs || []) : (out.pushed ? (recs || []).filter(function(x){ return mails.indexOf(x) < 0; }) : []), !!out.pushed);
  return out;
}
function _reset(){ CACHE = null; OCACHE = null; }
module.exports = { KEY, HELD, DEF, D, clean, quiet, tierOf, quietFor, owners, isQuietFor, split, emergency, settings, save, isQuiet, hold, take, flush, deliver, _reset };
