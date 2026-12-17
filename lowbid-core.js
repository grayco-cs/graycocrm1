/* patch LOWBID — "we have to be able to notice when we are low" (owner 12/15). The shared, PURE rules (window.GCLowBid on the page,
   module.exports in node tests). No DOM, no network, no prices of its own.
   For each TRADE of an estimate (and the estimate total) the number per unit of size is compared with:
     a. HISTORY — the same trade on past estimates of the same job type (won / signed jobs; sent bids only when asked): median and the
        normal range (25th–75th percentile). Fewer than MIN_JOBS comparable jobs → "not enough history" (never a guess). Where a past
        job has actual costs by trade, the trade is also checked against what the work actually COST.
     b. SUB BIDS received for the trade: below the lowest real sub bid → strong; below the lowest sub bid + GrayCo's markup → warn.
     c. An internal second opinion (plan builder / auto estimate total for the trade) when one exists — staff only, shown beside.
   A trade at $0 / missing while most similar jobs have it (demo, cleanup, dumpster, permits …) is flagged.
   Nothing here changes a number or invents a price: every figure shown comes from the estimates / sub bids / costs passed in.
   (Not a price book: no line is ever priced from history — the owner's 12/14 ESTFIX6 rule A stands. This only WARNS.) */
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCLowBid = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';

/* ══ THE THRESHOLDS — one block (the owner can try other values in 🔎 Check past bids; Admins can save them for everyone) ══ */
var CFG = {
  WARN_PCT: 20,          // ⚠ warn when a trade is this % (or more) below the median of similar past jobs
  STRONG_PCT: 35,        // ⛔ strong warning at this % below
  MIN_JOBS: 3,           // fewer comparable past jobs than this → "not enough history"
  P_LO: 25, P_HI: 75,    // the "usual" range (percentiles)
  MISSING_SHARE: 0.75,   // a trade on at least this share of similar jobs is expected — $0 / missing here is flagged
  ESSENTIAL_SHARE: 0.5,  // … demo / cleanup / dumpster / permits: flagged from this share
  SUB_MARKUP_DEFAULT: 1.25, // used only when the job type's margin is unknown (20% margin = 1.25×)
  INCLUDE_SENT: false,   // also count bids that were sent but not (yet) won
  DEBOUNCE_MS: 700       // the live check waits this long after the last change (local only)
};
var ESSENTIALS = ['Demolition', 'Cleanup', 'Dumpster', 'Permits'];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(v * 100) / 100; }

function cfg(over){
  var o = Object.assign({}, CFG), x = over || {};
  function take(k, lo, hi){ var v = parseFloat(x[k]); if (isFinite(v) && v >= lo && v <= hi) o[k] = v; }
  take('WARN_PCT', 1, 90); take('STRONG_PCT', 2, 95); take('MIN_JOBS', 2, 50); take('P_LO', 0, 50); take('P_HI', 50, 100);
  take('MISSING_SHARE', 0.3, 1); take('ESSENTIAL_SHARE', 0.2, 1);
  if (x.INCLUDE_SENT != null) o.INCLUDE_SENT = !!x.INCLUDE_SENT;
  if (o.STRONG_PCT <= o.WARN_PCT) o.STRONG_PCT = Math.min(95, o.WARN_PCT + 5);
  o.MIN_JOBS = Math.round(o.MIN_JOBS);
  return o;
}

/* ── trades: one name per trade, so "Painting" on one job and "Paint" on another compare ── */
var ALIAS = [
  ['Demolition', /^(demo|demolition|selective demo\w*|tear[\s-]?out)$/],
  ['Cleanup', /^(clean[\s-]?up|cleaning|final clean\w*|clean)$/],
  ['Dumpster', /^(dumpsters?|haul(ing)?|debris( removal)?|waste|roll[\s-]?off)$/],
  ['Permits', /^(permits?|permit fees?|fees? (and|&) permits?)$/],
  ['Paint', /^(paint|painting|paints?)$/],
  ['Drywall', /^(drywall|gyp(sum)?( board)?|sheetrock)$/],
  ['Framing', /^(framing|metal framing|wood framing|carpentry rough)$/],
  ['Flooring', /^(flooring|floor(s|ing)?|carpet|lvt|vct)$/],
  ['Ceilings', /^(ceilings?|act|acoustical ceilings?)$/],
  ['Electrical', /^(electrical|electric)$/],
  ['Plumbing', /^(plumbing)$/],
  ['HVAC', /^(hvac|mechanical)$/],
  ['Tile & Bath', /^(tile|tile (and|&) bath)$/]
];
var GENERIC = /^(general|misc(ellaneous)?|other|sub|subs|subcontractor|labor|material|materials|)$/;
var DESC = [
  ['Dumpster', /\b(dumpsters?|roll[\s-]?off|haul[\s-]?off|debris (haul|removal))\b/i],
  ['Permits', /\bpermits?\b/i],
  ['Cleanup', /\b(final clean(ing)?|clean[\s-]?up|construction clean(ing)?)\b/i],
  ['Demolition', /\b(demo(lition)?|tear[\s-]?out)\b/i]
];
function trade(cat, desc){
  var c = low(cat).replace(/\s+/g, ' ');
  for (var i = 0; i < ALIAS.length; i++) if (ALIAS[i][1].test(c)) return ALIAS[i][0];
  if (GENERIC.test(c)) { var d = s(desc); for (var k = 0; k < DESC.length; k++) if (DESC[k][1].test(d)) return DESC[k][0]; return 'General'; }
  return s(cat).replace(/\s+/g, ' ');
}

/* ── the job type: broad (the builder's 5 types) and fine (the job's / lead's own words, e.g. "Commercial TI") ── */
function broadOf(t){
  t = s(t);
  if (/^(Commercial|Residential|Insurance|Roofing|New construction)$/.test(t)) return t;
  return /commercial|industrial|office|retail|\bti\b|tenant|municipal|church|school|warehouse/i.test(t) ? 'Commercial' : /insur|water|fire|claim|restor|mitig/i.test(t) ? 'Insurance'
    : /\broof|re-?roof|shingle/i.test(t) ? 'Roofing' : /new construction|new build|new home|ground[\s-]?up/i.test(t) ? 'New construction' : t ? 'Residential' : '';
}
function kindKey(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').trim(); }

/* ── statistics ── */
function pctile(sorted, p){
  if (!sorted.length) return null; if (sorted.length === 1) return sorted[0];
  var x = (sorted.length - 1) * p / 100, i = Math.floor(x), f = x - i;
  return i + 1 < sorted.length ? sorted[i] + (sorted[i + 1] - sorted[i]) * f : sorted[i];
}
function stats(vals, c){
  var v = vals.filter(function(x){ return isFinite(x) && x > 0; }).sort(function(a, b){ return a - b; });
  return { n: v.length, median: pctile(v, 50), lo: pctile(v, c.P_LO), hi: pctile(v, c.P_HI), min: v[0] == null ? null : v[0], max: v.length ? v[v.length - 1] : null };
}

/* ── one estimate → its trades.  amountOf(line) gives a line's price (the builder's own lineCharge for the open estimate); for a
   saved estimate the line's own charge, else its cost apportioned to the estimate's saved total (the markup spread evenly) ── */
function lineBase(l){ return num(l && l.qty != null ? l.qty : 1) * num(l && l.cost); }
function summarize(est, amountOf){
  est = est || {};
  var L = arr(est.lines), total = num(est.totalCharge) || num(est.quoteTotal) || num(est.total) || num(est.grandTotal) || num(est.amount);
  var hasCharge = L.some(function(l){ return l.charge != null && s(l.charge) !== '' && isFinite(num(l.charge)); });
  var baseSum = L.reduce(function(a, l){ return a + lineBase(l); }, 0), factor = !hasCharge && baseSum > 0 && total > 0 ? total / baseSum : 1;
  var T = {}, sum = 0;
  L.forEach(function(l){
    if (!l) return;
    var a = typeof amountOf === 'function' ? num(amountOf(l)) : (hasCharge ? num(l.charge) : lineBase(l) * factor);
    var t = trade(l.cat || (l.bidItem && l.bidItem.trade), l.desc), g = T[t] || (T[t] = { trade: t, amt: 0, units: {}, lines: 0 });
    g.amt += a; g.lines++; sum += a;
    var u = low(l.unit).replace(/^per\s+/, '').replace(/[^a-z]/g, '');
    if (u && !/^(ls|lump|lumpsum|ea|each|job|allowance|day|days|hr|hour|hours|mh)$/.test(u) && num(l.qty) > 0) g.units[u] = (g.units[u] || 0) + num(l.qty);
  });
  Object.keys(T).forEach(function(k){ T[k].amt = r2(T[k].amt); var best = '', q = 0; Object.keys(T[k].units).forEach(function(u){ if (T[k].units[u] > q) { q = T[k].units[u]; best = u; } }); T[k].unit = best; T[k].qty = q; });
  return { trades: T, total: r2(total || sum), lineSum: r2(sum) };
}

/* ── history records (built by the page from estimates / jobs / costs already loaded):
   { id, name, broad, fine, sf, won, sent, trades:{T:{amt,unit,qty}}, total, actual:{ trades:{T:amt}, total }, pid, leadId, date } ── */
function eligible(rec, c){ return rec && (rec.won || (c.INCLUDE_SENT && rec.sent)); }
function comparables(cur, hist, c){
  var pool = arr(hist).filter(function(h){ return eligible(h, c) && h.id !== cur.id && !(cur.pid && h.pid === cur.pid) && !(cur.leadId && h.leadId === cur.leadId); });
  var fine = kindKey(cur.fine), broad = s(cur.broad) || broadOf(cur.fine);
  var byFine = fine ? pool.filter(function(h){ return kindKey(h.fine) === fine; }) : [];
  if (byFine.length >= c.MIN_JOBS) return { list: byFine, label: s(cur.fine) };
  var byBroad = broad ? pool.filter(function(h){ return (s(h.broad) || broadOf(h.fine)) === broad; }) : [];
  return { list: byBroad, label: broad || 'this job type' };
}
var UNIT_NAME = { sf: 'SF', sqft: 'SF', lf: 'LF', sy: 'SY', sq: 'square', squares: 'square', cy: 'CY', sheet: 'sheet', sheets: 'sheet', gal: 'gal' };
function unitName(u){ return UNIT_NAME[u] || u; }

/* the per-size value of a trade amount on one record, for a basis */
function val(rec, amt, basis, t){
  if (!(amt > 0)) return null;
  if (basis.kind === 'sf') return rec.sf > 0 ? amt / rec.sf : null;
  if (basis.kind === 'unit') { var g = rec.trades && rec.trades[t]; return g && g.unit === basis.unit && g.qty > 0 ? amt / g.qty : null; }
  return amt;
}
function pickBasis(cur, list, t, c){
  var g = cur.trades[t] || {};
  if (cur.sf > 0) { var n = list.filter(function(h){ return h.sf > 0 && h.trades && h.trades[t] && h.trades[t].amt > 0; }).length; if (n >= c.MIN_JOBS) return { kind: 'sf', label: '$/SF' }; }
  if (g.unit && g.qty > 0) { var m = list.filter(function(h){ var x = h.trades && h.trades[t]; return x && x.unit === g.unit && x.qty > 0 && x.amt > 0; }).length; if (m >= c.MIN_JOBS) return { kind: 'unit', unit: g.unit, label: '$/' + unitName(g.unit) + ' of ' + t.toLowerCase() }; }
  return { kind: 'total', label: 'trade total $' };
}
function level(pctBelow, c){ return pctBelow >= c.STRONG_PCT ? 'strong' : pctBelow >= c.WARN_PCT ? 'warn' : 'ok'; }
function money(n){ if (n == null || !isFinite(n)) return '—'; var a = Math.abs(n), d = a < 100 ? 2 : 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function rangeTxt(lo, hi, basis){ return basis.kind === 'total' ? money(lo) + '–' + money(hi) : money(lo) + '–' + perTxt(hi, basis); }
function perTxt(v, basis){ return basis.kind === 'total' ? money(v) : money(v) + (basis.kind === 'sf' ? '/SF' : '/' + unitName(basis.unit)); }

/* ── THE CHECK ──
   cur: { id, pid, leadId, broad, fine, sf, trades (summarize().trades), total }
   opts: { history:[records], subBids:[{trade, amount, company}], markup (×), opinion:{ trades:{T:amt}, total, label }, cfg:{…} } */
function check(cur, opts){
  opts = opts || {}; var c = cfg(opts.cfg);
  cur = Object.assign({ trades: {}, total: 0, sf: 0 }, cur || {});
  var cmp = comparables(cur, opts.history, c), all = cmp.list, rows = [], flags = [];
  /* trade rows use the past jobs that HAVE trades (a won lead with only a bid amount counts for the total only) */
  var list = all.filter(function(h){ return h.trades && Object.keys(h.trades).length; }), tlist = list;
  var enough = list.length >= c.MIN_JOBS, enoughAll = all.length >= c.MIN_JOBS, mk = num(opts.markup) > 1 ? num(opts.markup) : c.SUB_MARKUP_DEFAULT;
  /* sub bids: the lowest real bid per trade */
  var subLow = {};
  arr(opts.subBids).forEach(function(b){ var a = num(b.amount != null ? b.amount : b.total); if (!(a > 0) || Number(b.quotesToSort) > 0 /* patch BIDPATH BIDPRICE */) return; var t = trade(b.trade, ''); if (!subLow[t] || a < subLow[t].amount) subLow[t] = { amount: a, company: s(b.company || b.sub) }; });
  var op = (opts.opinion && opts.opinion.trades) || {};
  var names = Object.keys(cur.trades);
  function oneRow(t, amt, isTotal){
    var L2 = isTotal ? all : tlist, r = { trade: t, amt: r2(amt), total: !!isTotal, level: 'ok', zero: !(amt > 0) };
    if (!(isTotal ? enoughAll : enough)) { r.level = 'thin'; r.n = L2.length; }
    else {
      var list = L2;
      var basis = isTotal ? (cur.sf > 0 && list.filter(function(h){ return h.sf > 0 && h.total > 0; }).length >= c.MIN_JOBS ? { kind: 'sf', label: '$/SF' } : { kind: 'total', label: 'estimate total $' }) : pickBasis(cur, list, t, c);
      var hv = list.map(function(h){ return isTotal ? val(h, h.total, basis, t) : val(h, h.trades && h.trades[t] && h.trades[t].amt, basis, t); }).filter(function(x){ return x != null; });
      var st = stats(hv, c); r.basis = basis; r.n = st.n; r.median = st.median; r.lo = st.lo; r.hi = st.hi;
      r.have = isTotal ? list.length : list.filter(function(h){ return h.trades && h.trades[t] && h.trades[t].amt > 0; }).length; r.of = list.length;
      r.value = isTotal ? val(cur, amt, basis, t) : val(cur, amt, basis, t);
      if (st.n < c.MIN_JOBS || r.value == null) { r.level = 'thin'; }
      else {
        r.pct = r2((r.value - st.median) / st.median * 100);
        r.level = level(-r.pct, c);
        if (r.level !== 'ok') flags.push({ level: r.level, trade: t, kind: 'history', text: (isTotal ? 'The estimate total' : t) + ' is ' + Math.round(-r.pct) + '% below your usual ' + basis.label + ' for ' + cmp.label + ' (usual ' + rangeTxt(st.lo, st.hi, basis) + ', ' + st.n + ' past job' + (st.n === 1 ? '' : 's') + ')' });
        /* actual costs on past jobs (where known) */
        var av = list.map(function(h){ var a = h.actual || {}; var x = isTotal ? num(a.total) : num(a.trades && a.trades[t]); return x > 0 ? val(h, x, basis, t) : null; }).filter(function(x){ return x != null; });
        if (av.length >= c.MIN_JOBS) { var as = stats(av, c); r.actualMedian = as.median; r.actualN = as.n;
          if (r.value < as.median) { r.level = 'strong'; flags.push({ level: 'strong', trade: t, kind: 'actual', text: (isTotal ? 'The estimate total' : t) + ' is below what the work actually COST on similar past jobs (median cost ' + perTxt(as.median, basis) + ', ' + as.n + ' jobs)' }); } }
      }
    }
    if (!isTotal && subLow[t]) {
      r.subLow = subLow[t].amount; r.subLowWith = r2(subLow[t].amount * mk);
      if (amt < subLow[t].amount) { r.level = 'strong'; flags.push({ level: 'strong', trade: t, kind: 'sub', text: t + ' (' + money(amt) + ') is below the lowest sub bid (' + money(subLow[t].amount) + ')' }); }
      else if (amt < r.subLowWith) { if (r.level === 'ok' || r.level === 'thin') r.level = 'warn'; flags.push({ level: 'warn', trade: t, kind: 'sub', text: t + ' (' + money(amt) + ') is below the lowest sub bid plus your markup (' + money(subLow[t].amount) + ' × ' + mk.toFixed(2) + ' = ' + money(r.subLowWith) + ')' }); }
    }
    var o = isTotal ? num(opts.opinion && opts.opinion.total) : num(op[t]);
    if (o > 0) { r.opinion = r2(o); r.opinionPct = r2((amt - o) / o * 100);
      if (-r.opinionPct >= c.WARN_PCT) { if (r.level === 'ok' || r.level === 'thin') r.level = 'warn'; flags.push({ level: 'warn', trade: t, kind: 'opinion', text: (isTotal ? 'The estimate total' : t) + ' is ' + Math.round(-r.opinionPct) + '% below the internal ' + s(opts.opinion.label || 'second opinion') + ' (' + money(o) + ')' }); } }
    return r;
  }
  names.sort().forEach(function(t){ rows.push(oneRow(t, cur.trades[t].amt, false)); });
  /* a trade at $0 / missing while similar jobs have it */
  var missing = [];
  if (enough && !cur.manual) {
    var seen = {}; list.forEach(function(h){ Object.keys(h.trades || {}).forEach(function(t){ if (h.trades[t].amt > 0) seen[t] = (seen[t] || 0) + 1; }); });
    Object.keys(seen).forEach(function(t){
      if (t === 'General') return;
      var share = seen[t] / list.length, need = ESSENTIALS.indexOf(t) >= 0 ? c.ESSENTIAL_SHARE : c.MISSING_SHARE;
      var here = cur.trades[t] ? cur.trades[t].amt : 0;
      if (share >= need && !(here > 0)) {
        var vals = list.map(function(h){ return h.trades[t] && h.trades[t].amt > 0 ? h.trades[t].amt : null; }).filter(function(x){ return x != null; }), st = stats(vals, c);
        missing.push({ trade: t, have: seen[t], of: list.length, lo: st.lo, hi: st.hi });
        flags.push({ level: 'warn', trade: t, kind: 'missing', text: (cur.trades[t] ? t + ' is $0' : 'No ' + t) + ' — ' + seen[t] + ' of ' + list.length + ' similar jobs had it (usually ' + money(st.lo) + '–' + money(st.hi) + ')' });
      }
    });
  }
  var totalRow = oneRow('Estimate total', num(cur.total), true);
  var order = { strong: 0, warn: 1 };
  flags.sort(function(a, b){ return (order[a.level] - order[b.level]) || a.trade.localeCompare(b.trade); });
  var nT = names.length ? list.length : all.length, ok2 = names.length ? enough : enoughAll;
  return { cfg: c, label: cmp.label, n: nT, enough: ok2, thinText: ok2 ? '' : 'Not enough history — ' + nT + ' comparable past job' + (nT === 1 ? '' : 's') + ' for ' + cmp.label + ' (needs ' + c.MIN_JOBS + ')',
    rows: rows, total: totalRow, missing: missing, flags: flags, strong: flags.filter(function(f){ return f.level === 'strong'; }).length, warn: flags.filter(function(f){ return f.level === 'warn'; }).length,
    jobs: (names.length ? list : all).map(function(h){ return { id: h.id, name: h.name, date: h.date }; }) };
}

/* a manual bid: one amount (a lead's bid amount, a lump-sum estimate) */
function checkAmount(amount, cur, opts){
  var c2 = Object.assign({}, cur || {}, { trades: {}, total: num(amount), manual: true });
  return check(c2, opts);
}

/* the sheet text: "who, when, which flags" — what is kept on the estimate / lead when someone goes ahead anyway */
function logEntry(res, o){
  o = o || {};
  return { at: s(o.at) || new Date().toISOString(), by: s(o.by), action: s(o.action) || 'send', reason: s(o.reason).slice(0, 500), amount: o.amount != null ? r2(num(o.amount)) : undefined,
    flags: arr(res && res.flags).map(function(f){ return { level: f.level, trade: f.trade, kind: f.kind, text: f.text }; }).slice(0, 30) };
}

return { CFG: CFG, ESSENTIALS: ESSENTIALS, cfg: cfg, trade: trade, broadOf: broadOf, kindKey: kindKey, pctile: pctile, stats: stats, summarize: summarize,
  comparables: comparables, check: check, perTxt: perTxt, rangeTxt: rangeTxt, checkAmount: checkAmount, logEntry: logEntry, money: money };
});
