#!/usr/bin/env python3
"""patch SPMSHOW: Leads → ⋯ → Send to PM opened the lead with the list of PMs folded shut under "Whose lead", so nothing seemed to happen. The list now
shows by itself on that lead (the section stays folded on every other lead) and scrolls into view; the "sent" line shows too.
Changes tools/leadpage_block.js and its copy in index.html, and SENDPM's openPick in index.html. Idempotent."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOCK = [
 ("var OPEN = {}, SEC = {}, MO = null, DR = null;", "var OPEN = {}, SEC = {}, MO = null, DR = null, PK = '';   /* patch SPMSHOW: the lead whose Send to PM list is open */"),
 ("has[g] = 1; var on = !!SEC[u + g]; if (x.hasAttribute('data-lpon')", "has[g] = 1; var on = !!SEC[u + g] || (!!PK && x.id === 'gc-spm-box' && s((lead() || {}).id) === PK); if (x.hasAttribute('data-lpon')"),
 ("show: function(k){ SEC[UID() + k] = true; tidy(); } };", "show: function(k){ SEC[UID() + k] = true; tidy(); }, pick: function(id){ PK = s(id); tidy(); } };"),
]
PAGE = [
 ("function openPick(id){ S.pick = s(id); S.sel = ''; S.note = ''; S.msg = ''; loadPeople().then(paintSoon); paintSoon(); }",
  "function openPick(id){ S.pick = s(id); S.sel = ''; S.note = ''; S.msg = ''; loadPeople().then(paintSoon); paintSoon(); showPick(s(id), 0); }\n"
  "/* patch SPMSHOW: the list of PMs is in view on the lead page */\n"
  "function showPick(id, n){ if (S.pick !== id) return; try { if (W._gcLeadPage && W._gcLeadPage.pick) W._gcLeadPage.pick(id); } catch (e) {}\n"
  "  var b = D.getElementById('gc-spm-box'); if (b && b.offsetHeight && b.querySelector('[data-spm-to]')) { b.scrollIntoView({ block: 'center' }); return; }\n"
  "  if (n < 25) ST.call(W, function(){ showPick(id, n + 1); }, 200); }"),
 ("if (t.hasAttribute('data-spm-cancel')) { S.pick = ''; paintSoon(); return; }", "if (t.hasAttribute('data-spm-cancel')) { S.pick = ''; try { W._gcLeadPage.pick(''); } catch (x) {} paintSoon(); return; }"),
]
# the PM's page from the text: the phone-number menu (phonetext.js) took the tap and opened behind this full-screen page → Call did nothing.
# The link dials by itself again and "How did the call go?" shows (data-pt-skip)
PAGE.append(("'<a href=\"tel:' + ph + '\" data-spm-call style=\"' + LB", "'<a href=\"tel:' + ph + '\" data-spm-call data-pt-skip=\"1\" style=\"' + LB"))
n = 0
for f, E in (('tools/leadpage_block.js', BLOCK), ('index.html', BLOCK + PAGE)):
    p = os.path.join(ROOT, f); t = t0 = open(p, encoding='utf-8', newline='').read()
    for a, b in E:
        if b in t: continue
        if t.count(a) != 1: sys.exit('SPMSHOW: anchor in %s found %d times: %r' % (f, t.count(a), a[:70]))
        t = t.replace(a, b)
    if t != t0: open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p); n += 1
print('SPMSHOW:', 'patched %d files' % n if n else 'already patched')
