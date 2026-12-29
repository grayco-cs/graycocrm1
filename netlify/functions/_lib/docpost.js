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
  ['pay_app', /\bapplication\s+(?:and\s+certificate\s+)?for\s+payment\b|\bpay(?:ment)?\s*app(?:lication)?\b/i, 'Pay application'],   /* patch DOCUNIFY: a pay application (AIA G702 style) */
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
  ['proposal', /\bproposal\b|\bestimate\b/i, 'Proposal'],
  ['purchase_order', /\bpurchase\s+order\b/i, 'Purchase order'],   /* patch DOCFILL: a customer's PO (last: a contract that mentions a PO stays a contract) */
  ['schedule', /\b(?:tentative|construction|project|job|production|master|baseline|work|proposed|preliminary|revised|updated)\s+schedule\b|\blook.?ahead\b|\bgantt\b|^\s*schedule\s*$|(?<!(?:payment|pay|draw|billing|values)\s)\bschedule(?:\s+v?\d+)?\s*(?:\.pdf)?$/im, 'Schedule']   /* patch SCHEDSYNC: a schedule paper (last: a contract that mentions the project schedule stays a contract; its file name / title names it) — never a schedule of values / payment schedule */
];
const LABEL = {}; KINDS.forEach(function(k){ LABEL[k[0]] = k[2]; }); LABEL.other = 'Document';
const SUB_KINDS = { lien: 1, sub_agreement: 1, work_order: 1, scope: 1 };
const SUBREF_KINDS = { invoice: 1, pay_app: 1, coi: 1, w9: 1 };   /* the sub / supplier is read (the invoice router, the sub's profile) — never posted to a portal */
const NOJOB_KINDS = { coi: 1, w9: 1 };   /* a COI / W-9 belongs to the sub, not to a job */
const CUST_KINDS = { contract: 1, proposal: 1, warranty: 1 };
const SIGN_KINDS = { lien: 1, sub_agreement: 1, change_order: 1, work_order: 1 };

function b_kind(o){ return o && o.kind ? o.kind : ''; }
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
  const byName = KINDS.filter(function(k){ return k[1].test(s(fileName).replace(/[_]+/g, ' ')); }).map(function(k){ return k[0]; })[0];   /* patch DOCCLASS: "GrayCo_Proposal" — an underscore is a word letter to \b */
  /* patch DOCFILL: the paper's own heading (its first lines after GrayCo's letterhead) names it before a word further down ("Scope of work:" on a contract) */
  const head = t.split('\n').map(function(l){ return l.trim(); }).filter(function(l){ return l && !/grayco|\b\d{3}[-.]\d{3}[-.]\d{4}\b|\b(TN|AR|MS)\s*#\s*\d/i.test(l); }).slice(0, 2).join('\n');
  const byTitle = KINDS.filter(function(k){ return k[1].test(head); }).map(function(k){ return k[0]; })[0];
  if (byTitle) kind = byTitle;
  if (byName) kind = byName;
  /* patch DOCCLASS (owner 12/14: a GrayCo proposal was filed as a sub's scope): WHO the paper is from / to. GrayCo's own outgoing paper
     (its name / letterhead + a customer signature block) is the customer's proposal / contract / change order — never Sub Docs; a paper
     addressed to a sub (subcontract scope, sub PO, sub bid) is the sub's; both at once → the card asks (cls.conflict). */
  let cls = null; try { cls = require('../../../docclass-core.js').side(fileName, t); } catch (e) { cls = null; }
  let labelOver = '';
  if (cls && cls.side === 'gc' && /^(scope|contract|proposal|other|sub_agreement|purchase_order|work_order|schedule)$/.test(kind)) { kind = cls.kind; labelOver = cls.kind === 'proposal' ? 'Customer proposal' : cls.kind === 'contract' ? 'Customer contract' : ''; }
  else if (cls && cls.side === 'gc' && kind === 'change_order') labelOver = 'Customer change order';
  else if (cls && cls.side === 'sub' && /^(scope|contract|proposal|other|purchase_order)$/.test(kind)) { kind = 'scope'; labelOver = cls.kind === 'bid' ? 'Sub bid' : cls.kind === 'po' ? 'Sub PO' : 'Sub scope'; }
  const lien = kind === 'lien' ? { cond: !/\bunconditional\b/i.test(all), final: /\bfinal\b/i.test(all) } : null;
  const amount = num(field(all, /\b(?:amount|sum|total|payment|price|contract\s+amount)\b[^$\n]{0,40}\$\s?([\d,]+(?:\.\d{2})?)/i) || field(all, /\$\s?([\d,]+\.\d{2})/));
  const date = field(all, /\b(?:date|dated|through|thru)\b[^0-9\n]{0,12}(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})/i);
  /* patch DOCNAMES (owner 12/11): a file named by the standard (docname-core.js) is read EXACTLY first — its PO, type, sub, SIGNED and
     date win over anything guessed from the words: "H206 Cedar - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf" → job H206, a scope
     for ABC Drywall LLC (the sub portal) */
  let std = null; try { std = require('../../../docname-core.js').parse(fileName); } catch (e) { std = null; }
  if (std) {
    const sk = std.post.kind;
    return { po: std.po, address: am ? am[0] : '', addrKey: am ? addrKey(am[0]) : '', claim: '', invNum: /^inv/i.test(std.ref) ? std.ref.replace(/^inv\s*#?\s*/i, '') : '',
      names: { sub: std.sub || (std.key === 'coi' || std.key === 'w9' ? std.party : ''), customer: '' }, kind: sk, kinds: [sk], label: std.type, lien: sk === 'lien' ? { cond: !/\bunconditional\b/i.test(all), final: /\bfinal\b/i.test(all) } : null,
      amount: amount || null, date: std.date, signed: std.signed || /\/s\/\s*\S|\bdigitally\s+signed\b|\belectronically\s+signed\b/.test(t), sideSub: std.post.audience === 'sub', sideCust: std.post.audience === 'customer',
      fromUs: std.post.audience === 'customer', toUs: std.post.audience !== 'customer', text: t.length > 0, std: std };
  }
  return {
    po: po, address: am ? am[0] : '', addrKey: am ? addrKey(am[0]) : '', claim: field(all, /\bclaim\s*(?:#|no\.?|number)?\s*[:#]?\s*([A-Z0-9-]{5,})/i),
    invNum: field(all, /\binvoice\s*(?:#|no\.?|number)\s*:?\s*([A-Z0-9-]{2,20})\b/i),
    names: { sub: field(t, /\b(?:sub-?contractor|claimant|company|vendor|from|bill\s+from|remit\s+to|insured)\s*(?:name)?\s*:\s*([^\n]{3,80})/i), customer: field(t, /\b(?:customer|owner|homeowner|client)\s*(?:name)?\s*:\s*([^\n]{3,80})/i) },
    kind: kind, kinds: kinds, label: labelOver || LABEL[kind] || 'Document', cls: cls, lien: lien, amount: amount || null, date: date,
    signed: /\/s\/\s*\S|\bsigned\s+by\s*:?\s*[A-Z][a-z]|\bdigitally\s+signed\b|\belectronically\s+signed\b/.test(t),
    sideSub: cls && cls.side === 'gc' ? false : /\bsub-?contractor\b/i.test(t), sideCust: cls && cls.side === 'sub' ? false : (cls && cls.side === 'gc') || /\b(home)?owner\b|\bcustomer\b/i.test(t),
    fromUs: fromUs(t), toUs: toUs(t),   /* patch DOCUNIFY: an invoice / pay application GrayCo issued (to its customer) vs one billed TO GrayCo (a sub / supplier) */
    text: t.length > 0, file: s(fileName), bill: kind === 'invoice' || kind === 'pay_app' ? parties(t) : null   /* patch PAYAPPOURS */
  };
}
/* patch DOCUNIFY: who issued an invoice / pay application — GrayCo's own letterhead or "Contractor: GrayCo" (to the customer), or a
   paper that bills GrayCo ("Bill to: GrayCo", "To: GrayCo") — a sub's or a supplier's. */
/* patch PAYAPPOURS (owner 12/29: "these are my pay apps to that company so I can get paid, not sub invoices"): WHO bills WHOM on an invoice / a pay
   application, from its own labels: { usFrom, usTo, to: [], from: [], top }. A label's words end where the next label on that line starts ("TO
   CONTRACTOR: Demo Builders   FROM SUBCONTRACTOR: GrayCo" is billed BY GrayCo), and may stand on the line under it. */
const US = /\bgray\s?co\b|grayco/i;
const PARTY = /\b(bill(?:ed)?\s*to|sold\s*to|invoice\s*to|submitted\s*to|remit\s*to|payable\s+to|bill\s*from|to\s*\(?\s*(?:owner|(?:general\s+)?contractor|gc|customer|client)\s*\)?|from\s*\(?\s*(?:(?:general\s+)?contractor|sub-?\s?contractor|vendor|company)\s*\)?|via\s*\(?\s*(?:architect|engineer)\s*\)?|to|from|(?:home)?owner|customer|client|general\s+contractor|gc|sub-?\s?contractor|contractor|vendor|supplier|company|project(?:\s+name)?|application\s*(?:no\.?|number|#|date)|period\s+to|contract\s+(?:for|date|no\.?)|invoice\s*(?:no\.?|number|#|date)|architect|date|address)\s*:/gi;
const BARE = /^(bill\s*to|sold\s*to|to\s+owner|to\s+(?:general\s+)?contractor|from\s+contractor|from\s+sub-?\s?contractor|remit\s*to)\b\s*/i;
function parties(t){
  const L = s(t).split('\n').map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean), o = { to: [], from: [], con: [], sub: [], top: L.slice(0, 3).join('\n') };
  const put = function(k, v){ k = low(k).replace(/[():]/g, ' ').replace(/\s+/g, ' ').trim(); v = s(v); if (!v) return;
    if (/^from.*sub|^sub/.test(k)) { o.sub.push(v); o.from.push(v); } else if (/^(contractor|from (general )?contractor)$/.test(k)) o.con.push(v);
    else if (/^(from|bill from|remit to|payable to|vendor|supplier|company)/.test(k)) o.from.push(v); else if (/^(to|bill|sold|invoice to|submitted|owner|homeowner|customer|client|general contractor|gc)/.test(k)) o.to.push(v); };
  L.forEach(function(l, i){
    PARTY.lastIndex = 0; const hits = []; let m; while ((m = PARTY.exec(l))) hits.push({ k: m[1], a: m.index, b: PARTY.lastIndex });
    if (!hits.length) { const b = BARE.exec(l); if (b) put(b[1], l.slice(b[0].length) || s(L[i + 1])); return; }
    const open = hits.filter(function(h, n){ h.v = s(l.slice(h.b, hits[n + 1] ? hits[n + 1].a : l.length)); return !h.v; });
    hits.forEach(function(h){ if (h.v) put(h.k, h.v); else if (open.length === 1) put(h.k, L[i + 1]); });   /* several empty labels side by side: the line under them mixes the columns, it decides nothing */
  });
  /* "Contractor:" is the one who is billed when a subcontractor is named too, else the one who bills */
  const subO = o.sub.filter(function(v){ return !US.test(v); }).length > 0, sub1 = o.sub.length > 0;
  (sub1 ? o.to : o.from).push.apply(sub1 ? o.to : o.from, o.con);
  o.usFrom = o.from.some(function(v){ return US.test(v); }); o.usTo = o.to.some(function(v){ return US.test(v); }) || (subO && o.con.some(function(v){ return US.test(v); }));
  return o;
}
/* is the job's customer (its name, its initials, the last part of the job's name: "Demo School - Demo School - KLM") written here? */
function custOn(p, text){
  if (!p) return false; const T = ' ' + low(text).replace(/[^a-z0-9]+/g, ' ').trim() + ' ', out = [];
  [p.client, p.customer, p.clientName, p.clientCompany, p.company].map(s).filter(Boolean).forEach(function(n){ if (US.test(n)) return; const k = coKey(n); if (k.length > 2) out.push(k); const w = n.replace(/\b(llc|inc|co|corp|ltd|the)\b\.?/ig, ' ').split(/[^A-Za-z0-9]+/).filter(Boolean); if (w.length > 2) out.push(low(w.map(function(x){ return x[0]; }).join(''))); });
  const seg = s(p.name).split(/\s+[-–—|]\s+/); if (seg.length > 1) { const k = coKey(seg[seg.length - 1]); if (k.length > 2 && !US.test(k)) out.push(k); }
  return out.some(function(k){ return T.indexOf(' ' + k.replace(/[^a-z0-9]+/g, ' ').trim() + ' ') > -1; });
}
/* whose bill is it: { who: 'us' | 'sub' | '', sub } — a sub's only when a sub / supplier of ours is known to be the one who bills */
function whose(P, p, data, text){
  const B = P.bill || parties(text), SG = require('../../../subsign-core.js'), fn = s(P.file).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/_/g, ' ');
  const job = p ? subsOnJob(p).map(function(x){ const r = arr(data.subs).concat(arr(data.vendors)).find(function(y){ return (x.id && s(y.id) === x.id) || coKey(y.company || y.name) === coKey(x.name); }); return r ? { id: s(r.id), name: s(r.company || r.name) } : null; }).filter(Boolean) : [];
  const all = SG.allSubs({ subs: data.subs, vendors: data.vendors }).filter(function(x){ return !US.test(x.name) && !custOn(p, x.name); }), of = function(v){ v = s(v); return v ? SG.coOn(v, job.filter(function(x){ return all.some(function(y){ return y.id === x.id; }); })) || SG.coOn(v, all) : null; };
  const by = of(B.from.join(' | ')) || of(fn) || of(P.names && P.names.sub) || of(B.top), cust = custOn(p, B.to.join(' | '));
  if (B.usFrom && !B.usTo) return { who: 'us' };
  if (B.usTo && !B.usFrom) { const x = by || of(text); return x ? { who: 'sub', sub: x } : { who: '' }; }
  const ex = /\b(?:executed|approved|signed|certified)\s+by\s+(.+)$/i.exec(fn); if (ex && !US.test(ex[1]) && custOn(p, ex[1]) && !of(fn)) return { who: 'us' };
  if (cust && !by) return { who: 'us' };
  if (by) return { who: 'sub', sub: by };
  if (P.fromUs || (P.kind === 'pay_app' && US.test(text) && custOn(p, text))) return { who: 'us' };
  return { who: '' };
}
function toUs(t){ return /^\s*(?:bill(?:ed)?\s*to|sold\s*to|to|invoice\s*to|customer|owner|general\s+contractor|gc)\s*:?[^\n]{0,40}grayco/im.test(s(t)); }
function fromUs(t){
  t = s(t); if (toUs(t)) return false;
  const top = t.split('\n').map(function(l){ return l.trim(); }).filter(Boolean).slice(0, 3).join('\n');
  return /grayco/i.test(top) || /^\s*(?:contractor|from|remit\s*to|bill\s*from|payable\s+to)\s*:?[^\n]{0,40}grayco/im.test(t);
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
  if (!job.pid && P.std && !P.std.company) {   /* patch DOCNAMES: the standard name's PO (or its one short job name) */
    let hit = null; try { hit = require('../../../docname-core.js').findJob(P.std, projects); } catch (e) { hit = null; }
    if (hit) job = { pid: s(hit.id), certain: true, why: (P.std.po ? 'PO ' + P.std.po : 'the job name ' + P.std.jobName) + ' in the standard file name', candidates: [] };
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
  /* patch DOCTRUTH: a change order that names the job's own customer and none of our subs is the customer's */
  if (kind === 'change_order' && !audience && p && custOn(p, s(opts.text)) && !subsOnJob(p).some(function(x){ const k = coKey(x.name); return k.length > 3 && coKey(s(opts.text)).indexOf(k) > -1; })) audience = 'customer';
  if ((kind === 'invoice' || kind === 'pay_app') && P.fromUs) audience = 'customer';   /* patch DOCUNIFY: GrayCo's own invoice → the job's 💰 Invoices (the customer's) */
  if (P.std) audience = P.std.post.audience;   /* patch DOCNAMES: the type in the standard name says who it is for */
  if (P.cls && !P.std && P.cls.side === 'sub' && kind === 'scope') audience = 'sub';   /* patch DOCCLASS: addressed to a sub */
  if (P.cls && !P.std && P.cls.side === 'gc' && CUST_KINDS[kind]) audience = 'customer';   /* patch DOCCLASS: GrayCo's own paper → the customer's */
  /* patch PAYAPPOURS: an invoice / pay application is ours when we bill the customer, a sub's only when a known sub bills us, else ONE question */
  const billK = kind === 'invoice' || kind === 'pay_app'; let whoB = null;
  if (billK && !P.std && !opts.audience) { whoB = s(opts.subId) ? { who: 'sub' } : whose(P, p, data, s(opts.text)); audience = whoB.who === 'us' ? 'customer' : 'office'; }
  if (opts.audience === 'sub' || opts.audience === 'customer') audience = opts.audience;
  if (billK && audience === 'sub') { audience = 'office'; whoB = { who: 'sub' }; }   /* a sub's bill to us: booked for the PM, never put in a portal */
  /* patch SCOPERULE (owner 12/11): "a sub scope with subs' names is for subs, and a scope without sub names is for the portals for customers" —
     a scope of work that names none of our subs / suppliers (Subs + Vendors + the job's subs, a "Subcontractor:" / "Sub:" label) → the customer */
  if (kind === 'scope' && audience === 'sub' && !s(opts.subId) && opts.audience !== 'sub' && !P.std && !(P.cls && P.cls.side === 'sub')) {
    try { const DSC = require('../../../docsuper-core.js'); const names = DSC.subNameList({ subs: data.subs, vendors: data.vendors }, p);
      if (!DSC.subNamed(opts.text || '', names) && !DSC.subLabel(opts.text || '') && !(s(P.names.sub) && DSC.subNamed(P.names.sub, names))) audience = 'customer'; } catch (e) {}
  }
  /* patch DOCCLASS: not sure who a paper is for → ask (one tap) instead of filing it by itself:
     signals for BOTH GrayCo's customer paper and a sub's paper, or a scope of work with no sign of either side */
  let unsure = '';
  if (!P.std && !opts.audience && !s(b_kind(opts)) && P.cls) {
    if (P.cls.conflict) unsure = 'conflict';
    else if (kind === 'scope' && !P.cls.side && audience === 'customer') unsure = 'low';
  }
  /* the sub (sub papers; and who sent an invoice / COI / W-9) */
  let sub = { id: '', name: '', certain: false, why: '', candidates: [] };
  if (audience === 'sub' || (SUBREF_KINDS[kind] && audience !== 'customer')) {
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
      if (whoB && whoB.sub) sub = { id: whoB.sub.id, name: whoB.sub.name, certain: true, why: whoB.sub.name + ' bills us on this paper', candidates: [] };
      if (!sub.id) sub.why = jobHits.length > 1 ? 'two subs fit' : 'no sub name matched';
    }
  }
  const kindClear = !!P.std || kind !== 'other' && !(P.kinds.length > 1 && !SUB_KINDS[kind] && !CUST_KINDS[kind] && kind !== 'change_order' && kind !== 'plans' && kind !== 'addendum' && kind !== 'invoice' && kind !== 'pay_app' && kind !== 'permit' && kind !== 'purchase_order');
  const dest = { job: true, sub: audience === 'sub', subs: audience === 'plans', customer: audience === 'customer' && kind !== 'invoice' && kind !== 'pay_app' };
  if (P.cls && !P.std && P.cls.side === 'gc' && !opts.audience) dest.customer = false;   /* patch DOCCLASS: GrayCo's own proposal / contract → 🔒 CRM only by default (👁 / 📣 can be picked: the GrayCo-offer exception) */   /* patch DOCUNIFY: a customer invoice shows in the portal's Invoices (its PDF there), not twice */
  const needsSign = !!SIGN_KINDS[kind] && audience !== 'customer' ? !P.signed : (audience === 'customer' && /^(contract|change_order)$/.test(kind) && !P.signed);
  /* the ONE question (the first thing not certain) */
  let question = null;
  if (noJob) {   /* a COI / W-9: the sub is what matters (the job is filed too when it is sure) */
    if (!sub.certain) question = { ask: 'Which sub is this for?', kind: 'sub', choices: sub.candidates.map(function(c){ return { id: c.id, label: c.name }; }) };
  }
  else if (!job.pid || !job.certain) question = { ask: 'Which job is this for?', kind: 'job', choices: job.candidates.map(function(c){ return { id: c.pid, label: c.name + (c.po ? ' · PO ' + c.po : '') + (c.address ? ' · ' + c.address : ''), why: c.why }; }) };
  else if (unsure) question = { ask: 'Not sure — is this a:', kind: 'doctype', why: unsure === 'conflict' ? 'it has signs of both a customer paper and a sub’s paper' : 'a scope of work that names no sub and is not on GrayCo’s letterhead', choices: [{ id: 'contract', label: 'Customer contract' }, { id: 'sub_scope', label: 'Sub scope' }, { id: 'other', label: 'Other' }] };   /* patch DOCCLASS */
  else if (!kindClear) question = { ask: 'What is this paper?', kind: 'kind', choices: ['lien', 'sub_agreement', 'change_order', 'work_order', 'contract', 'plans', 'other'].map(function(k){ return { id: k, label: LABEL[k] || 'Other' }; }) };
  else if (!audience) question = { ask: 'Is this for the customer or for a sub?', kind: 'audience', choices: [{ id: 'customer', label: 'The customer' }].concat(p ? subsOnJob(p).slice(0, 2).map(function(x){ return { id: 'sub:' + x.id, label: x.name + ' (sub)' }; }) : [{ id: 'sub', label: 'A sub' }]) };
  else if (whoB && !whoB.who) question = { ask: 'Is this our ' + (kind === 'pay_app' ? 'pay app' : 'invoice') + ' to the customer, or a sub’s bill to us?', kind: 'audience', choices: [{ id: 'customer', label: 'Ours, to the customer' }, { id: 'sub', label: 'A sub’s bill' }] };   /* patch PAYAPPOURS */
  else if ((audience === 'sub' || (whoB && whoB.who === 'sub')) && !sub.certain) question = { ask: 'Which sub is this for?', kind: 'sub', choices: sub.candidates.map(function(c){ return { id: c.id, label: c.name }; }) };
  return { noJob: noJob, invNum: P.invNum, vendor: P.names.sub, claim: P.claim, job: job, sub: sub, kind: kind, label: (P.kind === kind && P.label) || LABEL[kind] || 'Document', side: P.cls ? P.cls.side : '', sideWhy: P.cls ? P.cls.why : [], audience: audience, dest: dest, needsSign: !!needsSign, certain: !question, question: question,
    amount: P.amount, date: P.date, signed: P.signed, lien: P.lien, po: P.po, address: P.address };
}
/* ── patch DOCFILL (owner 12/3: "I thought if I upload all documents, contracts etc. it would read them and add contract value etc. in that job")
   What a contract / customer PO / SIGNED proposal / customer change order STATES — each value only when a label on the paper says it plainly
   and the paper says it once (two different values for the same thing → nothing). Never a guess: a field the paper does not clearly state
   is left out, and the CRM leaves that job field alone.
     extract(text, fileName, parsed) → null | { kind, signed, contract?, po?, start?, end?, client?, scope?, co?: { num, amount, signed, desc } } */
const FILL_KINDS = { contract: 1, proposal: 1, change_order: 1, purchase_order: 1, invoice: 1, pay_app: 1 };   /* patch DOCUNIFY: + invoice, pay_app */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const DATE_RE = /(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b|\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i;
function isoOf(m){
  if (!m) return '';
  let y, mo, d;
  if (m[1]) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if (m[4]) { y = +m[4]; mo = +m[5]; d = +m[6]; }
  else { mo = MONTHS[low(m[7]).slice(0, 4)] || MONTHS[low(m[7]).slice(0, 3)]; d = +m[8]; y = +m[9]; }
  if (!(y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
  const dt = new Date(Date.UTC(y, mo - 1, d)); if (dt.getUTCMonth() !== mo - 1) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
function one(list, key){ const seen = {}; list.forEach(function(v){ if (v !== '' && v != null) seen[key ? key(v) : String(v)] = v; }); const k = Object.keys(seen); return k.length === 1 ? seen[k[0]] : null; }
function moneyIn(rest){
  const out = []; const re = /(\(\s*)?(-\s*)?\$\s?([\d,]+(?:\.\d{1,2})?)/g; let m;
  while ((m = re.exec(rest))) { const v = num(m[3]); if (v > 0 && /^\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(m[3])) out.push(m[1] || m[2] ? -v : v); }
  return out;
}
/* lines whose label matches `lab` (and not `bad`): the one amount each states */
function labelled(lines, lab, bad){
  const vals = [];
  lines.forEach(function(l){ const m = lab.exec(l); if (!m || (bad && bad.test(l))) return; const a = moneyIn(l.slice(m.index + m[0].length)); const u = one(a); if (u != null) vals.push(Math.round(u * 100) / 100); else if (a.length) vals.push(NaN); });
  if (vals.some(function(v){ return isNaN(v); })) return null;   /* a line with two different amounts: not plain */
  return one(vals);
}
function dateAfter(lines, lab){
  const vals = [];
  lines.forEach(function(l){ const m = lab.exec(l); if (!m) return; const rest = l.slice(m.index + m[0].length, m.index + m[0].length + 40); const d = DATE_RE.exec(rest); if (d && /^[\s:,.\-–—]*(on\s+|is\s+|of\s+)?$/i.test(rest.slice(0, d.index))) { const v = isoOf(d); if (v) vals.push(v); } });
  return one(vals);
}
function extract(text, fileName, P){
  P = P || parse(text, fileName);
  const kind = P.kind; if (!FILL_KINDS[kind]) return null;
  const t = s(text).replace(/\r/g, ''); if (!t) return null;
  const lines = t.split('\n').map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  const signed = !!P.signed || /\b([Ss]igned|[Aa]ccepted|[Aa]pproved)\s+([Aa]nd\s+[Aa]greed\s+)?[Bb]y\s*:?\s*(\/s\/\s*)?[A-Z][a-z]/.test(t) || /\b(owner|customer|client|homeowner)(['’]s)?\s+signature\s*:?\s*\/s\/\s*\S/i.test(t);
  const out = { kind: kind, signed: signed };
  if (kind === 'invoice' || kind === 'pay_app') { out.inv = invoiceOf(t, lines, kind, fileName); return out; }   /* patch DOCUNIFY */
  if (kind === 'proposal' && !signed) { out.skipped = 'not signed'; return out; }   /* an estimate / proposal only counts once it is signed */
  if (kind === 'change_order') {
    const nm = /\bchange\s*order\s*(?:#|no\.?|number)\s*:?\s*([A-Z]{0,3}-?\d{1,4}[A-Z]?)\b/i.exec(t) || /\bCO\s*(?:#|no\.?)\s*:?\s*(\d{1,4})\b/.exec(t) || /\bchange\s*order\s*(?:#|no\.?|number)?\s*[-_ ]?\s*(\d{1,4})\b/i.exec(s(fileName).replace(/[_]+/g, ' '));
    let amt = labelled(lines, /\b(?:change\s*order\s+(?:amount|total|price|sum|value)|amount\s+of\s+(?:this\s+)?change(?:\s*order)?|this\s+change(?:\s*order)?\s+(?:amount|total)?|(?:co|change)\s+(?:amount|total)|total\s+change(?:\s*order)?(?:\s+amount)?|^(?:total|amount|price))\b\s*:?/i,
      /\b(new|revised|adjusted|original|previous|prior)\s+contract|\bcontract\s+(sum|amount|price|total)|sub-?total|\btax\b/i);
    if (amt > 0 && lines.some(function(l){ return l.indexOf('$') > -1 && /change|amount|total/i.test(l) && /\b(?:deduct(?:ion|ive)?|credit|decrease)\b/i.test(l); })) amt = -amt;   /* patch DOCTRUTH: "Change order amount: $1,200.00 (deduct)" */
    const desc = scopeOf(lines);
    out.co = { num: nm ? s(nm[1]).toUpperCase() : '', amount: amt, signed: signed, desc: desc, date: P.date ? isoOf(DATE_RE.exec(P.date)) : '' };
    return out;
  }
  const bad = /change\s*order|\bco\s*#|deposit|down\s*payment|sub-?\s*total|\btax\b|balance|retain|allowance|\bpaid\b|\bper\s|\beach\b|\bdraw\b|payment\s*(#|\d)|\boriginal\b|\brevised\b|\badjusted\b|\bprevious\b|\bprior\b|\boptional\b|\balternate\b/i;
  const strong = /\b(?:(?:total\s+)?contract\s+(?:sum|amount|price|value|total)|total\s+contract(?:\s+(?:sum|amount|price|value))?|(?:purchase\s+order|po)\s+(?:total|amount|value)|(?:proposal|estimate|bid|quote)\s+(?:total|amount|price)|total\s+(?:proposal|estimate|bid|price|project\s+(?:cost|price)|cost|amount))\b\s*:?/i;
  let c = labelled(lines, strong, bad);
  if (c == null && !lines.some(function(l){ return strong.test(l) && !bad.test(l); })) c = labelled(lines, /^(?:grand\s+)?total\b\s*:?/i, bad);
  /* patch DOCTRUTH: a paper that states the original sum and a changed one: the original is the contract, its change orders count on their own */
  const og = labelled(lines, /\boriginal\s+contract\s+(?:sum|amount|price|value|total)\b\s*:?/i), td = labelled(lines, /\b(?:contract\s+(?:sum|amount|price|total)\s+to\s+date|(?:revised|new|adjusted)\s+contract\s+(?:sum|amount|price|value|total))\b\s*:?/i);
  if (td > 0) out.toDate = td;
  if (og > 0) c = og; else if (td > 0 && c != null && Math.abs(c - td) < 0.01) c = null;
  if (c != null && c > 0) out.contract = c;
  const po = /\bpurchase\s+order\s*(?:#|no\.?|number)\s*:?\s*([A-Z]{0,3}-?\d{2,8}[A-Z]?)\b/i.exec(t);
  if (po) out.po = s(po[1]); else if (P.po && /\bP\.?\s?O\.?\s*(?:#|no\.?|number)?\s*[:#]?\s*[A-Z]{0,3}-?\d/i.test(t)) out.po = P.po;   /* the PO printed on the paper (not only its file name) */
  const st = dateAfter(lines, /\b(?:start(?:ing)?\s+date|commencement\s+date|date\s+of\s+commencement|work\s+(?:to\s+|will\s+|shall\s+)?(?:start|begin|commence)s?|start)\b/i);
  if (st) out.start = st;
  const en = dateAfter(lines, /\b(?:(?:substantial\s+)?completion\s+date|date\s+of\s+(?:substantial\s+)?completion|substantial(?:ly)?\s+complet(?:ion|ed)(?:\s+by)?|(?:end|finish)\s+date|(?:to\s+be\s+)?completed\s+by|completion)\b/i);
  if (en) out.end = en;
  const cl = one(lines.map(function(l){
    const m = /^(?:property\s+)?(?:owner|customer|client|homeowner)(?:\s*\/\s*(?:owner|customer|client|homeowner))?(?:['’]s)?(?:\s+name)?\s*:\s*(.+)$/i.exec(l); if (!m) return '';
    const v = s(m[1]).replace(/\s{2,}.*$/, '').replace(/[,;]\s*$/, '');
    return v.length >= 3 && v.length <= 80 && /[a-z]{2}/i.test(v) && !/grayco|signature|\/s\/|\bdate\b|^\d/i.test(v) && !ADDR_RE.test(v) ? v : '';
  }), function(v){ return coKey(v); });
  if (cl) out.client = cl;
  const sc = scopeOf(lines); if (sc) out.scope = sc;
  try { const bd = require('../../../billmethods-core.js').detect(t); if (bd && bd.found.length) out.billing = { found: bd.found.slice(0, 20), setup: bd.setup, mandatory: bd.mandatory }; } catch (e) {}   /* patch BILLMETHODS: the billing requirements it states → a suggested setup on ✅ Approvals (the page) */
  return out;
}
/* ── patch DOCUNIFY (owner 12/3: "I entered a payment application and invoice into the documents; it should be creating the invoice in
   Invoices too"): what an invoice / pay application STATES — each value only when a label says it plainly, once.
     { num, payApp, date, due, amountDue, periodFrom, periodTo, retainage, contractToDate, final, draft, issued, payment{amount,date,check} } */
function invoiceOf(t, lines, kind, fileName){
  const o = {};
  const nm = /\binvoice\s*(?:#|no\.?|number)\s*:?\s*([A-Z0-9][A-Z0-9-]{1,19})\b/i.exec(t); if (nm) o.num = s(nm[1]);
  const pa = /\b(?:application|pay(?:ment)?\s*app(?:lication)?)\s*(?:#|no\.?|number)\s*:?\s*(\d{1,4})\b/i.exec(t) || (kind === 'pay_app' ? /\bpay\s*app(?:lication)?\s*[-_ #]*(\d{1,4})\b/i.exec(s(fileName).replace(/[_]+/g, ' ')) : null);
  if (pa) o.payApp = String(+pa[1]);
  const dt = dateAfter(lines, /\b(?:invoice\s+date|application\s+date|date\s+of\s+(?:invoice|application)|^date)\b/i); if (dt) o.date = dt;
  const du = dateAfter(lines, /\b(?:due\s+date|payment\s+due(?:\s+by|\s+on)?|due\s+by)\b/i); if (du) o.due = du;
  const pt = dateAfter(lines, /\b(?:period\s+(?:to|ending|end|through|thru)|application\s+period\s+to|work\s+(?:through|thru)|billing\s+period\s+(?:to|ending))\b/i); if (pt) o.periodTo = pt;
  const pf = dateAfter(lines, /\b(?:period\s+from|billing\s+period\s+from)\b/i); if (pf) o.periodFrom = pf;
  const due = labelled(lines, /\b(?:current\s+payment\s+due|amount\s+due(?:\s+this\s+(?:invoice|application|period))?|total\s+(?:amount\s+)?due|balance\s+due|amount\s+of\s+this\s+(?:invoice|application)|invoice\s+(?:total|amount)|total\s+this\s+(?:invoice|application))\b\s*:?/i, /\bpaid\b|\breceived\b|previous|prior|retain/i);
  if (due != null && due > 0) o.amountDue = due;
  else if (kind === 'invoice') { const tt = labelled(lines, /^(?:grand\s+)?total\b\s*:?/i, /sub-?\s*total|\btax\b|\bpaid\b/i); if (tt != null && tt > 0) o.amountDue = tt; }
  const rt = labelled(lines, /\b(?:total\s+)?(?:retainage|retention)\b(?:\s+(?:held|withheld|to\s+date|amount))?\s*:?/i, /\%\s*$|\brelease/i); if (rt != null && rt > 0) o.retainage = rt;
  const cs = labelled(lines, /\bcontract\s+sum\s+to\s+date\b\s*:?/i); if (cs != null && cs > 0) o.contractToDate = cs;
  const pr = labelled(lines, /\b(?:payment\s+received|amount\s+(?:paid|received)|paid\s+(?:on|by)\s+check|payment\s+of)\b\s*:?/i, /\bdue\b|previous\s+(?:certificates|payments)\b/i);
  if (pr != null && pr > 0) {
    const pl = lines.filter(function(l){ return /\b(?:payment\s+received|amount\s+(?:paid|received)|paid\s+(?:on|by)\s+check|payment\s+of)\b/i.test(l); }).join(' ');
    const ck = /\bche(?:ck|que)\s*(?:#|no\.?|number)?\s*:?\s*(\d{2,10})\b/i.exec(pl) || /\bche(?:ck|que)\s*(?:#|no\.?|number)\s*:?\s*(\d{2,10})\b/i.exec(t);
    const pd = DATE_RE.exec(pl.replace(/\$\s?[\d,]+(\.\d{1,2})?/g, ' '));
    o.payment = { amount: pr, date: pd ? isoOf(pd) : '', check: ck ? s(ck[1]) : '' };
  }
  o.final = /\bfinal\s+(?:invoice|pay(?:ment)?\s*app(?:lication)?|application|billing|payment\s+application)\b/i.test(t);
  o.draft = /\bdraft\b|\bpro[\s-]?forma\b|\bnot\s+an\s+invoice\b|\bestimate\s+only\b/i.test(t);
  o.executed = !/\b(?:not|un|to\s+be)[ -]?executed\b/i.test(s(fileName).replace(/_/g, ' ')) && /\bexecuted\b/i.test(s(fileName).replace(/_/g, ' '));   /* patch PAYAPPOURS: the customer signed it */
  if (o.executed && !o.date && o.periodTo) o.date = o.periodTo;
  o.issued = !o.draft && !!(o.num || o.payApp) && (!!o.date || o.executed) && o.amountDue > 0;   /* a final, issued paper: its number, its date, the amount due — else a draft */
  return o;
}
/* "Scope of work: …" (and the lines under it, up to the next "Label:" line) */
function scopeOf(lines){
  const vals = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(?:scope\s+of\s+(?:the\s+)?work|scope|description\s+of\s+(?:the\s+)?(?:work|change)|work\s+to\s+be\s+performed|project\s+description|description)\s*:\s*(.*)$/i.exec(lines[i]); if (!m) continue;
    const parts = [s(m[1])];
    for (let j = i + 1; j < lines.length && j < i + 12; j++) { if (/^[A-Z][A-Za-z #\/'’.()-]{1,40}:/.test(lines[j]) || /\$\s?[\d,]+/.test(lines[j]) || /^(signed|accepted|approved|\/s\/)/i.test(lines[j])) break; parts.push(lines[j]); }
    const v = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (v.length >= 8) vals.push(v.length > 600 ? v.slice(0, 597).replace(/\s+\S*$/, '') + '…' : v);
  }
  return one(vals, function(v){ return low(v); });
}
/* ── patch SCHEDSYNC (owner 12/03: "If I enter PDFs with schedules, it should be read and used. If it says tentative it can be
   tentative, unless the job is active"): extractSchedule(text, fileName) — a schedule paper's rows, next to DOCFILL's extract().
   Each row: the task / phase, its start and end (or start + a duration in work days), the trade / sub when the line names one,
   and whether it is a milestone (inspection, delivery, start, completion …). Dates are NEVER guessed: a date needs its year
   (12/8 alone is not read); a task line with no date goes on needsDate for the PM. tentative = "tentative / proposed /
   preliminary / draft" in the file name or the paper's first lines; grayco = GrayCo's own paper (its name / letterhead). The CRM
   (index.html patch SCHEDSYNC, window._gcSchedFromDoc) puts the rows on the job's schedule. Never throws. ── */
const SCH_DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b|\b(\d{4})-(\d{2})-(\d{2})\b|\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi;
const SCH_TRADES = ['demolition', 'demo', 'framing', 'roofing', 'roof', 'siding', 'gutters', 'windows', 'doors', 'insulation', 'drywall', 'paint', 'painting', 'flooring', 'tile', 'cabinets', 'countertops', 'trim', 'electrical', 'plumbing', 'hvac', 'mechanical', 'concrete', 'foundation', 'masonry', 'landscaping', 'excavation', 'mitigation', 'abatement', 'carpentry', 'fencing', 'steel', 'stairs', 'sprinkler', 'fire alarm', 'low voltage', 'glazing', 'millwork', 'appliances'];
const SCH_KEY = /\b(project start|job start|start of (work|construction)|notice to proceed|mobiliz\w*|kick.?off|substantial(ly)? complet\w*|final complet\w*|completion|project (end|finish|complete)|final walk.?through|walk.?through|punch ?list walk|move.?in|turn.?over|hand.?over|close.?out|inspection|inspect\w*|deliver(y|ies|ed)?|milestone|permit)\b/i;
const SCH_HEAD = /^(activity|task|task name|activity name|description|phase|name|start|finish|end|duration|id|wbs|printed|print date|run date|data date|date|page|project\s*(?:name|#|no\.?|:|$)|report|as of|prepared|layout|filter|total float|resource|trade|sub|notes?)\b|\bpage \d+ of \d+/i;
function schIso(m){
  let y, mo, d;
  if (m[1]) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if (m[4]) { y = +m[4]; mo = +m[5]; d = +m[6]; }
  else { mo = MONTHS[low(m[7]).slice(0, 4)] || MONTHS[low(m[7]).slice(0, 3)]; d = +m[8]; y = +m[9]; }
  if (!(y >= 2020 && y <= 2099 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
  const dt = new Date(Date.UTC(y, mo - 1, d)); if (dt.getUTCMonth() !== mo - 1) return '';
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
function schWorkEnd(start, n){ let d = new Date(start + 'T12:00:00Z'), c = 1; while (c < n) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) c++; } return d.toISOString().slice(0, 10); }
function schClean(t){ return s(t).replace(/^[\s\-–•*]*(?:[A-Z]{0,4}[\-.]?\d+(?:[.\-]\d+)*[\s.)\-:]+)?/, '').replace(/\s(on|from|to|thru|through|–|-|—)\s*$/i, '').replace(/[\s,;:|\-–—]+$/, '').replace(/\s+/g, ' ').trim(); }
function extractSchedule(text, fileName){
  try {
    const t = s(text).replace(/\r/g, ''), nm = s(fileName).replace(/[_]+/g, ' ');
    const head = nm + '\n' + t.slice(0, 3000);
    const out = { kind: 'schedule', tentative: /\b(tentative|proposed|preliminary|prelim|draft)\b/i.test(head), grayco: /\bgray\s?co\b/i.test(head), rows: [], needsDate: [] };
    const lines = t.split('\n').map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    let first = -1, last = -1; const seen = {};
    lines.forEach(function(l, i){
      SCH_DATE.lastIndex = 0; const ds = []; let m;
      while ((m = SCH_DATE.exec(l))) { const d = schIso(m); if (d) ds.push({ d: d, i: m.index }); }
      if (!ds.length || ds[0].i < 3) return;
      const pre = l.slice(0, ds[0].i), rest = l.slice(ds[ds.length - 1].i).replace(SCH_DATE, ' ');
      let name = schClean(pre); const tradeIn = function(x){ const lx = ' ' + low(x).replace(/[^a-z ]/g, ' ') + ' '; return SCH_TRADES.filter(function(w){ return lx.indexOf(' ' + w + ' ') > -1; })[0] || ''; };
      if (!/[a-z].*[a-z].*[a-z]/i.test(name) || name.length > 120 || SCH_HEAD.test(name)) return;
      const subM = /\b(?:by|sub|subcontractor|crew)\s*:?\s+([A-Z][A-Za-z0-9&'.\- ]{2,50}?(?:LLC|Inc\.?|Co\.?|Company|Corp\.?)?)\s*$/.exec(name) || /\(([A-Z][A-Za-z0-9&'.\- ]{2,50}(?:LLC|Inc\.?|Co\.?|Company|Corp\.?))\)/.exec(l);
      let sub = subM ? s(subM[1]) : '';
      if (sub && subM.index != null && subM[0] && name.indexOf(subM[0]) > -1) name = schClean(name.replace(subM[0], ''));
      const du = /\b(\d{1,3})\s*(?:work\s*)?(?:d|days?|wd)\b/i.exec(rest) || /\b(\d{1,3})\s*(?:work\s*)?(?:d|days?|wd)\b/i.exec(pre.slice(name.length));
      let start = ds[0].d, end = ds[1] ? ds[1].d : '';
      if (end && end < start) end = '';
      if (!end && du && +du[1] > 1 && +du[1] <= 260) end = schWorkEnd(start, +du[1]);
      const k = low(name) + '|' + start; if (seen[k]) return; seen[k] = 1;
      const trade = tradeIn(name) || tradeIn(rest);
      out.rows.push({ name: name.slice(0, 120), start: start, end: end && end !== start ? end : '', days: du ? +du[1] : 0, trade: trade, sub: sub.slice(0, 80), milestone: SCH_KEY.test(name) || (/\bmilestone\b/i.test(l)) });
      if (first < 0) first = i; last = i;
    });
    if (out.rows.length) {   /* a task line between the dated ones with no date of its own → "needs a date" (never guessed) */
      for (let i = Math.max(0, first - 3); i <= Math.min(lines.length - 1, last + 3); i++) {
        const l = lines[i]; SCH_DATE.lastIndex = 0; if (SCH_DATE.test(l)) continue;
        const name = schClean(l.replace(/\b\d{1,2}\/\d{1,2}\b/g, ' ').replace(/\b(tbd|t\.b\.d\.|to be (scheduled|determined)|pending|n\/a)\b/ig, ''));
        if (!/[a-z]{3}/i.test(name) || name.length > 90 || SCH_HEAD.test(name) || /gray\s?co|\bphone\b|\b\d{3}[-.]\d{3}[-.]\d{4}\b|tentative|schedule\b/i.test(l)) continue;
        if (!/\b(tbd|t\.b\.d\.|to be (scheduled|determined)|pending)\b/i.test(l) && !SCH_KEY.test(name) && !SCH_TRADES.some(function(w){ return (' ' + low(name) + ' ').indexOf(' ' + w + ' ') > -1; })) continue;
        out.needsDate.push({ name: name.slice(0, 120), trade: SCH_TRADES.filter(function(w){ return (' ' + low(name) + ' ').indexOf(' ' + w + ' ') > -1; })[0] || '', milestone: SCH_KEY.test(name) });
      }
    }
    out.rows = out.rows.slice(0, 300); out.needsDate = out.needsDate.slice(0, 60);
    return out;
  } catch (e) { return { kind: 'schedule', tentative: false, grayco: false, rows: [], needsDate: [], error: s(e && e.message) }; }
}
/* ── patch DOCTRUTH (owner 12/28: "any real document with signatures is real and what is fact"): signers = did the other side sign, or only GrayCo;
   paperDate = the date the paper carries (never a start, completion or due date); named = does it name THIS job by its PO, street address or project name (the
   customer's name alone never names a job); subFill = what a sub's signed agreement / change order states. ── */
function signers(text){
  const L = s(text).replace(/\r/g, '').split('\n').map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean), o = { us: false, them: false }, RX = /\/s\/\s*\S|\b(?:[Ss]igned|[Aa]ccepted|[Aa]pproved|[Ee]xecuted)\s+(?:[Aa]nd\s+\w+\s+)?[Bb]y\s*:?\s*[A-Z][a-z]|\b(?:[Dd]igitally|[Ee]lectronically)\s+signed\b|\b[Dd]ocu[Ss]igned\s+by\b/;
  L.forEach(function(l, i){ if (!RX.test(l)) return; const pv = i && !RX.test(L[i - 1]) && L[i - 1].length < 60 ? L[i - 1] : '', w = (/^(?:gray\s?co|(?:general\s+)?contractor|for\s+gray\s?co)\b/i.test(pv) ? pv + ' ' : '') + l; if (US.test(w) || /(?:^|\b(?:general|prime)\s)contractor\b/i.test(w)) o.us = true; else o.them = true; });
  return o;
}
function paperDate(text){
  const lab = /(?:\b(?:contract|agreement|change\s*order|sign(?:ed|ature)?|execut(?:ed|ion)|effective|invoice|application|order|issue)\s+date|\bdate\s+of\s+(?:the\s+)?(?:contract|agreement|signature|signing|invoice|application)|\b(?:dated|signed\s+on|executed\s+on)|^date(?:\s+signed)?)\b/i;
  let best = '';
  s(text).replace(/\r/g, '').split('\n').forEach(function(l){ l = l.replace(/\s+/g, ' ').trim(); const m = lab.exec(l); if (!m) return; const rest = l.slice(m.index + m[0].length, m.index + m[0].length + 40), d = DATE_RE.exec(rest); if (!d || !/^[\s:,.\-–—]*(on\s+|is\s+|as\s+of\s+|of\s+)?$/i.test(rest.slice(0, d.index))) return; const v = isoOf(d); if (v > best) best = v; });
  return best;
}
function nameKey(v){ return ' ' + low(v).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function named(P, text, projects, pid){
  const L = arr(projects).filter(function(p){ return p && p.id != null && p.deleted !== true; }), T = nameKey(text), out = { by: '', other: '' };
  const pos = P.po ? L.filter(function(p){ return jobPo(p) && poNorm(jobPo(p)) === poNorm(P.po); }) : [], ads = P.addrKey ? L.filter(function(p){ return addrKey(jobAddr(p)) === P.addrKey; }) : [];
  const nms = L.filter(function(p){ const k = nameKey(p.name); return k.trim().length > 7 && k.trim().indexOf(' ') > 0 && T.indexOf(k) > -1; });
  const longest = nms.filter(function(p){ return !nms.some(function(q){ return q !== p && nameKey(q.name).length > nameKey(p.name).length && nameKey(q.name).indexOf(nameKey(p.name).trim()) > -1; }); });
  [['po', pos], ['address', ads], ['name', longest]].forEach(function(x){ if (x[1].length !== 1) return; const id = s(x[1][0].id); if (id === s(pid)) { if (!out.by) out.by = x[0]; } else if (!out.other && x[0] !== 'name') out.other = id; });
  if (out.by) out.other = '';   /* one clear sign of this job is enough */
  return out;
}
function subFill(text, fileName, kind){
  if (!/^(sub_agreement|change_order|scope)$/.test(kind)) return null;
  const lines = s(text).replace(/\r/g, '').split('\n').map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean); if (!lines.length) return null;
  if (kind === 'change_order') { const x = extract(text, fileName, Object.assign(parse(text, fileName), { kind: 'change_order' })); return x && x.co ? { co: true, num: x.co.num, amount: x.co.amount } : null; }
  const a = labelled(lines, /\b(?:(?:sub-?\s?contract|contract|agreement)\s+(?:sum|amount|price|value|total)|total\s+(?:sub-?\s?contract|agreement|contract)(?:\s+(?:sum|amount|price))?|agreed\s+(?:sum|amount|price))\b\s*:?/i, /\bchange|\brevised|\boriginal|to\s+date|retain|deposit|\bpaid\b/i);
  return { co: false, amount: a };
}
module.exports = { signers, paperDate, named, subFill, parties: parties, whose: whose, custOn: custOn, extractSchedule, parse, match, extract, isoOf, FILL_KINDS, addrKey, coKey, LABEL, SUB_KINDS, CUST_KINDS, SIGN_KINDS, SUBREF_KINDS, NOJOB_KINDS };
