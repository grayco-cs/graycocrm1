/* ============================================================================
   GrayCo — WHICH INVOICE IS THIS PAYMENT FOR? (patch CLOSEOUT2, owner 12/17)   netlify/functions/_lib/paymatch.js
   Owner: "auto mark paid should be able to guess what invoice a payment is belonging to by names address jobs names POs etc".

   match(payment, ctx) looks at every OPEN customer invoice (not paid, not a draft, not void / archived) and scores it by keys:
     strong:     the payment is recorded on the invoice's job · the job's PO in the payment's memo / reference · the invoice number in
                 the memo / reference · the customer name (normalized: case, punctuation, LLC / Inc, "Last, First") · the property
                 address (USPS-normalized: St/Street, N/North, unit, ZIP)
     supporting: the job name in the memo · the payment date on / after the invoice date
     amount:     exact (the invoice amount) · the remaining balance · less than the balance (a part payment) · more than the balance (✗)
   AUTO (mark paid / lower the balance) only when: at least one strong key, the amount agrees (exact or the remaining balance — a part
   payment only with the invoice number or two strong keys), nothing contradicts (another customer name / address on the payment, an
   amount over the balance, a date long before the invoice) and NO other open invoice is just as good (a strong key and an agreeing
   amount). The amount alone is never enough, and never when 2+ open invoices have that amount.
   Everything else → "ask": the office card "Which invoice is this payment for?" with the top 3.
   The name / address normalizers are copied from qbmatch-core.js (patch QBMATCH, branch feat-qbmatch) word for word.
   Pure: no I/O. module.exports in node.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[$,\s]/g, ''), neg = /^\(.*\)$/.test(t) || /-$/.test(t); t = t.replace(/[()]/g, '').replace(/-$/, ''); var x = parseFloat(t); return isFinite(x) ? (neg ? -Math.abs(x) : x) : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function nk(v){ return low(v).replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim(); }
function day(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function dayNum(d){ var t = Date.parse(day(d) + 'T12:00:00Z'); return isFinite(t) ? Math.round(t / 864e5) : null; }
/* ── copied from qbmatch-core.js (patch QBMATCH) ── */
var ENTITY = { llc: 1, inc: 1, incorporated: 1, co: 1, corp: 1, corporation: 1, company: 1, ltd: 1, limited: 1, pllc: 1, pc: 1, lp: 1, llp: 1, plc: 1, lc: 1 };
function custPart(v){ var t = s(v); var i = t.indexOf(':'); return i > 0 ? t.slice(0, i).trim() : t; }
function jobPart(v){ var t = s(v); var i = t.indexOf(':'); return i > 0 ? t.slice(i + 1).trim() : ''; }
function normName(v){
  var t = custPart(v).replace(/\(\s*\d+\s*\)\s*$/, '').replace(/\(deleted\)/i, '').trim();
  var m = /^([^,]+),\s*([^,]+)$/.exec(t);
  if (m) { var after = nk(m[2]).replace(/\b([a-z]) (?=[a-z]\b)/g, '$1'); if (!ENTITY[after.replace(/\s+/g, '')] && /^[a-z][a-z.' -]*$/i.test(m[1]) && /^[a-z][a-z.' -]*$/i.test(m[2]) && m[1].trim().split(/\s+/).length <= 2 && m[2].trim().split(/\s+/).length <= 2) t = m[2] + ' ' + m[1]; }
  t = low(t).replace(/&amp;/g, '&').replace(/[&+]/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  t = t.replace(/\b([a-z]) ([a-z]) ([a-z])\b/g, '$1$2$3').replace(/\b([a-z]) ([a-z])\b/g, '$1$2');   /* "l l c" → "llc" */
  var w = t.split(' ').filter(Boolean);
  if (w[0] === 'the' && w.length > 1) w.shift();
  while (w.length > 1 && ENTITY[w[w.length - 1]]) w.pop();
  return w.join(' ');
}
/* addresses (USPS style) → { num, pre, name, suf, unit, zip, key } */
var DIR = { north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' };
var SUF = { street: 'st', st: 'st', str: 'st', avenue: 'ave', ave: 'ave', av: 'ave', avn: 'ave', drive: 'dr', dr: 'dr', drv: 'dr', road: 'rd', rd: 'rd', lane: 'ln', ln: 'ln',
  cove: 'cv', cv: 'cv', court: 'ct', ct: 'ct', circle: 'cir', cir: 'cir', boulevard: 'blvd', blvd: 'blvd', place: 'pl', pl: 'pl', parkway: 'pkwy', pkwy: 'pkwy', pky: 'pkwy',
  highway: 'hwy', hwy: 'hwy', trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter', way: 'way', wy: 'way', square: 'sq', sq: 'sq', loop: 'loop', pike: 'pike', point: 'pt', pt: 'pt',
  crossing: 'xing', xing: 'xing', bend: 'bnd', bnd: 'bnd', ridge: 'rdg', rdg: 'rdg', hollow: 'holw', holw: 'holw', heights: 'hts', hts: 'hts', expressway: 'expy', expy: 'expy',
  freeway: 'fwy', fwy: 'fwy', alley: 'aly', aly: 'aly', run: 'run', path: 'path', walk: 'walk', row: 'row', plaza: 'plz', plz: 'plz', cove_: 'cv', park: 'park', cres: 'cres', crescent: 'cres' };
var UNITW = { apt: 1, apartment: 1, unit: 1, ste: 1, suite: 1, bldg: 1, building: 1, lot: 1, rm: 1, room: 1, fl: 1, floor: 1, spc: 1, space: 1, trlr: 1, no: 1 };
var STATES = 'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc tennessee mississippi arkansas alabama kentucky missouri georgia'.split(' ');
var STATE = {}; STATES.forEach(function(x){ STATE[x] = 1; });
function normAddr(v){
  var t = low(v).replace(/#\s*/g, ' unit ').replace(/\bp\.?\s?o\.? box\b/g, 'pobox');
  if (!t) return null;
  var segs = t.split(/[,\n;]+/).map(function(x){ return x.replace(/[^a-z0-9 -]+/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  var si = -1; for (var i = 0; i < segs.length; i++) { if (/^\d{1,6}[a-z]?\s+[a-z0-9]/.test(segs[i]) && !/^\d{5}$/.test(segs[i])) { si = i; break; } }
  if (si < 0) return null;
  var tok = segs[si].split(' '), rest = segs.slice(si + 1).join(' ').split(' ').filter(Boolean), n = tok.shift().replace(/[a-z]$/, '');
  var st = [], unit = '', tail = [];
  for (var j = 0; j < tok.length; j++) {
    var w = tok[j];
    if (UNITW[w] && j + 1 < tok.length && j > 0) { unit = tok[j + 1]; tail = tok.slice(j + 2); break; }
    if (/^\d{5}$/.test(w) && j > 0) { tail = tok.slice(j); break; }
    if (STATE[w] && j > 1 && (j + 1 === tok.length || /^\d{5}$/.test(tok[j + 1]))) { tail = tok.slice(j); break; }
    st.push(w);
  }
  /* a unit written in its own part: "88 Elm Ave, Suite 200, …" */
  if (!unit && rest.length >= 2 && UNITW[rest[0]]) { unit = rest[1]; rest = rest.slice(2); }
  var zipM = (tail.concat(rest).join(' ').match(/\b(\d{5})(?:\s?\d{4})?\b/g) || []).filter(function(z){ return /^\d{5}/.test(z); });
  var zip = zipM.length ? zipM[zipM.length - 1].slice(0, 5) : '';
  st = st.map(function(w){ return DIR[w] ? DIR[w] : SUF[w] ? SUF[w] : w; });
  var pre = '', post = '';
  if (st.length > 1 && DIR[st[0]]) pre = DIR[st.shift()];
  /* the suffix is the LAST suffix word; words after it are the city (no commas) — a highway keeps its number */
  var k = -1; for (var q = st.length - 1; q >= 1; q--) { if (isSuf(st[q])) { k = q; break; } }
  var suf = '', nameW = st;
  if (k >= 1) {
    if (st[k] === 'hwy' && /^\d+$/.test(st[k + 1] || '')) { nameW = ['hwy', st[k + 1]]; suf = ''; }
    else {
      suf = st[k]; var after = st.slice(k + 1);
      if (after.length && DIR[after[0]] && after.length === 1) post = DIR[after[0]];
      nameW = st.slice(0, k);
    }
  } else if (st.length > 1 && DIR[st[st.length - 1]]) { post = DIR[st.pop()]; nameW = st; }
  nameW = nameW.filter(function(w){ return w !== 'us' && w !== 'state'; });
  var name = nameW.join(' ');
  if (!n || !name) return null;
  unit = unit.replace(/^0+(?=\d)/, '');
  return { num: n, pre: pre, name: name, suf: suf, post: post, unit: unit, zip: zip, key: [n, pre, name, suf, post].filter(Boolean).join(' ') + (unit ? ' #' + unit : '') + (zip ? ' ' + zip : '') };
}
var SUFV = {}; Object.keys(SUF).forEach(function(k){ SUFV[SUF[k]] = 1; });
function isSuf(w){ return !!SUFV[w] && !DIR[w]; }
/* two addresses: 'match' (number + street + ZIP agree), 'nozip' (number + street agree, a ZIP missing on one side), 'diff', '' (one missing) */
function addrCmp(a, b){
  if (!a || !b) return '';
  if (a.num !== b.num || a.name !== b.name) return 'diff';
  if (a.pre && b.pre && a.pre !== b.pre) return 'diff';
  if (a.suf && b.suf && a.suf !== b.suf) return 'diff';
  if (a.unit && b.unit && a.unit !== b.unit) return 'diff';
  if (a.zip && b.zip) return a.zip === b.zip ? 'match' : 'diff';
  return 'nozip';
}
/* ── end of the copy ── */

function money(v){ var n = Math.round(num(v) * 100) / 100; return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function payText(p){ return [p.memo, p.ref, p.reference, p.note, p.notes, p.desc, p.description, p.checkNo, p.check, p.invNum, p.invoice, p.po].map(s).filter(Boolean).join(' | '); }
function payName(p){ return s(p.payer || p.customer || p.client || p.from || p.name || p.payerName); }
function tokens(t){ var o = {}; s(t).split(/[^A-Za-z0-9-]+/).forEach(function(a){ a = low(a).replace(/^-+|-+$/g, ''); if (a) { o[a] = 1; o[a.replace(/-/g, '')] = 1; } }); return o; }
function invNo(iv){ return s(iv.invNum || iv.number || iv.num || iv.invoiceNumber); }
function invAmt(iv){ return num(iv.amt != null ? iv.amt : iv.amount); }
function balanceOf(iv){ return require('../../../onesource-core.js').inv.balance(iv); }   /* patch MONEYFLOW: the one paid / owed rule */
function openInvoice(iv){
  if (!iv || !s(iv.id)) return false;
  var t = low(iv.type); if (t && t !== 'client') return false; if (!t && (iv.sub || iv.subId || iv.vendor)) return false;
  if (iv.deleted || iv.archived || iv.paid === true || /paid|void|cancel|deleted|archiv|draft|reject/i.test(s(iv.status))) return false;
  return invAmt(iv) > 0 && balanceOf(iv) > 0.005;
}
/* the keys of one invoice for one payment */
function keysFor(pay, iv, job){
  job = job || {};
  var k = { strong: [], support: [], contra: [] }, txt = payText(pay), tk = tokens(txt), amt = cents(pay.amount != null ? pay.amount : pay.amt);
  if (s(pay.pid) && s(pay.pid) === s(iv.pid)) k.strong.push('recorded on the job');
  var po = s(job.autoPO || job.poNumber || job.po || iv.po).replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  if (po.length >= 3 && (tk[po] || low(s(pay.po)).replace(/[^a-z0-9]/g, '') === po)) k.strong.push('PO ' + s(job.autoPO || job.po || iv.po));
  var no = low(invNo(iv)).replace(/^#/, '');
  if (no.length >= 3 && (tk[no] || tk[no.replace(/-/g, '')] || tk['inv' + no] || tk['invoice' + no])) k.strong.push('invoice # ' + invNo(iv));
  var pn = normName(payName(pay)), cn = normName(s(iv.client || iv.customer || job.client || job.customer));
  if (pn && cn) { if (pn === cn) k.strong.push('customer name'); else if (pn.split(' ').length > 1 && cn.split(' ').length > 1) k.contra.push('another customer name (' + payName(pay) + ')'); }
  var pa = normAddr(s(pay.address || pay.jobAddress)), ja = normAddr(s(job.address || iv.address || iv.jobAddress));
  var ac = addrCmp(pa, ja);
  if (ac === 'match' || ac === 'nozip') k.strong.push('address'); else if (ac === 'diff') k.contra.push('another address');
  var jn = nk(job.name || iv.project || iv.projName);
  if (jn.length >= 5 && (' ' + nk(txt) + ' ').indexOf(' ' + jn + ' ') >= 0) k.support.push('job name');
  var pd = dayNum(pay.date || pay.at), id = dayNum(iv.date || iv.created || iv.createdAt);
  if (pd != null && id != null) { if (pd >= id - 3) k.support.push('date after the invoice'); else if (pd < id - 30) k.contra.push('paid long before the invoice'); }
  var bal = Math.round(balanceOf(iv) * 100), full = Math.round(invAmt(iv) * 100);
  k.amount = amt === full && bal === full ? 'exact' : amt === bal ? 'balance' : amt > 0 && amt < bal ? 'partial' : amt > bal ? 'over' : 'none';
  if (k.amount === 'over') k.contra.push('more than the balance (' + money(bal / 100) + ')');
  k.score = k.strong.length * 3 + k.support.length + (k.amount === 'exact' || k.amount === 'balance' ? 3 : k.amount === 'partial' ? 1 : 0) - k.contra.length * 4;
  k.amountOk = k.amount === 'exact' || k.amount === 'balance';
  return k;
}
function label(iv, job){ return (invNo(iv) ? '#' + invNo(iv) + ' · ' : '') + s((job && job.name) || iv.project || iv.client || iv.id) + ' · ' + money(invAmt(iv)) + (balanceOf(iv) < invAmt(iv) - 0.005 ? ' (balance ' + money(balanceOf(iv)) + ')' : ''); }
/* → { decision: 'auto' | 'ask' | 'none', pick, top: [{ invoiceId, pid, label, amount, balance, keys, score, why }], how, partial } */
function match(pay, ctx){
  ctx = ctx || {}; var jobs = {}; arr(ctx.projects).forEach(function(p){ if (s(p.id)) jobs[s(p.id)] = p; });
  var amt = Math.round(num(pay && (pay.amount != null ? pay.amount : pay.amt)) * 100) / 100;
  if (!pay || !(amt > 0)) return { decision: 'none', top: [], why: 'no amount' };
  var c = arr(ctx.invoices).filter(openInvoice).map(function(iv){ var job = jobs[s(iv.pid)] || null, k = keysFor(pay, iv, job);
    return { invoiceId: s(iv.id), pid: s(iv.pid), label: label(iv, job), amount: Math.round(invAmt(iv) * 100) / 100, balance: balanceOf(iv), keys: k, score: k.score,
      why: k.strong.concat(k.support).concat(k.amount !== 'none' ? ['amount ' + k.amount] : []).join(' + ') + (k.contra.length ? ' ✗ ' + k.contra.join(', ') : '') }; })
    .filter(function(x){ return x.keys.strong.length || x.keys.support.length || x.keys.amount !== 'none'; })
    .sort(function(a, b){ return b.score - a.score || (a.invoiceId < b.invoiceId ? -1 : 1); });
  var top = c.slice(0, 3); if (!top.length) return { decision: 'none', top: [], why: 'no open customer invoice fits' };
  var best = top[0], k = best.keys;
  var good = function(x){ return x.keys.strong.length > 0 && !x.keys.contra.length && (x.keys.amountOk || x.keys.amount === 'partial'); };
  var rivals = c.slice(1).filter(function(x){ return good(x) && (x.keys.amountOk || x.score >= best.score); });
  var sameAmt = c.filter(function(x){ return Math.round(x.balance * 100) === Math.round(amt * 100) || Math.round(x.amount * 100) === Math.round(amt * 100); }).length;
  var partialOk = k.amount === 'partial' && (k.strong.some(function(x){ return /^invoice #/.test(x); }) || k.strong.length >= 2);
  var strongOk = k.strong.length > 0 && !(k.strong.length === 1 && k.strong[0] === 'recorded on the job' && sameAmt >= 2);
  if (strongOk && !k.contra.length && (k.amountOk || partialOk) && !rivals.length)
    return { decision: 'auto', pick: best, top: top, partial: k.amount === 'partial', how: 'matched by ' + k.strong.concat(k.support).join(' + ') + ' + amount ' + (k.amount === 'exact' ? 'exact' : k.amount === 'balance' ? '= the remaining balance' : 'part payment (lowers the balance)') };
  return { decision: 'ask', top: top, why: !k.strong.length ? 'only the amount' + (sameAmt >= 2 ? ' (' + sameAmt + ' open invoices have it)' : '') : rivals.length ? 'another invoice fits as well' : k.contra.length ? k.contra.join(', ') : 'the amount does not agree' };
}
/* patch ACCTANS (owner 12/24: "… match it to the correct job"): the ONE job a payment belongs to → { pid, how } or null. The job written on
   it, else its PO, address, customer name and job name: every key that says something must leave the same single job. Two → null, no guess. */
function jobOf(pay, projects){
  var L = arr(projects).filter(function(p){ return s(p.id) && p.deleted !== true && !p.archived && !/lost|dead|cancel|archiv|void/i.test(s(p.status)); }), want = s(pay && (pay.pid || pay.projectId || pay.jobId));
  if (!pay) return null;
  if (want) { var at = L.filter(function(p){ return s(p.id) === want; })[0]; return at ? { pid: want, how: 'recorded on the job' } : null; }
  var txt = payText(pay), tk = tokens(txt), ppo = low(s(pay.po)).replace(/[^a-z0-9]/g, ''), pn = normName(payName(pay)), pa = normAddr(s(pay.address || pay.jobAddress)), nt = ' ' + nk(txt) + ' ', hits = null, how = [];
  function key(label, f){ var h = L.filter(f).map(function(p){ return s(p.id); }); if (!h.length) return; how.push(label); hits = hits ? hits.filter(function(x){ return h.indexOf(x) >= 0; }) : h; }
  key('PO', function(p){ var po = s(p.autoPO || p.poNumber || p.po).replace(/[^A-Za-z0-9]/g, '').toLowerCase(); return po.length >= 3 && (!!tk[po] || ppo === po); });
  key('address', function(p){ var c = addrCmp(pa, normAddr(s(p.address))); return c === 'match' || c === 'nozip'; });
  key('customer name', function(p){ return !!pn && pn.length >= 4 && [p.client, p.customer, p.clientName].some(function(x){ return s(x) && normName(x) === pn; }); });
  key('job name', function(p){ var jn = nk(p.name); return jn.length >= 5 && nt.indexOf(' ' + jn + ' ') >= 0; });
  return hits && hits.length === 1 ? { pid: hits[0], how: 'matched by ' + how.join(' + ') } : null;
}
module.exports = { jobOf: jobOf, match: match, keysFor: keysFor, openInvoice: openInvoice, balanceOf: balanceOf, normName: normName, normAddr: normAddr, addrCmp: addrCmp, money: money };
