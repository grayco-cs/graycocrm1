#!/usr/bin/env python3
"""patch RESPCALC: 🧮 Respirator calculator (📏 Lead levels) asked with the browser's own grey box and answered in a second one.
Now one box on the card itself: type the measured level, the minimum respirator shows under it. index.html + the copy tools/envdocs_tail.js. Idempotent."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent
OLD = """    if (k === 'calc') { var ex = W.prompt('Measured lead exposure (µg/m³, 8-hour TWA):', ''); if (ex != null && s(ex)) { var m = CORE.minRespirator(ex, LVc()); W.alert(m.text + (m.math ? '\\n\\n' + m.math.join('\\n') : '')); } } });
"""
NEW = """    if (k === 'calc') { var cb = o.querySelector('[data-lv-calc]'); if (!cb) { cb = D.createElement('div'); cb.setAttribute('data-lv-calc', '1'); cb.style.cssText = 'margin-top:10px;font-size:13px'; cb.innerHTML = '<label>Measured lead exposure (µg/m³, 8-hour average)<input type="text" inputmode="decimal" placeholder="e.g. 120"></label><div data-lv-ans role="status" style="margin-top:6px;white-space:pre-line;font-weight:600"></div>'; b.closest('.acts').after(cb);
      cb.querySelector('input').addEventListener('input', function(){ var v = s(this.value), m = v ? CORE.minRespirator(v, LVc()) : null; cb.querySelector('[data-lv-ans]').textContent = m ? m.text + (m.math ? '\\n\\n' + m.math.join('\\n') : '') : ''; }); } cb.querySelector('input').focus(); } });   /* patch RESPCALC: on the card, not in the browser's grey boxes */
"""
n = 0
for f in ('index.html', 'tools/envdocs_tail.js'):
    p = R / f; t = p.read_text(encoding='utf-8')
    if NEW in t: continue
    assert t.count(OLD) == 1, f
    p.write_text(t.replace(OLD, NEW), encoding='utf-8'); n += 1
print('patched %d' % n if n else 'already patched')
