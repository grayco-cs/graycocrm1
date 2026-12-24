/* cardsrc-core.js — patch CARDSRC (owner 12/14: "how did we create these?"). Shared by the CRM page (window.GCCardSrc) and the
   server (require('../../cardsrc-core.js') from netlify/functions; tools/tests/test_CARDSRC.mjs checks both use this one file).
     · madeBy(rec, item, ctx)   the "Made by" line of an Approvals card: who or what made the record behind it, and from where
                                (rec.madeBy stamped at creation; older records: inferred from createdBy / source / uploadedBy;
                                else "Made by: not recorded") + who made the card itself (a person, or the automation by name)
     · holdOf(sources, opts)    hold words in a file name / invoice notes: HOLD, HOLD UNTIL …, DO NOT SEND, SEND AFTER <date>
                                → { type: hold | nosend | after, reason, until, active, sig, released }
     · sourcesFor(rec, item)    the texts holdOf reads: the record's notes / memo / description and every attached file name,
                                the card's title and its attachment names, and the snapshot the server keeps (meta.holdSrc)
   Nothing here sends anything; a hold only ever STOPS a send. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var TZ = 'America/Chicago';
var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
var MNAME = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function pad(n){ return (n < 10 ? '0' : '') + n; }
/* the Central calendar day of a moment: { y, mo, d } */
function cday(ms){
  try {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(ms)), o = {};
    p.forEach(function(x){ o[x.type] = +x.value; });
    return { y: o.year, mo: o.month, d: o.day };
  } catch (e) { var d = new Date(ms); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
}
function ymd(y, mo, d){ return y + '-' + pad(mo) + '-' + pad(d); }
function okDate(y, mo, d){ if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return false; var t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCMonth() === mo - 1; }
/* "DEC 12", "Dec 12, 2026", "12 Dec", "12/12", "12/12/26", "2026-12-12" → "2026-12-12" (no year: the year of refMs, or the next one when
   that day is more than 60 days before refMs — "SEND AFTER JAN 5" written in December means next January) */
function parseDay(txt, refMs){
  var t = s(txt), m, y = 0, mo = 0, d = 0;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/.exec(t))) { mo = +m[1]; d = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0; }
  else if ((m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/.exec(t)) && MON[low(m[1]).slice(0, 3)]) { mo = MON[low(m[1]).slice(0, 3)]; d = +m[2]; y = m[3] ? +m[3] : 0; }
  else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s+(\d{4}))?/.exec(t)) && MON[low(m[2]).slice(0, 3)]) { d = +m[1]; mo = MON[low(m[2]).slice(0, 3)]; y = m[3] ? +m[3] : 0; }
  else return '';
  if (!y) {
    var r = cday(isFinite(refMs) && refMs > 0 ? refMs : Date.now());
    y = r.y;
    if (okDate(y, mo, d) && Date.UTC(y, mo - 1, d) < Date.UTC(r.y, r.mo - 1, r.d) - 60 * 864e5) y++;
  }
  return okDate(y, mo, d) ? ymd(y, mo, d) : '';
}
function dayLabel(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? MNAME[+m[2]] + ' ' + (+m[3]) + ', ' + m[1] : s(v); }

/* ── hold words ── */
var RX = [
  { type: 'nosend', re: /\bDO\s*N[O']?T\s+(?:SEND|E-?MAIL|MAIL)\b/i, say: function(){ return 'DO NOT SEND'; } },
  { type: 'after', re: /\bSEND\s+(?:AFTER|ON\s+OR\s+AFTER|NO\s+EARLIER\s+THAN)\s*:?\s*([A-Za-z0-9][A-Za-z0-9 ,.\/-]{1,24})/i },
  { type: 'hold', re: /\bHOLD\s+(?:UNTIL|TIL|TILL|FOR)\s+([A-Za-z0-9][A-Za-z0-9 '.\/]{1,40}?)(?=\s*(?:[-–—:|()_,;]|\.pdf|\.[a-z]{3,4}\b|$))/i, say: function(m){ return 'HOLD UNTIL ' + s(m[1]).toUpperCase(); } },
  { type: 'hold', re: /\bON\s+HOLD\b/i, say: function(){ return 'ON HOLD'; } },
  { type: 'hold', re: /(^|[^A-Za-z])HOLD(?![A-Za-z])/, say: function(){ return 'HOLD'; } }   /* the bare word only in capitals — "hold harmless" in a contract is not a hold */
];
function srcList(sources){
  return arr(sources).map(function(x){ return typeof x === 'string' ? { text: x, from: '' } : x && typeof x === 'object' ? { text: s(x.text), from: s(x.from) } : null; })
    .filter(function(x){ return x && x.text; });
}
/* every hold phrase found: [{ type, phrase, until, text, from }] */
function scan(sources, refMs){
  var out = [], seen = {};
  srcList(sources).forEach(function(src){
    var txt = src.text.replace(/[_]+/g, ' '), holdDone = false;
    RX.forEach(function(r){
      var m = r.re.exec(txt); if (!m) return;
      if (r.type === 'hold' && holdDone) return;   /* "HOLD UNTIL WORK DONE" is one hold, not two */
      var it = { type: r.type, text: src.text, from: src.from };
      if (r.type === 'after') {
        var raw = s(m[1]).replace(/\.(pdf|docx?|xlsx?|png|jpe?g|html?)$/i, '').replace(/\s*-\s*$/, '');
        it.until = parseDay(raw, refMs);
        it.phrase = 'SEND AFTER ' + (it.until ? dayLabel(it.until).toUpperCase() : raw.toUpperCase());
        if (!it.until) { it.type = 'hold'; it.unclear = true; }   /* a date we cannot read → a person releases it */
      } else { it.phrase = r.say(m); holdDone = true; }
      var k = it.type + '|' + it.phrase + '|' + (it.until || '');
      if (seen[k]) return; seen[k] = 1; out.push(it);
    });
  });
  return out;
}
var RANK = { nosend: 0, hold: 1, after: 2 };
/* opts: { now (ms), ref (ms, for a date with no year), release: { sig, by, at } } */
function holdOf(sources, opts){
  opts = opts || {};
  var now = isFinite(opts.now) ? +opts.now : Date.now();
  var hits = scan(sources, isFinite(opts.ref) && opts.ref > 0 ? +opts.ref : now);
  if (!hits.length) return null;
  var today = (function(){ var c = cday(now); return ymd(c.y, c.mo, c.d); })();
  var personal = hits.filter(function(h){ return h.type !== 'after'; });
  var sig = personal.map(function(h){ return h.type + ':' + h.phrase; }).sort().join('|');
  var rel = opts.release && typeof opts.release === 'object' && s(opts.release.sig) && s(opts.release.sig) === sig ? opts.release : null;
  var live = hits.filter(function(h){ return h.type === 'after' ? today <= h.until : !rel; });
  live.sort(function(a, b){ return RANK[a.type] - RANK[b.type] || s(b.until).localeCompare(s(a.until)); });
  var top = live[0] || hits.slice().sort(function(a, b){ return RANK[a.type] - RANK[b.type]; })[0];
  var where = top.from ? ' (' + top.from + ')' : '';
  var reason = top.type === 'after' ? top.phrase + ' — it can go from ' + dayLabel(nextDay(top.until)) + where
    : top.phrase + (top.unclear ? ' (the date could not be read — a person releases it)' : '') + where;
  return { active: !!live.length, type: top.type, phrase: top.phrase, until: top.until || '', reason: reason, from: top.from, text: top.text,
    sig: sig, needsPerson: live.some(function(h){ return h.type !== 'after'; }), released: rel ? { by: s(rel.by), at: s(rel.at) } : null, all: hits };
}
function nextDay(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); if (!m) return v; var t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1)); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }

function fileName(x){ if (!x) return ''; if (typeof x === 'string') return /^(data:|blob:)/i.test(x) ? '' : s(x).split(/[\/?#]/).filter(Boolean).pop() || ''; return s(x.name || x.fileName || x.filename || x.title || x.label); }
/* the texts a hold can be written in */
function sourcesFor(rec, item){
  var out = [];
  function add(t, from){ t = s(t); if (t) out.push({ text: t.slice(0, 600), from: from }); }
  if (rec && typeof rec === 'object') {
    ['notes', 'note', 'memo', 'internalNotes', 'internalNote', 'staffNote', 'comments', 'desc', 'description', 'drawType', 'title', 'name'].forEach(function(k){ if (typeof rec[k] === 'string') add(rec[k], k === 'notes' || k === 'note' || k === 'memo' || /internal|staff|comments/.test(k) ? 'invoice notes' : 'invoice ' + (k === 'desc' || k === 'description' ? 'description' : k)); });
    ['fileName', 'filename', 'pdfName'].forEach(function(k){ add(rec[k], 'file "' + s(rec[k]) + '"'); });
    [rec.attachments, rec.files, rec.docs, rec.documents].forEach(function(l){ arr(l).forEach(function(x){ var n = fileName(x); add(n, 'file "' + n + '"'); }); });
    var f = rec._files; if (f && typeof f === 'object') Object.keys(f).forEach(function(k){ var n = fileName(f[k]); add(n, 'file "' + n + '"'); });
  }
  if (item && typeof item === 'object') {
    add(item.title, 'card title');
    arr(item.attachments).forEach(function(x){ var n = fileName(x); add(n, 'file "' + n + '"'); });
    arr(item.meta && item.meta.holdSrc).forEach(function(x){ if (x && s(x.text)) add(x.text, s(x.from)); });
  }
  var seen = {}; return out.filter(function(x){ var k = x.text; if (seen[k]) return false; seen[k] = 1; return true; });
}
/* ── patch CARDSRC (owner 12/14: "these are created change orders and they will be invoiced when done") ──
   A change order's invoice is a DRAFT until the change order's work is done: a person taps "✅ CO work done" (PM / office / admin),
   or the CO's own progress reaches 100 % and the 1-day grace has passed (the same grace as job billing, patch STAGESYNC: 24 h, and
   when that ends in the quiet hours 7 PM–7 AM Central, at 7 AM). Until then: no invoice e-mail card, not billed / not in A/R.
   The change order itself (the customer's signature) is not touched. */
var CO_NUM_RE = /-CO-?0*(\d+)\s*$/i, CO_GRACE_MS = 24 * 3600e3;
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,%\s]/g, '')); return isFinite(x) ? x : 0; }
function cHour(ms){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).forEach(function(x){ o[x.type] = x.value; }); return { h: (+o.hour) % 24, m: +o.minute, sec: +o.second }; } catch (e) { var d = new Date(ms - 6 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), sec: d.getUTCSeconds() }; } }
function coGraceUntil(atMs){
  var t = num(atMs) + CO_GRACE_MS, h = cHour(t).h;
  if (!(h >= 19 || h < 7)) return t;
  for (var i = 0; i < 60 && cHour(t).h !== 7; i++) t += 15 * 60e3;
  var c = cHour(t); return t - (c.m * 60e3 + c.sec * 1e3) - (t % 1000);
}
function coNo(c){ var m = /(\d+)\s*$/.exec(s(c && (c.num || c.coNum || c.coNumber || c.number))); return m ? +m[1] : 0; }
function invNo(inv){ return s(inv && (inv.invNum || inv.number || inv.invoiceNumber || inv.num)); }
/* is this invoice a change order's? → { co (or null), coId, n } */
function coLinkOf(inv, cos){
  if (!inv || typeof inv !== 'object') return null;
  if (/sub|vendor|bill|expense|cost/.test(low(inv.type))) return null;
  var id = s(inv.coId || inv.changeOrderId || inv.fromCoId || (inv.co && typeof inv.co === 'object' ? inv.co.id : '')), m = CO_NUM_RE.exec(invNo(inv));
  if (!id && !m && inv.isCO !== true && !/^(co|change_?order)$/i.test(s(inv.source || inv.kind))) return null;
  var L = arr(cos), co = id ? L.filter(function(c){ return c && s(c.id) === id; })[0] || null : null;
  if (!co && m) { var pid = s(inv.pid || inv.projectId || inv.jobId); co = L.filter(function(c){ return c && c.deleted !== true && s(c.pid || c.projectId) === pid && coNo(c) === +m[1]; })[0] || null; }
  return { co: co, coId: id || s(co && co.id), n: m ? +m[1] : coNo(co) };
}
function coPct(c){ if (!c) return 0; var v = [c.progress, c.pct, c.percentComplete, c.pctComplete, c.complete].filter(function(x){ return x != null && x !== ''; })[0]; return num(v); }
/* → null (not a CO invoice, or already billed) | { waiting, done, how, coId, label, reason, until } */
/* the customer's already: money is on it (a payment taken off or given back in full is not), it is void, a person showed it on purpose, or sent it after
   the wait mark. Never pulled back (patch COLOCK2, 12/24) */
/* the same rule as payDead in onesource-core.js */
function rowDead(x){ return !x || x.voided === true || x.deleted === true || /void|bounced|reversed|failed|returned|declined/.test(low(x.status)); }
function coOut(inv){
  if (/^(paid|partial|void|voided|deleted|cancel+ed)$/.test(low(inv.status)) || inv.paid === true || s(inv.shownAt) || num(inv.paidAmt || inv.amtPaid || inv.amountPaid || inv.partialPaid) > 0) return true;
  var rows = arr(inv.payments).filter(function(x){ return x && typeof x === 'object'; }), here = rows.concat(arr(inv.voidedPayments));
  if (rows.reduce(function(t, x){ return t + (rowDead(x) ? 0 : num(x.amount != null ? x.amount : x.amt)); }, 0) > 0.004) return true;
  if (arr(inv.onlinePays).some(function(v){ v = s(v); return v && !here.some(function(x){ return x && (s(x.portalPay) === v || s(x.id) === 'PMT-' + v || s(x.paymentId) === 'PMT-' + v); }); })) return true;   /* paid online, the payment row is not here yet */
  var at = Date.parse(s(inv.coWait && inv.coWait.at)); return [inv.sentAt, inv.emailedAt, inv.sentToCustomerAt].some(function(x){ var t = Date.parse(s(x)); return isFinite(t) && isFinite(at) && t > at; });
}
/* the wait mark is on it and the work is not done: not the customer's yet, whatever the status says */
function coWaitOpen(inv, cos, now){ if (!inv || !inv.coWait || coOut(inv) || (inv.coWorkDone && typeof inv.coWorkDone === 'object')) return false; var cw = coWorkState(inv, cos, now); return !cw || !!cw.waiting; }
function coWorkState(inv, cos, now){
  var lk = coLinkOf(inv, cos); if (!lk) return null;
  now = isFinite(now) ? +now : Date.now();
  var st = low(inv.status); if (inv.coWait && coOut(inv)) return null;
  if (!inv.coWait && (coOut(inv) || /paid|partial|void|deleted|cancel/.test(st) || arr(inv.payments).length || num(inv.paidAmt || inv.amtPaid) > 0 || inv.qbId || inv.qbKey || s(inv.sentAt || inv.emailedAt || inv.sentToCustomerAt))) return null;   /* already out the door: a record, never pulled back */
  var co = lk.co, label = 'CO' + (lk.n ? '-' + (lk.n < 10 ? '0' : '') + lk.n : '') + (co && s(co.desc || co.title) ? ' “' + s(co.desc || co.title).slice(0, 60) + '”' : '');
  var mk = (co && (co.workDone && typeof co.workDone === 'object' ? co.workDone : (co.workDoneAt ? { at: co.workDoneAt, by: s(co.workDoneBy) } : null))) || (inv.coWorkDone && typeof inv.coWorkDone === 'object' ? inv.coWorkDone : null);
  if (mk) return { waiting: false, done: true, how: 'marked', by: s(mk.by), at: s(mk.at), coId: lk.coId, label: label };
  if (co && coPct(co) >= 100) {
    var at = Date.parse(s(co.progress100At || co.completedAt || co.progressAt || co.updatedAt));
    var until = isFinite(at) ? coGraceUntil(at) : 0;
    if (!until || now >= until) return { waiting: false, done: true, how: 'progress', coId: lk.coId, label: label };
    return { waiting: true, done: false, how: 'grace', coId: lk.coId, label: label, until: new Date(until).toISOString(), reason: 'CO work not done yet — ' + label + ' reached 100 %; the invoice is made after the 1-day grace (' + shortDay(until) + ')' };
  }
  return { waiting: true, done: false, how: 'open', coId: lk.coId, label: label, reason: 'CO work not done yet — ' + label + ' is invoiced when its work is marked done' };
}
function coWaitHold(cw){
  return { active: true, type: 'cowait', phrase: 'CO work not done yet', until: s(cw.until), reason: cw.reason, from: 'change order', text: '', sig: 'cowait', needsPerson: false, released: null, all: [], coWait: cw };
}
function holdFor(rec, item, opts){
  opts = Object.assign({}, opts || {});
  /* patch CARDSRC: a change order's invoice waits for the CO work (live from the change orders when the caller has them, else the
     card's own snapshot meta.coWait that the server keeps) */
  var cw = Array.isArray(opts.cos) ? coWorkState(rec, opts.cos, opts.now) : null;
  if (!Array.isArray(opts.cos) && item && item.meta && item.meta.coWait && item.meta.coWait.waiting) cw = item.meta.coWait;
  if (cw && cw.waiting) return coWaitHold(cw);
  if (!opts.release && item && item.holdRelease) opts.release = item.holdRelease;
  if (!opts.ref) { var r = Date.parse(s((item && item.createdAt) || (rec && (rec.createdAt || rec.created || rec.date)))); if (isFinite(r)) opts.ref = r; }
  return holdOf(sourcesFor(rec, item), opts);
}

/* ── made by ── */
var AUTO_NAMES = { invoice: 'Invoice e-mail queueing', invoice_email_queue: 'Invoice e-mail queueing', portal_publish: 'Customer portal check', final_invoice: 'Final invoice e-mail',
  final_reminder: 'Invoice reminders', payment_reminder: 'Payment reminders', thank_you: 'Thank-you e-mail', portal_link: 'Portal link for a new job', portal_docs: 'New papers notice',
  lead_first_contact: 'First e-mail to a new lead', weekly_update: 'Weekly update', review_request: 'Review request', maintenance: 'Maintenance tips', co: 'Change order e-mail', change_order: 'Change order e-mail' };
var WHERE_OF = { invoice: 'Invoices & Payments', change_order: 'COs', co: 'COs', sub_bill: 'Sub invoices', doc: 'Files & Docs' };
function isEmail(v){ return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(v)); }
function robot(v){ return /^(server|crm|system|auto|automation|admin|schedule|cron|calculated automatically)$/i.test(s(v)); }
function shortDay(v){
  var t = typeof v === 'number' ? v : Date.parse(s(v));
  if (!isFinite(t) || t < 1420070400000) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(v)); return m ? MNAME[+m[2]] + ' ' + (+m[3]) + ', ' + m[1] : ''; }
  var c = cday(t); return MNAME[c.mo] + ' ' + c.d + ', ' + c.y;
}
function nameOf(v, ctx){ v = s(v); if (!v) return ''; if (isEmail(v) && ctx && typeof ctx.nameOf === 'function') { var n = s(ctx.nameOf(v)); if (n) return n; } return isEmail(v) ? v.split('@')[0] : v; }
function nounOf(rec, ctx){
  if (ctx && ctx.noun) return ctx.noun;
  var t = low(rec && rec.type);
  if (t === 'sub' || (rec && (rec.subInvId || rec.sub) && !rec.client)) return 'Sub bill';
  if (rec && (rec.coNum || rec.coNumber || /change.?order/.test(low(rec.kind)))) return 'Change order';
  return 'Invoice';
}
/* one record's line, from its stamp (rec.madeBy) or what it already says (older records) */
function recLine(rec, ctx){
  if (!rec || typeof rec !== 'object') return '';
  var noun = nounOf(rec, ctx), mb = rec.madeBy && typeof rec.madeBy === 'object' ? rec.madeBy : null;
  function on(at){ var d = shortDay(at); return d ? ' on ' + d : ''; }
  if (mb) {
    var k = low(mb.kind);
    if (k === 'reader') return noun + ' made by the document reader from ' + (s(mb.file) ? s(mb.file) : 'an uploaded file') + (s(mb.uploadedBy) ? ' (uploaded by ' + nameOf(mb.uploadedBy, ctx) + ')' : '') + on(mb.at);
    if (k === 'automation') return noun + ' made by automation “' + (s(mb.name) || AUTO_NAMES[s(mb.auto)] || 'a server step') + '”' + on(mb.at);
    if (k === 'import') return noun + ' imported from ' + (s(mb.name) || 'another system') + on(mb.at);
    if (k === 'sub') return noun + ' sent in by ' + (s(mb.name) || 'the sub') + ' on the sub portal' + on(mb.at);
    if (s(mb.name)) return noun + ' made by ' + nameOf(mb.name, ctx) + on(mb.at) + (s(mb.where) ? ' in ' + s(mb.where) : '');
  }
  var src = low(rec.source || rec.createdVia || rec.origin), at = rec.createdAt || rec.created || rec.enteredAt || rec.submittedAt || rec.date;
  var by = [rec.createdBy, rec.enteredBy, rec.addedBy, rec.submittedBy, rec.madeByName].map(s).filter(function(v){ return v && !robot(v); })[0] || '';
  var up = s(rec.uploadedBy);
  var file = s(rec.fileName || rec.filename || rec.pdfName);
  if (/quickbooks|^qb/.test(src) || rec.qbId || rec.qbKey) return noun + ' imported from QuickBooks' + on(at);
  if (/sub.?portal/.test(src)) return noun + ' sent in by ' + (s(rec.sub || rec.subName || rec.vendor) || 'the sub') + ' on the sub portal' + on(at);
  if (/scanner|reader|^pdf$|upload|^ai\b|post-job-files|supplier-statement/.test(src) || /scanner|document reader/i.test(s(rec.createdBy) + ' ' + s(rec.addedBy)))
    return noun + ' made by the document reader from ' + (file || 'an uploaded file') + ((up || by) && !/scanner|reader/i.test(up || by) ? ' (uploaded by ' + nameOf(up || by, ctx) + ')' : '') + on(at);
  if (/voice/.test(src)) return noun + ' made by voice (🎤)' + (by ? ' by ' + nameOf(by, ctx) : '') + on(at);
  if (/estimate_builder/.test(src)) return noun + ' made from the estimate builder' + (by ? ' by ' + nameOf(by, ctx) : '') + on(at);
  if (rec._autoDrafted === true || /^(schedule|auto)/.test(src)) return noun + ' made by automation “' + (rec._autoDrafted ? 'Draw auto-draft' : 'Schedule') + '”' + on(at);
  if (by) return noun + ' made by ' + nameOf(by, ctx) + on(at) + (ctx && ctx.where ? ' in ' + ctx.where : '');
  if (up) return noun + ' uploaded by ' + nameOf(up, ctx) + on(at);
  return '';
}
/* the card's own line: a person, or the automation by name */
function cardLine(item, ctx){
  if (!item || typeof item !== 'object') return '';
  var mb = item.madeBy && typeof item.madeBy === 'object' ? item.madeBy : null, m = item.meta || {};
  if (mb && low(mb.kind) === 'person' && s(mb.name)) return 'card made by ' + nameOf(mb.name, ctx);
  if (mb && low(mb.kind) === 'automation') return 'card made by automation “' + (s(mb.name) || AUTO_NAMES[s(mb.auto)] || AUTO_NAMES[s(item.kind)] || 'a server step') + '”';
  var by = s(m.by || m.byName || m.queuedBy || item.createdBy);
  if (by && !robot(by)) return 'card made by ' + nameOf(by, ctx);
  if (AUTO_NAMES[s(item.kind)]) return 'card made by automation “' + AUTO_NAMES[s(item.kind)] + '”';
  return '';
}
/* → { text, known } — text always starts "Made by" or names the record; "Made by: not recorded" when nothing tells */
function madeBy(rec, item, ctx){
  var a = recLine(rec, ctx), b = cardLine(item, ctx);
  if (!a && item && item.meta && s(item.meta.invMadeBy)) a = s(item.meta.invMadeBy);   /* the server's snapshot of the invoice's line */
  if (!a && !b) return { text: 'Made by: not recorded', known: false };
  if (!a) return { text: 'Made by: not recorded · ' + b, known: false, card: b };
  return { text: a + (b ? ' · ' + b : ''), known: true, rec: a, card: b };
}

var API = { parseDay: parseDay, dayLabel: dayLabel, scan: scan, holdOf: holdOf, holdFor: holdFor, sourcesFor: sourcesFor, madeBy: madeBy, recLine: recLine, cardLine: cardLine,
  AUTO_NAMES: AUTO_NAMES, WHERE_OF: WHERE_OF, cday: cday, coLinkOf: coLinkOf, coWorkState: coWorkState, coOut: coOut, coWaitOpen: coWaitOpen, coGraceUntil: coGraceUntil, coWaitHold: coWaitHold };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root.GCCardSrc = API;
})(typeof window !== 'undefined' ? window : this);
