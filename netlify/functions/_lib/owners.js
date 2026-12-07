/* OWNERROLE (owner 11/19: "when I say [their names], code it as owner 1 / owner 2"): who Owner 1 and Owner 2 are — by role, never by
   name or e-mail in the code.
     · Admin → Admin settings → 👥 Team roles → "Owner 1 / Owner 2" saves { owner1, owner2 } (user ids) in the server kv KEY.
     · Not saved (or the saved person is no longer an active admin) → an active admin whose Employee title says "Owner 1" / "Owner 2".
     · Neither → the slot is NOT SET (NONAMES, owner 12/4: never guessed from the order people were added). Screens show
       "Owner 1 (not set yet)" and admins see "Set Owner 1 / Owner 2 in ⚙ Team roles". Messages meant for "the owners" then go to every
       active admin (everyone(): the order does not matter there), never to one admin picked by age.
   An admin = an active staff user whose role is Admin (or pay type owner), or whose gc_staff role is admin.
   Pure: resolve(users, staff, saved) → [{ slot: 1, id, email, name }, { slot: 2, … }] (fewer when there are fewer admins). */
'use strict';
const KEY = 'gc_owner_roles';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function active(u){ try { return require('./people.js').isActive(u); } catch (e) { return u.active !== false && !u.departed; } }
function bornOf(u, i){ for (const k of ['createdAt', 'created', 'addedAt', 'startDate', 'hireDate']) { const t = Date.parse(s(u[k])); if (isFinite(t)) return t; } return Infinity; }
/* the active admins, oldest first */
function admins(users, staff){
  /* patch EXEC: an Executive (gc_staff admin_tier 'executive') is an admin but never an Owner — no owner slot, no owner alerts */
  const role = {}, off = {}, ex = {}; arr(staff).forEach(r => { const e = low(r.email); if (!e) return; if (r.active === false) off[e] = 1; if (low(r.admin_tier) === 'executive') { ex[e] = 1; return; } if (low(r.role) === 'admin') role[e] = 1; });
  const out = [];
  arr(users).forEach((u, i) => {
    const e = low(u.email); if (!staffEmail(e) || !active(u) || off[e] || ex[e] || low(u.adminTier) === 'executive') return;
    if (!(/^admin$/i.test(s(u.role)) || low(u.payType) === 'owner' || role[e])) return;
    if (out.some(x => x.email === e)) return;
    const tm = /\bowner\s*([12])\b/i.exec(s(u.title) + ' ' + s(u.jobTitle));   /* NONAMES: a title "Owner 1" / "Owner 2" (Employees) */
    out.push({ id: s(u.id) || e, email: e, name: s(u.name) || e, born: bornOf(u, i), i, title: tm ? +tm[1] : 0 });
  });
  return out.sort((a, b) => (a.born - b.born) || (a.i - b.i)).map(x => ({ id: x.id, email: x.email, name: x.name, title: x.title }));
}
function pick(list, v){ v = low(v); if (!v) return null; return list.find(x => low(x.id) === v || x.email === v) || null; }
function resolve(users, staff, saved){
  const list = admins(users, staff), sv = obj(saved), out = [];
  const o1 = pick(list, sv.owner1) || list.find(x => x.title === 1) || null, o2 = pick(list, sv.owner2) || list.find(x => x.title === 2 && x !== o1) || null;   /* saved Team roles, else a title — never the order */
  /* NONAMES (owner 12/4): saved Team roles, else a title — never the order (a guess could make the wrong person Owner 1) */
  if (o1) out.push(Object.assign({ slot: 1, saved: !!pick(list, sv.owner1) }, o1));
  if (o2 && o2 !== o1) out.push(Object.assign({ slot: 2, saved: !!pick(list, sv.owner2) }, o2));
  return out;
}
/* who "the owners" are for a message: Owner 1 / Owner 2 when both are set; while either is not set, every active admin too (slot 0) —
   so an alert still reaches the owners without guessing which admin holds which slot */
function everyone(users, staff, saved){
  const r = resolve(users, staff, saved); if (r.length >= 2) return r;
  return r.concat(admins(users, staff).filter(x => !r.some(y => y.email === x.email)).map(x => Object.assign({ slot: 0 }, x)));
}
function unset(users, staff, saved){ const r = resolve(users, staff, saved); return [1, 2].filter(n => !r.some(x => x.slot === n)); }
function clean(v, list){ const o = obj(v), out = {}; ['owner1', 'owner2'].forEach(k => { const p = pick(list, o[k]); out[k] = p ? p.id : ''; }); if (out.owner1 && out.owner1 === out.owner2) out.owner2 = ''; return out; }
module.exports = { KEY, admins, resolve, everyone, unset, clean };

/* NONAMES (owner 12/4: "Every instance of naming an employee, I actually mean their job title: Owner 1, Owner 2, Admin, etc.
   I don't want names tied into code, so when they get fired I can get rid of them"): the owners' e-mails for every function.
     1. OWNER_EMAILS on Netlify, when set (a setting, not code);
     2. else Owner 1 / Owner 2 by role from the people list (everyone() above: + every active admin while a slot is not set —
        a deactivated person is never one);
     3. else the shared office mailbox (a role mailbox, never a person's).
   emailsNow(users, staff, saved) is the synchronous form (2 needs the people list passed in, or the last list a load() saw);
   emails() loads the people list itself. Nothing here names a person. */
const ROLE_MAILBOX = 'office@grayco-cs.com';
let LAST = [], LASTO = [];   /* LASTO: the last list load() saw, with slots */
function envEmails(){ return s(process.env.OWNER_EMAILS).split(',').map(low).filter(e => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)); }
function remember(list){ const l = (list || []).map(x => low(x && x.email)).filter(Boolean); if (l.length) LAST = l; return l; }
function emailsNow(users, staff, saved){
  const e = envEmails(); if (e.length) return e;
  if (users) { const r = remember(everyone(users, staff, saved)); if (r.length) return r; }
  return LAST.length ? LAST.slice() : [ROLE_MAILBOX];
}
function csvNow(users, staff, saved){ return emailsNow(users, staff, saved).join(','); }
/* the slot's holder (1 = Owner 1, 2 = Owner 2) from a resolved list; null when nobody holds it */
function holder(list, slot){ return (list || []).find(x => x && x.slot === slot) || null; }
async function load(){
  try { const o = await require('./smsalert.js').loadOwners(); remember(o); LASTO = o || []; return o; } catch (e) { return []; }
}
async function emails(){ const e = envEmails(); if (e.length) return e; await load(); return LAST.length ? LAST.slice() : [ROLE_MAILBOX]; }
/* the e-mail of whoever holds Owner <slot> in the last list load() saw ('' when the slot is not set — never guessed) */
function holderNow(slot){ const h = holder(LASTO, slot); return h ? low(h.email) : ''; }
Object.assign(module.exports, { ROLE_MAILBOX, envEmails, emailsNow, csvNow, emails, load, holder, holderNow, remember });
/* NONAMES: a saved list of addresses (a setting) → only the people still active in the people list (staff addresses of someone
   deactivated / departed / on neither the people list nor gc_staff are dropped; role mailboxes such as office@ / bids@ stay). */
function activeIn(list, users, staff){
  const by = {}; arr(users).forEach(u => { const e = low(u.email); if (e) by[e] = (by[e] || false) || active(u); });
  arr(staff).forEach(r => { const e = low(r.email); if (!e) return; if (r.active === false) by[e] = false; else if (!(e in by)) by[e] = true; });   /* gc_staff: on the sign-in list = known; turned off there = gone */
  return (list || []).map(low).filter(e => { if (!e) return false; if (!(e in by)) return !staffEmail(e) || /^(office|bids|leads|billing|invoices|claims|orders|accounts|news|portal|replies|receipts|estimates|info|noreply)@/.test(e); return by[e]; });
}
async function activeOnly(list){
  let users = [], staff = []; try { const P = await require('./smsalert.js')._D.people(); users = arr(P.users); staff = arr(P.staff); } catch (e) { return (list || []).map(low).filter(Boolean); }
  return users.length ? activeIn(list, users, staff) : (list || []).map(low).filter(Boolean);
}
Object.assign(module.exports, { activeIn, activeOnly });
