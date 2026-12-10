/* ============================================================================
   GrayCo — A SUB'S PRICE TYPED STRAIGHT INTO AN E-MAIL.   netlify/functions/_lib/mailquote.js   (patch MAILQUOTE, owner 12/3)

   Owner (12/3): "also be able to read basic emails quote when they just type things in like this" — a sub's bid typed into the
   e-mail body (no PDF), e.g.
       Unit A 8 Units Per Building
       Cabinets and Installation: $41400
       White Shaker w/ Pressed Wood Box Construction
       Granite Tops: $32,956
       Black Pearl
       Total Per Building: $74,356
       <name> / <company> / (xxx)xxx-xxxx

   read(text, opt) → what the e-mail says, never a guess:
     · items     — every priced line ("<label>: $x", "<label> - $x", "$x <label>", "Labor $8k / Material $4,250", tab / column tables), with the
                   plain lines under it as its scope ("White Shaker…", "Black Pearl", "4\" Splash"); its trade from its words (cabinets →
                   Cabinets, granite / quartz tops → Countertops …; the CRM's trade names)
     · total     — a STATED total ("Total", "Total per building", "Grand total", "Lump sum", "Base bid", "Our price is …", "Precio total")
                   wins; none → the items added up (totalSource 'summed'); a stated total that is not what the items add to is kept and
                   flagged ("items add to $X")
     · basis     — "per building", "per unit", "per SF", "per house", "each" … as written, and the counts found ("Unit A 8 Units Per
                   Building") — shown, NEVER multiplied (plans and quantities are never guessed)
     · exclusions / inclusions / alternates (Alt, Add, Deduct, Option) / notes — kept apart
     · bidder    — the signature block (name, company, phone), used when the sender is a generic mailbox; GrayCo staff never
     · check     — "❓ check amount": nothing that reads as money, only bare numbers, or a number that could be a phone / zip / date.
                   Phone numbers, zip codes, dates, years and counts are never read as money.
   Quoted reply history ("On … wrote:", "-----Original Message-----", Outlook "From: … Sent:") is cut off; a forwarded wrapper is unwrapped.
   patch MAILQUOTE2 (owner 12/10: "$166,460 summed" read from a signature — the street, the Google-Maps links, the zip, the phone's URL
   form): the signature block ("--", "Sent from my…", a sign-off line with no $ price after it) and every contact line (links, mailto / tel,
   phones, e-mails, street addresses, "City, ST 12345", zips — _lib/mailnoise.js) are never read for money; a number written without $
   (no commas / cents / "k" / "dollars") counts only on a line that clearly prices something ("Labor: 4500", "Price: 18500", "Drywall -
   9800") — never summed from a bare line. Nothing real → no amount ("Amount not found — check the attachment"); the attached file is
   then read by the document reader (_lib/emailbidread.js). No price is ever made up.

   view(x) → the e-mailed bid record (gc_sub_bids_email item) read at LOAD time (bids already stored read the same way; nothing is written)
             with GrayCo's own corrections on top (x.quoteEdit: amount / basis / trade, per trade row too — every change logged who / when).
   rows(x) → one row per trade when the items clearly belong to different trades (all priced, the items add up to the total), else one.
   edit(x, changes, by) → applies a staff correction to the record (the caller saves it). Pure — no I/O, no network.
   ========================================================================== */
'use strict';

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r2(n){ return Math.round(n * 100) / 100; }
function usd(n){ if (n == null || !isFinite(n)) return ''; const v = r2(Number(n)); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function clip(t, n){ t = s(t).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

/* ── trades (named as the CRM / bid-site trade list) ─────────────────────── */
const TRADE_WORDS = [
  [/\b(granite|quartz|marble|quartzite|solid[- ]surface|counter ?tops?|countertops?|(?:granite|quartz|stone|laminate|marble) tops?|tops?\b(?=.*\b(?:granite|quartz|stone|laminate)\b)|^tops?\b)/i, 'Countertops'],
  [/\b(cabinets?|cabinetry|vanit(?:y|ies)|millwork|casework)\b/i, 'Cabinets'],
  [/\b(drywall|sheetrock|gypsum|hang(?:ing)? (?:and|&) finish|tape (?:and|&) float)\b/i, 'Drywall'],
  [/\b(paint(?:ing|ers?)?|coatings?|stain(?:ing)?)\b/i, 'Paint'],
  [/\b(roof(?:ing|s)?|shingles?|tpo|epdm|re-?roof)\b/i, 'Roofing'],
  [/\b(electric(?:al)?|wiring|panel upgrade|light fixtures?|lighting)\b/i, 'Electrical'],
  [/\b(plumbing|plumber|water heaters?|rough[- ]?in plumbing|sewer)\b/i, 'Plumbing'],
  [/\b(hvac|heating|air condition(?:ing|er)?|ductwork|ducts?|furnaces?|condensers?|mini[- ]splits?|mechanical)\b/i, 'HVAC'],
  [/\b(tile|tiling|backsplash tile|shower tile)\b/i, 'Tile'],
  [/\b(flooring|floors?|carpet|lvp|vinyl plank|hardwood|laminate floor(?:ing)?|vct)\b/i, 'Flooring'],
  [/\b(concrete|flatwork|slabs?|footings?|foundations?|sidewalks?|driveways?)\b/i, 'Concrete'],
  [/\b(framing|carpentry|framers?|trusses)\b/i, 'Framing'],
  [/\b(trim(?:work)?|finish carpentry|baseboards?|crown molding)\b/i, 'Trim'],
  [/\b(insulation|insulate|spray foam|batts?|blown[- ]in)\b/i, 'Insulation'],
  [/\b(siding|soffits?|fascia|hardie)\b/i, 'Siding'],
  [/\b(gutters?|downspouts?)\b/i, 'Gutters'],
  [/\b(windows?|doors?|glass|glazing|storefronts?)\b/i, 'Windows & Doors'],
  [/\b(masonry|brick|stone veneer|cmu|block wall)\b/i, 'Masonry'],
  [/\b(demo|demolition|tear[- ]?out)\b/i, 'Demolition'],
  [/\b(landscap(?:e|ing)|irrigation|sod|grass seed)\b/i, 'Landscaping'],
  [/\b(clean(?:ing|[- ]up)?|final clean)\b/i, 'Cleaning'],
  [/\b(appliances?)\b/i, 'Appliances'],
  [/\b(fenc(?:e|ing))\b/i, 'Fencing'],
  [/\b(fire sprinklers?|fire protection|fire suppression)\b/i, 'Fire protection'],
  [/\b(ceilings?|acoustical|act grid)\b/i, 'Ceilings'],
  [/\b(sitework|site work|grading|excavat(?:ion|ing)|earthwork)\b/i, 'Sitework'],
  [/\b(gutter|seamless)\b/i, 'Gutters'],
  [/\b(mitigation|water extraction|dry[- ]?out)\b/i, 'Mitigation'],
  [/\b(abatement|asbestos|mold remediation)\b/i, 'Abatement'],
  [/\b(yeso|tablaroca)\b/i, 'Drywall'], [/\b(pintura)\b/i, 'Paint'], [/\b(techo|techos)\b/i, 'Roofing'], [/\b(gabinetes?)\b/i, 'Cabinets'], [/\b(encimeras?|granito|cuarzo)\b/i, 'Countertops']
];
function tradeOf(t){
  t = s(t); if (!t) return '';
  let best = null;
  TRADE_WORDS.forEach(function(p){ const m = p[0].exec(t); if (m && (!best || m.index < best.i)) best = { i: m.index, t: p[1] }; });
  return best ? best.t : '';
}

/* ── cleaning the body: forwarded wrappers, quoted history, the staff note ── */
const DISCLAIMER = /\n[^\n]*(?:confidential(?:ity)?\s+(?:notice|information|communication)|this\s+e-?mail(?:\s+message)?(?:\s+and\s+any\s+(?:files|attachments))?\s+(?:is|are|may\s+contain|contains)|intended\s+(?:solely|only)\s+for|if\s+you\s+(?:are\s+not|have\s+received\s+this)|privileged\s+and\s+confidential|disclaimer\s*:)[\s\S]*$/i;
const FWD_MARK = /(?:^|\n)[ \t>]*(?:-{2,}\s*(?:Forwarded message|Mensaje reenviado)\s*-{2,}|Begin forwarded message:)[^\n]*/i;
const HDR = /^[ \t>]*\*?(From|Sent|Date|To|Cc|Subject|Reply-To|De|Enviado|Fecha|Para|Asunto)\s*:\*?\s*(.*)$/i;
function unwrap(t){
  /* a forwarded wrapper still in the text (a sub forwarding their own earlier e-mail): read the forwarded body, unless the
     part above it carries the prices */
  const mk = FWD_MARK.exec(t); if (!mk) return t;
  const above = t.slice(0, mk.index), lines = t.slice(mk.index + mk[0].length).split('\n');
  let i = 0; while (i < lines.length && !s(lines[i])) i++;
  let n = 0; for (; i < lines.length; i++) { const L = lines[i]; if (!s(L)) { if (n) break; continue; } if (HDR.test(L)) n++; else if (n && /^\s/.test(L)) continue; else break; }
  const below = lines.slice(i).join('\n');
  return moneyCount(above) && !moneyCount(below) ? above : below + (moneyCount(below) ? '' : '\n' + above);
}
function moneyCount(t){ return (s(t).match(/\$\s?\d/g) || []).length; }
function cutHistory(t){
  const cuts = [
    /\n[ \t]*On [^\n]{4,200}(?:\n[^\n]{0,120})?\bwrote:[ \t]*(?:\n|$)/i,
    /\n[ \t]*El [^\n]{4,200}(?:\n[^\n]{0,120})?\bescribi[oó]:[ \t]*(?:\n|$)/i,
    /\n[ \t]*-{2,}\s*Original Message\s*-{2,}/i,
    /\n[ \t]*_{8,}[ \t]*\n[ \t]*\*?From:/i,
    /\n[ \t]*\*?From:\*?[^\n]+\n[ \t]*\*?(?:Sent|Date):\*?[^\n]+\n/i,
    /\n[ \t]*>/
  ];
  let at = t.length;
  cuts.forEach(function(re){ const m = re.exec(t); if (m && m.index > 0 && m.index < at) at = m.index; });
  return t.slice(0, at);
}
function clean(text){
  let t = s(text).replace(/\r\n?/g, '\n').replace(/[   ]/g, ' ').replace(/[‒–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\*\*?([^*\n]+)\*\*?/g, '$1');
  t = t.replace(/\n\[Forwarded by [^\]\n]*\][\s\S]*$/, '');   /* bid-inbox's staff-note trailer (unforward) — never the bid */
  t = unwrap('\n' + t);
  t = cutHistory('\n' + t);
  t = t.replace(/\n[ \t]*(?:Sent from my (?:iPhone|iPad|Galaxy|Android|phone)[^\n]*|Get Outlook for [^\n]*|Enviado desde mi [^\n]*)/gi, '\n');
  t = t.replace(DISCLAIMER, '');
  /* a GrayCo person's own signature under a forwarded bid (no prices in it) is not the bidder's */
  const paras = t.replace(/[ \t]+\n/g, '\n').split(/\n\s*\n/);
  while (paras.length > 1 && /gray\s?co/i.test(paras[paras.length - 1]) && !/\$\s?\d/.test(paras[paras.length - 1])) paras.pop();
  return paras.join('\n\n').replace(/^\n+/, '').trim();
}

/* ── money on one line ───────────────────────────────────────────────────── */
const PHONE = /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const DATE = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:,?\s+\d{4})?\b|\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi;
const ZIP = /\b(?:[A-Z]{2}|Tennessee|Mississippi|Arkansas|Alabama|Georgia|Texas|Kentucky)\s+\d{5}(?:-\d{4})?\b/g;
const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Za-z][A-Za-z.]*(?:\s+[A-Za-z][A-Za-z.]*)?\s+(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|ct|court|way|pkwy|parkway|hwy|highway|cv|cove|pl|place|cir|circle|trl|trail)\b\.?/gi;
const IDS = /\b(?:po|p\.o\.|job|project|proj|bid|quote|invoice|inv|ref|order|lic(?:ense)?|acct|account|suite|ste|apt|bldg|lot|phase|sale|sales|proposal|estimate|est)\s*(?:#|no\.|number)\s*:?\s*[a-z]{0,3}-?\d[\w-]*|\b(?:po|p\.o\.|lic(?:ense)?|ref)\s+[a-z]{1,3}-?\d[\w-]*|#\s*[a-z]{0,3}\d[\w-]*/gi;
/* a number followed by one of these is a count / size, never money */
const QTY_AFTER = /^\s*(?:-\s*)?(?:%|"|'|x\b|units?\b|buildings?\b|bldgs?\b|houses?\b|homes?\b|lots?\b|apartments?\b|apts?\b|floors?\b|stor(?:y|ies)\b|kitchens?\b|baths?\b|bathrooms?\b|doors?\b|windows?\b|rooms?\b|sf\b|sq\.?\s?ft\b|square\b|lf\b|linear\b|ft\b|feet\b|foot\b|inch(?:es)?\b|in\.|mm\b|cm\b|yards?\b|yd\b|cy\b|sy\b|squares?\b|sqs?\b|ea\b|pcs?\b|pieces?\b|sheets?\b|bundles?\b|boxes?\b|gallons?\b|gal\b|lbs?\b|pounds?\b|tons?\b|gauge\b|ga\b|mil\b|oz\b|days?\b|weeks?\b|wks?\b|months?\b|years?\b|yrs?\b|hours?\b|hrs?\b|minutes?\b|mins?\b|men\b|guys\b|workers\b|people\b|crews?\b|coats?\b|layers?\b|amps?\b|volts?\b|tons?\b|btu\b|seer\b|psi\b|cfm\b|watts?\b|w\b|v\b|a\b|ton\b|panels?\b|fixtures?\b|outlets?\b|sinks?\b|bowls?\b|toilets?\b|tubs?\b|showers?\b|stairs?\b|steps?\b|sides?\b|walls?\b|times?\b|percent\b|per\s+(?:building|unit|house|bldg)\b(?!\s*:)|wide\b|tall\b|long\b|deep\b|thick\b|high\b|o\.?c\.?\b|on center\b|\/\s*\d)/i;
const MONEY_AFTER = /^\s*(?:dollars?|usd|dlls?|d[oó]lares)\b/i;
function scrub(L){
  /* phone numbers, dates, zip codes, street numbers, PO / job / license numbers: blanked out (same length), never money */
  const blank = function(m){ return m.replace(/[^\s]/g, ' '); };
  return L.replace(PHONE, function(m){ return /\$/.test(m) || /,\d{3}/.test(m) ? m : blank(m); }).replace(DATE, blank).replace(ZIP, blank).replace(STREET, blank)
    .replace(IDS, function(m){ return /\$/.test(m) ? m : blank(m); });
}
/* every amount on a line: { at, end, value, strong } (strong = written with $, commas, cents, "k" or "dollars") */
function moneyIn(L){
  const out = [], sc = scrub(L);
  const re = /(\$\s*)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?![\d,])(\s*[kK](?![a-zA-Z]))?/g;
  let m;
  while ((m = re.exec(sc))) {
    const dollar = !!m[1], whole = m[2], cents = m[3] || '', k = !!m[4];
    const before = sc.slice(Math.max(0, m.index - 2), m.index), after = sc.slice(m.index + m[0].length);
    if (/[A-Za-z0-9#\/.-]$/.test(before) && !dollar && !/[\s(:=]$/.test(before)) continue;   /* part of a word / code / ratio: "50/50", "R-13", "A1" */
    if (!dollar && /^\s*\/\s*\d/.test(after)) continue;   /* 50/50 */
    if (!dollar && /\/\s*$/.test(before)) continue;
    let v = parseFloat(whole.replace(/,/g, '') + cents); if (!isFinite(v)) continue;
    if (k) v = v * 1000;
    const dollars = MONEY_AFTER.test(after);
    if (!dollar && !k && !dollars && QTY_AFTER.test(after)) continue;   /* 8 units, 4" splash, 30 days, 2 coats */
    if (!dollar && !k && !dollars && !/,/.test(whole) && v >= 1900 && v <= 2100 && !cents) continue;   /* a year */
    if (!dollar && !k && !dollars && !cents && !/,/.test(whole) && v < 100) continue;   /* small bare numbers are counts */
    if (v <= 0 || v >= 1e9) continue;
    out.push({ at: m.index, end: m.index + m[0].length, value: r2(v), strong: dollar || k || dollars || /,/.test(whole) || !!cents, dollar: dollar });
  }
  return out;
}

/* ── what a priced line is ───────────────────────────────────────────────── */
const SUBTOTAL = /\bsub-?\s?total\b/i;
const TOTAL = /\b(?:grand\s+total|total(?:\s+(?:price|cost|bid|amount|contract|per\b[^:$]*|for\b[^:$]*|del\s+\w+|general))?|lump\s*sum|base\s+bid|bid\s+(?:price|amount|total)|our\s+(?:price|bid|number|quote|total|cost|proposal)|my\s+(?:price|bid|number|quote)|the\s+(?:price|bid|total)\s+(?:is|will be|would be)|we\s+can\s+do\s+(?:it|this|the\s+job)\s+for|price\s+(?:is|will be|would be|for\s+(?:the|this|all))|precio(?:\s+total)?|monto\s+total|costo\s+total|contract\s+(?:price|sum|amount)|net\s+price|bid\s*:|^\s*(?:price|bid|quote|amount|total)\s*:?\s*$)/i;
const ALT = /^\s*(?:[-*•]\s*)?(?:alt(?:ernate)?\b\.?\s*#?\s*\d*|option(?:al)?\b|add(?:\s+alt(?:ernate)?)?\b|deduct\b|credit\b|upgrade\b|voluntary\s+alt|if you want|to add\b|opci[oó]n\b|adicional\b)/i;
const ALT_IN = /\b(?:add\s+alt(?:ernate)?|deduct(?:\s+alt(?:ernate)?)?|optional|upgrade\s+to|alternate\s*#?\s*\d*)\b/i;
const EXCL_HEAD = /^\s*(?:[-*•]\s*)?(?:exclusions?|excludes?|excluded|not\s+included|does\s+not\s+include|n\.?\s?i\.?\s?c\.?|by\s+others|no\s+incluye|excluye|exclusiones)\b\s*:?/i;
const INCL_HEAD = /^\s*(?:[-*•]\s*)?(?:inclusions?|includes?|included|price\s+includes|this\s+(?:price|bid|quote)\s+includes|incluye|incluido)\b\s*:?/i;
const NOTE_HEAD = /^\s*(?:[-*•]\s*)?(?:notes?|clarifications?|qualifications?|terms|conditions|payment(?:\s+terms)?|schedule|lead\s+time|warranty|validity|nota|notas)\b\s*:?/i;
const ALT_HEAD = /^\s*(?:alternates?|options|add\s*\/\s*deducts?|adds?\s+(?:and|&)\s+deducts?|alternativas|opciones)\s*:?\s*$/i;
const NOTE_LINE = /\b(?:valid\s+for|good\s+for|price\s+(?:is\s+)?good|expires?|payment|deposit|net\s+\d+|lead\s+time|warranty|start\s+(?:date|in)|can\s+start|weeks?\s+(?:out|lead)|v[aá]lido\s+por|anticipo)\b/i;
const CLOSING = /^\s*(?:thanks?(?:\s+you)?|thank\s+you|regards|best(?:\s+regards)?|sincerely|respectfully|cheers|kind\s+regards|warm\s+regards|gracias|saludos|atentamente|let\s+me\s+know|please\s+(?:let|call|feel)|call\s+(?:me|with)|any\s+questions)\b/i;
const BULLET = /^\s*(?:[-*•·>]+|\d{1,2}[.)])\s+/;

/* basis: what one price is for */
const BASIS_RE = /\b(?:per|a|an|each|\/|por|cada)\s*(building|bldg|unit|apartment|apt|house|home|lot|sf|s\.f\.|sq\.?\s?ft\.?|square\s+f(?:oo|ee)t|lf|l\.f\.|linear\s+f(?:oo|ee)t|floor|door|window|room|bath(?:room)?|kitchen|plan|elevation|edificio|unidad|casa|pie\s+cuadrado)\b/i;
const BASIS_NAME = { building: 'per building', bldg: 'per building', edificio: 'per building', unit: 'per unit', unidad: 'per unit', apartment: 'per unit', apt: 'per unit', house: 'per house', casa: 'per house', home: 'per house', lot: 'per lot',
  sf: 'per SF', 's.f.': 'per SF', 'pie cuadrado': 'per SF', lf: 'per LF', 'l.f.': 'per LF', floor: 'per floor', door: 'per door', window: 'per window', room: 'per room', bath: 'per bathroom', bathroom: 'per bathroom', kitchen: 'per kitchen', plan: 'per plan', elevation: 'per elevation' };
function basisIn(t){
  t = s(t); if (!t) return '';
  const m = BASIS_RE.exec(t);
  if (m) { const k = low(m[1]).replace(/\s+/g, ' '); if (/^sq/.test(k) || /^square/.test(k)) return 'per SF'; if (/^linear/.test(k)) return 'per LF'; return BASIS_NAME[k] || 'per ' + k; }
  if (/\b(?:each|ea\.?)\s*$/i.test(t) || /^\s*each\b/i.test(t)) return 'each';
  return '';
}
const QTY_RE = /(?:^|[\s(,;])(\d{1,4})\s+(units?|buildings?|bldgs?|houses?|homes?|lots?|apartments?|apts?|floors?|stories|kitchens?|bath(?:room)?s?|doors?|windows?|plans?|edificios?|unidades|casas)\b(?:\s+(?:per|each|in each|a|\/|por)\s*(building|bldg|unit|floor|house|edificio))?/gi;
function qtyIn(t){
  const out = []; let m; QTY_RE.lastIndex = 0;
  while ((m = QTY_RE.exec(t))) {
    const label = s(t.slice(0, m.index + (m[0].match(/^[\s(,;]/) ? 1 : 0))).replace(/[:\-(,;]+$/, '').trim();
    out.push({ label: clip(label, 60), count: Number(m[1]), unit: low(m[2]), per: m[3] ? (BASIS_NAME[low(m[3])] || 'per ' + low(m[3])) : '', text: clip(t, 120) });
  }
  return out;
}

function labelClean(t){
  return s(t).replace(BULLET, '').replace(/^[\s:=.\-–|$]+|[\s:=.\-–|$,;]+$/g, '').replace(/\s{2,}/g, ' ')
    .replace(/\s+(?:is|are|=|of|at|@)\s*$/i, '').replace(/^\s*(?:is|for|=)\s+/i, '').trim();
}
function isTableRow(L){ return /\t|\s{3,}|\|/.test(s(L)); }

/* one line → its priced pieces [{ label, amount, strong, unitPrice? }] */
function pricedPieces(L, tm){
  const toks = tm || moneyIn(L); if (!toks.length) return [];
  if (toks.length === 1) {
    const a = toks[0]; let label = L.slice(0, a.at) + ' ' + L.slice(a.end);
    return [{ label: labelClean(label), before: labelClean(L.slice(0, a.at)), amount: a.value, strong: a.strong }];
  }
  /* a table row: the last amount is the line's total, the first cell its label */
  if (isTableRow(L)) {
    const cells = L.split(/\t|\s{3,}|\|/).map(s).filter(Boolean), last = toks[toks.length - 1];
    const label = cells.filter(function(c){ return !moneyIn(c).length && !/^\d+(\.\d+)?\s*[a-z]{0,5}$/i.test(c); })[0] || labelClean(L.slice(0, toks[0].at));
    const qty = cells.filter(function(c){ return /^\d+(\.\d+)?\s*[a-z.]{0,6}$/i.test(c) && !moneyIn(c).length; })[0] || '';
    return [{ label: labelClean(label), before: labelClean(label), amount: last.value, strong: last.strong, spec: [qty, toks.length > 1 ? usd(toks[toks.length - 2].value) + ' ea' : ''].filter(Boolean).join(' @ ') }];
  }
  /* several amounts in a sentence: "Labor $8k / Material $4,250" or "$8,000 labor, $4,250 material" */
  const amountFirst = !s(L.slice(0, toks[0].at)).replace(BULLET, '').replace(/[^A-Za-z]/g, '');
  return toks.map(function(a, i){
    const from = amountFirst ? a.end : (i ? toks[i - 1].end : 0), to = amountFirst ? (i + 1 < toks.length ? toks[i + 1].at : L.length) : a.at;
    const piece = L.slice(from, to).replace(/^\s*(?:[\/,;&+|]|and|plus|y)\s*/i, '').replace(/\s*(?:[\/,;&+|]|and|plus|y)\s*$/i, '');
    return { label: labelClean(piece), before: labelClean(piece), amount: a.value, strong: a.strong };
  });
}

/* ── the bidder from the signature block ─────────────────────────────────── */
const CO_WORDS = /\b(?:llc|l\.l\.c\.|inc\.?|incorporated|co\.|company|corp\.?|corporation|ltd|construction|contracting|contractors?|services|builders?|kitchens?|bath|cabinets?|granite|countertops?|roofing|electric(?:al)?|plumbing|mechanical|hvac|drywall|painting|flooring|tile|concrete|masonry|insulation|siding|gutters?|glass|doors?|windows?|landscap\w*|cleaning|enterprises?|group|solutions|interiors?|designs?|supply|surfaces|excavat\w*|grading|paving|asphalt|sitework|dirt\s*work|hauling|trucking|&)\b/i;
const STRONG_CO = /\b(?:llc|l\.l\.c\.|inc\.?|incorporated|co\.|company|corp\.?|corporation|ltd|construction|contracting|contractors?|services|builders?|kitchen\s*&\s*bath|cabinets?|granite|countertops?|roofing|electric(?:al)?|plumbing|mechanical|hvac|drywall|painting|flooring|concrete|masonry|insulation|siding|gutters?|glass|windows?|doors|landscap\w*|cleaning|enterprises?|group|solutions|interiors?|supply|surfaces|source)\b/i;
const PHONE_SIG = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const NAME_LINE = /^[A-Z][a-zA-Z'.-]+(?:\s+[A-Z]\.?)?(?:\s+[A-Z][a-zA-Z'.-]+){1,2}$/;
const GENERIC_BOX = /^(?:info|office|sales|bids?|bidding|estimat\w*|quotes?|admin|contact|hello|hi|service|support|accounting|accounts|ap|ar|billing|noreply|no-reply|mail|team|orders?|projects?|precon|preconstruction|jobs|work|main|frontdesk|reception|operations|ops|scheduling|dispatch)$/i;
function isGeneric(email){ const e = low(email); return !e || GENERIC_BOX.test(e.split('@')[0]); }
function signature(lines){
  /* the last lines after the prices: name, company, phone (GrayCo's own never) */
  const tail = []; let i = lines.length - 1;
  for (; i >= 0 && tail.length < 8; i--) { const L = s(lines[i]); if (!L) { if (tail.length >= 2) break; continue; } if (MN().linkish(L) || /maps\/(?:search|place|dir)\//i.test(L)) continue; if (moneyIn(L).length && !MN().contactLine(L)) break; tail.unshift(L); }   /* patch MAILQUOTE2: links / addresses in it */
  const out = { name: '', company: '', phone: '', email: '' };
  tail.forEach(function(L){
    if (/grayco/i.test(L)) return;
    const ph = L.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/); if (ph && !out.phone) { out.phone = s(ph[0]); return; }
    const em = L.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i); if (em) { if (!out.email && !/grayco-cs\.com$/i.test(em[0])) out.email = low(em[0]); return; }
    if (CLOSING.test(L) || /^(?:sent|cell|office|fax|tel|phone|mobile|www\.|http)/i.test(L) || L.length > 60) return;
    const L2 = L.replace(/^[-–\s]+/, '');
    if (!out.name && NAME_LINE.test(L2) && !STRONG_CO.test(L2)) { out.name = L2; return; }
    if (!out.company && CO_WORDS.test(L2) && !/\d{3,}/.test(L2)) { out.company = L2; return; }
    if (!out.name && NAME_LINE.test(L2)) { out.name = L2; return; }
  });
  return out;
}

/* patch MAILQUOTE2: does this line clearly price something? "<words naming work / a price> [: = - … tab] <number>" */
const PRICE_WORD = /\b(?:price|pricing|cost|bid|quote|quoted|total|sum|lump|amount|base|labor|labour|material|materials|install(?:ation|ed)?|supply|furnish|equipment|mobilization|mob|fee|charge|tax|freight|delivery|permit|precio|costo|monto|mano de obra|materiales)\b/i;
function clearlyPriced(L, p){
  const lab = s(p && (p.before || p.label));
  if (!/[A-Za-z]{3,}/.test(lab) || MN().contactLine(L)) return false;
  if (!(PRICE_WORD.test(lab) || tradeOf(lab))) return false;
  return /[A-Za-z)][^\d$]*?(?::|=|\s[-–]\s|\.{2,}|\t|\s{2,}|\s(?:is|of|at|for)\s)\s*\d/i.test(L) || /^\s*(?:[-*•]\s*)?[A-Za-z][A-Za-z &\/]{2,40}\s+\d[\d,]*(?:\.\d{1,2})?\s*$/.test(L);
}
/* ── read: the whole e-mail ──────────────────────────────────────────────── */
function read(text, opt){
  opt = opt || {};
  const body = clean(text), subject = s(opt.subject);
  const lines0 = body.split('\n');
  /* patch MAILQUOTE2: contact lines (links, phones, e-mails, addresses, zips) are never money; the signature block is cut (a sign-off
     line counts only when no $ price comes after it) */
  const lines = lines0.map(function(L){ return MN().contactLine(L) ? '' : L.replace(/<?\b(?:https?:\/\/|www\.)[^\s<>]*>?|<?\b(?:mailto|tel|sms):[^\s<>]*>?/gi, ' '); });
  (function(){ const at = MN().sigAt(lines); if (at < 0) return; const after = lines.slice(at + 1).join('\n'); if (/^\s*--\s*$/.test(lines[at]) || /^\s*(?:sent from my|get outlook|enviado desde)/i.test(lines[at]) || !/\$\s?\d/.test(after)) for (let k = at + 1; k < lines.length; k++) lines[k] = ''; })();
  let dropped = 0;
  const items = [], totals = [], subtotals = [], alternates = [], exclusions = [], inclusions = [], notes = [], quantities = [], pre = [];
  let cur = null, section = '', seenPrice = false, dollarSeen = false, weakOnly = true, any = 0, basisHints = [];
  const add = function(list, t){ t = clip(labelClean(t), 240); if (t && list.indexOf(t) < 0 && list.length < 40) list.push(t); };
  const splitList = function(t){ return s(t).split(/\s*[;,]\s*(?=[A-Za-z])|\s+-\s+/).map(s).filter(Boolean); };
  let sigFrom = lines.length;
  /* where the signature starts: the closing line, or the trailing short lines with a phone / company after the last price */
  let lastMoney = -1; for (let i = lines.length - 1; i >= 0; i--) if (moneyIn(lines[i]).length) { lastMoney = i; break; }
  for (let i = lines.length - 1; i > lastMoney; i--) { if (CLOSING.test(lines[i]) && i > 0) { sigFrom = i; break; } }
  if (sigFrom === lines.length) {   /* no closing line: the last short paragraph with a phone / a name / a company is the signature */
    let st = lines.length; while (st > 0 && s(lines[st - 1])) st--;
    const blk = lines.slice(st).map(s).filter(Boolean);
    if (st > lastMoney && blk.length && blk.length <= 6 && blk.every(function(L){ return L.length <= 60; }) && blk.some(function(L){ return PHONE_SIG.test(L) || NAME_LINE.test(L) || CO_WORDS.test(L); })) sigFrom = st;
  }
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], L = s(raw);
    if (i >= sigFrom) break;
    if (!L) { cur = null; if (section && section !== 'alt') section = section === 'excl' || section === 'incl' || section === 'note' ? section + '?' : ''; continue; }
    const toks = moneyIn(L), strongToks = toks.filter(function(t){ return t.strong; });
    /* a heading */
    if (ALT_HEAD.test(L)) { section = 'alt'; cur = null; continue; }
    const exH = EXCL_HEAD.exec(L), inH = !exH && INCL_HEAD.exec(L), noH = !exH && !inH && NOTE_HEAD.exec(L);
    if ((exH || inH || noH) && !strongToks.length) {
      const rest = L.slice((exH || inH || noH)[0].length);
      section = exH ? 'excl' : inH ? 'incl' : 'note'; cur = null;
      if (s(rest)) splitList(rest).forEach(function(x){ add(section === 'excl' ? exclusions : section === 'incl' ? inclusions : notes, x); });
      continue;
    }
    if (/\?$/.test(section)) section = BULLET.test(raw) ? section.slice(0, -1) : '';   /* a blank line: the list goes on only with bullets */
    if (!toks.length) {
      const q = qtyIn(L); q.forEach(function(x){ if (quantities.length < 20) quantities.push(x); });
      if (section === 'excl') { add(exclusions, L); continue; }
      if (section === 'incl') { add(inclusions, L); continue; }
      if (section === 'note') { add(notes, L); continue; }
      if (section === 'alt') { add(notes, L); continue; }
      if (cur) {
        if (EXCL_HEAD.test(L)) add(exclusions, L.replace(EXCL_HEAD, '') || L); else if (cur.kind === 'alt') cur.target.label += ''; else if (cur.scope.length < 20) cur.scope.push(clip(L.replace(BULLET, ''), 200));
        continue;
      }
      if (!seenPrice) { pre.push(L); const b = basisIn(L); if (b) basisHints.push({ b: b, from: 'pre', text: L }); continue; }
      if (NOTE_LINE.test(L)) { add(notes, L); continue; }
      if (EXCL_HEAD.test(L)) { add(exclusions, L); continue; }
      if (!q.length && L.length > 3) add(notes, L);
      continue;
    }
    /* a priced line */
    any++;
    if (strongToks.length) weakOnly = false;
    if (toks.some(function(k){ return k.dollar; })) dollarSeen = true;   /* patch MAILQUOTE2 */
    seenPrice = true;
    const pieces = pricedPieces(L, toks);
    const isAlt = section === 'alt' || ALT.test(L) || ALT_IN.test(L);
    const lineBasis = basisIn(L);
    if (isAlt) {
      pieces.forEach(function(p){ alternates.push({ label: clip(p.label || L, 200), amount: p.amount, kind: /deduct|credit/i.test(L) ? 'deduct' : /^\s*(?:[-*•]\s*)?add\b|add\s+alt/i.test(L) ? 'add' : 'alt', text: clip(L, 240) }); });
      cur = { kind: 'alt', target: alternates[alternates.length - 1], scope: [] };
      continue;
    }
    if (section === 'excl' || EXCL_HEAD.test(L)) { add(exclusions, L); continue; }
    if (SUBTOTAL.test(L)) { pieces.forEach(function(p){ subtotals.push(p.amount); }); cur = null; continue; }
    /* a unit price ("$2.50 per SF") next to real items is a unit price, not an item */
    if (pieces.length === 1 && lineBasis && /^per (?:SF|LF)$|^each$/.test(lineBasis) && pieces[0].amount < 100) { alternates.push({ label: clip(pieces[0].label, 200), amount: pieces[0].amount, kind: 'unit', basis: lineBasis, text: clip(L, 240) }); cur = null; continue; }
    const totalHit = pieces.length === 1 && (TOTAL.test(pieces[0].before) || TOTAL.test(L) && !pieces[0].label.replace(TOTAL, '').replace(/\b(?:is|for|the|of|our|we|can|do|it|this|job|work|on|at|will|be|would|price|bid)\b/gi, '').replace(/[^A-Za-z]/g, '').length);
    if (totalHit || (pieces.length === 1 && TOTAL.test(L) && !items.length && i === lines.length - 1)) {
      const p = pieces[0];
      totals.push({ label: clip(p.label, 200), amount: p.amount, strong: p.strong, grand: /grand\s+total|total\s+(?:bid|contract|price|job|project)|lump\s*sum/i.test(L), text: L, basis: lineBasis, sentence: /\b(?:is|will be|would be|can do)\b/i.test(L) });
      if (lineBasis) basisHints.unshift({ b: lineBasis, from: 'total', text: L });
      cur = null; continue;
    }
    /* patch MAILQUOTE2: a number with no $ / commas / cents / "k" counts only when the line clearly prices something */
    const pcs = pieces.filter(function(p){ if (p.strong || clearlyPriced(L, p)) return true; dropped++; return false; });
    if (!pcs.length) { if (!strongToks.length) any--; cur = null; continue; }
    pcs.forEach(function(p){
      const it = { id: 'q' + (items.length + 1), label: clip(p.label, 200) || 'Item ' + (items.length + 1), amount: p.amount, trade: tradeOf(p.label), scope: [], strong: p.strong };
      if (p.spec) it.spec = p.spec;
      if (lineBasis) { it.basis = lineBasis; basisHints.push({ b: lineBasis, from: 'item', text: L }); }
      items.push(it); cur = { kind: 'item', target: it, scope: it.scope };
    });
    if (pcs.length > 1) cur = null;
  }
  /* the scope lines can name the trade when the label does not ("Labor: $8k" under a drywall heading stays without one) */
  items.forEach(function(it){ if (!it.trade) { const t = tradeOf(it.scope.join(' ')); if (t && !/^(?:labor|labour|material|materials|install(?:ation)?|tax|freight|delivery|permit|mobilization)$/i.test(it.label)) it.trade = t; } });
  const sig = signature(lines0);   /* patch MAILQUOTE2: the whole signature (its phone) */
  /* the total */
  const sum = r2(items.reduce(function(t, it){ return t + it.amount; }, 0));
  let total = null, totalSource = 'none', totalLabel = '', mismatch = false;
  const stated = totals.filter(function(t){ return t.grand; }).pop() || totals[totals.length - 1] || null;
  if (stated) { total = stated.amount; totalSource = 'stated'; totalLabel = stated.label; }
  else if (items.length === 1) { total = items[0].amount; totalSource = 'single'; }
  else if (items.length) { total = sum; totalSource = 'summed'; }
  else if (subtotals.length) { total = r2(subtotals.reduce(function(a, b){ return a + b; }, 0)); totalSource = 'summed'; }
  if (stated && items.length && Math.abs(sum - stated.amount) > 0.5) mismatch = true;
  /* a one-liner ("Our price is $12,500 for drywall"): the price is the bid; its trade from the sentence */
  const tradeHay = [stated ? stated.text : '', subject].join(' ');
  /* trades */
  const trades = [];
  items.forEach(function(it){ if (it.trade && trades.indexOf(it.trade) < 0) trades.push(it.trade); });
  if (!trades.length) { const t = tradeOf(tradeHay) || tradeOf(pre.join(' ')) || tradeOf(body.slice(0, 600)); if (t) trades.push(t); }
  /* basis: the total's words first, then the items' (all the same), then a heading line ("Per Building…") */
  let basis = '', basisText = '';
  const itemB = items.map(function(it){ return it.basis || ''; }).filter(Boolean);
  if (stated && stated.basis) { basis = stated.basis; basisText = stated.text; }
  else if (itemB.length && itemB.length === items.length && itemB.every(function(b){ return b === itemB[0]; })) { basis = itemB[0]; basisText = items[0].label; }
  else { const h = basisHints.filter(function(x){ return x.from === 'pre'; })[0]; if (h && !/^per (?:SF|LF)$/.test(h.b)) { basis = h.b; basisText = h.text; } }
  if (!basis && total != null) { const b2 = basisIn(subject); if (b2 && !/^per (?:SF|LF)$/.test(b2)) { basis = b2; basisText = subject; } }
  /* confidence */
  let check = false, checkWhy = '';
  if (total == null) { check = true; checkWhy = any ? 'no total found' : dropped ? 'no amount found in the e-mail (numbers without $ that do not price anything were not counted)' : 'no amount found in the e-mail'; }
  else if (weakOnly) { check = true; checkWhy = 'the amount is a bare number (no $) — check it'; }
  else if (stated && !stated.strong && items.length === 0) { check = true; checkWhy = 'the total is a bare number — check it'; }
  else if (total >= 5e7) { check = true; checkWhy = 'a very large amount — check it'; }
  const notesOut = notes.filter(function(n){ return !CLOSING.test(n); }).slice(0, 20);
  return {
    v: 1, total: total == null ? null : r2(total), totalSource: totalSource, totalLabel: totalLabel, itemsSum: items.length ? sum : null,
    mismatch: mismatch, mismatchText: mismatch ? 'items add to ' + usd(sum) : '',
    items: items.map(function(it){ const o = { id: it.id, label: it.label, amount: it.amount, trade: it.trade, scope: it.scope.slice(0, 20) }; if (it.basis) o.basis = it.basis; if (it.spec) o.spec = it.spec; return o; }),
    trades: trades, basis: basis, basisText: clip(basisText, 160), quantities: quantities,
    exclusions: exclusions, inclusions: inclusions, alternates: alternates.slice(0, 20), notes: notesOut,
    bidder: sig, check: check, checkWhy: checkWhy, ignoredBare: dropped, dollar: dollarSeen && total != null, preamble: pre.slice(0, 10).map(function(p){ return clip(p, 160); })
  };
}

/* ── the e-mailed bid record, read at load time, with GrayCo's corrections ── */
function editOf(x){ const e = x && x.quoteEdit; return e && typeof e === 'object' ? e : null; }
function num(v){ if (v == null || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 && n < 1e10 ? r2(n) : null; }
const CACHE = new Map();
function readRec(x){
  const key = s(x && x.id) + '|' + s(x && x.subject).length + '|' + s(x && x.text).length + '|' + s(x && x.text).slice(-40);
  if (CACHE.has(key)) return JSON.parse(CACHE.get(key));
  const q = read(s(x && x.text), { subject: s(x && x.subject) });
  if (CACHE.size > 500) CACHE.clear();
  CACHE.set(key, JSON.stringify(q));
  return q;
}
function slug(t){ return low(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'x'; }
function SBL(){ return require('./subbids.js'); }
function MN(){ return require('./mailnoise.js'); }
/* a PDF / file read by the document reader (_lib/bidread.js) — x.read: { status, total, lines?, scopeItems, inclusions, exclusions, … } */
function fileRead(x){ const r = x && x.read; return r && typeof r === 'object' && r.status === 'read' ? r : null; }
function view(x, job){
  const x0 = SBL().fixRec(x) || x, q = readRec(x0), e = editOf(x) || {};
  const out = Object.assign({}, q);
  out.read = { total: q.total, basis: q.basis, trades: q.trades.slice() };
  /* the body had no price: the attachment's (read by the document reader) */
  const fr = fileRead(x);
  out.file = fr ? { total: fr.total == null ? null : r2(Number(fr.total)), file: s(fr.file), at: s(fr.at), lines: arr(fr.lines).slice(0, 60), scopeItems: arr(fr.scopeItems).slice(0, 40), inclusions: arr(fr.inclusions).slice(0, 40), exclusions: arr(fr.exclusions).slice(0, 40), alternates: arr(fr.alternates).slice(0, 20), clarifications: arr(fr.clarifications).slice(0, 20), validity: s(fr.validity), schedule: s(fr.schedule) } : null;
  out.fileReadState = x && x.read && typeof x.read === 'object' ? s(x.read.status) || 'read' : x && x.readQueuedAt ? 'queued' : '';
  /* patch MAILQUOTE2 (owner 12/10: "the real amount is in the PDF"): the attached quote's total (read by the document reader) WINS over
     the body; with a quote file not read yet, the body counts only when it prices lines with $ — else no amount ("check the attachment") */
  const quoteFile = !!require('./emailbidread.js').fileOf(x);
  if (fr && fr.total != null && isFinite(Number(fr.total)) && Number(fr.total) > 0) {
    if (q.total != null) { out.bodyTotal = q.total; out.bodyItems = out.items; out.items = []; out.mismatch = false; out.mismatchText = Math.abs(q.total - Number(fr.total)) > 0.5 ? 'the e-mail body says ' + usd(q.total) + ' (the attachment is used)' : ''; }
    out.total = r2(Number(fr.total)); out.totalSource = 'file'; out.check = false; out.checkWhy = '';
    if (!out.items.length && arr(fr.lines).length) out.items = arr(fr.lines).slice(0, 60).map(function(l, i){ const a = num(l.amount); return { id: 'f' + (i + 1), label: clip(l.desc || l.item || '', 200) || 'Line ' + (i + 1), amount: a == null ? 0 : a, trade: tradeOf(l.desc), scope: [], spec: [l.qty != null && l.qty !== '' ? l.qty + (l.unit ? ' ' + l.unit : '') : '', num(l.unitPrice) != null ? '@ ' + usd(num(l.unitPrice)) : ''].filter(Boolean).join(' '), fromFile: true }; }).filter(function(it){ return it.amount > 0; });
    if (!out.trades.length) { const tt = tradeOf(arr(fr.scopeItems).join(' ')); if (tt) out.trades = [tt]; }
  } else if (quoteFile && q.total != null && !q.dollar) {
    out.bodyTotal = q.total; out.total = null; out.totalSource = 'none'; out.items = []; out.check = true;
  }
  /* several jobs in one e-mail: only THIS job's lines */
  const fj = job ? forJob(out, job) : { multi: false, on: true };
  out.multiJob = fj.multi ? { on: fj.on, items: fj.items } : null;
  let base = out.total;
  if (fj.multi) { base = fj.amount; out.check = !fj.on || out.check; if (!fj.on) out.checkWhy = 'this e-mail prices other jobs — no line names this one'; out.items = out.items.map(function(it){ return fj.items.indexOf(it.id) >= 0 ? it : Object.assign({}, it, { otherJob: true }); }); out.mismatch = false; out.mismatchText = ''; }
  /* an amount stored on the record before this patch (or by hand) counts as GrayCo's */
  const legacy = x && x.amount != null && x.amount !== '' && isFinite(Number(x.amount)) ? r2(Number(x.amount)) : null;
  const eAmt = num(e.amount);
  out.amount = eAmt != null ? eAmt : legacy != null ? legacy : base;
  if (eAmt != null || legacy != null) { out.totalSource = 'edited'; out.check = false; out.checkWhy = ''; }
  out.hasFile = arr(x && x.files).some(function(f){ return f && /pdf|image|sheet|excel|word|officedocument/i.test(s(f.type) + ' ' + s(f.name).replace(/.*\.(pdf|xlsx?|docx?|png|jpe?g|heic)$/i, '$1 pdf')); });
  if (out.amount == null) { out.check = true; out.notFound = out.hasFile ? 'Amount not found — check the attachment' : 'Amount not found — no price in the e-mail'; out.checkWhy = out.notFound; }   /* patch MAILQUOTE2: never a number made up */
  if (e.basis !== undefined) out.basis = s(e.basis).slice(0, 60);
  if (s(e.trade)) out.trades = [s(e.trade)];
  out.trade = s(e.trade) || s(x && x.trade) || out.trades[0] || '';
  out.edited = arr(e.log).length ? arr(e.log)[arr(e.log).length - 1] : null;
  out.log = arr(e.log).slice(-20);
  out.amountText = out.amount == null ? '' : usd(out.amount) + (out.basis ? ' ' + out.basis : '');
  out.bidder = bidderOf(x0, q);
  out.own = SBL().isOwnRec(x);
  out.staffNotes = (arr(x && x.staffNotes).length ? arr(x.staffNotes) : arr(x0.staffNotes)).slice(-20).map(function(n){ return { at: s(n.at), by: { email: low(n.by && n.by.email), name: s(n.by && n.by.name) }, text: s(n.text).slice(0, 1500) }; }).filter(function(n){ return n.text; });
  out.scopeText = scopeText(x0.text);
  out.rows = fj.multi ? [{ key: '', trade: out.trade, amount: out.amount, items: fj.items, basis: out.basis }] : rowsOf(out, e, x);
  return out;
}
/* one row per trade, only when the items clearly belong to different trades */
function rowsOf(v, e, x){
  const parts = e && e.parts && typeof e.parts === 'object' ? e.parts : {};
  const forced = s(e && e.trade) || s(x && x.trade);
  const byTrade = {}; let untraded = 0;
  v.items.forEach(function(it){ if (!it.trade) { untraded++; return; } (byTrade[it.trade] = byTrade[it.trade] || []).push(it); });
  const ts = Object.keys(byTrade);
  const split = !forced && ts.length >= 2 && !untraded && !v.mismatch && v.totalSource !== 'edited' && v.total != null;
  if (!split) return [{ key: '', trade: v.trade, amount: v.amount, items: v.items.map(function(it){ return it.id; }), basis: v.basis }];
  return v.trades.filter(function(t){ return byTrade[t]; }).map(function(t){
    const key = slug(t), pe = parts[key] || {}, a = num(pe.amount);
    const sum = r2(byTrade[t].reduce(function(n, it){ return n + it.amount; }, 0));
    return { key: key, trade: s(pe.trade) || t, amount: a != null ? a : sum, items: byTrade[t].map(function(it){ return it.id; }), basis: v.basis, edited: a != null || !!s(pe.trade) };
  });
}
/* a staff correction: { amount?, basis?, trade?, part? } → x.quoteEdit (logged); returns { ok, changes } */
function edit(x, ch, by){
  if (!x || typeof x !== 'object') return { ok: false, error: 'No such bid.' };
  ch = ch || {};
  const before = view(x), e = Object.assign({ log: [] }, editOf(x) || {}); e.log = arr(e.log).slice();
  const changes = {}, part = s(ch.part);
  if (part) {
    const row = before.rows.find(function(r){ return r.key === part; }); if (!row) return { ok: false, error: 'That part of the bid is not there.' };
    const P = Object.assign({}, e.parts || {}), pe = Object.assign({}, P[part] || {});
    if (ch.amount !== undefined) { const a = num(ch.amount); if (ch.amount !== '' && ch.amount !== null && a == null) return { ok: false, error: 'Type the amount as a number.' }; if (a !== row.amount) { changes.amount = [row.amount, a]; if (a == null) delete pe.amount; else pe.amount = a; } }
    if (ch.trade !== undefined && s(ch.trade) !== row.trade) { changes.trade = [row.trade, s(ch.trade).slice(0, 60)]; pe.trade = s(ch.trade).slice(0, 60); }
    P[part] = pe; e.parts = P;
  } else {
    if (ch.amount !== undefined) { const a = num(ch.amount); if (ch.amount !== '' && ch.amount !== null && a == null) return { ok: false, error: 'Type the amount as a number.' }; if (a !== before.amount) { changes.amount = [before.amount, a]; e.amount = a; } }
    if (ch.basis !== undefined && s(ch.basis).slice(0, 60) !== s(before.basis)) { changes.basis = [before.basis, s(ch.basis).slice(0, 60)]; e.basis = s(ch.basis).slice(0, 60); }
    if (ch.trade !== undefined && s(ch.trade).slice(0, 60) !== s(before.trade)) { changes.trade = [before.trade, s(ch.trade).slice(0, 60)]; e.trade = s(ch.trade).slice(0, 60); }
  }
  if (!Object.keys(changes).length) return { ok: true, changes: {}, same: true };
  by = by || {};
  e.log.push({ at: new Date().toISOString(), by: low(by.email), byName: s(by.name) || low(by.email), part: part || undefined, changes: changes });
  if (e.log.length > 50) e.log = e.log.slice(-50);
  x.quoteEdit = e;
  return { ok: true, changes: changes };
}
/* the row of a split e-mailed bid: "<e-mail id>~<trade key>" */
function splitId(id){ const m = /^(.*?)~([a-z0-9-]{1,30})$/.exec(s(id)); return m ? { id: m[1], part: m[2] } : { id: s(id), part: '' }; }
/* the bidder to show: the sender, unless it is a generic mailbox (then the signature) — never GrayCo staff */
function bidderOf(x, v){
  const sub = (x && x.sub) || {}, sig = (v && v.bidder) || {}, email = low(sub.email);
  const generic = isGeneric(email) || !s(sub.name) || s(sub.name) === email || GENERIC_BOX.test(low(sub.name));
  const staff = /grayco/i.test(sig.company) || /@grayco-cs\.com$/i.test(sig.email);
  const nameIsCo = !!s(sub.name) && STRONG_CO.test(s(sub.name));   /* "From: Legacy Concrete & Construction <…>" */
  const name = (generic || nameIsCo) && sig.name && !staff ? sig.name : nameIsCo ? '' : s(sub.name) || sig.name;
  let company = s(sub.company) || (nameIsCo ? s(sub.name) : '') || (!staff ? sig.company : '');
  if (/grayco/i.test(company)) company = '';
  return { name: /grayco/i.test(name) ? '' : name, company: company, phone: s(sub.phone) || (!staff ? sig.phone : ''), fromSignature: (generic || nameIsCo) && !!sig.name && !staff };
}
/* ── one e-mail, several jobs (owner 12/3: "concrete proposals for both jobs: Los Gatos … (PO# H138): $x · Belltower … (PO# E552): $y") ──
   jobTags(v): the priced lines that name a job (a PO# / job #). forJob(v, job) → the lines for THIS job (its PO#, or 2+ words of its name):
   { multi, on, amount, items } — a job never takes another job's amount. */
const PO_TAG = /\b(?:p\.?\s?o\.?|job|project|proj)\s*(?:#|no\.?|number)?\s*:?\s*([a-z]{0,3}-?\d[\w-]*)/gi;
function tagsOf(t){ const out = []; let m; PO_TAG.lastIndex = 0; while ((m = PO_TAG.exec(s(t)))) out.push(low(m[1]).replace(/[^a-z0-9]/g, '')); return out; }
const JSTOP = { the: 1, and: 1, for: 1, with: 1, from: 1, project: 1, bid: 1, bids: 1, job: 1, new: 1, phase: 1, building: 1, buildings: 1, construction: 1, club: 0 };
function jwords(t){ return low(t).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 3 && !JSTOP[w]; }); }
function lineFor(it){ return [it.label].concat(arr(it.scope)).join(' '); }
function forJob(v, job){
  const items = arr(v && v.items), tagged = items.filter(function(it){ return tagsOf(lineFor(it)).length; });
  const distinct = {}; tagged.forEach(function(it){ tagsOf(lineFor(it)).forEach(function(k){ distinct[k] = 1; }); });
  const multi = Object.keys(distinct).length >= 2;
  if (!multi || !job) return { multi: false, on: true, amount: null, items: [] };
  const po = low(job.po || job.poNumber).replace(/[^a-z0-9]/g, ''), tw = jwords(job.title).filter(function(w, i, a){ return a.indexOf(w) === i; });
  const mine = items.filter(function(it){ const L = lineFor(it); if (po && tagsOf(L).indexOf(po) >= 0) return true; const lw = {}; jwords(L).forEach(function(w){ lw[w] = 1; }); return tw.filter(function(w){ return lw[w]; }).length >= Math.min(2, tw.length); });
  return { multi: true, on: mine.length > 0, amount: mine.length ? r2(mine.reduce(function(n, it){ return n + it.amount; }, 0)) : null, items: mine.map(function(it){ return it.id; }) };
}
/* the e-mail as staff read it: forward headers, the signature and confidentiality disclaimers off (the original stays on the record) */
function scopeText(text){
  let t = clean(text).replace(DISCLAIMER, '');
  const lines = t.split('\n'); let cut = lines.length;
  for (let i = lines.length - 1; i > 0; i--) { if (moneyIn(lines[i]).some(function(m){ return m.dollar; })) break; if (CLOSING.test(lines[i])) { cut = i; break; } }
  return lines.slice(0, cut).filter(function(L){ return !MN().linkish(L); }).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);   /* patch MAILQUOTE2: no bare link lines */
}
/* what the CRM / bid site show (no raw preamble, no internal flags) */
function crmView(v){
  if (!v) return null;
  return { amount: v.amount, amountText: v.amountText, total: v.total, totalSource: v.totalSource, totalLabel: v.totalLabel, itemsSum: v.itemsSum, mismatch: !!v.mismatch, mismatchText: v.mismatchText,
    basis: v.basis, basisText: v.basisText, quantities: v.quantities, trade: v.trade, trades: v.trades, items: v.items, exclusions: v.exclusions, inclusions: v.inclusions, alternates: v.alternates, notes: v.notes,
    bidder: v.bidder, staffNotes: v.staffNotes || [], check: !!v.check, checkWhy: v.checkWhy, notFound: v.notFound || '', own: !!v.own, scopeText: v.scopeText, file: v.file, fileReadState: v.fileReadState, hasFile: !!v.hasFile, multiJob: v.multiJob, rows: v.rows, edited: v.edited, log: v.log, read: v.read };
}
module.exports = { crmView, forJob, scopeText, read, view, rows: function(x){ return view(x).rows; }, edit, splitId, bidderOf, tradeOf, basisIn, moneyIn, clean, isGeneric, usd };
