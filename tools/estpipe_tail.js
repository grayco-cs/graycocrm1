/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch ESTPIPE (owner 12/8): "Shouldn't the jobs we are estimating commercially that have an actual estimate show up in
   Pipeline? Only jobs that are finalized estimates show up there … I need to see those jobs on Projects."

   THE RULE — an estimate (any status, a Draft too) with a job name or client AND a real sell total (> 0, or at least one
   priced line) makes / keeps ONE Pipeline job (status 'estimating'), linked both ways (est.pid · the job's estimateIds).
     · every copy of the estimates this page holds is read: the 📐 Estimates list (crm.estimates), the builder's own list,
       _gcEstimatesState and _gcEST.all() — the old Estimate Builder (mats / labor), the Job Estimator (lines; its draft_*
       autosaves), 📐 PlanBuilder estimates (source 'planbuilder') and the bid hub's / planroom bids once they are an
       estimate (sub bids go into the job's estimate; a bid-only lead without a priced estimate makes nothing).
     · the versions of one job are ONE group: the same job (pid), lead, plan, estimate id on a job, name + street address,
       or client + street address. The job's "Est. $" (estValue — never the contract, P&L, revenue or backlog) is the
       total of the most recently edited priced version; the versions are listed on the job (estPipe.versions).
     · an existing job of that group (linked, or the same name / client + address): a Pipeline job (bidding / estimating)
       is linked and its Est. $ kept current; a lost / cancelled / archived / deleted one is left as it is (never revived,
       nothing made); a real-work job (active, approved, on hold, completed) is not touched.
     · the job is made through the CRM's own "a person made a job" path (_gcSelfAddJob: stamped, a person's save), with
       a fixed id per job (PRJ_ep…) so two computers can never make two copies; estimator = the estimate's author (patch
       MYSCOPE scopes on it). Later edits go through _gcxPatchJob (stamped, per field — another browser cannot undo them).
   WHO RUNS IT — the Owners / admins, the office and the estimators, and the estimate's own author, on their own computer:
     · when an estimate is saved on this computer (the builders' saves) and once when the CRM has loaded — no timer;
     · BACKFILL: once per computer (Owner / office / estimator), the priced estimates edited before this release and in the
       last 12 months; older ones and anything already linked are skipped. Each job made carries estPipe.made { at, by,
       via, estId, estName, total } — the log (💎 → 🧾 Jobs made from estimates, and the small panel after a backfill) —
       with ↩ Undo (archives the job, never deletes; ↺ Restore puts it back).
   THE STAGE ON PROJECTS — next to the status of a Pipeline job: "📤 Bid sent" once an estimate of the job was sent, and
   "🤝 Negotiating" (job.bidStage) set / cleared by one tap by an estimator, a PM or an Owner — no pop-up.
   API: window._gcEstPipe = { run, forEstimate, wants, groups, plan, undo, restore, setNeg, chip, log, panel, stats }
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W){
'use strict';
if (W.__GC_ESTPIPE__) return; W.__GC_ESTPIPE__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function nowIso(){ return new Date().toISOString(); }
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function warn(e){ try { console.warn('[GC ESTPIPE]', e && e.message || e); } catch (x) {} }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function crm(){ return W._crm || {}; }
var YEAR = 365 * 864e5;
/* the release: estimates last edited before it are the BACKFILL's (an Owner / office / estimator computer, once) */
var SINCE = ts(W.__GC_ESTPIPE_SINCE__) || ts('2026-12-08T18:00:00Z');
var BF_KEY = 'gc_estpipe_bf_v1';
var STATS = { runs: 0, made: 0, linked: 0, updated: 0, skippedDead: 0, skippedReal: 0, estLinked: 0, lastRun: '', err: '' };

/* ── who ── */
var WHO = { at: 0, v: null };
function who(){
  if (WHO.v && Date.now() - WHO.at < 5000) return WHO.v;
  var email = ''; try { email = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = null; try { if (typeof W._gcMeUser === 'function') u = W._gcMeUser(); } catch (e) {}
  var byE = email && arr(crm().users).filter(function(x){ return low(x.email) === email; })[0]; if (byE) u = byE;
  u = u || {};
  var role = low(u.role) + ' ' + low(u.profile);
  try { if (W._gcRP && typeof W._gcRP.role === 'function') role += ' ' + low(W._gcRP.role()); } catch (e) {}
  var admin = false; try { admin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  if (!admin) admin = /\badmin/.test(role) || low(u.payType) === 'owner';
  var office = /office/.test(role) || /^office@/.test(email);
  var canMake = false; try { canMake = typeof W._gcCanCreateProject === 'function' && !!W._gcCanCreateProject(); } catch (e) {}
  var estimator = /estimat/.test(role);
  var pm = /project manager|\bpm\b|\bapm\b/.test(role);
  WHO = { at: Date.now(), v: { email: email, name: s(u.name), admin: admin, office: office, estimator: estimator, pm: pm, desk: !!email && (admin || office || estimator || canMake) } };
  return WHO.v;
}
function signedIn(){ return !!who().email; }

/* ── the estimates (every copy; the newest copy of each id wins) ── */
function stampOf(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt), c = s(e && e._draftSavedAt); var m = a > b ? a : b; return c > m ? c : m; }
function editedAt(e){ return ts(e && (e.savedAt || e._draftSavedAt || e.updatedAt || e.updated || e.date || e.createdAt || e.created)); }
function builderEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }   /* eslint-disable-line no-undef */
function dead(kind, id){
  try { if (W._gcxDeadIds) { var m = W._gcxDeadIds(kind) || {}; return !!m[id]; } } catch (e) {}   /* one cached map per kind */
  try { return !!(W._gcIsTombstoned && W._gcIsTombstoned(kind, id)); } catch (e) { return false; }
}
function estOut(e){
  if (!e || !s(e.id)) return true;
  if (e.deleted === true || e._deleted === true || e.archived === true || e.isTemplate || /^template$/i.test(s(e.status))) return true;
  if (e._supersededBy || e._promotedTo) return true;   /* a copy another record replaced: that record is the version */
  return dead('estimates', s(e.id));
}
var EMEMO = { sig: '', list: [] };
function allEsts(){
  var L = [arr(crm().estimates), arr(W._gcEstimatesState), arr(builderEsts())];
  try { if (W._gcEST && typeof W._gcEST.all === 'function') L.push(arr(W._gcEST.all())); } catch (e) {}
  var sig = L.map(function(x){ return x.length + ':' + (x[0] ? stampOf(x[0]) : '') + ':' + (x.length ? stampOf(x[x.length - 1]) : ''); }).join('|');
  if (sig === EMEMO.sig && EMEMO.list) return EMEMO.list;
  var by = {};
  L.forEach(function(l){ l.forEach(function(e){ var id = s(e.id); if (!id) return; var o = by[id]; if (!o || stampOf(e) > stampOf(o)) by[id] = e; }); });
  var out = Object.keys(by).map(function(k){ return by[k]; }).filter(function(e){ return !estOut(e); });
  EMEMO = { sig: sig, list: out };
  return out;
}

/* ── one estimate: who / what / how much ── */
function baseName(v){
  return low(v).replace(/\(untitled draft\)/g, '').replace(/[–—]/g, '-').replace(/\s+-\s+(draft estimate|estimate|final quote|quote|bid|proposal)$/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function normT(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function street(a){ var m = /^\s*([1-9]\d*)\s+([A-Za-z][A-Za-z0-9]*)/.exec(s(a)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }
function nameOf(e){ var n = s(e.name || e.title || e.projName).replace(/\(untitled draft\)/ig, '').replace(/\s+[—-]\s+(Draft Estimate|Final Quote)$/i, '').trim(); return n; }
function clientOf(e){ return s(e.client || e.gc || e.subToCompany || e.customer || e.company); }
function pidOf(e){ return s(e && (e.pid || e.jobId || e.projectId)); }
function authorOf(e){ return s(e.estimator || e.by || e._draftBy || e.estimatedBy || e.createdBy || e.pbLinkedBy || e.author); }
function linePrice(l){
  if (!l || typeof l !== 'object') return 0;
  var q = num(l.qty != null ? l.qty : (l.hrs != null ? l.hrs : 1)) || 0;
  var c = num(l.charge) || num(l.sell) || num(l.total) || num(l.lineTotal);
  if (c) return c;
  var u = num(l.price) || num(l.uc) || num(l.unitPrice) || num(l.rate) || num(l.cost) || num(l.unitCost);
  return u * (q || (l.qty == null && l.hrs == null ? 1 : 0));
}
function totalOf(e){
  var v = num(e.totalCharge) || num(e.total) || num(e.quoteTotal) || num(e.grandTotal) || num(e.sellTotal) || num(e.amount) || num(e.bidAmount);
  if (v > 0) return r2(v);
  var t = 0; [e.lines, e.mats, e.labor, e.items, e.lineItems].forEach(function(L){ arr(L).forEach(function(l){ t += linePrice(l); }); });
  if (t > 0) {
    var pv = num(e.priceVal), pt = low(e.priceType);
    if (pv > 0 && pv < 95 && pt === 'margin') t = t / (1 - pv / 100);
    else if (pv > 0 && pt === 'markup') t = t * (1 + pv / 100);
    return r2(t);
  }
  try { if (W._gcEstimateInfo) { var i = W._gcEstimateInfo(e); if (i && num(i.total) > 0) return r2(i.total); } } catch (x) {}
  return 0;
}
function lostEst(e){ return /lost|declin|reject|cancel|void/i.test(s(e.status)); }
function sentEst(e){
  if (/sent|submit|pending|negotiat|accept|sign|won|award|approv/i.test(s(e.status))) return true;
  return !!(e.sentPdf || arr(e.sentPdfs).length || s(e.sentDate) || s(e.sentAt) || s(e._sentAt) || s(e.portalPostedAt) || s(e.signedAt));
}

/* ── the groups: one per job ── */
function groups(list){
  list = list || allEsts();
  var parent = {}, keyOwner = {};
  function find(x){ while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  function join(a, b){ a = find(a); b = find(b); if (a !== b) parent[b] = a; }
  list.forEach(function(e){ parent[s(e.id)] = s(e.id); });
  var byName = {};
  list.forEach(function(e){
    var id = s(e.id), keys = [];
    var p = pidOf(e); if (p) keys.push('p:' + p);
    if (s(e.leadId)) keys.push('l:' + s(e.leadId));
    if (s(e.fromPlan)) keys.push('pl:' + s(e.fromPlan));
    if (s(e.estBuilderId)) keys.push('e:' + s(e.estBuilderId));
    var c = normT(clientOf(e)), st = street(e.address);
    if (c && st) keys.push('c:' + c + '|' + st);
    var n = baseName(nameOf(e)); if (n) (byName[n] = byName[n] || []).push(e);
    keys.forEach(function(k){ if (keyOwner[k]) join(keyOwner[k], id); else keyOwner[k] = id; });
  });
  /* the same name: one job per street address; a version without an address joins when the name has one address only */
  Object.keys(byName).forEach(function(n){
    var L = byName[n], bySt = {};
    L.forEach(function(e){ var k = street(e.address) || ''; (bySt[k] = bySt[k] || []).push(e); });
    var streets = Object.keys(bySt).filter(Boolean);
    streets.forEach(function(k){ var a = bySt[k]; for (var i = 1; i < a.length; i++) join(s(a[0].id), s(a[i].id)); });
    var none = bySt[''] || [];
    if (none.length) {
      for (var i = 1; i < none.length; i++) join(s(none[0].id), s(none[i].id));
      if (streets.length === 1) join(s(bySt[streets[0]][0].id), s(none[0].id));
    }
  });
  var G = {};
  list.forEach(function(e){ var r = find(s(e.id)); (G[r] = G[r] || []).push(e); });
  return Object.keys(G).map(function(r){ return summary(G[r]); });
}
function summary(L){
  L = L.slice().sort(function(a, b){ return editedAt(b) - editedAt(a) || (stampOf(b) > stampOf(a) ? 1 : -1); });
  var latest = L[0], priced = L.filter(function(e){ return totalOf(e) > 0 && !lostEst(e); }), lp = priced[0] || null;
  var named = L.filter(function(e){ return nameOf(e) || clientOf(e); })[0] || latest;
  var nm = nameOf(named) || (clientOf(named) ? clientOf(named) + ' — Estimate' : '');
  var addr = ''; L.some(function(e){ if (s(e.address)) { addr = s(e.address); return true; } return false; });
  var client = ''; L.some(function(e){ if (clientOf(e)) { client = clientOf(e); return true; } return false; });
  var lead = ''; L.some(function(e){ if (s(e.leadId)) { lead = s(e.leadId); return true; } return false; });
  var author = ''; [lp].concat(L).some(function(e){ if (e && authorOf(e)) { author = authorOf(e); return true; } return false; });
  var pids = {}; L.forEach(function(e){ var p = pidOf(e); if (p) pids[p] = 1; });
  var ident = baseName(nm) + '|' + (street(addr) || normT(client));
  return { ests: L, ids: L.map(function(e){ return s(e.id); }), latest: latest, priced: lp, total: lp ? totalOf(lp) : 0, name: nm, client: client, address: addr,
    leadId: lead, author: author, pids: Object.keys(pids), sent: L.some(sentEst), lost: !!lp && lostEst(latest) && latest !== lp,
    at: editedAt(lp || latest), ident: ident, plan: L.some(function(e){ return s(e.source) === 'planbuilder' || /^est_pb_/.test(s(e.id)); }),
    commercial: L.some(function(e){ return !!s(e.gc) || /commercial|industrial|government/i.test(s(e.type) + ' ' + s(e.jobType)) || /planroom|planhub|buildingconnected|bid ?hub|bid portal/i.test(s(e.source)); }) };
}

/* ── the jobs ── */
function projects(){ return arr(crm().projects); }
var PIPE = /^(bidding|estimating|)$/i;
var DEADST = /lost|cancel|dead|declin|void|archiv|reject/i;
function stOf(p){ return low(p.status); }
function isDeadJob(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || DEADST.test(stOf(p)) || dead('projects', s(p.id)); }
function isPipeJob(p){ return !!p && !isDeadJob(p) && PIPE.test(stOf(p)); }
function hash(str){ var h1 = 5381, h2 = 52711; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = (h1 * 33) ^ c; h2 = (h2 * 33) ^ c; } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); }
function fixedId(g){ return 'PRJ_ep' + hash(g.ident || g.ids.slice().sort()[0]); }
var PIDX = { ref: null, len: -1, byId: {}, byEst: {}, byName: {}, byCS: {} };
function pindex(){
  var P = projects();
  if (PIDX.ref === crm().projects && PIDX.len === P.length) return PIDX;
  var I = { ref: crm().projects, len: P.length, byId: {}, byEst: {}, byName: {}, byCS: {} };
  P.forEach(function(p){
    var id = s(p.id); if (!id) return; I.byId[id] = p;
    [p.estimateId, p._lastEstId, p.estId].concat(arr([]), Array.isArray(p.estimateIds) ? p.estimateIds : [], p.estPipe && Array.isArray(p.estPipe.ids) ? p.estPipe.ids : []).forEach(function(x){ x = s(x); if (x) (I.byEst[x] = I.byEst[x] || []).push(p); });
    var n = baseName(p.name); if (n) (I.byName[n] = I.byName[n] || []).push(p);
    var c = normT(p.client || p.customer), st = street(p.address); if (c && st) (I.byCS[c + '|' + st] = I.byCS[c + '|' + st] || []).push(p);
  });
  PIDX = I; return I;
}
/* the existing job of a group, or null (pipeline first, then any live job, then a dead one) */
function jobOf(g){
  var I = pindex(), C = [];
  g.pids.forEach(function(p){ if (I.byId[p]) C.push(I.byId[p]); });
  g.ids.forEach(function(id){ (I.byEst[id] || []).forEach(function(p){ C.push(p); }); });
  if (I.byId[fixedId(g)]) C.push(I.byId[fixedId(g)]);
  if (!C.length) {
    var n = baseName(g.name), a = street(g.address), c = normT(g.client);
    (I.byName[n] || []).forEach(function(p){
      var pa = street(p.address), pc = normT(p.client || p.customer);
      var addrOk = (pa === a) || !pa || !a, clientOk = !pc || !c || pc === c;
      if (addrOk && clientOk) C.push(p);
    });
    if (c && a) (I.byCS[c + '|' + a] || []).forEach(function(p){ C.push(p); });
  }
  if (!C.length) return null;
  return C.filter(isPipeJob)[0] || C.filter(function(p){ return !isDeadJob(p); })[0] || C[0];
}

/* ── what to do with a group (pure) ── */
function eligible(g, opt){
  opt = opt || {};
  if (!(g.name || g.client)) return 'no name or client';
  if (!opt.force && !(g.total > 0)) return 'no priced estimate';
  if (g.lost) return 'the estimate is marked lost';
  if (!opt.force && g.at && Date.now() - g.at > YEAR) return 'older than 12 months';
  return '';
}
function versions(g){ return g.ests.slice(0, 20).map(function(e){ return { id: s(e.id), name: nameOf(e) || s(e.num), total: totalOf(e), at: new Date(editedAt(e) || Date.now()).toISOString(), status: s(e.status) || (e._isDraft ? 'Draft' : ''), by: authorOf(e), plan: s(e.source) === 'planbuilder' }; }); }
function plan(g, opt){
  var p = jobOf(g), why = eligible(g, opt);
  if (p) {
    if (isDeadJob(p)) return { act: 'dead', job: p };
    if (!isPipeJob(p)) return { act: 'real', job: p };
    if (why && why !== 'older than 12 months' && !(g.total > 0)) return { act: 'none', job: p, why: why };
    return { act: 'link', job: p };
  }
  if (why) return { act: 'none', why: why };
  return { act: 'make' };
}

/* ── writing ── */
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
function epOf(p){ return (p && p.estPipe && typeof p.estPipe === 'object') ? p.estPipe : {}; }
function estFrom(g){ var e = g.priced || g.latest; return { file: 'estimate ' + (s(e.num || e.po) ? '#' + s(e.num || e.po) : (nameOf(e) || s(e.id))), estId: s(e.id), amount: g.total, at: nowIso(), estAt: new Date(g.at || Date.now()).toISOString(), by: who().name || 'CRM', via: 'estpipe' }; }
/* a job this rule made or linked (estPipe), or one no version points to yet; a job already linked by a person is left alone */
function ours(p, g){ var ep = epOf(p); return !!(ep.made || ep.ids) || g.pids.indexOf(s(p.id)) < 0; }
/* the jobs with a sent estimate (one map per estimates list — the Projects rows read it in O(1)) */
var SENT = { sig: null, m: {} };
function sentMap(){ var L = allEsts(); if (SENT.sig === EMEMO.sig) return SENT.m; var m = {}; L.forEach(function(e){ var p = pidOf(e); if (p && sentEst(e) && !lostEst(e)) m[p] = 1; }); SENT = { sig: EMEMO.sig, m: m }; return m; }
function linkPatch(p, g){
  var ep = epOf(p), vs = versions(g), patch = {}, ch = false;
  var ids = {}; arr([]).concat(Array.isArray(p.estimateIds) ? p.estimateIds : []).forEach(function(x){ ids[s(x)] = 1; });
  var newIds = g.ids.filter(function(x){ return !ids[x]; });
  if (newIds.length) { patch.estimateIds = (Array.isArray(p.estimateIds) ? p.estimateIds : []).concat(newIds).slice(-60); ch = true; }
  if (!s(p.estimateId) && g.priced) { patch.estimateId = s(g.priced.id); ch = true; }
  /* the Est. $: the newest priced version — unless a person typed the estimate (CONTRACTAMT's rule) or a newer paper set it */
  var typed = p._fe && p._fe.estValue && !p.estimateFrom;
  var ef = p.estimateFrom || {}, efAt = ts(ef.estAt || ef.at);
  if (g.total > 0 && !typed && Math.abs(num(p.estValue) - g.total) >= 0.01 && (ef.via === 'estpipe' || !efAt || g.at >= efAt || s(ef.estId) === s(g.priced && g.priced.id)) && !(g.priced && s(ef.estId) === s(g.priced.id) && Math.abs(num(ef.amount) - g.total) < 0.01)) { patch.estValue = g.total; patch.estimateFrom = estFrom(g); ch = true; }   /* patch ESTSTAMP: the stamp already matches → not again */
  var sig = function(o){ return JSON.stringify([o.latestId, o.total, !!o.sent, arr(o.versions).map(function(v){ return v.id + ':' + v.total; })]); };
  var nextEp = Object.assign({}, ep, { ids: g.ids.slice(0, 60), latestId: s(g.priced ? g.priced.id : g.latest.id), total: g.total, sent: g.sent, versions: vs, at: ep.at || nowIso() });
  if (sig(ep) !== sig(nextEp)) { nextEp.updatedAt = nowIso(); patch.estPipe = nextEp; ch = true; }
  if (!s(p.estimator) && g.author) { patch.estimator = g.author; ch = true; }
  if (!s(p.leadId) && g.leadId) { patch.leadId = g.leadId; ch = true; }
  return ch ? patch : null;
}
/* the estimate → its job (est.pid) for the versions that have none: only ones nobody is editing now (30 min) or this
   computer's own; written like the CRM's estimate → job link (_gcEstimateToBidding's writeback), stamped so it sticks */
var RECENT = {};
function linkEsts(g, pid){
  var me = low(who().name), quiet = Date.now() - 30 * 60000;
  var ids = {}; g.ests.forEach(function(e){ if (!pidOf(e) && (editedAt(e) < quiet || RECENT[s(e.id)] || (me && low(authorOf(e)) === me))) ids[s(e.id)] = 1; });
  var n = Object.keys(ids).length; if (!n) return 0;
  var at = nowIso();
  var f = function(e){ return (e && ids[s(e.id)] && !pidOf(e)) ? Object.assign({}, e, { pid: pid, estPipeAt: at, updatedAt: at }) : e; };
  try { if (W._gcSetEstimates) W._gcSetEstimates(function(prev){ return Array.isArray(prev) ? prev.map(f) : prev; }); } catch (e) { warn(e); }
  try { if (W._crm && Array.isArray(W._crm.estimates)) { W._crm.estimates = W._crm.estimates.map(f); QUIET = true; try { if (W._gcApplySync) W._gcApplySync('estimates', W._crm.estimates); } finally { QUIET = false; } } } catch (e) { warn(e); }
  try { if (W.idbGet && W.idbSet) Promise.resolve(W.idbGet('estimates')).then(function(list){ if (!Array.isArray(list)) return; QUIET = true; try { W.idbSet('estimates', list.map(f)); } finally { QUIET = false; } }, function(){}); } catch (e) { warn(e); }
  g.ests.forEach(function(e){ if (ids[s(e.id)]) { try { e.pid = pid; } catch (x) {} } });
  STATS.estLinked += n; EMEMO.sig = '';
  return n;
}
function typeOf(g){
  var t = ''; g.ests.some(function(e){ if (s(e.type) && /reno|commercial|residential|insurance|roof|new/i.test(s(e.type))) { t = s(e.type); return true; } return false; });
  if (t) return t;
  if (g.commercial) return 'Commercial Reno';
  try { var l = g.leadId && arr(crm().leads).filter(function(x){ return s(x.id) === g.leadId; })[0]; if (l && /commercial|industrial|government/i.test(s(l.type) + ' ' + s(l.projectType) + ' ' + s(l.leadKind))) return 'Commercial Reno'; } catch (e) {}
  return 'Residential Reno';
}
function make(g, via){
  if (typeof W._gcSelfAddJob !== 'function') return null;
  var id = fixedId(g), at = nowIso(), me = who().name || 'CRM', e = g.priced || g.latest;
  var po = ''; try { var used = projects().map(function(p){ return p.autoPO || p.po; }).filter(Boolean); if (typeof W.nextPO === 'function') po = s(W.nextPO(used)); } catch (x) {}
  var extra = {
    id: id, status: 'estimating', contract: 0, estValue: g.total, estimateFrom: estFrom(g), estimateId: s(e.id), estimateIds: g.ids.slice(0, 60),
    estimator: g.author || '', leadId: g.leadId || '', source: g.plan ? 'PlanBuilder estimate' : 'Estimate Builder', createdFrom: 'estimate',
    keepAsJob: true,
    estPipe: { made: { at: at, by: me, via: via, estId: s(e.id), estName: nameOf(e) || s(e.num) || s(e.id), total: g.total, versions: g.ids.length },
      ids: g.ids.slice(0, 60), latestId: s(e.id), total: g.total, sent: g.sent, versions: versions(g), at: at },
    statusLog: [{ from: '', to: 'estimating', at: at, why: 'a priced estimate (' + (nameOf(e) || s(e.id)) + ')', by: 'auto' }]
  };
  if (po) extra.autoPO = po;
  var j = null;
  try { j = W._gcSelfAddJob({ name: g.name || g.client, client: g.client, address: g.address, type: typeOf(g), notes: '', extra: extra }, 'estimate'); } catch (x) { warn(x); }
  if (!j) return null;
  STATS.made++; PIDX.len = -1;
  try { var L = JSON.parse(localStorage.getItem('gc_estpipe_log') || '[]'); L.push({ at: at, pid: id, name: g.name, by: me, via: via, estId: s(e.id), total: g.total }); localStorage.setItem('gc_estpipe_log', JSON.stringify(L.slice(-200))); } catch (x) {}
  return j;
}

/* ── one pass ── */
function mayRun(g){
  var w = who(); if (!w.email) return false;
  if (w.desk) return true;
  var me = low(w.name); if (!me) return false;
  return g.ests.some(function(e){ return low(authorOf(e)) === me || low(e._draftBy) === me; });
}
var BUSY = false, QUIET = false;
function run(opt){
  opt = opt || {};
  if (BUSY || !signedIn() || !projects().length || typeof W._gcxPatchJob !== 'function') return null;
  BUSY = true; STATS.runs++; STATS.lastRun = nowIso();
  var out = { made: [], linked: [], dead: 0, real: 0 };
  try {
    var bf = !!opt.backfill;
    groups().forEach(function(g){
      if (!g.priced) return;
      if (!bf && !opt.all && g.at < SINCE) return;   /* before the release: the backfill's */
      if (!mayRun(g)) return;
      var pl = plan(g, opt);
      if (pl.act === 'dead') { STATS.skippedDead++; out.dead++; return; }
      if (pl.act === 'real') { STATS.skippedReal++; out.real++; return; }
      if (pl.act === 'link') {
        if (bf && g.at < SINCE && (g.pids.indexOf(s(pl.job.id)) >= 0 || epOf(pl.job).ids)) return;   /* the backfill skips what is already linked */
        if (!ours(pl.job, g)) return;   /* a job a person already linked its estimate to: CONTRACTAMT keeps its Est. $ — nothing written here */
        var pt = linkPatch(pl.job, g);
        if (pt) { STATS.updated++; out.linked.push(s(pl.job.id)); patchJob(pl.job.id, pt, 'Estimate ' + money(g.total) + ' (estimate → Pipeline)'); }
        linkEsts(g, s(pl.job.id));
        return;
      }
      if (pl.act === 'make') {
        var j = make(g, bf && g.at < SINCE ? 'backfill' : 'auto');
        if (j) { out.made.push(s(j.id)); linkEsts(g, s(j.id)); }
      }
    });
  } catch (e) { STATS.err = s(e && e.message || e); warn(e); }
  BUSY = false;
  if (out.made.length) { PIDX.len = -1; try { if (W.GC && W.GC.toast && !opt.silent) W.GC.toast('🧾 ' + out.made.length + ' estimate' + (out.made.length === 1 ? '' : 's') + ' added to Pipeline (Projects)', 'ok'); } catch (e) {} }
  return out;
}
/* one estimate (the builders' "📁 Create Project (Bidding)", a save, the estimate PDF): its job id or null — synchronous */
function forEstimate(est, opt){
  opt = opt || {};
  try {
    if (!est || !signedIn()) return null;
    if (s(est.id)) RECENT[s(est.id)] = 1;
    var list = allEsts().filter(function(e){ return s(e.id) !== s(est.id); }).concat([est]);
    var g = groups(list).filter(function(x){ return x.ids.indexOf(s(est.id)) >= 0; })[0]; if (!g) return null;
    var pl = plan(g, { force: !!opt.force });
    if (pl.act === 'link' || ((pl.act === 'none') && pl.job && isPipeJob(pl.job))) {
      if (!ours(pl.job, g)) return s(pl.job.id);
      var pt = linkPatch(pl.job, g); if (pt) patchJob(pl.job.id, pt, 'Estimate ' + money(g.total) + ' (estimate → Pipeline)');
      linkEsts(g, s(pl.job.id)); return s(pl.job.id);
    }
    if (pl.act === 'real') return s(pl.job.id);   /* a real-work job: the estimate belongs to it (nothing changed on the job) */
    if (pl.act !== 'make') return null;
    var j = make(g, opt.force ? 'button' : 'auto'); if (!j) return null;
    linkEsts(g, s(j.id));
    return s(j.id);
  } catch (e) { warn(e); return null; }
}
/* the old builder's save: make the job without asking when the rule says so (no confirm) */
function wants(est){ try { if (!est) return false; var g = groups(allEsts().filter(function(e){ return s(e.id) !== s(est.id); }).concat([est])).filter(function(x){ return x.ids.indexOf(s(est.id)) >= 0; })[0]; return !!g && plan(g).act === 'make'; } catch (e) { return false; } }

/* ── backfill: once per computer (Owner / office / estimator) ── */
function bfDone(){ try { return !!localStorage.getItem(BF_KEY); } catch (e) { return true; } }
function backfill(force){
  var w = who(); if (!w.email || !w.desk) return null;
  if (!force && bfDone()) return null;
  var r = run({ backfill: true, silent: true });
  if (!r) return null;
  try { localStorage.setItem(BF_KEY, JSON.stringify({ at: nowIso(), by: w.name, made: r.made.length, linked: r.linked.length })); } catch (e) {}
  if (r.made.length) later(function(){ panel(true); }, 600);
  return r;
}

/* ── the log + ↩ Undo (archive, never delete) ── */
function canUndo(){ var w = who(); return !!w.email && w.desk; }
function log(){
  return projects().filter(function(p){ return epOf(p).made; }).map(function(p){ var m = epOf(p).made; return { pid: s(p.id), name: s(p.name), status: s(p.status), archived: p.archived === true, undone: epOf(p).undone || null, at: s(m.at), by: s(m.by), via: s(m.via), estId: s(m.estId), estName: s(m.estName), total: num(epOf(p).total || m.total) }; })
    .sort(function(a, b){ return b.at.localeCompare(a.at); });
}
function undo(pid){
  var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0]; if (!p || !epOf(p).made) return Promise.resolve(false);
  if (!canUndo()) return Promise.resolve(false);
  var at = nowIso(), by = who().name || who().email;
  var ep = Object.assign({}, epOf(p), { undone: { at: at, by: by } });
  return patchJob(pid, { archived: true, archivedAt: at, archivedBy: by, archivedWhy: 'Undo — made from an estimate (estimate → Pipeline)', estPipe: ep }, 'Undo: job made from an estimate').then(function(ok){
    try { if (ok && W.GC && W.GC.toast) W.GC.toast('↩ ' + s(p.name) + ' archived (not deleted) — ↺ Restore in 🧾 Jobs made from estimates', 'ok'); } catch (e) {}
    paintPanel(); return ok;
  });
}
function restore(pid){
  var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0]; if (!p || !canUndo()) return Promise.resolve(false);
  var ep = Object.assign({}, epOf(p)); var u = ep.undone; delete ep.undone; ep.restored = { at: nowIso(), by: who().name, was: u || null };
  return patchJob(pid, { archived: false, archivedAt: '', archivedWhy: '', estPipe: ep }, 'Restore: job made from an estimate').then(function(ok){ paintPanel(); return ok; });
}

/* ── 🤝 Negotiating (one tap) ── */
function canNeg(p){ var w = who(); if (!w.email) return false; if (w.desk || w.pm) return true; var me = low(w.name); return !!me && (low(p.pm) === me || low(p.estimator) === me); }
function setNeg(pid, on){
  var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0]; if (!p || !canNeg(p)) return Promise.resolve(false);
  var at = nowIso(), by = who().name || who().email;
  var patch = { bidStage: on ? 'negotiating' : '', bidStageAt: at, bidStageBy: by, bidStageLog: arr(p.bidStageLog).concat([{ to: on ? 'negotiating' : '', at: at, by: by }]).slice(-20) };
  return patchJob(pid, patch, on ? '🤝 Negotiating' : 'Negotiating cleared');
}
var PILL = { fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: '1px 7px', marginLeft: 5, whiteSpace: 'nowrap', display: 'inline-block', lineHeight: '15px', verticalAlign: 'middle' };
function chip(jt, e){
  try {
    if (!jt || !e || jt.archived === true || jt.deleted === true || !PIPE.test(stOf(jt))) return null;   /* the row is drawn: O(1), no list read */
    var neg = low(jt.bidStage) === 'negotiating', sent = !!epOf(jt).sent || !!s(jt.proposalSentAt) || !!sentMap()[s(jt.id)], may = canNeg(jt), kids = [];
    var stop = function(ev){ try { ev.stopPropagation(); } catch (x) {} };
    if (neg) kids.push(e.jsx(may ? 'button' : 'span', { key: 'n', type: may ? 'button' : undefined, 'data-gc-ep-neg': '1', title: may ? 'Negotiating — tap to clear' : 'Negotiating', onClick: may ? function(ev){ stop(ev); setNeg(jt.id, false); } : undefined,
      style: Object.assign({}, PILL, { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', cursor: may ? 'pointer' : 'default', fontFamily: 'inherit' }), children: '🤝 Negotiating' }));
    else if (sent) kids.push(e.jsx('span', { key: 's', 'data-gc-ep-sent': '1', title: 'An estimate of this job was sent', style: Object.assign({}, PILL, { background: '#e0f2fe', color: '#075985', border: '1px solid #7dd3fc' }), children: '📤 Bid sent' }));
    else if (epOf(jt).made || epOf(jt).ids) kids.push(e.jsx('span', { key: 'd', 'data-gc-ep-est': '1', title: 'Estimating — draft estimate(s), not sent yet', style: Object.assign({}, PILL, { background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }), children: 'Estimating' }));
    if (!neg && may) kids.push(e.jsx('button', { key: 'b', type: 'button', 'data-gc-ep-negbtn': '1', title: 'Mark this bid 🤝 Negotiating', onClick: function(ev){ stop(ev); setNeg(jt.id, true); },
      style: Object.assign({}, PILL, { background: '#fff', color: '#92400e', border: '1px dashed #fcd34d', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }), children: '🤝' }));
    var ep = epOf(jt);
    if (ep.made && !ep.undone && canUndo()) kids.push(e.jsx('button', { key: 'u', type: 'button', 'data-gc-ep-undo': '1', title: 'Made from estimate ' + s(ep.made.estName) + ' by ' + s(ep.made.by) + ' ' + s(ep.made.at).slice(0, 10) + ' — ↩ Undo archives it (never deleted)', onClick: function(ev){ stop(ev); undo(jt.id); },
      style: Object.assign({}, PILL, { background: '#fff', color: '#64748b', border: '1px solid #e2e8f0', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }), children: '↩' }));
    if (!kids.length) return null;
    return e.jsx('span', { 'data-gc-ep': s(jt.id), onClick: stop, style: { display: 'inline-flex', alignItems: 'center' }, children: kids });
  } catch (x) { warn(x); return null; }
}

/* ── the small panel (no pop-up, no overlay): the jobs made from estimates, ↩ Undo / ↺ Restore ── */
function paintPanel(){ if (D.getElementById('gc-ep-panel')) panel(true); }
function panel(open){
  var el = D.getElementById('gc-ep-panel');
  if (!el) {
    if (!open || !D.body) return;
    el = D.createElement('div'); el.id = 'gc-ep-panel'; el.setAttribute('data-gc-keep', '1');
    el.style.cssText = 'position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482000;width:min(380px,calc(100vw - 24px));max-height:60vh;overflow:auto;background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:12.5px Inter,-apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.14)';
    el.addEventListener('click', function(ev){
      var t = ev.target.closest && ev.target.closest('[data-ep]'); if (!t) return;
      var k = t.getAttribute('data-ep'), pid = t.getAttribute('data-pid');
      if (k === 'x') el.remove(); else if (k === 'undo') undo(pid); else if (k === 'restore') restore(pid);
    });
    D.body.appendChild(el);
  }
  var L = log().slice(0, 60), b = 'style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:2px 8px;font:600 12px inherit;cursor:pointer;color:#1f2937"';
  el.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>🧾 Jobs made from estimates</b><button type="button" data-ep="x" ' + b + '>✕</button></div>' +
    '<div style="color:#475569;margin:3px 0 6px">A priced estimate (a draft too) puts its job in Pipeline. ↩ Undo archives the job — never deleted.</div>' +
    (L.length ? L.map(function(x){
      var gone = x.archived || x.undone;
      return '<div data-ep-row="' + esc(x.pid) + '" style="border-top:1px solid #f1f5f9;padding:5px 0;display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><b>' + esc(x.name) + '</b> · Est. ' + esc(money(x.total)) +
        '<div style="color:#64748b;font-size:11.5px">' + esc(x.via === 'backfill' ? 'Backfill' : x.via === 'button' ? 'Create Project' : 'Automatic') + ' · ' + esc(x.by) + ' · ' + esc(x.at.slice(0, 16).replace('T', ' ')) + ' · from ' + esc(x.estName) + (gone ? ' · <b>archived' + (x.undone ? ' by ' + esc(x.undone.by) : '') + '</b>' : '') + '</div></div>' +
        (canUndo() ? (gone ? '<button type="button" data-ep="restore" data-pid="' + esc(x.pid) + '" ' + b + '>↺ Restore</button>' : '<button type="button" data-ep="undo" data-pid="' + esc(x.pid) + '" ' + b + '>↩ Undo</button>') : '') + '</div>';
    }).join('') : '<div style="color:#64748b">None yet.</div>');
}
function hubItem(p){
  try {
    if (!p) { var all = D.querySelectorAll('.gc-hub-panel'); for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) { p = all[i]; break; } }
    if (!p || !canUndo() || p.querySelector('#gc-ep-hub')) return;
    var it = D.createElement('div'); it.id = 'gc-ep-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Jobs made from estimates');
    it.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
    it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">🧾</span><span>Jobs made from estimates</span>';
    it.onclick = function(){ panel(true); };
    p.appendChild(it);
  } catch (e) { warn(e); }
}
if (D && D.addEventListener) D.addEventListener('gc-hub-open', function(ev){ var p = ev && ev.detail && ev.detail.panel; hubItem(p); later(function(){ hubItem(p); }, 300); });

/* ── when: an estimate saved on this computer, and once when the CRM has loaded ── */
var KICK = { t: 0, last: 0 };
function kick(ms){
  if (KICK.t) return;
  KICK.t = later(function(){ KICK.t = 0; if (Date.now() - KICK.last < 4000) { kick(4000); return; } KICK.last = Date.now(); EMEMO.sig = ''; run(); }, ms == null ? 3000 : ms);
}
function wrapOne(name, keyArg){
  var f = W[name]; if (typeof f !== 'function' || f.__gcEP) return !!(f && f.__gcEP);
  var w = function(k){ var r = f.apply(this, arguments); try { if (!QUIET && k === 'estimates') kick(); } catch (e) {} return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcEP = 1; W[name] = w; return true;
}
function hooks(){ return [wrapOne('_gcApplySync'), wrapOne('_supaUpsert'), wrapOne('idbSet')].every(Boolean); }
var BOOT = { n: 0, done: false };
function boot(){
  BOOT.n++;
  var ok = hooks();
  if (!BOOT.done && signedIn() && projects().length && typeof W._gcxPatchJob === 'function' && typeof W._gcSelfAddJob === 'function') {
    BOOT.done = true;
    later(function(){ try { if (!bfDone() && who().desk) backfill(); run(); } catch (e) { warn(e); } }, W.__GC_ESTPIPE_DELAY__ != null ? +W.__GC_ESTPIPE_DELAY__ : 8000);
  }
  if ((!ok || !BOOT.done) && BOOT.n < 120) later(boot, 1000);
}
later(boot, 1500);

W._gcEstPipe = { run: function(o){ EMEMO.sig = ''; return run(o); }, forEstimate: forEstimate, wants: wants, groups: function(){ return groups(); }, plan: function(g, o){ return plan(g, o); },
  backfill: function(force){ EMEMO.sig = ''; return backfill(force); }, undo: undo, restore: restore, setNeg: setNeg, chip: chip, log: log, panel: function(){ panel(true); },
  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); } };
try { console.log('[GC] 🧾 A priced estimate (a draft too) puts its job in Pipeline — one job per estimate group, Est. $ only, ↩ Undo archives (patch ESTPIPE) — _gcEstPipe.stats()'); } catch (e) {}
})(window);
