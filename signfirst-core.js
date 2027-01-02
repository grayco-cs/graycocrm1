/* ============================================================================
   GrayCo — SIGNED FIRST (patch SIGNFIRST, owner 12/28)   /signfirst-core.js
   "all proposals have to be signed before the job can be active, no jobs unless admin approves can start without signed contract" ·
   "a po is ok for small jobs, but not just a text" · "dont allow any pm to pass off a job without a signed contract estimate or proposal" ·
   "change orders count after customer signs".
   ONE RULE for the page (window._gcSignFirstCore) and the server (require('../../../signfirst-core.js')). Nothing here saves, sends or shows anything.
     · signOf(p, X)       the customer's signature on the job: contract, estimate, proposal or work authorization, signed in the portal or the CRM,
                          or a signed paper put on the job and marked signed. The same meaning as the job's paper trail (jobtrail-core.js signOf):
                          a status picked by hand, a typed amount, a text, a call, a PO alone or an unsigned file is not a signature
     · poOf(p, X)         small jobs only (work order, maintenance, a small job of a running account): the PO number and its paper or the customer's e-mail
     · canStart / canFinish(p, X)  may the job be Active / be turned in → { ok, how, … } or { ok: false, say }
     · guard(prev, list, X, o)     a whole jobs list: a job newly Active or Completed without it stays where it was; everything else that was typed stays
     · wonMoves(D)        a bid marked Won: its job Bidding / Estimating → Approved, once, never back
     · coCounts(c, o)     a change order is in the totals: the customer signed it, or it is already billed or paid: on its own bill, on a pay
                          application, or inside a draw or the final invoice (coInside: the bill's own arithmetic). o: { invs, job, cos }
     · coWaits(c, o)      approved by us, waiting for the customer's signature: shown with its amount apart
   Jobs that are Active already stay Active. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var n = typeof v === 'number' ? v : parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function ms(v){ v = s(v); if (!v) return 0; if (/^\d{12,}$/.test(v)) return +v; var t = Date.parse(v.length === 10 ? v + 'T12:00:00' : v); return isFinite(t) ? t : 0; }

/* ── the job's stages ── */
var WORK = /^(active|in[ _-]?progress|started|work[ _-]?started|working|under[ _-]?construction|punch([ _-]?list)?|waiting on materials?)$/i, DONE = /^(complete|completed|closed|closed out|closed-out|done|final|finished)$/i;
var GONE = /archiv|cancel|lost|dead|delet|declin|merged|void/i, EARLY = /^(bid|bidding|quoted?|lead|new[ _-]?lead|contacted|new|estimating|estimate|estimate sent|submitted|proposal( sent)?|)$/i;
function isWork(st){ return WORK.test(s(st)); }
function isDone(st){ return DONE.test(s(st)); }
function isEarly(st){ return EARLY.test(s(st)); }
function gone(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || !!s(p.mergedInto) || GONE.test(s(p.status)); }
function oldRecord(p){ return !!p && (p.importedHistory === true || p.historyOnly === true); }   /* a finished job kept for its history: not work */
function typeOf(p){ return [p.type, p.jobType, p.kind, p.workType, p.category].map(low).join(' '); }
/* a running account (a list of small jobs) that was made as one and has no contract of its own: it is never signed, its small jobs are asked one by one.
   A job somebody turned into an account later, and one with a contract amount, is a job like any other */
function ownMoney(p){ return num(p.contract) || num(p.contractAmount) || num(p.contractAmt); }
function isAccount(p){ return !!p && p.acctJob === true && !(ownMoney(p) > 0) && (/^running accounts?$/i.test(s(p.source)) || /^running accounts?$/i.test(s(p.createdFrom))); }
/* the status as the rule remembers it: an Active account that becomes a normal job later is a new start */
function seenAs(p){ return isAccount(p) && isWork(p.status) ? 'account' : s(p && p.status); }
/* small: a work order, a maintenance job, a small job of a running account. A job made there as a job of its own ("big") is not */
function isSmall(p){ if (!p || p.acctJob === true || p.smallJob === false || p.bigJob === true) return false;
  return !!(s(p.fromWorkOrder && typeof p.fromWorkOrder === 'object' ? s(p.fromWorkOrder.pid) || '1' : p.fromWorkOrder) || s(p.workOrderId) || s(p.acctPid) || s(p.acctJobId) || s(p.acctParent) || p.isMaintenance === true || p.smallJob === true || /^maintenance$/i.test(s(p.source)) || /mainten|work.?order|service call/.test(typeOf(p))); }
function isIns(p){ return !!p && (p.isInsurance === true || (p.isInsurance !== false && !!(s(p.claimId) || s(p.claimNumber) || s(p.claimNo) || /insur|mitigat/.test(typeOf(p))))); }
function isEmergency(p){ return !!p && (p.emergency === true || low(p.urgency) === 'emergency' || p.mitigation === true || /mitigat|emergenc|water (loss|damage|extraction)|dry.?out|board.?up/.test(typeOf(p) + ' ' + low(p.name))); }

/* ── one look at the lists ── */
function put(m, k, v){ if (k) (m[k] = m[k] || []).push(v); }
var DEADEST = /lost|void|archiv|declin|dead|cancel|delet|reject|supersed/i;
function estAlive(e){ return s(e.id) && e.deleted !== true && e._deleted !== true && e.archived !== true && e.isTemplate !== true && !e._supersededBy && !e.signedReplacedBy && !DEADEST.test(s(e.status)); }
function index(D){
  D = D || {}; var X = { job: {}, est: {}, jobEst: {}, named: {}, docs: {}, leadDocs: {}, reqs: {}, jl: {}, paidPid: null };
  arr(D.projects).forEach(function(p){ if (!s(p.id)) return; X.job[s(p.id)] = p; if (!gone(p)) [p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].map(s).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).forEach(function(v){ put(X.named, v, s(p.id)); }); });
  arr(D.leads).forEach(function(l){ [l.projectId, l.pid, l.convertedTo, l.jobId, l.convertedProjectId].forEach(function(v){ if (s(v)) (X.jl[s(v)] = X.jl[s(v)] || {})[s(l.id)] = 1; }); });
  arr(D.estimates).forEach(function(e){ if (!estAlive(e)) return; X.est[s(e.id)] = e; put(X.jobEst, s(e.pid || e.projectId || e.jobId), e); });
  arr(D.docs || D.projectDocs).forEach(function(d){ if (d.deleted === true || d.docArchived === true) return; put(X.docs, s(d.pid || d.projectId), d); if (s(d.leadId)) put(X.leadDocs, s(d.leadId), d); });
  arr(D.reqs || D.gc_sign_requests).forEach(function(r){ put(X.reqs, s(r.projectId || r.pid), r); });
  return X;
}
function leadsOf(p, X){ var o = Object.assign({}, X.jl[s(p.id)] || {}); [p.leadId, p.fromLeadId, p.sourceLeadId].forEach(function(v){ if (s(v)) o[s(v)] = 1; }); return Object.keys(o); }
function docTxt(d){ return low([d.cat, d.kind, d.docKind, d.name, d.fileName].map(s).join(' ')); }
function subDoc(d){ return !!(s(d.subId) || s(d.subName) || s(d.vendorId) || s(d.supplier) || s(d.subOnly) || d.subMoney === true || s(d.scopeFor)) || /\bsub(contract(or)?)?s?\b|supplier|vendor/.test(docTxt(d)); }
function hasFile(d){ return !!(s(d.ref) || s(d.url) || s(d.dataUrl) || s(d.link)); }
function docsOf(p, X){ var L = (X.docs[s(p.id)] || []).slice(); leadsOf(p, X).forEach(function(l){ (X.leadDocs[l] || []).forEach(function(d){ if (L.indexOf(d) < 0 && (!s(d.pid) || s(d.pid) === s(p.id))) L.push(d); }); }); return L; }
function estsOf(p, X){
  var L = (X.jobEst[s(p.id)] || []).slice();
  [p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].map(s).forEach(function(id){ var e = id && X.est[id]; if (e && L.indexOf(e) < 0 && !s(e.pid || e.projectId || e.jobId) && (X.named[id] || []).length <= 1) L.push(e); });
  return L;
}
function bestEst(L){ return L.slice().sort(function(a, b){ return (estSig(b) ? 1 : 0) - (estSig(a) ? 1 : 0) || s(b.updatedAt || b.savedAt).localeCompare(s(a.updatedAt || a.savedAt)); })[0] || null; }

/* ── signed by the customer ── */
var AUTH = /authori[sz]|contingen|direction to pay/;
/* papers the customer may sign that do not order the work: photos, a card, a rental, our own team's papers */
var OTHER = /\bphotos?\b|\bpictures?\b|\bvideos?\b|\bmedia\b|\bimage\b|credit|\bcard\b|\bach\b|\bbank\b|\bsms\b|\btexts?\b|marketing|medical|\bpets?\b|\bkeys?\b|parking|\baccess\b|\brent(al|ed)?\b|\blease\b|employ|non.?disclos|\bnda\b|confiden|non.?compete|referral/;
function jobPaper(t){ return !OTHER.test(t) && (AUTH.test(t) || /contract|agreement|proposal|estimate|purchase.?order|\bpo\b/.test(t)); }
function estCO(e){ return e.isChangeOrder === true || !!s(e.coId || e.changeOrderId) || /change.?order/.test([e.type, e.kind, e.docType, e.estType, e.name, e.title].map(low).join(' ')); }   /* extra work on a job is not the job's own estimate */
function estSig(e){ return !estCO(e) && (e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt)); }
function signOf(p, X){
  X = X && X.job ? X : index(X);
  var U = Math.max(ms(p.contractSignUndoneAt), ms(obj(p.contractSignUndone).at)), out = [], add = function(at, who, via, ref){ if (U && ms(at) <= U) return; out.push({ at: s(at), who: s(who), via: via, ref: s(ref) }); };
  var o = obj(p.contractOverride); if (s(o.state) === 'signed' && o.valueOnly !== true) return { at: s(o.at), who: s(o.by) + ' (Admin)', via: 'admin', ref: '' };
  (X.reqs[s(p.id)] || []).forEach(function(r){ var k = low(r.kind); if (r.status === 'signed' && k !== 'change_order' && (k === 'estimate' || k === 'contract' || /^dl_(contract|gcb_contract)/.test(s(r.refId)) || AUTH.test(low(r.title) + ' ' + low(r.refId)) && !OTHER.test(low(r.title)))) add(obj(r.signed).at || r.signedAt, obj(r.signed).name, 'portal', obj(r.signed).docRef); });
  var ps = obj(obj(p.paperSigned).contract); if (s(ps.at) && !ps.undone) add(ps.at, 'on paper' + (s(ps.by) ? ', put in by ' + s(ps.by) : ''), 'paper', ps.ref);
  if (!U && low(p.contractStatus) === 'signed' && /^https?:\/\/\S+\.\S/i.test(s(p.contractUrl))) add(p.contractSignedAt, p.contractSignedBy, 'link', p.contractUrl);   /* Edit Project: "Paste link to the signed contract" */
  var cs = p.contractSigned; if (cs && typeof cs === 'object' && s(cs.at)) add(cs.at, cs.by || cs.name || p.contractSignedBy, 'portal', cs.ref || cs.file);
  else if (s(p.contractSignedAt) && (s(p.contractSignedVia) || s(p.contractSignedDoc) || s(p.contractSignedBy) || Object.keys(obj(p.esign)).length)) add(p.contractSignedAt, p.contractSignedBy, s(p.contractSignedVia) || 'signed', p.contractSignedDoc);
  estsOf(p, X).forEach(function(e){ if (estSig(e)) add(e.signedAt || e.contractSignedAt, e.signedBy || e.contractSignedBy, 'estimate', e.signedDocRef); });
  docsOf(p, X).forEach(function(d){ if (d.okText === true || subDoc(d) || !hasFile(d) || !(d.customerSigned === true || d.signed === true || s(d.signedAt) || s(d.signedEstId))) return; var t = docTxt(d);
    if (s(d.signedEstId) || low(d.paperSignedKey) === 'contract' || (!s(d.paperSignedKey) && !/change.?order|waiver|completion|warrant/.test(t) && jobPaper(t))) add(d.signedAt || d.signedCopyAt || d.uploadedAt, d.signedBy, s(d.signedVia) || 'copy', d.ref); });
  return out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); })[0] || null;
}

/* ── a small job's PO: the number, and the paper or the customer's e-mail with it. A text never counts ── */
function custPO(p){ return s(p.customerPO || p.customerPo || p.custPO || p.clientPO || p.clientPo || p.poNumber || p.gcPO) || (s(p.po) && s(p.autoPO) && low(p.po) !== low(p.autoPO) ? s(p.po) : ''); }
function photo(f){ return /^image\//.test(low(f.type || f.mime)) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(s(f.name || f.ref)); }
function poDoc(p, X, po){
  var k = low(po).replace(/[^a-z0-9]/g, ''), L = docsOf(p, X).concat(arr(obj(p.fromWorkOrder).files).map(function(f){ return photo(f) ? f : Object.assign({ cat: 'work order' }, f); }));   /* a phone picture on a work order is not its paper */
  return L.filter(function(d){ if (!hasFile(d) || subDoc(d) || d.okText === true || d.poProof === 'text') return false; if (d.poProof === 'paper' || d.poProof === 'email') return true; var t = docTxt(d); if (/\btexts?\b|\bsms\b|imessage|screen.?shot|voice.?mail|\bdraft\b|unsigned|not signed/.test(t.replace(/_/g, ' '))) return false;
    return /purchase.?order|work.?order|\bpo\b/.test(t) || (/e-?mail|\.eml\b|\.msg\b/.test(t + ' ' + low(d.source)) && k.length > 1 && t.replace(/[^a-z0-9]/g, '').indexOf(k) >= 0); })[0] || null;
}
function poNo(v){ return /\d/.test(s(v)); }   /* a number, not words like "said yes" */
function poOf(p, X){ var po = custPO(p), d = poDoc(p, X, po); return { small: isSmall(p), po: poNo(po) ? po : '', doc: d, ok: isSmall(p) && poNo(po) && !!d }; }

/* ── an Admin's own yes, with the reason, on the job. For the start, or for turning it in ── */
function adminOk(p, k, admins){ var w = obj(obj(p && p.adminOk)[k]); if (!s(w.at) || s(w.role) !== 'admin' || s(w.undone)) return null; return !admins || admins[low(w.byEmail)] || admins[s(w.byId)] ? w : null; }
/* { email or id: true } of the people with the Admin role today */
function adminsOf(users){ var o = {}; arr(users).forEach(function(u){ if (u.active === false || !(u.admin === true || /^(admin|administrator|owner)\b/.test(low(u.role)) || low(u.payType) === 'owner')) return; if (low(u.email)) o[low(u.email)] = true; if (s(u.id)) o[s(u.id)] = true; }); return Object.keys(o).length ? o : null; }

function papers(p, X){
  X = X && X.job ? X : index(X); if (isAccount(p)) return { ok: true, how: 'account' };
  if (oldRecord(p)) return { ok: true, how: 'history' };
  var g = signOf(p, X); if (g) return { ok: true, how: 'signed', at: g.at, who: g.who, via: g.via };
  var q = poOf(p, X); if (q.ok) return { ok: true, how: 'po', po: q.po };
  return { ok: false, small: q.small, po: q.po, poPaper: !!q.doc, ins: isIns(p), emergency: isEmergency(p) };
}
function say(r, done){ var n = done ? 'It can be turned in' : 'It can be Active';
  return r.small ? (r.po && !r.poPaper ? 'Not signed yet. PO ' + r.po + ' is typed in, its paper or the customer’s e-mail is missing.' : 'Not signed yet, and no customer PO. ' + n + ' with a signature, or the PO number and its paper.')
    : r.ins ? 'Not signed yet. ' + n + ' as soon as the customer signs the work authorization or the contract.' : 'Not signed yet. ' + n + ' as soon as the customer signs the estimate, the proposal or the contract.'; }
function can(k, p, X, o){ var r = papers(p, X); if (r.ok) return r; var w = adminOk(p, k, o && o.admins); if (w) return { ok: true, how: 'admin', at: w.at, who: s(w.by), reason: s(w.reason) };
  if (k === 'done') { var t = obj(p.trailWaive); if (s(t.at) && s(t.role) === 'admin' && (!o || !o.admins || o.admins[low(t.byEmail)] || o.admins[s(t.byId)])) return { ok: true, how: 'admin', at: t.at, who: s(t.by), reason: s(t.reason) }; }
  r.say = say(r, k === 'done'); return r; }
function canStart(p, X, o){ return can('start', p, X, o); }
/* no-charge work (warranty, a callback): nothing to sign. Only with the reason on the closeout, and never on a job that has a price or a live estimate */
var FREE = /warrant|no.?charge|call.?back|good.?will|courtesy|\bfree\b|\bredo\b|touch.?up|donat/i;
function freeWhy(w){ return FREE.test(s(w)); }
function isFree(p, X){ if (!p || ownMoney(p) > 0 || !freeWhy(obj(p.pmCloseout).noCharge)) return false; X = X && X.job ? X : index(X); return !arr(X.jobEst[s(p.id)]).length && ![p.estimateId, p._lastEstId, p.estId, p.sourceEstimateId].some(function(v){ return s(v) && X.est[s(v)]; }); }
function canFinish(p, X, o){ var r = can('done', p, X, o); return !r.ok && isFree(p, X) ? { ok: true, how: 'free', reason: s(p.pmCloseout.noCharge) } : r; }
/* it was Active before: a job that comes back from On hold is not a new start. The job's own log says so, or holdFrom (what it was when it was put on
   hold). o.seen: the server knows it itself. A job on hold from before this rule, with work done on it, counts as started */
var PAUSE = /hold|pause|warrant/i, HOLD_FROM = Date.parse('2026-12-30T06:00:00Z');
function isPause(st){ return PAUSE.test(s(st)); }
function workedBefore(p, o){
  o = o || {}; if (o.seen !== undefined) return !!o.seen; var L = arr(p.statusLog), f = s(o.held) || s(p.holdFrom);
  if (f === 'account') return false;
  if (L.some(function(x){ return isWork(x.from) || isDone(x.from); }) || isWork(f) || isDone(f)) return true;
  if (f || L.some(function(x){ return isPause(x.to); }) || ms(p.statusChangedAt) >= HOLD_FROM) return false;
  return num(p.pct != null && p.pct !== '' ? p.pct : p.progress) > 0 && !isEarly(p.status) && !/^approved$/i.test(s(p.status));
}

/* prev: { id: status } as it was (seenAs). o: { now, by, isNew(p), worked: { id: 1 } (the server), held: { id: status before the hold } (this page), admins } → { list, held: [{ id, name, from, to, kind, say }] } */
var CLOSED = ['completedAt', 'completionDate', 'completedBy', 'completedByRole', 'completedById', '_completedAt', '_manualComplete', 'pmCloseout'];
function holdOf(was, p, X, o){
  o = o || {}; if (!p || p.id == null || gone(p)) return null; var w = isWork(p.status), d = isDone(p.status); if (!w && !d) return null;
  if (was === undefined) { if (!w || !(o.isNew && o.isNew(p))) return null; } else if (isWork(was) ? !d : isDone(was)) return null;
  if (w && was !== undefined && isPause(was) && workedBefore(Object.assign({}, p, { status: was }), { seen: o.worked ? !!o.worked[s(p.id)] : undefined, held: o.held && o.held[s(p.id)] })) return null;
  if (d && s(obj(p.pmCloseout).how) === 'paid') return null;   /* every invoice paid: the job closes by itself, as it does today */
  var r = d ? canFinish(p, X, o) : canStart(p, X, o); if (r.ok) return null; if (s(was) === 'account') was = 'approved';   /* it was a list of small jobs, now it is a job of its own */
  return { id: s(p.id), name: s(p.name), from: was === undefined ? '' : s(was), to: was === undefined ? 'approved' : s(was), wanted: s(p.status), kind: d ? 'done' : 'start', say: r.say, r: r };
}
function putBack(p, h, o){
  var now = s(o && o.now) || new Date().toISOString(), q = Object.assign({}, p, { status: h.to, signHold: { at: now, kind: h.kind, wanted: h.wanted, by: s(o && o.by) }, updatedAt: now });
  if (isWork(q.stage)) q.stage = h.to === 'approved' ? 'Approved' : h.to; if (h.kind === 'done') CLOSED.forEach(function(k){ delete q[k]; });
  var L = arr(p.statusLog), l = L[L.length - 1]; if (l && low(l.to) === low(h.wanted) && low(l.from) === low(h.to)) q.statusLog = L.slice(0, -1);
  if (q._fe && q._fe.status && low(q._fe.status.v) === low(h.wanted)) q._fe = Object.assign({}, q._fe, { status: Object.assign({}, q._fe.status, { v: h.to, at: now }) });
  return q;
}
function guard(prev, list, X, o){
  prev = prev || {}; var held = [], K = X && X.job ? X : null;
  var out = (Array.isArray(list) ? list : []).map(function(p){ if (!p || typeof p !== 'object' || (!isWork(p.status) && !isDone(p.status))) return p; if (!K) K = index(typeof X === 'function' ? X() : X); var h = holdOf(prev[s(p.id)], p, K, o); if (!h) return p; held.push(h); return putBack(p, h, o); });
  return { list: held.length ? out : list, held: held };
}

/* ── Won: the job goes to Approved by itself (never Active), once, from Bidding / Estimating only ── */
var WON_FROM = Date.parse('2026-12-28T06:00:00Z');   /* a bid won before this release stays as people left it */
function wonAt(p, X){   /* X: { leads, bidJobs } maps by job → the newest Won */
  var t = 0, w = ''; var see = function(at, how){ var m = ms(at); if (m > t) { t = m; w = how; } };
  if (s(p.wonAt)) see(p.wonAt, 'the bid was won'); (X.lead[s(p.id)] || []).forEach(function(l){ see(l.wonAt, 'the bid was marked Won'); }); (X.bid[s(p.id)] || []).forEach(function(b){ see(b.wonAt, 'the bid was marked Won'); });
  return t >= WON_FROM ? { t: t, why: w } : null;
}
function wonMoves(D){
  var X = { lead: {}, bid: {} }, by = {}, bidOf = {}, out = [], jobs = arr(D && D.projects); jobs.forEach(function(p){ [p.leadId, p.fromLeadId, p.sourceLeadId].map(s).filter(function(v, i, a){ return v && a.indexOf(v) === i; }).forEach(function(l){ put(by, l, s(p.id)); }); if (s(p.bidJobId)) put(bidOf, s(p.bidJobId), s(p.id)); });
  arr(D && D.leads).forEach(function(l){ if (l.deleted === true || !/^won$/i.test(s(l.bidStatus || l.stage)) && !/^won$/i.test(s(l.stage)) || !s(l.wonAt)) return; var ids = {}; [l.projectId, l.pid, l.convertedTo, l.jobId, l.convertedProjectId].concat(by[s(l.id)] || []).forEach(function(v){ if (s(v)) ids[s(v)] = 1; }); Object.keys(ids).forEach(function(i){ put(X.lead, i, l); }); });
  arr(D && D.bidJobs).forEach(function(b){ if (!/^won$/i.test(s(b.status)) && !s(b.wonAt) || /^(lost|cancel)/i.test(s(b.status)) || !s(b.wonAt)) return; var ids = {}; [b.crmProjectId].concat(bidOf[s(b.id)] || []).forEach(function(v){ if (s(v)) ids[s(v)] = 1; }); Object.keys(ids).forEach(function(i){ put(X.bid, i, b); }); });
  jobs.forEach(function(p){ if (gone(p) || oldRecord(p) || !isEarly(p.status) || obj(p.wonMove).at) return; var w = wonAt(p, X); if (w) out.push({ id: s(p.id), from: s(p.status), at: new Date(w.t).toISOString(), why: w.why }); });
  return out;
}
function wonPatch(p, m, now){ return { status: 'approved', statusChangedAt: now, wonMove: { at: now, from: s(p.status), wonAt: m.at }, statusLog: arr(p.statusLog).concat([{ from: s(p.status), to: 'approved', at: now, why: m.why, by: 'auto' }]).slice(-30), updatedAt: now }; }

/* ── change orders ── */
var CO_NO = /unsign|unapprov|pending|declin|reject|denied|await|wait|need|review|for approval|not |void|cancel|archiv|draft|delet/i, CO_YES = /approv|sign|accept|execut|complete|paid|billed|invoiced/i, I_NO = /void|cancel|archiv|declin|denied|reject|written.?off|deleted/i, I_DRAFT = /draft|review|received/i;
function coId(c){ return s(c && c.id); }
function coGone(c){ return !c || c.deleted === true || c._deleted === true || c.archived === true || /declin|reject|denied|void|cancel|archiv|delet/i.test(s(c.status)); }
function coSigned(c, o){
  if (!c || (s(c.signUndoneAt) && ms(c.signUndoneAt) >= ms(c.signedAt))) return false;
  if (c.customerSigned === true || c.signed === true || s(c.signedAt) || s(c.signedDocRef) || s(obj(c.sigCustomer).at) || s(obj(c.sigCustomer).name) || /^(signed|executed)$/i.test(s(c.status))) return true;
  var ps = o && o.job && obj(obj(o.job.paperSigned)['co:' + coId(c)]); return !!(ps && s(ps.at) && !ps.undone);
}
/* invoices → { change order id: 1 } of the ones the customer has a real bill for, or paid something on (the draft the CRM makes with a new one is not a bill) */
var MEMO = { l: null, n: 0, m: null };
function billedMap(invs){
  if (MEMO.l === invs && MEMO.n === (invs || []).length) return MEMO.m; var m = { __loose: [] }, dead = {};
  arr(invs).forEach(function(i){ var no = i.deleted === true || i._deleted === true || i.archived === true || I_NO.test(s(i.status)), paid = i.paid === true || num(i.amountPaid) > 0 || num(i.paidAmount) > 0 || arr(i.payments).some(function(x){ return x.deleted !== true && x.voided !== true && num(x.amount != null ? x.amount : x.amt) !== 0; });
    if (i.vendor || i.sub && low(i.type) === 'sub' || i.subId || /^(sub|bill|vendor|supplier)$/.test(low(i.type))) return; var draft = I_DRAFT.test(s(i.status)) && !paid;
    var ids = [i.coId].concat(Array.isArray(i.coIds) ? i.coIds : []).concat(arr(i.lines).concat(arr(i.items)).concat(arr(i.drawLines)).map(function(l){ return l.coId; })).map(s).filter(Boolean);
    if (no || draft) { dead[s(i.id)] = 1; return; } if (!ids.length && low(i.drawType) === 'change_order') m.__loose.push({ pid: s(i.pid || i.projectId), amt: num(i.amt != null && i.amt !== '' ? i.amt : i.amount) });   /* its own bill from before bills carried the change order's number: the same amount */
    ids.forEach(function(k){ m[k] = 1; }); m['i:' + s(i.id)] = 1; });
  MEMO = { l: invs, n: (invs || []).length, m: m }; m.__dead = dead; return m;
}
function coBilled(c, o){
  if (!c) return false; var m = o && Array.isArray(o.invs) ? billedMap(o.invs) : null, id = coId(c), iv = s(c.invoiceId || c.invId); if (/^(paid|billed|invoiced)$/i.test(s(c.status)) || s(c.paidAt) || s(c.paidDate)) return true;
  if (m && ((id && m[id]) || (iv && m['i:' + iv]))) return true; if (s(c.billedAt) && !(m && iv && m.__dead[iv])) return true;
  if (m && m.__loose.some(function(x){ return x.pid === s(c.pid || c.projectId) && Math.abs(x.amt - coAmt(c)) < 0.5; })) return true;
  /* a pay application that was sent has its line on it */
  return !!(o && o.job && arr(o.job.payApps).some(function(a){ var l = a.removed || low(a.status) === 'draft' ? null : obj(obj(a.lines)['co_' + id]); return l && (num(l.pct) > 0 || num(l.stored) > 0); }));
}
function coYes(c){ return !coGone(c) && CO_YES.test(s(c.status)) && !CO_NO.test(s(c.status)); }   /* approved by us */

/* ── billed inside a bill for the whole job ── The CRM made its draws and final invoices from the contract with its approved change orders and did not
   write their numbers on them. So the bill's own arithmetic is asked: is it its share of the contract WITH the change order (final 11,500 of 10,000 + 1,500;
   a 50 % draw of 5,750), and not of the contract without it? Then the customer has a bill for it. Or the customer was billed more than the contract, and an
   approved change order explains it. A draft is no bill; a change order that has an invoice of its own is not in the draws; one dated after the bill is not in it */
var DAY = /^\d{4}-\d{2}-\d{2}/;
function ymd(v){ v = s(v); if (DAY.test(v)) return v.slice(0, 10); var t = ms(v); return t ? new Date(t).toISOString().slice(0, 10) : ''; }
function invAmt(i){ return num(i.amt != null && i.amt !== '' ? i.amt : i.amount != null && i.amount !== '' ? i.amount : i.total); }
function near(a, b){ return Math.abs(a - b) < 1; }
var IN = typeof WeakMap === 'function' ? new WeakMap() : null;
function coInside(o){
  var p = o && o.job, invs = o && o.invs, pid = s(p && p.id), cos = arr(o && o.cos).filter(function(c){ return s(c.pid || c.projectId) === pid; }), out = {}, C = p ? ownMoney(p) : 0; if (!pid || !Array.isArray(invs) || !cos.length || !(C > 0)) return out;
  var key = pid + '|' + C + '|' + invs.length + '|' + cos.map(function(c){ return s(c.id) + ':' + coAmt(c) + s(c.status) + (coSigned(c, o) ? 1 : 0); }).join(','), memo = IN && IN.get(invs); if (memo && memo[key]) return memo[key];
  var bills = [], ownInv = {}, m = billedMap(invs), last = '';
  arr(invs).forEach(function(i){ if (s(i.pid || i.projectId) !== pid || i.deleted === true || i._deleted === true || i.archived === true || I_NO.test(s(i.status)) || i.vendor || i.subId || i.sub && low(i.type) === 'sub' || /sub|bill|vendor|supplier|expense|cost/.test(low(i.type))) return;
    if (low(i.drawType) === 'change_order' || s(i.coId)) { if (s(i.coId)) ownInv[s(i.coId)] = 1; return; } var v = invAmt(i); if (!(v > 0)) return;
    bills.push({ amt: v, day: ymd(i.date || i.invoiceDate || i.sentDate || i.sentAt || i.createdAt), real: !m.__dead[s(i.id)], pct: i.isFinal === true || i.final === true || /^final/i.test(s(i.drawType)) ? 100 : num((/(\d+(?:\.\d+)?)\s*%/.exec(s(i.drawType)) || [])[1]), ctd: num(i.contractToDate) }); });
  bills.sort(function(a, b){ return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
  var base = 0, wait = [], seen = {}; cos.forEach(function(c){ var id = coId(c); if (!id || seen[id] || s(c.pid || c.projectId) !== pid || c._filed) return; seen[id] = 1; var d = ymd(c.approvedAt || c.approvedDate || c.date || c.createdAt); if (ownInv[id]) return;
    if (coSigned(c, o) ? !coGone(c) && !/draft/i.test(s(c.status)) : coYes(c) && coBilled(c, o)) base += coAmt(c); else if (coYes(c)) wait.push({ id: id, amt: coAmt(c), day: d }); });
  if (wait.length && bills.some(function(b){ return b.real; })) {
    var cum = 0, real = 0; bills.forEach(function(b){ cum += b.amt; if (b.real) { real += b.amt; if (b.day > last) last = b.day; } else return;
      var L = wait.filter(function(w){ return !w.day || !b.day || w.day <= b.day; }).slice(0, 10), fits = function(t){ return t > 0 && (b.ctd > 0 && near(b.ctd, t) || b.pct > 0 && (near(cum, t * b.pct / 100) || near(b.amt, t * b.pct / 100)) || near(cum, t)); };
      if (!L.length || fits(C + base) || fits(C)) return; var sets = []; for (var k = (1 << L.length) - 1; k > 0; k--) sets.push(L.filter(function(_, n){ return k & (1 << n); })); sets.sort(function(a, b2){ return b2.length - a.length; });
      sets.some(function(S){ var t = S.reduce(function(a, w){ return a + w.amt; }, 0); if (near(t, 0) || !(fits(C + base + t) || fits(C + t))) return false; S.forEach(function(w){ out[w.id] = 1; }); return true; }); });
    var over = real - C - base - wait.reduce(function(a, w){ return a + (out[w.id] ? w.amt : 0); }, 0); wait.filter(function(w){ return !out[w.id] && w.amt > 0 && (!w.day || !last || w.day <= last); }).sort(function(a, b){ return a.day < b.day ? -1 : 1; }).forEach(function(w){ if (over >= 1) { out[w.id] = 1; over -= w.amt; } });
  }
  if (IN) { if (!memo) IN.set(invs, memo = {}); memo[key] = out; } return out;
}
/* o: { invs, job, cos: the job's change orders } → has the customer a bill for it? */
function coHasBill(c, o){ return coBilled(c, o) || !!(o && o.job && Array.isArray(o.invs) && coId(c) && coInside(Array.isArray(o.cos) ? o : Object.assign({}, o, { cos: [c] }))[coId(c)]); }
/* → is it in the totals? */
function coCounts(c, o){ if (coGone(c)) return false; if (coSigned(c, o)) return !/draft/i.test(s(c.status)); return coYes(c) && coHasBill(c, o); }
function coWaits(c, o){ return !coGone(c) && c._filed !== true && coYes(c) && !coCounts(c, o); }
function coAmt(c){ return num(c.amt != null && c.amt !== '' ? c.amt : c.amount != null && c.amount !== '' ? c.amount : c.total); }
function coSums(pid, cos, o){ o = Object.assign({ cos: cos }, o); var seen = {}, r = { counts: 0, waits: 0, nWaits: 0, list: [] }; arr(cos).forEach(function(c){ var k = coId(c); if (s(c.pid || c.projectId) !== s(pid) || (k && seen[k])) return; if (k) seen[k] = 1; if (c._filed) return; if (coCounts(c, o)) r.counts += coAmt(c); else if (coWaits(c, o)) { r.waits += coAmt(c); r.nWaits++; r.list.push(c); } }); r.counts = Math.round(r.counts * 100) / 100; r.waits = Math.round(r.waits * 100) / 100; return r; }

var API = { freeWhy: freeWhy, isFree: isFree, WON_FROM: WON_FROM, isWork: isWork, isDone: isDone, isEarly: isEarly, isSmall: isSmall, isAccount: isAccount, ownMoney: ownMoney, seenAs: seenAs, isPause: isPause, poNo: poNo, isIns: isIns, isEmergency: isEmergency, gone: gone, index: index, signOf: signOf, estsOf: estsOf, bestEst: bestEst, custPO: custPO, poOf: poOf, papers: papers, adminsOf: adminsOf, adminOk: adminOk, canStart: canStart, canFinish: canFinish,
  workedBefore: workedBefore, holdOf: holdOf, putBack: putBack, guard: guard, wonMoves: wonMoves, wonPatch: wonPatch, coSigned: coSigned, coBilled: coBilled, coHasBill: coHasBill, coCounts: coCounts, coWaits: coWaits, coAmt: coAmt, coSums: coSums };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (root && root.document) {
  root._gcSignFirstCore = API;
  /* the page's own lists, for every screen that adds change orders up: window._gcCoCounts(c) · _gcCoUnsigned(c) (approved, waiting for the signature) · _gcCoHasBill(c) */
  var PM = { l: null, m: {} }, CM = { l: null, m: {} }, ctx = function(c){ var C = root._crm || {}, iv = arr(C.invoices).length ? C.invoices : C.invs, P = C.projects; if (PM.l !== P) { PM = { l: P, m: {} }; arr(P).forEach(function(p){ PM.m[s(p.id)] = p; }); } var L = arr(C.changeOrders).length ? C.changeOrders : C.cos, j = PM.m[s(c && (c.pid || c.projectId))] || null; if (CM.l !== L) { CM = { l: L, m: {} }; arr(L).forEach(function(x){ put(CM.m, s(x.pid || x.projectId), x); }); }
    return { invs: Array.isArray(iv) ? iv : [], job: j, cos: j && CM.m[s(j.id)] || [c] }; };
  root._gcCoCounts = function(c){ return coCounts(c, ctx(c)); };
  root._gcCoUnsigned = function(c){ return coWaits(c, ctx(c)); };
  root._gcCoHasBill = function(c){ return coHasBill(c, ctx(c)); };
  /* "$1,500 total · $700 waiting for the customer’s signature": the job page's line over its change orders */
  root._gcCoLine = function(list, f){ var t = 0, w = 0; arr(list).forEach(function(c){ var o = ctx(c); if (coCounts(c, o)) t += coAmt(c); else if (coWaits(c, o)) w += coAmt(c); }); return f(t) + ' total' + (w ? ' · ' + f(w) + ' waiting for the customer’s signature' : ''); };
}
})(typeof window !== 'undefined' ? window : null);
