/* patch AUTOTAKEOFF — the rules the CRM page, the server (netlify/functions/_lib/autotakeoff.js) and the tests share:
   the record's key, what is internal (never sent to the bid site, a sub or a customer), who may run / approve, the
   "manual wins" merge, and the accuracy score (material list vs. what was bought).
   window.GCAutoTakeoffCore on the page · module.exports on the server. No DOM, no network. */
(function(root, f){ var M = f(); if (typeof module === 'object' && module.exports) module.exports = M; else root.GCAutoTakeoffCore = M; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function r1(v){ return Math.round(v * 10) / 10; }

/* ── the record ── */
var PREFIX = 'gc_autotakeoff_';
var ACC_KEY = 'gc_autotakeoff_accuracy';     /* per trade, every job: the panel's "drywall within 4 %" */
var RULES_KEY = 'gc_assembly_rules';         /* the company's assembly rules (what the calculators don't keep) */
function cleanId(id){ return s(id).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80); }
function key(jobId){ var j = cleanId(jobId); return j ? PREFIX + j : ''; }
/* internal-only keys and fields: the portals never read the keys, and strip the fields from anything they send */
var MODEL_PREFIX = 'gc_autotakeoff3d_';     /* the 3D model PlanBuilder built from the same plan set (a PlanBuilder project) */
function key3d(jobId){ var j = cleanId(jobId); return j ? MODEL_PREFIX + j : ''; }
var MARKS_PREFIX = 'gc_model_marks_', LIBRARY_KEY = 'gc_model_library', QUEUE_KEY = 'gc_autotakeoff_queue';
var GAPS_KEY = 'gc_pb_gaps', PROMOTED_KEY = 'gc_pb_catalog_promoted';   /* "Missing from PlanBuilder" (staff) · promoted types */
function keyMarks(jobId){ var j = cleanId(jobId); return j ? MARKS_PREFIX + j : ''; }
function isInternalKey(k){ k = s(k).replace(/__(chunk[0-9]+|manifest)$/, ''); return k.indexOf('gc_autotakeoff') === 0 || k.indexOf(MARKS_PREFIX) === 0 || k === LIBRARY_KEY || k === RULES_KEY || k === GAPS_KEY || k === PROMOTED_KEY; }
/* PlanBuilder's page entry for the job's auto 3D model (the bid review's "🧊 View 3D") */
function viewUrl(jobId, view){ var j = cleanId(jobId); return j ? '/planbuilder/?autotakeoff=' + encodeURIComponent(j) + '&view=' + (view || '3d') : ''; }
var FIELDS = ['autotakeoff', 'autoTakeoff', '_autotakeoff', 'materialList', 'internalMaterials', 'takeoffMaterials'];
function stripInternal(v, depth){
  depth = depth || 0; if (depth > 8 || v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(function(x){ return stripInternal(x, depth + 1); });
  var o = {}; Object.keys(v).forEach(function(k){ if (FIELDS.indexOf(k) > -1) return; o[k] = stripInternal(v[k], depth + 1); }); return o;
}

/* ── who (roles, never names) ── */
function roleText(who){ return low(who && who.role) + ' ' + low(who && who.profile); }
function isMarketing(who){ return !!who && (who.marketing === true || /^marketing/.test(low(who.role)) || low(who.profile) === 'marketing'); }
function staffOk(who){ return !!who && who.ok !== false && who.active !== false && !isMarketing(who); }
function isEstimator(who){ return /estimat/.test(roleText(who)) || who && who.estimator === true; }
function isAdmin(who){ return !!who && (who.admin === true || /^(admin|administrator|owner)(\b|$)/.test(low(who.role))); }
/* sees the auto takeoff + internal material lists: GrayCo staff with estimate work (never a sub, a customer, marketing) */
function canRead(who){ return staffOk(who) && (isAdmin(who) || isEstimator(who) || who.office === true || /office|manager|\bpm\b|project|estimat|sales|superintend/.test(roleText(who))); }
function canRun(who){ return canRead(who); }
/* approves a material list for the estimate: Admin or estimator only */
function canApprove(who){ return staffOk(who) && (isAdmin(who) || isEstimator(who)); }
function canEditRules(who){ return canApprove(who); }
/* + PBSHELL: dollars on the 3D screen — GrayCo staff with estimate work only (a role, never a name; never a sub, supplier or customer) */
function canSeePrices(who){ return canRead(who) && !who.isSub && !who.isSupplier && !who.isCustomer && !who.customer; }
/* + PBSHELL: anything shared out (sub 3D page, exports) leaves with NO prices — keys dropped, "$1,234" in text replaced. Server-side. */
var PRICE_KEYS = /^(unitprice|price|prices|pricesource|suggested|priceapproved|pastprices|amount|amounts|total|totals|cost|costs|markup|markups|rate|rates|targetestimate|estimate|estimate3d|labor|laborhours|sell|margin|profit|overhead|budget|scopeprices|scopebook|scopetotal|sellprice|lump|unitsell|taxrate|laborrates?|overheadpct|profitpct|marginpct|markuppct|priceoverrides|seenprices)$/i;   /* + ESTFIX5: the scope sell-price book */
function noPriceText(t){ return s(t).replace(/(?:US)?\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|mm|m|K|M)\b)?/g, '[price removed]').replace(/\b\d[\d,]*(?:\.\d+)?\s?(?:dollars|usd)\b/gi, '[price removed]'); }
function stripPrices(v, depth){
  depth = depth || 0; if (depth > 40 || v == null) return v;
  if (typeof v === 'string') return noPriceText(v);
  if (Array.isArray(v)) return v.map(function(x){ return stripPrices(x, depth + 1); });
  if (typeof v !== 'object') return v;
  var o = {}; Object.keys(v).forEach(function(k){ if (PRICE_KEYS.test(k)) return; o[k] = stripPrices(v[k], depth + 1); }); return o;
}
/* + PBSHELL: "customer prices" — OFF by default and not used anywhere yet (owner decision 12/11: our sell prices only, never costs) */
function customerPricesOf(rec){ return !!(rec && rec.shareSettings && rec.shareSettings.customerPrices === true); }

/* ── + ROUND 5: the pricing draft — a suggested unit price (from the Rate Book / Products / a past job's approved price) is
   never a price until staff approve it (per line, or "Approve all suggested"); no source → it stays "price needed" ── */
var PRICE_HIST_KEY = 'gc_autotakeoff_pricehist';
function tradeTotal(mats){ var L = arr(mats); return L.length && L.every(function(m){ return m.unitPrice != null; }) ? Math.round(L.reduce(function(a, m){ return a + m.qty * m.unitPrice; }, 0) * 100) / 100 : null; }
/* approve suggestions on one trade: idx = material indexes (null = all suggested) → { n, approved: [{ item, unit, unitPrice, source }] } */
function approveSuggested(tr, idx, me, now){
  var out = { n: 0, approved: [] }; if (!tr) return out;
  arr(tr.materials).forEach(function(m, i){
    if (!m || m.unitPrice != null || !m.suggested || !(+m.suggested.unitPrice > 0)) return;
    if (idx && idx.indexOf(i) < 0) return;
    m.unitPrice = Math.round(+m.suggested.unitPrice * 100) / 100; m.priceSource = 'approved — ' + s(m.suggested.source).slice(0, 140);
    m.priceApproved = { by: s(me).slice(0, 120), at: s(now), from: s(m.suggested.source).slice(0, 140) }; delete m.suggested;
    out.n++; out.approved.push({ item: s(m.item), unit: s(m.unit), unitPrice: m.unitPrice, source: m.priceApproved.from });
  });
  if (out.n) { tr.total = tradeTotal(tr.materials); tr.approved = null; }
  return out;
}
/* a re-run keeps the prices staff approved on the same line (item + unit) */
function carryApprovedPrices(prevTr, tr){
  if (!prevTr || !tr) return 0; var n = 0;
  arr(tr.materials).forEach(function(m){
    var o = arr(prevTr.materials).find(function(x){ return x && x.priceApproved && s(x.item) === s(m.item) && s(x.unit) === s(m.unit) && x.unitPrice != null; });
    if (m.unitPrice != null) { if (o && +o.unitPrice === +m.unitPrice) m.priceApproved = o.priceApproved; return; }
    if (o) { m.unitPrice = o.unitPrice; m.priceSource = o.priceSource; m.priceApproved = o.priceApproved; delete m.suggested; n++; }
  });
  if (n) tr.total = tradeTotal(tr.materials);
  return n;
}
/* the approved prices other jobs can be suggested from: [{ item, unit, unitPrice, job, jobName, at }] (newest first, ≤ 2000) */
function addPriceHistory(list, approved, jobId, jobName, now){
  var L = arr(list).slice();
  arr(approved).forEach(function(a){ L = L.filter(function(x){ return !(x.job === jobId && x.item === a.item && x.unit === a.unit); }); var e = { item: a.item, unit: a.unit, unitPrice: a.unitPrice, job: jobId, jobName: s(jobName).slice(0, 80), at: now }; if (a.scope) { e.scope = s(a.scope); e.kind = s(a.kind) || 'unit'; } L.unshift(e); });   /* + ESTFIX5: a scope price keeps its scope type */
  return L.slice(0, 2000);
}
/* (+ ESTFIX5's scope-price approval was removed by patch ESTFIX6 — owner 12/14: no price book from past proposals.) */

/* ── a list's numbers (approval is for these exact numbers) ── */
function matSig(L){ return JSON.stringify(arr(L).map(function(m){ return [s(m.item), m.qty, s(m.unit), m.unitPrice == null ? null : +m.unitPrice]; })); }

/* ── manual wins: a save never loses a person's edit ── */
/* patch COUNTSTOP: the line of a new run that a person's line stands for: the same id, else the same name and unit, but never another line of a
   person (two typed lines "Mirror" stay two) */
function sameLine(items, m, man){
  var i = items.findIndex(function(x){ return x && x.id === m.id; }); if (i > -1) return i;
  return items.findIndex(function(x){ return x && x.item === m.item && x.unit === m.unit && x.method !== 'manual' && !arr(man).some(function(o){ return o && o !== m && o.id === x.id; }); });
}
function keepManual(stored, incoming){
  var out = JSON.parse(JSON.stringify(incoming || {})); out.trades = out.trades || {};
  Object.keys((stored && stored.trades) || {}).forEach(function(k){
    var old = stored.trades[k] || {}, man = arr(old.items).filter(function(i){ return i && i.method === 'manual'; });
    if (!man.length) return;
    var tr = out.trades[k] = out.trades[k] || { items: [], materials: [], laborHours: null, total: null, approved: null, flags: [] };
    if (old.matOnly && !tr.matOnly && !arr(tr.items).length) { tr.matOnly = 1; tr.listOf = ''; tr.picks = arr(old.picks); tr.materials = arr(old.materials).filter(function(m){ return m && m.typed; }); }   /* patch MATONLY: the new plans have nothing of this trade: what a person did in it stays, in its kind; the list is made again */
    tr.items = arr(tr.items);
    man.forEach(function(m){
      var i = sameLine(tr.items, m, man);
      var cur = i > -1 ? tr.items[i] : null;
      if (cur && cur.method === 'manual' && cur.manual && m.manual && s(cur.manual.at) > s(m.manual.at)) return;   /* a newer edit wins */
      /* patch TICKKEEP: a ticked number is a person's number: it stays, also when the plans are read again or an addendum says something else.
         What the new plans say stands next to it (newer) until a person taps Keep mine or Use new. */
      m = Object.assign({}, m); if (cur && cur.method === 'manual') { if (cur.newer) m.newer = cur.newer; else if (tr.matOnly) delete m.newer; if (cur.gone) m.gone = 1; else if (tr.matOnly || cur.newer) delete m.gone; }   /* the page of today has compared with the newest plans already: what it took off is off */
      else if (cur && cur.qty != null) { if (+cur.qty === +m.qty || (m.auto && m.auto.qty != null && +cur.qty === +m.auto.qty)) delete m.newer; else m.newer = { qty: +cur.qty, ref: s(cur.ref) }; }   /* patch MATONLY: also when the computer had no number before */
      if (cur && cur.method !== 'manual') delete m.gone; else if (i < 0 && m.auto && s(m.auto.method) && !m.goneOk && arr(incoming && incoming.trades && incoming.trades[k] && incoming.trades[k].items).length) { m.gone = 1; delete m.newer; }   /* the new plans do not have this line any more: said next to it until a person taps Keep mine */
      if (i > -1) tr.items[i] = m; else tr.items.push(m);
    });
  });
  return out;
}

/* ── accuracy: listed vs. bought ── */
var TRADE_WORDS = [['drywall', /drywall|sheetrock|gyp|joint compound|\bmud\b|drywall tape|corner bead/i], ['framing', /\bstuds?\b|track|plate|2\s*x\s*[46]|lumber|framing/i], ['insulation', /insulat|batt/i],
  ['paint', /paint|primer|eggshell|semi.?gloss/i], ['flooring', /\blvp\b|\blvt\b|carpet|floor|porcelain|ceramic tile|\bvct\b/i], ['trim', /base(board)?\b|casing|\btrim\b|mould|\bcove\b/i], ['doors', /\bdoors?\b/i], ['windows', /window/i],
  ['ceilings', /ceiling tile|\bact\b|ceiling grid|main tee|cross tee|wall angle/i], ['concrete', /concrete|ready.?mix|rebar/i]];
var TRADE_NAME = { gc: 'General conditions', metal: 'Metal building', masonry: 'CMU / masonry', eifs: 'EIFS', site: 'Site / civil', framing: 'Framing', drywall: 'Drywall', insulation: 'Insulation', paint: 'Paint', flooring: 'Flooring', trim: 'Base & trim', doors: 'Doors', windows: 'Windows', ceilings: 'ACT ceilings', concrete: 'Concrete' };
function tradeOfLine(desc){ var d = s(desc); for (var i = 0; i < TRADE_WORDS.length; i++) if (TRADE_WORDS[i][1].test(d)) return TRADE_WORDS[i][0]; return null; }
function unit(u){ var x = low(u).replace(/^per\s+/, '').replace(/\.$/, ''); var M = { sf: 'SF', 'sq ft': 'SF', sqft: 'SF', lf: 'LF', ft: 'LF', 'lin ft': 'LF', sheet: 'SHEET', sheets: 'SHEET', sht: 'SHEET', sh: 'SHEET', gal: 'GAL', gallon: 'GAL', gallons: 'GAL', ea: 'EA', each: 'EA', pc: 'EA', pcs: 'EA', piece: 'EA', pieces: 'EA', box: 'BOX', boxes: 'BOX', roll: 'ROLL', rolls: 'ROLL', bag: 'BAG', bags: 'BAG', sy: 'SY', cy: 'CY', yd: 'CY' }; return M[x] || x.toUpperCase(); }
/* the job's purchases from what the CRM keeps: supplier POs (gc_supplier_pos: sent / received, not drafts or cancelled) and
   receipts / expenses that carry line items [{desc, qty, unit}] (amount-only expenses have no quantities: listed as missing) */
function purchasesOf(jobId, pos, receipts){
  var j = s(jobId), out = [], noQty = 0;
  arr(pos).forEach(function(po){ if (!po || s(po.pid) !== j || /^(draft|cancel)/i.test(s(po.status))) return; arr(po.items).forEach(function(it){ if (+it.qty > 0) out.push({ desc: s(it.desc), qty: +it.qty, unit: s(it.unit), cost: it.cost, source: 'PO ' + s(po.poNo || po.id) }); }); });
  arr(receipts).forEach(function(r){ if (!r || (s(r.pid) !== j && s(r.jobId) !== j)) return; var L = arr(r.items || r.lines); if (!L.length) { if (/material/i.test(s(r.category) + ' ' + s(r.type))) noQty++; return; } L.forEach(function(it){ if (+it.qty > 0) out.push({ desc: s(it.desc || it.name), qty: +it.qty, unit: s(it.unit), cost: it.cost, source: 'receipt ' + s(r.id) }); }); });
  return { lines: out, amountOnly: noQty };
}
function accuracyFor(record, purchases){
  var out = {};
  Object.keys((record && record.trades) || {}).forEach(function(k){
    var mats = arr(record.trades[k].materials); if (!mats.length) return;
    var lines = arr(purchases).filter(function(p){ return tradeOfLine(p.desc) === k && +p.qty > 0; });
    if (!lines.length) { out[k] = { errPct: null, why: 'no purchase lines for this trade yet' }; return; }
    var byUnit = {}; lines.forEach(function(l){ var u = unit(l.unit); byUnit[u] = (byUnit[u] || 0) + +l.qty; });
    var best = null;
    mats.forEach(function(m){ var u = unit(m.unit); if (byUnit[u] == null) return; var listed = mats.filter(function(x){ return unit(x.unit) === u; }).reduce(function(a, x){ return a + (+x.qty || 0); }, 0); if (!best || byUnit[u] > best.bought) best = { unit: u, listed: listed, bought: byUnit[u] }; });
    if (!best || !(best.listed > 0)) { out[k] = { errPct: null, why: 'bought in units the list does not use (' + Object.keys(byUnit).join(', ') + ')' }; return; }
    var err = Math.abs(best.bought - best.listed) / best.listed * 100;
    out[k] = { listed: r1(best.listed), bought: r1(best.bought), unit: best.unit, errPct: r1(err), within: Math.ceil(err - 1e-9), basis: 'purchase lines matched by trade words and unit', lines: lines.length };
  });
  return out;
}
/* per job → per trade { jobs, meanErrPct, within, say } */
function accuracyScore(byJob){
  var by = {};
  Object.keys(byJob || {}).forEach(function(j){ var a = byJob[j] || {}; Object.keys(a).forEach(function(k){ var v = a[k]; if (v && v.errPct != null) (by[k] = by[k] || []).push(v.errPct); }); });
  var out = {};
  Object.keys(by).forEach(function(k){ var L = by[k], mean = L.reduce(function(a, b){ return a + b; }, 0) / L.length; out[k] = { jobs: L.length, meanErrPct: r1(mean), within: Math.ceil(mean - 1e-9), say: (TRADE_NAME[k] || k) + ' within ' + Math.ceil(mean - 1e-9) + '%' }; });
  return out;
}

/* ── who gets the AUTOMATIC run (owner 12/22): a lead / job at Priority 8, 9 or 10 only (a prime bid goes first among them). Everything else: by hand only.
   roleFn(lead) → 'prime' | 'sub' | '' (window._gcPrimeSub.of on the page; bid-role.js + the stored bidRole on the server). ── */
function priorityOf(l){ var p = Math.round(+(l && l.priority)); return p >= 1 && p <= 10 ? p : 0; }
function autoRunWanted(lead, roleFn){
  if (!lead || typeof lead !== 'object') return { run: false, why: 'no lead / job record' };
  if (lead.deleted || lead._deleted) return { run: false, why: 'deleted' };
  var role = ''; try { role = s(roleFn ? roleFn(lead) : lead.bidRole); } catch (e) { role = s(lead.bidRole); }
  var p = priorityOf(lead), pr = low(role) === 'prime'; if (p >= 8) return { run: true, why: 'Priority ' + p + (pr ? ' · prime bid' : ''), first: pr, rank: 11 - p };   /* patch AUTOP8 */
  return { run: false, why: (p ? 'Priority ' + p : 'no priority') + ' — only Priority 8–10 runs by itself; run it by hand (⚡ Auto takeoff)' };
}
/* the queue: one row per job; a newer plan set re-queues it (the old run is archived when the new one saves). Prime first, then by priority. */
function enqueue(list, row){
  list = arr(list).slice(); var j = cleanId(row && row.jobId); if (!j) return { list: list, row: null, added: false };
  var sig = arr(row.planFiles).map(s).sort().join(','), old = list.find(function(x){ return x.jobId === j && x.state !== 'done' && x.state !== 'failed'; });
  if (old && old.sig === sig && old.state !== 'failed') return { list: list, row: old, added: false };
  var r = { id: 'atq_' + j + '_' + (row.at || '').replace(/[^0-9]/g, '').slice(0, 14), jobId: j, sig: sig, planFiles: arr(row.planFiles).map(s).filter(Boolean).slice(0, 50), reason: s(row.reason).slice(0, 120), source: s(row.source).slice(0, 40),
    rank: +row.rank || 0, first: !!row.first, at: s(row.at), by: s(row.by) || 'system', state: 'queued', tries: 0 };
  if (row.file && s(row.file.ref)) r.file = { ref: s(row.file.ref).slice(0, 300), name: s(row.file.name).slice(0, 160) };   /* patch AUTOP8: the lead's own plan file */
  if (old) { old.state = 'replaced'; old.replacedAt = r.at; }
  list.push(r);
  return { list: list, row: r, added: true };
}
/* patch SERVERREAD (owner 12/23: takeoffs "ready within 4 hours after posting plans"): the server reads a queued set first (_lib/autoread.js),
   nobody's page needed; an open CRM page takes only what the server could not (needPage, or its run died) or what waited 45 minutes. */
var STALE = 20 * 60e3, PAGE_AFTER = 45 * 60e3;
function dead(x, t){ return x.state === 'reading' && t - +new Date(x.claimedAt || 0) > STALE && (x.tries || 0) < 3; }
function serverMay(x, now){ var t = +new Date(now || Date.now()); return !!x && !x.needPage && x.state === 'queued' && (x.tries || 0) < 2; }
function pageMay(x, now){ var t = +new Date(now || Date.now()); return !!x && (dead(x, t) || (x.state === 'queued' && (!!x.needPage || t - +new Date(x.at || 0) > PAGE_AFTER))); }
function nextQueued(list, now, staleMs, from){
  var t = +new Date(now || Date.now()), st = staleMs || STALE;
  return arr(list).filter(function(x){ return from === 'server' ? serverMay(x, t) : from === 'page' ? pageMay(x, t) : x.state === 'queued' || (x.state === 'reading' && t - +new Date(x.claimedAt || 0) > st && (x.tries || 0) < 3); })
    .sort(function(a, b){ return (b.first - a.first) || (a.rank - b.rank) || s(a.at).localeCompare(s(b.at)); })[0] || null;
}

/* patch WALLSTOP (12/24: on a real plan set grid dots, tags and dimension lines were read as walls: 2.7 times too much drywall).
   Every amount that comes from the walls of a floor plan is known here, in one place. A takeoff whose walls were not read for sure
   (record.wallsRead.sure === false, planbuilder/js/wallsure.js) has no such amounts. One made before the check (no wallsRead) keeps
   what it says, marked, and those amounts never go on: not into an estimate, a bid scope, a purchase order or a supplier's list.
   An amount a person typed is theirs and always stays. */
var WALLS_MEASURE = 'Needs measuring: the walls on this sheet could not be read for sure', WALLS_OLD = 'Made before December 24. Measure the walls before you use this.';
var WALL_RX = { framing: /^(exterior|interior) wall\b/i, drywall: /^wall board/i, insulation: /^exterior wall insulation/i, paint: /\bwalls?\b|wallcovering|veneer|panel/i, trim: /^base\b/i, flooring: /^wall\b/i,
  siding: /^(?!stone)/i, metal: /^exterior wall length/i, masonry: /^exterior wall length/i, concrete: /^perimeter footing/i };
/* worked out from the outline of those walls: roof over them, slab, ceiling board, floors. Kept only when the sheet prints the area
   itself and ours is within 1 % of it (item.proven), or when the printed area IS the amount. */
var OUT_RX = { roofing: /^(roof plan area over|roof surface|roofing squares|roof covering|underlayment|roof sheathing|drip edge)/i, concrete: /^slab on grade/i, drywall: /^ceiling board/i, ceilings: /^act ceiling/i, flooring: /^floor\b/i };
function wallLine(trade, item){ var r = WALL_RX[s(trade)]; return !!r && r.test(s(item)); }
function within1(a, b){ a = +a; b = +b; return a > 0 && b > 0 && Math.abs(a - b) / b <= 0.01; }
/* i: the line, tr: its trade (a roof measured on the roof plan itself does not hang on the walls) */
function outLine(trade, i, tr){
  var r = OUT_RX[s(trade)]; if (!i || !r || !r.test(s(i.item)) || i.proven) return false;
  if (trade === 'roofing' && arr(tr && tr.items).some(function(x){ return x && /^roof plan area \(roof plan outline/i.test(s(x.item)); })) return false;
  var pr = arr(i.alt).find(function(a){ return a && /^printed/i.test(s(a.method)); }); if (pr && within1(i.qty, pr.qty)) return false;
  return true;
}
function offWalls(trade, i, tr){ return !!i && (wallLine(trade, i.item) || outLine(trade, i, tr)); }
function wallsState(rec){
  var w = rec && rec.wallsRead; if (w && typeof w === 'object') return w.sure === false ? 'unsure' : 'ok';
  var T = (rec && rec.trades) || {};
  return Object.keys(T).some(function(k){ return hasWall(k, T[k]); }) ? 'old' : '';
}
function hasWall(k, tr){ return arr(tr && tr.items).some(function(i){ return i && i.qty != null && i.qty !== '' && offWalls(k, i, tr); }); }   /* typed or not: the material list was made from the old walls until the next run */
function oldWall(k, i, tr){ return !!i && i.qty != null && i.qty !== '' && i.method !== 'manual' && i.confidence !== 'blue' && !/areas printed on the plan/.test(s(i.method)) && offWalls(k, i, tr); }
/* an old takeoff where a person typed every wall amount: those stay; only its material list still comes from the old walls */
function wallsTyped(rec){ var T = (rec && rec.trades) || {}; return wallsState(rec) === 'old' && !Object.keys(T).some(function(k){ return arr(T[k] && T[k].items).some(function(i){ return oldWall(k, i, T[k]); }); }); }
/* the words for one line ('' = nothing to say) */
function wallNote(rec, trade, i){ var st = wallsState(rec); return st === 'old' && oldWall(trade, i, rec.trades && rec.trades[trade]) ? WALLS_OLD : i && i.measure && (i.qty == null || i.qty === '') ? WALLS_MEASURE : ''; }
/* the record with the wall amounts of an unchecked takeoff taken out (the lines stay, without an amount) */
function wallsSafe(rec){
  if (wallsState(rec) !== 'old') return rec;
  var out = Object.assign({}, rec, { trades: {} });
  Object.keys(rec.trades).forEach(function(k){
    var tr = rec.trades[k] || {}, hit = hasWall(k, tr);
    out.trades[k] = !hit ? tr : Object.assign({}, tr, { items: arr(tr.items).map(function(i){ return oldWall(k, i, tr) ? Object.assign({}, i, { qty: null, confidence: null, measure: true }) : i; }) },
      tr.gate ? {} : { measure: true, total: null, materials: arr(tr.materials).map(function(m){ return Object.assign({}, m, { qty: null, measure: true }); }) });   /* patch WALLSTOP2: tr.gate = the list was made again from proven amounts only */
  });
  if (Array.isArray(rec.needsPricing)) out.needsPricing = rec.needsPricing.map(function(n){ return n && n.qty != null && offWalls(n.trade, n, rec.trades[n.trade]) ? Object.assign({}, n, { qty: null }) : n; });
  return out;
}

/* patch WALLSTOP2 (owner 12/24: "This takeoff software has to be exact"). An amount found one way only is shown, marked, and goes nowhere
   by itself: no estimate, material list, purchase order, bid scope or supplier's list. It goes on when a person typed or confirmed it
   (name and date kept), when the sheet prints it, or when two independent ways agree (counts the same, lengths and areas within 1 %). */
var NOT_PROVEN = 'Not proven: measure before you use this', NOT_COUNTED = 'Not proven: count it before you use this', OLD_SRC = 'old, not proven';
function twoWays(i){
  if (!i) return false; if (i.proven) return true;
  var a = arr(i.alt).filter(function(x){ return x && s(x.method) && x.qty != null; }), ea = s(i.unit) === 'EA', seen = {};
  if (ea) return a.length > 1 && a.every(function(x){ seen[low(x.method)] = 1; return +x.qty === +i.qty; }) && Object.keys(seen).length > 1;
  return a.some(function(x){ return /^printed/i.test(s(x.method)) && within1(i.qty, x.qty); });
}
/* patch COUNTSTOP (12/24: on new sheets, and on a real set, counts that agree two ways were still wrong: one drawing for three floors, a height of
   another floor, a schedule read in part). What the computer read is never proven by itself, whatever it is and however it was found: only a person who
   typed the amount or ticked it. That needs no mark in the record: a takeoff made before, or saved by a page opened before, is held the same way. */
function unproven(i){ return !!i && i.qty != null && i.qty !== '' && i.method !== 'manual'; }
function notProvenOf(i){ return /^(EA|LS)$/i.test(s(i && i.unit)) ? NOT_COUNTED : NOT_PROVEN; }
/* the words for one line: an old takeoff's walls first, then "needs measuring", then "not proven" */
function lineNote(rec, trade, i){ return wallNote(rec, trade, i) || (unproven(i) ? notProvenOf(i) : ''); }
/* ── THE GATE (patch COUNTSTOP). Every amount that leaves the takeoff page or the plans reading goes through gate(), so a new way out has one thing
   to call and one place where the rule stands. WAYS_OUT names them all; tools/tests/test_COUNTSTOP_fn.mjs walks through every one.
     line   a takeoff line            → its amount when a person typed or ticked it, else null
     list   a trade's material list   → true when it was made from exactly the amounts that a person gave (listSig), else false
     count  a count of a plans draft  → its amount when staff typed it, else null (by 'rules' / 'ai' = read)
     words  a sentence of a draft     → the text for somebody else: what we counted is out; the plans' own sentence stays, as a quote
     target an approved 3D target     → the target; one approved before this rule is marked "approve it again" */
var WAYS_OUT = { 'first estimate': 'line list', '3D estimate': 'line list', 'supplier list': 'line list', 'needs pricing': 'line', 'purchase order': 'line list', 'list approval': 'list', 'written scope': 'line',
  'sub scope': 'count words', 'estimate scope': 'count words', 'bid due notice': 'count', 'approved target': 'target', 'scopes page target': 'target', 'PlanBuilder tiles and total': 'line list target' };
function listSig(items){ var L = arr(items).filter(function(i){ return i && i.qty != null && i.qty !== '' && !unproven(i); }).map(function(i){ return s(i.item).replace(/\s+/g, ' ').slice(0, 60) + '|' + s(i.unit) + '|' + Math.round(+i.qty * 1000) / 1000; }).sort().join('\n'), h = 5381;
  for (var n = 0; n < L.length; n++) h = ((h << 5) + h + L.charCodeAt(n)) | 0; return 'l' + (h >>> 0).toString(36); }
/* patch MATONLY: which material was picked for which line: a list made before the last pick is not used */
function pickSig(picks){ var L = arr(picks).filter(function(p){ return p && s(p.material); }).map(function(p){ return s(p.id) + '|' + low(p.material); }).sort().join('\n'), h = 5381; for (var n = 0; n < L.length; n++) h = ((h << 5) + h + L.charCodeAt(n)) | 0; return 'p' + (h >>> 0).toString(36); }
/* which version of a trade somebody has open: read again or saved since then = another one */
function tradeVer(rec, k){ var t = rec && rec.trades && rec.trades[k]; return s(rec && rec.at) + '|' + s(t && t.editedAt); }
function openPicks(tr){ return tr && tr.matOnly ? arr(tr.picks).filter(function(p){ return p && !s(p.material) && !p.read; }) : []; }
/* a person's pick stays when the plans are read again; what the new plans say stands next to it */
function carryPicks(prevTr, tr){ var n = 0; arr(prevTr && prevTr.picks).forEach(function(p){ if (!p || !p.by || !s(p.material)) return;
    var q = arr(tr && tr.picks).find(function(x){ return x.id === p.id; }) || arr(tr && tr.picks).find(function(x){ return s(x.part) === s(p.part) && arr(x.where).join('|') === arr(p.where).join('|'); }); if (!q || q.by) return;
    if (s(q.material) && low(q.material) !== low(p.material)) q.seen = [{ material: s(q.material), sheet: s(q.sheet) }]; q.material = p.material; q.by = p.by; q.at = p.at; q.status = 'picked'; delete q.sheet; n++; }); return n; }
/* A sentence of a plans draft: a count or a total area that we read goes out of it; a size, a rating, a gauge, a ratio, a spec or sheet number and
   a date are part of what is asked for and stay. So first everything that is not a count is put aside (HIDE); only a number that is left may go (CUT). */
var N1 = '\\d+(?:,\\d{3})*(?:\\.\\d+)?', MEAS = '(?:SF|S\\.F\\.|SQ\\.? ?FT\\.?|SQUARE (?:FEET|FOOT|YARDS?)|SY|S\\.Y\\.|LF|L\\.F\\.|LIN(?:EAR|\\.) ?(?:FEET|FOOT|FT\\.?)|CY|C\\.Y\\.|CUBIC YARDS?|ACRES?|AC(?! ?(?:units?|condens|system))|SQUARES|SQ(?! ?in)|EA|EACH)(?![\\w])';
var THING = '(?:DOORS?|WINDOWS?|OPENINGS?|FRAMES?|FIXTURES?|ROOMS?|UNITS?|FANS?|LIGHTS?|LUMINAIRES?|TROFFERS?|TOILETS?|CLOSETS?|URINALS?|SINKS?|LAVATOR(?:Y|IES)|LAVS?|HEATERS?|OUTLETS?|RECEPTACLES?|SWITCHES|SWITCH|CIRCUITS?|DETECTORS?|DEVICES?|PANELS|DIFFUSERS?|GRILLES?|REGISTERS?|RTUS?|AHUS?|VAVS?|FCUS?|SPRINKLERS?|HEADS?|VALVES?|DRAINS?|CLEANOUTS?|HYDRANTS?|MANHOLES?|INLETS?|OFFICES?|(?:GRAB )?BARS|COLUMNS?|BEAMS?|JOISTS?|TRUSS(?:ES)?|FOOTINGS?|PIERS?|PILES?|WALLS?|STAIRS?|ELEVATORS?|CABINETS?|MIRRORS?|DISPENSERS?|SIGNS?|HINGES?|LOCKSETS?|CLOSERS?|GATES?|POLES|TREES?|SHRUBS?|SPACES?|STALLS?|PIECES|PCS|APARTMENTS?|BUILDINGS?|LOCATIONS?|STUDS|STOREFRONTS?|HANDRAILS?|GUARDRAILS?|TILES|GFCIS?|RESTROOMS?|BATHROOMS?|KITCHENS?|FLOORS)(?![\\w])';
var SIZEW = '(?:inch(?:es)?|in\\.|in(?= ?(?:wide|high|deep|thick|dia|x|o\\.?c|columns?|pipes?|insulation|studs?|slab|doors?|windows?)\\b)|feet(?! of\\b)|foot|ft\\.?(?! of\\b)|yd|mm|cm|m|minutes?|mins?\\.?|hours?|hrs?\\.?|days?|weeks?|months?|years?|yrs?|amps?|a|volts?|v|kva|kv|kw|hp|watts?|w|btuh?|mbh|cfm|gpm|gpf|ga\\.?|gauge|mils?|tons?|gal(?:lons?)?\\.?|psi|psf|pcf|ksi|lbs?\\.?|pounds?|oz|db|k|degrees?|percent|%|pole|phase|wires?|gang|way|lites?|panel|leaf|bay|tier|ply|piece|story|stories|stage|speed|series|seer2?|eer|hspf|afue|cri|stc|iic|nrc|ibc|irc|lumens?|rpm|psig|edition|sides?|o\\.?c\\.?|per|times|(?:\\S+ )?(?:coats?|layers?|copies|sets|samples?|mock-?ups?))(?![\\w])';
var NWORD = '(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty|thirty|forty|fifty|sixty|(?:an? |one )?dozen)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?', MID = '(?:(?!(?:and|or|at|in|on|to|of|for|with|per|from|by|the|is|are|be|x|through)\\b)[^\\s,.;:()]+ ){0,6}', B4 = '(^|[^\\w./"\\-])';
var LIST = '(?:(?:,| and| to| thru| through| &|-) ?\\d+[A-Z]?(?![\\d]))', NOTM = '(?!\\d|,\\d{3}| ?' + MEAS + ')';
var HIDE = [ '\\b\\d\\d[ .\\-]\\d\\d[ .\\-]\\d\\d(?:\\.\\d+)?\\b', '\\b\\d{1,4}[./\\-]\\d{1,2}[./\\-]\\d{2,4}\\b', '\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?\\b',
  '\\b(?:ASTM|ANSI|NFPA|IBC|IRC|IPC|IMC|IECC|NEC|UL|ADA|ICC|SMACNA|AWS|ACI|AISC|TCNA|NEMA|MERV|STC|IIC|SEER|SCH|SDR|R) ?-?[A-Z]?\\d[\\d.\\-]*', '\\b(?:RTU|AHU|VAV|FCU|EF|ERV|HP|CU|WH|LP|DP|MDP)[ \\-]?\\d+(?![\\d,])',
  '\\b(?:[1-9][02468]|1[0-2]0)[2-9][02468](?= (?:[^\\s,.;:()]+ ){0,4}(?:doors?|windows?|openings?|frames?|slabs?|sidelites?|units?)\\b)', '\\b(?:12|16|18|24|30|32|36|42|48)(?= (?:[^\\s,.;:()]+ )?grab bars?\\b)', '(?:^|[^\\d,.])(?:162|250|350|362|400|600|800)(?= studs?\\b)', '\\b(?:colou?rs?|paint colou?r|SW|BM|PPG)(?: [a-z]+){0,2} \\d+', '\\b(?:Pella|Marvin|Andersen|Jeld-?wen|Milgard|Trane|Carrier|Lennox|Goodman|Rheem|Bradford White|A\\.?O\\.? Smith|Greenheck|Square D|Siemens|Eaton|American Standard|Zurn|Elkay|Bradley|Trex|Hardie|Daltile|Mohawk|Shaw|Wilsonart|Formica)(?: [a-z]+){0,2} (?:\\d{3,}|\\d+(?= series\\b))',
  '\\b\\d+(?:st|nd|rd|th)\\b', '\\b(?:U|U-value|U-factor|SHGC|Low-?E)[ \\-]?\\d+(?:\\.\\d+)?', '\\b\\d*\\.\\d+(?= )(?! ?' + MEAS + ')', '\\b(?:hardware|hdwr?\\.?|hw) sets? \\d+' + LIST + '*', '\\b(?:Von Duprin|models?|cat(?:alog)?\\.?)(?: [a-z]+)? \\d+', '\\b(?:LCN|Schlage|Hager|Armstrong|Sargent|Ives|Norton|Rixson|Corbin|Yale|McKinney|Kawneer|USG|Kohler|Sloan|Moen|Delta|Bobrick|Leviton|Hubbell|Lithonia)(?: [a-z]+)? (?:\\d{3,}|\\d+(?= series\\b))',
  '(?:\\b(?:types?|levels?|phases?|class|nos?\\.?|marks?|group|floor|sheets?|sections?|divisions?|grade|schedule|rev\\.?|room|unit|building|bldg\\.?|door|window|suite|area|zone|package|item|note|detail|addendum|alternate|option|page|table|series|stair|elevator|column|lot|station)|#) ?\\d+[A-Z]?' + NOTM + LIST + '*', '\\b(?:doors|windows|rooms|units|floors|buildings|stairs|areas|columns) \\d+[A-Z]?' + NOTM + LIST + '+',
  '\\d[\\d/.\\-\'" ]* ?[x×] ?\\d[\\d/.\\-\'"]*(?: ?[x×] ?\\d[\\d/.\\-\'"]*)?', '\\d+-\\d+(?:/\\d+)?', '\\d+(?:[ \\-]\\d+/\\d+|/\\d+)?["\'”’]', '(?:\\d+[ \\-])?\\d+/\\d+', '\\d+(?:,\\d{3})*(?:\\.\\d+)?\\)?[ \\-]?' + SIZEW,
  '(?:^|[^\\d])\\(?[1-4]\\)? (?=[\\uE000-\\uE009]+ ?[x×])', '\\(?\\d+\\)? ?(?=#)', '\\(?\\d+\\)?(?= (?:at|for|in|on) (?:each|every)\\b)', '\\(?\\d+\\)?(?=(?: [^\\s,.;:]+){1,4} (?:per|at each|for each|in each|on each|at every)\\b)', '\\beach (?:[^\\s,.;:]+ ){1,5}\\(?\\d+',
  '\\b(?:per|every|each|minimum|min\\.?|maximum|max\\.?|at least|less than|more than|greater than|up to|exceed(?:s|ing)?|under|within) ' + N1 + ' ?' + MEAS, N1 + ' ?' + MEAS + '(?=(?: [^\\s,.;:]+){0,2} (?:min|max|minimum|maximum|or (?:less|more|larger|smaller))\\b)' ].map(function(x, i){ return new RegExp(x, i === 3 || i === 4 ? 'g' : 'gi'); });
var CUT = [ [B4 + '(?:qty|quantity|count)\\.?:? \\(?' + N1 + '\\)? ?', '$1'], [B4 + 'total(?: of|:)? \\(?' + N1 + '\\)? ', '$1'], [B4 + '\\(\\s*' + N1 + ' ?' + MEAS + '\\s*\\)', '$1'], [B4 + '\\(?' + N1 + '\\)? ?' + MEAS + '(?: of\\b)?', '$1'], [B4 + '\\(' + N1 + '\\)(?: ?(?=\\S)|$)', '$1'],
  [B4 + 'x ?' + N1 + ' (?=' + MID + THING + ')', '$1'], [B4 + N1 + '(?:- ?| |(?=' + THING + '))(?=' + MID + THING + ')', '$1'], ['([a-z]{2,}s): ' + N1 + ' (?=[a-z])', '$1: '], ['(\\b(?:provide|install|furnish|supply|hang|set|paint|replace|remove|demolish|relocate|add)) ' + N1 + ' (?=[^\\s\\d])', '$1 '], ['([a-z]{2,}s)(?:: ?| ?- ?| )\\(?' + N1 + '\\)?(?=$|[,;])', '$1'], ['^([^:]{2,60}): ?' + N1 + '$', '$1'], [B4 + '\\d+(?:,\\d{3})+ (?:ft\\.?|feet) of ', '$1'],
  ['(\\ballow(?:ance)?(?: of| for)?:?) ' + N1 + '(?= |$)', '$1'], [B4 + NWORD + ' (?!' + SIZEW + ')(?=' + MID + THING + ')', '$1'] ].map(function(c){ return [new RegExp(c[0], 'gi'), c[1]]; });
var ROWS = /,? \(?\d+ rows\)?/gi;
function words(x){
  var t = s(x && x.text); if (x && x.typed) return t; t = t.replace(/\u00a0/g, ' ').replace(ROWS, ''); if (x && x.ref) return t;
  var m = /^(Covers all) [\d,.]+ (.*)$/i.exec(t); if (m) return m[1] + ' ' + m[2]; m = /^(.*?): [\d,.]+ [A-Z.\/ ]{1,20} — stated$/i.exec(t); if (m) return m[1];
  var y = t; HIDE.forEach(function(r){ y = y.replace(r, function(z){ return z.replace(/\d/g, function(d){ return String.fromCharCode(0xE000 + +d); }); }); });
  var c = y; CUT.forEach(function(r){ c = c.replace(r[0], r[1]); }); if (c === y) return t;
  if (x && x.quote) return 'The plans say: "' + t.replace(/"/g, '”') + '"';
  c = c.replace(/[\uE000-\uE009]/g, function(d){ return String(d.charCodeAt(0) - 0xE000); }).replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').trim();
  return x && x.name ? c : c + ' (count on the drawings)';
}
function gate(kind, x){
  if (kind === 'line') return x && x.qty != null && x.qty !== '' && !unproven(x) ? +x.qty : null;
  if (kind === 'list') return !!x && +x.gate >= 2 && s(x.madeFrom) === listSig(x.items) && (!x.matOnly || s(x.listOf) === pickSig(x.picks));
  if (kind === 'count') return x && x.qty != null && x.by !== 'rules' && x.by !== 'ai' ? x.qty : null;
  if (kind === 'words') return words(x);
  if (kind === 'target') return x && typeof x === 'object' && !x.superseded && !(+x.gate >= 2) ? Object.assign({}, x, { superseded: { at: s(x.at), why: 'made from amounts nobody counted: approve it again' } }) : x;
  return null;   /* an unknown way out gives nothing */
}
function openLines(rec, trade){ return arr(((rec && rec.trades) || {})[trade] && rec.trades[trade].items).filter(function(i){ return !!lineNote(rec, trade, i); }); }
/* the "needs pricing" list with the amounts the takeoff has NOW: the list is made once at the run, a person corrects the takeoff later. Each
   amount is taken from its trade's item, else its material, of the same name; neither there: no amount. */
function npNow(rec, list){
  var T = (rec && rec.trades) || {};
  return arr(list || (rec && rec.needsPricing)).map(function(n){
    if (!n || n.mark) return n; var t = T[n.trade] || {}, f = function(L){ return arr(L).filter(function(x){ return x && s(x.item) === s(n.item); })[0]; }, x = f(t.items) || f(t.materials), q = x && x.qty != null && x.qty !== '' ? +x.qty : null;
    return q === n.qty ? n : Object.assign({}, n, { qty: q, unit: x && s(x.unit) || n.unit });
  });
}
/* the record as it may leave the takeoff page: only proven amounts. A material list made before this rule (no tr.gate) was counted from
   everything: it waits too, approved or not, and so does a list that was not made again after an amount changed (gate 'list'). */
function provenOnly(rec){
  if (!rec || typeof rec !== 'object' || !rec.trades) return rec;
  var r = wallsSafe(rec), out = Object.assign({}, r, { trades: {} });
  Object.keys(r.trades).forEach(function(k){
    var tr = r.trades[k] || {}, hit = arr(tr.items).some(unproven), list = !tr.measure && arr(tr.materials).length > 0 && !gate('list', tr); if (!hit && !list) { out.trades[k] = tr; return; }
    out.trades[k] = Object.assign({}, tr, { items: arr(tr.items).map(function(i){ return unproven(i) ? Object.assign({}, i, { qty: null, confidence: null, waits: true, alt: undefined }) : i; }) }, Array.isArray(tr.scopePrices) ? { scopePrices: tr.scopePrices.map(function(p){ return p && p.qty != null && arr(tr.items).some(function(i){ return unproven(i) && s(i.item) && s(p.item).indexOf(s(i.item)) === 0; }) ? Object.assign({}, p, { qty: null, amount: null }) : p; }) } : {},
      list ? { measure: true, total: null, materials: arr(tr.materials).map(function(m){ return Object.assign({}, m, { qty: null, measure: true }); }) } : {});
  });
  if (Array.isArray(r.needsPricing)) out.needsPricing = npNow(out, r.needsPricing); if (r.targetEstimate) out.targetEstimate = gate('target', r.targetEstimate);
  return out;
}
/* the lines that wait for a person, with a name and no amount (a draft purchase order shows them, so nobody forgets them) */
function waitLines(rec){
  var r = rec && rec.trades ? wallsSafe(rec) : null, out = []; if (!r) return out;
  Object.keys(r.trades).forEach(function(k){ var tr = r.trades[k] || {}; if (!tr.gate || /^(gc|site|metal|masonry|eifs)$/.test(k)) return; arr(tr.items).forEach(function(i){ if (unproven(i) && !/^wall height/i.test(s(i.item))) out.push({ trade: k, item: s(i.item), unit: s(i.unit) }); }); });
  return out;
}
/* ── the estimate page: a line that came from a plan read by the computer before a person had to confirm it. Worked out when it is shown,
   nothing is written; gone when a person changes the amount or taps "Measured". plans: { <plan id>: 1 } = plans with a floor read from a sheet. ── */
var OLD_EST = 'From an old takeoff. Measure before you use this.', OLD_PO = 'From an old takeoff. Measure before you order.';
function planRead(p){ var d = p && (p.data || p); return arr(d && d.levels).some(function(L){ return L && L.planSrc && arr(L.walls).length > 0; }); }
function estOld(l, plans){
  if (!l || !(+l.qty > 0) || l.pbOk || (l.pbEdited && l.pbEdited.qty)) return false;
  if (l.pb && l.pb.planId) return !l.pb.ok && !!plans[l.pb.planId];
  var c = l.calc; return !!(c && c.from === 'planbuilder' && /^pbtrades:/.test(s(c.key)) && !c.ok && !l.laborNeeded && !/\bLS\b/.test(s(l.unit)) && plans[c.planId]);
}
var EST_CLOSED = /submitted|won|lost|sent|signed|accepted|approved|awarded|declin|archiv|void/i;
/* the nightly check's one number: open estimates with such a line */
function oldEstimates(ests, planList){
  var P = {}; arr(planList).forEach(function(p){ if (p && planRead(p)) P[s(p.id)] = 1; });
  return arr(ests).filter(function(e){ return e && !e.deleted && !e.archived && !e.isTemplate && !EST_CLOSED.test(s(e.status)) && arr(e.lines).some(function(l){ return estOld(l, P); }); }).length;
}

/* ── 🧊 3D estimate → the job's TENTATIVE ESTIMATE TARGET. Prices only from the takeoff's material lines (the pricing.js order:
   typed → Rate Book → Products → catalog → price list); a line with no price stays "price needed" and is NOT in the total. ── */
function estimate3d(record){
  record = provenOnly(record);   /* patch WALLSTOP2 */
  var lines = [], total = 0, priced = 0, needed = 0;
  Object.keys((record && record.trades) || {}).forEach(function(t){
    arr(record.trades[t].materials).forEach(function(m){
      var up = m.unitPrice == null || m.unitPrice === '' || !isFinite(+m.unitPrice) ? null : +m.unitPrice, q = m.qty == null || m.qty === '' ? NaN : +m.qty;
      var amt = up == null || !isFinite(q) ? null : Math.round(up * q * 100) / 100;
      lines.push({ trade: t, item: s(m.item), qty: m.qty, unit: s(m.unit), unitPrice: up, priceSource: up == null ? null : s(m.priceSource), amount: amt, need: m.measure ? 'needs measuring' : amt == null ? 'price needed' : '' });
      if (amt == null) needed++; else { priced++; total += amt; }
    });
    openPicks(record.trades[t]).forEach(function(p){ needed++; lines.push({ trade: t, item: s(p.label), qty: p.qty, unit: s(p.unit), unitPrice: null, priceSource: null, amount: null, need: 'pick the material' }); });   /* patch MATONLY: a blank is a line without a price, never 0 */
  });
  return { lines: lines, total: priced ? Math.round(total * 100) / 100 : null, priced: priced, priceNeeded: needed, labor: null };
}
/* patch LEADPAGE (owner 12/23: "a preliminary estimate based off scope" on the lead): the same material lines, trade by trade. A line's
   price: the approved / typed one, else the Rate Book / Products match (its source and date stay with it), else "price needed" — never
   invented. Labor is always "Sub needed". A draft to look at, not a number anyone uses until it is approved. */
function prelimEstimate(record){
  var held = 0; if (record && record.trades) Object.keys(record.trades).forEach(function(k){ arr((record.trades[k] || {}).items).forEach(function(i){ if (i && !i.info && unproven(i)) held++; }); });
  record = provenOnly(record);   /* patch WALLSTOP2 */
  var out = { trades: [], total: 0, priced: 0, priceNeeded: 0, held: held }, T = (record && record.trades) || {};
  Object.keys(T).forEach(function(k){
    var tr = { k: k, name: TRADE_NAME[k] || k.charAt(0).toUpperCase() + k.slice(1), lines: [], total: 0, need: 0, labor: 'Sub needed' };
    arr(T[k].materials).forEach(function(m){
      if (!m || !s(m.item)) return;
      var sg = m.suggested && isFinite(+m.suggested.unitPrice) && +m.suggested.unitPrice > 0 ? m.suggested : null, up = m.unitPrice == null || m.unitPrice === '' || !isFinite(+m.unitPrice) ? null : +m.unitPrice, from = up != null ? s(m.priceSource) : sg ? s(sg.source) : '';
      if (up == null && sg) up = +sg.unitPrice;
      var q = m.qty == null || m.qty === '' || !isFinite(+m.qty) ? null : +m.qty, a = up == null || q == null ? null : Math.round(up * q * 100) / 100;
      if (a == null) { tr.need++; out.priceNeeded++; } else { tr.total += a; out.priced++; }
      tr.lines.push(Object.assign({ item: s(m.item), qty: q, unit: s(m.unit), unitPrice: up, amount: a, from: from }, m.measure ? { measure: true } : {}));
    });
    openPicks(T[k]).forEach(function(p){ tr.need++; out.priceNeeded++; tr.lines.push({ item: s(p.label), qty: p.qty, unit: s(p.unit), unitPrice: null, amount: null, from: '', pick: true }); });   /* patch MATONLY */
    tr.total = Math.round(tr.total * 100) / 100; out.total += tr.total;
    if (tr.lines.length || arr(T[k].items).some(function(i){ return i && !i.info; })) out.trades.push(tr);
  });
  out.total = out.priced ? Math.round(out.total * 100) / 100 : null; return out;
}
/* approved (a number anyone may use) only with approvedBy, a total > 0 and not superseded — phase 1 reads it the same way */
function targetOk(t){ t = gate('target', t); return !!(t && typeof t === 'object' && s(t.approvedBy) && +t.total > 0 && !t.superseded); }

/* ── supplier sharing (owner rule): an APPROVED list, per job / trade, only after staff click "Share with suppliers". Built from an
   explicit allow-list: items / qty / unit / sheet ref only — never a price, total, labor, rate book or the 3D estimate. ── */
var SUPPLIER_NOTICE = 'For reference only — please do your own takeoff from the plans to confirm quantities. GrayCo is not responsible for quantities on this list.';
var SUPPLIER_ACK = "I'll verify with my own takeoff";
function num(v){ return v == null || v === '' || !isFinite(+v) ? null : +v; }
function supplierView(record, share){
  record = provenOnly(record);   /* patch WALLSTOP2: only a proven or confirmed amount leaves the office */
  var out = { notice: SUPPLIER_NOTICE, ack: SUPPLIER_ACK, ackRequired: true, trades: [] };
  var sh = (share && share.trades) || {};
  Object.keys((record && record.trades) || {}).forEach(function(t){
    var tr = record.trades[t], x = sh[t];
    if (!x || x.revoked || !tr || !tr.approved || !s(tr.approved.by)) return;
    out.trades.push({ trade: t, name: TRADE_NAME[t] || t,
      items: arr(tr.items).filter(function(i){ return num(i.qty) != null; }).map(function(i){ return { item: s(i.item).slice(0, 160), qty: num(i.qty), unit: s(i.unit).slice(0, 12), ref: s(i.ref).slice(0, 80) }; }),
      materials: arr(tr.materials).filter(function(m){ return !m.measure; }).map(function(m){ return { item: s(m.item).slice(0, 160), qty: num(m.qty), unit: s(m.unit).slice(0, 12) }; }),
      /* 🔎 the items that need a price, for a supplier to quote: what it is + brand / model AS THE PLANS STATE THEM — never a price */
      needsPricing: arr(record.needsPricing).filter(function(n){ return n && n.trade === t && n.status !== 'priced'; }).map(function(n){ return { item: s(n.item).slice(0, 160), brand: s(n.brand).slice(0, 120), model: s(n.model).slice(0, 160), description: s(n.description).slice(0, 200), qty: num(n.qty), unit: s(n.unit).slice(0, 12), refs: s(n.refs).slice(0, 120) }; }) });
  });
  return out;
}

/* ── "Missing from PlanBuilder" (gc_kv gc_pb_gaps): things a plan set had that PlanBuilder has no type for ── */
function gNorm(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }
/** fold one job's gaps (planbuilder/js/commercial.js gapsOf) into the shared list: dedupe by key, a job counts once */
function mergeGaps(list, gaps, jobId, now, where){
  now = now || new Date().toISOString();
  var L = arr(list).map(function(x){ return Object.assign({}, x, { jobs: arr(x.jobs).slice(), sheets: arr(x.sheets).slice() }); });
  arr(gaps).forEach(function(g){
    if (!g || !g.key) return;
    var o = L.filter(function(x){ return x.key === g.key; })[0];
    if (!o) { o = { key: g.key, what: g.what, kind: g.kind, trade: g.trade, sheets: [], text: g.text, unit: g.unit, jobs: [], count: 0, first: now, last: now, status: g.object ? 'auto-built' : 'new', needs: g.needs || '', object: g.object || null, autoFrom: g.object ? s((where || jobId) + ' ' + (arr(g.sheets)[0] || '')) : '' }; L.push(o); }
    if (jobId && o.jobs.indexOf(jobId) < 0) { o.jobs.push(jobId); o.count = o.jobs.length; o.last = now; }
    arr(g.sheets).forEach(function(sh){ var ref = (jobId ? jobId + ':' : '') + sh; if (o.sheets.indexOf(ref) < 0 && o.sheets.length < 40) o.sheets.push(ref); });
    if (!o.object && g.object) { o.object = g.object; o.autoFrom = s((where || jobId) + ' ' + (arr(g.sheets)[0] || '')); if (o.status === 'new' || o.status === 'needs build') o.status = 'auto-built'; }
    if (o.status === 'new' && !g.object) { o.status = 'needs build'; o.needs = o.needs || g.needs || ''; }
  });
  return L;
}
/** staff "Promote to catalog": a first-class type, no price ("price needed" until the Rate Book / catalog has one) */
function promote(list, key, by, now, patch){
  patch = patch || {}; now = now || new Date().toISOString();
  var L = arr(list).map(function(x){ return Object.assign({}, x); }), o = L.filter(function(x){ return x.key === key; })[0];
  if (!o) return { list: L, type: null };
  o.status = 'built'; o.promotedBy = by; o.promotedAt = now;
  var words = s(patch.match || o.what).replace(/^(Door type|Frame|Finish code)\s+/i, '').replace(/^[A-Z]{1,6}-[0-9]{1,3}[A-Z]?\s+/i, '').replace(/\s*\(.*\)\s*$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  var type = { id: 'gap-' + gNorm(o.what).replace(/\s+/g, '-').slice(0, 40), kind: o.kind === 'finish-code' ? 'finish' : o.kind, trade: patch.trade || o.trade, label: s(patch.label) || o.what, unit: patch.unit || o.unit || 'EA', look: patch.look || (o.object ? 'box' : ''), re: words, object: o.object || null, from: o.autoFrom || arr(o.sheets)[0] || '', promotedBy: by, at: now, price: null };
  return { list: L, type: type };
}
/** the list as Markdown (docs/PLANBUILDER-GAPS.md): most jobs first */
function gapsMarkdown(list, at){
  at = at || new Date().toISOString();
  var L = arr(list).slice().sort(function(a, b){ return (b.count || 0) - (a.count || 0) || ((a.status === 'needs build') === (b.status === 'needs build') ? s(a.what).localeCompare(s(b.what)) : (a.status === 'needs build' ? -1 : 1)); });
  var cell = function(v){ return s(v).replace(/\|/g, '/').replace(/\n/g, ' ') || '—'; };
  return '# Missing from PlanBuilder — build plan\n\nWritten ' + at.slice(0, 10) + ' by tools/tests/test_AUTOTAKEOFF.mjs from the plan sets it read (fixtures + the real sets when present).\n' +
    'Status: **new** → **auto-built** (the plans sized it: a parametric object was made) → **needs build** (not enough drawing) → **built** (promoted to the catalog by staff).\n' +
    'Prices are never set here: a promoted type stays "price needed" until the Rate Book / catalog has one.\n\n' +
    '| Jobs | What | Kind | Trade | Status | Auto-built | Needs | Seen on |\n|---:|---|---|---|---|---|---|---|\n' +
    L.map(function(g){ return '| ' + (g.count || 0) + ' | ' + cell(g.what) + ' | ' + cell(g.kind) + ' | ' + cell(g.trade) + ' | ' + cell(g.status) + ' | ' + (g.object ? cell(g.object.size + ' (' + g.object.unit + ')') : '—') + ' | ' + cell(g.needs) + ' | ' + cell(arr(g.sheets).slice(0, 4).join(', ')) + ' |'; }).join('\n') + '\n';
}

/* ── "Show 3D model to subs" (default OFF): off | selected (named subs) | all (every sub invited / bidding this job). Revoke = archive. ── */
function subShareOf(rec){ var x = rec && rec.subShare; return x && typeof x === 'object' ? x : { mode: 'off', subs: [], log: [] }; }
function subMay(rec, sub, invitedOrBidding){
  var sh = subShareOf(rec), id = s(sub && (sub.id || sub.subId)), em = low(sub && sub.email);
  if (!sub || sub.isCustomer || sub.customer) return false;
  if (!invitedOrBidding) return false;
  if (sh.mode === 'all') return true;
  if (sh.mode !== 'selected') return false;
  return arr(sh.subs).some(function(x){ return !x.revoked && ((id && s(x.id) === id) || (em && low(x.email) === em)); });
}
var SUB_NOTE = 'Model for reference — bid from the plans and specs.';
function pt(p){ return p && typeof p === 'object' ? { x: num(p.x), y: num(p.y) } : null; }
/* the sub's view-only model: geometry + layers + detail pins, from an allow-list (nothing is copied whole from the internal project) */
function subModelView(project, details, marks){
  var P = project && typeof project === 'object' ? project : {};
  var levels = arr(P.levels).slice(0, 60).map(function(L){ return { id: s(L.id), name: s(L.name).slice(0, 60), elevation: num(L.elevation) || 0, height: num(L.height) || 9,
    walls: arr(L.walls).slice(0, 5000).map(function(w){ return { id: s(w.id), a: pt(w.a), b: pt(w.b), thickness: num(w.thickness), exterior: !!w.exterior }; }),
    openings: arr(L.openings).slice(0, 5000).map(function(o){ return { id: s(o.id), wallId: s(o.wallId), t: num(o.t), width: num(o.width), height: num(o.height), sill: num(o.sill), type: o.type === 'window' ? 'window' : 'door', cased: !!o.cased }; }),
    rooms: arr(L.rooms).slice(0, 5000).map(function(r){ return { id: s(r.id), name: s(r.name).slice(0, 60), height: num(r.height), points: arr(r.points).slice(0, 400).map(pt) }; }) }; });
  var roofs = arr(P.roofs).slice(0, 40).map(function(r){ return { levelId: s(r.levelId), style: s(r.style).slice(0, 20), x: num(r.x), y: num(r.y), w: num(r.w), d: num(r.d), pitch: num(r.pitch), overhang: num(r.overhang), ridge: s(r.ridge).slice(0, 4) }; });
  var PL = {}; Object.keys((P.planLayers && typeof P.planLayers === 'object') ? P.planLayers : {}).forEach(function(d){
    if (!/^(S|M|P|E|FP|C|L)$/.test(d)) return; var src = P.planLayers[d]; if (!src || !Array.isArray(src.items)) return;
    PL[d] = { items: src.items.slice(0, 20000).map(function(it){ return { type: s(it.type).slice(0, 20), x: num(it.x), y: num(it.y), w: num(it.w), h: num(it.h), r: num(it.r), a: pt(it.a), b: pt(it.b), level: it.level === 'roof' ? 'roof' : num(it.level),
      pts: Array.isArray(it.pts) ? it.pts.slice(0, 200).map(function(q){ return [num(q && q[0]), num(q && q[1])]; }) : undefined, tag: s(it.tag).slice(0, 24) }; }) };
  });
  var fg = P.planLayers && P.planLayers.frame && P.planLayers.frame.grid;   /* + PBSHELL: the column grid (labels + positions) for the bubbles */
  if (fg && Array.isArray(fg.xs) && Array.isArray(fg.ys)) PL.frame = { grid: { xs: fg.xs.slice(0, 80).map(function(g){ return { label: s(g.label).slice(0, 6), x: num(g.x), loose: !!g.loose }; }), ys: fg.ys.slice(0, 80).map(function(g){ return { label: s(g.label).slice(0, 6), y: num(g.y), loose: !!g.loose }; }) } };
  if (P.planLayers && P.planLayers.levelMap && typeof P.planLayers.levelMap === 'object') { PL.levelMap = {}; Object.keys(P.planLayers.levelMap).slice(0, 60).forEach(function(k){ PL.levelMap[k] = s(P.planLayers.levelMap[k]); }); }
  var callouts = arr(details && details.callouts).filter(function(c){ return c && c.placed && c.detail; }).slice(0, 2000).map(function(c){ return { id: s(c.id), num: s(c.num).slice(0, 4), target: s(c.target).slice(0, 12), kind: s(c.kind).slice(0, 12), sheet: s(c.sheet).slice(0, 12),
    detail: { num: s(c.detail.num).slice(0, 4), title: s(c.detail.title).slice(0, 90), sheet: s(c.detail.sheet).slice(0, 12) }, placed: { levelId: s(c.placed.levelId), levelIndex: num(c.placed.levelIndex), level: s(c.placed.level).slice(0, 40), x: num(c.placed.x), y: num(c.placed.y) } }; });
  var mk = arr(marks).filter(function(m){ return m && m.visibleToSubs === true && !m.archived; }).slice(0, 500).map(function(m){ return { id: s(m.id), kind: s(m.kind).slice(0, 10), layer: s(m.layer).slice(0, 20), text: s(m.text).slice(0, 500), geom: cleanGeom(m.geom) }; });
  return stripPrices({ note: SUB_NOTE, viewOnly: true, project: { id: 'sub', name: s(P.name).slice(0, 80), levels: levels, roofs: roofs, planLayers: PL }, details: { callouts: callouts, details: [] }, marks: mk });   /* + PBSHELL: no $ ever */
}

/* ── markups (staff-only, gc_model_marks_<job>): archived on delete, never purged ── */
var MARK_KINDS = ['note', 'draw', 'object', 'repair', 'finish'];
var FINISH_SURFACES = ['wall', 'floor', 'base', 'ceiling'];
var FINISH_TRADE = { wall: 'paint', floor: 'flooring', base: 'trim', ceiling: 'ceilings' };
var FINISH_NAME = { wall: 'Walls', floor: 'Floor', base: 'Base', ceiling: 'Ceiling' };
function cleanGeom(g){
  if (g == null) return null; var depth = 0;
  function walk(v){ if (++depth > 20000) return null; if (typeof v === 'number') return isFinite(v) ? Math.round(v * 1000) / 1000 : null; if (Array.isArray(v)) return v.slice(0, 4000).map(walk);
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).slice(0, 30).forEach(function(k){ if (/^[a-zA-Z0-9_]{1,24}$/.test(k)) o[k] = walk(v[k]); }); return o; } if (typeof v === 'string') return v.slice(0, 40); if (typeof v === 'boolean') return v; return null; }
  return walk(g);
}
var MK_SEQ = 0;
function cleanMark(m, who, now){
  if (!m || typeof m !== 'object') return null; var kind = MARK_KINDS.indexOf(m.kind) > -1 ? m.kind : null; if (!kind) return null;
  var o = { id: s(m.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || ('mk_' + Date.now().toString(36) + (MK_SEQ = (MK_SEQ + 1) % 1296).toString(36)), kind: kind, by: s(m.by) || s(who && who.email), byName: (!s(m.by) || low(m.by) === low(who && who.email) ? s(who && who.name) : s(m.byName)).slice(0, 80), at: s(m.at) || s(now), layer: s(m.layer).slice(0, 24) || ({ note: 'notes', draw: 'drawings', object: 'objects', repair: 'repairs', finish: 'finishes' })[kind],
    geom: cleanGeom(m.geom), text: s(m.text).slice(0, 2000), color: /^#[0-9a-fA-F]{3,8}$/.test(s(m.color)) ? s(m.color) : '', width: num(m.width), visibleToSubs: m.visibleToSubs === true };
  if (m.link && typeof m.link === 'object') o.link = { trade: s(m.link.trade).slice(0, 24), item: s(m.link.item).slice(0, 160), qty: num(m.link.qty), unit: s(m.link.unit).slice(0, 12), elementId: s(m.link.elementId).slice(0, 80) };
  if (kind === 'repair') { var r = m.repair || {}; o.repair = { type: s(r.type).slice(0, 60), severity: /^(low|medium|high|urgent)$/.test(s(r.severity)) ? s(r.severity) : 'medium', photos: arr(r.photos).slice(0, 12).map(function(p){ return s(p).slice(0, 400); }).filter(function(p){ return /^(https:\/\/|data:image\/(png|jpeg|webp);base64,|photo:|cc:|mkp:p[0-9a-z]{6,30}$)/.test(p) && p.length < 400; }) }; }
  if (kind === 'finish') {   /* 🎨 a finish chosen for one room surface (or one wall) — what it is + brand / where to find it; never a price */
    var f = m.finish || {}, tg = m.target || {}, surf = FINISH_SURFACES.indexOf(s(f.surface)) > -1 ? s(f.surface) : null; if (!surf || !s(f.option)) return null;
    var pf = f.prefill && typeof f.prefill === 'object' ? { option: s(f.prefill.option).slice(0, 40), label: s(f.prefill.label).slice(0, 120), conf: /^(blue|yellow)$/.test(s(f.prefill.conf)) ? s(f.prefill.conf) : '', from: s(f.prefill.from).slice(0, 120) } : null;
    o.finish = { surface: surf, option: s(f.option).replace(/[^a-z0-9-]/g, '').slice(0, 40), label: s(f.label).slice(0, 120), variant: s(f.variant).slice(0, 60), height: num(f.height) != null && num(f.height) > 0 && num(f.height) < 40 ? num(f.height) : null,
      brand: s(f.brand).slice(0, 120), model: s(f.model).slice(0, 160), color: s(f.color).slice(0, 80), where: arr(f.where).slice(0, 6).map(function(w){ return s(w).slice(0, 120); }).filter(Boolean), note: s(f.note).slice(0, 500), prefill: pf && pf.option ? pf : null, source: f.source === 'plans' ? 'plans' : 'staff' };
    o.target = { level: s(tg.level).slice(0, 40), levelName: s(tg.levelName).slice(0, 60), room: s(tg.room).slice(0, 60), roomName: s(tg.roomName).slice(0, 80), wall: s(tg.wall).slice(0, 60) };
    if (!o.target.room && !o.target.wall) return null;
  }
  if (m.archived && typeof m.archived === 'object') o.archived = { by: s(m.archived.by), at: s(m.archived.at) };
  return o;
}
/* drawn objects with a trade + item + qty feed the takeoff as method 'manual' (manual wins) */
function marksToManual(marks){
  var by = {};
  arr(marks).forEach(function(m){ if (!m || m.archived || m.kind !== 'object' || !m.link || !s(m.link.trade) || num(m.link.qty) == null) return;
    (by[m.link.trade] = by[m.link.trade] || []).push({ id: 'mk_' + s(m.id), item: s(m.link.item) || 'Drawn object', qty: num(m.link.qty), unit: s(m.link.unit) || 'EA', method: 'manual', confidence: 'manual', ref: '3D markup', source: '3D object', manual: { by: s(m.by), at: s(m.at) } }); });
  return by;
}
/* 🎨 finishes staff chose in 3D → 🔎 Needs pricing lines (what it is, brand / model, where to find it, who chose it). Never a price, never a quantity. */
function finishPricing(marks){
  var out = [], seen = {};
  arr(marks).forEach(function(m){ if (!m || m.archived || m.kind !== 'finish' || !m.finish) return; var f = m.finish, tg = m.target || {};
    if (f.source === 'plans' && !f.where.length && !f.note) return;   /* confirmed as the plans say: the plans' own line covers it */
    var what = (f.label || f.option) + (f.variant ? ' — ' + f.variant : '') + (f.height ? ' (' + f.height + ' ft high)' : ''), where = (tg.roomName || 'room') + (tg.wall ? ' · one wall' : '') + (tg.levelName ? ' · ' + tg.levelName : '');
    var item = FINISH_NAME[f.surface] + ' finish — ' + what + ' — ' + where; if (seen[item]) return; seen[item] = 1;
    out.push({ item: item.slice(0, 200), trade: FINISH_TRADE[f.surface], specSection: '', brand: f.brand || 'brand not specified — basis of design needed', model: f.model, basisOfDesign: f.brand ? [f.brand, f.model].filter(Boolean).join(' ') : '', orEqual: false,
      description: [what, f.color ? 'color ' + f.color : '', f.note].filter(Boolean).join(' · ').slice(0, 300), qty: null, unit: '', refs: '3D finish picker', whereToFind: f.where.map(function(w){ return { type: 'supplier', name: w, source: 'staff choice' }; }),
      status: 'new', assignedTo: '', stated: false, chosenBy: s(m.byName) || 'GrayCo staff', mark: s(m.id), needsInfo: f.option === 'tile-wall' && !f.height ? 'wainscot height not set' : '' }); });
  return out;
}
/* patch AUTOP8: the written scope of a takeoff — what the plans call for, trade by trade, with the quantities that were read (a blank stays
   "needs info") and what is still to be confirmed. Never a price, never labor. → { trades: [{ k, name, lines: [{ desc, qty, unit, ref }] }], ask, text } */
function scopeOf(r){
  var full = wallsSafe(r); r = provenOnly(r);   /* patch WALLSTOP2: the text (copied, sent to Scopes) has proven amounts only; .show = the number a person sees on the page, marked */
  var T = (r && r.trades) || {}, out = { trades: [], ask: [], text: '' };
  Object.keys(T).forEach(function(k){
    var seen = {}, L = [];
    arr(T[k] && T[k].items).forEach(function(i, at){
      if (!i || i.info || !s(i.item)) return;
      var see = i.waits ? +arr(full.trades[k].items)[at].qty : i.qty == null ? null : +i.qty;
      var ex = ['size', 'finishLabel', 'finish', 'brand', 'note'].map(function(f){ return s(i[f]); }).filter(function(v, x, a){ return v && a.indexOf(v) === x && low(s(i.item)).indexOf(low(v)) < 0; });
      var d = s(i.item) + (ex.length ? ' (' + ex.join(', ') + ')' : ''), q = i.qty == null || i.qty === '' ? null : +i.qty, id = low(d + '|' + s(i.unit));
      if (seen[id]) { if (q != null && seen[id].qty != null) seen[id].qty = r1(seen[id].qty + q); else if (q == null) { seen[id].qty = null; }
        if (i.waits || seen[id].waits) { seen[id].waits = true; seen[id].show = seen[id].see == null || see == null ? null : r1(seen[id].see + see); } seen[id].see = seen[id].see == null || see == null ? null : r1(seen[id].see + see);
        if (s(i.ref) && seen[id].ref.indexOf(s(i.ref)) < 0) seen[id].ref += (seen[id].ref ? ', ' : '') + s(i.ref); return; }
      seen[id] = { desc: noPriceText(d), qty: q, unit: s(i.unit), ref: s(i.ref) }; if (i.measure && q == null) seen[id].measure = true;
      seen[id].see = see;
      if (i.waits) { seen[id].waits = true; seen[id].show = see; } L.push(seen[id]);
    });
    L.forEach(function(l){ delete l.see; });
    if (L.length) out.trades.push({ k: k, name: TRADE_NAME[k] || k.charAt(0).toUpperCase() + k.slice(1), lines: L });
  });
  var asked = {}; arr(r && r.questions).forEach(function(q){ var x = noPriceText(s(q && q.text)); if (x && !asked[low(x)]) { asked[low(x)] = 1; out.ask.push(x + (s(q.sheet) ? ' (' + s(q.sheet) + ')' : '')); } });
  out.text = out.trades.map(function(t){ return t.name.toUpperCase() + '\n' + t.lines.map(function(l){ return '• ' + l.desc + ' — ' + (l.qty == null ? l.waits ? 'quantity: not proven, measure first' : l.measure ? 'quantity: needs measuring (the walls are not sure)' : 'quantity: needs info' : l.qty.toLocaleString('en-US') + (l.unit ? ' ' + l.unit : '')) + (l.ref ? ' [' + l.ref + ']' : ''); }).join('\n'); }).join('\n\n')
    + (out.ask.length ? '\n\nTO CONFIRM\n' + out.ask.map(function(x){ return '• ' + x; }).join('\n') : '');
  return out;
}
/* the "Test plans" sandbox: one per person, never a project, never on a portal */
function sandboxId(email){ var h = 5381, t = low(email); for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return 'sandbox_' + (h >>> 0).toString(36); }
function isSandbox(jobId){ return /^sandbox_[a-z0-9]+$/.test(s(jobId)); }
return { tradeVer: tradeVer, pickSig: pickSig, openPicks: openPicks, carryPicks: carryPicks, PRICE_KEYS: PRICE_KEYS, tradeTotal: tradeTotal, WALLS_MEASURE: WALLS_MEASURE, WALLS_OLD: WALLS_OLD, wallLine: wallLine, offWalls: offWalls, within1: within1, wallsState: wallsState, wallsTyped: wallsTyped, wallNote: wallNote, wallsSafe: wallsSafe, NOT_PROVEN: NOT_PROVEN, NOT_COUNTED: NOT_COUNTED, notProvenOf: notProvenOf, OLD_SRC: OLD_SRC, OLD_EST: OLD_EST, OLD_PO: OLD_PO, twoWays: twoWays, unproven: unproven, lineNote: lineNote, openLines: openLines, provenOnly: provenOnly, waitLines: waitLines, npNow: npNow, planRead: planRead, estOld: estOld, oldEstimates: oldEstimates, SCOPEBOOK_KEY: 'gc_autotakeoff_scopebook', PRICE_HIST_KEY: PRICE_HIST_KEY, tradeTotal: tradeTotal, approveSuggested: approveSuggested, carryApprovedPrices: carryApprovedPrices, addPriceHistory: addPriceHistory, GAPS_KEY: GAPS_KEY, PROMOTED_KEY: PROMOTED_KEY, mergeGaps: mergeGaps, promote: promote, gapsMarkdown: gapsMarkdown, PREFIX: PREFIX, MARKS_PREFIX: MARKS_PREFIX, LIBRARY_KEY: LIBRARY_KEY, QUEUE_KEY: QUEUE_KEY, keyMarks: keyMarks, priorityOf: priorityOf, scopeOf: scopeOf, autoRunWanted: autoRunWanted, enqueue: enqueue, nextQueued: nextQueued,
  serverMay: serverMay, pageMay: pageMay, prelimEstimate: prelimEstimate, estimate3d: estimate3d, targetOk: targetOk, SUPPLIER_NOTICE: SUPPLIER_NOTICE, SUPPLIER_ACK: SUPPLIER_ACK, supplierView: supplierView, subShareOf: subShareOf, subMay: subMay, SUB_NOTE: SUB_NOTE, subModelView: subModelView,
  MARK_KINDS: MARK_KINDS, FINISH_SURFACES: FINISH_SURFACES, finishPricing: finishPricing, cleanMark: cleanMark, cleanGeom: cleanGeom, marksToManual: marksToManual, sandboxId: sandboxId, isSandbox: isSandbox,
   MODEL_PREFIX: MODEL_PREFIX, key3d: key3d, viewUrl: viewUrl, ACC_KEY: ACC_KEY, RULES_KEY: RULES_KEY, FIELDS: FIELDS, key: key, cleanId: cleanId, isInternalKey: isInternalKey, stripInternal: stripInternal,
  canSeePrices: canSeePrices, stripPrices: stripPrices, noPriceText: noPriceText, customerPricesOf: customerPricesOf,
  canRead: canRead, canRun: canRun, canApprove: canApprove, canEditRules: canEditRules, isEstimator: isEstimator, matSig: matSig, keepManual: keepManual, sameLine: sameLine, gate: gate, WAYS_OUT: WAYS_OUT, listSig: listSig,
  tradeOfLine: tradeOfLine, unit: unit, purchasesOf: purchasesOf, accuracyFor: accuracyFor, accuracyScore: accuracyScore, TRADE_NAME: TRADE_NAME };
});
