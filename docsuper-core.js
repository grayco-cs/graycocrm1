/* docsuper-core.js — patch DOCSUPER (owner 12/11): "archive the old documents and always use the most recent or signed documents if i
   add documents that are the same again, signed is very important always have on their portal the documents they already signed and show
   documents needing signature, sometimes people dont use portal so when i get new documents in i post all the job files at once"
   + (owner 12/11) "certified payroll stuff can be shown to customers, other payroll shouldn't, and other money-paying-to-subs documents,
   no sub scopes with prices etc allowed in portals".

   ONE file for the CRM page (index.html loads /docsuper-core.js → window.GCDocSuper) and the server (netlify/functions/portal.js
   requires it). Pure: no network, no storage, no clock except what is passed.

   SAME DOCUMENT (versions): one job; the file names with the version noise taken out — SUPERSEDED (+ its date) / NEW / REVISED /
   early draft / draft / final / signed / executed / fully executed / copy / (1) / v2 / rev B, the leading "01 ", every date, the job's
   own words (customer / job name / PO: "Phillips", "CDI"), the extension. Two names are the same document when the words left are the
   same, or the shorter one's words are all in the longer one and the shorter one says enough (3+ words, or 2+ with a number:
   "Form 10" ⊂ "Owner Form 10 No Children Present Lead Work"; "Key Dates Schedule" ⊂ "Key Dates Schedule Supers and Subs").

   WHICH ONE IS KEPT: a signed copy always (the CRM's e-sign records / signed flags, "signed" / "executed" in the name, the signed
   contract category); then a name without SUPERSEDED over one with it; then the newest (the date in the name, then the file's
   modified date, then the import order). Another signed copy is never archived (it stays on the portal); an unsigned version NEWER
   than the kept signed one stays beside it (the customer may need to sign it); every other version is ARCHIVED — kept on the job
   ("🗄 Superseded by <name> · <date>"), off every portal, never deleted. A file whose name says SUPERSEDED with nothing newer in the
   drop or on the job is archived too ("marked SUPERSEDED"). A person can pick another one, or "keep all", per group.

   MONEY PAPERS (moneyClass): 'certpay' certified payroll (WH-347, Davis-Bacon, prevailing wage payroll, statement of compliance) — OK
   for the customer's portal · 'payroll' any other payroll / tax paper — never · 'submoney' paying subs (sub invoices / pay apps / lien
   waivers / POs / contracts / scopes with prices / quotes / bids) — never, the portal server refuses it even when ticked · '' other.
   ========================================================================== */
(function(root, factory){ var m = factory(root); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCDocSuper = m; })(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
/* patch DOCNAMES (owner 12/11): a file named by the standard (docname-core.js — "H206 Brinkley - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf")
   is read EXACTLY first — its type gives the money class / the scope rule / the version words — before any of the guessing below */
var DN_ = null;
function DN(){ if (DN_) return DN_; try { DN_ = (typeof module === 'object' && module.exports) ? require('./docname-core.js') : (root && root.GCDocName) || null; } catch (e) { DN_ = null; } return DN_; }
function stdOf(name){ var d = DN(); if (!d || !name) return null; try { return d.parse(name); } catch (e) { return null; } }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
function p2(n){ return (n < 10 ? '0' : '') + n; }
function okD(y, m, d){ return y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31; }
function fmt(iso){ var t = s(iso).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''; return MN[+t.slice(5, 7) - 1] + ' ' + (+t.slice(8, 10)) + ', ' + t.slice(0, 4); }
function stem(name){ return s(name).split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, ''); }

/* every date in a text: { at, len, y, m, d } (y 0 = no year written) */
function datesIn(t){
  t = low(t).replace(/[_]+/g, ' ');
  var out = [], m, rx;
  rx = new RegExp('\\b' + MON + '\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?', 'g');
  while ((m = rx.exec(t))) { var mo = MONS[m[1].slice(0, 3)], d = +m[2], y = m[3] ? +m[3] : 0; if (mo && d >= 1 && d <= 31 && (!y || okD(y, mo, d))) out.push({ at: m.index, len: m[0].length, y: y, m: mo, d: d }); }
  rx = /\b(\d{4})[-.](\d{1,2})[-.](\d{1,2})\b/g;
  while ((m = rx.exec(t))) if (okD(+m[1], +m[2], +m[3])) out.push({ at: m.index, len: m[0].length, y: +m[1], m: +m[2], d: +m[3] });
  rx = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/g;
  while ((m = rx.exec(t))) { var yy = +m[3] < 100 ? 2000 + +m[3] : +m[3]; if (okD(yy, +m[1], +m[2])) out.push({ at: m.index, len: m[0].length, y: yy, m: +m[1], d: +m[2] }); }
  rx = /\b(20\d{2})(\d{2})(\d{2})\b/g;
  while ((m = rx.exec(t))) if (okD(+m[1], +m[2], +m[3])) out.push({ at: m.index, len: m[0].length, y: +m[1], m: +m[2], d: +m[3] });
  return out.sort(function(a, b){ return a.at - b.at; });
}
function iso(x, y){ var yy = x.y || y || 0; return yy ? yy + '-' + p2(x.m) + '-' + p2(x.d) : ''; }

/* SUPERSEDED (old / obsolete / void) at the start, with its own date — or anywhere in the name / folder */
var SUP_HEAD = new RegExp('^\\s*(?:superseded|obsolete|outdated|void(?:ed)?)\\b[\\s_\\-–—:,]*(?:(?:on\\s+)?' + MON + '\\s*\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?|\\d{1,2}[\\/.-]\\d{1,2}(?:[\\/.-]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2})?[\\s_\\-–—:,]*', 'i');
var SUP_ANY = /\bsuperseded\b|\bobsolete\b/i;
function supInfo(name, path){
  var n = stem(name), m = SUP_HEAD.exec(n), folder = s(path).split('/').slice(0, -1).join('/');
  if (m && m[0].length) { var ds = datesIn(m[0]); return { sup: true, rest: n.slice(m[0].length), supDate: ds[0] || null }; }
  return { sup: SUP_ANY.test(n) || SUP_ANY.test(folder.replace(/[_]+/g, ' ')), rest: n, supDate: null };
}
var NOT_SIGNED = /\b(?:un-?\s*signed|unexecuted|to\s+be\s+signed|to\s+sign|for\s+signatures?|not\s+signed|needs?\s+(?:a\s+)?signatures?|signature\s+required|sign\s+here)\b/i;
function signedName(name){ var n = stem(name).replace(/[_]+/g, ' '); return /\b(?:signed|executed|fully\s+executed|counter\s*-?\s*signed|countersigned)\b/i.test(n) && !NOT_SIGNED.test(n); }
/* the date the paper itself carries (not the SUPERSEDED date): the last full date; a date without a year takes the name's other year */
function nameDate(name, path){
  var si = supInfo(name, path), ds = datesIn(si.rest), y = 0;
  ds.forEach(function(x){ if (x.y) y = x.y; });
  for (var i = ds.length - 1; i >= 0; i--) { var v = iso(ds[i], y); if (v) return v; }
  return '';
}

/* the words that name the document */
var NOISE = { superseded: 1, obsolete: 1, outdated: 1, void: 1, voided: 1, new: 1, revised: 1, rev: 1, revision: 1, updated: 1, update: 1, early: 1, draft: 1, drafts: 1, final: 1, signed: 1, executed: 1, fully: 1,
  countersigned: 1, counter: 1, copy: 1, latest: 1, current: 1, unsigned: 1, version: 1, ver: 1, the: 1, and: 1, of: 1, for: 1, a: 1, an: 1, to: 1, grayco: 1, dated: 1, pdf: 1, doc: 1, docx: 1, scan: 1, scanned: 1, clean: 1, redline: 1, redlined: 1, old: 1 };
function jobWords(p){
  var w = {}; p = p || {};
  [p.client, p.customer, p.clientName, p.name, p.po, p.autoPO, p.poNumber].forEach(function(v){
    low(v).replace(/[^a-z0-9]+/g, ' ').split(' ').forEach(function(x){ if (x.length >= 3 && !/^\d+$/.test(x) && !/^(job|the|and|roof|repair|kitchen|bath|house|home|center|building|project|grayco|head|start)$/.test(x)) w[x] = 1; });
    var po = low(v); if (/^[a-z]?\d{3,6}$/.test(po)) w[po] = 1;
  });
  return w;
}
function words(name, jw, path){
  var si = supInfo(name, path), t = low(si.rest).replace(/[_]+/g, ' ');
  var ds = datesIn(t); for (var i = ds.length - 1; i >= 0; i--) t = t.slice(0, ds[i].at) + ' ' + t.slice(ds[i].at + ds[i].len);
  t = t.replace(new RegExp('\\b' + MON + '\\s*\\d{1,2}(?:st|nd|rd|th)?\\b', 'g'), ' ')
    .replace(/\(\s*\d+\s*\)|\bcopy\s*\d*\b|\bv\s*\d+\b|\bver(?:sion)?\s*\d+\b|\brev(?:ision)?\s*[a-z0-9]?\b/g, ' ')
    .replace(/[^a-z0-9#]+/g, ' ').replace(/#/g, ' ');
  var tk = t.split(' ').filter(Boolean), out = [];
  while (tk.length && /^\d{1,3}$/.test(tk[0])) tk.shift();   /* "01 ", "10 " */
  tk.forEach(function(x){ if (NOISE[x] || /^(19|20)\d{2}$/.test(x) || (jw && jw[x])) return; out.push(x); });
  if (!out.length) tk.forEach(function(x){ if (!NOISE[x] && !/^(19|20)\d{2}$/.test(x)) out.push(x); });   /* the job's words were all it had */
  return out;
}
/* the shown name of a group: the file's own words, cleaned */
function label(name, path, jw){
  var si = supInfo(name, path), t = si.rest.replace(/[_]+/g, ' ');
  var ds = datesIn(t); for (var i = ds.length - 1; i >= 0; i--) t = t.slice(0, ds[i].at) + ' ' + t.slice(ds[i].at + ds[i].len);
  t = t.replace(/^\s*\d{1,3}\s+/, '').replace(/\b(?:new|revised|updated|early\s+draft|draft|final|signed|executed|fully\s+executed|copy|latest)\b/gi, ' ').replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\s*[-–—]\s*(?=[-–—]|$)/g, ' ').replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, '').replace(/\s+[-–—]\s+[-–—]\s+/g, ' - ').replace(/\s{2,}/g, ' ');
  t = t.replace(/^\s*\d{1,3}\s+/, '').replace(/^[\s\-–—]+|[\s\-–—]+$/g, '').trim();
  if (jw) {   /* the job's own words at the end or as their own " - " part: "Form 10 Phillips" → "Form 10" */
    var jwOnly = function(seg){ var w = low(seg).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); return w.length && w.every(function(x){ return jw[x]; }); };
    var parts = t.split(/\s+[-–—]\s+/), keep = parts.filter(function(x){ return !jwOnly(x); });
    if (keep.length) t = keep.join(' - ');
    var tw = t.split(' '); while (tw.length > 1 && jw[low(tw[tw.length - 1]).replace(/[^a-z0-9]+/g, '')]) tw.pop(); t = tw.join(' ');
  }
  return t || stem(name);
}
function sameDoc(a, b){
  if (!a.length || !b.length) return false;
  if (a.join(' ') === b.join(' ')) return true;
  var sh = a.length <= b.length ? a : b, lo = sh === a ? b : a, h = {};
  lo.forEach(function(x){ h[x] = 1; });
  if (!sh.every(function(x){ return h[x]; })) return false;
  return sh.length >= 3 || (sh.length >= 2 && sh.some(function(x){ return /\d/.test(x); }));
}
function isPhoto(name){ return /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i.test(s(name)); }

/* patch DOCTRUTH (owner 12/28: every week's payroll is its own paper): a paper of a week, a period or a day is another paper than the one with another date */
var PERIOD = /\b(?:we|week|weekly|payroll|wh ?347|pay ?app\w*|application|invoice|inv|lien|waiver|period|no work|daily|time ?sheets?|statement|receipt)\b/;
function otherPeriod(a, b){ var x = low(stem(a)).replace(/[_\-]+/g, ' '), y = low(stem(b)).replace(/[_\-]+/g, ' '); return (PERIOD.test(x) || PERIOD.test(y)) && !supInfo(a).sup && !supInfo(b).sup && nameDate(a) !== nameDate(b); }
/* items: [{ id, pid, name, path, mtime, order, signed, existing }] (existing: already on the job); opts: { jobWords: pid → words,
   pick: sig → id | '__all', year } → groups [{ sig, pid, label, n, win, lone, chosen, members: [{ id, name, status, signed, sup, date,
   existing, to }] }]. status: 'win' | 'kept' (another signed copy) | 'beside' (newer than the kept signed copy) | 'archive' | 'keep' */
function plan(items, opts){
  opts = opts || {};
  var L = arr(items).filter(function(x){ return s(x.pid) && s(x.name) && !isPhoto(x.name); }).map(function(x, i){
    var jw = opts.jobWords && opts.jobWords[s(x.pid)] || null, si = supInfo(x.name, x.path);
    var mt = typeof x.mtime === 'number' ? (x.mtime > 0 ? new Date(x.mtime).toISOString() : '') : s(x.mtime);
    var nd = nameDate(x.name, x.path), sd = stdOf(x.name);   /* patch DOCNAMES: a standard name's own identity words */
    return { x: x, id: s(x.id), pid: s(x.pid), std: !!sd, w: sd ? sd.words : words(x.name, jw, x.path), sup: si.sup, signed: !!x.signed || signedName(x.name), date: nd, mt: mt, eff: nd || mt.slice(0, 10), order: x.existing ? -1e6 + i : (+x.order || i), existing: !!x.existing };
  });
  var par = L.map(function(_, i){ return i; });
  function root(i){ while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }
  for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) if (L[i].pid === L[j].pid && !otherPeriod(L[i].x.name, L[j].x.name) && (L[i].std && L[j].std ? L[i].w.join(' ') === L[j].w.join(' ') : sameDoc(L[i].w, L[j].w))) par[root(i)] = root(j);   /* patch DOCNAMES: two standard names are one paper only when their identity is the same */
  var G = {}, order = [];
  L.forEach(function(e, k){ var r = root(k); if (!G[r]) { G[r] = []; order.push(r); } G[r].push(e); });
  function better(a, b){   /* a before b? */
    if (a.signed !== b.signed) return a.signed;
    if (a.sup !== b.sup) return !a.sup;
    if (a.eff !== b.eff) return a.eff > b.eff;
    if (a.mt !== b.mt) return a.mt > b.mt;
    return a.order > b.order;
  }
  var out = [];
  order.forEach(function(r){
    var g = G[r];
    if (!g.some(function(e){ return !e.existing; })) return;                       /* nothing new: the job's files stay as they are */
    var lone = g.length === 1;
    if (lone && !(g[0].sup && !g[0].signed)) return;                              /* one file, nothing to do */
    var sorted = g.slice().sort(function(a, b){ return better(a, b) ? -1 : better(b, a) ? 1 : 0; });
    var sig = g[0].pid + '|' + g.map(function(e){ return e.id; }).sort().join(',');
    var pk = opts.pick && opts.pick[sig], chosen = !!pk;
    var win = lone ? null : sorted[0];
    if (pk && pk !== '__all') { var f = g.filter(function(e){ return e.id === pk; })[0]; if (f) win = f; else chosen = false; }
    var members = sorted.map(function(e){
      var st;
      if (pk === '__all') st = 'keep';
      else if (lone) st = 'archive';
      else if (e === win) st = 'win';
      else if (e.signed) st = 'kept';
      else if (win.signed && !e.sup && e.eff && win.eff && e.eff > win.eff) st = 'beside';
      else st = 'archive';
      return { id: e.id, name: e.x.name, status: st, signed: e.signed, sup: e.sup, date: e.date, eff: e.eff, existing: e.existing, to: st === 'archive' && win ? win.id : '' };
    });
    var lb = g.map(function(e){ return label(e.x.name, e.x.path, opts.jobWords && opts.jobWords[e.pid]); }).sort(function(a, b){ return a.length - b.length; })[0];
    out.push({ sig: sig, pid: g[0].pid, label: lb, n: g.length, lone: lone, chosen: chosen, all: pk === '__all', win: win ? win.id : '', winName: win ? win.x.name : '', winWhy: win ? (win.signed ? 'signed' : win.sup ? 'every version says SUPERSEDED — the newest' : win.date ? 'newest: ' + fmt(win.date) : 'newest') : '', members: members });
  });
  return out;
}
/* the line a person reads */
function say(g){
  if (!g) return '';
  if (g.all) return g.n + ' files that look like “' + g.label + '” → keeping all of them (not versions)';
  if (g.lone) return '“' + g.members[0].name + '” says SUPERSEDED and nothing newer is here → archived (kept on the job, off the portal)';
  var t = g.n + ' versions of “' + g.label + '” → keeping “' + g.winName + '” (' + (g.chosen ? 'picked by you' : g.winWhy) + ')';
  var a = g.members.filter(function(m){ return m.status === 'archive'; }).length, b = g.members.filter(function(m){ return m.status === 'beside'; }).length, k = g.members.filter(function(m){ return m.status === 'kept'; }).length;
  var tail = [];
  if (a) tail.push(a + ' archived');
  if (k) tail.push(k + ' other signed cop' + (k === 1 ? 'y stays' : 'ies stay'));
  if (b) tail.push(b + ' newer unsigned version' + (b === 1 ? ' stays' : 's stay') + ' beside it (to be signed)');
  return t + (tail.length ? ' · ' + tail.join(' · ') : '');
}

/* the record */
function isArchived(rec){ return !!rec && rec.docArchived === true && rec.deleted !== true; }
function archLine(rec){
  if (!isArchived(rec)) return '';
  var at = fmt(rec.archivedAt);
  if (s(rec.signedReplacedBy)) return '🗄 Replaced by signed copy' + (fmt(rec.signedReplacedAt || rec.archivedAt) ? ' on ' + fmt(rec.signedReplacedAt || rec.archivedAt) : '') + (s(rec.supersededByName) ? ' · ' + s(rec.supersededByName) : '');   /* patch SIGNEDREP */
  if (s(rec.supersededByName)) return '🗄 Superseded by ' + s(rec.supersededByName) + (at ? ' · ' + at : '');
  return '🗄 Archived' + (s(rec.archivedWhy) ? ' (' + s(rec.archivedWhy) + ')' : '') + (at ? ' · ' + at : '');
}
function archive(rec, o){
  o = o || {};
  var r = Object.assign({}, rec, { docArchived: true, archivedAt: s(o.at), archivedBy: s(o.by), archivedWhy: s(o.why) || (s(o.toName) ? 'superseded' : 'marked SUPERSEDED'),
    supersededBy: s(o.to), supersededByName: s(o.toName), updatedAt: s(o.at) || rec.updatedAt });
  return r;
}
function restore(rec, o){
  o = o || {};
  /* docArchived false is what counts (the portal rule, the lists); supersededBy / supersededByName stay as the history of what it was */
  /* patch SIGNEDREP: a paper its signed twin replaced, restored by a person, stays current for good (never replaced again) */
  return Object.assign({}, rec, { docArchived: false, restoredAt: s(o.at), restoredBy: s(o.by), updatedAt: s(o.at) || rec.updatedAt }, s(rec.signedReplacedBy) ? { signedTwinKeep: true } : {});
}

/* money papers */
var CERT = /certified\s*-?\s*payrolls?|\bwh\s*-?\s*347\b|davis\s*-?\s*bacon|prevailing\s*-?\s*wage\s*(?:payroll|report|certification|certificate|cert)s?|statement\s+of\s+compliance/;
var PAY = /payroll|pay\s*-?\s*stubs?|pay\s*-?\s*checks?\s*stubs?|\bw\s*-?\s*[24]s?\b|(?:form|irs)\s*941\b|\b941\s*-?\s*(?:x|form|quarterly|report)\b|\bi\s*-\s*9\b|\bform\s*i\s*-?\s*9\b|time\s*-?\s*sheets?|time\s*-?\s*cards?|pay\s*-?\s*rates?|wage\s*rates?|\b1099s?\b|tax\s*returns?|commissions?/;
var SUBM = /\bsubs?\b|\bsub'?s\b|\bsub\s*-\s*(?!total)|subcontract|sub-contract|sub\s*-?\s*agreements?|trade\s*partners?/;
var SUB_HARD = /subcontract(?!or)|sub-?contract(?!or)\b|\bsub\s*-?\s*agreements?\b|\bsub\s*(?:pay\s*-?\s*app|invoice|po)s?\b/;
var MONEYW = /invoices?|\binv\b|pay\s*-?\s*apps?|pay\s*applications?|payments?|\bpaid\b|\bpay\b|\blien|waivers?|\bpos?\b|purchase\s*orders?|\bcontracts?\b|\bagreements?\b|scopes?|quotes?|\bbids?\b|proposals?|\bprices?\b|pricing|\$|amounts?|\bchecks?\b|\bdraws?\b|retainage|\bcosts?\b|\bbilling\b|\bstatements?\b/;
/* patch SCOPERULE (owner 12/11): "a sub scope with subs' names is for subs, and a scope without sub names is for the portals for
   customers". A scope of work that names one of our subs / suppliers (the CRM's Subs + Vendors lists — bid-site sub accounts are merged
   into Subs — and the job's own subs; a "Subcontractor:" / "Sub:" label; a sub's letterhead in the text the reader already has) →
   'subscope': the sub portal only (shareSubs, hideFromCustomer), never the customer's. A scope that names no sub is an ordinary customer
   paper (allowed on the customer portal). A sub paper with money on it (quote / bid / price / $ / invoice / pay app / lien waiver / PO /
   subcontract) stays 'submoney' — never the customer. opts: { subs: [names], text: the paper's words when already read }. */
var SCOPE = /\bscopes?\b|\bsow\b|statement\s+of\s+work/;
var SCOPE_G = /\bscopes?\s+of\s+(?:the\s+)?work\b|\bscopes?\b|\bsow\b|statement\s+of\s+work/g;
var SUB_LABEL = /\b(?:sub\s*-?\s*contractor|sub|trade\s+partner)\s*(?:name)?\s*[:#]\s*\S/i;
var PRICE_TX = /\$\s?\d|\b\d{1,3}(?:,\d{3})+(?:\.\d{2})?\b|\b(?:total|price|amount|lump\s+sum)\s*[:=]/i;
var NM_DROP = /\b(?:llc|l\s?l\s?c|inc|incorporated|co|corp|corporation|company|companies|ltd|limited|lp|llp|pllc|pc|the|and|of|dba|enterprises?|group)\b/g;
var NM_GENERIC = { drywall: 1, roofing: 1, roof: 1, roofs: 1, painting: 1, paint: 1, construction: 1, contractors: 1, contractor: 1, contracting: 1, services: 1, service: 1, electric: 1, electrical: 1,
  plumbing: 1, heating: 1, air: 1, cooling: 1, hvac: 1, flooring: 1, floors: 1, concrete: 1, masonry: 1, insulation: 1, glass: 1, doors: 1, windows: 1, cabinets: 1, cabinet: 1, home: 1, homes: 1, building: 1,
  builders: 1, supply: 1, supplies: 1, solutions: 1, pros: 1, pro: 1, works: 1, inc: 1, south: 1, north: 1, east: 1, west: 1, mid: 1, scope: 1, work: 1, sub: 1, subs: 1, job: 1, new: 1, best: 1, quality: 1,
  general: 1, custom: 1, design: 1, restoration: 1, remodeling: 1, renovations: 1, framing: 1, siding: 1, gutters: 1, landscaping: 1, lawn: 1, fence: 1, fencing: 1, tile: 1, stone: 1, steel: 1, metal: 1,
  plan: 1, plans: 1, final: 1, owner: 1, portal: 1, show: 1, folder: 1, document: 1, documents: 1, grayco: 1 };
function nmCore(v){ return low(v).replace(/\.(?:pdf|docx?|xlsx?|csv|txt|rtf|jpe?g|png|heic|tiff?|zip|msg|eml|pages|numbers)\b/g, ' ').replace(/&/g, ' and ').replace(/[.'’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(NM_DROP, ' ').replace(/\s+/g, ' ').trim(); }
function nmOk(c){
  if (!c || /grayco/.test(c)) return false;
  var w = c.split(' ');
  if (w.length === 1) return w[0].length >= 5 && !NM_GENERIC[w[0]] && !/^\d+$/.test(w[0]);
  return w.some(function(x){ return x.length >= 2 && !NM_GENERIC[x] && !/^\d+$/.test(x); }) && c.length >= 5;
}
/* the sub / supplier names to look for: data { subs, vendors } (+ a job's own subs) */
function subNameList(data, job){
  var out = [], seen = {};
  function add(v){ var n = s(v); if (!n) return; var c = nmCore(n); if (!nmOk(c) || seen[c]) return; seen[c] = 1; out.push(n); }
  data = data || {};
  arr(data.subs).concat(arr(data.vendors)).forEach(function(r){ if (r.deleted === true) return; add(r.company); add(r.companyName); add(r.name); add(r.dba); });
  arr(job && job.subs).forEach(function(r){ add(r.company); add(r.name); add(r.sub); });
  return out;
}
/* the first of the names the text names (whole words, the company endings ignored) → that name, or '' */
function subNamed(text, names){
  var t = ' ' + nmCore(text) + ' ';
  if (t.length < 4) return '';
  var L = Array.isArray(names) ? names : [];
  for (var i = 0; i < L.length; i++) { var c = nmCore(L[i]); if (nmOk(c) && t.indexOf(' ' + c + ' ') > -1) return s(L[i]); }
  return '';
}
/* who a scope is for: { k: 'subscope' | 'custscope' | '', sub: the name it names } (k '' = not a scope, or sub money) */
function scopeFor(name, path, cat, opts){
  opts = opts || {};
  var sd = stdOf(name);   /* patch DOCNAMES: "… - Sub Scope - <sub> - …" → the sub portal; "… - Scope of Work - …" → the customer */
  if (sd) return sd.key === 'sub_scope' ? { k: 'subscope', sub: sd.sub } : sd.key === 'scope' ? { k: 'custscope', sub: '' } : { k: '', sub: '' };
  var t = low([name, path, cat].map(s).join(' | ')).replace(/[_]+/g, ' ');
  if (!SCOPE.test(t)) return { k: '', sub: '' };
  var k = moneyClass(name, path, cat, opts);
  if (k === 'subscope') return { k: k, sub: subNamed([name, path].join(' '), opts.subs) || (opts.text ? subNamed(s(opts.text).slice(0, 20000), opts.subs) : '') };
  return { k: k ? '' : 'custscope', sub: '' };
}
function moneyClass(name, path, cat, opts){
  opts = opts || {};
  var sd = stdOf(name); if (sd) return sd.money;   /* patch DOCNAMES: the standard name's type decides (exact, no guessing) */
  var t = low([name, path, cat].map(s).join(' | ')).replace(/[_]+/g, ' ');
  if (CERT.test(t)) return 'certpay';
  var subCat = /^sub\s*docs?$/i.test(s(cat)) || /^sub\s*scopes?$/i.test(s(cat));
  if (SUB_HARD.test(t)) return 'submoney';
  var tx = s(opts.text).slice(0, 20000);
  var named = !!subNamed([name, path].join(' '), opts.subs) || (tx ? (SUB_LABEL.test(tx) || !!subNamed(tx, opts.subs)) : false);
  var subw = SUBM.test(t) || subCat || named;
  if (subw && SCOPE.test(t)) {   /* patch SCOPERULE: a sub scope — the subs' portal; with prices on it, sub money */
    var rest = t.replace(SCOPE_G, ' ');
    return MONEYW.test(rest) || (tx && PRICE_TX.test(tx)) ? 'submoney' : 'subscope';
  }
  if (subw && MONEYW.test(t)) return 'submoney';
  if (PAY.test(t)) return 'payroll';
  return '';
}
function moneyWhy(k){ return k === 'submoney' ? 'Sub money paperwork — never shown to customers' : k === 'subscope' ? 'A sub’s scope (names the sub) — the sub portal only, never shown to customers' : k === 'payroll' ? 'Payroll / tax paperwork — never shown to customers' : k === 'certpay' ? 'Certified payroll — OK for the customer’s portal' : ''; }
/* the portal server: never on a customer's portal, whatever the box says (opts: { subs: names } — patch SCOPERULE) */
function custNever(rec, opts){
  rec = rec || {};
  if (rec.subMoney === true) return 'submoney';
  if (rec.scopeFor === 'subs') return 'subscope';   /* patch SCOPERULE: stamped when it was filed */
  var k = moneyClass(rec.name || rec.title, rec.zipPath, rec.cat, opts);
  return k === 'submoney' || k === 'payroll' || k === 'subscope' ? k : '';
}

return { V: 1, datesIn: datesIn, nameDate: nameDate, supInfo: supInfo, signedName: signedName, words: words, label: label, sameDoc: sameDoc, jobWords: jobWords, plan: plan, otherPeriod: otherPeriod, say: say,
  isArchived: isArchived, archLine: archLine, archive: archive, restore: restore, moneyClass: moneyClass, moneyWhy: moneyWhy, custNever: custNever, fmt: fmt,
  scopeFor: scopeFor, stdOf: stdOf, subNamed: subNamed, subNameList: subNameList, subLabel: function(t){ return SUB_LABEL.test(s(t)); } };
});
