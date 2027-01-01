/* patch CLAIMJOB: the insurance jobs that have no saved claim yet, as claims: the same ones the Insurance tab makes when it is opened
   (tools/claimauto_block.js), under the same ids (CLM-J-<job>), so the page and the server can never make two.
   list(projects, leads, claims) → claim records (auto: nothing is written here). claim-inbox.js saves one with the first e-mail that
   carries its claim number (claimfile.js), the way the page saves it with the first thing a person does on it. */
'use strict';
const R = require('./insrule.js');
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function openJob(p){ return !!p && !!s(p.id) && p.deleted !== true && p.archived !== true && !s(p.mergedInto) && !/closed|complete|lost|cancel|dead|void|spam|duplicate|merged|warranty|paid in full/i.test(s(p.status) + ' ' + s(p.stage)); }
function cause(t){ t = low(t); return /fire|smoke/.test(t) ? 'Fire / smoke' : /mold/.test(t) ? 'Mold' : /hail/.test(t) ? 'Wind / hail' : /water|flood|leak|pipe|sewage/.test(t) ? 'Water' : /wind/.test(t) ? 'Wind / hail' : /storm|tree/.test(t) ? 'Storm' : ''; }
const PROG = [[/contractor\s*connection/i, 'Contractor Connection'], [/alacrity|altimeter/i, 'Alacrity / Altimeter'], [/code\s*blue/i, 'Code Blue'], [/accuserve/i, 'Accuserve'], [/sedgwick/i, 'Sedgwick Repair Solutions']];
function progOf(t){ if (!t) return 'None (direct to carrier)'; const h = PROG.find(x => x[0].test(t)); return h ? h[1] : 'Other TPA'; }
function iso(){ for (const v of arguments) { const t = Date.parse(s(v)); if (isFinite(t)) return new Date(t).toISOString(); } return new Date().toISOString(); }
function make(p, l){
  const J = R.toJob(Object.assign({}, p, { isInsurance: true })), K = l ? R.toJob(l) : {}, f = k => s(J[k]) || s(K[k]), id = 'CLM-J-' + s(p.id).replace(/[|<>"'\s]/g, '_');
  const work = /active|progress|scheduled|started|punch/i.test(s(p.status)), ph = work ? 'Work' : 'New loss', born = iso(p.createdAt, p.created, p.updatedAt), at = work ? iso(p.updatedAt, p.createdAt, p.created) : born, tp = f('tpa');
  const c = { id, projectId: s(p.id), leadId: s(l && l.id), createdAt: born, updatedAt: iso(p.updatedAt, p.createdAt, p.created), createdBy: 'CRM (insurance job)', savedFrom: 'job', savedBy: 'CRM', savedAt: new Date().toISOString(), phase: ph, phaseHistory: [{ id: 'PH-' + id, phase: ph, at, by: 'CRM' }],
    title: s(p.name), insured: s(p.client) || s(l && (l.insured || l.client || l.name)), address: s(p.address) || s(l && l.address), carrier: f('insCarrier'), claimNumber: f('claimNumber'), policyNumber: f('policyNumber'), program: progOf(tp), tpa: tp, scope: 'reconstruction',
    causeOfLoss: cause([f('lossType'), p.type, p.name, p.scope, l && l.service, l && l.message].map(s).join(' ')), dateOfLoss: f('dateOfLoss').slice(0, 10), deductible: parseFloat(f('deductible').replace(/[^0-9.]/g, '')) || 0,
    adjuster: { name: f('adjusterName'), phone: f('adjusterPhone'), email: f('adjusterEmail') }, deskAdjuster: {}, mortgageCo: f('mortgageCo'), loanNumber: '', notes: [], estimates: [], payments: [], docs: [], moisture: [], checks: {}, links: {}, pm: s(p.pm) || s(p.projectManager) };
  if (s(p.companyId) && s(p.companyId) !== 'construction') c.companyId = s(p.companyId);
  return c;
}
function list(projects, leads, claims){
  const all = arr(claims).filter(Boolean), jobs = {}, by = {}, nos = {}, ids = {};
  all.forEach(c => { ids[s(c.id)] = 1; if (c.deleted === true) return; if (s(c.projectId)) jobs[s(c.projectId)] = 1; if (s(c.leadId)) by[s(c.leadId)] = 1; const n = R.key(c.claimNumber); if (n) nos[n] = 1; });
  const out = [];
  arr(projects).forEach(p => {
    if (!openJob(p) || jobs[s(p.id)] || ids['CLM-J-' + s(p.id).replace(/[|<>"'\s]/g, '_')]) return;
    if (p.isInsurance !== true && !R.claimNoOf(p) && !s(p.leadId) && !s(p.fromLeadId)) return;
    const l = R.leadOf(p, leads); if ((l && by[s(l.id)]) || !R.ofJob(p, l)) return;
    const c = make(p, l), n = R.key(c.claimNumber); if (!n || nos[n] === 1) return;   /* no number: nothing to find it by */
    if (nos[n]) { nos[n].twice = nos[n].twice || c.title || c.insured || c.id; return; }   /* the same number on two open jobs: claim-inbox.js asks a person */
    nos[n] = c; out.push(c);
  });
  return out;
}
module.exports = { list, make, openJob, cause, progOf };
