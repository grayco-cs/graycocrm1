#!/usr/bin/env python3
"""patch CLAIMAMT (12/27, owner rule: superintendents, Assistant PMs and field people see no money): on their screens only amounts with a dollar sign read a
dash. What carriers and adjusters write ("RCV: 38112.44", "They paid 12437", "check #991 for 9,871", "approved 47k", "Deductible 2,543", "settled at 21507")
stayed readable in the job's messages, in 🛡 Insurance job notes under Job info, and in the names of documents, on the phone and on the computer. The page
part of patch PMPOSTALL now uses the one shared rule (netlify/functions/_lib/nomoney.js, on the page: _gcJobUpdates.words) for text on the screen, notes and
windows. Sizes, dates, phone, claim, PO and check numbers stay. Subs' bids stay as before. tools/pmpostall.js is the same block word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
R = [
("""function scrubText(root, stop){
  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, hit = [];
  while ((n = tw.nextNode())) { if (MONEY_RE.test(n.nodeValue || '') && !past(stop, n)) hit.push(n); }
""", """/* patch CLAIMAMT: an amount without a dollar sign ("They paid 12437", "RCV: 38112.44", "approved 47k"): the one shared rule of _lib/nomoney.js. The answer for a
   text is kept, so a screen that is painted again costs nothing */
var BARE = /\\d{3}|\\d\\s?k\\b|\\d (?:million|thousand|grand|bucks|dollars?)\\b/i, SAID = {}, SAIDN = 0;
function plain(t){
  if (!BARE.test(t) || !W._gcJobUpdates || !W._gcJobUpdates.words) return t; var o = SAID[t]; if (typeof o === 'string') return o;
  var m = /^(\\s*)([\\s\\S]*?)(\\s*)$/.exec(t); try { o = m[1] + W._gcJobUpdates.words(m[2]) + m[3]; } catch (e) { return t; }
  if (++SAIDN > 4000) { SAID = {}; SAIDN = 0; } if (t.length < 4000) SAID[t] = o; return o;
}
function bareAmt(t){ return BARE.test(t) && plain(t) !== t; }
function scrubText(root, stop){
  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, hit = [];
  while ((n = tw.nextNode())) { var nv = n.nodeValue || ''; if ((MONEY_RE.test(nv) || bareAmt(nv)) && !past(stop, n)) hit.push(n); }
"""),
("""    t.nodeValue = t.nodeValue.replace(MONEY_G, '—');
""", """    t.nodeValue = plain(t.nodeValue.replace(MONEY_G, '—'));
"""),
("function mask(t){ return String(t || '').replace(MONEY_G, '—')", "function mask(t){ return plain(String(t || '').replace(MONEY_G, '—'))"),
("var mo = MONEY_RE.test(o.textContent || ''), ta = ", "var tc = o.textContent || '', mo = MONEY_RE.test(tc) || BARE.test(tc), ta = "),
]
def put(f):
    t = open(f, encoding='utf-8', newline='').read()
    if 'patch CLAIMAMT' in t: print('CLAIMAMT: already patched ' + os.path.basename(f)); return
    for a, b in R:
        if t.count(a) != 1: sys.exit('CLAIMAMT: %d times in %s: %s' % (t.count(a), f, a[:80]))
        t = t.replace(a, b)
    open(f, 'w', encoding='utf-8', newline='').write(t); print('CLAIMAMT: patched ' + os.path.basename(f))
put(P); put(os.path.join(here, 'pmpostall.js'))
