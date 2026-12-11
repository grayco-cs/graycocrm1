/* docname-core.js — patch DOCNAMES (owner 12/11): "every document the CRM makes (and that Claude makes for us) must be NAMED so that
   when it is imported / posted again it lands in the right spot every time".

   ONE naming standard for the CRM page (index.html loads /docname-core.js → window.GCDocName, window.gcDocName) and the server
   (netlify/functions: docsuper-core.js, _lib/docpost.js, _lib/cofiles.js require it). Pure: no network, no storage, no clock except
   what is passed. The standard is written down for staff in docs/DOCUMENT_NAMING.md.

     <PO> <Short job name> - <Type>[ <No.>][ - <Customer|Super>][ - <Sub / company / person>][ - <INV 1043 | PO 55 | G702 G703>][ - SIGNED][ - Rev <n>] - <YYYY-MM-DD>.pdf
     Company - <Type> - <who> - <YYYY-MM-DD>.pdf                       (GrayCo's own papers: résumé, W-9, COI, licenses …)
     Certified Payroll / Payroll end with "WE <YYYY-MM-DD>" (week ending) instead of the plain date.

   e.g. "H206 Brinkley - Pay App 3 - G702 G703 - 2027-03-01.pdf" · "H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf"
        "H206 Brinkley - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf" · "H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf"
        "H206 Brinkley - Schedule - Super - Rev 2 - 2027-02-26.pdf" · "Company - Résumé - Firstname Lastname - 2027-01-04.pdf"

     name(o)  — gcDocName({ job, type, sub?, customer?, party?, date, version?, signed?, n?, ref?, form?, variant?, ext? }) → the file name
                job: a CRM project ({ autoPO / po, name }) or "H206 Brinkley" or "Company"; type: a TYPES label (or key / alias)
     parse(fileName) → null (not a standard name) | { std, company, po, jobName, type, key, cat, rule, money, sub, party, signed, date,
                version, n, ref, form, variant, coCat, libCat, post: { kind, audience }, words }
     findJob(parsed, projects) → the project whose PO is the name's PO (one only), else the one short job name (one only), else null
     TYPES — the fixed vocabulary, one entry per type: the job Docs category (cat), the portal rule (rule), the money class the portal
             server enforces (money: certpay | payroll | submoney | subscope | ''), the company documents category (coCat — 📄 Post
             job files' company files; libCat — 📁 Company documents), and what 📄 Post job files calls it (post).
     rule: 'customer'  👁 on the customer's portal by default
           'custmoney' allowed on the customer's portal (our own money papers) — CRM only until someone shares it (PORTALSTRICT)
           'subs'      the sub portal only (a sub scope that names the sub) — never the customer
           'never'     CRM only, never on the customer's portal (sub money, payroll, a sub's COI / W-9)
           'crm'       CRM only by default (daily logs, the super's schedule, other)
           'company'   GrayCo's own paper — 📁 Company documents, never a job, never a portal
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else { root.GCDocName = m; root.gcDocName = m.name; } })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function fold(v){ var x = low(v); if (x.normalize) x = x.normalize('NFC'); return x.replace(/[éèêë]/g, 'e').replace(/[áàâ]/g, 'a'); }

/* [key, label, aliases, job category, rule, money, coCat, libCat, post kind, post audience, each (every date is its own paper), party role] */
var T = [
  ['contract', 'Contract', ['Customer Contract'], 'Contracts', 'customer', '', '', '', 'contract', 'customer', 0, 'customer'],
  ['change_order', 'Change Order', ['CO'], 'Change Orders', 'custmoney', '', '', '', 'change_order', 'customer', 1, 'customer'],
  ['pay_app', 'Pay App', ['Pay Application'], 'Invoices', 'custmoney', '', '', '', 'pay_app', 'customer', 1, 'customer'],
  ['invoice', 'Invoice', [], 'Invoices', 'custmoney', '', '', '', 'invoice', 'customer', 1, 'customer'],
  ['estimate', 'Estimate', ['Proposal', 'Estimate-Proposal', 'Estimate Proposal'], 'Contracts', 'custmoney', '', '', '', 'proposal', 'customer', 0, 'customer'],
  ['scope', 'Scope of Work', ['SOW'], 'Contracts', 'customer', '', '', '', 'scope', 'customer', 0, 'customer'],
  ['sub_scope', 'Sub Scope', ['Sub Scope of Work'], 'Sub Docs', 'subs', 'subscope', '', '', 'scope', 'sub', 0, 'sub'],
  ['sub_invoice', 'Sub Invoice', [], 'Sub Docs', 'never', 'submoney', '', '', 'invoice', 'office', 1, 'sub'],
  ['sub_pay_app', 'Sub Pay App', ['Sub Pay Application'], 'Sub Docs', 'never', 'submoney', '', '', 'pay_app', 'office', 1, 'sub'],
  ['sub_lien', 'Sub Lien Waiver', [], 'Lien Waivers', 'never', 'submoney', '', '', 'lien', 'sub', 1, 'sub'],
  ['lien', 'Lien Waiver', ['Lien Waiver (ours)', 'Our Lien Waiver'], 'Lien Waivers', 'custmoney', '', '', '', 'lien', 'customer', 1, 'customer'],
  ['sub_contract', 'Sub Contract', ['Sub Agreement', 'Subcontract'], 'Sub Docs', 'never', 'submoney', '', '', 'sub_agreement', 'sub', 0, 'sub'],
  ['sub_quote', 'Sub Quote', ['Sub Bid'], 'Bid Responses', 'never', 'submoney', '', '', 'other', 'office', 0, 'sub'],
  ['po', 'PO', ['Purchase Order'], 'Sub Docs', 'never', 'submoney', '', '', 'other', 'office', 1, 'sub'],
  ['certpay', 'Certified Payroll', ['WH-347'], 'Certified Payroll', 'customer', 'certpay', '', '', 'other', 'customer', 1, ''],
  ['payroll', 'Payroll', ['Payroll (internal)'], 'Other', 'never', 'payroll', '', '', 'other', 'office', 1, ''],
  ['permit', 'Permit', [], 'Permits', 'customer', '', '', '', 'permit', 'customer', 0, ''],
  ['inspection', 'Inspection', [], 'Permits', 'customer', '', '', '', 'inspection', 'customer', 1, ''],
  ['schedule', 'Schedule', [], 'Other', 'customer', '', '', '', 'schedule', 'customer', 0, ''],   /* the Super variant: 'crm' (below) */
  ['daily_log', 'Daily Log', ['Daily Report'], 'Other', 'crm', '', '', '', 'other', 'office', 1, ''],
  ['photos', 'Photos', ['Photo Report'], 'Photos', 'customer', '', '', '', 'other', 'customer', 1, ''],
  ['plans', 'Plans', ['Drawings'], 'Plans/Drawings', 'customer', '', '', '', 'plans', 'plans', 0, ''],
  ['specs', 'Specs', ['Specifications'], 'Specs', 'customer', '', '', '', 'plans', 'plans', 0, ''],
  ['submittal', 'Submittal', [], 'Specs', 'customer', '', '', '', 'other', 'customer', 0, ''],
  ['rfi', 'RFI', [], 'Other', 'customer', '', '', '', 'other', 'customer', 0, ''],
  ['warranty', 'Warranty', [], 'Warranty Docs', 'customer', '', '', '', 'warranty', 'customer', 0, ''],
  ['closeout', 'Closeout', ['Closeout Package'], 'Warranty Docs', 'customer', '', '', '', 'other', 'customer', 0, ''],
  ['coi', 'COI', ['Certificate of Insurance'], 'Insurance Certs', 'never', '', 'insurance', 'insurance', 'coi', 'office', 0, 'holder'],
  ['w9', 'W-9', ['W9'], 'Insurance Certs', 'never', '', 'tax', 'tax', 'w9', 'office', 0, 'company'],
  ['resume', 'Résumé', ['Resume'], 'Other', 'company', '', 'resume', 'resume', 'other', 'office', 0, 'person'],
  ['co_contract', 'Company Contract', [], 'Other', 'company', '', 'contract', 'overhead', 'other', 'office', 0, 'company'],
  ['license', 'License', ['Licence'], 'Other', 'company', '', 'license', 'licenses', 'other', 'office', 0, 'company'],
  ['policy', 'Policy', ['Handbook'], 'Other', 'company', '', 'policy', 'policies', 'other', 'office', 0, ''],
  ['other', 'Other', [], 'Other', 'crm', '', 'other', 'other', 'other', 'office', 0, '']
];
var TYPES = T.map(function(x){ return { key: x[0], label: x[1], aliases: x[2], cat: x[3], rule: x[4], money: x[5], coCat: x[6], libCat: x[7], post: { kind: x[8], audience: x[9] }, each: !!x[10], party: x[11] }; });
var BYKEY = {}; TYPES.forEach(function(t){ BYKEY[t.key] = t; });
/* the words that name each type, longest first (so "Sub Lien Waiver" before "Lien Waiver", "Certified Payroll" before "Payroll") */
var WORDS = [];
TYPES.forEach(function(t){ [t.label].concat(t.aliases).forEach(function(w){ WORDS.push({ w: fold(w), t: t }); }); });
WORDS.sort(function(a, b){ return b.w.length - a.w.length; });
function typeOf(v){
  if (v && typeof v === 'object' && v.key && BYKEY[v.key]) return BYKEY[v.key];
  var f = fold(v).replace(/[_]+/g, ' ').replace(/\s+/g, ' ');
  if (BYKEY[f.replace(/[\s-]+/g, '_')]) return BYKEY[f.replace(/[\s-]+/g, '_')];
  for (var i = 0; i < WORDS.length; i++) if (WORDS[i].w === f) return WORDS[i].t;
  return null;
}

/* ── the name ── */
var BAD = /[\/\\:*?"<>|\u0000-\u001f]+/g;
function clean(v){ return s(v).replace(BAD, ' ').replace(/\s+[-–—]+\s+/g, ' ').replace(/\s*[–—]\s*/g, '-').replace(/\s+/g, ' ').replace(/^[\s.\-]+|[\s.\-]+$/g, ''); }
function poOf(p){ return p && typeof p === 'object' ? s(p.autoPO || p.po || p.poNumber) : ''; }
/* the short job name: the job's name up to its first " - " (the customer part after it is dropped), without the PO, 3 words / 24 letters at most */
function shortName(p, po){
  var n = typeof p === 'object' && p ? s(p.name || p.title || p.client || p.address) : s(p);
  n = n.split(/\s+[-–—|]\s+|\s*\|\s*/)[0];
  if (po) n = n.replace(new RegExp('^\\s*(?:PO\\s*#?\\s*)?' + po.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b[\\s\\-–—:#]*', 'i'), '');
  n = clean(n).split(' ').slice(0, 3).join(' ');
  if (n.length > 24) n = n.slice(0, 24).replace(/\s+\S*$/, '') || n.slice(0, 24);
  return n;
}
function jobPart(job){
  if (job === 'Company' || (job && typeof job === 'object' && job.company === true)) return 'Company';
  if (typeof job === 'string') { var j = clean(job); return j || 'Company'; }
  if (!job || typeof job !== 'object') return 'Company';
  var po = clean(poOf(job)).replace(/\s+/g, ''), nm = shortName(job, po);
  return clean([po, nm].filter(Boolean).join(' ')) || 'Job';
}
function ymd(v){
  if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
  var t = s(v), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return '';
}
function name(o){
  o = o || {};
  var t = typeOf(o.type) || BYKEY.other;
  var job = jobPart(o.job != null ? o.job : (t.rule === 'company' ? 'Company' : o.project));
  var n = clean(o.n == null ? '' : String(o.n)).replace(/^#\s*/, ''), ref = clean(o.ref || ''), form = clean(o.form || '');
  if (n && !/^[0-9][\w.\-]*$|^[A-Z]$/i.test(n)) { if (!ref && /\d/.test(n)) ref = '#' + n.replace(/\s+/g, ''); n = ''; }   /* "EST-1043" is a reference, not a number */
  var head = t.label + (n ? ' ' + n : '');
  var variant = '';
  if (t.key === 'schedule') variant = /super|crew|field|internal/i.test(s(o.variant || o.audience)) ? 'Super' : 'Customer';
  var party = clean(o.sub || o.party || o.holder || o.person || o.company || (t.party === 'customer' ? '' : o.customer) || '');
  if (/^\d[\w-]*$/.test(ref)) ref = (/sub_invoice|invoice/.test(t.key) ? 'INV ' : t.key === 'po' ? 'PO ' : '#') + ref;
  if (ref && !REF.test(ref)) ref = /\d/.test(ref) ? '#' + ref.replace(/^#\s*/, '').replace(/\s+/g, '') : '';
  if (form && !FORM.test(form)) form = '';
  var ver = s(o.version) ? 'Rev ' + clean(String(o.version)).replace(/^(?:rev(?:ision)?|v)\s*/i, '') : '';
  var d = ymd(o.date) || ymd(new Date(o.now || Date.now()));
  var dseg = t.key === 'certpay' || t.key === 'payroll' ? 'WE ' + d : d;
  var ext = s(o.ext || 'pdf').replace(/^\./, '').toLowerCase() || 'pdf';
  var mid = [variant, party, ref, form, o.signed ? 'SIGNED' : '', ver];
  function build(jb, pt){ return [jb, head].concat([mid[0], pt, mid[2], mid[3], mid[4], mid[5]]).filter(Boolean).concat([dseg]).join(' - ') + '.' + ext; }
  var out = build(job, party);
  if (out.length > 120 && party.length > 40) out = build(job, party = party.slice(0, 40).replace(/\s+\S*$/, ''));
  if (out.length > 120) { var jb = job.split(' '); out = build(jb[0] + (jb.length > 1 ? ' ' + jb.slice(1).join(' ').slice(0, 12).trim() : ''), party); }
  if (out.length > 120) out = build(job.split(' ')[0], party.slice(0, Math.max(8, 120 - (out.length - party.length))).trim());
  return out;
}

/* ── the parse (exact: only a name made this way counts) ── */
var DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
var REF = /^(?:inv|po|co|wo|no\.?|#)\s*#?\s*[\w.\-]*\d[\w.\-]*$/i, FORM = /^(?:g70\d)(?:\s+g70\d)*$/i;
function okDate(m){ return m && +m[1] >= 2000 && +m[1] <= 2099 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31; }
function parse(fileName){
  var base = s(fileName).split(/[\/\\]/).pop();
  var ext = (/\.([a-z0-9]{2,5})$/i.exec(base) || [])[1] || '';
  var st = (base.normalize ? base.normalize('NFC') : base).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s*\(\d{1,3}\)\s*$/, '').replace(/\s+copy\s*\d*$/i, '');   /* "… (1).pdf" — a browser's second download */
  if (st.indexOf(' - ') < 0 && /_-_/.test(st)) st = st.replace(/_/g, ' ');   /* a system that turned the spaces into _ */
  var segs = st.split(/\s+-\s+/).map(s);
  if (segs.length < 3 || segs.some(function(x){ return !x; })) return null;
  /* the last part: the date (or "WE <date>") */
  var last = segs[segs.length - 1], we = /^WE\s+(\d{4}-\d{2}-\d{2})$/i.exec(last), dm = DATE.exec(we ? we[1] : last);
  if (!okDate(dm)) return null;
  /* the type */
  var tm = null, seg1 = fold(segs[1]).replace(/\s+/g, ' ');
  for (var i = 0; i < WORDS.length && !tm; i++) {
    var w = WORDS[i].w;
    if (seg1 === w) tm = { t: WORDS[i].t, n: '' };
    else if (seg1.indexOf(w + ' ') === 0) { var rest = segs[1].replace(/\s+/g, ' ').slice(w.length).trim(); if (/^#?\s*[0-9][\w.\-]*$|^#?\s*[A-Z]$/i.test(rest)) tm = { t: WORDS[i].t, n: rest.replace(/^#\s*/, '') }; }
  }
  if (!tm) return null;
  var t = tm.t;
  /* the job (or Company) */
  var j = segs[0], company = /^company$/i.test(j), po = '', jobName = '';
  if (!company) {
    var jm = /^(\S+)(?:\s+(.+))?$/.exec(j);
    if (jm && /\d/.test(jm[1]) && jm[1].length <= 12 && !/^\d{4}-\d{2}-\d{2}$/.test(jm[1])) { po = jm[1]; jobName = s(jm[2]); } else jobName = j;
  }
  var out = { std: true, company: company, po: po, jobName: jobName, job: j, type: t.label, key: t.key, cat: t.cat, rule: t.rule, money: t.money, coCat: t.coCat, libCat: t.libCat,
    post: { kind: t.post.kind, audience: t.post.audience }, n: tm.n, variant: '', party: '', sub: '', ref: '', form: '', signed: false, version: '', date: dm[0], weekEnding: !!we, ext: ext.toLowerCase(), extra: [] };
  segs.slice(2, -1).forEach(function(x){
    var f = low(x);
    if (f === 'signed') out.signed = true;
    else if (/^rev\.?\s*[\w.]+$/i.test(x) && !out.version) out.version = x.replace(/^rev\.?\s*/i, '');
    else if (t.key === 'schedule' && /^(customer|super)$/.test(f) && !out.variant) out.variant = f === 'super' ? 'Super' : 'Customer';
    else if (REF.test(x) && !out.ref) out.ref = x;
    else if (FORM.test(x) && !out.form) out.form = x.toUpperCase();
    else if (!out.party) out.party = x;
    else out.extra.push(x);
  });
  if (t.key === 'schedule') { out.variant = out.variant || 'Customer'; if (out.variant === 'Super') { out.rule = 'crm'; out.post.audience = 'office'; } }
  if (t.party === 'sub') out.sub = out.party;
  /* a company paper filed on a job (a sub's COI / W-9) stays on the job, never a portal; a job type under "Company" is Company → Other */
  if (company && t.rule !== 'company' && t.key !== 'coi' && t.key !== 'w9') { out.rule = 'company'; out.coCat = 'other'; out.libCat = 'other'; }
  if (company && (t.key === 'coi' || t.key === 'w9')) out.rule = 'company';
  if (!company && t.rule === 'company') out.rule = 'crm';   /* "H206 Brinkley - License - …": a job paper, CRM only */
  out.words = idWords(out);
  return out;
}
/* the words that identify the paper (the version groups: same words = versions of one paper; the date counts only when every date is
   its own paper — weekly payroll, daily logs, photos, an invoice without a number) */
function idWords(p){
  var w = [p.type, p.n, p.variant, p.party, p.ref, p.form].join(' ');
  if (BYKEY[p.key] && BYKEY[p.key].each && !s(p.n) && !s(p.ref)) w += ' d' + p.date.replace(/-/g, '');
  return fold(w).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
}
function poNorm(v){ return low(v).replace(/^\s*(?:p\.?\s?o\.?)\s*[#:._-]*\s*/, '').replace(/[^a-z0-9]/g, ''); }
function findJob(p, projects){
  if (!p || p.company) return null;
  var L = (Array.isArray(projects) ? projects : []).filter(function(x){ return x && x.id != null && x.deleted !== true && x._deleted !== true; });
  if (p.po) {
    var k = poNorm(p.po), hit = L.filter(function(x){ return [x.autoPO, x.po, x.poNumber].some(function(v){ return s(v) && poNorm(v) === k; }); });
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) return null;
  }
  var tries = [p.jobName, p.job].map(fold).filter(Boolean);   /* "606 Sample Rd" (a job with no PO) reads as PO 606 + "Sample Rd" — try the whole part too */
  for (var i = 0; i < tries.length; i++) {
    var byName = L.filter(function(x){ return fold(shortName(x, poOf(x))) === tries[i] || (!poOf(x) && fold(jobPart(x)) === tries[i]); });
    if (byName.length === 1) return byName[0];
    if (byName.length > 1) return null;
  }
  return null;
}
/* the plain line a person reads: "standard name: H206 · Change Order 2 · SIGNED" */
function say(p){
  if (!p) return '';
  return 'standard name: ' + [p.company ? 'Company' : (p.po || p.jobName), p.type + (p.n ? ' ' + p.n : ''), p.variant, p.party, p.ref, p.signed ? 'SIGNED' : '', p.version ? 'Rev ' + p.version : ''].filter(Boolean).join(' · ');
}
var RULE_SAY = { customer: 'the customer’s portal', custmoney: 'CRM only until shared (our money paper)', subs: 'the sub portal only', never: 'CRM only — never the customer', crm: 'CRM only', company: '📁 Company documents' };

return { V: 1, TYPES: TYPES, type: typeOf, name: name, gcDocName: name, parse: parse, findJob: findJob, jobPart: jobPart, shortName: shortName, clean: clean, ymd: ymd, say: say, ruleSay: function(r){ return RULE_SAY[r] || ''; } };
});
