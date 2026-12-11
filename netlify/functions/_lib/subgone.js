/* ============================================================================
   GrayCo — REMOVED MEANS OUT FOR GOOD (patch SUBSEC).   netlify/functions/_lib/subgone.js

   Owner 12/10: "Make sure if I take someone out of the portal they are out for good. … We need security on this bid site and sub
   portal too." A sub / supplier account that staff delete or deny (the bid site's Pending Approvals ✕ Deny, 🔐 Sub portal accounts
   🗑 Delete) is OUT of both sites — bids.grayco-cs.com and the GrayCo Portal (portal.grayco-cs.com) — until an admin restores it:

   STORE: gc_kv "gc_sub_removed" (written ONLY here; compare-and-set on updated_at, like _lib/subblock.js):
     { v: 1, removed: { "<id>": { id, profileId, authUserId, email, phones[], company, dbaName, ids[] (the portal ids it ran under: the
                                   CRM sub, its 'SBP…' bid-only id), why, on (where), by, byName, at, active,
                                   releasedAt, releasedBy, releasedHow ('restored' | 'new sign-up approved'),
                                   history: [ { what, by, at, note } ] } } }
     Nothing is purged: a restore keeps the entry (active:false) and its history. The account's own copy stays in sp_rows 'acctarch'.

   cut(prof, by, deps) — what a removal does at once (every path calls it):
     · the portal link(s) of every id it ran under are revoked (portal-access subLinkRevoke: link, every partner device session,
       remembered phones, the photos codes); its 'pending' (waiting-for-approval) sessions and every session opened with its e-mail /
       phone end; its unused sign-in codes expire;
     · the ids are put on gc_kv "gc_sub_signin_off" (the GrayCo Portal refuses link, code, password and device session on them);
     · open bid-site invites to its e-mail are archived (an invite link is no link);
     · the entry above (the bid site and the GrayCo Portal check it on EVERY request, not only at sign-in).
   The Supabase sign-in itself is deleted by the caller (as before), so the password, every JWT / remember-me and every password-reset
   link it had stop working at the sign-in service too.

   A NEW sign-up with the same e-mail, phone or company (flagFor) is never let in quietly: it lands as a new request flagged
   "previously removed — <date>" (profile.prevRemoved), never auto-approved (no invite / supplier / team-domain approval), and only an
   admin (by role) may approve it — that approval releases the entry. Older deletions (before this patch: an 'acctarch' copy marked
   deleted / denied) flag a re-sign-up the same way.
   Fail OPEN when the list cannot be read (one log line): the account's sign-in, profile and links are already gone, so this list is the
   second lock, not the only one.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_removed', OFF_KEY = 'gc_sub_signin_off', CACHE_MS = 30 * 1000;
const OFFICE_PHONE = '901-585-0944';
const MSG = 'This sign-in is not active. Please call GrayCo ' + OFFICE_PHONE + '.';
const MSG_ES = 'Esta cuenta no está activa. Llame a GrayCo ' + OFFICE_PHONE + '.';
const STAFF = /@([a-z0-9-]+\.)*grayco-cs\.com$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function ph10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
const CO_WORDS = /\b(llc|l\.l\.c|inc|incorporated|co|corp|corporation|company|ltd|the|services?|construction|contracting|contractors?|group)\b/g;
function coKey(v){ const k = low(v).replace(/[^a-z0-9\s]/g, ' ').replace(CO_WORDS, ' ').replace(/\s+/g, ' ').trim(); return k.length >= 4 ? k : ''; }
function idOf(profileId, email){ return 'rm_' + (s(profileId) || low(email)).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 80); }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }
async function kvRead(key){
  const e = sbEnv(); if (!e.key) throw new Error('no service key');
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r.ok) throw new Error('read ' + r.status);
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { v: row ? obj(row.value) : {}, at: row ? s(row.updated_at) : '' };
}
async function kvCas(key, value, at){
  const e = sbEnv(), now = new Date(_D.now()).toISOString();
  if (!at) {
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: value, updated_at: now }) });
    if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
  }
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) });
  if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
}
async function rest(method, pathQs, body){
  const e = sbEnv(), up = method === 'POST' ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal';
  const r = await rawFetch()(e.url + '/rest/v1/' + pathQs, { method: method, headers: H({ Prefer: up }), body: body === undefined ? undefined : JSON.stringify(body) });
  return r.ok;
}
function inq(vals){ return 'in.(' + vals.map(function(v){ return '"' + String(v).replace(/["\\(),]/g, '') + '"'; }).join(',') + ')'; }
const _D = {
  now: function(){ return Date.now(); },
  read: function(){ return kvRead(KEY); },
  cas: function(value, at){ return kvCas(KEY, value, at); },
  /* the deletions made before this patch: the 'acctarch' copies of accounts deleted / denied (never a 🔁 new-account archive) */
  legacy: async function(){
    const SP = require('../subportal.js')._hub;
    return (await SP.listRows([SP.eq('collection', 'acctarch')])).map(function(r){ return r.data || {}; })
      .filter(function(a){ return /deleted|denied/i.test(s(a.archivedWhy)) && (a.role === 'sub' || a.role === 'supplier'); });
  }
};

/* ── the index ── */
let cache = { at: 0, idx: null };
function emptyIdx(){ return { email: {}, profile: {}, auth: {}, ids: {}, phone: {}, company: {}, known: {}, n: 0 }; }
function index(v){
  const idx = emptyIdx(), m = obj(obj(v).removed);
  Object.keys(m).forEach(function(k){
    const e = obj(m[k]); if (s(e.profileId)) idx.known[s(e.profileId)] = 1;   /* on the list (even restored / released): its archived copy is not a second removal */
    if (e.active === false) return;
    const w = { id: s(e.id) || k, at: s(e.at), why: s(e.why), on: s(e.on), company: s(e.company), email: low(e.email) };
    const em = low(e.email); if (okEmail(em) && !STAFF.test(em)) idx.email[em] = w;
    if (s(e.profileId)) idx.profile[s(e.profileId)] = w;
    if (s(e.authUserId)) idx.auth[s(e.authUserId)] = w;
    arr(e.ids).forEach(function(x){ if (s(x)) idx.ids[s(x)] = w; });
    arr(e.phones).forEach(function(p){ p = ph10(p); if (p) idx.phone[p] = w; });
    [e.company, e.dbaName].forEach(function(c){ c = coKey(c); if (c) idx.company[c] = w; });
    idx.n++;
  });
  return idx;
}
async function load(force){
  if (!force && cache.idx && _D.now() - cache.at < CACHE_MS) return cache.idx;
  try { const r = await _D.read(); cache = { at: _D.now(), idx: index(r.v) }; }
  catch (e) { try { console.log('[subgone] the removed-accounts list could not be read — the sign-in / profile / link checks still stand'); } catch (x) {} cache = { at: _D.now() - CACHE_MS + 5000, idx: emptyIdx() }; }
  return cache.idx;
}
function reset(){ cache = { at: 0, idx: null }; }
/* o: { profileId, authUserId, email, ids[], createdAt } → the removal it falls under, or null.
   The account itself (profile id, its sign-in, a portal id it ran under) always; the e-mail only for an account that is not NEWER than the
   removal (a new sign-up with that e-mail is a new, flagged request — it waits for an admin instead of being refused). */
function hitIn(idx, o){
  o = o || {};
  if (s(o.profileId) && idx.profile[s(o.profileId)]) return idx.profile[s(o.profileId)];
  if (s(o.authUserId) && idx.auth[s(o.authUserId)]) return idx.auth[s(o.authUserId)];
  for (const x of arr(o.ids)) { if (s(x) && idx.ids[s(x)]) return idx.ids[s(x)]; }
  for (const e0 of [o.email].concat(arr(o.emails))) {
    const e = low(e0); if (!okEmail(e) || STAFF.test(e) || !idx.email[e]) continue;
    const w = idx.email[e];
    if (s(o.createdAt) && s(o.createdAt) > w.at) continue;
    return w;
  }
  return null;
}
async function hit(o){ return hitIn(await load(), o); }
function say(es){ return es ? MSG_ES : MSG; }

/* a new sign-up / request: was this person removed before? (e-mail, phone or company) → { id, at, why, on, match:[…] } | null */
async function flagFor(o){
  o = o || {};
  const out = [], idx = await load(true), em = low(o.email), p = ph10(o.phone), cs = [coKey(o.company), coKey(o.dbaName)].filter(Boolean);
  const add = function(w, how){ if (!w) return; const f = out.find(function(x){ return x.id === w.id; }); if (f) { if (f.match.indexOf(how) < 0) f.match.push(how); } else out.push({ id: w.id, at: w.at, why: w.why, on: w.on, company: w.company, match: [how] }); };
  if (okEmail(em)) add(idx.email[em], 'e-mail');
  if (p) add(idx.phone[p], 'phone');
  cs.forEach(function(c){ add(idx.company[c], 'company'); });
  let leg = []; try { leg = await _D.legacy(); } catch (e) { leg = []; }
  leg.forEach(function(a){
    if (s(a.profileId) && idx.known[s(a.profileId)]) return;   /* the same removal, already on the list (its archived copy; a restore / release lifts it) */
    const w = { id: 'arch:' + s(a.id), at: s(a.archivedAt), why: s(a.archivedWhy), on: s(a.archivedOn), company: s(a.company) };
    if (okEmail(em) && low(a.email) === em) add(w, 'e-mail');
    if (p && ph10(a.phone) === p) add(w, 'phone');
    if (cs.length && cs.some(function(c){ return c === coKey(a.company) || c === coKey(a.dbaName); })) add(w, 'company');
  });
  if (!out.length) return null;
  out.sort(function(a, b){ return b.match.length - a.match.length || (/^rm_/.test(b.id) ? 1 : 0) - (/^rm_/.test(a.id) ? 1 : 0) || s(b.at).localeCompare(s(a.at)); });
  return Object.assign({}, out[0], { others: out.length - 1 });
}
/* "previously removed — <date>" (the staff line) */
function flagLine(f){ if (!f) return ''; const d = s(f.at).slice(0, 10); return 'Previously removed' + (d ? ' — ' + d : '') + (arr(f.match).length ? ' (same ' + f.match.join(', ') + ')' : ''); }

/* ── the list ── */
async function update(fn){
  for (let i = 0; i < 4; i++) {
    const r = await _D.read(); const v = obj(r.v); v.v = 1; v.removed = obj(v.removed);
    const next = fn(v); if (!next) return v;
    if (await _D.cas(next, r.at)) { reset(); return next; }
  }
  throw new Error('Someone else changed the removed-accounts list at the same moment — try again.');
}
/* o: { profileId, authUserId, email, phone, company, dbaName, ids[], why, on } · who: { email, name } */
async function record(o, who){
  o = o || {}; const id = idOf(o.profileId, o.email), at = new Date(_D.now()).toISOString(), by = low(who && who.email), byName = s(who && who.name) || by;
  const v = await update(function(v){
    const e = obj(v.removed[id]), was = e.active === true;
    Object.assign(e, { id: id, profileId: s(o.profileId) || s(e.profileId), authUserId: s(o.authUserId) || s(e.authUserId), email: low(o.email) || low(e.email),
      company: s(o.company).slice(0, 160) || s(e.company), dbaName: s(o.dbaName).slice(0, 160) || s(e.dbaName), role: s(o.role) || s(e.role),
      phones: Array.from(new Set(arr(e.phones).concat(arr(o.phones)).concat([o.phone]).map(ph10).filter(Boolean))).slice(0, 10),
      ids: Array.from(new Set(arr(e.ids).concat(arr(o.ids)).map(s).filter(Boolean))).slice(0, 20) });
    if (!was) { e.at = at; e.by = by; e.byName = byName; e.why = s(o.why).slice(0, 200); e.on = s(o.on).slice(0, 80); delete e.releasedAt; delete e.releasedBy; delete e.releasedHow; }
    e.active = true;
    e.history = arr(e.history).concat([{ what: was ? 'removed again' : 'removed', by: by, byName: byName, at: at, note: s(o.why).slice(0, 200) }]).slice(-50);
    v.removed[id] = e; return v;
  });
  return v.removed[id];
}
/* how: 'restored' (an admin's ↩ Restore) | 'new sign-up approved' (an admin approved a flagged new account) */
async function release(id, who, how, note){
  id = s(id); let found = null;
  const at = new Date(_D.now()).toISOString(), by = low(who && who.email), byName = s(who && who.name) || by;
  await update(function(v){
    const e = v.removed[id]; if (!e) return null; found = e;
    if (e.active === false) return null;
    Object.assign(e, { active: false, releasedAt: at, releasedBy: by, releasedByName: byName, releasedHow: s(how) || 'restored' });
    e.history = arr(e.history).concat([{ what: s(how) || 'restored', by: by, byName: byName, at: at, note: s(note).slice(0, 200) }]).slice(-50);
    return v;
  });
  return found;
}
function view(e){ e = obj(e); return { id: s(e.id), profileId: s(e.profileId), email: low(e.email), company: s(e.company), role: s(e.role) || 'sub', why: s(e.why), on: s(e.on), by: s(e.byName) || s(e.by), at: s(e.at),
  active: e.active !== false, releasedAt: s(e.releasedAt), releasedBy: s(e.releasedByName) || s(e.releasedBy), releasedHow: s(e.releasedHow), ids: arr(e.ids).length,
  history: arr(e.history).slice(-12).map(function(h){ return { what: s(h.what), by: s(h.byName) || s(h.by), at: s(h.at), note: s(h.note) }; }) }; }
async function list(opt){ const r = await _D.read(); const m = obj(obj(r.v).removed); return Object.keys(m).map(function(k){ return view(m[k]); }).filter(function(x){ return (opt && opt.all) || x.active; }).sort(function(a, b){ return b.at.localeCompare(a.at); }); }
async function getOne(id){ const r = await _D.read(); const e = obj(obj(r.v).removed)[s(id)]; return e && e.id ? e : null; }
/* who may restore / approve a previously removed account: an ADMIN by role (sub-accounts.js staffAuth admin, bid site sbkWho admin) */
function canRestore(who){ return !!(who && who.ok !== false && who.admin === true); }

/* ── what a removal does at once (see the head of the file). deps: { PA: portal-access exports, SP: subportal _hub } (tests pass theirs) ── */
async function cut(prof, who, o, deps){
  prof = prof || {}; o = o || {}; deps = deps || {};
  const PA = deps.PA || require('../portal-access.js'), SP = deps.SP || require('../subportal.js')._hub;
  const A = PA._acct, C = PA._core, email = low(prof.email), now = new Date(_D.now()).toISOString(), done = { links: 0, sessions: false, invites: 0, off: false };
  let data = null; try { data = await A.crmData(true); } catch (e) { data = null; }
  const ids = new Set(arr(o.ids).map(s).filter(Boolean));
  if (data) { try { const c = A.crmSubOf(data, prof); if (c && s(c.id)) ids.add(s(c.id)); } catch (e) {} }
  if (s(prof.crmSubId)) ids.add(s(prof.crmSubId));
  if (okEmail(email)) ids.add(A.bidSubId(email));
  const idl = Array.from(ids);
  /* 1. the entry first: every later request is refused even if a step below fails */
  const entry = await record({ profileId: prof.id, authUserId: prof.authUserId, email: email, phone: prof.phone, company: prof.company, dbaName: prof.dbaName, role: prof.role, ids: idl, why: o.why, on: o.on }, who);
  /* 2. the GrayCo Portal: links + partner sessions + remembered phones + photos codes, per id */
  for (const id of idl) { try { await A.subLinkRevoke(id); done.links++; } catch (e) {} }
  /* 3. every other session: the waiting-for-approval one (sub_id = profile id), and any opened with its e-mail / phone */
  try {
    const idents = []; if (okEmail(email)) idents.push(C.hmac('e:' + email)); const p = ph10(prof.phone); if (p) idents.push(C.hmac('p:' + p));
    if (s(prof.id)) await rest('PATCH', 'gc_portal_session?revoked=eq.false&sub_id=' + inq([s(prof.id)].concat(idl)), { revoked: true });
    if (idents.length) await rest('PATCH', 'gc_portal_session?revoked=eq.false&ident=' + inq(idents), { revoked: true });
    if (idl.length) await rest('PATCH', 'gc_portal_code?sub_id=' + inq(idl), { expires_at: now });   /* unused sign-in codes (the magic codes) */
    done.sessions = true;
  } catch (e) {}
  /* 4. gc_sub_signin_off: the GrayCo Portal refuses these ids (link, code, password, device) */
  try {
    const cur = await kvRead(OFF_KEY), v = obj(cur.v); v.ids = obj(v.ids);
    const e = { profileId: s(prof.id), at: now, by: low(who && who.email), removed: true };
    [s(prof.id)].concat(idl).filter(Boolean).forEach(function(x){ v.ids[x] = e; }); v.updatedAt = now;
    done.off = await rest('POST', 'gc_kv?on_conflict=key', { key: OFF_KEY, value: v, updated_at: now });
  } catch (e) {}
  /* 5. the bid site's open invites to that e-mail (the link stops; archived, never deleted) */
  if (okEmail(email)) {
    try {
      const rows = (await SP.listRows([SP.eq('collection', 'invites'), SP.eq('email', email)])).map(function(r){ return r.data || {}; })
        .filter(function(d){ return d.id && !d.archivedAt && !d.usedAt; })
        .map(function(d){ return SP.rowFor('invites', Object.assign({}, d, { archivedAt: now, archivedBy: low(who && who.email) || 'removed', archivedWhy: 'account removed' })); });
      if (rows.length) { await SP.upsertRows(rows, low(who && who.email) || 'removed'); done.invites = rows.length; }
    } catch (e) {}
  }
  /* 6. the Supabase sign-in (if the caller keeps it): turned off for good */
  if (o.ban && s(prof.authUserId)) { try { await rawFetch()(sbEnv().url + '/auth/v1/admin/users/' + encodeURIComponent(s(prof.authUserId)), { method: 'PUT', headers: H(), body: JSON.stringify({ ban_duration: '876000h' }) }); } catch (e) {} }
  return { entry: view(entry), ids: idl, done: done };
}
/* ↩ Restore's other half: the ids come off gc_sub_signin_off (only the ones the removal put there) */
async function unOff(profileId){
  try {
    const cur = await kvRead(OFF_KEY), v = obj(cur.v); v.ids = obj(v.ids); let ch = false;
    Object.keys(v.ids).forEach(function(k){ const e = obj(v.ids[k]); if (e.removed === true && s(e.profileId) === s(profileId)) { delete v.ids[k]; ch = true; } });
    if (!ch) return false;
    v.updatedAt = new Date(_D.now()).toISOString();
    return await rest('POST', 'gc_kv?on_conflict=key', { key: OFF_KEY, value: v, updated_at: v.updatedAt });
  } catch (e) { return false; }
}
/* the staff words after a removal (one line, the same on the bid site and in the CRM) */
const REMOVED_LINE = 'Removed — signed out of the bid site and GrayCo Portal; can\'t log back in.';

module.exports = { KEY, OFF_KEY, MSG, MSG_ES, REMOVED_LINE, load, reset, index, hitIn, hit, say, flagFor, flagLine, record, release, list, getOne, view, canRestore, cut, unOff, coKey, ph10, idOf, _D };
