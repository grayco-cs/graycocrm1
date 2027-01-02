/* ============================================================================
   GrayCo — THE JOB'S PAPER TRAIL (patch JOBTRAIL, owner 12/28)   /jobtrail-core.js
   "It went through the system as active but didn't have estimate in it … there has to be a trace for it to be approved as final" ·
   "Make sure the pm enters his expenses for jobs before closing out" · "to turn the job in, have signed contracts and estimates".
   ONE RULE for the page (window._gcJobTrailCore) and the server (netlify/functions/_lib/jobtrail.js is this file word for word;
   tools/tests/test_JOBTRAIL_fn.mjs compares them). Nothing here saves, sends or shows anything.
     · trail(p, X)   Lead · Estimate · Signed · Change orders (when there are any) · Invoices · Paid · Expenses: is it there, who, when
     · hold(p, X)    what still stops "final": estimate, the customer's signature, an invoice, the expenses check. By kind of job:
                     work order / maintenance: the customer's PO or work order is both · insurance: the carrier's estimate + the signed
                     authorization · commercial: the contract on file or a signed PO · warranty / no charge: only the expenses ·
                     a running account: each small job has its line, its price and the customer's PO, written OK or signature
                     An Admin's reason (trailWaive) lets it go on; a job from before START: the office's one tap (trailOlder)
     · findEst(p, X) the estimate that belongs to the job but is not on it: one sure one, or the likely ones to ask about
     · settle(D)     the server's look at every job: links to make, jobs to put back, what is missing
     · expOpen(p, D, who)  the job's costs so far and what still looks open. Only a person's tap (checkExp) says "all in".
     · commGate(p, X)  may this job's commission be paid: expenses checked, closed out by the PM, paid in full (patch COMMGATE)
   A cost, a commission and a payroll number are never worked out here. */
(function(root){
'use strict';
var START = Date.parse((root && root.__GC_TRAIL_START) || (typeof process !== 'undefined' && process.env && process.env.GC_TRAIL_START) || '2026-12-29T06:00:00Z');   /* from here on; jobs active before are "older" */
var DAY = 864e5, YEAR = 365 * DAY;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var n = typeof v === 'number' ? v : parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function ms(v){ v = s(v); if (!v) return 0; if (/^\d{12,}$/.test(v)) return +v; var t = Date.parse(v.length === 10 ? v + 'T12:00:00' : v); return isFinite(t) ? t : 0; }
function day(v){ var t = ms(v); if (!t) return ''; try { return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' }); } catch (e) { return s(v).slice(0, 10); } }
function PRC(x){ if (x) return x; if (root && root._gcPayReviewCore) return root._gcPayReviewCore; if (typeof require !== 'function') return null;
  try { return require('./payreview.js'); } catch (e) {} try { var up = './payreview-core.js'; return require(up); } catch (e) { return null; } }

/* ── the job ── */
var GONE = /archiv|cancel|lost|dead|delet|declin|merged|void/i, PIPE = /^(bidding|bid.*|quoted?|submitted|proposal.*|estimat.*|lead.*|pending.*|negotiat\w*|sent|new|prospect.*|)$/i, DONE = /^(complete|completed|closed|closed out|closed-out|done|final)$/i;
function isDone(st){ return DONE.test(s(st)); }
/* a bidding job the CRM made by itself only to hold an estimate (ESTPIPE, ESTIN, Send estimate): when the real job is there too, the estimate is asked for */
function shell(p){ return !!p && /^estimate\b/i.test(s(p.createdFrom)) && /^(bidding|estimating|)$/i.test(s(p.status)) && !(num(p.contract) > 0) && !s(p.contractSignedAt) && p.trailKeep !== true; }
function gone(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || !!s(p.mergedInto) || GONE.test(s(p.status)); }
function history(p){ return !!p && (p.importedHistory === true || p.historyOnly === true || /^QB_/.test(s(p.id))); }
function isLive(p){ return !gone(p) && !history(p) && !isDone(p.status) && !PIPE.test(s(p.status)); }   /* sold / active / punch …: work that is ours */
function madeAt(p){ return ms(p.createdAt || p.created || p.addedAt); }
function isOlder(p){
  if (s(p.trailFrom)) return false; if (madeAt(p) >= START) return false;
  return !arr(p.statusLog).some(function(x){ return ms(x.at) >= START && PIPE.test(s(x.from)) && !PIPE.test(s(x.to)) && !GONE.test(s(x.to)); });
}
/* a save that makes a job ours (from a bid / a lead, or new): the day the trail starts */
function stamp(was, p, now){
  if (s(p.trailFrom) || gone(p) || history(p) || PIPE.test(s(p.status))) return {};
  if (was === undefined) return madeAt(p) && Math.abs(ms(now) - madeAt(p)) < 36e5 ? { trailFrom: now } : {};
  return PIPE.test(s(was)) ? { trailFrom: now } : {};
}
function custPO(p){ return s(p.customerPO || p.customerPo || p.custPO || p.clientPO || p.clientPo || p.poNumber || p.gcPO) || (s(p.po) && s(p.po) !== s(p.autoPO) ? s(p.po) : ''); }
/* the reason a person typed says that it was warranty / no-charge work (a customer's yes by text is not that) */
function freeWhy(v){ return /warrant|no.?charge|call.?back|good.?will|courtesy|\bfree\b|\bredo\b|touch.?up|donat/i.test(s(v)); }
function kindOf(p, o){
  var ty = [p.type, p.jobType, p.kind, p.workType].map(low).join(' ');
  if (history(p)) return 'history'; if (p.acctJob === true) return 'acct';
  if ((o && o.free) || p.warranty === true || p.isWarranty === true || p.noCharge === true || (p.pmCloseout && freeWhy(p.pmCloseout.noCharge)) || /warrant|no.?charge|call.?back|goodwill/.test(ty)) return 'free';
  if (s(p.fromWorkOrder && typeof p.fromWorkOrder === 'object' ? 1 : p.fromWorkOrder) || s(p.workOrderId) || p.isMaintenance === true || /mainten|work.?order|service call/.test(ty)) return 'wo';
  if (p.isInsurance === true || (p.isInsurance !== false && (s(p.claimId) || s(p.claimNumber) || s(p.claimNo) || /insur/.test(ty)))) return 'insurance';
  if (p.isCommercial === true || p.gcJob === true || /commercial|industrial/.test(ty)) return 'commercial';
  return 'normal';
}

/* ── words that can be compared ── */
var ABB = { st: 'street', str: 'street', ave: 'avenue', av: 'avenue', rd: 'road', dr: 'drive', ln: 'lane', blvd: 'boulevard', ct: 'court', cir: 'circle', hwy: 'highway', pkwy: 'parkway', pl: 'place', cv: 'cove', trl: 'trail', ter: 'terrace', n: 'north', s: 'south', e: 'east', w: 'west' };
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
/* which suite / unit / building: two of them are two places; "" = not written */
var UNIT = /(?:\b(?:suite|ste|unit|apt|apartment|bldg|building|space)\b\.?\s*(?:no\.?\s*)?#?\s*|#\s*)([a-z]?-?\d[a-z0-9-]*|[a-z])\b/gi;
function unit(v){ var out = []; s(v).replace(UNIT, function(m, u){ out.push(low(u)); return m; }); return out.sort().join('+'); }
function unitClash(a, b){ a = unit(a); b = unit(b); return !!a && !!b && a !== b; }
/* the kind of work a name says; two names that say different work are never joined without asking */
var TRADE = [['roof', /\b(re)?roof|shingle/], ['bath', /\bbath|shower|\btub\b/], ['kitchen', /kitchen|cabinet|counter ?top/], ['fence', /\bfenc/], ['deck', /\bdeck|porch|patio|pergola/], ['window', /\bwindow/], ['door', /\bdoor|garage door/], ['paint', /\bpaint/], ['floor', /\bfloor|\btil(e|ing)\b|carpet|\blvp\b|hardwood/], ['electric', /electric|\bwiring|\bpanel upgrade/], ['plumb', /plumb|water heater|\bsewer|septic/], ['hvac', /\bhvac|\bfurnace|\ba\/?c unit|condenser/], ['siding', /siding|soffit|fascia/], ['gutter', /gutter/], ['concrete', /concrete|driveway|sidewalk|foundation|\bslab/], ['tree', /\btree/], ['demo', /demolition|tear ?out/], ['laundry', /laundry|washer|dryer/], ['fire', /\bfire\b/], ['water', /water damage|flood|mitigation|mold/], ['attic', /attic|insulation/], ['addition', /\baddition\b/]];
function trades(v){ v = low(v); return TRADE.filter(function(t){ return t[1].test(v); }).map(function(t){ return t[0]; }); }
function tradeClash(a, b){ a = trades(a); b = trades(b); return a.length > 0 && b.length > 0 && !a.some(function(x){ return b.indexOf(x) >= 0; }); }
function estAddr(e){ return s(e.address || e.jobAddress || e.location || obj(obj(e.quick).overview).location); }
function street(v){ var a = norm(s(v).split(',')[0].replace(UNIT, ' ')).split(' ').map(function(w){ return ABB[w] || w; }).join(' '); return /^\d/.test(a) && a.indexOf(' ') > 0 ? a : ''; }
function poKey(v){ v = s(v).toUpperCase().replace(/^P\.?\s*O\.?\s*#?\s*(?=[A-Z0-9]*\d)/, '').replace(/[^A-Z0-9]/g, ''); return v.length >= 2 ? v : ''; }
var STOP = { the: 1, and: 1, for: 1, job: 1, project: 1, estimate: 1, proposal: 1, quote: 1, rev: 1, copy: 1, new: 1, work: 1, repair: 1, llc: 1, inc: 1 };
function words(v){ return norm(v).split(' ').filter(function(w){ return w.length > 1 && !STOP[w]; }); }
function custName(x){ return norm(x.client || x.customer || x.clientName || x.customerName); }
function samePerson(a, b){ a = norm(a); b = norm(b); return !!a && a === b; }

/* ── one look at the lists (once, for every job) ── */
function put(m, k, v){ if (!k) return; (m[k] = m[k] || []).push(v); }
var DEADEST = /lost|void|archiv|declin|dead|cancel|delet|reject|supersed/i;
function estAlive(e){ return s(e.id) && e.deleted !== true && e._deleted !== true && e.archived !== true && e.isTemplate !== true && e._isDraft !== true && !/^draft_/.test(s(e.id)) && !e._promotedTo && !e._supersededBy && !e.signedReplacedBy && !DEADEST.test(s(e.status)); }
function estJob(e){ return s(e.pid || e.projectId || e.jobId); }
function estLead(e){ return s(e.leadId || e.gdocLeadId || e.estinLeadId); }
function estAmt(e){ return r2(num(e.totalCharge) || num(e.quoteTotal) || num(e.total)); }
function estBy(e){ return s(e.estimator || e.createdBy || e.by); }
function index(D){
  D = D || {}; var X = { D: D, job: {}, lead: {}, est: {}, jobEst: {}, leadJobs: {}, leadEst: {}, poJobs: {}, poEst: {}, stJobs: {}, stEst: {}, nmJobs: {}, nmEst: {}, wordEst: {}, named: {}, docs: {}, leadDocs: {}, reqs: {}, inv: {}, cos: {}, exp: {} };
  arr(D.projects).forEach(function(p){ if (s(p.id)) X.job[s(p.id)] = p; });
  arr(D.leads).forEach(function(l){ if (s(l.id)) X.lead[s(l.id)] = l; });
  var jl = {}; Object.keys(X.lead).forEach(function(id){ var l = X.lead[id]; [l.projectId, l.pid, l.convertedTo, l.jobId, l.convertedProjectId].forEach(function(v){ if (s(v)) (jl[s(v)] = jl[s(v)] || {})[id] = 1; }); });
  X.jl = jl; X.leadsOf = function(p){ var o = Object.assign({}, jl[s(p.id)] || {}); [p.leadId, p.fromLeadId, p.sourceLeadId].forEach(function(v){ if (s(v)) o[s(v)] = 1; }); return Object.keys(o); };
  Object.keys(X.job).forEach(function(id){ var p = X.job[id]; if (gone(p) || shell(p)) return;
    X.leadsOf(p).forEach(function(l){ put(X.leadJobs, l, id); }); [p.autoPO, p.po].forEach(function(v, i){ var k = poKey(v); if (k && !(i && k === poKey(p.autoPO))) put(X.poJobs, k, id); });
    put(X.stJobs, street(p.address || p.jobAddress), id); put(X.nmJobs, norm(p.name), id);
    [p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].map(s).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).forEach(function(v){ put(X.named, v, id); }); });
  arr(D.estimates).forEach(function(e){ if (!estAlive(e)) return; var id = s(e.id); X.est[id] = e; if (s(e.estBuilderId) && !X.est[s(e.estBuilderId)]) X.est[s(e.estBuilderId)] = e;
    var j = estJob(e), on = X.job[j]; if (j) put(X.jobEst, j, e); if (j && on && !gone(on) && !shell(on)) return;   /* it is on a job: nobody else's (an empty bidding job the CRM made only for this estimate is not one) */
    put(X.leadEst, estLead(e), e); [e.po, e.poNumber, e.projPO, e.jobPO].map(poKey).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).forEach(function(k){ put(X.poEst, k, e); });
    put(X.stEst, street(estAddr(e)), e); put(X.nmEst, norm(e.name), e); words(e.name).forEach(function(w){ put(X.wordEst, w, e); }); });
  arr(D.docs || D.projectDocs).forEach(function(d){ if (d.deleted === true || d.docArchived === true) return; put(X.docs, s(d.pid || d.projectId), d); if (s(d.leadId)) put(X.leadDocs, s(d.leadId), d); });
  arr(D.reqs || D.gc_sign_requests).forEach(function(r){ put(X.reqs, s(r.projectId || r.pid), r); });
  arr(D.invoices || D.invs).forEach(function(i){ if (i.deleted !== true) put(X.inv, s(i.pid || i.projectId || i.jobId), i); });
  var c0 = {}; arr(D.cos).concat(arr(D.changeOrders)).forEach(function(c){ if (c0[s(c.id)] || c.deleted === true || c.archived === true) return; c0[s(c.id)] = 1; put(X.cos, s(c.pid || c.projectId), c); });
  arr(D.expenses).forEach(function(e){ if (e.deleted !== true && e.archived !== true) put(X.exp, s(e.pid || e.projectId) || '-', e); });
  return X;
}

/* ── the estimate ── */
function docTxt(d){ return low([d.cat, d.kind, d.docKind, d.name, d.fileName].map(s).join(' ')); }
function subDoc(d){ return !!(s(d.subId) || s(d.subName) || s(d.vendorId) || s(d.supplier) || s(d.subOnly) || d.subMoney === true || s(d.scopeFor)) || /\bsub(contract(or)?)?s?\b|supplier|vendor/.test(docTxt(d)); }
function hasFile(d){ return !!(s(d.ref) || s(d.url) || s(d.dataUrl) || s(d.link)); }
function docsOf(p, X){ var L = (X.docs[s(p.id)] || []).slice(); X.leadsOf(p).forEach(function(l){ (X.leadDocs[l] || []).forEach(function(d){ if (L.indexOf(d) < 0 && (!s(d.pid) || s(d.pid) === s(p.id))) L.push(d); }); }); return L; }
function estFile(p, X){ return docsOf(p, X).filter(function(d){ return hasFile(d) && !subDoc(d) && d.okText !== true && !/material|takeoff|order/.test(docTxt(d)) && (/\bestimates?\b|\bproposals?\b/.test(docTxt(d)) || /^(carrier|ours|final)$/.test(s(d.claimSide))); })[0] || null; }
function bestEst(L){ return L.slice().sort(function(a, b){ return (estSig(b) ? 1 : 0) - (estSig(a) ? 1 : 0) || s(b.updatedAt || b.savedAt).localeCompare(s(a.updatedAt || a.savedAt)); })[0] || null; }
function onJob(p, X){
  var L = (X.jobEst[s(p.id)] || []).slice();
  [p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].map(s).forEach(function(id){ var e = id && X.est[id]; if (e && L.indexOf(e) < 0 && !estJob(e) && (X.named[id] || []).length === 1) L.push(e); });
  return L;
}
/* { sure, how, likely: [{ est, why }], file } — nothing on the job already */
function findEst(p, X){
  var out = { sure: null, how: '', likely: [], file: null }, no = Array.isArray(p.estNo) ? p.estNo.map(s) : [], pid = s(p.id), seen = {}, made = madeAt(p);
  var can = function(e){ return no.indexOf(s(e.id)) < 0; }, moved = function(e){ return !!estJob(e); /* it was somewhere before: a person says yes */ }, old = function(e){ var t = ms(e.createdAt || e.date || e.savedAt); return !!(made && t && Math.abs(made - t) > YEAR); };   /* a year apart, either way: a new bid at an old job's house is other work until a person says yes */
  var adr = p.address || p.jobAddress, other = function(e){ var a = estAmt(e), c = num(p.contract); return unitClash(adr, estAddr(e)) || unitClash(p.name, e.name) || (!(a > 0 && Math.abs(a - c) <= 1) && tradeClash(p.name, e.name)); };   /* another suite or building, or other work */
  var price = function(e){ var a = estAmt(e), c = num(p.contract); return a > 0 && c > 0 && Math.abs(a - c) > 1; };
  var likely = function(e, why){ if (seen[s(e.id)] || !can(e)) return; seen[s(e.id)] = 1; out.likely.push({ est: e, why: why }); };
  var sure = function(L, how, said){ if (out.sure) return; L = L.filter(can); if (!L.length) return; if (L.length > 1) { var g = L.filter(estSig); if (g.length === 1) L = g; }
    if (L.length === 1 && !moved(L[0]) && !old(L[0]) && (said || !other(L[0]))) { out.sure = L[0]; out.how = how; } else L.forEach(function(e){ likely(e, how); }); };
  var only = function(m, k){ return (m[k] || []).length === 1; };
  /* named on the job itself · the same lead · the same PO */
  [p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].map(s).forEach(function(id){ var e = id && X.est[id]; if (e && !(X.job[estJob(e)] && !gone(X.job[estJob(e)]) && !shell(X.job[estJob(e)]))) { if (only(X.named, id)) sure([e], 'the job names this estimate', true); else likely(e, 'the job names this estimate'); } });
  X.leadsOf(p).forEach(function(l){ var L = X.leadEst[l] || []; if (!L.length) return; if (only(X.leadJobs, l)) sure(L, 'same lead'); else L.forEach(function(e){ if (norm(e.name) && norm(e.name) === norm(p.name) && (X.nmJobs[norm(p.name)] || []).length === 1) sure([e], 'same lead and name'); else likely(e, 'same lead'); }); });
  var k = poKey(p.autoPO) || poKey(p.po); if (k && X.poEst[k]) { if (only(X.poJobs, k)) sure(X.poEst[k], 'same PO'); else X.poEst[k].forEach(function(e){ likely(e, 'same PO'); }); }
  /* the same address and customer · the same name */
  var st = street(p.address || p.jobAddress), cu = custName(p), nm = norm(p.name);
  if (st && X.stEst[st]) {
    var here = (X.stJobs[st] || []).filter(function(j){ return j === pid || !unitClash(adr, X.job[j].address || X.job[j].jobAddress); }), L1 = X.stEst[st].filter(can).filter(function(e){ return !unitClash(adr, estAddr(e)); }), same = L1.filter(function(e){ return cu && custName(e) === cu; });
    var mine = same.filter(function(e){ return nm && norm(e.name) === nm; }), others = function(e){ var n = norm(e.name); return n && n !== nm && here.some(function(j){ return j !== pid && norm(X.job[j].name) === n; }); };
    if (here.length === 1 && same.length === 1 && !price(same[0]) && !unit(adr) === !unit(estAddr(same[0]))) sure(same, 'same address and customer');
    else if (mine.length === 1 && only(X.nmJobs, nm) && !price(mine[0])) sure(mine, 'same address and name');
    L1.forEach(function(e){ if (e !== out.sure && !others(e)) likely(e, custName(e) === cu && cu ? 'same address and customer' : 'same address'); });
  }
  if (nm && X.nmEst[nm]) {
    var ok = X.nmEst[nm].filter(can).filter(function(e){ var a = street(estAddr(e)), c = custName(e); return !(a && st && a !== st) && !(c && cu && c !== cu); }), full = ok.filter(function(e){ return cu && custName(e) === cu; });
    if (only(X.nmJobs, nm) && full.length === 1 && ok.length === 1 && !price(full[0])) sure(full, 'same name and customer'); ok.forEach(function(e){ if (e !== out.sure) likely(e, 'same name'); });
  }
  if (!out.sure && out.likely.length < 3) {   /* a slightly different name: the job's PM made it, or the customer is the same */
    var W = words(p.name), hit = {}, wide = 60; W.forEach(function(w){ var L = X.wordEst[w]; if (L && L.length <= wide) L.forEach(function(e){ hit[s(e.id)] = e; }); });
    Object.keys(hit).map(function(i){ return hit[i]; }).map(function(e){ var V = words(e.name), n = V.filter(function(w){ return W.indexOf(w) >= 0; }).length; return { e: e, sc: n / Math.max(1, Math.min(V.length, W.length)), n: n }; })
      .filter(function(x){ var c = custName(x.e), a = street(estAddr(x.e)); return x.n >= Math.min(2, W.length) && x.sc >= 0.75 && !(c && cu && c !== cu) && !(a && st && a !== st) && (samePerson(estBy(x.e), p.pm) || (c && c === cu)); })
      .sort(function(a, b){ return b.sc - a.sc; }).slice(0, 3).forEach(function(x){ likely(x.e, samePerson(estBy(x.e), p.pm) ? 'nearly the same name, made by ' + s(p.pm) : 'nearly the same name and customer'); });
  }
  if (out.sure) out.likely = []; else out.likely = out.likely.slice(0, 4);
  if (!out.sure) out.file = estFile(p, X);
  return out;
}
/* the one job an estimate without a job surely belongs to (asked before the CRM makes another bidding job for it); a job that has an estimate already is not it */
function jobFor(e, X){
  var c = {}, add = function(l){ (l || []).forEach(function(i){ c[i] = 1; }); }; if (!e || !s(e.id) || estJob(e) && X.job[estJob(e)]) return null; if (!X.est[s(e.id)]) return null;
  add(X.leadJobs[estLead(e)]); add(X.stJobs[street(e.address || e.jobAddress)]); add(X.nmJobs[norm(e.name)]); [e.po, e.poNumber, e.projPO, e.jobPO, e.autoPO].map(poKey).forEach(function(k){ if (k) add(X.poJobs[k]); });
  var hit = Object.keys(c).slice(0, 12).map(function(i){ return X.job[i]; }).filter(function(p){ return p && !gone(p) && !isDone(p.status) && !onJob(p, X).length; }).filter(function(p){ var f = findEst(p, X); return f.sure && s(f.sure.id) === s(e.id); }); return hit.length === 1 ? hit[0] : null;
}
function linkPatch(e, p, how, now, by){ return { pid: p.id, projName: s(p.name), projPO: s(p.autoPO), jobLinkedAt: now, jobLinkedBy: s(by) || 'GrayCo CRM', jobLinkedHow: s(how), updatedAt: now }; }
function logOn(p, what, by, now){ return arr(p.trailLog).concat([{ at: now, by: s(by) || 'GrayCo CRM', what: what }]).slice(-40); }

/* ── signed by the customer? (a status picked by hand, a typed amount, a PO or an unsigned file is not a signature) ── */
/* patch SIGNFIRST: one meaning of "signed" in the whole CRM (signfirst-core.js): a job with papers that may be turned in there has its signature here */
function SFC(){ if (root) return root._gcSignFirstCore || null; try { return require('./signfirst-core.js'); } catch (e) { return null; } }
function estSig(e){ return e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt); }
function signOf(p, X, E, older, auth){
  var U = Math.max(ms(p.contractSignUndoneAt), ms(obj(p.contractSignUndone).at)), out = [], add = function(at, who, via, ref){ if (U && ms(at) <= U) return; out.push({ at: s(at), who: s(who), via: via, ref: s(ref) }); };
  var o = obj(p.contractOverride); if (s(o.state) === 'signed') return { at: s(o.at), who: s(o.by) + ' (Admin)', via: 'admin', ref: '' };
  (X.reqs[s(p.id)] || []).forEach(function(r){ var k = low(r.kind); if (r.status === 'signed' && (k === 'estimate' || k === 'contract' || /^dl_(contract|gcb_contract)/.test(s(r.refId)) || (auth && /authori[sz]|contingen|direction to pay/.test(low(r.title) + ' ' + low(r.refId))))) add(obj(r.signed).at || r.signedAt, obj(r.signed).name, 'portal', obj(r.signed).docRef); });
  var ps = obj(obj(p.paperSigned).contract); if (s(ps.at) && !ps.undone) add(ps.at, 'on paper' + (s(ps.by) ? ', put in by ' + s(ps.by) : ''), 'paper', ps.ref);
  if (!U && low(p.contractStatus) === 'signed' && /^https?:\/\/\S+\.\S/i.test(s(p.contractUrl))) add(p.contractSignedAt, p.contractSignedBy, 'link', p.contractUrl);   /* Edit Project: "Paste link to the signed contract" */
  var cs = p.contractSigned; if (cs && typeof cs === 'object' && s(cs.at)) add(cs.at, cs.by || cs.name || p.contractSignedBy, 'portal', cs.ref || cs.file);
  else if (s(p.contractSignedAt) && (s(p.contractSignedVia) || s(p.contractSignedDoc) || s(p.contractSignedBy) || Object.keys(obj(p.esign)).length)) add(p.contractSignedAt, p.contractSignedBy, s(p.contractSignedVia) || 'signed', p.contractSignedDoc);
  E.forEach(function(e){ if (estSig(e)) add(e.signedAt || e.contractSignedAt, e.signedBy || e.contractSignedBy, 'estimate', e.signedDocRef); });
  docsOf(p, X).forEach(function(d){ if (subDoc(d) || !hasFile(d) || !(d.customerSigned === true || d.signed === true || s(d.signedAt) || s(d.signedEstId))) return; var t = docTxt(d);
    if (s(d.signedEstId) || low(d.paperSignedKey) === 'contract' || (!s(d.paperSignedKey) && !/change.?order|waiver|completion|warrant/.test(t) && /contract|agreement|proposal|estimate|purchase.?order|\bpo\b/.test(t)) || (auth && /authori[sz]|contingen|direction to pay/.test(t))) add(d.signedAt || d.signedCopyAt || d.uploadedAt, d.signedBy, s(d.signedVia) || 'copy', d.ref); });
  if (older && !out.length && !U && (/^(signed|executed)$/.test(low(p.contractStatus)) || s(p.contractSignedAt) || cs === true)) out.push({ at: s(p.contractSignedAt), who: s(p.contractSignedBy), via: 'marked', ref: '' });
  return out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); })[0] || null;
}

/* ── the invoices ── */
var PAID = /^(paid|paid in full|closed)$/i, IVOID = /void|cancel|archiv|declin|reject|written.?off/i, IDRAFT = /draft|review|pending approval/i;
function custInvs(p, X){ return (X.inv[s(p.id)] || []).filter(function(i){ var t = low(i.type); return !i.vendor && !i.sub && !i.subId && !i.archived && (!t || t === 'client' || t === 'customer' || t === 'invoice') && !IVOID.test(s(i.status)); }); }
function isFinal(i){ return !!i && (i.isFinal === true || i.final === true || /^final/i.test(s(i.drawType)) || /^final/i.test(s(i.draw))); }

/* ── the running account: every small job has its line, its price and the customer's word ── */
function woSay(w){ var has = []; if (num(w.price) > 0) has.push('price'); if (s(w.custPO || w.customerPO || w.po)) has.push('customer PO'); if (s(obj(w.custOk).text) || s(w.custOk && typeof w.custOk !== 'object' ? w.custOk : '') || arr(w.files).some(function(f){ return f.okText === true; })) has.push('written OK'); if (s(w.signedAt)) has.push('signature'); return has; }

/* ── the trail ── */
function trail(p, X, o){
  o = o || {}; var older = isOlder(p), kind = kindOf(p, o), E = onJob(p, X), est = bestEst(E), file = est ? null : estFile(p, X), items = [], po = custPO(p), D = docsOf(p, X);
  var it = function(k, l, ok, r){ items.push(Object.assign({ k: k, l: l, ok: !!ok, na: false, need: false, who: '', at: '', text: '', open: '' }, r)); };
  var lid = X.leadsOf(p).concat(E.map(estLead)).filter(function(i){ return i && X.lead[i]; })[0], L = lid && X.lead[lid];
  if (L) it('lead', 'Lead', true, { who: s(L.createdBy || L.by || L.source), at: s(L.createdAt || L.created || L.date), open: lid, text: s(L.name) || 'Lead' });
  else it('lead', 'Lead', true, { direct: true, who: s(p.createdBy || p.by), at: s(p.createdAt || p.created), text: 'Added directly' + (s(p.createdBy || p.by) ? ' by ' + s(p.createdBy || p.by) : '') + (day(p.createdAt || p.created) ? ' on ' + day(p.createdAt || p.created) : '') });
  var poDoc = D.filter(function(d){ return hasFile(d) && !subDoc(d) && /work.?order|purchase.?order|\bpo\b/.test(docTxt(d)); })[0], word = po ? 'Customer PO ' + po : poDoc ? 'Customer\'s ' + s(poDoc.name || 'work order') : '';
  /* the estimate */
  var eOk = !!(est || file), eT = est ? (s(est.num || est.estNum || est.number) ? '#' + s(est.num || est.estNum || est.number) + ' ' : '') + (s(est.name) || 'Estimate') : file ? s(file.name) : '', eNa = false;
  var wos = kind === 'acct' ? arr(p.workOrders).filter(function(w){ return !w.archived && !w.movedTo && (!o.woIds || !o.woIds.length || o.woIds.indexOf(s(w.id)) >= 0); }) : [], bad = [];
  if (kind === 'acct') { bad = wos.filter(function(w){ return !(s(w.title || w.what) && num(w.price) > 0); }); eOk = !bad.length; eT = bad.length ? bad.length + ' small job' + (bad.length === 1 ? ' has' : 's have') + ' no price: ' + bad.slice(0, 3).map(function(w){ return s(w.title || w.id); }).join(', ') : 'Every small job has its line and price'; }
  else if (kind === 'free') { eNa = !eOk; } else if (kind === 'wo' && !eOk && word) { eOk = true; eT = word; }
  it('estimate', 'Estimate', eOk, { na: eNa, need: !eNa, who: est ? estBy(est) : file ? s(file.by) : '', at: est ? s(est.createdAt || est.date || est.savedAt) : file ? s(file.uploadedAt || file.uploaded) : '', text: eOk ? eT : kind === 'acct' ? eT : kind === 'insurance' ? 'No estimate (ours or the carrier\'s)' : kind === 'wo' ? 'No estimate and no customer PO' : 'No estimate', open: est ? s(est.id) : '', ref: file ? s(file.ref) : '', docId: file ? s(file.id) : '' });
  /* signed */
  var sg = kind === 'acct' ? null : signOf(p, X, E, older, kind === 'insurance'), cOk = !!sg, cT = sg ? 'Signed' + (sg.who ? ' by ' + sg.who : '') : '', cNa = false, lab = kind === 'insurance' ? 'Authorization' : 'Signed';
  if (kind === 'acct') { bad = wos.filter(function(w){ return !woSay(w).some(function(x){ return x !== 'price'; }); }); cOk = !bad.length; lab = 'Customer\'s OK'; cT = bad.length ? 'No customer PO, written OK or signature: ' + bad.slice(0, 3).map(function(w){ return s(w.title || w.id); }).join(', ') : 'Every small job has the customer\'s PO, written OK or signature'; }
  else if (!cOk && kind === 'free') cNa = true; else if (!cOk && kind === 'wo' && word) { cOk = true; cT = word; lab = 'Customer PO'; }
  else if (!cOk && kind === 'commercial') { var cd = D.filter(function(d){ return hasFile(d) && !subDoc(d) && /\bcontract\b/.test(docTxt(d)) && !/draft|unsigned|change.?order/.test(docTxt(d)); })[0]; if (cd) { cOk = true; cT = 'Contract on file'; sg = { at: s(cd.uploadedAt || cd.uploaded), who: s(cd.by), ref: s(cd.ref) }; } }
  var SF = SFC(), sf = SF && !cNa && kind !== 'acct' ? SF.canFinish(p.trailWaive ? Object.assign({}, p, { trailWaive: null }) : p, X) : null;   /* an Admin's reason lifts the hold, the paper still shows as missing */
  if (sf) { cOk = sf.ok; if (!sf.ok) { sg = null; cT = ''; } else if (sf.how === 'po') { lab = 'Customer PO'; cT = 'Customer PO ' + sf.po; sg = null; } else if (sf.how === 'admin') { cT = 'An Admin said yes without it: ' + s(sf.reason); sg = { at: sf.at, who: sf.who, ref: '' }; } else if (sf.how === 'signed') { sg = sg || { at: s(sf.at), who: s(sf.who), ref: '' }; cT = 'Signed' + (sg.who ? ' by ' + sg.who : ''); } }
  it('contract', lab, cOk, { na: cNa, need: !cNa, who: sg ? sg.who : '', at: sg ? sg.at : '', ref: sg ? sg.ref : '', text: cOk || kind === 'acct' ? cT : kind === 'insurance' ? 'The authorization is not signed' : kind === 'wo' ? 'No customer PO or signature' : 'Not signed by the customer' });
  var C = (X.cos[s(p.id)] || []).filter(function(c){ return !GONE.test(s(c.status)); }); if (C.length) { var cu = C.filter(function(c){ if (SF) return !SF.coCounts(c); return !/^(approved|signed|executed|paid|complete|completed)$/i.test(s(c.status)) && !c.signedAt && c.signed !== true; }); it('cos', 'Change orders', !cu.length, { text: C.length + (cu.length ? ', ' + cu.length + ' not signed' : ', all signed') }); }
  var I = custInvs(p, X), sent = I.filter(function(i){ return !IDRAFT.test(s(i.status)); }), li = I.slice().sort(function(a, b){ return s(b.createdAt || b.date).localeCompare(s(a.createdAt || a.date)); })[0];
  it('invoice', 'Invoices', I.length, { na: kind === 'free' && !I.length, need: kind !== 'free' && !o.finalInvoice, who: li ? s(li.createdBy || li.by) : '', at: li ? s(li.createdAt || li.date) : '', text: I.length ? I.length + ' invoice' + (I.length === 1 ? '' : 's') : 'No invoice' });
  var up = sent.filter(function(i){ return !PAID.test(s(i.status)) && i.paid !== true; }), pd = sent.length > 0 && !up.length, lp = sent.reduce(function(t, i){ [i.paidAt, i.paidDate, i.lastPaidDate].concat(arr(i.payments).map(function(x){ return x.at || x.date; })).forEach(function(v){ if (s(v) > t) t = s(v); }); return t; }, '');
  it('paid', 'Paid', pd, { na: kind === 'free' && !I.length, at: pd ? lp : '', text: pd ? 'Paid' : sent.length ? up.length + ' not paid' : 'Not billed' });
  var x = obj(p.expCheck), xo = !!(s(x.at) && s(x.by)), late = xo ? costRows(p, X).filter(function(r){ return ms(r.at) > ms(x.at); }) : [];
  it('expenses', 'Expenses', xo, { need: true, who: s(x.by), at: s(x.at), after: late.length, text: xo ? (x.none ? 'No expenses' : 'Expenses checked') + (late.length ? ', ' + late.length + ' added after the check' : '') : 'Expenses not checked' });
  return { items: items, kind: kind, older: older, paid: pd };
}
/* what stops it, in the order it is fixed. o: { finalInvoice: the final invoice itself is being sent / approved, free: a no-charge job } */
function hold(p, X, o){
  var h = { ok: true, missing: [], older: false, waived: false, say: '', kind: '', paidLabel: '' }; if (!p) return h;
  var t = trail(p, X, o); h.kind = t.kind; h.older = t.older; h.items = t.items; if (t.kind === 'history') return h;
  h.missing = t.items.filter(function(i){ return i.need && !i.ok && !i.na; }).map(function(i){ return { k: i.k, l: i.l, say: i.text }; });
  if (!h.missing.length) return h;
  if (s(obj(p.trailWaive).at) && s(obj(p.trailWaive).reason) && p.trailWaive.role === 'admin') { h.waived = true; return h; }
  if (h.older && s(obj(p.trailOlder).at)) { h.waived = true; return h; }
  h.ok = false; h.say = 'Not final yet. ' + h.missing.map(function(m){ return m.say + '.'; }).join(' ').replace(/\.\./g, '.');
  if (t.paid) h.paidLabel = h.missing.some(function(m){ return m.k !== 'expenses'; }) ? 'Paid, papers missing' : 'Paid, expenses not checked';
  return h;
}
function byRec(who){ return { by: s(who.name) || low(who.email), byEmail: low(who.email), byId: s(who.id) }; }
/* an Admin goes on with a short reason (kept) */
function waive(p, who, reason, h, now){
  who = who || {}; if (who.admin !== true) return { ok: false, msg: 'Only an Admin can go on without these.' }; reason = s(reason).slice(0, 200); if (reason.length < 3) return { ok: false, needWhy: true, msg: 'Type a short reason first.' };
  var L = arr(h && h.missing).map(function(m){ return m.say; }), r = Object.assign({ at: now, role: 'admin', reason: reason, missing: L }, byRec(who));
  return { ok: true, patch: { trailWaive: r, trailLog: logOn(p, 'Went on without: ' + L.join(', ') + '. Reason: ' + reason, r.by, now) }, msg: 'Kept on the job: ' + reason };
}
/* a job from before: the office (or an Admin) goes on with one tap */
function goOlder(p, who, h, now){
  who = who || {}; if (!(who.admin === true || who.office === true) || !isOlder(p)) return { ok: false, msg: 'Ask the office.' };
  var L = arr(h && h.missing).map(function(m){ return m.say; }), r = Object.assign({ at: now, role: who.admin ? 'admin' : 'office', missing: L }, byRec(who));
  return { ok: true, patch: { trailOlder: r, trailLog: logOn(p, 'Older job, went on without: ' + L.join(', '), r.by, now) }, msg: 'Older job, go on.' };
}
/* who sees it: the office, Admins and the job's own PM (by role); it names money papers, so never a superintendent, an APM or the field */
function canSee(who, p, pr){ who = who || {}; if (who.admin === true || who.office === true) return true; var P = PRC(pr); return !!(P && P.closerPm && P.closerPm(who, p)); }

/* ── the expenses ── */
var NOCOST = /^(payment|mpo|cardpayment|income|deposit)$/, WAITS = /pending|review|submitted|needs|waiting/i;
function amtOf(r){ return num(r.amt != null && r.amt !== '' ? r.amt : r.amount != null ? r.amount : r.total); }
function whoOf(r){ return s(r.vendor || r.payee || r.merchant || r.sub || r.subName || r.supplier) || s(r.desc).slice(0, 40) || 'Expense'; }
function cameAt(r){ return s(r.matchedAt || r.pidAt || r.createdAt || r.at || r.savedAt || r.recvDate || r.date); }
function bills(p, X){ return (X.inv[s(p.id)] || []).filter(function(i){ return /^(sub|supplier|vendor|bill)$/.test(low(i.type)) && !i.archived && !IVOID.test(s(i.status)); }); }
function costRows(p, X){
  var seen = {}, I = X.inv[s(p.id)] || [], out = (X.exp[s(p.id)] || []).filter(function(e){ return !NOCOST.test(low(e.type)) && !/void|denied|rejected|cancel|duplicate/i.test(s(e.status)) && amtOf(e); }).map(function(e){ var b = s(e.subInvId) && I.filter(function(i){ return s(i.id) === s(e.subInvId); })[0]; if (s(e.subInvId)) seen[s(e.subInvId)] = 1; return { id: s(e.id), list: 'expenses', name: whoOf(e), amt: r2(amtOf(e)), at: b ? cameAt(b) : cameAt(e) /* the row the CRM writes when a sub's bill is approved or paid is that bill, not a new cost */, day: s(e.date || e.createdAt).slice(0, 10), waits: WAITS.test(s(e.status)), wo: s(e.woId) }; });
  bills(p, X).forEach(function(b){ if (seen[s(b.id)]) return; out.push({ id: s(b.id), list: 'invs', name: whoOf(b), amt: r2(amtOf(b)), at: cameAt(b), day: s(b.date || b.createdAt).slice(0, 10), waits: WAITS.test(s(b.status)), wo: s(b.woId) }); });
  return out;
}
/* → { rows: [on the job], open: [{ kind, key, name, amt, say }], office: [waiting on the office], n }. more: what the page itself knows (costs to confirm, card charges) */
function expOpen(p, D, who, more){
  var X = D && D.job && D.D ? D : index(Object.assign({}, D, { estimates: [] })), rows = costRows(p, X), open = [], okd = obj(p.expOk), B = bills(p, X), E = X.exp[s(p.id)] || [], me = who || {}, now = Date.now();
  var add = function(kind, id, name, amt, say){ var k = kind + ':' + id; if (okd[k] || open.some(function(o){ return o.key === k; })) return; open.push({ kind: kind, id: id, key: k, name: name, amt: amt, say: say }); };
  (X.exp['-'] || []).forEach(function(e){ if (e.overhead === true || NOCOST.test(low(e.type)) || !amtOf(e) || !(e.receipt || /field|receipt|text/.test(low(e.source)))) return; if (!((low(me.email) && low(e.byEmail) === low(me.email)) || samePerson(e.by, me.name))) return; if (now - ms(cameAt(e)) > 180 * DAY) return; add('nojob', s(e.id), whoOf(e), r2(amtOf(e)), 'Your receipt, not on a job yet'); });
  arr(more).forEach(function(m){ if (m && m.key && !okd[m.kind + ':' + s(m.key)]) open.push({ kind: m.kind, id: s(m.key), key: m.kind + ':' + s(m.key), name: s(m.name), amt: m.amt, say: s(m.say) }); });
  var subs = {}; Object.keys(obj(p.tradeSubs)).forEach(function(t){ var x = obj(p.tradeSubs[t]); if (!s(x.name) && !s(x.subId) || s(x.revertedAt)) return; var k = s(x.subId) || norm(x.name); subs[k] = subs[k] || { id: s(x.subId), name: s(x.name), trade: s(x.trade) || t }; });
  arr(p.subs).forEach(function(x){ if (/remov|declin|cancel|reject/i.test(s(x.status)) || !/award|active|hired|signed|approved|working|complete/i.test(s(x.status))) return; var k = s(x.subId || x.id) || norm(x.name); if (k && !subs[k]) subs[k] = { id: s(x.subId || x.id), name: s(x.name || x.company), trade: s(x.trade) }; });
  Object.keys(subs).forEach(function(k){ var x = subs[k], hit = function(r){ return (x.id && s(r.subId) === x.id) || (x.name && samePerson(whoOf(r), x.name)); }; if (!B.some(hit) && !E.some(hit)) add('sub', k, x.name || 'Sub', null, (x.trade ? x.trade + ': n' : 'N') + 'o bill from this sub yet'); });
  arr(X.D.pos || X.D.gc_supplier_pos).forEach(function(o){ if (s(o.pid || o.projectId) !== s(p.id) || o.deleted === true || o.archived === true || /draft|void|cancel|reject|declin/i.test(s(o.status)) || !s(o.status)) return; if (s(o.billId || o.invoiceId || o.expenseId || o.receiptId || o.receiptRef)) return;
    var v = s(o.vendor || o.supplier || o.vendorName || o.supplierName); if (B.concat(E).some(function(r){ return (s(r.poId) && s(r.poId) === s(o.id)) || (v && samePerson(whoOf(r), v)); })) return; add('po', s(o.id), v || 'Order', null, 'Ordered, no receipt or bill yet'); });
  return { rows: rows, open: open, office: rows.filter(function(r){ return r.waits; }), n: rows.length, total: r2(rows.reduce(function(t, r){ return t + r.amt; }, 0)) };
}
/* the PM's own tap: "All expenses are in" / "This job had no expenses" */
function checkExp(p, who, o, none, now, pr){
  who = who || {}; if (!canSee(who, p, pr)) return { ok: false, msg: 'The job\'s PM checks the expenses.' };
  if (o.open.length) return { ok: false, msg: o.open.length + ' still open. Answer ' + (o.open.length === 1 ? 'it' : 'them') + ' first.' }; if (none && o.n) return { ok: false, msg: 'There are expenses on this job.' }; if (!none && !o.n) return { ok: false, msg: 'There are no expenses on this job yet.' };
  var P = PRC(pr), r = Object.assign({ at: now, none: !!none, n: o.n, role: P && P.closerPm(who, p) ? 'pm' : who.admin === true ? 'admin' : 'office' }, byRec(who)); return { ok: true, patch: { expCheck: r, trailLog: logOn(p, none ? 'Said this job had no expenses' : 'Said all expenses are in (' + o.n + ')', r.by, now) }, msg: none ? 'Kept: no expenses.' : 'Expenses checked.' };
}

/* ── may this job's commission be paid? (patch COMMGATE, owner 12/28: "All running projects have to be entered expenses and closed out by pm and fully
   paid to be eligible for payment for commission") ── THE ONE CHECK: every place that queues, shows or pays a commission asks commGate, here and on
   the server. 1. the expenses are checked by the PM · 2. the PM closed the job out (an Admin may do either one when the PM can't; the office can't) ·
   3. the customer paid in full. A small job of a running account (o.wo) is judged by its own costs, its own close-out and its own invoices.
   An Admin may let one through with a short reason (commLet): it stands for 1 and 2, never for the payment. What is stored is what the close-out
   stores already: expCheck, turnedIn, pmCloseout.
   → { ok, at: the Central day the last one became true, waiting: [{ k, say }], say, let, before (closed out and paid before START: under the old rule), from } */
function cday(v){ if (/^\d{4}-\d{2}-\d{2}$/.test(s(v))) return s(v); var t = ms(v); if (!t) return ''; try { return new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return s(v).slice(0, 10); } }
function after(v, u){ return !u || ms(v) > u || (/^\d{4}-\d{2}-\d{2}$/.test(s(v)) && s(v) > cday(new Date(u).toISOString())); }
function openedAgain(p){ return Math.max(ms(p.openedAgainAt), isDone(p.status) ? 0 : ms(p.reopenedAt)); }
/* closed out by the job's PM or an Admin, and not opened again after it → { at, by, role } */
function turned(p){
  var u = openedAgain(p), t = obj(p.turnedIn), c = obj(p.pmCloseout), L = [];
  if (s(t.at) && /^(pm|admin)$/.test(s(t.role)) && after(t.at, u)) L.push({ at: s(t.at), by: s(t.by), role: s(t.role) });
  if (s(c.at) && c.auto !== true && !c.undone && (c.how === 'pm' || c.how === 'waived' || (c.how === 'staff' && c.role === 'admin')) && after(c.at, u)) L.push({ at: s(c.at), by: s(c.by), role: c.how === 'pm' ? 'pm' : 'admin' });
  return L.sort(function(a, b){ return ms(a.at) - ms(b.at); })[0] || null;
}
/* a small job set back to work after it was closed out (or done again on a later day) is closed out again */
function woBack(w, t){ return w && t && ((s(w.status) && !/^done$/i.test(s(w.status))) || (s(w.doneAt) && cday(w.doneAt) > cday(t.at))) ? null : t; }
/* the expenses check that counts: by the PM or an Admin, and no cost came in after it */
function expState(p, r, rows, P){
  r = obj(r); if (!s(r.at) || !s(r.by)) return { ok: false, say: 'expenses not checked' };
  var role = s(r.role) || (P && P.isJobPm && P.isJobPm({ name: r.by, email: r.byEmail, id: r.byId }, p) ? 'pm' : 'office'), late = rows.filter(function(x){ return ms(x.at) > ms(r.at); }).length;
  if (role === 'office') return { ok: false, office: true, say: 'expenses not checked by the PM' };
  return late ? { ok: false, late: late, say: late + (late === 1 ? ' cost' : ' costs') + ' added after the check' } : { ok: true, at: s(r.at), role: role };
}
/* what the amount was worked out from: all costs, the ones still with the office, the billing */
function sumOf(p, X, id, m){ var t = 0, q = 0; costRows(p, X).forEach(function(r){ if (id && r.wo !== s(id)) return; t += r.amt; if (r.waits) q += r.amt; }); return [r2(t), r2(q), r2(m && m.billed)].join('|'); }
function woOf(p, id){ return arr(p && p.workOrders).filter(function(w){ return s(w.id) === s(id); })[0] || null; }
function woLive(p){ return arr(p && p.workOrders).filter(function(w){ return s(w.id) && !w.archived && !w.movedTo; }); }
function hasWo(i, id){ return s(i.woId) === s(id) || (Array.isArray(i.woIds) && i.woIds.map(s).indexOf(s(id)) >= 0); }
/* one small job's part of an invoice (its own lines when the invoice is for several) */
function woPart(i, id){
  var a = amtOf(i); if (!(Array.isArray(i.woIds) && i.woIds.length > 1)) return r2(a); var v = function(l){ return num(l.amt != null ? l.amt : num(l.qty || 1) * num(l.rate)); }, L = arr(i.lines), all = L.reduce(function(t, l){ return t + v(l); }, 0);
  return all > 0 ? r2(L.filter(function(l){ return s(l.woId) === s(id); }).reduce(function(t, l){ return t + v(l); }, 0) * a / all) : 0;
}
function payDays(L, x){ var t = ''; L.forEach(function(i){ [i.paidAt, i.paidDate, i.lastPaidDate].concat(arr(i.payments).map(function(y){ return y.receivedAt || y.at || y.date || y.recordedAt; })).forEach(function(v){ var d = cday(v); if (d > t) t = d; }); }); return t || cday(x); }
/* the customer's money on the job (or on one small job): the CRM's one rule, moneyOpen, plus retainage */
function paidState(p, X, w, P){
  var pid = s(p.id), I = custInvs(p, X), q = p, C = X.cos[pid] || []; if (w) { I = I.filter(function(i){ return hasWo(i, w.id); }); q = { id: pid, contract: 0 }; C = []; }
  if (!P || !P.moneyOpen) return { ok: false, say: 'still loading' };
  var m = P.moneyOpen(q, I, C), part = w ? I.filter(function(i){ return !IDRAFT.test(s(i.status)); }).reduce(function(t, i){ return t + woPart(i, w.id); }, 0) : 0, ret = I.reduce(function(t, i){ var r = num(i.retainage || i.retainageAmt || i.retainageHeld); return t + (r > 0 && !(i.retainageReleased || i.retainagePaid || i.retainageCollected) ? r : 0); }, 0) + (w ? 0 : num(p.retainageHeld));
  if (!(m.billed > 0)) return { ok: false, say: 'not billed yet' };
  if (m.unpaidCount) return { ok: false, say: 'customer has not paid in full' };
  if (m.unbilled > 0 || (w && num(w.price) - part > 0.5)) return { ok: false, say: 'not all of it is billed' };
  if (m.onlyDeposits && !w) return { ok: false, say: 'no contract amount on the job' };
  if (ret > 0.005) return { ok: false, say: 'retainage not paid yet' };
  return { ok: true, at: payDays(I, p.paidInFullAt || p.completedAt), billed: w ? r2(part) : m.billed };
}
function commGate(p, X, o){
  o = o || {}; var P = PRC(o.pr), g = { ok: false, at: '', waiting: [], say: '', let: null, before: false, from: cday(new Date(START).toISOString()), pid: s(p && p.id), wo: s(o.wo) }, w = null; if (!p) { g.say = 'Waiting for: the job'; return g; }
  if (g.wo) { w = woOf(p, g.wo); if (!w) { g.say = 'Waiting for: the small job'; return g; } }
  var acct = p.acctJob === true && !w ? woLive(p) : [], add = function(k, t){ g.waiting.push({ k: k, say: t }); };
  /* the account itself: only what can't be tied to one small job, when every finished or billed small job is there */
  if (acct.length) { var L = acct.filter(function(x){ return /^done$/i.test(s(x.status)) || s(x.turnedIn && x.turnedIn.at) || custInvs(p, X).some(function(i){ return hasWo(i, x.id); }); }).map(function(x){ return commGate(p, X, { wo: s(x.id), pr: P }); }), no = L.filter(function(x){ return !x.ok; });
    g.acct = true; g.small = L; if (!L.length || no.length) add('small', no.length ? no.length + ' small job' + (no.length === 1 ? '' : 's') + ' not ready' : 'the small jobs'); g.ok = !g.waiting.length; g.at = L.reduce(function(t, x){ return x.at > t ? x.at : t; }, ''); g.say = g.ok ? '' : 'Waiting for: ' + g.waiting[0].say; return g; }
  var T = w || p, rows = costRows(p, X).filter(function(r){ return !w || r.wo === g.wo; }), u = openedAgain(T), e = expState(p, T.expCheck, rows, P), t = woBack(w, turned(T)), m = paidState(p, X, w, P), l = obj(T.commLet), days = [];
  if (l.role === 'admin' && s(l.reason) && s(l.at) && after(l.at, u)) g.let = l;
  if (e.ok) days.push(cday(e.at)); else if (!g.let) add('expenses', e.say);
  if (t) days.push(cday(t.at)); else if (!g.let) add('closeout', 'not closed out by the PM');
  if (m.ok) days.push(m.at); else add('paid', m.say);
  if (g.let && !(e.ok && t)) days.push(cday(l.at));
  g.ok = !g.waiting.length; g.at = g.ok ? days.filter(Boolean).sort().pop() || '' : ''; g.say = g.ok ? '' : 'Waiting for: ' + g.waiting.map(function(x){ return x.say; }).join(', ');
  g.exp = e; g.turned = t; g.paid = m; g.sum = m.ok ? sumOf(p, X, g.wo, m) : '';
  var old = !w && P && P.pmCloseoutAt ? P.pmCloseoutAt(p) : ''; g.old = old; g.before = !!(old && old < g.from && m.ok && m.at && m.at < g.from);
  return g;
}
/* a job as the contract / pay-structure calculator gets it: with the answer (j.gate), and what a run paid already (j.paidAt, j.paidTo).
   A payment of a running account waits for the small jobs on its own invoice; one tied to no invoice waits for all of them */
function planJob(j, p, X, o){
  o = o || {}; if (!j || !p || kindOf(p) === 'history') return j; var P = PRC(o.pr), g = commGate(p, X, { pr: P }), cut = function(x){ return { ok: x.ok, at: x.at, say: x.say, from: x.from, before: x.before }; }, r = P && P.runPaid ? P.runPaid(o.runs, p.id, o.who) : null;
  j.gate = cut(g); if (g.acct) j.small = g.small.filter(function(x){ return x.ok; }).map(function(x){ return { wo: x.wo, at: x.at }; }); if (r && !(g.acct && !r.whole)) { j.paidAt = r.paidAt; j.paidTo = r.paidTo; }
  if (g.acct && Array.isArray(j.collections)) { var pays = arr(o.pays).filter(function(x){ return s(x.pid) === s(p.id) || s(x.projectId) === s(p.id); }), used = {}, inv = {}; custInvs(p, X).forEach(function(i){ inv[s(i.id)] = i; });
    j.collections = j.collections.map(function(c){ var n = -1; pays.some(function(x, k){ if (used[k] || s(x.paidDate || x.collectedDate || x.date).slice(0, 10) !== s(c.date) || Math.abs(Math.abs(num(x.amount || x.amt)) - Math.abs(num(c.amount))) > 0.005) return false; n = k; return true; }); if (n < 0) return c; used[n] = 1;
      var i = inv[s(pays[n].invoiceId || pays[n].invId)], ids = i ? woLive(p).filter(function(w){ return hasWo(i, w.id); }).map(function(w){ return commGate(p, X, { wo: s(w.id), pr: P }); }) : []; if (!ids.length) return c;
      var no = ids.filter(function(x){ return !x.ok; })[0], was = ids.map(function(x){ return r && r.small[x.wo]; }), pd = was.every(Boolean) ? was.sort(function(a, b){ return a.paidTo < b.paidTo ? 1 : -1; })[0] : {}; return Object.assign({}, c, { paidAt: pd.paidAt || '', paidTo: pd.paidTo || '', gate: no ? cut(no) : cut(ids.sort(function(a, b){ return a.at < b.at ? 1 : -1; })[0]) }); }); }
  return j;
}
/* an Admin lets one through with a short reason (kept on the job). It stands for the expenses check and the close-out, never for the customer's payment */
function commLet(p, who, reason, g, now, wo){
  who = who || {}; if (who.admin !== true) return { ok: false, msg: 'Only an Admin can let this through.' }; reason = s(reason).slice(0, 200); if (reason.length < 3) return { ok: false, needWhy: true, msg: 'Type a short reason first.' };
  var L = arr(g && g.waiting).filter(function(x){ return x.k !== 'paid'; }).map(function(x){ return x.say; }); if (!L.length) return { ok: false, msg: 'Only the customer\'s payment is missing. That can\'t be skipped.' };
  var r = Object.assign({ at: now, role: 'admin', reason: reason, missing: L }, byRec(who));
  return { ok: true, let: r, log: logOn(p, 'Commission goes on without: ' + L.join(', ') + (wo ? ' (' + wo + ')' : '') + '. Reason: ' + reason, r.by, now), msg: 'Kept on the job: ' + reason };
}

/* ── the To-Do of the job's PM: one per job ── */
function pmOf(p, users){ var e = low(p.pmEmail), id = low(p.pmId || p.pmUserId), n = low(p.pm || p.pmName), U = arr(users).filter(function(u){ return u.active !== false && s(u.email); }); return U.filter(function(u){ return (e && low(u.email) === e) || (id && low(u.id) === id); })[0] || U.filter(function(u){ return n && low(u.name) === n; })[0] || null; }
function papersOf(h){ return arr(h.missing).filter(function(m){ return m.k === 'estimate' || m.k === 'contract'; }); }
function todo(p, h, users, now, by){
  var L = papersOf(h), u = pmOf(p, users); if (!L.length || !u) return null; var w = L.map(function(m){ return m.say; }).join(', ');
  return { id: 'TRAIL_' + s(p.id), kind: 'assigned', trailFor: s(p.id), pid: s(p.id), label: (s(p.name) || 'Job') + ': ' + w, note: 'Open the job, then tap what is missing in the papers line. An OK by text: make the estimate in the app, then Send to sign.', assignees: [low(u.email)], assignee: s(u.name), personal: true, shared: false, self: false, prio: 'med', addedBy: s(by) || 'GrayCo CRM', addedAt: now, updatedAt: now, done: false, trailSig: w };
}
/* the one list for every save of the to-dos → null (nothing to do) or { map, add } */
function todoSync(list, want, closed, now){
  var by = {}, ch = {}, add = []; arr(list).forEach(function(t){ if (/^TRAIL_/.test(s(t.id))) by[s(t.id)] = t; });
  arr(want).forEach(function(w){ var t = by[w.id]; if (!t) { add.push(w); return; } if (t.done && !t.trailAuto) return; if (t.done || s(t.trailSig) !== w.trailSig) ch[w.id] = Object.assign({}, t, w, { addedAt: t.done ? now : t.addedAt, trailAuto: false }); });
  Object.keys(by).forEach(function(id){ var t = by[id]; if (!t.done && closed[s(t.trailFor || t.pid)]) ch[id] = Object.assign({}, t, { done: true, doneAt: now, updatedAt: now, trailAuto: true, resolution: 'The papers are there' }); });
  return add.length || Object.keys(ch).length ? { map: function(t){ return t && ch[s(t.id)] || t; }, add: add } : null;
}

/* ── every job, once ── */
function settle(D, o){
  o = o || {}; var X = index(D), now = s(o.now) || new Date().toISOString(), out = { links: [], miss: [], back: [], want: [], closed: {} }, used = {};
  Object.keys(X.job).forEach(function(id){ var p = X.job[id]; if (gone(p) || history(p)) return;
    var live = isLive(p); if (o.pid && id !== s(o.pid)) return;
    if (live && !onJob(p, X).length && p.acctJob !== true) { var f = findEst(p, X), e = f.sure; if (e && !used[s(e.id)]) { used[s(e.id)] = 1; out.links.push({ est: s(e.id), pid: id, how: f.how, name: s(e.name), num: s(e.num) }); put(X.jobEst, id, e); } }
    var older = isOlder(p);
    if (isDone(p.status)) { var ct = ms(p.completedAt || p.completionDate); if (older || !ct || ct < START) return; var h = hold(p, X); if (h.ok) return; out.back.push({ pid: id, was: s(p.status), to: 'active', say: h.say }); live = true; }
    if (!live) return; var g = hold(p, X), L = papersOf(g);
    if (g.ok || !L.length) { out.closed[id] = 1; return; } out.miss.push({ pid: id, older: older, missing: g.missing }); if (!older) { var t = todo(p, g, D.users, now); if (t) out.want.push(t); } });
  return out;
}

var API = { START: START, index: index, isOlder: isOlder, isLive: isLive, isDone: isDone, stamp: stamp, kindOf: kindOf, freeWhy: freeWhy, custPO: custPO, trail: trail, hold: hold, waive: waive, goOlder: goOlder, canSee: canSee, findEst: findEst, jobFor: jobFor, isShell: shell, onJob: onJob, bestEst: bestEst, linkPatch: linkPatch, logOn: logOn, signOf: signOf, expOpen: expOpen, checkExp: checkExp, costRows: costRows, commGate: commGate, commLet: commLet, planJob: planJob, turned: turned, expState: expState, openedAgain: openedAgain, woOf: woOf, woLive: woLive, woPart: woPart, hasWo: hasWo, cday: cday, custInvs: custInvs,
  pmOf: pmOf, papersOf: papersOf, todo: todo, todoSync: todoSync, settle: settle, isFinal: isFinal, estAmt: estAmt, estBy: estBy, day: day, woSay: woSay };
if (root) root._gcJobTrailCore = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : null);
