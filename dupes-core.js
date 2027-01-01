/* dupes-core.js — patch NODUPES (owner 12/17: "We should never have jobs post twice, never duplicates. If there's ever exactly
   duplicate data it should be merged, or flagged if there's still a question and it's coincidence — but it's rarely the same data,
   name, address etc.")

   ONE duplicate guard for every kind of record. Pure: no network, no storage, no clock except opts.now. Loaded by the CRM page
   (index.html → /dupes-core.js → window.GCDupes, used by /nodupes.js) and required by the server (netlify/functions/_lib/dupes.js:
   the lead intake, the photo-project sync and the nightly sweep).

   KINDS (list key → kind): projects → job, leads → lead, customers → customer, invs / invoices → invoice (client) or bill (sub /
   supplier), expenses → expense, projectPayments → payment, schedule → schedule, projectDocs → document or photo (by file type),
   photos → photo, gc_supplier_pos → po, cos / changeOrders → co.

   compare(kind, a, b) → { outcome: 'exact' | 'likely' | 'none', same: [...], differs: [...] }
     exact  = the same kind with the same strong keys (below). Money records (invoice, bill, expense, payment, po, co) are exact only
              when EVERY money field both carry is identical to the cent; one that differs makes it "likely".
     likely = some strong keys agree but something differs → a "Possible duplicate" card for the office (never merged by itself).
              Never for a lead (patch LEADDUP, 3b): exact, or none (maybe: true = a quiet line on the lead, no card).
     A pair a person said "Not a duplicate" to (opts.notDup[pairKey]) is always 'none'.
   merge(kind, keep, dup, { by, at, why }) → { ok, kept, archived } — the OLDER record id is kept; notes / history / attachments are
     unioned; per field the newest value wins (an empty value never wipes one); the other is ARCHIVED "merged into <id>" (never
     deleted) and the merge is logged on both (mergedFrom / log). Money records merge only when every money field is identical.
   repoint(lists, kind, fromId, toId) — payments → invoice, docs / schedule / costs / invoices → job, jobs / invoices → customer …
   guard(kind, prev, next, opts) — the records NEW in this write: an exact copy of a live record is not added (its details go onto
     the record it is: merge, the alias kept for links made in the same breath; opts.keepArchived(rec) → kept as an archived copy
     instead); a likely one is added and reported.
   sweep(data, opts) — the nightly check over existing records: exact pairs to merge, likely pairs as cards (at most opts.cap,
     default 20, the most money first). */
(function(root, factory){
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  if (root) root.GCDupes = M;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function isObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var t = s(v).replace(/[$,\s]/g, ''), neg = /^\(.*\)$/.test(t); t = t.replace(/[()]/g, ''); var x = parseFloat(t); return isFinite(x) ? (neg ? -Math.abs(x) : x) : 0; }
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? (v < 1e12 ? v * 1000 : v) : 0; var t = Date.parse(v); return isFinite(t) ? t : 0; }
function first(r, keys){ for (var i = 0; i < keys.length; i++) { var v = r[keys[i]]; if (v != null && s(v) !== '') return v; } return ''; }
function has(r, keys){ for (var i = 0; i < keys.length; i++) { var v = r[keys[i]]; if (v != null && s(v) !== '') return true; } return false; }
function h32(t){ t = String(t || ''); var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/* ═════════ 1. NORMALIZERS ═════════ */
/* names: case, punctuation, "&" = "and", Inc / LLC / Co dropped, "Last, First" = "First Last" */
var ENTITY = { llc: 1, inc: 1, incorporated: 1, co: 1, corp: 1, corporation: 1, company: 1, ltd: 1, limited: 1, pllc: 1, pc: 1, lp: 1, llp: 1, plc: 1, lc: 1 };
var PLACE = /^(x+|tbd|tba|n\/?a|na|none|unknown|multiple|various|see notes?|same|-+|\?+|\.+|0+|new lead|caller|customer|homeowner|test)$/;
function name(v){
  var t = s(v).replace(/\(\s*\d+\s*\)\s*$/, '').trim();
  var m = /^([^,]+),\s*([^,]+)$/.exec(t);
  if (m && !ENTITY[low(m[2]).replace(/[^a-z]/g, '')] && m[1].trim().split(/\s+/).length <= 2 && m[2].trim().split(/\s+/).length <= 2) t = m[2] + ' ' + m[1];
  t = low(t).replace(/&amp;/g, '&').replace(/[&+]/g, ' and ').replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  var w = t.split(' ').filter(Boolean);
  if (w[0] === 'the' && w.length > 1) w.shift();
  while (w.length > 1 && ENTITY[w[w.length - 1]]) w.pop();
  var out = w.join(' ');
  return PLACE.test(out) || /google lsa|free estimate|missed call|unknown caller/.test(out) ? '' : out;
}
/* addresses, USPS style: number, direction, street, suffix, unit, ZIP */
var DIR = { north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' };
var SUF = { street: 'st', st: 'st', str: 'st', avenue: 'ave', ave: 'ave', av: 'ave', drive: 'dr', dr: 'dr', drv: 'dr', road: 'rd', rd: 'rd', lane: 'ln', ln: 'ln',
  cove: 'cv', cv: 'cv', court: 'ct', ct: 'ct', circle: 'cir', cir: 'cir', boulevard: 'blvd', blvd: 'blvd', place: 'pl', pl: 'pl', parkway: 'pkwy', pkwy: 'pkwy', pky: 'pkwy',
  highway: 'hwy', hwy: 'hwy', trail: 'trl', trl: 'trl', terrace: 'ter', ter: 'ter', way: 'way', wy: 'way', square: 'sq', sq: 'sq', loop: 'loop', pike: 'pike', point: 'pt', pt: 'pt',
  crossing: 'xing', xing: 'xing', bend: 'bnd', bnd: 'bnd', ridge: 'rdg', rdg: 'rdg', hollow: 'holw', holw: 'holw', heights: 'hts', hts: 'hts', expressway: 'expy', expy: 'expy',
  freeway: 'fwy', fwy: 'fwy', alley: 'aly', aly: 'aly', run: 'run', path: 'path', walk: 'walk', row: 'row', plaza: 'plz', plz: 'plz', park: 'park', crescent: 'cres', cres: 'cres' };
var SUFV = {}; Object.keys(SUF).forEach(function(k){ SUFV[SUF[k]] = 1; });
var UNITW = { apt: 1, apartment: 1, unit: 1, ste: 1, suite: 1, bldg: 1, building: 1, lot: 1, rm: 1, room: 1, fl: 1, floor: 1, spc: 1, space: 1, no: 1 };
var STATE = {}; 'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc tennessee mississippi arkansas alabama kentucky missouri georgia'.split(' ').forEach(function(x){ STATE[x] = 1; });
function addr(v){
  var t = low(v).replace(/#\s*/g, ' unit ');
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
  if (!unit && rest.length >= 2 && UNITW[rest[0]]) { unit = rest[1]; rest = rest.slice(2); }
  var zipM = (tail.concat(rest).join(' ').match(/\b\d{5}\b/g) || []);
  var zip = zipM.length ? zipM[zipM.length - 1] : '';
  st = st.map(function(w){ return DIR[w] ? DIR[w] : SUF[w] ? SUF[w] : w; });
  var pre = '';
  if (st.length > 1 && DIR[st[0]]) pre = st.shift();
  var k = -1; for (var q = st.length - 1; q >= 1; q--) { if (SUFV[st[q]] && !DIR[st[q]]) { k = q; break; } }
  var suf = '', nameW = st;
  if (k >= 1) { suf = st[k]; nameW = st.slice(0, k); }
  var nm = nameW.join(' ');
  if (!n || !nm) return null;
  unit = unit.replace(/^0+(?=\d)/, '');
  return { num: n, pre: pre, name: nm, suf: suf, unit: unit, zip: zip, key: [n, pre, nm, suf].filter(Boolean).join(' ') + (unit ? ' #' + unit : '') };
}
/* two addresses: 'same' (number + street (+ unit, ZIP where both say one) agree), 'diff', '' (one missing) */
function addrCmp(a, b){
  if (!a || !b) return '';
  if (a.num !== b.num || a.name !== b.name) return 'diff';
  if (a.pre && b.pre && a.pre !== b.pre) return 'diff';
  if (a.suf && b.suf && a.suf !== b.suf) return 'diff';
  if (a.unit !== b.unit && (a.unit || b.unit)) return 'diff';
  if (a.zip && b.zip && a.zip !== b.zip) return 'diff';
  return 'same';
}
function phone(v){ var d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length >= 10 ? d.slice(0, 10) : ''; }
function email(v){ var e = low(v); return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : ''; }
function cents(v){ return Math.round(num(v) * 100); }
function day(v){
  var t = s(v); if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t); if (m) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  var x = ms(t); return x ? new Date(x).toISOString().slice(0, 10) : '';
}
function text(v){ return low(v).replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim(); }
function ref(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\d)/, ''); }
function last4(v){ var d = s(v).replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; }
function vendorKey(v){ var w = name(v).split(' ').filter(function(x){ return !/^(the|of|and|store|stores|inc|llc|co|com|www|pos|sq|tst|paypal)$/.test(x) && !/^\d+$/.test(x); }); return w.slice(0, 2).join(' '); }

/* ═════════ 2. KINDS ═════════ */
var LIST_KIND = { projects: 'job', leads: 'lead', customers: 'customer', invs: 'invoice', invoices: 'invoice', expenses: 'expense', projectPayments: 'payment', payments: 'payment',
  schedule: 'schedule', projectDocs: 'document', photos: 'photo', gc_supplier_pos: 'po', cos: 'co', changeOrders: 'co' };
var KIND_LISTS = { job: ['projects'], lead: ['leads'], customer: ['customers'], invoice: ['invs', 'invoices'], bill: ['invs', 'invoices'], expense: ['expenses'],
  payment: ['projectPayments'], schedule: ['schedule'], document: ['projectDocs'], photo: ['projectDocs', 'photos'], po: ['gc_supplier_pos'], co: ['cos', 'changeOrders'] };
var MONEY_KIND = { invoice: 1, bill: 1, expense: 1, payment: 1, po: 1, co: 1 };
var LABEL = { job: 'job', lead: 'lead', customer: 'customer', invoice: 'invoice', bill: 'sub bill', expense: 'expense', payment: 'payment', schedule: 'schedule row', document: 'document', photo: 'photo', po: 'purchase order', co: 'change order' };
var IMG = /\.(jpe?g|png|heic|heif|webp|gif|tiff?)$/i;
function kindOf(listKey, r){
  var k = LIST_KIND[listKey] || listKey;
  if (k === 'invoice' && r && /^(sub|supplier|vendor|bill)$/i.test(s(r.type))) return 'bill';
  if (k === 'document' && r && (/^image\//i.test(s(r.type || r.mime || r.mimeType)) || IMG.test(s(r.name || r.fileName)) || r.isPhoto === true || /photo/i.test(s(r.cat)))) return 'photo';
  return k;
}
/* the fields that hold a job / invoice / customer / lead id in OTHER records (the links a merge repoints) */
var LINKS = {
  job: { fields: ['pid', 'projectId', 'jobId', 'attachToPid', 'convertedPid', 'customerPid'], lists: ['invs', 'invoices', 'expenses', 'schedule', 'projectDocs', 'photos', 'projectPayments', 'cos', 'changeOrders', 'gc_supplier_pos', 'estimates', 'leads', 'gc_job_messages', 'punch'] },
  invoice: { fields: ['invoiceId', 'invId', 'invoice', 'srcInvId'], lists: ['projectPayments', 'expenses'] },
  bill: { fields: ['subInvId', 'invoiceId', 'invId', 'srcInvId', 'billId'], lists: ['expenses', 'projectPayments'] },
  customer: { fields: ['customerId', 'custId', 'clientId'], lists: ['projects', 'invs', 'invoices', 'leads', 'estimates'] },
  lead: { fields: ['leadId'], lists: ['projects', 'estimates'], arrays: ['leadIds'] },
  po: { fields: ['poId', 'supplierPoId'], lists: ['invs', 'invoices', 'expenses'] },
  co: { fields: ['coId', 'changeOrderId'], lists: ['invs', 'invoices'] },
  expense: { fields: ['expenseId', 'expId'], lists: [] }, payment: { fields: ['paymentId'], lists: ['invs', 'invoices'] }
};

/* the pieces of a record each rule looks at */
var AMT = ['amt', 'amount', 'total', 'grandTotal'];
var MONEY_F = ['amt', 'amount', 'total', 'grandTotal', 'tax', 'retainage', 'subtotal'];
function amtOf(r){ return cents(first(r, AMT)); }
function pidOf(r){ return s(first(r, ['pid', 'projectId', 'jobId'])); }
function custName(r){ return name(first(r, ['client', 'customer', 'clientName', 'customerName', 'company', 'name', 'fullName', 'contactName']) || (r.contact && r.contact.name)); }
function phones(r){ var c = r.contact || {}; return [r.phone, r.clientPhone, r.customerPhone, r.contactPhone, r.cell, r.mobile, c.phone].map(phone).filter(Boolean); }
function emails(r){ var c = r.contact || {}; return [r.email, r.clientEmail, r.customerEmail, r.contactEmail, c.email].map(email).filter(Boolean); }
function addrOf(r){ var a = first(r, ['address', 'siteAddress', 'jobAddress', 'street', 'addr']); if (!a) return null; var full = [a, r.city, [r.state, r.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '); return addr(full) || addr(a); }
/* patch TPAJOBS: two different claim numbers are two insurance jobs, also for the same person in the same house (123456 and 123456-01 can be one) */
function claimNo(r){ return s(first(r, ['claimNumber', 'claimNo', 'insClaimNumber']) || (r.leadExtra || {}).claimNumber).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
function twoClaims(a, b){ var x = claimNo(a), y = claimNo(b); return x.length >= 4 && y.length >= 4 && x.indexOf(y) !== 0 && y.indexOf(x) !== 0; }
function overlap(a, b){ for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) >= 0) return true; return false; }
function extIds(r){   /* import / outside ids: the same one on two records is the same record */
  var out = [];
  ['acctKey', 'qbKey', 'qbcsvKey', 'qbId', 'extId', 'externalId', 'importKey', 'txnId', 'transactionId', 'bankTxnId', 'plaidId', 'ccProjectId', 'photosProjectId', 'lsaLeadId', 'callSid', 'stripeId', 'apiRef'].forEach(function(k){
    var v = s(r[k] != null ? r[k] : (r.leadExtra || {})[k]); if (v && v.length >= 3 && !PLACE.test(low(v))) out.push(k.replace(/^(qbKey|qbcsvKey)$/, 'acctKey') + ':' + v);
  });
  (Array.isArray(r.acctKeys) ? r.acctKeys : []).forEach(function(v){ if (typeof v === 'string' && s(v)) out.push('acctKey:' + s(v)); });
  return out;
}
var CLOSED = /^(completed?|closed|lost|cancell?ed|done|archived|dead|declined|merged|dismissed|converted|won|spam|paid in full)$/i;
function open(r){ return !CLOSED.test(s(r.status)) && !CLOSED.test(s(r.stage)) && !r.completedAt && !r.closedAt; }
function live(r){ return !!r && typeof r === 'object' && r.deleted !== true && r._deleted !== true && !r.archived && !s(r.mergedInto) && !/^(void|voided|deleted|archived|merged)$/i.test(s(r.status)); }
function hashOf(r){ return low(first(r, ['sha256', 'sha', 'hash', 'fileHash', 'contentHash', 'md5'])); }
function srcOf(r){ return low([r.source, r.importedFrom, r.createdVia, r.via, r.origin].join(' ')); }
function srcKind(r){ var t = srcOf(r); return /csv|import|statement|bank|plaid|feed/.test(t) ? 'feed' : /mail|e-mail|inbox|receipt@|receipts/.test(t) ? 'mail' : /photo|scan|ocr|camera/.test(t) ? 'scan' : t ? 'other' : ''; }
function money(r, kind){
  var out = {}; MONEY_F.forEach(function(k){ if (r[k] != null && s(r[k]) !== '') out[k] = cents(r[k]); });
  if (kind === 'po') { var t = 0; arr(r.items).forEach(function(i){ t += cents(i.total != null ? i.total : num(i.qty) * num(i.price)); }); if (t) out.items = t; }
  return out;
}
/* the money fields BOTH records carry are identical (a field one leaves blank is not a difference) */
function moneyDiff(a, b, kind){
  var A = money(a, kind), B = money(b, kind), d = [];
  var aa = amtOf(a), bb = amtOf(b); if (has(a, AMT) && has(b, AMT) && aa !== bb) d.push('amount');
  Object.keys(A).forEach(function(k){ if (AMT.indexOf(k) >= 0) return; if (k in B && A[k] !== B[k]) d.push(k); });
  return d;
}

/* ═════════ 3. THE RULES ═════════ */
function res(outcome, same, differs){ return { outcome: outcome, same: same || [], differs: differs || [] }; }
/* the phase / unit / building / lot / number in a job's name (its own street number and ZIP are not one) */
function jobMarks(r){ var x = addrOf(r) || {}; return projMarks(r.name).filter(function(m){ return m !== x.num && m !== x.zip && m !== x.unit; }).sort().join('|'); }
/* a job the photo sync just made from a photo project (no contract of its own): it still goes onto the job it is */
function photoNew(r){ return s(r.id).indexOf('PRJcc_') === 0; }
/* a company, not a person (customers) */
var BIZ = /\b(llc|inc|incorporated|corp|corporation|company|co|ltd|lp|llp|pllc|properties|property|management|mgmt|realty|holdings|group|partners|partnership|construction|contractors?|contracting|builders?|development|developers?|homes|investments?|enterprises|services|solutions|associates|associations?|hoa|apartments|church|school|schools|city|county|bank|hotel|restaurant|store|hospital|clinic|industries|systems|foundation|authority|university|college)\b/;
function bizOf(r){ return s(r.company) ? name(r.company) : ''; }
function isBiz(r){ return !!bizOf(r) || BIZ.test(low(first(r, ['client', 'customer', 'clientName', 'customerName', 'name', 'fullName'])).replace(/\./g, '')); }
var RULES = {
  job: function(a, b){
    var ia = extIds(a), ib = extIds(b);
    if (overlap(ia, ib)) return res('exact', ['import id']);
    var ad = addrCmp(addrOf(a), addrOf(b)); if (ad !== 'same') return res('none');
    var na = custName(a), nb = custName(b), cust = (na && na === nb) || overlap(phones(a), phones(b)) || overlap(emails(a), emails(b));
    if (!open(a) || !open(b)) return res('none');                         /* a finished job + a new one at the address = a repeat customer */
    if (!cust) return (na && nb) ? res('likely', ['address'], ['customer']) : res('none');
    var differs = [], ja = text(a.name), jb = text(b.name);
    var ca = cents(a.contract || a.contractAmount || a.value), cb = cents(b.contract || b.contractAmount || b.value);
    if (ca && cb && ca !== cb) differs.push('contract amount');
    if (twoClaims(a, b)) differs.push('claim number');
    var placeholder = function(t){ return !t || /google lsa|free estimate|missed call|new lead|caller/.test(t); };
    if (ja !== jb && !placeholder(ja) && !placeholder(jb) && ja.indexOf(jb) < 0 && jb.indexOf(ja) < 0) differs.push('job name');
    /* patch JOBAPART: "Oak School" / "Oak School Phase 2" at one address are two jobs until a person says so; and a job with a contract is never joined by itself */
    if (differs.indexOf('job name') < 0 && ja && jb && !placeholder(ja) && !placeholder(jb) && jobMarks(a) !== jobMarks(b)) differs.push('job name');
    if (!!ca !== !!cb && !photoNew(ca ? b : a)) differs.push('contract amount');
    if (!differs.length && ca && cb) return res('likely', ['customer', 'address', 'contract amount']);
    return differs.length ? res('likely', ['customer', 'address'], differs) : res('exact', ['customer', 'address']);
  },
  lead: function(a, b, opts){   /* patch LEADDUP: decided, never asked: 'exact' or 'none' (maybe: true = a quiet line on the lead) */
    if (overlap(extIds(a), extIds(b))) return res('exact', ['lead id']);
    if (!open(a) || !open(b)) return res('none');
    var v = leadPair(a, b, opts && opts.shared);
    if (v.v === 'same') return res('exact', v.same);
    var o = res('none', v.same, v.differs); if (v.v === 'maybe') { o.maybe = true; o.why = v.why; } if (v.apart) o.apart = true;
    return o;
  },
  customer: function(a, b){
    if (overlap(extIds(a), extIds(b))) return res('exact', ['import id']);
    var na = custName(a), nb = custName(b), nm = !!na && na === nb, ph = overlap(phones(a), phones(b)), em = overlap(emails(a), emails(b)), ad = addrCmp(addrOf(a), addrOf(b));
    if (nm && (ph || em) && ad === 'same') return res('exact', ['name', ph ? 'phone' : 'e-mail', 'address']);
    if (na && nb && !nm && isBiz(a) && isBiz(b) && !inside(na.split(' '), nb.split(' ')) && !inside(nb.split(' '), na.split(' '))) return res('none');   /* patch JOBAPART: one contact at two companies = two customers */
    var same = [], differs = [];
    if (nm) same.push('name'); else if (na && nb) differs.push('name');
    if (ph) same.push('phone'); else if (phones(a).length && phones(b).length) differs.push('phone');
    if (em) same.push('e-mail');
    if (ad === 'same') same.push('address'); else if (ad === 'diff') differs.push('address');
    return same.length >= 2 ? res('likely', same, differs) : res('none');
  },
  invoice: function(a, b){ return moneyRule(a, b, 'invoice'); },
  bill: function(a, b){ return moneyRule(a, b, 'bill'); },
  expense: function(a, b){
    if (overlap(extIds(a), extIds(b)) && !moneyDiff(a, b, 'expense').length) return res('exact', ['transaction id']);
    var da = day(first(a, ['date', 'txnDate', 'postedDate', 'paidDate'])), db = day(first(b, ['date', 'txnDate', 'postedDate', 'paidDate']));
    if (!da || da !== db || amtOf(a) !== amtOf(b) || !amtOf(a)) return res('none');
    var va = vendorKey(first(a, ['vendor', 'payee', 'merchant', 'supplier', 'store', 'desc'])), vb = vendorKey(first(b, ['vendor', 'payee', 'merchant', 'supplier', 'store', 'desc']));
    var ca = last4(first(a, ['card', 'cardLast4', 'last4', 'account', 'acct', 'cardNo'])), cb = last4(first(b, ['card', 'cardLast4', 'last4', 'account', 'acct', 'cardNo']));
    var ma = text(first(a, ['memo', 'desc', 'description', 'note'])), mb = text(first(b, ['memo', 'desc', 'description', 'note']));
    var pa = pidOf(a), pb = pidOf(b), same = ['date', 'amount'], differs = [];
    var vOk = !!va && va === vb, cOk = ca === cb, mOk = ma === mb;
    if (vOk) same.push('vendor'); else differs.push('vendor');
    if (ca || cb) { if (cOk) same.push('card'); else differs.push('card'); }
    if (pa && pb && pa !== pb) differs.push('job');
    var md = moneyDiff(a, b, 'expense'); differs = differs.concat(md);
    if (vOk && cOk && !(pa && pb && pa !== pb) && !md.length) {
      if (mOk) return res('exact', same.concat(['memo']));
      var ka = srcKind(a), kb = srcKind(b);   /* the same charge came in by e-mail AND by the card CSV: the memo is written differently */
      if (ka && kb && ka !== kb) return res('exact', same.concat(['came in twice (' + ka + ' + ' + kb + ')']));
      return res('likely', same, ['memo']);
    }
    if (vOk || (cOk && (ca || cb))) return res('likely', same, differs.length ? differs : ['memo']);
    return res('none');
  },
  payment: function(a, b){
    if (overlap(extIds(a), extIds(b)) && !moneyDiff(a, b, 'payment').length) return res('exact', ['transaction id']);
    var ia = s(first(a, ['invoiceId', 'invId'])), ib = s(first(b, ['invoiceId', 'invId'])), pa = pidOf(a), pb = pidOf(b);
    var on = (ia && ia === ib) || (!ia && !ib && pa && pa === pb) || (ia && ib ? false : pa && pa === pb);
    var da = day(first(a, ['date', 'paidDate', 'receivedAt'])), db = day(first(b, ['date', 'paidDate', 'receivedAt']));
    if (!on || amtOf(a) !== amtOf(b) || !amtOf(a)) return res('none');
    var ra = ref(first(a, ['ref', 'checkNo', 'checkNumber', 'reference', 'confirmation'])), rb = ref(first(b, ['ref', 'checkNo', 'checkNumber', 'reference', 'confirmation']));
    var mt = low(a.method) === low(b.method) || !a.method || !b.method;
    if (da === db && ra === rb && mt) return res('exact', [ia ? 'invoice' : 'job', 'amount', 'date'].concat(ra ? ['reference'] : []));
    if (da === db || (ra && ra === rb)) return res('likely', [ia ? 'invoice' : 'job', 'amount'].concat(da === db ? ['date'] : ['reference']), [da !== db ? 'date' : ra !== rb ? 'reference' : 'method']);
    return res('none');
  },
  schedule: function(a, b){
    var pa = pidOf(a), pb = pidOf(b); if (!pa || pa !== pb) return res('none');
    var da = day(first(a, ['date', 'start', 'startDate'])), db = day(first(b, ['date', 'start', 'startDate'])); if (!da || da !== db) return res('none');
    var ta = text(first(a, ['title', 'task', 'name', 'desc'])), tb = text(first(b, ['title', 'task', 'name', 'desc'])); if (!ta || ta !== tb) return res('none');
    var wa = text([a.crew, a.sub, a.subName, a.assignee, a.assignedTo, a.person, a.who].join(' ')), wb = text([b.crew, b.sub, b.subName, b.assignee, b.assignedTo, b.person, b.who].join(' '));
    if (wa !== wb) return res('none');                                      /* two people on one task = two rows (HOMEDUP) */
    var ea = day(first(a, ['end', 'endDate', 'endDateSch'])), eb = day(first(b, ['end', 'endDate', 'endDateSch']));
    if (ea && eb && ea !== eb) return res('likely', ['job', 'day', 'task'], ['end day']);
    return res('exact', ['job', 'day', 'task']);
  },
  document: function(a, b){ return fileRule(a, b); },
  photo: function(a, b){ return fileRule(a, b); },
  po: function(a, b){
    var pa = pidOf(a), pb = pidOf(b), sa = name(first(a, ['supplier', 'vendor'])), sb = name(first(b, ['supplier', 'vendor']));
    if (!pa || pa !== pb || !sa || sa !== sb) return res('none');
    var na = ref(first(a, ['poNo', 'number', 'po'])), nb = ref(first(b, ['poNo', 'number', 'po'])), md = moneyDiff(a, b, 'po');
    if (na && na === nb) return md.length ? res('likely', ['job', 'supplier', 'PO number'], md) : res('exact', ['job', 'supplier', 'PO number']);
    var ia = JSON.stringify(arr(a.items).map(function(i){ return [text(i.desc || i.name), num(i.qty)]; })), ib = JSON.stringify(arr(b.items).map(function(i){ return [text(i.desc || i.name), num(i.qty)]; }));
    if (s(a.estimateId) && s(a.estimateId) === s(b.estimateId) && ia === ib) return res('likely', ['job', 'supplier', 'items'], ['PO number']);
    return res('none');
  },
  co: function(a, b){
    var pa = pidOf(a), pb = pidOf(b); if (!pa || pa !== pb) return res('none');
    var na = ref(first(a, ['number', 'coNum', 'coNo', 'num'])), nb = ref(first(b, ['number', 'coNum', 'coNo', 'num']));
    var ta = text(first(a, ['title', 'name', 'desc', 'description'])), tb = text(first(b, ['title', 'name', 'desc', 'description']));
    var md = moneyDiff(a, b, 'co'), key = (na && na === nb) ? 'number' : (!na && !nb && ta && ta === tb) ? 'title' : '';
    if (!key) return res('none');
    return md.length ? res('likely', ['job', key], md) : res('exact', ['job', key, 'amount']);
  }
};
/* ═════════ 3b. LEADS (patch LEADDUP) ═════════ */
/* owner: "it's either a duplicate or it's not"; "Match by address, recent customer, name of job, PO". One contractor sends us many bids:
   the sender's e-mail, phone or company never makes two BIDS one lead. The project decides (bid number, project name, address, due).
   A homeowner is the same lead by phone / e-mail with the same address, or the same person when one of them has no address.
   leadPair(a, b, shared) → { v: 'same' | 'two' | 'maybe', same, differs, why, apart }   apart = something says they ARE two
   shared = sharedOf(leads): e-mails / phones on 3+ different projects or addresses. They are never an identity. */
var LDUE = 5;
var ROBOTBOX = /^(no-?_?reply|do-?_?not-?_?reply|notifications?|mailer-daemon|postmaster|bounces?|alerts?|messages?-?noreply)([+._-].*)?$/;
var BIDSITE = /(^|\.)(planhub|buildingconnected|constructconnect|isqft|bidclerk|dodge|dodgeconstruction|construction|bidnet|bidnetdirect|procore|procoretech|smartbid|smartbidnet|pipelinesuite|autodesk|demandstar|bonfirehub|publicpurchase|vendorregistry|ionwave|planetbids|questcdn|thebluebook|bidexpress|bidsync|periscopeholdings|sam|bidplanroom|bidboard)\.[a-z.]+$/;
var OURS = /(^|\.)grayco[a-z-]*\.(com|net|org)$/;
var MAILFREE = /^(gmail|yahoo|ymail|outlook|hotmail|live|msn|aol|icloud|me|comcast|att|bellsouth|sbcglobal|verizon|proton|protonmail)\./;
var BIDSRC = /\bbids?\b|bid[- ]?(invite|invitation|board|site|scan|room)|invitation|buildingconnected|planhub|plan ?room|constructconnect|isqft|dodge|permit|procurement|sam\.gov|\bcounty\b|city of|state of|\bschools?\b|airport|government|multi-?family/i;
var LGEN = {}; ('the a an of for and at to in on with by project job bid new building school church center office renovation addition construction phase improvement repair roof roofing reroof replacement tenant finish buildout remodel facility '
  + 'maintenance shop apartment fire park store retail restaurant clinic hospital medical high middle elementary county city state university college campus hall station warehouse plant north south east west upgrade expansion shell core '
  + 'space suite unit interior exterior general existing complex service hvac plumbing electrical mechanical painting drywall flooring concrete demolition sitework paving package area lot section part house home residence kitchen bath work').split(' ').forEach(function(x){ LGEN[x] = 1; });
var LABB = { bldg: 'building', ctr: 'center', centre: 'center', elem: 'elementary', sch: 'school', hosp: 'hospital', med: 'medical', reno: 'renovation', renovate: 'renovation', ofc: 'office', univ: 'university', ph: 'phase', pkg: 'package', bp: 'package', apt: 'apartment', facilitie: 'facility' };
var LPRE = /^\s*(((re|fw|fwd)\s*:|(reminder(\s*to\s*bid)?|bid\s*reminder|invitation\s*to\s*bid|bid\s*invitation|invite\s*to\s*bid|bid\s*invite|you('|’)?re\s*invited\s*to\s*bid(\s*on)?|itb|ifb|rfp|rfq|request\s*for\s*(bids?|proposals?|quotes?)|addendum\s*(no\.?|#)?\s*\d*)\s*(:|-|–|—|\|))\s*)+/i;
var NOBODY = /^(new|missed|unknown|wireless|google|lsa|website|web|phone|text|voice ?mail|anonymous|private|restricted|unavailable|no)\b.*\b(caller|call|lead|name|message|customer|user|number|lsa)\b|^(anonymous|private|restricted|unavailable|unknown|voice ?mail|no name|not given|lead|website|google|lsa)$/;
function xf(r, k){ var v = r[k]; if (v == null || s(v) === '') v = (isObj(r.leadExtra) ? r.leadExtra : {})[k]; return v == null || typeof v === 'object' ? '' : s(v); }
/* a person's name ('' = none, a placeholder, or an address standing in for one) */
function personOf(r){
  var c = isObj(r.contact) ? r.contact : {}, L = [c.name, r.contactName, r.clientName, r.customerName, r.client, r.customer, r.fullName, r.name, r.title];
  for (var i = 0; i < L.length; i++) { if (typeof L[i] !== 'string' || !s(L[i]) || addr(L[i])) continue; var n = name(L[i]); if (n && !NOBODY.test(n) && !/^[\d\s]+$/.test(n)) return n; }
  return '';
}
/* the same person: the same words, or one name inside the other / a short first name. The last word alone ("Sample") never is */
function samePerson(a, b){
  if (!a || !b) return false; if (a === b) return true;
  var x = a.split(' '), y = b.split(' '), sm = x.length <= y.length ? x : y, bg = sm === x ? y : x;
  if (sm.every(function(w){ return bg.indexOf(w) >= 0; }) && !(sm.length === 1 && sm[0] === bg[bg.length - 1])) return true;
  return x.length > 1 && y.length > 1 && x[x.length - 1] === y[y.length - 1] && (x[0].indexOf(y[0]) === 0 || y[0].indexOf(x[0]) === 0);
}
function bidNoOf(r){ return s(first(r, ['bidNumber', 'bidNo', 'solicitation'])); }
function dueDay(r){ return day(first(r, ['bidDue', 'bidDueDate'])); }
function gcName(r){ var g = arr(r.gcs)[0]; return name(xf(r, 'gc') || xf(r, 'dueToCompany') || (g && g.name) || xf(r, 'generalContractor') || xf(r, 'company')); }
/* a bid / commercial / permit / multi-family lead: the project decides, not the person */
function isBid(r){
  if (bidNoOf(r) || dueDay(r) || xf(r, 'gc') || xf(r, 'dueToCompany') || s(r.bidRole) || arr(r.gcs).length || r.isBid === true || s(r.permitKey) || xf(r, 'projectName')) return true;
  if (/^(invitation|public_bid|permit)$/.test(low(r.sourceKind)) || BIDSRC.test(s(r.source))) return true;
  if (/google\s*lsa|local\s*services/i.test(s(r.source)) || (xf(r, 'websiteType') && xf(r, 'websiteType') !== 'commercial')) return false;
  return r.isCommercial === true || /commercial|industrial|government|multi|permit|\bbid\b/i.test([r.type, r.leadKind, r.category, xf(r, 'websiteType')].filter(function(v){ return typeof v === 'string'; }).join(' '));
}
/* the project's name; the company or the person is not one */
function projOf(r){
  var p = xf(r, 'projectName') || xf(r, 'projectTitle') || xf(r, 'project') || xf(r, 'websiteProject'), c = isObj(r.contact) ? r.contact : {};
  if (!p) { p = s(r.name || r.title); var n = name(p); if (!n || NOBODY.test(n) || [c.name, r.contactName, r.client, r.customer, r.gc, xf(r, 'company'), r.dueToCompany].some(function(v){ return typeof v === 'string' && s(v) && name(v) === n; })) return ''; }
  p = p.replace(LPRE, ''); return p;
}
function projWords(t){
  var seen = {}, out = []; text(s(t).replace(/['’]/g, '')).split(' ').forEach(function(w){ if (w.length > 3 && !/ss$/.test(w)) w = w.replace(/ies$/, 'y').replace(/s$/, ''); w = LABB[w] || w; if (!w || /^(the|a|an|of|for|and|at|to|in|on|project|job)$/.test(w) || seen[w]) return; seen[w] = 1; out.push(w); });
  return out;
}
/* the numbers in a name tell jobs apart: "Phase 1" / "Phase 2", "Station 4" / "Station 5" */
function projMarks(t){
  var out = {}, x = text(t).replace(/\b(phase|ph|area|building|bldg|package|pkg|bp|lot|unit|section|part|tower|wing)\s+(no |number )?([ivx]{1,4}|[a-z])\b/g, function(m, k, n, v){ out[{ i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 }[v] || v] = 1; return ' '; });
  (x.match(/\b\d+[a-z]?\b/g) || []).forEach(function(n){ out[n.replace(/^0+(?=\d)/, '')] = 1; });
  return Object.keys(out);
}
var LPART = /\b(phase|ph|area|building|bldg|package|pkg|bp|lot|unit|section|part|tower|wing) (no |number )?(\d{1,3}|[ivx]{1,4}|[a-z])\b/;
function inside(a, b){ return a.every(function(x){ return b.indexOf(x) >= 0; }); }
/* → 'same' | 'like' (one name holds the other) | 'near' (a real word in common) | 'diff' | '' (a name is missing); generic = only common words */
function projCmp(a, b){
  var ta = projOf(a), tb = projOf(b), A = projWords(ta), B = projWords(tb), real = function(w){ return w.length > 2 && !LGEN[w] && !/^\d+$/.test(w); };
  if (!A.length || !B.length) return { v: '' };
  var ma = projMarks(ta), mb = projMarks(tb); if (ma.length && mb.length && !inside(ma, mb) && !inside(mb, ma)) return { v: 'diff', num: true };
  if (A.length === B.length && inside(A, B)) return { v: ma.length === mb.length ? 'same' : 'like', generic: !A.some(real) };
  var both = A.filter(function(w){ return B.indexOf(w) >= 0; }), ra = A.filter(function(w){ return B.indexOf(w) < 0 && real(w); }), rb = B.filter(function(w){ return A.indexOf(w) < 0 && real(w); }), sh = both.some(real);
  if (sh && (!ra.length || !rb.length)) return { v: 'like', part: LPART.test(text(ta)) !== LPART.test(text(tb)) };   /* part: only one of them names a phase / area / package */
  return { v: sh ? 'near' : 'diff' };
}
function cityName(r){ var c = low(r.city); if (!c) { var m = /,\s*([^,\d][^,]*?),\s*[a-z]{2}\b[^,]*$/i.exec(s(r.address)); c = m ? low(m[1]) : ''; } return c.replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
/* the site: 'same' | 'diff' | 'unsure' (a unit on one side only, or words we cannot read) | '' (one has none) */
function siteCmp(a, b){
  var x = addrOf(a), y = addrOf(b), raw = function(r){ var t = text(first(r, ['address', 'siteAddress', 'jobAddress', 'street', 'addr'])); return /\d/.test(t.replace(/\b\d{5}\b/g, '')) || / (at|near|and) /.test(' ' + t + ' ') ? t : ''; };
  if (x && y) { var c = addrCmp(x, y); return c === 'diff' && !!x.unit !== !!y.unit && addrCmp(Object.assign({}, x, { unit: '' }), Object.assign({}, y, { unit: '' })) === 'same' ? 'unsure' : c; }
  var ra = raw(a), rb = raw(b); if (!ra || !rb) return ''; return ra === rb ? 'same' : 'unsure';
}
function identity(v, shared, kind){
  if (kind === 'e') { var i = v.lastIndexOf('@'), d = v.slice(i + 1); if (ROBOTBOX.test(v.slice(0, i)) || BIDSITE.test(d) || OURS.test(d)) return false; }
  return !(shared && shared[kind + ':' + v]);
}
function meets(a, b, shared, kind){ var x = kind === 'e' ? emails(a) : phones(a), y = kind === 'e' ? emails(b) : phones(b); return x.some(function(v){ return y.indexOf(v) >= 0 && identity(v, shared, kind); }); }
/* the same project, but from another contractor: two GCs on one project is the Lead Inbox's own list (BIDMERGE), never a silent join here */
function otherGc(a, b){
  var x = gcName(a), y = gcName(b); if (x && y) return !(x === y || (' ' + x + ' ').indexOf(' ' + y + ' ') >= 0 || (' ' + y + ' ').indexOf(' ' + x + ' ') >= 0);
  var ea = emails(a).filter(function(v){ return identity(v, null, 'e'); }), eb = emails(b).filter(function(v){ return identity(v, null, 'e'); });
  if (!ea.length || !eb.length || overlap(ea, eb)) return false;
  var dom = function(l){ return l.map(function(v){ return v.slice(v.lastIndexOf('@') + 1); }).filter(function(d){ return !MAILFREE.test(d); }); };
  return !overlap(dom(ea), dom(eb));
}
function lv(v, same, differs, why, apart){ return { v: v, same: same || [], differs: differs || [], why: s(why), apart: !!apart }; }
function leadPair(a, b, shared){
  if (overlap(extIds(a), extIds(b))) return lv('same', ['lead id']);
  if (twoClaims(a, b)) return lv('two', [], ['claim number'], '', true);   /* patch TPAJOBS */
  var ph = meets(a, b, shared, 'p'), em = meets(a, b, shared, 'e'), site = siteCmp(a, b), by = ph ? 'phone' : 'e-mail';
  if (isBid(a) || isBid(b)) {
    if (!isBid(a) || !isBid(b)) return (ph || em) && site !== 'diff' ? lv('maybe', [by], [], 'the same ' + by) : lv('two', [], [site === 'diff' ? 'address' : 'project'], '', site === 'diff');
    var P = projCmp(a, b), na = ref(bidNoOf(a)), nb = ref(bidNoOf(b)), full = function(raw, n){ return n.length >= 5 && /\d/.test(n) && !/^\s*(bp|pkg|package|bid\s*package|div|division|csi|opp|trade)\b/i.test(raw); };
    var fa = full(bidNoOf(a), na), fb = full(bidNoOf(b), nb), noSame = fa && fb && na === nb, da = dueDay(a), db = dueDay(b);
    var gap = da && db ? Math.abs(ms(da) - ms(db)) / 864e5 : null, late = gap != null && gap > LDUE, weak = !!(na && nb && na !== nb);
    if (fa && fb && na !== nb) return lv('two', [], ['bid number'], '', true);
    if (site === 'diff') return lv('two', [], ['address'], '', true);
    var ca = cityName(a), cb = cityName(b); if (ca && cb && ca !== cb && (' ' + ca).slice(-cb.length - 1) !== ' ' + cb && (' ' + cb).slice(-ca.length - 1) !== ' ' + ca) return lv('two', [], ['city'], '', true);
    if (gap != null && gap > (noSame ? 30 : 60)) return lv('two', [], ['bid due'], '', true);
    var out = null;
    if (noSame) out = (P.v === 'diff' || P.v === 'near') && site !== 'same' ? lv('maybe', ['bid number'], ['project name'], 'the same bid number') : lv('same', ['bid number']);
    else if (P.v === 'diff' || P.v === 'near') return P.v === 'near' && site === 'same' ? lv('maybe', ['address'], ['project name'], 'the same address') : lv('two', [], ['project name'], '', true);
    else if (!P.v) out = site === 'same' && (ph || em) && !late && !projOf(a) && !projOf(b) ? lv('same', [by, 'address']) : site === 'same' ? lv('maybe', ['address'], [], 'the same address') : (ph || em) ? lv('maybe', [by], [], 'the same ' + by) : lv('two', [], ['project name']);
    else if (P.v === 'same') out = late ? lv('maybe', ['project name'], ['bid due'], 'the same project name, another due date') : site === 'unsure' || (P.generic && site !== 'same' && gap == null) ? lv('maybe', ['project name'], [], 'the same project name') : lv('same', ['project name'].concat(site === 'same' ? ['address'] : []));
    else out = site === 'same' && !late && !P.part ? lv('same', ['address', 'project name']) : lv('maybe', ['project name'], [], 'nearly the same project name');
    if (out.v === 'same' && weak) return lv('maybe', out.same, ['bid package'], 'the same project, another package');
    if (out.v === 'same' && otherGc(a, b)) return lv('maybe', out.same, ['contractor'], 'the same project from another contractor');
    return out;
  }
  var pa = personOf(a), pb = personOf(b), who = samePerson(pa, pb);
  if (site === 'diff') return lv('two', [], ['address'], '', true);
  if (ph || em) {
    if (site === 'same') return lv('same', [by, 'address']);
    if (site === 'unsure') return lv('maybe', [by], ['address'], 'the same ' + by);
    if (who || ((!pa || !pb) && ph)) return lv('same', [by]);
    return lv('maybe', [by], ['name'], 'the same ' + by);
  }
  /* a landlord's phone is on many addresses: the person and the address decide */
  if (site === 'same' && who) return overlap(phones(a), phones(b)) || overlap(emails(a), emails(b)) ? lv('same', ['name', 'address']) : lv('maybe', ['name', 'address'], ['phone / e-mail'], 'the same name and address');
  return lv('two', [], ['phone / e-mail']);
}
/* the e-mails / phones on 3 or more different projects or addresses → { 'e:…': n, 'p:…': n } */
var SH = typeof WeakMap === 'function' ? new WeakMap() : null;
function sharedOf(list){
  var m0 = SH && Array.isArray(list) ? SH.get(list) : null; if (m0 && m0.n === list.length) return m0.v;
  var m = {}, out = {};
  arr(list).forEach(function(r){
    if (r.deleted === true || r._deleted === true) return;
    var e = emails(r), p = phones(r); if (!e.length && !p.length) return;
    var a = addrOf(r), k = isBid(r) ? projWords(projOf(r)).slice().sort().join(' ') : ''; k = k ? 'j:' + k : a ? 'a:' + a.num + ' ' + a.name : ''; if (!k) return;
    e.map(function(x){ return 'e:' + x; }).concat(p.map(function(x){ return 'p:' + x; })).forEach(function(i){ (m[i] = m[i] || {})[k] = 1; });
  });
  Object.keys(m).forEach(function(i){ var n = Object.keys(m[i]).length; if (n >= 3) out[i] = n; });
  if (SH && Array.isArray(list)) SH.set(list, { n: list.length, v: out });
  return out;
}
/* sure = the same lead AND not also the same as a third open lead that is another one ("Pat, no address" fits both of Pat's houses) */
function leadSure(a, b, list, opts){
  opts = Object.assign({}, opts || {}); opts.shared = opts.shared || sharedOf(list);
  if (compare('lead', a, b, opts).outcome !== 'exact') return false;
  var ids = {}; ids[s(a.id)] = 1; ids[s(b.id)] = 1;
  return !arr(list).some(function(x){ if (ids[s(x.id)] || !live(x) || !open(x)) return false; var p = RULES.lead(a, x, opts), q = RULES.lead(b, x, opts); return (p.outcome === 'exact' && q.apart) || (q.outcome === 'exact' && p.apart); });
}
function woOf(r){ return s(r && r.woId) || (r && Array.isArray(r.woIds) ? r.woIds.map(s).join('+') : ''); }
function moneyRule(a, b, kind){
  if (kind === 'invoice' && (arr0(a.notCopyOf).indexOf(s(b.id)) >= 0 || arr0(b.notCopyOf).indexOf(s(a.id)) >= 0)) return res('none');   /* patch INVVOID: a person said these are two invoices */
  var md = moneyDiff(a, b, kind);
  if (overlap(extIds(a), extIds(b))) return md.length ? res('likely', ['import id'], md) : res('exact', ['import id']);
  if (kind === 'invoice' && woOf(a) && woOf(b) && pidOf(a) + '|' + woOf(a) !== pidOf(b) + '|' + woOf(b)) return res('none');   /* patch ACCTTYPE: the invoices of two small jobs are two */
  var na = ref(first(a, ['invNum', 'number', 'invoiceNumber', 'num', 'qbNum', 'billNo'])), nb = ref(first(b, ['invNum', 'number', 'invoiceNumber', 'num', 'qbNum', 'billNo']));
  var pa = pidOf(a), pb = pidOf(b), da = day(first(a, ['date', 'recvDate', 'invDate', 'issued', 'billDate'])), db = day(first(b, ['date', 'recvDate', 'invDate', 'issued', 'billDate']));
  var sa = kind === 'bill' ? name(first(a, ['sub', 'company', 'vendor', 'from', 'subName'])) || s(a.subId) : '', sb = kind === 'bill' ? name(first(b, ['sub', 'company', 'vendor', 'from', 'subName'])) || s(b.subId) : '';
  if (kind === 'bill' && (!sa || sa !== sb)) return res('none');
  if (kind === 'bill' && s(a.schedId) !== s(b.schedId) && (!a.ownBill && !b.ownBill || s(a.schedId) && s(b.schedId) && a.ownBill && b.ownBill && s(a.ownBill.id) === s(b.ownBill.id))) return res('none');   /* patch SUBONCE: two parts of the work are two bills; one from the schedule and the sub's own: ✅ Approvals asks a person; one paper of theirs for two parts is on both */
  var amtSame = amtOf(a) === amtOf(b), who = kind === 'bill' ? ['sub'] : [];
  if (na && na === nb) {
    if (pa === pb) {
      if (!md.length && da === db) return res('exact', who.concat(['job', 'number', 'amount', 'date']));
      return res('likely', who.concat(['job', 'number']), md.concat(da !== db ? ['date'] : []));
    }
    if (amtSame && da === db) return res('likely', who.concat(['number', 'amount', 'date']), ['job']);
    return res('none');
  }
  if (!na && !nb) {   /* no numbers: the same job, amount, date and (bill) PO / (invoice) description */
    var xa = kind === 'bill' ? ref(a.po) : text(first(a, ['desc', 'description', 'memo'])), xb = kind === 'bill' ? ref(b.po) : text(first(b, ['desc', 'description', 'memo']));
    if (pa && pa === pb && amtSame && amtOf(a) && da && da === db && !md.length) return xa === xb ? res('exact', who.concat(['job', 'amount', 'date'])) : res('likely', who.concat(['job', 'amount', 'date']), [kind === 'bill' ? 'PO' : 'description']);
    return res('none');
  }
  if (pa && pa === pb && amtSame && amtOf(a) && da && da === db) return res('likely', who.concat(['job', 'amount', 'date']), ['number']);
  return res('none');
}
function fileRule(a, b){
  var ha = hashOf(a), hb = hashOf(b), pa = pidOf(a), pb = pidOf(b);
  if (ha && hb) { if (ha !== hb) return res('none'); return pa === pb ? res('exact', ['file (same contents)', 'job']) : res('likely', ['file (same contents)'], ['job']); }
  var na = text(first(a, ['name', 'fileName', 'title'])), nb = text(first(b, ['name', 'fileName', 'title'])), za = num(a.size), zb = num(b.size);
  if (pa && pa === pb && na && na === nb && za > 0 && za === zb) return res('exact', ['job', 'file name', 'size']);
  return res('none');
}

/* ═════════ 4. COMPARE / FIND ═════════ */
function pairKey(kind, a, b){ var x = s(a && a.id != null ? a.id : a), y = s(b && b.id != null ? b.id : b); return kind + ':' + (x < y ? x + '|' + y : y + '|' + x); }
function notDupOf(opts, kind, a, b){
  var nd = (opts && opts.notDup) || {}, k = pairKey(kind, a, b);
  if (nd[k] || nd[k.slice(kind.length + 1)]) return true;
  var ia = s(a.id), ib = s(b.id);   /* the CRM's own "Not the same" lists on the records (DUPGROUP) */
  return (Array.isArray(a.notDup) && a.notDup.map(s).indexOf(ib) >= 0) || (Array.isArray(b.notDup) && b.notDup.map(s).indexOf(ia) >= 0);
}
function compare(kind, a, b, opts){
  if (!a || !b || a === b || (s(a.id) && s(a.id) === s(b.id))) return res('none');
  var R = RULES[kind]; if (!R) return res('none');
  if (notDupOf(opts, kind, a, b)) return res('none');
  if (kind === 'job' && (a.acctJob === true || b.acctJob === true) && !overlap(extIds(a), extIds(b))) return res('none');   /* patch ACCTNOW: a running account and a job of the same customer are two */
  if (a._dupOk === true || b._dupOk === true) { var r0 = R(a, b, opts); if (kind === 'lead') return res('none'); return r0.outcome === 'exact' ? res('likely', r0.same, ['kept apart by a person']) : r0; }
  return R(a, b, opts);
}
/* the cheap bucket a record falls in (only records in the same bucket are compared — the sweep is not n²) */
function bucket(kind, r){
  if (kind === 'job' || kind === 'lead' || kind === 'customer') { var a = addrOf(r); return [a ? 'a:' + a.num + ' ' + a.name : ''].concat(kind === 'lead' ? leadBucket(r) : [], phones(r).map(function(p){ return 'p:' + p; }), emails(r).map(function(e){ return 'e:' + e; }), extIds(r).map(function(x){ return 'x:' + x; }), custName(r) ? ['n:' + custName(r)] : []).filter(Boolean); }
  if (kind === 'document' || kind === 'photo') return [hashOf(r) ? 'h:' + hashOf(r) : 'n:' + pidOf(r) + ':' + text(r.name || r.fileName)];
  if (kind === 'schedule') return ['d:' + pidOf(r) + ':' + day(first(r, ['date', 'start', 'startDate']))];
  if (kind === 'po' || kind === 'co') return ['j:' + pidOf(r)];
  var nb = (kind === 'invoice' || kind === 'bill') ? ref(first(r, ['invNum', 'number', 'invoiceNumber', 'num', 'qbNum', 'billNo'])) : '';
  return ['m:' + amtOf(r)].concat(nb ? ['n:' + nb] : [], extIds(r).map(function(x){ return 'x:' + x; }));
}
/* leads: the project's name (its first real word) and the bid number too */
function leadBucket(r){ if (!isBid(r)) return []; var n = ref(bidNoOf(r)), w = projWords(projOf(r)), d = w.filter(function(x){ return x.length > 2 && !LGEN[x]; }); return (n ? ['b:' + n] : []).concat((d.length ? d : w.length ? [w.slice().sort().join(' ')] : []).slice(0, 6).map(function(x){ return 'j:' + x; })); }
/* the buckets of a record, remembered per record object (the create-time check compares one new record with the whole list) */
var BK = typeof WeakMap === 'function' ? new WeakMap() : null;
function bucketsOf(kind, r){ if (!BK) return bucket(kind, r); var m = BK.get(r); if (m && m.k === kind) return m.b; var b = bucket(kind, r); BK.set(r, { k: kind, b: b }); return b; }
function findDup(kind, rec, list, opts){
  if (kind === 'lead') { opts = Object.assign({}, opts || {}); if (!opts.shared) opts.shared = sharedOf(arr(list).concat(arr(list).indexOf(rec) < 0 ? [rec] : [])); }
  var best = null, mine = {}; bucket(kind, rec).forEach(function(k){ mine[k] = 1; });
  arr(list).forEach(function(x){
    if (x === rec || !live(x) || (s(x.id) && s(x.id) === s(rec.id))) return;
    if (!bucketsOf(kind, x).some(function(k){ return mine[k]; })) return;   /* nothing in common: not a copy */
    var c = compare(kind, x, rec, opts);
    if (c.outcome === 'exact' && (!best || best.outcome !== 'exact' || born(x) < born(best.rec))) best = { outcome: 'exact', rec: x, same: c.same, differs: c.differs };
    else if (c.outcome === 'likely' && !best) best = { outcome: 'likely', rec: x, same: c.same, differs: c.differs };
  });
  if (kind === 'lead' && best && !leadSure(best.rec, rec, list, opts)) best = null;   /* fits two different leads: not sure, both stay */
  return best || { outcome: 'none', rec: null, same: [], differs: [] };
}

/* ═════════ 5. MERGE ═════════ */
function born(r){ return ms(r.createdAt) || ms(r.created) || ms(r.addedAt) || ms(r.enteredAt) || ms(r.importedAt) || ms(r.uploadedAt) || ms(r.receivedAt) || ms(r.savedAt) || ms(r.updatedAt) || 9e15; }
function stamp(r){ return Math.max(ms(r.updatedAt), ms(r.savedAt), ms(r.modifiedAt), born(r) === 9e15 ? 0 : born(r)); }
function keeperOf(a, b){ var x = born(a), y = born(b); if (x !== y) return x < y ? [a, b] : [b, a]; return s(a.id) <= s(b.id) ? [a, b] : [b, a]; }
var SKIP = { id: 1, _id: 1, createdAt: 1, created: 1, archived: 1, archivedAt: 1, archivedBy: 1, archivedWhy: 1, mergedInto: 1, mergedAt: 1, mergedBy: 1, mergedFrom: 1, dupMerged: 1,
  deleted: 1, _deleted: 1, notDup: 1, _dupOk: 1, dupQuestion: 1, updatedAt: 1, savedAt: 1, updatedBy: 1, _fe: 1 };
var UNION = /^(notes|history|log|activity|timeline|files|attachments|photos|docs|documents|emails|emailIds|touches|calls|callRecs|messages|comments|leadIds|estimateIds|contacts|tags|links|photoLinks|ccMoreIds|acctKeys|qbKeys|lines|payments|properties|plansLinks|alsoIn)$/;
function empty(v){ return v == null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length); }
function keyOfItem(x){ return isObj(x) ? (s(x.id) || s(x.url) || s(x.ref) || JSON.stringify(x)) : JSON.stringify(x); }
function unionArr(a, b){ var out = [], seen = {}; arr0(a).concat(arr0(b)).forEach(function(x){ var k = keyOfItem(x); if (seen[k]) return; seen[k] = 1; out.push(x); }); return out; }
function arr0(v){ return Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]); }
function unionText(a, b){ a = s(a); b = s(b); if (!a) return b; if (!b || a.indexOf(b) >= 0) return a; if (b.indexOf(a) >= 0) return b; return a + '\n' + b; }
/* a newer "New caller" never renames Pat Sample, and a second message never sets a lead we work on back to New */
function leadStays(k, kv, dv){
  if (/^(name|title|contactName|clientName|client)$/.test(k)) { var n = name(dv); return !n || NOBODY.test(n) || !!addr(dv) && !addr(kv); }
  return /^(stage|status|inboxState|bidStatus)$/.test(k) && /^(new( lead)?|open|reviewing)$/i.test(s(dv));
}
function merge(kind, keep, dup, o){
  o = o || {};
  if (!keep || !dup) return { ok: false, reason: 'missing record' };
  if (MONEY_KIND[kind]) { var md = moneyDiff(keep, dup, kind); if (md.length) return { ok: false, reason: 'money differs: ' + md.join(', ') }; }
  var at = s(o.at) || new Date(o.now || Date.now()).toISOString(), by = s(o.by) || 'Duplicate guard', why = s(o.why) || 'exact duplicate';
  var newer = stamp(dup) > stamp(keep) ? dup : keep, older = newer === dup ? keep : dup;
  var kept = Object.assign({}, keep), moved = [];
  Object.keys(dup).forEach(function(k){
    if (SKIP[k]) return;
    var kv = keep[k], dv = dup[k];
    if (kind === 'lead' && !empty(kv) && newer === dup && leadStays(k, kv, dv)) return;   /* patch LEADDUP */
    if (UNION.test(k) || (Array.isArray(kv) && Array.isArray(dv))) {
      var u = (typeof kv === 'string' && typeof dv === 'string') ? unionText(kv, dv) : (typeof kv === 'string' || typeof dv === 'string') && !Array.isArray(kv) && !Array.isArray(dv) ? unionText(kv, dv) : unionArr(kv, dv);
      if (JSON.stringify(u) !== JSON.stringify(kv)) { kept[k] = u; moved.push(k); }
      return;
    }
    if (isObj(kv) && isObj(dv)) { var m = Object.assign({}, newer === dup ? kv : dv, newer === dup ? dv : kv); Object.keys(m).forEach(function(z){ if (empty(m[z])) { var alt = (newer === dup ? kv : dv)[z]; if (!empty(alt)) m[z] = alt; } }); if (JSON.stringify(m) !== JSON.stringify(kv)) { kept[k] = m; moved.push(k); } return; }
    if (empty(dv)) return;
    if (empty(kv)) { kept[k] = dv; moved.push(k); return; }
    if (newer === dup && JSON.stringify(kv) !== JSON.stringify(dv)) { kept[k] = dv; moved.push(k); }   /* the newest value per field */
  });
  var entry = { id: s(dup.id), at: at, by: by, why: why, fields: moved.slice(0, 40) };
  if (kind === 'lead') { var was = {}; moved.forEach(function(k){ was[k] = keep[k] === undefined ? null : keep[k]; }); if (JSON.stringify(was).length < 40000) entry.was = was; }   /* patch LEADDUP: what the kept lead said before, so the join can be taken back exactly */
  kept.mergedFrom = arr(keep.mergedFrom).filter(function(x){ return s(x.id) !== s(dup.id); }).concat([entry]).slice(-50);
  kept.log = arr0(kept.log).concat([{ at: at, by: by, what: '🔗 Merged duplicate ' + LABEL[kind] + ' ' + s(dup.id) + ' (' + why + ')' }]).slice(-200);
  kept.updatedAt = at;
  var archived = Object.assign({}, dup, { archived: true, archivedAt: at, archivedBy: by, archivedWhy: 'merged into ' + s(keep.id), mergedInto: s(keep.id), mergedAt: at, mergedBy: by, dupMerged: true, updatedAt: at,
    log: arr0(dup.log).concat([{ at: at, by: by, what: '🗄 Archived — merged into ' + s(keep.id) + ' (' + why + ')' }]).slice(-200) });
  /* a merged money copy never counts again: the P&L / cost lists skip it (archived + not-counted status), the record is kept */
  if (kind === 'expense' || kind === 'payment') { archived.statusBeforeMerge = s(dup.status); archived.status = 'denied'; archived.deniedWhy = 'duplicate — merged into ' + s(keep.id); }
  if (kind === 'invoice' || kind === 'bill') { archived.statusBeforeMerge = s(dup.status); archived.status = 'void'; }
  return { ok: true, kept: kept, archived: archived, moved: moved };
}

/* ═════════ 6. REPOINT LINKS ═════════ */
function repoint(lists, kind, fromId, toId){
  var L = LINKS[kind], out = {}, n = 0; if (!L || !s(fromId) || !s(toId) || s(fromId) === s(toId)) return { lists: out, n: 0 };
  L.lists.forEach(function(lk){
    var l = lists[lk]; if (!Array.isArray(l)) return;
    var changed = false;
    var nl = l.map(function(r){
      if (!r || typeof r !== 'object') return r;
      var c = null;
      L.fields.forEach(function(f){ if (s(r[f]) === s(fromId)) { c = c || Object.assign({}, r); c[f] = typeof r[f] === 'number' ? toId : s(toId); } });
      (L.arrays || []).forEach(function(f){ if (Array.isArray(r[f]) && r[f].map(s).indexOf(s(fromId)) >= 0) { c = c || Object.assign({}, r); c[f] = unionArr(r[f].map(function(x){ return s(x) === s(fromId) ? s(toId) : x; }), []); } });
      if (c) { changed = true; n++; c.repointedFrom = s(fromId); }
      return c || r;
    });
    if (changed) out[lk] = nl;
  });
  return { lists: out, n: n };
}

/* ═════════ 7. GUARD (create time) ═════════ */
/* prev = the list before this write, next = the list being written. Only records NEW in this write (an id prev did not have) are
   checked, against the live records already there. opts: { notDup, by, at, now, fresh(rec) → bool (made just now), listKey } */
function guard(kind0, prev, next, opts){
  opts = opts || {};
  var out = { list: next, merged: [], likely: [], alias: {} };
  if (!Array.isArray(next) || !next.length) return out;
  var had = {}; arr(prev).forEach(function(r){ if (r.id != null) had[s(r.id)] = 1; });
  var newOnes = next.filter(function(r){ return r && typeof r === 'object' && r.id != null && !had[s(r.id)] && live(r) && (!opts.fresh || opts.fresh(r)); });
  if (!newOnes.length) return out;
  var drop = {}, repl = {}, pool = next.filter(function(r){ return r && typeof r === 'object' && had[s(r.id)]; });
  newOnes.forEach(function(r){
    var kind = opts.listKey ? kindOf(opts.listKey, r) : kind0;
    var cand = pool.concat(newOnes.filter(function(x){ return x !== r && !drop[s(x.id)] && born(x) <= born(r) && newOnes.indexOf(x) < newOnes.indexOf(r); }));
    var cur = cand.map(function(x){ return repl[s(x.id)] || x; });
    var f = findDup(kind, r, cur, opts);
    if (f.outcome === 'exact' && f.rec) {
      var m = merge(kind, f.rec, r, { by: opts.by, at: opts.at, now: opts.now, why: 'exact duplicate — same ' + f.same.join(', ') });
      if (m.ok) {
        if (opts.keepArchived && opts.keepArchived(r)) repl[s(r.id)] = m.archived; else drop[s(r.id)] = 1;   /* no creation stamp (it may have come from another computer): kept, archived */
        repl[s(f.rec.id)] = m.kept; out.alias[s(r.id)] = s(f.rec.id); out.merged.push({ kind: kind, keepId: s(f.rec.id), dupId: s(r.id), same: f.same, rec: r, archivedCopy: !drop[s(r.id)] }); return;
      }
      f = { outcome: 'likely', rec: f.rec, same: f.same, differs: [m.reason] };
    }
    if (f.outcome === 'likely' && f.rec) out.likely.push({ kind: kind, a: f.rec, b: r, same: f.same, differs: f.differs, pairKey: pairKey(kind, f.rec, r), title: cardTitle({ kind: kind, same: f.same, differs: f.differs }) });
  });
  if (out.merged.length) out.list = next.filter(function(r){ return !(r && drop[s(r.id)]); }).map(function(r){ return r && repl[s(r.id)] ? repl[s(r.id)] : r; });
  return out;
}

/* ═════════ 8. SWEEP (nightly, existing records) ═════════ */
function cardTitle(p){ return 'Possible duplicate ' + (LABEL[p.kind] || p.kind) + ' — same ' + (p.same || []).join(', ') + (p.differs && p.differs.length ? ', differs in ' + p.differs.join(', ') : ''); }
function sweep(data, opts){
  opts = opts || {};
  var cap = opts.cap == null ? 20 : opts.cap, carded = opts.carded || {}, merges = [], cards = [], gone = {};
  Object.keys(KIND_LISTS).forEach(function(kind){
    var lks = KIND_LISTS[kind], seenId = {}, recs = [];
    lks.forEach(function(lk){ arr(data[lk]).forEach(function(r){ var id = s(r.id); if (!id || seenId[id] || !live(r)) return; if (kindOf(lk, r) !== kind) return; seenId[id] = 1; recs.push({ r: r, lk: lk }); }); });
    if (recs.length < 2) return;
    var ko = opts, all = null; if (kind === 'lead') { all = arr(data.leads); ko = Object.assign({}, opts, { shared: sharedOf(all) }); }   /* patch LEADDUP */
    var B = {};
    recs.forEach(function(x){ bucket(kind, x.r).forEach(function(k){ (B[k] = B[k] || []).push(x); }); });
    var done = {};
    Object.keys(B).forEach(function(k){
      var g = B[k]; if (g.length < 2 || g.length > 60) return;   /* a bucket that big is a company phone / a round number, not a copy */
      for (var i = 0; i < g.length; i++) for (var j = i + 1; j < g.length; j++) {
        var a = g[i], b = g[j], pk = pairKey(kind, a.r, b.r); if (done[pk]) continue; done[pk] = 1;
        if (gone[kind + ':' + s(a.r.id)] || gone[kind + ':' + s(b.r.id)]) continue;
        var c = compare(kind, a.r, b.r, ko); if (all && c.outcome === 'exact' && !leadSure(a.r, b.r, all, ko)) continue;
        if (c.outcome === 'exact') { var kp = keeperOf(a.r, b.r), kx = kp[0] === a.r ? a : b, dx = kx === a ? b : a; gone[kind + ':' + s(dx.r.id)] = 1;
          merges.push({ kind: kind, listKey: kx.lk, dupListKey: dx.lk, keepId: s(kx.r.id), dupId: s(dx.r.id), same: c.same, money: Math.abs(amtOf(kx.r)) }); }
        else if (c.outcome === 'likely' && !carded[pk]) cards.push({ kind: kind, listKey: a.lk, a: a.r, b: b.r, same: c.same, differs: c.differs, pairKey: pk, money: Math.max(Math.abs(amtOf(a.r)), Math.abs(amtOf(b.r)), cents(a.r.contract || 0), cents(b.r.contract || 0)), title: cardTitle({ kind: kind, same: c.same, differs: c.differs }) });
      }
    });
  });
  cards.sort(function(x, y){ return (y.money - x.money) || (x.pairKey < y.pairKey ? -1 : 1); });
  return { merges: merges, cards: cards.slice(0, cap), moreCards: Math.max(0, cards.length - cap) };
}
/* one short line about a record for a card (staff only — amounts are fine there) */
function describe(kind, r){
  var bits = [];
  var nm = s(first(r, ['name', 'title', 'invNum', 'number', 'poNo', 'vendor', 'payee', 'client', 'fileName'])) || (r.contact && s(r.contact.name)); if (nm) bits.push(nm);
  var c = first(r, ['client', 'customer', 'sub', 'company', 'supplier']); if (c && s(c) !== nm) bits.push(s(c));
  var a = first(r, ['address', 'siteAddress']); if (a) bits.push(s(a));
  if (has(r, AMT)) bits.push('$' + (amtOf(r) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  var d = day(first(r, ['date', 'recvDate', 'start', 'createdAt'])); if (d) bits.push(d);
  var p = pidOf(r); if (p && kind !== 'job') bits.push('job ' + p);
  return bits.join(' · ').slice(0, 220) + ' (' + s(r.id) + ')';
}

return { version: 1, norm: { name: name, addr: addr, addrKey: function(v){ var a = addr(v); return a ? a.key : ''; }, phone: phone, email: email, cents: cents, day: day, text: text, ref: ref, last4: last4, vendor: vendorKey },
  KIND_LISTS: KIND_LISTS, LIST_KIND: LIST_KIND, LINKS: LINKS, MONEY_KIND: MONEY_KIND, LABEL: LABEL,
  kindOf: kindOf, live: live, compare: compare, findDup: findDup, merge: merge, keeperOf: keeperOf, repoint: repoint, guard: guard, sweep: sweep,
  leadPair: leadPair, leadSure: leadSure, sharedOf: sharedOf, isBid: isBid,   /* patch LEADDUP */
  pairKey: pairKey, cardTitle: cardTitle, describe: describe, born: born, h32: h32, _t: { extIds: extIds, moneyDiff: moneyDiff, bucket: bucket, addrCmp: addrCmp } };
});
