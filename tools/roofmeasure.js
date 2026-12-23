/* ROOFMEASURE (owner 12/7): "Roof estimate from the address — type the address, the CRM pulls the roof measurements, and the Roofing
   estimate fills itself in with your prices and your labor."
   • 📐 Estimate Builder: a "🏠 Roof from address" strip above the lines. "🏠 Measure roof from address" sends ONLY the estimate's address
     (ej-address) to netlify/functions/solar-lookup.js { action:'roof' } — the RoofScout Google Solar lookup, server-side, kept per address in
     gc_kv (gc_roofm_<hash>) so the same address is never paid for twice. The card shows: roof area (sq ft and squares), each facet's pitch,
     the predominant pitch, the imagery date and quality, all marked "approx." with the source. Ridge / hip / valley / eave / rake lengths are
     NOT in that data: they are never made up — the card has boxes to type them from the site. Waste %: the default comes from the builder's
     settings (settings.roofWaste { simple, moderate, complex }, default 10 / 12 / 15 %, admins change it on the card) by the roof's
     complexity (number of facets: ≤ 4 simple, ≤ 10 moderate, more complex); shown and editable.
   • "Fill roofing estimate" adds one line per roofing part (shingles, underlayment, starter, ridge cap, drip edge, ice & water, nails, ridge
     vent, tear-off / disposal, labor per square) from the CRM's OWN price list: the builder's Rate Book (rates, gc_rates_v3 — where the
     owner's labor per square lives) and its Price Log (matLog: the Products tab / supplier prices). Each row on the card shows the item picked
     (changeable), how much one unit covers (read from the item: "per square", "10sq", "33.3sf", "120lf", "10ft", "36in x 75ft" …; editable),
     and the quantity. PRICES AND LABOR ARE NEVER INVENTED: an item with no price, or a part with no item in the price list, is added as
     "❓ … — price needed" at cost 0 (out of the total, counted on the card and by the builder's "need pricing" banner); a part whose length or
     coverage is unknown is added as "❓ … — length needed / quantity needed" at cost 0 (its list price is named in the line, not used). Earlier roof lines on the estimate are replaced.
     The ❓ comes off by itself once the line has a price and a quantity.
   • Nothing is sent: the lines carry roofm { reviewed:false } and patch ESTFLOW does not put the estimate in the customer's portal until the
     estimator presses "✔ I reviewed the roof lines" (and no ❓ line is left).
   • A job page (desk) with an address: a small "🏠 Roof from address" card — measure, then "📐 Start a roofing estimate" opens the builder on
     the job with the card ready. Phone (GrayCo Field job page): the simple card + button (area, squares, pitch); the estimate is filled on
     the desktop (the measurement is kept, so it is not paid for again).
   • Who: estimators, PMs, admins / the owner — by role (the staff record's role, patch PORTALTPL roleOf), never by name. No pop-up dialogs. No timers that reach the
     cloud (a 2 s check of this page's own screen only; the lookup runs when a person presses the button).
   API: window._gcRoofMeasure = { measure(addr), plan(meas, opts, pool), pool(), fill(meas, opts), tidy(), reviewed(), coverage(item, kind),
        allowed(), state() } */
(function(){
'use strict';
if (window.__GC_ROOFMEASURE__) return; window.__GC_ROOFMEASURE__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function fmt(n, d){ return (+n || 0).toLocaleString('en-US', { maximumFractionDigits: d == null ? 0 : d }); }
function warn(e){ try { console.warn('[GC ROOFMEASURE]', e && e.message || e); } catch (x) {} }
function normAddr(a){ return low(a).replace(/[^a-z0-9#]+/g, ' ').replace(/\s+/g, ' ').trim(); }
var FN = '/.netlify/functions/solar-lookup';
var ROLES = ['admin', 'owner', 'pm', 'estimator'];
var WASTE0 = { simple: 10, moderate: 12, complex: 15 };
var S = { byAddr: {}, busy: '', cur: null, curAddr: '', opts: null, msg: '', fills: [], pending: null, calls: 0, jobOpen: {} };

/* ── who (by role) ── */
function roleOfU(u){   /* the same words as patch PORTALTPL roleOf / _lib/notifyprefs.js */
  try { if (W._gcEstTpl && W._gcEstTpl.roleOf) return W._gcEstTpl.roleOf(u); } catch (e) {}
  u = u || {}; var t = [u.role, u.title, u.profile].map(s).join(' ');
  if (low(u.payType) === 'owner' || /^owner/i.test(s(u.role))) return 'owner';
  if (/^admin/i.test(s(u.role))) return 'admin';
  if (/estimat/i.test(t)) return 'estimator';
  if (/office|admin\s*assist|reception/i.test(t)) return 'office';
  if (/project\s*manager|\bpm\b|\bapm\b|superintendent/i.test(t)) return 'pm';
  return 'other';
}
function myRole(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return 'admin'; } catch (e) {}
  var m = ''; try { m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = m ? arr((W._crm || {}).users).filter(function(x){ return low(x.email) === m && x.active !== false; })[0] : null;
  return u ? roleOfU(u) : '';
}
function allowed(){ try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {} return ROLES.indexOf(myRole()) >= 0; }
function isAdmin(){ var r = myRole(); return r === 'admin' || r === 'owner'; }
function phone(){ try { return Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999) <= 600; } catch (e) { return false; } }

/* ── the builder (its own globals) ── */
function bReady(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) && typeof rates !== 'undefined' && !!D.getElementById('est-lines'); } catch (e) { return false; } }
function bLines(){ try { return typeof lines !== 'undefined' && Array.isArray(lines) ? lines : null; } catch (e) { return null; } }
function bSettings(){ try { return typeof settings !== 'undefined' && settings ? settings : null; } catch (e) { return null; } }
function wasteDefaults(){ var st = bSettings(), w = st && st.roofWaste; var o = {}; Object.keys(WASTE0).forEach(function(k){ var v = w && w[k]; o[k] = v != null && v !== '' && isFinite(+v) && +v >= 0 && +v <= 50 ? +v : WASTE0[k]; }); return o; }
function complexity(meas){ var n = meas && meas.facets ? meas.facets.length : (meas && meas.segments) || 0; return n <= 4 ? 'simple' : n <= 10 ? 'moderate' : 'complex'; }

/* ── the CRM's own price list: Rate Book (rates) + Price Log (matLog: products / supplier prices) ── */
var ROOFY = /roof|shingle|drip\s*edge|ice\s*(&|and|\+)?\s*water|underlay|felt|starter|ridge|hip\s*(&|and|\/)|valley|tear[\s-]*off|disposal|dumpster/i;
function pool(){
  var out = [], seen = {};
  var add = function(r, src){
    if (!r) return; var d = s(r.desc || r.name || r.item); if (!d) return;
    if (!(/roof/i.test(s(r.cat)) || ROOFY.test(d))) return;
    var k = src + ':' + low(d) + '|' + low(r.unit); if (seen[k]) return; seen[k] = 1;
    out.push({ key: k, desc: d, cost: num(r.cost != null ? r.cost : (r.uc != null ? r.uc : r.price)), unit: s(r.unit || r.uom), cat: s(r.cat) || 'Roofing', type: s(r.type) || 'material', supplier: s(r.supplier), src: src });
  };
  try { if (typeof rates !== 'undefined') arr(rates).forEach(function(r){ add(r, 'rb'); }); } catch (e) {}
  try { if (typeof matLog !== 'undefined') arr(matLog).forEach(function(r){ add(r, 'pl'); }); } catch (e) {}
  return out;
}

/* how much one unit of an item covers — read from the item itself, never assumed. kind 'area' → squares, 'len' → linear feet */
function coverage(it, kind){
  var u = low(it && it.unit), d = low(it && it.desc), m;
  if (kind === 'area') {
    if (/(^|\b|per\s*)(sq|sqs|square|squares)$/.test(u.replace(/^per\s+/, '')) || /per\s*square\b(?!\s*f)/.test(u)) return { per: 1, how: 'per square' };
    if (/\b(sf|sq\s*ft|sqft|square\s*f(oo|ee)t)\b/.test(u)) return { per: 0.01, how: 'per sq ft' };
    if ((m = /(\d+(?:\.\d+)?)\s*(?:sq\.?\s*ft|sqft|sf)\b/.exec(d))) return { per: +m[1] / 100, how: m[1] + ' sq ft each' };
    if ((m = /(\d+(?:\.\d+)?)\s*(?:sq|squares?)\b(?!\s*f)/.exec(d))) return { per: +m[1], how: m[1] + ' sq each' };
    if ((m = /(\d+(?:\.\d+)?)\s*(in|"|ft|')?\s*x\s*(\d+(?:\.\d+)?)\s*(ft|'|lf)?\b/.exec(d)) && (m[2] || m[4])) { var w = +m[1]; if (m[2] === 'in' || m[2] === '"') w = w / 12; var a = w * +m[3]; if (a > 0) return { per: a / 100, how: fmt(a) + ' sq ft each' }; }
    return null;
  }
  if (/(^|\s|per\s*)(lf|lin\.?\s*ft|linear\s*f(oo|ee)t|ft|foot|feet)$/.test(u) || /per\s*(lf|ft|foot|linear)/.test(u)) return { per: 1, how: 'per LF' };
  if ((m = /(\d+(?:\.\d+)?)\s*(?:lf|ft|foot|feet|')(?![a-z])/.exec(d))) return { per: +m[1], how: m[1] + ' LF each' };
  if ((m = /(\d+(?:\.\d+)?)\s*(in|")?\s*x\s*(\d+(?:\.\d+)?)\b/.exec(d)) && (m[2] || +m[1] >= 18)) return { per: +m[3], how: m[3] + ' LF each' };
  return null;
}

/* the roofing parts: what each one is measured by, and which price-list items fit it */
var PARTS = [
  { k: 'shingles', label: 'Shingles', basis: 'sqw', rx: /shingle|roof(ing)?\s*material/i, not: /ridge|hip|starter|\bcap\b|metal|tpo|nail|vent/i, mat: true },
  { k: 'underlayment', label: 'Underlayment', basis: 'sqw', rx: /underlay|felt/i, not: /labor/i, mat: true },
  { k: 'starter', label: 'Starter strip', basis: 'eaveRake', rx: /starter/i, mat: true },
  { k: 'ridgecap', label: 'Ridge cap', basis: 'ridgeHip', rx: /ridge\s*cap|hip\s*(&|and|\/)\s*ridge|ridge\s*(&|and|\/)\s*hip/i, not: /vent|metal/i, mat: true },
  { k: 'drip', label: 'Drip edge', basis: 'eaveRake', rx: /drip\s*edge/i, mat: true },
  { k: 'icewater', label: 'Ice & water shield', basis: 'eaveValley', rx: /ice\s*(&|and|\+)?\s*water/i, mat: true },
  { k: 'nails', label: 'Roofing nails', basis: 'sqw', rx: /nail/i, need: /roof|coil/i, mat: true },
  { k: 'vents', label: 'Ridge vent', basis: 'ridge', rx: /ridge\s*vent/i, mat: true },
  { k: 'tearoff', label: 'Tear-off & disposal', basis: 'sq', rx: /tear[\s-]*off|disposal/i, not: /install|extra\s*layer/i },
  { k: 'labor', label: 'Roofing labor (per square)', basis: 'sq', rx: /labor|install/i, need: /roof/i, not: /tpo|metal|sheet|extra\s*layer|gutter|new\s*construction|skylight/i, labor: true }
];
var BASIS = { sqw: ['area', 'squares + waste'], sq: ['area', 'squares'], eaveRake: ['len', 'eaves + rakes'], ridgeHip: ['len', 'ridges + hips'], eaveValley: ['len', 'eaves + valleys'], ridge: ['len', 'ridges'] };
function candidates(part, P){
  return P.filter(function(it){
    var t = it.desc + ' ' + it.cat;
    if (!part.rx.test(it.desc)) return false;
    if (part.not && part.not.test(it.desc)) return false;
    if (part.need && !part.need.test(t)) return false;
    if (part.labor && !/labor|sub/i.test(it.type)) return false;
    if (part.mat && /labor/i.test(it.type)) return false;
    return true;
  }).map(function(it){ var c = coverage(it, BASIS[part.basis][0]); return { it: it, cov: c, score: (it.cost > 0 ? 4 : 0) + (c ? 4 : 0) + (it.src === 'rb' ? 2 : 0) + (/roof/i.test(it.cat) ? 1 : 0) }; })
    .sort(function(a, b){ return b.score - a.score; });
}
function basisValue(part, meas, o){
  var area = num(meas && meas.areaSqft), w = num(o.wastePct), L = o.lengths || {};
  var len = function(){ var t = 0; for (var i = 0; i < arguments.length; i++) { var v = L[arguments[i]]; if (v === '' || v == null || !isFinite(+v)) return null; t += +v; } return t; };
  switch (part.basis) {
    case 'sqw': return area > 0 ? area * (1 + w / 100) / 100 : null;
    case 'sq': return area > 0 ? area / 100 : null;
    case 'eaveRake': return len('eave', 'rake');
    case 'ridgeHip': return len('ridge', 'hip');
    case 'eaveValley': return len('eave', 'valley');
    case 'ridge': return len('ridge');
  }
  return null;
}
function r1up(v){ return Math.ceil(v * 10 - 1e-9) / 10; }
function qtyFor(b, per, kind){
  if (b == null || !(per > 0)) return null;
  if (per === 1) return kind === 'len' ? Math.ceil(b - 1e-9) : r1up(b);
  if (per <= 0.0100001) return Math.ceil(b * 100 - 1e-9);
  return Math.ceil(b / per - 1e-9);
}
/* the plan: one row per part — pure (tests call it) */
function plan(meas, o, P){
  o = o || {}; P = P || pool();
  var picks = o.picks || {}, on = o.on || {}, covIn = o.cover || {};
  var pickOf = function(part, C){ if (picks[part.k] === '') return null; var p = picks[part.k] ? C.filter(function(c){ return c.it.key === picks[part.k]; })[0] : null; return p || C[0] || null; };
  var lab = pickOf(PARTS[PARTS.length - 1], candidates(PARTS[PARTS.length - 1], P)), tearInLabor = !!(lab && /tear/i.test(lab.it.desc));
  return PARTS.map(function(part){
    var C = candidates(part, P), pick = pickOf(part, C);
    var kind = BASIS[part.basis][0], b = basisValue(part, meas, o), cov = pick ? pick.cov : null;
    if (pick && covIn[part.k] != null && covIn[part.k] !== '' && +covIn[part.k] > 0) cov = { per: +covIn[part.k], how: covIn[part.k] + (kind === 'area' ? ' sq each (typed)' : ' LF each (typed)') };
    var qty = pick ? qtyFor(b, cov && cov.per, kind) : (b == null ? null : (kind === 'len' ? Math.ceil(b - 1e-9) : r1up(b)));
    var price = pick && pick.it.cost > 0 ? pick.it.cost : 0;
    var need = b == null ? (kind === 'len' ? 'length' : 'area') : !pick ? 'item' : !cov ? 'coverage' : !(price > 0) ? 'price' : '';
    var dflt = !(part.k === 'tearoff' && tearInLabor);   /* the labor item already says tear-off (e.g. "tear off + install") → no second tear-off line */
    return { k: part.k, label: part.label, kind: kind, basisLabel: BASIS[part.basis][1], basis: b, item: pick ? pick.it : null, choices: C.map(function(c){ return c.it; }), cov: cov, qty: qty, price: price,
      unit: pick ? (pick.it.unit || (kind === 'area' ? 'SQ' : 'LF')) : (kind === 'area' ? 'SQ' : 'LF'), need: need, on: on[part.k] == null ? dflt : !!on[part.k], labor: !!part.labor };
  });
}
function total(rows){ return rows.filter(function(r){ return r.on && r.qty > 0 && r.price > 0; }).reduce(function(t, r){ return t + r.qty * r.price; }, 0); }

/* ── the lookup (only the address is sent) ── */
function measure(addr){
  addr = s(addr); var k = normAddr(addr);
  if (k.length < 6) return Promise.resolve({ ok: false, msg: 'Type the full street address first.' });
  if (S.byAddr[k]) return Promise.resolve(S.byAddr[k]);
  S.calls++;
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'roof', address: addr }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { __s: 0 }; })
    .then(function(j){
      var res;
      if (j.__s === 200 && j.found && num(j.areaSqft) > 0) res = { ok: true, meas: j };
      else if (j.__s === 200 && j.why === 'no-address') res = { ok: false, msg: 'The map lookup could not find this address — check it, or measure on site.' };
      else if (j.__s === 200) res = { ok: false, nodata: true, msg: 'No satellite roof data for this address — measure on site.' };
      else if (j.code === 'not-connected') res = { ok: false, msg: 'No satellite roof data: roof measuring is not switched on yet (an admin adds the Google Solar key) — measure on site.' };
      else if (j.code === 'limit') res = { ok: false, msg: s(j.error) + ' Measure on site.' };
      else res = { ok: false, retry: true, msg: (j.__s === 0 ? 'No connection.' : s(j.error) || 'The roof lookup did not answer.') + ' Try again, or measure on site.' };
      if (!res.retry) S.byAddr[k] = res;
      return res;
    });
}

/* ── putting the lines in the builder ── */
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function linesFor(rows, meas, o){
  var at = new Date().toISOString(), src = 'Google Solar satellite data' + (meas && meas.imageryDate ? ', imagery ' + meas.imageryDate : '') + ' — approx.';
  return rows.filter(function(r){ return r.on; }).map(function(r){
    var it = r.item, q = r.qty, d, cost = r.price, need = '';
    if (!it) { d = r.label; need = r.need === 'length' || r.need === 'area' ? 'length' : 'price'; cost = 0; }
    else { d = it.desc; if (r.need === 'length' || r.need === 'area') need = 'length'; else if (r.need === 'coverage') need = 'qty'; else if (r.need === 'price') need = 'price'; }
    if (q == null) q = 0;
    /* a line whose quantity is not known yet is added at cost 0 (out of the total) — its list price is named, not used */
    var listed = it && it.cost > 0 ? ' (' + money(it.cost) + (it.unit ? ' ' + it.unit : '') + ' in your list)' : '';
    if (need === 'length' || need === 'qty') cost = 0;
    var tail = need === 'price' ? ' — price needed' + (it ? '' : ' (no item in your price list)') : need === 'length' ? ' — length needed: measure on site' + listed : need === 'qty' ? ' — quantity needed (how much one covers?)' + listed : '';
    var note = r.basis == null ? '' : (r.kind === 'area' ? fmt(r.basis, 2) + ' sq (' + r.basisLabel + (r.k === 'shingles' || r.k === 'underlayment' || r.k === 'nails' ? ', ' + num(o.wastePct) + '% waste' : '') + ')' : fmt(r.basis) + ' LF (' + r.basisLabel + ')') + (r.cov ? ' ÷ ' + r.cov.how : '');
    var L = { id: 'roofm_' + r.k + '_' + uid(), desc: (need ? '❓ ' : '') + d + tail, cost: cost, qty: q, cat: 'Roofing', type: it ? (it.type || 'material') : (r.labor || r.k === 'tearoff' ? 'labor' : 'material'), mult: 'type', supplier: it ? it.supplier : '',
      unit: r.unit, calcNote: (note ? note + ' · ' : '') + src,
      roofm: { part: r.k, item: it ? it.desc : '', need: need, approx: true, source: 'Google Solar', at: at, reviewed: false } };
    if (need === 'price') L.unpriced = true;
    return L;
  });
}
function fill(meas, o){
  var L = bLines(); if (!L) return { ok: false, why: 'Open the 📐 Estimate Builder first.' };
  o = o || S.opts || defaults(meas);
  var rows = plan(meas, o), add = linesFor(rows, meas, o);
  var before = L.length; for (var i = L.length - 1; i >= 0; i--) if (L[i] && L[i].roofm) L.splice(i, 1);
  var replaced = before - L.length;
  add.forEach(function(x){ L.push(x); });
  try { if (typeof openSlots !== 'undefined' && openSlots[activeSlot]) openSlots[activeSlot].lines = L; } catch (e) {}
  try { if (typeof W.renderLines === 'function') W.renderLines(); else if (typeof renderLines === 'function') renderLines(); } catch (e) { warn(e); }
  try { if (typeof W.renderSummary === 'function') W.renderSummary(); else if (typeof renderSummary === 'function') renderSummary(); } catch (e) { warn(e); }
  try { if (typeof saveSlotState === 'function') saveSlotState(); } catch (e) {}
  try { if (typeof _gcSaveSlots === 'function') _gcSaveSlots(); } catch (e) {}
  try { if (typeof _gcAutoSaveEstimateLiveDebounced === 'function') _gcAutoSaveEstimateLiveDebounced(); } catch (e) {}
  var r = { ok: true, added: add.length, replaced: replaced, price: add.filter(function(x){ return x.roofm.need === 'price'; }).length, qty: add.filter(function(x){ return x.roofm.need === 'length' || x.roofm.need === 'qty'; }).length, total: total(rows) };
  S.fills.push({ at: Date.now(), added: r.added, price: r.price, qty: r.qty });
  return r;
}
/* the ❓ comes off a roof line once it has a price and a quantity */
function tidy(){
  var L = bLines(); if (!L) return 0; var n = 0;
  L.forEach(function(l){
    if (!l || !l.roofm || !l.roofm.need) return;
    if (num(l.cost) > 0 && num(l.qty) > 0) {
      l.desc = s(l.desc).replace(/^❓\s*/, '').replace(/\s+—\s+(price needed|length needed: measure on site|quantity needed \(how much one covers\?\))[\s\S]*$/, '');
      l.roofm.need = ''; delete l.unpriced; n++;
    }
  });
  if (n) { try { if (typeof W.renderLines === 'function') W.renderLines(); } catch (e) {} try { if (typeof W.renderSummary === 'function') W.renderSummary(); } catch (e) {} try { if (typeof saveSlotState === 'function') saveSlotState(); } catch (e) {} }
  return n;
}
function reviewed(){
  var L = bLines(); if (!L) return 0; var n = 0;
  L.forEach(function(l){ if (l && l.roofm && !l.roofm.reviewed) { l.roofm.reviewed = true; l.roofm.reviewedAt = new Date().toISOString(); l.roofm.reviewedRole = myRole(); n++; } });
  if (n) { try { if (typeof saveSlotState === 'function') saveSlotState(); } catch (e) {} try { if (typeof _gcSaveSlots === 'function') _gcSaveSlots(); } catch (e) {} try { if (typeof _gcAutoSaveEstimateLiveDebounced === 'function') _gcAutoSaveEstimateLiveDebounced(); } catch (e) {} }
  return n;
}
function roofLines(){ var L = bLines() || []; return L.filter(function(l){ return l && l.roofm; }); }

/* ── the card ── */
function defaults(meas){ var cx = complexity(meas), wd = wasteDefaults(); var picks = {}; try { picks = JSON.parse(localStorage.getItem('gc_roofm_picks_v1') || '{}') || {}; } catch (e) {} return { complexity: cx, wastePct: wd[cx], lengths: { ridge: '', hip: '', valley: '', eave: '', rake: '' }, picks: picks, on: {}, cover: {} }; }
function css(){
  if (D.getElementById('gc-roofm-css')) return;
  var st = D.createElement('style'); st.id = 'gc-roofm-css';
  st.textContent = '.gcrm{box-sizing:border-box;max-width:100%;margin:8px 0 10px;padding:10px 12px;border:1px solid #e5e7eb;border-left:4px solid #b45309;border-radius:10px;background:#fff;color:#111827;font:13px Inter,-apple-system,Arial,sans-serif}' +
    '.gcrm h4{margin:0;font-size:14px;flex:1 1 auto}.gcrm .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gcrm .m{color:#4b5563;font-size:12px;overflow-wrap:anywhere}.gcrm .warn{color:#92400e;font-weight:600}' +
    '.gcrm button{min-height:34px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:600 12.5px Inter,Arial,sans-serif;padding:5px 10px;cursor:pointer;touch-action:manipulation}' +
    '.gcrm button.pri{background:#b45309;border-color:#b45309;color:#fff}.gcrm button:disabled{opacity:.6;cursor:default}' +
    '.gcrm .stats{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0}.gcrm .stats b{font-size:15px}.gcrm .chips{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.gcrm .chip{background:#f3f4f6;border-radius:999px;padding:2px 8px;font-size:11.5px}' +
    '.gcrm .lens{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.gcrm .lens label{display:flex;flex-direction:column;font-size:11px;color:#4b5563}.gcrm input,.gcrm select{font:13px Inter,Arial,sans-serif;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;background:#fff;color:#111827;max-width:100%;box-sizing:border-box}' +
    '.gcrm .lens input{width:84px}.gcrm table{width:100%;border-collapse:collapse;margin-top:6px}.gcrm td,.gcrm th{padding:4px 5px;border-top:1px solid #f1f5f9;text-align:left;vertical-align:middle;font-size:12px}.gcrm th{color:#6b7280;font-weight:600}' +
    '.gcrm td select{width:100%;min-width:140px}.gcrm td input.cv{width:70px}.gcrm .need{color:#b45309;font-weight:600}.gcrm .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center}' +
    '@media (max-width:700px){.gcrm table,.gcrm tbody,.gcrm tr,.gcrm td{display:block;width:100%}.gcrm thead{display:none}.gcrm tr{border-top:1px solid #e5e7eb;padding:4px 0}.gcrm td{border:0;padding:2px 0}}';
  D.head.appendChild(st);
}
function statsHtml(m){
  var sq = num(m.areaSqft) / 100;
  var facets = arr(m.facets);
  return '<div class="stats"><span>Roof area ≈ <b>' + fmt(m.areaSqft) + ' sq ft</b></span><span><b>' + fmt(sq, 1) + '</b> squares</span>' +
    '<span>Predominant pitch <b>' + (m.pitch == null ? '—' : m.pitch ? m.pitch + '/12' : 'flat') + '</b></span><span>' + (facets.length || m.segments || 0) + ' facets</span></div>' +
    (facets.length ? '<div class="chips">' + facets.slice(0, 24).map(function(f){ return '<span class="chip">' + fmt(f.areaSqft) + ' sq ft @ ' + (f.rise ? f.rise + '/12' : 'flat') + '</span>'; }).join('') + '</div>' : '') +
    '<div class="m">Source: Google Solar satellite data' + (m.imageryDate ? ' · imagery ' + esc(m.imageryDate) : '') + (m.imageryQuality ? ' (' + esc(low(m.imageryQuality)) + ' quality)' : '') + ' · <b>approx.</b> — check on site' + (m.cached ? ' · saved lookup (not paid again)' : '') + (m.matched ? ' · matched ' + esc(m.matched) : '') + '</div>';
}
function cardHtml(full){
  var o = S.opts, m = S.cur, addr = S.curAddr;
  var h = '<div class="top"><h4>🏠 Roof from address</h4>' + (m ? '' : '<button type="button" class="pri" data-rm="measure"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Measuring…' : '🏠 Measure roof from address') + '</button>') + '</div>';
  if (!m) return h + '<div class="m" data-rm-msg>' + esc(S.msg || (addr ? 'Address: ' + addr : 'Type the address in the estimate first.')) + '</div>';
  h += '<div class="m">' + esc(addr) + '</div>' + statsHtml(m);
  if (!full) return h + '<div class="m" data-rm-msg>' + esc(S.msg) + '</div>';
  var rows = plan(m, o), wd = wasteDefaults();
  h += '<div class="m" style="margin-top:6px"><b>Ridge / hip / valley / eave / rake</b> — not in the satellite data. Type them from the site (LF); parts that need them stay ❓ until you do.</div><div class="lens">' +
    ['ridge', 'hip', 'valley', 'eave', 'rake'].map(function(k){ return '<label>' + k.charAt(0).toUpperCase() + k.slice(1) + ' LF<input type="number" min="0" step="1" inputmode="numeric" data-rm-len="' + k + '" value="' + esc(o.lengths[k]) + '"></label>'; }).join('') + '</div>' +
    '<div class="lens"><label>Roof<select data-rm-cx>' + ['simple', 'moderate', 'complex'].map(function(c){ return '<option value="' + c + '"' + (o.complexity === c ? ' selected' : '') + '>' + c + ' (' + wd[c] + '%)</option>'; }).join('') + '</select></label>' +
    '<label>Waste %<input type="number" min="0" max="50" step="1" data-rm-waste value="' + esc(o.wastePct) + '"></label>' +
    (isAdmin() ? '<label>Default waste % simple / moderate / complex<span><input type="number" data-rm-wd="simple" value="' + wd.simple + '" style="width:54px"> <input type="number" data-rm-wd="moderate" value="' + wd.moderate + '" style="width:54px"> <input type="number" data-rm-wd="complex" value="' + wd.complex + '" style="width:54px"></span></label>' : '') + '</div>' +
    '<table><thead><tr><th></th><th>Part</th><th>Item from your price list</th><th>One covers</th><th>Qty</th><th>Price</th></tr></thead><tbody>' +
    rows.map(function(r){
      var sel = '<select data-rm-pick="' + r.k + '"><option value=""' + (r.item ? '' : ' selected') + '>' + (r.choices.length ? '— none —' : '— no item in your price list —') + '</option>' + r.choices.map(function(it){ return '<option value="' + esc(it.key) + '"' + (r.item && r.item.key === it.key ? ' selected' : '') + '>' + esc(it.desc) + (it.unit ? ' · ' + esc(it.unit) : '') + (it.cost > 0 ? ' · ' + money(it.cost) : ' · no price') + (it.src === 'rb' ? ' · Rate Book' : ' · Price list') + '</option>'; }).join('') + '</select>';
      var cv = r.item ? '<input class="cv" type="number" min="0" step="any" data-rm-cov="' + r.k + '" value="' + (r.cov ? esc(String(Math.round(r.cov.per * 1000) / 1000)) : '') + '" title="' + (r.kind === 'area' ? 'squares' : 'linear feet') + ' one unit covers"> ' + (r.kind === 'area' ? 'sq' : 'LF') : '';
      var q = r.qty == null ? '<span class="need">' + (r.need === 'length' ? 'length needed' : 'qty needed') + '</span>' : fmt(r.qty, 2) + ' ' + esc(r.unit);
      var pr = r.price > 0 ? money(r.price) : '<span class="need">— price needed</span>';
      return '<tr data-rm-row="' + r.k + '"><td><input type="checkbox" data-rm-on="' + r.k + '"' + (r.on ? ' checked' : '') + ' aria-label="Add ' + esc(r.label) + '"></td><td><b>' + esc(r.label) + '</b><div class="m">' + esc(r.basis == null ? r.basisLabel + ': —' : (r.kind === 'area' ? fmt(r.basis, 2) + ' sq' : fmt(r.basis) + ' LF') + ' (' + r.basisLabel + ')') + '</div></td><td>' + sel + '</td><td>' + cv + '</td><td data-rm-qty>' + q + '</td><td>' + pr + '</td></tr>';
    }).join('') + '</tbody></table>';
  var on = rows.filter(function(r){ return r.on; }), np = on.filter(function(r){ return !(r.price > 0); }).length, nq = on.filter(function(r){ return r.qty == null; }).length;
  h += '<div class="m" style="margin-top:6px">Priced parts ≈ <b>' + money(total(rows)) + '</b> (cost, before the builder\'s tax and margin)' + (np ? ' · <span class="warn">' + np + ' need a price — not in the total</span>' : '') + (nq ? ' · <span class="warn">' + nq + ' need a length / quantity</span>' : '') + '. Prices and labor come only from your Rate Book and price list.</div>';
  var rl = roofLines(), unrev = rl.filter(function(l){ return !l.roofm.reviewed; }).length;
  h += '<div class="acts"><button type="button" class="pri" data-rm="fill">' + (rl.length ? '↻ Fill again (replaces the roof lines)' : '➕ Fill roofing estimate') + '</button>' +
    (rl.length ? (unrev ? '<button type="button" data-rm="reviewed">✔ I reviewed the roof lines</button>' : '<span class="m">✔ Roof lines reviewed</span>') : '') + '</div>' +
    '<div class="m" data-rm-msg role="status">' + esc(S.msg) + '</div>';
  return h;
}
function paintBox(box, full){ var h = cardHtml(full); if (box.__h !== h) { box.__h = h; box.innerHTML = h; } }

/* ── events (one delegated listener; no pop-ups) ── */
function boxOf(t){ return t && t.closest ? t.closest('.gcrm') : null; }
function curAddrOf(box){ if (box && box.getAttribute('data-rm-pid')) { var p = proj(box.getAttribute('data-rm-pid')); return p ? jobAddr(p) : ''; } var a = D.getElementById('ej-address'); return a ? s(a.value) : ''; }
function repaintAll(){ Array.prototype.forEach.call(D.querySelectorAll('.gcrm'), function(b){ paintBox(b, b.getAttribute('data-rm-full') === '1'); }); }
function doMeasure(box){
  var addr = curAddrOf(box); S.curAddr = addr; S.cur = null; S.msg = '';
  if (normAddr(addr).length < 6) { S.msg = 'Type the full street address first' + (box && box.getAttribute('data-rm-pid') ? ' (on the job).' : ' (Address, at the top of the estimate).'); repaintAll(); return Promise.resolve(); }
  S.busy = addr; repaintAll();
  return measure(addr).then(function(r){
    S.busy = '';
    if (r.ok) { S.cur = r.meas; S.opts = defaults(r.meas); S.msg = ''; }
    else S.msg = r.msg;
    repaintAll();
  }, function(e){ S.busy = ''; S.msg = 'The roof lookup did not answer. Try again, or measure on site.'; warn(e); repaintAll(); });
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('.gcrm [data-rm]'); if (!b) return;
  var box = boxOf(b), a = b.getAttribute('data-rm');
  if (!allowed()) return;
  if (a === 'measure') { doMeasure(box); return; }
  if (a === 'fill') { var r = fill(S.cur, S.opts); S.msg = r.ok ? '➕ ' + r.added + ' roof line' + (r.added === 1 ? '' : 's') + ' added' + (r.replaced ? ' (replaced ' + r.replaced + ' earlier)' : '') + (r.price ? ' · ❓ ' + r.price + ' need a price (not in the total)' : '') + (r.qty ? ' · ❓ ' + r.qty + ' need a length / quantity' : '') + '. Review them, then press ✔ I reviewed the roof lines. Nothing was sent.' : r.why; repaintAll(); return; }
  if (a === 'reviewed') { var n = reviewed(); S.msg = n ? '✔ ' + n + ' roof line' + (n === 1 ? '' : 's') + ' marked reviewed.' : ''; repaintAll(); return; }
  if (a === 'startest') { var pid = box && box.getAttribute('data-rm-pid'); S.pending = { pid: pid, at: Date.now() }; try { if (W._gcEST3 && W._gcEST3.newEst) W._gcEST3.newEst(pid, { full: !(W._gcQuickEst && W._gcQuickEst.want()) }); } catch (x) { warn(x); } return; }   /* patch QELINES: the roof lines go into the full builder */
}, true);
function onField(e){
  var t = e.target; if (!t || !t.closest) return; var box = boxOf(t); if (!box || !S.opts) return;
  var o = S.opts, k;
  if ((k = t.getAttribute('data-rm-len'))) o.lengths[k] = t.value === '' ? '' : Math.max(0, num(t.value));
  else if (t.hasAttribute('data-rm-waste')) o.wastePct = Math.max(0, Math.min(50, num(t.value)));
  else if (t.hasAttribute('data-rm-cx')) { o.complexity = t.value; o.wastePct = wasteDefaults()[t.value]; }
  else if ((k = t.getAttribute('data-rm-pick')) != null) { o.picks[k] = t.value; delete o.cover[k]; try { localStorage.setItem('gc_roofm_picks_v1', JSON.stringify(o.picks)); } catch (x) {} }
  else if ((k = t.getAttribute('data-rm-cov'))) o.cover[k] = t.value;
  else if ((k = t.getAttribute('data-rm-on'))) o.on[k] = !!t.checked;
  else if ((k = t.getAttribute('data-rm-wd')) && isAdmin()) { var st = bSettings(); if (st) { st.roofWaste = Object.assign({}, wasteDefaults()); st.roofWaste[k] = Math.max(0, Math.min(50, num(t.value))); try { if (typeof saveSettingsDB === 'function') saveSettingsDB(); } catch (x) {} } }
  else return;
  repaintAll();
}
D.addEventListener('change', function(e){
  onField(e);
  try { var t = e.target; if (t && t.closest && t.closest('#est-lines') && roofLines().some(function(l){ return l.roofm.need; })) later(tidy, 0); } catch (x) {}
}, true);

/* ── where the card goes ── */
function C(){ return W._crm || {}; }
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || (W._gcOpenProject && s(W._gcOpenProject.id) === pid ? W._gcOpenProject : null); }
function jobAddr(p){ return [p.address, p.city, p.state, p.zip].map(s).filter(Boolean).filter(function(v, i, a){ return i === 0 || a[0].toLowerCase().indexOf(v.toLowerCase()) < 0; }).join(', '); }
function placeBuilder(){
  var wrap = D.getElementById('est-lines'), old = D.getElementById('gc-roofm-panel');
  if (!wrap || !allowed()) { if (old) old.remove(); return; }
  var addr = (D.getElementById('ej-address') || {}).value || '';
  if (s(addr) !== S.curAddr && !S.busy) { S.curAddr = s(addr); var hit = S.byAddr[normAddr(addr)]; S.cur = hit && hit.ok ? hit.meas : null; S.opts = S.cur ? defaults(S.cur) : null; S.msg = hit && !hit.ok ? hit.msg : ''; }
  css();
  var host = wrap.closest('.card') || wrap.parentNode; if (!host || !host.parentNode) return;
  if (!old) { old = D.createElement('div'); old.id = 'gc-roofm-panel'; old.className = 'gcrm'; old.setAttribute('data-gc-keep', '1'); old.setAttribute('data-rm-full', '1'); }
  if (old.nextElementSibling !== host) host.parentNode.insertBefore(old, host);
  if (D.activeElement && old.contains(D.activeElement) && D.activeElement.tagName !== 'BUTTON') return;   /* never redraw under someone typing */
  paintBox(old, true);
  if (S.pending && Date.now() - S.pending.at < 60000) { S.pending = null; try { old.scrollIntoView({ block: 'center' }); } catch (x) {} }
}
function shown(el){ return !!(el && el.offsetParent !== null); }
function openPid(){ try { var op = W._gcOpenProject; return op && op.id ? s(op.id) : ''; } catch (e) { return ''; } }
function placeJob(){
  try {
    var dash = D.getElementById('_gcJobDash'), pid = (dash && dash.getAttribute('data-gcef-pid')) || openPid();
    var head = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'), onJob = (dash && D.body.contains(dash)) || !!head;
    var p = pid && proj(pid), old = D.querySelector('section.gcrm[data-rm-pid]');
    if (!onJob || !p || !allowed() || !jobAddr(p) || shown(D.getElementById('est-lines'))) { if (old) old.remove(); return; }
    if (old && old.getAttribute('data-rm-pid') !== s(pid)) { old.remove(); old = null; }
    css();
    var addr = jobAddr(p);
    if (!old) { old = D.createElement('section'); old.className = 'gcrm'; old.setAttribute('data-rm-pid', s(pid)); old.setAttribute('data-gc-keep', '1'); }
    if (S.curAddr !== addr && !S.busy) { S.curAddr = addr; var hit = S.byAddr[normAddr(addr)]; S.cur = hit && hit.ok ? hit.meas : null; S.msg = hit && !hit.ok ? hit.msg : ''; }
    var pc = phone();
    var h = cardHtml(false) + (S.cur ? (pc ? '<div class="m">Fill the roofing estimate on the desktop (📐 Estimate Builder) — this measurement is kept, so it is not paid for again.</div>' : '<div class="acts"><button type="button" class="pri" data-rm="startest">📐 Start a roofing estimate</button></div>') : '');
    if (old.__h !== h) { old.__h = h; old.innerHTML = h; }
    if (dash && D.body.contains(dash)) { var body = dash.querySelector('.gcfp-body') || dash; if (old.parentNode !== body) body.appendChild(old); return; }
    if (!head || !head.parentNode) return;
    var ef = D.querySelector('section.gcef[data-gcef]'), after = ef && ef.parentNode === head.parentNode ? ef : (head.nextSibling && head.nextSibling.getAttribute && head.nextSibling.getAttribute('data-gcdu-host') ? head.nextSibling : head);
    if (old.parentNode !== head.parentNode || old.previousSibling !== after) head.parentNode.insertBefore(old, after.nextSibling);
  } catch (x) { warn(x); }
}
var J = { cardHtml: function(){ return cardHtml(false); } };
function tick(){ if (D.hidden) return; try { placeBuilder(); } catch (e) { warn(e); } try { placeJob(); } catch (e) { warn(e); } }
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { later(tick, 0); } catch (e) {} return r; }; })();
SI.call(W, tick, 2000); later(tick, 900);

W._gcRoofMeasure = { measure: measure, plan: plan, pool: pool, fill: fill, tidy: tidy, reviewed: reviewed, coverage: coverage, allowed: allowed, role: myRole, roofLines: roofLines, tick: tick, job: J,
  open: function(meas, addr){ S.cur = meas; S.curAddr = s(addr); S.opts = defaults(meas); tick(); }, opts: function(){ return S.opts; },
  state: function(){ return { calls: S.calls, cached: Object.keys(S.byAddr), cur: !!S.cur, addr: S.curAddr, msg: S.msg, fills: S.fills.slice(-5), busy: S.busy }; } };
try { console.log('[GC] 🏠 Roof from address → roofing estimate from your own prices (ROOFMEASURE) — _gcRoofMeasure.state()'); } catch (e) {}
})();
