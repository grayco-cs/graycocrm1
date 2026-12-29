#!/usr/bin/env python3
"""patch COSTPAPER: a customer's paper never prints what a trade costs us.

A line typed in the estimate builder is saved with our cost and its margin, not with a price. Send already works out the price of every
line. Three other makers of the same paper (the proposal opened from the Estimates list and from Docs, the Word copy, the estimate
summary) printed cost x quantity per trade above the right total. They now get their lines from one helper, _gcPriceLines:
  - a line that has its own price keeps it, to the cent;
  - lines without one share what is left of the estimate's total by the builder's own margin rule; the trades add up to the total;
  - an estimate whose lines already add up to its total (a paper that was read in) is left as it is.
Idempotent: a second run says "already patched"."""
import sys, pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'index.html'
t = P.read_text(encoding='utf-8')
if 'patch COSTPAPER' in t:
    print('already patched'); sys.exit(0)

HELPER = r'''  /* patch COSTPAPER: the lines of an estimate as the customer pays them. Never our cost on a customer's paper. */
  window._gcPriceLines = function(est){
    var L = (est && Array.isArray(est.lines)) ? est.lines : [];
    var N = function(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; };
    var has = function(l){ return (l.charge != null && isFinite(parseFloat(l.charge))) || (l.sell != null && isFinite(parseFloat(l.sell))); };
    var bare = [], known = 0, plain = 0;
    L.forEach(function(l, i){ if (!l || typeof l !== 'object') return; if (has(l)) known += N(l.charge != null && isFinite(parseFloat(l.charge)) ? l.charge : l.sell); else { bare.push(i); plain += N(l.cost) * (N(l.qty) || 1); } });
    if (!bare.length) return L;
    var total = N(est.totalCharge) || N(est.quoteTotal) || N(est.total);
    if (!(total > 0) || Math.abs(known + plain - total) <= 1) return L;   /* no total to share, or the lines already are the prices */
    var S = est.settings || {}; try { S = Object.assign({}, typeof settings !== 'undefined' && settings || {}, S); } catch (e) {}   // eslint-disable-line no-undef
    var by = { material: S.matMult, labor: S.labMult, sub: S.subMult, equipment: S.eqMult }, sum = 0;
    var w = bare.map(function(i){
      var l = L[i], ty = l.type || 'labor', q = N(l.qty) || 1, m = N(l.mult), x;
      if (ty === 'mh') x = q * (N(S.mhCharge) || 75);
      else {
        if (!(m > 0)) m = est.useOvr ? N(est.ovrMult) : 0;
        if (!(m > 0)) m = N(est.jobMult);
        if (!(m > 0)) m = N(by[ty] || S.labMult) || 1;
        x = N(l.cost) * q * (ty === 'material' ? 1 + N(S.tax) / 100 : 1) * m;
      }
      sum += x; return x;
    });
    var left = Math.round((total - known) * 100), used = 0, top = 0, out = L.slice();
    if (!(sum > 0) || left < 0) left = 0;
    var c = w.map(function(x, k){ var v = left ? Math.round(left * x / sum) : 0; used += v; if (x > w[top]) top = k; return v; });
    if (left) c[top] += left - used;   /* the cents that rounding leaves */
    bare.forEach(function(i, k){ out[i] = Object.assign({}, L[i], { charge: c[k] / 100 }); });
    return out;
  };

'''
def once(a, b):
    global t
    n = t.count(a)
    if n != 1:
        print('anchor found %d times: %s' % (n, a[:90])); sys.exit(1)
    t = t.replace(a, b)

once("  // Build the numbered SCOPE OF WORK from the estimate's line items, grouped by trade/category so\n",
     HELPER + "  // Build the numbered SCOPE OF WORK from the estimate's line items, grouped by trade/category so\n")
once("  function scopeLines(est){\n    var lines=(est&&est.lines)||[];\n",
     "  function scopeLines(est){\n    var lines=window._gcPriceLines(est);   /* patch COSTPAPER */\n")
once("    var lines=(est&&est.lines)||est.materials||est.mats||[];\n    if(!Array.isArray(lines)) lines=[];\n    var groups={}, order=[];\n",
     "    var lines=(est&&est.lines)||est.materials||est.mats||[];\n    if(!Array.isArray(lines)) lines=[];\n    if(est&&lines===est.lines&&window._gcPriceLines) lines=window._gcPriceLines(est);   /* patch COSTPAPER */\n    var groups={}, order=[];\n")
once("  if(Array.isArray(est.lines) && est.lines.length) return est.lines;\n  var out = [];\n  if(Array.isArray(est.mats))  out = out.concat(est.mats.map(function(m){\n",
     "  if(Array.isArray(est.lines) && est.lines.length) return window._gcPriceLines ? window._gcPriceLines(est) : est.lines;   /* patch COSTPAPER */\n  var out = [];\n  if(Array.isArray(est.mats))  out = out.concat(est.mats.map(function(m){\n")
P.write_text(t, encoding='utf-8')
print('patched COSTPAPER')
