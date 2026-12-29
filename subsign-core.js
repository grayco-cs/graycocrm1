/* subsign-core.js — patch SUBSIGN (owner 12/16: "documents for approval for sub to sign have to go in their portal too, that's like
   davis bacon papers scopes etc."). ONE file for the CRM page (index.html loads /subsign-core.js → window.GCSubSign) and the portal
   server (netlify/functions/portal.js requires it). Pure: no network, no storage, no clock.

   A paper is a SUB paper when
     · it names or targets a sub: "FOR <name> TO SIGN" where <name> is a sub (company, contact, or a vendor contact) on the job,
       or a sub is attached to it (subId / vendorId / subOnly / sub on the record), or
     · it is a sub kind of paper: Davis-Bacon, certified payroll, WH-347, prevailing wage, sub scope, subcontract / sub agreement,
       W-9, COI / certificate of insurance; a lien waiver only when it says "sub" or names / targets a sub (GrayCo's own lien
       waiver to the customer stays a customer paper, exactly as before).
   classify(rec, job, data) → { sub, why: 'attached' | 'named' | 'kind' | '', kind, named, match, cands, ambiguous }
     match: the one sub on the job it is for ({ id, name, contact }) or null → the CRM shows a picker of cands (the job's subs).
   patch PAYROLLWALL (owner 12/28: "dont make them have todos for stuff we dont hav to do"): payroll(rec, job, data) reads a
     Davis-Bacon / certified payroll / WH-347 paper: own = GrayCo's own (GrayCo is on it, or it is a payroll that names no sub) → never in any sub's portal;
     signed = signed already → nobody has to sign it. Either way classify() gives keep: true: it stays on the job, no card. A blank sheet
     that names one sub is still that sub's paper to sign. subWall(rec, sub, data) = why a paper may not go to that sub ('' = it may).
   strong(rec) (no job data needed): a sub kind / a sub marker — the portal server never lets such a paper skip the approval card
   (so ✅ Approvals routes it to the sub's portal, never the customer's).
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCSubSign = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var KINDS = [
  ['davis_bacon', /davis[\s_.-]*bacon/i, 'Davis-Bacon'],
  ['certified_payroll', /certified[\s_.-]*payroll/i, 'Certified payroll'],
  ['wh347', /\bwh[\s_.-]*347\b/i, 'WH-347'],
  ['prevailing_wage', /prevailing[\s_.-]*wages?/i, 'Prevailing wage'],
  ['sub_scope', /\bsub(?:contractor)?[\s_.-]*scopes?\b|\bscope[\s_.-]*(?:of[\s_.-]*work[\s_.-]*)?for[\s_.-]*(?:the[\s_.-]*)?sub/i, 'Sub scope'],
  ['subcontract', /\bsubcontract(?!or)|\bsub[\s_.-]*(?:contract|agreement)s?\b/i, 'Subcontract'],
  ['w9', /\bw[\s_.-]*9\b/i, 'W-9'],
  ['coi', /\bcoi\b|certificate[\s_.-]*of[\s_.-]*insurance/i, 'COI']
];
var LIEN = /\blien[\s_.-]*waivers?\b/i, SUBWORD = /\bsub(?:contractor)?s?\b/i;
var FOR_RE = /\bfor[\s_]+([A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’.\- ]{0,40}?)[\s_]+to[\s_]+sign\b/i;
function textOf(rec){ rec = rec || {}; return [rec.name, rec.title, rec.docName, rec.cat, rec.kind, rec.docType].map(s).filter(Boolean).join(' | '); }
function kindOf(t){ t = s(t); for (var i = 0; i < KINDS.length; i++) if (KINDS[i][1].test(t)) return { k: KINDS[i][0], label: KINDS[i][2] }; return null; }
function forName(t){ var m = FOR_RE.exec(s(t)); return m ? s(m[1]).replace(/\s+/g, ' ') : ''; }
function words(v){ return low(v).replace(/[^a-z0-9À-ɏ]+/g, ' ').trim().split(' ').filter(Boolean); }
var CO_END = { llc: 1, inc: 1, co: 1, corp: 1, company: 1, ltd: 1, the: 1, and: 1, of: 1, services: 1, service: 1, construction: 1, contracting: 1 };
/* does the typed name ("JOSE", "Jose Example", "Example Concrete") name this person / company? */
function nameHits(named, cand){
  var n = words(named).filter(function(w){ return !CO_END[w]; }); if (!n.length) return false;
  var c = words(cand); if (!c.length) return false;
  return n.every(function(w){ return c.indexOf(w) > -1; });
}
function liveRow(r){ return !!r && r.deleted !== true && !s(r.removedAt) && !/reject|declin|^removed/i.test(s(r.status)); }
/* the job's subs (the picker's list): each job sub row, resolved to the CRM sub / vendor record when one matches */
function jobSubs(job, data){
  var all = arr(data && data.subs).concat(arr(data && data.vendors)), out = [], seen = {};
  arr(job && job.subs).filter(liveRow).forEach(function(r){
    var rid = s(r.subId || r.vendorId), nm = low(r.name || r.sub || r.vendor || r.company);
    var rec = all.filter(function(x){ return x && x.deleted !== true && ((rid && s(x.id) === rid) || (!rid && nm && (low(x.name) === nm || low(x.company) === nm))); })[0] || null;
    var id = rec ? s(rec.id) : rid; if (!id && !nm) return;
    var key = id || nm; if (seen[key]) return; seen[key] = 1;
    var contacts = [];
    if (rec) { [rec.contact, rec.contactName, rec.owner, rec.firstName && (s(rec.firstName) + ' ' + s(rec.lastName))].forEach(function(v){ if (s(v)) contacts.push(s(v)); });
      arr(rec.contacts).forEach(function(c){ if (c && s(c.name || c.fullName)) contacts.push(s(c.name || c.fullName)); }); }
    [r.contact, r.contactName].forEach(function(v){ if (s(v)) contacts.push(s(v)); });
    out.push({ id: id, name: s(rec ? (rec.company || rec.name) : (r.name || r.sub || r.vendor || r.company)), contact: contacts[0] || '', contacts: contacts, trade: s(r.trade || (rec && rec.trade)) });
  });
  return out;
}
function attachedId(rec){ rec = rec || {}; return s(rec.subOnly || rec.subId || rec.vendorId); }
/* patch PAYROLLWALL */
var PAYR = /certified[\s.-]*payroll|\bwh[\s.-]*347\b/i, CERT = /davis[\s.-]*bacon|certified[\s.-]*payroll|\bwh[\s.-]*347\b/i, SELF = /\bgray\s?co\b/i;
function plainOf(rec){ rec = rec || {}; var r = rec.docRead || {}; return [rec.name, rec.title, rec.docName, rec.cat, rec.kind, rec.docType, rec.company, rec.vendor, r.company, r.vendor].map(s).filter(Boolean).join(' | ').replace(/_/g, ' '); }
function isPayroll(rec){ return CERT.test(plainOf(rec)) || !!(rec && rec.certPayroll === true); }
function selfPaper(rec){ return SELF.test(plainOf(rec)); }
function signedPaper(rec){
  rec = rec || {};
  if (rec.signedCopy === true || rec.customerSigned === true || s(rec.signedAt) || s(rec.signedBy) || s(rec.bsSigned) === 'signed') return true;
  var t = [rec.name, rec.title, rec.docName].map(s).join(' | ').replace(/_/g, ' ');
  return /\b(signed|executed)\b/i.test(t.replace(/\b(not|un|to be|needs? to be|must be|waiting to be|for)[ -]?(yet )?(signed|executed)\b/ig, ' '));
}
/* the sub whose company name is written on the paper (whole words, in order); two different ones = nobody */
function coOn(t, list){
  var x = ' ' + words(t).join(' ') + ' ', hit = [];
  arr(list).forEach(function(c){
    var n = words(c && c.name); while (n.length > 1 && CO_END[n[n.length - 1]]) n.pop();
    var k = n.join(' '); if (k.length < 4 || n.every(function(w){ return CO_END[w]; }) || SELF.test(k)) return;
    if (x.indexOf(' ' + k + ' ') > -1 && !hit.some(function(h){ return h.c.id === c.id; })) hit.push({ c: c, k: k });
  });
  if (hit.length > 1) hit = hit.filter(function(h){ return !hit.some(function(o){ return o !== h && (' ' + o.k + ' ').indexOf(' ' + h.k + ' ') > -1 && o.k !== h.k; }); });
  return hit.length === 1 ? hit[0].c : null;
}
function allSubs(data){ return arr(data && data.subs).concat(arr(data && data.vendors)).filter(function(x){ return x && x.deleted !== true && s(x.id) && s(x.company || x.name); }).map(function(x){ return { id: s(x.id), name: s(x.company || x.name), contact: s(x.contact || x.contactName), contacts: [s(x.contact || x.contactName)].filter(Boolean) }; }); }
function payroll(rec, job, data){
  if (!isPayroll(rec)) return null;
  var t = plainOf(rec), c = jobSubs(job, data), all = allSubs(data), aid = attachedId(rec), nm = low((rec || {}).sub || (rec || {}).subName), fn = forName(t), sub = null;
  if (aid || nm) sub = c.concat(all).filter(function(x){ return (aid && x.id === aid) || (nm && low(x.name) === nm); })[0] || (aid ? { id: aid, name: s((rec || {}).sub), contacts: [] } : null);
  if (!sub && fn) { var h = c.filter(function(x){ return nameHits(fn, x.name) || arr(x.contacts).some(function(n){ return nameHits(fn, n); }); }); if (h.length === 1) sub = h[0]; }
  if (!sub) sub = coOn(t, c) || coOn(t, all);
  return { own: selfPaper(rec) || (!sub && (PAYR.test(t) || rec.certPayroll === true)), signed: signedPaper(rec), sub: sub };
}
/* why this paper may not go to that sub ('' = it may): the server's last look before anything is put in a sub's portal */
function subWall(rec, sub, data){
  if (!isPayroll(rec)) return '';
  if (selfPaper(rec)) return 'This is GrayCo’s own certified payroll. It never goes in a sub’s portal.';
  var on = coOn(plainOf(rec), allSubs(data).concat(sub && sub.id ? [{ id: s(sub.id), name: s(sub.name) }] : []));
  if (on && sub && on.id !== s(sub.id) && low(on.name) !== low(sub.name)) return 'This certified payroll names ' + on.name + '. It never goes in another sub’s portal.';
  if (signedPaper(rec) && !on) return 'This certified payroll is signed and names no sub. It stays on the job in the CRM.';
  return '';
}
function custNames(job){ job = job || {}; return [job.client, job.customer, job.clientName, job.contactName, job.clientFirst].map(s).filter(Boolean); }
function classify(rec, job, data){
  rec = rec || {};
  var t = textOf(rec), kind = kindOf(t), named = forName(t), cands = jobSubs(job, data), out = { sub: false, why: '', kind: kind ? kind.k : '', kindLabel: kind ? kind.label : '', named: named, match: null, cands: cands, ambiguous: false };
  var pay = payroll(rec, job, data);   /* patch PAYROLLWALL */
  if (pay) {
    out.payroll = true;
    if (pay.own || pay.signed) { out.keep = true; out.why = pay.own ? 'own' : 'signed'; out.match = pay.own ? null : pay.sub; return out; }
    if (pay.sub) { out.sub = true; out.why = attachedId(rec) || s(rec.sub || rec.subName) ? 'attached' : 'named'; out.match = pay.sub; return out; }   /* else: a blank Davis-Bacon form, a person picks the sub as before */
  }
  /* attached */
  var aid = attachedId(rec), anm = low(rec.sub || rec.subName);
  if (aid || anm) {
    var a = cands.filter(function(c){ return (aid && c.id === aid) || (anm && low(c.name) === anm); })[0] || null;
    if (!a && aid) { var all = arr(data && data.subs).concat(arr(data && data.vendors)), x = all.filter(function(y){ return y && s(y.id) === aid; })[0]; if (x) a = { id: s(x.id), name: s(x.company || x.name), contact: s(x.contact || x.contactName) }; }
    if (a || aid) { out.sub = true; out.why = 'attached'; out.match = a; return out; }
  }
  /* named: "FOR <name> TO SIGN" */
  if (named) {
    var hits = cands.filter(function(c){ return nameHits(named, c.name) || c.contacts.some(function(n){ return nameHits(named, n); }); });
    if (hits.length === 1) { out.sub = true; out.why = 'named'; out.match = hits[0]; return out; }
    if (hits.length > 1) { out.sub = true; out.why = 'named'; out.ambiguous = true; return out; }
    if (custNames(job).some(function(n){ return nameHits(named, n); })) return out;   /* "FOR <the customer> TO SIGN" — the customer's paper */
  }
  if (kind) { out.sub = true; out.why = 'kind'; return out; }
  if (LIEN.test(t) && SUBWORD.test(t.replace(LIEN, ' '))) { out.sub = true; out.why = 'kind'; out.kind = 'lien'; out.kindLabel = 'Sub lien waiver'; return out; }
  return out;
}
/* without the job: a sub kind or a sub marker (portal.js — such a paper never skips the approval card) */
function strong(rec){
  rec = rec || {};
  if (s(rec.subOnly) || s(rec.subSignId) || rec.subPaper === true) return true;
  var t = textOf(rec);
  return !!kindOf(t);
}
/* the paper was routed to a sub's portal (never the customer's) */
function routed(rec){ rec = rec || {}; return !!(s(rec.subOnly) || s(rec.subSignId) || rec.subPaper === true); }
/* the sub-sign kind (_lib/subsign.js kindOf words) for a paper */
function signKind(rec){
  var t = textOf(rec);
  if (LIEN.test(t)) return 'lien';
  var k = kindOf(t); if (k && k.k === 'sub_scope') return 'scope'; if (k && k.k === 'subcontract') return 'sub_agreement';
  return 'doc';
}
/* the card's words: "Put in Jose Example Concrete’s portal" */
function portalLabel(c){ return c && c.match ? 'Put in ' + c.match.name + '’s portal' : 'Put in a sub’s portal'; }
return { V: 1, classify: classify, strong: strong, routed: routed, jobSubs: jobSubs, forName: forName, kindOf: kindOf, signKind: signKind, isPayroll: isPayroll, payroll: payroll, signedPaper: signedPaper, subWall: subWall, coOn: coOn, allSubs: allSubs, portalLabel: portalLabel, nameHits: nameHits };
});
