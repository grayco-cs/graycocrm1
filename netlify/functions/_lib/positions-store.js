/* ============================================================================
   GrayCo — POSITIONS store (patch POSTEAM, Phases 3–5 of docs/POSITIONS-PLAN.md).   netlify/functions/_lib/positions-store.js

   Where positions live (docs/positions.sql — Supabase tables, written ONLY by the server with the service key; staff may read):
     gc_positions        one row per position an Owner changed or created: { id, builtin, data: { title, caps_add, caps_remove,
                         scope, alerts } (built-in) | { title, base, caps, scope, alerts } (custom), archived, version, updated_by }
                         A built-in nobody changed has no row (it is positions-core's preset). "Reset to default" deletes the row.
     gc_position_cfg     { id: 'routing', value: { bid | insurance | roofing: 'seat' | 'spread' } }
     gc_position_audit   append-only: who, when, what, before / after (nobody can edit or delete it)
     gc_staff            + position_id, cap_add, cap_remove, start_date, pay_kind
   Before docs/positions.sql is run: everything reads as the built-ins, Add a person still works (it writes today's fields:
   gc_staff role / profile / payroll + the people list), and saving a position answers "Run docs/positions.sql first".

   Giving someone a position writes today's access fields from positions-team.js LEGACY (role, profile, payroll flag; an
   Owner / Executive through exec.js setTier) — so every existing check, menu and MYSCOPE treats them as that position.
   Saving a position re-writes those fields for everyone who holds it (the payroll flag follows payroll.prepare).

   API (async): load({ fresh }) · positionOf(row, users, st) (sync) · holders(ids, st, pp) · save(actor, id, patch) ·
        reset(actor, id) · create(actor, body) · archive(actor, id, on) · assign(actor, email, id, extras) ·
        addPerson(actor, body) · setRouting(actor, slot, mode) · history(n) · actorOf(who) · byEmail(pp) · _D (tests)
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const T = require('./positions-team.js'), CORE = require('./positions-core.js');
function E(){ return require('./exec.js'); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function strs(v){ return (Array.isArray(v) ? v : []).map(s).filter(Boolean); }
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(e)); }
const TBL = 'gc_positions', CFG = 'gc_position_cfg', AUD = 'gc_position_audit';
const NEED_SQL = 'Run docs/positions.sql in Supabase first (it adds the positions tables). Nothing was changed.';

/* the seams a test replaces (Supabase goes through exec.js's _D.sb / _D.auth, the people through _D.people) */
const _D = {
  now: () => E()._D.now(),
  sb: (path, opts) => E()._D.sb(path, opts),
  auth: (path, opts) => E()._D.auth(path, opts),
  people: () => E()._D.people(),
  setTier: (actor, body) => E().setTier(actor, body),
  tempPassword: () => { const abc = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', b = crypto.randomBytes(16); let o = ''; for (let i = 0; i < 16; i++) o += abc[b[i] % abc.length]; return o; }
};
function nowIso(){ return new Date(_D.now()).toISOString(); }

/* ── read ── */
let MEMO = { at: 0, v: null };
async function load(o){
  o = o || {};
  if (!o.fresh && MEMO.v && _D.now() - MEMO.at < 60000) return MEMO.v;
  let ready = true, rows = [];
  try { const r = await _D.sb(TBL + '?select=*'); if (!r.ok) ready = false; else rows = arr(await r.json()); } catch (e) { ready = false; }
  const cfg = { edits: {}, custom: {} }, versions = {};
  rows.forEach(r => { const id = s(r.id); if (!id) return; versions[id] = +r.version || 1;
    if (CORE.preset(id)) cfg.edits[id] = obj(r.data); else cfg.custom[id] = Object.assign({}, obj(r.data), { archived: r.archived === true }); });
  let routing = {};
  if (ready) { try { const r = await _D.sb(CFG + '?select=*&id=eq.routing'); if (r.ok) routing = obj((arr(await r.json())[0] || {}).value); } catch (e) {} }
  const v = { ready, cfg, versions, routing: cleanRouting(routing) };
  MEMO = { at: _D.now(), v }; return v;
}
function forget(){ MEMO = { at: 0, v: null }; }
function cleanRouting(r){ const out = {}; Object.keys(T.ROUTING).forEach(k => { const m = s(obj(r)[k]); out[k] = T.ROUTING[k].modes[m] ? m : T.MODE_DEFAULT[k]; }); return out; }

/* the position a gc_staff row holds: its position_id, else what today's fields derive (positions-core) */
function positionOf(row, users, st){
  row = row || {}; st = st || { cfg: {} };
  const pid = s(row.position_id);
  if (pid) { const p = T.effective(st.cfg, pid); if (p) return Object.assign(p, { explicit: true }); }
  let t = null; try { t = E().tierOf(row); } catch (e) {}
  if (t && t.exec) return Object.assign(T.effective(st.cfg, 'executive'), { explicit: false });
  let d = null; try { d = require('./access.js').fromRow(row, users || [], row.email, {}); } catch (e) { d = null; }
  const id = d && d.ok && CORE.preset(d.preset) ? d.preset : '';
  return id ? Object.assign(T.effective(st.cfg, id), { explicit: false }) : null;
}
function isLive(row){ return !!row && (row.active !== false || row.mkt_active === true) && !row.exec_locked_at; }
/* everyone who holds one of these positions (active): [{ email, name, position }] */
function holders(ids, st, pp){
  ids = [].concat(ids || []).map(s); pp = pp || {};
  const users = arr(pp.users), out = [];
  arr(pp.staff).forEach(r => {
    if (!isLive(r) || !okEmail(r.email)) return;
    const u = users.find(x => low(x.email) === low(r.email));
    try { if (u && !require('./people.js').isActive(u)) return; } catch (e) {}
    const p = positionOf(r, users, st); if (!p || ids.indexOf(p.id) < 0) return;
    out.push({ email: low(r.email), name: s((u && u.name) || r.name), position: p.id });
  });
  return out;
}
/* email → the effective position (for notifyprefs: alert table + approval queues) */
function byEmail(pp, st){
  const out = {}, users = arr(pp && pp.users);
  arr(pp && pp.staff).forEach(r => { const e = low(r.email); if (!e) return; const p = positionOf(r, users, st); if (p) out[e] = p; });
  return out;
}

/* ── who is acting (the signed-in person) ── */
async function actorOf(who){
  const email = low(who && who.email); if (!email) return null;
  const row = await E().rowOf(email) || {}, t = E().tierOf(row);
  const st = await load();
  const p = positionOf(row, [], st);
  let caps = T.capsOf(p || { caps: [] }, { add: strs(row.cap_add), remove: strs(row.cap_remove) });
  /* Decisions 12/7: an Executive manages positions only when an Owner gave them positions.manage (a per-person extra) */
  if (!t.owner && strs(row.cap_add).indexOf('positions.manage') < 0) caps = caps.filter(c => c !== 'positions.manage');
  return { email, name: s(row.name), owner: !!t.owner, exec: !!t.exec && !t.locked, grants: t.grants || {}, admin: !!t.admin, caps, positionId: p ? p.id : '' };
}

/* ── write helpers ── */
async function audit(actor, action, positionId, staffEmail, before, after){
  const row = { actor: low(actor && actor.email) || 'server', action: s(action).slice(0, 40), position_id: s(positionId).slice(0, 80) || null, staff_email: low(staffEmail) || null,
    before: before == null ? null : before, after: after == null ? null : after, at: nowIso() };
  try { const r = await _D.sb(AUD, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }); if (r.ok) return true; } catch (e) {}
  try { await _D.sb('gc_exec_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ actor_email: row.actor, action: 'positions:' + row.action, target: s(positionId || staffEmail).slice(0, 200), cnt: 0, detail: { before, after } }) }); } catch (e) {}
  return false;
}
async function staffRows(){ try { const r = await _D.sb('gc_staff?select=*'); return r.ok ? arr(await r.json()) : []; } catch (e) { return []; } }
async function patchStaff(email, body){
  const r = await _D.sb('gc_staff?email=eq.' + encodeURIComponent(low(email)), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  const txt = await r.text().catch(() => '');
  if (!r.ok) return { ok: false, status: r.status, error: /payroll/i.test(txt) ? 'The payroll flag is allowed for an office profile only (docs/team-roles.sql) — not saved for this person.' : /position_id|cap_add|cap_remove|start_date|pay_kind|schema cache|column/i.test(txt) ? NEED_SQL : 'Could not save (' + r.status + ').' };
  try { E().forget(email); } catch (e) {}
  return { ok: true };
}
/* today's fields for a holder of `pos` (staff tiers; an Owner / Executive goes through exec.js) */
function legacyPatch(pos, row){
  const L = T.legacyFor(pos), p = {};
  if (L.restricted) Object.assign(p, { profile: 'marketing', active: false, mkt_active: true, role: 'staff' });
  else {
    p.profile = L.profile || null;
    if (row && low(row.profile) === 'marketing') Object.assign(p, { active: true, mkt_active: false });
  }
  if (!L.restricted && row && 'payroll' in row) p.payroll = L.payroll === true;
  if (row && 'payroll' in row && L.restricted) p.payroll = false;
  return p;
}
async function resync(actor, id, st){
  const rows = await staffRows(), pp = { staff: rows, users: [] }, out = { n: 0, notes: [] };
  const pos = T.effective(st.cfg, id); if (!pos) return out;
  for (const r of rows) {
    if (s(r.position_id) !== id || !isLive(r)) continue;
    const t = E().tierOf(r); if (t.admin) continue;      /* Owners / Executives: exec.js keeps their fields */
    const want = legacyPatch(pos, r), diff = {};
    Object.keys(want).forEach(k => { if ((r[k] == null ? null : r[k]) !== want[k]) diff[k] = want[k]; });
    if (!Object.keys(diff).length) continue;
    const x = await patchStaff(r.email, diff);
    if (x.ok) out.n++; else out.notes.push(low(r.email).split('@')[0] + ': ' + x.error);
  }
  void pp; return out;
}
function dataOf(pos, patch, builtin){
  patch = obj(patch);
  const alerts = T.cleanAlerts(patch.alerts || (pos && pos.alerts), pos ? pos.alerts : T.alertDefaults(s(patch.base) || 'staff'));
  const scope = Object.assign({}, pos ? pos.scope : {}, obj(patch.scope));
  const caps = Array.isArray(patch.caps) ? strs(patch.caps).filter(c => CORE.CAPS.indexOf(c) > -1) : (pos ? pos.caps : []);
  if (builtin) {
    const P = CORE.preset(pos.id);
    return { title: s(patch.title || pos.title).slice(0, 60), caps_add: caps.filter(c => P.caps.indexOf(c) < 0), caps_remove: P.caps.filter(c => caps.indexOf(c) < 0), scope, alerts };
  }
  return { title: s(patch.title || (pos && pos.title)).slice(0, 60), base: s((pos && pos.base) || patch.base), caps, scope, alerts };
}
async function upsert(id, builtin, data, archived, version, by){
  const body = { id, builtin: !!builtin, data, archived: !!archived, version: (version || 0) + 1, updated_by: low(by), updated_at: nowIso() };
  const r = await _D.sb(TBL + '?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(body) });
  if (!r.ok) return { ok: false, status: r.status === 404 ? 409 : 502, error: r.status === 404 || r.status === 400 ? NEED_SQL : 'Could not save the position (' + r.status + ').' };
  forget(); return { ok: true, version: body.version };
}

/* ── positions ── */
async function save(actor, id, patch){
  patch = obj(patch); id = s(id);
  const st = await load({ fresh: true }); if (!st.ready) return { ok: false, status: 409, error: NEED_SQL };
  const before = T.effective(st.cfg, id); if (!before) return { ok: false, status: 404, error: 'No such position.' };
  if (patch.version != null && +patch.version !== (st.versions[id] || 0)) return { ok: false, status: 409, error: 'Someone else changed this position a moment ago. Open it again.' };
  const data = dataOf(before, patch, before.builtin);
  const cfg2 = JSON.parse(JSON.stringify(st.cfg)); if (before.builtin) cfg2.edits[id] = data; else cfg2.custom[id] = Object.assign({}, data, { archived: before.archived });
  const after = T.effective(cfg2, id);
  const why = T.guardEdit(actor, before, after); if (why) return { ok: false, status: 403, error: why };
  const w = await upsert(id, before.builtin, data, before.archived, st.versions[id], actor.email); if (!w.ok) return w;
  await audit(actor, 'save', id, '', { title: before.title, caps: before.caps, scope: before.scope, alerts: before.alerts }, { title: after.title, caps: after.caps, scope: after.scope, alerts: after.alerts });
  const sync = await resync(actor, id, await load({ fresh: true }));
  return { ok: true, position: after, version: w.version, synced: sync.n, notes: sync.notes };
}
async function reset(actor, id){
  id = s(id); const st = await load({ fresh: true }); if (!st.ready) return { ok: false, status: 409, error: NEED_SQL };
  if (!CORE.preset(id)) return { ok: false, status: 400, error: 'Only a built-in position has a default to go back to.' };
  const before = T.effective(st.cfg, id), def = T.effective({}, id);
  const why = T.guardEdit(actor, before, def); if (why) return { ok: false, status: 403, error: why };
  const r = await _D.sb(TBL + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  if (!r.ok) return { ok: false, status: 502, error: 'Could not reset (' + r.status + ').' };
  forget(); await audit(actor, 'reset', id, '', { caps: before.caps, alerts: before.alerts, scope: before.scope }, { default: true });
  const sync = await resync(actor, id, await load({ fresh: true }));
  return { ok: true, position: def, synced: sync.n, notes: sync.notes };
}
function slug(t){ return low(t).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'position'; }
async function create(actor, body){
  body = obj(body);
  const st = await load({ fresh: true }); if (!st.ready) return { ok: false, status: 409, error: NEED_SQL };
  const title = s(body.title).slice(0, 60), base = s(body.base);
  if (!title) return { ok: false, status: 400, error: 'A title is needed.' };
  if (!CORE.preset(base) || base === 'owner') return { ok: false, status: 400, error: 'Pick what the new position works like.' };
  if (T.list(st.cfg).some(p => low(p.title) === low(title) && !p.archived)) return { ok: false, status: 409, error: 'There is already a position called ' + title + '.' };
  const id = 'p_' + slug(title) + '_' + crypto.randomBytes(2).toString('hex');
  const B = T.effective(st.cfg, base);
  const data = dataOf(Object.assign({}, B, { id, base, builtin: false, title }), Object.assign({}, body, { base }), false);
  const cfg2 = JSON.parse(JSON.stringify(st.cfg)); cfg2.custom[id] = data;
  const after = T.effective(cfg2, id);
  const why = T.guardEdit(actor, Object.assign({}, B, { id, locked: base === 'executive', caps: B.caps }), after) || (base === 'executive' && !actor.owner ? 'Only an Owner makes a position that works like an Executive.' : '');
  if (why) return { ok: false, status: 403, error: why };
  const w = await upsert(id, false, data, false, 0, actor.email); if (!w.ok) return w;
  await audit(actor, 'create', id, '', null, { title, base, caps: after.caps, scope: after.scope, alerts: after.alerts });
  return { ok: true, position: after };
}
async function archive(actor, id, on){
  id = s(id); const st = await load({ fresh: true }); if (!st.ready) return { ok: false, status: 409, error: NEED_SQL };
  if (CORE.preset(id)) return { ok: false, status: 400, error: 'A built-in position is never archived (reset it instead).' };
  const p = T.effective(st.cfg, id); if (!p) return { ok: false, status: 404, error: 'No such position.' };
  if (!T.mayManage(actor)) return { ok: false, status: 403, error: 'Only an Owner (or an Executive an Owner allowed to manage positions) can change positions.' };
  if (on !== false) { const pp = await _D.people(); const h = holders([id], st, pp); if (h.length) return { ok: false, status: 409, error: h.length + ' active ' + (h.length === 1 ? 'person holds' : 'people hold') + ' this position. Give them another position first.' }; }
  const w = await upsert(id, false, Object.assign({}, st.cfg.custom[id], { archived: undefined }), on !== false, st.versions[id], actor.email); if (!w.ok) return w;
  await audit(actor, on !== false ? 'archive' : 'unarchive', id, '', null, null);
  return { ok: true };
}
async function setRouting(actor, slot, mode){
  if (!actor || !actor.owner) return { ok: false, status: 403, error: 'Only an Owner changes how work is spread.' };
  if (!T.ROUTING[slot] || !T.ROUTING[slot].modes[mode]) return { ok: false, status: 400, error: 'Unknown routing.' };
  const st = await load({ fresh: true }); if (!st.ready) return { ok: false, status: 409, error: NEED_SQL };
  const value = Object.assign({}, st.routing, { [slot]: mode });
  const r = await _D.sb(CFG + '?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: 'routing', value, updated_by: actor.email, updated_at: nowIso() }) });
  if (!r.ok) return { ok: false, status: 502, error: 'Could not save (' + r.status + ').' };
  forget(); await audit(actor, 'routing', slot, '', { mode: st.routing[slot] }, { mode });
  return { ok: true, routing: value };
}
async function history(n){
  try { const r = await _D.sb(AUD + '?select=*&order=at.desc&limit=' + Math.min(200, Math.max(1, +n || 50))); return r.ok ? arr(await r.json()) : []; } catch (e) { return []; }
}

/* ── people ── */
function cleanExtras(x){ x = obj(x); return { add: strs(x.add).filter(c => CORE.CAPS.indexOf(c) > -1), remove: strs(x.remove).filter(c => CORE.CAPS.indexOf(c) > -1) }; }
async function assign(actor, email, id, extras){
  email = low(email); extras = cleanExtras(extras);
  const st = await load({ fresh: true }), rows = await staffRows(), row = rows.find(r => low(r.email) === email);
  if (!row) return { ok: false, status: 404, error: 'That person is not on the Team access list yet — use ➕ Add a person.' };
  const pos = T.effective(st.cfg, id), tt = E().tierOf(row);
  const why = T.guardAssign(actor, { email, owner: tt.owner }, pos, extras); if (why) return { ok: false, status: 403, error: why };
  const before = positionOf(row, [], st);
  if (pos.tier === 'owner' || pos.tier === 'executive') {
    const r = await _D.setTier({ email: actor.email }, { email, tier: pos.tier, title: pos.title }); if (!r.ok) return r;
  } else if (tt.admin) {
    const r = await _D.setTier({ email: actor.email }, { email, tier: 'staff' }); if (!r.ok) return r;
  }
  const patch = pos.tier === 'owner' || pos.tier === 'executive' ? {} : legacyPatch(pos, row);
  if (st.ready) Object.assign(patch, { position_id: pos.id, cap_add: extras.add, cap_remove: extras.remove });
  const x = Object.keys(patch).length ? await patchStaff(email, patch) : { ok: true };
  if (!x.ok) return x;
  await audit(actor, 'assign', pos.id, email, { position: before ? before.id : '', extras: { add: strs(row.cap_add), remove: strs(row.cap_remove) } }, { position: pos.id, extras });
  return { ok: true, email, position: pos, legacy: T.legacyFor(pos), saved: st.ready, note: st.ready ? '' : 'Saved as today’s fields. ' + NEED_SQL.replace(' Nothing was changed.', ' to keep the position itself on the record.') };
}
/* ➕ Add a person: the sign-in (the same as 💎 Team access → Add: a temporary password shown once, "choose your own" at the
   first sign-in), the staff row with the position's fields, an Owner / Executive tier through exec.js. The people-list record
   (name, role, title, cell, start date, pay type) is written by the CRM page (the same way a hired candidate is added). */
/* a switched-off row that comes back: nothing of the old position stays (payroll, office, marketing, executive, extra powers). Also used by the short
   form "Sign-in only" (staff-admin add). Somebody who works here (isLive) is left as is. */
function comeBack(had, row){
  if (!had || isLive(had)) return row;
  const old = k => Object.prototype.hasOwnProperty.call(had, k);
  if (old('payroll')) row.payroll = row.payroll === true; if (old('profile')) row.profile = row.profile || null; if (old('mkt_active')) row.mkt_active = row.mkt_active === true;
  ['admin_tier', 'exec_locked_at', 'position_id', 'start_date', 'pay_kind'].forEach(k => { if (old(k) && had[k] != null) row[k] = null; }); if (old('exec_grants')) row.exec_grants = {};
  ['cap_add', 'cap_remove'].forEach(k => { if (old(k) && strs(had[k]).length) row[k] = []; });
  return row;
}
async function addPerson(actor, body){
  body = obj(body);
  const email = low(body.email), name = s(body.name).slice(0, 80), title = s(body.title).slice(0, 60), extras = cleanExtras(body.extras);
  if (!name) return { ok: false, status: 400, error: 'A name is needed.' };
  if (!okEmail(email)) return { ok: false, status: 400, error: 'A valid e-mail is needed.' };
  if (actor && actor.exec && !(actor.grants && actor.grants.team)) return { ok: false, status: 403, error: 'Owner-only: Team access (sign-ins). An Owner can turn it on for you in ⚙ Admin → 👑 Owners & Executives.' };
  const st = await load({ fresh: true }), pos = T.effective(st.cfg, s(body.position));
  const why = T.guardAssign(actor, { email }, pos, extras); if (why) return { ok: false, status: 403, error: why };
  const rows = await staffRows(), had = rows.find(r => low(r.email) === email);
  if (had && isLive(had)) return { ok: false, status: 409, error: 'That e-mail is already on the team. Use “Change position” on their row.' };
  const L = T.legacyFor(pos);
  const row = { email, name, role: L.role === 'admin' ? 'admin' : 'staff', active: !L.restricted, added_by: low(actor.email) };
  if (L.restricted) Object.assign(row, { profile: 'marketing', mkt_active: true });
  else if (L.profile) row.profile = L.profile;
  if (L.payroll && L.role !== 'admin') row.payroll = true;
  comeBack(had, row);
  if (st.ready) Object.assign(row, { position_id: pos.id, cap_add: extras.add, cap_remove: extras.remove, start_date: /^\d{4}-\d\d-\d\d$/.test(s(body.startDate)) ? s(body.startDate) : null, pay_kind: /^(hourly|salary|owner)$/.test(s(body.pay)) ? s(body.pay) : null });
  if (L.role === 'admin' && pos.tier === 'executive') row.role = 'staff';   /* made an Executive below — never an Owner for a moment */
  let up = await _D.sb('gc_staff?on_conflict=email', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
  let note = '';
  if (!up.ok) {
    /* an older database: without the new columns / the profile / the payroll flag, then say what was not kept */
    if (up.status !== 400) return { ok: false, status: 502, error: 'Could not put them on the staff list (' + up.status + '). Nothing was changed; try again.' };   /* only a missing column is worth a second, shorter try */
    const slim = comeBack(had, { email, name, role: row.role, active: row.active, added_by: row.added_by });
    if (L.restricted) return { ok: false, status: 409, error: 'Run docs/marketing-role.sql in Supabase first (it adds the Marketing Manager profile).' };
    up = await _D.sb('gc_staff?on_conflict=email', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(slim) });
    if (!up.ok) return { ok: false, status: 502, error: 'Could not put them on the staff list (' + up.status + ').' };
    if (row.profile) { const p = await patchStaff(email, { profile: row.profile }); if (!p.ok) note += ' Profile not saved: ' + p.error; }
    if (row.payroll) { const p = await patchStaff(email, { payroll: true }); if (!p.ok) note += ' Payroll flag not saved: ' + p.error; }
  }
  if (pos.tier === 'executive') { const r = await _D.setTier({ email: actor.email }, { email, tier: 'executive', title: title || pos.title }); if (!r.ok) note += ' Executive tier not set: ' + (r.error || r.status); }
  const pw = _D.tempPassword();
  const cr = await _D.auth('admin/users', { method: 'POST', body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { name }, app_metadata: { must_change_password: true, must_change_password_at: nowIso() } }) });
  let created = cr.ok, temp = cr.ok ? pw : '';
  /* patch DOORGUARD: an older sign-in on this e-mail (the bid site and the CRM share them) never keeps its password: a new temporary one, its open sessions end */
  if (!cr.ok) { let set = false;
    try { for (let pg = 1; pg <= 20 && !set; pg++) { const a = await _D.auth('admin/users?page=' + pg + '&per_page=200'); const j = a.ok ? await a.json() : {}, l = arr(Array.isArray(j) ? j : j.users), u = l.find(x => low(x.email) === email);
      if (u) { const r2 = await _D.auth('admin/users/' + encodeURIComponent(u.id), { method: 'PUT', body: JSON.stringify({ password: pw, ban_duration: 'none', email_confirm: true, app_metadata: { must_change_password: true, must_change_password_at: nowIso() } }) }); set = !!(r2 && r2.ok); break; }
      if (l.length < 200) break; } } catch (e) {}
    if (set) { temp = pw; note += ' This e-mail had an older sign-in. Its old password no longer works: give them this one.'; }
    else note += ' Their sign-in could not be set up. Tap Reset password in 💎 Team access before they sign in.'; }
  await audit(actor, 'add-person', pos.id, email, null, { position: pos.id, title: title || pos.title, extras, start: s(body.startDate), pay: s(body.pay) });
  if (!st.ready) note += ' The position itself is kept on the record once docs/positions.sql is run (today’s fields are set).';
  return { ok: true, email, created, tempPassword: temp || undefined, position: { id: pos.id, title: pos.title, base: pos.base }, legacy: L,
    person: { name, email, role: L.peopleRole, title: title || pos.title, phone: s(body.cell).replace(/[^\d+()\-\s.]/g, '').slice(0, 20), payType: L.payType || (/^(hourly|salary)$/.test(s(body.pay)) ? s(body.pay) : ''), startDate: s(body.startDate), positionId: pos.id },
    note: note.trim() || undefined };
}

module.exports = { load, forget, positionOf, holders, byEmail, actorOf, save, reset, create, archive, assign, addPerson, comeBack, setRouting, history, legacyPatch, cleanRouting, NEED_SQL, _D };
