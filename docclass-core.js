/* docclass-core.js — patch DOCCLASS (owner 12/14): "it's actually a document / contract but it was read as scope of work" — GrayCo's own
   proposal ("GrayCo_Proposal <job>.pdf", GrayCo letterhead, "Proposed scope of work:", customer signature lines, "The total amount of this
   Proposal") had been filed in the job's Sub Docs with the sub-money lock. And (same day) a sub's company papers (master subcontract
   agreement, business license, workers' comp, W-9, COI, insurance cards) sat in "Documents that need a job" with "Pick the job →".

   ONE pure file for the CRM page (index.html loads /docclass-core.js → window.GCDocClass) and the server (netlify/functions/_lib/docpost.js
   requires it). No network, no storage, no clock.

     side(fileName, text) → { side: 'gc' | 'sub' | '', conflict, gc, sub, kind, why[] }
         'gc'  GrayCo's OWN outgoing paper to its customer (proposal / contract / agreement / change order GrayCo issues): the file name
               starts with GrayCo + a proposal word, or GrayCo's letterhead on top with a customer signature block / "Accepted by" /
               "the total amount of this proposal". kind: proposal | contract | change_order.
         'sub' a paper addressed to a SUB or from a sub to GrayCo (subcontract scope, sub PO, sub bid): a "Subcontractor:" label,
               "subcontract", "sub scope", "sub bid", "bid to GrayCo", "To: GrayCo" / "Bill to: GrayCo".
         conflict: both sides have strong signals → the card asks "Not sure — is this a: Customer contract / Sub scope / Other".
     subCompany(fileName, text) → null | { kind: coi | wc | w9 | license | agreement | insurance, label, reader: 'coi' | 'w9' | '' }
         a sub's COMPANY paper (no job): it belongs on the sub's record, not on a job. A job-specific sub agreement (names a PO) is not.
     generic(fileName, type) → true for names that say nothing (image.jpg, IMG_1234.jpg, a uuid, PDFfiller.pdf, scan.pdf, document.pdf)
     catFor(kind, audience, CAT) → the job folder: a scope for a sub → Sub Docs, a customer scope → Contracts; else CAT[kind]
     recheck(doc, text) → null | { cat, label, why } — a Sub Docs file that reads as GrayCo's own customer paper → "move to Contracts?"
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCDocClass = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function nm(v){ return s(v).split('/').pop().replace(/[_]+/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s+/g, ' ').trim(); }

var GC = /\bgray\s?co\b/i;
var PROPW = /\b(proposal|estimate|quote|contract|agreement|change\s*order)\b/i;
var CUST_BLOCK = /\b(customer|owner|homeowner|client|purchaser|buyer)(['’]s)?\s+(signature|print|printed\s+name|name\s*:|acceptance)|\baccepted\s+(and\s+agreed\s+)?by\b|\bacceptance\s+of\s+(this\s+)?proposal\b|\bif\s+(the\s+)?(project|proposal|estimate|work)\s+is\s+accepted\b|\btotal\s+amount\s+of\s+this\s+(proposal|estimate|contract)\b|\bthis\s+proposal\s+(is\s+)?valid\b|\bwe\s+propose\s+to\b/i;
var SUB_CUE = /\bsub-?contractor\s*(name)?\s*[:#]|\bsubcontract\b|\bsub-?contract\s+(scope|agreement|work)|\bsub\s+(scope|bid|po|quote|proposal)\b|\bsub-?contractor\s+(scope|bid|quote|proposal|purchase\s+order)\b|\bbid\s+(to|for)\s+gray\s?co\b|\bscope\s+for\s+(the\s+)?sub|\btrade\s+partner\s*:/i;
var TO_US = /^\s*(?:bill(?:ed)?\s*to|sold\s*to|to|attn|attention|invoice\s*to|submitted\s+to|prepared\s+for|general\s+contractor|gc)\s*:?[^\n]{0,40}gray\s?co/im;

function topLines(t, n){ return s(t).replace(/\r/g, '').split('\n').map(function(l){ return l.trim(); }).filter(Boolean).slice(0, n || 8).join('\n'); }

function side(fileName, text){
  var n = nm(fileName), t = s(text).replace(/\r/g, ''), top = topLines(t, 8), why = [];
  var nameOwn = (/^gray\s?co\b/i.test(n) || /\bgray\s?co\s+(proposal|contract|estimate|agreement|change\s*order)\b/i.test(n)) && PROPW.test(n) && !/\bsub-?contract/i.test(n);
  var letterhead = GC.test(top) && !TO_US.test(t);
  var custBlock = CUST_BLOCK.test(t);
  var subCue = SUB_CUE.test(n + '\n' + t), toUs = TO_US.test(t);
  var gc = 0, sub = 0;
  if (nameOwn) { gc += 2; why.push('the file name says GrayCo ' + (/(change\s*order)/i.exec(n) || /(proposal|estimate|quote|contract|agreement)/i.exec(n))[1].toLowerCase()); }
  if (letterhead) { gc += 1; why.push('GrayCo letterhead'); }
  if (custBlock) { gc += 2; why.push('a customer signature / acceptance block'); }
  if (subCue) { sub += 2; why.push('it is addressed to a sub (subcontractor / sub scope / sub bid)'); }
  if (toUs) { sub += 2; why.push('it is addressed TO GrayCo (from a sub or supplier)'); }
  var conflict = gc >= 2 && sub >= 2;
  var sd = conflict ? '' : gc >= 2 && sub === 0 ? 'gc' : sub >= 2 && gc < 2 ? 'sub' : '';
  var both = n + '\n' + topLines(t, 6);
  var kind = '';
  if (sd === 'gc' || conflict) kind = /\bchange\s*order\b/i.test(both) ? 'change_order' : (/\b(contract|agreement)\b/i.test(both) && !/\bproposal\b/i.test(both)) ? 'contract' : 'proposal';
  if (sd === 'sub') kind = /\bbid\b|\bquote\b|\bproposal\b|\bestimate\b/i.test(n) || toUs ? 'bid' : /\bpurchase\s+order\b|\bpo\b/i.test(n) ? 'po' : 'scope';
  return { side: sd, conflict: conflict, gc: gc, sub: sub, kind: kind, why: why, nameOwn: nameOwn, letterhead: letterhead, custBlock: custBlock };
}

/* a sub's company papers (no job) */
var SUBCO = [
  ['wc', /\bworkers?\s*['’]?\s*s?\s*comp(ensation)?\b|\bwork\s*comp\b|\bw\s*\/\s*c\s+(policy|cert|insurance)\b/i, 'Workers’ comp certificate', 'coi'],
  ['coi', /\bcertificate\s+of\s+(liability\s+)?insurance\b|\bacord\s*25\b|\bcoi\b|\bgeneral\s+liability\b|\bliability\s+insurance\b/i, 'Certificate of insurance', 'coi'],
  ['w9', /\bw\s*-?\s*9\b|\brequest\s+for\s+taxpayer\s+identification\b/i, 'W-9', 'w9'],
  ['license', /\b(biz|business|contractor['’]?s?|trade|city|county|state)\s*licen[cs]e\b|\blicen[cs]e\s*(no|#|number|certificate)\b|^licen[cs]e\b/i, 'Business license', ''],
  ['agreement', /\b(master\s+)?sub-?contract(or)?['’]?s?\s*agreement\b|\bmaster\s+(service|sub)\w*\s+agreement\b|\bmsa\b|\bsub\s*agreement\b/i, 'Subcontractor agreement', ''],
  ['insurance', /\binsurance\s+(card|id|binder|declaration|dec\s+page)\b|\bauto\s+insurance\b|\bproof\s+of\s+insurance\b/i, 'Insurance card / proof', '']
];
function subCompany(fileName, text){
  var n = nm(fileName), t = s(text).slice(0, 6000), both = n + '\n' + t;
  /* a sub agreement for ONE job (a PO / job number on it) is a job paper */
  for (var i = 0; i < SUBCO.length; i++) {
    var x = SUBCO[i];
    if (!x[1].test(n) && !(t && x[1].test(t.slice(0, 1500)))) continue;
    if (x[0] === 'agreement' && /\bP\.?\s?O\.?\s*(#|no\.?|number)?\s*[:#]?\s*[A-Z]{0,3}-?\d{2,6}\b/i.test(both) && !/\bmaster\b/i.test(both)) return null;
    return { kind: x[0], label: x[2], reader: x[3] };
  }
  return null;
}
var GENERIC = /^(image|img|photo|pic|picture|scan|scanned|document|doc|file|untitled|download|attachment|pdffiller|pdf\s*filler|camscanner|screenshot|screen\s*shot|new\s+doc(ument)?|page)[\s\-()\d]*$/i;
function generic(fileName, type){
  var n = nm(fileName);
  if (!n) return true;
  if (GENERIC.test(n)) return true;
  if (/^(img|dsc|pxl|mvimg|photo|scan)[\s\-]?\d{3,}/i.test(n)) return true;
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(n.replace(/\s+/g, '')) || /^[0-9a-f\-\s]{16,}$/i.test(n)) return true;
  if (/^\d[\d\s\-]*$/.test(n)) return true;
  return false;
}
function catFor(kind, audience, CAT){
  CAT = CAT || {};
  if (kind === 'scope') return audience === 'sub' ? 'Sub Docs' : 'Contracts';
  if ((kind === 'proposal' || kind === 'contract') && audience === 'customer') return 'Contracts';
  return CAT[kind] || 'Other';
}
/* re-check one filed paper (a person taps; nothing moves by itself) */
function recheck(doc, text){
  doc = doc || {};
  var cat = s(doc.cat), name = s(doc.name);
  if (!/^sub\s*docs?$/i.test(cat)) return null;
  var r = side(name, text || '');
  if (r.side === 'gc') return { cat: r.kind === 'change_order' ? 'Change Orders' : 'Contracts', label: r.kind === 'change_order' ? 'Customer change order' : r.kind === 'contract' ? 'Customer contract' : 'Customer proposal', why: r.why.join(' · ') };
  return null;
}
return { V: 1, side: side, subCompany: subCompany, generic: generic, catFor: catFor, recheck: recheck, _nm: nm };
});
