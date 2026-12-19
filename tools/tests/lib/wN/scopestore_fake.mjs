// scopestore_fake.mjs — patch SCOPESTORE: the offline harness's stand-in for docs/storage-stage1.sql, storage-rec.sql,
// storage-rec-writeback.sql and storage-rec-scope.sql (tools/tests/sql/test_scopestore.sql checks the real SQL; this file uses
// the same rules from scopestore-core.js so a browser test sees what Supabase would answer). Made-up data only.
//   SS.on        the gc_rec tables exist (2a: the copier runs on every gc_kv save)
//   SS.writeback storage-rec-writeback.sql is installed (2c)
//   SS.scope2d   storage-rec-scope.sql is installed (2d: per-person read rule + the gc_kv lock)
//   SS.staff     e-mail → { profile, scope_all, payroll, mkt } (the gc_staff columns)
//   (PAIDCHECKS part C: all three = docs/pm-own-work.sql pasted; gc_pm_own_work_status answers what is installed, 404 when SS.on is false)
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const C = require(path.join(HERE, '..', '..', '..', '..', 'scopestore-core.js'));
export const SS = { on: false, writeback: false, scope2d: false, staff: {}, rec: new Map(), rev: 0, alarms: [], calls: [], fromRec: false };
let IDX = {};
const clone = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
const J = v => JSON.stringify(v);
const s = v => v == null ? '' : String(v).trim();
export function ssReset(){ SS.rec.clear(); SS.rev = 0; SS.alarms.length = 0; SS.calls.length = 0; SS.fromRec = false; IDX = {}; }

export function access(email, ACCOUNTS){
  const a = ACCOUNTS[email] || {}, st = SS.staff[email] || {};
  return { email, role: a.role === 'admin' ? 'admin' : 'staff', profile: st.profile || (a.role === 'office' ? 'office' : ''), scope_all: !!st.scope_all, payroll: !!st.payroll, mkt: !!st.mkt, active: !st.mkt };
}
function scopeOf(email, ACCOUNTS){ const a = access(email, ACCOUNTS); return { a, sc: SS.scope2d ? C.scopeOf(a) : (a.mkt ? 'marketing' : (C.scopeOf(a) === 'none' ? 'none' : (a.role === 'admin' ? 'all' : 'office'))) }; }
export function canRead(email, row, ACCOUNTS){ const { a, sc } = scopeOf(email, ACCOUNTS); return C.canRead(sc, a, row); }
function scoped(email, ACCOUNTS){ return SS.scope2d && scopeOf(email, ACCOUNTS).sc === 'scoped'; }
/* the gc_kv rules a storage test needs (SEC2 classes for payroll / admin keys, then the 2d lock) — only while SS.on, so other tests see
   the harness exactly as before */
const ADMIN_KEYS = ['users_private', 'user', 'candidates', 'gc_commission_structures', 'gc_margin_goals', 'gc_cash_anchor', 'gc_accounts_cfg', 'gc_accounts_ledger', 'gc_tax_ids', 'gc_pay_templates'];
const PAYROLL_KEYS = ['payrollRuns', 'payrollProfiles', 'payrollW4', 'payrollTaxPayments', 'payrollSettings', 'timesheets', 'gc_payroll_approvals', 'gc_employee_payments', 'gc_commission_paid', 'commissionSchedules'];
function classHidden(email, key, ACCOUNTS){
  if (!SS.on) return false;
  const b = String(key || '').replace(/__(chunk\d+|manifest)$/, ''), a = access(email, ACCOUNTS);
  if (ADMIN_KEYS.includes(b) || /^gc_dailybackup_/.test(b)) return a.role !== 'admin';
  if (PAYROLL_KEYS.includes(b)) return !(a.role === 'admin' || a.payroll);
  return false;
}
export function kvLocked(email, key, ACCOUNTS){ return classHidden(email, key, ACCOUNTS) || (!!C.kindOfKey(key) && scoped(email, ACCOUNTS)); }

function listOf(cloud, key){
  const g = k => { const r = cloud.get(k); return r ? r.value : undefined; };
  const as = v => { if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v : []; };
  const man = g(key + '__manifest');
  if (man && man.chunked) { let out = []; for (let i = 0; i < (man.count || 0); i++) out = out.concat(as(g(key + '__chunk' + i))); return out; }
  return as(g(key));
}
const parentOf = (kind, data) => { const K = C.KINDS[kind]; if (!K) return ['', '']; for (const [f, pk] of K.parent) if (s(data[f])) return [s(data[f]), pk]; return ['', '']; };
function stampWho(kind, data, createdBy){
  const own = C.ownWho(data, IDX); const [pid, pk] = parentOf(kind, data);
  const p = pid ? SS.rec.get(pk + '|' + pid) : null;
  let extra = p ? p.who : [];
  if (kind === 'cust') { const ck = C.custKeys('cust', data); extra = []; for (const r of SS.rec.values()) if ((r.kind === 'job' || r.kind === 'lead') && !r.deleted && (r.ck || []).some(x => ck.includes(x))) extra = extra.concat(r.who);
    if (!extra.length && /@/.test(createdBy || '')) extra = [createdBy]; }   /* nobody's job / lead names it yet: whoever typed it in */
  const who = Array.from(new Set(own.concat(extra))).sort();
  return { who, pid, pk };
}
function derivedFor(row){
  const out = [];
  if (row.kind === 'lead') { out.push(['leadq', row.id, row.deleted ? null : C.queueCard(row.data)]); out.push(['mktlead', row.id, !row.deleted && C.isLSA(row.data) ? strip(row.data, C.MONEY_KEYS) : null]); }
  if (row.kind === 'job') { const on = !row.deleted && C.jobActive(row.data); out.push(['mktjob', row.id, on ? strip(row.data, C.MONEY_KEYS.concat(C.CONTACT_KEYS)) : null]);
    for (const d of SS.rec.values()) if (d.kind === 'doc' && d.pid === row.id) out.push(['mktdoc', d.id, on && !d.deleted && C.isPhoto(d.data) ? strip(d.data, C.MONEY_KEYS) : null]); }
  if (row.kind === 'doc') { const j = SS.rec.get('job|' + row.pid); out.push(['mktdoc', row.id, !row.deleted && C.isPhoto(row.data) && j && !j.deleted && C.jobActive(j.data) ? strip(row.data, C.MONEY_KEYS) : null]); }
  return out;
}
function strip(d, keys){ const o = {}; for (const k of Object.keys(d)) if (!keys.includes(k)) o[k] = d[k]; return o; }
function setDerived(kind, id, data){
  const k = kind + '|' + id, cur = SS.rec.get(k);
  if (data) { if (cur && !cur.deleted && J(cur.data) === J(data)) return; SS.rec.set(k, { kind, id, data: clone(data), rev: ++SS.rev, deleted: false, archived: false, pid: kind === 'mktdoc' ? s(data.pid) : id, who: [], cls: kind === 'leadq' ? 'staff' : 'mkt' }); }
  else if (cur && !cur.deleted) { cur.deleted = true; cur.rev = ++SS.rev; }
}
/* one row in (the BEFORE + AFTER triggers of storage-rec.sql) */
function upsert(kind, id, data, deleted, by){
  const k = kind + '|' + id, cur = SS.rec.get(k);
  const createdBy = cur ? (cur.createdBy || '') : (SS.fromKv ? '' : String(by || '').toLowerCase());
  const { who, pid } = stampWho(kind, data || (cur && cur.data) || {}, createdBy);
  const archived = C.isArchived(data || {}) || C.cold(data || {});
  if (cur && J(cur.data) === J(data) && cur.deleted === !!deleted && J(cur.who) === J(who) && cur.pid === pid && cur.archived === archived) return null;
  const ck = (kind === 'job' || kind === 'lead' || kind === 'cust') ? C.custKeys(kind, data || {}) : [];
  const oldCk = cur ? (cur.ck || []) : [], oldDel = cur ? cur.deleted : null;
  const oldWho = cur ? cur.who : null, row = { kind, id, data: clone(data), rev: ++SS.rev, deleted: !!deleted, archived, pid, who, ck, cls: 'staff', by: by || '', createdBy };
  const changedData = !cur || J(cur.data) !== J(data) || cur.deleted !== row.deleted;
  SS.rec.set(k, row);
  if ((kind === 'job' || kind === 'lead') && J(oldWho) !== J(who)) {
    for (const c of Array.from(SS.rec.values())) { if (c.pid !== id || c.kind === kind || !C.KINDS[c.kind]) continue; const [, pk] = parentOf(c.kind, c.data); if (pk === kind) upsert(c.kind, c.id, c.data, c.deleted, ''); }
  }
  if ((kind === 'job' || kind === 'lead') && (J(oldWho) !== J(who) || J(oldCk) !== J(ck) || oldDel !== row.deleted)) {   /* the customers it names follow its people */
    const keys = ck.concat(oldCk);
    for (const c of Array.from(SS.rec.values())) if (c.kind === 'cust' && (c.ck || []).some(x => keys.includes(x))) upsert('cust', c.id, c.data, c.deleted, '');
  }
  for (const [dk, did, dd] of derivedFor(row)) setDerived(dk, did, dd);
  return { row, changedData };
}
export function refreshPeople(cloud, ACCOUNTS){
  const u = listOf(cloud, 'users');
  const staff = Object.keys(ACCOUNTS).map(e => ({ email: e, name: ACCOUNTS[e].name }));
  const next = C.peopleIndex(u, staff);
  if (J(next) === J(IDX)) return;
  IDX = next;
  for (const r of Array.from(SS.rec.values())) if (r.kind === 'job' || r.kind === 'lead') upsert(r.kind, r.id, r.data, r.deleted, '');
}
function copyList(kind, key, list){
  const ids = new Set(); const byId = new Map();
  list.forEach(r => { if (r && typeof r === 'object' && s(r.id)) { ids.add(s(r.id)); byId.set(s(r.id), r); } });
  const live = Array.from(SS.rec.values()).filter(r => r.kind === kind && !r.deleted);
  const missing = live.filter(r => !ids.has(r.id));
  const lim = Math.max(20, Math.ceil(live.length * 0.10));
  if (missing.length > lim) SS.alarms.push({ key, kind, why: 'mass delete refused', n_before: live.length, n_after: ids.size, n_missing: missing.length });
  else missing.forEach(r => upsert(kind, r.id, r.data, true, ''));
  /* each changed row is merged field by field onto what is stored; when a newer field was kept, the row goes back into the list */
  SS.fromKv = true;
  const fix = [];
  try {
    for (const [id, r] of byId) {
      const cur = SS.rec.get(kind + '|' + id);
      if (!cur) { upsert(kind, id, r, false, ''); continue; }
      if (!cur.deleted && J(cur.data) === J(r)) continue;
      const m = C.mergeRec(cur.data, r, null);
      upsert(kind, id, m, false, '');
      if (J(m) !== J(r)) { SS.keptNewer = (SS.keptNewer || 0) + 1; fix.push(SS.rec.get(kind + '|' + id)); }
    }
  } finally { SS.fromKv = false; }
  return fix;
}
/* the AFTER trigger on gc_kv */
export function afterKv(cloud, key, ACCOUNTS){
  if (!SS.on || SS.fromRec) return;
  if (key === 'users') { refreshPeople(cloud, ACCOUNTS); return; }
  const base = key.replace(/__manifest$/, ''); const kind = C.kindOfKey(base);
  if (!kind || /__chunk\d+$/.test(key)) return;
  if (/__manifest$/.test(key)) { const m = cloud.get(key); if (!(m && m.value && m.value.chunked)) return; }
  for (const row of copyList(kind, key, listOf(cloud, base))) writeback(cloud, row);
}
export function backfill(cloud, ACCOUNTS){ refreshPeople(cloud, ACCOUNTS); for (const kind of Object.keys(C.KINDS)) { const key = C.keyOfKind(kind); if (cloud.has(key) || cloud.has(key + '__manifest')) copyList(kind, key, listOf(cloud, key)); } }

/* the write-back trigger (storage-rec-writeback.sql) */
function writeback(cloud, row){
  if (!SS.writeback || row.deleted || !C.KINDS[row.kind]) return;
  const key = C.keyOfKind(row.kind), now = new Date().toISOString();
  SS.fromRec = true;
  try {
    const man = cloud.get(key + '__manifest');
    if (man && man.value && man.value.chunked) {
      const n = man.value.count || 0; let hit = false;
      for (let i = 0; i < n && !hit; i++) { const ck = key + '__chunk' + i, r = cloud.get(ck); const L = Array.isArray(r && r.value) ? r.value.slice() : []; const at = L.findIndex(x => x && s(x.id) === row.id); if (at >= 0) { L[at] = clone(row.data); cloud.set(ck, { key: ck, value: L, updated_at: now }); hit = true; } }
      if (!hit && n) { const ck = key + '__chunk' + (n - 1), r = cloud.get(ck); const L = (Array.isArray(r && r.value) ? r.value : []).concat([clone(row.data)]); cloud.set(ck, { key: ck, value: L, updated_at: now }); }
      const mv = Object.assign({}, man.value, { gen: 'rec' + row.rev, at: now }); delete mv.sig; cloud.set(key + '__manifest', { key: key + '__manifest', value: mv, updated_at: now });
    } else {
      const r = cloud.get(key); const L = Array.isArray(r && r.value) ? r.value.slice() : [];
      const at = L.findIndex(x => x && s(x.id) === row.id); if (at >= 0) L[at] = clone(row.data); else L.push(clone(row.data));
      cloud.set(key, { key, value: L, updated_at: now });
    }
  } finally { SS.fromRec = false; }
}

/* gc_rec over REST (RLS applied) */
export function getRec(q, email, ACCOUNTS){
  let rows = Array.from(SS.rec.values()).filter(r => canRead(email, r, ACCOUNTS));
  for (const [k, v0] of q.entries()) {
    const v = String(v0);
    if (k === 'rev' && v.startsWith('gt.')) { const n = +v.slice(3); rows = rows.filter(r => r.rev > n); }
    else if (k === 'rev' && v.startsWith('in.(')) { const set = new Set(v.slice(4, -1).split(',').map(Number)); rows = rows.filter(r => set.has(r.rev)); }
    else if (['kind', 'id', 'pid'].includes(k) && v.startsWith('eq.')) rows = rows.filter(r => r[k] === decodeURIComponent(v.slice(3)));
    else if (['deleted', 'archived'].includes(k) && v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === v.slice(3));
  }
  const ord = q.get('order') || '';
  if (/^rev/.test(ord)) rows.sort((a, b) => a.rev - b.rev); else rows.sort((a, b) => (a.kind + '|' + a.id) < (b.kind + '|' + b.id) ? -1 : 1);
  const off = +(q.get('offset') || 0), lim = +(q.get('limit') || 1e9);
  rows = rows.slice(off, off + lim);
  const sel = (q.get('select') || '*').split(',').map(x => x.trim());
  return rows.map(r => { const o = {}; (sel[0] === '*' ? Object.keys(r) : sel).forEach(c => { o[c] = clone(r[c]); }); return o; });
}

/* the RPCs */
export function rpc(name, body, email, cloud, ACCOUNTS){
  const b = body && typeof body === 'object' ? body : {};
  const call = { name, email, at: Date.now(), len: J(b).length };
  SS.calls.push(call);
  if (name === 'gc_rec_put_many') { call.items = (b.p_items || []).map(it => it && (it.kind + '|' + it.id)); call.fields = (b.p_items || []).map(it => it && it.fields ? { f: it.fields, was: it.was, v: Object.fromEntries((it.fields || []).map(f => [f, it.data && it.data[f]])) } : null); }
  if (name === 'gc_kv_patch') { /* what changed in each record, for the test's diagnosis */
    const cur = cloud.get(s(b.p_key)), L = Array.isArray(cur && cur.value) ? cur.value : [];
    call.key = s(b.p_key);
    call.recs = (b.p_recs || []).map(r => { const o = L.find(x => x && r && s(x.id) === s(r.id)) || {}; return { id: r && r.id, fields: Object.keys(Object.assign({}, o, r)).filter(k => J(o[k]) !== J(r[k])) }; });
  }
  const staff = !!ACCOUNTS[email] && !(SS.staff[email] || {}).mkt;
  if (name === 'gc_kv_patch') {
    const key = s(b.p_key);
    if (!staff) return { status: 401, body: { message: 'not staff' } };
    if (kvLocked(email, key, ACCOUNTS)) return { status: 403, body: { message: 'new row violates row-level security policy "gc_scope_kv_lock"' } };
    const man = cloud.get(key + '__manifest');
    if (['users', 'users_private', 'projectDocs', 'gc_custom_docs', 'gc_unfiled_docs'].includes(key) || /__(chunk\d+|manifest)$/.test(key) || (man && man.value && man.value.chunked)) return { status: 200, body: { ok: false, fallback: true, why: 'whole-list key' } };
    const cur = cloud.get(key); let L = cur ? cur.value : [];
    if (typeof L === 'string' || (L != null && !Array.isArray(L))) return { status: 200, body: { ok: false, fallback: true, why: 'not a list' } };
    const r = C.patchList(L || [], b.p_recs || [], b.p_base || {});
    if (!r.ok) { call.conflicts = r.conflicts.length; return { status: 200, body: { ok: false, conflicts: r.conflicts } }; }
    const at = new Date().toISOString(); cloud.set(key, { key, value: r.list, updated_at: at });
    afterKv(cloud, key, ACCOUNTS);
    return { status: 200, body: { ok: true, sv: r.sv, updated_at: at } };
  }
  if (name === 'gc_kv_list') { const cur = cloud.get(s(b.p_key)); return { status: 200, body: (Array.isArray(cur && cur.value) ? cur.value : []).filter(x => x && x.id != null).map(x => ({ id: s(x.id), sv: +x._sv || 0, at: s(x.updatedAt) })) }; }
  /* PAIDCHECKS part C: docs/pm-own-work.sql's status call — what is installed (the CRM turns each piece on by itself). Not pasted → 404,
     as Supabase answers for a function that is not there. SS.ready=false simulates the first day (the per-person rule waiting). */
  if (name === 'gc_pm_own_work_status') {
    if (!SS.on) return { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.gc_pm_own_work_status without parameters in the schema cache' } };
    const ready = SS.scope2d && SS.ready !== false;
    return { status: 200, body: { v: 1, stage1: true, rec: true, writeback: !!SS.writeback, scope: !!SS.scope2d, scope_ready: ready, me_scoped: ready && scoped(email, ACCOUNTS) } };
  }
  if (name === 'gc_rec_put') return { status: 200, body: put(b.p_kind, b.p_id, b.p_data, b.p_base_rev, email, cloud, ACCOUNTS, b.p_fields, b.p_was) };
  if (name === 'gc_rec_put_many') return { status: 200, body: (b.p_items || []).map(it => put(it.kind, it.id, it.data, it.base_rev == null ? null : +it.base_rev, email, cloud, ACCOUNTS, Array.isArray(it.fields) ? it.fields : null, it.was && typeof it.was === 'object' ? it.was : null)) };
  if (name === 'gc_rec_find') {
    if (!staff) return { status: 200, body: [] };
    return { status: 200, body: C.findIn(Array.from(SS.rec.values()), { name: b.p_name, address: b.p_address, phone: b.p_phone }).map(h => Object.assign(h, { mine: (SS.rec.get(h.kind + '|' + h.id).who || []).includes(email) })) };
  }
  return null;
}
function canWrite(email, row, ACCOUNTS){
  if (!ACCOUNTS[email] || (SS.staff[email] || {}).mkt || !C.KINDS[row.kind]) return false;
  if (!scoped(email, ACCOUNTS) || C.KINDS[row.kind].shared) return true;   // company directories: anyone on staff
  return (row.who || []).includes(email) || !(row.who || []).length;
}
function put(kind, id, data, baseRev, email, cloud, ACCOUNTS, fields, was){
  id = s(id);
  if (!C.KINDS[kind]) return { ok: false, error: 'unknown kind' };
  if (!id || !data || s(data.id) !== id) return { ok: false, error: 'id' };
  const cur = SS.rec.get(kind + '|' + id);
  if (cur) {
    if (!canRead(email, cur, ACCOUNTS) || !canWrite(email, cur, ACCOUNTS)) return { ok: false, error: 'not yours' };
    if (!fields && baseRev != null && +baseRev !== cur.rev) return { ok: false, conflict: true, id, rev: cur.rev, rec: clone(cur.data), deleted: cur.deleted };
  } else {
    if (baseRev != null && +baseRev !== 0) return { ok: false, conflict: true, id, rev: 0, rec: null, gone: true };
    if (!canWrite(email, { kind, who: [] }, ACCOUNTS)) return { ok: false, error: 'not allowed' };
  }
  const merged = cur ? C.mergeRec(cur.data, data, fields || null, fields ? was : null) : data;
  const res = upsert(kind, id, merged, false, email);
  const row = SS.rec.get(kind + '|' + id);
  if (res && res.changedData) writeback(cloud, row);
  if (cur && J(merged) !== J(data)) return { ok: true, id, rev: row.rev, rec: clone(merged), merged: !fields || fields.some(f => J(merged[f]) !== J(data[f])) };
  return { ok: true, id, rev: row.rev };
}
