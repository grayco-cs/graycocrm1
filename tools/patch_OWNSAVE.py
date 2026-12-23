#!/usr/bin/env python3
"""patch OWNSAVE: a person's own save shows on the screen at once, also on a slow phone.
The CRM holds background redraws while somebody is busy on a page; a save that first waits for the phone's storage was taken for one of
those: a check just recorded still read "sent" (a receipt / a sub just added was missing) for about 10 seconds, although it was saved.
Each of these saves now says "her own" right before it hands the list to the screen (the CRM's own _gcHerOwnNow). Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
OWN = "if (W._gcHerOwnNow) W._gcHerOwnNow(); "
def ed(f, a, cnt):
    global n
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); b = a.replace('try { ', 'try { ' + OWN, 1)
    if t.count(b) == cnt: return
    if t.count(a) != cnt: sys.exit('OWNSAVE %s: %d of: %s' % (f, t.count(a), a))
    open(p, 'w', encoding='utf-8', newline='').write(t.replace(a, b)); n += cnt
ed('paidchecks.js', "    try { if (W._gcApplySync) W._gcApplySync('invs', list); } catch (e) {}", 1)
ed('index.html', "      try { if (W._setExpenses) W._setExpenses(list); } catch (e) {}", 2)      # 🧾 a receipt; 💳 charges with no receipt
ed('index.html', "      try { if (W._setProjects) W._setProjects(out.slice()); } catch (e) {}", 1)    # a sub added to a job
ed('index.html', "      try { if (W._setProjects) W._setProjects(outL.slice()); } catch (e) {}", 1)   # 👷 confirm subs on jobs
# the word-for-word copies
ed('tools/phonefile.js', "      try { if (W._setExpenses) W._setExpenses(list); } catch (e) {}", 1)
ed('tools/cardmatch.js', "      try { if (W._setExpenses) W._setExpenses(list); } catch (e) {}", 1)
ed('tools/subconfirm_tail.js', "      try { if (W._setProjects) W._setProjects(outL.slice()); } catch (e) {}", 1)
print('OWNSAVE patched (%d)' % n if n else 'OWNSAVE already patched')
