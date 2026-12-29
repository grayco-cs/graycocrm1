/* netlify/functions/_lib/matchok.js — patch MATCHOK (owner 12/8: "Accounting is a little confusing for office. Make it easier to use.
   Her biggest thing is matching invoices to jobs, approving CRM matches, and making sure our P&L is correct. CRM should do it but office
   will approve things that have questions — no guessing to match").

   THE ONE "CERTAIN MATCH" RULE every finder follows (docs/ACCOUNTING-PLAN.md 7.2). An item (card charge, receipt, bill, sub invoice,
   supplier statement line, QuickBooks row, payment) is filed to a job BY ITSELF only on:
     · an exact job number / PO of ONE job written on it ("T601", "PO# T-601") — never a near spelling, never a number with its letters dropped;
     · an exact invoice number (a payment that names the invoice it pays; a QuickBooks invoice # already on one job);
     · a rule the office approved ("remember this": this vendor + these words / this address on it → this job), all of its conditions met;
     · patch QBJOB (owner 12/28), for customer invoices and bills: what the text itself says — a claim number, a street address of exactly
       ONE job, or the job picked on the line ("Customer:Job" / a project) that is exactly one CRM job — when nothing in it contradicts
       that job. And whatever the way: a text that names another street, place or town than a job's never files to that job, and a
       pipeline job never gets a customer invoice by itself (_lib/billmatch.js: place).
   Everything else is a QUESTION for the office, with the evidence and the likely jobs (each with why): an address of several jobs, the customer's
   name, the job name, the customer's only job, the vendor's usual job, a memo remembered from before, an amount. None is pre-picked.
   A job a person picked is never moved; items already filed are not re-checked (only new matching follows this rule).

   One file, two homes (like billmatch.js): the functions require() it; tools/patch_MATCHOK.py inlines the same text in index.html as
   the page script gc-patch-matchok → window._gcMatchOk. Pure: no I/O. The page hands it the office's rules (gc_kv gc_match_rules) with
   setRules(); the server the same from its data read. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function nk(t){ return low(t).replace(/&amp;/g, '&').replace(/['‘’`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function poN(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function money(n){ var v = r2(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function md(d){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(d)); return m ? (+m[2]) + '/' + (+m[3]) : s(d); }

/* ── how a finder placed something → certain or a guess ── */
/* an address, a claim number or the job on the line is certain only through decide() / billmatch place.find(), which check that it is one job's */
var CERTAIN = { po: 1, jobnum: 1, qbnum: 1, invnum: 1, invoice: 1, approved: 1, picked: 1, manual: 1, person: 1 };
function certain(how){ return !!CERTAIN[low(how)]; }

/* ── the item's own words (never the payee's letterhead alone) ── */
var FIELDS = ['desc', 'description', 'memo', 'qbMemo', 'notes', 'title', 'address', 'jobAddress', 'shipTo', 'shipAddress', 'siteAddress', 'deliverTo',
  'customer', 'client', 'clientName', 'cust', 'qbCust', 'qbProject', 'qbJob', 'job', 'jobRaw', 'project', 'projectName', 'jobName', 'readText', 'po', 'poRef', 'klass', 'qbClass', 'invRef'];
function textOf(it){
  if (it == null) return '';
  if (typeof it === 'string') return it;
  var parts = [];
  FIELDS.forEach(function(k){ var v = it[k]; if (v != null && typeof v !== 'object' && s(v)) parts.push(s(v)); });
  var rd = it.read && typeof it.read === 'object' ? it.read : null;
  if (rd) ['jobAddress', 'po', 'customer', 'memo', 'jobName'].forEach(function(k){ if (s(rd[k])) parts.push(s(rd[k])); });
  [it.lines, it.qbLines].forEach(function(L){ if (Array.isArray(L)) L.slice(0, 60).forEach(function(l){ if (l && typeof l === 'object') ['desc', 'description', 'memo', 'customer', 'cust', 'klass'].forEach(function(k){ if (s(l[k])) parts.push(s(l[k])); }); }); });
  if (s(it.text)) parts.push(s(it.text).slice(0, 20000));
  return parts.join(' \n ');
}
function vendorOf(it){ if (!it || typeof it !== 'object') return ''; return s(it.vendor || it.sub || it.payee || it.vendorName || it.merchant || it.supplier || it.name || it.from); }
function vendorKey(v){ return nk(s(v).replace(/^(sq|tst|pp|paypal|pos|ach|debit|sp)\s*\*\s*/i, '').replace(/[#*].*$/, '')).replace(/\b(the|inc|llc|co|corp|company|ltd)\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' '); }

/* ── a job's own numbers: its PO token (the CRM job number), PO and job # fields ── */
function jobNums(p){
  if (!p) return [];
  var a = [p.autoPO, p.po, p.poNumber, p.jobNumber, p.jobNo, p.number]; if (Array.isArray(p.pos)) a = a.concat(p.pos);
  var out = []; a.forEach(function(x){ var k = poN(x); if (k.length >= 3 && /\d/.test(k) && (/[A-Z]/.test(k) || k.length >= 5) && out.indexOf(k) < 0) out.push(k); });
  return out;
}
/* every exact token of a text: "PO# T-601," → T601 (a token with its dash) — never "601" for T601 */
function tokens(text){
  text = s(text).replace(/\$?\(?-?\d{1,3}(?:,\d{3})*\.\d{2}\)?/g, ' ').replace(/\b\d{1,4}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, ' ');   /* amounts and dates are not job numbers */
  var T = {}, raw = text.toUpperCase().split(/[^A-Z0-9-]+/);
  for (var i = 0; i < raw.length; i++) { var w = raw[i]; if (!w) continue; var k = poN(w); if (k.length >= 3) T[k] = 1; w.split('-').forEach(function(x){ if (x.length >= 3) T[x] = 1; }); }
  /* "PO # T 601" → T601 */
  var m, re = /\b(?:PO|P\.O\.|JOB)\s*#?\s*([A-Z]{1,3})\s+(\d{3,7})\b/g; while ((m = re.exec(text.toUpperCase()))) T[m[1] + m[2]] = 1;
  return T;
}
function exactNumber(text, p, T){ T = T || tokens(text); var n = jobNums(p); for (var i = 0; i < n.length; i++) if (T[n[i]]) return n[i]; return ''; }
var CLOSED = /^(lost|dead|cancell?ed|declined|rejected|deleted|void|archived)$/i;
/* patch QBJOB: the "what the text itself says" part of _lib/billmatch.js */
function PL(){ try { var B = root && root._gcBillMatch || (typeof require === 'function' ? require('./billmatch.js') : null); return B && B.place || null; } catch (e) { return null; } }
function jobsOf(X){ if (!X.P) X.P = X.jobs.map(function(J){ return J.p; }); return X.P; }
/* the customer's own jobs on a question about a customer invoice: suggestions, whatever their number */
function withPlace(d, item, X, pl, f){
  d.place = f.place; d.town = f.town; d.work = f.work; d.noJobAt = f.noJobAt; if (f.why && !d.auto && !d.keepWhy) d.why = f.noJobAt ? f.why + ' — make the job from it, or pick one' : f.why;
  var out = arr(f.cands).slice(), add = function(c){ if (!out.some(function(x){ return x.pid === c.pid; })) out.push(c); };
  arr(d.cands).forEach(function(c){ var J = X.byId[c.pid], b = J ? pl.blocked(item, J.p, jobsOf(X)) : ''; add(b ? Object.assign({}, c, { score: 20, why: c.why + ' — but ' + b }) : c); });
  if (pl.isIncome(item)) arr(pl.custJobs(item, jobsOf(X))).forEach(add);
  d.cands = out.sort(function(a, b){ return b.score - a.score; }).slice(0, 5); return d;
}
function liveJob(p){ return !!p && !p.deleted && !p._deleted && !CLOSED.test(s(p.status)); }

/* ── the office's rules: { id, vendor, vendorKey, pattern, patternKey, pid, by, at, on, archived, uses } ── */
var RULES = [];
function ruleList(rules){ var L = Array.isArray(rules) ? rules : rules && typeof rules === 'object' ? Object.keys(rules.items || rules).map(function(k){ return (rules.items || rules)[k]; }) : []; return arr(L).filter(function(r){ return r.on !== false && !r.archived && s(r.pid) && s(r.vendorKey) && s(r.patternKey).length >= 3; }); }
function setRules(rules){ RULES = ruleList(rules); return RULES.length; }
function rulesNow(){ return RULES; }
function ruleId(vk, pk){ return 'r:' + vk + '|' + pk; }
function makeRule(item, pid, pattern, by, at){
  var vendor = vendorOf(item), vk = vendorKey(vendor), pk = nk(pattern);
  if (!vk || pk.length < 3 || !s(pid)) return null;
  return { id: ruleId(vk, pk), vendor: vendor, vendorKey: vk, pattern: s(pattern), patternKey: pk, pid: s(pid), by: s(by), at: s(at) || new Date().toISOString(), on: true, archived: false, uses: 0 };
}
/* the words on an item a rule can use: its street address, else its memo's first words */
function patternFor(item){
  var t = textOf(item), st = streetsIn(t)[0] || keysIn(t)[0];
  if (st) return st.n + ' ' + st.st;
  var m = nk(s(item && (item.memo || item.desc || item.description)).replace(new RegExp(vendorOf(item).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' '));
  return m.split(' ').filter(function(w){ return w.length >= 3 && !/^\d+$/.test(w); }).slice(0, 3).join(' ');
}
function ruleHits(item, rules){
  var L = rules ? ruleList(rules) : RULES; if (!L.length) return [];
  var vk = vendorKey(vendorOf(item)); if (!vk) return [];
  var tx = ' ' + nk(textOf(item)) + ' ';
  return L.filter(function(r){ return r.vendorKey === vk && tx.indexOf(' ' + r.patternKey + ' ') >= 0; });
}
/* the one rule that files it (two rules naming two jobs → a question) */
function ruleFor(item, rules){
  var h = ruleHits(item, rules); if (!h.length) return null;
  var pids = {}; h.forEach(function(r){ pids[r.pid] = 1; });
  if (Object.keys(pids).length !== 1) return null;
  return h.sort(function(a, b){ return b.patternKey.length - a.patternKey.length; })[0];
}
function ruleText(r){ return s(r.vendor) + ' + "' + s(r.pattern) + '" → this job'; }

/* ── street addresses (house # + street word), for candidates only ── */
var SKIP = /^(n|s|e|w|ne|nw|se|sw|north|south|east|west|old|new|the|of|at|on|us|state|hwy|highway|mt|mount|saint|st)$/;
var SUF = /^(st|street|rd|road|dr|drive|ln|lane|cv|cove|ave|av|avenue|blvd|boulevard|ct|court|cir|circle|pl|place|pkwy|parkway|way|trl|trail|loop|pike|ter|terrace|hwy|highway|pass|run|sq|square|pt|point|xing|crossing|cres|crescent|row|walk|path|plz|plaza|bnd|bend|hl|hill|hls|hills|holw|hollow)$/;
function isNo(w){ return /^\d{1,6}[a-z]?$/.test(w) && !/^(19|20)\d\d$/.test(w); }
function noNums(text){ return s(text).replace(/#\s*:?\s*[A-Za-z0-9-]+/g, ' ').replace(/\b(?:invoice|inv|bill|order|ref|check|ck|statement|stmt|acct|account|p\.?\s?o|no|num(?:ber)?)\b\.?\s*[:#]?\s*[A-Za-z]{0,3}-?\d[\w-]*/gi, ' '); }
function keysIn(text){
  var w = nk(noNums(text)).split(' '), out = [];
  for (var i = 0; i < w.length - 1; i++) {
    if (!isNo(w[i])) continue;
    for (var j = i + 1; j < w.length && j < i + 4; j++) { var x = w[j]; if (/^\d/.test(x)) break; if (SKIP.test(x) && j + 1 < w.length && !/^\d/.test(w[j + 1])) continue; if (x.length >= 3 || SUF.test(w[j + 1] || '')) out.push({ n: w[i].replace(/[a-z]$/, ''), st: x }); break; }
  }
  return out;
}
function streetsIn(text){ return keysIn(text).filter(function(k){ return !SUF.test(k.st); }); }
function lev1(a, b){
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return d + (a.length - i) + (b.length - j) <= 1;
}
function jobStreet(p){
  var a = s(p && (p.address || p.jobAddress || p.siteAddress || (p.location && p.location.address))).split(',')[0];
  return keysIn(a)[0] || null;
}
var C_STOP = /^(llc|inc|co|corp|corporation|company|the|and|of|ltd|lp|llp|pllc|pc|mr|mrs|ms|dr|dba)$/;
var NOT_CUST = /^(office|grayco|gray co|grayco construction|overhead|n a|na|none|tbd|unknown|customer|client)$/;
function companyOf(p){
  var c = low(p && (p.companyId || p.division || p.gcCompany || '')) + ' ' + low(p && p.type);
  if (/mitig|water damage|fire damage|restoration/.test(c)) return 'Mitigation';
  if (/enviro|asbestos|mold|abatement|lead paint/.test(c)) return 'Environmental';
  return 'Construction';
}

/* ── one index of the jobs (built once per screen / import; ~500 jobs) ── */
function index(projects){
  var jobs = arr(projects).filter(function(p){ return p.id != null && !p.deleted && !p._deleted; });
  var X = { jobs: [], byId: {}, byNum: {}, byHouse: {}, byCust: {} };
  jobs.forEach(function(p){
    var J = { p: p, id: s(p.id), name: s(p.name), nums: jobNums(p), street: jobStreet(p), live: liveJob(p), company: companyOf(p), cust: s(p.client || p.customer || p.clientName) };
    var ct = nk(J.cust); J.custT = NOT_CUST.test(ct) ? [] : ct.split(' ').filter(function(w){ return w && !C_STOP.test(w); });
    X.jobs.push(J); X.byId[J.id] = J;
    J.nums.forEach(function(n){ (X.byNum[n] = X.byNum[n] || []).push(J); });
    if (J.street) (X.byHouse[J.street.n] = X.byHouse[J.street.n] || []).push(J);
    if (J.custT.length && !(J.custT.length === 1 && J.custT[0].length < 5)) { var k = J.custT.slice().sort(function(a, b){ return b.length - a.length; })[0]; (X.byCust[k] = X.byCust[k] || []).push(J); }
  });
  return X;
}

/* ════ THE RULE: decide(item, ctx) → { auto, pid, how, why, cands:[{ pid, name, why, how, score }] } ════
   ctx: { jobs | idx, rules (default: setRules), invs (client invoices, for an invoice number), extra:[{pid, why, score, how}], usual } */
function decide(item, ctx){
  item = item || {}; var pl = PL(), d; if (!pl || !pl.applies(item)) return decideMO(item, ctx);
  ctx = Object.assign({}, ctx || {}); var X = ctx.idx = ctx.idx || index(ctx.jobs || ctx.projects); d = decideMO(item, ctx);
  try {   /* patch QBJOB */
    var P = jobsOf(X), f = pl.find(item, P), J = d.auto ? X.byId[s(d.pid)] : null, bad = J ? pl.blocked(item, J.p, P) : '';
    if (f.certain && J && d.how !== 'po' && !bad && f.pid !== d.pid) bad = f.why;
    if (bad) { return withPlace({ auto: false, pid: '', how: '', keepWhy: true, why: d.why + ', but ' + bad, cands: [{ pid: J.id, name: J.name, score: 50, why: d.why, how: 'po-addr' }].concat(d.cands) }, item, X, pl, f); }
    if (d.auto) return d;
    if (f.certain && X.byId[f.pid] && !(d.how === 'po-several')) return { auto: true, pid: f.pid, how: f.how, why: f.why, cands: [] };
    return withPlace(d, item, X, pl, f);
  } catch (e) { return d; }
}
function decideMO(item, ctx){
  ctx = ctx || {}; item = item || {};
  /* patch INVJOB2: a PO a finder / an import copied from a job (QuickBooks bills have no PO field) is not "on it" */
  if ((item.po || item.poRef) && (item.poFromJob || item.autoLinked === true || item.importedHistory === true || /quickbooks/i.test(s(item.source)) || /^QB:/.test(s(item.qbKey)))) item = Object.assign({}, item, { po: '', poRef: '' });
  var X = ctx.idx || index(ctx.jobs || ctx.projects), text = textOf(item), T = tokens(text);
  /* 1. an exact job number / PO of ONE live job */
  var hits = [], seen = {};
  Object.keys(T).forEach(function(k){ arr(X.byNum[k]).forEach(function(J){ if (J.live && !seen[J.id]) { seen[J.id] = 1; hits.push({ J: J, n: k }); } }); });
  var own = poN(item.po || item.poRef); if (own && X.byNum[own]) arr(X.byNum[own]).forEach(function(J){ if (J.live && !seen[J.id]) { seen[J.id] = 1; hits.push({ J: J, n: own }); } });
  /* patch INVJOB2: one job's number, but the street address on it is ANOTHER job's (not this one's) → a question, the address's job first */
  if (hits.length === 1) { var ij2 = poVsAddr(text, hits[0], X); if (ij2) { var ij2c = candidates(item, Object.assign({}, ctx, { idx: X }), []); if (hits[0].J.live && !ij2c.some(function(c){ return c.pid === hits[0].J.id; })) ij2c.push({ pid: hits[0].J.id, name: hits[0].J.name, score: 55, why: 'job number ' + hits[0].n + ' is on it (but the street address is another job\'s)', how: 'po-addr' }); return { auto: false, pid: '', how: 'po-several', why: ij2, cands: ij2c.slice(0, 3) }; } }
  if (hits.length === 1) return { auto: true, pid: hits[0].J.id, how: 'po', why: 'job number / PO ' + hits[0].n + ' is on it', cands: [] };
  /* 2. an exact invoice number (money in: a payment naming its invoice; a QuickBooks invoice # already on one job) */
  var inv = invoiceFor(item, ctx.invs);
  if (inv && inv.ok) return { auto: true, pid: s(inv.inv.pid), inv: s(inv.inv.id), how: 'invnum', why: inv.why, cands: [] };
  /* 3. a rule the office approved */
  var r = ruleFor(item, ctx.rules), rj = r && X.byId[s(r.pid)];
  if (r && rj && rj.live) return { auto: true, pid: rj.id, how: 'approved', why: 'your remembered rule: ' + ruleText(r), rule: r.id, cands: [] };
  /* everything else: a question */
  var why = hits.length > 1 ? 'the numbers of ' + hits.length + ' jobs are on it' : inv && inv.why ? inv.why : 'no job number, PO, invoice number or remembered rule on it';
  return { auto: false, pid: '', how: hits.length > 1 ? 'po-several' : '', why: why, cands: candidates(item, Object.assign({}, ctx, { idx: X }), hits) };
}
/* patch INVJOB2: the PO's job vs the street address on the item — '' when they agree (or no other job's street is on it) */
function poVsAddr(text, hit, X){
  var ks = keysIn(text), J = hit.J; if (!ks.length) return '';
  if (J.street && ks.some(function(k){ return k.n === J.street.n && k.st === J.street.st; })) return '';
  var O = null; ks.some(function(k){ return arr(X.byHouse[k.n]).some(function(o){ if (o !== J && o.live && o.street && o.street.st === k.st) { O = o; return true; } return false; }); });
  return O ? 'job number / PO ' + hit.n + ' is ' + J.name + ', but the street address ' + addrTxt(O) + ' on it is ' + O.name + ' — pick the job' : '';
}
/* an invoice number written on it → the one client invoice with that number (a payment: not more than it still owes) */
function invoiceFor(item, invs){
  var L = arr(invs); if (!L.length) return null;
  var ref = poN(item.invRef || (/^(payment|deposit|pay)$/i.test(s(item.kind)) ? '' : item.num));
  if (!ref) { var m = /(?:\binv(?:oice)?\b\.?\s*(?:no\.?|number|#)?\s*:?\s*#?\s*)([A-Za-z]{0,3}-?\d{3,})/i.exec(s(item.memo) + ' ' + s(item.desc)); if (m) ref = poN(m[1]); }
  if (!ref) return null;
  var h = L.filter(function(v){ return !v.deleted && /^(client|customer)$/i.test(s(v.type) || 'client') && (poN(v.invNum) === ref || poN(v.qbNum) === ref); });
  if (h.length !== 1) return h.length > 1 ? { ok: false, why: 'invoice #' + ref + ' is in the CRM ' + h.length + ' times' } : null;
  var v = h[0]; if (!s(v.pid)) return { ok: false, inv: v, why: 'invoice #' + ref + ' has no job' };
  if (/^(payment|deposit|pay)$/i.test(s(item.kind))) { var open = (typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc : require('../../../onesource-core.js')).inv.balance(v);   /* patch MONEYFLOW */ if (cents(item.amount) > cents(open) + 1) return { ok: false, inv: v, why: 'the payment is more than invoice #' + ref + ' still owes (' + money(open) + ')' }; }
  return { ok: true, inv: v, why: 'invoice #' + ref + ' is on this job' };
}
function addrTxt(J){ return s(J.p.address || J.p.jobAddress || J.p.siteAddress).split(',')[0] || (J.street.n + ' ' + J.street.st); }
/* the likely jobs, each with why — none is picked */
function candidates(item, ctx, numHits){
  var X = ctx.idx || index(ctx.jobs || ctx.projects), text = textOf(item), by = {};
  function add(J, score, why, how){ if (!J || !J.live) return; var c = by[J.id] || (by[J.id] = { pid: J.id, name: J.name, score: 0, why: [], how: how }); if (score > c.score) { c.score = score; c.how = how; } if (why && c.why.indexOf(why) < 0) c.why.push(why); }
  arr(numHits).forEach(function(h){ add(h.J, 70, 'job number ' + h.n + ' is on it (another job\'s number is too)', 'po-several'); });
  keysIn(text).forEach(function(k){ arr(X.byHouse[k.n]).forEach(function(J){ if (J.street.st === k.st) add(J, 65, 'the street address ' + addrTxt(J) + ' is on it', 'address'); else if (J.street.st.length >= 4 && k.st.length >= 4 && lev1(J.street.st, k.st)) add(J, 45, 'a street address close to ' + addrTxt(J) + ' is on it (one letter differs)', 'address-near'); }); });
  var words = {}; (' ' + nk(text) + ' ').split(' ').forEach(function(w){ if (w) words[w] = 1; });
  Object.keys(words).forEach(function(w){ arr(X.byCust[w]).forEach(function(J){ if (J.custT.every(function(t){ return words[t]; })) add(J, 55, 'the customer ' + J.cust + ' is named on it', 'customer'); }); });
  arr(ctx.extra).forEach(function(e){ var J = X.byId[s(e.pid)]; if (J) add(J, Math.min(60, num(e.score) || 40), s(e.why), s(e.how) || 'hint'); });
  var vk = vendorKey(vendorOf(item)), u = ctx.usual && vk ? ctx.usual[vk] : null;
  if (u) { var tot = 0; Object.keys(u).forEach(function(k){ tot += u[k]; }); Object.keys(u).forEach(function(k){ if (u[k] >= 2 && u[k] / tot >= 0.5) add(X.byId[k], 35, 'this vendor\'s usual job lately (' + u[k] + ' of ' + tot + ')', 'usual'); }); }
  return Object.keys(by).map(function(k){ var c = by[k]; c.score += (c.why.length - 1) * 5; c.why = c.why.join(' · '); return c; }).sort(function(a, b){ return b.score - a.score; }).slice(0, 3);
}
/* the vendor → job counts of the last 60 days (for "this vendor's usual job") */
function usualMap(expenses, today){
  var since = (today ? Date.parse(today) : Date.now()) - 60 * 864e5, m = {};
  arr(expenses).forEach(function(e){ if (!s(e.pid) || e.deleted) return; var t = Date.parse(s(e.date).slice(0, 10)); if (isFinite(t) && t < since) return; var vk = vendorKey(e.vendor || e.payee || e.desc); if (!vk) return; var x = m[vk] || (m[vk] = {}); x[e.pid] = (x[e.pid] || 0) + 1; });
  return m;
}

/* ── the question in plain words ── */
function question(it){
  var a = money(it.amount), who = s(it.vendor || it.who || it.name) || 'someone', d = it.date ? md(it.date) : '';
  switch (s(it.kind)) {
    case 'card': return 'Which job is this ' + a + ' ' + who + ' charge' + (d ? ' from ' + d : '') + ' for?';
    case 'receipt': case 'expense': return 'Which job is this ' + a + ' ' + who + ' receipt' + (d ? ' from ' + d : '') + ' for?';
    case 'bill': case 'sub': case 'supplier': return 'Which job is this ' + a + ' bill from ' + who + (d ? ' (' + d + ')' : '') + ' for?';
    case 'pay': case 'payment': return 'Which invoice is this ' + a + ' payment from ' + who + (d ? ' (' + d + ')' : '') + ' for?';
    case 'invoice': case 'client': return 'Which job is this ' + a + ' invoice to ' + who + (d ? ' (' + d + ')' : '') + ' for?';
    case 'line': return 'Which job is this ' + a + ' line on the ' + who + ' statement for?';
    default: return s(it.title) || ('Which job is this ' + a + ' from ' + who + ' for?');
  }
}

/* ── split across jobs: every part has a job and an amount, no job twice, and they add up to the cent ── */
function splitCheck(total, parts){
  var P = arr(parts).map(function(x){ return { pid: s(x.pid), amount: r2(x.amount) }; });
  if (P.length < 2) return { ok: false, error: 'A split needs at least two jobs.' };
  if (P.some(function(x){ return !x.pid; })) return { ok: false, error: 'Pick a job for every part.' };
  if (P.some(function(x){ return !(x.amount > 0); })) return { ok: false, error: 'Every part needs an amount above $0.' };
  var seen = {}; if (P.some(function(x){ if (seen[x.pid]) return true; seen[x.pid] = 1; return false; })) return { ok: false, error: 'The same job is in the split twice.' };
  var sum = P.reduce(function(t, x){ return t + cents(x.amount); }, 0), want = cents(Math.abs(num(total)));
  if (sum !== want) return { ok: false, sum: sum / 100, error: 'The parts add up to ' + money(sum / 100) + ' — they must add up to ' + money(want / 100) + ' (' + (sum > want ? money((sum - want) / 100) + ' too much' : money((want - sum) / 100) + ' short') + ').' };
  return { ok: true, parts: P, sum: sum / 100 };
}

/* ── possible duplicates: the same vendor + amount within 3 days ── */
function dupGroups(items, days){
  days = days == null ? 3 : days; var g = {};
  arr(items).forEach(function(x){ var vk = vendorKey(vendorOf(x)), c = Math.abs(cents(x.amount != null ? x.amount : x.amt)); var t = Date.parse(s(x.date).slice(0, 10)); if (!vk || !c || !isFinite(t)) return; var k = vk + '|' + c; (g[k] = g[k] || []).push({ x: x, t: t }); });
  var out = [];
  Object.keys(g).forEach(function(k){
    var L = g[k].sort(function(a, b){ return a.t - b.t; }), cur = [L[0]];
    for (var i = 1; i <= L.length; i++) {
      if (i < L.length && L[i].t - cur[cur.length - 1].t <= days * 864e5) { cur.push(L[i]); continue; }
      if (cur.length >= 2) out.push(cur.map(function(z){ return z.x; }));
      if (i < L.length) cur = [L[i]];
    }
  });
  return out;
}

/* ── the effect of an answer on one job's profit: m = { contract, co, billed, cost } ── */
function effect(m, delta, side){
  m = m || {}; var rev = num(m.contract) + num(m.co), cost = num(m.cost), billed = num(m.billed), d = num(delta);
  var cost2 = side === 'income' ? cost : cost + d, billed2 = side === 'income' ? billed + d : billed;
  var pb = rev - cost, pa = rev - cost2;
  return { contract: rev, billed: billed, billedAfter: billed2, cost: cost, costAfter: cost2, profitBefore: r2(pb), profitAfter: r2(pa),
    marginBefore: rev > 0 ? Math.round(pb / rev * 100) : null, marginAfter: rev > 0 ? Math.round(pa / rev * 100) : null };
}

/* ── the P&L check: what makes the P&L uncertain, per company (class) and in total ── */
var COMPANIES = ['Construction', 'Mitigation', 'Environmental'];
function pnlCheck(d){
  d = d || {}; var lines = [
    { k: 'questions', t: 'Items waiting for a job (Questions)', L: arr(d.questions) },
    { k: 'uncat', t: 'Costs with no category (on a job or overhead)', L: arr(d.uncategorized) },
    { k: 'nocost', t: 'Jobs billed with no costs recorded', L: arr(d.billedNoCost) },
    { k: 'dups', t: 'Possible duplicates (same vendor + amount within 3 days)', L: arr(d.dups) },
    { k: 'qb', t: 'Items that differ from QuickBooks', L: arr(d.qbDiff), later: d.qbDiff == null }];
  var by = {}; COMPANIES.concat(['Total']).forEach(function(c){ by[c] = {}; });
  lines.forEach(function(l){ COMPANIES.forEach(function(c){ var x = l.L.filter(function(i){ return (s(i.company) || 'Construction') === c; }); by[c][l.k] = { n: x.length, amt: r2(x.reduce(function(t, i){ return t + Math.abs(num(i.amount)); }, 0)) }; });
    by.Total[l.k] = { n: l.L.length, amt: r2(l.L.reduce(function(t, i){ return t + Math.abs(num(i.amount)); }, 0)) }; });
  var open = lines.reduce(function(t, l){ return t + l.L.length; }, 0);
  return { lines: lines.map(function(l){ return { k: l.k, t: l.t, n: l.L.length, later: !!l.later }; }), by: by, clean: open === 0, open: open };
}

var API = { v: 1, certain: certain, decide: decide, candidates: candidates, invoiceFor: invoiceFor, index: index, textOf: textOf, tokens: tokens, jobNums: jobNums, exactNumber: exactNumber,
  vendorOf: vendorOf, vendorKey: vendorKey, makeRule: makeRule, ruleId: ruleId, ruleFor: ruleFor, ruleHits: ruleHits, ruleList: ruleList, ruleText: ruleText, setRules: setRules, rulesNow: rulesNow,
  patternFor: patternFor, keysIn: keysIn, usualMap: usualMap, question: question, splitCheck: splitCheck, dupGroups: dupGroups, effect: effect, pnlCheck: pnlCheck, companyOf: companyOf,
  liveJob: liveJob, COMPANIES: COMPANIES, nk: nk, money: money };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcMatchOk = API;
})(typeof window !== 'undefined' ? window : this);
