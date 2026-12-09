/* ── GrayCo — OWNERS and EXECUTIVES, server side (patch EXEC) ──────────────────────────────────────────────────────
   Owner (12/7): "create a space for admins that are not owners … gms etc that are admins and need admin powers for growth …
   For Grayco we have 2 owners and always will but we will have gms and people running the company one day".

   Two tiers of admin (data, never a name or an e-mail in code — docs/executive-role.sql adds the columns):
     · OWNER      gc_staff role 'admin' and admin_tier empty or 'owner'. Any number (GrayCo: Owner 1 / Owner 2).
     · EXECUTIVE  gc_staff role 'admin' and admin_tier 'executive', with a free-text title (General Manager, COO …).
                  Every admin power — every "is this an admin" check, the database's admin rules — EXCEPT the owner-only
                  areas below, each a switch an Owner turns on per Executive (gc_staff.exec_grants):
                    team    Team access: add / remove sign-ins, profiles, starting passwords, add / remove Executives
                    pay     owner pay: draws, profit split, owner bonuses / pay plans, the owners' own pay
                    keys    integration settings that hold keys (API codes list, CompanyCam / QuickBooks set-up …)
                    purge   company-wide destructive tools (fresh start, data-entry mode, cloud-is-truth, bulk purge / archive)
                    export  full backup export, customer / contact list export, bulk download (every export alerts the Owners)
                  NEVER (no switch): make or remove an Owner; change an Owner's e-mail / password / phone / access; change who
                  receives the owner alerts (Owner 1 / Owner 2, 📞 Call order, 📱 Text alerts); see, copy or download a secret
                  (API codes, tokens, passwords, bank / ACH details — Owners only, for everyone); change the bank / payment
                  destination; turn off the audit log or these guards; mass customer e-mail / texts without an Owner's OK.
   Sabotage guards (owner: "protect against a fired / disgruntled Executive"):
     · every write an Executive makes to the CRM's data is logged with the version before it (gc_exec_audit — Executives
       cannot read, edit or clear it; the database trigger in docs/executive-role.sql), so an Owner can put any of it back;
     · a bulk archive / delete by an Executive (more than LIMIT records at once, or in WINDOW_MIN minutes) is HELD as an Owner
       approval (gc_exec_holds) and the Owners get a text; an approved hold lets that Executive do it within the hour;
     · 🔒 Lock: an Owner taps Lock now (⚙ Admin → 👑 Owners & Executives), or texts "LOCK <code or title>" from an Owner's cell
       to the alerts number, or marks them terminated / offboarded in Employees (locked with no extra tap) → gc_staff off (every
       staff check and the database refuse them at once), every session revoked, sign-in banned, the API codes they made, their
       portal sessions and their Google connection off (Unlock does not bring those back: an Owner re-issues), recorded and
       texted to the Owners.
   Before docs/executive-role.sql is run there are no Executives (no column to hold the tier): every admin is an Owner,
   nothing here changes anything, and making an Executive answers "Run docs/executive-role.sql first".

   API (all async unless noted):
     tierOf(row) (sync) → { email, admin, owner, exec, title, grants, locked, code, active }
     tierFor(email) · can(t, grant) (sync) · gate(who, grant) → null | { status, error } · ownerOnly(who, what) → null | {…}
     audit(t, action, target, detail) · hold(t, kind, target, count, payload) · approvedRecently(email, kind)
     massGate(who, kind, n) · exportGate(who, what) · alertOwners(text) · owners() · list()
     setTier(by, body) · lock(email, by, how) · unlock(email, by) · smsLock(phone, body, send) · textsGate(who, qs, method)
     lockOut(email, how, opt) · unlockOut(email) — the full lock / unlock for ANY person (patch TERMINATE)
     staffGate(who, action, body, staffRows) — for staff-admin.js (Team access) */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function env(k){ return s(process.env[k]); }
function phone10(v){ return s(v).replace(/\D/g, '').slice(-10); }
const GC_SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
function sbUrl(){ return (env('SUPABASE_URL') || GC_SB).replace(/\/$/, ''); }
function svc(){ return env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'); }
function svcH(extra){ const k = svc(); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

const GRANTS = ['team', 'pay', 'keys', 'purge', 'export'];
const GRANT_LABEL = {
  team: 'Team access (sign-ins, profiles, Executives)',
  pay: 'Owner pay (draws, profit split, owner bonuses, the owners’ own pay)',
  keys: 'Integration settings that hold keys',
  purge: 'Company-wide destructive tools (fresh start, data-entry mode, bulk purge / archive)',
  export: 'Exports (full backup, customer / contact lists, bulk download)'
};
const LIMIT = 20, WINDOW_MIN = 10, MASS_MAX = 10;
const ADMIN_ROLE = /^(admin|administrator|owner)(\b|$)/;

/* the seams a test replaces */
const _D = {
  now: () => Date.now(),
  sb: (path, opts) => fetch(sbUrl() + '/rest/v1/' + path, Object.assign({}, opts || {}, { headers: svcH((opts && opts.headers) || {}) })),
  auth: (path, opts) => fetch(sbUrl() + '/auth/v1/' + path, Object.assign({}, opts || {}, { headers: svcH((opts && opts.headers) || {}) })),
  people: async () => { try { return await require('./smsalert.js')._D.people(); } catch (e) { return { users: [], staff: [] }; } },
  text: async (emails, text) => { try { return await require('./smsalert.js').notify({ type: 'system', only: emails, text: text, thread: 'exec:' + crypto.createHash('sha1').update(text).digest('hex').slice(0, 8), link: (env('CRM_URL') || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/#admin' }); } catch (e) { return { error: s(e && e.message) }; } }
};
function nowIso(){ return new Date(_D.now()).toISOString(); }

/* ── who ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
function grantsOf(v){ const g = obj(v), out = {}; GRANTS.forEach(k => { out[k] = g[k] === true; }); return out; }
function tierOf(row){
  row = row || {};
  const active = row.active !== false && !row.exec_locked_at;
  const admin = !!row.email && ADMIN_ROLE.test(low(row.role)) && row.active !== false;
  const exec = admin && low(row.admin_tier) === 'executive';
  return { email: low(row.email), name: s(row.name), admin, owner: admin && !exec, exec, active,
    title: exec ? s(row.exec_title).slice(0, 60) : '', grants: exec ? grantsOf(row.exec_grants) : {}, locked: !!row.exec_locked_at,
    code: exec ? s(row.exec_code) : '', ready: 'admin_tier' in row };
}
const CACHE = {};
async function rowOf(email){
  email = low(email); if (!email) return null;
  try { const r = await _D.sb('gc_staff?select=*&email=eq.' + encodeURIComponent(email)); if (!r.ok) return null; const rows = await r.json(); return (Array.isArray(rows) && rows[0]) || null; } catch (e) { return null; }
}
async function tierFor(email){
  email = low(email); const c = CACHE[email];
  if (c && _D.now() - c.at < 15000) return c.t;
  const row = await rowOf(email); const t = tierOf(row || { email });
  CACHE[email] = { at: _D.now(), t }; return t;
}
function forget(email){ delete CACHE[low(email)]; }
function can(t, grant){ if (!t || !t.admin) return false; if (t.owner) return true; return t.exec && !t.locked && GRANTS.indexOf(grant) >= 0 && t.grants[grant] === true; }
function who2t(who){ return who && who.email ? tierFor(who.email) : Promise.resolve(tierOf({})); }
/* an owner-only area with a switch: null = go on; else the refusal. Only an Executive is ever refused here (the other checks
   — admin, office … — stay where they are). */
async function gate(who, grant){
  if (!who || who.ok === false) return null;
  const t = await who2t(who);
  if (!t.exec || can(t, grant)) return null;
  return { status: 403, error: 'Owner-only: ' + (GRANT_LABEL[grant] || grant) + '. An Owner can turn it on for you in ⚙ Admin → 👑 Owners & Executives.' };
}
/* an owner-only area with NO switch (secrets, owner routing, making Owners) — refused for everyone who is not an Owner */
async function ownerOnly(who, what){
  const t = await who2t(who);
  if (t.owner) return null;
  return { status: 403, error: 'Only an Owner can ' + (what || 'do this') + '.' };
}
async function isOwner(who){ return (await who2t(who)).owner; }

/* ── the record (gc_exec_audit / gc_exec_holds — docs/executive-role.sql; before it runs nobody is an Executive) ── */
function by(t){ return { actor_email: t.email, actor_code: t.code || null, actor_title: t.title || null }; }
async function audit(t, action, target, detail){
  if (!t || !t.exec) return false;
  try { const r = await _D.sb('gc_exec_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(Object.assign(by(t), { action: s(action).slice(0, 40), target: s(target).slice(0, 200), cnt: +((detail && detail.n) || 0) || 0, detail: detail || {} })) }); return r.ok; } catch (e) { return false; }
}
async function hold(t, kind, target, count, payload){
  let id = '';
  try { const r = await _D.sb('gc_exec_holds', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(Object.assign(by(t), { kind: s(kind).slice(0, 40), target: s(target).slice(0, 200), cnt: +count || 0, payload: payload || {}, status: 'held' })) });
    if (r.ok) { const j = await r.json(); id = s(Array.isArray(j) && j[0] && j[0].id); } } catch (e) {}
  await audit(t, 'held:' + kind, target, { n: count });
  await alertOwners(label(t) + ' wants to ' + s(kind).replace(/_/g, ' ') + (count ? ' (' + count + ')' : '') + ' — ' + s(target).slice(0, 60) + '. Held for an Owner: ⚙ Admin → 🧾 Executive activity. Text LOCK ' + (t.code || 'EXEC') + ' to lock them.');
  return id;
}
async function approvedRecently(email, kind){
  try { const since = new Date(_D.now() - 3600e3).toISOString();
    const r = await _D.sb('gc_exec_holds?select=id&status=eq.approved&actor_email=eq.' + encodeURIComponent(low(email)) + '&kind=eq.' + encodeURIComponent(kind) + '&decided_at=gte.' + encodeURIComponent(since) + '&limit=1');
    return r.ok && arr(await r.json()).length > 0; } catch (e) { return false; }
}
async function recentCount(email, action){
  try { const since = new Date(_D.now() - WINDOW_MIN * 60e3).toISOString();
    const r = await _D.sb('gc_exec_audit?select=cnt&actor_email=eq.' + encodeURIComponent(low(email)) + '&action=eq.' + encodeURIComponent(action) + '&at=gte.' + encodeURIComponent(since));
    if (!r.ok) return 0; return arr(await r.json()).reduce((a, x) => a + (+x.cnt || 1), 0); } catch (e) { return 0; }
}
function label(t){ return 'Executive' + (t && t.title ? ' (' + t.title + (t.code ? ', ' + t.code : '') + ')' : (t && t.code ? ' (' + t.code + ')' : '')); }

/* mass customer e-mail / texts: an Executive's n-th customer send of a kind within WINDOW_MIN minutes over MASS_MAX → held */
async function massGate(who, kind, n){
  if (!who || who.ok === false) return null;
  const t = await who2t(who); if (!t.exec) return null;
  n = +n || 1; kind = 'mass_' + s(kind || 'send');
  if (await approvedRecently(t.email, kind)) { await audit(t, kind, 'approved send', { n }); return null; }
  const before = await recentCount(t.email, kind);
  if (n > MASS_MAX || before + n > MASS_MAX) { const id = await hold(t, kind, 'customer ' + (kind === 'mass_text' ? 'texts' : 'e-mails'), before + n, { n }); return { status: 202, held: true, id, error: 'Held for an Owner’s OK: more than ' + MASS_MAX + ' customer messages in ' + WINDOW_MIN + ' minutes. The Owners got a text; once one approves, send again within the hour.' }; }
  await audit(t, kind, 'customer message', { n });
  return null;
}
/* exports: Owners always; an Executive only with the export switch — and every Executive export alerts the Owners */
async function exportGate(who, what){
  if (!who || who.ok === false) return null;
  const t = await who2t(who); if (!t.exec) return null;
  if (!can(t, 'export')) return { status: 403, error: 'Owner-only: ' + GRANT_LABEL.export + '. An Owner can turn it on for you in ⚙ Admin → 👑 Owners & Executives.' };
  await audit(t, 'export', what, {});
  await alertOwners(label(t) + ' exported ' + s(what).slice(0, 60) + '. Text LOCK ' + (t.code || 'EXEC') + ' to lock them.');
  return null;
}

/* ── the Owners ──────────────────────────────────────────────────────────────────────────────────────────────── */
async function staffRows(){ try { const r = await _D.sb('gc_staff?select=*'); return r.ok ? arr(await r.json()) : []; } catch (e) { return []; } }
async function owners(){ return (await staffRows()).map(tierOf).filter(t => t.owner && t.active); }
async function alertOwners(text){
  const to = (await owners()).map(t => t.email); if (!to.length) return { skipped: 'no owners' };
  return _D.text(to, 'GrayCo OWNER ALERT — ' + s(text));
}
/* the list for ⚙ Admin → 👑 Owners & Executives (any admin; never a secret) */
async function list(){
  const rows = await staffRows(), pp = await _D.people(), users = arr(pp.users);
  const nameOf = e => { const u = users.find(x => low(x.email) === e); return s(u && u.name) || e; };
  const ready = rows.some(r => 'admin_tier' in r);
  const ts = rows.map(r => Object.assign(tierOf(r), { name: s(r.name) || nameOf(low(r.email)) })).filter(t => t.admin || t.locked);
  const lockedExecs = rows.filter(r => low(r.admin_tier) === 'executive' && r.exec_locked_at).map(r => Object.assign(tierOf(Object.assign({}, r, { active: true })), { name: s(r.name) || nameOf(low(r.email)), locked: true, lockedAt: s(r.exec_locked_at), how: s(r.exec_lock_how).replace(/\s*\(pending\)$/, '') }));
  const execs = ts.filter(t => t.exec).concat(lockedExecs.filter(x => !ts.some(t => t.exec && t.email === x.email)));
  return { ready, owners: ts.filter(t => t.owner).map(t => ({ email: t.email, name: t.name })), executives: execs.map(t => ({ email: t.email, name: t.name, title: t.title, grants: t.grants, code: t.code, locked: !!t.locked, lockedAt: t.lockedAt || '', lockHow: t.how || '' })), grants: GRANTS.map(k => ({ id: k, label: GRANT_LABEL[k] })) };
}

/* ── Owner / Executive changes (exec-admin.js) ───────────────────────────────────────────────────────────────── */
function newCode(taken){ const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; for (let i = 0; i < 50; i++) { const b = crypto.randomBytes(4); let c = 'X'; for (let j = 0; j < 4; j++) c += abc[b[j] % abc.length]; if (taken.indexOf(c) < 0) return c; } return 'X' + Date.now().toString(36).slice(-4).toUpperCase(); }
async function patchStaff(email, body){
  const r = await _D.sb('gc_staff?email=eq.' + encodeURIComponent(low(email)), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  const txt = await r.text(); forget(email);
  if (!r.ok) return { ok: false, status: /admin_tier|exec_|schema cache|column/i.test(txt) ? 409 : 502, error: /admin_tier|exec_|schema cache|column/i.test(txt) ? 'Run docs/executive-role.sql in Supabase first (it adds the Owner / Executive tiers). Nothing was changed.' : 'Could not save (' + r.status + ').' };
  let rows = []; try { rows = JSON.parse(txt); } catch (e) {}
  if (!Array.isArray(rows) || !rows.length) return { ok: false, status: 404, error: 'That person is not on the Team access list yet — add them in 💎 Team access first.' };
  return { ok: true, row: rows[0] };
}
/* body: { email, tier: 'executive' | 'owner' | 'staff', title?, grants? } */
async function setTier(byWho, body){
  body = obj(body); const me = await who2t(byWho), email = low(body.email), tier = low(body.tier);
  if (!me.admin) return { ok: false, status: 403, error: 'Only an Owner can change who is an Owner or an Executive.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, status: 400, error: 'A valid e-mail is needed.' };
  if (['executive', 'owner', 'staff'].indexOf(tier) < 0) return { ok: false, status: 400, error: 'Tier must be executive, owner or staff.' };
  const row = await rowOf(email); if (!row) return { ok: false, status: 404, error: 'That person is not on the Team access list yet — add them in 💎 Team access first.' };
  if (!('admin_tier' in row)) return { ok: false, status: 409, error: 'Run docs/executive-role.sql in Supabase first (it adds the Owner / Executive tiers). Nothing was changed.' };
  const cur = tierOf(row);
  if (email === me.email && !me.owner) return { ok: false, status: 403, error: 'An Executive cannot change their own tier or switches.' };
  if (me.exec) {
    if (tier === 'owner') return { ok: false, status: 403, error: 'Only an Owner can make someone an Owner.' };
    if (cur.owner) return { ok: false, status: 403, error: 'Only an Owner can change an Owner.' };
    if (!can(me, 'team')) return { ok: false, status: 403, error: 'Owner-only: ' + GRANT_LABEL.team + '.' };
    if (body.grants && Object.keys(obj(body.grants)).length && !(cur.exec && JSON.stringify(grantsOf(body.grants)) === JSON.stringify(cur.grants))) return { ok: false, status: 403, error: 'Only an Owner turns the owner-only switches on or off.' };
  }
  if (cur.owner && tier !== 'owner') {
    const all = await owners(); if (all.filter(t => t.email !== email).length < 1) return { ok: false, status: 400, error: 'That is the last Owner. Make someone else an Owner first.' };
  }
  let patch;
  if (tier === 'owner') patch = { role: 'admin', admin_tier: 'owner', exec_grants: {}, exec_title: null, exec_code: null, exec_locked_at: null };
  else if (tier === 'staff') patch = { role: 'staff', admin_tier: null, exec_grants: {}, exec_title: null, exec_code: null };
  else {
    const taken = (await staffRows()).map(r => s(r.exec_code)).filter(Boolean);
    patch = { role: 'admin', admin_tier: 'executive', exec_title: s(body.title || cur.title || 'Executive').slice(0, 60), exec_code: cur.code || newCode(taken), exec_grants: me.owner && body.grants ? grantsOf(body.grants) : (cur.exec ? cur.grants : grantsOf({})) };
  }
  const r = await patchStaff(email, patch); if (!r.ok) return r;
  const nt = tierOf(r.row);
  if (me.exec) await audit(me, 'tier', email, { to: tier });
  await alertOwners((me.exec ? label(me) : 'An Owner') + ' set ' + (s(row.name) || email) + ' to ' + (tier === 'executive' ? 'Executive' + (nt.title ? ' (' + nt.title + ')' : '') : tier === 'owner' ? 'Owner' : 'staff (no admin)') + '.').catch(() => {});
  return { ok: true, tier: nt };
}
async function banAuth(email, on){
  try {
    let page = 1, id = '';
    while (page < 20 && !id) { const r = await _D.auth('admin/users?page=' + page + '&per_page=200'); if (!r.ok) break; const j = await r.json(); const us = arr(j && j.users); const u = us.find(x => low(x.email) === low(email)); if (u) id = s(u.id); if (us.length < 200) break; page++; }
    if (!id) return false;
    const r = await _D.auth('admin/users/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify({ ban_duration: on ? '876000h' : 'none' }) });
    return r.ok;
  } catch (e) { return false; }
}
/* ── what a lock turns off besides Team access (patch EXEC, owner 12/7: "lock also disables their portal/API tokens … and revokes
   their sessions everywhere"). Nothing here is turned back on by Unlock: an Owner re-issues codes / reconnects by hand. ── */
const PARTNER_KV = 'gc_partner_keys', GTOK = 'gcal_token_';
function hmacSvc(v){ return crypto.createHmac('sha256', svc() || 'gc').update(String(v)).digest('hex'); }
/* every Supabase session and refresh token of that person, revoked (docs/executive-role.sql: gc_exec_end_sessions, service only) */
async function endSessions(email){
  try { const r = await _D.sb('rpc/gc_exec_end_sessions', { method: 'POST', body: JSON.stringify({ p_email: low(email) }) }); if (!r.ok) return -1; const n = Number(await r.json()); return isFinite(n) ? n : 0; } catch (e) { return -1; }
}
/* API codes (partner-api) this person made → revoked (compare-and-set on updated_at; the store is the service-only table) */
async function revokePartnerCodes(email, why){
  email = low(email); let n = 0;
  for (const T of ['gc_lead_inbox_kv', 'gc_kv']) {
    for (let i = 0; i < 4; i++) {
      let row = null;
      try { const r = await _D.sb(T + '?select=value,updated_at&key=eq.' + PARTNER_KV); if (!r.ok) break; const rows = await r.json(); row = Array.isArray(rows) && rows[0]; } catch (e) { break; }
      if (!row) break;
      const list = arr(row.value); let hit = 0;
      list.forEach(k => { if (!k.revoked && low(k.createdByEmail) === email) { k.revoked = true; k.revokedAt = nowIso(); k.revokedBy = why; hit++; } });
      if (!hit) break;
      const at = s(row.updated_at);
      const w = await _D.sb(T + '?key=eq.' + PARTNER_KV + (at ? '&updated_at=eq.' + encodeURIComponent(at) : ''), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value: list, updated_at: nowIso() }) });
      let ok = false; try { const rr = await w.json(); ok = w.ok && Array.isArray(rr) && rr.length === 1; } catch (e) {}
      if (ok) { n += hit; break; }
    }
  }
  return n;
}
/* the portal (portal.grayco-cs.com) sessions they opened with their own e-mail / phone → revoked */
async function revokePortal(email, phones){
  const ids = ['e:' + low(email)].concat(phones.map(p => 'p:' + p)).map(hmacSvc);
  try { const r = await _D.sb('gc_portal_session?revoked=eq.false&ident=in.(' + ids.join(',') + ')', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ revoked: true }) }); if (!r.ok) return 0; const rows = await r.json().catch(() => []); return Array.isArray(rows) ? rows.length : 0; } catch (e) { return 0; }
}
/* their own "Connect Google" token (gcal-oauth) → cleared (they reconnect only if an Owner lets them back) */
async function revokeGoogle(email, name){
  let n = 0;
  for (const who of [low(email), s(name)].filter(Boolean)) {
    try { const G = require('./gtok.js'); const t = await G.get(who); if (t && (t.refresh_token || t.access_token || t.refresh || t.access)) { if (await G.set(who, { revoked: true, revokedAt: nowIso(), why: 'locked' })) n++; } } catch (e) {}
  }
  return n;
}
async function cutTokens(email, why){
  const pp = await _D.people(), u = arr(pp.users).find(x => low(x.email) === low(email)) || {};
  const phones = [u.phone, u.cell, u.mobile, u.cellPhone].map(phone10).filter(p => p.length === 10);
  const [sessions, codes, portal, google] = await Promise.all([endSessions(email), revokePartnerCodes(email, 'Locked'), revokePortal(email, phones), revokeGoogle(email, u.name)]);
  return { sessions, codes, portal, google };
}
/* the people list says they were let go (Employees status / Offboarding) — data, never a name */
const GONE = /^(terminated|offboarded|fired|let go|departed|former)$/i;
function letGo(u){ return !!u && (GONE.test(s(u.status)) || u.terminated === true || u.departed === true || u.fired === true || u.letGo === true || u.offboarded === true); }
/* 🔒 lock an Executive: Team access off at once (gc_staff active false — every staff check and the database refuse them),
   every session revoked, sign-in banned (no new session), their API codes / portal sessions / Google connection off;
   recorded and texted to the Owners. how: 'admin' | 'sms' | 'terminated' */
/* patch TERMINATE: the full lock for ANY person (an Executive's 🔒 Lock and an Owner's "TERMINATE <name>" text both use it):
   Team access off (gc_staff active false — the row is kept, never deleted), sign-in banned, every session ended, their API
   codes / portal sessions / Google connection off. Works before docs/executive-role.sql: a missing column or function is skipped
   and named in notDone. strict: a failed Team access change stops here (the Executive path). */
async function lockOut(email, how, opt){
  email = low(email); opt = opt || {}; how = s(how) || 'admin';
  const notDone = [], row = await rowOf(email);
  let staffOff = false;
  if (row) {
    const at = row.exec_locked_at || nowIso();
    let r = await patchStaff(email, { active: false, exec_locked_at: at, exec_lock_how: how });
    if (!r.ok && r.status === 409) r = await patchStaff(email, { active: false, exec_locked_at: at });
    if (!r.ok && r.status === 409 && !opt.strict) r = await patchStaff(email, { active: false });
    if (!r.ok) { if (opt.strict) return r; notDone.push('Team access could not be turned off (' + s(r.error).slice(0, 80) + ')'); }
    else staffOff = true;
  } else notDone.push('no Team access sign-in on file');
  const banned = await banAuth(email, true); if (!banned) notDone.push('the sign-in could not be banned (no sign-in found, or the sign-in service did not answer)');
  const cut = await cutTokens(email, how); if (cut.sessions < 0) notDone.push('open sessions could not be ended (run docs/executive-role.sql)');
  return { ok: true, email, row, staffOff, banned, cut, notDone };
}
/* back on: Team access and sign-in (API codes, portal sessions and the Google connection stay off: an Owner re-issues them) */
async function unlockOut(email){
  email = low(email); const notDone = [];
  let r = await patchStaff(email, { active: true, exec_locked_at: null, exec_lock_how: null });
  if (!r.ok && r.status === 409) r = await patchStaff(email, { active: true, exec_locked_at: null });
  if (!r.ok && r.status === 409) r = await patchStaff(email, { active: true });
  if (!r.ok) notDone.push('Team access could not be turned back on (' + s(r.error).slice(0, 80) + ')');
  const unbanned = await banAuth(email, false); if (!unbanned) notDone.push('the sign-in ban could not be lifted');
  return { ok: r.ok, staffOn: r.ok, unbanned, notDone, error: r.ok ? '' : r.error, status: r.status };
}
/* 🔒 lock an Executive: Team access off at once (gc_staff active false — every staff check and the database refuse them),
   every session revoked, sign-in banned (no new session), their API codes / portal sessions / Google connection off;
   recorded and texted to the Owners. how: 'admin' | 'sms' | 'terminated' */
async function lock(email, byWho, how){
  email = low(email);
  const me = byWho && byWho.email ? await who2t(byWho) : { owner: !!(byWho && (byWho.ownerSms || byWho.system)), email: low(byWho && byWho.email) };
  if (!me.owner) return { ok: false, status: 403, error: 'Only an Owner can lock an Executive.' };
  const row = await rowOf(email); const t = tierOf(Object.assign({}, row || {}, { active: true }));
  if (!row || !t.exec) return { ok: false, status: 400, error: 'Only an Executive can be locked this way (Owners are never locked by the CRM).' };
  how = s(how) || 'admin';
  const L = await lockOut(email, how, { strict: true });
  if (!L.ok) return L;
  const banned = L.banned, cut = L.cut;
  try { await _D.sb('gc_exec_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ actor_email: low(me.email) || (how === 'sms' ? 'owner-sms' : 'system'), action: 'lock', target: email, cnt: 0, detail: Object.assign({ how, banned }, cut) }) }); } catch (e) {}
  const what = 'Team access off, signed out everywhere' + (cut.codes ? ', ' + cut.codes + ' API code' + (cut.codes === 1 ? '' : 's') + ' turned off' : '') + (cut.portal ? ', portal sessions ended' : '') + (cut.google ? ', Google connection removed' : '');
  await alertOwners(label(t) + ' was LOCKED' + (how === 'sms' ? ' by text' : how === 'terminated' ? ' (terminated)' : '') + ': ' + what + '. Unlock in ⚙ Admin → 👑 Owners & Executives (codes and connections stay off until an Owner re-issues them).').catch(() => {});
  return { ok: true, email, locked: true, how, signInBlocked: banned, sessionsEnded: cut.sessions >= 0, codesOff: cut.codes, portalOff: cut.portal, googleOff: cut.google };
}
async function unlock(email, byWho){
  const me = await who2t(byWho); if (!me.owner) return { ok: false, status: 403, error: 'Only an Owner can unlock an Executive.' };
  const pp = await _D.people(), u = arr(pp.users).find(x => low(x.email) === low(email));
  if (letGo(u)) return { ok: false, status: 409, error: 'They are marked terminated in Employees. Change their status there first, then unlock.' };
  let r = await patchStaff(email, { active: true, exec_locked_at: null, exec_lock_how: null });
  if (!r.ok && r.status === 409) r = await patchStaff(email, { active: true, exec_locked_at: null });
  if (!r.ok) return r;
  const unbanned = await banAuth(email, false);
  /* API codes, portal sessions and the Google connection stay off: an Owner re-issues them */
  return { ok: true, email: low(email), locked: false, signInBack: unbanned, tokensBack: false };
}
/* an Executive marked terminated / offboarded in Employees (by anyone) → locked, no extra tap. The database already turned
   Team access off and ended the sessions the moment the people list was saved (docs/executive-role.sql); this finishes the
   lock (ban, codes, portal, Google, the Owners' text). Run by exec-watch-scheduled, exec-admin list and exec-admin terminated. */
async function lockTerminated(){
  const rows = await staffRows(); if (!rows.some(r => 'admin_tier' in r)) return { skipped: 'no table' };
  const users = arr((await _D.people()).users), out = [];
  for (const r of rows) {
    if (low(r.admin_tier) !== 'executive' || !ADMIN_ROLE.test(low(r.role))) continue;
    const u = users.find(x => low(x.email) === low(r.email));
    const pending = /pending/.test(low(r.exec_lock_how));
    if (!pending && !(letGo(u) && !r.exec_locked_at)) continue;
    const x = await lock(r.email, { system: true }, 'terminated'); out.push({ email: low(r.email), ok: !!x.ok });
  }
  return { locked: out };
}
/* "LOCK <code or title>" texted from an Owner's cell → lock that Executive. null = not a lock text (the normal path goes on). */
async function smsLock(ph, body, send){
  const m = /^\s*lock\s+(.{2,60}?)\s*[.!]*\s*$/i.exec(s(body)); if (!m) return null;
  ph = phone10(ph); if (ph.length !== 10) return null;
  const pp = await _D.people(), users = arr(pp.users), rows = await staffRows();
  const ownerEmails = rows.map(tierOf).filter(t => t.owner && t.active).map(t => t.email);
  const fromOwner = users.some(u => ownerEmails.indexOf(low(u.email)) >= 0 && [u.phone, u.cell, u.mobile, u.cellPhone].map(phone10).indexOf(ph) >= 0);
  if (!fromOwner) return null;
  const want = low(m[1]).replace(/^#/, '');
  const execs = rows.filter(r => low(r.admin_tier) === 'executive' && ADMIN_ROLE.test(low(r.role)));
  let hit = execs.filter(r => low(r.exec_code) === want);
  if (!hit.length) hit = execs.filter(r => low(r.exec_title) === want);
  const reply = async t => { try { if (typeof send === 'function') await send(ph, t); } catch (e) {} };
  if (hit.length !== 1) { await reply(hit.length ? 'GrayCo: more than one Executive has that title — text LOCK <code> (the code is in the alert texts and in ⚙ Admin).' : 'GrayCo: no Executive with that code or title. Nothing was locked.'); return { handled: true, locked: false, matches: hit.length }; }
  const r = await lock(hit[0].email, { ownerSms: true, email: '' }, 'sms');
  await reply(r.ok ? 'GrayCo: locked ' + label(tierOf(Object.assign({}, hit[0], { active: true }))) + '. Team access off, signed out everywhere.' : 'GrayCo: could not lock — ' + s(r.error));
  return { handled: true, locked: !!r.ok };
}
/* texts.js: who receives the owner alerts (Owner 1 / Owner 2, 📞 Call order, 📱 Text alerts) — never changed by an Executive */
async function textsGate(who, qs, method){
  qs = qs || {}; if (method !== 'POST' || !who || !who.email) return null;
  if (qs.send || qs.share) return massGate(who, 'text', 1);   /* a customer text: an Executive's mass texting waits for an Owner */
  if (!(qs.owners || qs.alerts || qs.callchain || qs.notifyroute)) return null;   /* + patch NOTIFYROUTE: 🔔 Who gets alerts */
  const t = await who2t(who); if (!t.exec) return null;
  await audit(t, 'refused', qs.owners ? 'owner roles' : qs.alerts ? 'text alerts' : qs.notifyroute ? 'who gets alerts' : 'call order', {});
  return { status: 403, error: 'Only an Owner changes who receives the owner alerts (Owner 1 / Owner 2, 📞 Call order, 📱 Text alerts, 🔔 Who gets alerts).' };
}
/* staff-admin.js (💎 Team access): what an Executive may do there. rows = the gc_staff list. */
async function staffGate(who, action, body, rows){
  const t = await who2t(who); if (!t.exec) return null;
  body = obj(body); rows = arr(rows);
  if (action === 'list' || action === 'signins' || action === 'me' || action === 'password-changed') return null;
  if (!can(t, 'team')) return { status: 403, error: 'Owner-only: ' + GRANT_LABEL.team + '. An Owner can turn it on for you in ⚙ Admin → 👑 Owners & Executives.' };
  const targetOf = e => tierOf(rows.find(r => low(r.email) === low(e)) || {});
  if (action === 'add' && low(body.role) === 'admin') return { status: 403, error: 'An Executive cannot add an admin. Add them as staff; an Owner makes Owners, and Executives are made in 👑 Owners & Executives.' };
  if (action === 'start-password' && body.all === true) return { status: 403, error: 'Only an Owner can set a starting password for everyone.' };
  const targets = action === 'start-password' ? (Array.isArray(body.emails) ? body.emails : []) : [body.email];
  for (const e of targets) { const tt = targetOf(e); if (tt.owner) return { status: 403, error: 'An Executive can never change an Owner’s access, password or profile.' }; if (tt.exec && action !== 'profile') return { status: 403, error: 'Only an Owner changes another Executive’s access or password.' }; }
  await audit(t, 'team:' + action, targets.join(',').slice(0, 200), {});
  return null;
}
module.exports = { lockOut, unlockOut, rowOf, staffRows, GRANTS, GRANT_LABEL, LIMIT, WINDOW_MIN, MASS_MAX, tierOf, tierFor, forget, can, gate, ownerOnly, isOwner, audit, hold, approvedRecently, massGate, exportGate, owners, alertOwners, list, setTier, lock, unlock, lockTerminated, letGo, cutTokens, smsLock, textsGate, staffGate, label, _D };
