/* __GC_PATCH_ESTPASTE_CORE__ patch ESTPASTE, part 1: THE READER (owner 12/28: "When we get the info from Claude estimate made there … we need
   a spot in CRM to enter it in here so we don't miss exclusions etc").   (tools/estpaste_core.js — word for word in index.html)
   Text in (what was copied out of a chat: a markdown table, bullets, plain sentences, Excel rows with tabs, our own fixed layout), parts out:
   job / customer / contact / address / due · scope · lines · inclusions · exclusions · notes · alternates · allowances · payment · duration ·
   addenda · the text's own totals. No internet, no AI, no page: it also runs in node (tools/tests/test_ESTPASTE_fn.mjs).
   THE RULES: (1) nothing is dropped: every line of the text ends in a part or in `left` ("Not placed yet"). (2) no number is made up or
   rounded: a line without a price is `noPrice`, a unit price without a quantity is `noQty`. (3) a total, a subtotal, a tax or a markup row is
   for checking, never a line. API: _gcEstRead = { read, layoutText, csv, flat, amount, staffOnly, target, rawSum } */
(function(root, make){ var X = make(); if (typeof module === 'object' && module && module.exports) module.exports = X; if (root) root._gcEstRead = X; })(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function flat(v){ return low(v).replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim(); }
function r8(n){ return Math.round(n * 1e8) / 1e8; }
function near(a, b){ return Math.abs(a - b) < 0.011; }

/* ── numbers and units ── */
var NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+';
var UNIT = 'sq\\.?\\s?ft\\.?|sqft|square\\s(?:feet|foot)|s\\.f\\.|sf|sfca|lin(?:ear|\\.)?\\s?(?:ft\\.?|feet|foot)|l\\.f\\.|lf|sq\\.?\\s?yds?\\.?|square\\syards?|sy|cu\\.?\\s?yds?\\.?|cubic\\syards?|cy|squares?|sqs?|each|ea\\.?|pcs?\\.?|pieces?|units?|sheets?|shts?|boards?|bundles?|bdls?|rolls?|gal(?:lons?|s)?\\.?|man-?\\s?hours?|man-?\\s?days?|mhrs?|mh|hrs?\\.?|hours?|days?|weeks?|wks?|months?|mos?|loads?|trips?|boxes|box|bags?|tubes?|buckets?|pails?|rooms?|doors?|windows?|openings?|fixtures?|sets?|tons?|lbs?|lump\\ssum|ls|lots?|ft\\.?|feet|mobilizations?';
var UNITRX = new RegExp('^(?:' + UNIT + ')$', 'i');
var UN = [[/^(sf|sqft|s\.f\.|sq\.? ?ft\.?|square (feet|foot))$/i, 'SF'], [/^(lf|l\.f\.|lin(ear|\.)? ?(ft\.?|feet|foot)|ft\.?|feet)$/i, 'LF'], [/^(sy|sq\.? ?yds?\.?|square yards?)$/i, 'SY'], [/^(cy|cu\.? ?yds?\.?|cubic yards?)$/i, 'CY'], [/^(squares?|sqs?)$/i, 'SQ'],
  [/^(ea\.?|each)$/i, 'EA'], [/^(ls|lump sum|lots?)$/i, 'LS'], [/^(hrs?\.?|hours?|mhrs?|mh|man-? ?hours?)$/i, 'HR'], [/^days?$/i, 'DAY'], [/^(gal(lons?|s)?\.?)$/i, 'GAL'], [/^(sheets?|shts?)$/i, 'sheets'], [/^(pcs?\.?|pieces?)$/i, 'pcs']];
function unitOf(u){ u = s(u).replace(/\s+/g, ' '); for (var i = 0; i < UN.length; i++) if (UN[i][0].test(u)) return UN[i][1]; return u; }
function val(n, mul){ var v = parseFloat(String(n).replace(/,/g, '')), m = low(mul); if (/^(k|thousand)$/.test(m)) v = v * 1000; else if (/^(m|mm|million)$/.test(m)) v = v * 1e6; return r8(v); }
var WORDN = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
var NONE = /^(?:-+|–|—|n\/?a|tbd|t\.b\.d\.?|unknown|unk\.?|\?+|to be (?:determined|confirmed|priced)|needs? (?:info|a? ?price|pricing|quote)|price needed|pending|not (?:given|priced|known|stated)|blank|none)$/i;
var INCL = /^(?:incl(?:\.|uded?|usive)?(?: (?:above|below|in .{1,40}|with .{1,40}))?|w\/ ?above|in above|no charge|n\/c)$/i;
/* one table cell that should be a number: { v, unit } · { none } (empty / unknown) · { incl } · { text } (words we could not read as one number) */
function amount(c, isQty){
  c = s(c).replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim(); if (!c) return { none: true };
  if (NONE.test(c)) return { none: true, word: c }; if (INCL.test(c)) return { incl: true, word: c }; if (isQty && WORDN.indexOf(low(c).split(' ')[0]) > 0) { var wq = low(c).split(' '), wu = wq.slice(1).join(' '); if (!wu || UNITRX.test(wu)) return { v: WORDN.indexOf(wq[0]), unit: wu ? unitOf(wu) : '' }; }
  var m = new RegExp('^[~≈]?\\s*(?:usd)?\\s*([-–+(]?)\\s*\\$?\\s*([-–]?)\\s*(' + NUM + ')\\s*(k|mm?|thousand|million)?\\s*(\\)?)\\s*(?:(?:\\/|per)\\s*)?(' + UNIT + ')?\\.?\\s*(?:usd)?$', 'i').exec(c);
  if (m) { if (/^mm?$/i.test(m[4] || '') && c.indexOf('$') < 0) return { text: c }; var v = val(m[3], m[4]); if (!isQty && ((m[1] === '(' && m[5]) || /[-–]/.test(m[1] + m[2]))) v = -v; return { v: v, unit: m[6] ? unitOf(m[6]) : '', per: /\/|per|each|ea\.?$/i.test(c) && !!m[6], about: /^[~≈]/.test(c) }; }
  var L = money(c); if (!isQty && L.length === 1 && !RANGE.test(c)) return { v: L[0].v, unit: L[0].per, per: !!L[0].per, extra: s(c.replace(L[0].raw, ' ')) };
  if (isQty) { var q = new RegExp('^(' + NUM + ')\\s*(k)?\\s*(' + UNIT + ')?\\b\\s*(.*)$', 'i').exec(c); if (q && !/^\s*(?:-|–|to|x|\/)/i.test(q[4])) return { v: val(q[1], q[2]), unit: q[3] ? unitOf(q[3]) : '', extra: s(q[4]) }; }
  return { text: c };
}
var MONEYRX = new RegExp('\\$\\s?(' + NUM + ')\\s?(k\\b|mm?\\b|thousand\\b|million\\b)?(?:\\s*(?:\\/|per\\b|a\\b)\\s*(' + UNIT + ')(?![a-z])|\\s*(each|ea\\.?)(?![a-z]))?', 'gi');
var RANGE = new RegExp('(?:' + NUM + ')\\s?k\\s*(?:-|–|—|to)\\s*\\$\\s?(?:' + NUM + ')|\\$\\s?(?:' + NUM + ')\\s?k?\\s*(?:-|–|—|to)\\s*\\$?\\s?(?:' + NUM + ')(?!\\s*(?:' + UNIT + ')\\b)', 'i');
function money(t){ var out = [], m; MONEYRX.lastIndex = 0; while ((m = MONEYRX.exec(t))) out.push({ v: val(m[1], m[2]), per: m[3] || m[4] ? unitOf(m[3] || m[4]) : '', raw: m[0], i: m.index, end: m.index + m[0].length }); return out; }
function numbersIn(t){ var out = {}, m, rx = new RegExp('(' + NUM + ')\\s?(k\\b|mm?\\b)?', 'gi'); while ((m = rx.exec(String(t || '')))) { out[String(val(m[1]))] = 1; if (m[2]) out[String(val(m[1], m[2]))] = 1; } return out; }

/* ── lines of text ── */
function clean(t){
  return s(String(t).replace(/\\([$|*_#\-])/g, '$1').replace(/\[([^\]]+)\]\((?:https?:)[^)]*\)/g, '$1').replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(?:b|strong|em|i|u|p|span|div)[^>]*>/gi, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/\s*(?:\.{4,}|…{2,}|(?:\. ){4,})\s*(?=\$?\s*\(?\d)/g, ' – ').replace(/\$\s+(?=\d)/g, '$').replace(/\*\*|__|~~|`/g, '').replace(/(^|\s)\*(\S[^*]*\S|\S)\*(?=\s|$|[.,;:])/g, '$1$2').replace(/\s+/g, ' '));
}
var BULLET = /^\s*(?:[-*•▪▫◦‣–—●○■□☐☑✓✔✅❌✗✘✖❎➤→·]|🚫|⛔|\[[ xX]?\]|\d{1,3}[.)]|\(?[a-zA-Z][.)]|\([0-9]{1,2}\))\s+(?=\S)/;
var CROSS = /^\s*(?:(?:[-*•–—]|\d{1,3}[.)])\s+)?(?:[❌✗✘✖❎⛔]|🚫)/, YES = /^(?:[✅✓✔☑]\uFE0F?|yes|y|x|incl(?:\.|uded)?)$/i, NO = /^(?:[❌✗✘✖❎⛔]\uFE0F?|🚫|no|n|excl(?:\.|uded)?|not included|by others|nic|n\.i\.c\.)$/i;
var CHATTER = /^(?:ok(?:ay)?\b|alright|quick (?:ballpark|estimate|numbers?|summary|breakdown|math)|as (?:requested|discussed)|based on what you|heads up|let me know|would you like|do you want|if you(?:'d| would| want| need|'re| have)|want me to|i can (?:also )?|i(?:'ve| have|'ll| will| would)\b|here(?:'s| is| are)\b|sure\b|certainly|absolutely|of course|happy to|hope this|please (?:review|confirm|let|verify|double)|feel free|thanks|thank you|shall i|next steps?|copy|one thing to|a few things|got it|great)/i;
/* what says "we do not do this". NEG anywhere in a sentence; NEG2 only for a short entry that stands among the lines of work */
var WHO = '(?:owner|gc|general contractor|customer|client|tenant|landlord|electrician|plumber)', NEG = new RegExp("\\b(?:not (?:be )?included|not (?:a )?part of|is excluded|are excluded|excluded|excludes?|excluding|by others|by (?:the )?" + WHO + "|nic|(?:do|does|did|have|has|had|is|are|was|were|wo|will|would)(?:n['’]?t| not) (?:been |be |yet )?(?:touch(?:ed|ing)?|includ(?:e|ed|ing)|carr(?:y|ied|ying)|pric(?:e|ed|ing)|figur(?:e|ed|ing)|cover(?:ed|ing)?|quot(?:e|ed|ing)|doing|provid(?:e|ed|ing)|bid(?:ding)?|allow(?:ed|ing)? for)|not in (?:our|this|the|my|that) (?:price|scope|bid|contract|number|estimate|quote|proposal)|no (?:allowance|provision)s? (?:is |are |has been |have been )?(?:made|included)|not (?:priced|provided|responsible|carried|figured|covered|quoted)|(?:is|are)(?:n['’]?t| not) in (?:here|there|it|this)|left out|leav(?:e|ing) out|not (?:doing|touching|including|covering|providing|supplying|pricing)|left (?:\\w+ ){1,5}out|omitted|carved out|" + WHO + "(?:['’]s|s['’])? responsibilit(?:y|ies)|responsibility of (?:the )?" + WHO + ")\\b|\\bn\\.\\s?i\\.\\s?c\\b", 'i');
var NEG2 = new RegExp("^(?:no (?!\\.|charge|cost|change|later|less|more|one\\b|extra (?:charge|cost)|\\d)|without\\b|except(?:ing|s)?\\b|less (?!than)|excl\\b)|\\b" + WHO + "(?: is| are)? (?:to|will|shall|must|should) (?:furnish|provide|supply|handle|install|purchase|buy|pay|do|perform|remove)\\b|^(?:the )?(?:" + WHO + "|they) (?:suppl(?:y|ies)|furnish(?:es)?|provides?|buys?|pays?)\\b|(?::|\\s[–—-])\\s*(?:by )?(?:the )?(?:" + WHO + "|others)\\.?$", 'i');
/* wider still: it only makes the page ask */
var EXLIKE = new RegExp("\\bexclu|\\bexcl\\b|\\b(?:not|no|without|except|n\\.?i\\.?c|omit\\w*|leav(?:e|es|ing) out|left out|remains? with|stays? with|responsib\\w+)\\b|n['’]t\\b|\\bby (?:others|(?:the )?" + WHO + ")\\b|\\b" + WHO + " (?:to|will|shall|must)\\b", 'i');
var BYX = /\S\s*[–—-]\s*by (?:the )?(?!us\b|our\b|gray|hand\b|machine|the\b|others\b|sf\b|lf\b|unit|phase|area|room|floor|\d)[a-z]+(?: [a-z]+)?\W*$/i;   /* 'Permit — by church' */
function isNeg(t){ return NEG.test(t) || NEG2.test(t) || (BYX.test(t) && !money(t).length); }
function exLike(t){ t = s(t); return isNeg(t) || EXLIKE.test(t) && !/\bno\. ?\d|\bno (?:charge|later|less|more)\b/i.test(t); }
/* words that never go on the customer's paper */
var SECRET = /\b(?:claude|chat ?gpt|gemini|copilot|our costs?|cost basis|mark-?\s?ups?|(?:our |profit |gross |net |the |no |add(?:ed)? )?margins?(?! of error)|gross profit|(?:overhead|oh)\s*(?:&|and|\/|\+)\s*profit|o ?& ?p|our overhead|rate ?book)\b/i, GCOP = /\b(?:gc|general contractor|builder|owner|others)(?:['’]s)? (?:overhead|o ?& ?p|profit|mark-?\s?up|fee)(?:\s*(?:&|and|\/|,)\s*(?:profit|overhead|fee|mark-?\s?up))*/gi;   /* never printed, in no part */
var STAFF = /\b(?:profit|overhead(?=\s*(?:$|[%:(,]|is |not |at |of ))|burden(?:ed)?|labor rates?|production rates?|waste factor|(?:with|incl\.?|includ(?:es|ed|ing)|plus|has|for|add(?:ed)?)?\s*\d+(?:\.\d+)?\s?% waste|waste (?:is )?(?:incl\.?|included|added)|incl(?:uding|udes|\.)? waste|take-?offs?|scaled from|measured from|rs ?means|home depot|lowe'?s|sub(?:contractor)? quotes?|supplier (?:quote|price)s?|before (?:bidding|submitting|sending)|with (?:the |a )?(?:sub|subs|supplier|vendor)\b|pricing (?:is |was )?based on|unit costs?|internal (?:note|only|use)s?|buy.?out|contingency|priced (?:at|on|from)|high end|low end)\b/i;
function secret(t){ return SECRET.test(s(t).replace(GCOP, ' ')); }   /* 'GC overhead and profit' is an exclusion, not our margin */
function staffOnly(t){ return secret(t) || STAFF.test(s(t)); }

var P = [
  ['mix', /^(?:exclusions?|clarifications?|qualifications?|assumptions?|notes?|terms)\s*(?:,|&|and|\/|\+)\s*(?:(?:assumptions?|clarifications?|qualifications?|notes?)\s*(?:,|&|and|\/|\+)\s*)?(?:exclusions?|clarifications?|qualifications?|assumptions?|notes?)$/, /exclu/],
  ['exc', /^(?:what(?:'|’)?s not|exclusions?(?: list)?|excludes?|excluded(?: items?| work| scope)?|(?:items? |work |scope )?not included(?: in .{2,40})?|what(?:'|’)?s not included|not in (?:the |this |our )?(?:price|scope|bid|contract)|(?:work |items? )?by others|out of scope|scope exclusions?|not covered|excluding|excl\.?)$/],
  ['inc', /^(?:what(?:'|’)?s in (?:the |this |our )?.{3,16}|inclusions?(?: list)?|includes?|included(?: items?| work| in .{2,40})?|(?:items? |work |scope )?included|what(?:'|’)?s included|scope inclusions?)$/],
  ['staff', /^(?:(?:internal|private|staff|office|estimator(?:'s)?|takeoff|take-off|pricing) notes?|for (?:the )?(?:office|internal|estimator).*|basis of (?:the )?(?:estimate|pricing|quantities)|pricing (?:basis|sources?|assumptions?)|sources?|risks?|items? to (?:verify|confirm|check)|to verify|open questions?|questions?|things to (?:verify|confirm|check|know)|takeoff (?:basis|assumptions?)|quantity basis|confidence.*)$/],
  ['clar', /^(?:clarifications?|assumptions?(?: made)?|qualifications?|(?:general |bid |important |other |additional |special )?notes?|special conditions?|conditions|remarks|comments|coordination(?: notes?)?|warranty)$/],
  ['allow', /^allowances?(?: included| schedule)?$/],
  ['alt', /^(?:(?:add |deduct(?:ive)? |additive |voluntary |bid )?alternates?(?: pricing| prices?| bids?)?|options?|optional (?:items?|work|adds?|upgrades?|pricing)|add-?\s?ons?|upgrades?|value engineering(?: options?)?|ve options?|unit (?:prices?|pricing|costs?|rates?)(?: schedule)?)$/],
  ['pay', /^(?:payment(?: terms?| schedule| milestones?)?|terms(?: of payment| (?:and|&) conditions)?|billing(?: terms?)?|draw schedule)$/],
  ['dur', /^(?:duration|(?:construction |project |estimated |work )?(?:schedule|timeline|duration)|time(?: of| for)? completion|lead times?|schedule (?:and|&) (?:duration|lead times?)|estimated time)$/],
  ['addn', /^(?:addend(?:a|um|ums)(?: (?:seen|received|acknowledged|reviewed|included))?|(?:plans? and )?addenda|acknowledged addenda)$/],
  ['scope', /^(?:(?:detailed |full |project |included |our |proposed )?scope(?: of (?:the )?work| summary| description| narrative)?|work scope|description of (?:the )?work|project (?:scope|description|overview|summary)|overview|(?:executive )?summary|narrative|general scope|(?:that|this|it|the price|price|which) covers|scope included|included work|work included)$/],
  ['info', /^(?:(?:job|project|bid|customer|client|contact) (?:info(?:rmation)?|details?)|project|job|customer|client|general info(?:rmation)?)$/],
  ['lines', /^(?:(?:cost |price |bid |pricing |detailed |estimate |line item )*(?:line items?|estimate|breakdown|pricing|costs?|schedule of values|sov|bill of materials|quantities|takeoff quantities|line items? by (?:trade|division)|details?)|materials?|labor|equipment|sub-?contractors?|subs?|trades?|base bid(?: scope| breakdown)?|(?:(?:cost|price|bid|trade|division|estimate|project|pricing)\s+)+(?:summary|breakdown|breakout|estimate)|breakout|breakdown|totals?|summary of costs|(?:scope|work|items?) (?:and|&) (?:pricing|prices?|costs?)|pricing (?:and|&) scope|cost breakdown by .{3,20}|scope summary)$/]
];
/* a heading in other words: "What's NOT in this price", "Electrical exclusions", "Things I left out on purpose". Only for what stands as a heading. */
var HW = "(?:(?:what(?:'|’)?s?|is|are|was|i|we|i(?:'|’)ve|have|things?|items?|work|scope|the|these|following|also|other|specifically|explicitly|deliberately|expressly|clearly|intentionally|purposely|general|standard|additional|key|important|notable|typical|common|all|project|bid|list|of|anything|everything|major|main|price|pricing|estimate|proposal|here|those|and|my|our|not|no|this|that|will|does|do|did|includes?|include|inclusions?|usual|total)\\s+)*";
var FXC = new RegExp("^" + HW + "(?:excluded|excludes|excluding|excl\\.?|exclusions?|not (?:include|cover|carry|have)|(?:does|do|did|is|are|was|wo)n['’]?t (?:include|includes|included|be|cover|covered|carry|carried|in)|not (?:being )?(?:included|covered|carried|priced|figured|quoted|provided|part of|in(?: (?:the|this|my|our|that))? (?:contract|scope|number|price|bid|estimate|total|quote|proposal))|left out|leaving out|omitted|omissions|carve-?\\s?outs?|out of scope|nic|(?:provided |furnished |supplied |handled )?by (?:the )?(?:others|" + WHO + ")|" + WHO + "(?:['’]s|s['’]|s)? (?:responsib\\w*|items|scope|work)|by others)(?:[ ,/].{0,34})?$"), FXT = /^((?:[a-z&\/-]+ ){1,3}?)exclusions?$|^exclusions? (?:from|for|[–—-]) (.{3,30})$/, CLW = /clarif|assum|qualif|\bnotes?\b|conditions/;
function fuzzy(l0){
  var l = l0.replace(/[.\s]+$/, '').replace(/\s*[–—]\s*/g, ' - '), m; if (!l || l.split(' ').length > 9 || /\$|\d{3}/.test(l)) return null;
  if (FXC.test(l) || (m = FXT.exec(l))) { if (/\binclusions?\b/.test(l) || /\bincluded (?:and|&|\/) /.test(l)) return { part: 'ie', type: '' }; if (CLW.test(l)) return { part: 'mix', type: '' }; var tr = m || FXT.exec(l), w = tr ? s(tr[1] || tr[2]) : ''; if (w && new RegExp('^' + HW + '$').test(w + ' ') || /^(?:trade|division|by|section|building)\b/.test(w)) w = ''; return { part: 'exc', type: '', trade: w ? w.charAt(0).toUpperCase() + w.slice(1) : '' }; }
  if (/\bdouble-?\s?check|\b(?:verify|confirm)\b|before (?:you|we) (?:send|submit|bid)|\bopen (?:items?|questions?)\b|\bquestions? for\b|\bto (?:check|ask)\b/.test(l)) return { part: 'staff', type: '' };
  if (/\brfis?\b|^(?:open )?questions?\b/.test(l) && l.split(' ').length <= 6) return { part: 'staff', type: '' };
  if (/\b(?:clarifications?|assumptions?|qualifications?|caveats?)\b/.test(l) && l.split(' ').length <= 6) return { part: 'clar', type: '' };
  if (/^(?:what(?:'|’)?s |what is |items? |work )?(?:included|covered)(?: (?:in|with|for) .{2,30})?$/.test(l)) return { part: 'inc', type: '' }; return null;
}
var TYPEH = [[/^materials?$/i, 'material'], [/^labor$/i, 'labor'], [/^equipment$/i, 'equipment'], [/^(?:sub-?contractors?|subs?)$/i, 'sub']];
function partName(h, head){
  h = s(h).replace(/^[\d.]+\s*[).:-]?\s+|^[ivx]+[.)]\s+|^[a-z][.)]\s+/i, '').replace(/[^\x00-\x7F’–—]+/g, ' ').replace(/\s*\([^)]*\)\s*$/, '').replace(/^(?:project|general|proposed|standard|specific|key|main|our|bid|grayco)\s+(?=(?:exclu|inclu|clarif|assum|qualif|scope|payment|alternat|allowanc|note)\w*\s*$)/i, '').replace(/[\s:–—-]+$/, '').trim();
  if (!h || h.length > 60) return null; var l = h.toLowerCase();
  for (var i = 0; i < P.length; i++) if (P[i][1].test(l)) { if (P[i][2] && !P[i][2].test(l)) return { part: 'clar', type: '' }; var ty = ''; TYPEH.forEach(function(x){ if (x[0].test(l)) ty = x[1]; }); return { part: P[i][0], type: ty, summary: /summary|totals?$/.test(l) }; }
  return head ? fuzzy(l) : null;
}
function partOf(t, strong){
  var a = partName(t, strong || /:$/.test(t)); if (a) return { part: a.part, type: a.type, summary: a.summary, trade: a.trade, rest: '' };
  var m = /^([^:]{3,60}):\s+(\S.*)$/.exec(t) || (strong || /^(?:exclusions?|inclusions?|excludes?|includes?|assumptions?|clarifications?|payment terms?|duration|schedule|addenda)\s+[–—-]\s/i.test(t) ? /^(.{3,60}?)\s+[–—-]\s+(\S.*)$/.exec(t) : null);
  if (m) { var b = partName(m[1], !money(m[2]).length || strong); if (b && b.part !== 'info' && !(b.part === 'lines' && !b.type) && !(b.type && money(m[2]).length)) return { part: b.part, type: b.type, trade: b.trade, rest: s(m[2]) }; }
  return null;
}
var F = [['job', /^(?:(?:job|project)(?: ?(?:name|title))?|re)$/], ['customer', /^(?:(?:customer|client|gc|general contractor|owner|builder|company|bid(?:ding)? to|submitted to|prepared for|proposal for|to|bill to)(?: name)?(?: ?\/ ?(?:gc|customer|client|owner|general contractor|contact))?)$/],
  ['contact', /^(?:contact(?: (?:name|person))?|attn|attention|poc|point of contact)$/], ['phone', /^(?:(?:contact |customer |client )?(?:phone|telephone|tel|cell|mobile)(?: ?(?:no|number|#))?)$/], ['email', /^(?:(?:contact |customer |client )?e-?mail(?: address)?)$/],
  ['address', /^(?:(?:job ?(?:site)?|site|project|property|work) ?(?:address|location)|address|location|site|job ?site|property)$/], ['due', /^(?:(?:bid|proposal|quote|bids?|estimate) ?(?:is |are )?(?:due(?: date)?|date)|due(?: date| by| on)?)$/]];
var FLAB = 'bid(?:ding)? to|submitted to|attention|site address|site|job name|project name|project title|project|job|customer|client|general contractor|gc|owner|prepared for|submitted to|contact|attn|phone|e-?mail|job address|project address|site address|project location|address|location|bid due(?: date)?|due date|due|bid date';
function fieldOf(t){ var m = /^([A-Za-z][A-Za-z \/#.-]{1,34}?)\s*:\s*(.*)$/.exec(t); if (!m) return null; var l = low(m[1]).replace(/[.#]+$/, '').trim(); for (var i = 0; i < F.length; i++) if (F[i][1].test(l)) { if (/^(?:address|customer|contact|email)$/.test(F[i][0]) && (amount(m[2]).v != null || money(m[2]).length)) return null; return { k: F[i][0], v: s(m[2]) }; } return null; }
var MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function isoDate(v){
  v = s(v); var m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v), y, mo, d, raw;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; raw = m[0]; }
  else if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/.exec(v))) { y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; mo = +m[1]; d = +m[2]; raw = m[0]; }
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(v))) { y = +m[3]; mo = MON.indexOf(m[1].toLowerCase()) + 1; d = +m[2]; raw = m[0]; }
  else if (/^4[5-9]\d{3}(?:\.\d+)?$/.test(v)) { var x = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 864e5); return { iso: x.toISOString().slice(0, 10), rest: '' }; }   /* an Excel day number */
  if (!m || mo < 1 || mo > 12 || d < 1 || d > 31) return { iso: '', rest: v };
  return { iso: y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2), rest: s(v.replace(raw, '').replace(/^\s*(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?/i, '').replace(/^[\s,@at-]+|[\s,]+$/gi, '')) };
}

/* ── totals, subtotals, tax and markup rows ── */
var GEN = /\b(?:rom|ballpark|budget|the|a|this|our|your|grand|project|bid|base|estimated?|price|cost|costs|amount|proposal|contract|sum|lump|job|overall|final|construction|direct|for|of|is|to|comes?|customer|client|owner|incl(?:uding|udes?|\.)?|with|without|margin|markup|sales|tax|before|after|all|work|in|and|both|buildings?|everything|total|totals|sub|subtotal|sell(?:ing)?|line|items?|usd|turn-?key|section|division|excluding|excl|alternates?|allowances?|not|that|this|these|those|gives|give|brings?|makes?|puts?|us|you|me|we|i|at|about|around|roughly|approx(?:imately)?|which|so|come|hard|raw|net|combined|together|up|adds?|its?|just|here)\b/gi;
var ALLIN = /\b(?:all[ -]in\b(?! one)|altogether|all together|bottom line|(?:you(?:['’]re| are)|we(?:['’]re| are)|puts (?:us|you)|brings (?:us|you)|brings it|that puts it|comes out)\s+(?:looking )?(?:at|to)\b)/i;
function totalOf(t){
  var M = money(t), v = null, lab = '';
  if (M.length === 1 && !M[0].per) { v = M[0].v; lab = t.slice(0, M[0].i) + ' ' + t.slice(M[0].end); }
  else if (!M.length) { var m = new RegExp('^(.*?[a-z)%])[\\s:=.–—|-]+(' + NUM + ')\\s?(k)?\\s*$', 'i').exec(t); if (m) { v = val(m[2], m[3]); lab = m[1]; } }
  if (v == null) return null; if (M.length === 1 && /^\s*=+\s*$/.test(t.slice(0, M[0].i)) && !s(t.slice(M[0].end))) return { v: v, label: 'Total', name: '', sub: false, kind: '' }; if (ALLIN.test(lab) && lab.split(/\s+/).length < 14) return { v: v, label: s(lab).replace(/(?:\s*\b(?:is|of|at)\b|[\s:=≈~→.–—-])+$/i, ''), name: '', sub: false, kind: '' }; var l = low(lab).replace(/[^a-z&%0-9.\s-]/g, ' ').replace(/\s+/g, ' ').trim(), w = l.split(' ').length;
  if (!/^\W*with (?:a |our |the )?[\d.]+ ?% (?:gross )?(?:margin|mark-?up|profit|o ?& ?p)(?: added| on top)?\W*$/i.test(lab) && !/\b(?:total|totals|sub-?total|base bid|bid (?:price|amount)|(?:project|job|final|our) price|contract (?:price|sum|amount)|proposal (?:price|amount)|estimate amount|total (?:price|bid)|(?:suggested|selling|recommended|asking) price|price to (?:the )?(?:customer|client|owner|gc)|(?:customer|sell(?:ing)?|client) price|(?:direct|hard|total|overall|combined|net|raw) costs?)\b/.test(l) && !/^lump sum(?: price| bid| total)?$/.test(l)) return null;
  if (/^\W*(?:suggested|selling|recommended|asking|proposed) (?:selling |bid |sell )?price\b/i.test(lab) || /^\W*with (?:a |our |the )?[\d.]+ ?% (?:gross )?(?:margin|mark-?up|profit|o ?& ?p)(?: added| on top)?\W*$/i.test(lab)) return { v: v, label: s(lab).replace(/(?:\s*\b(?:is|of|at)\b|[\s:=≈~→.–—-])+$/i, ''), name: '', sub: false, kind: 'sell' };
  if (w > 14 || new RegExp('\\d\\s*(?:' + UNIT + ')\\b', 'i').test(l) && w > 5) return null;
  if (!/sub-?total/i.test(lab) && /^\W*(?:grand |project |job |bid )?(?:total (?:base )?(?:bid|price|cost|amount)|base bid|bid (?:price|total))\s*[:–—-]/i.test(lab)) return { v: v, label: s(lab.split(/[:–—]/)[0]), name: '', sub: false, kind: /cost/i.test(lab) ? 'cost' : 'sell' };
  var name = s(lab.replace(/sub-total/gi, 'subtotal').replace(GEN, ' ').replace(/[^A-Za-z0-9&\/' -]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, ''));
  if (/^\d*$/.test(name)) name = /\bdivision\b/i.test(lab) ? s('Division ' + name) : '';
  var bn = /\b((?:building|bldg|phase|area|unit|floor|level|suite|house|wing|tower)\s+[a-z0-9]{1,3})\b/i.exec(lab); if (bn && !/\b(?:both|all)\b/i.test(lab)) name = bn[1];
  return { v: v, label: s(lab).replace(/(?:\s*\b(?:is|of|at)\b|[\s:=≈~→.–—-])+$/i, ''), name: name, sub: /sub-?total/i.test(lab) || !!name, kind: /\b(?:price|sell|customer|bid|proposal|contract|client)\b/i.test(lab) ? 'sell' : /\bcosts?\b/i.test(lab) ? 'cost' : '' };
}
function adderOf(t){
  var l = low(t), k = /^(?:\+\s*)?(?:\d+(?:\.\d+)?\s?%\s*)?(?:(?:state |local |material |ms |tn |mississippi |tennessee |estimated )*(?:sales |use |contractor'?s? )?tax(?:es)?\b)/.test(l) ? 'tax' : /^(?:\+\s*|add\s+)?(?:\d+(?:\.\d+)?\s?%\s*(?:for\s+)?)?(?:general contractor |contractor |gc )?(?:overhead|profit|o ?& ?p|oh ?& ?p|mark-?\s?up|margin|fee)\b/.test(l) ? 'markup' : '';
  if (!k || /\b(?:not|no|exempt|excluded|included|by others)\b/.test(l) && !money(t).length) return null;
  if (k === 'markup' && l.replace(/\([^)]*\)/g, ' ').replace(/\$?\s?[\d.,]+\s?(?:k\b|%)?/g, ' ').replace(/[^a-z]+/g, ' ').replace(/\b(?:and|general|contractors?|gc|overhead|profit|o|p|oh|mark|up|markup|margin|fees?|at|of|on|is|the|total|subtotal|costs?|direct|our|add|added|for|all|above|labor|materials?|work|applied|lump|sum|rate|job|project|company|office|home|percent|usd|x|to|this|comes|construction|management|estimated|contingency|with|tax|incl|included|amount|allowance|not|by|others|standard)\b/g, ' ').trim()) return null;   /* "Overhead doors" is work */
  var full = t; if (money(t).length > 1) t = t.replace(/\s*\([^)]*\)/g, ' ');   /* "Sales tax (9.75% on $16,000) is $1,560" */
  var M = money(t), v = null; if (M.length === 1) v = M[0].v; else if (!M.length) { var m = new RegExp('(?:^|[\\s:=|])(' + NUM + ')\\s?(k)?\\s*$', 'i').exec(t); if (m && !/%\s*$/.test(t)) v = val(m[1], m[2]); }
  return { kind: k, v: v, label: s((M.length ? full : v == null ? t : t.replace(new RegExp('[\\s:=|]*(?:' + NUM + ')\\s?k?\\s*$', 'i'), '')).replace(M.length ? M[0].raw : '\u0000', '')).replace(/(?:\s*\b(?:is|at|of)\b|[\s:=–—|.-])+$/i, '') };
}

/* ── one item written as a line of words ── */
function dimAfter(t, i){ return /^\s*(?:tall|high|wide|thick|deep|long|ceilings?|x\b|height|o\.?c\.?)/i.test(t.slice(i)); }
function qtyIn(t, want){
  var rx = new RegExp('(^|[\\s(,:;@=x–—-])(' + NUM + ')\\s?(k\\s)?\\s*(' + UNIT + ')(?![a-z0-9])', 'gi'), m, got = [];
  while ((m = rx.exec(t))) { var u = m[4], i = m.index + m[1].length, end = m.index + m[0].length; if (/\$\s?$|\d,$/.test(t.slice(0, i))) continue; if (/^(?:ft\.?|feet)$/i.test(u) && (dimAfter(t, end) || want !== 'LF')) continue; if (dimAfter(t, end)) continue; got.push({ v: val(m[2], m[3]), unit: unitOf(u), i: i, end: end, raw: t.slice(i, end) }); rx.lastIndex = end; }
  if (want) { var g = got.filter(function(x){ return low(x.unit) === low(want); })[0]; if (g) return g; }
  return got[0] || null;
}
var SG = '×→≈~⇒';
function tidy(d){ d = tidy0(d); var o = (d.match(/\(/g) || []).length, c = (d.match(/\)/g) || []).length; if (o < c) d = s(d.replace(/\)(?=[^)]*$)/, '')); else if (o > c) d = s(d.replace(/\((?=[^(]*$)/, '')); return d; }
function tidy0(d){ return s(String(d).replace(/[×→≈~⇒\s]+$/, '').replace(/\s+[×→≈~⇒]+(?=\s)/g, ' ').replace(/\(\s*[,;:@=x–—-]*\s*\)/g, ' ').replace(/\s+([,;:.])/g, '$1').replace(/[\s,;:]+\)/g, ')').replace(/\(\s*[,;]\s*/g, '(').replace(/\s{2,}/g, ' ').replace(/^(?:[\s,;:=@–—|.-]|of\s)+/i, '')
    .replace(/(?:[\s,;:=@(|–—-]|\.{2,})+$/, '').replace(/\s*(?:\b(?:for|at|is|are|so|that['’]?s|it['’]s|which is|will run|will be|will cost|costs?|runs?|comes to|priced at|total(?:ing|s)?|equals?|of|and|another|about|approximately|x)\s*)+$/i, '').replace(/[\s,;:=@–—-]+$/, '').replace(/,\s*(?:,\s*)+/g, ', ')); }
var QR = new RegExp('(?:^|(?<=[\\s(,:@]))(' + NUM + ')\\s*(?:-|–|—|to)\\s*(' + NUM + ')\\s*(' + UNIT + ')(?![a-z0-9])', 'i'), BEFORE = new RegExp('(?:^|[\\s–—:(-])(' + NUM + ')\\)?\\s*((?:[a-z][a-z.-]*\\s+){0,2}?)(?:[@x×]|at)\\s*$', 'i');   /* "6-8 hours"; "3 pulls @" */
function masked(t){ var m = QR.exec(t); if (!m || /\$\s?$/.test(t.slice(0, m.index))) return { t: t }; return { t: t.slice(0, m.index) + new Array(m[0].length + 1).join('\u0003') + t.slice(m.index + m[0].length), r: m[0], lo: val(m[1]), hi: val(m[2]), unit: unitOf(m[3]), i: m.index, end: m.index + m[0].length }; }
/* 'Hang drywall 1,200 SF @ $2.50/SF = $3,000' and its relatives → { desc, qty, unit, price, total } or null (no number that is a price or a quantity) */
var EQD = new RegExp('^(.*[@x×*]\\s*\\$?\\s?)(' + NUM + ')((?:\\s*(?:\\/|per)\\s*[a-z]+| ?each| ?ea\\.?)?\\s*)[-–—:→]+\\s*\\$?\\s?(' + NUM + ')\\s*$', 'i');
function eqDash(t){ var m = EQD.exec(t); if (!m) return t; var p = val(m[2]), v = val(m[4]), q = (m[1].match(new RegExp(NUM, 'g')) || []).map(function(z){ return val(z); }); return p && q.some(function(z){ return z && near(z * p, v); }) ? m[1] + m[2] + s(m[3]) + ' = $' + m[4] : t; }
function parseItem(t, loose){
  t = eqDash(s(t).replace(/\.\s*$/, '')); var o = { desc: t, qty: null, unit: '', price: null, total: null, note: '' }, K = masked(t);
  var ld0 = /^\((\d{1,3})\)\s+(?=\S)/.exec(t), LM = ld0 ? money(t).filter(function(x){ return !x.per; }) : [];   /* '(2) walk gates @ $325 = $650' */
  if (ld0 && LM.length && LM.length < 3 && LM.length === money(t).length && !RANGE.test(t) && (LM.length === 1 || near(+ld0[1] * LM[0].v, LM[1].v))) { var lt = t, oz = []; LM.slice().reverse().forEach(function(z){ lt = lt.slice(0, z.i) + ' ' + lt.slice(z.end); }); o.desc = tidy(lt.slice(ld0[0].length).replace(/[\s@=x×:–—-]+(?:each|ea\.?)?\s*$/i, '').replace(/\s@\s*=?\s*/g, ' ')); o.qty = +ld0[1]; o.unit = 'EA'; if (LM.length === 2) { o.price = LM[0].v; o.total = LM[1].v; } else o.total = LM[0].v; return o; }
  var rT = RANGE.test(t) && new RegExp('=\\s*\\$\\s?' + NUM + '\\s*$').test(t) ? t.replace(new RegExp('(?:' + RANGE.source + ')(?:\\s*(?:\\/|per)\\s*(?:' + UNIT + ')\\b)?', 'i'), ' ').replace(/\binstalled\b\s*(?=→|->|,|carry|use)/i, '').replace(/(?:→|->)?\s*\b(?:carry|carried|use|used)\b/i, ' ') : ''; if (rT && !RANGE.test(rT)) { var oR = parseItem(rT, loose); if (oR && !oR.many && oR.total != null) { oR.note = [oR.note, 'the text gives a range: ' + t].filter(Boolean).join(' · '); return oR; } }   /* a range, and then the number that was taken */
  var ch = /^(.*?)(\d+(?:\.\d+)?)\s*([a-z][a-z .-]{0,20}?)?\s*[x×*]\s*(\d+(?:\.\d+)?)\s*([a-z][a-z .-]{0,20}?)?\s*[x×*]\s*(?:(\d+(?:\.\d+)?)\s*([a-z][a-z .-]{0,20}?)?\s*[x×*]\s*)?\$\s?(NUM_)(?:\s*(?:\/|per)\s*([a-z]+))?\s*=\s*\$?\s?(NUM_)$/i, cm = new RegExp(ch.source.replace(/NUM_/g, NUM), 'i').exec(t);   /* '3 painters × 5 days × 8 hrs × $38/hr = $4,560' */
  if (cm && near(+cm[2] * +cm[4] * (cm[6] ? +cm[6] : 1) * val(cm[8]), val(cm[10]))) { o.qty = r8(+cm[2] * +cm[4] * (cm[6] ? +cm[6] : 1)); o.unit = cm[9] ? unitOf(cm[9]) : unitOf(s(cm[7] || cm[5] || '')) || 'EA'; o.price = val(cm[8]); o.total = val(cm[10]); o.desc = tidy(t.slice(0, t.search(/\s*[x×*]\s*\$/))) || t; return o; }
  if (RANGE.test(t)) { o.note = 'the text gives a range: ' + t; o.range = true; var q0 = qtyIn(K.t.replace(RANGE, ' ')); if (q0) { o.qty = q0.v; o.unit = q0.unit; } else if (K.r) o.unit = K.unit; o.desc = tidy(t.replace(RANGE, ' ')) || t; return o; }
  var M = money(t), rest = t, cut = [], lb;
  var tbd = /^(.{3,80}?)\s*[:–—-]\s*(\S+(?: \S+){0,3})$/.exec(t); if (!M.length && tbd && INCL.test(tbd[2])) { o.desc = tidy(tbd[1]); o.incl = true; return o; } if (!M.length && tbd && (NONE.test(tbd[2]) && !/^(?:-|–|none)/i.test(tbd[2]) || /^(?:tbd|to be (?:determined|priced))\b/i.test(tbd[2]))) { o.desc = tidy(tbd[1]); o.note = 'in the text: ' + tbd[2]; o.tbd = true; return o; }
  if (M.length) {
    var per = M.filter(function(x){ return x.per; }), tot = M.filter(function(x){ return !x.per; });
    if (per.length > 1 || tot.length > 1) {
      /* "@ $2.50 = $3,000" without a unit after the price */
      if (!per.length && tot.length === 2) { var q2 = qtyIn(K.t), bt = t.slice(tot[0].end, tot[1].i), b4 = BEFORE.exec(K.t.slice(0, tot[0].i)); if (q2 && near(q2.v * tot[0].v, tot[1].v) || /[@x×]\s*$/.test(t.slice(0, tot[0].i)) && /=/.test(bt) || b4 && near(val(b4[1]) * tot[0].v, tot[1].v)) { per = [tot[0]]; tot = [tot[1]]; } else if (q2 && near(q2.v * tot[1].v, tot[0].v)) { per = [tot[1]]; tot = [tot[0]]; } }   /* '$21,780 (6,600 SF at $3.30)' too */
      if (per.length > 1 || tot.length > 1) return { many: true, desc: t };
    }
    if (per[0]) { o.price = per[0].v; o.unit = per[0].per; cut.push(per[0]); }
    if (tot[0]) { o.total = tot[0].v; cut.push(tot[0]); }
    var q = qtyIn(K.t, per[0] ? per[0].per : ''); if (q && (!per[0] || low(q.unit) === low(per[0].per) || !/^(SF|LF|SY|CY|SQ)$/.test(per[0].per))) { o.qty = q.v; if (!o.unit || o.unit === 'EA') o.unit = q.unit; cut.push(q); }
    else if (K.r) { if (per[0] && tot[0]) { var qk = r8(tot[0].v / per[0].v); if (near(qk, K.lo) || near(qk, K.hi)) { o.qty = near(qk, K.lo) ? K.lo : K.hi; cut.push({ i: K.i, end: K.end }); } } o.note = 'the text gives a range: ' + K.r; if (!o.unit) o.unit = K.unit; }
    else if (per[0] && (lb = BEFORE.exec(t.slice(0, per[0].i))) && !/\$\s?$/.test(t.slice(0, lb.index + lb[0].indexOf(lb[1]))) && (!tot[0] || near(val(lb[1]) * per[0].v, tot[0].v))) { o.qty = val(lb[1]); var lw = s(lb[2]); if (lw && !/\s/.test(lw) && (!o.unit || o.unit === 'EA')) o.unit = lw; cut.push({ i: lb.index + (/^[\s–—:(-]/.test(lb[0]) ? 1 : 0) - (/^\(/.test(lb[0]) ? 1 : 0), end: lb.index + lb[0].length }); }
    else if (per[0]) { var ld = new RegExp('^\\(?(' + NUM + ')\\)?\\s*(?:x\\s+)?(?=[a-z])', 'i').exec(t) || new RegExp('\\((' + NUM + ')\\)', '').exec(t) || new RegExp('(?:^|[\\s–—:-])(' + NUM + ')\\s*[x@]\\s*$', 'i').exec(t.slice(0, per[0].i));
      if (ld) { var qv = val(ld[1]); if (!tot[0] || near(qv * per[0].v, tot[0].v)) { o.qty = qv; var li = ld.index + ld[0].indexOf(ld[1]); cut.push({ i: ld.index + (/^[\s–—:-]/.test(ld[0]) ? 1 : 0), end: ld.index + ld[0].length, raw: ld[0] }); void li; } } }
    if (/\b(?:credit|deduct|discount|less)\b/i.test(t)) { if (o.total > 0) o.total = -o.total; else if (o.price > 0) o.price = -o.price; }
  } else {
    var a = new RegExp('^(.+?)[\\s,:|–—-]+(' + NUM + ')\\s*(k)?\\s*(' + UNIT + ')\\s*(?:[@x]|at)?\\s*(' + NUM + ')(?:\\s*\\/\\s*(?:' + UNIT + '))?(?:\\s*=?\\s*(' + NUM + '))?$', 'i').exec(t);   /* a PDF's row: words, quantity, unit, price, total */
    if (a && !/[a-z]$/i.test(a[2])) { o.desc = tidy(a[1]); o.qty = val(a[2], a[3]); o.unit = unitOf(a[4]); if (a[6]) { o.price = val(a[5]); o.total = val(a[6]); } else { o.total = val(a[5]); o.amb = true; } return o; }
    var b = new RegExp('^(.*[a-z)"\\\'].*?)(?:\\.{3,}|\\s*[:=–—]\\s*|\\s+-\\s+|\\s+)\\(?((?:\\d{1,3}(?:,\\d{3})+|\\d+)\\.\\d{2}|\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?k)\\)?$', 'i').exec(t);
    if (b) { o.total = /k$/i.test(b[2]) ? val(b[2].slice(0, -1), 'k') : val(b[2]); rest = b[1]; var q3 = qtyIn(rest); if (q3) { o.qty = q3.v; o.unit = q3.unit; rest = rest.slice(0, q3.i) + ' ' + rest.slice(q3.end); } o.desc = tidy(rest) || t; return o; }
    var q4 = qtyIn(K.t); if (K.r && !q4) { o.unit = K.unit; o.note = 'the text gives a range: ' + K.r; return o; } if (q4) { o.qty = q4.v; o.unit = q4.unit; cut.push(q4); } else if (!loose) return null;
  }
  cut.sort(function(x, y){ return y.i - x.i; }).forEach(function(c){ rest = rest.slice(0, c.i) + ' \u0001 ' + rest.slice(c.end); });
  var d = tidy(rest.replace(/\(\s*(?:(?:at|for|per|of|x|@|,|=|\u0001)\s*)+\)/gi, ' ').replace(/,?\s*\b(?:comes? (?:in )?(?:to|at)|is|are|runs?|costs?|will (?:be|run|cost)|totals?|at)\s*\u0001/gi, ' \u0001').replace(/\b(?:about|approx\.?|approximately|around|roughly|some|another)\s*\u0001/gi, '\u0001').replace(/^\s*(?:add|plus|another)?\s*\u0001\s*(?:for\s+)?(?:the\s+)?/i, ' ').replace(/\s*[=@x×→≈~⇒–—-]*\s*\u0001\s*(?:of\s+)?/g, ' ')); if (d.replace(/[^a-z]/gi, '').length < 3) d = t; if (o.qty == null && o.total != null && (lb = /^(.{3,}?)[\s,–—-]+(?:ls|lump sum)$/i.exec(d))) { d = lb[1]; o.qty = 1; o.unit = 'LS'; } o.desc = d.charAt(0).toUpperCase() + d.slice(1); return o;
}

/* ── tables ── */
var COL = [['n', /^(?:#|no\.?|(?:item|alt\.?|alternate) (?:no\.?|#|number)|line(?: (?:no\.?|#))?|ref\.?|id)$/], ['sec', /^(?:trade|division|div\.?|section|category|cat\.?|csi(?: (?:code|division))?|cost code|code|phase|group|scope section)$/], ['area', /^(?:area|building|bldg\.?|location|room|floor|level|unit \/ area)$/],
  ['exc', /^(?:exclusions?|excluded\??|excludes|excl\.?|not included|by others)$/], ['inc', /^(?:inclusions?|included\??|includes|incl\.?\??|in (?:price|scope|bid)\??)$/], ['waste', /^(?:waste(?: ?%| factor)?)$/], ['type', /^(?:type|kind|cost type|mat(?:erial)?\s*\/\s*lab(?:or)?(?:\s*\/\s*sub)?|m\/l(?:\/s)?|labor\s*\/\s*material)$/],
  ['unit', /^(?:unit|units|uom|u\/m|um|unit of measure|measure)$/], ['qty', /^(?:(?:est(?:imated|\.)? |total |net |gross )?(?:qty\.?|quantity|quantities|count|hours?|hrs\.?|man-?\s?hours?|days?)(?: \(?(?:w\/|with|incl\.?|including).{0,20}waste\)?)?)$/],
  ['price', /^(?:\$? ?(?:unit|per[- ]unit) ?(?:cost|price|rate|\$|sell)?(?: ?\(?\$\)?)?|(?:cost|price|rate|\$)\s*(?:\/|per|each|ea\.?)\s*(?:unit|ea\.?|each)?|rate|unit \$|\$\/unit|each)$/], ['mat', /^(?:materials?(?: ?(?:cost|\$|total|price))?(?: ?\(?\$\)?)?)$/], ['lab', /^(?:labor(?: ?(?:cost|\$|total|price))?(?: ?\(?\$\)?)?)$/], ['equ', /^(?:equip(?:ment)?\.?(?: ?(?:cost|\$|total))?)$/], ['subc', /^(?!sub[- ]?totals?$)(?:sub(?:contract(?:or)?)?s?(?: ?(?:cost|\$|total|price))?)$/],
  ['altc', /^(?:(?:add|deduct)[\s-]*)?(?:alt\.?|alternate)\s*(?:no\.?|#)?\s*\w{1,2}(?: (?:price|amount|cost|add|deduct))?$/], ['total', /^(?:(?:sell(?:ing)?|customer|client|owner|bid|quoted?|our|final|installed|budget|estimated|proposed|proposal|contract|direct|base|raw|net)(?: (?:price|cost|amount|total|bid))+s?|(?:our |sell|quote|bid)$|(?:line |ext(?:ended|\.)? ?|total |item |est(?:imated|\.)? )*(?:total|amount|ext(?:ended|ension|\.)?|cost|price|value|\$|sub-?total)(?: ?\(?(?:\$|usd)\)?)?|(?:total|ext) ?\$)$/], ['note', /^(?:notes?|remarks?|comments?|basis|source|assumptions?|details?|clarifications?|status)$/],
  ['desc', /^(?:(?:item |work |scope |line )?(?:description|desc\.?)(?: of work)?|item|items|scope(?: of work| item)?|work(?: item)?|material|materials|task|activity|name|component|service|product|alternate|allowance|element|assembly|trade \/ item|line item)$/]];
/* columns that give a line two prices: Low / High, Option A / Option B; our cost and the price to the customer */
var CHC = /^(?:low|high|min(?:imum)?|max(?:imum)?|mid|good|better|best|likely|expected|conservative|economy|standard|premium|(?:option|opt\.?|scheme|version)\s*#?\s*\w{1,2})(?:[\s-]*(?:end|price|cost|estimate|est\.?|range|bid|total|amount))*$/, CCO = /^(?:(?:our|direct|total|base|raw|line|net|ext(?:ended|\.)?|est(?:imated|\.)?)\s+)*costs?(?: total)?$/, CSE = /^(?:(?:our|total|final|line|ext(?:ended|\.)?)\s+)*(?:(?:customer|client|owner|sell(?:ing)?|bid|quoted?|proposal|contract)(?:\s+(?:price|total|amount|cost))?|price)(?: to .{3,20})?$/;
function colsOf(cells){
  var C = [], hit = 0, seen = {}, L0 = [];
  cells.forEach(function(c, i){ var l = low(clean(c)).replace(/[*:]+/g, '').replace(/\s*\((?:\$|usd|each|ea)\)/g, '').trim(); L0[i] = l; var k = '', x = l ? COL.filter(function(z){ return z[1].test(l); }) : [];
    if (x.length) k = x[0][0]; if (k && seen[k] && k !== 'desc' && k !== 'note') { var alt = x.filter(function(z){ return !seen[z[0]]; })[0]; k = alt ? alt[0] : 'note'; } if (k) { seen[k] = 1; hit++; } C[i] = { k: k || 'x', h: s(clean(c)) }; });
  var ci = [], pick = L0.map(function(l, i){ return CHC.test(l) ? i : -1; }).filter(function(i){ return i >= 0; });
  if (pick.length > 1) pick.forEach(function(i){ if (C[i].k === 'x') hit++; C[i].k = 'ch'; C[i].ch = ci.length; ci.push({ name: C[i].h, kind: '' }); });
  else { var co = L0.map(function(l, i){ return CCO.test(l) ? i : -1; }).filter(function(i){ return i >= 0; }), se = L0.map(function(l, i){ return CSE.test(l) ? i : -1; }).filter(function(i){ return i >= 0; });
    if (co.length && se.length) [[co[co.length - 1], 'cost'], [se[se.length - 1], 'sell']].forEach(function(z){ if (C[z[0]].k === 'x' || C[z[0]].k === 'note') hit++; C[z[0]].k = 'ch'; C[z[0]].ch = ci.length; ci.push({ name: C[z[0]].h, kind: z[1] }); });
    else { var ti = []; C.forEach(function(c, i){ if (c.k === 'total' || c.k === 'note' && COL.some(function(z){ return z[0] === 'total' && z[1].test(L0[i]); })) ti.push(i); }); if (ti.length === 2 && !seen.price && /^(?:cost|price|rate|amount)$/.test(L0[ti[0]])) { C[ti[0]].k = 'price'; C[ti[1]].k = 'total'; } } }   /* Item | Qty | Cost | Total */
  C.ch = ci.length ? ci : null;
  if (hit < 2 || cells.some(function(c){ return /\$\s?\d|\d{3,}|^[\d.,]+$/.test(clean(c)); })) return null;
  var has = function(k){ return C.some(function(c){ return c.k === k; }); };
  if (!has('desc')) { var tw = L0.map(function(l, i){ return /^(?:trade|scope section|section|category|scope)$/.test(l) && C[i].k === 'note' ? i : -1; }).filter(function(i){ return i >= 0; })[0]; if (tw != null && has('sec')) C[tw].k = 'desc'; }
  if (!has('desc') && !has('exc') && !has('inc')) { var f = C.filter(function(c){ return c.k === 'sec'; })[0] || C.filter(function(c){ return c.k === 'mat'; })[0] || C.filter(function(c){ return c.k === 'area'; })[0] || C.filter(function(c){ return c.k === 'x'; })[0] || C.filter(function(c){ return c.k === 'note'; })[0]; if (!f) return null; f.k = 'desc'; }
  if (/^materials?$/i.test((C.filter(function(c){ return c.k === 'mat'; })[0] || {}).h || '') && !has('lab') && has('desc') && C.filter(function(c){ return c.k === 'mat'; })[0] === C[0]) C[0].k = 'desc';
  if (!['qty', 'price', 'total', 'mat', 'lab', 'exc', 'inc', 'unit', 'equ', 'subc', 'ch'].some(has) && !(has('desc') && hit >= 2)) return null;
  return C;
}
function cellsOf(raw){
  var t = String(raw), pipes = (t.match(/(^|[^\\])\|/g) || []).length;
  if (pipes && (/^\s*\|/.test(t) || pipes >= 2)) return t.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/(?<!\\)\|/).map(function(x){ return s(x); });
  if (t.indexOf('\t') >= 0) { var c = t.split('\t').map(function(x){ return s(x); }); if (c.filter(Boolean).length >= 2) return c; }
  return null;
}
function csv(t){
  return String(t || '').split(/\r?\n/).map(function(l){ if (l.indexOf(',') < 0) return l; var out = [], cur = '', q = false; for (var i = 0; i < l.length; i++) { var c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c === '\t' ? ' ' : c; } out.push(cur); return out.join('\t'); }).join('\n');
}
function typeOf(v){ v = low(v); return !v ? '' : /^m(?:at|$)|material/.test(v) && !/labor/.test(v) ? 'material' : /^l(?:ab|$)|labor|man-?hour/.test(v) && !/material/.test(v) ? 'labor' : /^s(?:ub|$)|subcon/.test(v) ? 'sub' : /^e(?:q|$)|equip|rental/.test(v) ? 'equipment' : ''; }
function typeInWords(d){ var l = low(d), m = /\bmaterials?\b/.test(l), b = /\blabor\b/.test(l); return m && !b ? 'material' : b && !m ? 'labor' : /\bsub-?contractor\b/.test(l) ? 'sub' : ''; }

function blank(){ return { how: 'page', fields: {}, prices: '', taxIn: null, scope: [], lines: [], inc: [], exc: [], notes: [], staff: [], warns: [], choice: null, hd: {}, alts: [], pay: [], dur: [], addn: [], totals: [], subs: [], adders: [], twice: [], left: [] }; }
function addTo(list, t){ t = s(t).replace(/^[-–—•*]\s+/, ''); if (!t) return; var k = flat(t); if (!k || !list.some(function(x){ return flat(x) === k; })) list.push(t); }
function listSplit(t, big){
  t = s(t).replace(/\.\s*$/, ''); if (/;/.test(t)) return t.split(/\s*;\s*(?:and\s+)?/).filter(Boolean).map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); });
  if (/[.!?]\s+[A-Z]/.test(t)) return sentences(t); var c = t.split(/,\s*(?![^()]*\))/); if (c.length < 2 || c.some(function(x){ return x.split(/\s+/).length > (big || 7); }) || /,\d{3}/.test(t)) return [t];
  c = c.map(function(x){ return s(x).replace(/^(?:and|or)\s+/i, ''); }); var la = c[c.length - 1], m = c.length > 2 ? null : /^(.+?)\s+and\s+(.+)$/i.exec(la); if (m && m[1].split(' ').length <= 4 && m[2].split(' ').length <= 5) c.splice(c.length - 1, 1, m[1], m[2]);
  return c.filter(Boolean).map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); });
}
/* "We have not included permits, bonds or testing" → the three; anything else stays the sentence it is */
var EXS = /^(?:(?:please note|note)[:,]?\s*)?(?:that\s+)?(?:(?:this|the|our|my|we|i|it|price|pricing|bid|number|estimate|proposal|quote|total|also|have|has|are|do|does|did|is|will|been|specifically|expressly|and)\s+){0,7}(?:excl(?:udes?|uded|uding|usions?|\.)?|exclusive of|(?:not|without) (?:been )?(?:includ(?:ed|ing|e)|carr(?:ied|ying|y)|pric(?:ed|ing|e)|figur(?:ed|ing|e)|cover(?:ed|ing)?|quot(?:ed|ing|e)|provid(?:ed|ing|e)|doing|in (?:this|my|our|the|that) (?:number|price|bid|scope|estimate|quote|proposal|contract)))\b\.?\s*(?:(?:are|is)\b)?\s*[:–—-]?\s*(?:any\s+|the\s+)?(\S.*)$/i;
var EXA = new RegExp("^(?:(?:please )?note(?: that)?[:,]?\\s*)?(.+?)\\s+(?:is|are|will be)\\s+(?:all |both )?(?:not (?:included|covered|in (?:this|our|the) (?:price|bid|scope))|excluded|(?:the |by (?:the )?)?" + WHO + "(?:['’]s|s['’])?(?: responsibility)?|by others)$", 'i');
function exclOf(q){ q = s(q).replace(/\.$/, ''); q = q.replace(/^\d{2}\s+(?=[A-Z][a-z])/, '').replace(/\s*\.{3,}\s*/g, ': ').replace(/^(.{3,60}?)\s*[:–—-]\s*n\.?i\.?c\.?$/i, '$1'); var ea = EXA.exec(q.replace(/\b(is|are)n['’]?t\b/gi, '$1 not')); if (ea && ea[1].split(' ').length < 26 && !/^(?:it|this|that|they|these|those|which|what)$/i.test(ea[1])) { var ep = listSplit(ea[1], 9); if (ep.length > 1) { var ew = new RegExp("\\b" + WHO + "\\b", 'i').exec(q.slice(ea[1].length)), by = ew ? ' (by ' + ew[0].toLowerCase() + ')' : /by others$/i.test(q) ? ' (by others)' : ''; return ep.map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1) + by; }); } } var cx = /^([^:]{8,120}):\s*(\S.*)$/.exec(q); if (cx && cx[1].split(' ').length > 5 && NEG.test(cx[1]) && !NEG.test(cx[2])) return listSplit(cx[2], 14).map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); }); var e = EXS.exec(q.replace(/\bwon['’]?t\b/gi, 'will not').replace(/\b(is|are|do|does|did|have|has|had|was|were)n['’]?t\b/gi, '$1 not').replace(/\b(we|i)['’]ve\b/gi, '$1 have')); if (!e || /^(?:unless|except|until|if|by|in|from|as)\b/i.test(e[1])) return [q]; return listSplit(e[1], 14).map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); }); }
/* "Tie in at the parapet, flashing by others": the part we do, and the part we do not */
function negSplit(t){ var c = s(t).split(/;\s+|,\s+(?![^()]*\))|\s+[–—]\s+/); if (c.length < 2 || isNeg(c[0])) return null; var no = c.filter(isNeg); if (!no.length || c.some(function(x, i){ return i && !isNeg(x) && isNeg(c[i - 1]); })) return null; return { yes: c.filter(function(x){ return !isNeg(x); }).join(', '), no: no.map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1); }) }; }
/* pasted rows with commas: only when the rows agree on their columns. A sentence with commas is a sentence. */
function looksCsv(t){
  if (/[\t|]/.test(t)) return false; var N = csv(t).split('\n').filter(function(x){ return x.trim(); }).slice(0, 12).map(function(x){ return x.split('\t'); }); if (N.length < 2 || N[0].length < 3) return false;
  var h = N[0].map(function(c){ return s(c).replace(/^"|"$/g, ''); }); if (h.some(function(c){ return c.split(/\s+/).length > 4 || /[.!?:]$/.test(c); }) || h.filter(function(c){ return c && COL.some(function(z){ return z[1].test(low(c)); }); }).length < 2) return false;
  var same = N.slice(1).filter(function(r){ return r.length === h.length; }).length; return same >= Math.max(1, Math.ceil((N.length - 1) * 0.6));
}
function sentences(t){ return s(t).replace(/([.!?])\s+(?=["(]?[A-Z0-9$])/g, function(m, p, i, all){ return /\b(?:sq|ft|lin|yd|approx|no|vs|inc|co|st|dr|rd|ave|ln|bldg|e\.g|i\.e|etc|\d)$/i.test(all.slice(0, i)) && !/\d\s*$/.test(all.slice(0, i)) ? m : p + '\u0002'; }).split('\u0002').map(s).filter(Boolean); }

/* ═══ our own fixed layout ("Copy the instructions for Claude") ═══ */
var LAY = /^\W*GRAYCO ESTIMATE\b/, LH = [['job', 'JOB'], ['customer', 'CUSTOMER'], ['contact', 'CONTACT'], ['phone', 'PHONE'], ['email', 'EMAIL'], ['address', 'ADDRESS'], ['due', 'DUE'], ['prices', 'PRICES ARE'], ['taxin', 'SALES TAX IN PRICES'], ['total', 'TOTAL'], ['scope', 'SCOPE'], ['lines', 'LINES'], ['inc', 'INCLUSIONS'], ['exc', 'EXCLUSIONS'], ['notes', 'CLARIFICATIONS'], ['alt', 'ALTERNATES'], ['allow', 'ALLOWANCES'], ['pay', 'PAYMENT TERMS'], ['dur', 'DURATION'], ['addn', 'ADDENDA'], ['staff', 'NOTES FOR THE OFFICE'], ['end', 'END']];
function layoutText(){
  return ['Write the estimate we just worked out in EXACTLY this layout, as plain text in one code block. Keep every heading, in this order, even when a part is empty.',
    'Rules: do not leave anything out, above all the exclusions. One item per line. Quantities and prices as plain numbers (1250.5), no $ and no commas.',
    'Write "unknown" for anything you do not know; never guess a number. Do not use the | sign inside a description. If a quantity already has waste in it, say so in the description.', '',
    'GRAYCO ESTIMATE', 'JOB: name of the job', 'CUSTOMER: customer or general contractor', 'CONTACT: person', 'PHONE: ', 'EMAIL: ', 'ADDRESS: street, city, state, zip', 'DUE: YYYY-MM-DD',
    'PRICES ARE: cost   (write cost when margin is NOT in the prices yet, or price when they are what the customer pays)', 'SALES TAX IN PRICES: yes or no', 'TOTAL: the total of the lines, without alternates',
    'SCOPE:', '- one sentence per line', 'LINES: trade | description | quantity | unit | unit price | line total | type (material, labor, sub or equipment)', 'Example trade | example item | 100 | SF | 2.5 | 250 | labor',
    'INCLUSIONS:', '- one per line', 'EXCLUSIONS:', '- one per line, every one', 'CLARIFICATIONS:', '- assumptions, qualifications and clarifications, one per line', 'ALTERNATES:', '- description | amount (minus sign for a deduct)', 'ALLOWANCES:', '- description | amount | in the total (yes or no)',
    'PAYMENT TERMS:', 'DURATION:', 'ADDENDA: numbers seen, or none', 'NOTES FOR THE OFFICE:', '- anything the customer should not see', 'END'].join('\n');
}
function readLayout(L, R){
  var on = '', begun = false, ended = false; R.how = 'layout';
  L.forEach(function(x){
    var t = clean(x.raw); if (!t || /^```/.test(x.raw.trim())) return; if (!begun) { if (LAY.test(t)) begun = true; else R.left.push({ n: x.n, t: t }); return; } if (ended) { R.left.push({ n: x.n, t: t }); return; }
    var h = null; LH.forEach(function(k){ if (!h && (t === k[1] || t.indexOf(k[1] + ':') === 0 || t.indexOf(k[1] + ' (') === 0)) h = k; });
    if (h) { on = h[0]; if (on === 'end') { ended = true; return; } t = s(t.slice(h[1].length).replace(/^\s*(?:\([^)]*\))?\s*:?\s*/, '')); if (on === 'lines' && /^trade\s*\|/i.test(t)) return; if (!t) return; }
    t = t.replace(/^[-*•]\s+/, ''); if (on !== 'lines') t = t.replace(/^\(?\d{1,3}[.)]\s+(?=\S)/, ''); if (NONE.test(t.replace(/\.$/, ''))) return; var c, a;
    if (/^(?:job|customer|contact|phone|email|address)$/.test(on)) { R.fields[on] = R.fields[on] ? R.fields[on] + ' ' + t : t; return; }
    if (on === 'due') { a = isoDate(t); if (a.iso) R.fields.due = a.iso; if (a.rest) addTo(R.staff, 'Due: ' + t); return; }
    if (on === 'prices') { R.prices = /^cost/i.test(t) ? 'cost' : /^(?:price|sell)/i.test(t) ? 'sell' : ''; if (!R.prices) R.left.push({ n: x.n, t: 'Prices are: ' + t }); return; }
    if (on === 'taxin') { R.taxIn = /^y/i.test(t) ? true : /^n/i.test(t) ? false : null; return; }
    if (on === 'total') { a = amount(t); if (a.v == null) a = amount(t.replace(/\s*[(,–—-].*$/, '')); if (a.v != null) R.totals.push({ v: a.v, label: 'TOTAL', name: '', kind: '' }); else R.left.push({ n: x.n, t: t }); return; }
    if (on === 'lines') { c = cellsOf(t) || t.split('|').map(s); if (/^:?-{2,}/.test(c[0])) return; if (/^trade$/i.test(c[0]) && /^desc/i.test(c[1] || '')) return;
      if (c.length < 5) { var it = parseItem(t, false); if (it && !it.many && (it.total != null || it.price != null)) { R.lines.push(done({ sec: '', desc: it.desc, qty: it.qty, unit: it.unit, price: it.price, total: it.total, note: it.note, type: '' }, t)); return; } R.left.push({ n: x.n, t: t }); return; }
      R.lines.push(rowLine(c, [{ k: 'sec' }, { k: 'desc' }, { k: 'qty', h: 'Quantity' }, { k: 'unit' }, { k: 'price', h: 'Unit price' }, { k: 'total', h: 'Total' }, { k: 'type' }], { sec: '', area: '', type: '' }, t)); return; }
    if (on === 'alt' || on === 'allow') { c = t.split('|').map(s); a = c.length > 1 ? amount(c[1].replace(/^-\s*\(\s*(.+?)\s*\)$/, '-$1')) : { none: true }; if (c.length < 2) { var it2 = parseItem(t, true); R.alts.push({ kind: on, t: it2 && !it2.many && it2.total != null ? it2.desc : t, amt: it2 && it2.total != null ? it2.total : null, add: false, src: t }); return; }
      R.alts.push({ kind: on, t: c[0], amt: a.v != null ? a.v : null, add: on === 'allow' && /^y/i.test(c[2] || ''), inTotal: /^y/i.test(c[2] || ''), src: t }); if (a.text) addTo(R.staff, c[0] + ': ' + a.text); return; }
    if (R[on]) addTo(R[on], t); else R.left.push({ n: x.n, t: t });
  });
  return R;
}

/* a line's arithmetic: what is written stays; only the missing third number is worked out */
function done(l, raw){
  l.desc = s(s(l.desc).replace(/[\s,;]+$/, '')) || s(l.sec) || 'No description in the text'; l.sec = s(l.sec); l.area = s(l.area); l.unit = s(l.unit); l.note = s(l.note); l.src = s(raw);
  if (/^(?:equipment|rental)\s*:/i.test(l.desc)) l.type = 'equipment'; if (!l.type) l.type = typeInWords(l.desc);
  if (l.incl) { l.price = l.total = null; return l; }
  if (l.price != null && l.total != null && l.qty == null) {   /* the total stands; the quantity is one that is WRITTEN in the row and makes it, or none */
    var W2 = Object.keys(numbersIn(s(raw).replace(/^\s*\d{1,3}[.)]\s+/, ''))).map(Number); s(raw).toLowerCase().split(/[^a-z]+/).forEach(function(w){ var i = WORDN.indexOf(w); if (i > 0) W2.push(i); });
    var qh = W2.filter(function(n){ return n > 0 && near(r8(n * l.price), l.total); })[0]; if (qh) l.qty = qh; else { l.note = [l.note, 'unit price in the text: ' + l.price + (l.unit ? ' per ' + l.unit : '')].filter(Boolean).join(' · '); l.price = null; } }
  if (l.price != null && l.qty != null) { var c = r8(l.qty * l.price); if (l.total == null) l.total = Math.round(c * 100 + 1e-7) / 100 === c ? c : c; else if (!near(c, l.total)) l.off = c; }
  else if (l.total != null && l.qty != null && l.qty > 0) { l.lump = true; l.price = r8(l.total / l.qty); }
  else if (l.total != null && l.qty == null) { l.lump1 = true; }
  else if (l.price != null && l.qty == null) { if (l.unit && !/^(LS|EA)$/i.test(l.unit)) l.noQty = true; else if (l.unit === 'EA') l.noQty = true; else { l.total = l.price; l.price = null; l.lump1 = true; } }
  if (l.total == null && !l.noQty) l.noPrice = true;
  /* a number of the row that went nowhere is said, never dropped */
  var have = numbersIn([l.desc, l.note, l.sec, l.area].join(' ')), miss = []; [l.qty, l.price, l.total].concat(l.ch || []).forEach(function(v){ if (v != null) have[String(Math.abs(v))] = 1; }); (l.also || []).forEach(function(v){ have[String(v)] = 1; });
  Object.keys(numbersIn(s(raw).replace(/^\s*\d{1,3}[.)]\s+/, ''))).forEach(function(k){ if (!have[k] && !have[String(+k * 1000)] && !have[String(+k * 1e6)]) miss.push(k); });
  if (miss.length) l.note = [l.note, 'also in the text: ' + clean(s(raw).replace(/\s*\|\s*/g, ' · ').replace(/\t+/g, ' · '))].filter(Boolean).join(' · ');
  return l;
}
function rowLine(cells, C, ctx, raw){
  var l = { sec: ctx.sec, area: ctx.area, desc: '', qty: null, unit: '', price: null, total: null, type: '', note: '', also: [] }, note = [], parts = {};
  cells.forEach(function(c0, i){
    var c = clean(c0), k = (C[i] || {}).k || 'x', h = (C[i] || {}).h || ''; if (!c) return;
    if (k === 'ch') { var z = amount(c); l.ch = l.ch || []; if (z.v != null) l.ch[C[i].ch] = z.v; else if (z.incl) l.incl = true; else if (z.text) { if (isNeg(z.text)) l.neg = z.text; else note.push(h + ': ' + z.text); } return; }
    if (k === 'note' && isNeg(c)) { (l.excs = l.excs || []).push(c); return; }
    if (k === 'n') { (Object.keys(numbersIn(c))).forEach(function(v){ l.also.push(v); }); if (!/^[\d.#-]+$/.test(c)) note.push(c); return; }
    if (k === 'desc') { l.desc = l.desc ? l.desc + ' – ' + c : c; return; } if (k === 'altc') { var ac = amount(c); if (ac.v != null) l.alts = (l.alts || []).concat([{ h: h, v: ac.v }]); else if (ac.text && !NONE.test(c)) note.push(h + ': ' + c); return; } if (k === 'sec') { if (/^[\d .–-]+$/.test(c)) { note.push((/code/i.test(h) ? 'cost code ' : 'division ') + c); return; } l.sec = c; return; } if (k === 'area') { l.area = c; return; }
    if (k === 'unit') { if (NONE.test(c)) return; if (UNITRX.test(c)) l.unit = unitOf(c); else l.unit = c; return; } if (k === 'type') { var ty = typeOf(c); if (ty) l.type = ty; else if (!NONE.test(c)) note.push((h ? h + ': ' : '') + c); return; }
    if (k === 'qty') { var q = amount(c, true); if (q.v != null) { l.qty = q.v; if (q.unit && !l.unit) l.unit = q.unit; if (!l.unit && /hour|hrs/i.test(h)) l.unit = 'HR'; else if (!l.unit && /^days?$/i.test(h)) l.unit = 'DAY'; if (q.extra) note.push(q.extra); } else if (q.text) { note.push('quantity in the text: ' + q.text); } return; }
    if (k === 'price' || k === 'total') { var a = amount(c); if (a.v != null) { if (k === 'total' && a.per && l.price == null && !/^LS$/.test(a.unit)) k = 'price'; l[k] = a.v; if (a.unit && !l.unit) l.unit = a.unit; if (a.extra) note.push(a.extra); if (a.about) note.push('about'); } else if (a.incl) l.incl = true; else if (a.text && isNeg(a.text)) l.neg = a.text; else if (a.text) note.push((h || k) + ' in the text: ' + a.text); return; }
    if (k === 'mat' || k === 'lab' || k === 'equ' || k === 'subc') { var b = amount(c); if (b.v != null) { parts[{ mat: 'material', lab: 'labor', equ: 'equipment', subc: 'sub' }[k]] = b.v; l.also.push(String(Math.abs(b.v))); } else if (b.text) note.push(h + ': ' + b.text); return; }
    note.push(h && k !== 'note' ? h + ': ' + c : c);
  });
  var pk = Object.keys(parts).filter(function(k){ return parts[k]; });
  if (pk.length) { var sum = r8(pk.reduce(function(a, k){ return a + parts[k]; }, 0)), q0 = l.qty || 0, unitwise = l.total != null ? !near(sum, l.total) && near(sum * q0, l.total) : (l.price != null && near(sum, l.price)) || C.some(function(c){ return /unit|\/|per/i.test(c.h || '') && /^(?:mat|lab)$/.test(c.k); });
    if (unitwise && q0) { pk.forEach(function(k){ parts[k] = r8(parts[k] * q0); }); sum = r8(sum * q0); } if (l.total == null) l.total = sum; if (near(sum, l.total)) { if (pk.length === 1) l.type = l.type || pk[0]; else l.parts = pk.reduce(function(o, k){ o[k] = parts[k]; return o; }, {}); } else note.push(pk.map(function(k){ return k + ' ' + parts[k]; }).join(', ')); }
  l.note = note.join(' · '); if (!l.type) l.type = ctx.type || ''; return done(l, raw);
}
function guessCols(cells){
  var C = cells.map(function(c){ var x = clean(c), a = amount(x); return { x: x, a: a, num: a.v != null, none: !x || !!a.none, unit: UNITRX.test(x), dollar: /\$/.test(x) }; }), K = C.map(function(){ return { k: 'x', h: '' }; }), words = C.map(function(c, i){ return { i: i, n: c.num || c.unit || c.none ? 0 : c.x.replace(/[^a-z]/gi, '').length }; }).filter(function(w){ return w.n; });
  if (!words.length) { var uo = C.map(function(c, i){ return c.unit ? i : -1; }).filter(function(i){ return i >= 0; })[0]; if (uo == null) return null; C[uo].unit = false; words = [{ i: uo, n: 1 }]; }   /* 'Mobilization' alone in its cell is the work, not a unit */
  var best = words.slice().sort(function(a, b){ return b.n - a.n; })[0]; if (words.length > 1 && words[0].i < best.i) K[words[0].i].k = 'sec'; K[best.i].k = 'desc';
  var nums = C.map(function(c, i){ return { i: i, c: c }; }).filter(function(o){ return o.c.num && o.i > (best.i > 0 ? -1 : 0); }), ui = -1; C.forEach(function(c, i){ if (c.unit && ui < 0) ui = i; }); if (ui >= 0) K[ui].k = 'unit';
  if (nums.length && nums[0].i < best.i && !nums[0].c.dollar && !(C[nums[0].i + 1] || {}).unit && !(nums.length >= 3 && near(nums[0].c.a.v * nums[1].c.a.v, nums[2].c.a.v))) { K[nums[0].i].k = 'n'; nums = nums.slice(1); }
  if (!nums.length) return K; var v = nums.map(function(o){ return o.c.a.v; });
  if (nums.length >= 3 && near(v[0] * v[1], v[2])) { K[nums[0].i].k = 'qty'; K[nums[1].i].k = 'price'; K[nums[2].i].k = 'total'; }
  else if (nums.length === 1) K[nums[0].i].k = nums[0].c.dollar || ui < 0 ? 'total' : 'qty';
  else if (!nums[0].c.dollar && (ui >= 0 || nums[0].c.a.unit || nums[1].c.dollar)) { K[nums[0].i].k = 'qty'; if (nums.length >= 3) { K[nums[1].i].k = 'price'; K[nums[2].i].k = 'total'; } else { K[nums[1].i].k = nums[1].c.a.per ? 'price' : 'total'; K.amb = !nums[1].c.a.per; } }
  else if (nums.length === 2) { K[nums[0].i].k = 'price'; K[nums[1].i].k = 'total'; if (near(v[0], v[1])) K[nums[0].i].k = 'x'; }
  return K;
}

/* ═══ any other text ═══ */
var AREA = /^(?:building|bldg\.?|phase|floor|level|unit|suite|house|area|wing|tower|block|lot)\b\s*[#:]?\s*(?:\d[\w.-]*|[a-z](?![a-z])[\w-]{0,4}|one|two|three|four|five|six|[ivx]{1,4}|north|south|east|west|[–—-]\s+\S+)(?![a-z]).{0,50}$/i;
var ALTRX = /^\(?(?:(?:add|deduct(?:ive)?|additive|voluntary|bid)\s+)?(?:alternate|alt\.?|option|optional|add-?on)\b\.?\s*(?:#|no\.?)?\s*[\dA-Z]{0,3}\b\)?/i, ALLOW = /\ballowance\b/i;
var PAYRX = /\b(?:net\s*\d{1,3}\b|due (?:on|upon|at)\b|\d{1,3}\s?% (?:down|deposit|up ?front|due|at|upon|on)|(?:deposit|retainage|retention|progress (?:billing|payment)s?|payment terms|draws?)\b)/i;
var IFN = /\bif (?:needed|required|necessary|encountered|wanted|requested)\b|\bnot in (?:the )?total\b/i;
var TRADEW = /\b(?:drywall|framing|paint\w*|plumb\w*|electric\w*|hvac|mechanical|roof\w*|concrete|masonry|brick|floor\w*|tile|carpet|demo\w*|site\w*|ceilings?|insulation|doors?|windows?|cabinets?|millwork|carpentry|steel|fire|landscap\w*|siding|gutters?|metals?|glass|glazing|storefront|kitchen|bath\w*|exterior|interior|division|building|phase|earthwork|grading|paving|fenc\w*|finishes|general)\b/i;
/* under "Exclusions & assumptions": a statement is an assumption, a thing is an exclusion */
var SAYS = /\b(?:is|are|will|shall|must|to be|can|may|has|have|includes?|assum\w*|guarantee\w*|monday|tuesday|wednesday|thursday|friday|weekdays?|(?:normal|regular|standard) (?:working |business )?hours|good for \d|valid|per (?:the )?(?:plans?|drawings?|room|trade|day|floor))\b|^(?:one|single|up to|max(?:imum)?|standard)\b/i;
var DURRX = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)(?:\s*(?:-|–|to)\s*\d+)?\s*(?:calendar |working |business |work )?(?:days|weeks|months)\b/i, ASSUME = /^(?:good (?:for|until|thru|through)\b|(?:i|we)(?: have|['’]ve)? assumed?\b|valid (?:for|until|through|thru)\b|assum(?:es?|ing|ption)|based on|we (?:have )?assumed?|this (?:price|estimate|bid|proposal|pricing) (?:assumes|is based)|(?:our |the |this |these )?(?:pric(?:e|es|ing)|numbers?|quote|bid) (?:based|assumes?|(?:is|are) (?:good|valid|based|held|firm)|holds)|(?:the )?(?:gc|owner|general contractor) (?:to|will|must|shall) |work (?:to be|will be) (?:done|performed|completed)|all work )/i;
function read(text, o){
  o = o || {}; text = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[\u2212]/g, '-'); if (o.csv) text = csv(text);
  var R = blank(), L = text.split('\n').map(function(raw, n){ return { n: n, raw: raw }; });
  L.forEach(function(x){ x.raw = x.raw.replace(/^(\s*)(exclusions?|inclusions?|assumptions?|clarifications?|payment terms?|duration)(?:\s{2,}|\t)(?=[A-Za-z][^\t|]*$)/i, '$1$2: '); });
  /* '1.0 Demolition', '1.1 Remove ceiling grid', '2.0 Finishes': the numbers of an outline, not of the work */
  var OL = /^(\s*(?:\*\*|__)?)(\d{1,2})\.(\d{1,2})\.?\s+(?=(?:\*\*|__)?[A-Z])/, on = L.map(function(x){ var m = OL.exec(x.raw); return m ? +m[2] * 100 + +m[3] : null; }).filter(function(v){ return v != null; }); if (on.length > 2 && on.every(function(v, i){ return !i || v > on[i - 1] && v - on[i - 1] < 201; })) L.forEach(function(x){ x.raw = x.raw.replace(OL, function(m, a, b, c){ return +c ? '  - ' + s(a) : a; }); });
  if (L.some(function(x){ return LAY.test(clean(x.raw)); })) return finish(readLayout(L, R), text, L);
  var part = '', sec = '', area = '', type = '', cols = null, pre = '', tbl = 0, lastBul = false, lastList = null, detail = '', secLvl = 9, gap = false, sum = false, lastInd = 0, sumHead = false, itemBul = true;
  var left = function(x, t){ R.left.push({ n: x.n, t: t }); };
  var setField = function(x, k, v){ if (!v || NONE.test(v)) return; if (k === 'due') { var d = isoDate(v); if (d.iso && !R.fields.due) { R.fields.due = d.iso; if (d.rest) addTo(R.staff, 'Due: ' + v); } else left(x, 'Due: ' + v); return; } if (k === 'job' && /\bgray ?co\b/i.test(v) && !/\b(?:project|job)\b/i.test(x.raw)) return; if (!R.fields[k]) R.fields[k] = v; else if (k === 'job' && /^\W*(?:project|job)(?: name)?\W*:/i.test(x.raw) && !R.jobSaid) { R.jobSaid = true; left(x, 'Heading: ' + R.fields.job); R.fields.job = v; } else if (flat(R.fields[k]) !== flat(v)) left(x, k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v); };
  var push = function(l, ind){ l.tbl = tbl; l.sum = sum; l.ind = ind || 0; l.n = curN; R.lines.push(l); if (!typeOf(l.desc) || /\s/.test(l.desc)) top = l.desc; detail = ''; }, curN = 0, lastSec = '';
  var lastAlt = -1, top = '', trade = function(){ return s(typeOf(detail) && /^\S+$/.test(detail) ? top || sec : detail || sec).replace(/^[\d.]+\s*[).:-]?\s+/, ''); };
  var addEx = function(t, tr){ exclOf(t).forEach(function(z){ addTo(R.exc, (tr && flat(z).indexOf(flat(tr)) < 0 ? tr + ': ' : '') + z); }); };
  /* one entry that says we do not do it, among the lines of work: the words to the exclusions; an amount "if wanted" is an alternate */
  var listSty = '', allowIn = false, seenTot = false, inTrade = false, negLine = function(t){ var M = money(t), amt = M.filter(function(m){ return m.v; });
    if (amt.length) { var pred = /^(.*?)\s*(?:[–—:(-]|\bis\b|\bare\b)+\s*(?:excluded|not included|n\.?i\.?c\.?|not carried|not in\b)/i.exec(t), sub = pred && tidy(pred[1]), wanted = /\b(?:add|if (?:wanted|needed|required|desired|you want)|option)/i.test(t); if (/^not (?:in|included|priced|carried|covered|part)\b/i.test(t) || /^excl/i.test(t)) { addEx(t, ''); return true; } if (!sub) return false; addTo(R.exc, wanted && amt.length === 1 ? sub : t); if (wanted && amt.length === 1) R.alts.push({ kind: 'alt', t: sub, amt: amt[0].v, add: false, src: t }); return true; }
    if (M.length) t = s(t.replace(/\$\s?0(?:\.0+)?\b/g, '')).replace(/:\s*\(/, ' ('); var ex = /^excl(?:uded|udes|uding|usions?|\.)?\b/i.test(t); addEx(t, ex && inTrade ? trade() : ''); return true; };
  var total = function(t){ R.totals.push(t); seenTot = true; };
  var totRow = function(x, t){
    if (part === 'alt' || part === 'allow') { if (ALTRX.test(t) || ALLOW.test(t) && !/^\s*(?:grand |sub-?)?total/i.test(t)) return false; }
    if (!money(t).length && /^\W*(?:(?:this |our |the )?(?:price|pricing|prices|quote|bid|estimate) (?:is |are )?)?(?:good|firm|valid|held)\b.{0,12}\b(?:for|until|thru|through)\b/i.test(t) && sentences(t).length < 2) { addTo(R.notes, tidy(t)); return true; }
    var a = adderOf(t); if (a) { if (a.v == null) addTo(R.staff, t); else R.adders.push(a); return true; }
    var tp = /^(\W*(?:project|job|final|our|total|bid|contract) (?:price|total|cost|bid)\W*\$[\d,.]*\d),\s*(\D.*)$/i.exec(t), g = totalOf(tp ? tp[1] : t); if (!g) return false; if (tp) prose(x, tp[2]); if (g.sub) R.subs.push({ v: g.v, label: g.label, name: g.name, at: R.lines.length, sec: sec, area: area, src: t }); else { total(g); R.hd[x.n] = 1; } return true; };   /* an amount written out in words says the same */
  var item = function(x, t, bul){   /* one entry of the list parts */
    var P2 = part, list = { exc: R.exc, inc: R.inc, clar: R.notes, staff: R.staff, pay: R.pay, dur: R.dur, addn: R.addn }[P2];
    if (P2 !== 'staff' && P2 !== 'pay' && P2 !== 'exc' && P2 !== 'mix' && secret(t)) list = R.staff; else if (P2 === 'mix') list = isNeg(t) || !(ASSUME.test(t) || SAYS.test(t)) ? R.exc : R.notes; else if (P2 === 'ie') { if (isNeg(t)) list = R.exc; else { left(x, t); return; } } else if ((P2 === 'clar' || P2 === 'inc') && NEG.test(t)) list = R.exc; else if (P2 === 'clar' && ALTRX.test(t) && money(t).length) { altItem(t, 'alt'); return; } else if (P2 === 'clar' && /^allowance/i.test(t) && money(t).length) { altItem(t, 'allow'); return; }
    if (P2 === 'clar' && list === R.notes && staffOnly(t)) list = R.staff;
    if (P2 === 'clar' && list === R.notes) { var rq = partOf(t, false); if (rq && rq.rest && /^(?:dur|addn)$/.test(rq.part)) { list = R[rq.part]; t = rq.rest.replace(/\.$/, ''); } }
    (list === R.exc && P2 !== 'exc' && P2 !== 'mix' ? exclOf(t) : [t]).forEach(function(z){ addTo(list, (pre ? pre + ': ' : '') + z); }); lastList = list; };
  var altItem = function(t, kind){ var M = money(t), it = parseItem(t, true), neg = /\b(?:deduct|credit|less)\b/i.test(t), amt = it && !it.many && !it.range ? it.total : null; if (it && it.many) amt = null;
    var part2 = it && amt != null && it.qty != null && it.unit && !/^(?:LS|EA)$/.test(it.unit) ? ' (' + it.qty.toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' ' + it.unit + ')' : '';
    R.alts.push({ within: allowIn, price: it && it.price, kind: ALLOW.test(t) && kind !== 'alt' ? 'allow' : kind, t: amt != null ? s(it.desc).replace(/[\s,:+–—-]*\b(?:add|deduct)?\b[\s,:+–—-]*$/i, '') + part2 : t, amt: amt == null ? null : neg ? -Math.abs(amt) : amt, add: false, src: t, inTable: false, qty: it && it.qty, unit: it && it.unit, m: M.length, n: curN }); lastAlt = curN; };
  var prose = function(x, t){   /* a sentence that is under no heading */
    sentences(t).forEach(function(q){
      var was = q.match(/\s*\((?:was|before|previously|instead of|up from|down from) \$[\d,.]*\d\)/gi); if (was && money(q).length > was.length) { addTo(R.staff, q); was.forEach(function(w){ q = q.replace(w, ''); }); }
      q = q.replace(/^(?:so |ok(?:ay)?,? |here (?:are|is) )?(?:the |my |our )?(?:revised|updated|new|corrected) (?:numbers|prices|pricing|breakdown|figures)(?: (?:is|are))?\s*[:–—-]\s*(?=\S)/i, '').replace(/^(?:new|revised|updated|corrected) (?=(?:grand |bid |project )?total\b)/i, '');
      if (/^(?:not[- ]to[- ]exceed|nte\b|guaranteed max)/i.test(q)) { addTo(R.notes, q); return; }
      if (CHATTER.test(q) && !money(q).length && !NEG.test(q)) { left(x, q); return; } if (money(q).length === 2 && adderOf(q)) { var AD = q.split(/\s+and\s+(?=(?:overhead|profit|(?:sales )?tax|mark-?\s?up|margin|fee)\b)/i); if (AD.length > 1 && AD.every(function(z){ var a = adderOf(z); return a && a.v != null; })) { AD.forEach(function(z){ R.adders.push(adderOf(z)); }); return; } } if (totRow(x, q)) return; var f = fieldOf(q); if (f && f.v) { setField(x, f.k, f.v); return; }
      if (ALTRX.test(q)) { altItem(q, 'alt'); return; } if (ALLOW.test(q) && money(q).length === 1) { if (money(q)[0].per && parseItem(q, true).qty == null) { R.alts.push({ kind: 'allow', t: q, amt: null, add: false, src: q }); return; } altItem(q, 'allow'); return; }
      var pm = NEG.test(q) && !/^(?:not|excl)/i.test(q) && q.split(' ').length < 16 && !/[a-z]\.$/.test(q) && money(q).some(function(m){ return m.v > 0; }) ? parseItem(q, true) : null; if (pm && !pm.many && !pm.range && pm.total != null && !IFN.test(q)) { push(done({ sec: sec, area: area, desc: pm.desc, qty: pm.qty, unit: pm.unit, price: pm.price, total: pm.total, type: type, note: pm.note }, q)); sideEx(R.lines[R.lines.length - 1], q); detail = pm.desc; return; }   /* 'Fixtures (by owner), install $810' is $810 of our work */
      if (NEG.test(q)) { exclOf(q).forEach(function(z){ addTo(R.exc, z); }); return; }
      if (/\baddend(?:a|um)\b/i.test(q)) { addTo(R.addn, q); return; } if (PAYRX.test(q) && !parseTot(q)) { addTo(R.pay, q); return; } if (DURRX.test(q) && !money(q).length && /\b(?:duration|schedule|complete|completion|take|takes|lead ?time|finish|on site|start)\b/i.test(q)) { addTo(R.dur, q); return; }
      if (ASSUME.test(q)) { addTo(staffOnly(q) ? R.staff : R.notes, q); return; } var M = money(q);
      if (M.length) { var it = parseItem(q, false); if (it && it.many) { var cl = q.replace(/\.$/, '').split(/\s*(?:;|,\s+(?:and|plus)\s+|,\s+(?=[a-z])|\s+(?:and|plus)\s+)/i), I = cl.map(function(c){ return money(c).length ? parseItem(c, false) : null; }); if (I.length > 1 && I.every(function(i){ return i && !i.many && !i.range && (i.total != null || i.qty != null); })) { I.forEach(function(i, z){ push(done({ sec: sec, area: area, desc: i.desc, qty: i.qty, unit: i.unit, price: i.price, total: i.total, type: type, note: '' }, cl[z])); }); return; } left(x, q); return; }
        if (/^if\b.{3,80}\b(?:add|deduct|subtract)\b/i.test(q) && M.length === 1 && !M[0].per) { altItem(q, 'alt'); return; }
        if (/^(?:if|should|any|each additional|additional|every additional)\b/i.test(q)) { addTo(staffOnly(q) ? R.staff : R.notes, q); return; }
        if (it && it.price != null && it.total == null && it.qty == null && (/;/.test(q) || q.split(' ').length > 8)) { addTo(staffOnly(q) ? R.staff : R.notes, q); return; }   /* 'return trips are $650 each' */
        if (it && (it.total != null || it.price != null || it.range)) { push(done({ sec: sec, area: area, desc: it.desc, qty: it.qty, unit: it.unit, price: it.price, total: it.total, type: type, note: it.note }, q)); if (it.total != null) { detail = it.desc; itemBul = false; lastInd = 0; } return; } }
      left(x, q); }); };
  var parseTot = function(q){ var it = parseItem(q, false); return it && !it.many && it.total != null && it.qty != null; };
  var nextMoney = function(i){ for (var j = i + 1; j < L.length; j++) { var r = L[j].raw.trim(); if (!r) continue; if (/^[-=_*~\s]{3,}$/.test(r)) return false; var t = clean(r.replace(/^#+\s*/, '').replace(BULLET, '')); if (/^#/.test(r) || /^\*\*[^*]+\*\*:?$/.test(r) || partOf(t, false) || totalOf(t)) return false; if (cellsOf(L[j].raw) || money(t).length) return true; } return false; };
  var nextBul = function(i){ for (var j = i + 1; j < L.length && j < i + 3; j++) if (L[j].raw.trim()) return BULLET.test(L[j].raw); return false; };
  var nextTable = function(i){ for (var j = i + 1; j < L.length; j++) if (L[j].raw.trim()) { var c = cellsOf(L[j].raw); return !!c && c.filter(Boolean).length > 1; } return false; }, first = true;
  L.forEach(function(x, i){
    curN = i; var raw = x.raw, single = false; if (!raw.trim()) { gap = true; return; } if (/^\s*(?:```.*|[-=_*~\s|:+]{3,})$/.test(raw)) return;
    var cells = cellsOf(raw);
    if (cells) { cells = cells.map(clean); var ne = cells.filter(Boolean); if (!ne.length) return;
      if (ne.length > 1 && ne.every(function(c){ return !!fieldOf(c); })) { ne.forEach(function(c){ var f = fieldOf(c); setField(x, f.k, f.v); }); return; }
      if (ne.length === 1 && cols && cells.length === cols.length && cols.some(function(c, j){ return /^(?:exc|inc)$/.test(c.k) && cells[j]; }) && !partOf(ne[0], true)) { /* one word in the Excluded column */ }
      else if (ne.length === 1) { single = true; cells = null; raw = raw.replace(/[|\t]/g, ' '); if (cols) { var g1 = clean(raw.replace(/^\s*#+/, '')); if (!partOf(g1, true) && !totRowPeek(g1) && !cols.some(function(c){ return c.k === 'exc' || c.k === 'inc'; }) && ne[0].length < 70) { heading(x, g1, 3, i); return; } } }
    }
    if (cells) { row(x, cells, ne, raw, i); gap = false; return; }
    if (raw.trim().split(/\s+/).length > 3 && raw.trim().split(/\s+/).every(function(w){ return /^(?:item|items|no\.?|#|description|desc\.?|qty\.?|quantity|unit|units|uom|price|cost|costs|amount|total|extended|ext\.?|rate|trade|division|notes?|labor|materials?)$/i.test(w); })) { R.hd[i] = 1; return; }   /* a table's first row that lost its columns in a PDF */
    if (cols && gap) cols = null;
    var ind = (/^\s*/.exec(raw)[0].replace(/\t/g, '    ')).length, md = /^\s*(#{1,6})\s+/.exec(raw), body = raw.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*>\s?/, ''), bm = md ? null : BULLET.exec(body), bul = !!bm && !/^\s*\*\*/.test(body), t0 = bul ? body.replace(BULLET, '') : body, bold = /^\s*(?:\*\*|__)(.+?)(?:\*\*|__)\s*:?\s*$/.test(t0), t = clean(t0).replace(/^[^\x00-\x7F$–—“”"'’(]+\s*/, ''); if (!t) return;
    if (bul && /^\[[ xX]?\]\s+/.test(t)) t = t.replace(/^\[[ xX]?\]\s+/, '');
    var isFirst = first; first = false; if (CROSS.test(body) && !md && !bold && !/:$/.test(t) && !/^(?:exc|mix)$/.test(part) && !partOf(t, true)) { addTo(R.exc, t); gap = false; return; }   /* a cross in front: we do not do it */
    if (part === 'ie' && /^\s*(?:[-*•]\s+)?[✅✓✔☑]/.test(body) && !isNeg(t)) { addTo(R.inc, t); return; }
    var numbered = !!bm && /\d|[a-z]/i.test(bm[0]), g0 = gap; gap = false;
    /* "**Project:** A   **Location:** B" on one line */
    if (new RegExp('\\b(?:' + FLAB + ')\\s*:.*\\S\\s*(?:\\s{2,}|[|·•,;]\\s*|\\s)(?:' + FLAB + ')\\s*:', 'i').test(t) && fieldOf(t)) { var sp = t.split(new RegExp('\\s*[|·•;]?\\s+(?=(?:' + FLAB + ')\\s*:)', 'i')); if (sp.length > 1 && sp.every(function(z){ return !!fieldOf(z); })) { sp.forEach(function(z){ var f = fieldOf(z); setField(x, f.k, f.v.replace(/[\s|·•;,]+$/, '')); }); return; } }
    if (isFirst && bold && !R.fields.job && !partOf(t, true) && !money(t).length && !AREA.test(t) && !isNeg(t) && t.split(' ').length < 12 && !nextMoney(i)) { setField(x, 'job', t.replace(/\s*:$/, '')); return; }   /* a bold first line over the headings is the job's name */
    var po = partOf(t, md || bold || /^\s*\*\*[^*]+\*\*/.test(t0)), looksHead = !!md || bold || /^(?:trade|division|section|category|room|area|phase|system)\s*:\s*\S.{1,50}$/i.test(t) && !money(t).length && !/^(?:area|division|section|room)\s*:\s*[\d,.]+/i.test(t) || /:$/.test(t) || (!bul && /^(?:lines|scope|)$/.test(part) && !/\d{3}|[.?!]$/.test(t) && !money(t).length && t.split(' ').length <= 6 && nextBul(i)) || (!bul && !/\d/.test(t) && t.length < 60 && t === t.toUpperCase() && /[A-Z]{3}/.test(t)) || (numbered && po && !po.rest) || ((AREA.test(t) && (single || nextTable(i)) || /^(?:division|div\.?)\s+\d/i.test(t) && t.split(' ').length < 10 && !/\.$/.test(t)) && !money(t).length && !isNeg(t));
    if (po && po.part === 'exc' && po.rest && bul && (sec || part === 'lines') && !/^(?:exc|mix|inc|clar)$/.test(part)) { listSplit(po.rest).forEach(function(z){ addTo(R.exc, (trade() ? trade() + ': ' : '') + z); }); return; }   /* 'Excl.: …' inside a trade belongs to that trade; the lines go on */
    if (po && (looksHead || po.rest || (!bul && t.split(' ').length <= 5))) {
      if (po.rest && /^(?:clar|staff|scope|lines|info)$/.test(po.part) && bul && /^(?:exc|inc|mix|clar)$/.test(part)) { /* "Note: …" inside a list stays an item of it */ }
      else { sumHead = /summary|recap|totals?\s*:?$/i.test(t); part = po.part === 'info' ? '' : po.part; type = po.type || ''; pre = po.trade || ''; if (!po.rest) R.hd[i] = 1; listSty = md ? md[1].length : bold ? 'b' : 'c'; allowIn = part === 'allow' && /\([^)]*(?:includ|within|in (?:the )?(?:base|total|price|bid))/i.test(t); if (!pre && sec && !seenTot && /^(?:includes?|excludes?|excluding|excl\.?)\s*:?$/i.test(t)) pre = trade(); cols = null; detail = ''; lastBul = false; lastList = null; if (part === 'lines') { tbl++; sum = !!po.summary; if (!type) sec = area ? '' : (sec && type ? sec : ''); } if (part !== 'lines') sum = false; secLvl = md ? md[1].length : secLvl;
        if (!po.rest) return; t = po.rest; bul = false; if (/^(?:exc|inc|mix|clar|staff)$/.test(part)) { if (NONE.test(t.replace(/\.$/, '')) || /^none\b.{0,24}$/i.test(t)) { R.hd[i] = 1; part = ''; return; } if (/^(?:exc|inc|mix)$/.test(part)) { var S2 = sentences(t); if (S2.length > 1) { var k2 = part, later = []; S2.forEach(function(z, q){ if (!q) listSplit(z, 14).forEach(function(y){ item(x, y, true); }); else if (isNeg(z) || !(SAYS.test(z) || ASSUME.test(z) || /\b(?:we|you|need|takes?)\b/i.test(z) || money(z).length)) (listSplit(z).length > 2 ? listSplit(z) : exclOf(z)).forEach(function(y){ if (k2 === 'inc' && isNeg(z)) addTo(R.exc, y); else item(x, y, true); }); else later.push(z); }); if (!nextBul(i)) part = ''; var k3 = part; part = ''; later.forEach(function(z){ prose(x, z); }); part = k3; return; } } (/^(?:clar|staff)$/.test(part) ? sentences(t) : listSplit(t)).forEach(function(z){ item(x, z, true); }); if (!nextBul(i)) part = ''; return; } if (/^(?:pay|dur|addn)$/.test(part)) { var p0 = part; if (!NONE.test(t)) (p0 === 'pay' ? sentences(t) : [t]).forEach(function(z){ var q = partOf(z, false); if (q && q.rest && /^(?:pay|dur|addn)$/.test(q.part)) { part = q.part; z = q.rest; } else if (p0 === 'pay' && /\baddend(?:a|um)\b/i.test(z)) part = 'addn'; else if (p0 === 'pay' && DURRX.test(z) && !PAYRX.test(z)) part = 'dur'; else part = p0; item(x, z.replace(/\.$/, '')); }); part = ''; return; } if (part === 'scope') { sentences(t).forEach(function(z){ R.scope.push(z); }); return; } if (part === 'alt' || part === 'allow') { if (!NONE.test(t)) altItem(t, part); return; } }
    }
    if (/^(?:exc|inc|clar|mix|ie|staff|pay|dur|addn)$/.test(part)) {
      if (CHATTER.test(t) && !bul && !md) { left(x, t); part = ''; return; }
      if (NONE.test(t.replace(/\.$/, '')) || /^none\b.{0,24}$/i.test(t)) return;
      var off = g0 && !bul && /^(?:pay|dur|addn)$/.test(part) && R[part].length && !PAYRX.test(t) && !DURRX.test(t) && !/\b(?:pay|paid|payments?|invoic\w*|bill\w*|addend\w*|late|interest|completion|\d{1,3}\s?%)/i.test(t);   /* a loose sentence after a blank line is not a term */
      if (!md && !bold && !/:$/.test(t) && !(lastBul && !bul && g0) && !off) {
        if (!bul && lastList && lastList.length && /^[a-z(,]/.test(t)) { lastList[lastList.length - 1] += ' ' + t; return; }   /* a wrapped line of a PDF */
        var g2 = totalOf(t); if (!(g2 && !g2.sub && part !== 'pay')) { if (!bul && part === 'exc') sentences(t).forEach(function(q){ var a = exclOf(q); if (a.length === 1 && listSplit(q).length > 2) a = listSplit(q); a.forEach(function(z){ item(x, z, true); }); }); else if (!bul && /[,;]/.test(t) && listSplit(t).length > 2 && /^(?:inc|mix)$/.test(part)) listSplit(t).forEach(function(z){ item(x, z, true); }); else item(x, t, bul); lastBul = bul; return; }
      } else if ((md || bold || /:$/.test(t)) && !po && !money(t).length && !nextMoney(i) && !(md && md[1].length < secLvl)) { R.hd[i] = 1; lastBul = false; lastList = null; var h1 = t.replace(/\s*:$/, ''); if (/^(?:exc|inc|mix)$/.test(part) && (md ? md[1].length : bold ? 'b' : 'c') === listSty && listSty !== 'c' && !TRADEW.test(h1)) { part = 'clar'; pre = ''; } else pre = h1; return; }   /* 'Drywall' under Exclusions is whose they are; 'Good to know' is a new part */
      part = ''; pre = ''; lastList = null;
    }
    if (!bul || !money(t).length) { var fo = fieldOf(t); if (fo && !(part === 'lines' && money(t).length)) { if (fo.v) { setField(x, fo.k, fo.v); return; } } }
    if (!R.fields.phone && /^(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}$/.test(t)) { R.fields.phone = t; return; } if (!R.fields.email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t)) { R.fields.email = t; return; }
    if (part !== 'alt' && part !== 'allow' && totRow(x, t)) return;
    if (looksHead || md) { heading(x, t, md ? md[1].length : bold ? 4 : 5, i); return; }
    if (bul && R.alts.length && R.alts[R.alts.length - 1].n === lastAlt && lastAlt >= 0 && !money(t).length && !isNeg(t)) { var oa = R.alts[R.alts.length - 1]; if (oa.scopeOn !== true) { oa.scopeOn = true; R.scope.push(oa.t + ':'); } R.scope.push('- ' + t); return; } lastAlt = -1;
    if (part === 'alt' || part === 'allow') { if (CHATTER.test(t) && !money(t).length) { left(x, t); part = ''; return; } if (NONE.test(t.replace(/\.$/, ''))) return; if (bul || money(t).length || ALTRX.test(t)) { if (isNeg(t) && !money(t).length) addTo(R.exc, t); else altItem(t, part); return; } left(x, t); return; }
    if (ALTRX.test(t) && (money(t).length || bul) || /^if\b.{3,80}\b(?:add|deduct|subtract)\b/i.test(t) && money(t).length === 1 && !money(t)[0].per) { altItem(t, 'alt'); return; }
    if (part === 'scope') { if (CHATTER.test(t) && !bul) { left(x, t); return; } if (isNeg(t) && !money(t).length) { var ea1 = exclOf(t); if (ea1.length > 1) { ea1.forEach(function(z){ addTo(R.exc, z); }); return; } var ns = negSplit(t), np = t.replace(/\s*\([^)]*\)/g, ''); if (/\(/.test(t) && !isNeg(np) && np.split(' ').length > 1) { R.scope.push(t); (t.match(/\(([^)]*)\)/g) || []).forEach(function(z){ z = z.slice(1, -1); if (isNeg(z)) addTo(R.exc, s(np.replace(/^(?:furnish and install|supply and install|install|set|hang|hook up|connect)\s+(?:\d+\s+)?/i, '')).replace(/^./, function(c){ return c.toUpperCase(); }) + ': ' + z); }); return; } if (ns) { R.scope.push(ns.yes); ns.no.forEach(function(z){ addTo(R.exc, z); }); } else exclOf(t).forEach(function(z){ addTo(R.exc, z); }); return; } if (ASSUME.test(t) && !/^all work/i.test(t)) { addTo(staffOnly(t) ? R.staff : R.notes, t); return; } if (/^if\b.{3,80}\b(?:add|deduct|subtract)\b/i.test(t) && money(t).length === 1 && !money(t)[0].per) { altItem(t, 'alt'); return; } var si = money(t).length ? parseItem(t, false) : null; if (si && !si.many && si.price != null && si.qty == null) { R.alts.push({ kind: 'alt', t: t, amt: null, add: false, src: t, unitPrice: true }); return; } if (si && !si.many && si.total != null) { push(done({ sec: sec, area: area, desc: si.desc, qty: si.qty, unit: si.unit, price: si.price, total: si.total, type: type, note: si.note }, t), ind); lastInd = ind; detail = si.desc; return; } R.scope.push(t); return; }
    inTrade = bul || ind > 0; if (part === 'lines' || sec || area || bul) {
      if (!bul && (CHATTER.test(t) || /[a-z]{2,}\.\s+[A-Z]/.test(t) && money(t).length !== 1 && (t.length > 90 || isNeg(t)))) { prose(x, t); return; }
      if (isNeg(t) && (!money(t).length || money(t).every(function(m){ return !m.v; }) || /[–—:(-]\s*(?:excluded|not included|n\.?i\.?c\b|not carried)|^(?:not|excl)\b/i.test(t)) && negLine(t)) return; if ((/^(?:(?:unit price|unit cost)\b|(?:each )?additional\b|extra\b)/i.test(t) || IFN.test(t)) && money(t).length === 1 && !RANGE.test(t) && parseItem(t, true).qty == null) { if (money(t)[0].per === '' && IFN.test(t)) { altItem(t, 'alt'); return; } R.alts.push({ kind: 'alt', t: t, amt: null, add: false, src: t, unitPrice: true }); return; } if (/^allowance/i.test(t) && money(t).length === 1) { altItem(t, 'allow'); return; }
      if (!money(t).length && DURRX.test(t) && /^(?:lead ?time|duration|schedule|timeline|completion|start|allow)\b/i.test(t)) { addTo(R.dur, t); return; }
      var it = parseItem(t, bul);
      if (it && it.many) { prose(x, t); return; }
      if (it && (it.total != null || it.price != null || it.range || it.tbd || it.incl || (it.qty != null && !detail))) { push(done({ sec: sec, area: area, desc: it.desc, qty: it.qty, unit: it.unit, price: it.price, total: it.total, type: type, incl: it.incl, note: it.note }, t), bul ? ind : 0); sideEx(R.lines[R.lines.length - 1], t); if (it.amb) R.lines[R.lines.length - 1].amb = true; lastInd = ind; itemBul = bul; detail = it.total != null ? it.desc : ''; return; }
      if (!bul && detail && detail === sec && !g0 && !money(t).length && !CHATTER.test(t) && !isNeg(t) && !ASSUME.test(t) && !fieldOf(t) && /[a-z]/.test(t)) { if (R.scope.__h !== detail) { R.scope.push(detail + ':'); R.scope.__h = detail; } sentences(t).forEach(function(z){ R.scope.push('- ' + z); }); return; }   /* '**Site prep: $5,400**' and the words under it */
      if (bul && detail && (ind > lastInd || detail === sec || !itemBul)) { if (R.scope[R.scope.length - 1] !== undefined && R.scope.__h === detail) R.scope.push('- ' + t); else { R.scope.push(detail + ':'); R.scope.push('- ' + t); R.scope.__h = detail; } return; }
      if (bul && (part === 'lines' || sec) && it) { push(done({ sec: sec, area: area, desc: t, qty: null, unit: '', price: null, total: null, type: type, note: '' }, t), ind); detail = ''; lastInd = ind; return; }
      if (bul && !sec && !area && part === '') { prose(x, t); return; }
    }
    prose(x, t);
  });
  /* 'Paint: $4,000 – excludes doors': the line stays as written, and what it leaves out stands under the exclusions too */
  function sideEx(l, t){ if (!l || !NEG.test(t)) return; s(t).split(/[;(),]\s*|\s+[–—-]\s+/).map(function(z){ return s(z.replace(/[).]+$/, '')); }).filter(function(z){ return z && NEG.test(z) && !money(z).length; }).forEach(function(z){ var tr = s(l.desc.split(/[;(,–—:]/)[0]); addTo(R.exc, (tr && tr.split(' ').length < 6 && flat(z).indexOf(flat(tr)) < 0 ? tr + ': ' : '') + z.replace(/^(?:excludes|excluding|excluded|excl\.?)\s+/i, '')); }); }
  function totRowPeek(t){ return !!(totalOf(t) || adderOf(t)); }
  function heading(x, t, lvl, i){
    t = s(t).replace(/\s*:$/, ''); var M = money(t), tt, hj = /^(.{3,40}?)\s*[:–—-]\s+(\S.{2,80})$/.exec(t), hp = hj && partName(hj[1]);
    if (M.length === 1 && !M[0].per && t.split(' ').length > 6 && /\b(?:comes to|total\w*|base (?:price|bid)|price for|bid for|broken down|adds? up to|works out to|is)\b/i.test(t) && nextMoney(i)) { total({ v: M[0].v, label: s(t.slice(0, M[0].i)).replace(/(?:\s*\b(?:comes to|is|of|at|to)\b|[\s:=≈~→.–—-])+$/i, ''), name: '', sub: false, kind: '' }); R.hd[i] = 1; sec = ''; part = 'lines'; tbl++; cols = null; return; }   /* 'Base price comes to $64,300, broken down like this:' */
    var th = /^(?:trade|division|section|category|room|area|phase|system)\s*:\s*(\S.{1,50})$/i.exec(t); if (th && !M.length) { R.hd[i] = 1; sec = s(th[1]); type = ''; detail = ''; part = 'lines'; pre = ''; tbl++; cols = null; return; }
    if (hp && hp.part === 'lines' && !M.length && !partName(hj[2], true) && !R.lines.length) { if (!R.fields.job) setField(x, 'job', hj[2]); else left(x, hj[2]); part = 'lines'; tbl++; cols = null; sec = ''; R.hd[i] = 1; return; }
    if (!M.length && t.split(' ').length <= 10 && /\b(?:not|exclu\w*|without|omit\w*|left out|nic|by others)\b|n['’]t\b/i.test(t.replace(/\([^)]*\)/g, ' '))) { part = 'exc'; pre = ''; cols = null; detail = ''; lastBul = false; lastList = null; sum = false; R.hd[i] = 1; return; }   /* any heading that says "not" */ if (lvl > 4 && !M.length && (CHATTER.test(t) || t.split(' ').length > 6 && !/\d/.test(t.split(' ')[0]) && lvl === 5 || t.split(' ').length > 9)) { left(x, t); return; } R.hd[i] = 1; lastSec = '';
    if (!R.lines.length && !sec && !M.length && part === '') { tt = /^(?:(?:construction |cost |detailed |preliminary |draft )*(?:estimate|proposal|bid|quote|takeoff(?: and estimate)?))\s*(?:for|[:–—-])\s*(\S.+)$/i.exec(t) || /^(\S.+?)\s*[:–—-]\s*(?:construction |cost |detailed |preliminary |draft )*(?:estimate|proposal|bid|quote|takeoff)(?: breakdown| summary)?$/i.exec(t); if (tt) { setField(x, 'job', tt[1]); return; } if (/^(?:(?:construction |cost |detailed |preliminary |draft )*(?:estimate|proposal|bid|quote))$/i.test(t)) return; if (lvl === 1 && !R.fields.job && !AREA.test(t) && !/^division\b/i.test(t)) { setField(x, 'job', t); return; } }
    sumHead = /summary|recap/i.test(t); t = s(t.replace(/^(?:\d{1,2}|[IVX]+|[A-Z])[.)]\s+(?=\S)/, '')); if (/^(?:takeoff|cost|price|material|quantity|scope|estimate|the|detailed|full|complete|my|our|and|&|\s)+$/i.test(t.replace(/\b(?:estimate|proposal|quote|bid|breakdown|pricing)\b/gi, ' '))) { sec = ''; part = 'lines'; tbl++; cols = null; return; } if (!R.lines.length && t.split(' ').length < 6) t = s(t.replace(/\s+(?:estimate|proposal|quote|bid)$/i, '')) || t; if (part !== 'lines' && part !== '' ) { part = ''; pre = ''; } cols = lvl === 3 && cols ? cols : null; type = ''; detail = '';
    var nm = M.length === 1 ? tidy(t.replace(M[0].raw, ' ')) : t; if (AREA.test(nm)) { area = nm; sec = ''; tbl++; if (M.length === 1) subOrLump(nm); return; }
    if (lvl <= 2 && area && lvl < secLvl) area = ''; sec = nm; secLvl = Math.min(secLvl, lvl);
    if (M.length === 1) subOrLump(nm); else if (M.length > 1) left(x, t);
    function subOrLump(n){ if (nextMoney(i)) R.subs.push({ v: M[0].v, label: n, name: n, at: -1, sec: sec, area: area, src: t }); else { push(done({ sec: sec, area: area, desc: n, qty: null, unit: '', price: null, total: M[0].v, type: '', note: '' }, t)); detail = sec || n; lastInd = 0; } }
  }
  var gN = 0;
  function row(x, cells, ne, raw, i){
    if (cells.every(function(c){ return !c || /^:?-{2,}:?$/.test(c); })) return;
    var C = colsOf(cells); if (C) { cols = C; R.hd[i] = 1; lastSec = ''; cols.rowNo = 0; if (C.ch) { if (!R.choice) R.choice = { cols: C.ch }; else C.ch = null; } var on1 = C.filter(function(c){ return c.k === 'desc'; })[0], pn = on1 && partName(on1.h, true); if (pn && pn.part === 'clar' && !C.some(function(c){ return /^(?:qty|price|total|mat|lab|ch)$/.test(c.k); })) { part = 'clar'; return; } if (part !== 'alt' && part !== 'allow') { if (/^(?:exc|inc|clar|mix|staff|scope|pay|dur|addn)$/.test(part) && !C.some(function(c){ return /^(?:qty|price|total|mat|lab|ch|exc|inc)$/.test(c.k); })) { return; } if (C.some(function(c){ return /^alternate/i.test(c.h); })) part = 'alt'; else if (C.some(function(c){ return /^allowance/i.test(c.h); })) part = 'allow'; else { if (part === 'scope') { sec = ''; type = ''; } if (sumHead) sum = true; part = 'lines'; tbl++; } } cols.unitName = C.some(function(c){ return c.k === 'price'; }); cols.one = !cols.unitName && C.some(function(c){ return c.k === 'qty'; }) && C.some(function(c){ return c.k === 'total' && !/total|amount|ext/i.test(c.h); }); return; }
    var ixOf = function(k){ return cols ? cols.map(function(c){ return c.k; }).indexOf(k) : -1; }, exT = ixOf('exc') >= 0 || ixOf('inc') >= 0, amtC = function(c){ return /^(?:price|total|mat|lab|equ|subc|ch)$/.test(c.k); };
    var isExRow = function(){   /* a table with its own column of what is in and what is not */
      var a = s(cells[ixOf('sec')] || ''), d = s(cells[ixOf('desc')] || ''), lab = d || a, tr = a || d, has = cells.some(function(c, j){ return amtC(cols[j] || {}) && amount(c).v != null; }), st = '', put = false;
      cells.forEach(function(c, j){ var k = (cols[j] || {}).k; if (k !== 'exc' && k !== 'inc' || !c) return; if (YES.test(c) || NO.test(c)) { if (lab) st = (k === 'inc') === YES.test(c) ? 'in' : 'out'; return; } if (NONE.test(c)) return; var nr = k === 'inc' && /^no\b[\s,:–—-]*(.*)$/i.exec(c); if (nr && lab) { addTo(R.exc, lab + (nr[1] ? ': ' + nr[1] : '')); put = true; return; } addTo(k === 'exc' ? R.exc : R.inc, (tr ? tr + ': ' : '') + c); put = true; });
      if (st === 'out') { addTo(R.exc, lab); if (has) { var l0 = rowLine(cells.map(function(c, j){ return /^(?:exc|inc)$/.test((cols[j] || {}).k) ? '' : c; }), cols, { sec: '', area: area, type: '' }, raw); R.alts.push({ kind: 'alt', t: lab, amt: l0.total, add: false, src: ne.join(' · ') }); } return true; }
      if (has) { cells = cells.map(function(c, j){ return /^(?:exc|inc)$/.test((cols[j] || {}).k) ? '' : c; }); ne = cells.filter(Boolean); return false; }
      if (st === 'in') addTo(R.inc, lab); else if (d && a) R.scope.push(a + ': ' + d); else if (lab && !put) R.left.push({ n: x.n, t: ne.join(' · ') });
      cells.forEach(function(c, j){ if (c && /^(?:note|x|area|n)$/.test((cols[j] || {}).k) && !/^[\d.#]+$/.test(c)) addTo(isNeg(c) ? R.exc : R.notes, (lab ? lab + ': ' : '') + c); }); return true; };
    if (exT && !cells.some(function(c, j){ return amtC(cols[j] || {}) && amount(c).v != null; })) { if (isExRow()) return; }
    if (ne.length === 2 && !money(ne[1]).length || ne.length === 2 && fieldOf(ne[0] + ': ' + ne[1])) { var f = fieldOf(ne[0].replace(/:$/, '') + ': ' + ne[1]); if (f) { setField(x, f.k, f.v); return; } var pp = partOf(ne[0], true); if (pp && !pp.rest && /^(?:exc|inc|clar|pay|dur|addn|mix)$/.test(pp.part)) { var kp = part; part = pp.part; (/^(?:pay|dur|addn)$/.test(pp.part) ? [ne[1]] : listSplit(ne[1])).forEach(function(z){ item(x, z, true); }); part = kp; return; } }
    if (/^(?:exc|inc|clar|mix|staff|pay|dur|addn)$/.test(part)) { if (/^(?:exc|inc)$/.test(part) && !cols && ne.length > 2 && !/^[\d.#]+$/.test(ne[0])) { ne.forEach(function(c){ item(x, c, true); }); lastBul = true; return; } item(x, ne.filter(function(c, j){ return !(j === 0 && /^[\d.#]+$/.test(c)); }).join(' – '), true); lastBul = true; return; }
    if (part === 'ie') part = 'lines';
    var nums = ne.filter(function(c){ return amount(c).v != null; }), first = ne.filter(function(c){ return /[a-z]/i.test(c) && amount(c).v == null; })[0] || '';
    if (first && nums.length && cols && cols.ch && /total/i.test(first)) { lastSec = ''; cols.ch.forEach(function(z, q){ cells.forEach(function(c, j){ var a = (cols[j] || {}).k === 'ch' && cols[j].ch === q ? amount(c) : null; if (!a || a.v == null) return; if (/sub-?total/i.test(first)) R.subs.push({ v: a.v, label: first + ', ' + z.name, name: '', at: R.lines.length, sec: sec, area: area, src: first, ch: q }); else total({ v: a.v, label: first + ', ' + z.name, name: '', kind: z.kind, ch: q }); }); }); var o3 = cells.filter(function(c, j){ return amount(c).v != null && (cols[j] || {}).k !== 'ch'; }); if (o3.length) addTo(R.staff, ne.join(' · ')); return; }
    if (first && nums.length) { var tj = cols && cells.length === cols.length ? cols.map(function(c){ return c.k; }).indexOf('total') : -1, lastN = tj >= 0 && cols.some(function(c){ return c.k === 'altc'; }) && amount(cells[tj]).v != null ? cells[tj] : nums[nums.length - 1], tt = first + ' ' + (/\$/.test(lastN) ? lastN : '$' + lastN.replace(/^\(|\)$/g, '')); if (/total|(?:direct|hard|raw|net) costs?|project price|tax|overhead|profit|o ?& ?p|mark-?\s?up|margin|fee|base bid|bid (?:price|amount)|contract (?:price|sum|amount)/i.test(first) && (nums.length === 1 || nums.length === 2 && /%/.test(ne.join(' '))|| /^(?:grand |sub-?|project )?total|\b(?:sub-?)?totals?\s*:?$|^(?:(?:direct|hard|raw|net|base|job|project|estimated|combined)\s+)+(?:costs?|price)\s*:?$/i.test(first)) && totRow(x, tt)) { lastSec = ''; var o2 = nums.slice(0, -1).filter(function(n){ return !/%/.test(n); }); if (o2.length) addTo(R.staff, ne.join(' · ')); return; } }
    if (first && !nums.length && adderOf(ne.join(' '))) { addTo(R.staff, ne.join(' ')); return; }
    if (exT && isExRow()) return;
    if (first && !nums.length && ne.length > 1 && ne.slice(1).every(function(c){ return isNeg(c) || NO.test(c) || UNITRX.test(c); }) && ne.slice(1).some(function(c){ return isNeg(c) || NO.test(c); })) { var ls = ne.filter(function(c){ return !UNITRX.test(c); }); addTo(R.exc, ls[0] + (/^(?:[❌✗✘✖❎⛔🚫]|no?$|excl)/i.test(ls[1]) ? '' : ' – ' + ls.slice(1).join(' '))); return; }
    if (/^(?:unit price|unit cost|(?:each )?additional|extra)\b/i.test(first) && nums.length === 1 && (amount(nums[0]).per || /^unit/i.test(first))) { R.alts.push({ kind: 'alt', t: ne.join(' '), amt: null, add: false, src: ne.join(' · '), unitPrice: true }); return; }
    var K = cols || guessCols(cells); if (!K) { left(x, ne.join(' · ')); return; }
    if (part === 'alt' || part === 'allow') { var al = rowLine(cells, K, { sec: '', area: area, type: '' }, raw), ds = [al.sec, al.desc].filter(Boolean).join(': '); R.alts.push({ kind: part, t: ds, amt: al.total != null ? al.total : null, add: false, src: ne.join(' · '), qty: al.qty, unit: al.unit, note: al.note }); if (al.note) addTo(R.staff, ds + ': ' + al.note); return; }
    if (part === 'scope' && !nums.length) { R.scope.push(ne.join(' – ')); return; }
    if (!cols && !nums.length && ne.length > 1 && !(part === 'lines')) { left(x, ne.join(' · ')); return; }
    if (!cols) { var gi = K.map(function(c){ return c.k; }).indexOf('n'), gv = gi >= 0 ? amount(cells[gi]).v : null; if (gv != null) { if (gv !== gN + 1) cells = cells.concat(['first number of the row: ' + cells[gi]]); gN = gv; } }
    var si = K.map(function(c){ return c.k; }).indexOf('sec'); if (si >= 0 && cells[si]) lastSec = clean(cells[si]);   /* a merged trade cell: the rows under it are that trade */
    var l = rowLine(cells, K, { sec: (si >= 0 && lastSec) || sec, area: area, type: type }, raw); if (l.neg && l.total == null && l.price == null && !(l.ch || []).length) { addTo(R.exc, [l.sec, l.desc].filter(function(z, q, A){ return z && A.indexOf(z) === q; }).join(': ') + (NO.test(l.neg) && !/by|n\.?i/i.test(l.neg) ? '' : ' – ' + l.neg)); return; }
    if (l.total === 0 && !l.price && NEG.test(l.desc)) { addTo(R.exc, l.desc); return; }
    (l.excs || []).forEach(function(z){ var tr = l.desc.split(' ').length < 7 ? l.desc : l.sec; exclOf(z).forEach(function(q){ addTo(R.exc, (tr ? tr + ': ' : '') + q); }); });
    sideEx(l, l.desc); if (K.amb || cols && cols.one) l.amb = l.qty != null && l.qty !== 1 && l.total != null; push(l);
  }
  delete R.scope.__h; return finish(R, text, L);
}
function rawSum(lines){ return r8(lines.reduce(function(a, l){ return a + (l.incl || l.total == null ? 0 : l.total); }, 0)); }
/* the text's own total to compare with: the one that names what the prices are, else the last one written */
function target(R, mode, pick){ var T = R.totals; if (R.choice) { var H = T.filter(function(t){ return t.ch != null; }); T = H.length ? H.filter(function(t){ return t.ch === pick; }) : T; } if (!T.length) return null; var k = T.filter(function(t){ return t.kind === (mode === 'sell' ? 'sell' : 'cost'); }), n = T.filter(function(t){ return !t.kind; }); var g = k.length ? k[k.length - 1] : n.length ? n[n.length - 1] : T[T.length - 1]; return g; }
function finish(R, text, L){
  /* two prices per line: is the column the unit's or the line's? The text's own total says it. The person picks the column. */
  if (R.choice) { var CL = R.lines.filter(function(l){ return l.ch; }), tv = function(q){ return R.totals.filter(function(t){ return t.ch === q || t.ch == null && (!R.choice.cols[q].kind || t.kind === R.choice.cols[q].kind || !t.kind); }).map(function(t){ return t.v; }); };
    if (!CL.length) R.choice = null; else { R.choice.cols.forEach(function(c, q){ var a = 0, b = 0; CL.forEach(function(l){ var v = l.ch[q] || 0; a += v; b += v * (l.qty == null ? 1 : l.qty); }); c.unit = !tv(q).some(function(v){ return near(v, a); }) && tv(q).some(function(v){ return near(v, b); }); }); var un = R.choice.cols.some(function(c){ return c.unit; });
      CL.forEach(function(l){ l.total = l.price = null; l.noPrice = true; if (un && l.qty != null) l.ch = l.ch.map(function(v){ return v == null ? v : r8(v * l.qty); }); }); R.choice.cols.forEach(function(c, q){ c.sum = r8(CL.reduce(function(a, l){ return a + (l.ch[q] || 0); }, 0)); }); } }
  /* a price with prices of its own under it is said once */
  for (var pi = 0; pi < R.lines.length; pi++) (function(i){
    var P0 = R.lines[i], K = []; if (P0.dead || P0.total == null) return; for (var j = i + 1; j < R.lines.length && R.lines[j].ind > P0.ind && R.lines[j].tbl === P0.tbl; j++) if (R.lines[j].total != null) K.push(R.lines[j]); if (!K.length || !K.some(function(k){ return k.total; })) return;
    var c = rawSum(K), all = rawSum(R.lines.filter(function(l){ return !l.dead; })), hit = function(v){ return R.totals.some(function(t){ return near(t.v, v); }) || R.subs.some(function(t){ return near(t.v, v); }); }, kinds = K.map(function(k){ var y = typeOf(k.desc.split(' ')[0]); return /^\w+(?: cost)?$/.test(k.desc) ? y : ''; });
    if (near(c, P0.total)) { if (kinds.every(Boolean) && kinds.filter(function(k, q){ return kinds.indexOf(k) === q; }).length === kinds.length) { P0.parts = {}; K.forEach(function(k, q){ P0.parts[kinds[q]] = k.total; k.dead = true; }); if (K.length === 1) { P0.type = kinds[0]; P0.parts = null; } } else { P0.dead = true; R.subs.push({ v: P0.total, label: P0.desc, name: P0.desc, at: -2, sum: c, ok: true, src: P0.src }); K.forEach(function(k){ k.sec = k.sec && k.sec !== P0.sec ? k.sec : P0.desc; }); } }
    else if (hit(all - c) && !hit(all)) { K.forEach(function(k){ k.dead = true; }); P0.note = [P0.note, 'under it in the text: ' + K.map(function(k){ return k.src || k.desc + ' ' + k.total; }).join(' · ')].filter(Boolean).join(' · '); }
    else R.warns.push('“' + P0.desc + '” has a price of ' + P0.total.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) + ' and the lines under it add to ' + c.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) + '. Both are counted: remove one if they are the same work.');
  })(pi);
  R.lines = R.lines.filter(function(l){ return !l.dead; });
  /* a trade's own price over bullets that have none: the price is the trade's, the bullets are its scope */
  R.subs = R.subs.filter(function(x){ if (x.at !== -1) return true; var n = flat(x.name), LL = R.lines.filter(function(l){ return n && (flat(l.sec) === n || !l.sec && flat(l.area) === n); }); if (!LL.length || LL.some(function(l){ return l.total != null || l.price != null || l.ch; })) { var one = LL.length === 1 ? LL[0] : null; if (one && one.total != null && !near(one.total, x.v) && !numbersIn(one.src || '')[String(one.total)]) { one.note = [one.note, 'the text: ' + s(one.src)].filter(Boolean).join(' · '); one.price = null; one.qty = null; one.unit = ''; one.total = x.v; delete one.off; } return true; }
    var at = R.lines.indexOf(LL[0]); R.lines.splice(at, 0, Object.assign(done({ sec: x.sec === x.name ? x.name : x.sec, area: x.area, desc: x.name, qty: null, unit: '', price: null, total: x.v, type: '', note: '' }, x.src), { tbl: LL[0].tbl, ind: 0 })); R.scope.push(x.name + ':'); LL.forEach(function(l){ R.scope.push('- ' + (l.src || l.desc)); }); R.lines = R.lines.filter(function(l){ return LL.indexOf(l) < 0; }); return false; });
  /* a "price" column that can be the unit's or the line's: the reading that meets the text's own total wins; else it is said on the line */
  var A = R.lines.filter(function(l){ return l.amb; }); if (A.length) { var tt = R.totals.map(function(t){ return t.v; }).concat(R.subs.map(function(x){ return x.v; })), asT = rawSum(R.lines), asU = r8(asT + A.reduce(function(a, l){ return a + l.total * l.qty - l.total; }, 0)), hitT = tt.some(function(v){ return near(v, asT); }), hitU = tt.some(function(v){ return near(v, asU); });
    A.forEach(function(l){ if (hitU && !hitT) { l.price = l.total; l.total = r8(l.price * l.qty); l.lump = false; } else if (!hitT) l.ask = 'The text does not say if this is the unit price or the line total. Taken as the line total.'; delete l.amb; }); }
  /* a second table that repeats the amounts of the first (a summary by trade) is not counted twice */
  var ids = R.lines.map(function(l){ return l.tbl; }).filter(function(v, i, a){ return v != null && a.indexOf(v) === i; });
  if (ids.length > 1) ids.forEach(function(id){ var T = R.lines.filter(function(l){ return l.tbl === id && !l.dead; }), O = R.lines.filter(function(l){ return l.tbl !== id && !l.dead; }); if (T.length < 2 && !(T[0] && T[0].sum) || !O.length || O.length < T.length) return;
    var by = {}; O.forEach(function(l){ [l.sec, l.area, l.type === 'material' ? 'materials' : l.type].forEach(function(k){ k = flat(k).replace(/^(?:division )?\d+ /, ''); if (k) by[k] = (by[k] || 0) + (l.total || 0); }); });
    var m = T.filter(function(l){ var k = flat(l.desc).replace(/^(?:division )?\d+ /, ''); return l.total != null && by[k] != null && near(by[k], l.total); }).length, a = rawSum(T), b = rawSum(O);
    if ((m >= T.length * 0.6 && m > 0) || (T.every(function(l){ return l.sum; }) && near(a, b))) T.forEach(function(l){ l.dead = true; R.twice.push(l.desc + (l.total != null ? ' ' + l.total : '')); }); });
  R.lines = R.lines.filter(function(l){ return !l.dead; });
  /* a named subtotal that no line stands behind is itself the price of that trade */
  R.subs = R.subs.filter(function(x){ if (x.at === -2 || x.ch != null) return true; var n = flat(x.name), L = R.lines.filter(function(l){ var wd = function(v){ return (' ' + flat(v) + ' ').indexOf(' ' + n + ' ') >= 0; }; return !n || wd(l.sec) || wd(l.area) || (l.type && n.indexOf(l.type) === 0); }), since = x.at > 0; if (n && !L.length && !since) { R.lines.push(done({ sec: '', area: '', desc: x.name, qty: null, unit: '', price: null, total: x.v, type: '', note: '' }, x.src)); return false; } x.sum = L.length ? rawSum(L) : null; return true; });
  var from = 0; R.subs.forEach(function(x){ if (x.at === -2) return; if (x.ch != null) { x.ok = true; return; } if (x.at > 0) { var run = rawSum(R.lines.slice(from, x.at)), all = rawSum(R.lines.slice(0, x.at)); x.ok = near(run, x.v) || near(all, x.v) || (x.sum != null && near(x.sum, x.v)); if (x.sum == null) x.sum = run; from = x.at; } else x.ok = x.sum != null && near(x.sum, x.v); });
  R.subs.forEach(function(x, i){ var y = R.subs[i + 1], n = x.at > 0 ? rawSum(R.lines.slice(0, x.at)) : null; if (!x.ok && y && !y.ok && y.at === x.at && n != null && near(x.v + y.v, n)) x.ok = y.ok = true; });
  /* alternates and allowances that sat among the priced lines: out of the total, unless the text's own total has them in */
  var keep = [], out = []; R.lines.forEach(function(l){ var k = ALTRX.test(l.desc) || /^(?:alternates?|options?)$/i.test(l.sec) ? 'alt' : ALLOW.test(l.desc) || /^allowances?$/i.test(l.sec) ? 'allow' : ''; if (k && l.total != null) out.push({ k: k, l: l }); else keep.push(l); });
  if (out.length) { var tg = R.totals.map(function(t){ return t.v; }), ad = R.adders.reduce(function(a, x){ return a + (x.v || 0); }, 0), base = rawSum(keep), hit = function(v){ return tg.some(function(t){ return near(t, v) || near(t, v + ad); }); }, al = out.filter(function(z){ return z.k === 'allow'; }), sa = rawSum(al.map(function(z){ return z.l; })), sAll = rawSum(out.map(function(z){ return z.l; })), inAl = !hit(base) && hit(base + sa) && al.length > 0, inAll = !hit(base) && !inAl && hit(base + sAll);
    out.forEach(function(z){ var on = inAll || (inAl && z.k === 'allow'); R.alts.push({ kind: z.k, t: z.l.desc, amt: z.l.total, add: on, inTotal: on, src: z.l.src, line: z.l, qty: z.l.qty, unit: z.l.unit }); }); R.lines = keep; }
  /* allowances written as sentences: the text's own total says whether it has them in */
  var AW = R.alts.filter(function(a){ return a.kind === 'allow' && a.amt != null && !a.add && !a.inTotal; }), AS = AW.reduce(function(a, x){ return a + x.amt; }, 0), LS0 = rawSum(R.lines), AD0 = R.adders.reduce(function(a, x){ return a + (x.v || 0); }, 0);
  if (AW.length && R.lines.length && R.totals.some(function(t){ return near(t.v, LS0 + AS) || near(t.v, LS0 + AS + AD0); }) && !R.totals.some(function(t){ return near(t.v, LS0) || near(t.v, LS0 + AD0); })) { AW.forEach(function(a){ a.add = a.inTotal = true; }); R.subs.forEach(function(x){ if (!x.ok && AW.some(function(){ return near(x.sum + AS, x.v); })) x.ok = true; }); }
  if (!R.lines.length && R.totals.length && !R.alts.some(function(a){ return a.add; })) { var lt = target(R, 'sell'); R.lumpOnly = true; R.lines.push(done({ sec: '', area: '', desc: 'All work in the scope', qty: 1, unit: 'LS', price: null, total: lt.v, type: '', note: '' }, lt.label + ' ' + lt.v)); }
  /* '1 Grade pad', '2 Slab', '3 Steel': the counters of a PDF's rows are not part of the words */
  var cn = R.lines.map(function(l){ var m = /^(\d{1,3})\s+(?=\S)/.exec(l.desc); return m ? +m[1] : 0; }); if (cn.length > 2 && (R.counted = cn.every(function(v, i){ return v === cn[0] + i && v; }))) R.lines.forEach(function(l){ l.desc = l.desc.replace(/^\d{1,3}\s+/, ''); l.desc = l.desc.charAt(0).toUpperCase() + l.desc.slice(1); });
  R.lines.forEach(function(l){ if (/^[\d .–-]+$/.test(l.sec)) l.sec = ''; });   /* a cost code alone is no trade */
  R.lines.forEach(function(l){ (l.alts || []).forEach(function(a){ R.alts.push({ kind: 'alt', t: a.h + ' – ' + l.desc, amt: a.v, add: false, src: l.src }); }); delete l.alts; });
  /* 'Drywall at 2.85 a foot': a price without its $ in the words is taken out of them (it stands in its own box) */
  R.lines.forEach(function(l){ var V = [l.price, l.total].concat(l.ch || []).filter(function(v){ return v != null && Math.abs(v) > 0; }).map(Math.abs); if (!V.length) return; var d = l.desc.replace(new RegExp('\\s*[,(]?\\s*(?:@|=|\\bat\\b|\\bfor\\b)\\s*\\$?(' + NUM + ')\\s?(k\\b)?(?:\\s*(?:\\/|per\\b|a\\b)\\s*(?:' + UNIT + '|foot|yard|sheet|piece)(?![a-z]))?(?:\\s*each\\b)?\\)?', 'gi'), function(m, n, k){ return V.some(function(v){ return near(v, val(n, k)); }) ? '' : m; }); d = tidy(d); if (d.replace(/[^a-z]/gi, '').length > 2) l.desc = d; });
  /* what the customer must not see leaves the line's words (kept beside the line for the staff) */
  R.lines.forEach(function(l){ if (l.area && flat(l.desc).indexOf(flat(l.area)) < 0) l.desc = l.area + ': ' + l.desc; l.desc = l.desc.replace(/\s*[(\[]([^()\[\]]*)[)\]]/g, function(m, g){ if (staffOnly(g)) { l.note = [l.note, g].filter(Boolean).join(' · '); return ''; } return m; }); if (staffOnly(l.desc)) l.staffWord = true; });
  R.lines = R.lines.map(function(l){ if (/\bwaste\b/i.test(l.desc + ' ' + l.note)) l.waste = true; return l; });
  if (!R.prices) R.hint = /\b(?:our costs?|direct costs?|cost only|no (?:margin|mark-?up)|before (?:margin|mark-?up|o&p)|(?:margin|mark-?up)s? (?:is |are )?not (?:included|added)|excludes? (?:mark-?up|margin|overhead))\b/i.test(text) ? 'cost' : /\b(?:sell(?:ing)? prices?|(?:suggested|selling|recommended|asking) price|price to (?:the )?(?:customer|client|owner|gc)|(?:includes?|including|with) (?:our )?(?:overhead|o ?& ?p|mark-?up|margin|profit)|customer price)\b/i.test(text) ? 'sell' : '';
  if (R.taxIn == null) { if (/\b(?:sales )?tax (?:is |was )?(?:already )?included\b|\b(?:incl(?:udes?|uding|\.)?|with) (?:all )?(?:sales )?tax\b/i.test(text)) R.taxIn = true; else if (/\b(?:before|excluding|plus|without|no) (?:sales )?tax\b|\btax (?:is )?not included\b/i.test(text)) R.taxIn = false; }
  ['inc', 'exc', 'notes', 'staff', 'pay', 'dur', 'addn', 'scope'].forEach(function(k){ R[k] = R[k].map(function(t){ return s(t); }).filter(Boolean); });
  R.alts.forEach(function(a){ var h = numbersIn(a.t + ' ' + (a.note || '')); if (a.amt != null) h[String(Math.abs(a.amt))] = 1; if (!a.note && Object.keys(numbersIn(s(a.src).replace(/^\s*(?:\d{1,3}|[A-Z])[.)]\s+/, ''))).some(function(k){ return !h[k] && !h[String(+k * 1000)]; })) a.note = 'in the text: ' + s(a.src); });
  if (L) net(R, L);
  return R;
}
/* THE NET: every line of the text is held against what came out. A number, or the words of a whole line, that is not on the page goes to
   "Not placed yet", so the page can say "everything is here" only when it is. */
function shown(R){
  var W = [], N = {}, p = function(v){ if (v != null) N[String(Math.abs(v))] = 1; };
  ['scope', 'inc', 'exc', 'notes', 'staff', 'pay', 'dur', 'addn', 'twice', 'warns'].forEach(function(k){ W = W.concat(R[k]); }); Object.keys(R.fields).forEach(function(k){ W.push(R.fields[k]); });
  R.lines.forEach(function(l){ W.push(l.sec, l.area, l.desc, l.unit, l.note, l.type); [l.qty, l.price, l.total, l.off].concat(l.ch || []).forEach(p); Object.keys(l.parts || {}).forEach(function(k){ W.push(k); p(l.parts[k]); }); });
  R.alts.forEach(function(a){ W.push(a.t, a.note); p(a.amt); }); R.adders.concat(R.totals, R.subs).forEach(function(x){ W.push(x.label); p(x.v); }); R.left.forEach(function(x){ W.push(x.t); }); if (R.choice) R.choice.cols.forEach(function(c){ W.push(c.name); });
  var t = W.filter(Boolean).join(' \n '), n = numbersIn(t); Object.keys(N).forEach(function(k){ n[k] = 1; }); return { t: low(t), n: n };
}
function net(R, L){
  var S = shown(R); L.forEach(function(x, i){
    var c = clean(x.raw.replace(/^\s*\|/, '').replace(/[|\t]+/g, ' ')); if (!/[a-z0-9]/i.test(c) || /^```/.test(x.raw.trim())) return; if (R.how === 'layout' && LAY.test(c)) return; if (R.how === 'layout' && LH.some(function(k){ return c.indexOf(k[1]) === 0; }) && !/\d/.test(c)) return;
    var idx = /^\s*\|?\s*\d{1,3}\s*[|\t]/.test(x.raw); if (idx || R.counted) c = c.replace(/^\s*\d{1,3}\s+/, '');
    var b = idx ? c : c.replace(/^\W*(?:\d{1,3}\s*[.)]|#?\d{1,3}(?=\s+[A-Za-z]))\s*/, function(m){ return /^\s*\|?\s*\d+\s*[|\t]/.test(x.raw) || /[.)]\s*$/.test(m) ? '' : m; }), num = Object.keys(numbersIn(b)).filter(function(k){ return (+k || !/[|\t]/.test(x.raw)) && !S.n[k] && !S.n[String(+k * 1000)] && !S.n[String(+k * 1e6)]; });
    var w = R.hd[i] ? [] : (low(b).match(/[a-z]{4,}/g) || []).filter(function(z){ return !/^(?:price|does|includes?|included|including|excludes?|excluded|this|that|with|note|please|estimate|proposal|pricing|have|will|from|following)$/.test(z); }), gone = w.filter(function(z){ return S.t.indexOf(z) < 0; });
    if (/total/i.test(c)) num = num.filter(function(k){ return !new RegExp('\\b' + k + '(?:\\.0+)?\\s?%').test(c); });
    if (R.hd[i] && num.length && /^\W*(?:division |section |phase )?\d/i.test(b) && num.length === 1 && +num[0] < 100) return;   /* the number of a heading */
    if (num.length || (gone.length > 1 && gone.length * 2 > w.length)) R.left.push({ n: i, t: c, net: true }); });
  R.left.sort(function(a, z){ return (a.n || 0) - (z.n || 0); });
}
return { read: read, layoutText: layoutText, csv: csv, flat: flat, amount: amount, staffOnly: staffOnly, secret: secret, chatter: function(t){ return CHATTER.test(s(t)); }, money: money, target: target, rawSum: rawSum, isNeg: isNeg, exLike: exLike, exclOf: exclOf, looksCsv: looksCsv, numbersIn: numbersIn, parseItem: parseItem, isoDate: isoDate, unitOf: unitOf, done: done, addTo: addTo };
});
