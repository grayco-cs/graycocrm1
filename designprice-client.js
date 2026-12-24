/* designprice-client.js — patch DESIGNPRICE: the small part a customer's design page loads (the website Design Studio; later the plan builder's customer page).
   window.GCDesignPrice — the plug-in the page asks while it draws its choices. It holds what the server answered last, so a choice shows its label at once and
   nothing waits; when the design or the budget changes it asks again, quietly, a moment later. No price is in this file. Contract: docs/DESIGN-PRICING.md
     label(choiceId, budget)   'under' | 'within' | 'over' | null          range(choiceId)   { low, high, unit, mark } or null (say "We'll price this for you")
     total([choiceIds])        { low, high, left } or null (null until the name and number are confirmed)      set(part)   { low, high, mark, label, count }
     text(choiceId)            the line to show: the range with its unit, "No change in price" or "We'll price this for you"      textTotal()   the same for the whole design
     fits(choiceId)            true / false / null (not known)             swaps()   [{ from, to }] one level down, the largest saving first
     design({ space, style, picks, layout, sizes, plan })   budget({ low, high })   item(part, { low, high })   pass(text)   on(fn) → called when something new is known */
(function (W) {
'use strict';
if (!W || W.GCDesignPrice) return;
var me = (function () { try { return new URL(W.document.currentScript.src).origin; } catch (e) { return ''; } })(), D = { items: {} }, A = null, FOR = '', T = 0, FNS = [], BUSY = false, WAIT = 0, KEEP = {}, NOTE = 'Typical budget range. Some projects cost more or less. Not a quote.';
function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function num(v) { if (typeof v === 'number') return isFinite(v) && v > 0 ? v : null; v = String(v == null ? '' : v).replace(/[$,\s]/g, ''); var m = /^(\d+(?:\.\d+)?)(k)?$/i.exec(v); return m ? (parseFloat(m[1]) * (m[2] ? 1000 : 1)) || null : null; }
/* "20000", "20k", "15k to 25k", { low, high } → { low, high } or null */
function bud(b) { if (b == null || b === '') return null; if (typeof b === 'object') { var l = num(b.low), h = num(b.high); if (!l && !h) return null; l = l || h; h = h || l; return l <= h ? { low: l, high: h } : { low: h, high: l }; } var p = String(b).split(/\s*(?:-|–|—|to)\s*/i).map(num); return p.length > 1 && p[0] && p[1] ? bud({ low: p[0], high: p[1] }) : p[0] ? { low: p[0], high: p[0] } : null; }
function body() { var b = { space: D.space, style: D.style, picks: (D.picks || []).map(function (p) { return p && p.id || p; }), layout: Object.assign({}, D.layout, D.sizes ? { sizes: D.sizes } : {}) }; if (D.plan) b = { plan: D.plan }; if (D.budget) b.budget = D.budget; if (Object.keys(D.items).length) b.items = D.items; if (D.pass) b.pass = D.pass; return b; }
function tell() { FNS.forEach(function (f) { try { f(); } catch (e) {} }); }
/* after a change: soon, once, and never two at a time. This runs on the visitor's own taps, not on a clock */
function soon() { clearTimeout(T); T = setTimeout(ask, 180); }
function ask() {
  if (!D.space && !D.plan) return; var q = JSON.stringify(body()); if (q === FOR && A) return; if (own(KEEP, q)) { A = KEEP[q]; FOR = q; return tell(); } if (BUSY) { WAIT = 1; return; } BUSY = true;
  W.fetch((W.GC_DESIGN_API || me) + '/.netlify/functions/design-price', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: q, credentials: 'omit', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) { BUSY = false; if (j && j.ok) { A = j; FOR = q; if (Object.keys(KEEP).length > 40) KEEP = {}; KEEP[q] = j; tell(); } if (WAIT) { WAIT = 0; soon(); } });
}
var SAME = 'No change in price', LATER = "We'll price this for you"; function usd(n) { return '$' + Number(n).toLocaleString('en-US'); }
function ch(id) { return A && own(A.choices, id) ? A.choices[id] : null; }
var X = W.GCDesignPrice = {
  note: NOTE, words: { under: 'Under budget', within: 'Within budget', over: 'Over budget' },
  design: function (d) { d = d || {}; if (d.space !== D.space) A = null; ['space', 'style', 'picks', 'layout', 'sizes', 'plan'].forEach(function (k) { if (own(d, k)) D[k] = d[k]; }); soon(); return X; },
  budget: function (b) { D.budget = bud(b); soon(); return D.budget; }, item: function (part, b) { b = bud(b); if (b) D.items[part] = b; else delete D.items[part]; soon(); return b; }, pass: function (p) { D.pass = String(p || ''); soon(); return X; },
  label: function (id, b) { if (b !== undefined && JSON.stringify(bud(b)) !== JSON.stringify(D.budget || null)) { D.budget = bud(b); soon(); return null; } var c = ch(id); return c && c.label || null; },
  range: function (id) { var c = ch(id); return c && c.low != null ? { low: c.low, high: c.high, unit: c.unit, mark: c.mark || '' } : null; },
  unit: function (id) { var c = ch(id); return c && c.low == null ? c.unit || '' : ''; }, mark: function (id) { var c = ch(id); return c && c.mark || ''; },
  total: function () { return A && A.total ? { low: A.total.low, high: A.total.high, left: A.left || 0 } : null; }, left: function () { return A ? A.left : null; }, /* the words themselves, so every page says the same */
  text: function (id) { var c = ch(id); if (!A) return ''; if (c && c.low != null) return usd(c.low) + ' to ' + usd(c.high) + (c.unit ? ' ' + c.unit : ''); return c && c.unit ? c.unit : LATER; },
  /* the range comes only when every part of the design has a confirmed price; what is outside it (the appliances) is said next to it */
  textTotal: function () { var t = X.total(); if (!A) return ''; if (!t) return D.pass ? LATER : ''; return usd(t.low) + ' to ' + usd(t.high) + (A.note ? '. ' + A.note + '.' : ''); }, without: function () { return A && A.note || ''; },
  whole: function () { return A && A.label || null; }, set: function (p) { return A && own(A.sets, p) ? A.sets[p] : null; },
  fits: function (id) { var l = X.label(id); return l ? l !== 'over' : null; }, swaps: function () { return A && A.swaps || []; }, ready: function () { return !!A; }, on: function (f) { FNS.push(f); return function () { FNS = FNS.filter(function (x) { return x !== f; }); }; }, now: ask, read: bud
};
})(window);
