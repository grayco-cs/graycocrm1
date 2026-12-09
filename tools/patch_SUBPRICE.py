#!/usr/bin/env python3
"""patch SUBPRICE (owner 12/9: "On the sub portal I want a description for these companies to describe what they do when they sign up, if they
can add prices for what they do, and they also can update their profiles with pricing.") — the CRM side. Idempotent.

  · loads /subprice-core.js (the same rules the server and the bid site use) after /invite-fit.js
  · <script id="gc-patch-subprice">: on a sub's / vendor's page (Subs, Vendors) under the 🔗 Portal account box — "What they do" and their
    price list (each row "updated <date>", "Prices last updated <date>"); a "💲 N prices" chip under the name; next to
    "↻ Bring in portal subs" a "💲 Sub prices" switch that opens (in the page, no popup) a search + trade filter + "has prices" list with
    the lowest / median price per unit for that trade across subs.
    Staff by ROLE only — Owners / executives, the office, estimators, PMs (never a name); a superintendent / field seat sees nothing.
    The prices come from the sub portal through the Subs sync (rec.portal.description / prices). Nothing here writes, nothing is filled
    into an estimate, and sub-typed text is escaped.
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
src = open(P, encoding='utf-8').read()
orig = src

TAG = '<script src="subprice-core.js"></script>   <!-- patch SUBPRICE: what a sub does + their prices (the server and the bid site use the same file) -->'
ANCHOR = '<script src="invite-fit.js"></script>'
if TAG not in src:
    i = src.index(ANCHOR)
    j = src.index('\n', i)
    src = src[:j + 1] + TAG + '\n' + src[j + 1:]

BLOCK = r'''<script id="gc-patch-subprice">
/* patch SUBPRICE (owner 12/9) — a sub's / supplier's own description and prices from the sub portal, on their CRM record (rec.portal, brought
   in by the Subs sync). Staff by ROLE only: Owners / executives, the office, estimators, PMs. Never shown to a customer or another sub;
   never filled into an estimate. Sub-typed text is escaped. Read only.
   window._gcSubPriceCrm = { may(), box(rec), chip(rec), panel(), list(), state() } */
(function(W){
'use strict';
if (W._gcSubPriceCrm) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return (v == null ? '' : String(v)).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function SPC(){ return W._gcSubPrice || null; }
function warn(e){ try { console.warn('[GC SUBPRICE]', e && e.message || e); } catch (x) {} }
function day(v){ var d = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return d; } }
function usd(n){ var c = SPC(); return c ? c.usd(n) : '$' + n; }
var OK_POS = /^(owner|executive|office.*|estimator|senior_estimator|pm|senior_pm|apm|insurance_pm|senior_insurance_pm|project_manager)$/;
/* by role, never a name */
function may(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {}
  var t = '';
  try { var p = W.GC && typeof W.GC.position === 'function' ? W.GC.position() : null; if (p) { if (OK_POS.test(low(p.id)) || OK_POS.test(low(p.preset))) return true; t += ' ' + s(p.acts_as) + ' ' + s(p.title); } } catch (e) {}
  try { var m = W._gcMeNow; t += ' ' + (typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m && m.role)); } catch (e) {}
  var c = SPC(); return !!(c && c.mayFromText(t));
}
var CSS = '.gcsp-box{border:1px solid #cbd5e1;border-left:4px solid #b45309;border-radius:8px;padding:10px 12px;margin-top:12px;background:#fffdf7;color:#1f2937;font:12.5px/1.45 Inter,Arial,sans-serif}'
  + '.gcsp-box h4{margin:0 0 6px;font-size:13px}.gcsp-m{color:#64748b;font-size:11.5px}.gcsp-desc{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0 8px}'
  + '.gcsp-box table,.gcsp-pan table{width:100%;border-collapse:collapse;margin-top:6px;table-layout:fixed}.gcsp-box td,.gcsp-box th,.gcsp-pan td,.gcsp-pan th{padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top;overflow-wrap:anywhere;font-size:12px}'
  + '.gcsp-box th,.gcsp-pan th{font-size:10px;text-transform:uppercase;color:#64748b}.gcsp-c{display:inline-block;border-radius:999px;padding:1px 7px;font:700 10px/1.5 Inter,Arial,sans-serif;background:#fef3c7;color:#92400e;white-space:nowrap}'
  + '.gcsp-btn{padding:5px 10px;border:1px solid #b45309;border-radius:7px;background:#fffbeb;color:#92400e;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px;margin-left:6px}'
  + '.gcsp-pan{display:block;margin-top:8px;max-width:980px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 12px;font:12.5px/1.45 Inter,Arial,sans-serif;color:#1f2937;white-space:normal}'
  + '.gcsp-pan input,.gcsp-pan select{padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font:13px Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box}.gcsp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
  + '.gcsp-stat{display:inline-block;margin:3px 6px 3px 0;padding:3px 8px;border-radius:999px;background:#f1f5f9}';
function css(){ if (D.getElementById('gc-subprice-css')) return; var st = D.createElement('style'); st.id = 'gc-subprice-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
css();
function rowsHtml(rows, sup){
  return '<table><thead><tr>' + (sup ? '' : '<th style="width:20%">Trade</th>') + '<th style="width:' + (sup ? '40' : '30') + '%">' + (sup ? 'Material / product' : 'Item / work') + '</th><th style="width:20%">Price</th><th>Notes</th></tr></thead><tbody>'
    + rows.map(function(r, i){ return '<tr data-gcsp-line="' + i + '">' + (sup ? '' : '<td>' + esc(r.trade || '—') + '</td>') + '<td>' + esc(r.item) + '</td><td><b>' + (r.call ? 'Call for price' : esc(usd(r.price)) + ' / ' + esc(r.unit || 'each')) + '</b></td><td>' + esc(r.notes)
      + (r.updatedAt ? '<div class="gcsp-m">updated ' + esc(day(r.updatedAt)) + '</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
}
/* the sub's page: under the 🔗 Portal account box */
function box(w){
  try {
    var P = w && w.portal; if (!P || !may()) return '';
    var rows = arr(P.prices), d = s(P.description), sup = P.role === 'supplier';
    if (!d && !rows.length && typeof P.deliveryFee !== 'number' && typeof P.minOrder !== 'number') return '';
    return '<div class="gcsp-box" data-gcsp-detail="' + esc(w.id) + '"><h4>💲 What they do &amp; their prices <span class="gcsp-m">(from their portal profile · staff only — never shown to customers or other subs)</span></h4>'
      + (d ? '<div class="gcsp-desc" data-gcsp-desc>' + esc(d) + '</div>' : '<div class="gcsp-m">No description yet.</div>')
      + (rows.length ? '<div class="gcsp-m" data-gcsp-last>Prices last updated ' + esc(day(P.pricesUpdatedAt) || '—') + ' · ' + rows.length + ' price' + (rows.length === 1 ? '' : 's') + '</div>' + rowsHtml(rows, sup) : '<div class="gcsp-m">No prices yet.</div>')
      + (typeof P.deliveryFee === 'number' || typeof P.minOrder === 'number' ? '<div style="margin-top:6px">' + (typeof P.deliveryFee === 'number' ? 'Delivery fee: <b>' + esc(usd(P.deliveryFee)) + '</b> ' : '') + (typeof P.minOrder === 'number' ? 'Minimum order: <b>' + esc(usd(P.minOrder)) + '</b>' : '') + '</div>' : '')
      + '<div class="gcsp-m" style="margin-top:6px">A reference only — never put into an estimate by itself.</div></div>';
  } catch (e) { warn(e); return ''; }
}
function chip(w){ try { var n = arr(w && w.portal && w.portal.prices).length; return n && may() ? '<span class="gcsp-c" data-gcsp-chip="' + esc(w.id) + '" title="Their prices from the sub portal (staff only)">💲 ' + n + ' price' + (n === 1 ? '' : 's') + '</span>' : ''; } catch (e) { return ''; } }
/* every CRM sub / vendor with a portal description or prices */
function list(){ return arr(W._crm && W._crm.vendors).filter(function(r){ return r && r.portal && (s(r.portal.description) || arr(r.portal.prices).length) && !r.archived && !r.mergedInto; }); }
var UI = { open: false, q: '', trade: '', has: true };
function results(){
  var c = SPC(); if (!c) return '';
  var L = list(), q = low(UI.q), t = UI.trade;
  var hit = L.filter(function(r){ var P = r.portal, rows = arr(P.prices);
    if (UI.has && !rows.length) return false;
    if (t && !(rows.some(function(x){ return c.tradeHit(x.trade, t); }) || arr(r.trades).concat(s(r.trade).split(/\s*,\s*/)).some(function(x){ return c.tradeHit(x, t); }))) return false;
    if (q && [r.name, r.company, r.trade, P.description].concat(rows.map(function(x){ return x.item + ' ' + x.trade + ' ' + x.notes; })).join(' ').toLowerCase().indexOf(q) < 0) return false;
    return true; });
  var st = t ? c.stats(L.map(function(r){ return { id: r.id, company: s(r.name || r.company), prices: r.portal.prices }; }), t) : [];
  return (t ? '<div data-gcsp-stats style="margin:8px 0"><b>Across subs — ' + esc(t) + ':</b> ' + (st.length ? st.map(function(g){ return '<span class="gcsp-stat" data-gcsp-stat="' + esc(g.unit) + '">per ' + esc(g.unit) + ': lowest <b>' + esc(usd(g.low)) + '</b> (' + esc(g.lowCompany) + ') · median <b>' + esc(usd(g.median)) + '</b> · ' + g.n + ' price' + (g.n === 1 ? '' : 's') + ', ' + g.subs + ' sub' + (g.subs === 1 ? '' : 's') + '</span>'; }).join('') : '<span class="gcsp-m">No prices for this trade yet.</span>') + '</div>' : '')
    + (hit.length ? hit.slice(0, 80).map(function(r){ var P = r.portal, rows = arr(P.prices).filter(function(x){ return !t || c.tradeHit(x.trade, t); });
        return '<div data-gcsp-sub="' + esc(r.id) + '" style="border-top:1px solid #e2e8f0;padding:6px 0"><b>' + esc(r.name || r.company) + '</b> <span class="gcsp-m">' + esc(s(r.trade)) + (P.pricesUpdatedAt ? ' · prices updated ' + esc(day(P.pricesUpdatedAt)) : '') + '</span>'
          + (s(P.description) ? '<div class="gcsp-desc">' + esc(P.description) + '</div>' : '') + (rows.length ? rowsHtml(rows, P.role === 'supplier') : '') + '</div>'; }).join('') : '<div class="gcsp-m" data-gcsp-none>None match.</div>');
}
function panel(){
  var c = SPC(); if (!c) return '';
  var trades = c.tradesOf(list().map(function(r){ return { prices: r.portal.prices }; }));
  return '<div class="gcsp-pan" data-gcsp-panel><div class="gcsp-row"><b>💲 Sub prices</b> <span class="gcsp-m">from the subs\' own portal profiles · staff only</span></div>'
    + '<div class="gcsp-row" style="margin-top:6px"><input data-gcsp-q placeholder="Search company, item, notes…" value="' + esc(UI.q) + '" style="flex:2 1 200px">'
    + '<select data-gcsp-trade style="flex:1 1 160px"><option value="">All trades</option>' + trades.map(function(t){ return '<option' + (t === UI.trade ? ' selected' : '') + ' value="' + esc(t) + '">' + esc(t) + '</option>'; }).join('') + '</select>'
    + '<label><input type="checkbox" data-gcsp-has' + (UI.has ? ' checked' : '') + '> Has prices</label></div><div data-gcsp-res>' + results() + '</div></div>';
}
function button(){ try { if (!may()) return ''; return '<span data-gcsp-wrap style="display:inline-block;vertical-align:top"><button type="button" class="gcsp-btn" data-gcsp-toggle aria-expanded="' + UI.open + '">💲 Sub prices' + (UI.open ? ' ▴' : ' ▾') + '</button>' + (UI.open ? panel() : '') + '</span>'; } catch (e) { warn(e); return ''; } }
function repaint(all){ [].forEach.call(D.querySelectorAll(all ? '[data-gcsp-wrap]' : '[data-gcsp-res]'), function(n){ if (all) { var t = D.createElement('span'); t.innerHTML = button(); n.innerHTML = t.firstChild ? t.firstChild.innerHTML : ''; } else n.innerHTML = results(); }); }
D.addEventListener('click', function(ev){ var t = ev.target; if (!t || !t.closest) return; if (t.closest('[data-gcsp-toggle]')) { ev.preventDefault(); UI.open = !UI.open; repaint(true); } }, false);
D.addEventListener('input', function(ev){ var t = ev.target; if (!t || !t.matches) return; if (t.matches('[data-gcsp-q]')) { UI.q = t.value; repaint(false); } }, false);
D.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.matches) return; if (t.matches('[data-gcsp-trade]')) { UI.trade = t.value; repaint(false); } else if (t.matches('[data-gcsp-has]')) { UI.has = !!t.checked; repaint(false); } }, false);
/* onto the Subs / Vendors page: the portal account box, the name chips, the button row (patch PORTALSUBS hosts) */
function hook(){
  var PS = W._gcPortalSub; if (!PS || PS.__gcsp) return !!(PS && PS.__gcsp);
  var d0 = PS.detail, c0 = PS.chips, b0 = PS.button;
  PS.detail = function(w){ return (d0 ? d0.apply(this, arguments) : '') + box(w); };
  PS.chips = function(w){ var h = c0 ? c0.apply(this, arguments) : '', x = chip(w); if (!x) return h; return h ? h.replace(/<\/div>\s*$/, x + '</div>') : '<div class="gcps-chips">' + x + '</div>'; };
  PS.button = function(){ return (b0 ? b0.apply(this, arguments) : '') + button(); };
  PS.__gcsp = true; return true;
}
(function start(n){ if (hook() || n > 60) return; try { (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ start(n + 1); }, 500); } catch (e) {} })(0);
W._gcSubPriceCrm = { may: may, box: box, chip: chip, panel: panel, button: button, list: list, results: results, state: function(){ return Object.assign({}, UI); } };
try { console.log('[GC] patch SUBPRICE: sub descriptions + prices on the sub\'s page (staff by role) — _gcSubPriceCrm.state()'); } catch (e) {}
})(window);
</script>
'''
if 'id="gc-patch-subprice"' not in src:
    a = src.index('<script id="gc-patch-subacct">')
    src = src[:a] + BLOCK + src[a:]

if src != orig:
    open(P, 'w', encoding='utf-8').write(src)
    print('patch SUBPRICE: applied')
else:
    print('patch SUBPRICE: already applied')
