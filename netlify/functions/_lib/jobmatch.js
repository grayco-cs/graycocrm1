/* netlify/functions/_lib/jobmatch.js — patch JOBMATCH (owner 12/9, ✅ Approvals screenshot: two Q&A Construction bills whose memo says
   "214 Lakeview rd Somerville tn 38068" were "✓ matched" to another job — "These matches jobs wrong from invoices this can't happen it should
   be matching from address pos and dates on invoices").

   THE ONE JOB MATCHER every invoice / bill / receipt path asks (sub invoices, QuickBooks bills, e-mailed / dropped invoices and receipts,
   card charges, the ✅ Approvals re-check). Evidence, in this order:
     1. the job's PO / job number written exactly on the document ("PO# T-601", "T601");
     2. the job's street address — house number + street name, normalized (Rd = Road, St = Street, Dr, Ln, Ave, Ct, Cv, Blvd, Pkwy …,
        N / North, case, punctuation, a unit / apt / suite #), the ZIP (when both have one) confirming it;
     3. no PO and no address on it: the ONE job that was active on the document's date AND has that sub / vendor on it.
   It places a document by itself only when exactly ONE job fits with certainty. A document that names an address or PO that is not
   the job's is NEVER put on that job. The sub / vendor alone, "their latest job", a job name, an amount: never enough → "❓ Needs a job"
   with what was found and the best candidates (each with why); a person picks.

   API (pure, no I/O, no dependencies): match(doc, jobs, opt) → { pid, certain, by: 'po'|'address'|'date'|'', why, label, found, cands,
   noJobAt, ask } · check(doc, pid, jobs, opt) → { state: 'ok'|'picked'|'conflict'|'unsure'|'none', why, label, match } ·
   docOf(rec) · streets(text) · jobStreet(p) · sameStreet(a, b) · poTokens(text).
   doc: a record (invoice / bill / expense / approval row: desc, memo, qbMemo, qbLines, address, jobAddress, po, date, subId, sub …) or
   { text, address, po, date, subId, subName, vendor }. opt: { deleted: [ids], ours: [addresses], byPerson: bool }.

   One file, two homes (like billmatch.js / matchok.js): the functions require() it; tools/patch_JOBMATCH.py inlines the same text in
   index.html as <script id="gc-patch-jobmatch"> (window._gcJobMatch). */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function poN(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function ymd(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); if (m) return m[0]; m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s(v)); if (m) { var y = +m[3]; if (y < 100) y += 2000; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); } var t = typeof v === 'number' ? v : NaN; return isFinite(t) && t > 1e11 ? new Date(t).toISOString().slice(0, 10) : ''; }
function md(d){ var m = /^\d{4}-(\d\d)-(\d\d)/.exec(s(d)); return m ? (+m[1]) + '/' + (+m[2]) : s(d); }
function title(t){ return s(t).replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); }); }

/* ── street addresses ── */
var SUF = { street: 'st', st: 'st', str: 'st', road: 'rd', rd: 'rd', drive: 'dr', dr: 'dr', drv: 'dr', lane: 'ln', ln: 'ln', avenue: 'ave', ave: 'ave', av: 'ave',
  boulevard: 'blvd', blvd: 'blvd', court: 'ct', ct: 'ct', cove: 'cv', cv: 'cv', circle: 'cir', cir: 'cir', place: 'pl', pl: 'pl', parkway: 'pkwy', pkwy: 'pkwy', pky: 'pkwy',
  highway: 'hwy', hwy: 'hwy', trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter', way: 'way', loop: 'loop', pike: 'pike', square: 'sq', sq: 'sq', crossing: 'xing', xing: 'xing',
  plaza: 'plz', plz: 'plz', expressway: 'expy', expy: 'expy', freeway: 'fwy', fwy: 'fwy', cv_: 'cv' };
var SUF_LONG = { st: 'St', rd: 'Rd', dr: 'Dr', ln: 'Ln', ave: 'Ave', blvd: 'Blvd', ct: 'Ct', cv: 'Cv', cir: 'Cir', pl: 'Pl', pkwy: 'Pkwy', hwy: 'Hwy', trl: 'Trl', ter: 'Ter', way: 'Way', loop: 'Loop', pike: 'Pike', sq: 'Sq', xing: 'Xing', plz: 'Plz', expy: 'Expy', fwy: 'Fwy' };
var DIR = { n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw', north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw' };
var UNIT = /^(apt|apartment|unit|ste|suite|bldg|building|lot|trlr|rm|room|fl|floor|spc|space)$/;
var STATES = /^(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|tenn|tennessee|mississippi|arkansas)$/;
var WORDN = { mount: 'mt', saint: 'st', fort: 'ft' };
function nk(t){ return low(t).replace(/&amp;/g, '&').replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9#]+/g, ' ').replace(/#/g, ' # ').replace(/\s+/g, ' ').trim(); }
/* document / invoice / bill / check numbers are not house numbers ("QuickBooks bill #1530 — 214 Lakeview rd", "Invoice #: 702 …") */
function noDocNums(t){ return s(t).replace(/\b(?:invoice|inv|bill|order|ref|check|ck|statement|stmt|acct|account|p\.?\s?o|job|wo|work\s*order|no|num(?:ber)?|quote|est(?:imate)?|receipt|trans(?:action)?|store|reg(?:ister)?)\b\.?\s*(?:#|no\.?|num(?:ber)?)?\s*[:#]?\s*[A-Za-z]{0,3}-?\d[\w-]*/gi, ' ').replace(/#\s*:?\s*[A-Za-z]{0,3}-?\d[\w-]*/g, ' '); }
function isHouse(w){ return /^\d{1,6}[a-z]?$/.test(w); }
function nameKey(words){ return words.map(function(w){ return WORDN[w] || w; }).join(' '); }
function mk(n, words, suf, zip, city){
  var name = nameKey(words); if (!name) return null;
  return { n: n.replace(/[a-z]$/, ''), name: name, suf: suf || '', zip: zip || '', city: city || '',
    label: n + ' ' + title(words.join(' ')) + (suf ? ' ' + (SUF_LONG[suf] || title(suf)) : '') };
}
/* after the street: unit, city, state, ZIP ("Apt 3 Somerville TN 38068") */
function tail(w, j){
  var city = [], zip = '';
  for (var k = j; k < w.length && k < j + 8; k++) {
    var x = w[k];
    if (/^\d{5}$/.test(x)) { zip = x; break; }
    if (x === '#' || UNIT.test(x)) { k++; continue; }
    if (DIR[x] && !city.length) continue;
    if (STATES.test(x)) { if (/^\d{5}$/.test(w[k + 1] || '')) zip = w[k + 1]; break; }
    if (/\d/.test(x)) break;
    city.push(x);
  }
  return { zip: zip, city: city.length && city.length <= 3 ? city.join(' ') : '' };
}
/* every full street in a free text: house # + street name + Rd / St / Dr … (a suffix is required in free text: "2 coats", "38068" are not streets) */
function streets(text){
  var w = nk(noDocNums(text)).split(' '), out = [], seen = {};
  for (var i = 0; i < w.length - 2; i++) {
    if (!isHouse(w[i]) || w[i - 1] === '#') continue;
    var words = [], j = i + 1;
    if (DIR[w[j]] && w[j + 1] && !SUF[w[j + 1]]) j++;
    for (; j < w.length && j <= i + 6; j++) {
      var x = w[j];
      if (x === '#' || (/^\d/.test(x) && !/^\d+(st|nd|rd|th)$/.test(x))) break;
      if (SUF[x] && words.length) {
        var t = tail(w, j + 1 + (DIR[w[j + 1]] ? 1 : 0)), a = mk(w[i], words.filter(function(y){ return !DIR[y]; }), SUF[x], t.zip, t.city);
        if (a && !seen[a.n + ' ' + a.name + ' ' + a.suf]) { seen[a.n + ' ' + a.name + ' ' + a.suf] = 1; out.push(a); }
        break;
      }
      if (words.length >= 4) break;
      words.push(x);
    }
  }
  return out;
}
/* one address field ("214 Lakeview Rd, Somerville, TN 38068", "214 Lakeview" — the suffix optional here) */
function parseAddr(a, zipHint, cityHint){
  var raw = s(a); if (!raw) return null;
  var st = streets(raw)[0];
  var parts = raw.split(',');
  var zm = /\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/.exec(parts.slice(1).join(',') || ''), zip = (st && st.zip) || (zm ? zm[1] : '') || s(zipHint);
  if (st) { if (!st.zip) st.zip = zip; if (!st.city) st.city = low(parts[1] || cityHint || '').replace(/[^a-z ]/g, '').trim(); return st; }
  var w = nk(parts[0]).split(' ');
  if (!isHouse(w[0] || '')) return null;
  var words = [], suf = '';
  for (var j = 1; j < w.length; j++) { var x = w[j]; if (x === '#' || UNIT.test(x) || /^\d/.test(x) || STATES.test(x) && words.length) break; if (SUF[x] && words.length) { suf = SUF[x]; break; } if (!DIR[x]) words.push(x); if (words.length >= 4) break; }
  if (!words.length || (words.length === 1 && words[0].length < 2)) return null;
  return mk(w[0], words, suf, zip, low(parts[1] || cityHint || '').replace(/[^a-z ]/g, '').trim());
}
function compact(n){ return s(n).replace(/\s+/g, ''); }
/* the same street: house # + street name (spaces ignored: "Lake View" = "Lakeview"), the suffix and the ZIP agreeing when both have one */
function sameStreet(a, b){
  if (!a || !b || a.n !== b.n) return false;
  if (a.name !== b.name && compact(a.name) !== compact(b.name)) return false;
  if (a.suf && b.suf && a.suf !== b.suf) return false;
  if (a.zip && b.zip && a.zip !== b.zip) return false;
  return true;
}
function sameName(a, b){ return !!(a && b && (a.name === b.name || compact(a.name) === compact(b.name))); }
/* the job's street on file: its address fields, else a job named by its address ("1331 Finley RD", "UT Martin (214 Lakeview Rd)") */
function jobStreet(p){
  if (!p) return null;
  var c = p.__jmSt; if (c && c.src === p.address) return c.v;
  var v = null, loc = p.location && typeof p.location === 'object' ? p.location.address : '';
  [p.address, p.jobAddress, p.siteAddress, p.street, loc].some(function(a){ v = parseAddr(a, p.zip || p.postalCode, p.city); return !!v; });
  if (!v) { var nm = s(p.name), m = /\(([^)]*\d[^)]*)\)/.exec(nm); if (m) v = parseAddr(m[1]); if (!v && /^\s*\d{1,6}[a-z]?\s+[a-z]/i.test(nm)) v = streets(nm)[0] || null; }
  try { Object.defineProperty(p, '__jmSt', { value: { src: p.address, v: v }, enumerable: false, configurable: true, writable: true }); } catch (e) {}
  return v;
}
var OURS_DEFAULT = ['5792 Ferguson Rd, Bartlett, TN 38134', '5796 Ferguson Rd, Bartlett, TN 38134', '4007 Broadway Rd'];
function oursList(opt){ return OURS_DEFAULT.concat(opt && Array.isArray(opt.ours) ? opt.ours : []).map(function(a){ return parseAddr(a); }).filter(Boolean); }

/* ── PO / job numbers ── */
function jobNums(p){
  if (!p) return [];
  var a = [p.autoPO, p.po, p.poNumber, p.jobNumber, p.jobNo]; if (Array.isArray(p.pos)) a = a.concat(p.pos);
  var out = []; a.forEach(function(x){ var k = poN(x); if (k.length >= 3 && /\d/.test(k) && (/[A-Z]/.test(k) || k.length >= 5) && out.indexOf(k) < 0) out.push(k); });
  return out;
}
/* every exact token ("PO# T-601," → T601 and T-601's parts; never "601" alone for T601); amounts, dates and the document's own number are not POs */
function poTokens(text){
  var t = s(text).replace(/\$?\(?-?\d{1,3}(?:,\d{3})*\.\d{2}\)?/g, ' ').replace(/\b\d{1,4}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, ' ')
    .replace(/\b(?:quickbooks\s+)?(?:bill|invoice|inv|check|ck|statement|receipt|order|ref|quote|estimate)\s*(?:#|no\.?|num(?:ber)?)?\s*[:#]?\s*[A-Za-z0-9-]+/gi, ' ');
  var T = {}, raw = t.toUpperCase().split(/[^A-Z0-9-]+/);
  raw.forEach(function(w){ if (!w) return; var k = poN(w); if (k.length >= 3) T[k] = 1; });
  var m, re = /\b(?:PO|P\.O\.|JOB)\s*#?\s*([A-Z]{1,3})\s+(\d{3,7})\b/g, U = t.toUpperCase(); while ((m = re.exec(U))) T[m[1] + m[2]] = 1;
  return T;
}
var PO_LABEL = /\bP\.?\s?O\.?\s*(?:#|NO\.?|NUM(?:BER)?)?\s*[:#-]?\s*([A-Z]{0,3}-?\d{3,8}[A-Z]?)\b/gi;
function labelledPOs(text){ var out = [], m; PO_LABEL.lastIndex = 0; while ((m = PO_LABEL.exec(s(text)))) { var k = poN(m[1]); if (k.length >= 3 && out.indexOf(k) < 0) out.push(k); } return out; }
/* the PO field counts only when the document carries it itself — not when a job finder / an import copied the job's PO onto it */
function fromQB(r){ return /quickbooks/i.test(s(r.source)) || /^QB:/.test(s(r.qbKey)) || !!s(r.qbcsvKey) || r.importedHistory === true; }
function ownPO(r){ return r && typeof r === 'object' && s(r.po) && !r.autoLinked && !r.autoPO && !r.poFromJob && !fromQB(r) && !/^view$/i.test(s(r.po)) ? poN(r.po) : ''; }

/* ── the document ── */
var ADDR_FIELDS = ['jobAddress', 'address', 'siteAddress', 'shipTo', 'shipAddress', 'deliverTo', 'serviceAddress'];
var TEXT_FIELDS = ['desc', 'description', 'memo', 'qbMemo', 'notes', 'title', 'qbCust', 'qbProject', 'qbJob', 'jobRaw', 'poRef', 'readText', 'text'];
function docOf(rec){
  if (rec == null) return { text: '', addrText: '', po: '', date: '', subId: '', subName: '', vendor: '' };
  if (typeof rec === 'string') return { text: rec, addrText: rec, po: '', date: '', subId: '', subName: '', vendor: '' };
  if (rec.__jmDoc) return rec;
  var parts = [], addrs = [];
  TEXT_FIELDS.forEach(function(k){ var v = rec[k]; if (v != null && typeof v !== 'object' && s(v)) parts.push(s(v).slice(0, 20000)); });
  ADDR_FIELDS.forEach(function(k){ var v = rec[k]; if (v != null && typeof v !== 'object' && s(v)) addrs.push(s(v)); });
  var rd = rec.read && typeof rec.read === 'object' ? rec.read : null;
  if (rd) { if (s(rd.jobAddress)) addrs.push(s(rd.jobAddress)); ['memo', 'po'].forEach(function(k){ if (s(rd[k])) parts.push(s(rd[k])); }); }
  [rec.lines, rec.qbLines].forEach(function(L){ if (Array.isArray(L)) L.slice(0, 60).forEach(function(l){ if (l && typeof l === 'object') ['desc', 'description', 'memo'].forEach(function(k){ if (s(l[k])) parts.push(s(l[k])); }); }); });
  var po = ownPO(rec) || (rd ? poN(rd.po) : '');
  return { __jmDoc: true, text: parts.concat(addrs).join(' \n '), addrText: addrs.join(' \n '), po: po,
    date: ymd(rec.invoiceDate || rec.serviceDate || rec.date || (rd && (rd.invoiceDate || rd.date)) || rec.recvDate || rec.createdAt),
    subId: s(rec.subId), subName: s(rec.sub || rec.subName || rec.vendor || rec.payee || (rd && rd.vendor)), vendor: s(rec.vendor || rec.payee || rec.sub || (rd && rd.vendor)) };
}
function normDoc(doc){
  if (doc && doc.__jmDoc) return doc;
  if (doc && typeof doc === 'object' && ('addrText' in doc || 'address' in doc && 'text' in doc)) {
    var t = s(doc.text), a = s(doc.address || doc.addrText);
    /* addrOnly: the street comes from the labelled address only (a whole invoice's text carries the vendor's letterhead / remit-to) */
    return { __jmDoc: true, text: t + (a ? ' \n ' + a : ''), addrText: a, addrOnly: doc.addrOnly === true, po: poN(doc.po), date: ymd(doc.date), subId: s(doc.subId), subName: s(doc.subName || doc.sub || doc.vendor), vendor: s(doc.vendor || doc.subName) };
  }
  return docOf(doc);
}
/* a store / supplier receipt prints the STORE's street — only a labelled job address counts there, never a street in its free text */
var STORE = /\b(home\s*depot|lowe'?s|menards|ace\s+hardware|harbor\s+freight|tractor\s+supply|floor\s*(?:&|and)\s*decor|sherwin|84\s*lumber|walmart|costco|sam'?s\s+club|true\s+value|abc\s+supply|beacon|srs\s+distribution|ferguson|fastenal|grainger|sunbelt|united\s+rentals|white\s*cap|shell|exxon|chevron|mapco|circle\s*k|valero|bp\b|marathon|speedway|kroger|qt\b|quiktrip)\b/i;
function docStreets(d, opt){
  var useText = !d.addrOnly && !(STORE.test(d.vendor) && s(d.addrText));
  var list = useText || s(d.addrText) ? streets(useText ? d.text : d.addrText) : [];
  if (s(d.addrText)) s(d.addrText).split('\n').forEach(function(a){ var p = parseAddr(a); if (p && !list.some(function(x){ return sameStreet(x, p); })) list.push(p); });
  if ((STORE.test(d.vendor) || d.addrOnly) && !s(d.addrText)) list = [];
  var ours = oursList(opt);
  return list.filter(function(a){ return !ours.some(function(o){ return sameStreet(a, o); }); });
}

/* ── jobs ── */
var CLOSED = /^(lost|dead|cancell?ed|declined|rejected|deleted|void|merged)$/i, DONE = /^(complete|completed|closed|archived|paid|warranty)$/i;
function liveJobs(jobs, opt){
  var dead = {}; (opt && Array.isArray(opt.deleted) ? opt.deleted : []).forEach(function(x){ dead[s(x && typeof x === 'object' ? x.id : x)] = 1; });
  return arr(jobs).filter(function(p){ return p.id != null && s(p.id) && !dead[s(p.id)] && p.deleted !== true && p._deleted !== true && !s(p.mergedInto) && !CLOSED.test(s(p.status)); });
}
function jobName(p){ return s(p && (p.name || p.client || p.address)) || 'job'; }
function normCo(v){ return low(v).replace(/&amp;/g, '&').replace(/&/g, ' and ').replace(/\b(llc|inc|co|corp|company|ltd|l\.l\.c|the|dba)\b\.?/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function subOn(p, d){
  var id = s(d.subId), nm = normCo(d.subName); if (!id && nm.length < 3) return false;
  var hit = function(xid, xname){ return (id && s(xid) && s(xid) === id) || (!!nm && nm.length >= 3 && normCo(xname) === nm); };
  return arr(p.subs).some(function(x){ return !/^removed|reject|declin/i.test(s(x.status)) && !s(x.removedAt) && x.deleted !== true && hit(x.subId || x.id, x.name || x.company); })
    || arr(p.subAgreements).some(function(x){ return !/void|cancel|reject|declin/i.test(s(x.status)) && hit(x.subId, x.sub || x.name); });
}
function startOf(p){ return ymd(p.startDate || p.actualStart || p.start || p.schedStart || p.scheduledStart); }
function endOf(p){ return ymd(p.completedAt || p.completedDate || p.endDate || p.closedAt || p.finishDate); }
/* active on that date: started on / before it, not finished before it (a week's grace for a bill dated after the last day) */
function activeOn(p, d){
  var st = startOf(p); if (!d || !st || st > d) return false;
  var en = endOf(p); if (!en) return !DONE.test(s(p.status));
  var t = Date.parse(en + 'T12:00:00Z') + 7 * 864e5; return Date.parse(d + 'T12:00:00Z') <= t;
}

/* ════ THE MATCHER ════ */
function cand(p, score, why){ return { pid: s(p.id), name: jobName(p), address: s(p.address || p.jobAddress), po: s(p.autoPO || p.po), score: score, why: why }; }
function addCand(list, p, score, why){ var c = list.filter(function(x){ return x.pid === s(p.id); })[0]; if (c) { if (score > c.score) { c.score = score; c.why = why + ' · ' + c.why; } else c.why += ' · ' + why; return; } list.push(cand(p, score, why)); }
function match(doc, jobs, opt){
  opt = opt || {};
  var d = normDoc(doc), J = liveJobs(jobs, opt);
  var T = poTokens(d.text); if (d.po) T[d.po] = 1;
  var lab = labelledPOs(d.text); if (d.po && lab.indexOf(d.po) < 0) lab.push(d.po);
  var st = docStreets(d, opt);
  var found = { pos: lab.slice(0, 4), streets: st.slice(0, 4).map(function(a){ return a.label + (a.zip ? ' ' + a.zip : ''); }), date: d.date, sub: d.subName };
  var res = { pid: '', certain: false, by: '', why: '', label: '', found: found, cands: [], noJobAt: '', ask: '' };
  var cands = [];
  /* candidates: every job with any piece of evidence (shown to the person when it is not certain) */
  var poHits = J.filter(function(p){ return jobNums(p).some(function(k){ return T[k]; }); });
  var addrHits = {}; st.forEach(function(a, i){ addrHits[i] = J.filter(function(p){ return sameStreet(a, jobStreet(p)); }); });
  J.forEach(function(p){
    var js = jobStreet(p);
    if (poHits.indexOf(p) >= 0) addCand(cands, p, 100, 'PO ' + jobNums(p).filter(function(k){ return T[k]; })[0] + ' on the invoice');
    st.forEach(function(a, i){ if (addrHits[i].indexOf(p) >= 0) addCand(cands, p, 95, 'the address ' + a.label); else if (js && sameName(a, js) && (!a.zip || !js.zip || a.zip === js.zip)) addCand(cands, p, 40, 'the same street (' + js.label + ') — another house number'); });
    var on = subOn(p, d), act = activeOn(p, d.date);
    if (on && act) addCand(cands, p, 50, s(d.subName) + ' is on this job and it was active ' + md(d.date));
    else if (on && !DONE.test(s(p.status))) addCand(cands, p, 30, s(d.subName) + ' is on this job');
    if (opt.current && s(opt.current) === s(p.id)) addCand(cands, p, 20, 'the job it is on now');
  });
  /* patch PAYOVER 2 (owner 12/11, bill "214 Lakeview rd Somerville tn 38068": "those jobs are for ceilings somerville"): the invoice's
     city in a job's NAME or address (completed jobs too) — a likely job for a person to pick, never certain; skipped when more than
     3 jobs share the city (too common to mean anything) */
  var cityC = {};
  st.forEach(function(a){
    var c = nk(a.city); if (c.length < 4 || cityC[c]) return; cityC[c] = 1;
    var re = new RegExp('(^| )' + c + '( |$)');
    var hits = J.filter(function(p){ return !st.some(function(b, i){ return addrHits[i].indexOf(p) >= 0; }) && (re.test(nk(p.name)) || re.test(nk([p.address, p.jobAddress, p.siteAddress, p.city, p.jobCity].join(' ')))); });
    if (hits.length > 3) return;
    hits.forEach(function(p){ var inName = re.test(nk(p.name)); addCand(cands, p, inName ? 35 : 32, 'the city ' + title(a.city) + ' is in the job ' + (inName ? 'name' : 'address') + (DONE.test(s(p.status)) ? ' (completed job)' : '')); });
  });
  cands.sort(function(a, b){ return b.score - a.score; });
  res.cands = cands.slice(0, 6);
  function done(p, by, why, label){ res.pid = s(p.id); res.certain = true; res.by = by; res.why = why; res.label = label; return res; }
  function ask(why){ res.ask = why; res.why = why; return res; }
  var addrLabel = st.length ? st[0].label : '';
  /* 1. the PO */
  if (poHits.length === 1) {
    var P = poHits[0], ps = jobStreet(P), k = jobNums(P).filter(function(x){ return T[x]; })[0];
    if (st.length && ps && !st.some(function(a){ return sameStreet(a, ps); })) return ask('PO ' + k + ' is ' + jobName(P) + ', but the invoice says ' + addrLabel + ' (that job is at ' + ps.label + ') — pick the job');
    if (st.length && !ps && st.some(function(a, i){ return addrHits[i].some(function(q){ return q !== P; }); })) return ask('PO ' + k + ' is ' + jobName(P) + ', but ' + addrLabel + ' is another job — pick the job');
    return done(P, 'po', 'PO ' + k + ' on the invoice' + (st.length && ps ? ' · the address ' + ps.label : ''), '✓ matched by PO ' + k);
  }
  if (poHits.length > 1) return ask(poHits.length + ' jobs have the PO on this invoice — pick the job');
  /* 2. the street address */
  if (st.length) {
    var U = [], per = [];
    st.forEach(function(a, i){ var h = addrHits[i]; if (h.length) per.push(i); h.forEach(function(p){ if (U.indexOf(p) < 0) U.push(p); }); });
    if (!U.length) { res.noJobAt = addrLabel; return ask('No job at ' + addrLabel + ' — pick a job or create one'); }
    if (per.length > 1 && U.length > 1) return ask('the invoice names ' + per.length + ' job addresses (' + per.map(function(i){ return st[i].label; }).join(' / ') + ') — pick the job');
    var a0 = st[per[0]], zipOk = function(p){ var js = jobStreet(p); return js && js.zip && a0.zip && js.zip === a0.zip ? ' · ZIP ' + a0.zip : ''; };
    if (U.length === 1) return done(U[0], 'address', 'the address ' + a0.label + zipOk(U[0]), '✓ matched by address ' + a0.label);
    /* one address, several jobs (an old job and a new one, a bid and its job): the open one, then the one active on the date, then the sub's */
    var pool = U.filter(function(p){ return !DONE.test(s(p.status)); });
    if (pool.length === 1) return done(pool[0], 'address', 'the address ' + a0.label + ' (the open job there)', '✓ matched by address ' + a0.label);
    var act = (pool.length ? pool : U).filter(function(p){ return activeOn(p, d.date); });
    if (act.length === 1) return done(act[0], 'address', 'the address ' + a0.label + ' · active ' + md(d.date), '✓ matched by address ' + a0.label + ' + date');
    var sb = (act.length ? act : pool.length ? pool : U).filter(function(p){ return subOn(p, d); });
    if (sb.length === 1) return done(sb[0], 'address', 'the address ' + a0.label + ' · ' + s(d.subName) + ' is on it', '✓ matched by address ' + a0.label + ' + sub');
    return ask(U.length + ' jobs at ' + a0.label + ' — pick one');
  }
  if (lab.length) return ask('PO ' + lab[0] + ' is not a CRM job — pick the job');
  /* 3. no PO, no address: the ONE job active on the document's date that has this sub on it */
  /* (with the street taken from the labelled address only, a street anywhere in the text — maybe the job's, maybe a letterhead — still stops it) */
  if (d.date && (s(d.subId) || normCo(d.subName).length >= 3) && !(d.addrOnly && streets(d.text).filter(function(a){ return !oursList(opt).some(function(o){ return sameStreet(a, o); }); }).length)) {
    var A = J.filter(function(p){ return subOn(p, d) && activeOn(p, d.date); });
    if (A.length === 1) return done(A[0], 'date', s(d.subName) + ' is on this job and it was active ' + md(d.date) + ' (no PO or address on the invoice)', '✓ matched by date ' + md(d.date) + ' — ' + s(d.subName) + '\'s active job');
    if (A.length > 1) return ask(A.length + ' of ' + s(d.subName) + '\'s jobs were active ' + md(d.date) + ' — pick the job');
  }
  return ask('no PO or job address on the invoice — pick the job');
}

/* ════ THE RE-CHECK of a saved job (✅ Approvals, before a waiting bill is approved) ════ */
function check(doc, pid, jobs, opt){
  opt = opt || {};
  var d = normDoc(doc), m = match(d, jobs, Object.assign({}, opt, { current: pid }));
  var all = arr(jobs), P = s(pid) ? all.filter(function(p){ return s(p.id) === s(pid); })[0] : null;
  if (!s(pid) || !P) return { state: 'none', why: m.certain ? 'the invoice points to ' + jobName(all.filter(function(p){ return s(p.id) === m.pid; })[0]) + ' (' + m.why + ')' : m.why, label: '❓ Needs a job', match: m };
  if (m.certain && m.pid === s(pid)) return { state: 'ok', why: m.why, label: m.label, match: m };
  var T = poTokens(d.text); if (d.po) T[d.po] = 1;
  var myNums = jobNums(P), mine = myNums.some(function(k){ return T[k]; });
  var other = liveJobs(all, opt).filter(function(p){ return p !== P && jobNums(p).some(function(k){ return T[k]; }); });
  if (!mine && other.length) return { state: 'conflict', why: 'the invoice has PO ' + jobNums(other[0]).filter(function(k){ return T[k]; })[0] + ' (' + jobName(other[0]) + '), not this job\'s', label: '⚠ Job doesn\'t match the invoice PO — pick the job', match: m };
  var st = docStreets(d, opt), ps = jobStreet(P);
  if (st.length && ps && !st.some(function(a){ return sameStreet(a, ps); }) && !mine) return { state: 'conflict', why: 'the invoice says ' + st[0].label + '; ' + jobName(P) + ' is at ' + ps.label, label: '⚠ Job doesn\'t match the invoice address — pick the job', match: m };
  if (st.length && !ps && m.certain && m.pid !== s(pid) && m.by !== 'date') return { state: 'conflict', why: 'the invoice says ' + st[0].label + ' — that is ' + jobName(all.filter(function(p){ return s(p.id) === m.pid; })[0]) + '; this job has no street address on file', label: '⚠ Job doesn\'t match the invoice address — pick the job', match: m };
  /* patch INVJOB2 (owner 12/10: bill #1530 "214 Lakeview rd Somerville tn 38068" sat on a job whose address is a city only — "its matching
     it wrong"): the invoice names a full street, this job has NO street on file and its PO is not on the invoice → nothing ties it
     here: not "not confirmed" but "❓ Pick the job" (unset: a finder's guess is taken off; a pick made after this warning stands) */
  if (st.length && !ps && !mine) return { state: 'conflict', unset: true, why: 'the invoice says ' + st[0].label + (st[0].zip ? ' ' + st[0].zip : '') + '; ' + jobName(P) + ' has no street address on file (a city only) and its PO is not on the invoice' + (m.noJobAt ? ' — no job at ' + m.noJobAt : ''), label: '❓ Pick the job', match: m };
  if (opt.byPerson) return { state: 'picked', why: 'picked by ' + (s(opt.byPerson) === 'true' ? 'a person' : s(opt.byPerson)), label: '✓ job picked by ' + (s(opt.byPerson) === 'true' ? 'a person' : s(opt.byPerson)), match: m };
  var why = m.certain ? 'the invoice points to ' + jobName(all.filter(function(p){ return s(p.id) === m.pid; })[0]) + ' (' + m.why + ')'
    : st.length && ps ? m.why : st.length ? 'the invoice says ' + st[0].label + ' and ' + jobName(P) + ' has no street address on file' : 'nothing on the invoice (PO, address or date) ties it to ' + jobName(P);
  return { state: 'unsure', why: why, label: '❓ Job not confirmed — check it', match: m };
}
/* the street / PO / date the document names, for a card ("214 Lakeview Rd Somerville 38068 · PO T601") */
function foundText(m){ var f = m && m.found || {}; return [].concat(f.streets || [], (f.pos || []).map(function(p){ return 'PO ' + p; })).join(' · '); }

var API = { v: 1, OURS: OURS_DEFAULT, match: match, check: check, docOf: docOf, streets: streets, parseAddr: parseAddr, jobStreet: jobStreet, sameStreet: sameStreet, poTokens: poTokens,
  jobNums: jobNums, activeOn: activeOn, subOn: subOn, foundText: foundText, ownPO: ownPO };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcJobMatch = API;
})(typeof window !== 'undefined' ? window : this);
