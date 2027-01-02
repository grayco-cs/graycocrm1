/* ============================================================================
   GrayCo — COST CODES (patch COSTCODES): budget vs committed vs actual by cost code, with an early warning.
   · 🏷 The cost-code list: CSI-style divisions, seeded with a standard list (codes and names only — no prices). ONE gc_kv key
     "gc_cost_codes" (the list + the warning threshold, default 90 %, + the "spent ahead of complete" margin, default 10 points).
     Admins add / rename / archive (never delete) and set the numbers; everyone allowed in reads it. docs/costcodes.sql makes the
     key admin-written in the database too (until it is run, the page itself only lets an admin save).
   · 💲 Cost codes on every job (🧰 Job tools): Budget (the sold estimate's line cost + approved change orders' cost budget) vs
     Committed (awarded sub contracts + material POs) vs Actual (the job's real spend: bills, receipts, sub bills, labor rows —
     the same rows as the job's "Spent") vs Remaining, by code, with % used. Assign a code to each estimate line, change order,
     sub contract / PO and cost on the "Assign" tab; anything without one is in "Unassigned" — nothing disappears. Existing
     records keep working untouched (no code = Unassigned). The picks are kept on the job (job.ccMap, job.ccCoCost,
     job.ccBudgetEstId) — no estimate, bill, change order or sub record is rewritten.
   · Early warning: a code turns AMBER at the threshold or when % spent runs ahead of the job's % complete, RED over budget;
     the 🧰 Job tools button carries the red / amber badge; 💎 → "💲 Jobs over budget" lists them company-wide.
   · Who: admins, owners and the office (they already see the company's costs) on every job; a PM, APM or estimator only on the
     jobs they can open (the CRM's own rule, window._gcCanSeeProject). Crew, subs and customers never — nothing here reaches
     a portal. Time-clock labor $ comes from one read-only server function (costcodes-labor) that never returns a pay rate.
   · ⬇ CSV of a job's report and of the over-budget list. QuickBooks is only READ (a synced bill's class / account that starts
     with a code on the list counts as its code); nothing is written to QuickBooks.
   No timer, no polling: the list is read from the cloud when a cost-code screen is opened (at most once a minute).
   No alert / confirm / prompt. Console: _gcCostCodes.state(), .report(pid), .open(pid), .openList(), .openCodes()
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_COSTCODES__) return; W.__GC_PATCH_COSTCODES__ = true;
var D = W.document, C = W._gcCostCodesCore; if (!C) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ if (n == null) return '—'; n = Math.round(num(n) * 100) / 100; return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function money0(n){ n = Math.round(num(n)); return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US'); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC COSTCODES]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
var KEY = 'gc_cost_codes', LSK = 'gc_cost_codes_seen';

/* ── who (roles only, never a name) ── */
function meU(){ try { var m = W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null); if (m) return m; } catch (e) {} return {}; }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} return s(meU().role); }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function isAdmin(){
  if (vas()) return /^(admin|owner)$/i.test(role());
  try { var a = W.__GC_SEC2 && W.__GC_SEC2.access && W.__GC_SEC2.access(); if (a && a.known) return !!a.admin; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  return /^(admin|owner)$/i.test(role());
}
function isOwner(){ var u = meU(); return low(u.payType) === 'owner' || /owner/i.test(role()); }
function isOffice(){ if (vas()) return /office/i.test(role()); try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} return /office|bookkeep|account/i.test(role()); }
var JOB_ROLES = /project manager|\bpm\b|\bapm\b|assistant p|estimator/i;
/* everything (all jobs, the company list): admins, owners, the office · a PM / APM / estimator: the jobs they can open */
function seesAll(){ return isAdmin() || isOwner() || isOffice(); }
function allowed(){ return seesAll() || JOB_ROLES.test(role()); }
function canJob(p){
  if (!p || !allowed()) return false;
  if (seesAll()) return true;
  var u = meU(), n = low(u.name);
  if (n && [p.pm, p.apm, p.assistantPm, p.estimator].some(function(x){ return low(x) === n; })) return true;
  if (!n) return false;
  if (Array.isArray(p.extraAccess) && p.extraAccess.some(function(x){ return low(x) === n; })) return true;
  try { if (typeof W._gcCanSeeProject === 'function') return !!W._gcCanSeeProject(u, p); } catch (e) {}   /* the CRM's own "jobs I can open" rule */
  return false;
}

/* ── the list (gc_kv "gc_cost_codes") — the ROLEADMIN / BIDFULL cloud-row pattern ── */
function creds(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: k }; }
function hdr(c, extra){ var h = { 'Content-Type': 'application/json' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; } return Object.assign(h, extra || {}); }
function readRow(key){
  var c = creds();
  try {
    return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value,updated_at', { headers: hdr(c), cache: 'no-store' })
      .then(function(r){ if (!r || !r.ok) return { ok: false }; return r.json().then(function(rows){
        if (!Array.isArray(rows)) return { ok: false };
        if (!rows.length) return { ok: true, exists: false, value: null, at: '' };
        var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return { ok: false }; } }
        return { ok: true, exists: true, value: v, at: s(rows[0].updated_at) };
      }); }).catch(function(){ return { ok: false }; });
  } catch (e) { return Promise.resolve({ ok: false }); }
}
function writeRow(key, doc, base){
  var c = creds(), at = nowIso();
  function rep(r){ if (!r) return false; if (!r.ok) return r.status === 409 ? 'conflict' : false;
    return r.text().then(function(t){ var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } return Array.isArray(j) && !j.length ? 'conflict' : true; }, function(){ return true; }); }
  function upsert(){ return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=merge-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: doc, updated_at: at }), cache: 'no-store' }).then(rep, function(){ return false; }); }
  try {
    if (!base.exists) return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: doc, updated_at: at }), cache: 'no-store' }).then(rep, function(){ return false; });
    var u = c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + (base.at ? '&updated_at=eq.' + encodeURIComponent(base.at) : '');
    return W.fetch(u, { method: 'PATCH', headers: hdr(c, { Prefer: 'return=representation' }), body: JSON.stringify({ value: doc, updated_at: at }), cache: 'no-store' })
      .then(function(r){ if (r && !r.ok && r.status === 400) return upsert(); return rep(r); }, function(){ return false; });
  } catch (e) { return Promise.resolve(false); }
}
var LS = { doc: null, base: { exists: false, at: '' }, at: 0, loading: null, cloud: false };
try { var seen = JSON.parse(localStorage.getItem(LSK) || 'null'); if (seen && Array.isArray(seen.codes)) LS.doc = C.cleanDoc(seen); } catch (e) {}
if (!LS.doc) LS.doc = C.seedDoc();
function doc(){ return LS.doc; }
function load(force){
  if (LS.loading) return LS.loading;
  if (!force && LS.at && Date.now() - LS.at < 60000) return Promise.resolve(LS.doc);
  LS.loading = readRow(KEY).then(function(r){
    LS.loading = null; LS.at = Date.now();
    if (!r || !r.ok) return LS.doc;
    LS.cloud = true; LS.base = { exists: !!r.exists, at: s(r.at) };
    LS.doc = r.exists ? C.cleanDoc(r.value) : C.seedDoc();
    try { localStorage.setItem(LSK, JSON.stringify(LS.doc)); } catch (e) {}
    return LS.doc;
  }, function(e){ LS.loading = null; warn(e); return LS.doc; });
  return LS.loading;
}
function saveDoc(next){
  if (!isAdmin()) return Promise.resolve({ ok: false, error: 'Only an admin can change the cost-code list.' });
  var d = C.cleanDoc(next); d.seeded = false; d.updatedAt = nowIso(); d.by = s(meU().name);
  return writeRow(KEY, d, LS.base).then(function(r){
    if (r === true) { LS.doc = d; LS.base = { exists: true, at: d.updatedAt }; LS.at = 0; try { localStorage.setItem(LSK, JSON.stringify(d)); } catch (e) {} repaintBars(); return { ok: true }; }
    if (r === 'conflict') return load(true).then(function(){ return { ok: false, error: 'Someone else changed the list a moment ago — it was reloaded. Make your change again.' }; });
    return { ok: false, error: 'Not saved — the cloud did not take it (if docs/costcodes.sql was run, only an admin may save). Try again.' };
  });
}

/* ── saves on the job (the ACCTJOB pattern: the CRM's own list + its single job writer) ── */
var MINE = {};
function proj(pid){
  var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0] || null, m = MINE[s(pid)];
  if (m && (!p || s(m.savedAt) > s(p.savedAt || p.updatedAt))) { if (Date.now() - m.__at < 120e3) return m; delete MINE[s(pid)]; }
  return p;
}
function manual(what){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(what); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function push(){ try { if (W._gcPushAll) later(function(){ try { W._gcPushAll(); } catch (e) {} }, 300); } catch (e) {} }
function saveJob(pid, fn, what){
  if (typeof W._setProjects !== 'function') return false;
  manual(what || 'cost codes');
  var before = proj(pid), b0 = before ? JSON.parse(JSON.stringify(before)) : null;
  var put = function(prev){ return Array.isArray(prev) ? prev.map(function(x){ if (!x || s(x.id) !== s(pid)) return x; var q = fn(JSON.parse(JSON.stringify(x))); if (!q) return x; q.updatedAt = q.savedAt = nowIso(); return q; }) : prev; };
  try { W._setProjects(put); } catch (e) { return false; }
  try {
    var list0 = Array.isArray(crm().projects) ? crm().projects : null;
    if (before && list0 && list0.indexOf(before) < 0) list0 = list0.map(function(x){ return x && s(x.id) === s(pid) ? before : x; });
    if (list0) { var next = put(list0); crm().projects = next; var q = next.filter(function(x){ return x && s(x.id) === s(pid); })[0]; if (q && q !== before) { Object.defineProperty(q, '__at', { value: Date.now(), enumerable: false }); MINE[s(pid)] = q; } }
  } catch (e) {}
  try {
    var after = MINE[s(pid)] || proj(pid), keys = [];
    if (b0 && after) ['ccMap', 'ccCoCost', 'ccBudgetEstId', 'ccLog'].forEach(function(k){ if (JSON.stringify(after[k]) !== JSON.stringify(b0[k])) keys.push(k); });
    if (keys.length && W._gcAut && W._gcAut.saveProject) {
      var vals = {}; keys.forEach(function(k){ vals[k] = after[k] === undefined ? undefined : JSON.parse(JSON.stringify(after[k])); });
      W._gcAut.saveProject(pid, function(q){ keys.forEach(function(k){ if (vals[k] === undefined) delete q[k]; else q[k] = JSON.parse(JSON.stringify(vals[k])); }); });
    } else push();
  } catch (e) { push(); }
  return true;
}

/* ── the report for a job, from the CRM's own lists and rules ── */
function expenses(){ try { if (typeof W.__GC_LIVE === 'function') return arr(W.__GC_LIVE('expenses', crm().expenses || [])); } catch (e) {} return arr(crm().expenses); }
function estimates(){ var seen = {}, out = []; arr(W._gcEstimatesState).concat(arr(crm().estimates)).forEach(function(e){ var k = s(e.id); if (k && seen[k]) return; if (k) seen[k] = 1; out.push(e); }); return out; }   /* the builder's live list first (window._gcEstimatesState), then _crm.estimates */
function changeOrders(){ var c = crm(), seen = {}; return arr(c.changeOrders).concat(arr(c.cos)).filter(function(x){ var k = s(x.id) || JSON.stringify(x); if (seen[k]) return false; seen[k] = 1; return true; }); }
/* ── time-clock labor: worked out by the server (netlify/functions/costcodes-labor) at each person's own pay rate.
   The page gets $ and hours per job / code and hours per time segment — never a rate. Read when a cost-code screen is
   opened or a labor code is picked (at most once a minute otherwise); no timer. ── */
var LAB = { jobs: {}, at: {}, allAt: 0, loading: null, err: '', asked: false };
function token(){ try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.token && W.__GC_AUTH__.token()); } catch (e) { return ''; } }
function labMap(pids){
  var m = {}; projects().forEach(function(p){ if (pids && pids.indexOf(s(p.id)) < 0) return; var cc = proj(p.id) || p, x = cc.ccMap; if (!x || typeof x !== 'object') return;
    Object.keys(x).forEach(function(k){ if (/^lab:/.test(k)) { (m[s(p.id)] = m[s(p.id)] || {})[k] = x[k]; } }); });
  return m;
}
function fetchLabor(pids, force){
  if (!allowed()) return Promise.resolve(false);
  var now = Date.now();
  if (!force) { if (pids ? pids.every(function(p){ return LAB.at[p] && now - LAB.at[p] < 60000; }) : (LAB.allAt && now - LAB.allAt < 60000)) return Promise.resolve(true); }
  if (LAB.loading && !force) return LAB.loading;
  LAB.asked = true;
  var h = { 'Content-Type': 'application/json' }, tk = token(); if (tk) h.Authorization = 'Bearer ' + tk;
  var body = { map: labMap(pids) }; if (pids) body.pids = pids;
  var pr = Promise.resolve().then(function(){ return W.fetch('/.netlify/functions/costcodes-labor', { method: 'POST', headers: h, body: JSON.stringify(body), cache: 'no-store' }); })
    .then(function(r){
      if (!r) throw new Error('no answer');
      return r.json().catch(function(){ return null; }).then(function(j){
        if (!r.ok || !j || !j.ok) { LAB.err = r.status === 404 ? 'the labor server function is not on this site yet' : (j && j.error) || ('the server said ' + r.status); return false; }
        var t2 = Date.now(), got = j.jobs && typeof j.jobs === 'object' ? j.jobs : {};
        if (pids) pids.forEach(function(p){ LAB.jobs[p] = got[p] || null; LAB.at[p] = t2; });
        else { LAB.jobs = {}; Object.keys(got).forEach(function(p){ LAB.jobs[p] = got[p]; LAB.at[p] = t2; }); LAB.allAt = t2; }
        LAB.err = ''; return true;
      });
    }).catch(function(e){ LAB.err = 'no connection (' + s(e && e.message || e) + ')'; return false; })
    .then(function(v){ if (LAB.loading === pr) LAB.loading = null; return v; });
  LAB.loading = pr;
  return pr;
}
function report(pid){
  var p = proj(pid); if (!p) return null;
  return C.report(p, { estimates: estimates(), changeOrders: changeOrders(), coWaits: W._gcCoUnsigned, expenses: expenses(), labor: LAB.jobs[s(pid)] || null, showPayroll: JV.showPay === true && isAdmin(),
    isSpend: typeof W._gcIsSpend === 'function' ? W._gcIsSpend : null, costs: typeof W._gcJobCostRows === 'function' ? W._gcJobCostRows(pid) : null,   /* patch ONECOST */
    normalize: typeof W._gcNormalizeEstLines === 'function' ? W._gcNormalizeEstLines : null }, doc());
}
var DEAD = /lost|cancel|dead|declin|deleted|void|archiv/i, PIPE = /^(bidding|estimating|estimate|estimate sent|lead|draft|proposal)$/i, DONE = /^(completed?|closed|done|finished|paid)$/i;
function realJob(p){
  if (!p || p.deleted === true || p._deleted === true || p.archived === true || DEAD.test(low(p.status))) return false;
  try { if (typeof W._gcJobCounts === 'function') return !!W._gcJobCounts(p); } catch (e) {}
  return !PIPE.test(low(p.status));
}

/* ── look ── */
function css(){
  if (D.getElementById('gccc-css')) return;
  var st = D.createElement('style'); st.id = 'gccc-css';
  st.textContent = [
    '.gccc-ov{position:fixed;inset:0;z-index:2147483600;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;font-family:Inter,Arial,sans-serif;color:#111827}',
    '.gccc-box{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.25);width:100%;max-width:1180px;padding:18px 20px 22px;box-sizing:border-box}',
    '.gccc-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.gccc-hd h2{font-size:18px;margin:0;flex:1 1 auto;min-width:0}',
    '.gccc-btn{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:7px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;white-space:nowrap}',
    '.gccc-btn:hover{background:#f9fafb}.gccc-btn.pri{background:#15803d;border-color:#15803d;color:#fff}.gccc-btn[disabled]{opacity:.5;cursor:default}',
    '.gccc-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px;border-bottom:1px solid #e5e7eb}.gccc-tab{border:none;background:none;padding:8px 12px;font:600 13px Inter,Arial,sans-serif;color:#4b5563;cursor:pointer;border-bottom:2px solid transparent}',
    '.gccc-tab.on{color:#111827;border-bottom-color:#d4a017}',
    '.gccc-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:0 0 12px}.gccc-k{border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px}.gccc-k small{display:block;color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.gccc-k b{font-size:16px}',
    '.gccc-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #e5e7eb;border-radius:10px}',
    '.gccc-t{width:100%;border-collapse:collapse;font-size:13px}.gccc-t th{background:#f9fafb;color:#4b5563;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.04em;padding:8px;white-space:nowrap;border-bottom:1px solid #e5e7eb}',
    '.gccc-t td{padding:7px 8px;border-bottom:1px solid #f1f5f9;vertical-align:top}.gccc-t td.n,.gccc-t th.n{text-align:right;white-space:nowrap}.gccc-t tr.tot td{font-weight:800;background:#f9fafb}',
    '.gccc-t tr.un td{background:#fffbeb}.gccc-t tr.red td:first-child{box-shadow:inset 3px 0 #dc2626}.gccc-t tr.amber td:first-child{box-shadow:inset 3px 0 #d97706}',
    '.gccc-bar i.un{background:#9ca3af}.gccc-bar{height:6px;background:#f1f5f9;border-radius:4px;min-width:60px;margin-top:4px;overflow:hidden}.gccc-bar i{display:block;height:100%;background:#16a34a}.gccc-bar i.amber{background:#d97706}.gccc-bar i.red{background:#dc2626}',
    '.gccc-chip{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800;margin-left:6px;vertical-align:middle;white-space:nowrap}',
    '.gccc-chip.red{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5}.gccc-chip.amber{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}.gccc-chip.ok{background:#dcfce7;color:#166534;border:1px solid #86efac}.gccc-chip.mut{background:#f3f4f6;color:#4b5563;border:1px solid #e5e7eb}',
    '.gccc-note{background:#fffbeb;border:1px solid #fcd34d;color:#78350f;border-radius:10px;padding:8px 10px;font-size:13px;margin:0 0 10px}.gccc-note.info{background:#f0f9ff;border-color:#bae6fd;color:#0c4a6e}',
    '.gccc-sel{max-width:260px;width:100%;padding:5px 6px;border:1px solid #d1d5db;border-radius:7px;font:13px Inter,Arial,sans-serif;background:#fff;color:#111827}.gccc-in{width:110px;padding:5px 6px;border:1px solid #d1d5db;border-radius:7px;font:13px Inter,Arial,sans-serif}',
    '.gccc-g{margin:14px 0 6px;font-weight:800;font-size:14px}.gccc-mut{color:#6b7280;font-size:12px}.gccc-src{color:#6b7280;font-size:11px;margin-left:4px}',
    '.gccc-cards{display:none}.gccc-card{border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:0 0 8px}.gccc-card.red{border-left:4px solid #dc2626}.gccc-card.amber{border-left:4px solid #d97706}.gccc-card .r{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-top:3px}',
    '.gccc-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483646;background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gccc-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}',
    '[data-mkt2="costcodes"] .gccc-chip{margin-left:4px}',
    '@media (max-width:640px){.gccc-ov{padding:0}.gccc-box{border-radius:0;min-height:100vh;padding:calc(14px + env(safe-area-inset-top,0px)) 16px 90px}.gccc-hide-sm{display:none}.gccc-cards{display:block}.gccc-sumtable{display:none}.gccc-sel{max-width:100%}}'
  ].join('\n');
  D.head.appendChild(st);
}
function toast(msg, bad){
  try { var t = D.createElement('div'); t.className = 'gccc-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {}
}
function chip(flag, txt){ return '<span class="gccc-chip ' + (flag || 'mut') + '">' + esc(txt) + '</span>'; }
function flagChip(rep){
  if (!rep) return '';
  if (rep.flag === 'red') return chip('red', '● ' + rep.reds + ' over' + (rep.ambers ? ' · ' + rep.ambers + ' near' : ''));
  if (rep.flag === 'amber') return chip('amber', '● ' + rep.ambers + ' near budget');
  return '';
}
function pctBar(b){ if (b.pctUsed == null) return ''; var w = Math.max(0, Math.min(100, b.pctUsed)); return '<div class="gccc-bar"><i class="' + (b.code ? (b.flag || '') : 'un') + '" style="width:' + w + '%"></i></div>'; }
function download(name, text){
  try { var blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }), u = URL.createObjectURL(blob), a = D.createElement('a'); a.href = u; a.download = name; D.body.appendChild(a); a.click(); later(function(){ try { D.body.removeChild(a); URL.revokeObjectURL(u); } catch (e) {} }, 1500); return true; } catch (e) { warn(e); return false; }
}
function fileName(t){ return s(t).replace(/[^A-Za-z0-9 _-]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'job'; }
function overlay(id){
  css();
  var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gccc-ov'; ov.id = id; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = '<div class="gccc-box"></div>';
  ov.addEventListener('mousedown', function(e){ if (e.target === ov) ov.remove(); });
  D.body.appendChild(ov);
  return ov;
}
function onKey(e){ if (e.key === 'Escape') { var o = D.querySelectorAll('.gccc-ov'); if (o.length) o[o.length - 1].remove(); } }
D.addEventListener('keydown', onKey);

/* ════ the job: 💲 Cost codes ════ */
var JV = { pid: '', tab: 'sum', pend: {}, timer: 0, showPay: false };
function codeOptions(cur){
  var d = doc(), h = '<option value="-">— Unassigned</option>', any = false;
  d.codes.forEach(function(c){ if (c.archived && c.code !== cur) return; if (c.code === cur) any = true; h += '<option value="' + esc(c.code) + '"' + (c.code === cur ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name + (c.archived ? ' (archived)' : '')) + '</option>'; });
  if (cur && !any) h += '<option value="' + esc(cur) + '" selected>' + esc(cur + ' (not on the list)') + '</option>';
  return h;
}
function srcTxt(src){ return src === 'clock-in' ? 'from the schedule' : src === 'person default' ? 'person\'s default' : src === 'quickbooks' ? 'from QuickBooks' : src === 'commitment' ? 'from its sub contract / PO' : src === 'record' ? 'on the record' : src === 'trade' ? 'suggested' : ''; }
function sumHtml(rep){
  var t = rep.total, h = '';
  h += '<div class="gccc-sum">'
    + '<div class="gccc-k"><small>Budget</small><b>' + money0(t.budget) + '</b></div>'
    + '<div class="gccc-k"><small>Committed</small><b>' + money0(t.committed) + '</b>' + (t.open ? '<div class="gccc-mut">' + money0(t.open) + ' not billed yet</div>' : '') + '</div>'
    + '<div class="gccc-k"><small>Actual</small><b>' + money0(t.actual) + '</b></div>'
    + '<div class="gccc-k"><small>Remaining</small><b style="color:' + (t.remaining < 0 ? '#b91c1c' : '#111827') + '">' + money0(t.remaining) + '</b></div>'
    + '<div class="gccc-k"><small>% used</small><b>' + (t.pctUsed == null ? '—' : t.pctUsed + '%') + '</b><div class="gccc-mut">job ' + (rep.pct == null ? '% complete not set' : rep.pct + '% complete') + '</div></div>'
    + '</div>';
  var rows = rep.codes;
  h += '<div class="gccc-wrap gccc-sumtable"><table class="gccc-t"><thead><tr><th>Cost code</th><th class="n">Budget</th><th class="n">Committed</th><th class="n">Actual</th><th class="n">Remaining</th><th class="n">% used</th><th>Warning</th></tr></thead><tbody>';
  if (!rows.length) h += '<tr><td colspan="7" class="gccc-mut" style="padding:14px">Nothing yet — no sold estimate, approved change order, sub contract or cost on this job.</td></tr>';
  rows.forEach(function(b){
    h += '<tr class="' + (b.code ? b.flag : 'un') + '" data-cccode="' + esc(b.code) + '"><td><b>' + esc(b.code || 'Unassigned') + '</b> ' + esc(b.code ? b.name : '— costs with no code') + '</td>'
      + '<td class="n">' + money(b.budget) + '</td><td class="n">' + money(b.committed) + (b.committed && b.open !== b.committed ? '<div class="gccc-mut">' + money(b.open) + ' open</div>' : '') + '</td><td class="n">' + money(b.actual) + '</td>'
      + '<td class="n" style="color:' + (b.remaining < 0 ? '#b91c1c' : 'inherit') + '">' + money(b.remaining) + '</td><td class="n">' + (b.pctUsed == null ? '—' : b.pctUsed + '%') + pctBar(b) + '</td>'
      + '<td>' + (b.flag ? chip(b.flag, b.flag === 'red' ? 'Over' : 'Watch') + ' <span class="gccc-mut">' + esc(b.why) + '</span>' : (b.code ? '' : '<span class="gccc-mut">assign codes on the Assign tab</span>')) + '</td></tr>';
  });
  h += '<tr class="tot"><td>Total</td><td class="n">' + money(t.budget) + '</td><td class="n">' + money(t.committed) + '</td><td class="n">' + money(t.actual) + '</td><td class="n">' + money(t.remaining) + '</td><td class="n">' + (t.pctUsed == null ? '—' : t.pctUsed + '%') + '</td><td></td></tr>';
  h += '</tbody></table></div>';
  /* phone: one card per code */
  h += '<div class="gccc-cards">' + rows.map(function(b){
    return '<div class="gccc-card ' + (b.code ? b.flag : '') + '"><b>' + esc(b.code || 'Unassigned') + '</b> ' + esc(b.code ? b.name : '— costs with no code') + (b.flag ? ' ' + chip(b.flag, b.flag === 'red' ? 'Over' : 'Watch') : '')
      + '<div class="r"><span>Budget</span><b>' + money(b.budget) + '</b></div><div class="r"><span>Committed</span><b>' + money(b.committed) + '</b></div><div class="r"><span>Actual</span><b>' + money(b.actual) + '</b></div>'
      + '<div class="r"><span>Remaining</span><b style="color:' + (b.remaining < 0 ? '#b91c1c' : 'inherit') + '">' + money(b.remaining) + '</b></div><div class="r"><span>% used</span><b>' + (b.pctUsed == null ? '—' : b.pctUsed + '%') + '</b></div>' + pctBar(b)
      + (b.why ? '<div class="gccc-mut" style="margin-top:4px">' + esc(b.why) + '</div>' : '') + '</div>';
  }).join('') + '</div>';
  var sp = null; try { sp = typeof W._gcJobCost === 'function' ? W._gcJobCost(rep.pid).total : typeof W._gcJobSpent === 'function' ? num(W._gcJobSpent(rep.pid)) : null; } catch (e) {}
  h += '<div class="gccc-mut" style="margin-top:8px">Budget = the sold estimate\'s line cost + approved change orders\' cost budget. Committed = awarded sub contracts + material POs. Actual = this job\'s approved costs (bills, receipts, sub bills, labor rows'
    + (sp != null ? ' — the same ' + money(sp) + ' as the job\'s Spent' + (rep.payrollHidden.n && !rep.payrollHidden.shown ? ', less the payroll labor rows counted from the time clock' : '') : '') + ') + time-clock labor (' + (rep.labor ? money(rep.labor.cost) + ', ' + rep.labor.hours + ' h' + (rep.labor.otPremium ? ', incl. ' + money(rep.labor.otPremium) + ' OT premium' : '') : LAB.err ? 'not loaded' : 'loading…') + ', each person at their own pay rate, worked out on the server). % used = (actual + committed not billed yet) ÷ budget. Warning at ' + rep.warnPct + '%, or when % spent runs more than ' + rep.aheadPts + ' points ahead of % complete.</div>';
  return h;
}
function assignHtml(rep, p){
  var h = '', all = { budget: [], committed: [], actual: [] };
  rep.codes.forEach(function(b){ ['budget', 'committed', 'actual'].forEach(function(g){ b.items[g].forEach(function(it){ all[g].push(it); }); }); });
  var ests = estimates().filter(function(e){ return s(e.pid || e.projectId) === s(p.id) && e._isDraft !== true && e.deleted !== true; });
  h += '<div class="gccc-note info"><b>Budget from:</b> ' + (rep.est ? esc(rep.est.name) + ' <span class="gccc-mut">(' + (rep.est.why === 'picked' ? 'picked here' : rep.est.why === 'signed' ? 'the signed estimate' : 'the winning estimate') + ')</span>' : '<b>no sold estimate found</b> — pick the estimate the job was sold on')
    + (ests.length ? ' &nbsp; <select class="gccc-sel" data-ccest="1" aria-label="Estimate the budget comes from"><option value="">' + (rep.est && rep.est.why !== 'picked' ? 'Automatic (' + esc(rep.est.name) + ')' : 'Automatic') + '</option>'
      + ests.map(function(e){ return '<option value="' + esc(e.id) + '"' + (s(p.ccBudgetEstId) === s(e.id) ? ' selected' : '') + '>' + esc((s(e.name || e.title) || 'Estimate') + (s(e.num) ? ' #' + s(e.num) : '') + (s(e.status) ? ' · ' + s(e.status) : '')) + '</option>'; }).join('') + '</select>' : ' <span class="gccc-mut">(this job has no estimate in the CRM)</span>') + '</div>';
  h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 6px"><button type="button" class="gccc-btn" data-ccfill="1" title="Only fills lines that have no code yet, from their trade / category — you can change any of them">✨ Fill blanks from trade</button><span class="gccc-mut" style="align-self:center">Changes save on the job as you pick.</span></div>';
  function sel(it){ return '<select class="gccc-sel" data-cckey="' + esc(it.key) + '" aria-label="Cost code">' + codeOptions(it.code) + '</select>' + (it.src && it.src !== 'person' ? '<span class="gccc-src">' + esc(srcTxt(it.src)) + '</span>' : ''); }
  function group(title, items, cols, rowFn, empty){
    var x = '<div class="gccc-g">' + title + ' <span class="gccc-mut">(' + items.length + ')</span></div>';
    if (!items.length) return x + '<div class="gccc-mut">' + empty + '</div>';
    return x + '<div class="gccc-wrap"><table class="gccc-t"><thead><tr>' + cols + '</tr></thead><tbody>' + items.map(rowFn).join('') + '</tbody></table></div>';
  }
  var lines = all.budget.filter(function(it){ return it.kind === 'Estimate line'; }), cos = all.budget.filter(function(it){ return it.kind === 'Change order'; });
  h += group('📐 Estimate lines', lines, '<th>Line</th><th class="gccc-hide-sm">Trade</th><th class="n">Cost</th><th>Cost code</th>', function(it){
    return '<tr><td>' + esc(it.desc) + '</td><td class="gccc-hide-sm">' + esc(it.cat) + '</td><td class="n">' + (it.noCost ? '<span class="gccc-mut">no cost</span>' : money(it.amt)) + '</td><td>' + sel(it) + '</td></tr>'; }, rep.est ? 'The estimate has no lines.' : 'Pick the sold estimate above.');
  h += group('✍️ Approved change orders', cos, '<th>Change order</th><th class="n">Price</th><th class="n">Cost budget</th><th>Cost code</th>', function(it){
    var v = p.ccCoCost && p.ccCoCost[it.coId] != null ? p.ccCoCost[it.coId] : '';
    return '<tr><td>' + esc(it.desc) + '</td><td class="n">' + money(it.price) + '</td><td class="n"><input class="gccc-in" inputmode="decimal" data-ccco="' + esc(it.coId) + '" value="' + esc(v === '' && it.amt != null ? it.amt : v) + '" placeholder="enter value" aria-label="Cost budget"></td><td>' + sel(it) + '</td></tr>'; }, 'No approved change orders on this job.');
  h += group('🤝 Sub contracts & material POs', all.committed, '<th>Commitment</th><th class="n">Amount</th><th class="n gccc-hide-sm">Billed</th><th>Cost code</th>', function(it){
    return '<tr><td>' + esc(it.kind) + ' — ' + esc(it.desc) + '</td><td class="n">' + (it.needAmt ? '<span class="gccc-mut">enter value on Subs</span>' : money(it.amt)) + '</td><td class="n gccc-hide-sm">' + money(it.billed) + '</td><td>' + sel(it) + '</td></tr>'; }, 'No awarded sub contracts or material POs on this job.');
  var acts = all.actual.filter(function(it){ return !it.timeclock; }).sort(function(a, b){ return s(b.date) < s(a.date) ? -1 : 1; });
  h += group('🧾 Costs (bills, receipts, sub bills, labor)', acts, '<th class="gccc-hide-sm">Date</th><th>Cost</th><th class="n">Amount</th><th>Cost code</th>', function(it){
    return '<tr><td class="gccc-hide-sm">' + esc(it.date) + '</td><td>' + esc(it.kind) + ' — ' + esc(it.desc) + '</td><td class="n">' + money(it.amt) + '</td><td>' + sel(it) + '</td></tr>'; }, 'No approved costs on this job yet.');
  var segs = rep.labor ? rep.labor.segs : [];
  var perDollar = segs.some(function(x){ return x.amt != null; });   /* $ per person: only sent to admins / owners / the office */
  h += group('⏱ Labor from the time clock', segs, '<th>Date</th><th>Person</th><th class="n">Hours</th>' + (perDollar ? '<th class="n">Labor $</th>' : '') + '<th>Cost code</th>', function(it){
    return '<tr><td>' + esc(it.date) + '</td><td>' + esc(it.person) + (it.emergency ? ' <span class="gccc-chip red">🚨 1.5×</span>' : '') + (it.costed ? '' : ' <span class="gccc-mut">(salary — not costed)</span>') + '</td><td class="n">' + esc(it.hours.toFixed(2)) + '</td>'
      + (perDollar ? '<td class="n">' + (it.costed && it.amt != null ? money(it.amt) + (it.ot ? '<div class="gccc-mut">incl. ' + money(it.ot) + ' OT premium</div>' : '') : '—') + '</td>' : '') + '<td>' + sel(it) + '</td></tr>'; },
    LAB.err ? 'Labor could not be loaded: ' + esc(LAB.err) + '.' : rep.labor ? 'No time-clock hours on this job yet. Crew pick the job when they clock in (⏱).' : 'Loading…');
  h += '<div class="gccc-mut" style="margin-top:8px">⏱ Crew pick their job when they clock in and switch jobs during the day. The labor code comes from the day\'s schedule (its trade) or the person\'s default code; change it here. Labor $ is worked out on the server at each person\'s own pay rate — the rate never reaches this screen' + (perDollar ? '' : ', and PMs see hours per person with $ per code only') + '. Weekly overtime (over 40 h) adds an OT premium, shared over the jobs worked that week by hours. Punches with no job stay out of every job.</div>';
  return h;
}
function paintJob(){
  var ov = D.getElementById('gccc-job'); if (!ov) return;
  var p = proj(JV.pid), box = ov.querySelector('.gccc-box');
  if (!p || !canJob(p)) { box.innerHTML = '<div class="gccc-hd"><h2>💲 Cost codes</h2><button type="button" class="gccc-btn" data-ccclose="1">✕ Close</button></div><div class="gccc-note">This job is not open to you.</div>'; return; }
  var rep = report(JV.pid);
  var y = ov.scrollTop;
  box.innerHTML = '<div class="gccc-hd"><h2>💲 Cost codes — ' + esc(p.name || 'Job') + flagChip(rep) + '</h2>'
    + '<button type="button" class="gccc-btn" data-cccsv="job">⬇ CSV</button>' + (seesAll() || JOB_ROLES.test(role()) ? '<button type="button" class="gccc-btn" data-cclist="1">📋 Jobs over budget</button>' : '')
    + '<button type="button" class="gccc-btn" data-cccodes="1">🏷 Code list</button><button type="button" class="gccc-btn" data-ccclose="1">✕ Close</button></div>'
    + rep.notes.map(function(n){ return '<div class="gccc-note">⚠ ' + esc(n) + '</div>'; }).join('')
    + (rep.payrollHidden.n ? '<div class="gccc-note info" data-ccpaynote="1">' + (rep.payrollHidden.shown ? '⚠ ' + rep.payrollHidden.n + ' payroll labor row' + (rep.payrollHidden.n === 1 ? ' is' : 's are') + ' counted as well as the time clock for the same week — check for double counting.' : rep.payrollHidden.n + ' payroll labor row' + (rep.payrollHidden.n === 1 ? '' : 's') + ' hidden — counted from time clock.')
      + (isAdmin() ? ' <button type="button" class="gccc-btn" data-ccpay="1">' + (rep.payrollHidden.shown ? 'Hide them' : 'Show them') + '</button>' : '') + '</div>' : '')
    + (rep.unassigned.n ? '<div class="gccc-note info">' + rep.unassigned.n + ' item' + (rep.unassigned.n === 1 ? '' : 's') + ' (' + money(rep.unassigned.actual) + ' of cost) have no code yet — they are in <b>Unassigned</b>. Give them a code on the Assign tab.</div>' : '')
    + '<div class="gccc-tabs" role="tablist"><button type="button" class="gccc-tab' + (JV.tab === 'sum' ? ' on' : '') + '" data-cctab="sum" role="tab">📊 Budget vs actual</button><button type="button" class="gccc-tab' + (JV.tab === 'asg' ? ' on' : '') + '" data-cctab="asg" role="tab">🏷 Assign codes</button></div>'
    + '<div data-ccbody="1">' + (JV.tab === 'asg' ? assignHtml(rep, p) : sumHtml(rep)) + '</div>';
  ov.scrollTop = y;
}
function open(pid){
  var p = proj(pid);
  if (!allowed()) { toast('Cost codes are for PMs, APMs, estimators, the office and admins.', true); return null; }
  if (p && !canJob(p)) { toast('This job is not open to you.', true); return null; }
  JV.pid = s(pid); JV.tab = JV.tab || 'sum';
  var ov = overlay('gccc-job'); paintJob();
  load().then(function(){ if (ov.isConnected) paintJob(); repaintBars(); });
  fetchLabor([s(pid)]).then(function(){ if (ov.isConnected) paintSoon(); repaintBars(); });
  return ov;
}
/* picks: kept together and written once (a person picking ten codes in a row is one save) */
function stage(fn, lab){
  var pid = JV.pid; if (lab) JV.lab = true; JV.pend[pid] = JV.pend[pid] || []; JV.pend[pid].push(fn);
  if (JV.timer) return; JV.timer = later(flush, 500);
}
function flush(){
  JV.timer = 0;
  Object.keys(JV.pend).forEach(function(pid){
    var fns = JV.pend[pid]; delete JV.pend[pid]; if (!fns || !fns.length) return;
    var p = proj(pid); if (!p || !canJob(p)) return;
    var ok = saveJob(pid, function(q){ q.ccMap = Object.assign({}, q.ccMap || {}); q.ccCoCost = Object.assign({}, q.ccCoCost || {}); fns.forEach(function(f){ f(q); });
      if (!Object.keys(q.ccCoCost).length) delete q.ccCoCost; q.ccLog = arr(q.ccLog).concat([{ at: nowIso(), by: s(meU().name), n: fns.length }]).slice(-40); return q; }, 'cost codes');
    if (!ok) toast('Not saved — the jobs list is not ready yet. Try again in a moment.', true);
  });
  repaintBars(); paintSoon();
  if (JV.lab) { JV.lab = false; var pid0 = JV.pid; fetchLabor([pid0], true).then(function(){ paintSoon(); repaintBars(); }); }
}
/* a person typing in the screen (a cost budget) keeps their box: the screen is redrawn when they leave it */
function paintSoon(){
  var ov = D.getElementById('gccc-job'), a = D.activeElement;
  if (ov && a && ov.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.hasAttribute('data-ccco')) {
    if (!a.__gcccWait) { a.__gcccWait = true; a.addEventListener('blur', function(){ later(paintJob, 0); }, { once: true }); }
    return;
  }
  paintJob();
}
function fill(){
  var rep = report(JV.pid); if (!rep) return;
  var n = 0, d = doc(), map = {};
  rep.codes.forEach(function(b){ ['budget', 'committed', 'actual'].forEach(function(g){ b.items[g].forEach(function(it){ if (it.code || it.timeclock) return; var sg = C.suggest([it.cat, it.desc].join(' '), d); if (sg) { map[it.key] = sg; n++; } }); }); });
  if (!n) { toast('Nothing to fill — no blank line matched a trade on the list.'); return; }
  stage(function(q){ Object.keys(map).forEach(function(k){ q.ccMap[k] = map[k]; }); });
  toast(n + ' blank' + (n === 1 ? '' : 's') + ' filled from the trade — check them and change any that are wrong.');
}

/* ════ 📋 Jobs over budget (company-wide for admins / owners / the office; a PM's own jobs) ════ */
var LV = { done: false };
function listReports(){
  return projects().filter(function(p){ return realJob(p) && canJob(p) && (LV.done || !DONE.test(low(p.status))); })
    .map(function(p){ try { return report(p.id); } catch (e) { warn(e); return null; } }).filter(Boolean);
}
function paintList(){
  var ov = D.getElementById('gccc-list'); if (!ov) return;
  var all = listReports(), flagged = all.filter(function(r){ return r.flag; }).sort(function(a, b){ return (a.flag === b.flag ? 0 : a.flag === 'red' ? -1 : 1) || ((b.total.pctUsed || 0) - (a.total.pctUsed || 0)); });
  var h = '<div class="gccc-hd"><h2>📋 Jobs over budget' + (seesAll() ? '' : ' — your jobs') + ' ' + chip(flagged.length ? 'red' : 'ok', flagged.length + ' flagged') + '</h2>'
    + '<label class="gccc-mut" style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-ccdone="1"' + (LV.done ? ' checked' : '') + '> include finished jobs</label>'
    + '<button type="button" class="gccc-btn" data-cccsv="list">⬇ CSV</button><button type="button" class="gccc-btn" data-cccodes="1">🏷 Code list</button><button type="button" class="gccc-btn" data-ccclose="1">✕ Close</button></div>';
  h += '<div class="gccc-mut" style="margin:0 0 10px">' + all.length + ' job' + (all.length === 1 ? '' : 's') + ' checked. Red = a cost code over its budget (or cost on a code with no budget). Amber = at ' + doc().warnPct + '% of budget, or % spent more than ' + doc().aheadPts + ' points ahead of % complete.</div>';
  if (!flagged.length) h += '<div class="gccc-note info">No job is over budget or near it. 👍</div>';
  else {
    h += '<div class="gccc-wrap gccc-sumtable"><table class="gccc-t"><thead><tr><th>Job</th><th class="gccc-hide-sm">PM</th><th>Warning</th><th class="n">Budget</th><th class="n">Actual + open</th><th class="n">% used</th><th class="n gccc-hide-sm">% complete</th><th></th></tr></thead><tbody>'
      + flagged.map(function(r){
        var worst = r.codes.filter(function(b){ return b.flag; }).slice(0, 3).map(function(b){ return b.code + ' ' + b.name + ': ' + b.why; });
        return '<tr class="' + r.flag + '"><td><b>' + esc(r.name) + '</b><div class="gccc-mut">' + esc(worst.join(' · ')) + '</div></td><td class="gccc-hide-sm">' + esc(r.pm) + '</td><td>' + flagChip(r) + '</td>'
          + '<td class="n">' + money0(r.total.budget) + '</td><td class="n">' + money0(r.total.exposure) + '</td><td class="n">' + (r.total.pctUsed == null ? '—' : r.total.pctUsed + '%') + '</td><td class="n gccc-hide-sm">' + (r.pct == null ? '—' : r.pct + '%') + '</td>'
          + '<td><button type="button" class="gccc-btn" data-ccopen="' + esc(r.pid) + '">Open ›</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    h += '<div class="gccc-cards">' + flagged.map(function(r){
      return '<div class="gccc-card ' + r.flag + '"><b>' + esc(r.name) + '</b> ' + flagChip(r) + '<div class="r"><span>Budget</span><b>' + money0(r.total.budget) + '</b></div><div class="r"><span>Actual + open</span><b>' + money0(r.total.exposure) + '</b></div>'
        + '<div class="r"><span>% used / complete</span><b>' + (r.total.pctUsed == null ? '—' : r.total.pctUsed + '%') + ' / ' + (r.pct == null ? '—' : r.pct + '%') + '</b></div><div style="margin-top:6px"><button type="button" class="gccc-btn" data-ccopen="' + esc(r.pid) + '">Open ›</button></div></div>';
    }).join('') + '</div>';
  }
  ov.querySelector('.gccc-box').innerHTML = h;
  ov.__reps = flagged;
}
function openList(){
  if (!allowed()) { toast('The over-budget list is for PMs, APMs, estimators, the office and admins.', true); return null; }
  var ov = overlay('gccc-list'); paintList();
  load().then(function(){ if (ov.isConnected) paintList(); });
  fetchLabor(null).then(function(){ if (ov.isConnected) paintList(); repaintBars(); });
  return ov;
}

/* ════ 🏷 The cost-code list (admins change it; everyone allowed in reads it) ════ */
var CV = { draft: null, q: '', showArch: false, msg: '', bad: false, busy: false };
function paintCodes(){
  var ov = D.getElementById('gccc-codes'); if (!ov) return;
  var adm = isAdmin(), d = CV.draft || doc(), q = low(CV.q);
  var list = d.codes.filter(function(c){ return (CV.showArch || !c.archived) && (!q || low(c.code + ' ' + c.name).indexOf(q) >= 0); });
  var h = '<div class="gccc-hd"><h2>🏷 Cost codes ' + chip('mut', d.codes.filter(function(c){ return !c.archived; }).length + ' active') + '</h2>'
    + (adm ? '<button type="button" class="gccc-btn pri" data-ccsave="1"' + (CV.draft && !CV.busy ? '' : ' disabled') + '>' + (CV.busy ? 'Saving…' : '💾 Save') + '</button>' : '')
    + '<button type="button" class="gccc-btn" data-ccclose="1">✕ Close</button></div>';
  if (CV.msg) h += '<div class="gccc-note' + (CV.bad ? '' : ' info') + '">' + esc(CV.msg) + '</div>';
  if (d.seeded && !CV.draft) h += '<div class="gccc-note info">This is the standard starting list (CSI-style divisions, codes and names only).' + (adm ? ' Change anything you like, then 💾 Save to make it the company list.' : '') + '</div>';
  if (!adm) h += '<div class="gccc-mut" style="margin:0 0 8px">Only an admin can change the list or the warning settings.</div>';
  h += '<div class="gccc-g">⚠ Early warning</div><div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-size:13px">'
    + '<label>Warn at <input class="gccc-in" style="width:70px" inputmode="numeric" data-ccwarn="1" value="' + esc(d.warnPct) + '"' + (adm ? '' : ' disabled') + '> % of budget used</label>'
    + '<label>…or when % spent is more than <input class="gccc-in" style="width:70px" inputmode="numeric" data-ccahead="1" value="' + esc(d.aheadPts) + '"' + (adm ? '' : ' disabled') + '> points ahead of % complete</label></div>';
  h += '<div class="gccc-g">Codes</div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 8px"><input class="gccc-in" style="width:220px" placeholder="🔎 Search codes" data-ccq="1" value="' + esc(CV.q) + '"><label class="gccc-mut"><input type="checkbox" data-ccarch="1"' + (CV.showArch ? ' checked' : '') + '> show archived</label></div>';
  if (adm) h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px"><input class="gccc-in" style="width:110px" placeholder="09 29 00" data-ccnewc="1" aria-label="New code"><input class="gccc-in" style="width:240px" placeholder="Name" data-ccnewn="1" aria-label="New code name"><button type="button" class="gccc-btn" data-ccadd="1">＋ Add code</button></div>';
  h += '<div class="gccc-wrap"><table class="gccc-t"><thead><tr><th>Code</th><th>Name</th><th class="gccc-hide-sm">Division</th>' + (adm ? '<th></th>' : '') + '</tr></thead><tbody>'
    + list.map(function(c){
      return '<tr' + (c.archived ? ' style="opacity:.55"' : '') + '><td><b>' + esc(c.code) + '</b></td><td>' + (adm ? '<input class="gccc-in" style="width:100%;max-width:320px" data-ccname="' + esc(c.code) + '" value="' + esc(c.name) + '" aria-label="Name">' : esc(c.name)) + (c.archived ? ' <span class="gccc-mut">archived</span>' : '') + '</td>'
        + '<td class="gccc-hide-sm gccc-mut">' + esc(C.divOf(c.code) + ' ' + (C.DIVS[C.divOf(c.code)] || '')) + '</td>'
        + (adm ? '<td><button type="button" class="gccc-btn" data-ccarc="' + esc(c.code) + '">' + (c.archived ? '♻ Restore' : '🗄 Archive') + '</button></td>' : '') + '</tr>';
    }).join('') + (list.length ? '' : '<tr><td colspan="4" class="gccc-mut" style="padding:12px">No code matches.</td></tr>') + '</tbody></table></div>';
  h += '<div class="gccc-mut" style="margin-top:8px">Archived codes stay on the jobs that already use them; they are only taken out of the pick lists.</div>';
  /* each person's default labor code (used for their time-clock hours when the day's schedule has no trade) */
  var ppl = staffPeople(), pd = d.people || {};
  h += '<div class="gccc-g">👷 Default labor code per person <span class="gccc-mut">(time clock)</span></div><div class="gccc-mut" style="margin:0 0 6px">Used for a person\'s clocked hours when the day\'s schedule entry has no trade. A PM can still change the code on any job.</div>';
  h += '<div class="gccc-wrap"><table class="gccc-t"><thead><tr><th>Person</th><th class="gccc-hide-sm">Role</th><th>Default labor code</th></tr></thead><tbody>'
    + ppl.map(function(u){ var cur = pd[low(u.name)] || ''; return '<tr><td>' + esc(u.name) + '</td><td class="gccc-hide-sm gccc-mut">' + esc(u.role) + '</td><td>'
      + (adm ? '<select class="gccc-sel" data-ccperson="' + esc(low(u.name)) + '" aria-label="Default labor code">' + codeOptions(cur).replace('— Unassigned', '— None') + '</select>' : esc(cur ? C.label(d, cur) : '—')) + '</td></tr>'; }).join('')
    + (ppl.length ? '' : '<tr><td colspan="3" class="gccc-mut" style="padding:12px">No people in the CRM yet.</td></tr>') + '</tbody></table></div>';
  var foc = D.activeElement && ov.contains(D.activeElement) ? D.activeElement.getAttribute('data-ccq') : null;
  ov.querySelector('.gccc-box').innerHTML = h;
  if (foc) { var qi = ov.querySelector('[data-ccq]'); if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} } }
}
function staffPeople(){
  var seen = {};
  return arr(crm().users).filter(function(u){ var n = low(u.name); if (!n || seen[n] || u.deleted === true || u.archived === true || u.active === false || /customer|client|^sub|subcontract|vendor/i.test(s(u.role))) return false; seen[n] = 1; return true; })
    .map(function(u){ return { name: s(u.name), role: s(u.role) }; }).sort(function(a, b){ return low(a.name) < low(b.name) ? -1 : 1; }).slice(0, 400);
}
function draft(){ if (!CV.draft) CV.draft = JSON.parse(JSON.stringify(doc())); return CV.draft; }
function openCodes(){
  if (!allowed()) { toast('The cost-code list is for staff who work with job costs.', true); return null; }
  CV.draft = null; CV.msg = ''; CV.bad = false; CV.q = '';
  var ov = overlay('gccc-codes'); paintCodes();
  load(true).then(function(){ if (ov.isConnected && !CV.draft) paintCodes(); });
  return ov;
}

/* ── one click / change listener for all three screens ── */
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('[data-mkt2="costcodes"] button,[data-ccpay],[data-ccclose],[data-cccsv],[data-cclist],[data-cccodes],[data-cctab],[data-ccopen],[data-ccfill],[data-ccsave],[data-ccadd],[data-ccarc],[data-gccc-hub]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  var v, ov = b.closest('.gccc-ov');
  if (b.closest('[data-mkt2="costcodes"]')) { open(b.getAttribute('data-pid')); return; }
  if ((v = b.getAttribute('data-gccc-hub')) != null) { try { if (typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (x) {} if (v === 'list') openList(); else openCodes(); return; }
  if (b.hasAttribute('data-ccclose')) { if (ov) ov.remove(); return; }
  if (b.hasAttribute('data-cclist')) { openList(); return; }
  if (b.hasAttribute('data-cccodes')) { openCodes(); return; }
  if ((v = b.getAttribute('data-ccopen')) != null) { if (ov) ov.remove(); open(v); return; }
  if ((v = b.getAttribute('data-cctab')) != null) { JV.tab = v; paintJob(); return; }
  if (b.hasAttribute('data-ccpay')) { if (isAdmin()) { JV.showPay = !JV.showPay; paintJob(); repaintBars(); } return; }
  if (b.hasAttribute('data-ccfill')) { fill(); return; }
  if ((v = b.getAttribute('data-cccsv')) != null) {
    if (v === 'job') { var r = report(JV.pid); if (r && download('cost-codes-' + fileName(r.name) + '.csv', C.csvJob(r))) toast('⬇ CSV downloaded.'); }
    else { var L = (D.getElementById('gccc-list') || {}).__reps || []; if (download('jobs-over-budget.csv', C.csvList(L))) toast('⬇ CSV downloaded.'); }
    return;
  }
  if (!isAdmin()) return;
  if (b.hasAttribute('data-ccadd')) {
    var bx = b.closest('.gccc-box'), ci = bx.querySelector('[data-ccnewc]'), ni = bx.querySelector('[data-ccnewn]'), code = C.fmtCode(ci.value), name = s(ni.value);
    if (!code) { CV.msg = 'Type the code as six digits, like 09 29 00.'; CV.bad = true; paintCodes(); return; }
    var d = draft(); if (d.codes.some(function(c){ return c.code === code; })) { CV.msg = code + ' is already on the list' + (d.codes.filter(function(c){ return c.code === code; })[0].archived ? ' (archived — show archived to restore it).' : '.'); CV.bad = true; paintCodes(); return; }
    d.codes.push({ code: code, name: name || (C.DIVS[C.divOf(code)] || 'Cost code'), addedBy: s(meU().name), addedAt: nowIso() }); CV.draft = C.cleanDoc(d); CV.msg = code + ' added — 💾 Save to keep it.'; CV.bad = false; paintCodes(); return;
  }
  if ((v = b.getAttribute('data-ccarc')) != null) {
    var d2 = draft(); d2.codes = d2.codes.map(function(c){ if (c.code !== v) return c; var o = Object.assign({}, c); if (o.archived) { delete o.archived; delete o.archivedAt; delete o.archivedBy; } else { o.archived = true; o.archivedAt = nowIso(); o.archivedBy = s(meU().name); } return o; });
    CV.msg = 'Changed — 💾 Save to keep it.'; CV.bad = false; paintCodes(); return;
  }
  if (b.hasAttribute('data-ccsave')) {
    if (!CV.draft) return; CV.busy = true; paintCodes();
    saveDoc(CV.draft).then(function(r){ CV.busy = false; if (r.ok) { CV.draft = null; CV.msg = '✓ Saved — the list and warning settings are the company\'s now.'; CV.bad = false; } else { CV.msg = r.error; CV.bad = true; } paintCodes(); });
    return;
  }
}, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute) return;
  var v;
  if ((v = t.getAttribute('data-cckey')) != null) { var code = t.value; stage(function(q){ if (code === '-' ) q.ccMap[v] = '-'; else q.ccMap[v] = code; }, /^lab:/.test(v)); return; }
  if ((v = t.getAttribute('data-ccco')) != null) { var raw = s(t.value).replace(/[$,\s]/g, ''); if (raw !== '' && !/^-?\d+(\.\d+)?$/.test(raw)) { toast('Type the cost budget as a number, like 1250.', true); return; } stage(function(q){ if (raw === '') delete q.ccCoCost[v]; else q.ccCoCost[v] = Math.round(parseFloat(raw) * 100) / 100; }); return; }
  if (t.hasAttribute('data-ccest')) { var id = s(t.value); stage(function(q){ if (id) q.ccBudgetEstId = id; else delete q.ccBudgetEstId; }); return; }
  if (t.hasAttribute('data-ccdone')) { LV.done = !!t.checked; paintList(); return; }
  if (t.hasAttribute('data-ccarch')) { CV.showArch = !!t.checked; paintCodes(); return; }
  if (!isAdmin()) return;
  if ((v = t.getAttribute('data-ccperson')) != null) { var dp = draft(); dp.people = Object.assign({}, dp.people || {}); if (t.value === '-' || !t.value) delete dp.people[v]; else dp.people[v] = t.value; CV.msg = 'Changed — 💾 Save to keep it.'; CV.bad = false; paintCodes(); return; }
  if ((v = t.getAttribute('data-ccname')) != null) { var d = draft(), nm = s(t.value).slice(0, 80); d.codes = d.codes.map(function(c){ return c.code === v ? Object.assign({}, c, { name: nm || c.name }) : c; }); CV.msg = 'Changed — 💾 Save to keep it.'; CV.bad = false; paintCodes(); return; }
  if (t.hasAttribute('data-ccwarn') || t.hasAttribute('data-ccahead')) {
    var n = num(t.value), w = t.hasAttribute('data-ccwarn');
    if (w ? (n < 50 || n > 150) : (n < 0 || n > 100)) { CV.msg = w ? 'The warning must be between 50 and 150 %.' : 'The margin must be between 0 and 100 points.'; CV.bad = true; paintCodes(); return; }
    draft()[w ? 'warnPct' : 'aheadPts'] = n; CV.msg = 'Changed — 💾 Save to keep it.'; CV.bad = false; paintCodes(); return;
  }
}, true);
D.addEventListener('input', function(e){ var t = e.target; if (t && t.getAttribute && t.hasAttribute('data-ccq')) { CV.q = t.value; paintCodes(); } }, true);

/* ════ the 🧰 Job tools button with its badge (the bar keeps [data-mkt2] children across its rebuilds) ════ */
function btnHtml(pid){
  var r = null; try { r = report(pid); } catch (e) { warn(e); }
  var badge = r && r.flag === 'red' ? '<span class="gccc-chip red" title="' + esc(r.reds + ' cost code(s) over budget') + '">● ' + r.reds + '</span>' : r && r.flag === 'amber' ? '<span class="gccc-chip amber" title="' + esc(r.ambers + ' cost code(s) near budget') + '">● ' + r.ambers + '</span>' : '';
  return '<button type="button" data-pid="' + esc(pid) + '" data-ccflag="' + esc(r ? r.flag : '') + '">💲 Cost codes' + badge + '</button>';
}
function decoBar(b){
  try {
    if (!b || !b.getAttribute) return;
    var pid = b.getAttribute('data-pid'); if (!pid) return;
    var have = b.querySelector('[data-mkt2="costcodes"]');
    if (!canJob(proj(pid))) { if (have) have.remove(); return; }
    css();
    var html = btnHtml(pid);
    if (have) { if (have.__h !== html) { have.innerHTML = html; have.__h = html; } return; }
    var w = D.createElement('span'); w.setAttribute('data-mkt2', 'costcodes'); w.style.display = 'contents'; w.innerHTML = html; w.__h = html;
    b.appendChild(w);
  } catch (e) { warn(e); }
}
function repaintBars(){ try { Array.prototype.forEach.call(D.querySelectorAll('.gc-a8-bar[data-pid]'), decoBar); } catch (e) {} }
function wrapDeco(){
  var f = W._gcMkt2Deco; if (typeof f !== 'function') return false; if (f.__gcCostCodes) return true;
  var w = function(b){ var r = f.apply(this, arguments); decoBar(b); return r; };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__gcCostCodes = true; W._gcMkt2Deco = w;
  repaintBars();
  return true;
}
/* the bar is rebuilt when the job changes — keep the badge current (no timer: when the bar itself changes) */
var MO = null;
function watchBars(){
  if (MO || typeof MutationObserver !== 'function' || !D.body) return;
  var pend = 0;
  MO = new MutationObserver(function(){ if (pend) return; pend = 1; later(function(){ pend = 0; Array.prototype.forEach.call(D.querySelectorAll('.gc-a8-bar[data-pid]'), function(b){ if (!b.querySelector('[data-mkt2="costcodes"]')) decoBar(b); }); }, 150); });
  MO.observe(D.body, { childList: true, subtree: true });
}
var tries = 0;
function boot(){ var ok = wrapDeco(); watchBars(); if (!ok && ++tries < 40) later(boot, 1500); }
later(boot, 400);

/* ════ the 💎 menu: 💲 Jobs over budget · 🏷 Cost codes ════ */
function hubPlace(panel){
  try {
    if (!panel || !panel.isConnected || panel.querySelector('#gccc-hub') || !allowed()) return;
    var box = D.createElement('div'); box.id = 'gccc-hub';
    var IT = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
    box.innerHTML = '<div class="gc-hub-item" data-gccc-hub="list" data-label="Jobs over budget" style="' + IT + '"><span class="gc-hub-icon" style="font-size:18px">💲</span><span>Jobs over budget (cost codes)</span></div>'
      + '<div class="gc-hub-item" data-gccc-hub="codes" data-label="Cost codes" style="' + IT + '"><span class="gc-hub-icon" style="font-size:18px">🏷</span><span>Cost-code list' + (isAdmin() ? ' &amp; warning settings' : '') + '</span></div>';
    var sc = panel.querySelector('#gc-dm-shortcuts');
    if (sc) sc.appendChild(box); else { var first = null; for (var c = panel.firstChild; c; c = c.nextSibling) { if (c.classList && c.classList.contains('gc-hub-sec')) { first = c; break; } } if (first) panel.insertBefore(box, first); else panel.appendChild(box); }
  } catch (e) { warn(e); }
}
D.addEventListener('gc-hub-open', function(e){
  var p = e && e.detail && e.detail.panel; if (!p) p = D.querySelector('.gc-hub-panel');
  hubPlace(p); later(function(){ hubPlace(p); }, 350);
});

W._gcCostCodes = { open: open, openList: openList, openCodes: openCodes, report: report, doc: doc, load: load, canJob: canJob, repaint: repaintBars, labor: fetchLabor, laborState: function(){ return { err: LAB.err, jobs: Object.keys(LAB.jobs).length, asked: LAB.asked }; },
  state: function(){ return { role: role(), admin: isAdmin(), all: seesAll(), allowed: allowed(), codes: doc().codes.length, cloud: LS.cloud, seeded: !!doc().seeded, warnPct: doc().warnPct, aheadPts: doc().aheadPts }; } };
try { console.log('[GC] 💲 Cost codes (patch COSTCODES) — _gcCostCodes.state()'); } catch (e) {}
})(window);
