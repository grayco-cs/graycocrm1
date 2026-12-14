/* ============================================================================
   GrayCo — IS THIS BID DATE RIGHT?   /biddate-core.js   (patch BIDDATE)

   Owner 12/14 (a "Job assignments" message: "… bid due Sun 11/15/2026 …"): "I know that bid date is incorrect."
   11/15/2026 was a Sunday and a month in the past when the lead was assigned.

   ONE file for the server (_lib/bid-due.js, _lib/jobassign.js, _lib/smsalert.js, _lib/bid-alerts.js require it) and the CRM page
   (index.html loads /biddate-core.js → window._gcBidDateCore), so the lead's "⚠ Check bid date" and every message read a date the same way.

   check(rec, { now })  → { flag, flags: [{ k, txt }], due, day, sentence, doc, readDay, confirmed, manual, auto }
     A date read by a machine (the Lead Inbox, a plan room, the bid documents — not one a person typed) is flagged when:
       past     it was already past on the day it was read (the e-mail / document date, else when the lead came in)
       pastNow  it is past today and the lead is still open (messages only — opt.now)
       weekend  it is a Saturday or a Sunday
       holiday  it is a US holiday (New Year, MLK, Presidents, Memorial, Juneteenth, July 4, Labor, Veterans, Thanksgiving + Friday,
                Christmas Eve, Christmas — the observed weekday too)
       noYear   the year was not written (it was guessed)
       unlabeled the date was not next to "bid due / bid opening / proposals due / bids received …"
       notbid   the words around it are a pre-bid / RFI / questions / addendum / plan or document date
       conflict two documents give different bid dates
     Never flagged: a date a person typed or corrected (bidDueManual), or one a person confirmed (bidDueConfirmed.due === bidDue).
   phrase(rec, fmt, opt) → 'bid due <fmt(due)>' | 'bid date needs checking' | '' — what a message may say
   contextFlags(text)     → ['notbid'] when the words around a date are not the bid date's
   holidayName('YYYY-MM-DD') → 'Thanksgiving' | ''
   Nothing here changes a stored date.
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root._gcBidDateCore = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function pad(n){ return ('0' + n).slice(-2); }
function ymd(y, m, d){ return y + '-' + pad(m) + '-' + pad(d); }
function dow(day){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(day)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : -1; }
var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* the Central calendar day of an ISO time / ms ('YYYY-MM-DD' stays as written) */
function centralDay(v){
  if (/^\d{4}-\d{2}-\d{2}$/.test(s(v))) return s(v);
  var t = typeof v === 'number' ? v : Date.parse(s(v)); if (!isFinite(t)) return '';
  try { return new Date(t).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 10); } catch (e) { return new Date(t - 6 * 3600000).toISOString().slice(0, 10); }
}
function nthDow(y, mo, wd, n){ var first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), d = 1 + ((wd - first + 7) % 7) + (n - 1) * 7; return ymd(y, mo, d); }
function lastDow(y, mo, wd){ var last = new Date(Date.UTC(y, mo, 0)), d = last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7); return ymd(y, mo, d); }
var HCACHE = {};
function holidays(y){
  if (HCACHE[y]) return HCACHE[y];
  var h = {};
  function fixed(mo, d, name){ var day = ymd(y, mo, d), w = dow(day); h[day] = name; if (w === 6) h[centralShift(day, -1)] = name + ' (observed)'; if (w === 0) h[centralShift(day, 1)] = name + ' (observed)'; }
  fixed(1, 1, 'New Year\'s Day'); fixed(6, 19, 'Juneteenth'); fixed(7, 4, 'Independence Day'); fixed(11, 11, 'Veterans Day'); fixed(12, 25, 'Christmas Day');
  h[ymd(y, 12, 24)] = 'Christmas Eve';
  h[nthDow(y, 1, 1, 3)] = 'Martin Luther King Jr. Day'; h[nthDow(y, 2, 1, 3)] = 'Presidents Day'; h[lastDow(y, 5, 1)] = 'Memorial Day';
  h[nthDow(y, 9, 1, 1)] = 'Labor Day'; var tg = nthDow(y, 11, 4, 4); h[tg] = 'Thanksgiving'; h[centralShift(tg, 1)] = 'the day after Thanksgiving';
  HCACHE[y] = h; return h;
}
function centralShift(day, n){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day), d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
function holidayName(day){ var m = /^(\d{4})-\d{2}-\d{2}/.exec(s(day)); if (!m) return ''; return holidays(+m[1])[s(day).slice(0, 10)] || holidays(+m[1] + 1)[s(day).slice(0, 10)] || ''; }
/* the words around a date: a pre-bid / RFI / questions / addendum / plan or document date — not the bid date */
var BID_LABEL = /\b(bids?|proposals?|quotes?|quotations?|submittals?|submissions?|responses?)\s+(are\s+|will\s+be\s+|must\s+be\s+|shall\s+be\s+)?(due|received|opened|accepted|submitted|opening|deadline|date|closing)\b|\bbid\s+(opening|date|due|deadline)\b|\b(due|closing|opening)\s+date\b|\bdue\s+(on|by)\b|\bno\s+later\s+than\b|\breceived\s+until\b/i;
var NOTBID = /\b(pre-?\s*bid|pre-?\s*proposal|walk-?\s*through|site\s+(visit|walk|tour)|job\s+walk|questions?|rfis?|inquir\w*|clarifications?|addend\w*|plan\s+(set\s+)?date|drawings?\s+date|date\s+issued|issued?\s+(date|on|for)|issue\s+date|revis\w+|printed|document\s+date|dated|posted|published|award|start\s+date|completion|notice\s+to\s+proceed|registration|substitution)\b/i;
function contextFlags(text){
  var t = s(text); if (!t) return [];
  var lab = BID_LABEL.test(t), nb = NOTBID.test(t);
  if (nb && !lab) return ['notbid'];
  if (!lab) return ['unlabeled'];
  return [];
}
var TXT = {
  past: function(c){ return 'it was already past when it was read' + (c.readDay ? ' (' + fmtDay(c.readDay) + ')' : ''); },
  pastNow: function(){ return 'it is in the past'; },
  weekend: function(c){ return 'it falls on a ' + DOW[dow(c.day)]; },
  holiday: function(c){ return 'it falls on ' + holidayName(c.day); },
  noYear: function(){ return 'the year was not written — it was guessed'; },
  unlabeled: function(){ return 'it was not next to a "bid due / bid opening / proposals due" label'; },
  notbid: function(){ return 'the words around it look like a pre-bid, RFI / questions, addendum or plan date'; },
  conflict: function(c){ var a = c.alts[0]; return 'the documents disagree' + (a ? ' — ' + (a.doc || 'another document') + ' says ' + fmtDay(a.day) : ''); }
};
function fmtDay(day){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(day)); if (!m) return s(day); return DOW[dow(day)].slice(0, 3) + ' ' + (+m[2]) + '/' + (+m[3]) + '/' + m[1]; }
/* was the date read by a machine (the Lead Inbox, a plan room, the bid documents)? */
function autoRead(rec){
  return !!(rec.bidDueCheck || s(rec.dueSnippet) || s(rec.inboxId) || /^LEADIN-|^LI-/.test(s(rec.id)) || (rec.bidFull && rec.bidFull.f && rec.bidFull.f.bidDue) || rec.planRoomSet || /^(Addendum|Bid update|Lead Inbox|Plan room)/i.test(s(rec.bidDueBy)));
}
function check(rec, opt){
  rec = rec || {}; opt = opt || {};
  var due = s(rec.bidDue), day = /^\d{4}-\d{2}-\d{2}/.test(due) ? due.slice(0, 10) : '';
  var ck = rec.bidDueCheck && typeof rec.bidDueCheck === 'object' ? rec.bidDueCheck : {};
  var bfd = rec.bidFull && rec.bidFull.f && rec.bidFull.f.bidDue;
  var out = { flag: false, flags: [], due: due, day: day, sentence: s(ck.sentence) || s(rec.dueSnippet) || s(bfd && bfd.text), doc: s(ck.doc) || s(bfd && bfd.src) || (s(rec.dueSnippet) ? 'the e-mail' : ''),
    readDay: '', confirmed: false, manual: false, auto: false, alts: [] };
  if (!day) return out;
  var cf = rec.bidDueConfirmed; if (cf && s(cf.due) === due) { out.confirmed = true; out.by = s(cf.by); return out; }
  if (rec.bidDueManual === true) { out.manual = true; return out; }
  out.auto = autoRead(rec); if (!out.auto && !opt.any) return out;
  var ks = {};
  /* the day it was read: the e-mail / document date the server kept, else when the date changed, else when the lead came in */
  var readAt = s(ck.readAt) || (s(rec.bidDueAt) && !rec.bidDueManual ? s(rec.bidDueAt) : '') || s(rec.inboxAt) || s(rec.receivedAt) || s(rec.createdAt) || s(rec.date);
  out.readDay = centralDay(readAt);
  if (out.readDay && day < out.readDay) ks.past = 1;
  if (opt.now != null && !ks.past) { var today = centralDay(opt.now); if (today && day < today) ks.pastNow = 1; }
  var w = dow(day); if (w === 0 || w === 6) ks.weekend = 1;
  if (holidayName(day)) ks.holiday = 1;
  arr(ck.flags).forEach(function(k){ if (TXT[k]) ks[k] = 1; });
  if (!ck.flags && out.sentence) contextFlags(out.sentence).forEach(function(k){ if (k === 'notbid') ks[k] = 1; });
  /* the documents disagree: the server's list, else the bid info's readings */
  var alts = arr(ck.alts).concat(arr(bfd && bfd.conflicts)).filter(function(a){ return a && /^\d{4}-\d{2}-\d{2}/.test(s(a.day || a.date)) && s(a.day || a.date).slice(0, 10) !== day; })
    .map(function(a){ return { day: s(a.day || a.date).slice(0, 10), doc: s(a.doc || a.src), text: s(a.text || a.sentence).slice(0, 240) }; });
  if (alts.length) { ks.conflict = 1; out.alts = alts.slice(0, 4); }
  ['past', 'pastNow', 'weekend', 'holiday', 'noYear', 'unlabeled', 'notbid', 'conflict'].forEach(function(k){ if (ks[k]) out.flags.push({ k: k, txt: TXT[k](out) }); });
  out.flag = out.flags.length > 0;
  return out;
}
/* what a message may say about the date: never a flagged, unconfirmed date as fact */
function phrase(rec, fmt, opt){
  var c = check(rec, opt); if (!c.day) return '';
  if (c.flag) return 'bid date needs checking';
  return 'bid due ' + (typeof fmt === 'function' ? fmt(c.due) : c.due);
}
/* the record the server keeps next to a date it read */
function readRecord(o){
  o = o || {}; var flags = arr(o.flags).filter(function(k){ return !!TXT[k]; });
  return { flags: flags, sentence: s(o.sentence).slice(0, 300), doc: s(o.doc).slice(0, 160), readAt: s(o.readAt), label: s(o.label).slice(0, 80), alts: arr(o.alts).slice(0, 4), at: s(o.at) };
}
return { check: check, phrase: phrase, contextFlags: contextFlags, holidayName: holidayName, centralDay: centralDay, fmtDay: fmtDay, readRecord: readRecord, autoRead: autoRead, _t: { holidays: holidays, dow: dow } };
});
