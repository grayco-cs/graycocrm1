#!/usr/bin/env python3
"""ACCTFIRST: opening Accounting (or picking another company) showed the old page with three rows of buttons first and only then the one tab bar — 0.2 to 1.6 s on
a slow computer, under load much longer (the page's own watchers wait their turn). The tab bar is now drawn together with the page. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch ACCTFIRST' in t: print('already patched'); sys.exit(0)
a = "R.useEffect(function(){ mount(ref.current); return function(){ if(V.root===ref.current) V.root=null; }; }, []);"
assert t.count(a) == 1, t.count(a)
t = t.replace(a, "R.useLayoutEffect(function(){ mount(ref.current); try{ if(window._gcAcctUI) window._gcAcctUI.paint(); }catch(e){} /* patch ACCTFIRST */ return function(){ if(V.root===ref.current) V.root=null; }; }, []);")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
