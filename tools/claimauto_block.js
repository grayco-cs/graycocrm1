/* patch CLAIMAUTO (owner 12/23): every insurance lead / job is in the 🛡 Insurance tab as a lead AND a claim. (tools/claimauto_block.js, word for word)
   The claim of a lead or job that has none yet is made HERE, at read time, from the record itself (auto: 'lead' | 'job'): nothing is written on
   load. The first thing a person changes on it (stage, note, upload, PM …) saves it as a real claim under a fixed id (CLM-J-<job> / CLM-L-<lead>),
   so two devices can never make two. Matching: the job / lead id, the claim number, the address.
   window._gcInsRule = the one rule (netlify/functions/_lib/insrule.js) · window._gcInsAuto = { list, byId, real, isLead, isJob, jobOfLead, leadOf, passLead, coveredJob, tpa } */
(function(){
'use strict';
var W = window, R = GC_INSRULE; W._gcInsRule = R;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function leads(){
  var l = []; try { if (typeof W._gcLaLeads === 'function') l = arr(W._gcLaLeads()); } catch (e) {}
  if (!l.length) l = arr(crm().leads);
  if (!l.length) { try { if (typeof W._gcIns4bPeek === 'function') l = arr(W._gcIns4bPeek()); } catch (e) {} }
  return l;
}
function isLead(l){
  if (!l) return false; var v = R.verdict(l); if (v !== null) return v;
  try { if (W._gcLeadRoles && W._gcLeadRoles.classify) return W._gcLeadRoles.classify(l) === 'insurance'; } catch (e) {}
  return /insurance|claim|water damage|fire|storm|mitigation|restoration/i.test(s(l.type) + ' ' + s(l.desc || l.notes || l.message));
}
function openLead(l){ return !!l && !!s(l.id) && l.deleted !== true && l.archived !== true && l.converted !== true && !l.mergedInto && !l.softLead && !/won|lost|closed|dead|archiv|convert|dismiss|spam|duplicate|merged/i.test(s(l.status) + ' ' + s(l.stage)); }
/* patch CLAIMJOB: marked Won and its job is not made yet: still a claim (the last 90 days; older ones were made into jobs under other names) */
function wonNoJob(l){ if (!l || !s(l.id) || l.deleted === true || l.archived === true || l.converted === true || l.mergedInto || l.softLead || !/^won$/i.test(s(l.stage)) || /lost|dead|archiv|dismiss|spam|duplicate|merged/i.test(s(l.status))) return false; var t = Date.parse(s(l.wonAt || l.stageChangedAt)); return isFinite(t) && Date.now() - t < 90 * 864e5; }
function openJob(p){ return !!p && !!s(p.id) && p.deleted !== true && p.archived !== true && !/closed|complete|lost|cancel|dead|void|spam|duplicate|merged|warranty|paid in full/i.test(s(p.status) + ' ' + s(p.stage)); }
function leadIdsOf(p){ return [p.leadId, p.fromLeadId, p.fromLead, p.convertedFrom].map(s).filter(Boolean); }
function street(a){ var k = low(a).split(',')[0].replace(/[^a-z0-9]/g, ''); return k.length >= 6 && /^\d/.test(k) && /[a-z]/.test(k) ? k : ''; }
function numKey(v){ var k = R.key(v); return k.length >= 4 ? k : ''; }
function first(o, ks){ for (var i = 0; i < ks.length; i++) if (s(o && o[ks[i]])) return s(o[ks[i]]); return ''; }
function iso(){ for (var i = 0; i < arguments.length; i++) { var t = Date.parse(s(arguments[i])); if (isFinite(t)) return new Date(t).toISOString(); } return new Date().toISOString(); }
function cause(t){ var o = R.loss(t); t = low(t); return o === 'Vehicle' && !/\bfire\b|smoke/.test(t) ? o : /fire(?!place)|smoke/.test(t) ? 'Fire / smoke' : /\btrees?\b|\blimbs?\b/.test(t) ? 'Tree' : o === 'Theft / vandalism' ? o : /mold/.test(t) ? 'Mold' : /hail/.test(t) ? 'Wind / hail' : o === 'Water' || /water|flood|leak|pipe|sewage/.test(t) ? 'Water' : /\bwind/.test(t.replace(/window\w*/g, '')) ? 'Wind / hail' : /storm/.test(t) ? 'Storm' : ''; }   /* patch CLAIMWAY: vehicle, tree, theft */
var PROG = [[/contractor\s*connection/i, 'Contractor Connection'], [/alacrity|altimeter/i, 'Alacrity / Altimeter'], [/code\s*blue/i, 'Code Blue'], [/accuserve/i, 'Accuserve'], [/sedgwick/i, 'Sedgwick Repair Solutions']];
function progOf(t){ if (!t) return 'None (direct to carrier)'; for (var i = 0; i < PROG.length; i++) if (PROG[i][0].test(t)) return PROG[i][1]; return 'Other TPA'; }
/* the TPA shown on a claim: its own, its program, the job's or lead's; '' = no TPA */
function tpa(c, p, l){ var g = s(c && c.program); return s(c && c.tpa) || (g && !/^(none|no|n\/a|-|other tpa$)/i.test(g) ? g : '') || (p ? R.tpaOf(p) : '') || (l ? R.tpaOf(l) : '') || (/^other tpa$/i.test(g) ? g : ''); }
function make(kind, r, x){
  /* r = the job or lead; x = the job's own lead (or null) */
  var id = (kind === 'job' ? 'CLM-J-' : 'CLM-L-') + s(r.id).replace(/[|<>"'\s]/g, '_'), le = r.leadExtra && typeof r.leadExtra === 'object' ? r.leadExtra : {}, two = function(ks){ return first(r, ks) || first(le, ks) || first(x, ks) || first(x && x.leadExtra, ks) /* patch CLAIMWAY */; };
  var no = R.claimNoOf(r) || (x && R.claimNoOf(x)) || R.textClaimNo(r) || (x && R.textClaimNo(x)) || '', tp = R.tpaOf(r) || (x ? R.tpaOf(x) : '');
  var born = iso(r.createdAt, r.created, r.receivedAt, r.updatedAt), work = kind === 'job' && /active|progress|scheduled|started|punch/i.test(s(r.status)), at = work ? iso(r.updatedAt, r.createdAt, r.created) : born, ph = work ? 'Work' : 'New loss';
  var ad = R.adjOf(r), ax = x ? R.adjOf(x) : {}; if (!ad.name && !ad.phone && !ad.email) ad = ax;   /* patch CLAIMJOB: + the adjuster of its lead */
  var c = { id: id, auto: kind, projectId: kind === 'job' ? s(r.id) : '', leadId: kind === 'lead' ? s(r.id) : s(x && x.id), createdAt: born, updatedAt: iso(r.updatedAt, r.createdAt, r.created), createdBy: 'CRM (insurance ' + kind + ')',
    phase: ph, phaseHistory: [{ id: 'PH-' + id, phase: ph, at: at, by: 'CRM' }], title: kind === 'job' ? s(r.name) : '', insured: two(['insured', 'client', 'customer', 'contactName']) || (kind === 'lead' ? s(r.name || r.title) : ''),
    address: [s(r.address), /,/.test(s(r.address)) ? '' : s(r.city)].filter(Boolean).join(', '), carrier: two(['insCarrier', 'carrier', 'insuranceCompany', 'insuranceCarrier', 'insuranceCo']), claimNumber: no, policyNumber: two(['policyNumber', 'policyNo']), program: progOf(tp), tpa: tp, scope: 'reconstruction',
    causeOfLoss: cause(two(['lossType', 'causeOfLoss'])) || cause([r.type, r.service, r.name, r.scope, r.message, r.notes].map(s).join(' ')), dateOfLoss: two(['dateOfLoss', 'lossDate', 'damageDate']).slice(0, 10), deductible: parseFloat(two(['deductible']).replace(/[^0-9.]/g, '')) || 0,
    adjuster: { name: s(ad.name), phone: s(ad.phone) || s(ax.phone), email: s(ad.email) || s(ax.email) }, deskAdjuster: {}, mortgageCo: two(['mortgageCo']), loanNumber: '',
    notes: [], estimates: [], payments: [], docs: [], moisture: [], checks: {}, links: {}, pm: s(r.pm) || s(r.projectManager) || (kind === 'lead' ? s(r.assignedTo) : '') };
  if (s(r.companyId) && s(r.companyId) !== 'construction') c.companyId = s(r.companyId);
  return c;
}
var C = null;
function maxU(l){ var m = ''; for (var i = 0; i < l.length; i++) { var u = s(l[i] && l[i].updatedAt); if (u > m) m = u; } return m; }
function roleSig(){ return W._gcLeadRoles ? 1 : 0; }
function build(real, map){
  var P = projects(), L = leads(), sig = P.length + '|' + L.length + '|' + real.length + '|' + maxU(real) + '|' + roleSig();
  if (C && C.P === P && C.L === L && C.sig === sig && Date.now() - C.at < 15000) return C;
  var o = { P: P, L: L, sig: sig, at: Date.now(), list: [], by: {}, jobOf: {}, lead: {}, covered: {}, onClaim: {} }, jobs = {}, hp = {}, hl = {}, hn = {}, ha = {};
  P.forEach(function(p){ if (p && s(p.id) && p.deleted !== true) { jobs[s(p.id)] = p; leadIdsOf(p).forEach(function(i){ if (i !== s(p.id)) o.jobOf[i] = s(p.id); }); } });
  L.forEach(function(l){ if (!l || !s(l.id)) return; o.lead[s(l.id)] = l; if (o.jobOf[s(l.id)]) return; [l.projectId, l.pid, l.convertedTo, l.jobId].map(s).concat([s(l.id)]).some(function(i){ if (i && jobs[i]) { o.jobOf[s(l.id)] = i; return true; } }); });
  real.forEach(function(c){
    if (s(c.projectId)) hp[s(c.projectId)] = c.id; if (s(c.leadId)) hl[s(c.leadId)] = c.id;
    var n = numKey(c.claimNumber); if (n) hn[n] = c.id;
    var a = street(c.address || (jobs[s(c.projectId)] || {}).address); if (a && !/closed/i.test(s(c.phase))) ha[a] = { id: c.id, n: n, own: !!s(c.projectId) };
  });
  var off = {}; Object.keys(map || {}).forEach(function(k){ var c = map[k]; if (!c || c.deleted !== true) return; [c.projectId, c.leadId, o.jobOf[s(c.leadId)]].map(s).forEach(function(i){ if (i) off[i] = 1; }); });   /* patch CLAIMGONE: archived by a person: not made again under another id */
  var leadOfJob = {}; Object.keys(o.jobOf).forEach(function(i){ if (o.lead[i] && !leadOfJob[o.jobOf[i]]) leadOfJob[o.jobOf[i]] = o.lead[i]; });
  function add(c, k){ if (map && map[c.id]) return false;   /* saved before, or taken away by a person */
    o.list.push(c); o.by[c.id] = c; var n = numKey(c.claimNumber); if (n) hn[n] = c.id; var a = street(c.address); if (a) ha[a] = { id: c.id, n: n, own: k === 'job', nm: low(c.insured) }; return true; }
  P.forEach(function(p){
    if (!openJob(p) || hp[s(p.id)]) return; var l = leadOfJob[s(p.id)] || null;
    if (!isJob(p) && !R.ofJob(p, l)) return;   /* patch CLAIMJOB: its own lead is a claim and no person said no */
    if (l && hl[s(l.id)]) { o.covered[s(p.id)] = hl[s(l.id)]; return; }
    if (off[s(p.id)]) return;
    var c = make('job', p, l), n = numKey(c.claimNumber), a = street(c.address), h = a && ha[a];
    if (n && hn[n]) { o.covered[s(p.id)] = hn[n]; return; }
    if (h && !h.own && !(n && h.n && h.n !== n)) { o.covered[s(p.id)] = h.id; return; }   /* a claim with no job yet at this address: that is this job's */
    add(c, 'job'); hp[s(p.id)] = c.id;
  });
  var jobAt = {}, jobOfName = {}; P.forEach(function(p){ if (!p || p.deleted === true) return; var a = street(p.address), n = low(p.client); if (a) jobAt[a] = 1; if (n) jobOfName[n] = 1; });
  L.forEach(function(l){
    var won = wonNoJob(l); if (won && (jobAt[street(l.address)] || jobOfName[low(l.client || l.contactName)])) won = false;
    if ((!won && !openLead(l)) || hl[s(l.id)] || off[s(l.id)] || o.jobOf[s(l.id)] || o.by['CLM-L-' + s(l.id)] || !isLead(l)) return;
    var c = make('lead', l, null), n = numKey(c.claimNumber), a = street(c.address), h = a && ha[a];
    if (n && hn[n]) { o.onClaim[s(l.id)] = hn[n]; return; }
    if (h && !(n && h.n && h.n !== n)) { o.onClaim[s(l.id)] = h.id; return; }
    add(c, 'lead');
  });
  return (C = o);
}
function isJob(p){ try { return typeof W._gcIsInsuranceJob === 'function' ? !!W._gcIsInsuranceJob(p) : R.verdict(p) === true; } catch (e) { return false; } }
function last(){ return C || { by: {}, jobOf: {}, lead: {}, covered: {}, onClaim: {} }; }
function leadOf(id){ id = s(id); if (!id) return null; var l = last().lead[id]; return l || leads().filter(function(x){ return x && s(x.id) === id; })[0] || null; }
W._gcInsAuto = {
  list: function(real, map){ return build(arr(real), map || {}).list; },
  byId: function(id, real, map){ if (!/^CLM-[JL]-/.test(s(id))) return null; return build(arr(real), map || {}).by[s(id)] || null; },
  /* the saved copy of an automatic claim (a person changed it) */
  real: function(c, by){ var o = JSON.parse(JSON.stringify(c)), t = new Date().toISOString(); delete o.auto; o.savedFrom = c.auto; o.savedBy = s(by); o.savedAt = t; return o; },
  idFor: function(f){ f = f || {}; return s(f.projectId) ? 'CLM-J-' + s(f.projectId).replace(/[|<>"'\s]/g, '_') : s(f.leadId) ? 'CLM-L-' + s(f.leadId).replace(/[|<>"'\s]/g, '_') : ''; },
  /* patch CLAIMWAY: what the job and its lead already say, for a claim somebody (or a step) makes on that job: nothing is typed twice */
  fromJob: function(pid){ var p = projects().filter(function(x){ return x && s(x.id) === s(pid); })[0]; if (!p) return null; var l = leadIdsOf(p).map(leadOf).filter(Boolean)[0] || null; return make('job', p, l); },
  jobOfLead: function(id){ id = s(id); if (!id) return ''; var P = projects(), L = leads(); if (!C || C.P !== P || C.L !== L) { for (var i = 0; i < P.length; i++) if (P[i] && P[i].deleted !== true && leadIdsOf(P[i]).indexOf(id) >= 0) return s(P[i].id); var l = leadOf(id), pid = s(l && (l.projectId || l.convertedTo || l.jobId)); return pid && P.some(function(p){ return p && s(p.id) === pid && p.deleted !== true; }) ? pid : ''; } return C.jobOf[id] || ''; },
  leadOf: leadOf, isLead: isLead, isJob: isJob, openLead: openLead, coveredJob: function(pid){ return last().covered[s(pid)] || ''; }, claimOfLead: function(id){ return last().onClaim[s(id)] || ''; } /* its claim # or address is on a claim we have */, tpa: tpa,
  passLead: function(c, CO){ var l = leadOf(c.leadId); if (!l) return CO.filter() === (s(c.companyId) || 'construction'); return CO.passLead ? !!CO.passLead(l, CO.filter()) : CO.ofLead(l) === CO.filter(); },
  status: function(){ var o = last(); return { auto: arr(o.list).length, jobs: arr(o.list).filter(function(c){ return c.auto === 'job'; }).length, leads: arr(o.list).filter(function(c){ return c.auto === 'lead'; }).length }; }
};
try { console.log('[GC] Insurance leads and jobs are claims by themselves (patch CLAIMAUTO) — _gcInsAuto.status()'); } catch (e) {}
})();
