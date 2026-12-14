#!/usr/bin/env python3
"""patch PMTEXTFIX (owner 12/14): "💲 Monthly prices: 33 changed (0 up, 1 down) — Down most: Bermuda sod material -100%".

A price that went from a number to blank / 0 / missing was counted as a price DROP (-100 %), and an old Rate Book price of 0
(blank) against a new price counted as a rise. Now (💲 Price changes, patch PBEST's batchText / propose counts / review table):
  - up / down = a real number → number change only (both prices at least half a cent);
  - a new price that is blank / 0 / missing → "N with no price now" (never a drop; nothing is invented);
  - an old price that is blank / 0 / missing → "N with no price yet" (never a rise);
  - the "N changed" count = only the real up / down changes (new prices stay in "N with no price yet").
Applies to index.html and to tools/patch_PBEST.block.js (the block's source) the same way.
(The PM / estimator assignment text part of PMTEXTFIX lives in netlify/functions/_lib/jobassign.js — no index.html change.)
Run twice: the second run prints "already patched".
"""
import sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATHS = [pathlib.Path(sys.argv[1])] if len(sys.argv) > 1 else [ROOT / 'index.html', ROOT / 'tools' / 'patch_PBEST.block.js']
MARK = '/* patch PMTEXTFIX */'

OLD_BT = """function batchText(b, pend){
  var up = pend.filter(function(c){ return c.oldCost != null && c.newCost > c.oldCost; }), dn = pend.filter(function(c){ return c.oldCost != null && c.newCost < c.oldCost; });
  var pc = function(c){ return Math.round((c.newCost - c.oldCost) / c.oldCost * 100); };
  up.sort(function(a, b2){ return pc(b2) - pc(a); }); dn.sort(function(a, b2){ return pc(a) - pc(b2); });
  var title = (b.kind === 'online' ? 'Monthly prices' : b.label || 'Price changes') + ': ' + pend.length + ' changed (' + up.length + ' up, ' + dn.length + ' down) — review';
  var bits = [];
  if (up.length) bits.push('Up most: ' + up.slice(0, 3).map(function(c){ return c.name + ' +' + pc(c) + '%'; }).join(', '));
  if (dn.length) bits.push('Down most: ' + dn.slice(0, 3).map(function(c){ return c.name + ' ' + pc(c) + '%'; }).join(', '));
  var nw = pend.filter(function(c){ return c.oldCost == null; }).length; if (nw) bits.push(nw + ' with no price yet');
  return { title: title, body: bits.join(' · ') };
}"""
NEW_BT = """/* patch PMTEXTFIX */ function pcPrice(v){ if (v == null || v === '') return null; var n = +v; return isFinite(n) && n >= 0.005 ? n : null; }   /* a real price (blank / 0 / missing → null) */
function batchText(b, pend){
  var real = pend.filter(function(c){ return pcPrice(c.oldCost) != null && pcPrice(c.newCost) != null; });
  var up = real.filter(function(c){ return +c.newCost > +c.oldCost; }), dn = real.filter(function(c){ return +c.newCost < +c.oldCost; });
  var gone = pend.filter(function(c){ return pcPrice(c.newCost) == null; }).length;   /* number → blank: "no price now", never a drop */
  var nw = pend.filter(function(c){ return pcPrice(c.oldCost) == null && pcPrice(c.newCost) != null; }).length;   /* blank → number: a new price, never a rise */
  var pc = function(c){ return Math.round((c.newCost - c.oldCost) / c.oldCost * 100); };
  up.sort(function(a, b2){ return pc(b2) - pc(a); }); dn.sort(function(a, b2){ return pc(a) - pc(b2); });
  var title = (b.kind === 'online' ? 'Monthly prices' : b.label || 'Price changes') + ': ' + (up.length + dn.length) + ' changed (' + up.length + ' up, ' + dn.length + ' down) — review';
  var bits = [];
  if (up.length) bits.push('Up most: ' + up.slice(0, 3).map(function(c){ return c.name + ' +' + pc(c) + '%'; }).join(', '));
  if (dn.length) bits.push('Down most: ' + dn.slice(0, 3).map(function(c){ return c.name + ' ' + pc(c) + '%'; }).join(', '));
  if (nw) bits.push(nw + ' with no price yet');
  if (gone) bits.push(gone + ' with no price now');
  return { title: title, body: bits.join(' · ') };
}"""
OLD_CNT = "var up = rows.filter(function(r){ return r.oldCost != null && r.newCost > r.oldCost; }).length, down = rows.filter(function(r){ return r.oldCost != null && r.newCost < r.oldCost; }).length;"
NEW_CNT = "var up = rows.filter(function(r){ return pcPrice(r.oldCost) != null && pcPrice(r.newCost) != null && r.newCost > r.oldCost; }).length, down = rows.filter(function(r){ return pcPrice(r.oldCost) != null && pcPrice(r.newCost) != null && r.newCost < r.oldCost; }).length;   /* patch PMTEXTFIX */"
OLD_ROW = "d = c.oldCost == null ? null : c.newCost - c.oldCost, pc = d == null || !c.oldCost ? null : Math.round(d / c.oldCost * 1000) / 10;"
NEW_ROW = "d = pcPrice(c.oldCost) == null || pcPrice(c.newCost) == null ? null : c.newCost - c.oldCost, pc = d == null ? null : Math.round(d / c.oldCost * 1000) / 10;   /* patch PMTEXTFIX */"
OLD_CELL = "'<td>' + (d == null ? '→ ' + money(c.newCost) : '<span class="
NEW_CELL = "'<td>' + (d == null ? (pcPrice(c.newCost) == null ? '<span class=\"tag no\">no price now</span>' : '→ ' + money(c.newCost)) : '<span class="

for P in PATHS:
    src = P.read_text(encoding='utf-8')
    if MARK in src:
        print(P.name + ': already patched'); continue
    for old, new in ((OLD_BT, NEW_BT), (OLD_CNT, NEW_CNT), (OLD_ROW, NEW_ROW), (OLD_CELL, NEW_CELL)):
        n = src.count(old)
        if n != 1: sys.exit(P.name + ': anchor found %d times: %s' % (n, old[:70]))
        src = src.replace(old, new)
    P.write_text(src, encoding='utf-8')
    print(P.name + ': patched')
