#!/usr/bin/env python3
"""patch TERMSDROP (owner 12/22: "this terms is too long, it needs to be a button right there that I can click to open … keep the default ones …
I can add my own exclusion and notes too in this pulldown"): 📐 Estimate Builder → 📋 Terms on this proposal is one closed line across the page
(what prints now: payment, terms, how many notes / exclusions) with an Open button; everything is inside it. The defaults print whether it is
opened or not. "+ add your own" sits on top of each list, Enter adds it. index.html + tools/propterms.js. A second run says "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PAIRS = [
 ("""    return '<div class="sec">' + title + '</div>' + L.map(function(x){ return '<label class="it">""",
  """    var addRow = '<div class="add"><input type="text" data-pt-addtext="' + sc + '" placeholder="+ add your own ' + (sc === 'excl' ? 'exclusion' : sc === 'note' ? 'note' : 'clause') + '" aria-label="Add ' + sc + '"><button type="button" class="b" data-pt-add="' + sc + '">+ add</button></div>';
    return '<div class="sec">' + title + '</div>' + addRow + L.map(function(x){ return '<label class="it">"""),
 ("""'</span></label>'; }).join('') +
      '<div class="add"><input type="text" data-pt-addtext="' + sc + '" placeholder="+ add your own ' + (sc === 'excl' ? 'exclusion' : sc === 'note' ? 'note' : 'clause') + '" aria-label="Add ' + sc + '"><button type="button" class="b" data-pt-add="' + sc + '">+ add</button></div>'; };""",
  """'</span></label>'; }).join(''); };"""),
 ("""  var h = '<h4>📋 Terms on this proposal</h4>' +
""",
  """  /* patch TERMSDROP: one line, closed until it is tapped (per proposal); the defaults print either way */
  var cnt = function(sc, one, many){ var n = S2.items.filter(function(x){ return x.sect === sc && x.on; }).length; return n + ' ' + (n === 1 ? one : many); }, own = st.add.filter(function(a){ return a && st._fe[a.id] !== false; }).length, off = '';
  try { if (S2.plan.rows && W._gcPayTerms && W._gcPayTerms.calc && num(S2.plan.total) > 0 && !W._gcPayTerms.calc(S2.plan.rows, S2.plan.total).ok) off = 'the payment schedule does not add up'; } catch (x) {}
  if (cr && !cr.sure && !val('ej-ptpl')) off = off || 'pick GC or subcontractor';
  var h = '<button type="button" class="gcpr-dd" data-pt-dd aria-expanded="' + !!st.open + '" aria-controls="ej-pt-body"><span class="t"><b>📋 Terms on this proposal</b><small data-pt-sum>' + esc((S2.plan.key === 'oncomp' ? 'Pay on completion' : 'Draw schedule') + ' · ' + P.label + ' · ' + cnt('note', 'note', 'notes') + ' · ' + cnt('excl', 'exclusion', 'exclusions') + (own ? ' · ' + own + ' of your own' : '')) + '</small>' + (off ? '<small class="w" data-pt-warn>⚠ ' + esc(off) + '</small>' : '') + '</span><span class="o">' + (st.open ? 'Close ▴' : 'Change or add ▾') + '</span></button><div id="ej-pt-body"' + (st.open ? '' : ' hidden') + '>' +
"""),
 ("""data-pt-rules>⚙ Rules (admin)</button>' : '');
  if (box.__h""", """data-pt-rules>⚙ Rules (admin)</button>' : '') + '</div>';
  if (box.__h"""),
 ("""'.gcpr h4{margin:0 0 6px;font-size:14px}""",
  """'#ej-pt.gcpr{grid-column:1/-1;flex:1 1 100%;width:100%;padding:0;margin:6px 0}#ej-pt.gcpr #ej-pt-body{padding:2px 14px 14px}#ej-pt.gcpr .gcpr-dd{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:8px 12px;border:0;border-radius:8px;background:transparent;color:#111827;font:14px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}#ej-pt.gcpr .gcpr-dd:hover{background:#fffbeb}#ej-pt.gcpr .gcpr-dd .t{flex:1;min-width:0}#ej-pt.gcpr .gcpr-dd small{display:block;margin-top:3px;font-size:12px;color:#4b5563;line-height:1.35}#ej-pt.gcpr .gcpr-dd small.w{color:#b42318;font-weight:700}#ej-pt.gcpr .gcpr-dd .o{flex:0 0 auto;border:1px solid #d1d5db;border-radius:8px;background:#fff;padding:8px 12px;font-weight:700;font-size:12.5px;white-space:nowrap}' +
    '#ej-pt.gcpr label.l{margin:12px 0 4px}#ej-pt.gcpr select,#ej-pt.gcpr input[type=text],#ej-pt.gcpr input[type=number]{padding:7px 9px}#ej-pt.gcpr .sec{margin:16px 0 4px}#ej-pt.gcpr .it{padding:6px 0}#ej-pt.gcpr .add{margin:6px 0 8px}#ej-pt.gcpr .b{padding:5px 12px}#ej-pt.gcpr .gcpt2-terms{margin:4px 0 8px}#ej-pt.gcpr .gcps{padding:10px 12px;margin:10px 0}' +
    '.gcpr h4{margin:0 0 6px;font-size:14px}"""),
 ("""ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp],[data-pt-terms],[data-pt-due]') : null; if (!b) return;
""", """ev.target.closest('[data-pt-dd],[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp],[data-pt-terms],[data-pt-due]') : null; if (!b) return;
  if (b.hasAttribute('data-pt-dd')) { ev.preventDefault(); var sd = slotState(); if (!sd) return; sd.open = !sd.open; paint(); var bd = D.querySelector('#ej-pt [data-pt-dd]'); if (bd) bd.focus(); return; }   /* patch TERMSDROP */
"""),
 ("""D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.id === 'ej-cphone')""",
  """D.addEventListener('keydown', function(ev){ var t = ev.target; if (ev.key !== 'Enter' || !t || !t.getAttribute || !t.getAttribute('data-pt-addtext')) return; ev.preventDefault(); var sc = t.getAttribute('data-pt-addtext'), b = D.querySelector('[data-pt-add="' + sc + '"]'); if (b) b.click(); var n = D.querySelector('[data-pt-addtext="' + sc + '"]'); if (n) n.focus(); }, true);   /* patch TERMSDROP: Enter adds it */
D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.id === 'ej-cphone')"""),
]
def patch(name):
    f = os.path.join(R, name); t = open(f, encoding='utf-8').read()
    if 'patch TERMSDROP' in t: print(name + ': already patched'); return
    for a, b in PAIRS:
        assert t.count(a) == 1, (name, t.count(a), a[:80]); t = t.replace(a, b)
    open(f, 'w', encoding='utf-8').write(t); print(name + ': patched')
for n in ('index.html', 'tools/propterms.js'): patch(n)
