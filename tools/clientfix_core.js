/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   clientfix_core.js (patch CLIENTFIX) — pure rules: whose name may be a job's client. No DOM, no storage, no clock.
   Owner 12/9 (a job made from an estimate showed another job's name as its Client): "the client shouldn't be that — how did it get it?".
   The cause: an estimate that still carried another job's client (and that job's GC contact phone / e-mail) became a Pipeline job
   (ESTPIPE took the estimate's client field as is); the new-job automation (AUT1) copied the estimate's phone / e-mail onto the job; the
   customer rule (CUSTALL) then made a new customer from that name + e-mail.
   THE RULE — a client name is "foreign" to a job when it is NOT in the job's own words (its name, its estimates' names, its lead's
   name / company / GC / owner) AND it is another job's own name, or another job's client reached through the same phone / e-mail, or a
   customer found only through that phone / e-mail. A foreign name is never used, copied or made into a customer: the client stays
   blank with "Pick client ▾" for the office (clientCheck: { state: 'open' }), until a person picks one (state 'done') or keeps it ('kept').
   Commercial jobs: the client is the company we contract with — the GC from the bid (the linked lead's due-to company / GC), or the
   estimate's client name when it was typed for this estimate. Nothing is guessed.
   API (window._gcClientFixCore / module.exports): index, foreign, forGroup, carry, custSkip, contactMatchOk, rows, suggest, estFill, ownOf
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[’'`.,]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function title(v){ return norm(s(v).replace(/\(untitled draft\)/ig, '').replace(/\s+[—–-]\s+(draft estimate|estimate|final quote|quote|bid|proposal)$/i, '')); }
var STOP = { the: 1, and: 1, of: 1, for: 1, llc: 1, inc: 1, co: 1, corp: 1, company: 1, tn: 1, ms: 1, ar: 1, estimate: 1, bid: 1, job: 1, project: 1, new: 1, at: 1 };
function toks(v){ return norm(v).split(' ').filter(function(t){ return t.length >= 3 && !STOP[t]; }); }
function email(v){ var e = low(v); return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e) ? e : ''; }
function ph10(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? d : ''; }
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function dead(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true; }
function contactOf(r){ r = r || {}; return { e: email(r.clientEmail || r.customerEmail || r.email), p: ph10(r.clientPhone || r.customerPhone || r.phone) }; }
function sameContact(a, b){ return !!((a.e && a.e === b.e) || (a.p && a.p === b.p)); }
function estClientOf(e){ e = e || {}; var f = e.fields && typeof e.fields === 'object' ? e.fields : {}; return s(e.client || e.customer || e.clientName || f.client); }
function estName(e){ e = e || {}; return s(e.name || e.title || e.projName || e.projectName); }
function isCommercial(r){ r = r || {}; return /commercial|industrial|government|church|school/i.test(s(r.type) + ' ' + s(r.jobType) + ' ' + s(r.leadKind) + ' ' + s(r.projectType)) || r.isCommercial === true || !!s(r.gc) || /buildingconnected|planhub|planroom|bid ?hub|bid portal/i.test(s(r.source)); }
function fromEstimate(p){ p = p || {}; return !!((p.estPipe && p.estPipe.made) || /^estimate/i.test(s(p.createdVia)) || low(p.createdFrom) === 'estimate' || (p.estimateFrom && p.estimateFrom.via === 'estpipe')); }
function leadGC(l){ l = l || {}; return s(l.dueToCompany || l.gc || l.generalContractor || l.gcName); }

/* ── one index per data set ── */
function index(data){
  data = data || {};
  var I = { jobs: arr(data.projects), leads: {}, leadList: arr(data.leads), custs: {}, custList: arr(data.customers), ests: arr(data.estimates), byTitle: {}, byClient: {}, estByJob: {}, estById: {} };
  I.leadList.forEach(function(l){ if (s(l.id)) I.leads[s(l.id)] = l; });
  I.custList.forEach(function(c){ if (s(c.id)) I.custs[s(c.id)] = c; });
  I.jobs.forEach(function(p){
    if (dead(p)) return;
    var t = title(p.name); if (t) (I.byTitle[t] = I.byTitle[t] || []).push(p);
    var c = norm(p.client); if (c) (I.byClient[c] = I.byClient[c] || []).push(p);
  });
  I.ests.forEach(function(e){ if (s(e.id)) I.estById[s(e.id)] = e; var pid = s(e.pid || e.jobId || e.projectId); if (pid) (I.estByJob[pid] = I.estByJob[pid] || []).push(e); });
  return I;
}
function leadOf(I, id){ return id ? I.leads[s(id)] || null : null; }
function leadWords(l){ if (!l) return []; var c = l.contact && typeof l.contact === 'object' ? l.contact : {}; return [l.name, l.title, l.projectName, l.company, l.client, l.owner, l.dueToCompany, l.gc, l.generalContractor, l.contactName, c.name]; }
/* the job's own words: its name, its estimates' NAMES (never their client field: that is what is checked), its lead */
function estsOf(I, p){
  var out = [], seen = {};
  var add = function(e){ if (e && !seen[s(e.id)]) { seen[s(e.id)] = 1; out.push(e); } };
  (I.estByJob[s(p.id)] || []).forEach(add);
  [p.estimateId, p._lastEstId, p.estId].concat(Array.isArray(p.estimateIds) ? p.estimateIds : [], p.estPipe && Array.isArray(p.estPipe.ids) ? p.estPipe.ids : []).forEach(function(x){ add(I.estById[s(x)]); });
  return out;
}
/* a lead is this job's when an estimate of the job names it, it points at the job, or (a job not made from an estimate) the job names it.
   A lead a robot attached by a town-only address match (the 12/9 case) is not the job's own: its words prove nothing. */
function leadTied(I, p, l, ests){
  if (!l) return false;
  var pid = s(p.id);
  if ([l.pid, l.projectId, l.jobId, l.convertedTo].map(s).indexOf(pid) >= 0) return true;
  if (ests.some(function(e){ return s(e.leadId) === s(l.id) || s(l.estimateId) === s(e.id); })) return true;
  return !fromEstimate(p) && (s(p.leadId) === s(l.id) || s(p.fromLeadId) === s(l.id));
}
function ownOf(I, p){
  var ests = estsOf(I, p), l = null;
  ests.some(function(e){ l = leadOf(I, e.leadId); return !!l; });
  if (!l) { var pl = leadOf(I, p.leadId || p.fromLeadId); if (leadTied(I, p, pl, ests)) l = pl; }
  return { ids: idsOf([p.id]), own: [p.name, p.title, p.rfpTitle, p.projectName].concat(ests.map(estName), leadWords(l)), contact: contactOf(p), lead: l, ests: ests };
}
/* AUT1's last resort, "a lead at the same address": only a real street address (a house number), a lead not tied to another job,
   and a lead whose name is in the job's own words — else no lead (nothing is copied from it) */
function leadByAddrOk(I, p, l){
  if (!l || !/^\s*\d+\s+\S/.test(s(p.address))) return false;
  var other = [l.pid, l.projectId, l.jobId].map(s).filter(Boolean);
  if (other.length && other.indexOf(s(p.id)) < 0) return false;
  var o = ownOf(I, p), nm = s(l.client || l.contactName || l.name || l.company);
  return !nm || appears(nm, o.own) || appears(s(l.name), o.own);
}
function idsOf(L){ var m = {}; L.forEach(function(x){ if (s(x)) m[s(x)] = 1; }); return m; }

/* is the name in the job's own words? (the whole name, or most of its words) */
function appears(name, own){
  var n = norm(name); if (!n) return true;
  var list = (own || []).map(norm).filter(Boolean);
  if (list.some(function(t){ return t.indexOf(n) >= 0 || (t.length >= 5 && n.indexOf(t) >= 0); })) return true;
  var k = toks(name); if (!k.length) return false;
  var all = ' ' + list.join(' ') + ' ', hit = k.filter(function(t){ return all.indexOf(' ' + t + ' ') >= 0; }).length;
  return hit > 0 && hit * 2 >= k.length;
}
/* '' when the name may be this job's client; else why it is foreign. opt.gc: the name is a GC (a GC is the client of many jobs) */
function foreign(I, name, o, opt){
  opt = opt || {};
  var n = norm(name); if (!n) return '';
  if (appears(name, o.own)) return '';
  var t = (I.byTitle[title(name)] || []).filter(function(p){ return !o.ids[s(p.id)]; });
  if (t.length) return 'it is the name of another job';
  if (opt.gc) return '';
  if (o.contact && (o.contact.e || o.contact.p)) {
    var c = (I.byClient[n] || []).filter(function(p){ return !o.ids[s(p.id)] && sameContact(contactOf(p), o.contact); });
    if (c.length) return 'it is another job’s client, found through the same phone / e-mail';
    var cu = I.custList.filter(function(x){ return x && !x.deleted && norm(x.name) === n && sameContact(contactOf(x), o.contact); })[0];
    if (cu && !(I.jobs.some(function(p){ return o.ids[s(p.id)] && s(p.customerId) === s(cu.id); }))) {
      var used = I.jobs.filter(function(p){ return !dead(p) && !o.ids[s(p.id)] && s(p.customerId) === s(cu.id); });
      if (used.length) return 'it is a customer of another job, found only through the same phone / e-mail';
    }
  }
  return '';
}

/* ESTPIPE: the client of a new job made from an estimate group g { name, ests, leadId, pids, commercial } */
function forGroup(I, g){
  var ests = arr(g.ests), l = leadOf(I, g.leadId);
  var o = { ids: idsOf(arr([]).concat(g.pids || [])), own: [g.name].concat(ests.map(estName), leadWords(l)), contact: { e: '', p: '' } };
  ests.some(function(e){ var c = contactOf({ clientEmail: e.clientEmail || e.email, clientPhone: e.clientPhone || e.phone }); if (c.e || c.p) { o.contact = c; return true; } return false; });
  var typed = ''; ests.some(function(e){ typed = estClientOf(e); return !!typed; });
  var lgc = leadGC(l), egc = ''; ests.some(function(e){ egc = s(e.gc || e.subToCompany); return !!egc; });
  var commercial = !!g.commercial || isCommercial(l);
  if (typed) {
    var why = foreign(I, typed, o);
    if (!why) return { client: typed };
    if (lgc && !foreign(I, lgc, o, { gc: true })) return { client: lgc, dropContact: true, was: typed, why: why };
    return { client: '', dropContact: true, check: { state: 'open', why: '“' + typed + '” on the estimate: ' + why, was: typed } };
  }
  var gc = lgc || egc;
  if (gc && !foreign(I, gc, o, { gc: true })) return { client: gc };
  if (gc) return { client: '', check: { state: 'open', why: '“' + gc + '” on the estimate: ' + foreign(I, gc, o, { gc: true }), was: gc } };
  return { client: '', check: { state: 'open', why: 'no client on the estimate' + (commercial ? ' (commercial: the company we contract with)' : '') } };
}

/* AUT1 (estimate → job carries the customer): drop what would copy a foreign name or its phone / e-mail. add: the fields to fill */
function carry(I, p, add, src){
  src = src || {}; add = add || {};
  var o = ownOf(I, p), est = src.est || null, c = src.c || null, dropped = [];
  var estC = est ? contactOf({ clientEmail: est.clientEmail || est.email, clientPhone: est.clientPhone || est.phone }) : { e: '', p: '' };
  var custC = c ? contactOf(c) : { e: '', p: '' };
  var estBad = !!(est && estClientOf(est) && foreign(I, estClientOf(est), o));
  var cc = p.clientCheck && typeof p.clientCheck === 'object' ? p.clientCheck : null;
  var drop = function(k){ if (k in add) { delete add[k]; dropped.push(k); } };
  if (s(add.client) && foreign(I, add.client, o)) { drop('client'); drop('customerId'); if (c && norm(c.name) === norm(p.client || '')) { drop('clientEmail'); drop('clientPhone'); } }
  if (c && s(c.name) && foreign(I, c.name, o)) { if (email(add.clientEmail) && email(add.clientEmail) === custC.e) drop('clientEmail'); if (ph10(add.clientPhone) && ph10(add.clientPhone) === custC.p) drop('clientPhone'); drop('customerId'); }
  if (estBad || (cc && cc.state === 'open') || (p.estPipe && p.estPipe.dropContact)) {
    if (email(add.clientEmail) && email(add.clientEmail) === estC.e) drop('clientEmail');
    if (ph10(add.clientPhone) && ph10(add.clientPhone) === estC.p) drop('clientPhone');
    if (est && s(add.client) && norm(add.client) === norm(estClientOf(est))) drop('client');
  }
  return dropped;
}

/* CUSTALL: a job / estimate whose customer must not be made or linked (→ the reason) */
function custSkip(I, kind, rec, list, CA){
  if (!rec) return '';
  if (kind === 'job') {
    var cc = rec.clientCheck && typeof rec.clientCheck === 'object' ? rec.clientCheck : null;
    if (cc && cc.state === 'open') return 'the client is to be picked (🔎 Client check)';
    var careful = fromEstimate(rec) || isCommercial(rec);
    if (!careful) return '';
    var o = ownOf(I, rec), name = s(rec.client);
    if (name && foreign(I, name, o)) return 'the client name is another job’s (🔎 Client check)';
    if (CA && !s(rec.customerId)) {
      var r = CA.from.job(rec, CA.ctxOf({})); if (r.skip || !r.cand) return '';
      var m = CA.match(list, r.cand);
      if (m && (m.by === 'email' || m.by === 'phone')) {
        if (!name) return 'found only through a phone / e-mail and the job has no client';
        if (CA.keysOf(m.c).names.indexOf(CA.norm(name)) < 0) return 'the phone / e-mail belongs to “' + s(m.c.name) + '”, not “' + name + '”';
      }
    }
    return '';
  }
  if (kind === 'estimate') {
    var pj = I.jobs.filter(function(p){ return s(p.id) === s(rec.pid); })[0];
    var own = pj ? ownOf(I, pj) : { ids: {}, own: [estName(rec)], contact: contactOf({ clientEmail: rec.clientEmail || rec.email, clientPhone: rec.clientPhone }) };
    if (!pj) own.ids = {};
    var nm = estClientOf(rec);
    if (nm && foreign(I, nm, own)) return 'the estimate’s client is another job’s (🔎 Client check)';
  }
  return '';
}

/* ESTPDF (the customer profile before a send): a customer found by phone / e-mail only is this record's only when the names agree */
function contactMatchOk(m, cand, p, e, CA){
  if (!m || (m.by !== 'email' && m.by !== 'phone')) return true;
  var known = s(cand && cand.name);
  if (!known) return !((p && (isCommercial(p) || fromEstimate(p))) || (e && s(e.gc)));
  var names = CA && CA.keysOf ? CA.keysOf(m.c).names : [norm(m.c && m.c.name)];
  return names.indexOf(CA && CA.norm ? CA.norm(known) : norm(known)) >= 0;
}

/* 🔎 Client check: the jobs to look at */
function sameMoment(c, p){
  if (!c || !p) return false;
  if (s(c.autoFrom) === 'job:' + s(p.id)) return true;
  var jt = ts(p.createdAt), ct = ts(c.savedAt || c.updatedAt || c.createdAt);
  return !!jt && !!ct && Math.abs(ct - jt) <= 15 * 60000 && s(c.created || c.addedDate).slice(0, 10) === s(p.createdAt).slice(0, 10);
}
function rows(I){
  var out = [];
  I.jobs.forEach(function(p){
    if (dead(p) || /^(lost|dead|cancell?ed|declined|void)$/i.test(s(p.status))) return;
    var cc = p.clientCheck && typeof p.clientCheck === 'object' ? p.clientCheck : null;
    if (cc && (cc.state === 'kept' || cc.state === 'done') && norm(cc.to != null ? cc.to : p.client) === norm(p.client)) return;
    var why = '';
    if (cc && cc.state === 'open' && !(s(p.client) && appears(p.client, ownOf(I, p).own))) why = s(cc.why) || 'pick the client';
    var o = null;
    if (!why && s(p.client) && fromEstimate(p)) { o = ownOf(I, p); var f = foreign(I, p.client, o); if (f) why = 'set from an estimate: ' + f; }
    if (!why && s(p.client) && fromEstimate(p)) {
      var pl = I.leads[s(p.leadId)]; o = o || ownOf(I, p);
      if (pl && o.lead !== pl && [pl.name, pl.client, pl.company, pl.contactName].some(function(v){ return norm(v) && norm(v) === norm(p.client); }) && !appears(p.client, o.own)) why = 'the client came from a lead that is not this job’s (matched only by the town / address)';
    }
    if (!why && s(p.client) && (fromEstimate(p) || isCommercial(p))) {
      var cu = I.custs[s(p.customerId)];
      o = o || ownOf(I, p);
      if (cu && sameMoment(cu, p) && !appears(p.client, o.own)) why = 'its customer record was made at the same moment, and the name is not in the job, its estimate or its lead';
    }
    if (!why) return;
    o = o || ownOf(I, p);
    out.push({ pid: s(p.id), name: s(p.name), client: s(p.client), po: s(p.autoPO || p.po), status: s(p.status), why: why, open: !!(cc && cc.state === 'open'), suggest: suggest(I, p, o), clearContact: contactFromOther(I, p, o) });
  });
  return out;
}
/* the job's phone / e-mail came with the foreign name (another job with that name has the same phone / e-mail) */
function contactFromOther(I, p, o){
  var n = norm(p.client || (p.clientCheck && p.clientCheck.was)); if (!n) return false;
  var ct = o.contact; if (!(ct.e || ct.p)) return false;
  return (I.byClient[n] || []).concat(I.byTitle[title(n)] || []).some(function(x){ return !o.ids[s(x.id)] && sameContact(contactOf(x), ct); });
}
/* who it could be: the lead's GC / due-to company / owner, the estimate's GC, a bid lead with the job's name */
function suggest(I, p, o){
  o = o || ownOf(I, p);
  var L = [], add = function(v, from){ v = s(v); if (!v || norm(v) === norm(p.client) || L.some(function(x){ return norm(x.name) === norm(v); })) return; if (foreign(I, v, o, { gc: true }) && from !== 'lead') return; L.push({ name: v, from: from }); };
  var l = o.lead;
  if (l) { add(l.dueToCompany, 'the bid (due to)'); add(l.gc || l.generalContractor, 'the bid’s GC'); add(l.owner && !/^gray\s*co\b/i.test(s(l.owner)) ? l.owner : '', 'the project owner'); }
  o.ests.forEach(function(e){ add(e.gc, 'the estimate’s GC'); });
  var t = title(p.name);
  if (t.length >= 4) I.leadList.forEach(function(x){ if (x === l || x.deleted || x.mergedInto) return; var ln = title(x.name || x.title); if (ln && (ln.indexOf(t) === 0)) { add(x.dueToCompany || x.gc, 'the bid “' + s(x.name || x.title) + '”'); } });
  return L.slice(0, 6);
}

/* the estimate takes its customer from its job (the PO is the source of truth): empty fields filled, a foreign client replaced;
   what the job does not have stays blank and is flagged (never borrowed from another record) */
var FILL = [['client', 'client'], ['clientEmail', 'clientEmail'], ['clientPhone', 'clientPhone'], ['address', 'address'], ['jobType', 'type'], ['claimNumber', 'claimNumber'],
  ['carrier', 'carrier'], ['bidDue', 'bidDue'], ['gc', 'gc'], ['po', 'autoPO']];
function estFill(I, e, job, at){
  if (!e || !job) return null;
  var patch = {}, filled = [], missing = [], o = ownOf(I, job);
  var ec = estClientOf(e);
  var bad = ec && norm(ec) !== norm(job.client) && !!foreign(I, ec, o);
  FILL.forEach(function(f){
    var ek = f[0], v = s(job[f[1]] || (f[1] === 'autoPO' ? job.po : ''));
    if (ek === 'gc' && !isCommercial(job)) return;
    if (ek === 'client' && bad) { patch.client = v; patch._clientWas = ec; filled.push('client'); if (s(e.clientEmail) && contactFromOther(I, Object.assign({}, job, { client: ec, clientEmail: e.clientEmail, clientPhone: e.clientPhone }), Object.assign({}, o, { contact: contactOf({ clientEmail: e.clientEmail, clientPhone: e.clientPhone }) }))) { patch.clientEmail = s(job.clientEmail); patch.clientPhone = s(job.clientPhone); filled.push('clientEmail', 'clientPhone'); } return; }
    if (ek in patch) return;
    var cur = ek === 'jobType' ? s(e.jobType || e.type) : s(e[ek]);
    if (!cur && v) { patch[ek] = v; filled.push(ek); }
  });
  if (!s(job.client)) missing.push('client');
  if (!s(job.clientEmail) && !s(job.clientPhone)) missing.push('phone / e-mail');
  if (!s(job.address)) missing.push('address');
  var prev = e.jobFill && typeof e.jobFill === 'object' ? e.jobFill : {};
  if (!filled.length && s(prev.pid) === s(job.id) && JSON.stringify(prev.missing || []) === JSON.stringify(missing)) return null;
  patch.jobFill = { pid: s(job.id), po: s(job.autoPO || job.po), at: at || '', fields: filled, missing: missing };
  return patch;
}

var API = { index: index, foreign: foreign, forGroup: forGroup, carry: carry, custSkip: custSkip, contactMatchOk: contactMatchOk, rows: rows, suggest: suggest,
  estFill: estFill, ownOf: ownOf, leadByAddrOk: leadByAddrOk, leadTied: leadTied, appears: appears, isCommercial: isCommercial, fromEstimate: fromEstimate, contactFromOther: contactFromOther, norm: norm, V: 1 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcClientFixCore = API;
})(this);
