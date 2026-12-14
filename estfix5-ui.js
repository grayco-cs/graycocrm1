/* patch ESTFIX5 — the Estimate Builder's 🤖 auto-estimate review: every line ✅ (priced from the books, quantity stated) or ⚠ (guessed /
   missing), so the owner only reviews the ⚠ lines. A line with no Rate Book price may carry a SUGGESTED sell price from the owner's own
   sent proposals (source + confidence); it is used only when staff press "Use it" (the line then takes that sell price as-is — no markup on
   top — and turns ✅). Staff only (the Estimate Builder); prices never leave the CRM. No dialogs, no timers, no cloud calls.
     window._gcEstFix5.preview(lines, host)  → renders the review list into host (the auto-estimate preview box)
     window._gcEstFix5.use(id)               → applies a line's suggestion (the staff approval) */
(function(W, D){
'use strict';
if (W._gcEstFix5) return;
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} }
var LAST = [];
function css(){
  if (D.getElementById('gc-ef5-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ef5-css';
  st.textContent = '.gc-ef5{margin-top:8px;border:1px solid var(--border,#d5d9dd);border-radius:10px;overflow:hidden;font-size:12.5px}.gc-ef5 .hd{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 10px;background:var(--bg2,#f6f7f8)}'
    + '.gc-ef5 .pill{border-radius:99px;padding:2px 9px;font-weight:700;font-size:11.5px}.gc-ef5 .ok{background:#e3f6e8;color:#17663a}.gc-ef5 .wn{background:#fff1dc;color:#8a4b00}'
    + '.gc-ef5 .ln{display:flex;gap:8px;align-items:flex-start;padding:7px 10px;border-top:1px solid var(--border,#e6e8ea)}.gc-ef5 .ln .mk{width:18px;flex:none}.gc-ef5 .ln .tx{flex:1;min-width:0;overflow-wrap:anywhere}'
    + '.gc-ef5 .why{color:var(--text2,#5b6168);font-size:11.5px}.gc-ef5 button{border:1px solid #c9ced3;background:#fff;border-radius:7px;padding:4px 10px;font:600 12px inherit;cursor:pointer;flex:none}'
    + '.gc-ef5 button:focus-visible{outline:2px solid #2a7a4b;outline-offset:2px}.gc-ef5 .done .tx{opacity:.85}';
  D.head.appendChild(st);
}
function preview(lines, host){
  LAST = arr(lines); if (!host) return '';
  css();
  var ok = LAST.filter(function(l){ return l.reviewMark === '✅'; }).length, wn = LAST.length - ok;
  var rows = LAST.slice().sort(function(a, b){ return (a.reviewMark === '✅') - (b.reviewMark === '✅'); }).map(function(l){
    var sg = l.suggested;
    return '<div class="ln' + (l.reviewMark === '✅' ? ' done' : '') + '" data-ef5="' + esc(l.id) + '"><span class="mk" aria-label="' + (l.reviewMark === '✅' ? 'sure' : 'check') + '">' + esc(l.reviewMark || '⚠') + '</span><div class="tx"><div>' + esc(s(l.desc).replace(/ — price needed$/, '')) + '</div>'
      + '<div class="why">' + esc(l.reviewWhy || '') + (sg && l.reviewMark !== '✅' ? ' · suggested ' + money(sg.amount) + (sg.mode === 'unit' ? ' (' + money(sg.unitPrice) + '/' + esc(l.unit) + ')' : ' lump sum') + ' — ' + esc(sg.source) + ' · confidence ' + esc(sg.confidence) + (sg.note ? ' · ' + esc(sg.note) : '') : '') + '</div></div>'
      + (sg && l.reviewMark !== '✅' ? '<button type="button" data-ef5-use="' + esc(l.id) + '">Use it</button>' : '') + '</div>';
  }).join('');
  var div = D.createElement('div'); div.className = 'gc-ef5';
  div.innerHTML = '<div class="hd"><span class="pill ok">✅ ' + ok + ' sure</span><span class="pill wn">⚠ ' + wn + ' to review</span><span class="why">Review only the ⚠ lines. A suggested price comes from your own sent proposals and is used only when you press “Use it”.</span></div>' + rows;
  var old = host.querySelector('.gc-ef5'); if (old) old.remove();
  host.appendChild(div);
  return div;
}
function use(id){
  var l = LAST.filter(function(x){ return s(x.id) === s(id); })[0]; if (!l || !l.suggested) return false;
  var sg = l.suggested;
  l.cost = sg.mode === 'unit' ? +sg.unitPrice : +sg.amount; if (sg.mode !== 'unit') l.qty = 1;
  l.mult = '1.0';   /* a SELL price (labor in it) — no markup on top */
  l.priceNeeded = false; l.desc = s(l.desc).replace(/ — price needed$/, '');
  l.calcNote = 'sell price approved by staff — ' + s(sg.source).replace(/\$\s?[\d,.]+/g, '').slice(0, 160);
  l.reviewMark = l.qtyStated === false && sg.mode === 'unit' ? '⚠' : '✅'; l.reviewWhy = l.reviewMark === '✅' ? 'price approved (your sent proposal)' : 'price approved — quantity not stated, check';
  l.priceApproved = { at: new Date().toISOString(), from: s(sg.source).slice(0, 200) }; delete l.suggested;
  try { if (typeof W.renderLines === 'function') W.renderLines(); } catch (e) {}
  var host = D.querySelector('.gc-ef5'); if (host && host.parentNode) preview(LAST, host.parentNode);
  toast('✅ Price used from your sent proposal');
  return true;
}
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-ef5-use]') : null; if (!b) return; e.preventDefault(); use(b.getAttribute('data-ef5-use')); });
W._gcEstFix5 = { preview: preview, use: use, lines: function(){ return LAST; } };
})(window, document);
