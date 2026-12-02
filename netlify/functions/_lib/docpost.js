/* ============================================================================
   GrayCo — 📄 POST A DOCUMENT: WHAT IS THIS PAPER, WHOSE JOB, WHICH SUB.   netlify/functions/_lib/docpost.js   (patch PORTALDOCS2)

   Owner 12/2: "can i post job files documents etc in the diamond and it goes to the sub portal where it needs to go too, it should be
   reading the pdfs and matching by address po sub etc" — and (later) "automatic": a CERTAIN match posts on drop with no click; anything
   not certain asks ONE plain question with the top 3 choices.

   The words come from the existing PDF reader (_lib/pdftext.js — no outside service); a scanned PDF / a photo has no words, so the
   function (doc-post.js) asks the existing AI reader (_lib/ai.js, the same key sub-doc-read.js uses) for the plain text — and when that is
   off, nothing is guessed: the card asks.

     parse(text, fileName) → { po, address, claim, names{sub, customer, owner}, kind, kindWhy, lien{cond, final}, amount, date, signed }
     match(parsed, data, opts{pid, subId}) → { job{pid, certain, why, candidates[3]}, sub{id, certain, why, candidates[3]}, kind, audience,
                                             dest{job, sub, subs, customer}, needsSign, certain, question{ask, kind, choices[3]} }
   CERTAIN = the PO number, or the exact job address, matches exactly ONE job; for a sub paper the sub / company name matches exactly one
   sub on that job (or exactly one sub in the Subs list); the kind is clear; the audience is clear (a change order names "Subcontractor"
   or the job's owner side). A customer paper (contract, proposal, warranty, customer change order) never goes to a sub; a sub paper
   (lien waiver, sub agreement, sub change order / work order, scope, COI, W-9) never goes to the customer.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function poNorm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
const STREET = '(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct|cove|cv|way|parkway|pkwy|highway|hwy|place|pl|circle|cir|trail|trl|terrace|ter|loop|pike|run)';
const ADDR_RE = new RegExp('\\b(\\d{2,6})\\s+((?:[nsew]\\.?\\s+)?[a-z0-9\'.-]+(?:\\s+[a-z0-9\'.-]+){0,4}?)\\s+' + STREET + '\\b', 'i');
const ABBR = { street: 'st', avenue: 'ave', road: 'rd', drive: 'dr', lane: 'ln', boulevard: 'blvd', court: 'ct', cove: 'cv', parkway: 'pkwy', highway: 'hwy', place: 'pl', circle: 'cir', trail: 'trl', terrace: 'ter' };
/* "123 N. Sample Street, Memphis" → "123 n sample st" (the street part only) */
function addrKey(v){
  const w = low(v).replace(/[#,\n].*$/, '').replace(/\./g, '').replace(/\s+/g, ' ').trim().split(' ');
  const i0 = w.findIndex(function(x){ return /^\d{2,6}$/.test(x); }); if (i0 < 0) return '';
  const SUF = new RegExp('^' + STREET + '$');
  for (let i = i0 + 2; i < Math.min(w.length, i0 + 7); i++) if (SUF.test(w[i])) {
    return [w[i0]].concat(w.slice(i0 + 1, i).map(function(x){ return ({ north: 'n', south: 's', east: 'e', west: 'w' })[x] || x; })).concat([ABBR[w[i]] || w[i]]).join(' ');
  }
  return '';
}
function coKey(v){ return low(v).replace(/[.,]/g, ' ').replace(/\b(llc|inc|co|corp|corporation|company|ltd|the|and|&)\b/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

const KINDS = [   /* [kind, test on the words (file name + text), label] — the first that fits */
  ['lien', /\blien\s*waiver|waiver\s+and\s+release|release\s+of\s+lien|\blien\s+release\b/i, 'Lien waiver'],
  ['coi', /certificate\s+of\s+(liability\s+)?insurance|\bacord\s*25\b/i, 'Certificate of insurance'],
  ['w9', /\bform\s*w-?9\b|request\s+for\s+taxpayer\s+identification/i, 'W-9'],
  ['sub_agreement', /\bsub(contract(or)?)?\s*agreement\b|\bsubcontract\b/i, 'Sub agreement'],
  ['work_order', /\bwork\s*order\b/i, 'Work order'],
  ['change_order', /\bchange\s*order\b/i, 'Change order'],
  ['addendum', /\baddend(um|a)\b/i, 'Addendum'],
  ['plans', /\b(plan\s*set|drawings?|blue\s*prints?|sheet\s+[a-z]-?\d|floor\s*plans?|elevations?)\b/i, 'Plans'],
  ['receipt', /\breceipt\b|thank\s+you\s+for\s+(shopping|your\s+purchase)|\bsubtotal\b[\s\S]{0,80}\btax\b/i, 'Receipt'],
  ['invoice', /\binvoice\b|\bpay\s*app(lication)?\b/i, 'Invoice'],
  ['inspection', /\binspection\s+(report|result|record)\b|\binspector\b|\b(passed|failed)\s+inspection\b/i, 'Inspection'],
  ['permit', /\bbuilding\s+permit\b|\bpermit\s*(no|#|number)\b|\bpermit\b/i, 'Permit'],
  ['claim', /\bdate\s+of\s+loss\b|\badjuster\b|\bstatement\s+of\s+loss\b|\bproof\s+of\s+loss\b|\bxactimate\b/i, 'Insurance claim paper'],
  ['warranty', /\bwarranty\b/i, 'Warranty'],
  ['scope', /\bscope\s+of\s+work\b/i, 'Scope of work'],
  ['contract', /\bcontract\b|\bagreement\b/i, 'Contract'],
  ['proposal', /\bproposal\b|\bestimate\b/i, 'Proposal']
];
const LABEL = {}; KINDS.forEach(function(k){ LABEL[k[0]] = k[2]; }); LABEL.other = 'Document';
const SUB_KINDS = { lien: 1, sub_agreement: 1, work_order: 1, scope: 1 };
const SUBREF_KINDS = { invoice: 1, coi: 1, w9: 1 };   /* the sub / supplier is read (the invoice router, the sub's profile) — never posted to a portal */
const NOJOB_KINDS = { coi: 1, w9: 1 };   /* a COI / W-9 belongs to the sub, not to a job */
const CUST_KINDS = { contract: 1, proposal: 1, warranty: 1 };
const SIGN_KINDS = { lien: 1, sub_agreement: 1, change_order: 1, work_order: 1 };

function field(text, re){ const m = re.exec(text); return m ? s(m[1]).replace(/\s+/g, ' ').trim() : ''; }
function parse(text, fileName){
  const t = s(text).replace(/\r/g, ''), all = s(fileName).replace(/[_]+/g, ' ') + '\n' + t;
  const po = field(all, /\bP\.?\s?O\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*([A-Z]{0,3}-?\d{2,6}[A-Z]?)\b/i);
  /* the JOB's address: a line that says address / property / project / site first; never the letterhead (GrayCo's own line with its phone) */
  const lines = all.split('\n').filter(function(l){ return ADDR_RE.test(l) && !/grayco|\b\d{3}[-.]\d{3}[-.]\d{4}\b|grayco-cs\.com/i.test(l); });
  const lab = lines.filter(function(l){ return /address|property|project|job\s*site|site|location|premises/i.test(l); })[0] || lines[0] || '';
  const am = lab ? ADDR_RE.exec(lab) : null;
  const kinds = KINDS.filter(function(k){ return k[1].test(all); }).map(function(k){ return k[0]; });
  let kind = kinds[0] || 'other';
  /* "Change order" printed on a sub agreement's form list etc.: the file name wins when it names a kind */
  const byName = KINDS.filter(function(k){ return k[1].test(s(fileName)); }).map(function(k){ return k[0]; })[0];
  if (byName) kind = byName;
  const lien = kind === 'lien' ? { cond: !/\bunconditional\b/i.test(all), final: /\bfinal\b/i.test(all) } : null;
  const amount = num(field(all, /\b(?:amount|sum|total|payment|price|contract\s+amount)\b[^$\n]{0,40}\$\s?([\d,]+(?:\.\d{2})?)/i) || field(all, /\$\s?([\d,]+\.\d{2})/));
  const date = field(all, /\b(?:date|dated|through|thru)\b[^0-9\n]{0,12}(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})/i);
  return {
    po: po, address: am ? am[0] : '', addrKey: am ? addrKey(am[0]) : '', claim: field(all, /\bclaim\s*(?:#|no\.?|number)?\s*[:#]?\s*([A-Z0-9-]{5,})/i),
    invNum: field(all, /\binvoice\s*(?:#|no\.?|number)\s*:?\s*([A-Z0-9-]{2,20})\b/i),
    names: { sub: field(t, /\b(?:sub-?contractor|claimant|company|vendor|from|bill\s+from|remit\s+to|insured)\s*(?:name)?\s*:\s*([^\n]{3,80})/i), customer: field(t, /\b(?:customer|owner|homeowner|client)\s*(?:name)?\s*:\s*([^\n]{3,80})/i) },
    kind: kind, kinds: kinds, label: LABEL[kind] || 'Document', lien: lien, amount: amount || null, date: date,
    signed: /\/s\/\s*\S|\bsigned\s+by\s*:?\s*[A-Z][a-z]|\bdigitally\s+signed\b|\belectronically\s+signed\b/.test(t),
    sideSub: /\bsub-?contractor\b/i.test(t), sideCust: /\b(home)?owner\b|\bcustomer\b/i.test(t),
    text: t.length > 0
  };
}
function jobAddr(p){ return s(p.address || p.jobAddress); }
function jobPo(p){ return s(p.autoPO || p.po); }
function subsOnJob(p){
  return arr(p.subs).concat(arr(p.subAgreements)).map(function(x){ return { id: s(x.subId || x.vendorId), name: s(x.name || x.sub || x.subName || x.company) }; }).filter(function(x){ return x.name || x.id; });
}
function top3(list){ return list.sort(function(a, b){ return b.score - a.score; }).slice(0, 3); }
function match(P, data, opts){
  opts = opts || {};
  const projects = arr(data.projects).filter(function(p){ return p.id != null && p.deleted !== true; });
  const subs = arr(data.subs).concat(arr(data.vendors));
  const T = low(opts.text || '');
  /* the job */
  let job = { pid: '', certain: false, why: '', candidates: [] };
  const noJob = !!NOJOB_KINDS[P.kind];
  if (s(opts.pid)) {
    const p = projects.find(function(x){ return s(x.id) === s(opts.pid); });
    if (p) job = { pid: s(p.id), certain: true, why: 'posted from this job', candidates: [] };
  }
  if (!job.pid) {
    const byPo = P.po ? projects.filter(function(p){ return jobPo(p) && poNorm(jobPo(p)) === poNorm(P.po); }) : [];
    const byAd = P.addrKey ? projects.filter(function(p){ return addrKey(jobAddr(p)) === P.addrKey; }) : [];
    if (byPo.length === 1) job = { pid: s(byPo[0].id), certain: true, why: 'PO ' + jobPo(byPo[0]) + ' matches this job' };
    else if (!byPo.length && byAd.length === 1) job = { pid: s(byAd[0].id), certain: true, why: 'the address ' + jobAddr(byAd[0]) + ' matches this job' };
    const scored = projects.map(function(p){
      let sc = 0; const why = [];
      if (P.po && jobPo(p) && poNorm(jobPo(p)) === poNorm(P.po)) { sc += 10; why.push('PO ' + jobPo(p)); }
      if (P.addrKey && addrKey(jobAddr(p)) === P.addrKey) { sc += 8; why.push('address'); }
      else if (P.addrKey && addrKey(jobAddr(p)) && addrKey(jobAddr(p)).split(' ')[0] === P.addrKey.split(' ')[0] && addrKey(jobAddr(p)).split(' ')[1] === P.addrKey.split(' ')[1]) { sc += 4; why.push('street number'); }
      const cn = coKey(p.client || p.customer || p.clientName); if (cn && cn.length > 3 && T.indexOf(cn) > -1) { sc += 3; why.push('customer name'); }
      if (s(P.claim) && [p.claimId, p.claimNumber, p.claimNo].some(function(c){ return s(c) && low(c) === low(P.claim); })) { sc += 9; why.push('claim number'); }
      if (subsOnJob(p).some(function(x){ const k = coKey(x.name); return k.length > 3 && T.indexOf(k) > -1; })) { sc += 1; why.push('sub on the job'); }
      return { pid: s(p.id), name: s(p.name), po: jobPo(p), address: jobAddr(p), score: sc, why: why.join(' + ') };
    }).filter(function(x){ return x.score > 0; });
    job.candidates = top3(scored);
    if (!job.pid && job.candidates.length) job.why = job.candidates.length > 1 && job.candidates[0].score === job.candidates[1].score ? 'two jobs fit' : 'no exact PO or address';
    if (!job.pid && !job.candidates.length) job.why = 'no PO or job address found on the paper';
  }
  const p = job.pid ? projects.find(function(x){ return s(x.id) === job.pid; }) : null;
  /* the audience */
  let kind = P.kind, audience = SUB_KINDS[kind] ? 'sub' : CUST_KINDS[kind] ? 'customer' : /^(plans|addendum)$/.test(kind) ? 'plans' : kind === 'change_order' ? '' : 'office';
  if (kind === 'change_order') audience = P.sideSub && !P.sideCust ? 'sub' : P.sideCust && !P.sideSub ? 'customer' : (opts.subId ? 'sub' : '');
  if (opts.audience === 'sub' || opts.audience === 'customer') audience = opts.audience;
  /* the sub (sub papers; and who sent an invoice / COI / W-9) */
  let sub = { id: '', name: '', certain: false, why: '', candidates: [] };
  if (audience === 'sub' || SUBREF_KINDS[kind]) {
    if (s(opts.subId)) { const r = subs.find(function(x){ return s(x.id) === s(opts.subId); }); if (r) sub = { id: s(r.id), name: s(r.company || r.name), certain: true, why: 'posted for this sub', candidates: [] }; }
    if (!sub.id) {
      const named = coKey(P.names.sub);
      const onJob = p ? subsOnJob(p).filter(function(x){ const k = coKey(x.name); return k.length > 3 && (T.indexOf(k) > -1 || (named && named === k)); }) : [];
      const resolve = function(x){ return subs.find(function(r){ return (x.id && s(r.id) === x.id) || coKey(r.company || r.name) === coKey(x.name); }) || null; };
      const uniq = function(l){ const seen = {}; return l.filter(function(x){ const k = x ? s(x.id) : ''; if (!x || !k || seen[k]) return false; seen[k] = 1; return true; }); };
      const jobHits = uniq(onJob.map(resolve));
      const listHits = named ? uniq(subs.filter(function(r){ return coKey(r.company || r.name) === named; })) : [];
      if (jobHits.length === 1) sub = { id: s(jobHits[0].id), name: s(jobHits[0].company || jobHits[0].name), certain: true, why: (jobHits[0].company || jobHits[0].name) + ' is on this job' };
      else if (!jobHits.length && listHits.length === 1) sub = { id: s(listHits[0].id), name: s(listHits[0].company || listHits[0].name), certain: true, why: 'the name matches ' + (listHits[0].company || listHits[0].name) + ' in Subs' };
      const cands = subs.map(function(r){ const k = coKey(r.company || r.name); let sc = 0; if (k.length > 3 && T.indexOf(k) > -1) sc += 5; if (named && k === named) sc += 5; if (p && subsOnJob(p).some(function(x){ return (x.id && x.id === s(r.id)) || coKey(x.name) === k; })) sc += 3;
        return { id: s(r.id), name: s(r.company || r.name), score: sc }; }).filter(function(x){ return x.score > 0; });
      sub.candidates = top3(cands);
      if (!sub.id) sub.why = jobHits.length > 1 ? 'two subs fit' : 'no sub name matched';
    }
  }
  const kindClear = kind !== 'other' && !(P.kinds.length > 1 && !SUB_KINDS[kind] && !CUST_KINDS[kind] && kind !== 'change_order' && kind !== 'plans' && kind !== 'addendum' && kind !== 'invoice' && kind !== 'permit');
  const dest = { job: true, sub: audience === 'sub', subs: audience === 'plans', customer: audience === 'customer' };
  const needsSign = !!SIGN_KINDS[kind] && audience !== 'customer' ? !P.signed : (audience === 'customer' && /^(contract|change_order)$/.test(kind) && !P.signed);
  /* the ONE question (the first thing not certain) */
  let question = null;
  if (noJob) {   /* a COI / W-9: the sub is what matters (the job is filed too when it is sure) */
    if (!sub.certain) question = { ask: 'Which sub is this for?', kind: 'sub', choices: sub.candidates.map(function(c){ return { id: c.id, label: c.name }; }) };
  }
  else if (!job.pid || !job.certain) question = { ask: 'Which job is this for?', kind: 'job', choices: job.candidates.map(function(c){ return { id: c.pid, label: c.name + (c.po ? ' · PO ' + c.po : '') + (c.address ? ' · ' + c.address : ''), why: c.why }; }) };
  else if (!kindClear) question = { ask: 'What is this paper?', kind: 'kind', choices: ['lien', 'sub_agreement', 'change_order', 'work_order', 'contract', 'plans', 'other'].map(function(k){ return { id: k, label: LABEL[k] || 'Other' }; }) };
  else if (!audience) question = { ask: 'Is this for the customer or for a sub?', kind: 'audience', choices: [{ id: 'customer', label: 'The customer' }].concat(p ? subsOnJob(p).slice(0, 2).map(function(x){ return { id: 'sub:' + x.id, label: x.name + ' (sub)' }; }) : [{ id: 'sub', label: 'A sub' }]) };
  else if (audience === 'sub' && !sub.certain) question = { ask: 'Which sub is this for?', kind: 'sub', choices: sub.candidates.map(function(c){ return { id: c.id, label: c.name }; }) };
  return { noJob: noJob, invNum: P.invNum, vendor: P.names.sub, claim: P.claim, job: job, sub: sub, kind: kind, label: LABEL[kind] || 'Document', audience: audience, dest: dest, needsSign: !!needsSign, certain: !question, question: question,
    amount: P.amount, date: P.date, signed: P.signed, lien: P.lien, po: P.po, address: P.address };
}
module.exports = { parse, match, addrKey, coKey, LABEL, SUB_KINDS, CUST_KINDS, SIGN_KINDS, SUBREF_KINDS, NOJOB_KINDS };
