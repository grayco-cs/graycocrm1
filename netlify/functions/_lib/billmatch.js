/* netlify/functions/_lib/billmatch.js — patch BILLMATCH (owner 11/24: "bills or invoices need po or address or customer name to
   match expense" · "abc bills have address or pos to match invoices and expenses per job").

   patch QBJOB (owner 12/28): a street address of exactly ONE job, a claim number and the job picked on the line are certain again, and a
   text that names another street / place / town is never this job (see WHAT THE TEXT ITSELF SAYS below); this replaces the part of the
   next paragraph about addresses. The customer's name alone still never decides.

   patch MATCHOK (owner 12/8: "no guessing to match"): ok() is now the ONE certain-match rule (_lib/matchok.js): a bill is placed by
   itself only by its PO / the job's number, or a rule the office approved. A street address or the customer's name (and a one-letter
   spelling difference) is still found and reported in basis().by / .cands, but only as a likely job for the office to approve.

   THE RULE every automatic job finder for a supplier bill / sub invoice / expense follows: it is placed on a job by itself ONLY when the
   bill matches THAT job by
     · its PO   — the job's PO on the bill (the PO field a person / the sub typed, "PO #: X901", or the job's PO token in the text),
     · its street address — house # + street of the job's address (a city only, "Demoville TN", is not a street address), or
     · its customer name — the job's customer named on the bill (all of the name's words), and the bill names no OTHER street.
   Anything else (the job's name words, a memo a matcher "remembers", the sub's only open job, a vendor's history, an amount) is a
   suggestion only: the bill goes to 🧾 Match this invoice / "needs a job" and a person picks. A job a person picked is never moved.

   One file, two homes: the functions require() it; tools/patch_BILLMATCH.py inlines the same text in index.html as
   <script id="gc-patch-billmatch"> (window._gcBillMatch), which the page's finders call. Pure: no I/O, no dependencies. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function nk(t){ return s(t).toLowerCase().replace(/&amp;/g, '&').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function poN(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function lev1(a, b){
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return d + (a.length - i) + (b.length - j) <= 1;
}
function near(a, b){ return a === b || (a.length >= 4 && b.length >= 4 && lev1(a, b)); }   /* "Loche" / "Lonch" Meade = "Loch" Meade (one letter) */

/* ── the bill's own words about its job (never the payee's name: a vendor's letterhead is not the job) ── */
var TEXT_FIELDS = ['desc', 'description', 'memo', 'qbMemo', 'notes', 'title', 'address', 'jobAddress', 'shipTo', 'shipAddress', 'siteAddress', 'deliverTo',
  'customer', 'client', 'clientName', 'qbCust', 'qbProject', 'qbJob', 'job', 'jobRaw', 'project', 'projectName', 'jobName', 'readText', 'poRef', 'klass', 'qbClass'];   /* the PO field: ownPO() (a job finder may have copied the job's PO there) */
function textOf(rec){
  if (rec == null) return '';
  if (typeof rec === 'string') return rec;
  var parts = [];
  TEXT_FIELDS.forEach(function(k){ var v = rec[k]; if (v != null && typeof v !== 'object' && s(v)) parts.push(s(v)); });
  var rd = rec.read && typeof rec.read === 'object' ? rec.read : null;
  if (rd) ['jobAddress', 'po', 'customer'].forEach(function(k){ if (s(rd[k])) parts.push(s(rd[k])); });
  [rec.lines, rec.qbLines].forEach(function(L){ if (Array.isArray(L)) L.slice(0, 60).forEach(function(l){ if (l && typeof l === 'object') ['desc', 'description', 'memo', 'customer', 'cust'].forEach(function(k){ if (s(l[k])) parts.push(s(l[k])); }); }); });
  if (s(rec.text)) parts.push(s(rec.text).slice(0, 20000));
  return parts.join(' \n ');
}

/* ── PO ── */
function jobPOs(p){
  var a = [p && p.autoPO, p && p.po, p && p.poNumber, p && p.jobNumber, p && p.jobNo]; if (p && Array.isArray(p.pos)) a = a.concat(p.pos);
  var out = []; a.forEach(function(x){ var k = poN(x); if (k.length >= 3 && /\d/.test(k) && /[A-Z]|\d{4,}/.test(k) && out.indexOf(k) < 0) out.push(k); });
  return out;
}
var PO_LABEL = /\bP\.?\s?O\.?\s*(?:#|NO\.?|NUM(?:BER)?)?\s*[:#-]?\s*([A-Z]{0,3}-?\d{3,8}[A-Z]?)\b/gi;
/* the PO field counts when the bill carries it itself — not when a job finder copied the job's PO onto it */
function fromQB(rec){ return /quickbooks/i.test(s(rec.source)) || /^QB:/.test(s(rec.qbKey)) || !!s(rec.qbcsvKey) || rec.importedHistory === true; }
function ownPO(rec){ return rec && typeof rec === 'object' && s(rec.po) && !rec.autoLinked && !rec.autoPO && !rec.poFromJob && !fromQB(rec) && !/^view$/i.test(s(rec.po)) ? poN(rec.po) : ''; }   /* a QuickBooks bill has no PO field: its "po" is the job's, copied */
function poHit(text, rec, p){
  var pos = jobPOs(p); if (!pos.length) return '';
  var own = ownPO(rec);
  if (own && pos.indexOf(own) >= 0) return 'label';
  var rp = rec && typeof rec === 'object' ? poN(rec.poRef) : ''; if (rp && pos.indexOf(rp) >= 0) return 'label';
  var t = s(text), m; PO_LABEL.lastIndex = 0;
  while ((m = PO_LABEL.exec(t))) if (pos.indexOf(poN(m[1])) >= 0) return 'label';
  var tok = t.toUpperCase().split(/[^A-Z0-9-]+/).map(poN);
  for (var i = 0; i < pos.length; i++) if (tok.indexOf(pos[i]) >= 0) return 'token';
  return '';
}

/* ── street address ── */
var SKIP = /^(n|s|e|w|ne|nw|se|sw|north|south|east|west|old|new|the|of|at|on|us|state|hwy|highway|mt|mount|saint|st)$/;
var SUF = /^(st|street|rd|road|dr|drive|ln|lane|cv|cove|ave|av|avenue|blvd|boulevard|ct|court|cir|circle|pl|place|pkwy|parkway|way|trl|trail|loop|pike|ter|terrace|hwy|highway|pass|run|sq|square|pt|point|xing|crossing|cres|crescent|row|walk|path|plz|plaza|bnd|bend|hl|hill|hls|hills|holw|hollow)$/;
function isNo(w){ return /^\d{1,6}[a-z]?$/.test(w) && !/^(19|20)\d\d$/.test(w); }
/* a bill / invoice / PO / check number is not a house number ("Invoice #: 702 Rough-in", "QuickBooks bill #881 — …") */
function noNums(text){ return s(text).replace(/#\s*:?\s*[A-Za-z0-9-]+/g, ' ').replace(/\b(?:invoice|inv|bill|order|ref|check|ck|statement|stmt|acct|account|p\.?\s?o|no|num(?:ber)?)\b\.?\s*[:#]?\s*[A-Za-z]{0,3}-?\d[\w-]*/gi, ' '); }
/* every "house # + street word" in a text: "@ 449 E Lawnwood Dr." → { n:'449', st:'lawnwood' } */
function keysIn(text){
  var w = nk(noNums(text)).split(' '), out = [];
  for (var i = 0; i < w.length - 1; i++) {
    if (!isNo(w[i])) continue;
    for (var j = i + 1; j < w.length && j < i + 4; j++) { var x = w[j]; if (/^\d/.test(x)) break; if (SKIP.test(x) && j + 1 < w.length && !/^\d/.test(w[j + 1])) continue; if (x.length >= 3 || SUF.test(w[j + 1] || '')) { out.push({ n: w[i].replace(/[a-z]$/, ''), st: x }); } break; }
  }
  return out;
}
/* a FULL street in a text: house # + street word(s) + Rd / St / Dr … ("418 Maplecrest rd"; never "2 coats", never a ZIP) */
function streetsIn(text){
  var w = nk(noNums(text)).split(' '), out = [];
  for (var i = 0; i < w.length - 2; i++) {
    if (!isNo(w[i])) continue;
    var st = '';
    for (var j = i + 1; j < w.length && j <= i + 4; j++) { var x = w[j]; if (/^\d/.test(x)) break; if (SUF.test(x) && j > i + 1 && (st || SKIP.test(w[j - 1]))) { out.push({ n: w[i].replace(/[a-z]$/, ''), st: st || w[j - 1] }); break; } if (!st && !SKIP.test(x) && x.length >= 3) st = x; }
  }
  return out;
}
/* the job's street on file: its address (first part), else a job named by its address ("1331 Finley RD", "… (601 Pine Ln Drummonds)") */
function jobStreet(p){
  if (!p) return null;
  var a = s(p.address || p.jobAddress || p.addr || p.siteAddress || (p.location && p.location.address)).split(',')[0];
  var k = keysIn(a)[0]; if (k) return k;
  var nm = s(p.name), m = /\(([^)]*\d[^)]*)\)/.exec(nm);
  if (m) { k = keysIn(m[1])[0]; if (k) return k; }
  if (/^\s*\d{1,6}[a-z]?\s+[a-z]/i.test(nm)) { k = keysIn(nm)[0]; if (k) return k; }
  return null;
}
function keyHit(a, b){ return a.n === b.n && (a.st === b.st || near(a.st, b.st)); }
function addrHit(text, p){
  var jk = jobStreet(p); if (!jk) return '';
  var tk = keysIn(text);
  for (var i = 0; i < tk.length; i++) if (keyHit(tk[i], jk)) return jk.n + ' ' + jk.st;
  return '';
}
/* the bill's full street vs the job's: 'same' · 'other' (the job has another street) · 'none' (the job has no street: a city only) · '' (the bill names none) */
function streetVs(text, p){
  var bs = streetsIn(text); if (!bs.length) return '';
  var jk = jobStreet(p); if (!jk) return 'none';
  return bs.some(function(b){ return keyHit(b, jk); }) || addrHit(text, p) ? 'same' : 'other';
}

var MEASURE = /^(yard|yards|yd|yds|ton|tons|sq|sqs|square|squares|ft|feet|foot|lf|sf|lbs|lb|pounds|gal|gallons|hour|hours|hrs|hr|day|days|men|man|pcs|pc|pieces|each|ea|bags|boxes|rolls|sheets|units|unit|bundles|pallets|count|ct|percent|pct|inch|inches|mil|gauge|ga|amp|amps|volt|volts|watt|watts|minutes|mins|weeks|months|year|years|total|due|net|invoice|bill|tax|pm|am)$/;
function looseOther(text, p){
  var tk = keysIn(text).filter(function(k){ return k.n.length >= 3 && !MEASURE.test(k.st); }); if (!tk.length) return false;
  var jk = jobStreet(p); if (!jk) return false;
  return !tk.some(function(k){ return keyHit(k, jk); });
}
/* ── customer name ── */
var C_STOP = /^(llc|inc|co|corp|corporation|company|the|and|of|ltd|lp|llp|pllc|pc|mr|mrs|ms|dr|dba)$/;
var NOT_CUST = /^(office|grayco|gray co|grayco construction|grayco construction services|overhead|n a|na|none|tbd|unknown|customer|client)$/;
function custName(p){ return s(p && (p.client || p.customer || p.clientName || p.qbClient)).replace(/&amp;/g, '&'); }
function custToks(name){ return nk(name).split(' ').filter(function(w){ return w && !C_STOP.test(w); }); }
function custHit(text, rec, p){
  var names = [custName(p)]; if (p && s(p.qbClient) && s(p.qbClient) !== names[0]) names.push(s(p.qbClient));
  var tw = (' ' + nk(text) + ' '), words = tw.trim().split(' ');
  var recC = rec && typeof rec === 'object' ? [rec.customer, rec.client, rec.clientName, s(rec.qbCust).split(':')[0]].map(nk).filter(Boolean) : [];
  for (var i = 0; i < names.length; i++) {
    var n = nk(names[i]); if (!n || NOT_CUST.test(n)) continue;
    if (recC.indexOf(n) >= 0) return s(names[i]);
    var t = custToks(names[i]); if (!t.length) continue;
    if (t.length === 1 && t[0].length < 5) continue;   /* "EAN", "JBS" alone: too short to be sure */
    if (t.every(function(x){ return tw.indexOf(' ' + x + ' ') >= 0 || (x.length >= 5 && words.some(function(w){ return near(w, x); })); })) return s(names[i]);
  }
  return '';
}

/* ════ WHAT THE TEXT ITSELF SAYS ABOUT ITS PLACE (patch QBJOB, owner 12/28: imported customer invoices sat on the wrong job because
   only the customer's name decided, though the memo named another address) ════
   find(rec, jobs)     → the job the text names: a claim number, a street address of exactly one job, or the job picked on the
                         line ("Customer:Job" / a project). certain only when ONE job fits all of them and nothing contradicts it.
   contra(rec, job)    → why this can not be the record's job ('' = nothing against it): another claim #, street, place or town.
   support(rec, job)   → what in the text speaks for this job ('' = only the customer's name, or nothing).
   review(rec, jobs)   → a row for "Invoices that look like they are on the wrong job", or null.
   Read: the memo, the description, the line texts and the line's customer / job / class. Never the vendor's own name or address,
   never the full text of a scanned paper (that carries letterheads), never our own office. A spelling that is close is a hint only. */
var DIRS = { n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw', north: 'n', south: 's', east: 'e', west: 'w' };
var SUFN = { street: 'st', road: 'rd', drive: 'dr', lane: 'ln', cove: 'cv', avenue: 'ave', av: 'ave', boulevard: 'blvd', court: 'ct', circle: 'cir', place: 'pl', parkway: 'pkwy', trail: 'trl', terrace: 'ter', highway: 'hwy', square: 'sq', point: 'pt', crossing: 'xing', crescent: 'cres', plaza: 'plz', bend: 'bnd', hill: 'hl', hollow: 'holw' };
var ROADW = /^(rd|road|street|ave|avenue|blvd|boulevard|ln|lane|cv|cove|pkwy|parkway|pike|hwy|highway|dr)$/;
var WORKW = /^(a|an|and|or|the|of|to|for|in|on|at|from|with|per|by|is|was|are|this|that|new|old|our|your|their|his|her|its|all|both|each|every|same|other|another|second|first|third|main|extra|add|added|additional|remove|removed|removal|replace|replaced|replacement|repair|repairs|repaired|repairing|install|installed|installation|paint|painted|painting|clean|cleaning|cleaned|wash|washing|pressure|service|services|call|demo|demolition|haul|hauling|build|built|work|job|project|site|location|store|branch|office|building|unit|suite|ste|apt|apartment|room|floor|house|home|shop|warehouse|front|back|rear|side|left|right|upper|lower|interior|exterior|inside|outside|door|doors|window|windows|wall|walls|roof|roofs|gutter|gutters|shingle|shingles|column|columns|beam|beams|deck|porch|fence|gate|stairs|steps|floors|flooring|tile|tiles|carpet|vinyl|drywall|sheetrock|insulation|concrete|asphalt|gravel|dirt|sand|brick|bricks|block|blocks|stone|wood|birch|pine|metal|steel|glass|plumbing|electrical|hvac|water|fire|flood|mold|damage|leak|leaks|sink|toilet|toilets|bath|bathroom|bathrooms|kitchen|cabinet|cabinets|counter|light|lights|lighting|outlet|outlets|sign|signs|panel|panels|slab|commercial|residential|material|materials|labor|draw|deposit|final|progress|payment|balance|invoice|estimate|contract|change|order|phase|permit|permits|dumpster|equipment|access|private|driveway|parking|lot|story|stories|coat|coats|bed|beds|car|cars|trees|tree|bushes|bush|holes|hole|spots|spot|areas|area|places|locations|stores|buildings|boards|board|studs|trim|posts|post|wide|long|tall|high|deep|x|by|due|total|plus|incl|including|gallon|sqft|heater|trip|charge|framing|ready|make|crew|guys|night|nights|week|month|tn|ms|ar)$/;
var PLACEW = /^(corporate|corp|leasing|manager|managers|head|home|regional|local|retail|grocery|hardware|convenience|dollar|depot|storage|department|drug|liquor|furniture|current|former|previous|different|separate|multiple|several|various|customer|customers|client|clients|broken|fallen|limb|large|small|big|said|any|one|two|three|downtown|midtown|east|west|north|south|central|bank|gas|station)$/;
var STATEW = { tn: 'TN', ms: 'MS', ar: 'AR', al: 'AL', ky: 'KY', ga: 'GA', mo: 'MO', la: 'LA', tx: 'TX', fl: 'FL', tennessee: 'TN', mississippi: 'MS', arkansas: 'AR' };
/* towns of the area and its states; the second list are also everyday words or people's names: they count only written as a place */
var TOWNS = {}, SOFT = {};
('memphis|bartlett|germantown|collierville|cordova|arlington|millington|piperton|eads|rossville|somerville|munford|atoka|covington|drummonds|la grange|southaven|olive branch|horn lake|hernando|byhalia|holly springs|nesbit|senatobia|tunica|tupelo|batesville|west memphis|jonesboro|osceola|blytheville|forrest city|wynne|little rock|north little rock|nashville|hendersonville|murfreesboro|brentwood|gallatin|clarksville|mount juliet|smyrna|chattanooga|knoxville|dyersburg|union city|brownsville|humboldt|corinth|new albany|pontotoc|booneville|starkville|clarksdale|fayetteville|hot springs|pine bluff|birmingham|huntsville|atlanta|louisville|paducah|johnson city|kingsport|cookeville|hattiesburg|gulfport|biloxi').split('|').forEach(function(t){ TOWNS[t] = 1; });
('franklin|jackson|martin|marion|walls|paris|milan|mason|oxford|lebanon|columbia|savannah|cleveland|moscow|brighton|oakland|lakeland|ripley|conway|greenwood|greenville|spring hill|grenada|bolivar|selmer|henderson|lexington|camden|dickson|manchester|athens|bristol|dover|clinton|madison|meridian|greeneville|tipton').split('|').forEach(function(t){ SOFT[t] = 1; });
var METRO = /^(memphis|bartlett|germantown|collierville|cordova|arlington|millington|lakeland|eads|southaven|olive branch|horn lake|hernando|walls|nesbit|oakland|piperton)$/;   /* the mail town of one street is often written either way here */
var MAILT = /^(memphis|bartlett|cordova)$/;
var PIPE = /^(lead|new lead|prospect|bid|bids|bidding|pre[ _-]?bid|estimate|estimates|estimated|estimating|quote|quoted|quoting|proposal|proposed|submitted|follow[ _-]?up|opportunity|pipeline)$/i;
var DEADJ = /^(lost|dead|cancell?ed|declined|rejected|deleted|void|archived|merged)$/i;
function isPipe(p){ return !!p && PIPE.test(s(p.status)); }
function deadJob(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || !!s(p.mergedInto) || DEADJ.test(s(p.status)); }
function isIncome(r){ return !!r && typeof r === 'object' && (/^(client|customer|client-review|income)$/i.test(s(r.type)) || r.side === 'income' || (!s(r.type) && /^(client|invoice)$/i.test(s(r.kind))) || (!s(r.type) && !!s(r.client) && !s(r.sub || r.vendor || r.payee))); }
/* a store purchase / card charge prints the STORE's street and town: its place never counts against a job, nor decides one */
function isBuy(r){ return !!r && typeof r === 'object' && !isIncome(r) && /^(expense|refund|check|card|receipt|charge)$/i.test(s(r.qbKind) || s(r.kind) || s(r.type)); }
/* customer invoices, bills and everything the accounting import made; other money (cards, receipts, statement lines) keeps its own rule */
function applies(r){ return !!r && typeof r === 'object' && (isIncome(r) || /^(sub|supplier|bill)$/i.test(s(r.type) || s(r.kind)) || fromQB(r)); }
function isAcctJob(p){ return !!p && p.acctJob === true; }
function cap(t){ return s(t).replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); }).replace(/\b(Ne|Nw|Se|Sw)\b/g, function(c){ return c.toUpperCase(); }); }
function esc4re(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
/* a name is not a place: "Franklin Demo Bank" on a line does not say the work is in Franklin */
function dropNames(text, names){
  names.forEach(function(n){ n = s(n); if (n.length < 4) return; var w = n.split(/[^A-Za-z0-9]+/).filter(Boolean).map(esc4re); if (w.length) try { text = text.replace(new RegExp('\\b' + w.join('[^A-Za-z0-9]+') + '\\b', 'gi'), ' | '); } catch (e) {} });
  return text;
}
/* a text → its words, '|' where a comma / a dash / a line ends a thought, 'at' for "@" */
function toks(text){
  var t = s(text).replace(/&amp;/gi, '&').toLowerCase().replace(/['‘’`"]/g, '').replace(/(\d)\s*x\s*(\d)/g, '$1by$2').replace(/@/g, ' at ')
    .replace(/[,;:()\[\]\n\r|\/•]+|\s[-–—]+\s|[–—]/g, ' | ')
    .replace(/([a-z0-9]+)\.(?=\s|$)/g, function(m, w){ return w.length <= 2 || SUF.test(w) || /^(mt|ste|apt|bldg|hwy|co)$/.test(w) ? w + ' ' : w + ' | '; });
  return t.split(' ').map(function(w){ return w === '|' ? w : w.replace(/[^a-z0-9]+/g, ' ').trim(); }).join(' ').split(/\s+/).filter(Boolean);
}
function sufAhead(w, j){ return (SUF.test(w[j + 1] || '') || (/^[a-z]{3,}$/.test(w[j + 1] || '') && SUF.test(w[j + 2] || ''))); }
function townAt(w, i, extra){   /* the longest town that starts at word i → { t, n } */
  for (var n = 3; n >= 1; n--) { var a = w.slice(i, i + n); if (a.length < n || a.indexOf('|') >= 0) continue; if (a[0] === 'mt') a[0] = 'mount'; var t = a.join(' '); if (TOWNS[t] || SOFT[t] || (extra && extra[t])) return { t: t, n: n, soft: !!SOFT[t] && !TOWNS[t] }; }
  return null;
}
/* the places in a text: streets (house # + street), roads named without a number, towns, "… store / branch / location" */
function placesIn(text, opt){
  opt = opt || {};
  var w = toks(opt.addr ? text : noNums(text)), used = {}, X = { streets: [], roads: [], towns: [], spots: [] }, i, j;
  for (i = 0; i < w.length - 1; i++) {
    var m = /^(\d{1,6})[a-z]?$/.exec(w[i]); if (!m || used[i]) continue;
    var words = [], dir = '', mt = false, suf = '', sufw = '', x = '', stop = '', big = m[1].length >= 3 || i === 0 || /^(at|address|\|)$/.test(w[i - 1]);
    for (j = i + 1; j < w.length && words.length < 4; j++) {
      x = w[j];
      if (x === '|') { stop = 'end'; break; }
      if (/^\d+$/.test(x)) { if (/^(highway|hwy)$/.test(w[j - 1])) { words.push('hwy', x); suf = 'hwy'; j++; } break; }
      if (/^\d+(st|nd|rd|th)$/.test(x)) { words.push(x); continue; }
      if (DIRS[x] && j + 1 < w.length && w[j + 1] !== '|') { dir = dir || DIRS[x]; continue; }
      if (/^(mt|mount|saint)$/.test(x) || (x === 'st' && !words.length)) { mt = true; continue; }
      if (/^(us|state|county)$/.test(x) && /^(highway|hwy)$/.test(w[j + 1] || '')) continue;
      if (SUF.test(x) && (words.length || mt) && !SUF.test(w[j + 1] || '')) { suf = SUFN[x] || x; sufw = x; j++; break; }
      if (/^(highway|hwy)$/.test(x)) continue;
      if (MEASURE.test(x) || (WORKW.test(x) && !((big || (m[1].length >= 2 && ROADW.test(w[j + 1] || '') || (m[1].length >= 2 && w[j + 1] === 'st'))) && x.length > 2 && !/^(and|for|the|with|from)$/.test(x) && !words.some(function(z){ return WORKW.test(z); }) && (sufAhead(w, j) || (!words.length && (opt.addr || !!dir)))))) { stop = 'word'; break; }
      if (words.length && townAt(w, j, opt.towns) && !(SUF.test(w[j + 1] || ''))) { stop = 'town'; break; }
      words.push(x);
    }
    if (!words.length) continue;
    if (j >= w.length) stop = 'end';
    var year = /^(19|20)\d\d$/.test(w[i]), cue = i === 0 || /^(at|address|near)$/.test(w[i - 1]) || (w[i - 1] === '|' && opt.addr);
    if (suf && DIRS[w[j]] && !dir) { dir = DIRS[w[j]]; j++; }
    var st = { n: m[1], w: words, aw: sufw ? words.concat(sufw) : words, dir: dir, suf: suf, mt: mt, year: year, raw: w.slice(i, j).join(' '), at: i, to: j };
    st.full = !!suf && m[1].length >= 2 || (!!suf && cue);
    st.loose = !st.full && m[1].length >= 2 && (i > 0 && /^(at|address)$/.test(w[i - 1]));   /* "@ 4924 maple": a street named without its Rd / St */
    st.exactish = st.full || st.loose || mt || !!dir || words.length >= 2 || stop === 'end' || stop === 'town' || opt.addr;
    X.streets.push(st);
    if (st.full || st.loose || opt.addr) for (var u = i; u < j; u++) used[u] = 1;
  }
  for (i = 0; i < w.length; i++) {
    if (used[i] || w[i] === '|') continue;
    /* a town */
    var tn = townAt(w, i, opt.towns);
    if (tn) {
      var nx = w[i + tn.n] || '', pv = w[i - 1] || '|', stt = STATEW[nx] || (nx === '|' && STATEW[w[i + tn.n + 1]]) || '';
      var road = SUF.test(nx) || (!stt && townAt(w, i + tn.n, opt.towns) && SUF.test(w[i + tn.n + townAt(w, i + tn.n, opt.towns).n] || ''));
      if (road && !stt) { for (j = i; j < i + tn.n; j++) used[j] = 2; i += tn.n - 1; }
      else if (!tn.soft || opt.addr || stt || (/^(in|at)$/.test(pv) && tn.t !== 'walls') || used[i - 1] || (/^(store|branch|location|office)$/.test(nx) && tn.t !== 'walls') || (opt.name && pv === '|' && (nx === '|' || !nx))) {
        if (X.towns.indexOf(tn.t) < 0) X.towns.push(tn.t); for (j = i; j < i + tn.n; j++) used[j] = 1; i += tn.n - 1; continue;
      }
    } else if (/^[a-z]{3,}$/.test(w[i]) && !WORKW.test(w[i]) && !SUF.test(w[i]) && (w[i + 1] === '|' || /^[a-z]{3,}$/.test(w[i + 1] || ''))) {   /* "Somewhere, TN 38000" — a town we do not know yet */
      var k = i; while (k - i < 3 && /^[a-z]{3,}$/.test(w[k] || '') && !WORKW.test(w[k])) k++;
      var a2 = w[k] === '|' ? k + 1 : k; if (w[k] === '|' && /^(tn|ms|ar)$/.test(w[a2] || '') && (/^\d{5}$/.test(w[a2 + 1] || '') || a2 + 1 >= w.length || w[a2 + 1] === '|') && (used[i - 1] || i === 0 || w[i - 1] === '|')) { var t2 = w.slice(i, k).join(' '); if (X.towns.indexOf(t2) < 0) X.towns.push(t2); for (j = i; j < k; j++) used[j] = 1; i = k; continue; }
    }
  }
  for (i = 1; i < w.length; i++) {
    /* "@ sample rd location": a road without a house number */
    if (ROADW.test(w[i]) && !used[i]) {
      var b = [], q = i - 1; while (q >= 0 && b.length < 2 && used[q] !== 1 && w[q] !== '|' && !/\d/.test(w[q]) && (!WORKW.test(w[q])) && w[q].length >= 3 && !DIRS[w[q]]) { b.unshift(w[q]); q--; }
      if (b.length && (w[i] !== 'dr' || /^(at|on|in)$/.test(w[q] || ''))) X.roads.push({ w: b, last: b[b.length - 1], raw: b.join(' ') + ' ' + w[i] });
    }
    /* "at the Riverside branch", "Oak Hill store" */
    if (/^(store|branch|location)$/.test(w[i]) && !used[i - 1]) {
      var c2 = [], r = i - 1; while (r >= 0 && c2.length < 3 && w[r] !== '|' && !used[r] && !/\d/.test(w[r]) && !WORKW.test(w[r]) && !PLACEW.test(w[r]) && !SUF.test(w[r]) || (r >= 0 && w[r] === 'mt')) { c2.unshift(w[r]); r--; if (c2.length > 3) break; }
      var cue2 = /^(at|in)$/.test(w[r] || '') || (w[r] === 'the' && /^(at|in)$/.test(w[r - 1] || '')) || c2[0] === 'mt' || c2[0] === 'mount';
      var sw = c2.filter(function(z){ return z !== 'mt' && z !== 'mount' && z.length >= 3; });
      if (cue2 && sw.length) X.spots.push({ w: sw, raw: c2.join(' ') + ' ' + w[i] });
    }
  }
  return X;
}
/* two streets: 'same' · 'near' (a hint: one letter, another Rd / St, another direction) · '' */
function sameSt(a, b){
  if (a.n !== b.n) return '';
  var m = Math.min(a.w.length, b.w.length), eq = m > 0; for (var i = 0; i < m; i++) if (a.w[i] !== b.w[i]) eq = false;
  if (!eq) { var A = a.aw || a.w, B = b.aw || b.w, S0 = A.length <= B.length ? A : B, G0 = S0 === A ? B : A; if (S0.length >= 2 && S0.every(function(z, k){ return z === G0[k]; })) return 'same'; }   /* "310 Oak Hollow" = "310 Oak Hollow Rd" */
  if (eq) {
    if (a.w.length !== b.w.length && a.suf && b.suf) return 'near';
    if (a.suf && b.suf && a.suf !== b.suf) return 'near';
    if (a.dir && b.dir && a.dir !== b.dir) return 'near';
    return a.exactish || a.suf ? 'same' : 'near';
  }
  if (a.w.some(function(x){ return b.w.some(function(y){ return near(x, y); }); }) || near(a.w.join(''), b.w.join(''))) return 'near';
  return '';
}
function stTxt(x){ return cap(x.raw); }
/* one job, read once */
function jobView(p){
  if (!p || typeof p !== 'object') return null;
  var a = s(p.address || p.jobAddress || p.siteAddress || p.addr || (p.location && p.location.address)), c = custName(p);
  var sig = [a, p.city, p.name, c, p.qbClient, p.status, p.acctJob, p.claimNumber, p.claimNo, p.autoPO, p.po].join('\u0001'), v = p.__qbj; if (v && v.sig === sig) return v;
  var A = placesIn(a, { addr: true }), nameT = dropNames(s(p.name), [c, s(p.qbClient)]), N = placesIn(nameT, { name: true }), parts = a.split(',').map(s);
  var towns = A.towns.slice(); if (s(p.city)) { var ct = nk(s(p.city)); if (ct && towns.indexOf(ct) < 0) towns.push(ct); }
  if (!towns.length && parts.length >= 3 && /^[A-Za-z][A-Za-z .]{2,30}$/.test(parts[parts.length - 2])) towns.push(nk(parts[parts.length - 2]));
  N.towns.forEach(function(t){ if (towns.indexOf(t) < 0) towns.push(t); });
  v = { sig: sig, p: p, id: s(p.id), name: s(p.name), nameN: nk(p.name), custN: nk(c), qbN: nk(p.qbClient), streets: A.streets.concat(N.streets.filter(function(x){ return x.full || /^\s*\d/.test(s(p.name)) || /\(\s*\d/.test(s(p.name)); })), towns: towns,
    words: ' ' + nk(a + ' ' + s(p.name)) + ' ', nameW: nk(nameT).split(' ').filter(function(x){ return x.length >= 4 && !WORKW.test(x) && !PLACEW.test(x) && !SUF.test(x) && !/^\d+$/.test(x) && !TOWNS[x]; }),
    claims: [p.claimNumber, p.claimNo, p.claim].map(function(z){ return typeof z === 'object' ? '' : poN(z); }).filter(function(z){ return z.length >= 5 && /\d{4}/.test(z); }), pos: jobPOs(p), pipe: isPipe(p), dead: deadJob(p), acct: isAcctJob(p) };
  try { Object.defineProperty(p, '__qbj', { value: v, enumerable: false, configurable: true, writable: true }); } catch (e) {}
  return v;
}
function jobsNow(opt){ var o = Array.isArray(opt) ? opt : opt && (opt.jobs || opt.projects); if (Array.isArray(o)) return o; var c = root && root._crm; return c && Array.isArray(c.projects) ? c.projects : null; }
var VC = { src: null, n: -1, at: 0, L: [], T: {} };
function views(jobs){
  if (VC.src === jobs && VC.n === jobs.length && Date.now() - VC.at < 2000) return VC;
  var L = [], T = {}; jobs.forEach(function(p){ if (!p || p.id == null) return; var v = jobView(p); if (!v) return; L.push(v); if (!v.dead) v.towns.forEach(function(t){ if (/^[a-z]{4,}( [a-z]+){0,2}$/.test(t) && !SOFT[t] && !WORKW.test(t)) T[t] = 1; }); });
  VC = { src: jobs, n: jobs.length, at: Date.now(), L: L, T: T }; return VC;
}
/* the record's own words */
function descTail(d){ d = s(d); var i = d.indexOf(' — '); if (/^(Sub Invoice:\s*)?(QuickBooks|Imported|Accounting)\b/i.test(d)) return i >= 0 ? d.slice(i + 3) : ''; return d; }
function wordsOf(rec){
  if (rec == null) return { text: '', line: [] };
  if (typeof rec === 'string') return { text: rec, line: [], name: '' };
  var P = [], J = [], add = function(v){ if (v != null && typeof v !== 'object' && s(v) && P.indexOf(s(v)) < 0) P.push(s(v).slice(0, 2000)); }, lj = function(v){ v = s(v); if (v && J.indexOf(v) < 0) J.push(v); };
  add(rec.qbMemo); add(rec.memo); add(descTail(rec.desc)); add(descTail(rec.description)); add(rec.words); add(rec.jobAddress); add(rec.siteAddress); add(rec.shipTo); add(rec.deliverTo);
  [rec.lines, rec.qbLines].forEach(function(L){ if (Array.isArray(L)) L.slice(0, 60).forEach(function(l){ if (!l || typeof l !== 'object') return; add(l.desc); add(l.description); add(l.memo); lj(l.customer); lj(l.cust); lj(l.cls); lj(l.klass); }); });
  lj(rec.qbCust); lj(rec.cust); lj(rec.qbProject); lj(rec.qbJob); lj(rec.qbClass); lj(rec.klass);
  var who = [rec.sub, rec.vendor, rec.payee, rec.vendorName, rec.supplier, rec.client, rec.customer, rec.clientName].concat(J.map(function(x){ return x.split(':')[0]; })).filter(function(x){ return x && typeof x !== 'object'; });
  J.forEach(function(x){ if (x.indexOf(':') > 0) P.push(x.split(':').slice(1).join(' | ')); else if (/^\s*\d{2,6}\s+[a-z]/i.test(x)) P.push(x); });
  return { text: dropNames(P.join(' \n '), who.filter(function(x){ return !/^\s*\d/.test(x); })), raw: P, line: J };
}
var OURSC = null;
function oursSt(){ if (OURSC) return OURSC; var L = null; try { var JM = root && root._gcJobMatch; if (!JM && typeof require === 'function') JM = require('./jobmatch.js'); L = JM && JM.OURS; } catch (e) {} if (!L) return []; OURSC = L.reduce(function(a, x){ return a.concat(placesIn(x, { addr: true }).streets); }, []); return OURSC; }
/* everything the record's text says about its place */
function says(rec, V){
  var W0 = wordsOf(rec), txt = W0.text, claims = [], m, re = /\bclaim\b\s*(?:#|no\.?|number|num)?\s*[:#]?\s*([a-z0-9-]*\d[a-z0-9-]{4,})/gi;
  while ((m = re.exec(txt))) { var c = poN(m[1]); if (c.length >= 5 && claims.indexOf(c) < 0) claims.push(c); }
  var rest = txt.replace(re, ' | '), big = (rest.toUpperCase().match(/[A-Z0-9][A-Z0-9-]{5,}/g) || []).map(poN).filter(function(x){ return (x.match(/\d/g) || []).length >= 5; });
  var P = placesIn(rest, { towns: V && V.T }), ours = oursSt();
  P.streets = P.streets.filter(function(x){ return !ours.some(function(o){ return sameSt(x, o) === 'same'; }); });
  if (isBuy(rec)) { P.towns = []; P.roads = []; P.spots = []; P.streets = P.streets.filter(function(x){ return V && V.L && V.L.some(function(v){ return !v.dead && v.streets.some(function(y){ return sameSt(x, y); }); }); }); }
  return { buy: isBuy(rec), text: txt, raw: W0.raw || [txt], line: W0.line, claims: claims, big: big, P: P, named: P.streets.filter(function(x){ return (x.full || x.loose) && !x.year; }) };
}
function hitIn(S, v){ var r = ''; S.P.streets.some(function(x){ return v.streets.some(function(y){ var h = sameSt(x, y); if (h === 'same') { r = 'same'; return true; } if (h) r = 'near'; return false; }); }); return r; }
function claimHit(S, v){ return v.claims.filter(function(c){ return S.claims.indexOf(c) >= 0 || S.big.indexOf(c) >= 0; })[0] || ''; }
/* the job picked on the line: "Customer:Job" (its last part), or a project whose name is exactly one job's name — never a bare customer */
function lineHits(S, L){
  var out = [];
  S.line.forEach(function(x){
    var parts = x.split(':').map(nk).filter(Boolean), last = parts[parts.length - 1], cu = parts.length > 1 ? parts[0] : ''; if (!last || last.length < 4) return;
    if (!cu && L.some(function(v){ return v.custN === last || v.qbN === last; })) return;
    var h = L.filter(function(v){ return v.nameN && (v.nameN === last || nk(v.p.qbJob) === last); });
    if (cu && h.length) h = h.filter(function(v){ return !v.custN || sameCust(v.custN, cu) || (v.qbN && sameCust(v.qbN, cu)); });
    h.forEach(function(v){ if (out.indexOf(v) < 0) out.push(v); });
  });
  return out;
}
function sameCust(a, b){ a = custToks(a); b = custToks(b); if (!a.length || !b.length) return false; var S0 = a.length <= b.length ? a : b, G = S0 === a ? b : a; return S0.every(function(x){ return G.some(function(y){ return near(x, y); }); }) && (S0.length === G.length || S0.length >= 2 || S0[0].length >= 5); }
function townClash(S, v, stSame){
  var T = S.P.towns; if (!T.length || !v.towns.length) return '';
  if (T.some(function(t){ return v.towns.indexOf(t) >= 0 || v.words.indexOf(' ' + t + ' ') >= 0 || (MAILT.test(t) && v.towns.some(function(x){ return MAILT.test(x); })); })) return '';
  if (stSame && T.some(function(t){ return METRO.test(t); }) && v.towns.some(function(x){ return METRO.test(x); })) return '';
  return 'its text names ' + cap(T[0]) + ', this job is in ' + cap(v.towns[0]);
}
function contraV(S, v, L){
  var ch = claimHit(S, v), i;
  if (!ch && S.claims.length) {
    var oc = L.filter(function(o){ return o !== v && !o.dead && claimHit(S, o); })[0];
    if (oc) return 'its claim number belongs to ' + oc.name; if (v.claims.length) return 'its text names claim ' + S.claims[0] + ', this job is another claim';
  }
  var h = hitIn(S, v);
  if (h !== 'same' && S.P.streets.length) {
    for (i = 0; i < L.length; i++) if (L[i] !== v && !L[i].dead && hitIn(S, L[i]) === 'same' && h !== 'near') return 'its text names ' + stTxt(S.P.streets.filter(function(x){ return L[i].streets.some(function(y){ return sameSt(x, y) === 'same'; }); })[0]) + ', the address of ' + L[i].name;
  }
  if (v.acct) return '';   /* a running account has work at many addresses */
  if (!h && S.named.length && v.streets.length) return 'its text names ' + stTxt(S.named[0]) + ', this job is at ' + stTxt(v.streets[0]);
  if (h !== 'near' && !ch) { var tc = townClash(S, v, h === 'same'); if (tc) return tc; }
  if (!h && !ch && v.streets.length) {
    var off = function(x){ return !x.w.some(function(z){ return v.words.indexOf(' ' + z + ' ') >= 0 || v.words.split(' ').some(function(y){ return near(y, z); }); }); };
    if (S.P.roads.length && S.P.roads.every(function(r){ return off({ w: [r.last] }); })) return 'its text names ' + cap(S.P.roads[0].raw) + ', this job is at ' + stTxt(v.streets[0]);
    if (!S.P.roads.length && S.P.spots.length && S.P.spots.every(off)) return 'its text names the ' + cap(S.P.spots[0].raw).replace(/ (Store|Branch|Location)$/, function(m0){ return m0.toLowerCase(); }) + ', this job is at ' + stTxt(v.streets[0]);
  }
  return '';
}
function supportV(S, rec, v){
  var ch = claimHit(S, v); if (ch) return 'the claim number';
  if (v.pos.length && poHit(S.text, rec, v.p)) return 'the job number';
  var qn = poN(rec && (rec.qbNum || rec.invNum)); if (qn && Array.isArray(v.p.qbInvoiceNums) && v.p.qbInvoiceNums.map(poN).indexOf(qn) >= 0) return 'its invoice number';
  if (hitIn(S, v)) return 'the address';
  if (lineHits(S, [v]).length) return 'the job on the line';
  if (S.P.towns.some(function(t){ return v.towns.indexOf(t) >= 0; })) return 'the town';
  if (S.P.roads.some(function(r){ return v.words.indexOf(' ' + r.last + ' ') >= 0; }) || S.P.spots.some(function(x){ return x.w.some(function(z){ return v.words.indexOf(' ' + z + ' ') >= 0; }); })) return 'the place';
  var tw = ' ' + nk(S.text) + ' ', nh = v.nameW.filter(function(x){ return tw.indexOf(' ' + x + ' ') >= 0; }); if (nh.length) return 'the job name';
  return '';
}
function placeTxt(S){ var a = S.named[0], t = S.P.towns[0], r = S.P.roads[0], sp = S.P.spots[0], x = a ? stTxt(a) : r ? cap(r.raw) : ''; if (!x && sp) x = cap(sp.raw).replace(/ (Store|Branch|Location)$/, function(m0){ return m0.toLowerCase(); }); if (t && nk(x).indexOf(t) < 0) x = x ? x + ', ' + cap(t) : cap(t); return x; }
/* the work in a memo, without its address: "18 Demo Ave Nashville, TN 37000 - Window replacement" → "Window replacement" */
function workOf(S){
  var out = [];
  S.raw.some(function(t){
    t.split(/[,;|\n@]+|\s[-–—]+\s|[–—]|\bat\b/i).forEach(function(x){
      x = s(x).replace(/^(the|for|on|in|and)\s+/i, '').replace(/[\s.:-]+$/, ''); var P = placesIn(x, { towns: VC.T }), k = nk(x);
      if (!k || k.length < 3 || /^(tn|ms|ar)?\s*\d{0,5}$/.test(k) || /^claim\b/.test(k) || P.streets.some(function(z){ return z.full || z.year && z.suf; }) || P.towns.concat(S.P.towns).some(function(z){ return !k.replace(z, '').replace(/\b(tn|ms|ar|tennessee|mississippi|arkansas)\b|\b\d{5}\b/g, '').trim(); }) || (P.roads.length && k.split(' ').length <= 3) || /\b(store|branch|location)$/.test(k) && k.split(' ').length <= 4 || /^\d+( [a-z]+){1,2}$/.test(k)) return;
      if (P.towns.length) x = s(x.replace(new RegExp('\\s*\\b(in|at)?\\s*' + esc4re(P.towns[0]) + '\\s*$', 'i'), '')); if (x && out.indexOf(x) < 0) out.push(x);
    });
    return out.length > 0;
  });
  var w = out.join(' ').replace(/\s+/g, ' ').trim(); return w ? w.charAt(0).toUpperCase() + w.slice(1, 120) : '';
}
function find(rec, opt){
  var jobs = jobsNow(opt), r = { pid: '', certain: false, how: '', why: '', noJobAt: '', place: '', town: '', work: '', cands: [] }; if (!jobs || rec == null) return r;
  var V = views(jobs), S = opt && opt.S || says(rec, V), inc = isIncome(rec), L = V.L.filter(function(v){ return !v.dead; });
  r.place = placeTxt(S); r.town = S.P.towns[0] || ''; r.work = workOf(S);
  var sets = [], c = L.filter(function(v){ return claimHit(S, v); }); if (c.length) sets.push({ how: 'claim', L: c });
  var many = false, near0 = [], named0 = [];
  S.P.streets.forEach(function(x){ var h = L.filter(function(v){ return v.streets.some(function(y){ return sameSt(x, y) === 'same'; }); }); if (h.length) sets.push({ how: 'address', L: h, x: x }); else if ((x.full || x.loose) && !x.year) many = true; if (!h.length) L.forEach(function(v){ if (v.streets.some(function(y){ return sameSt(x, y) === 'near'; })) near0.push(v); else if (!v.streets.length && !(inc && v.pipe) && x.w.join('').length >= 4 && x.w.every(function(z){ return !WORKW.test(z) && (' ' + v.nameN + ' ').indexOf(' ' + z + ' ') >= 0; })) named0.push(v); }); });
  var lh = lineHits(S, L); if (lh.length) sets.push({ how: 'linejob', L: lh });
  var add = function(v, why, score, how){ if (!r.cands.some(function(k){ return k.pid === v.id; })) r.cands.push({ pid: v.id, name: v.name, why: why + (v.pipe && inc ? ' (still a pipeline job)' : ''), score: score, how: how }); };
  var WHY = { claim: 'the claim number', address: 'the address', linejob: 'the job picked on the line' };
  if (sets.length) {
    var both = sets.reduce(function(a, x){ return a == null ? x.L.slice() : a.filter(function(v){ return x.L.indexOf(v) >= 0; }); }, null), v = both[0];
    var bad = both.length === 1 ? contraV(S, v, L) : '';
    if (both.length === 1 && !bad && !many && !(S.buy && sets.every(function(x){ return x.how === 'address'; })) && !(inc && v.pipe) && !(v.acct && sets.every(function(x){ return x.how !== 'linejob'; }))) { r.pid = v.id; r.certain = true; r.how = sets[0].how; r.why = WHY[sets[0].how] + (sets[0].x ? ' ' + stTxt(sets[0].x) : '') + ' is this job\'s'; }
    else r.why = both.length === 1 ? (bad || (S.buy ? 'an address on a purchase is a hint only' : inc && v.pipe ? 'the job it names, ' + v.name + ', is still a pipeline job' : many ? 'its text names more than one address' : 'it names the running account')) : both.length ? both.length + ' jobs fit ' + WHY[sets[0].how] : 'its text names two different jobs';
    sets.forEach(function(x){ x.L.forEach(function(k){ add(k, WHY[x.how] + ' is on it', x.how === 'claim' ? 96 : 95, x.how); }); });
  }
  named0.forEach(function(k){ add(k, 'its name names this place (it has no street yet)', 60, 'place'); });
  near0.forEach(function(k){ add(k, 'an address close to this one is on it', 45, 'address-near'); });
  if (!r.certain && r.place && !sets.length && !near0.length && !named0.length) { r.noJobAt = r.place; r.why = 'no job is at ' + r.place; }
  return r;
}
function contra(rec, p, opt){ try { var jobs = jobsNow(opt); if (!p || rec == null) return ''; var V = views(jobs || [p]), v = jobView(p); return contraV(says(rec, V), v, V.L); } catch (e) { return ''; } }
function support(rec, p, opt){ try { var jobs = jobsNow(opt); return p && rec ? supportV(says(rec, views(jobs || [p])), typeof rec === 'object' ? rec : null, jobView(p)) : ''; } catch (e) { return ''; } }
/* may the machine put this record on this job? '' = yes, else why not (the owner's rules 3 and 4) */
function blocked(rec, p, opt){ if (!p || !applies(rec)) return ''; if (isIncome(rec) && isPipe(p)) return 'this is still a pipeline job (' + s(p.status) + '): a past or paid invoice does not go on it by itself'; return contra(rec, p, opt); }
function imported(r){ return !!r && (fromQB(r) || !!s(r.qbNum) && !!s(r.importId)); }
/* a row for the read-only list, or null: { rec, pid, job, kind: 'place' | 'pipeline' | 'name', why, prop: { pid | acct, name, why }, noJobAt } */
function review(rec, opt){
  opt = opt || {}; var jobs = jobsNow(opt); if (!rec || !jobs || !s(rec.pid) || rec.deleted || !imported(rec) || /^(void|voided|deleted|archived|denied|rejected|cancell?ed)$/i.test(s(rec.status)) || s(rec.subInvId)) return null;
  if (placedByPerson(rec) || /picked by/i.test(s(rec.linkedBy)) || (opt.person && opt.person(rec))) return null;
  var V = views(jobs), v = null; V.L.some(function(x){ if (x.id === s(rec.pid)) { v = x; return true; } return false; }); if (!v || (v.acct && s(rec.woId))) return null;
  var S = says(rec, V), inc = isIncome(rec), bad = contraV(S, v, V.L), kind = bad ? 'place' : '', why = bad;
  if (!kind && inc && v.pipe) { kind = 'pipeline'; why = 'this job is still in the pipeline (' + s(v.p.status) + ')'; }
  if (!kind && !v.acct && !supportV(S, rec, v) && (inc || /customer/i.test(s(rec.linkedBy) + ' ' + s(rec.matchWhy)))) { kind = 'name'; why = nk(S.text) ? 'only the customer\'s name put it here, its text names nothing of this job' : 'only the customer\'s name put it here, it has no memo'; }
  if (!kind) return null;
  var f = find(rec, { jobs: jobs, S: S }), out = { rec: rec, id: s(rec.id), pid: v.id, job: v.name, kind: kind, why: why, place: f.place, town: f.town, work: f.work, noJobAt: '', prop: null, cands: f.cands.filter(function(c){ return c.pid !== v.id; }) };
  if (f.certain && f.pid !== v.id) out.prop = { pid: f.pid, name: V.L.filter(function(x){ return x.id === f.pid; })[0].name, why: f.why };
  else if (!f.certain) { out.noJobAt = f.noJobAt; var ac = acctOf(rec, V, v); if (ac && (f.noJobAt || (kind === 'place' && f.place && !f.cands.length))) out.prop = { acct: ac.id, name: ac.name, why: 'This customer has a running account', place: f.place, work: f.work }; }
  if (kind === 'name' && !out.prop && f.certain) return null;
  return out;
}
/* the customer's running account (the CRM's own marking on the job), when there is exactly one */
function acctOf(rec, V, cur){
  var c = nk(rec.client || rec.customer || s(rec.qbCust).split(':')[0] || (cur && cur.custN)); if (!isIncome(rec)) c = nk(s(rec.qbCust).split(':')[0]) || (cur ? cur.custN : ''); if (!c && cur) c = cur.custN;
  var h = V.L.filter(function(v){ return v.acct && !v.dead && (v.custN && sameCust(v.custN, c) || v.qbN && sameCust(v.qbN, c)); }); return h.length === 1 ? h[0] : null;
}
function accountFor(rec, opt){ var jobs = jobsNow(opt); if (!jobs || !rec) return null; var v = acctOf(rec, views(jobs), null); return v ? v.p : null; }
/* the customer's own live jobs: suggestions only, whatever their number */
function custJobs(rec, opt){
  var jobs = jobsNow(opt), c = nk(rec && (rec.client || rec.customer || s(rec.qbCust || rec.cust).split(':')[0])); if (!jobs || !c || NOT_CUST.test(c)) return [];
  var S = says(rec, views(jobs)), L = VC.L; return L.filter(function(v){ return !v.dead && ((v.custN && sameCust(v.custN, c)) || (v.qbN && sameCust(v.qbN, c))); }).map(function(v){ var bad = contraV(S, v, L); return { pid: v.id, name: v.name, why: bad ? 'the same customer, but ' + bad : 'the same customer' + (v.pipe ? ' (still a pipeline job)' : ''), score: bad ? 20 : v.pipe ? 30 : 40, how: 'customer' }; }).sort(function(a, b){ return b.score - a.score; });
}
var PLACE = { find: find, contra: contra, support: support, blocked: blocked, review: review, applies: applies, placesIn: placesIn, wordsOf: wordsOf, isPipe: isPipe, isIncome: isIncome, imported: imported, accountFor: accountFor, custJobs: custJobs, workOf: function(rec, opt){ return workOf(says(rec, views(jobsNow(opt) || []))); } };

/* ════ THE GATE: which of PO / street address / customer name ties this bill to this job ════
   → { ok, by: ['po' | 'address' | 'customer'], why, vs } — ok false: a person picks (🧾 Match this invoice) */
function basis(rec, p, opt){
  var text = typeof rec === 'string' ? rec : textOf(rec); if (opt && s(opt.text)) text += ' \n ' + s(opt.text);
  var r = typeof rec === 'object' && rec ? rec : null;
  var by = [], why = [];
  var vs = streetVs(text, p);
  var ph = poHit(text, r, p);
  if (ph === 'label' || (ph === 'token' && vs !== 'other')) { by.push('po'); why.push('PO ' + jobPOs(p).filter(function(x){ return text.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').indexOf(x) >= 0 || x === ownPO(r) || (r && x === poN(r.poRef)); })[0] || jobPOs(p)[0]); }
  var ah = addrHit(text, p); if (ah) { by.push('address'); why.push('the address ' + ah); }
  /* a customer has many properties: the bill naming ANOTHER house # + street ("2681 Mount Moriah" vs the job's 1700 West Cv) is not this job */
  var ch = custHit(text, r, p); if (ch && vs !== 'other' && !(vs === '' && !ah && looseOther(text, p))) { by.push('customer'); why.push('the customer ' + ch); }
  /* MATCHOK: only the PO / job number (or the office's rule) files it by itself; the address / customer are likely jobs to approve */
  var sure = by.indexOf('po') >= 0, rl = !sure && r ? ruleOk(r, p, opt) : '';
  if (rl) { by.push('rule'); why.push(rl); }
  return { ok: sure || !!rl, certain: sure || !!rl, by: by, cands: by.filter(function(x){ return x === 'address' || x === 'customer'; }),
    why: by.length ? why.join(' · ') + (sure || rl ? '' : ' — a likely job, not certain: the office approves it') : (vs === 'other' ? 'the bill names another street than this job\'s' : 'nothing of this job on the bill (no PO, street address or customer name)'), vs: vs };
}
/* a rule the office approved ("remember this": vendor + words on it → this job) — _lib/matchok.js */
function MO(opt){ if (opt && opt.matchOk) return opt.matchOk; if (root && root._gcMatchOk) return root._gcMatchOk; try { return typeof require === 'function' ? require('./matchok.js') : null; } catch (e) { return null; } }
function ruleOk(rec, p, opt){ try { var M = MO(opt); if (!M || !p) return ''; var r = M.ruleFor(rec, opt && opt.rules); return r && s(r.pid) === s(p.id) ? 'your remembered rule (' + M.ruleText(r) + ')' : ''; } catch (e) { return ''; } }
/* patch QBJOB (owner 12/28): beside the PO and an approved rule, a street address of exactly one job, a claim number or the job picked on
   the line is certain too (when the page's / caller's jobs are known), and a text that names another street, place or town than this
   job's is never this job, whatever else fits. A past or paid customer invoice never goes on a pipeline job by itself. */
function ok(rec, p, opt){
  try {
    if (!p) return false;
    if (blocked(rec, p, opt)) return false;
    if (basis(rec, p, opt).ok) return true;
    if (!applies(rec) || !jobsNow(opt)) return false;
    var f = find(rec, opt); return f.certain && f.pid === s(p.id);
  } catch (e) { return false; }
}
/* a job a person put the bill on (never moved by a finder) */
function placedByPerson(r){
  if (!r || !s(r.pid || r.projectId)) return false;
  return r.pidManual === true || r._matchConfirmed === true || r.humanPid === true || r._linkReviewed === true ||
    /re-?check|person|manual|review|picked/i.test(s(r.linkedBy)) || (!!s(r.matchedBy) && !!s(r.matchedAt) && !r.autoLinked) ||
    (/^(manual|accounting)$/i.test(s(r.source)) && !r.autoLinked && !r.autoMatched);
}
var API = { v: 1, basis: basis, ok: ok, textOf: textOf, jobPOs: jobPOs, poHit: poHit, keysIn: keysIn, streetsIn: streetsIn, jobStreet: jobStreet, addrHit: addrHit, streetVs: streetVs,
  custHit: custHit, custName: custName, placedByPerson: placedByPerson, nk: nk, poN: poN, place: PLACE };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcBillMatch = API;
})(typeof window !== 'undefined' ? window : this);
