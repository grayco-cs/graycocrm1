/* netlify/functions/_lib/arch90.js — patch ARCH90: 📦 90-day archive file, then delete (extends 🗄 Quarterly archive). Rules:
   /arch90-core.js. The OWNER only (Owner 1 / Owner 2 in ⚙ Team roles — every active admin while a slot is unset — or OWNER_EMAILS):
   by role, never by name.

   STATE (gc_kv): "gc_arch90" = { v, runs: { runId: { state, at, zip, counts, report, downloadedAt, confirmedAt, removeOn, … } },
   done: { 'YYYY-MM': at }, seen: { 'list:id': day }, log } — small; each run's item list (later its stubs) sits in
   "gc_arch90__<runId>".
   A RUN: due (the monthly sweep or "Make it now" — an Owner To-Do "📦 Archive file ready — download, then confirm") → built and
   verified IN THE OWNER'S BROWSER (SHA-256 of every entry; every record's SHA-256 must equal the one this server took) →
   ⬇ downloaded → "✅ I saved it — delete from the system" = scheduled (removeOn = +30 days; ↩ Cancel until then) → the daily sweep
   (jobarchive-background 'tick') re-checks every item (still archived 90+ days, nothing open, the record unchanged since the
   ZIP) and only then deletes its stored file (unless another record uses it), marks it deleted (gc_tombstones) and takes it out of
   its live list. A stub stays per item. Restore: a record JSON or a file from the ZIP whose SHA-256 matches its stub.
   Never e-mails anything; never contacts a customer or a sub. */
'use strict';
const crypto = require('crypto');
const CORE = require('../../../arch90-core.js');
const QA = require('../../../qarchive-core.js');
const KEY = 'gc_arch90';
const RKEY = function(runId){ return 'gc_arch90__' + String(runId).replace(/[^A0-9-]/g, ''); };
const TOMB = 'gc_tombstones';
const EXTRA = ['schedule', 'gc_photos', 'gc_warranty_tickets', 'warrClaims', 'warrs', 'gc_claims', 'expenses', 'invoices', 'gc_staff', 'gc_owner_roles', 'leads', 'customers'];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function centralDay(ms){ const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
function sha256(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function todoId(runId){ return 'ARCH90_' + runId; }

/* ── the real connections (tests pass their own D) ── */
function realDeps(){
  const Q = require('./qarchive.js').realDeps();
  const core = function(){ return require('../portal.js')._core; };
  return {
    now: function(){ return Date.now(); },
    /* everything, archived jobs included (the quarterly archive's data() leaves archived jobs out) */
    data: async function(){ const C = core(), d = Object.assign({}, await C.crmData(true)); try { Object.assign(d, await C.kvRead(EXTRA)); } catch (e) {} return d; },
    kvGet: Q.kvGet, kvCas: Q.kvCas,
    listUpdate: async function(key, fn){ return core().kvListUpdate(key, fn); },
    storage: Q.storage,
    todo: {
      add: async function(item){ const has = function(l){ return l.some(function(t){ return t && s(t.id) === item.id; }); }; const r = await core().kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([item]), check: has }; }); return !!(r && r.ok && !r.unchanged); },
      done: async function(id, why, by){ const at = new Date().toISOString(); await core().kvListUpdate('gc_office_tasks', function(l){ let n = 0; l.forEach(function(t){ if (t && s(t.id) === id && !t.done) { t.done = true; t.doneAt = at; t.doneBy = by || ''; t.autoDone = true; t.doneNote = why || ''; t.updatedAt = at; n++; } }); return n ? { list: l } : null; }); }
    },
    bell: Q.bell, origin: Q.origin
  };
}

/* ── who is the Owner (by role) ── */
function ownerEmails(data){
  const O = require('./owners.js'); let l = [];
  try { l = O.everyone(data.users, data.gc_staff, data.gc_owner_roles).map(function(x){ return low(x.email); }); } catch (e) {}
  try { O.envEmails().forEach(function(e){ if (l.indexOf(e) < 0) l.push(e); }); } catch (e) {}
  return l.filter(Boolean);
}
function isOwner(who, data){
  if (!who) return false; const R = require('./staff-role.js'), e = low(who.email);
  if (!R.isAdmin(who)) return false;
  if (low(who.adminTier) === 'executive') return false;
  return !!e && ownerEmails(data).indexOf(e) >= 0;
}

/* ── ledger ── */
function ledger(v){ const L = obj(v); L.v = 1; L.runs = obj(L.runs); L.done = obj(L.done); L.seen = obj(L.seen); L.log = Array.isArray(L.log) ? L.log : []; return L; }
function logIn(L, at, what, who){ L.log.push({ at: at, what: s(what).slice(0, 300), who: s(who) }); if (L.log.length > 400) L.log = L.log.slice(-400); }
async function update(D, fn){ let res; await D.kvCas(KEY, function(v){ const L = ledger(v); res = fn(L); return res === false ? undefined : L; }); return res; }
const OPEN = /^(due|verified|failed|scheduled)$/;
function openRun(L){ const ids = Object.keys(L.runs).filter(function(k){ return OPEN.test(s(L.runs[k].state)); }).sort(); return ids.length ? ids[ids.length - 1] : ''; }
/* items already in an open export (not offered again) — except the run being worked on */
async function busyOf(D, L, except){ const b = {};
  for (const k of Object.keys(L.runs)) { if (k === except || !/^(verified|scheduled)$/.test(s(L.runs[k].state))) continue; arr(obj(await D.kvGet(RKEY(k))).items).forEach(function(it){ b[it.key + ':' + it.id] = 1; }); }
  return b; }
function withSha(data, items){ return items.map(function(it){ const rec = CORE.recOf(data, it); return Object.assign({}, it, { recSha: rec ? sha256(CORE.canon(rec)) : '' }); }).filter(function(it){ return it.recSha; }); }
async function scopeNow(D, L, data, today, except){ const sc = CORE.scope(data, today, { seen: L.seen, busy: await busyOf(D, L, except) }); sc.items = withSha(data, sc.items); return sc; }
function todoOf(runId, n, emails, at){
  return { id: todoId(runId), label: '📦 Archive file ready — download, then confirm', note: n + ' archived item(s), archived more than 90 days ago, are ready in ' + CORE.zipName(runId) +
    '. Open ⚙ Admin → 📦 Restore from archive file: 1) ⬇ Download the file and keep it on the company computer; 2) tap “✅ I saved it — delete from the system”. You have 30 days to ↩ Cancel.',
    assignees: emails, shared: true, link: '#gcadm=arch90', forRoles: ['owner'], createdAt: at, done: false, kind: 'arch90' };
}
/* make a due run (monthly sweep or "Make it now") — only when something qualifies; one open run at a time */
async function makeRun(D, data, at, today, by){
  const L0 = ledger(await D.kvGet(KEY)), cur = openRun(L0);
  if (cur) return { ok: true, runId: cur, already: true };
  const sc = await scopeNow(D, L0, data, today, '');
  if (!sc.items.length) { await update(D, function(X){ Object.assign(X.seen, sc.seen); logIn(X, at, 'nothing archived 90+ days ago — no file this time' + (sc.skipped.length ? ' (' + sc.skipped.length + ' kept: open money, ⭐, claims…)' : ''), by); }); return { ok: true, runId: '', empty: true, skipped: sc.skipped.length }; }
  const runId = CORE.runIdOf(today, L0.runs), zip = CORE.zipName(runId), counts = CORE.countsOf(sc.items);
  await D.kvCas(RKEY(runId), function(){ return { zip: zip, items: sc.items, skipped: sc.skipped.slice(0, 500) }; });
  await update(D, function(X){ Object.assign(X.seen, sc.seen); X.runs[runId] = { state: 'due', at: at, by: by, zip: zip, counts: counts, items: sc.items.length }; logIn(X, at, '📦 ' + zip + ': ' + sc.items.length + ' archived item(s) ready to download', by); });
  const emails = ownerEmails(data); try { await D.todo.add(todoOf(runId, sc.items.length, emails, at)); } catch (e) {}
  return { ok: true, runId: runId, zip: zip, counts: counts };
}

/* ── the daily sweep: the monthly file, and deletions whose 30 days have passed ── */
async function tick(D){
  const nowMs = D.now(), at = new Date(nowMs).toISOString(), today = centralDay(nowMs), month = today.slice(0, 7), out = { made: '', removed: 0, kept: 0 };
  let L = ledger(await D.kvGet(KEY)), data = null;
  const getData = async function(){ return data || (data = await D.data()); };
  if (!L.done[month]) {
    await update(D, function(X){ if (X.done[month]) return false; X.done[month] = at; });
    const r = await makeRun(D, await getData(), at, today, 'monthly sweep'); out.made = r.runId || ''; L = ledger(await D.kvGet(KEY));
  }
  for (const runId of Object.keys(L.runs)) {
    const R = L.runs[runId]; if (R.state !== 'scheduled' || !(s(R.removeOn) && today >= R.removeOn)) continue;
    const r = await removeRun(D, runId, await getData(), at, today); out.removed += r.removed; out.kept += r.kept; data = null;
  }
  return Object.assign({ ok: true }, out);
}
async function removeRun(D, runId, data, at, today){
  const L = ledger(await D.kvGet(KEY)), R = L.runs[runId], F = obj(await D.kvGet(RKEY(runId))), items = arr(F.items), zip = s(F.zip);
  const fresh = CORE.scope(data, today, { seen: L.seen, busy: {} }), ok = {};
  fresh.items.forEach(function(it){ ok[it.key + ':' + it.id] = 1; });
  const go = [], keep = [];
  items.forEach(function(it){
    if (it.removed || it.restored) return;
    const rec = CORE.recOf(data, it); let why = '';
    if (!rec) why = 'the record is already gone';
    else if (!ok[it.key + ':' + it.id]) why = 'it no longer qualifies (un-archived, reopened, ⭐, an open claim or open money)';
    else if (sha256(CORE.canon(rec)) !== it.recSha) why = 'it changed after the file was made — it is offered again next month';
    if (why) keep.push({ it: it, why: why }); else go.push(it);
  });
  /* files: only when no other record points at the same stored object */
  const skip = {}; go.forEach(function(it){ skip[it.key + ':' + it.id] = 1; });
  const used = QA.usedElsewhere(data, skip); let delFiles = 0;
  for (const it of go) {
    const m = /^sb:([^/]+)\/(.+)$/.exec(s(it.ref)); if (!m) continue;
    const base = m[2].split('/').pop().toLowerCase(); if (used[base]) { it.fileKept = 'another record uses the same file'; continue; }
    try { await D.storage.del(m[1], [m[2]]); delFiles++; } catch (e) { it.fileKept = 'storage did not answer'; }
  }
  /* records: the delete mark first (so no browser copy brings them back), then out of the live lists */
  if (go.length) {
    await D.kvCas(TOMB, function(v){ const t = obj(v); go.forEach(function(it){ t[it.key + ':' + it.id] = at; }); return t; });
    const byKey = {}; go.forEach(function(it){ (byKey[it.key] = byKey[it.key] || {})[it.id] = 1; });
    for (const k of Object.keys(byKey)) { const ids = byKey[k]; await D.listUpdate(k, function(l){ const n = l.filter(function(x){ return !(x && ids[s(x.id)]); }); return n.length === l.length ? null : { list: n, check: function(a){ return !a.some(function(x){ return x && ids[s(x.id)]; }); } }; }); }
  }
  const goIds = {}; go.forEach(function(it){ goIds[it.key + ':' + it.id] = it; });
  await D.kvCas(RKEY(runId), function(v){ const G = obj(v); G.items = arr(G.items).map(function(it){ const g = goIds[it.key + ':' + it.id]; if (!g) { const k = keep.find(function(x){ return x.it.key === it.key && x.it.id === it.id; }); return k ? Object.assign({}, it, { kept: k.why }) : it; }
    return Object.assign(CORE.stubOf(it, zip, at), { removed: at }, g.fileKept ? { fileKept: g.fileKept } : {}); }); return G; });
  await update(D, function(X){ const x = X.runs[runId]; x.state = 'removed'; x.removedAt = at; x.removed = go.length; x.kept = keep.length; x.files = delFiles;
    logIn(X, at, '🗑 ' + zip + ': ' + go.length + ' item(s) deleted from the CRM (' + delFiles + ' stored file(s)); ' + keep.length + ' kept' + (keep.length ? ' — ' + keep.slice(0, 3).map(function(k){ return k.it.name + ': ' + k.why; }).join('; ') : ''), 'daily sweep'); });
  return { removed: go.length, kept: keep.length };
}

/* ── the page's actions (the Owner only) ── */
async function act(D, who, body){
  const b = obj(body), a = s(b.action), nowMs = D.now(), at = new Date(nowMs).toISOString(), today = centralDay(nowMs), name = s(who && (who.name || who.email));
  let dataMemo = null; const data = async function(){ return dataMemo || (dataMemo = await D.data()); };
  if (!isOwner(who, await data())) return { code: 403, ok: false, error: 'The archive file is for the Owner.' };
  const L = ledger(await D.kvGet(KEY)), runId = s(b.runId), R = runId ? L.runs[runId] : null;

  if (a === 'state') {
    const cur = openRun(L), F = cur ? obj(await D.kvGet(RKEY(cur))) : {};
    const sc = await scopeNow(D, L, await data(), today, cur);
    const runs = Object.keys(L.runs).sort().reverse().slice(0, 24).map(function(k){ return Object.assign({ runId: k }, L.runs[k]); });
    return { ok: true, today: today, days: CORE.DAYS, windowDays: CORE.WINDOW, run: cur ? Object.assign({ runId: cur }, L.runs[cur], { skipped: arr(F.skipped).length }) : null, ready: sc.items.length, readyCounts: CORE.countsOf(sc.items), kept: sc.skipped.slice(0, 50), runs: runs, log: L.log.slice(-30).reverse() };
  }
  if (a === 'make') { return makeRun(D, await data(), at, today, name); }
  if (a === 'scope') {   /* the items with their records — the page builds the ZIP from this */
    if (!R || !/^(due|failed|verified)$/.test(R.state)) return { ok: false, error: 'There is no file to make right now.' };
    const d = await data(), sc = await scopeNow(D, L, d, today, runId);
    /* the run never grows: only what was offered (and still qualifies) goes in */
    const F = obj(await D.kvGet(RKEY(runId))), was = {}; arr(F.items).forEach(function(it){ was[it.key + ':' + it.id] = 1; });
    const items = sc.items.filter(function(it){ return was[it.key + ':' + it.id]; });
    if (!items.length) { await update(D, function(X){ X.runs[runId].state = 'cancelled'; X.runs[runId].why = 'nothing qualifies any more'; logIn(X, at, '📦 ' + R.zip + ': nothing qualifies any more', name); }); try { await D.todo.done(todoId(runId), 'nothing qualifies any more', name); } catch (e) {} return { ok: false, error: 'Nothing qualifies any more — no file is needed.' }; }
    await D.kvCas(RKEY(runId), function(v){ const G = obj(v); G.items = items; return G; });
    await update(D, function(X){ const x = X.runs[runId]; x.state = 'due'; x.counts = CORE.countsOf(items); x.items = items.length; delete x.report; delete x.downloadedAt; });
    return { ok: true, runId: runId, zip: R.zip, builtAt: at, by: name, items: items.map(function(it){ return Object.assign({}, it, { rec: CORE.recOf(d, it) }); }) };
  }
  if (a === 'report') {   /* the page's verification — every record SHA-256 must be the one this server took */
    if (!R || R.state !== 'due') return { ok: false, error: 'Make the file first.' };
    const rep = obj(b.report), F = obj(await D.kvGet(RKEY(runId))), items = arr(F.items), got = {}, P = arr(rep.problems).slice(0, 200).map(function(p){ return { what: s(p.what).slice(0, 200), path: s(p.path).slice(0, 200) }; });
    arr(b.items).forEach(function(x){ got[s(x.key) + ':' + s(x.id)] = x; });
    items.forEach(function(it){ const g = got[it.key + ':' + it.id];
      if (!g) P.push({ what: 'not in the ZIP', path: it.recPath });
      else if (low(g.recSha) !== it.recSha) P.push({ what: 'the record in the ZIP is not the CRM’s record (SHA-256 differs)', path: it.recPath });
      else if (it.ref && !g.fileMissing && !/^[0-9a-f]{64}$/.test(low(g.fileSha))) P.push({ what: 'the file has no SHA-256', path: it.path }); });
    if (Object.keys(got).length !== items.length) P.push({ what: 'item count ' + Object.keys(got).length + ' in the ZIP ≠ ' + items.length + ' in the CRM' });
    const ok = rep.ok === true && !P.length, zipSha = low(b.zipSha);
    await D.kvCas(RKEY(runId), function(v){ const G = obj(v); G.items = arr(G.items).map(function(it){ const g = got[it.key + ':' + it.id]; return g ? Object.assign({}, it, { fileSha: /^[0-9a-f]{64}$/.test(low(g.fileSha)) ? low(g.fileSha) : '', fileMissing: !!g.fileMissing }) : it; }); return G; });
    await update(D, function(X){ const x = X.runs[runId]; x.state = ok ? 'verified' : 'failed'; x.report = { at: at, by: name, ok: ok, summary: ok ? '✅ ' + items.length + ' item(s) · ' + (+rep.files || 0) + ' file(s) · every SHA-256 matches' : '⚠ ' + P.length + ' problem(s) — nothing is deleted', problems: P.slice(0, 100), size: +b.size || 0, zipSha: /^[0-9a-f]{64}$/.test(zipSha) ? zipSha : '', missing: +rep.missing || 0 };
      logIn(X, at, '📦 ' + R.zip + ' verified: ' + x.report.summary, name); });
    return { ok: true, verified: ok, problems: P };
  }
  if (a === 'downloaded') {
    if (!R || R.state !== 'verified') return { ok: false, error: 'Only a verified file can be downloaded.' };
    await update(D, function(X){ X.runs[runId].downloadedAt = at; X.runs[runId].downloadedBy = name; logIn(X, at, '⬇ ' + R.zip + ' downloaded', name); });
    return { ok: true };
  }
  if (a === 'confirm') {   /* "✅ I saved it — delete from the system" → 30 days, then deleted */
    if (!R || R.state !== 'verified' || !obj(R.report).ok) return { ok: false, error: 'Only a file verified 100% can be deleted from the CRM.' };
    if (!R.downloadedAt) return { ok: false, error: 'Download the file first.' };
    const ro = require('../../../jobarchive-core.js').addDays(today, CORE.WINDOW);
    await update(D, function(X){ const x = X.runs[runId]; x.state = 'scheduled'; x.confirmedAt = at; x.confirmedBy = name; x.removeOn = ro; logIn(X, at, '✅ ' + R.zip + ' saved — ' + R.items + ' item(s) will be deleted from the CRM on ' + ro + ' (↩ Cancel until then)', name); });
    try { await D.todo.done(todoId(runId), 'saved — deleted from the CRM on ' + ro, name); } catch (e) {}
    return { ok: true, removeOn: ro };
  }
  if (a === 'cancel') {   /* ↩ Cancel inside the 30 days — nothing is deleted */
    if (!R || !/^(due|failed|verified|scheduled)$/.test(R.state)) return { ok: false, error: 'Nothing is waiting to be deleted.' };
    if (R.state === 'scheduled' && today >= s(R.removeOn)) return { ok: false, error: 'The 30 days have passed; restore from the file instead.' };
    await update(D, function(X){ const x = X.runs[runId]; x.state = 'cancelled'; x.cancelledAt = at; x.cancelledBy = name; logIn(X, at, '↩ ' + R.zip + ': cancelled — nothing is deleted', name); });
    try { await D.todo.done(todoId(runId), 'cancelled — nothing deleted', name); } catch (e) {}
    return { ok: true };
  }
  /* ── restore ── */
  async function stubs(){ const out = []; for (const k of Object.keys(L.runs)) { if (L.runs[k].state !== 'removed') continue; arr(obj(await D.kvGet(RKEY(k))).items).forEach(function(it){ if (it.removed) out.push(Object.assign({ runId: k }, it)); }); } return out; }
  async function stubFor(rid, key, id){ const F = obj(await D.kvGet(RKEY(rid))); return arr(F.items).find(function(it){ return it.removed && it.key === key && it.id === id; }) || null; }
  async function markStub(rid, key, id, patch){ await D.kvCas(RKEY(rid), function(v){ const G = obj(v); G.items = arr(G.items).map(function(it){ return it.key === key && it.id === id ? Object.assign({}, it, patch) : it; }); return G; }); }
  async function putRecord(key, rec){
    await D.kvCas(TOMB, function(v){ const t = obj(v), k = key + ':' + s(rec.id); if (!t[k]) return undefined; delete t[k]; return t; });
    await D.listUpdate(key, function(l){ if (l.some(function(x){ return x && s(x.id) === s(rec.id); })) return null; return { list: l.concat([rec]), check: function(a2){ return a2.some(function(x){ return x && s(x.id) === s(rec.id); }); } }; });
  }
  if (a === 'find') {   /* which stub is this SHA-256? (a picked file, or each entry of a picked ZIP) */
    const want = {}; [].concat(b.sha || []).map(low).filter(function(x){ return /^[0-9a-f]{64}$/.test(x); }).slice(0, 2000).forEach(function(x){ want[x] = 1; });
    const hits = (await stubs()).filter(function(st){ return want[st.recSha] || want[st.fileSha]; }).map(function(st){ return { runId: st.runId, key: st.key, kind: st.kind, id: st.id, name: st.name, day: st.day, zip: st.zip, recSha: st.recSha, fileSha: st.fileSha || '', recordBack: !!st.restored, fileBack: !!st.fileRestored, hasFile: !!st.fileSha }; });
    return { ok: true, hits: hits };
  }
  if (a === 'restore-rec') {   /* the record JSON from the ZIP — its SHA-256 must be the stub's */
    const st = await stubFor(runId, s(b.key), s(b.id)); if (!st) return { ok: false, error: 'That item is not in a deleted archive file.' };
    const text = String(b.text == null ? '' : b.text);
    if (sha256(text) !== st.recSha) return { ok: false, refused: true, error: 'This is not the archived record — its SHA-256 does not match.' };
    let rec; try { rec = JSON.parse(text); } catch (e) { return { ok: false, error: 'The record does not read.' }; }
    if (s(rec.id) !== st.id) return { ok: false, refused: true, error: 'The record id does not match.' };
    rec = CORE.backArchived(rec, at, st.zip);
    await putRecord(st.key, rec);
    await markStub(runId, st.key, st.id, { restored: at, restoredBy: name });
    await update(D, function(X){ logIn(X, at, '↩ restored ' + st.name + ' (' + st.key + ') from ' + st.zip + ' — SHA-256 matches; it stays archived', name); });
    return { ok: true, key: st.key, rec: rec };
  }
  if (a === 'restore-sign' || a === 'restore-done') {   /* a file from the ZIP — its SHA-256 must be the stub's */
    const st = await stubFor(runId, s(b.key), s(b.id)); if (!st || !st.fileSha) return { ok: false, error: 'That file is not in a deleted archive file.' };
    if (a === 'restore-sign' && low(b.sha256) !== st.fileSha) return { ok: false, refused: true, error: 'This is not the archived file — its SHA-256 does not match. Pick it from ' + st.zip + '.' };
    const m = /^sb:([^/]+)\/(.+)$/.exec(s(st.ref)); if (!m) return { ok: false, error: 'No stored file on that item.' };
    if (a === 'restore-sign') { const cur = await D.storage.get(m[1], m[2]); if (cur && sha256(cur) === st.fileSha) return { ok: true, inStorage: true }; return { ok: true, url: await D.storage.signUpload(m[1], m[2]) }; }
    const back = await D.storage.get(m[1], m[2]);
    if (!back || sha256(back) !== st.fileSha) { if (back) { try { await D.storage.del(m[1], [m[2]]); } catch (e) {} } return { ok: false, refused: true, error: 'The uploaded file does not match the archived SHA-256 — it was not kept.' }; }
    let rec = null;
    if (!st.restored) { rec = CORE.bareRecord(st, at); await putRecord(st.key, rec); }   /* a lone file: its record comes back too (archived) */
    await markStub(runId, st.key, st.id, Object.assign({ fileRestored: at }, st.restored ? {} : { restored: at, restoredBy: name, bare: true }));
    await update(D, function(X){ logIn(X, at, '↩ restored the file of ' + st.name + ' from ' + st.zip + ' — SHA-256 matches', name); });
    return { ok: true, key: st.key, rec: rec };
  }
  return { code: 400, ok: false, error: 'Unknown action' };
}

module.exports = { KEY, RKEY, realDeps, tick, act, isOwner, ownerEmails, centralDay, _t: { sha256, removeRun } };
