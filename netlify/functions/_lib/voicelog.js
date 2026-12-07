/* netlify/functions/_lib/voicelog.js — patch VOICELOG (owner 12/7): "Talk-to-text daily log. A PM records 30 seconds in the
   truck. It becomes the daily log, adds the photos, and posts a short update to the customer's portal."

   The rules both sides use (the server's voice-intake.js "dailylog" action and the CRM page, which carries this file word for
   word — tools/patch_VOICELOG.py):
     • fallbackLog(transcript)  the PM's own sentences sorted into the daily log's sections (work · crew · materials · issues ·
                                next steps · weather) — used when the AI helper is not set up, does not answer, or there is no signal.
                                Nothing is reworded and nothing is added.
     • grounded(line, transcript)  a line of the AI's log is kept only when most of its words were said (never invent facts).
     • scrub(text)              a customer update without prices / money, internal notes, sub or crew pay, or blame — any sentence
                                that has one is taken out (and the reason is listed).
     • problems(text)           what is still wrong with a customer update the PM typed (shown before "Post to portal" is allowed).
     • draftCustomer(log)       a short, friendly update from the work done and the next steps (never the issues).
   No timers, no network, no names: plain functions. */
'use strict';

function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : v; }

/* sentences, without look-behind (older iPhone Safari) */
function sentences(t){
  var out = [];
  String(t == null ? '' : t).replace(/\r/g, '').split(/\n+/).forEach(function(line){
    (line.match(/[^.!?]+[.!?]*/g) || []).forEach(function(x){ x = s(x); if (x && /[a-z0-9]/i.test(x)) out.push(x); });
  });
  return out;
}
function cap(x){ x = s(x); return x ? x.charAt(0).toUpperCase() + x.slice(1) : x; }
function end(x){ x = s(x); return !x ? x : /[.!?…]$/.test(x) ? x : x + '.'; }

/* ── what does not go to a customer ── */
var MONEY = /\$\s?\d|\d\s?\$|\b\d[\d,]*(?:\.\d+)?\s?(?:k|grand|bucks|dollars?)\b|\b(?:prices?|priced|pricing|costs?|costing|invoices?|invoiced|billed|billing|the bill|budget|margins?|mark-?up|profit|commissions?|payroll|paid|pay|pays|paying|paycheck|wages?|hourly|day ?rate|owe[sd]?|deposit|charged|charges|charge (?:for|them|him|her|the)|quote[sd]?|estimate total|back-?charge[sd]?|change order price|draw|retainage|discount)\b/i;
var INTERNAL = /\b(?:internal|office only|don'?t tell|do not tell|between us|note to self|off the record|confidential|purchase order|p\.?o\.? ?#?\d*|timesheets?|1099|w-?9|coi|insurance cert|lien|our cost|sub ?contract(?:or)? agreement)\b/i;
var BLAME = /\b(?:fault|blame[sd]?|screw(?:ed)? ?up|mess(?:ed)? up|lazy|idiot|stupid|incompetent|no[- ]show|didn'?t show|did not show|never showed|sloppy|(?:his|her|their|the sub'?s|the crew'?s) mistake|dropped the ball|pissed|damn|hell|crap|sucks?|useless)\b/i;
/* a bare amount (3+ digits) that is not a count of something — "the sub wants 2500" */
var AMOUNT = /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b(?!\s*(?:sq|square|feet|foot|ft|linear|lf|sheets?|bundles?|pieces?|pcs|gallons?|lbs?|pounds?|degrees?|°|am|pm|cfm|amps?|volts?))|\b\d{3,}(?:\.\d+)?\b(?!\s*(?:sq|square|feet|foot|ft|linear|lf|sheets?|bundles?|pieces?|pcs|gallons?|lbs?|pounds?|degrees?|°|am|pm|cfm|amps?|volts?|[a-z]+ (?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|blvd)))/i;
var WHY = [[MONEY, 'a price or money'], [AMOUNT, 'a price or money'], [INTERNAL, 'an internal note'], [BLAME, 'blame']];
function reasonOf(x){ for (var i = 0; i < WHY.length; i++) if (WHY[i][0].test(x)) return WHY[i][1]; return ''; }
function scrub(text){
  var keep = [], cut = [];
  sentences(text).forEach(function(x){ var r = reasonOf(x); if (r) cut.push({ text: x, why: r }); else keep.push(x); });
  return { text: keep.join(' '), cut: cut };
}
function problems(text){
  var out = [];
  sentences(text).forEach(function(x){ var r = reasonOf(x); if (r && out.indexOf(r) < 0) out.push(r); });
  return out;
}

/* ── the PM's own words, sorted ── */
var RX = {
  weather: /\b(?:rain(?:ed|ing|y)?|sunny|sun|clear|cloudy|overcast|wind(?:y)?|cold|hot|humid|degrees|°|storms?|snow(?:ed|ing)?|weather|freez(?:e|ing)|ice|icy|fog(?:gy)?)\b/i,
  issues: /\b(?:issues?|problems?|delay(?:s|ed)?|late|waiting on|waiting for|held up|hold ?up|couldn'?t|could not|can'?t|cannot|didn'?t|did not|broke(?:n)?|leak(?:s|ing)?|damaged?|short(?:age)?|missing|behind|stuck|failed|rejected|backordered|back-?ordered|wrong|rot(?:ten)?|stopped)\b/i,
  next: /\b(?:tomorrow|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|will|going to|gonna|plan(?:ning)? to|need to|needs to|have to|scheduled|coming back|come back|start(?:ing)? on)\b/i,
  materials: /\b(?:deliver(?:ed|y|ies)?|materials?|lumber|sheets? of|sheetrock|drywall delivered|shingles|bundles|boxes|ordered|order(?:ed)? (?:the|more)|supplies|supply house|picked up|pick up|dumpster|tile came|cabinets came|came in)\b/i,
  crew: /\b(?:crew|guys|men|workers|on site|onsite|showed up|was here|were here|was out|were out|electrician|plumber|framers?|roofers?|painters?|drywallers?|hvac|tile guy|helpers?|laborers?|inspector came|inspector was)\b/i
};
var ORDER = ['weather', 'issues', 'next', 'materials', 'crew'];
function fallbackLog(transcript){
  var o = { work: [], crew: [], materials: [], issues: [], next: [], weather: [] };
  sentences(transcript).forEach(function(x){
    var k = 'work';
    for (var i = 0; i < ORDER.length; i++) if (RX[ORDER[i]].test(x)) { k = ORDER[i]; break; }
    o[k].push(end(cap(x)));
  });
  var r = {}; Object.keys(o).forEach(function(k){ r[k] = o[k].join(' '); });
  return r;
}

/* ── never invent: a line the AI wrote is kept when most of its words were said ── */
var STOP = /^(?:the|and|for|with|that|this|from|they|them|there|their|were|was|have|has|had|been|will|today|also|just|then|into|onto|some|more|over|about|what|when|where|which|while|after|before|still|work|done|site|job|crew|team|our|out|all|got)$/;
function words(t){ return (String(t == null ? '' : t).toLowerCase().match(/[a-z0-9]+/g) || []).filter(function(w){ return (w.length > 2 || /^\d/.test(w)) && !STOP.test(w); }); }
function stem(w){ return /^\d/.test(w) ? w : w.slice(0, 5); }
function grounded(line, transcript){
  var said = {}; words(transcript).forEach(function(w){ said[stem(w)] = 1; });
  var ws = words(line); if (!ws.length) return true;
  var nums = ws.filter(function(w){ return /^\d/.test(w); });
  if (nums.some(function(n){ return !said[n]; })) return false;   /* a number that was not said */
  var hit = ws.filter(function(w){ return said[stem(w)]; }).length;
  return hit / ws.length >= 0.5;
}
function keepGrounded(text, transcript){ return sentences(text).filter(function(x){ return grounded(x, transcript); }).map(function(x){ return end(cap(x)); }).join(' '); }

/* ── the customer's short update ── */
function draftCustomer(log, job){
  log = log || {};
  var work = scrub(log.work).text, next = scrub(log.next).text, parts = [];
  if (work) parts.push('Today: ' + clip(work, 320));
  if (next) parts.push('Next: ' + clip(next, 200));
  if (!parts.length) return '';
  return (s(job && job.firstName) ? 'Hi ' + s(job.firstName) + ' — ' : '') + parts.map(end).join(' ');
}

/* the AI's answer (or nothing) → the log + the customer draft; every customer line passes scrub() */
var FIELDS = ['work', 'crew', 'materials', 'issues', 'next', 'weather'];
function normalize(out, transcript, job){
  var fb = fallbackLog(transcript), log = {}, ai = !!out;
  FIELDS.forEach(function(k){
    var v = out ? keepGrounded(out[k === 'next' ? 'next_steps' : k] || out[k], transcript) : '';
    log[k] = clip(v || (out ? '' : fb[k]), 1500);
  });
  if (out && !FIELDS.some(function(k){ return log[k]; })) { log = {}; FIELDS.forEach(function(k){ log[k] = clip(fb[k], 1500); }); ai = false; }
  var cust = out ? scrub(out.customer_update).text : '';
  cust = sentences(cust).filter(function(x){ var ws = words(x).filter(function(w){ return /^\d/.test(w); }), said = words(transcript); return ws.every(function(n){ return said.indexOf(n) >= 0; }); }).join(' ');
  if (!cust) cust = draftCustomer(log, job);
  return { log: log, customer: clip(cust, 700), ai: ai };
}

module.exports = { sentences: sentences, scrub: scrub, problems: problems, fallbackLog: fallbackLog, grounded: grounded, draftCustomer: draftCustomer, normalize: normalize, FIELDS: FIELDS };
