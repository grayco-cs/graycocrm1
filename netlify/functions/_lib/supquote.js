/* ============================================================================
   GrayCo — SUPPLIER QUOTES / ORDERS / INVOICES E-MAILED TO bids@.   netlify/functions/_lib/supquote.js   (patch SUPQUOTE)

   Owner (12/18), showing a window maker's printed quote ("QUOTE #", "Date Entered 12/18/26", "-Job / P.O. #- Bell Tower Cabins",
   dimensions / description / unit cost / units / total, subtotal, tax, total, "QUOTED AS DIRECT SHIP TO JOB SITE"):
     "See this if we were to send it to bids@ it should auto match the job to Belltower cabins cuz it says it in the name dates and
      address can help match too."

   bids@ already sorts (a) a GC's reply to our bid · (b) a sub's labor bid · (c) an invitation to bid · else Unsorted. This is the
   4th kind: a VENDOR's quote / order / invoice for MATERIALS. Pure rules (no outside service):
     classify(text, o)   → { kind: 'sure' | 'maybe' | 'no', docKind: quote | order | invoice, score, labor, signals[], why }
     read(text, o)       → the fields the document STATES (vendor, quote #, date, the Job / PO text, ship-to, terms, line items 🔵,
                           subtotal, tax, total, the "does it add up" check) — never a guessed quantity or price
     match(doc, data, o) → { state: 'filed' | 'confirm' | 'unsorted', best, top[3], why } — deterministic and explainable:
                           1. the Job / PO / project name in the paper vs. the job names / titles / nicknames / customer / address
                              ("Bell Tower" = "Belltower", case, spaces, punctuation, plurals) · 2. the ship-to / site address vs. the
                              job's address · 3. the date (open jobs first) · 4. the same vendor filed on that job before.
   The AI (only with ANTHROPIC_API_KEY, _lib/ai.js) is used ONLY to copy the words off a photo / scan; it never picks the job.
   The rows live in the bid inbox's own private table (key "gc_supplier_quotes"), read through bid-inbox.js ?supquotes (staff,
   by role) — prices never go to gc_kv, the bid site or any customer / sub path. Notices are in-CRM To-Dos only (no text, no e-mail).
   ========================================================================== */
'use strict';
const KEY = 'gc_supplier_quotes';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ const n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(t){
  let m; t = s(t);
  if ((m = /\b(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
  if ((m = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(t))) { if (+m[1] > 12 || +m[2] > 31) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + p2(m[1]) + '-' + p2(m[2]); }
  return '';
}
function SUP(){ return require('./suppliers.js'); }
function isOwn(t){ try { return SUP().isOwn(t); } catch (e) { return false; } }
function isGrayCo(t){ return /\bgray\s?co\b|grayco-cs/i.test(s(t)); }

/* ── 1. is it a vendor's materials paper? ── */
const STRONG = [
  ['QUOTE #', /\bquot(?:e|ation)\s*(?:#|no\.?|number|num)\s*[:#]?\s*[A-Z0-9-]{2,}/i],
  ['Job / P.O.', /\bjob\s*\/\s*p\.?\s*o\.?(?![a-z])|\bp\.?\s*o\.?\s*\/\s*job\b/i],
  ['PO #', /\b(?:cust(?:omer)?\s*)?(?:p\.\s*o\.|po|purchase\s+order)\s*(?:#|no\.?\b|number)\s*[:#]?/i],
  ['unit cost / units columns', /\bunit\s*(?:cost|price)\b[^\n]{0,80}\b(?:units?|qty|quantity)\b|\b(?:qty|quantity|units?)\b[^\n]{0,80}\bunit\s*(?:cost|price)\b/i],
  ['order / invoice #', /\b(?:sales\s+order|order|invoice)\s*(?:#|no\.?\b|number)\s*[:#]?\s*[A-Z0-9-]{3,}/i]
];
const MEDIUM = [
  ['ship to job site', /\b(?:direct\s+)?ship(?:ped)?\s+to\s+(?:the\s+)?(?:job\s*site|jobsite|site)\b|\bship\s*to\s*:|\bdeliver(?:y)?\s+to\s*:/i],
  ['quoted as / valid for', /\bquoted\s+as\b|\bquote\s+(?:is\s+)?(?:valid|good)\b|\bprices?\s+(?:are\s+)?(?:valid|good)\s+(?:for|until|thru|through)\b/i],
  ['terms / freight / lead time', /\bterms\s*[:\-]?\s*(?:net\s*\d+|cod|c\.o\.d|due\s+on\s+receipt|prepaid)|\bf\.?o\.?b\.?\s|\blead\s*time\b|\bfreight\b/i],
  ['batch / item numbers', /\bbatch\s*(?:id|#|no)|\bsku\b|\bitem\s*(?:#|no\.?)|\bpart\s*(?:#|no\.?)/i]
];
const LABOR = /\blabor\b|\binstall(?:ation)?\s+(?:labor|only|price)\b|\bscope\s+of\s+work\b|\bexclusions?\s*:|\binclusions?\s*:|\bour\s+(?:bid|proposal)\b|\bbid\s+(?:amount|price|total)\b|\bmobiliz|\bretainage\b|\blump\s+sum\b|\bper\s+(?:sq\.?\s*ft|square\s+foot)\s+installed\b|\bour\s+crew\b|\bsubcontract/gi;
function letterhead(text){
  const top = s(text).split(/\r?\n/).slice(0, 18);
  for (const raw of top) {
    for (const cell of raw.split(/\s{3,}|\t/)) {
      const l = s(cell);
      if (!l || l.length < 4 || l.length > 70 || isGrayCo(l) || isOwn(l)) continue;
      if (/\b(quote|date|job|p\.?o\.?|batch|bill|ship|sold|page|total|tax|terms|our|your|please|thanks|includes?|labor)\b/i.test(l) || /[:;!?]/.test(l) || l.split(/\s+/).length > 7) continue;
      if (/\b(inc|llc|co|company|corp|corporation|supply|supplies|windows?|doors?|lumber|millwork|manufactur\w*|distribut\w*|building\s+products|glass|hardware|wholesale|materials)\b\.?/i.test(l)) return l.replace(/[,.]+$/, '');
    }
  }
  return '';
}
function docKindOf(text){
  const head = s(text).slice(0, 1500);
  if (/\binvoice\b/i.test(head) && /\b(?:amount|balance|total)\s+due\b|\binvoice\s*(?:#|no\.?|number|date)/i.test(head) && !/\bquot(?:e|ation)\s*(?:#|no)/i.test(head)) return 'invoice';
  if (/\border\s+(?:confirmation|acknowledg\w*)|\bsales\s+order\b|\border\s*(?:#|no\.?|number)\b|\backnowledg(?:e)?ment\b/i.test(head) && !/\bquot(?:e|ation)\s*(?:#|no)/i.test(head)) return 'order';
  return 'quote';
}
const STATUS_OF = { quote: 'Quote', order: 'Ordered', invoice: 'Invoiced' };
/* text = subject + body + the files' words; o = { vendor (an account / letterhead already found), unreadable (a photo / scan nobody could read), subject, files } */
function classify(text, o){
  o = o || {}; text = s(text);
  const signals = []; let score = 0, strong = 0;
  STRONG.forEach(function(x){ if (x[1].test(text)) { signals.push(x[0]); score += 2; strong++; } });
  MEDIUM.forEach(function(x){ if (x[1].test(text)) { signals.push(x[0]); score += 1; } });
  if (/\bsub\s*-?\s*total\b[\s\S]{0,300}\b(?:sales\s+)?tax\b/i.test(text)) { signals.push('subtotal / tax / total'); score += 1; }
  const lh = o.vendor || letterhead(text); if (lh) { signals.push('vendor letterhead'); score += 1; }
  const labor = (text.match(LABOR) || []).length;
  const docKind = docKindOf(text);
  let kind = 'no';
  if (labor <= 1 && ((strong >= 2 && score >= 5) || (strong >= 1 && score >= 6 && labor === 0))) kind = 'sure';
  else if (strong >= 1 && score >= 3) kind = 'maybe';
  /* a photo / scan nobody could read, sent as a quote / PO / order / invoice → a person looks (never a silent guess) */
  if (kind === 'no' && o.unreadable && /\b(quote|quotation|p\.?o\.?|purchase\s+order|order\s+confirmation|invoice|materials?)\b/i.test(s(o.subject) + ' ' + arr(o.files).map(function(f){ return s(f.name); }).join(' '))) { kind = 'maybe'; signals.push('the subject / file name says quote / PO / invoice (the picture could not be read)'); }
  const why = kind === 'no' ? '' : (kind === 'sure' ? 'a vendor\'s ' + docKind + ' for materials: ' : 'maybe a vendor\'s ' + docKind + ': ') + signals.join(' · ') + (labor ? ' (' + labor + ' labor word' + (labor === 1 ? '' : 's') + ')' : '');
  return { kind: kind, docKind: docKind, status: STATUS_OF[docKind], score: score, strong: strong, labor: labor, signals: signals, vendor: lh, why: why };
}

/* ── 2. what the paper states ── */
const MONEY = '\\$?\\s?(\\(?-?[\\d,]+\\.\\d{2}\\)?)';
function amt(t, labels){
  for (const l of labels) {
    const m = new RegExp('(?:^|\\n)[ \\t]*' + l + '\\s*[:$]?\\s*' + MONEY + '[ \\t]*(?=\\n|$)', 'i').exec(t) || new RegExp('(?:^|\\n|\\s{2,})' + l + '\\s*[:]?\\s*' + MONEY + '\\b', 'i').exec(t);
    if (m) { const v = s(m[1]); const n = num(v.replace(/[()]/g, '')); return /^\(|^-/.test(v) ? -n : n; }
  }
  return null;
}
function cut(v){ return s(v).split(/\s{2,}|\t|\s+(?:batch\s*(?:id|#)|date(?:\s+entered)?|quote\s*#|page\s+\d)\b/i)[0].replace(/^[-:#\s]+|[-:#\s]+$/g, '').slice(0, 90); }
const STREET = '(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct|cove|cv|way|parkway|pkwy|highway|hwy|place|pl|circle|cir|trail|trl|terrace|ter|loop|pike|run)';
const ADDR_G = new RegExp('\\b(\\d{2,6})\\s+((?:[nsew]\\.?\\s+)?[a-z0-9\'.-]+(?:\\s+[a-z0-9\'.-]+){0,4}?)\\s+' + STREET + '\\b\\.?', 'gi');
const ABBR = { street: 'st', avenue: 'ave', road: 'rd', drive: 'dr', lane: 'ln', boulevard: 'blvd', court: 'ct', cove: 'cv', parkway: 'pkwy', highway: 'hwy', place: 'pl', circle: 'cir', trail: 'trl', terrace: 'ter' };
/* "123 N. Sample Street, Memphis" → "123 n sample st" */
function addrKey(v){
  const w = low(v).replace(/[#,\n].*$/, '').replace(/\./g, '').replace(/\s+/g, ' ').trim().split(' ');
  const i0 = w.findIndex(function(x){ return /^\d{2,6}$/.test(x); }); if (i0 < 0) return '';
  const SUF = new RegExp('^' + STREET + '$');
  for (let i = i0 + 2; i < Math.min(w.length, i0 + 7); i++) if (SUF.test(w[i])) return [w[i0]].concat(w.slice(i0 + 1, i).map(function(x){ return ({ north: 'n', south: 's', east: 'e', west: 'w' })[x] || x; })).concat([ABBR[w[i]] || w[i]]).join(' ');
  return '';
}
/* the job's addresses on the paper: only on a ship-to / deliver-to / job site / project line (or the Job / PO line) — never the vendor's
   letterhead or GrayCo's own office */
const SITE_LINE = /\b(ship\s*to|deliver(?:y)?\s*to|job\s*site|jobsite|site\s+address|project\s+address|job\s+address|location|p\.?\s*o\.?|job\s*name)\b/i;
function addresses(text){
  const out = []; const ls = s(text).split(/\r?\n/);
  ls.forEach(function(l, i){ if (!SITE_LINE.test(l)) return; const chunk = l + '\n' + (ls[i + 1] || ''); let m; ADDR_G.lastIndex = 0;
    while ((m = ADDR_G.exec(chunk))) { if (isOwn(m[0])) continue; const k = addrKey(m[0]); if (k && out.indexOf(k) < 0) out.push(k); } });
  return out.slice(0, 8);
}
const DIMS = /^(\d+(?:\s+\d+\/\d+|\.\d+)?\s*(?:"|in\.?|'')?\s*[xX×]\s*\d+(?:\s+\d+\/\d+|\.\d+)?\s*(?:"|in\.?|'')?)\s+(.+)$/;
const LINE = /^(.*?\S)\s+\$?\s?([\d,]+\.\d{2})\s+(\d+(?:\.\d+)?)\s+(?:[a-z]{1,4}\s+)?\$?\s?([\d,]+\.\d{2})\s*$/i;
function lines(text){
  const out = [];
  s(text).split(/\r?\n/).forEach(function(raw){
    const t = s(raw).replace(/\s+/g, ' ');
    if (!t || /^(sub\s*-?\s*total|total|tax|sales\s+tax|freight|balance|amount\s+due|grand\s+total)\b/i.test(t)) return;
    const m = LINE.exec(t); if (!m) return;
    let desc = s(m[1]), dims = '';
    const d = DIMS.exec(desc); if (d) { dims = s(d[1]); desc = s(d[2]); }
    if (!/[a-z]/i.test(desc)) return;
    const unit = r2(m[2]), units = num(m[3]), total = r2(m[4]);
    const ln = { dims: dims, desc: desc.slice(0, 160), unitCost: unit, units: units, total: total, stated: true };
    if (Math.abs(r2(unit * units) - total) > 0.01) ln.flag = 'unit cost × units ≠ the line total printed';
    out.push(ln);
  });
  return out.slice(0, 200);
}
/* text → the fields the paper states (blank when it does not say); o = { vendor, subject } */
function read(text, o){
  o = o || {}; const t = s(text).replace(/\r/g, '');
  const f = { vendor: s(o.vendor) || letterhead(t), docKind: docKindOf(t) };
  f.status = STATUS_OF[f.docKind];
  let m = /\bquot(?:e|ation)\s*(?:#|no\.?|number|num)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{1,24})/i.exec(t) || /\b(?:sales\s+order|order|invoice)\s*(?:#|no\.?|number)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{2,24})/i.exec(t);
  f.quoteNo = m && /\d/.test(m[1]) ? m[1] : '';
  m = /\b(?:date\s+entered|quote\s+date|order\s+date|invoice\s+date|date)\s*[:#]?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{1,2}-\d{1,2})/i.exec(t);
  f.date = m ? ymd(m[1]) : '';
  m = /-?\s*job\s*\/\s*p\.?\s*o\.?\s*(?:#|no\.?)?\s*-?\s*[:#]?\s*([^\n]+)/i.exec(t) || /\b(?:cust(?:omer)?\s*)?(?:p\.\s*o\.|po|purchase\s+order)\s*(?:#|no\.?|number)?\s*(?:\/\s*job(?:\s+name)?)?\s*[:#]\s*([^\n]+)/i.exec(t)
    || /\b(?:job\s*name|job|project(?:\s+name)?)\s*[:#]\s*([^\n]+)/i.exec(t);
  f.po = m ? cut(m[1]) : '';
  m = /\b(?:ship\s*to|deliver(?:y)?\s*to|job\s*site\s*address|site\s+address)\s*[:\-]?\s*([^\n]+(?:\n[^\n]+)?)/i.exec(t);
  f.shipTo = m && !isOwn(m[1]) && !/^\s*(?:the\s+)?job\s*site\b/i.test(m[1]) ? s(m[1]).replace(/\s+/g, ' ').slice(0, 140) : '';
  f.shipNote = (/\b(?:quoted\s+as\s+)?direct\s+ship(?:ped)?\s+to\s+(?:the\s+)?job\s*site\b/i.exec(t) || /\bwill\s+call\b|\bpick\s?up\b/i.exec(t) || [''])[0].replace(/\s+/g, ' ').toUpperCase().slice(0, 60);
  f.addresses = addresses(t);
  m = /\bterms\s*[:\-]?\s*([^\n]{2,40})/i.exec(t);
  f.terms = m ? cut(m[1]).slice(0, 40) : '';
  f.lines = lines(t);
  f.lineCount = f.lines.length;
  f.subtotal = amt(t, ['sub\\s*-?\\s*total']);
  f.tax = amt(t, ['sales\\s+tax', 'tax']);
  f.freight = amt(t, ['freight', 'delivery\\s+charge', 'shipping']);
  f.total = amt(t, ['grand\\s+total', 'quote\\s+total', 'order\\s+total', 'invoice\\s+total', 'total\\s+due', 'amount\\s+due', 'total']);
  f.check = sumCheck(f);
  return f;
}
/* the stated lines vs. the stated subtotal (and subtotal + tax + freight vs. total) — a flag, never a correction */
function sumCheck(f){
  const out = { linesSum: null, ok: true, flags: [] };
  if (f.lines.length) out.linesSum = r2(f.lines.reduce(function(a, l){ return a + l.total; }, 0));
  if (f.lines.length && f.subtotal != null && Math.abs(out.linesSum - f.subtotal) > 0.01) { out.ok = false; out.flags.push('⚠ The line totals add up to ' + money(out.linesSum) + ', the paper says subtotal ' + money(f.subtotal) + '.'); }
  if (f.subtotal != null && f.total != null && f.tax != null && Math.abs(r2(f.subtotal + f.tax + (f.freight || 0)) - f.total) > 0.01) { out.ok = false; out.flags.push('⚠ Subtotal + tax' + (f.freight ? ' + freight' : '') + ' = ' + money(r2(f.subtotal + f.tax + (f.freight || 0))) + ', the paper says total ' + money(f.total) + '.'); }
  f.lines.forEach(function(l, i){ if (l.flag) { out.ok = false; out.flags.push('⚠ Line ' + (i + 1) + ': ' + l.flag + '.'); } });
  return out;
}
function money(n){ const v = r2(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

/* ── 3. which job ── */
const STOP = { the: 1, a: 1, an: 1, at: 1, of: 1, and: 1, job: 1, jobs: 1, project: 1, po: 1, p: 1, o: 1, inc: 1, llc: 1, phase: 1, new: 1, for: 1, to: 1, site: 1, no: 1 };
function sing(w){ if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y'; if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1); return w; }
function words(t){ return low(t).replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w){ return w && !STOP[w]; }).map(sing); }
/* how well the paper's job text names this job: 0..1 ("Bell Tower Cabins" = "BELLTOWER CABIN" = 1; vs "Belltower Drive Duplex" ≈ 0.4) */
function nameScore(docText, jobName){
  const A = words(docText), B = words(jobName); if (!A.length || !B.length) return 0;
  const cA = A.join(''), cB = B.join('');
  if (cA === cB) return 1;
  const P = A.filter(function(w){ return w.length >= 3 ? cB.indexOf(w) >= 0 : B.indexOf(w) >= 0; }).length / A.length;
  const R = B.filter(function(w){ return w.length >= 3 ? cA.indexOf(w) >= 0 : A.indexOf(w) >= 0; }).length / B.length;
  return P + R ? 2 * P * R / (P + R) : 0;
}
const CLOSED = /complete|closed|finished|lost|dead|cancel|archiv|void/i;
function jobNames(p){ return [['job name', p.name], ['title', p.title], ['job name', p.jobName], ['nickname', p.nickname || p.nick || p.alias || p.aka], ['customer', p.client || p.customer]].filter(function(x){ return s(x[1]); }); }
function jobAddr(p){ return addrKey(s(p.address || p.jobAddress || p.siteAddress)); }
function vendorKey(v, email){ const d = low(email).replace(/^.*@/, ''); if (d && !/^(gmail|yahoo|outlook|hotmail|icloud|aol|grayco-cs)\./.test(d) && d.indexOf('.') > 0) return 'd:' + d; return 'n:' + words(v).join(''); }
/* doc = read() + { subject, vendorKey }; data = { projects, deleted? }; o = { history (stored rows), now } */
function match(doc, data, o){
  o = o || {};
  const gone = {}; arr(data && (data.gc_deleted_projects || data.deleted)).forEach(function(x){ gone[s(x.id || x.pid)] = 1; });
  const projects = arr(data && data.projects).filter(function(p){ return s(p.id) && p.deleted !== true && !gone[s(p.id)]; });
  const texts = [['PO/Job', s(doc.po), 1], ['Subject', s(doc.subject).replace(/^\s*(?:(?:re|fwd?|fw)\s*:\s*)+/i, ''), 0.9], ['File', s(doc.fileName).replace(/\.[a-z0-9]{2,5}$/i, ''), 0.85]].filter(function(x){ return x[1]; });
  const addrs = [].concat(doc.shipTo ? [addrKey(doc.shipTo)] : [], arr([]).concat(doc.addresses || [])).filter(Boolean);
  const hist = {}; arr(o.history).forEach(function(h){ if (!h.archived && h.pid && h.vendorKey && h.vendorKey === doc.vendorKey && /^(auto|confirmed|moved)$/.test(s(h.match && h.match.how)) && h.state === 'filed') hist[s(h.pid)] = (hist[s(h.pid)] || 0) + 1; });
  const qd = Date.parse(s(doc.date)) || 0;
  const scored = projects.map(function(p){
    let name = 0, nameWhy = '';
    texts.forEach(function(t){ jobNames(p).forEach(function(n){ const v = Math.round(nameScore(t[1], n[1]) * 100 * t[2] * (n[0] === 'customer' ? 0.85 : 1)); if (v > name) { name = v; nameWhy = t[0] + ': ' + t[1] + (v >= 100 ? ' = ' : ' ≈ ') + n[0] + ' \'' + s(n[1]) + '\''; } }); });
    let addr = 0, addrWhy = '';
    const ja = jobAddr(p);
    if (ja) addrs.forEach(function(a){ if (a === ja) { addr = 40; addrWhy = 'address ' + a + ' = job address'; } else if (!addr && a.split(' ')[0] === ja.split(' ')[0] && a.split(' ')[1] === ja.split(' ')[1]) { addr = 25; addrWhy = 'address ' + a + ' ≈ job address ' + ja; } });
    const closed = CLOSED.test(s(p.status));
    let date = 0, dateWhy = '';
    if (closed) { date = -25; dateWhy = 'job is ' + low(p.status); }
    else { date = 8; dateWhy = 'open job'; const c = Date.parse(s(p.createdAt || p.startDate || p.created)); if (qd && c && c > qd + 45 * 864e5) { date = -10; dateWhy = 'job started after the paper\'s date'; } }
    const h = hist[s(p.id)] ? 12 : 0;
    const total = name + addr + date + h;
    const why = [nameWhy, addrWhy, dateWhy && (date > 0 ? dateWhy : '⚠ ' + dateWhy), h ? 'this vendor was filed on this job before' : ''].filter(Boolean).join(' · ');
    return { pid: s(p.id), name: s(p.name || p.title || p.client), address: s(p.address || p.jobAddress), status: s(p.status), pm: s(p.pm || p.projectManager), score: total, nameScore: name, addr: addr, date: date, hist: h, why: why };
  }).filter(function(x){ return x.nameScore >= 35 || x.addr > 0; }).sort(function(a, b){ return b.score - a.score || b.nameScore - a.nameScore || (a.name < b.name ? -1 : 1); });
  const best = scored[0] || null, second = scored[1] || null;
  const top = scored.slice(0, 3);
  let state = 'unsorted', why = '';
  if (best && best.score >= 90 && (!second || best.score - second.score >= 25) && (best.nameScore >= 85 || (best.addr >= 25 && best.nameScore >= 50))) { state = 'filed'; why = best.why; }
  else if (best && best.score >= 40) { state = 'confirm'; why = 'close call — ' + top.map(function(x){ return '\'' + x.name + '\' ' + x.score; }).join(', '); }
  else why = doc.po || doc.shipTo ? 'no CRM job matches "' + s(doc.po || doc.shipTo) + '"' : 'the paper names no job / PO / address the CRM knows';
  let suggestions = top;
  if (state === 'unsorted' && !top.length) {   /* nothing scored: the open jobs most recently worked, as a starting point */
    suggestions = projects.filter(function(p){ return !CLOSED.test(s(p.status)); }).sort(function(a, b){ return s(b.updatedAt || b.createdAt) < s(a.updatedAt || a.createdAt) ? -1 : 1; }).slice(0, 3)
      .map(function(p){ return { pid: s(p.id), name: s(p.name || p.title || p.client), address: s(p.address || p.jobAddress), status: s(p.status), pm: s(p.pm), score: 0, why: 'recent open job (no match)' }; });
  }
  return { state: state, best: state === 'filed' ? best : null, top: state === 'filed' ? top : suggestions, why: why };
}
/* the bid site's job (portal jobs: { id, title, address }) — only when it is plainly the same name (never a guess) */
function matchBidJob(doc, jobs){
  const sc = arr(jobs).filter(function(j){ return s(j.id) && !/closed|lost|archiv/i.test(s(j.status)) && !j.archivedAt; }).map(function(j){ const t = s(j.title); return { id: s(j.id), title: t, score: Math.max(nameScore(doc.po, t), nameScore(s(doc.subject), t) * 0.9) }; })
    .filter(function(x){ return x.score >= 0.9; }).sort(function(a, b){ return b.score - a.score; });
  return sc.length === 1 || (sc.length > 1 && sc[0].score - sc[1].score >= 0.25) ? { id: sc[0].id, title: sc[0].title } : null;
}

/* ── 4. the row: what staff see (and what nobody else ever gets) ── */
function staffView(x){ return x; }
/* a sub / customer / supplier-portal view never carries a price, a line or the vendor's paper */
const PRICE_FIELDS = ['lines', 'subtotal', 'tax', 'freight', 'total', 'check', 'files', 'text'];
function publicView(x){ const o = {}; Object.keys(x || {}).forEach(function(k){ if (PRICE_FIELDS.indexOf(k) < 0) o[k] = x[k]; }); return o; }
const ROLE_NO = /marketing|crew|field|labor|helper|tech|driver|viewer|read.?only|sub(?:contractor)?$|supplier|customer/;
/* who may see / file / move supplier quotes: staff by ROLE (the office, admins, PMs, estimators …) — never marketing, crew, subs */
function canSee(who){
  if (!who || who.ok === false) return false;
  if (who.admin || who.office) return true;
  return !ROLE_NO.test(low(who.role)) && !ROLE_NO.test(low(who.profile));
}
const STATUSES = ['Quote', 'Ordered', 'Invoiced'];

module.exports = { KEY, STATUSES, STATUS_OF, classify, read, lines, sumCheck, match, matchBidJob, nameScore, words, addrKey, letterhead, vendorKey, docKindOf, canSee, publicView, staffView, money, ymd };
