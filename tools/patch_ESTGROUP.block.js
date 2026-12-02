<script id="gc-patch-estgroup">
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch ESTGROUP (owner 12/2): "if plan builder and manual estimate is made make one entry for the job but be able to
   click both estimates to then choose what we use in portal send off etc"

   ONE ENTRY PER JOB — every list of estimates (the 📐 Estimates list, the builder's Saved Estimates, the job's
   📝 Estimates tab, PlanBuilder's estimates panel) shows a job's estimates as ONE entry: its versions side by side,
   📐 PlanBuilder estimate(s) and ✍️ manual (Estimate Builder) estimate(s), each with its total, date, author and status
   (draft / sent / signed). A click opens the version in its own editor: a 📐 one that still follows its plan opens
   PlanBuilder's Estimate view, every other one the Estimate Builder. The group: the job (pid), else the lead, else the
   client + street address (EG.key). Nothing is merged, folded away or deleted: every version stays.

   ⭐ USE THIS ONE — the job's chosen estimate (EG.chosen(key)) is what the customer portal shows, what 📄 Generate
   Proposal / 📝 Word Doc are made from, what 📤 Send estimate (the job's e-mail to the customer) sends, the contract
   offer when the job is signed, and the job header's Bid / Estimate #. One at a time. Until a person picks, the choice is
   "auto": the signed one, else the one already in the portal / sent, else the most recently edited. A person's pick is
   kept like a person's edit of a job field (the _fe rule): gc_kv "gc_est_picks" [{ id: <group key>, estId, at, by,
   was: [older picks] }] — newest person pick wins across computers — and, on a job, the job's own estPick with
   _fe.estPick { v, at, by, was } (patch SYNC-A keeps it). Nothing automatic ever changes a person's pick.
   Changing the pick follows the portal posting rule (owner 12/2, patch PORTALDOCS): when an estimate of the job is in the
   portal, a signed one stays and the new one is added beside it (v2); an unsigned one is replaced (portalHide +
   portalReplacedBy — archived, never deleted). The new one goes through the portal's own approval gate (as a send does).
   Hook: EG.postRule(list, chosen, ctx) can be replaced (patch PORTALDOCS's GCDocVer) — it returns { replaced, kept }.
   ⚖ COMPARE — the versions side by side: total, cost, lines, and the total per trade with the difference.
   Roles, not names: picking is for the roles that make estimates (patch PBMANUAL canEstimate). Labor and prices are not
   touched. No timers: lists paint when they draw; picks are re-read when the CRM comes back into view.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_ESTGROUP__) return; window.__GC_ESTGROUP__ = true;
var W = window, D = document;
var later = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return (v == null ? '' : String(v)).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (+v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC ESTGROUP]', e && e.message || e); } catch (x) {} }
function day(t){ t = s(t); if (!t) return ''; var d = new Date(t.length === 10 ? t + 'T12:00:00' : t); return isFinite(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : t.slice(0, 10); }
var EG = W._gcESTGROUP = W._gcESTGROUP || {};
var K_PICKS = 'gc_est_picks';

/* ── who (roles only) ── */
function authEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function crm(){ return W._crm || {}; }
function meUser(){ var e = authEmail(); if (!e) return null; return arr(crm().users).filter(function(u){ return low(u.email) === e; })[0] || null; }
function meName(){ var u = meUser(); return s(u && u.name) || authEmail() || 'GrayCo'; }
function canPick(){
  try { if (W._gcPBMANUAL && typeof W._gcPBMANUAL.canEstimate === 'function') return !!W._gcPBMANUAL.canEstimate(); } catch (e) {}
  try { return !!(W._gcPBEST && W._gcPBEST.canView && W._gcPBEST.canView()); } catch (e) { return false; }
}
EG.canPick = canPick;
var NOPE = 'Choosing the estimate is for admins, the office, estimators and project managers.';

/* ── the estimates (every copy this page holds; the newest copy of each wins) ── */
function builderEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }
function stampOf(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt); return a > b ? a : b; }
function editedAt(e){ return s(e && (e.savedAt || e.updatedAt || e.date || e.createdAt)); }
function dead(id){
  try { if (W._gcxDeadIds) { var m = W._gcxDeadIds('estimates') || {}; if (m[id]) return true; } } catch (e) {}
  try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('estimates', id)); } catch (e) { return false; }
}
function lineCount(e){ return arr(e.lines).length + arr(e.mats).length + arr(e.labor).length; }
function real(e){
  if (!e || !s(e.id) || /^draft_/.test(s(e.id))) return false;
  if (e._isDraft === true && !lineCount(e)) return false;
  if (e._promotedTo || e._supersededBy || e.isTemplate || low(e.status) === 'template') return false;
  return !dead(s(e.id));
}
var MEMO = { at: 0, sig: '', list: [] };
function all(){
  var c = arr(crm().estimates), g = arr(W._gcEstimatesState), b = builderEsts();
  var sig = c.length + ':' + g.length + ':' + b.length + ':' + (c[0] && stampOf(c[0])) + ':' + (b[0] && stampOf(b[0])) + ':' + (g[0] && stampOf(g[0]));
  if (sig === MEMO.sig && Date.now() - MEMO.at < 1500) return MEMO.list;
  var by = {};
  [c, g, b].forEach(function(L){ L.forEach(function(e){ if (!e || !e.id) return; var o = by[e.id]; if (!o || stampOf(e) > stampOf(o)) by[e.id] = e; }); });
  var out = Object.keys(by).map(function(k){ return by[k]; }).filter(real);
  try { if (typeof W._gcEstFold === 'function') { var f = W._gcEstFold(out); if (Array.isArray(f) && f.length) out = f.filter(real); } } catch (e) {}
  MEMO = { at: Date.now(), sig: sig, list: out };
  return out;
}
EG._flush = function(){ MEMO.at = 0; };
function byId(id){ id = s(id); return all().filter(function(e){ return s(e.id) === id; })[0] || null; }

/* ── the group: the job, else the lead, else client + street ── */
function normT(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }
function street(a){ var m = /^\s*(\d+)\s+([A-Za-z0-9]+)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : normT(s(a).split(',')[0]); }
function pidOf(e){ return s(e && (e.pid || e.jobId || e.projectId)); }
EG.key = function(e, fallback){
  if (!e) return '';
  var p = pidOf(e); if (p) return 'p:' + p;
  var l = s(e.leadId); if (l) return 'l:' + l;
  var c = normT(e.client || e.gc || e.subToCompany), a = street(e.address);
  if (c && a) return 'c:' + c + '|' + a;
  if (typeof fallback === 'function') { try { return fallback(e); } catch (x) {} }
  return 'e:' + s(e.id);
};
function proj(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function lead(id){ id = s(id); return id ? arr(crm().leads).filter(function(p){ return s(p.id) === id; })[0] || null : null; }
function titleOf(key, L){
  if (key.slice(0, 2) === 'p:') { var p = proj(key.slice(2)); if (p) return s(p.name) || s(p.autoPO); }
  if (key.slice(0, 2) === 'l:') { var l = lead(key.slice(2)); if (l) return s(l.name) || s(l.company); }
  var e = L && L[0]; return e ? (s(e.client || e.gc) + (s(e.address) ? ' — ' + s(e.address).split(',')[0] : '')) || s(e.name) : 'Job';
}

/* ── one version: its kind, status, total, date, author ── */
function isPlan(e){ return s(e && e.source) === 'planbuilder' || /^est_pb_/.test(s(e && e.id)); }
/* a plan's estimate follows its plan until the plan is linked to an estimate made by hand (patch PBMANUAL) */
var LINKED = { list: null, by: {} };
function feeding(e){ if (!isPlan(e) || !s(e.fromPlan)) return false; var L = all(); if (LINKED.list !== L) { var by = {}; L.forEach(function(x){ if (x.pbLinked && s(x.fromPlan)) by[s(x.fromPlan)] = s(x.id); }); LINKED = { list: L, by: by }; } var o = LINKED.by[s(e.fromPlan)]; return !o || o === s(e.id); }
function stat(e){
  var st = low(e && e.status);
  if (/sign|won|accept|approv|award|contract/.test(st) || (e && (e.signedAt || e.signed === true))) return 'signed';
  if (/lost|declin|reject|cancel/.test(st)) return 'lost';
  if (/sent|submit|pending/.test(st) || (e && (e.sentPdf || arr(e.sentPdfs).length || e.sentDate))) return 'sent';
  return 'draft';
}
function posted(e){ if (!e || e.portalHide === true) return false; return e.portalShare === true || stat(e) === 'sent' || stat(e) === 'signed'; }
function totalOf(e){
  var v = num(e.totalCharge) || num(e.total) || num(e.priceVal) || num(e.amount);
  if (!v) { try { if (W._gcEstimateInfo) { var i = W._gcEstimateInfo(e); v = num(i && i.total); } } catch (x) {} }
  return v;
}
function authorOf(e){ return s(e.estimator || e.by || e.estimatedBy || e.createdBy || e.pbLinkedBy); }
function sentAt(e){ return s((e.sentPdf && (e.sentPdf.sentAt || e.sentPdf.at)) || e.sentDate || e.portalPostedAt || ''); }
function info(e){
  return { id: s(e.id), name: s(e.name) || s(e.num) || 'Estimate', num: s(e.num || e.po), kind: isPlan(e) ? 'plan' : 'manual', follows: feeding(e), status: stat(e), statusText: s(e.status) || 'Draft',
    total: Math.round(totalOf(e) * 100) / 100, at: editedAt(e), author: authorOf(e), posted: posted(e), planId: s(e.fromPlan), pid: pidOf(e) || s(e.leadId) };
}
EG.info = function(id){ var e = byId(id); return e ? info(e) : null; };

/* the versions of a group: 📐 first, then ✍️, newest edited first in each */
/* key → its estimates, built once per list (a list paints one entry per job: no pass over every estimate per job) */
var IDX = null;
function index(){
  var L = all();
  if (!IDX || IDX.list !== L) { var by = {}; L.forEach(function(e){ var k = EG.key(e); (by[k] = by[k] || []).push(e); }); IDX = { list: L, by: by }; }
  return IDX.by;
}
function group(key){
  return (index()[key] || []).slice().sort(function(a, b){
    var ka = isPlan(a) ? 0 : 1, kb = isPlan(b) ? 0 : 1; if (ka !== kb) return ka - kb; return editedAt(b).localeCompare(editedAt(a));
  });
}
EG.group = function(key){ return group(key).map(info); };
EG.groups = function(){ var order = Object.keys(index()); return order.map(function(k){ var L = group(k); return { key: k, title: titleOf(k, L), versions: L.map(info) }; }); };

/* ── the picks (a person's choice; newest person pick wins everywhere) ── */
var PICKS = {}, PICKS_AT = 0;
function idbGet(k){ try { return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet(k) : null).catch(function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function idbSet(k, v){ try { if (typeof W.idbSet === 'function') return Promise.resolve(W.idbSet(k, v)).catch(function(){}); } catch (e) {} return Promise.resolve(); }
function cloudGet(k){ try { return typeof W._gcCloudGet === 'function' ? Promise.resolve(W._gcCloudGet(k)).catch(function(){ return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
function newer(a, b){ return !b || s(a.at) > s(b.at) || (s(a.at) === s(b.at) && s(a.updatedAt) > s(b.updatedAt)); }
function take(list){ arr(list).forEach(function(r){ var k = s(r.id); if (!k || !s(r.estId)) return; if (newer(r, PICKS[k])) PICKS[k] = r; }); }
function loadPicks(force){
  if (!force && Date.now() - PICKS_AT < 20000) return Promise.resolve(PICKS);
  PICKS_AT = Date.now();
  return Promise.all([idbGet(K_PICKS), cloudGet(K_PICKS)]).then(function(r){ var n0 = JSON.stringify(PICKS); take(r[0]); take(r[1]); if (JSON.stringify(PICKS) !== n0) repaint(); return PICKS; });
}
EG.reload = function(){ return loadPicks(true); };
var WQ = Promise.resolve();
function savePick(rec){
  var go = WQ.then(function(){ return Promise.all([idbGet(K_PICKS), cloudGet(K_PICKS)]); }).then(function(r){
    take(r[0]); take(r[1]); take([rec]);
    var list = Object.keys(PICKS).map(function(k){ return PICKS[k]; });
    return idbSet(K_PICKS, list).then(function(){
      try { if (typeof W._gcApplySync === 'function') W._gcApplySync(K_PICKS, list); } catch (e) {}
      try { if (typeof W._supaUpsert === 'function') W._supaUpsert(K_PICKS, list); } catch (e) {}
      return list;
    });
  });
  WQ = go.catch(function(){}); return go;
}
function personPick(key){
  var r = PICKS[key], best = r && s(r.estId) ? { estId: s(r.estId), at: s(r.at), by: s(r.by) } : null;
  if (key.slice(0, 2) === 'p:') { var p = proj(key.slice(2)), f = p && p._fe && p._fe.estPick; if (f && s(f.v) && (!best || s(f.at) > best.at)) best = { estId: s(f.v), at: s(f.at), by: s(f.by) }; }
  return best;
}
/* auto: the signed one, else the one in the portal / sent, else the most recently edited */
function autoPick(L){
  var by = function(f){ return L.filter(f).sort(function(a, b){ return (sentAt(b) || editedAt(b)).localeCompare(sentAt(a) || editedAt(a)); })[0]; };
  var sg = by(function(e){ return stat(e) === 'signed' && e.portalHide !== true; }); if (sg) return { est: sg, why: 'signed' };
  var po = by(function(e){ return posted(e); }); if (po) return { est: po, why: po.portalShare === true && stat(po) !== 'sent' ? 'in the portal' : 'already sent' };
  var ne = L.slice().sort(function(a, b){ return editedAt(b).localeCompare(editedAt(a)); })[0];
  return ne ? { est: ne, why: 'most recently edited' } : null;
}
EG.chosen = function(key){
  var L = group(key); if (!L.length) return null;
  var pp = personPick(key);
  if (pp) { var e = L.filter(function(x){ return s(x.id) === pp.estId; })[0]; if (e) return { key: key, id: s(e.id), est: e, auto: false, by: pp.by, at: pp.at, why: 'picked by ' + (pp.by || 'a person') }; }
  var a = autoPick(L); return a ? { key: key, id: s(a.est.id), est: a.est, auto: true, why: a.why } : null;
};
EG.chosenFor = function(pid){ return pid ? EG.chosen('p:' + s(pid)) : null; };
EG.chosenId = function(key){ var c = EG.chosen(key); return c ? c.id : ''; };
/* the job's estimates as another list holds them (React's, the proposal's): the chosen one of that list */
EG.pickFrom = function(list, job){
  try {
    var c = job && job.id ? EG.chosenFor(job.id) : null; if (!c) return null;
    var hit = arr(list).filter(function(e){ return s(e.id) === c.id; })[0];
    return hit || null;
  } catch (e) { warn(e); return null; }
};

/* ── writes ── */
function setEst(id, ch){
  var at = nowIso();
  var put = function(list){ return arr(list).map(function(x){ return s(x.id) === s(id) ? Object.assign({}, x, ch, { updatedAt: at }) : x; }); };
  var done = false;
  try { if (W._gcManualNow) { W.__GC_MANUAL_SAVE__ = true; W._gcManualNow('estimate choice'); later(function(){ W.__GC_MANUAL_SAVE__ = false; }, 1500); } } catch (e) {}
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(prev){ return put(prev); }); done = true; } } catch (e) { warn(e); }
  try { if (Array.isArray(crm().estimates)) W._crm.estimates = put(crm().estimates); } catch (e) {}
  try { if (Array.isArray(W._gcEstimatesState)) W._gcEstimatesState = put(W._gcEstimatesState); } catch (e) {}
  try { var b = builderEsts(); b.forEach(function(x, i){ if (x && s(x.id) === s(id)) b[i] = put([x])[0]; }); } catch (e) {}
  if (!done) idbGet('estimates').then(function(v){ var next = put(v); idbSet('estimates', next); try { if (W._gcApplySync) W._gcApplySync('estimates', next); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', next); } catch (e) {} });
  MEMO.at = 0;
}
function setProj(pid, fn){
  var at = nowIso(), put = function(l){ return arr(l).map(function(p){ return s(p.id) === s(pid) ? Object.assign({}, p, fn(p), { updatedAt: at }) : p; }); };
  try { if (W._crm && Array.isArray(W._crm.projects)) W._crm.projects = put(W._crm.projects); } catch (e) {}
  try { if (typeof W._setProjects === 'function') W._setProjects(function(prev){ return put(prev); }); } catch (e) {}
}

/* the portal posting rule (owner 12/2, patch PORTALDOCS): a signed one in the portal stays and the chosen one is added
   beside it (v2); an unsigned one in the portal is replaced (hidden from the portal, archived — never deleted).
   Replaceable: patch PORTALDOCS (claude/portaldocs, GCDocVer) can set EG.postRule to decide it the same way it does for
   the job's papers. Returns { replaced: [ids], kept: [ids], posted: bool }. */
EG.postRule = function(L, N, ctx){
  var res = { replaced: [], kept: [], posted: false };
  var on = L.filter(function(x){ return s(x.id) !== s(N.id) && posted(x); });
  if (!on.length) return res;   /* nothing of this job is in the portal yet: the chosen one goes there when it is sent */
  var at = ctx.at, who = ctx.by, ver = 1;
  on.forEach(function(P){
    ver = Math.max(ver, +P.portalVersion || 1);
    if (stat(P) === 'signed') res.kept.push(s(P.id));
    else { setEst(P.id, { portalHide: true, portalReplacedBy: s(N.id), portalReplacedAt: at, portalReplacedByWho: who }); res.replaced.push(s(P.id)); }
  });
  var ch = { portalShare: true, portalHide: false, portalPostedAt: at, portalPostedBy: who, portalPostedHow: 'chosen for the job (⭐)' };
  if (res.kept.length) { ch.portalBeside = res.kept[0]; ch.portalVersion = ver + 1; }
  else { ch.portalReplaces = res.replaced[0]; ch.portalVersion = ver + 1; }
  if (N.portalReplacedBy) ch.portalReplacedBy = '';
  setEst(N.id, ch); res.posted = true;
  /* the portal's own approval gate (PORTALGATE) for the newly posted estimate, as a send does */
  var pid = pidOf(N);
  if (pid) { try { W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'gate', op: 'scan', projectId: pid }) }).catch(function(){}); } catch (e) {} }
  return res;
};

/* ⭐ a person picks the estimate for the job */
EG.pick = function(key, estId){
  if (!canPick()) return Promise.resolve({ ok: false, why: NOPE });
  var L = group(key), N = L.filter(function(e){ return s(e.id) === s(estId); })[0];
  if (!N) return Promise.resolve({ ok: false, why: 'that estimate is not in this job' });
  return loadPicks(true).then(function(){
    var at = nowIso(), who = meName(), old = PICKS[key], prev = personPick(key);
    var was = arr(old && old.was).slice(); if (prev && prev.estId) was.push({ estId: prev.estId, at: prev.at, by: prev.by });
    var rec = { id: key, estId: s(estId), at: at, by: who, was: was.slice(-25), updatedAt: at };
    take([rec]); PICKS[key] = rec;
    if (key.slice(0, 2) === 'p:') {
      setProj(key.slice(2), function(p){ var fe = Object.assign({}, p._fe || {}); var o = fe.estPick; fe.estPick = { v: s(estId), at: at, by: who, was: (o && Array.isArray(o.was) ? o.was : []).concat(o && o.v ? [o.v] : []).slice(-25) }; return { estPick: s(estId), _fe: fe }; });
    }
    var post = { replaced: [], kept: [], posted: false };
    try { post = (EG.postRule || function(){ return post; })(L, N, { at: at, by: who, key: key }) || post; } catch (e) { warn(e); }
    return savePick(rec).then(function(){ repaint(); return { ok: true, key: key, estId: s(estId), post: post }; });
  });
};

/* ── open a version in its own editor ── */
EG.open = function(id){
  var e = byId(id); if (!e) return { ok: false, why: 'not found' };
  if (isPlan(e) && feeding(e) && W._gcPBEST && typeof W._gcPBEST.openPlan === 'function') { var u = W._gcPBEST.openPlan(e.fromPlan, pidOf(e) || s(e.leadId)); return { ok: true, where: 'planbuilder', url: u }; }
  try { D.querySelectorAll('.gc-eg-cmp-ov').forEach(function(o){ o.remove(); }); } catch (x) {}
  if (W._gcEST3 && typeof W._gcEST3.open === 'function') { W._gcEST3.open(id); return { ok: true, where: 'builder' }; }
  if (W._gcPBEST && typeof W._gcPBEST.openEstimate === 'function') { W._gcPBEST.openEstimate(id); return { ok: true, where: 'builder' }; }
  try { if (typeof loadEst === 'function') { loadEst(id); return { ok: true, where: 'builder' }; } } catch (x) {}
  return { ok: false, why: 'no editor' };
};

/* ── ⚖ compare: totals and the total per trade ── */
function linesOf(e){ try { if (W._gcNormalizeEstLines) { var l = W._gcNormalizeEstLines(e); if (Array.isArray(l)) return l; } } catch (x) {} return arr(e.lines); }
function settingsOf(e){ var st = { tax: 9.75, marginPct: 30, jobState: 'TN', msContractorTax: 3.5, mhCost: 44.44, mhCharge: 75 }; try { if (typeof settings !== 'undefined' && settings) Object.assign(st, settings); } catch (x) {} return Object.assign(st, e.settings && typeof e.settings === 'object' ? e.settings : {}); }
function tradesOf(e){
  var L = linesOf(e), st = settingsOf(e), by = {}, sum = 0, tot = W._gcPBEST && W._gcPBEST.totalsOf;
  L.forEach(function(l){ var k = s(l.cat) || 'General'; (by[k] = by[k] || []).push(l); });
  var out = {};
  Object.keys(by).forEach(function(k){ var v = 0; try { v = tot ? +tot(by[k], st).totalCharge || 0 : by[k].reduce(function(a, l){ return a + num(l.cost) * num(l.qty); }, 0); } catch (x) {} out[k] = v; sum += v; });
  var T = totalOf(e);
  if (sum > 0 && T > 0 && Math.abs(sum - T) > 0.01) Object.keys(out).forEach(function(k){ out[k] = out[k] * T / sum; });   /* each version's own total, split by trade */
  Object.keys(out).forEach(function(k){ out[k] = Math.round(out[k] * 100) / 100; });
  return out;
}
EG.compare = function(key){
  var L = group(key), c = EG.chosen(key);
  var vs = L.map(function(e){ var i = info(e); i.cost = Math.round((num(e.totalCost) || 0) * 100) / 100; i.lines = linesOf(e).length; i.trades = tradesOf(e); i.chosen = !!(c && c.id === i.id); return i; });
  var trades = []; vs.forEach(function(v){ Object.keys(v.trades).forEach(function(t){ if (trades.indexOf(t) < 0) trades.push(t); }); }); trades.sort();
  var base = vs.filter(function(v){ return v.chosen; })[0] || vs[0];
  var rows = trades.map(function(t){ var r = { trade: t, by: {} }; vs.forEach(function(v){ r.by[v.id] = v.trades[t] || 0; }); r.diff = {}; vs.forEach(function(v){ r.diff[v.id] = Math.round(((v.trades[t] || 0) - (base ? base.trades[t] || 0 : 0)) * 100) / 100; }); return r; });
  return { key: key, title: titleOf(key, L), base: base ? base.id : '', versions: vs, trades: rows };
};
function compareHtml(key){
  var C = EG.compare(key), V = C.versions;
  var th = '<th style="text-align:left">Trade</th>' + V.map(function(v){ return '<th>' + (v.kind === 'plan' ? '📐' : '✍️') + ' ' + esc(v.name) + (v.chosen ? ' <span class="gc-eg-star">⭐</span>' : '') + '</th>'; }).join('');
  var row = function(lab, f, strong){ return '<tr' + (strong ? ' class="t"' : '') + '><td>' + lab + '</td>' + V.map(function(v){ return '<td>' + f(v) + '</td>'; }).join('') + '</tr>'; };
  var dl = function(n){ return !n ? '' : ' <small class="' + (n > 0 ? 'up' : 'dn') + '">' + (n > 0 ? '+' : '−') + money(Math.abs(n)) + '</small>'; };
  var h = '<table class="gc-eg-tbl"><thead><tr>' + th + '</tr></thead><tbody>' +
    row('Kind', function(v){ return v.kind === 'plan' ? '📐 PlanBuilder' : '✍️ Manual'; }) +
    row('Status', function(v){ return '<span class="gc-eg-st ' + v.status + '">' + v.status + '</span>'; }) +
    row('Edited', function(v){ return esc(day(v.at)) + (v.author ? ' · ' + esc(v.author) : ''); }) +
    row('Lines', function(v){ return String(v.lines); }) +
    row('Cost', function(v){ return v.cost ? money(v.cost) : '—'; }) +
    row('<b>Total</b>', function(v){ var b = V.filter(function(x){ return x.id === C.base; })[0]; return '<b>' + money(v.total) + '</b>' + (b && v.id !== b.id ? dl(Math.round((v.total - b.total) * 100) / 100) : ''); }, true) +
    '<tr class="sec"><td colspan="' + (V.length + 1) + '">Per trade' + (C.base ? ' — the difference is against ⭐ the chosen one' : '') + '</td></tr>' +
    C.trades.map(function(r){ return '<tr><td>' + esc(r.trade) + '</td>' + V.map(function(v){ return '<td>' + (r.by[v.id] ? money(r.by[v.id]) : '—') + (v.id !== C.base ? dl(r.diff[v.id]) : '') + '</td>'; }).join('') + '</tr>'; }).join('') +
    '</tbody></table>';
  return h;
}
EG.openCompare = function(key){
  css();
  D.querySelectorAll('.gc-eg-cmp-ov').forEach(function(o){ o.remove(); });
  var ov = D.createElement('div'); ov.className = 'gc-eg-cmp-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Compare estimates');
  ov.innerHTML = '<div class="gc-eg-cmp"><div class="hd"><b>⚖ Compare — ' + esc(titleOf(key, group(key))) + '</b><button type="button" class="x" data-eg-x aria-label="Close">✕</button></div><div class="bd">' + compareHtml(key) + '</div>' +
    '<div class="ft">Every version is kept. ⭐ marks the one used for the portal, proposal, send and the job\'s bid.</div></div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-eg-x]'))) ov.remove(); });
  D.body.appendChild(ov);
  return ov;
};

/* ── the entry: one job, its versions, ⭐, ⚖ ── */
function css(){
  if (D.getElementById('gc-eg-css')) return;
  var st = D.createElement('style'); st.id = 'gc-eg-css';
  st.textContent = [
    '.gc-eg{border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;padding:8px 10px;margin:6px 0;font:13px/1.35 Inter,-apple-system,Arial,sans-serif;color:#0f172a;box-sizing:border-box}',
    '.gc-eg-hd{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.gc-eg-hd .ti{font-weight:800}.gc-eg-hd .m{color:#475569;font-size:12px}.gc-eg-hd .sp{flex:1}',
    '.gc-eg-vs{display:flex;gap:8px;flex-wrap:wrap}',
    '.gc-eg-v{display:flex;flex-direction:column;gap:4px;min-width:200px;flex:1 1 220px;max-width:360px;border:1px solid #e2e8f0;border-radius:9px;background:#fff;padding:7px 9px;box-sizing:border-box}',
    '.gc-eg-v.on{border:2px solid #d97706;background:#fffbeb}',
    '.gc-eg-vb{all:unset;cursor:pointer;display:block;border-radius:6px}.gc-eg-vb:focus-visible{outline:2px solid #2563eb;outline-offset:2px}.gc-eg-vb:hover .n{text-decoration:underline}',
    '.gc-eg-vb .k{font-size:11px;font-weight:700;color:#0e7490}.gc-eg-vb .k.man{color:#7c3aed}.gc-eg-vb .n{font-weight:700;overflow-wrap:anywhere}.gc-eg-vb .tot{font-weight:800;color:#15803d;font-size:14px}.gc-eg-vb .m{font-size:11.5px;color:#475569}',
    '.gc-eg-st{display:inline-block;font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 7px;background:#e2e8f0;color:#334155;text-transform:capitalize}.gc-eg-st.sent{background:#dbeafe;color:#1d4ed8}.gc-eg-st.signed{background:#dcfce7;color:#166534}.gc-eg-st.lost{background:#fee2e2;color:#991b1b}',
    '.gc-eg-pk{align-self:flex-start;border:1px solid #d97706;background:#fff;color:#92400e;border-radius:7px;padding:4px 9px;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px}.gc-eg-pk:hover{background:#fef3c7}',
    '.gc-eg-using{align-self:flex-start;font-size:12px;font-weight:800;color:#92400e}.gc-eg-using small{font-weight:600;color:#a16207;margin-left:4px}',
    '.gc-eg-cb{border:1px solid #94a3b8;background:#fff;color:#0f172a;border-radius:7px;padding:4px 10px;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px}',
    '.gc-eg-msg{font-size:12px;color:#166534;flex-basis:100%}.gc-eg-msg.bad{color:#b91c1c}',
    '.gc-eg-entry{border:2px solid #cbd5e1;border-radius:10px;padding:6px 8px;margin:6px 0;background:var(--bg,#fff)}.gc-eg-entry>details>summary{cursor:pointer;font-size:12px;color:#475569;margin:4px 0}',
    '.gc-eg-cmp-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto;font-family:Inter,-apple-system,Arial,sans-serif}',
    '.gc-eg-cmp{background:#fff;color:#0f172a;border-radius:12px;max-width:980px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.35);overflow:hidden}.gc-eg-cmp .hd{display:flex;align-items:center;gap:8px;padding:12px 14px;background:#0f2440;color:#fff}.gc-eg-cmp .hd b{flex:1;font-size:15px}',
    '.gc-eg-cmp .x{border:0;background:#334155;color:#fff;border-radius:999px;width:32px;height:32px;cursor:pointer;font-size:14px}.gc-eg-cmp .bd{padding:10px 14px;overflow-x:auto}.gc-eg-cmp .ft{padding:8px 14px 12px;font-size:12px;color:#475569}',
    '.gc-eg-tbl{border-collapse:collapse;width:100%;font-size:13px}.gc-eg-tbl th,.gc-eg-tbl td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:right;vertical-align:top}.gc-eg-tbl th:first-child,.gc-eg-tbl td:first-child{text-align:left}',
    '.gc-eg-tbl tr.t td{background:#f8fafc}.gc-eg-tbl tr.sec td{background:#f1f5f9;font-weight:700;font-size:12px;color:#334155;text-align:left}.gc-eg-tbl small.up{color:#b45309;font-weight:700}.gc-eg-tbl small.dn{color:#15803d;font-weight:700}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
var KS = { draft: 'Draft', sent: 'Sent', signed: 'Signed', lost: 'Lost' };
function entryInner(key, opt){
  opt = opt || {};
  var L = group(key); if (!L.length) return '';
  var c = EG.chosen(key), may = canPick(), plans = L.filter(isPlan).length, man = L.length - plans;
  var h = '<div class="gc-eg-hd">' + (opt.title === false ? '' : '<span class="ti">' + esc(opt.title || titleOf(key, L)) + '</span>') +
    '<span class="m">One entry · ' + (plans ? plans + ' 📐 PlanBuilder' : '') + (plans && man ? ' + ' : '') + (man ? man + ' ✍️ manual' : '') + '</span>' +
    (c ? '<span class="m" data-eg-using>Using: <b>⭐ ' + esc(s(c.est.name) || 'Estimate') + '</b>' + (c.auto ? ' <i>(auto — ' + esc(c.why) + ')</i>' : '') + '</span>' : '') +
    '<span class="sp"></span>' + (L.length > 1 ? '<button type="button" class="gc-eg-cb" data-eg-cmp="' + esc(key) + '">⚖ Compare</button>' : '') + '</div><div class="gc-eg-vs">';
  L.forEach(function(e){
    var i = info(e), on = !!(c && c.id === i.id);
    h += '<div class="gc-eg-v' + (on ? ' on' : '') + '" data-eg-v="' + esc(i.id) + '">' +
      '<button type="button" class="gc-eg-vb" data-eg-open="' + esc(i.id) + '" title="' + (i.kind === 'plan' && i.follows ? 'Open in PlanBuilder (Estimate)' : 'Open in the Estimate Builder') + '">' +
        '<div class="k' + (i.kind === 'plan' ? '' : ' man') + '">' + (i.kind === 'plan' ? '📐 PlanBuilder estimate' + (i.follows ? '' : ' (no longer follows the plan)') : '✍️ Manual estimate') + '</div>' +
        '<div class="n">' + esc(i.name) + (i.num ? ' <span class="m">#' + esc(i.num) + '</span>' : '') + '</div>' +
        '<div class="tot">' + money(i.total) + '</div>' +
        '<div class="m">' + esc(day(i.at) || '—') + (i.author ? ' · ' + esc(i.author) : '') + ' · <span class="gc-eg-st ' + i.status + '">' + KS[i.status] + '</span>' + (i.posted ? ' · 🏠 portal' : '') + '</div>' +
      '</button>' +
      (on ? '<div class="gc-eg-using">⭐ Using this one' + (c.auto ? '<small>auto</small>' : '') + '</div>' + (c.auto && may && L.length > 1 ? '<button type="button" class="gc-eg-pk" data-eg-pick="' + esc(i.id) + '" data-eg-key="' + esc(key) + '" title="Keep this one even when another is edited later">⭐ Keep this one</button>' : '')
        : (may ? '<button type="button" class="gc-eg-pk" data-eg-pick="' + esc(i.id) + '" data-eg-key="' + esc(key) + '">⭐ Use this one</button>' : '')) +
      '</div>';
  });
  h += '</div><div class="gc-eg-msg" data-eg-msg></div>';
  return h;
}
EG.entryHtml = function(key, opt){ css(); var inner = entryInner(key, opt); return inner ? '<div class="gc-eg" data-eg-key="' + esc(key) + '"' + (opt && opt.title === false ? ' data-eg-notitle="1"' : '') + '>' + inner + '</div>' : ''; };
/* the 📐 Estimates list (patch EST3): the strip under a job's group header */
EG.strip = function(list){ try { var e = arr(list)[0]; if (!e) return ''; loadPicks(false); var k = EG.key(e); return group(k).length > 1 ? EG.entryHtml(k, { title: false }) : ''; } catch (x) { warn(x); return ''; } };
function repaint(){
  MEMO.at = 0;
  D.querySelectorAll('.gc-eg[data-eg-key]').forEach(function(el){
    var k = el.getAttribute('data-eg-key'), msg = el.querySelector('[data-eg-msg]'), m = msg ? msg.outerHTML : '';
    var inner = entryInner(k, el.getAttribute('data-eg-notitle') ? { title: false } : {});
    if (inner) { el.innerHTML = inner; if (m) { var nm = el.querySelector('[data-eg-msg]'); if (nm) nm.outerHTML = m; } }
  });
}
EG.repaint = repaint;

/* the job's 📝 Estimates tab: one entry on top (a mount the job page renders) */
EG.mount = function(el, pid){
  if (!el) return;
  later(function(){
    try {
      var key = 'p:' + s(pid), n = group(key).length;
      var html = n > 1 ? EG.entryHtml(key) : '';
      if (el.__eg !== html) { el.innerHTML = html; el.__eg = html; }
      loadPicks(false).then(function(){ var h2 = n > 1 ? EG.entryHtml(key) : ''; if (el.__eg !== h2) { el.innerHTML = h2; el.__eg = h2; } });
    } catch (e) { warn(e); }
  }, 0);
};

/* the builder's Saved Estimates: a job with more than one estimate is ONE entry (its rows stay inside, unchanged) */
function groupSaved(){
  var cont = D.getElementById('saved-list'); if (!cont) return;
  var rows = Array.prototype.slice.call(cont.querySelectorAll(':scope > .mr[onclick]'));
  if (!rows.length) return;
  var byKey = {}, order = [];
  rows.forEach(function(r){
    var m = /loadEst\('([^']+)'\)/.exec(r.getAttribute('onclick') || ''); if (!m) return;
    var e = byId(m[1]) || (function(){ var b = builderEsts().filter(function(x){ return x && s(x.id) === m[1]; })[0]; return b || null; })(); if (!e) return;
    var k = EG.key(e); if (!byKey[k]) { byKey[k] = []; order.push(k); } byKey[k].push(r);
  });
  order.forEach(function(k){
    var rs = byKey[k]; if (group(k).length < 2) return;
    var box = D.createElement('div'); box.className = 'gc-eg-entry'; box.setAttribute('data-eg-entry', k);
    box.innerHTML = EG.entryHtml(k) + '<details><summary>' + rs.length + ' saved row' + (rs.length === 1 ? '' : 's') + ' (details, versions, delete)</summary></details>';
    rs[0].parentNode.insertBefore(box, rs[0]);
    var det = box.querySelector('details'); rs.forEach(function(r){ det.appendChild(r); });
  });
}
function wrapSaved(){
  try {
    if (typeof renderSaved !== 'function' || renderSaved.__eg) return false;
    var o = renderSaved;
    var w = function(){
      var r = o.apply(this, arguments), cont = D.getElementById('saved-list');
      try { if (cont && !cont.querySelector('[data-eg-entry]')) groupSaved(); } catch (e) { warn(e); }
      return r;
    };
    w.__eg = true; renderSaved = w; try { W.renderSaved = w; } catch (e) {}
    return true;
  } catch (e) { return false; }
}

/* PlanBuilder's estimates panel (patch PBMANUAL): the job's one entry on top */
function wrapPBM(){
  var M = W._gcPBMANUAL; if (!M || typeof M.estimates !== 'function' || M.estimates.__eg) return !!(M && M.estimates && M.estimates.__eg);
  var o = M.estimates;
  var w = function(opt){
    var p = o.apply(this, arguments);
    Promise.resolve(p).then(function(){
      later(function(){
        try {
          var box = D.getElementById('gc-pbm-job'); if (!box || !opt || !opt.pid) return;
          var key = (opt.kind === 'lead' ? 'l:' : 'p:') + s(opt.pid); var old = box.querySelector('.gc-eg'); if (old) old.remove();
          if (group(key).length < 2) return;
          var d = D.createElement('div'); d.innerHTML = EG.entryHtml(key, { title: 'This job — one entry' }); var el = d.firstChild; if (!el) return;
          var sect = box.querySelector('.sect'); box.insertBefore(el, sect ? sect.nextSibling : box.firstChild);
        } catch (e) { warn(e); }
      }, 0);
    });
    return p;
  };
  w.__eg = true; M.estimates = w; return true;
}

/* ── what the chosen estimate drives ── */
/* the job header's Bid / Estimate # and the contract offer when the job is signed (patch EST's _gcJobBid) */
function wrapBid(){
  var f = W._gcJobBid; if (typeof f !== 'function' || f.__eg) return !!(f && f.__eg);
  var w = function(p){
    try {
      if (p && p.id) { var c = EG.chosenFor(p.id), L = c ? group(c.key) : [];
        if (c && L.length > 1 && totalOf(c.est) > 0) { var e = c.est; return { amount: totalOf(e), id: s(e.id), num: s(e.num || e.po), at: editedAt(e), name: s(e.name), chosen: true, auto: !!c.auto }; } }
    } catch (x) { warn(x); }
    return f.apply(this, arguments);
  };
  w.__eg = true; W._gcJobBid = w; return true;
}
/* 📝 Word Doc on the job header: the chosen estimate (in the builder: the estimate on the screen) */
if (typeof W._gcCurrentBuilderEst !== 'function') {
  W._gcCurrentBuilderEst = function(){
    try {
      var ov = D.getElementById('gc-est-overlay'), inB = ov && ov.classList.contains('gcv') && ov.offsetParent !== null;
      if (inB) { var sl = openSlots[activeSlot]; if (sl && sl._savedEstId) { var b = builderEsts().filter(function(x){ return x && x.id === sl._savedEstId; })[0]; if (b) return b; } }
    } catch (e) {}
    try { var op = W._gcOpenProject, pid = s(op && op.id) || s(W._gcOpenPid); var c = pid ? EG.chosenFor(pid) : null; if (c) return c.est; } catch (e) {}
    return null;
  };
  W._gcCurrentBuilderEst.__eg = true;
}
/* 📤 Send estimate from the job (the e-mail to the customer): the chosen one, when the job has more than one */
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('.gcep-jobsend button'); if (!b) return;
  try {
    var slot = D.querySelector('.gcep-slot[data-pid]'), pid = slot && slot.getAttribute('data-pid'); if (!pid) return;
    var c = EG.chosenFor(pid); if (!c || group(c.key).length < 2 || !(W._gcEstPdf && W._gcEstPdf.openSend)) return;
    ev.preventDefault(); ev.stopPropagation();
    W._gcEstPdf.openSend(c.id, { pid: pid });
  } catch (x) { warn(x); }
}, true);

/* ── clicks on an entry ── */
function msgIn(el, t, bad){ var m = el && el.closest('.gc-eg') && el.closest('.gc-eg').querySelector('[data-eg-msg]'); if (m) { m.textContent = t; m.className = 'gc-eg-msg' + (bad ? ' bad' : ''); } }
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var op = t.closest('[data-eg-open]'), pk = t.closest('[data-eg-pick]'), cm = t.closest('[data-eg-cmp]');
  if (!op && !pk && !cm) return;
  ev.preventDefault(); ev.stopPropagation();
  if (op) { EG.open(op.getAttribute('data-eg-open')); return; }
  if (cm) { EG.openCompare(cm.getAttribute('data-eg-cmp')); return; }
  if (pk) {
    pk.disabled = true;
    var id = pk.getAttribute('data-eg-pick'), key = pk.getAttribute('data-eg-key');
    EG.pick(key, id).then(function(r){
      if (!r || !r.ok) { pk.disabled = false; msgIn(pk, 'Not changed: ' + ((r && r.why) || ''), true); return; }
      var p = r.post || {}, nm = s((byId(id) || {}).name) || 'it';
      var t2 = '⭐ ' + nm + ' is used for the portal, proposal, send and the bid.' + (p.replaced && p.replaced.length ? ' It replaces the unsigned one in the portal (that one is archived, not deleted).' : '') + (p.kept && p.kept.length ? ' The signed one stays in the portal; this is added beside it as the next version.' : '');
      var el = D.querySelector('.gc-eg[data-eg-key="' + key.replace(/"/g, '\\"') + '"] [data-eg-msg]'); if (el) { el.textContent = t2; el.className = 'gc-eg-msg'; }
    }, function(e){ pk.disabled = false; warn(e); });
  }
}, true);

/* ── start: wrap what is there now, and again when the rest of the page arrives ── */
function hook(){ var a = wrapSaved(), b = wrapPBM(), c = wrapBid(); return a && b && c; }
(function go(n){ hook(); var rs = false; try { rs = typeof renderSaved === 'function' && !!renderSaved.__eg; } catch (e) {} if (n < 40 && !(rs && W._gcJobBid && W._gcJobBid.__eg && W._gcPBMANUAL && W._gcPBMANUAL.estimates && W._gcPBMANUAL.estimates.__eg)) later(function(){ go(n + 1); }, 750); })(0);
later(function(){ loadPicks(true); }, 2500);
D.addEventListener('visibilitychange', function(){ if (!D.hidden) loadPicks(true); });
EG._test = { all: all, group: group, autoPick: autoPick, stat: stat, posted: posted, isPlan: isPlan, feeding: feeding, picks: function(){ return JSON.parse(JSON.stringify(PICKS)); }, tradesOf: tradesOf, groupSaved: groupSaved };
try { console.log('[GC] 📁 One entry per job: 📐 PlanBuilder + ✍️ manual estimates, ⭐ the one used, ⚖ compare (patch ESTGROUP) — _gcESTGROUP'); } catch (e) {}
})();
</script>
