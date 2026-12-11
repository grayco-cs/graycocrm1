/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   dupfix_core.js (patch DUPFIX) — pure rules. No DOM, no storage, no clock (the caller passes `now`).
   1. existingJob(g, ctx): the live job an estimate group already has (no second job from a priced estimate)
   2. dupOf(p, ix): the older live job a job shares an estimate with (the "⚠ Duplicate of …" chip)
   3. personWork / stageWork: an unsigned bidding / estimating job turns Active only from crew / sub work days a person placed
   4. personWon / wonWord / noSubNotice: "won — no sub picked yet" only after a person's win, one notice per job
   5. pickLead / pickCustomer / custLooksWrong: a lead / customer only when named or an exact name + address match
   API (window._gcDupFixCore / module.exports)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[’'`.,]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
var SUF = { street: 'st', road: 'rd', avenue: 'ave', av: 'ave', drive: 'dr', lane: 'ln', court: 'ct', boulevard: 'blvd', highway: 'hwy', place: 'pl', circle: 'cir', parkway: 'pkwy', cove: 'cv', terrace: 'ter', trail: 'trl', north: 'n', south: 's', east: 'e', west: 'w' };
/* a street address (house number first), its first line only; '' for a town-only address */
function normAddr(a){
  var l = low(a).split(',')[0].replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/^\d+[a-z]?\s+\S/.test(l)) return '';
  return l.split(' ').map(function(w){ return SUF[w] || w; }).join(' ');
}
function live(p){ return !!p && p.deleted !== true && p._deleted !== true && p.archived !== true && !/archiv|deleted/i.test(s(p.status)); }
function created(p){ return ts(p && (p.createdAt || p.created || p.firstSavedAt)); }
function idOf(x){ return s(x && typeof x === 'object' ? (x.v || x.id) : x); }
/* every estimate id a job names */
function estIdsOf(p){
  if (!p) return [];
  var f = p.contractFrom || {}, ef = p.estimateFrom || {}, es = p.estSigned || {}, ep = p.estPipe && typeof p.estPipe === 'object' ? p.estPipe : {};
  var out = [], seen = {};
  [p.estimateId, p.estId, p.estPick, p.bidEstId, f.estId, ef.estId, es.estId, ep.made && ep.made.estId]
    .concat(Array.isArray(p.estimateIds) ? p.estimateIds : [], Array.isArray(ep.ids) ? ep.ids : [])
    .forEach(function(x){ x = idOf(x); if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
  return out;
}
function older(a, b){ var ta = created(a), tb = created(b); if (ta && tb && ta !== tb) return ta < tb; if (ta && !tb) return true; if (!ta && tb) return false; return s(a.id) < s(b.id); }
function oldest(L){ var o = null; L.forEach(function(p){ if (!o || older(p, o)) o = p; }); return o; }

/* ── one index of the live jobs ── */
function index(projects){
  var I = { ref: projects, byId: {}, byEst: {}, byLead: {}, list: [] };
  arr(projects).forEach(function(p){
    var id = s(p.id); if (!id) return;
    I.byId[id] = p;
    if (!live(p)) return;
    I.list.push(p);
    estIdsOf(p).forEach(function(e){ (I.byEst[e] = I.byEst[e] || []).push(p); });
    [p.leadId, p.fromLeadId].forEach(function(l){ l = s(l); if (l) (I.byLead[l] = I.byLead[l] || []).push(p); });
  });
  return I;
}

/* 1. the live job this estimate group already has → { job, why } or null
   g: { ids:[estimate ids], ests:[estimates], leadId, address, customerId? }   ctx: { projects | ix, leads, now } */
var DAY = 864e5;
function existingJob(g, ctx){
  ctx = ctx || {}; g = g || {};
  var I = ctx.ix || index(ctx.projects), now = ctx.now || 0;
  var ests = arr(g.ests), ids = (Array.isArray(g.ids) ? g.ids : ests.map(function(e){ return s(e.id); })).map(s).filter(Boolean);
  /* a) a live job names one of the estimates */
  var C = []; ids.forEach(function(id){ arr(I.byEst[id]).forEach(function(p){ if (C.indexOf(p) < 0) C.push(p); }); });
  if (C.length) return { job: oldest(C), why: 'the estimate is already on job ' + label(oldest(C)) };
  /* b) the estimate's own job link */
  ests.forEach(function(e){ [e.pid, e.projectId, e.jobId].forEach(function(x){ var p = I.byId[s(x)]; if (p && live(p) && C.indexOf(p) < 0) C.push(p); }); });
  if (C.length) return { job: oldest(C), why: 'the estimate points to job ' + label(oldest(C)) };
  /* c) the estimate's lead already has a live job */
  var leads = {}; arr(ctx.leads).forEach(function(l){ if (s(l.id)) leads[s(l.id)] = l; });
  var lids = []; [g.leadId].concat(ests.map(function(e){ return e.leadId; })).forEach(function(x){ x = s(x); if (x && lids.indexOf(x) < 0) lids.push(x); });
  lids.forEach(function(lid){
    arr(I.byLead[lid]).forEach(function(p){ if (C.indexOf(p) < 0) C.push(p); });
    var l = leads[lid]; if (l) [l.projectId, l.pid, l.jobId, l.convertedPid].forEach(function(x){ var p = I.byId[s(x)]; if (p && live(p) && C.indexOf(p) < 0) C.push(p); });
  });
  if (C.length) return { job: oldest(C), why: 'the estimate’s lead already has job ' + label(oldest(C)) };
  /* d) the same customer at the same street address, made in the last 60 days */
  var cids = []; [g.customerId].concat(ests.map(function(e){ return e.customerId || e.custId; })).forEach(function(x){ x = s(x); if (x && cids.indexOf(x) < 0) cids.push(x); });
  var addrs = []; [g.address].concat(ests.map(function(e){ return e.address; })).forEach(function(x){ x = normAddr(x); if (x && addrs.indexOf(x) < 0) addrs.push(x); });
  if (cids.length && addrs.length) {
    I.list.forEach(function(p){
      if (cids.indexOf(s(p.customerId || p.custId)) < 0 || addrs.indexOf(normAddr(p.address)) < 0) return;
      var c = created(p); if (now && c && now - c > 60 * DAY) return;
      if (!c && now) return;   /* no date: not "made in the last 60 days" */
      if (C.indexOf(p) < 0) C.push(p);
    });
    if (C.length) return { job: oldest(C), why: 'the same customer and address as job ' + label(oldest(C)) };
  }
  return null;
}
function label(p){ return s(p && (p.autoPO || p.po || p.jobNumber)) || s(p && p.name) || s(p && p.id); }

/* 2. the older live job a job shares an estimate with → that job or null */
function dupOf(p, I){
  if (!live(p)) return null;
  var C = [];
  estIdsOf(p).forEach(function(id){ arr(I.byEst[id]).forEach(function(q){ if (q !== p && s(q.id) !== s(p.id) && older(q, p) && C.indexOf(q) < 0) C.push(q); }); });
  return C.length ? oldest(C) : null;
}

/* 3. the schedule rows that may move a job to Active */
var PWORK_T = /^(work|work[ _-]?day|crew|sub|subcontractor|labor|install|installation)$/;
var AUTO_BY = /\bauto|automatic|robot|system|\bcrm\b/i;
function hasCrew(x){
  var c = x.crew;
  if ((typeof c === 'string' && s(c)) || (Array.isArray(c) && c.length) || (c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length)) return true;
  if (s(x.crewId) || s(x.crewName) || (Array.isArray(x.crewIds) && x.crewIds.length)) return true;
  return !!(s(x.vendor) || s(x.vendorId) || s(x.subId) || s(x.subName) || (typeof x.sub === 'string' && s(x.sub)));
}
function personWork(x){
  if (!x || typeof x !== 'object') return false;
  if (x._autoBookend || x._auto === true || x.auto === true || x.autoMade === true) return false;
  if (AUTO_BY.test(s(x.createdBy || x.by || x.addedBy))) return false;
  return hasCrew(x) || PWORK_T.test(low(x.type || x.kind || x.cat));
}
/* the work rows that count: all of them on a signed / approved job; only a person's crew / sub work days on an unsigned
   bidding / estimating job (never a "Start" / "Project Start" milestone or any row that only marks a planned start) */
function stageWork(work, signed, rank){
  work = arr(work);
  if (signed || rank >= 2) return work;
  return work.filter(personWork);
}

/* 4. won: a person's win, never an automatic stage move */
var WON_TO = /^(approved|won|active|contract|signed|awarded|in[ _-]?progress)/i;
function autoBy(by){ return AUTO_BY.test(s(by)) || /^(gate|hazgate|hazard)/i.test(s(by)); }
function personWon(p){
  if (!p) return false;
  var cs = p.contractSigned && typeof p.contractSigned === 'object' ? p.contractSigned : null;
  if (s(p.contractSignedAt) || s(p.wonAt) || (cs && s(cs.at)) || /^(signed|executed)$/i.test(s(p.contractStatus))) return true;
  var L = arr(p.statusLog), e = null;
  for (var i = L.length - 1; i >= 0; i--) if (WON_TO.test(s(L[i].to))) { e = L[i]; break; }
  if (!e) return true;   /* no automatic move logged: the status was set by a person (the status picker) */
  if (!autoBy(e.by)) return true;
  var fe = p._fe && p._fe.status;   /* a person who picked the status again after the automatic move */
  return !!(fe && low(fe.v) === low(p.status) && ts(fe.at) > ts(e.at) + 10000 && !autoBy(fe.by));
}
function wonWord(status){ return /^(won|contract|signed|awarded|approved)/i.test(s(status)) ? 'won' : 'is active'; }
function noSubNotice(p, trades){
  var t = (Array.isArray(trades) ? trades : []).map(s).filter(Boolean);
  var w = wonWord(p && p.status);
  return { title: s(p && p.name) + (w === 'won' ? ' won' : ' is active') + ' — no sub picked yet for: ' + t.join(', '),
    body: 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.' };
}

/* 5. the lead / customer of a job: named, or an exact name + address match — never a fallback pick */
var BIDT = /^(rfp|rfq|itb|ifb|bid|solicitation)\b|\b(rfp|rfq|itb|ifb)\s*#?\s*[a-z0-9-]*\d/i;
function nameOfLead(l){ return s(l && (l.client || l.name || l.company || l.contact)); }
function jobName(p){ return s(p && (p.name || p.client)); }
function leadTaken(l, p, projects){
  var n = norm(jobName(p));
  return arr(projects).some(function(q){ return live(q) && s(q.id) !== s(p.id) && (s(q.leadId) === s(l.id) || s(q.fromLeadId) === s(l.id)) && norm(jobName(q)) !== n; });
}
function pickLead(leads, projects, p, est){
  p = p || {}; est = est || null;
  var L = arr(leads).filter(function(l){ return !l.deleted && !l._deleted; });
  var by = {}; L.forEach(function(l){ if (s(l.id)) by[s(l.id)] = l; });
  if (s(p.leadId) && by[s(p.leadId)]) return by[s(p.leadId)];   /* already the job's */
  var cand = null;
  [est && est.leadId, est && est.rsLeadId].forEach(function(x){ if (!cand && s(x) && by[s(x)]) cand = by[s(x)]; });
  if (!cand) cand = L.filter(function(l){ return (s(l.pid) && s(l.pid) === s(p.id)) || (s(l.projectId) && s(l.projectId) === s(p.id)) || (est && s(l.estimateId) && s(l.estimateId) === s(est.id)); })[0] || null;
  if (!cand) {
    var nm = norm(s(p.client) || s(est && est.client)), a = normAddr(s(p.address) || s(est && est.address));
    if (nm && a) { var hits = L.filter(function(l){ return normAddr(l.address || l.jobAddress) === a && [l.client, l.name, l.company].some(function(v){ return norm(v) === nm; }); }); if (hits.length === 1) cand = hits[0]; }
  }
  if (cand && leadTaken(cand, p, projects)) return null;   /* never one lead on two different-named jobs */
  return cand;
}
function custName(c){ return s(c && (c.name || c.company)); }
function pickCustomer(custs, p, est, lead, leads){
  p = p || {}; var C = arr(custs), by = {}; C.forEach(function(c){ if (s(c.id)) by[s(c.id)] = c; });
  var lmap = {}; arr(leads).forEach(function(l){ if (s(l.id)) lmap[s(l.id)] = l; });
  if (s(p.customerId) && by[s(p.customerId)]) { var c0 = by[s(p.customerId)]; return custLooksWrong(p, c0, lmap) ? null : c0; }
  var named = [est && (est.customerId || est.custId), lead && (lead.customerId || lead.custId)].map(s).filter(function(x){ return x && by[x]; })[0];
  if (named) return custLooksWrong(p, by[named], lmap) ? null : by[named];
  var nm = norm(s(p.client) || s(est && est.client) || nameOfLead(lead)), a = normAddr(s(p.address) || s(est && est.address) || s(lead && lead.address));
  if (!nm || !a) return null;
  var hits = C.filter(function(c){ return (norm(c.name) === nm || norm(c.company) === nm) && normAddr(c.address) === a; });
  return hits.length === 1 && !custLooksWrong(p, hits[0], lmap) ? hits[0] : null;
}
/* the job's client / customer is a lead's / RFP's title, not the job's: → why, or '' */
function custLooksWrong(p, cust, leadsById){
  if (!p) return '';
  var cc = p.clientCheck && typeof p.clientCheck === 'object' ? p.clientCheck : null;
  if (cc && (cc.state === 'kept' || cc.state === 'done') && norm(cc.to != null ? cc.to : p.client) === norm(p.client)) return '';
  var jn = norm(p.name), cl = s(p.client);
  if (cl && BIDT.test(cl) && norm(cl) !== jn) return 'the client “' + cl + '” is a bid / RFP title, not this job';
  if (cust && low(cust.source) === 'job') {
    var lid = s(p.leadId || cust.leadId), cn = custName(cust);
    if (/^LEADIN-/.test(lid) && cn && norm(cn) !== jn) {
      var l = leadsById ? leadsById[lid] : null, lt = l ? norm(l.name || l.title) : '';
      if (BIDT.test(cn) || (lt && lt === norm(cn))) return 'the customer “' + cn + '” is a Lead Inbox bid title, not this job';
    }
  }
  return '';
}

var API = { s: s, norm: norm, normAddr: normAddr, live: live, created: created, estIdsOf: estIdsOf, index: index, existingJob: existingJob, dupOf: dupOf, label: label,
  personWork: personWork, stageWork: stageWork, personWon: personWon, wonWord: wonWord, noSubNotice: noSubNotice,
  pickLead: pickLead, pickCustomer: pickCustomer, custLooksWrong: custLooksWrong, V: 1 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcDupFixCore = API;
})(this);
