/* ============================================================================
   GrayCo — IMPORT & MATCH: the rules (patch QBMATCH, owner 12/16).   /qbmatch-core.js
   Owner: "We are putting all info into [the accounting system] still and we will transfer it over next week. It needs to make sure
   everything goes in and matches correctly by different ways, just make sure it's 100% and if not office needs to approve — but
   address, PO and customer names can match things 100% easy; job names, amounts, dates."

   Pure (no page, no cloud): tools/tests/test_QBMATCH_fn.mjs runs it in node. The page part is /qbmatch-ui.js.
   It reads the accounting exports with the accounting import's own parser (window._gcQbMatch — patch QBCSV) and adds:
     1. KEYS. Every row has an accounting key (type + number, or type + date + amount + name when there is no number) and a row hash
        (date, number, name, amount, open balance, memo). The same row again (same hash) is "already imported" — never twice.
        The same transaction in two reports (an invoice in the Invoice List and in Sales by Customer) is one row.
     2. MATCH by independent keys against the CRM's customers, jobs, subs and the invoices / bills already in it.
          strong:     PO / job number · property address (number + street + ZIP, USPS-normalized: St/Street, N/North, Ste/Suite/#)
                      · customer name (case, punctuation, LLC / Inc, "&" / "and", "Last, First") · invoice / bill number
          supporting: job name (fuzzy) · amount to the cent · date inside the job's dates · payment ↔ invoice
        100% (automatic) ONLY when the strong keys agree — PO + customer, address + customer, PO + address, or invoice # + amount —
        or (patch QBJOB) the row itself names one job: its claim number, its address, or the job on the line. The customer's name alone, or
        his own billing address, is never enough, and a job still in the pipeline never gets an invoice by itself —
        nothing contradicts (another job's PO in the memo, another address, another customer name, an amount a cent off, a date far
        outside the job), and no other job is just as good. The record says how: "matched by address + customer name".
        Everything else is an office card "Check this match": the row, the top 3 candidates with each key ✓ / ✗, ✅ This one /
        🆕 Create new / ✖ Skip. Nothing new (customer / job) is ever made by itself.
     3. RECONCILE to the cent: every "Total for …" line in a file against the rows read under it; per customer, the accounting total
        against what is in the CRM (open office cards / skips explain the difference); per job, contract + change orders vs invoiced
        vs paid vs open, and bills vs budget. "✅ 98% matched automatically · 37 need office · totals match" / "✗ off by $X on <job>".
     4. HISTORY ONLY: every record it makes or touches is marked imported (importedHistory, noSend, noAutomations, historyOnly): nothing
        is sent to anyone, no reminders, no thank-yous, no job stage moves, no customer-message approvals.
   Never invents an amount: every amount is the file's. Prices / amounts are staff-only (admins + the office see these screens).
   API: window._gcQbmCore (module.exports in node)
   ========================================================================== */
(function (G) {
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[$,\s]/g, ''), neg = /^\(.*\)$/.test(t) || /-$/.test(t); t = t.replace(/[()]/g, '').replace(/-$/, ''); var x = parseFloat(t); return isFinite(x) ? (neg ? -Math.abs(x) : x) : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function cents(v){ return Math.round(num(v) * 100); }
function money(v){ var n = r2(v); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function hash(t){ var h = 5381; t = s(t); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
/* patch SIGNFIRST (owner 12/28): a change order counts when the customer signed it, or it is billed already (/signfirst-core.js) */
function coIn(c, p, invs, cos){ var R = typeof window !== 'undefined' && window && window._gcSignFirstCore; if (!R && typeof require === 'function') { try { R = require('./signfirst-core.js'); } catch (e) { R = null; } } return R ? R.coCounts(c, { invs: Array.isArray(invs) ? invs : [], job: p, cos: cos }) : !!(c.signedAt || /signed|approved/i.test(s(c.status))) && !/void|declined/i.test(s(c.status)); }
function nk(v){ return low(v).replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim(); }
function day(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function dayNum(d){ var t = Date.parse(day(d) + 'T12:00:00Z'); return isFinite(t) ? Math.round(t / 864e5) : null; }

/* ═════════ 1. NORMALIZERS ═════════ */
/* customer / company names: "Whitfield, Dana" = "Dana Whitfield"; "Oakline Properties, LLC" = "Oakline Properties"; "&" = "and" */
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
/* addresses written inside a memo: "88 Elm Ave water line" → [{…}] (each house number with the words after it) */
function addrsInText(t){
  var out = [], segs = s(t).split(/[,;\n]+/);
  segs.forEach(function(seg, si){
    var words = seg.replace(/#\s*/g, ' unit ').split(/\s+/);
    for (var i = 0; i < words.length; i++) {
      if (!/^\d{1,6}[a-z]?$/i.test(words[i])) continue;
      if (i > 0 && /^(po|p\.o\.|#|no\.?|inv|invoice|bill|check|ck|job)$/i.test(words[i - 1])) continue;
      var piece = words.slice(i, i + 7).join(' ') + (segs[si + 1] ? ', ' + segs.slice(si + 1).join(', ') : '');
      var a = normAddr(piece); if (a && /[a-z]/.test(a.name)) out.push(a);
    }
  });
  return out;
}
function poNorm(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function posInText(t){ return (s(t).toUpperCase().match(/\b[A-Z]{1,4}[- #]?\d{3,8}[A-Z]?\b|\b\d{4,8}\b/g) || []).map(poNorm); }
var STOPW = { the: 1, and: 1, for: 1, inc: 1, llc: 1, job: 1, draw: 1, final: 1, invoice: 1, deposit: 1, labor: 1, materials: 1, project: 1, repair: 1, work: 1, extra: 1, with: 1 };
function words(t){ return nk(t).split(' ').filter(function(w){ return w.length >= 3 && !STOPW[w] && !/^\d+$/.test(w); }); }

/* ═════════ 2. READING THE FILES ═════════ */
function FIELDS(){ return {
  name: ['customer', 'vendor', 'name', 'display name', 'customer display name', 'vendor display name', 'company', 'company name', 'customer name', 'vendor name', 'supplier', 'customer full name', 'vendor full name'],
  full: ['full name', 'contact', 'contact name'],
  address: ['billing address', 'address', 'bill address', 'shipping address', 'ship address', 'street address', 'job address', 'service address', 'mailing address'],
  street: ['billing street', 'street', 'billing address line 1', 'address line 1', 'bill street', 'street 1'],
  city: ['billing city', 'city', 'bill city'], state: ['billing state', 'state', 'bill state'], zip: ['billing zip', 'zip', 'zip code', 'postal code', 'billing postal code', 'bill zip'],
  phone: ['phone', 'phone numbers', 'phone number', 'main phone', 'mobile', 'mobile phone'], email: ['email', 'e-mail', 'email address', 'main email'],
  po: ['p.o. number', 'po number', 'po #', 'p.o. #', 'po', 'p.o.', 'po no.', 'p.o. no.', 'customer po', 'customer p.o.', 'purchase order', 'purchase order number', 'job number', 'job #', 'job no.', 'job no', 'project number', 'claim number'],
  openBal: ['open balance', 'balance'] }; }
function hn(h){ return low(h).replace(/\s+/g, ' ').replace(/[:*]\s*$/, '').trim(); }
function colMap(head){ var F = FIELDS(), m = {}; head.forEach(function(h, j){ var x = hn(h); Object.keys(F).forEach(function(f){ if (m[f] === undefined && F[f].indexOf(x) >= 0) m[f] = j; }); }); return m; }
/* a customer / vendor contact list → { kind:'customers'|'vendors', recs:[{ name, full, address, phone, email, line }] } */
function parseList(text, P){
  var rows = P.parseCsv(text), best = null;
  for (var i = 0; i < Math.min(rows.length, 25); i++) {
    var m = colMap(rows[i] || []), hits = Object.keys(m).length;
    if (m.name !== undefined && (m.address !== undefined || m.street !== undefined || m.phone !== undefined || m.email !== undefined) && (!best || hits > best.hits)) best = { row: i, m: m, hits: hits };
  }
  if (!best) return null;
  var title = rows.slice(0, best.row).map(function(r){ return r.filter(Boolean).join(' '); }).join(' · ');
  var nameH = hn(rows[best.row][best.m.name]);
  var kind = /vendor|supplier/.test(low(title)) || /vendor|supplier/.test(nameH) ? 'vendors' : 'customers';
  var recs = [], g;
  for (var k = best.row + 1; k < rows.length; k++) {
    var r = rows[k] || []; if (!r.filter(Boolean).length) continue;
    g = function(f){ return best.m[f] !== undefined ? s(r[best.m[f]]) : ''; };
    var name = g('name'); if (!name || /^total\b/i.test(name)) continue;
    var addr = g('address') || [g('street'), g('city'), [g('state'), g('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    recs.push({ line: k + 1, kind: kind === 'vendors' ? 'vendor' : 'customer', name: name, full: g('full'), address: addr, phone: g('phone'), email: g('email') });
  }
  return { kind: kind, label: kind === 'vendors' ? 'Vendor Contact List' : 'Customer Contact List', title: title, recs: recs };
}
/* "Total for X" lines → [{ head, amount, line }] (the amount is the last money cell on the line) */
function parseTotals(text, P){
  var rows = P.parseCsv(text), out = [];
  rows.forEach(function(r, i){
    var ne = (r || []).filter(Boolean); if (!ne.length) return;
    var m = /^total (?:for )?(.+)$/i.exec(ne[0]); if (!m) return;
    var amt = null; for (var j = r.length - 1; j > 0; j--) { if (/^[-($]*\$?[\d,]+(\.\d+)?\)?-?$/.test(s(r[j]))) { amt = r2(r[j]); break; } }
    if (amt === null) return;
    out.push({ head: m[1].replace(/\s*\(deleted\)$/i, '').trim(), amount: amt, line: i + 1 });
  });
  return out;
}
var BS = /accounts? (receivable|payable)|\(a\/[rp]\)|^a\/[rp]\b|checking|savings|\bbank\b|credit card|undeposited|\bvisa\b|mastercard|\bamex\b|american express|line of credit|\bloan\b|liabilit|payable|opening balance|petty cash|clearing|^cash\b/i;
/* the PO / address / city-state-zip columns the transaction parser does not keep */
function extras(text, parsed, P){
  var rows = P.parseCsv(text), hr = (parsed.headerRow || 1) - 1, head = rows[hr] || [], m = colMap(head);
  (parsed.recs || []).forEach(function(rec){
    var r = rows[(rec.line || 0) - 1] || [];
    if (m.po !== undefined) rec.po = s(r[m.po]);
    if (!s(rec.address) && (m.address !== undefined || m.street !== undefined)) rec.address = s(r[m.address !== undefined ? m.address : m.street]);
    if (s(rec.address) && m.zip !== undefined && !/\d{5}/.test(rec.address)) rec.address += ', ' + [s(r[m.city]), s(r[m.state]), s(r[m.zip])].filter(Boolean).join(' ');
  });
}
var PREF = { invoicelist: 1, billlist: 2, transactions: 3, expenses: 4, detail: 5, pl: 6, salesbycustomer: 7, unknown: 8 };
/* files: [{ name, text }] → { files:[{ name, kind, label, rows, totals, error }], rows:[rec], contacts:[rec], totals:[{ file, kind, head, amount, rows }] } */
function readFiles(files, P){
  var out = { files: [], rows: [], contacts: [], totals: [], dupInFiles: 0 }, seen = {};
  var parsed = arr(files).map(function(f){
    var text = s(f.text), name = s(f.name) || 'file', x = P.parseReport(text);
    if (x.error) {
      var L = parseList(text, P);
      if (L && L.recs.length) return { name: name, list: L };
      return { name: name, error: x.error };
    }
    extras(text, x, P);
    return { name: name, rep: x, totals: parseTotals(text, P) };
  });
  parsed.sort(function(a, b){ return (a.rep ? PREF[a.rep.kind] || 8 : 0) - (b.rep ? PREF[b.rep.kind] || 8 : 0); });
  parsed.forEach(function(f){
    if (f.error) { out.files.push({ name: f.name, error: f.error, rows: 0 }); return; }
    if (f.list) { f.list.recs.forEach(function(c){ c.file = f.name; c.acctKey = 'QBM:' + c.kind + ':' + nk(c.name); c.hash = hash([c.name, c.full, c.address, c.phone, c.email].join('|')); out.contacts.push(c); }); out.files.push({ name: f.name, kind: f.list.kind, label: f.list.label, rows: f.list.recs.length }); return; }
    var rep = f.rep, n = 0;
    rep.recs.forEach(function(rec){
      rec.file = f.name; rec.fileKind = rep.kind;
      rec.acctKey = acctKey(rec); rec.hash = rowHash(rec);
      var dk = rec.num && rec.splitPart === 0 ? rec.kind + '|' + poNorm(rec.num) : rec.acctKey + (rec.splitPart ? '|' + rec.splitPart : '');
      if (seen[dk]) { seen[dk].alsoIn = (seen[dk].alsoIn || []).concat([{ file: f.name, amount: rec.amount }]); out.dupInFiles++; return; }
      seen[dk] = rec; out.rows.push(rec); n++;
    });
    /* the "Total for …" lines and the rows under each one (per file) */
    f.totals.forEach(function(t){
      if (BS.test(t.head) || /^(income|expenses?|cost of goods sold|other income|other expenses?)$/i.test(t.head)) return;
      var sum = 0, cnt = 0;
      rep.recs.forEach(function(rec){
        if (rep.kind === 'salesbycustomer' || /by customer|by vendor/i.test(rep.title)) { if (nk(rec.name) === nk(t.head)) { sum += rec.amount; cnt++; } return; }
        (rec.lines || []).forEach(function(l){ if (nk(l.account) === nk(t.head)) { sum += Math.abs(num(l.amount)) * (rec.amount < 0 ? -1 : 1); cnt++; } });
      });
      if (!cnt) return;
      out.totals.push({ file: f.name, kind: rep.kind, head: t.head, amount: t.amount, rows: r2(sum), n: cnt, byCustomer: rep.kind === 'salesbycustomer' });
    });
    out.files.push({ name: f.name, kind: rep.kind, label: rep.label, rows: rep.recs.length, kept: n });
  });
  return out;
}
function acctKey(rec){
  var k = s(rec.kind);
  if (s(rec.qbId)) return 'QBM:' + k + ':id' + s(rec.qbId);
  if (s(rec.num)) return 'QBM:' + k + ':' + poNorm(rec.num) + (/^(bill|vendorcredit|expense|check)$/.test(k) ? ':' + normName(rec.name).split(' ')[0] : '');
  return 'QBM:' + k + ':' + s(rec.date) + ':' + cents(rec.amount) + ':' + normName(rec.name);
}
function rowHash(rec){ return hash([rec.kind, rec.date, rec.num, normName(rec.name), cents(rec.amount), rec.open == null ? '' : cents(rec.open), nk(rec.memo || rec.desc), nk(rec.cust), poNorm(rec.po), nk(rec.address)].join('|')); }

/* ═════════ 3. THE CRM INDEX ═════════ */
function invNo(r){ return poNorm(r && (r.qbNum || r.invNum || r.num || r.invoiceNumber || r.number)); }
function isClientInv(r){ var t = low(r.type); return !/sub|supplier|vendor/.test(t) && !/void|cancel|deleted|draft|denied|rejected/.test(low(r.status)) && r.deleted !== true; }
function isSubInv(r){ return /^(sub|supplier)$/i.test(s(r.type)) && !/void|cancel|deleted|denied|rejected/.test(low(r.status)) && r.deleted !== true; }
function amtOf(r){ return r ? num(r.amt != null && r.amt !== '' ? r.amt : (r.amount != null ? r.amount : r.total)) : 0; }
function keysOf(x){ return [x.qbKey, x.qbcsvKey, x.acctKey].concat(Array.isArray(x.qbKeys) ? x.qbKeys : []).concat(Array.isArray(x.acctKeys) ? x.acctKeys : []).map(s).filter(Boolean); }
function index(crm){
  crm = crm || {};
  var I = { jobs: [], byId: {}, byPO: {}, byNum: {}, byCust: {}, custs: [], custByName: {}, subs: [], subByName: {}, inv: {}, invAmt: {}, sub: {}, keys: {} };
  var custs = arr(crm.customers).filter(function(c){ return !c.deleted; });
  custs.forEach(function(c){
    var x = { id: s(c.id), c: c, name: s(c.name || c.company || c.fullName), names: {}, addr: normAddr(c.address || [c.street, c.city, [c.state, c.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')), phone: s(c.phone).replace(/\D/g, '').slice(-10), email: low(c.email) };
    [c.name, c.company, c.fullName, c.acctName].concat(Array.isArray(c.acctNames) ? c.acctNames : []).forEach(function(n){ var k = normName(n); if (k) x.names[k] = 1; });
    I.custs.push(x); Object.keys(x.names).forEach(function(k){ (I.custByName[k] = I.custByName[k] || []).push(x); });
  });
  arr(crm.projects).filter(function(p){ return p.id && !p.deleted; }).forEach(function(p){
    var cust = custs.filter(function(c){ return s(c.id) && (s(c.id) === s(p.customerId) || s(c.id) === s(p.clientId)); })[0];
    var J = { id: s(p.id), p: p, name: s(p.name), address: s(p.address), addr: normAddr(p.address), client: s(p.client || p.customer || p.clientName), names: {}, pos: [], words: words(p.name),
      lost: /^(lost|cancell?ed|dead|declined|rejected|deleted)$/i.test(s(p.status)) };
    [p.client, p.customer, p.clientName, p.qbClient, p.acctName, cust && cust.name, cust && cust.acctName].forEach(function(n){ var k = normName(n); if (k) J.names[k] = 1; });
    custs.forEach(function(c){ if (normName(c.name) && J.names[normName(c.name)] && c.acctName) J.names[normName(c.acctName)] = 1; });
    [p.autoPO, p.po, p.poNumber, p.jobNumber, p.jobNo, p.claimNumber, p.claimNo, p.number].map(poNorm).forEach(function(x){ if (x.length >= 3 && /\d/.test(x) && J.pos.indexOf(x) < 0) J.pos.push(x); });
    var st = dayNum(p.startDate || p.contractDate || p.signedDate || p.contractSignedAt), en = dayNum(p.completedDate || p.completedAt || p.endDate || p.closedAt);
    J.start = st; J.end = en;
    I.jobs.push(J); I.byId[J.id] = J;
    J.pos.forEach(function(x){ (I.byPO[x] = I.byPO[x] || []).push(J); });
    if (J.addr) (I.byNum[J.addr.num] = I.byNum[J.addr.num] || []).push(J);
    Object.keys(J.names).forEach(function(k){ (I.byCust[k] = I.byCust[k] || []).push(J); });
  });
  arr(crm.subs).concat(arr(crm.vendors)).forEach(function(b){
    var x = { id: s(b.id), b: b, name: s(b.company || b.companyName || b.name), names: {} };
    [b.company, b.companyName, b.name, b.acctName].forEach(function(n){ var k = normName(n); if (k) x.names[k] = 1; });
    I.subs.push(x); Object.keys(x.names).forEach(function(k){ (I.subByName[k] = I.subByName[k] || []).push(x); });
  });
  arr(crm.invs).forEach(function(r){
    keysOf(r).forEach(function(k){ I.keys[k] = r; });
    var n = invNo(r);
    if (isClientInv(r)) { if (n) (I.inv[n] = I.inv[n] || []).push(r); if (s(r.pid)) { var c = cents(amtOf(r)); (I.invAmt[c] = I.invAmt[c] || []).push(r); } }
    else if (isSubInv(r) && n) (I.sub[n] = I.sub[n] || []).push(r);
  });
  arr(crm.expenses).forEach(function(r){ keysOf(r).forEach(function(k){ I.keys[k] = r; }); });
  return I;
}

/* ═════════ 4. THE MATCHER ═════════ */
/* patch QBJOB: what the row's own text says about its job (claim number, one job's address, the job on the line) and what rules a job out
   (another place, a pipeline job): the one rule in /netlify/functions/_lib/billmatch.js, in the page as window._gcBillMatch */
function PLACE(){ var B = G && G._gcBillMatch; if (!B && typeof module !== 'undefined' && module.exports && typeof require === 'function') try { B = require('./netlify/functions/_lib/billmatch.js'); } catch (e) { try { B = require('../netlify/functions/_lib/billmatch.js'); } catch (e2) {} } return B && B.place || null; }
function placeRec(rec){ var inc = rec.side === 'income', o = { type: inc ? 'client' : 'sub', qbKind: s(rec.kind), memo: s(rec.memo), desc: '', words: s(rec.desc), qbCust: s(rec.cust), qbClass: s(rec.klass), qbLines: arr(rec.lines).map(function(l){ return { desc: s(l.desc), memo: s(l.memo), customer: s(l.cust), cls: s(l.klass) }; }) }; if (inc) o.client = custPart(rec.cust) || s(rec.name); else o.sub = s(rec.name); return o; }
var KEYS = [['po', 'PO / job #'], ['addr', 'Address'], ['cust', 'Customer'], ['inv', 'Invoice #'], ['job', 'Job name'], ['amt', 'Amount'], ['date', 'Date']];
var KEYTXT = { po: 'PO', addr: 'address', cust: 'customer name', inv: 'invoice #', job: 'job name', amt: 'amount', date: 'date', link: 'the invoice it pays', vendor: 'vendor name', phone: 'phone', email: 'e-mail' };
function rowText(rec){ return [rec.memo, rec.desc, jobPart(rec.cust), rec.klass].concat(arr(rec.lines).map(function(l){ return [l.memo, l.desc, jobPart(l.cust), l.klass].join(' '); })).join(' \n '); }
function rowCustomer(rec){
  if (rec.side === 'income') return custPart(rec.cust) || custPart(rec.name);
  var c = custPart(rec.cust) || (arr(rec.lines).filter(function(l){ return s(l.cust); })[0] || {}).cust || '';
  return custPart(c);
}
/* one row → { state:'auto'|'office', pid, keys, by, why, cands:[{ pid, name, address, po, client, keys:{k:true|false|null}, score }] } */
function matchRow(rec, I, o){
  o = o || {};
  var text = rowText(rec), cust = rowCustomer(rec), custN = normName(cust), jp = jobPart(rec.cust) || (arr(rec.lines).map(function(l){ return jobPart(l.cust); }).filter(Boolean)[0] || '');
  var rowPOs = posInText(text + ' ' + s(rec.po)).filter(function(x){ return I.byPO[x]; });
  if (s(rec.po)) { var pp = poNorm(rec.po); if (I.byPO[pp] && rowPOs.indexOf(pp) < 0) rowPOs.push(pp); }
  var own = normAddr(rec.address), memoA = addrsInText(text), rowAddrs = (own ? [own] : []).concat(memoA);
  var billA = custN && o.billing && o.billing[custN] ? o.billing[custN] : null;   /* the customer list's address (never a contradiction) */
  var n = poNorm(rec.num), invs = rec.side === 'income' ? (n ? I.inv[n] || [] : []) : (n && rec.kind === 'bill' ? (I.sub[n] || []).filter(function(x){ var a = normName(x.sub || x.vendor), b = normName(rec.name); return !a || !b || a === b || a.split(' ')[0] === b.split(' ')[0]; }) : []);
  /* candidates (by index — never every job × every row) */
  var C = {}, order = [];
  function add(J){ if (J && !J.lost && !C[J.id]) { C[J.id] = J; order.push(J.id); } }
  rowPOs.forEach(function(x){ (I.byPO[x] || []).forEach(add); });
  rowAddrs.concat(billA ? [billA] : []).forEach(function(a){ (I.byNum[a.num] || []).forEach(function(J){ if (addrCmp(a, J.addr) === 'match' || addrCmp(a, J.addr) === 'nozip') add(J); }); });
  if (custN) (I.byCust[custN] || []).forEach(add);
  invs.forEach(function(x){ add(I.byId[s(x.pid)]); });
  if (o.linkPid) add(I.byId[o.linkPid]);
  if (rec.side === 'income' && rec.kind === 'invoice' && !order.length) (I.invAmt[cents(rec.amount)] || []).forEach(function(x){ add(I.byId[s(x.pid)]); });
  if (jp) { var jw = words(jp); if (jw.length) I.jobs.forEach(function(J){ if (jobHit(jw, J)) add(J); }); }
  var PL = PLACE(), PR = PL ? placeRec(rec) : null, JL = PL ? I.jobs.map(function(J){ return J.p; }) : null; if (JL) JL = I.jl || (I.jl = JL);
  var PF = PL ? PL.find(PR, { jobs: JL }) : null; if (PF && PF.certain) add(I.byId[PF.pid]);
  var custKnown = !!(custN && (I.custByName[custN] || I.byCust[custN]));
  var cands = order.map(function(id){
    var J = C[id], k = {}, why = [], bad = [];
    /* PO */
    var mine = rowPOs.filter(function(x){ return J.pos.indexOf(x) >= 0; }), other = rowPOs.filter(function(x){ return J.pos.indexOf(x) < 0; });
    k.po = mine.length ? true : other.length ? false : null; if (k.po === false) bad.push('the memo names ' + other[0] + ' (another job)');
    /* address */
    var ac = rowAddrs.map(function(a){ return addrCmp(a, J.addr); }), hitA = ac.indexOf('match') >= 0 || ac.indexOf('nozip') >= 0;
    var billHit = !hitA && billA && J.addr && (addrCmp(billA, J.addr) === 'match' || addrCmp(billA, J.addr) === 'nozip');
    k.addr = hitA || billHit ? true : (own && J.addr) ? false : null;
    if (k.addr === false) bad.push('the address (' + s(rec.address).split(',')[0] + ') is not this job\'s');
    if (!hitA && !own && memoA.length && J.addr && !billHit && memoA.some(function(a){ return (I.byNum[a.num] || []).some(function(J2){ return J2.id !== J.id && addrCmp(a, J2.addr) && addrCmp(a, J2.addr) !== 'diff'; }); })) { k.addr = false; bad.push('the memo names another job\'s address'); }
    var no = PL ? (PL.isPipe(J.p) && (o.linkPid === J.id || invs.some(function(x){ return s(x.pid) === J.id; })) ? PL.contra(PR, J.p, { jobs: JL }) : PL.blocked(PR, J.p, { jobs: JL })) : ''; if (no) { bad.push(no); if (!/pipeline/.test(no)) k.addr = false; }   /* patch QBJOB: another place, or a job that is not won */
    if (PF && PF.certain && PF.pid === J.id) k.said = PF.why;
    k.addrSrc = hitA ? (ac.indexOf('match') >= 0 ? 'row' : 'row-nozip') : billHit ? 'billing' : '';
    /* customer */
    k.cust = custN ? !!J.names[custN] : null; if (k.cust === false) bad.push('the customer is "' + cust + '", the job\'s is "' + (J.client || '?') + '"');
    /* invoice / bill number (+ amount) */
    var mineInv = invs.filter(function(x){ return s(x.pid) === J.id; });
    k.inv = n && (rec.side === 'income' || rec.kind === 'bill') ? (mineInv.length ? true : null) : null;
    var amtSame = mineInv.filter(function(x){ return cents(amtOf(x)) === cents(rec.amount); });
    if (mineInv.length && !amtSame.length) bad.push('#' + rec.num + ' is ' + money(amtOf(mineInv[0])) + ' in the CRM, ' + money(rec.amount) + ' in the file (off by ' + money(Math.abs(r2(amtOf(mineInv[0]) - rec.amount))) + ')');
    if (!mineInv.length && n && invs.length && invs.some(function(x){ return s(x.pid) && s(x.pid) !== J.id; }) && rec.side === 'income') bad.push('#' + rec.num + ' is on another job in the CRM');
    /* supporting: job name, amount, date */
    k.job = jp ? jobHit(words(jp), J) : (words(text).length && J.words.length ? jobHit(words(text), J, true) || null : null);
    var sameAmt = rec.side === 'income' ? arr(I.invAmt[cents(rec.amount)]).filter(function(x){ return s(x.pid) === J.id; }) : [];
    k.amt = amtSame.length ? true : sameAmt.length ? true : mineInv.length ? false : null;
    if (o.linkPid === J.id) { k.link = true; }
    var dn = dayNum(rec.date);
    k.date = dn != null && (J.start != null || J.end != null) ? ((J.start == null || dn >= J.start - 60) && (J.end == null || dn <= J.end + 240)) : null;
    if (k.date === false) bad.push('the date ' + rec.date + ' is far outside the job\'s dates');
    var sc = (k.po ? 40 : 0) + (k.addr ? (k.addrSrc === 'billing' ? 20 : 35) : 0) + (k.cust ? 30 : 0) + (k.inv ? 30 : 0) + (amtSame.length ? 15 : k.amt ? 8 : 0) + (k.job ? 10 : 0) + (k.date ? 3 : 0) + (k.link ? 30 : 0) + (k.said ? 35 : 0) - bad.length * 45;
    return { pid: J.id, name: J.name, address: J.address, po: J.pos[0] || '', client: J.client, keys: k, bad: bad, score: Math.max(0, Math.min(99, sc)), amtSame: amtSame.length > 0, existing: mineInv[0] ? s(mineInv[0].id) : '' };
  }).sort(function(a, b){ return b.score - a.score; });
  /* the 100% rules */
  function rule(c){
    var k = c.keys;
    if (c.bad.length) return '';
    if (k.inv && c.amtSame) return k.cust ? 'invoice # + amount + customer name' : 'invoice # + amount';
    if (k.po && k.cust) return k.addr && k.addrSrc !== 'billing' ? 'PO + address + customer name' : 'PO + customer name';
    if (k.addr && k.addrSrc !== 'billing' && k.cust) return 'address + customer name';
    if (k.po && k.addr && k.addrSrc !== 'billing') return 'PO + address';
    if (k.said) return k.said;   /* patch QBJOB: a claim number, an address of one job or the job on the line (the customer's own billing address is only his name again) */
    if (k.link && k.cust) return 'the invoice it pays + customer name';
    if (k.link && o.linkRule) return 'the invoice it pays (' + o.linkRule + ')';
    return '';
  }
  var top = cands[0], by = top ? rule(top) : '';
  var compete = by && cands.slice(1).some(function(c){ return rule(c) || (!c.bad.length && ((c.keys.po && !top.keys.po) || (c.keys.addr && c.keys.addrSrc !== 'billing' && !(top.keys.addr && top.keys.addrSrc !== 'billing')) || (c.keys.inv && !top.keys.inv))); });
  var sameName = custN ? (I.custByName[custN] || []).filter(function(x){ return true; }) : [];
  var twins = sameName.length > 1 && (function(){ var ks = {}; sameName.forEach(function(x){ ks[x.addr ? x.addr.key : x.id] = 1; }); return Object.keys(ks).length > 1; })();
  if (by && twins && !(top.keys.po || (top.keys.addr && top.keys.addrSrc !== 'billing') || (top.keys.inv && top.amtSame) || top.keys.said)) by = '';
  var res = { cands: cands.slice(0, 3), all: cands.length, customer: cust, custKnown: custKnown };
  if (by && !compete) return Object.assign(res, { state: 'auto', pid: top.pid, by: by, keys: top.keys, why: 'matched by ' + by, conf: 100 });
  if (PF && PF.noJobAt) res.noJobAt = PF.noJobAt;
  var why = PF && PF.noJobAt ? 'no job is at ' + PF.noJobAt + ' — pick one, 🆕 create new, or skip' : !cands.length ? (cust && !custKnown ? 'no customer or job in the CRM matches "' + cust + '"' : 'nothing in this row points to one CRM job') + ' — pick one, 🆕 create new, or skip'
    : twins ? sameName.length + ' customers named "' + cust + '" at different addresses — which job?'
    : compete ? 'two jobs fit equally (' + cands.slice(0, 2).map(function(c){ return c.name; }).join(' / ') + ')'
    : top.bad.length ? 'not certain: ' + top.bad[0]
    : 'only ' + keyList(top.keys).join(' + ') + ' agree' + (keyList(top.keys).length ? '' : ' (nothing strong)') + ' — not enough for 100%';
  return Object.assign(res, { state: 'office', pid: '', suggest: top && top.score >= 30 && !top.bad.length ? top.pid : '', why: why, conf: top ? top.score : 0 });
}
function keyList(k){ return ['po', 'addr', 'cust', 'inv', 'job', 'amt', 'date', 'link'].filter(function(x){ return k[x] === true; }).map(function(x){ return KEYTXT[x]; }); }
function jobHit(ws, J, loose){
  if (!J.words.length) return false;
  var clientW = {}; Object.keys(J.names).forEach(function(nm){ nm.split(' ').forEach(function(w){ clientW[w] = 1; }); });
  var jw = J.words.filter(function(w){ return !clientW[w]; }); if (!jw.length) jw = J.words;
  var hit = jw.filter(function(w){ return ws.some(function(x){ return x === w || (x.length >= 5 && w.length >= 5 && (x.indexOf(w) === 0 || w.indexOf(x) === 0)); }); }).length;
  return loose ? hit >= Math.max(1, Math.ceil(jw.length * 0.66)) && hit >= 1 : hit >= Math.max(1, Math.ceil(jw.length * 0.6));
}
/* a contact list row → customers / subs */
function matchContact(c, I){
  var n = normName(c.name), n2 = normName(c.full), a = normAddr(c.address), ph = s(c.phone).replace(/\D/g, '').slice(-10), em = low(c.email);
  if (c.kind === 'vendor') {
    var vs = (I.subByName[n] || []).concat(n2 && n2 !== n ? I.subByName[n2] || [] : []).filter(function(x, i, l){ return l.indexOf(x) === i; });
    var near = vs.length ? [] : I.subs.filter(function(x){ return Object.keys(x.names).some(function(k){ return k.split(' ')[0] === n.split(' ')[0] && n.split(' ')[0].length >= 4; }); }).slice(0, 3);
    var cs = vs.concat(near).slice(0, 3).map(function(x){ return { id: x.id, name: x.name, keys: { vendor: !!x.names[n] || !!(n2 && x.names[n2]) }, bad: [], score: x.names[n] ? 90 : 40 }; });
    if (vs.length === 1) return { state: 'auto', id: vs[0].id, by: 'vendor name', why: 'matched by vendor name', cands: cs };
    return { state: 'office', id: '', why: vs.length > 1 ? vs.length + ' subs have this name' : near.length ? 'a sub with a close name exists — the same company?' : 'no sub in the CRM has this name', cands: cs, suggest: near.length === 1 ? near[0].id : '' };
  }
  var list = (I.custByName[n] || []).concat(n2 && n2 !== n ? I.custByName[n2] || [] : []).filter(function(x, i, l){ return l.indexOf(x) === i; });
  var near2 = list.length ? [] : I.custs.filter(function(x){ return (a && x.addr && addrCmp(a, x.addr) !== 'diff' && addrCmp(a, x.addr)) || Object.keys(x.names).some(function(k){ var p = k.split(' '), q = n.split(' '); return p[p.length - 1] === q[q.length - 1] && q[q.length - 1].length >= 4; }); }).slice(0, 3);
  var cs2 = list.concat(near2).map(function(x){
    var k = { cust: !!x.names[n] || !!(n2 && x.names[n2]), addr: a && x.addr ? addrCmp(a, x.addr) !== 'diff' : null, phone: ph && x.phone ? ph === x.phone : null, email: em && x.email ? em === x.email : null };
    var bad = []; if (k.addr === false) bad.push('a different address'); if (k.phone === false && k.addr !== true) bad.push('a different phone');
    return { id: x.id, name: x.name, address: s(x.c.address), keys: k, bad: bad, score: Math.max(0, (k.cust ? 40 : 0) + (k.addr ? 40 : 0) + (k.phone ? 15 : 0) + (k.email ? 15 : 0) - bad.length * 30) };
  }).sort(function(p, q){ return q.score - p.score; });
  var ok = cs2.filter(function(x){ return x.keys.cust && !x.bad.length && (x.keys.addr || x.keys.phone || x.keys.email); });
  if (ok.length === 1) return { state: 'auto', id: ok[0].id, by: 'customer name + ' + (ok[0].keys.addr ? 'address' : ok[0].keys.phone ? 'phone' : 'e-mail'), why: 'matched by customer name + ' + (ok[0].keys.addr ? 'address' : ok[0].keys.phone ? 'phone' : 'e-mail'), cands: cs2.slice(0, 3) };
  return { state: 'office', id: '', why: ok.length > 1 ? ok.length + ' customers fit' : list.length > 1 ? list.length + ' customers named "' + c.name + '" — which one?' : list.length ? 'the name matches but ' + (cs2[0].bad[0] || 'nothing else confirms it (no address / phone / e-mail on both)') : near2.length ? 'a close customer exists — the same person?' : 'no customer in the CRM has this name — 🆕 create new or skip',
    cands: cs2.slice(0, 3), suggest: cs2[0] && !cs2[0].bad.length && cs2[0].keys.cust ? cs2[0].id : '' };
}

/* ═════════ 5. THE PLAN: every row → already / auto / office / left out ═════════
   ctx: { crm:{ projects, customers, subs, vendors, invs, expenses }, ledger:{ acctKey:{ h, s } }, cards:{ id: card }, today }
   P: the accounting import parser (window._gcQbMatch) — its own plan says what each row becomes (invoice, payment, bill …). */
function cardId(key){ return 'qbm_' + hash(key) + '_' + key.length.toString(36); }
function slim(rec){ var r = {}; ['line', 'kind', 'qbType', 'date', 'num', 'name', 'cust', 'memo', 'desc', 'account', 'split', 'klass', 'amount', 'open', 'due', 'status', 'address', 'po', 'qbId', 'voided', 'signed', 'side', 'baseKey', 'key', 'splitPart', 'file', 'fileKind', 'acctKey', 'hash'].forEach(function(k){ if (rec[k] !== undefined && rec[k] !== '' && rec[k] !== null) r[k] = rec[k]; }); r.lines = arr(rec.lines).slice(0, 20).map(function(l){ return { memo: s(l.memo).slice(0, 200), desc: s(l.desc).slice(0, 200), cust: s(l.cust), klass: s(l.klass), account: s(l.account), amount: r2(l.amount) }; }); return r; }
function plan(read, ctx, P){
  ctx = ctx || {}; var crm = ctx.crm || {}, I = index(crm), ledger = ctx.ledger || {}, cards = ctx.cards || {};
  var billing = {}, dupName = {};
  arr(read.contacts).forEach(function(c){ if (c.kind !== 'customer') return; [normName(c.name), normName(c.full)].filter(Boolean).forEach(function(k){ var a = normAddr(c.address); if (!a) return; if (billing[k] && billing[k].key !== a.key) dupName[k] = 1; billing[k] = a; }); });
  Object.keys(dupName).forEach(function(k){ delete billing[k]; });
  var base = P.plan({ recs: read.rows }, { projects: [], jobs: [], invs: arr(crm.invs), expenses: arr(crm.expenses), memoMap: {}, today: s(ctx.today) });
  /* a payment for an invoice in these files pays that invoice (names compared normalized: "Whitfield, Dana" = "Dana Whitfield") */
  base.rows.forEach(function(r){
    if (r.payRow || r.rec.kind !== 'payment' || r.action !== 'new' || r.make !== 'income') return;
    var who = normName(custPart(r.rec.cust) || r.rec.name); if (!who) return;
    var mine = base.rows.filter(function(x){ return x.action === 'new' && x.make === 'invoice' && x.rec.kind === 'invoice' && normName(custPart(x.rec.cust) || x.rec.name) === who && (!r.rec.date || !x.rec.date || x.rec.date <= r.rec.date); });
    var inv = mine.filter(function(x){ return x.rec.open !== 0 && cents(r.rec.amount) <= cents(x.rec.open != null ? x.rec.open : x.rec.amount); });
    if (inv.length !== 1) inv = mine.filter(function(x){ return cents(x.rec.amount) === cents(r.rec.amount); });   /* the list already shows it paid: counted once */
    if (inv.length !== 1) return;
    r.action = 'pay'; r.payRow = inv[0]; delete r.make; r.include = true; r.noJob = false;
    r.becomes = 'income: pays invoice #' + (inv[0].rec.num || '?') + ' (in these files)';
  });
  var out = { rows: [], contacts: [], counts: { rows: 0, auto: 0, already: 0, office: 0, unchanged: 0, left: 0, contactsAuto: 0, contactsOffice: 0, contactsUnchanged: 0, openCards: 0 } };
  var C = out.counts, byKey = {};
  base.rows.forEach(function(row){
    var rec = row.rec, L = ledger[rec.acctKey], st = { row: row, rec: rec, key: rec.acctKey };
    byKey[rec.key] = st; out.rows.push(st); C.rows++;
    if (L && L.h === rec.hash && (L.s !== 'imported' || I.keys[rec.key] || I.keys[rec.acctKey])) { st.state = 'unchanged'; st.ledger = L; C.unchanged++; return; }
    if (row.action === 'skip' && !row.over) { st.state = 'left'; st.why = plainWords(row.becomes); C.left++; return; }
    var keyed = row.target && keysOf(row.target).some(function(k){ return k === rec.key || k === rec.baseKey || k === rec.acctKey; });
    if ((row.action === 'dup' || row.action === 'same') && row.target && !keyed && row.list !== 'expenses' && cents(amtOf(row.target)) !== cents(rec.amount)) { st.numOff = true; }
    else if ((row.action === 'dup' || row.action === 'same') && row.target) { st.state = 'already'; st.pid = s(row.target.pid); st.why = 'already in the CRM — ' + (row.action === 'same' ? 'the same accounting record' : plainWords(s(row.becomes).replace(/^already in CRM — /, ''))); st.by = keyed ? 'accounting # (already imported)' : row.list === 'expenses' ? 'amount + date + vendor (already in Expenses)' : (rec.kind === 'bill' ? 'bill # + vendor + amount' : 'invoice # + amount'); C.already++; return; }
    if (row.action === 'update' && row.target && keyed && row.conflicts && row.conflicts.length) { st.state = 'already'; st.pid = s(row.target.pid); st.by = 'accounting # (already imported)'; st.why = 'already in the CRM — ' + plainWords((row.conflicts || []).join(' · ')); C.already++; return; }
    if (row.action === 'update' && row.target && (keyed || row.target.importedHistory || /quickbooks|accounting/i.test(s(row.target.source))) && !(row.conflicts && row.conflicts.length)) { st.state = 'auto'; st.pid = s(row.target.pid); st.by = 'accounting # (changed in the accounting system: ' + plainWords((row.diff || []).join(' · ')) + ')'; st.update = true; C.auto++; return; }
    if (row.action === 'billpay' && row.target) { st.state = 'auto'; st.pid = s(row.target.pid); st.by = 'the bill it pays (bill # + vendor)'; C.auto++; return; }
  });
  /* payments that pay an invoice in this same file go where that invoice goes; the rest are matched */
  var pend = out.rows.filter(function(st){ return !st.state; });
  pend.sort(function(a, b){ return (a.row.payRow ? 1 : 0) - (b.row.payRow ? 1 : 0); });   /* invoices before the payments that pay them */
  pend.forEach(function(st){
    if (st.state) return;
    var row = st.row, rec = st.rec, linkPid = '', linkRule = '';
    if (row.payRow) { var inv = byKey[row.payRow.rec.key]; if (inv) { var m0 = inv.m || (inv.m = matchRow(inv.rec, I, { billing: billing })); if (inv.state === 'auto' || m0.state === 'auto') { linkPid = inv.pid || m0.pid; linkRule = 'invoice #' + (inv.rec.num || '?') + ' in this file'; } } }
    else if (row.action === 'pay' && row.target && s(row.target.pid)) { linkPid = s(row.target.pid); linkRule = 'invoice ' + (invNo(row.target) ? '#' + invNo(row.target) : s(row.target.id)); }
    var m = st.m || matchRow(rec, I, { billing: billing, linkPid: linkPid, linkRule: linkRule && !rec.name ? linkRule : '' });
    /* a payment goes in only with the invoice it pays (never a loose "paid income" that could count the money twice) */
    if (/^(payment|deposit)$/.test(rec.kind) && !row.payRow && row.action !== 'pay' && (m.state === 'auto' || (m.suggest && !m.noJobAt))) m = Object.assign({}, m, { state: 'office', pid: '', suggest: m.pid || m.suggest, why: 'no invoice found for this ' + rec.kind + ' (in these files or the CRM) — pick the job, or skip it if the invoice is not in yet' });
    if (linkPid && m.state !== 'auto' && m.cands[0] && m.cands[0].pid === linkPid && m.cands[0].keys.cust && !m.cands[0].bad.length) Object.assign(m, { state: 'auto', pid: linkPid, by: 'the invoice it pays (' + linkRule + ') + customer name', why: 'matched by the invoice it pays (' + linkRule + ') + customer name' });
    st.m = m;
    if (row.payRow && m.state === 'auto') { var iv = byKey[row.payRow.rec.key]; if (!iv || (iv.state !== 'auto' && !(iv.m && iv.m.state === 'auto'))) { m = Object.assign({}, m, { state: 'office', pid: '', suggest: m.pid, why: 'it pays invoice #' + (row.payRow.rec.num || '?') + ', which waits for the office — approve that one first' }); st.m = m; } }
    if (m.state === 'auto') { st.state = 'auto'; st.pid = m.pid; st.by = m.by; C.auto++; }
    else { st.state = 'office'; st.why = m.why; st.card = cardFor(st, m, cards); C.office++; }
  });
  arr(read.contacts).forEach(function(c){
    var L = ledger[c.acctKey], st = { contact: c, key: c.acctKey };
    out.contacts.push(st);
    if (L && L.h === c.hash) { st.state = 'unchanged'; C.contactsUnchanged++; return; }
    var m = matchContact(c, I); st.m = m;
    if (m.state === 'auto') { st.state = 'auto'; st.id = m.id; st.by = m.by; C.contactsAuto++; }
    else { st.state = 'office'; st.why = m.why; st.card = contactCard(c, m, cards); C.contactsOffice++; }
  });
  var ac = C.auto + C.already + C.contactsAuto, all = ac + C.office + C.contactsOffice;
  C.pct = all ? Math.floor(ac / all * 100) : 100; C.matched = ac; C.considered = all;
  return out;
}
function cardFor(st, m, cards){
  var id = cardId(st.key), old = cards[id];
  return { id: id, type: 'row', key: st.key, qbKey: st.rec.key, hash: st.rec.hash, rec: slim(st.rec), group: s(m.customer) || s(st.rec.name) || '(no customer)', groupKey: normName(m.customer || st.rec.name) || 'none',
    why: m.why, suggest: m.suggest || '', cands: m.cands.map(function(c){ return { pid: c.pid, name: c.name, address: c.address, po: c.po, client: c.client, keys: c.keys, bad: c.bad, score: c.score }; }),
    status: old && old.status !== 'open' && old.hash === st.rec.hash ? old.status : 'open', isNew: !old, amount: r2(st.rec.amount), side: st.rec.side, kind: st.rec.kind };
}
function contactCard(c, m, cards){
  var id = cardId(c.acctKey), old = cards[id];
  return { id: id, type: c.kind, key: c.acctKey, hash: c.hash, contact: { name: c.name, full: c.full, address: c.address, phone: c.phone, email: c.email, file: c.file, kind: c.kind },
    group: c.name, groupKey: normName(c.name) || 'none', why: m.why, suggest: m.suggest || '', cands: m.cands, status: old && old.status !== 'open' && old.hash === c.hash ? old.status : 'open', isNew: !old, amount: 0, kind: c.kind };
}
/* the ledger entries a plan leaves (acctKey → { h: row hash, s: imported | already | left | card | linked }) */
function ledgerFor(pl, at){
  var L = {};
  arr(pl.rows).forEach(function(st){ if (st.state === 'unchanged' || !st.key) return; L[st.key] = { h: st.rec.hash, s: st.state === 'office' ? 'card' : st.state === 'auto' ? 'imported' : st.state, at: s(at) }; });
  arr(pl.contacts).forEach(function(st){ if (st.state === 'unchanged' || !st.key) return; L[st.key] = { h: st.contact.hash, s: st.state === 'office' ? 'card' : 'linked', at: s(at), id: s(st.id) }; });
  return L;
}
/* what goes on a record this import makes or touches (history only — nothing is sent, no automations) */
var HIST = { imported: true, importedFrom: 'accounting import', importedHistory: true, noSend: true, noAutomations: true, historyOnly: true, noReminders: true, noAutoReminders: true, remindersPaused: true, sendState: 'recorded' };
/* made: true = a record this import made (history flags too); false = a record already in the CRM it was matched to (only how) */
function stamp(st, how, by, at, made){
  var m = { matchedBy: s(how), acctKey: st.key, acctHash: st.rec ? st.rec.hash : '', acctMatchedAt: s(at), acctMatchedBy: s(by) };
  return made ? Object.assign({}, HIST, m, { acctImportedAt: s(at) }) : m;
}
/* the accounting system's name stays out of staff wording on what this import makes */
function plainWords(v){ return s(v).replace(/QuickBooks CSV import/g, 'accounting import').replace(/Imported from QuickBooks CSV/g, 'Imported from the accounting system').replace(/QuickBooks/g, 'accounting'); }
/* group the open cards by customer (office approves in batches) */
function groups(cards){
  var g = {}, order = [];
  Object.keys(cards || {}).map(function(k){ return cards[k]; }).filter(function(c){ return c && c.status === 'open'; }).sort(function(a, b){ return s(a.group).localeCompare(s(b.group)) || s(a.rec && a.rec.date).localeCompare(s(b.rec && b.rec.date)); }).forEach(function(c){
    var k = c.type === 'total' ? 'zz_totals' : s(c.groupKey) || 'none'; if (!g[k]) { g[k] = { key: k, name: c.type === 'total' ? 'Totals to explain' : s(c.group), cards: [], amount: 0, suggested: 0 }; order.push(k); } g[k].cards.push(c); g[k].amount = r2(g[k].amount + num(c.amount)); if (c.suggest) g[k].suggested++;
  });
  return order.map(function(k){ return g[k]; });
}

/* ═════════ 6. RECONCILE ═════════
   read: readFiles(); crm: the CRM after the import; cards: all cards (open / done / skipped) → the report */
/* before ✅ Import: what the CRM will hold for each row that goes in (acctKey → amount) */
function projection(pl){
  var m = {};
  arr(pl && pl.rows).forEach(function(st){ if (st.state === 'auto') m[st.key] = r2(st.rec.amount); else if (st.state === 'already') m[st.key] = st.row && st.row.target ? r2(amtOf(st.row.target)) * (st.rec.amount < 0 ? -1 : 1) : r2(st.rec.amount); });
  return m;
}
function reconcile(read, crm, cards, counts, proj){
  crm = crm || {}; cards = cards || {}; proj = proj || {};
  var I = index(crm), recAmt = function(rec){ var x = I.keys[rec.key] || I.keys[rec.acctKey]; return x ? r2(amtOf(x)) * (rec.amount < 0 && amtOf(x) > 0 ? -1 : 1) : proj[rec.acctKey] != null ? proj[rec.acctKey] : null; };
  var hasRec = function(rec){ return !!(I.keys[rec.key] || I.keys[rec.acctKey]) || proj[rec.acctKey] != null; };
  var cardOf = {}; Object.keys(cards).forEach(function(k){ var c = cards[k]; if (c && c.key) cardOf[c.key] = c; });
  var out = { files: [], customers: [], jobs: [], offs: [], explained: 0, ok: true };
  /* a. inside each file: every "Total for …" = the rows read under it */
  arr(read.totals).forEach(function(t){
    var d = r2(t.amount - t.rows);
    var e = { file: t.file, head: t.head, amount: t.amount, rows: t.rows, diff: d, state: Math.abs(d) < 0.005 ? 'ok' : 'off' };
    out.files.push(e); if (e.state === 'off') out.offs.push({ where: t.head, diff: d, what: 'the file\'s "Total for ' + t.head + '" (' + money(t.amount) + ') ≠ the rows read under it (' + money(t.rows) + ')', file: t.file });
  });
  /* b. per customer: the accounting total vs what is in the CRM (invoices / sales receipts / credit memos) */
  var cust = {}, corder = [];
  arr(read.rows).forEach(function(rec){
    if (!/^(invoice|salesreceipt|creditmemo|refund)$/.test(rec.kind)) return;
    var k = normName(custPart(rec.cust) || rec.name) || '(none)';
    if (!cust[k]) { cust[k] = { name: custPart(rec.cust) || rec.name, file: 0, crm: 0, pending: 0, skipped: 0, nCards: 0, missing: [], rows: 0, pids: {} }; corder.push(k); }
    var c = cust[k], a = r2(rec.amount); c.file = r2(c.file + a); c.rows++;
    var x = I.keys[rec.key] || I.keys[rec.acctKey], card = cardOf[rec.acctKey];
    if (hasRec(rec)) { c.crm = r2(c.crm + recAmt(rec)); if (x && s(x.pid)) c.pids[s(x.pid)] = 1; }
    else if (card && card.status === 'open') { c.pending = r2(c.pending + a); c.nCards++; }
    else if (card && card.status === 'skipped') { c.skipped = r2(c.skipped + a); c.nCards++; }
    else c.missing.push(rec.num || rec.date);
  });
  /* open balances (the Invoice List's Open Balance vs the CRM's) for the rows in both */
  var openOf = function(x){ if (x.paid === true || /^paid$/i.test(s(x.status))) return 0; return x.openBalance != null && x.openBalance !== '' ? num(x.openBalance) : r2(amtOf(x) - num(x.amountPaid || 0)); };
  arr(read.rows).forEach(function(rec){
    if (rec.kind !== 'invoice' || rec.open == null || !hasRec(rec)) return;
    var c = cust[normName(custPart(rec.cust) || rec.name) || '(none)']; if (!c) return;
    var x = I.keys[rec.key] || I.keys[rec.acctKey];
    c.openAcct = r2((c.openAcct || 0) + num(rec.open)); c.openCrm = r2((c.openCrm || 0) + (x ? openOf(x) : num(rec.open))); c.hasOpen = true;
  });
  var fileTot = {}; arr(read.totals).forEach(function(t){ if (t.byCustomer) fileTot[normName(t.head)] = t.amount; });
  corder.forEach(function(k){
    var c = cust[k], acct = fileTot[k] != null ? fileTot[k] : c.file, d = r2(acct - c.crm), ex = r2(c.pending + c.skipped);
    var e = { name: c.name, acct: acct, fromTotal: fileTot[k] != null, crm: c.crm, pending: c.pending, skipped: c.skipped, cards: c.nCards, diff: d, pids: Object.keys(c.pids) };
    e.state = Math.abs(d) < 0.005 ? 'ok' : Math.abs(r2(d - ex)) < 0.005 ? 'explained' : 'off';
    if (e.state === 'explained') out.explained++;
    if (e.state === 'off') out.offs.push({ where: c.name, diff: r2(d - ex), what: 'the accounting total ' + money(acct) + ' vs ' + money(c.crm) + ' in the CRM' + (ex ? ' + ' + money(ex) + ' waiting on office' : ''), customer: true });
    if (c.hasOpen) { e.openAcct = c.openAcct; e.openCrm = c.openCrm; var od = r2(c.openAcct - c.openCrm);
      if (Math.abs(od) >= 0.005) { e.openOff = od; out.offs.push({ where: c.name + ' (open balance)', diff: od, what: 'the accounting system says ' + money(c.openAcct) + ' still open, the CRM ' + money(c.openCrm) + ' — mark the CRM invoices paid / open to match, or explain', customer: true }); } }
    out.customers.push(e);
  });
  /* c. per job (the jobs these rows landed on): contract + COs vs invoiced vs paid vs open · bills vs budget */
  var pids = {}; arr(read.rows).forEach(function(rec){ var x = I.keys[rec.key] || I.keys[rec.acctKey]; if (x && s(x.pid)) pids[s(x.pid)] = 1; });
  Object.keys(pids).forEach(function(pid){
    var J = I.byId[pid]; if (!J) return; var p = J.p;
    var contract = r2(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount), cos = 0;
    arr(crm.changeOrders).forEach(function(co){ if (s(co.pid) === pid && coIn(co, p, crm.invs, crm.changeOrders)) cos = r2(cos + num(co.amount || co.amt)); });
    var inv = 0, paid = 0, bills = 0;
    arr(crm.invs).forEach(function(r){
      if (s(r.pid) !== pid || r.deleted === true) return;
      if (isClientInv(r)) { var a = amtOf(r); inv = r2(inv + a); paid = r2(paid + (r.paid === true || /^paid$/i.test(s(r.status)) ? a : num(r.amountPaid))); }
      else if (isSubInv(r)) bills = r2(bills + amtOf(r));
    });
    var other = 0; arr(crm.expenses).forEach(function(e){ if (s(e.pid) === pid && !e.subInvId && !e._fromSub && !e.deleted && !/void|denied|rejected/i.test(s(e.status)) && low(e.direction) !== 'in') other = r2(other + num(e.amt != null ? e.amt : e.amount)); });
    var budget = r2(p.budget || p.budgetTotal || 0), flags = [];
    if (!(contract > 0)) flags.push('no contract amount in the CRM');
    else if (inv > r2(contract + cos) + 0.005) flags.push('invoiced ' + money(inv) + ' is more than contract + change orders ' + money(contract + cos));
    if (budget > 0 && r2(bills + other) > budget + 0.005) flags.push('costs ' + money(bills + other) + ' are over the budget ' + money(budget));
    out.jobs.push({ pid: pid, name: J.name, po: J.pos[0] || '', contract: contract, cos: cos, invoiced: inv, paid: paid, open: r2(inv - paid), bills: bills, other: other, budget: budget, flags: flags });
  });
  out.jobs.sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); });
  var seenOff = {}; out.offs = out.offs.filter(function(o){ var k = nk(o.where) + '|' + cents(Math.abs(o.diff)); if (seenOff[k]) return false; seenOff[k] = 1; return true; });
  /* a difference no open card explains needs one of its own ("Totals to explain") */
  out.totalCards = out.offs.map(function(o){ var key = 'QBM:total:' + nk(o.where) + ':' + cents(o.diff); var id = cardId(key), old = cards[id];
    return { id: id, type: 'total', key: key, group: 'Totals to explain', groupKey: 'zz_totals', why: '✗ off by ' + money(Math.abs(o.diff)) + ' on ' + o.where + ' — ' + o.what, amount: 0, status: old ? old.status : 'open', isNew: !old, diff: o.diff, where: o.where, cands: [] }; });
  var unexplained = out.totalCards.filter(function(c){ return c.status === 'open'; });
  out.ok = !out.offs.length; out.done = !unexplained.length && !Object.keys(cards).some(function(k){ return cards[k] && cards[k].status === 'open' && cards[k].type !== 'total'; });
  out.text = summary(counts, out);
  return out;
}
function summary(counts, rc){
  counts = counts || {};
  var parts = [];
  if (counts.considered != null) parts.push((counts.pct >= 100 && !counts.office ? '✅ ' : counts.pct >= 90 ? '✅ ' : '') + counts.pct + '% matched automatically');
  var off = (counts.office || 0) + (counts.contactsOffice || 0);
  if (counts.openCards != null) off = counts.openCards;
  parts.push(off ? off + ' need office' : 'nothing for the office');
  if (!rc) return parts.join(' · ');
  if (rc.offs.length) { var o = rc.offs.slice().sort(function(a, b){ return Math.abs(b.diff) - Math.abs(a.diff); })[0]; parts.push('✗ off by ' + money(Math.abs(o.diff)) + ' on ' + o.where + (rc.offs.length > 1 ? ' (+' + (rc.offs.length - 1) + ' more)' : '')); }
  else parts.push(rc.explained ? 'totals match (' + rc.explained + ' explained by office cards)' : 'totals match');
  return parts.join(' · ');
}

/* ═════════ 7. WHAT TO EXPORT (shown on the screen) ═════════ */
var EXPORTS = [
  { kind: 'customers', name: 'Customer Contact List', how: 'Reports → Customer Contact List → Customize: add Billing Address (and Shipping Address) → Export → Excel or CSV', why: 'customer names + addresses (links customers)' },
  { kind: 'vendors', name: 'Vendor Contact List', how: 'Reports → Vendor Contact List → Export', why: 'vendor / sub names' },
  { kind: 'invoicelist', name: 'Invoice List (All Dates)', how: 'Reports → Invoice List → Report period: All Dates → Customize → Change columns: add P.O. Number, Billing Address, Open Balance → Export', why: 'invoices with PO + address' },
  { kind: 'transactions', name: 'Transaction List by Date (All Dates)', how: 'Reports → Transaction List by Date → All Dates → Customize: add Memo/Description, Account, Split, Customer → Export', why: 'payments, deposits, sales receipts, expenses, checks' },
  { kind: 'billlist', name: 'Bill List (All Dates)', how: 'Reports → Bill List → All Dates → Customize: add Customer, Memo, Open Balance → Export', why: 'bills with the job (Customer:Job) column' },
  { kind: 'expenses', name: 'Expenses by Vendor / Expenses list', how: 'Expenses → Expenses tab → Filter: All dates → Export (the ⤓ icon)', why: 'card / cash expenses and checks' },
  { kind: 'salesbycustomer', name: 'Sales by Customer Detail (All Dates)', how: 'Reports → Sales by Customer Detail → All Dates → Export', why: 'per-customer totals to reconcile to the cent' },
  { kind: 'pl', name: 'Profit and Loss Detail (All Dates)', how: 'Reports → Profit and Loss Detail → All Dates → Export', why: 'account totals to reconcile to the cent' }
];
function missing(read){ var have = {}; arr(read.files).forEach(function(f){ if (f.kind) have[f.kind] = 1; }); return EXPORTS.filter(function(e){ return !have[e.kind]; }); }

var core = { normName: normName, normAddr: normAddr, addrCmp: addrCmp, addrsInText: addrsInText, posInText: posInText, custPart: custPart, jobPart: jobPart, parseList: parseList, parseTotals: parseTotals,
  readFiles: readFiles, acctKey: acctKey, rowHash: rowHash, index: index, matchRow: matchRow, matchContact: matchContact, plan: plan, ledgerFor: ledgerFor, stamp: stamp, plainWords: plainWords, groups: groups, reconcile: reconcile, projection: projection, summary: summary,
  cardId: cardId, slim: slim, keyList: keyList, KEYS: KEYS, KEYTXT: KEYTXT, HIST: HIST, EXPORTS: EXPORTS, missing: missing, money: money, r2: r2, cents: cents, hash: hash };
if (typeof module !== 'undefined' && module.exports) module.exports = core;
if (G) G._gcQbmCore = core;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
