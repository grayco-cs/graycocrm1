/* designprice-client.js — patch DESIGNPRICE: the small part a customer's design page loads (the website Design Studio; later the plan builder's customer page).
   window.GCDesignPrice — the plug-in the page asks while it draws its choices. It holds what the server answered last, so a choice shows its mark at once and
   nothing waits; when the design or the budget changes it asks again, quietly, a moment later. No price is in this file. Contract: docs/DESIGN-PRICING.md
     mark(choiceId)   '$', '$$', '$$$' or ''          set(part)   { mark, count }          a part or a choice never has more than that (owner 12/24: "only the 3 $")
     whole()                   'under' | 'within' | 'over' for the whole design, against the range shown; null until the number is confirmed. card() says it
     label(choiceId, budget)   always null: only for older pages, it still takes the budget
     text(choiceId)            the line to show for a choice: its $ mark, "No change in price" or "We'll price this for you". A choice or a part NEVER has dollars (owner 12/24)
     total([choiceIds])        { low, high, left } or null (null until the name and number are confirmed)      textTotal()   the same as a line
     range(choiceId)           { mark } or null, for a page that asks this way
     ask()                     'Confirm your number to see the budget' until it is confirmed (or that today's many questions are used up), else ''
     appliances()              { title, names, mark, text, note } or null: what the customer buys, never in total(). text ('About … to …'), low, high, checked and
                               levels { g, b, x: { low, high } } only once confirmed
     open()                    false until there is a price to show: the page then shows no budget box and no $ mark of its own either
     card()                    a ready element: the whole range with its note, and the box "Appliances you buy" beside it. Put it where the page shows the total
     swaps()                   [{ from, to }] one level down, the largest saving first, when the whole design is over budget
     design({ space, style, picks, layout, sizes, plan })   budget({ low, high })   pass(text)   on(fn) → called when something new is known */
(function (W) {
'use strict';
if (!W || W.GCDesignPrice) return;
var me = (function () { try { return new URL(W.document.currentScript.src).origin; } catch (e) { return ''; } })(), D = {}, A = null, FOR = '', T = 0, FNS = [], BUSY = false, WAIT = 0, KEEP = {}, NOTE = 'Typical budget range. Some projects cost more or less. Not a quote.';
function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function num(v) { if (typeof v === 'number') return isFinite(v) && v > 0 ? v : null; v = String(v == null ? '' : v).replace(/[$,\s]/g, ''); var m = /^(\d+(?:\.\d+)?)(k)?$/i.exec(v); return m ? (parseFloat(m[1]) * (m[2] ? 1000 : 1)) || null : null; }
/* "20000", "20k", "15k to 25k", { low, high } → { low, high } or null */
function bud(b) { if (b == null || b === '') return null; if (typeof b === 'object') { var l = num(b.low), h = num(b.high); if (!l && !h) return null; l = l || h; h = h || l; return l <= h ? { low: l, high: h } : { low: h, high: l }; } var p = String(b).split(/\s*(?:-|–|—|to)\s*/i).map(num); return p.length > 1 && p[0] && p[1] ? bud({ low: p[0], high: p[1] }) : p[0] ? { low: p[0], high: p[0] } : null; }
function body() { var b = { space: D.space, style: D.style, picks: (D.picks || []).map(function (p) { return p && p.id || p; }), layout: Object.assign({}, D.layout, D.sizes ? { sizes: D.sizes } : {}) }; if (D.plan) b = { plan: D.plan }; if (D.budget) b.budget = D.budget; if (D.pass) b.pass = D.pass; return b; }
function tell() { FNS.forEach(function (f) { try { f(); } catch (e) {} }); }
/* after a change: soon, once, and never two at a time. This runs on the visitor's own taps, not on a clock */
function soon() { clearTimeout(T); T = setTimeout(ask, 180); }
function ask() {
  if (!D.space && !D.plan) return; var q = JSON.stringify(body()); if (q === FOR && A) return; if (own(KEEP, q)) { A = KEEP[q]; FOR = q; return tell(); } if (BUSY) { WAIT = 1; return; } BUSY = true;
  W.fetch((W.GC_DESIGN_API || me) + '/.netlify/functions/design-price', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: q, credentials: 'omit', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) { BUSY = false; if (j && j.ok) { A = j; FOR = q; if (Object.keys(KEEP).length > 40) KEEP = {}; if (!j.late) KEEP[q] = j; tell(); } if (WAIT) { WAIT = 0; soon(); } });
}
var SAME = 'No change in price', LATER = "We'll price this for you"; function usd(n) { return '$' + Number(n).toLocaleString('en-US'); }
/* false while no price at all is ready to show: then this file says nothing, and the page leaves out its own words about money too */
function open() { return !!A && !A.off; }
function ch(id) { return A && own(A.choices, id) ? A.choices[id] : null; }
/* the whole range, and beside it what they buy themselves. Before the number is confirmed: only the names and the $ mark. Nothing to say: an empty element that takes no room */
function card() {
  var D1 = W.document, el = function (n, t, c) { var e = D1.createElement(n); if (t) e.textContent = t; if (c) e.style.cssText = c; return e; }, q = 'margin:4px 0 0;font-size:14px;line-height:1.45;opacity:.78', big = 'display:block;font-size:26px;line-height:1.2;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums', bx = 'flex:1 1 280px;min-width:0;box-sizing:border-box;border:1px solid rgba(60,55,45,.22);border-radius:12px;padding:16px 18px', o = el('div', '', 'display:flex;flex-wrap:wrap;gap:12px;align-items:stretch;text-align:left'), t = X.total(), a = X.appliances(), cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }, list = a && a.names.length > 1 ? a.names.slice(0, -1).join(', ') + ' and ' + a.names[a.names.length - 1] : a && a.names[0] || '', m; o.className = 'gc-price-card';
  if (t || X.ask() || D.pass && open()) { m = el('div', '', bx); m.className = 'gc-price-whole'; m.appendChild(el('div', 'Your whole design', 'font-weight:600')); m.appendChild(!t && X.ask() ? el('p', X.ask() + (/\.$/.test(X.ask()) ? '' : '.'), 'margin:6px 0 0;line-height:1.45') : el('strong', t ? 'About ' + usd(t.low) + ' to ' + usd(t.high) : LATER, big)); if (t && X.whole()) { var w1 = el('span', X.words[X.whole()], 'display:inline-block;margin-top:8px;padding:3px 11px;border:1px solid currentColor;border-radius:999px;font-size:14px;font-weight:600'); w1.className = 'gc-price-word'; m.appendChild(w1); } if (!X.ask() && X.without()) m.appendChild(el('p', X.without() + '.', q)); if (!X.ask()) m.appendChild(el('p', NOTE, q)); o.appendChild(m); }
  if (a) { m = el('div', '', bx + ';background:rgba(120,105,70,.07)'); m.className = 'gc-price-appliances'; m.appendChild(el('div', a.title + (a.low ? '' : a.mark ? ': ' + a.mark : ''), 'font-weight:600')); if (a.low) { m.appendChild(el('strong', a.text, big)); m.appendChild(el('p', cap(list) + '. ' + a.note, q));
      var g = el('dl', '', 'display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:12px 0 0;font-size:14px;font-variant-numeric:tabular-nums'), L = a.levels || {}; [['g', 'Good'], ['b', 'Better'], ['x', 'Best']].forEach(function (z) { var y = L[z[0]]; if (!y) return; g.appendChild(el('dt', z[1], 'margin:0;font-weight:600')); g.appendChild(el('dd', usd(y.low) + ' to ' + usd(y.high), 'margin:0')); }); if (g.children.length > 2) m.appendChild(g); }
    else m.appendChild(el('p', cap(list) + '. ' + a.note, q)); o.appendChild(m); }
  if (!o.children.length) o.style.display = 'none'; return o;
}
var X = W.GCDesignPrice = {
  note: NOTE, words: { under: 'Under budget', within: 'Within budget', over: 'Over budget' },
  design: function (d) { d = d || {}; if (d.space !== D.space) A = null; ['space', 'style', 'picks', 'layout', 'sizes', 'plan'].forEach(function (k) { if (own(d, k)) D[k] = d[k]; }); soon(); return X; },
  budget: function (b) { D.budget = bud(b); soon(); return D.budget; }, pass: function (p) { D.pass = String(p || ''); soon(); return X; },
  label: function (id, b) { if (b !== undefined && JSON.stringify(bud(b)) !== JSON.stringify(D.budget || null)) { D.budget = bud(b); soon(); } return null; },
  range: function (id) { var c = ch(id); return c && c.mark ? { mark: c.mark } : null; } /* only the mark: a part has no dollars */, unit: function (id) { var c = ch(id); return c && c.say || ''; }, mark: function (id) { var c = ch(id); return c && c.mark || ''; },
  total: function () { return A && A.total ? { low: A.total.low, high: A.total.high, left: A.left || 0 } : null; }, left: function () { return A ? A.left : null; }, /* the words themselves, so every page says the same */
  text: function (id) { var c = ch(id); if (!open()) return ''; return c && c.mark ? c.mark + (c.say ? ', ' + c.say.charAt(0).toLowerCase() + c.say.slice(1) : '') : c && c.say || LATER; },
  appliances: function () { var a = A && A.appliances; return a ? Object.assign({ title: 'Appliances you buy', text: a.low ? 'About ' + usd(a.low) + ' to ' + usd(a.high) : '', note: a.low ? 'Typical store prices' + (a.checked ? ', checked ' + a.checked : '') + '. Not in our range.' : 'You choose and buy these yourself. We connect them.' }, a) : null; }, card: card,
  /* the range comes only when every part of the design has a confirmed price; what is outside it (the appliances) is said next to it */
  textTotal: function () { var t = X.total(); if (!open()) return ''; if (!t) return X.ask() || (D.pass ? LATER : ''); return usd(t.low) + ' to ' + usd(t.high) + (A.note ? '. ' + A.note + '.' : ''); }, ask: function () { return A && A.ask || ''; }, without: function () { return A && A.note || ''; },
  open: open, whole: function () { return A && A.label || null; }, set: function (p) { return A && own(A.sets, p) ? A.sets[p] : null; },
  swaps: function () { return A && A.swaps || []; }, ready: function () { return !!A; }, on: function (f) { FNS.push(f); return function () { FNS = FNS.filter(function (x) { return x !== f; }); }; }, now: ask, read: bud
};
})(window);
