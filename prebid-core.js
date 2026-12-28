/* ============================================================================
   GrayCo — PRE-BID MEETINGS: find them, read them, word them.   /prebid-core.js   (patch PREBID)

   Owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job".

   ONE file for the server (netlify/functions/_lib/prebid.js requires it) and the CRM page (index.html loads /prebid-core.js →
   window._gcPreBidCore), so the lead's banner and the server's alerts read a meeting the same way.

   The meeting is kept in the fields the CRM already had (reused, not renamed — every older reader keeps working):
     a lead / a Lead Inbox item:  preBid ('YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM', Central wall time), preBidLocation, preBidMandatory
                                  + preBidSource (the words it came from), preBidFoundAt (when it was found),
                                    preBidBy / preBidSetAt (a person's edit — it wins over any later reading),
                                    preBidCleared (a person cleared it — nothing read later puts it back)
     a bid portal job:            siteWalk { date, time, location, mandatory } (+ source, foundAt)
   of(record) gives them as ONE shape: { at, where, mandatory, source, foundAt, by }.

   Rules (plain words, no AI):
     · a pre-bid / pre-proposal / site walk / site visit / job walk / walk-through WITH a date is a meeting; no date → not one;
     · "Mandatory" only when the words say mandatory / required / attendance is required ("non-mandatory", "not required",
       "optional", "encouraged" → not mandatory);
     · a time in another US time zone (EST / ET / MST / PDT …) is turned into Central (America/Chicago) wall time;
     · a date with no year: the year of the e-mail / record; more than 60 days before it → next year.

     parse(text, { ref })   → { at, where, mandatory, source, tz } | null
     of(rec, { parse, ref }) → { at, where, mandatory, source, foundAt, by, from } | null   (job: rec.siteWalk)
     fmt(at) "Tue 12/15/2026 10:00 AM" · banner(m) · notice(m, job) · passed(m, ms) · epochOf(at) · dayOf(ms) · key(m)
   ========================================================================== */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root._gcPreBidCore = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function one(t){ return s(t).replace(/\s+/g, ' '); }
function clip(v, n){ v = one(v); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function p2(n){ return ('0' + n).slice(-2); }
var TZ = 'America/Chicago';
var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
var MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

/* ── time zones: Central wall time ── */
function partsIn(ms, tz){
  try {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    var o = {}; f.formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute };
  } catch (e) { var d = new Date(ms - 6 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
}
/* a wall time in a zone → epoch ms */
function wallIn(y, m, d, h, mi, tz){
  var guess = Date.UTC(y, m - 1, d, h, mi);
  for (var i = 0; i < 3; i++) { var p = partsIn(guess, tz), seen = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi); var diff = seen - Date.UTC(y, m - 1, d, h, mi); if (!diff) break; guess -= diff; }
  return guess;
}
function wallStr(p){ return p.y + '-' + p2(p.m) + '-' + p2(p.d) + 'T' + p2(p.h) + ':' + p2(p.mi); }
/* the zone a time is written in → its IANA zone. People write "CST" in July and "EST" in June meaning the local clock there,
   so every label is read as that zone's own wall time (daylight saving included), never as a fixed offset. */
var ZONES = { c: TZ, central: TZ, e: 'America/New_York', eastern: 'America/New_York', m: 'America/Denver', mountain: 'America/Denver', p: 'America/Los_Angeles', pacific: 'America/Los_Angeles', ak: 'America/Anchorage', h: 'Pacific/Honolulu' };
function zoneOf(z){ z = s(z).toLowerCase().replace(/[^a-z]/g, ''); if (!z || /^local/.test(z)) return TZ; if (ZONES[z]) return ZONES[z]; var m = /^(c|e|m|p|ak|h)(?:s|d|p)?t$/.exec(z); return m ? ZONES[m[1]] : TZ; }
function toCentral(y, m, d, h, mi, zone){
  var tz = zoneOf(zone); if (tz === TZ) return { y: y, m: m, d: d, h: h, mi: mi };
  return partsIn(wallIn(y, m, d, h, mi, tz), TZ);
}
function epochOf(at){
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s(at)); if (!m) return NaN;
  return m[4] ? wallIn(+m[1], +m[2], +m[3], +m[4], +m[5], TZ) : wallIn(+m[1], +m[2], +m[3], 23, 59, TZ);
}
function dayOf(ms){ var p = partsIn(ms, TZ); return p.y + '-' + p2(p.m) + '-' + p2(p.d); }
function validDay(y, m, d){ if (!(y > 2000 && y < 2100 && m >= 1 && m <= 12 && d >= 1)) return false; return d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); }

/* ── reading the words ── */
var KEY_RE = /\b(?:pre[\s-]?bid|pre[\s-]?proposal|pre[\s-]?submittal|site[\s-]+(?:walk(?:[\s-]?through)?|visit|inspection)|job[\s-]?walk|walk[\s-]?through)\b/ig;
var STOP_RE = /\b(?:bids?\s+(?:are\s+|will\s+be\s+)?(?:due|received|opened|accepted)|bid\s+(?:date|opening|due)|due\s+date|deadline|questions?\s+(?:are\s+)?due|rfis?\s+(?:are\s+)?due|proposals?\s+(?:are\s+|will\s+be\s+)?(?:due|received)|sealed\s+(?:bids?|proposals?)|submi(?:t|ssion)s?\b|received\s+(?:until|by|no\s+later)|addend(?:um|a)\s+(?:no\.?|#)?\s*\d)/i;
var NOT_MEET = /\b(?:documents?|docs|rfi|questions?|checklist|packet|sign[\s-]?in\s+sheet|attendance\s+(?:list|sheet|roster)|minutes|notes)\b/i;
var DATE_RES = [
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/, f: function(m){ return { y: +m[1], m: +m[2], d: +m[3] }; } },
  { re: /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/, f: function(m){ return { y: m[3].length === 2 ? 2000 + +m[3] : +m[3], m: +m[1], d: +m[2] }; } },
  { re: new RegExp('\\b' + MONTH_RE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?', 'i'), f: function(m){ return { y: m[3] ? +m[3] : 0, m: MON[m[1].toLowerCase().slice(0, m[1].toLowerCase().indexOf('sept') === 0 ? 4 : 3)], d: +m[2] }; } },
  { re: new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+)?(?:of\\s+)?' + MONTH_RE + '\\.?(?:,?\\s+(\\d{4})\\b)?', 'i'), f: function(m){ return { y: m[3] ? +m[3] : 0, m: MON[m[2].toLowerCase().slice(0, m[2].toLowerCase().indexOf('sept') === 0 ? 4 : 3)], d: +m[1] }; } }
];
var TZ_TAIL = '(?:\\s*\\(?\\s*(c[sd]t|e[sd]t|m[sd]t|p[sd]t|ak[sd]t|hst|ct|et|mt|pt|central|eastern|mountain|pacific|local)(?:\\s+(?:standard|daylight|prevailing))?(?:\\s+time)?\\)?)?';
var TIME_RES = [
  { re: new RegExp('\\b(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)(?![a-z])' + TZ_TAIL, 'i'), f: function(m){ var h = +m[1] % 12, ap = /p/i.test(m[3]); return { h: ap ? h + 12 : h, mi: m[2] ? +m[2] : 0, z: m[4] || '' }; } },
  { re: new RegExp('\\b(12\\s*)?noon\\b' + TZ_TAIL, 'i'), f: function(m){ return { h: 12, mi: 0, z: m[2] || '' }; } },
  { re: new RegExp('\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b(?!\\s*[ap]\\.?m)' + TZ_TAIL, 'i'), f: function(m){ var h = +m[1]; if (h >= 1 && h <= 6) h += 12; return { h: h, mi: +m[2], z: m[3] || '' }; } }
];
function firstOf(list, t){
  var best = null;
  list.forEach(function(x){ var re = new RegExp(x.re.source, x.re.flags.replace('g', '') + 'g'), m;
    while ((m = re.exec(t))) { var v = x.f(m); if (v) { if (!best || m.index < best.at) best = { at: m.index, len: m[0].length, v: v, text: m[0] }; break; } } });
  return best;
}
function sentenceAround(t, i){
  var a = Math.max(t.lastIndexOf('\n', i - 1), t.lastIndexOf('. ', i - 1) >= 0 ? t.lastIndexOf('. ', i - 1) + 1 : -1, t.lastIndexOf('; ', i - 1));
  return a < 0 ? 0 : a + 1;
}
function placeIn(w){
  var x = w;
  var m = /\b(?:location|place|where|address|meeting\s+(?:location|place))\s*[:\-–]\s*([^\n;]{4,180})/i.exec(x)
    || /\b(?:held|located|meet|meeting|conducted|convene|take\s+place|begin|start|gather)\s+(?:will\s+be\s+)?(?:at|in)\s+(?:the\s+)?((?!\d{1,2}(?::\d{2})?\s*[ap]\.?m)[^\n;]{4,180}?)(?=\.\s|\.$|;|\n|$)/i.exec(x)
    || (function(){ var re = /\b(?:at|@)\s+(?:the\s+)?([A-Z0-9][^\n;]{3,180}?)(?=\.\s|\.$|;|\n|$)/g, mm; while ((mm = re.exec(x))) { var rest = mm[1].replace(/^(?:[0-2]?\d:\d{2}\s*(?:[ap]\.?\s?m\.?)?|[0-2]?\d\s*[ap]\.?\s?m\.?|(?:12\s*)?noon)\s*(?:\(?\s*(?:c[sd]t|e[sd]t|m[sd]t|p[sd]t|ct|et|mt|pt|central|eastern|mountain|pacific|local)(?:\s+(?:standard|daylight))?(?:\s+time)?\)?)?\s*,?\s*/i, ''); if (rest.length >= 3 && !/^(?:on\b|\d{1,2}[\/.]\d)/i.test(rest)) return [mm[0], rest]; re.lastIndex = mm.index + 2; } return null; })()
    || /\bin\s+the\s+([A-Z][^\n;.]{2,120})/.exec(x);
  if (!m) return '';
  var p = m[1];
  /* the date / time / zone / "on <day>" / attendance words are not the place */
  p = p.replace(new RegExp(',?\\s*(?:on\\s+)?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?' + MONTH_RE + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?', 'ig'), ' ')
    .replace(/,?\s*(?:on\s+)?\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}/g, ' ')
    .replace(/,?\s*(?:at|@|beginning at|starting at|from)?\s*\d{1,2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?|noon)(?:\s*\(?\s*(?:c[sd]t|e[sd]t|m[sd]t|p[sd]t|ct|et|mt|pt|central|eastern|mountain|pacific|local)(?:\s+(?:standard|daylight))?(?:\s+time)?\)?)?/ig, ' ')
    .replace(/\b(?:attendance|this meeting|the meeting)\b.*$/i, '')
    .replace(/\(\s*(?:mandatory|non-?\s*mandatory|optional|required)\s*\)/ig, '')
    .replace(/\b(?:is|are)\s+(?:mandatory|required|optional|non-?\s*mandatory)\b.*$/i, '')
    .replace(/\s+/g, ' ').replace(/^[\s,:\-–]+|[\s,:\-–]+$/g, '').replace(/^(?:(?:at|@|in)\s+)+/i, '').replace(/^(?:the\s+)(?=[A-Z])/, '');
  if (p.length < 3 || /^(?:that|which|this|least|this time|which time|the time)\b/i.test(p)) return '';
  return clip(p, 160);
}
/* ── MANDFIX: is the pre-bid meeting / site visit ITSELF mandatory? (owner: "make sure if they're mandatory or not before posting that")
   Read clause by clause. A clause counts only when it is about the meeting / walk / attendance — "mandatory forms", "a bid bond is
   required", "the bid form is mandatory" say nothing about the meeting. Inside one document: "non-mandatory" / "not mandatory" /
   "not required" beats "mandatory", which beats a soft "optional / encouraged / recommended". Across documents the later one wins
   (Addendum 2 over Addendum 1 over the invitation).
   mandWhy(text) → { state: 'mandatory' | 'optional' | '', says: the sentence }                                              ── */
var MEET_RE = /\b(?:pre[\s-]?bid|pre[\s-]?proposal|pre[\s-]?submittal|pre[\s-]?construction\s+(?:bid\s+)?(?:meeting|conference)|site[\s-]+(?:walk|visit|inspection|tour|meeting)|job[\s-]?walk|walk[\s-]?through|(?:bidders?'?|bid|scope)\s+(?:meeting|conference)|conference|meeting|attend\w*|walk)\b/i;
var NOT_THE_MEET = /\b(?:forms?|documents?|bonds?|insurance|licen[cs]es?|submittals?|affidavits?|certificat\w*|registrations?|sign[\s-]?in|pre[\s-]?qualif\w*|questions?|rfis?|addend\w*|wage|e-?verify|plan\s+holders?|deposit)\b/i;
var NEG_HARD = /\bno\s+longer\s+(?:mandatory|required|compulsory)\b|\bmandatory(?:\s+(?:pre[\s-]?bid|pre[\s-]?proposal|site\s+(?:visit|walk)|job\s+walk|meeting|conference|attendance))?\s*[:?]\s*(?:no|n|false|none)\b|\bneither\b[^.;]{0,140}\b(?:requirement|required|mandatory)\b|\bnon[\s-]?mandatory\b|\bnot\s+(?:be\s+)?(?:mandatory|compulsory|required)\b|\bnot\s+a\s+(?:mandatory|required)\b|\bnot\s+(?:a\s+)?(?:bidding\s+|bid\s+)?(?:requirement|prerequisite)\b|\bno\s+(?:mandatory|required)\b|\bis\s+not\s+required\b|\bnot\s+required\s+to\s+attend\b|\bneed\s+not\s+attend\b|\bwill\s+not\s+(?:be\s+)?(?:disqualif\w*|held\s+against)|\bnot\s+(?:be\s+)?(?:a\s+)?(?:cause|grounds?|reason)\s+for\s+(?:disqualif|reject)/i;
var NEG_SOFT = /\boptional\b|\bvoluntary\b|\b(?:strongly\s+|highly\s+)?(?:encouraged|recommended|suggested|advised|invited)\b|\bwelcome\s+to\s+attend\b|\bmay\s+attend\b|\bif\s+(?:desired|interested)\b/i;
var POS_RE2 = new RegExp([
  '\\bmandatory(?:\\s+(?:pre[\\s-]?bid|pre[\\s-]?proposal|site\\s+(?:visit|walk)|job\\s+walk|meeting|conference|attendance))?\\s*[:?]\\s*(?:yes|y|true)\\b',
  '\\bmandatory\\s*[:\\-–(]?\\s*(?:pre[\\s-]?bid|pre[\\s-]?proposal|pre[\\s-]?submittal|site|job[\\s-]?walk|walk|bidders?|bid|scope|conference|meeting|attendance|on[\\s-]?site)',
  '(?:pre[\\s-]?bid|pre[\\s-]?proposal|site\\s+(?:walk|visit|inspection|tour)|job[\\s-]?walk|walk[\\s-]?through|conference|meeting)\\s*[:\\-–]?\\s*\\(?\\s*mandatory\\b',
  '\\b(?:attendance|meeting|conference|walk|visit|tour|pre[\\s-]?bid)\\b[^.;]{0,60}?\\b(?:is|are|shall\\s+be|will\\s+be|be)\\s+(?:(?:now|also|still|hereby|considered|strictly|absolutely)\\s+)*(?:mandatory|compulsory|required)\\b',
  '\\battendance\\s+(?:is\\s+)?(?:(?:now|also|still|strictly)\\s+)?(?:mandatory|compulsory|required)\\b',
  '\\b(?:mandatory|required|compulsory)\\s+(?:attendance|to\\s+attend)\\b',
  '\\b(?:must|shall|are\\s+required\\s+to|is\\s+required\\s+to)\\s+(?:be\\s+)?(?:attend|present|represented)',
  '\\b(?:bids?|proposals?|bidders?|contractors?|firms?)\\b[^.;]{0,60}\\bnot\\s+(?:be\\s+)?(?:accepted|considered|eligible|opened)\\b[^.;]{0,80}\\b(?:attend|present|represented|sign(?:ed)?[\\s-]?in)',
  '\\bonly\\s+(?:those\\s+)?(?:bidders?|contractors?|firms?)\\s+(?:who|that)\\s+(?:attend|are\\s+present|sign)',
  '\\bfail(?:ure|s|ing)?\\s+to\\s+attend\\b[^.;]{0,120}\\b(?:disqualif\\w*|reject\\w*|non-?responsive|not\\s+(?:be\\s+)?(?:accepted|considered|eligible))',
  '\\b(?:disqualif\\w*|reject\\w*|non-?responsive)\\b[^.;]{0,80}\\b(?:not|fail\\w*\\s+to)\\s+attend'
].join('|'), 'i');
/* split(), where the first group stays with the piece before it (older iPhones cannot read a look-behind) */
function cutAt(t, re){ var o = [], i = 0, m; re.lastIndex = 0; while ((m = re.exec(t))) { o.push(t.slice(i, m.index + (m[1] || '').length)); i = m.index + m[0].length; } o.push(t.slice(i)); return o; }
function sentencesOf(t){
  t = String(t == null ? '' : t).replace(/\r/g, '');
  /* keep "a.m." / "No." / "St." inside their sentence */
  var safe = t.replace(/\b([ap])\.\s?m\./gi, function(x){ return x.replace(/\./g, '\u2024'); }).replace(/\b(No|St|Ave|Rd|Dr|Blvd|Ste|Bldg|Rm|Mr|Ms|Mrs|Inc|Co|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|p|pp|pg)\.(?=\s)/g, '$1\u2024');
  return cutAt(safe, /([.!?])\s+|\n+|\s+\u2022\s+|\s{3,}/g).map(function(x){ return one(x.replace(/\u2024/g, '.')); }).filter(Boolean);
}
function clausesOf(st){ return st.split(/;|\s+but\s+|,\s+however,?\s+|\s+however,\s+|\s+(?:—|–)\s+|,\s+and\s+(?=(?:a|an|the|all|bid|proposal|insurance|bonds?)\b)/i).map(one).filter(Boolean); }
function aboutMeeting(c){
  if (!MEET_RE.test(c)) return false;
  /* "mandatory forms … at the meeting": the mandatory word belongs to the forms */
  var m = /\b(?:mandatory|required|compulsory)\s+([a-z\- ]{0,24})/i.exec(c);
  if (m && NOT_THE_MEET.test(m[1]) && !/\b(?:attend|pre[\s-]?bid|site|walk|conference|meeting)/i.test(m[1])) return 'other';
  return true;
}
function mandWhy(text){
  var ss = sentencesOf(text), hard = null, pos = null, soft = null, prevMeet = false;
  for (var i = 0; i < ss.length; i++) {
    var sent = ss[i], cl = clausesOf(sent);
    for (var j = 0; j < cl.length; j++) {
      var c = cl[j], about = aboutMeeting(c);
      /* "Pre-Bid Conference: Jan 5, 10 AM … / Mandatory." — a bare one-word line right after the meeting line belongs to it */
      if (!about && prevMeet && /^\(?\s*(?:mandatory|non[\s-]?mandatory|optional|not\s+mandatory|attendance\s+(?:is\s+)?(?:mandatory|required|optional))\s*\)?\.?$/i.test(c)) about = true;
      if (about === 'other') { if (NEG_HARD.test(c) && /\b(?:pre[\s-]?bid|site|walk|conference|meeting|attend)/i.test(c)) { if (!hard) hard = sent; } continue; }
      if (!about) continue;
      if (NEG_HARD.test(c)) { if (!hard) hard = sent; continue; }
      if (POS_RE2.test(c) || (/^\(?\s*mandatory\s*\)?\.?$/i.test(c) && prevMeet)) { if (!pos) pos = sent; continue; }
      if (/\bmandatory\b/i.test(c) && /\b(?:pre[\s-]?bid|pre[\s-]?proposal|site\s+(?:walk|visit)|job[\s-]?walk|walk[\s-]?through)\b/i.test(c) && !NOT_THE_MEET.test(c)) { if (!pos) pos = sent; continue; }
      if (NEG_SOFT.test(c)) { if (!soft) soft = sent; continue; }
    }
    prevMeet = MEET_RE.test(sent) && /\b(?:pre[\s-]?bid|pre[\s-]?proposal|site|walk|conference|meeting)\b/i.test(sent);
  }
  if (hard) return { state: 'optional', says: clip(hard, 260) };
  if (pos) return { state: 'mandatory', says: clip(pos, 260) };
  if (soft) return { state: 'optional', says: clip(soft, 260) };
  return { state: '', says: '' };
}
function mandatoryIn(t){ return mandWhy(t).state === 'mandatory'; }
/* our own generated lines are not evidence ("Pre-bid meeting is MANDATORY." that the inbox reader added itself) */
var OWN_LINE = /^(?:⚠\s*)?(?:pre-bid meeting is mandatory\.?|mandatory pre-bid meeting\b.*|pre-bid meeting\s*[—-].*\(mandatory\)\s*)$/i;
function ownLine(t){ return OWN_LINE.test(one(t)) || /^Entered by\b/i.test(one(t)); }
function addNo(t){ var m = /\baddend(?:um|a)\s*(?:no\.?|number|#)?\s*(\d{1,3})/i.exec(s(t)); return m ? +m[1] : 0; }
/* the documents a record carries, oldest first (an addendum after the invitation, a higher addendum after a lower one) */
function docsOf(r){
  r = obj(r); var pr = prOf(r), F = obj(pr.fields), sn = obj(pr.sourceSnippets), out = [];
  var add = function(text, from){ text = s(text).split(/\n+/).filter(function(x){ return !ownLine(x); }).join('\n'); if (!s(text)) return; out.push({ text: s(text), from: s(from) }); };
  var w = obj(r.siteWalk);
  [r.description, r.scope, r.bidInstructions, r.specifications, r.details, r.summary, r.dueSnippet].forEach(function(v){ add(Array.isArray(v) ? v.map(s).join('\n') : v, 'The bid'); });
  (Array.isArray(r.notes) ? r.notes : [r.notes]).forEach(function(v){ add(typeof v === 'string' ? v : s(obj(v).text), 'Lead notes'); });
  arr(r.emails).forEach(function(e){ if (e && s(e.snippet)) add(e.snippet, 'E-mail' + (s(e.subject) ? ': ' + clip(e.subject, 80) : '')); });
  arr(r.matchNotes).forEach(function(v){ add(v, 'Lead notes'); });
  if (s(F.siteVisit)) add(F.siteVisit, 'Plan room');
  var pbF = obj(F.preBid); if (s(pbF.text)) add(pbF.text, s(pbF.saysFrom) || 'Plan room');
  if (sn.preBid && s(sn.preBid.text)) add(sn.preBid.text, s(sn.preBid.from) || 'Plan room');
  if (s(w.source) && !/^Bid portal job/i.test(s(w.source))) add(w.source, 'Bid job — site walk');
  if (s(r.preBidSource)) add(r.preBidSource, s(r.preBidSourceFrom) || (/^E-mail/i.test(s(r.preBidSource)) ? '' : 'The bid e-mail / documents'));
  /* the words a reader kept on the record: { text, from } or a list of them */
  [].concat(r.preBidSays || [], w.says || []).forEach(function(x){ x = obj(x); add(x.text, x.from); });
  arr(F.addenda).concat(arr(F.addendaText)).concat(arr(r.addenda)).forEach(function(v){ var t = typeof v === 'string' ? v : s(obj(v).text); var n = addNo(t) || addNo(obj(v).name); add(t, s(obj(v).from) || s(obj(v).name) || (n ? 'Addendum ' + n : 'Addendum')); });
  /* oldest first: an addendum after everything else, by its number */
  return out.map(function(d, i){ var n = addNo(d.from) || (/^addend/i.test(d.from) ? addNo(d.text) : 0); return { text: d.text, from: d.from, k: /addend/i.test(d.from) ? 1000 + (n || 999) : i }; })
    .sort(function(a, b){ return a.k - b.k; });
}
/* the verdict for a record: { state: 'mandatory' | 'optional' | 'unknown', says, from, by, at, fixed } */
function mandOf(r){
  r = obj(r); var fix = obj(r.preBidMandFix || obj(r.siteWalk).mandFix);
  if (fix.v === 'mandatory' || fix.v === 'optional') return { state: fix.v, says: s(fix.says), from: 'Corrected by ' + (s(fix.by) || 'staff'), by: s(fix.by), at: s(fix.at), fixed: true };
  var w = obj(r.siteWalk);
  if (s(r.preBidBy) && /^Entered by/i.test(s(r.preBidSource)) && r.preBidMandatory === true) return { state: 'mandatory', says: '', from: 'Set by ' + s(r.preBidBy), by: s(r.preBidBy), at: s(r.preBidSetAt), fixed: true };
  if (s(w.by) && w.mandatory === true && !('preBid' in r)) return { state: 'mandatory', says: '', from: 'Set by ' + s(w.by), by: s(w.by), at: '', fixed: true };
  var best = null;
  docsOf(r).forEach(function(d){ var v = mandWhy(d.text); if (v.state) best = { state: v.state, says: v.says, from: d.from, by: '', at: '', fixed: false }; });
  if (best && s(r.preBidBy) && r.preBidMandatory !== true && best.state === 'mandatory') return { state: 'unknown', says: '', from: 'Set by ' + s(r.preBidBy) + ' (not marked mandatory)', by: s(r.preBidBy), at: '', fixed: true };
  return best || { state: 'unknown', says: '', from: '', by: '', at: '', fixed: false };
}
function mandText(v){ v = obj(v); return v.state === 'mandatory' ? '⚠ MANDATORY' : v.state === 'optional' ? 'Pre-bid (optional)' : 'Pre-bid (not stated)'; }
function mandTip(v){ v = obj(v); var w = v.says ? 'Says: “' + v.says + '”' + (v.from ? ' — ' + v.from : '') : v.from ? v.from : 'The bid documents we have do not say whether the pre-bid is mandatory.'; if (v.fixed && v.says && v.from && !/^Says/.test(w)) w += ' — ' + v.from; return w; }
function withMand(r, m){ if (!m) return m; var v = mandOf(r); if (m.from === 'text' && m.mandState && v.state === 'unknown') v = { state: m.mandState, says: m.says || '', from: m.saysFrom || 'The bid', fixed: false }; m.mandatory = v.state === 'mandatory'; m.mandState = v.state; m.says = v.says; m.saysFrom = v.from; m.mandFixed = !!v.fixed; m.mandBy = v.by || ''; return m; }

/* parse(text, { ref }) → the first pre-bid meeting with a date, or null */
function parse(text, opt){
  opt = opt || {}; var t = String(text == null ? '' : text).replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  if (!t || !/pre|site|walk/i.test(t)) return null;
  var refMs = typeof opt.ref === 'number' ? opt.ref : (Date.parse(s(opt.ref)) || Date.now()), ref = partsIn(refMs, TZ);
  var hits = [], m; KEY_RE.lastIndex = 0;
  while ((m = KEY_RE.exec(t)) && hits.length < 12) hits.push({ i: m.index, k: m[0], end: m.index + m[0].length });
  var best = null;
  for (var h = 0; h < hits.length; h++) {
    var x = hits[h], after = t.slice(x.end, x.end + 320);
    /* "pre-bid documents", "site visit questions", "walk-through sign-in sheet" … are not the meeting */
    if (NOT_MEET.test(after.slice(0, 22)) && !/\b(?:meeting|conference|will|is|on|at|:)\b/i.test(after.slice(0, 12))) continue;
    var st = STOP_RE.exec(after); var win = st ? after.slice(0, st.index) : after;
    /* the next meeting keyword starts another item */
    var nx = new RegExp(KEY_RE.source, 'i').exec(win.slice(4)); if (nx && nx.index > 30) win = win.slice(0, nx.index + 4);
    var s0 = sentenceAround(t, x.i), lead = t.slice(s0, x.i);
    var d = firstOf(DATE_RES, win); if (!d) continue;
    var dv = d.v, y = dv.y;
    if (!y) { y = ref.y; var cand = Date.UTC(y, dv.m - 1, dv.d), refD = Date.UTC(ref.y, ref.m - 1, ref.d); if (cand < refD - 60 * 864e5) y++; }
    if (!validDay(y, dv.m, dv.d)) continue;
    /* the time nearest the date (after it within 70 characters, else before it) */
    var aft = win.slice(d.at + d.len, d.at + d.len + 70), tm = firstOf(TIME_RES, aft);
    if (!tm) { var bef = win.slice(0, d.at), tb = null; TIME_RES.forEach(function(z){ var re = new RegExp(z.re.source, 'ig'), mm; while ((mm = re.exec(bef))) tb = { v: z.f(mm), at: mm.index }; }); tm = tb; }
    var at, tz = '';
    if (tm && tm.v && tm.v.h >= 0 && tm.v.h <= 23) { tz = s(tm.v.z); var c = toCentral(y, dv.m, dv.d, tm.v.h, tm.v.mi, tz); at = wallStr(c); }
    else at = y + '-' + p2(dv.m) + '-' + p2(dv.d);
    var sentEnd = (function(){ var re = /\.\s|\n\s*\n/g, mm; re.lastIndex = x.end; while ((mm = re.exec(t))) { if (mm[0][0] === '.' && /(?:\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|st|rd|ave|blvd|dr|no|bldg|rm|ste|hwy)|[ap]\.m|\b[a-z])$/i.test(t.slice(Math.max(0, mm.index - 5), mm.index))) continue; return mm.index + 1; } return t.length; })();
    var nextS = t.slice(sentEnd, sentEnd + 160).split(/\.\s|\n/)[0];   /* the next sentence counts only when it is about attending this meeting */
    var mWords = lead + ' ' + t.slice(x.i, sentEnd) + ' ' + (/\b(?:attend\w*|meeting|conference|pre[\s-]?bid|walk|visit)\b/i.test(nextS) ? nextS : '');
    var src = clip(t.slice(s0, Math.min(t.length, Math.max(sentEnd, x.end + Math.min(win.length, 220)))), 300);
    var mw = mandWhy(mWords), hit = { at: at, where: placeIn(win) || placeIn(lead), mandatory: mw.state === 'mandatory', mandState: mw.state || 'unknown', says: mw.says, source: src, tz: tz.toUpperCase() };
    var score = (/meeting|conference|walk|visit/i.test(x.k + ' ' + win.slice(0, 30)) ? 2 : 0) + (at.length > 10 ? 1 : 0) + (hit.where ? 1 : 0);
    if (!best || score > best.score) best = { score: score, hit: hit };
    if (score >= 4) break;
  }
  return best ? best.hit : null;
}

/* ── the record's meeting, one shape ── */
function day10(v){ var m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(s(v)); return m ? m[1] + (m[2] ? 'T' + m[2] : '') : ''; }
function prOf(r){ return obj(obj(r.leadExtra).planRoom || r.planRoom); }
function textOf(r){
  var pr = prOf(r), F = obj(pr.fields), sn = obj(pr.sourceSnippets), parts = [];
  [r.notes, r.scope, r.description, r.dueSnippet, r.bidInstructions, r.specifications, r.details, r.summary].forEach(function(v){ if (Array.isArray(v)) parts = parts.concat(v.map(s)); else if (s(v)) parts.push(s(v)); });
  arr(r.matchNotes).forEach(function(v){ parts.push(s(v)); });
  arr(r.emails).forEach(function(e){ if (e && s(e.snippet)) parts.push(s(e.snippet)); });
  if (s(F.siteVisit)) parts.push(s(F.siteVisit));
  if (sn.preBid && s(sn.preBid.text)) parts.push(s(sn.preBid.text));
  arr(F.addenda).forEach(function(v){ parts.push(s(v)); });
  return parts.filter(Boolean).join('\n');
}
function of(r, opt){ return withMand(obj(r), of0(r, opt)); }
function of0(r, opt){
  opt = opt || {}; r = obj(r); if (!Object.keys(r).length) return null;
  /* a bid portal job: its site walk */
  if (opt.job || (r.siteWalk && typeof r.siteWalk === 'object' && !('preBid' in r))) {
    var w = obj(r.siteWalk); if (w.cleared) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s(w.date))) return { at: s(w.date) + (/^\d{2}:\d{2}$/.test(s(w.time)) ? 'T' + s(w.time) : ''), where: s(w.location), mandatory: w.mandatory === true, source: s(w.source) || 'Bid portal job — site walk', foundAt: s(w.foundAt), by: s(w.by), from: 'job' };
    if (opt.parse === false) return null;
    var pj = parse([r.description, r.scope, r.bidInstructions, r.notes].map(s).join('\n'), { ref: opt.ref || r.createdAt });
    return pj ? Object.assign(pj, { foundAt: '', by: '', from: 'text' }) : null;
  }
  if (r.preBidCleared === true) return null;
  var at = typeof r.preBid === 'string' ? day10(r.preBid) : '';
  if (at) return { at: at, where: s(r.preBidLocation), mandatory: r.preBidMandatory === true, source: s(r.preBidSource), foundAt: s(r.preBidFoundAt), by: s(r.preBidBy), from: r.preBidBy ? 'person' : 'stored' };
  if (s(r.preBidBy)) return null;   /* a person set it to nothing */
  var F = obj(prOf(r).fields), pb = obj(F.preBid);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s(pb.date))) return { at: s(pb.date) + (/^\d{2}:\d{2}$/.test(s(pb.time)) ? 'T' + s(pb.time) : ''), where: s(pb.place || r.preBidLocation), mandatory: pb.mandatory === true || r.preBidMandatory === true, source: s(pb.text) || '📐 Plan room details', foundAt: s(prOf(r).fetchedAt), by: '', from: 'planroom' };
  if (opt.parse === false) return null;
  var p = parse(textOf(r), { ref: opt.ref || r.inboxAt || r.receivedAt || r.createdAt });
  return p ? { at: p.at, where: p.where, mandatory: p.mandatory, source: p.source, foundAt: '', by: '', from: 'text', tz: p.tz } : null;
}

/* ── words ── */
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fmt(at){
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s(at)); if (!m) return s(at);
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)), out = DOW[d.getUTCDay()] + ' ' + (+m[2]) + '/' + (+m[3]) + '/' + m[1];
  if (m[4]) { var h = +m[4]; out += ' ' + ((h % 12) || 12) + ':' + m[5] + (h < 12 ? ' AM' : ' PM'); }
  return out;
}
function banner(m){ m = obj(m); if (!m.at) return ''; return (m.mandatory ? '⚠ Mandatory pre-bid ' : '🚶 Pre-bid meeting ' + (m.mandState === 'optional' ? '(optional) ' : m.mandState === 'unknown' ? '(mandatory? not stated) ' : '')) + fmt(m.at) + (s(m.where) ? ' — ' + clip(m.where, 120) : ''); }
function notice(m, job){ m = obj(m); return (m.mandatory ? '⚠ MANDATORY pre-bid meeting — ' : '🚶 Pre-bid meeting — ') + clip(job || 'a bid', 120) + ' — ' + fmt(m.at) + (s(m.where) ? ' @ ' + clip(m.where, 120) : ''); }
function passed(m, ms){ var t = epochOf(obj(m).at); return !isFinite(t) || t <= (ms == null ? Date.now() : ms); }
function key(m){ m = obj(m); return s(m.at); }
return { TZ: TZ, parse: parse, of: of, textOf: textOf, fmt: fmt, banner: banner, notice: notice, passed: passed, epochOf: epochOf, dayOf: dayOf, key: key, day10: day10, mandatoryIn: mandatoryIn, mandWhy: mandWhy, mandOf: mandOf, mandText: mandText, mandTip: mandTip, docsOf: docsOf, toCentral: toCentral, wallIn: wallIn, partsIn: partsIn };
});
