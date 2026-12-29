/* netlify/functions/_lib/payplan.js — patch PAYCONTRACT (owner 12/11): "Make sure when I put employee contracts in here their pay structures
   sometimes can be unique and they need to be read by CRM and acted correctly everytime it's very important to be able to read and figure out
   how and what we are paying someone and why".

   ONE file, two homes (like payback.js): node require()s it (netlify/functions/pay-contract.js, tools/tests/test_PAYCONTRACT.mjs);
   tools/patch_PAYCONTRACT.py inlines the same text in index.html as <script id="gc-patch-payplan"> → window._gcPayPlan.
   Pure: no I/O, no timers, no logging.

   A PAY PLAN (one version per contract / offer letter / raise letter, every version kept):
     { id, version, kind: 'replaces' | 'amends', effective: 'YYYY-MM-DD', status: 'active' | 'archived', file: { ref, name },
       components: [ { id, type, label, quote, page, params, effective, end, state, why, numbersOk, group, confirm: { by, at } | null,
                       adminFix?, setAside? } ],
       questions: [ { id, q, compId, answer, by, at } ] }
   THE NO-GUESSING RULE (judge): a component is "read" only when the reader is confident, the quoted words hold every number it uses, a number
   written in words agrees with its figures, the words are in the paper (when the paper has words) and nothing else in the paper says another
   number for the same thing. Otherwise "check" (the admin types the number — an admin fix, kept with a note) or "conflict" (the admin picks one).
   NOTHING is used for pay until an admin taps ✅ Confirm on it (who / when kept), and a component with an open "Needs your answer" question waits.
   THE CALCULATOR (calc) never pays and never changes payroll: it lists what the confirmed contract says for a period — each line with its amount
   and a "why" (the component, the contract words, the page, the version) — what is earned but not payable yet (pending, with the trigger),
   what it could not figure (notes), and compare() warns when what payroll has differs. */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s%]/g, '')); return isFinite(x) ? x : 0; }
function has(v){ return v !== null && v !== undefined && v !== '' && isFinite(num(v)) && !(typeof v === 'string' && !/\d/.test(v)); }
function r2(v){ return Math.round((num(v) + 1e-9) * 100) / 100; }
function money(v){ var x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function pctTxt(v){ return (Math.round(num(v) * 10000) / 10000) + '%'; }
function d10(v){ var t = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ''; }
function dayMs(d){ return Date.parse(d + 'T12:00:00Z'); }
function addDays(d, n){ var x = new Date(dayMs(d) + n * 864e5); return x.toISOString().slice(0, 10); }
function daysBetween(a, b){ return Math.round((dayMs(b) - dayMs(a)) / 864e5); }
function inRange(d, from, to){ return !!d && (!from || d >= from) && (!to || d <= to); }
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function clip(v, n){ var t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

/* ── the kinds of pay a contract can hold ── */
var TYPES = {
  hourly: 'Hourly', salary: 'Salary', day_rate: 'Day rate', piece_rate: 'Piece rate / per unit', per_diem: 'Per diem', allowance: 'Allowance',
  mileage: 'Mileage', commission: 'Commission', tiered_commission: 'Tiered commission', bonus: 'Bonus', draw: 'Draw against commission',
  minimum: 'Guaranteed minimum', cap: 'Cap', holdback: 'Holdback', clawback: 'Clawback', raise: 'Raise', terms: 'Terms', other: 'Other'
};
/* the numbers a component USES, per type (each must stand in the quoted words) */
var NUMS = {
  hourly: ['rate', 'ot_multiplier', 'ot_after_weekly', 'ot_after_daily'], salary: ['annual', 'per_period'], day_rate: ['rate', 'half_day_rate'],
  piece_rate: ['rate'], per_diem: ['rate'], allowance: ['amount'], mileage: ['rate'], commission: ['pct'], tiered_commission: [],
  bonus: ['amount', 'pct', 'target_value'], draw: ['amount'], minimum: ['amount'], cap: ['amount'], holdback: ['pct', 'release_days'],
  clawback: ['days', 'pct'], raise: ['rate', 'annual', 'pct_increase'], terms: [], other: []
};
var FREQ = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
function freqKey(v){ var t = low(v).replace(/[^a-z]/g, ''); if (/^(bi)?weekly$/.test(t)) return t; if (/everyotherweek|every2weeks|everytwoweeks|fortnight/.test(t)) return 'biweekly'; if (/semimonthly|twiceamonth|twicemonthly/.test(t)) return 'semimonthly'; if (/^monthly$|onceamonth/.test(t)) return 'monthly'; if (/weekly|everyweek/.test(t)) return 'weekly'; return ''; }

/* ── numbers in words ── */
var UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
var TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
var TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
var SCALE = { thousand: 1e3, million: 1e6 };
function isNumWord(x){ return x in UNITS || x in TEENS || x in TENS || x === 'hundred' || x in SCALE; }
/* strict: null when the words do not make one clean number */
function wordsValue(toks){
  var total = 0, seg = 0, last = '', scale = Infinity, any = false;
  for (var i = 0; i < toks.length; i++) {
    var x = toks[i];
    if (x === 'and') { if (!any || i === toks.length - 1) return null; continue; }
    if (x in UNITS) { if (last === 'unit' || last === 'teen') return null; seg += UNITS[x]; last = 'unit'; }
    else if (x in TEENS) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += TEENS[x]; last = 'teen'; }
    else if (x in TENS) { if (last === 'unit' || last === 'teen' || last === 'tens') return null; seg += TENS[x]; last = 'tens'; }
    else if (x === 'hundred') { if (!(seg > 0 && seg < 100) || last === 'tens') return null; seg *= 100; last = 'hundred'; }
    else if (x in SCALE) { if (!(seg > 0) || SCALE[x] >= scale) return null; total += seg * SCALE[x]; scale = SCALE[x]; seg = 0; last = 'scale'; }
    else return null;
    any = true;
  }
  return any ? total + seg : null;
}
function toks(t){ return low(t).replace(/[^a-z0-9\s\/-]/g, ' ').split(/[\s-]+/).filter(Boolean); }
/* every run of number words in a text → [{ v, end (token index after it), words }] */
function wordRuns(t){
  var tk = toks(t), out = [], i = 0;
  while (i < tk.length) {
    if (isNumWord(tk[i])) {
      var j = i; while (j < tk.length && (isNumWord(tk[j]) || (tk[j] === 'and' && j + 1 < tk.length && isNumWord(tk[j + 1])))) j++;
      var w = tk.slice(i, j), v = wordsValue(w), k = j, cents = null, m;
      if (tk[k] === 'dollars' || tk[k] === 'dollar') k++;
      if (tk[k] === 'and' && (m = /^(\d{1,2})\/100$/.exec(s(tk[k + 1])))) cents = +m[1];
      if (v != null) out.push({ v: v + (cents != null ? cents / 100 : 0), words: w.join(' '), unit: s(tk[j]) });
      if (v != null && cents != null) out.push({ v: v, words: w.join(' '), unit: s(tk[j]) });
      i = j;
    } else i++;
  }
  return out;
}
/* every figure in a text: "$1,250.50", "22.50", "5%", "1.5x", "$100k" */
function figures(t){
  var out = [], rx = /\d[\d,]*(?:\.\d+)?\s*(k\b)?/gi, m, q = String(t || '');
  while ((m = rx.exec(q))) {
    var raw = m[0].replace(/\s*k$/i, '').trim(); if (/^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(raw.replace(/,$/, ''))) {
      var v = parseFloat(raw.replace(/,/g, '')); if (isFinite(v)) { out.push(v); if (m[1]) out.push(v * 1000); }
    }
  }
  return out;
}
function numbersIn(t){ return figures(t).concat(wordRuns(t).map(function(w){ return w.v; })); }
function holds(t, v){ var a = num(v); return numbersIn(t).some(function(x){ return Math.abs(x - a) < 0.0051; }); }
/* "Twenty-Two Dollars ($20.00)" / "$500 (four hundred dollars)" / "five percent (6%)": a number in words next to a figure that differs */
function clashes(t){
  var q = String(t || ''), out = [], m;
  var rx1 = /([A-Za-z][A-Za-z\s-]{2,120}?)\s*(?:dollars?|percent|per\s*cent)?\s*(?:and\s+(\d{1,2})\/100\s*)?\(\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*%?\s*\)/gi;
  while ((m = rx1.exec(q))) {
    var tk = toks(m[1]); while (tk.length && /^(dollars?|percent|per|cent)$/.test(tk[tk.length - 1])) tk.pop(); var k = tk.length; while (k > 0 && (isNumWord(tk[k - 1]) || tk[k - 1] === 'and')) k--;
    var w = tk.slice(k); while (w.length && w[0] === 'and') w.shift(); if (!w.length) continue;
    var wv = wordsValue(w); if (wv == null) continue; if (m[2]) wv += (+m[2]) / 100;
    var fv = parseFloat(m[3].replace(/,/g, '')); if (Math.abs(wv - fv) > 0.0051 && Math.abs(wv - Math.floor(fv)) > 0.0051) out.push({ words: w.join(' '), wordsValue: wv, figure: fv });
  }
  var rx2 = /\$?\s*(\d[\d,]*(?:\.\d+)?)\s*%?\s*\(\s*([A-Za-z][A-Za-z\s-]{2,120}?)\s*(?:dollars?|percent|per\s*cent)?\s*\)/gi;
  while ((m = rx2.exec(q))) {
    var w2 = toks(m[2]).filter(function(x){ return x !== 'dollars' && x !== 'dollar' && x !== 'percent'; }); if (!w2.length || !w2.every(function(x){ return isNumWord(x) || x === 'and'; })) continue;
    var v2 = wordsValue(w2), f2 = parseFloat(m[1].replace(/,/g, '')); if (v2 != null && Math.abs(v2 - f2) > 0.0051 && Math.abs(v2 - Math.floor(f2)) > 0.0051) out.push({ words: w2.join(' '), wordsValue: v2, figure: f2 });
  }
  return out;
}
function squash(t){ return low(t).replace(/[^a-z0-9]+/g, ''); }

/* the numbers a component uses (flat), with the param they came from */
function usedNumbers(c){
  var p = c.params || {}, out = [];
  (NUMS[c.type] || []).forEach(function(k){ if (has(p[k]) && num(p[k]) !== 0) out.push({ k: k, v: num(p[k]) }); });
  if (c.type === 'tiered_commission') arr(p.tiers).forEach(function(t, i){ ['from', 'to', 'pct'].forEach(function(k){ if (t && has(t[k]) && num(t[k]) !== 0) out.push({ k: 'tiers[' + i + '].' + k, v: num(t[k]) }); }); });
  if (c.type === 'bonus') arr(p.dates).forEach(function(t, i){ if (t && has(t.amount) && num(t.amount) !== 0) out.push({ k: 'dates[' + i + '].amount', v: num(t.amount) }); });
  return out;
}
/* the main number of a component (what two components disagree on) and what tells two of the same type apart */
function mainNumber(c){ var u = usedNumbers(c); return u.length ? u[0].v : null; }
function sameThing(a, b){
  if (a.type !== b.type || a.type === 'other' || a.type === 'terms' || a.type === 'bonus' || a.type === 'raise') return false;
  var p = a.params || {}, q = b.params || {};
  if (/commission/.test(a.type) && (low(p.basis) !== low(q.basis) || low(p.jobs) !== low(q.jobs) || low(p.earned) !== low(q.earned))) return false;
  if (a.type === 'piece_rate' && unitKey(p.unit) !== unitKey(q.unit)) return false;
  if (a.type === 'allowance' && low(p.kind) !== low(q.kind)) return false;
  if (a.type === 'per_diem' && low(p.per) !== low(q.per)) return false;
  var ae = d10(a.effective), aE = d10(a.end), be = d10(b.effective), bE = d10(b.end);
  if ((aE && be && aE < be) || (bE && ae && bE < ae)) return false;   /* one ends before the other starts (probation → raise) */
  return true;
}
function unitKey(u){ var t = low(u).replace(/[^a-z]/g, ''); if (/^(sq|square|squares|sqs)$/.test(t)) return 'square'; if (/^(lf|linearfoot|linearfeet|lnft|foot|feet|ft)$/.test(t)) return 'lf'; if (/^(sf|squarefoot|squarefeet|sqft)$/.test(t)) return 'sf'; if (/^jobs?$/.test(t)) return 'job'; return t; }

var NORM = { day: 'day_rate', dayrate: 'day_rate', piece: 'piece_rate', per_unit: 'piece_rate', unit: 'piece_rate', perdiem: 'per_diem', vehicle_allowance: 'allowance',
  phone_allowance: 'allowance', tool_allowance: 'allowance', tiered: 'tiered_commission', sliding_commission: 'tiered_commission', retention_bonus: 'bonus',
  profit_share: 'bonus', guaranteed_minimum: 'minimum', guarantee: 'minimum', probation: 'hourly', worker_type: 'terms', pay_frequency: 'terms' };
function normType(t){ var x = low(t).replace(/[\s-]+/g, '_'); if (TYPES[x]) return x; return NORM[x] || 'other'; }

/* ── the reader's answer → a draft plan (no guessing) ── */
function judge(out, docText, opts){
  out = out && typeof out === 'object' ? out : {}; opts = opts || {};
  var text = s(docText), sq = squash(text), canCheckText = text.length >= 200;
  var comps = arr(out.components).slice(0, 40).map(function(c, i){
    c = c || {};
    var type = normType(c.type), params = c.params && typeof c.params === 'object' ? JSON.parse(JSON.stringify(c.params)) : {};
    if (low(c.type) === 'vehicle_allowance' && !params.kind) params.kind = 'vehicle'; if (low(c.type) === 'phone_allowance' && !params.kind) params.kind = 'phone'; if (low(c.type) === 'tool_allowance' && !params.kind) params.kind = 'tool';
    if (low(c.type) === 'retention_bonus' && !params.kind) params.kind = 'retention'; if (low(c.type) === 'profit_share' && !params.kind) params.kind = 'profit_share';
    var comp = { id: 'c' + (i + 1), type: type, label: clip(c.label, 80) || TYPES[type], quote: clip(c.quote, 600), page: +c.page > 0 ? Math.round(+c.page) : null,
      params: params, effective: d10(c.effective_date), end: d10(c.end_date), notes: clip(c.notes, 200), state: 'read', why: [], numbersOk: true, confirm: null };
    if (type === 'other' && low(c.type) !== 'other') comp.label = clip(c.label || c.type, 80);
    var why = comp.why;
    if (!comp.quote) { why.push('no contract words quoted'); comp.numbersOk = false; }
    usedNumbers(comp).forEach(function(n){ if (comp.quote && !holds(comp.quote, n.v)) { why.push('the quoted words do not say ' + n.v + ' (' + n.k + ')'); comp.numbersOk = false; } });
    var cl = clashes(comp.quote); cl.forEach(function(x){ why.push('the words say ' + x.wordsValue + ' ("' + x.words + '") but the figure says ' + x.figure); comp.numbersOk = false; });
    if (comp.quote && canCheckText && sq.indexOf(squash(comp.quote)) < 0) why.push('these words were not found in the paper');
    if (c.confident !== true) why.push('the reader is not sure');
    if (type === 'other') { comp.state = 'other'; }
    else if (c.conflict === true) { comp.state = 'conflict'; why.push(clip(c.notes, 160) || 'the paper says different numbers for this'); }
    else if (why.length) comp.state = 'check';
    return comp;
  });
  /* the same thing with two different numbers → both flagged, neither chosen */
  var g = 0;
  comps.forEach(function(a, i){ comps.forEach(function(b, j){
    if (j <= i || !sameThing(a, b)) return; var x = mainNumber(a), y = mainNumber(b); if (x == null || y == null || Math.abs(x - y) < 0.005) return;
    var grp = a.group || b.group || ('g' + (++g)); [a, b].forEach(function(c){ c.group = grp; if (c.state !== 'other') { c.state = 'conflict'; if (c.why.indexOf('two different numbers in the paper for the same pay') < 0) c.why.push('two different numbers in the paper for the same pay'); } });
  }); });
  comps.forEach(function(c){ if (c.state === 'conflict' && !c.group) c.group = 'g' + (++g); c.why = c.why.join('; '); });
  /* questions: the reader's + the ones the rules always ask */
  var qs = [];
  function ask(q, compId){ if (!qs.some(function(x){ return x.q === q && x.compId === compId; })) qs.push({ id: 'q' + (qs.length + 1), q: clip(q, 300), compId: compId || '', answer: '', by: '', at: '' }); }
  arr(out.questions).slice(0, 20).forEach(function(q){ var ix = q && +q.component_index; ask(q && q.question, ix >= 0 && comps[ix] ? comps[ix].id : ''); });
  comps.forEach(function(c){
    var p = c.params;
    if (/commission/.test(c.type) && low(p.basis) === 'gross_profit' && !s(p.profit_definition)) ask('Commission is a % of "profit", but the contract does not say how profit is figured (which costs come off, overhead?). How do we figure it?', c.id);
    if (/commission/.test(c.type) && !s(p.basis)) ask('A % of what? The contract does not say what the commission is figured on (contract price, gross profit, cash collected).', c.id);
    if (/commission/.test(c.type) && !s(p.earned)) ask('When is this commission earned — when the contract is signed, when the job is completed, or when the customer pays?', c.id);
    if (c.type === 'hourly' && p.exempt !== true && !has(p.ot_multiplier) && !has(p.ot_after_weekly) && !has(p.ot_after_daily)) ask('The contract does not state overtime. Pay 1.5× over 40 hours a week (the federal rule for hourly, non-exempt)?', c.id);
    if (c.type === 'bonus' && low(p.kind) === 'performance' && !has(p.target_value)) ask('The bonus depends on performance, but no target number is stated. What is the target?', c.id);
    if (c.type === 'draw' && typeof p.recoverable !== 'boolean') ask('Is the draw paid back out of later commission (recoverable), or kept even when commission is short?', c.id);
    if (c.type === 'clawback' && !has(p.days)) ask('How many days after the job does a callback take the commission back?', c.id);
  });
  var terms = out.terms && typeof out.terms === 'object' ? out.terms : {};
  var effective = d10(terms.effective_date && terms.effective_date.value) || d10(terms.start_date && terms.start_date.value);
  if (!effective) ask('The paper does not give a start / effective date. From what date does this pay apply?', '');
  var termsComp = null;
  if (['worker_type', 'pay_frequency', 'start_date', 'effective_date', 'end_date'].some(function(k){ return terms[k] && s(terms[k].value); })) {
    var tq = ['worker_type', 'pay_frequency', 'start_date', 'effective_date', 'end_date'].map(function(k){ return terms[k] && s(terms[k].quote); }).filter(Boolean);
    var uniq = tq.filter(function(x, i){ return tq.indexOf(x) === i; });
    termsComp = { id: 'c' + (comps.length + 1), type: 'terms', label: 'Terms', quote: clip(uniq.join(' … '), 600), page: (terms.worker_type && +terms.worker_type.page) || (terms.pay_frequency && +terms.pay_frequency.page) || null,
      params: { worker_type: s(terms.worker_type && terms.worker_type.value), pay_frequency: freqKey(terms.pay_frequency && terms.pay_frequency.value) || s(terms.pay_frequency && terms.pay_frequency.value),
        start_date: d10(terms.start_date && terms.start_date.value), effective_date: d10(terms.effective_date && terms.effective_date.value), end_date: d10(terms.end_date && terms.end_date.value) },
      effective: '', end: '', state: 'read', why: '', numbersOk: true, confirm: null };
    if (!termsComp.quote) { termsComp.state = 'check'; termsComp.why = 'no contract words quoted'; termsComp.numbersOk = false; }
    comps.push(termsComp);
  }
  return { kind: low(out.document_kind) === 'amendment' ? 'amends' : 'replaces', effective: effective, end: d10(terms.end_date && terms.end_date.value),
    components: comps, questions: qs, notes: clip(out.notes, 300), status: 'active' };
}

/* ── which pay is in effect on a date ── */
function compKey(c){ var p = c.params || {}; return c.type + '|' + (/commission/.test(c.type) ? low(p.basis) + '|' + low(p.jobs) : c.type === 'piece_rate' ? unitKey(p.unit) : c.type === 'allowance' ? low(p.kind) : c.type === 'per_diem' ? low(p.per) : c.type === 'bonus' ? c.id : ''); }
function liveVersions(versions){ return arr(versions).filter(function(v){ return v && v.status !== 'archived' && d10(v.effective); }).slice().sort(function(a, b){ return d10(a.effective) < d10(b.effective) ? -1 : d10(a.effective) > d10(b.effective) ? 1 : (num(a.version) - num(b.version)); }); }
/* the components in effect on date d (a contract replaces what came before; an amendment / raise letter replaces only what it names) */
function planAt(versions, d){
  var L = liveVersions(versions).filter(function(v){ return d10(v.effective) <= d && (!d10(v.end) || d10(v.end) >= d); });
  var base = -1; L.forEach(function(v, i){ if (v.kind !== 'amends') base = i; });
  var use = base >= 0 ? L.slice(base) : L, comps = [], terms = null;
  use.forEach(function(v){
    var mine = arr(v.components).map(function(c){ return Object.assign({}, c, { _v: v }); });
    if (v.kind === 'amends') { var keys = mine.map(compKey); comps = comps.filter(function(c){ return keys.indexOf(compKey(c)) < 0; }); }
    comps = comps.concat(mine);
  });
  comps.forEach(function(c){ if (c.type === 'terms' && usable(c, c._v)) terms = c; });
  return { comps: comps.filter(function(c){ return (!d10(c.effective) || d10(c.effective) <= d) && (!d10(c.end) || d10(c.end) >= d); }), terms: terms, version: use.length ? use[use.length - 1] : null };
}
function openQuestion(c, plan){ return arr(plan && plan.questions).find(function(q){ return q && q.compId === c.id && !s(q.answer); }) || null; }
/* used for pay ONLY when an admin confirmed it, it was not set aside, and its questions are answered */
function usable(c, plan){ return !!(c && c.confirm && s(c.confirm.by) && s(c.confirm.at) && !c.setAside && c.state !== 'check' && !openQuestion(c, plan)); }
function answersFor(c, plan){ return arr(plan && plan.questions).filter(function(q){ return q && q.compId === c.id && s(q.answer); }); }

/* ── plain words for one component ── */
function ruleText(c){
  var p = c.params || {}, t = c.type;
  var jobs = { sold: 'jobs they sold', pm: 'jobs they run as PM', sold_or_pm: 'jobs they sold or run as PM', all: 'all company jobs' }[low(p.jobs)] || 'their jobs';
  var basis = { contract: 'the contract price', gross_profit: 'gross profit', collected: 'cash collected' }[low(p.basis)] || 'an amount the contract does not name';
  var earned = { signed: 'when the contract is signed', completed: 'when the job is completed', collected: 'as the customer pays' }[low(p.earned)] || (low(p.basis) === 'gross_profit' && low(p.pay_when) !== 'paid_in_full' ? 'as the customer pays (company rule: commission on gross profit is paid per payment received)' : '(when earned is not stated)');
  var per = function(x){ return x ? ' per ' + String(x).replace(/_/g, ' ') : ''; };
  if (t === 'hourly') return money(p.rate) + ' an hour' + (p.exempt === true ? ' (exempt — no overtime)' : has(p.ot_multiplier) || has(p.ot_after_weekly) || has(p.ot_after_daily) ? '; overtime ' + (num(p.ot_multiplier) || 1.5) + '× over ' + (has(p.ot_after_daily) ? num(p.ot_after_daily) + ' hours a day' : (num(p.ot_after_weekly) || 40) + ' hours a week') : '; overtime not stated in the contract');
  if (t === 'salary') return (has(p.annual) ? money(p.annual) + ' a year' : money(p.per_period) + ' a pay period') + (p.exempt === true ? ' (exempt)' : p.exempt === false ? ' (non-exempt)' : '');
  if (t === 'day_rate') return money(p.rate) + ' a day worked' + (has(p.half_day_rate) ? ', ' + money(p.half_day_rate) + ' a half day' : '');
  if (t === 'piece_rate') return money(p.rate) + ' per ' + (s(p.unit) || 'unit');
  if (t === 'per_diem') return money(p.rate) + per(p.per || 'day worked');
  if (t === 'allowance') return (s(p.kind) ? s(p.kind) + ' allowance ' : 'allowance ') + money(p.amount) + per(p.per || 'pay period');
  if (t === 'mileage') return money(p.rate) + ' a mile';
  if (t === 'commission') return pctTxt(p.pct) + ' of ' + basis + ' on ' + jobs + ', earned ' + earned + (low(p.pay_when) === 'paid_in_full' ? ', paid once the customer has paid in full' : low(p.pay_when) === 'collected' ? ', paid as the customer pays' : '');
  if (t === 'tiered_commission') return 'sliding commission on ' + basis + ' (' + jobs + ', ' + earned + '): ' + arr(p.tiers).map(function(x){ return pctTxt(x.pct) + ' ' + (has(x.to) ? money(x.from || 0) + '–' + money(x.to) : 'over ' + money(x.from || 0)); }).join(', ') + (low(p.mode) === 'whole' ? ' (the rate reached applies to all of it)' : ' (each rate on its own band)') + (p.measure ? ', counted per ' + p.measure : '');
  if (t === 'bonus') { var k = low(p.kind); if (k === 'performance') return money(p.amount) + ' bonus when ' + (s(p.target_metric) || 'the target') + ' reaches ' + (has(p.target_value) ? num(p.target_value) : '(target not stated)'); if (k === 'profit_share') return pctTxt(p.pct) + ' of company profit'; if (k === 'retention') return 'retention bonus: ' + arr(p.dates).map(function(x){ return money(x.amount) + ' on ' + d10(x.date); }).join(', '); return money(p.amount) + ' bonus' + (arr(p.dates).length ? ' on ' + arr(p.dates).map(function(x){ return d10(x.date); }).join(', ') : per(p.per)); }
  if (t === 'draw') return money(p.amount) + ' draw' + per(p.per || 'pay period') + ' against commission — ' + (p.recoverable === true ? 'recoverable (paid back from later commission)' : p.recoverable === false ? 'not recoverable' : 'recoverable? not stated');
  if (t === 'minimum') return 'guaranteed at least ' + money(p.amount) + per(p.per || 'pay period');
  if (t === 'cap') return (low(p.applies_to) === 'total' ? 'total pay' : 'commission') + ' capped at ' + money(p.amount) + per(p.per || 'pay period');
  if (t === 'holdback') return pctTxt(p.pct) + ' of commission held back' + (s(p.release_when) ? ', released ' + s(p.release_when) : has(p.release_days) ? ', released after ' + num(p.release_days) + ' days' : '');
  if (t === 'clawback') return (has(p.pct) ? pctTxt(p.pct) : 'all') + ' of the job\'s commission taken back for a callback within ' + (has(p.days) ? num(p.days) : '?') + ' days of completion';
  if (t === 'raise') return 'raise to ' + (has(p.rate) ? money(p.rate) + ' an hour' : has(p.annual) ? money(p.annual) + ' a year' : pctTxt(p.pct_increase) + ' more') + (c.effective ? ' from ' + c.effective : '');
  if (t === 'terms') return [s(p.worker_type) ? s(p.worker_type) : '', s(p.pay_frequency) ? 'paid ' + s(p.pay_frequency) : '', d10(p.start_date) ? 'starts ' + d10(p.start_date) : '', d10(p.end_date) ? 'ends ' + d10(p.end_date) : ''].filter(Boolean).join(' · ') || 'terms';
  return 'not calculated — pay by hand: "' + clip(c.quote, 140) + '"';
}
function cite(c){ return '"' + clip(c.quote, 220) + '"' + (c.page ? ' (p. ' + c.page + ')' : '') + (c._v ? ' — contract v' + (c._v.version || 1) + (c._v.file && c._v.file.name ? ' ' + clip(c._v.file.name, 60) : '') : ''); }

/* ── "How we pay <name> and why" ── */
function summary(versions, name, onDate){
  var L = arr(versions).slice().sort(function(a, b){ return num(b.version) - num(a.version); });
  var cur = onDate ? planAt(versions, onDate) : null;
  return { title: 'How we pay ' + (s(name) || 'this person') + ' and why', now: cur ? cur.comps.filter(function(c){ return usable(c, c._v); }).map(function(c){ return { id: c.id, type: TYPES[c.type], rule: ruleText(c), words: cite(c), from: c.effective || d10(c._v && c._v.effective), to: c.end || '', answers: answersFor(c, c._v).map(function(q){ return q.q + ' → ' + q.answer + ' (' + q.by + ', ' + s(q.at).slice(0, 10) + ')'; }) }; }) : [],
    versions: L.map(function(v){ return { version: v.version, kind: v.kind, effective: d10(v.effective) || '(no date yet)', status: v.status, file: v.file && v.file.name,
      parts: arr(v.components).map(function(c){ return { id: c.id, type: TYPES[c.type] || c.type, rule: ruleText(c), words: '"' + clip(c.quote, 300) + '"' + (c.page ? ' (p. ' + c.page + ')' : ''), from: c.effective || d10(v.effective), to: c.end || '',
        status: c.setAside ? 'set aside' : usable(c, v) ? 'confirmed by ' + c.confirm.by + ' ' + s(c.confirm.at).slice(0, 10) : openQuestion(c, v) ? 'waiting on your answer' : c.state === 'check' ? 'needs a check' : c.state === 'conflict' ? 'conflict — pick one' : 'not confirmed yet',
        adminFix: c.adminFix ? c.adminFix.note + ' (' + c.adminFix.by + ')' : '' }; }),
      answers: arr(v.questions).filter(function(q){ return s(q.answer); }).map(function(q){ return { q: q.q, a: q.answer, by: q.by, at: s(q.at).slice(0, 10) }; }),
      open: arr(v.questions).filter(function(q){ return !s(q.answer); }).map(function(q){ return q.q; }) }; }) };
}

/* ── THE CALCULATOR ── inputs:
   { from, to, days: [{ date, hours }], daysWorked: [date], nightsAway, units: [{ unit, qty, date }], miles, jobs: [{ id, name, roles: ['sold','pm'],
     contract, gp, signedAt, completedAt, paidInFullAt, collections: [{ date, amount }] }], allJobs, callbacks: [{ jobId, date, paidCommission }],
     metrics: { <name>: value }, companyProfit, drawBalance, tierPrior: { <compId>: amount }, capUsed: { <compId>: amount }, employed }
   opts: { weekOf(date) → week key, frequency: 'weekly' (fallback when the contract does not say) } */
function weekMon(d){ var x = new Date(dayMs(d)); var wd = (x.getUTCDay() + 6) % 7; return addDays(d, -wd); }
function calc(versions, inp, opts){
  inp = inp || {}; opts = opts || {};
  var from = d10(inp.from), to = d10(inp.to), lines = [], pending = [], notes = [], info = [], seen = {};
  var weekOf = typeof opts.weekOf === 'function' ? opts.weekOf : weekMon;
  if (!from || !to || to < from) return { lines: [], pending: [], notes: ['No pay period.'], info: [], total: 0 };
  var periodDays = daysBetween(from, to) + 1, end = planAt(versions, to);
  function note(c, t){ var k = (c ? c.id : '') + t; if (seen[k]) return; seen[k] = 1; notes.push((c ? TYPES[c.type] + ': ' : '') + t); }
  function line(c, amount, why, extra){ lines.push(Object.assign({ compId: c.id, type: c.type, label: c.label || TYPES[c.type], amount: r2(amount), why: why, words: cite(c), version: c._v ? c._v.version : null }, extra || {})); }
  function at(d){ var p = planAt(versions, d); return p.comps.filter(function(c){ var ok = usable(c, c._v); if (!ok && c.confirm && openQuestion(c, c._v)) note(c, 'waiting on your answer — ' + openQuestion(c, c._v).q); return ok; }); }
  var termsFreq = end.terms && freqKey(end.terms.params.pay_frequency);
  var freq = termsFreq || freqKey(opts.frequency) || '';
  var perYear = FREQ[freq] || 0;
  var freqWhy = termsFreq ? 'paid ' + freq + ' (contract)' : freq ? 'paid ' + freq + ' (Payroll setup — the contract does not say)' : '';
  /* PAYBIWEEKLY (owner 12/18): W-2 pay goes out every 2 weeks (ADP). A run's own length decides the share of a yearly amount: a 14-day run is
     1/26 of the year even when the contract or an old profile says "weekly" (that used to pay half the salary). */
  var runFreq = periodDays >= 13 && periodDays <= 15 ? 'biweekly' : periodDays >= 6 && periodDays <= 8 ? 'weekly' : '';
  /* patch PAYREL (owner 12/28): paid on the 1st and the 15th: 24 checks a year, whatever the days the check covers */
  if (freqKey(opts.frequency) === 'semimonthly' && freq !== 'semimonthly') {
    if (termsFreq) info.push('The contract says paid ' + termsFreq + '; payroll goes out on the 1st and the 15th, 24 checks a year.');
    freq = 'semimonthly'; perYear = FREQ[freq]; freqWhy = 'paid on the 1st and the 15th, 24 checks a year'; runFreq = '';
  }
  if (runFreq && (!freq || freq === 'weekly' || freq === 'biweekly') && freq !== runFreq) {
    if (termsFreq === 'weekly' && runFreq === 'biweekly') info.push('The contract says paid weekly; W-2 payroll is every 2 weeks (ADP), so this ' + periodDays + '-day check carries two weeks of pay.');
    freqWhy = 'this check covers ' + periodDays + ' days — paid ' + (runFreq === 'biweekly' ? 'every 2 weeks' : 'weekly') + (termsFreq ? ' (the contract says ' + termsFreq + ')' : '');
    freq = runFreq; perYear = FREQ[freq];
  }
  /* OWNER ANSWER 3 (12/13): a monthly item (allowance, monthly bonus, monthly draw) is paid ONCE a month, in full, on the first payroll of the
     month — never split across checks. The first payroll of the month: this check's pay date, when the check before it (one pay frequency
     earlier) was paid in an earlier month. The caller may say it outright (inp.firstOfMonth). */
  var payDate = d10(inp.payDate) || to;
  var step = { weekly: 7, biweekly: 14, semimonthly: 15, monthly: 31 }[freq] || periodDays;
  var firstOfMonth = typeof inp.firstOfMonth === 'boolean' ? inp.firstOfMonth : (freq === 'semimonthly' ? +payDate.slice(8) >= 25 || +payDate.slice(8) <= 5 : addDays(payDate, -step).slice(0, 7) < payDate.slice(0, 7));   /* patch PAYREL: of the 1st and the 15th, the 1st (paid on the last business day before when it is a weekend or a holiday) */
  var moDay = freq === 'semimonthly' && firstOfMonth && +payDate.slice(8) >= 25 ? addDays(payDate, 8) : payDate, monthName = MONTHS[+moDay.slice(5, 7) - 1] + ' ' + moDay.slice(0, 4);
  function monthly(c, amt, what){
    if (firstOfMonth) line(c, amt, money(amt) + ' a month' + (what ? ' ' + what : '') + ' — paid once a month, in full, on the first payroll of ' + monthName + ' (pay date ' + payDate + ')', { monthly: true });
    else info.push((c.label || TYPES[c.type]) + ': ' + money(amt) + ' a month — paid on the first payroll of ' + monthName + ', not on this check (pay date ' + payDate + ')');
  }
  /* raises on a date: the base rate on day d */
  function rateOn(c, d, comps){
    var p = c.params || {}, rate = num(c.type === 'salary' ? p.annual : p.rate), src = null;
    comps.filter(function(r){ return r.type === 'raise' && (low(r.params.applies_to) || 'hourly') === c.type && (!d10(r.effective) || d10(r.effective) <= d); })
      .sort(function(a, b){ return d10(a.effective) < d10(b.effective) ? -1 : 1; })
      .forEach(function(r){ var q = r.params; if (c.type === 'salary' && has(q.annual)) rate = num(q.annual); else if (c.type !== 'salary' && has(q.rate)) rate = num(q.rate); else if (has(q.pct_increase)) rate = r2(rate * (1 + num(q.pct_increase) / 100)); src = r; });
    return { rate: rate, raise: src };
  }
  /* 1. hourly — day by day, overtime by the work week */
  var dayList = arr(inp.days).filter(function(x){ return x && inRange(d10(x.date), from, to) && num(x.hours) > 0; }).slice().sort(function(a, b){ return d10(a.date) < d10(b.date) ? -1 : 1; });
  var weekHours = {}, hourly = {};
  arr(inp.priorWeekHours && Object.keys(inp.priorWeekHours)).forEach(function(k){ weekHours[k] = num(inp.priorWeekHours[k]); });
  dayList.forEach(function(x){
    var d = d10(x.date), comps = at(d), c = comps.find(function(k){ return k.type === 'hourly'; }); if (!c) return;
    var p = c.params, rr = rateOn(c, d, comps), rate = rr.rate, h = num(x.hours), wk = weekOf(d), before = weekHours[wk] || 0;
    var mult = num(p.ot_multiplier) || 1.5, otStated = has(p.ot_multiplier) || has(p.ot_after_weekly) || has(p.ot_after_daily), exempt = p.exempt === true;
    var weekly = has(p.ot_after_weekly) ? num(p.ot_after_weekly) : 40, daily = has(p.ot_after_daily) ? num(p.ot_after_daily) : 0;
    if (!otStated && !exempt) { var ans = answersFor(c, c._v).find(function(q){ return /overtime/i.test(q.q); }); if (ans && /^(y|yes|ok|okay|1\.5|correct|right)/i.test(s(ans.answer))) otStated = true; }
    var reg = h, ot = 0;
    if (!exempt && otStated) {
      if (daily > 0) { ot = Math.max(0, h - daily); reg = h - ot; }
      var over = Math.max(0, before + reg - weekly); if (has(p.ot_after_weekly) || !daily) { var mv = Math.min(reg, over); reg -= mv; ot += mv; }
    }
    weekHours[wk] = before + h;
    var key = c.id + '|' + rate + '|' + (rr.raise ? rr.raise.id : '');
    var b = hourly[key] = hourly[key] || { c: c, rate: rate, raise: rr.raise, reg: 0, ot: 0, mult: mult, otOn: !exempt && otStated, exempt: exempt, rule: daily > 0 ? 'over ' + daily + ' a day' : 'over ' + weekly + ' a week' };
    b.reg += reg; b.ot += ot;
    if (!exempt && !otStated && before + h > 40) note(c, 'more than 40 hours in the week of ' + wk + ' and the contract does not state overtime — answer the question on the contract');
  });
  Object.keys(hourly).forEach(function(k){
    var b = hourly[k], c = b.c, rw = b.raise ? ' (raise: ' + cite(b.raise) + ')' : '';
    if (b.reg > 0) line(c, b.reg * b.rate, r2(b.reg) + ' regular hours × ' + money(b.rate) + '/hr' + rw, { hours: r2(b.reg), rate: b.rate });
    if (b.ot > 0) line(c, b.ot * b.rate * b.mult, r2(b.ot) + ' overtime hours × ' + money(b.rate) + ' × ' + b.mult + ' (' + b.rule + ')' + rw, { hours: r2(b.ot), rate: b.rate, ot: true });
  });
  /* 2. salary — split by the days of the period each rate is in effect */
  var salBy = {};
  for (var i = 0; i < periodDays; i++) {
    var d = addDays(from, i), comps = at(d), c = comps.find(function(k){ return k.type === 'salary'; }); if (!c) continue;
    var rr = rateOn(c, d, comps), key = c.id + '|' + rr.rate + '|' + (has(c.params.per_period) && !rr.raise ? 'pp' : 'yr');
    var b = salBy[key] = salBy[key] || { c: c, rate: rr.rate, raise: rr.raise, days: 0, pp: has(c.params.per_period) && !rr.raise };
    b.days++;
  }
  Object.keys(salBy).forEach(function(k){
    var b = salBy[k], c = b.c, share = b.days / periodDays, rw = b.raise ? ' (raise: ' + cite(b.raise) + ')' : '';
    if (b.pp && freq === 'semimonthly' && termsFreq !== 'semimonthly') note(c, 'the contract states an amount per pay period; payroll is now 24 checks a year, so confirm the amount per check (owner)');   /* patch PAYREL */
    if (b.pp && termsFreq === 'weekly' && runFreq === 'biweekly') note(c, 'the contract states a weekly per-period salary but this check covers 2 weeks — confirm the amount per 2-week check (owner)');   /* PAYBIWEEKLY */
    if (b.pp) { line(c, num(c.params.per_period) * share, money(c.params.per_period) + ' a pay period' + (share < 1 ? ' × ' + b.days + '/' + periodDays + ' days in effect' : '') + rw); return; }
    if (!perYear) { note(c, 'how often pay goes out is not in the contract or Payroll setup — salary not figured'); return; }
    line(c, b.rate / perYear * share, money(b.rate) + ' a year ÷ ' + perYear + ' (' + freqWhy + ')' + (share < 1 ? ' × ' + b.days + '/' + periodDays + ' days in effect' : '') + rw);
  });
  /* 3. day rate · per diem (day worked) */
  var worked = arr(inp.daysWorked).map(d10).filter(function(d){ return inRange(d, from, to); });
  if (!worked.length) worked = dayList.map(function(x){ return d10(x.date); });
  worked = worked.filter(function(d, i){ return worked.indexOf(d) === i; }).sort();
  var dayBy = {};
  worked.forEach(function(d){ at(d).forEach(function(c){
    if (c.type === 'day_rate') { var rr = rateOn(c, d, at(d)); var k = c.id + '|' + rr.rate; (dayBy[k] = dayBy[k] || { c: c, rate: rr.rate, n: 0 }).n++; }
    if (c.type === 'per_diem' && (!s(c.params.per) || /day/.test(low(c.params.per)))) { var k2 = c.id; (dayBy[k2] = dayBy[k2] || { c: c, rate: num(c.params.rate), n: 0, pd: true }).n++; }
  }); });
  Object.keys(dayBy).forEach(function(k){ var b = dayBy[k]; line(b.c, b.n * b.rate, b.n + ' day' + (b.n === 1 ? '' : 's') + ' worked × ' + money(b.rate) + (b.pd ? ' per diem' : ' a day')); });
  /* 4. the period amounts (the plan in effect on the last day of the period) */
  var endComps = at(to);
  endComps.forEach(function(c){
    var p = c.params || {}, per = low(p.per);
    if (c.type === 'per_diem' && /night/.test(per)) { if (has(inp.nightsAway)) line(c, num(inp.nightsAway) * num(p.rate), num(inp.nightsAway) + ' nights away × ' + money(p.rate)); else note(c, 'nights away for this period are not entered'); }
    if (c.type === 'per_diem' && /week/.test(per)) { var wks = {}; worked.forEach(function(d){ wks[weekOf(d)] = 1; }); var n = Object.keys(wks).length; if (n) line(c, n * num(p.rate), n + ' week' + (n === 1 ? '' : 's') + ' worked × ' + money(p.rate)); }
    if (c.type === 'piece_rate') { var u = arr(inp.units).filter(function(x){ return x && unitKey(x.unit) === unitKey(p.unit) && (!d10(x.date) || inRange(d10(x.date), from, to)); }); var q = u.reduce(function(t, x){ return t + num(x.qty); }, 0); if (u.length) line(c, q * num(p.rate), r2(q) + ' ' + (s(p.unit) || 'units') + ' × ' + money(p.rate), { qty: r2(q) }); else note(c, 'no ' + (s(p.unit) || 'units') + ' entered for this period'); }
    if (c.type === 'mileage') { if (has(inp.miles)) line(c, num(inp.miles) * num(p.rate), num(inp.miles) + ' miles × ' + money(p.rate) + '/mile'); else note(c, 'miles for this period are not entered'); }
    if (c.type === 'allowance') {
      var amt = num(p.amount);
      if (!per || /period|check/.test(per)) line(c, amt, money(amt) + ' each pay period');
      else if (/week/.test(per)) line(c, amt * periodDays / 7, money(amt) + ' a week × ' + r2(periodDays / 7) + ' weeks');
      else if (/month/.test(per)) monthly(c, amt);
      else if (/year|annual/.test(per)) { if (perYear) line(c, amt / perYear, money(amt) + ' a year ÷ ' + perYear + ' (' + freqWhy + ')'); else note(c, 'how often pay goes out is not known'); }
    }
    if (c.type === 'bonus') bonus(c, p);
    if (c.type === 'other' && c.confirm) note(c, 'not calculated — pay by hand: "' + clip(c.quote, 160) + '"');
  });
  function bonus(c, p){
    var k = low(p.kind), dates = arr(p.dates);
    if (k === 'retention' || (dates.length && k !== 'performance' && k !== 'profit_share')) {
      dates.forEach(function(x){ var d = d10(x.date), a = num(x.amount || p.amount);
        if (inRange(d, from, to)) { if (inp.employed === false) note(c, 'vests ' + d + ' only while still employed — not paid'); else line(c, a, (k === 'retention' ? 'retention bonus vests ' : 'bonus due ') + d); }
        else if (d > to) pending.push({ compId: c.id, type: c.type, amount: r2(a), trigger: (k === 'retention' ? 'vests on ' : 'due on ') + d + (k === 'retention' ? ' if still employed' : ''), words: cite(c) }); });
      return;
    }
    if (k === 'performance') { var m = s(p.target_metric), v = inp.metrics && inp.metrics[m]; if (v == null || v === '') { pending.push({ compId: c.id, type: c.type, amount: r2(p.amount), trigger: 'when ' + (m || 'the target') + ' reaches ' + num(p.target_value) + ' — not entered for this period', words: cite(c) }); return; }
      if (num(v) >= num(p.target_value)) line(c, num(p.amount), (m || 'target') + ' ' + num(v) + ' ≥ ' + num(p.target_value)); else note(c, (m || 'target') + ' ' + num(v) + ' is under ' + num(p.target_value) + ' — no bonus'); return; }
    if (k === 'profit_share') { if (has(inp.companyProfit)) line(c, num(inp.companyProfit) * num(p.pct) / 100, pctTxt(p.pct) + ' × company profit ' + money(inp.companyProfit)); else pending.push({ compId: c.id, type: c.type, amount: null, trigger: 'when company profit is known', words: cite(c) }); return; }
    if (/period|check/.test(low(p.per))) line(c, num(p.amount), money(p.amount) + ' each pay period');
    else if (/month/.test(low(p.per))) monthly(c, num(p.amount), 'bonus');
    else note(c, 'no date or schedule for this bonus — pay by hand when due');
  }
  /* 5. commission — jobs tied to them by the job's role fields (the caller fills roles; never a name) */
  var commLines = [];
  function jobsFor(p){ var j = low(p.jobs); var L = j === 'all' ? arr(inp.allJobs || inp.jobs) : arr(inp.jobs); return L.filter(function(x){ var r = arr(x && x.roles); return j === 'all' || (j === 'sold' ? r.indexOf('sold') >= 0 : j === 'pm' ? r.indexOf('pm') >= 0 : r.indexOf('sold') >= 0 || r.indexOf('pm') >= 0); }); }
  function basisOf(c, job){ var b = low(c.params.basis); if (b === 'gross_profit') return has(job.gp) ? num(job.gp) : null; return num(job.contract); }
  function evDate(c, job){ var e = low(c.params.earned); return e === 'signed' ? d10(job.signedAt) : e === 'completed' ? d10(job.completedAt) : ''; }
  var allComps = {}; for (var j = 0; j < periodDays; j++) at(addDays(from, j)).forEach(function(c){ allComps[c.id + '@' + (c._v && c._v.version)] = c; });
  Object.keys(allComps).map(function(k){ return allComps[k]; }).filter(function(c){ return c.type === 'commission'; }).forEach(function(c){
    var p = c.params, pct = num(p.pct) / 100, e = low(p.earned), b = low(p.basis), pw = low(p.pay_when) || 'earned';
    jobsFor(p).forEach(function(job){
      var nm = s(job.name) || s(job.id);
      var asb = job.estimatorAssigned ? ' — estimator assigned by ' + s(job.estimatorAssigned.by) + ' ' + s(job.estimatorAssigned.at).slice(0, 10) + ' (no estimator was listed on the job)' : '';
      /* OWNER ANSWER 4 (12/13): commission on gross profit is paid when the CUSTOMER PAYS — per payment received, in proportion to the amount
         collected (GP × payment ÷ contract × %). A partial payment pays a partial commission; a refund / chargeback reverses its share.
         Used unless the contract's own words time it otherwise (earned when signed / completed, or paid once paid in full). */
      if (b === 'gross_profit' && e !== 'signed' && e !== 'completed' && pw !== 'paid_in_full') {
        var gp = has(job.gp) ? num(job.gp) : null, k = num(job.contract);
        var inPer = arr(job.collections).filter(function(x){ var d = d10(x.date); return inRange(d, from, to) && usableOn(c, d) && num(x.amount); });
        if (gp == null || k <= 0) { if (inPer.length) note(c, (gp == null ? 'gross profit is not entered' : 'the contract price is not entered') + ' for ' + nm + ' — commission on payments received not figured'); return; }
        inPer.forEach(function(x){ var a = num(x.amount), d = d10(x.date), share = gp * a / k;
          commLines.push([c, share * pct, a < 0
            ? 'refund / chargeback ' + money(-a) + ' on ' + nm + ' ' + d + ' reverses ' + pctTxt(p.pct) + ' × ' + money(gp) + ' gross profit × ' + money(-a) + ' ÷ ' + money(k) + ' contract'
            : pctTxt(p.pct) + ' × ' + money(gp) + ' gross profit × ' + money(a) + ' collected ' + d + ' ÷ ' + money(k) + ' contract — ' + nm + ' (paid as the customer pays)' + asb, { job: job.id, collected: r2(a) }]); });
        var toDate = arr(job.collections).filter(function(x){ return d10(x.date) <= to; }).reduce(function(t, x){ return t + num(x.amount); }, 0);
        var left = gp * Math.max(0, k - toDate) / k;
        if (left > 0.005) pending.push({ compId: c.id, type: c.type, job: job.id, amount: r2(left * pct), trigger: 'paid as the customer pays — ' + money(Math.max(0, k - toDate)) + ' of ' + money(k) + ' not collected yet on ' + nm, words: cite(c) });
        return;
      }
      if (e === 'collected' || b === 'collected' || pw === 'collected') {
        var got = 0;
        arr(job.collections).forEach(function(x){ var d = d10(x.date); if (!inRange(d, from, to) || !usableOn(c, d) || !num(x.amount)) return; got += num(x.amount); commLines.push([c, num(x.amount) * pct, num(x.amount) < 0 ? 'refund / chargeback ' + money(-num(x.amount)) + ' on ' + nm + ' ' + d + ' reverses ' + pctTxt(p.pct) + ' of it' : pctTxt(p.pct) + ' × ' + money(x.amount) + ' collected ' + d + ' on ' + nm + asb, { job: job.id }]); });
        var bal = num(job.contract) - arr(job.collections).filter(function(x){ return d10(x.date) <= to; }).reduce(function(t, x){ return t + num(x.amount); }, 0);
        if (bal > 0.005 && b !== 'collected') pending.push({ compId: c.id, type: c.type, job: job.id, amount: r2(bal * pct), trigger: 'earned as the customer pays — ' + money(bal) + ' not collected yet on ' + nm, words: cite(c) });
        return;
      }
      var ev = evDate(c, job), base = basisOf(c, job);
      if (!ev) { pending.push({ compId: c.id, type: c.type, job: job.id, amount: base == null ? null : r2(base * pct), trigger: 'earned when the job is ' + (e === 'signed' ? 'signed' : 'completed') + ' — not yet: ' + nm, words: cite(c) }); return; }
      if (base == null) { if (inRange(ev, from, to)) note(c, 'gross profit is not entered for ' + nm + ' — not figured'); return; }
      var payDay = ev;
      if (pw === 'paid_in_full') { var pf = d10(job.paidInFullAt); if (!pf) { if (ev <= to) pending.push({ compId: c.id, type: c.type, job: job.id, amount: r2(base * pct), trigger: 'earned ' + ev + '; paid once the customer has paid in full — not yet: ' + nm, words: cite(c) }); return; } payDay = pf > ev ? pf : ev; }
      if (inRange(payDay, from, to) && usableOn(c, ev)) commLines.push([c, base * pct, pctTxt(p.pct) + ' × ' + money(base) + ' ' + (b === 'gross_profit' ? 'gross profit' : 'contract') + ' — ' + nm + ' ' + (e === 'signed' ? 'signed' : 'completed') + ' ' + ev + (payDay !== ev ? ', paid in full ' + payDay : '') + asb, { job: job.id }]);
    });
  });
  function usableOn(c, d){ return at(d).some(function(k){ return k.id === c.id && k._v === c._v; }); }
  /* tiered: the period's basis on top of what came before (tierPrior), band by band */
  Object.keys(allComps).map(function(k){ return allComps[k]; }).filter(function(c){ return c.type === 'tiered_commission'; }).forEach(function(c){
    var p = c.params, tiers = arr(p.tiers).slice().sort(function(a, b){ return num(a.from) - num(b.from); }), basis = 0, parts = [];
    jobsFor(p).forEach(function(job){
      var e = low(p.earned), b = low(p.basis), nm = s(job.name) || s(job.id);
      if (e === 'collected' || b === 'collected') { arr(job.collections).forEach(function(x){ if (inRange(d10(x.date), from, to) && usableOn(c, d10(x.date))) { basis += num(x.amount); parts.push(nm + ' ' + money(x.amount)); } }); return; }
      var ev = evDate(c, job), v = basisOf(c, job); if (ev && inRange(ev, from, to) && usableOn(c, ev)) { if (v == null) { note(c, 'gross profit is not entered for ' + nm); return; } basis += v; parts.push(nm + ' ' + money(v)); }
    });
    if (!basis) return;
    var prior = num(inp.tierPrior && inp.tierPrior[c.id]), tot = prior + basis;
    function bandAmt(x){ return tiers.reduce(function(t, tr){ var lo = num(tr.from), hi = has(tr.to) ? num(tr.to) : Infinity; return t + Math.max(0, Math.min(x, hi) - lo) * num(tr.pct) / 100; }, 0); }
    var amt, why;
    if (low(p.mode) === 'whole') { var tr = tiers.filter(function(t){ return tot >= num(t.from); }).pop() || tiers[0]; amt = basis * num(tr.pct) / 100; why = money(basis) + ' (' + parts.join(', ') + ') × ' + pctTxt(tr.pct) + ' — the rate for ' + money(tot) + (prior ? ' counted so far (' + money(prior) + ' before this period)' : ''); }
    else { amt = bandAmt(tot) - bandAmt(prior); why = 'bands on ' + money(basis) + ' (' + parts.join(', ') + ')' + (prior ? ' on top of ' + money(prior) + ' already counted' : '') + ': ' + tiers.map(function(t){ var lo = num(t.from), hi = has(t.to) ? num(t.to) : Infinity, inBand = Math.max(0, Math.min(tot, hi) - Math.max(lo, prior)); return inBand > 0 ? money(inBand) + ' × ' + pctTxt(t.pct) : ''; }).filter(Boolean).join(' + '); }
    commLines.push([c, amt, why, { tierBasis: r2(basis), tierTotal: r2(tot) }]);
  });
  commLines.forEach(function(x){ line(x[0], x[1], x[2], x[3]); });
  var commTotal = r2(commLines.reduce(function(t, x){ return t + r2(x[1]); }, 0));
  /* 6. clawback: a callback within N days of completion takes back the job's commission */
  endComps.filter(function(c){ return c.type === 'clawback'; }).forEach(function(c){
    var p = c.params, days = num(p.days), pc = has(p.pct) ? num(p.pct) : 100;
    arr(inp.callbacks).forEach(function(cb){ var d = d10(cb.date); if (!inRange(d, from, to)) return;
      var job = arr(inp.allJobs || inp.jobs).find(function(x){ return x && x.id === cb.jobId; }) || {}, nm = s(job.name) || s(cb.jobId), comp = d10(job.completedAt);
      if (!comp) { note(c, 'callback on ' + nm + ' but no completion date on the job'); return; }
      var gap = daysBetween(comp, d); if (gap < 0 || gap > days) return;
      if (!has(cb.paidCommission)) { note(c, 'callback on ' + nm + ' ' + gap + ' days after completion — the commission paid on it is not known'); return; }
      line(c, -num(cb.paidCommission) * pc / 100, 'callback on ' + nm + ' ' + d + ', ' + gap + ' days after completion (' + comp + ') — ' + pctTxt(pc) + ' of ' + money(cb.paidCommission) + ' commission taken back', { job: cb.jobId });
    });
  });
  /* 7. holdback */
  endComps.filter(function(c){ return c.type === 'holdback'; }).forEach(function(c){
    if (commTotal <= 0) return; var h = commTotal * num(c.params.pct) / 100;
    line(c, -h, pctTxt(c.params.pct) + ' of ' + money(commTotal) + ' commission held back');
    pending.push({ compId: c.id, type: c.type, amount: r2(h), trigger: 'held back — released ' + (s(c.params.release_when) || (has(c.params.release_days) ? 'after ' + num(c.params.release_days) + ' days' : 'when the contract says')), words: cite(c) });
  });
  /* 8. draw against commission */
  var drawBal = num(inp.drawBalance), newBal = drawBal;
  endComps.filter(function(c){ return c.type === 'draw'; }).forEach(function(c){
    var p = c.params, D = num(p.amount);
    if (/month/.test(low(p.per))) { if (!firstOfMonth) { info.push((c.label || TYPES[c.type]) + ': the ' + money(D) + ' monthly draw is settled on the first payroll of ' + monthName + ', not on this check'); return; } }
    else if (/week/.test(low(p.per))) D = D * periodDays / 7;
    var C = commTotal;
    if (C < D) { line(c, D - C, 'draw ' + money(D) + ' − commission ' + money(C) + ' = ' + money(D - C) + ' paid to reach the draw' + (p.recoverable === true ? ' (recoverable: owed back from later commission)' : p.recoverable === false ? ' (not recoverable)' : '')); if (p.recoverable === true) newBal = r2(drawBal + D - C); else if (p.recoverable !== false) note(c, 'recoverable or not is not answered — the shortfall is not tracked'); }
    else if (drawBal > 0 && p.recoverable === true) { var back = Math.min(C - D, drawBal); if (back > 0) { line(c, -back, 'commission ' + money(C) + ' is over the draw ' + money(D) + ' — ' + money(back) + ' of the ' + money(drawBal) + ' earlier draw paid back'); newBal = r2(drawBal - back); } }
  });
  /* 9. guaranteed minimum · 10. cap */
  function sumLines(){ return r2(lines.reduce(function(t, x){ return t + x.amount; }, 0)); }
  endComps.filter(function(c){ return c.type === 'minimum'; }).forEach(function(c){
    var p = c.params, M = num(p.amount), per = low(p.per);
    if (/week/.test(per)) M = M * periodDays / 7; else if (/month/.test(per)) { if (!perYear) { note(c, 'a monthly minimum needs the pay frequency'); return; } M = M * 12 / perYear; } else if (/year|annual/.test(per)) { if (!perYear) { note(c, 'a yearly minimum needs the pay frequency'); return; } M = M / perYear; }
    var tot = sumLines(); if (tot < M) line(c, M - tot, 'earned ' + money(tot) + ' — guaranteed ' + money(M) + ', so ' + money(M - tot) + ' more');
  });
  endComps.filter(function(c){ return c.type === 'cap'; }).forEach(function(c){
    var p = c.params, cap = num(p.amount) - num(inp.capUsed && inp.capUsed[c.id]), onTotal = low(p.applies_to) === 'total';
    var subject = onTotal ? sumLines() : r2(lines.filter(function(x){ return /commission/.test(x.type); }).reduce(function(t, x){ return t + x.amount; }, 0));
    if (subject > cap) line(c, -(subject - Math.max(0, cap)), (onTotal ? 'pay ' : 'commission ') + money(subject) + ' is over the ' + money(p.amount) + ' cap' + (num(inp.capUsed && inp.capUsed[c.id]) ? ' (' + money(inp.capUsed[c.id]) + ' already used)' : '') + ' — ' + money(subject - Math.max(0, cap)) + ' over');
  });
  var termsInfo = end.terms ? { workerType: s(end.terms.params.worker_type), frequency: termsFreq, words: cite(end.terms) } : null;
  return { from: from, to: to, payDate: payDate, firstOfMonth: firstOfMonth, lines: lines, pending: pending, notes: notes, info: info, total: sumLines(), commission: commTotal, drawBalance: newBal, terms: termsInfo, version: end.version ? end.version.version : null };
}

/* ── what payroll has vs what the contract says (warn, never change) ── */
function compare(res, entered, profile){
  var w = []; entered = entered || {}; res = res || { lines: [], notes: [] };
  if (has(entered.gross)) { var diff = r2(num(entered.gross) - res.total); if (Math.abs(diff) >= 1) w.push('This check has ' + money(entered.gross) + ' gross — the contract works out to ' + money(res.total) + (res.notes.length ? ' (what could be figured)' : '') + '. Difference ' + money(diff) + '.'); }
  if (profile && res.lines.length) {
    var h = res.lines.find(function(x){ return x.type === 'hourly' && !x.ot; });
    if (h && has(profile.hourlyRate) && Math.abs(num(profile.hourlyRate) - h.rate) >= 0.005) w.push('Payroll setup says ' + money(profile.hourlyRate) + '/hr — the contract says ' + money(h.rate) + '/hr.');
  }
  if (res.terms && res.terms.workerType && profile) { var is1099 = /1099/.test(res.terms.workerType), p1099 = /1099/.test(s(profile.payType)) || (s(profile.payType) === 'day_rate' && s(profile.dayTax) !== 'w2'); if (is1099 !== p1099) w.push('The contract says ' + res.terms.workerType + ' — Payroll setup pays them as ' + (p1099 ? '1099' : 'W-2') + '.'); }
  return w;
}
/* the confirmed contract vs the payroll profile, on a date (for the profile page) */
function profileCheck(versions, profile, d){
  var p = planAt(versions, d), w = [], comps = p.comps.filter(function(c){ return usable(c, c._v); });
  var h = comps.find(function(c){ return c.type === 'hourly'; }), sal = comps.find(function(c){ return c.type === 'salary'; }), dr = comps.find(function(c){ return c.type === 'day_rate'; });
  if (h && profile && has(profile.hourlyRate)) { var r = 0; var rr = comps.filter(function(c){ return c.type === 'raise'; }); r = num(h.params.rate); rr.forEach(function(x){ if (has(x.params.rate)) r = num(x.params.rate); }); if (Math.abs(num(profile.hourlyRate) - r) >= 0.005) w.push('Payroll setup: ' + money(profile.hourlyRate) + '/hr · contract: ' + money(r) + '/hr'); }
  if (sal && profile && has(profile.annualSalary) && has(sal.params.annual) && Math.abs(num(profile.annualSalary) - num(sal.params.annual)) >= 1) w.push('Payroll setup: ' + money(profile.annualSalary) + '/yr · contract: ' + money(sal.params.annual) + '/yr');
  if (dr && profile && has(profile.dayRate) && Math.abs(num(profile.dayRate) - num(dr.params.rate)) >= 0.005) w.push('Payroll setup: ' + money(profile.dayRate) + '/day · contract: ' + money(dr.params.rate) + '/day');
  return w;
}

/* ── OWNER ANSWER 2 (12/13): a job with NO estimator listed → its commission is "Estimator TBA — owner assigns". Never the sold-by person,
   never paid by itself: each such job with money or a milestone in the period is listed in the payroll draft for an ADMIN to pick the person
   (the job then counts as theirs, with who assigned it in the why) or skip (no commission, kept). jobs: [{ id, name, noEstimator, contract, gp,
   signedAt, completedAt, collections }]; decisions: { <jobId>: { decision: 'assign' | 'skip', person, personName, by, at } }. */
function estimatorTba(jobs, from, to, decisions){
  from = d10(from); to = d10(to); decisions = decisions || {};
  return arr(jobs).filter(function(j){ return j && j.noEstimator; }).map(function(j){
    var col = arr(j.collections).filter(function(x){ return inRange(d10(x.date), from, to) && num(x.amount); });
    var why = col.map(function(x){ return (num(x.amount) < 0 ? 'refund ' + money(-num(x.amount)) : money(x.amount) + ' collected') + ' ' + d10(x.date); });
    if (inRange(d10(j.signedAt), from, to)) why.push('signed ' + d10(j.signedAt)); if (inRange(d10(j.completedAt), from, to)) why.push('completed ' + d10(j.completedAt));
    if (!why.length) return null;
    var d = decisions[j.id] && /^(assign|skip)$/.test(s(decisions[j.id].decision)) ? decisions[j.id] : null;
    return { job: j.id, name: s(j.name) || s(j.id), label: 'Estimator TBA — owner assigns', why: why.join(' · '), decision: d,
      status: !d ? 'needs an admin decision — pick the person or skip; not paid until then' : d.decision === 'skip' ? 'skipped by ' + s(d.by) + ' — no commission' : 'assigned to ' + (s(d.personName) || s(d.person)) + ' by ' + s(d.by) };
  }).filter(Boolean);
}
/* the job's roles for one person: 'pm' from the PM fields; 'sold' (the estimator's commission) from the ESTIMATOR fields only — never sold-by
   (owner answer 2). A job with no estimator counts for a person only when an admin assigned it to them (tba decision). */
function jobRoles(job, u, decisions){
  job = job || {}; u = u || {}; var e = low(u.email), id = low(u.id), nm = low(u.name), r = [];
  function is(v){ v = low(v); return !!v && (v === e || v === id); }
  function isN(v){ v = low(v); return !!v && (v === e || v === id || (!!nm && v === nm)); }
  if (is(job.pmEmail) || is(job.pmId) || is(job.pmUserId) || isN(job.pm)) r.push('pm');
  if (!hasEstimator(job)) { var d = decisions && decisions[job.id]; if (d && d.decision === 'assign' && s(d.person) && low(d.person) === id) r.push('sold'); }
  else if (is(job.estimatorEmail) || is(job.estimatorId) || isN(job.estimator) || isN(job.estimatorName)) r.push('sold');
  return r;
}
function hasEstimator(job){ return !!(job && (s(job.estimatorEmail) || s(job.estimatorId) || s(job.estimator) || s(job.estimatorName))); }
/* ── the ADP hand-off from a calc result: GrayCo pays through ADP — the CRM figures the numbers and hands them over; it never sends pay.
   Same fields as Payroll → 🏦 ADP hand-off. Pending and "Estimator TBA" amounts are never on it. Allowances stay their own field (the admin
   picks the ADP earnings code — taxable or not is not decided here). */
function adpHandoff(res){
  var o = { regHours: 0, otHours: 0, days: 0, dayAmount: 0, hourlyAmount: 0, salary: 0, commission: 0, bonus: 0, reimbursement: 0, allowance: 0, other: 0, notes: [] };
  arr(res && res.lines).forEach(function(l){ var a = num(l.amount), t = l.type;
    if (t === 'hourly') { if (l.ot) o.otHours += num(l.hours); else o.regHours += num(l.hours); o.hourlyAmount += a; }
    else if (t === 'day_rate') { o.dayAmount += a; o.days += num((/^(\d+(\.\d+)?) day/.exec(s(l.why)) || [])[1]); }
    else if (t === 'salary') o.salary += a;
    else if (/commission|clawback|holdback|draw/.test(t) || (t === 'cap' && !/^pay /.test(s(l.why)))) o.commission += a;
    else if (t === 'bonus') o.bonus += a;
    else if (t === 'mileage' || t === 'per_diem') o.reimbursement += a;
    else if (t === 'allowance') o.allowance += a;
    else o.other += a; });
  Object.keys(o).forEach(function(k){ if (typeof o[k] === 'number') o[k] = r2(o[k]); });
  if (o.allowance) o.notes.push('Allowance ' + money(o.allowance) + ' — pick its ADP earnings code');
  if (o.other) o.notes.push('Other contract pay ' + money(o.other) + ' (piece rate / minimum / cap) — add it on the ADP sheet');
  if (arr(res && res.pending).length) o.notes.push(arr(res.pending).length + ' pending item(s) not on this check');
  return o;
}

/* who: OWNER ANSWER 1 (12/13) — the office sees payroll like the admins (contracts, pay lines, "How we pay X and why") and prepares it
   (adds a contract to be read); confirming, fixing, answering and the Estimator-TBA decision stay with the admins. By role, never a name. */
function isMkt(u){ return u.marketing === true || /marketing/.test(low(u.profile)) || low(u.role) === 'marketing' || u.mkt_active === true; }
function canAct(u){ u = u || {}; if (isMkt(u) || u.active === false) return false; return u.admin === true || /^(admin|administrator|owner)(\b|$)/.test(low(u.role)); }
function canSee(u){ u = u || {}; if (isMkt(u) || u.active === false) return false; return canAct(u) || u.office === true || u.payroll === true || /^office/.test(low(u.role)) || low(u.profile) === 'office' || low(u.email).indexOf('office@') === 0; }

var API = { TYPES: TYPES, NUMS: NUMS, FREQ: FREQ, judge: judge, usedNumbers: usedNumbers, numbersIn: numbersIn, holds: holds, clashes: clashes, wordRuns: wordRuns, wordsValue: wordsValue,
  normType: normType, planAt: planAt, usable: usable, openQuestion: openQuestion, ruleText: ruleText, cite: cite, summary: summary, calc: calc, compare: compare,
  profileCheck: profileCheck, canSee: canSee, canAct: canAct, estimatorTba: estimatorTba, jobRoles: jobRoles, hasEstimator: hasEstimator, adpHandoff: adpHandoff, freqKey: freqKey, unitKey: unitKey, money: money, weekMon: weekMon, sameThing: sameThing };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (root) root._gcPayPlan = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
