<script id="gc-patch-estsync">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   patch ESTSYNC (12/11): a Pipeline job made from an estimate showed one price on its page and another on Projects.
   WHAT HAPPENED (live data, read-only): an estimating job, no contract. Its linked estimate was saved again (a later version,
   a higher total). The job page's "Bid / Estimate #…" tile reads the job's live estimate (_gcJobBid → its totalCharge) and
   showed the new total; the Projects list read the job's stored estValue / estimateFrom.amount first — stamped by ESTPIPE
   when it made the job from an earlier version, never refreshed — and showed the old one.
   NOW
     1. The Projects list's "Est. $X" (PROJCLEAN) and the estimate it opens come from the same lookup as the job page:
        _gcJobBid(p) (the chosen / linked live estimate's total) first; the stored estValue only when no estimate is found.
        AUTOSTAGE's price() (the "Contract / Bid" tile, the Financial Summary) reads in the same order.
     2. A person saves a linked estimate with a new total → a job with NO signed contract (no contract amount, no
        contractSignedAt, no signature, not counted as a contract, not an admin's "signed") takes the new total as its estValue
        and estimateFrom.amount — through _gcxPatchJob (the _fe stamp: by the person saving) with a contractLog entry
        (how 'estimate', ↩ Undo like CONTRACTAMT's). A job with a signed contract, a typed estimate, a lost / archived job,
        or a job whose page shows another estimate is never touched. Only on the computer of the person who saved (a tap or
        key in the last 15 s); a sync from another computer only updates what this page knows. No timer.
   API: window._gcEstSync = { bid, amount, plan, sync, stats }
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W){
'use strict';
if (W._gcEstSync) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC ESTSYNC]', e && e.message || e); } catch (x) {} }
function money(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function projById(id){ id = s(id); if (!id) return null; return projects().filter(function(p){ return s(p.id) === id; })[0] || null; }
var PIPE = /^(lead|new|bidding|estimating|estimate|proposal|pending|prospect)$/i, DEAD = /^(lost|dead|cancel+ed|cancel|archived|deleted|declined|void)$/i;
function stOf(p){ return low(p && (p.status || p.stage || p.jobStatus)); }
function estTotal(e){ return r2(num(e && e.totalCharge) || num(e && e.quoteTotal) || num(e && e.total)); }
function estAt(e){ return s(e && (e.savedAt || e.updatedAt || e.date || e.createdAt)); }
var STATS = { synced: 0, skipped: {}, lastAt: '', last: null };
function skip(why){ STATS.skipped[why] = (STATS.skipped[why] || 0) + 1; return null; }

/* ── 1. the job page's estimate lookup, kept for a moment per job (the Projects list asks once per row) ── */
var MEMO = {};
function bid(p){
  if (!p || typeof W._gcJobBid !== 'function') return null;
  var k = s(p.id), c = MEMO[k], now = Date.now(), a = crm().estimates, b = W._gcEstimatesState;
  if (c && c.p === p && c.a === a && c.b === b && c.f === W._gcJobBid && now - c.t < 1500) return c.v;
  var v = null; try { v = W._gcJobBid(p); } catch (e) { warn(e); }
  MEMO[k] = { p: p, a: a, b: b, f: W._gcJobBid, t: now, v: v };
  return v;
}
function amount(p){ var b = bid(p); return b && num(b.amount) > 0 ? r2(b.amount) : r2(p && p.estValue); }

/* ── 2. a person's save of a linked estimate with a new total ── */
function signedJob(p){
  if (num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount) > 0) return 'contract amount';
  if (s(p.contractSignedAt)) return 'contract signed';
  if (p.contractOverride && low(p.contractOverride.state) === 'signed') return 'signed (admin)';
  try { if (typeof W._gcCountsAsContract === 'function' && W._gcCountsAsContract(p)) return 'counted as contract'; } catch (e) {}
  try { if (W._gcAutoStage && W._gcAutoStage.signed && W._gcAutoStage.signed(p)) return 'signed'; } catch (e) {}
  try { if (W._gcAutoStage && W._gcAutoStage.signedEst && W._gcAutoStage.signedEst(p)) return 'signed estimate'; } catch (e) {}
  return '';
}
function jobsOf(e){
  var id = s(e.id), pid = s(e.pid), out = [];
  projects().forEach(function(p){
    if (s(p.id) === pid) { out.push(p); return; }
    var ef = p.estimateFrom || {};
    if (s(p.estimateId) === id || s(ef.estId) === id || (Array.isArray(p.estimateIds) && p.estimateIds.map(s).indexOf(id) >= 0)) out.push(p);
  });
  return out;
}
/* what a save of `e` does to job `p` (pure): null, or { amount, patch-ready facts } */
function plan(p, e){
  if (!p || !e) return null;
  var t = estTotal(e); if (!(t > 0)) return skip('no total');
  if (e._isDraft === true || e.isTemplate === true) return skip('draft');
  if (p.deleted === true || p._deleted === true || p.archived === true || DEAD.test(stOf(p))) return skip('job gone');
  if (!PIPE.test(stOf(p))) return skip('not a pipeline job');
  var sg = signedJob(p); if (sg) return skip(sg);
  if (p._fe && p._fe.estValue && !p.estimateFrom) return skip('typed estimate');
  if (Math.abs(num(p.estValue) - t) < 0.01 && Math.abs(num((p.estimateFrom || {}).amount) - t) < 0.01) return skip('same');
  if (s(e.id) && s((p.estimateFrom || {}).estId) === s(e.id) && Math.abs(num((p.estimateFrom || {}).amount) - t) < 0.01) return skip('stamp same');   /* patch ESTSTAMP */
  var b = bid(p), id = s(e.id);
  var mine = b && s(b.id) === id;
  /* the page's list not caught up with this save yet: a newer version of the job's own estimate, nobody picked another one */
  if (!mine && b && s(e.pid) === s(p.id) && !b.chosen && estAt(e) > s(b.at)) mine = true;
  if (!mine && !b && s(e.pid) === s(p.id)) mine = true;
  if (!mine) return skip('the job shows another estimate');
  return { pid: s(p.id), amount: t, estId: id, num: s(e.num || e.po), name: s(e.name), estAt: estAt(e) };
}
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){
  var e = myEmail(), u = arr(crm().users).filter(function(x){ return e && low(x.email) === e; })[0];
  if (u && s(u.name)) return s(u.name);
  try { return s(W.localStorage.getItem('grayco_user')) || e; } catch (x) { return e; }
}
var BUSY = {};
function write(x){
  var p = projById(x.pid); if (!p || typeof W._gcxPatchJob !== 'function' || BUSY[x.pid]) return Promise.resolve(false);
  var at = nowIso(), by = myName() || 'CRM', file = 'estimate ' + (x.num ? '#' + x.num : (x.name || x.estId));
  var ent = { id: 'cl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: at, by: by, how: 'estimate', why: 'estimate saved with a new total',
    src: { kind: 'estimate', file: file, docId: '', estId: x.estId, rid: '', amount: x.amount, signedAt: '', signedBy: '' },
    was: { contract: num(p.contract) || 0, status: s(p.status), estValue: num(p.estValue) || 0, contractFrom: p.contractFrom || null, contractSignedAt: s(p.contractSignedAt), soldAt: s(p.soldAt), contractStatus: s(p.contractStatus) },
    now: { estValue: x.amount } };
  var patch = {
    estValue: x.amount,
    estimateFrom: Object.assign({}, p.estimateFrom || {}, { file: file, estId: x.estId, amount: x.amount, at: at, estAt: x.estAt || at, by: by }),
    contractLog: arr(p.contractLog).slice(-40).concat([ent])
  };
  BUSY[x.pid] = 1;
  return Promise.resolve(W._gcxPatchJob(x.pid, patch, 'Estimate ' + money(x.amount) + ' (estimate saved)')).then(function(ok){
    delete BUSY[x.pid];
    if (ok) { STATS.synced++; STATS.lastAt = at; STATS.last = { pid: x.pid, from: ent.was.estValue, to: x.amount, by: by }; }
    return !!ok;
  }, function(e){ delete BUSY[x.pid]; warn(e); return false; });
}

/* the totals this page last knew per estimate: a save is "a new total" only against these */
var LAST = null, SYNCING = 0;
function listNow(){ var a = arr(crm().estimates); return a.length ? a : arr(W._gcEstimatesState); }
function seed(){ if (LAST) return; LAST = {}; listNow().forEach(function(e){ if (s(e.id)) LAST[s(e.id)] = estTotal(e); }); }
function absorb(v){ seed(); arr(v).forEach(function(e){ if (s(e.id)) LAST[s(e.id)] = estTotal(e); }); }
function person(){ return Date.now() - (+W.__GC_LAST_INPUT__ || 0) < 15000 || Date.now() - (+W.__GC_LAST_INPUT_AT__ || 0) < 2000; }
function changed(v){
  seed();
  var out = [];
  arr(v).forEach(function(e){ var id = s(e.id); if (!id) return; var t = estTotal(e); if (!(id in LAST) || Math.abs(LAST[id] - t) >= 0.01) out.push(e); LAST[id] = t; });
  return out;
}
function sync(v){
  var es = changed(v), done = [];
  es.forEach(function(e){ jobsOf(e).forEach(function(p){ var x = plan(p, e); if (x) done.push(write(x)); }); });
  return Promise.all(done);
}
function onSave(k, v){
  if (k !== 'estimates' || !Array.isArray(v)) return;
  if (SYNCING || !person()) { absorb(v); return; }
  try { sync(v); } catch (e) { warn(e); }
}
function wrap(name, isSync){
  var f = W[name]; if (typeof f !== 'function') return false; if (f.__gcES) return true;
  var w = isSync
    ? function(k, v){ SYNCING++; try { return f.apply(this, arguments); } finally { SYNCING--; try { if (k === 'estimates') absorb(v); } catch (e) {} } }
    : function(k, v){ try { onSave(k, v); } catch (e) { warn(e); } return f.apply(this, arguments); };
  try { Object.keys(f).forEach(function(x){ if (!(x in w)) w[x] = f[x]; }); } catch (e) {}
  w.__gcES = 1; W[name] = w; return true;
}
var BOOT = { n: 0 };
function boot(){
  BOOT.n++;
  var ok = [wrap('_gcApplySync', true), wrap('idbSet', false), wrap('_supaUpsert', false)].every(Boolean);
  if (listNow().length) seed();
  if ((!ok || !LAST) && BOOT.n < 120) ST.call(W, boot, 1000);   /* local only: waits for the CRM to load; no cloud request */
}
W._gcEstSync = { bid: bid, amount: amount, plan: plan, sync: sync, signedJob: signedJob,
  stats: function(){ return JSON.parse(JSON.stringify(STATS)); } };
ST.call(W, boot, 400);
try { console.log('[GC] One estimate price on the job page and Projects; a saved estimate refreshes an unsigned job (patch ESTSYNC) — _gcEstSync.stats()'); } catch (e) {}
})(window);
</script>
