/* portalsec-core.js — patch PORTALFIX3 (owner 12/3, the customer portal's document list):
     "Separate them better: schedule, contracts, scopes etc." · "Mark if signed or not. If it's not needed, don't notify."
     "That document index shouldn't be here at all." · "When documents are signed by customer and GrayCo they are just updated to the
     signed-together version only." · "somewhere to add material colors, PDFs, pamphlets" · "If there is no document for a type, don't
     show it" · "always do a better description … describe the job, PO, address" · "start at 1 obviously".

   ONE file for the CRM page (index.html loads /portalsec-core.js → window.GCPortalSec) and the server (netlify/functions/portal.js
   requires it). Pure: no network, no storage, no clock. Display only — a stored file is never renamed.

     SECTIONS            the built-in sections, in order (✍️ To sign is the portal's own card above them)
     sectionOf(d, cats)  the section key: a person's "Portal section" (d.portalSection: a built-in key or a custom category id) →
                         the kind the CRM read (d.docKind: 📄 Post job files / DOCFILL) → the ZIP folder / category / name words
     sections(cats)      built-ins + the company's customer-visible custom categories (gc_doc_categories, by order) before "Other"
     unsorted(d)         a paper left in "📂 Unsorted" (portalSection 'unsorted') — never in any portal
     isIndex(name)       an index / table of contents / README — never in any portal
     cleanTitle(name)    "GrayCo_08_Asbestos_Abatement_Notice.pdf" → "Asbestos Abatement Notice" (no numbering, no GrayCo_, no .pdf)
     subtitle(p)         "Brinkley - CDI · PO O875 · 123 Main St, Brinkley AR" (a placeholder address like "x" is left out)
     signRank(d)         0 not signed · 1 signed by one side · 2 signed by both (customer + GrayCo / "fully executed")
     execHidden(list)    the ids to hide: an unsigned / one-side copy of a paper whose signed-together version is posted (same paper:
                         docver slot, the signing flow's own link, or the same clean title) — a NEWER different version stays (v2)
     number(items, cats) 1, 2, 3 … across the whole list in display order: section, then date posted, then title — a new paper lands at
                         the end of its section
   ========================================================================== */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCPortalSec = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }

var SECTIONS = [
  { k: 'contract', label: 'Contracts & agreements', icon: '📃' },
  { k: 'proposal', label: 'Proposals & estimates', icon: '📝' },
  { k: 'scope', label: 'Scope of work', icon: '🧾' },
  { k: 'co', label: 'Change orders', icon: '🔁' },
  { k: 'invoice', label: 'Invoices & pay applications', icon: '💵' },
  { k: 'selection', label: 'Material choices & selections', icon: '🎨' },
  { k: 'permit', label: 'Permits & inspections', icon: '🏛' },
  { k: 'safety', label: 'Safety & environmental notices', icon: '⚠️' },
  { k: 'closeout', label: 'Warranties & closeout', icon: '🛡' },
  { k: 'other', label: 'Other', icon: '📄' }
];
var BUILTIN = {}; SECTIONS.forEach(function(x){ BUILTIN[x.k] = x; });
/* the kind the CRM read (docpost.js KINDS, DOCFILL) → the section */
var KIND_SEC = { contract: 'contract', purchase_order: 'contract', addendum: 'contract', sub_agreement: 'contract', proposal: 'proposal', estimate: 'proposal',
  scope: 'scope', work_order: 'scope', plans: 'scope', schedule: 'schedule', change_order: 'co', co: 'co', invoice: 'invoice', pay_app: 'invoice', receipt: 'invoice',
  selection: 'selection', brochure: 'selection', permit: 'permit', inspection: 'permit', safety: 'safety', warranty: 'closeout', lien: 'closeout', closeout: 'closeout',
  claim: 'other', other: '' };
/* the words (ZIP folder, category, file name) → the section; the first that fits */
var WORDS = [
  ['safety', /\b(asbestos|lead|rrp|renovate\s*right|pre\s*renovation|hazard(ous)?|abatement|sds|msds|osha|safety|environmental|mold|radon|silica)\b/],
  ['selection', /\b(selections?|brochures?|pamphlets?|colou?r\s*(chart|card|choices?|samples?)?|swatch(es)?|spec(ification)?\s*sheets?|material\s*(choices?|options?)|finish(es)?\s*(choices?|options?))\b/],
  ['co', /\b(change\s*orders?|c\.?o\.?\s*#?\s*\d+)\b/],
  ['invoice', /\b(invoices?|pay\s*app(lication)?s?|payment\s*applications?|g\s*70[23]|billing|receipts?)\b/],
  ['permit', /\b(permits?|inspections?|certificate\s*of\s*occupancy)\b/],
  ['closeout', /\b(warrant(y|ies)|close\s*-?\s*out|lien\s*(waiver|release)s?|final\s*release|completion\s*certificate|substantial\s*completion|o\s*&\s*m\s*manual)\b/],
  ['schedule', /\b(schedules?|timeline|look\s*-?\s*ahead|calendar|gantt)\b/],   /* never a portal section: isSchedule() keeps it off the list */
  ['scope', /\b(scope(\s*of\s*work)?|work\s*orders?|specifications?|plan\s*sets?|floor\s*plans?|site\s*plans?|construction\s*plans?|drawings?|blue\s*prints?)\b/],
  ['proposal', /\b(proposals?|estimates?|quotes?|bids?)\b/],
  ['contract', /\b(contracts?|agreements?|subcontracts?|purchase\s*orders?|addend(um|a)|notice\s*to\s*proceed|davis\s*-?\s*bacon)\b/]
];
function words(t){ return low(t).replace(/[_]+/g, ' ').replace(/\.(pdf|docx?|xlsx?|jpe?g|png|heic|txt)$/i, ''); }
function cats(list){ return arr(list).filter(function(c){ return s(c.id) && s(c.name); }); }
function sections(catList){
  var cs = cats(catList).filter(function(c){ return c.customerVisible === true && !BUILTIN[s(c.id)] && s(c.id) !== 'unsorted'; })
    .sort(function(a, b){ return (Number(a.order) || 0) - (Number(b.order) || 0) || (low(a.name) < low(b.name) ? -1 : 1); })
    .map(function(c){ return { k: s(c.id), label: s(c.name).slice(0, 60), icon: '📁', custom: true }; });
  return SECTIONS.slice(0, -1).concat(cs, SECTIONS.slice(-1));
}
/* a schedule PDF is read into the real schedule (SCHEDSYNC) and the customer sees "📅 Your job schedule" — never a paper in the list.
   "Schedule of values" (a pay application page), a payment / fee schedule are not schedules. */
var NOT_SCHED = /\b(schedule\s*of\s*values|payment\s*schedule|fee\s*schedule|draw\s*schedule|pay\s*app|g\s*70[23])\b/;
function isSchedule(d){
  d = d || {};
  if (BUILTIN[s(d.portalSection)] && s(d.portalSection) !== 'other') return false;   /* a person put it in a section on purpose */
  var k = low(d.docKind || d.postKind); if (k === 'schedule') return true; if (k && KIND_SEC[k] && k !== 'other') return false;
  var t = words([d.zipPath, d.cat, d.category, d.name || d.title].map(s).join(' '));
  return /\b(schedules?|look\s*-?\s*ahead|gantt)\b/.test(t) && !NOT_SCHED.test(t);
}
function unsorted(d){ return !!d && low(d.portalSection) === 'unsorted'; }
function sectionOf(d, catList){
  d = d || {};
  if (isSchedule(d)) return 'schedule';
  var ov = s(d.portalSection);
  if (ov && BUILTIN[ov]) return ov;
  if (ov && ov !== 'unsorted') { var c = cats(catList).find(function(x){ return s(x.id) === ov; }); if (c) return c.customerVisible === true ? ov : 'other'; }
  var k = low(d.docKind || d.postKind);
  if (k && KIND_SEC[k]) return KIND_SEC[k];
  if (d.kind === 'proposal' || d.kind === 'gdoc') return 'proposal';
  var t = words([d.zipPath, d.cat, d.category, d.name || d.title].map(s).join(' '));
  for (var i = 0; i < WORDS.length; i++) if (WORDS[i][1].test(t)) return WORDS[i][0];
  return 'other';
}
/* "00 Index - Read First.pdf", "Table of Contents", "README.txt", "index.txt" */
function isIndex(name){
  var b = low(s(name).split(/[\\/]/).pop()).replace(/\.(pdf|txt|md|docx?|rtf|html?)$/, '').replace(/[_]+/g, ' ').replace(/^\s*\d{1,3}\s*[-.)]?\s*/, '');
  if (!b) return false;
  return /^(document\s*)?index\b/.test(b) || /^(read\s*-?\s*me|readme)\b/.test(b) || /\btable\s*of\s*contents\b/.test(b) || /^toc\b/.test(b) || /\bread\s*(this\s*)?first\b/.test(b) || /\bfile\s*index\b/.test(b);
}
function cleanTitle(name){
  var t = s(name).split(/[\\/]/).pop();
  t = t.replace(/\.(pdf|docx?|xlsx?|jpe?g|png|heic|webp|txt|rtf)$/i, '');
  t = t.replace(/^(\s*\d{1,3}[\s._-]+)?gray\s*co_+/i, '$1');   /* "GrayCo_…", "08_GrayCo_…" (not "GrayCo Care") */
  t = t.replace(/[_]+/g, ' ');
  t = t.replace(/^\s*\d{1,3}\s*[-.)]?\s+(?=\S)/, '');         /* "08 Asbestos …", "3. Scope" — the portal numbers 1, 2, 3 itself */
  t = t.replace(/^\s*(new|final|updated|revised|latest)\s*[-–—:]\s*/i, '').replace(/^\s*(NEW|FINAL|UPDATED|REVISED)\s+(?=\S)/, '');   /* "NEW - …", "FINAL - …", "NEW …" */
  t = t.replace(/\s+/g, ' ').trim();
  return (t || s(name) || 'Document').slice(0, 120);
}
function placeholderAddr(a){ var t = low(a).replace(/[^a-z0-9]/g, ''); return !t || t.length < 4 || /^(x+|tbd|na|none|unknown|test|address)$/.test(t); }
function shortAddr(a){
  a = s(a).replace(/\s+/g, ' '); if (placeholderAddr(a)) return '';
  var parts = a.split(',').map(s).filter(Boolean);
  if (parts.length >= 3) { var st = parts[parts.length - 1].replace(/\s*\d{5}(-\d{4})?\s*$/, '').trim(); return (parts[0] + ', ' + parts[parts.length - 2] + (st ? ' ' + st : '')).slice(0, 80); }
  if (parts.length === 2) return (parts[0] + ', ' + parts[1].replace(/\s*\d{5}(-\d{4})?\s*$/, '').replace(/,/g, '').trim()).slice(0, 80);
  return a.replace(/\s*\d{5}(-\d{4})?\s*$/, '').slice(0, 80);
}
function subtitle(p){
  p = p || {};
  var po = s(p.po || p.poNumber || p.autoPO);
  return [s(p.name).slice(0, 60), po ? 'PO ' + po.slice(0, 20) : '', shortAddr(p.address || p.jobAddress)].filter(Boolean).join(' · ');
}
/* how signed: 2 both sides (customer + GrayCo, or "fully executed"), 1 one side, 0 not signed */
var EXEC_RE = /\b(fully\s*-?\s*executed|executed|signed\s*by\s*(both|all\s*parties)|counter\s*-?\s*signed)\b/;
var SIGNED_RE = /\bsigned\b/;
/* who signed, from the record or the file name ("… - Signed by CDI") */
function signedWho(d){
  d = d || {}; var by = [];
  if (s(d.signedBy) || d.customerSigned || d.source === 'portal-signature') by.push(s(d.signedBy) && d.source !== 'portal-signature' ? s(d.signedBy).slice(0, 40) : 'customer');
  if (d.gcSigned || d.countersigned || s(d.countersignedAt) || s(d.gcSignedAt)) by.push('GrayCo');
  var m = /\bsigned\s*by\s*([A-Za-z][A-Za-z0-9&.' -]{1,30}?)\s*(?:\.(?:pdf|docx?)|$|[-_(),])/i.exec(s(d.name || d.title).replace(/_/g, ' '));
  if (m && !/^(both|all)/i.test(m[1]) && by.indexOf(m[1].trim()) < 0) by.push(m[1].trim());
  if (!by.length && signRank(d) === 2) by = ['customer', 'GrayCo'];
  return by;
}
function signRank(d){
  d = d || {};
  var n = words(d.name || d.title);
  var cust = !!(s(d.signedBy) || s(d.signedAt) || d.customerSigned || d.source === 'portal-signature');
  var gc = !!(d.gcSigned || d.countersigned || s(d.countersignedAt) || s(d.gcSignedAt));
  if (d.executed === true || (cust && gc) || EXEC_RE.test(n)) return 2;
  if (cust || gc || SIGNED_RE.test(n.replace(/\bunsigned\b/g, ''))) return 1;
  return 0;
}
/* the same paper, signed or not: "Contract - Signed by CDI", "Contract (executed)", "Contract" → "contract" */
var NOISE = /\b(fully|executed|counter\s*-?\s*signed|signed|unsigned|by\s+(both|all\s*parties|grayco|gray\s*co|customer|owner|[a-z]{2,5})|copy|final|draft|rev(ision)?\s*[a-z0-9]?|v\s*\d+|version\s*\d+|for\s*signature|\(\d+\)|\d{4}[-.]\d{2}[-.]\d{2}|\d{1,2}[-.]\d{1,2}[-.]\d{2,4})\b/g;
function paperKey(d){ return low(cleanTitle(d && (d.name || d.title))).replace(/[_\-–—,.()#]+/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').trim(); }
function postedOf(d){ return s(d && (d.uploadedAt || d.uploaded || d.savedAt || d.signedAt || d.date || d.createdAt)); }
/* list: one job's customer-visible docs (projectDocs records). opts.slot(d) → docver's slot key (optional); opts.reqs: the job's sign
   requests (the signing flow's own link: signed copy.signRequestId → request.docRef → the paper it was asked on) */
function execHidden(list, opts){
  opts = opts || {}; list = arr(list);
  var groups = {}, link = {};
  arr(opts.reqs).forEach(function(q){ if (s(q.id) && s(q.docRef)) link[s(q.id)] = s(q.docRef); });
  var byRef = {}; list.forEach(function(d){ if (s(d.ref)) byRef[s(d.ref)] = d; });
  function put(k, d){ if (!k) return; (groups[k] = groups[k] || []).push(d); }
  list.forEach(function(d){
    var k1 = paperKey(d); put('t:' + k1, d);
    var sl = null; try { sl = opts.slot ? opts.slot(d) : null; } catch (e) { sl = null; } if (sl) put('s:' + sl, d);
    var orig = s(d.signRequestId) && link[s(d.signRequestId)] ? byRef[link[s(d.signRequestId)]] : null;
    if (orig) { put('r:' + s(orig.id), orig); put('r:' + s(orig.id), d); }
  });
  var hide = {};
  Object.keys(groups).forEach(function(k){
    var g = groups[k]; if (g.length < 2 || (k === 't:' || k === 's:')) return;
    var top = null;
    g.forEach(function(d){ var r = signRank(d); if (!top || r > top.r || (r === top.r && postedOf(d) > postedOf(top.d))) top = { d: d, r: r }; });
    if (!top || top.r < 1) return;
    /* the docver rule keeps the versions of a paper whose earlier copy was signed; here only copies OLDER than the signed-together
       one (or posted with it) go — a newer, different version stays beside it (v2) */
    g.forEach(function(d){ if (d !== top.d && signRank(d) < top.r && postedOf(d) <= postedOf(top.d)) hide[s(d.id)] = true; });
  });
  return hide;
}
/* 1, 2, 3 … in display order (section, date posted, title); items: [{ section, date, title }] — writes item.n, returns them sorted */
function number(items, catList){
  var order = {}; sections(catList).forEach(function(x, i){ order[x.k] = i; });
  var L = (Array.isArray(items) ? items : []).slice();
  L.sort(function(a, b){
    var sa = order[a.section] != null ? order[a.section] : 999, sb = order[b.section] != null ? order[b.section] : 999;
    if (sa !== sb) return sa - sb;
    var da = s(a.date), db = s(b.date); if (da !== db) return da < db ? -1 : 1;
    var ta = low(a.title), tb = low(b.title); return ta < tb ? -1 : ta > tb ? 1 : 0;
  });
  L.forEach(function(x, i){ x.n = i + 1; });
  return L;
}
/* the shown groups (never an empty one) */
function groups(items, catList){
  var by = {}; (items || []).forEach(function(x){ (by[x.section] = by[x.section] || []).push(x); });
  return sections(catList).filter(function(x){ return by[x.k] && by[x.k].length; }).map(function(x){ return { k: x.k, label: x.label, icon: x.icon, items: by[x.k] }; });
}
return { V: 1, SECTIONS: SECTIONS, KIND_SEC: KIND_SEC, sections: sections, sectionOf: sectionOf, isSchedule: isSchedule, unsorted: unsorted, isIndex: isIndex, cleanTitle: cleanTitle,
  shortAddr: shortAddr, subtitle: subtitle, signRank: signRank, signedWho: signedWho, paperKey: paperKey, execHidden: execHidden, number: number, groups: groups };
});
