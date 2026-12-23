#!/usr/bin/env python3
"""patch QUIETPAGES (owner: "I don't want error messages in my CRM" / "I don't want notifications all on my pages … put them in approvals"):
1. The "Done by itself, once" note no longer shows a job that could not run (it is in the history and is tried or fixed there).
2. The "N lead sources to confirm" box shows on the Leads page only (admins also have it in Admin), not over every page.
Changes index.html and the word-for-word copies tools/own1209.js, tools/leadsrc2_tail.js. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
R = [('own1209.js', "      var shown = ran.filter(function(x){ return !x.ok || (x.r &&", "      var shown = ran.filter(function(x){ return x.ok && (x.r &&"),
     ('own1209.js', "      /* the note only when something changed (or could not run): a run that found nothing is in the history only */", "      /* the note only when something changed: a run that found nothing, or could not run, is in the history only (patch QUIETPAGES) */"),
     ('leadsrc2_tail.js', "    var onAp = false; try { onAp = (localStorage.getItem('grayco_view') || '') === 'approvals'; } catch (e) {}\n    if (onAp) { if (el) el.remove(); return; }", "    var onAp = false; try { onAp = (localStorage.getItem('grayco_view') || '') !== 'leads'; } catch (e) {}   /* patch QUIETPAGES: the Leads page only */\n    if (onAp) { if (el) el.remove(); return; }")]
R += [('patch_PHONETEXT', '<!-- patch PHONETEXT --> phone links: 📞 Call · 💬 Text from GrayCo number · 📋 Copy', '<!-- patch PHONETEXT: phone links: 📞 Call · 💬 Text from GrayCo number · 📋 Copy -->')]   # 3. this note was printed at the bottom of every page
n = 0
for f in ['index.html', 'own1209.js', 'leadsrc2_tail.js']:
    p = os.path.join(root if f == 'index.html' else here, f); t = open(p, encoding='utf-8', newline='').read(); k = 0
    for g, a, b in R:
        if f != 'index.html' and f != g: continue
        if b in t: continue
        c = t.count(a)
        if c != 1:
            if f != 'index.html': continue   # an older copy without this line
            sys.exit('QUIETPAGES: %d of: %s' % (c, a[:100]))
        t = t.replace(a, b); k += 1
    if k: open(p, 'w', encoding='utf-8', newline='').write(t); n += k; print('  %s: %d' % (f, k))
print('QUIETPAGES patched (%d)' % n if n else 'QUIETPAGES already patched')
