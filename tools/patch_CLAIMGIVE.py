#!/usr/bin/env python3
"""Idempotent patch CLAIMGIVE (owner 12/24): "New claims from claims@ go to:" in the Lead settings has three answers:
the Insurance Project Manager position (default, given at once), the admins decide, or one person an admin picks
(_lib/claim-lead.js giveNow). Changes the block gc-patch-claimlead in index.html and its word-for-word copy
tools/claimlead_tail.js the same way. Usage: python3 tools/patch_CLAIMGIVE.py [index.html]"""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
TAIL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'claimlead_tail.js')
MARK = 'patch CLAIMGIVE: '
R = [
 ("function people(){\n  var seen = {}",
  "function mode(){ var k = cache(), c = k.settings && k.settings.claimsTo; return c && s(c.mode) === 'admins' ? 'admins' : ''; }   /* patch CLAIMGIVE: 'admins' = the admins decide; else the position */\nfunction people(){\n  var seen = {}"),
 ("function who(){\n  var c = claimsTo();", "function who(){\n  if (mode() === 'admins') return { name: 'the admins decide', from: 'admins' };\n  var c = claimsTo();"),
 ("⚙ Insurance claims go to:</span> '", "New claims from claims@ go to:</span> '"),
 ("w.from === 'role' ? 'Senior Insurance PM' : w.from === 'title' ? 'by role' : 'picked here'", "w.from === 'role' || w.from === 'title' ? 'Insurance Project Manager' : w.from === 'admins' ? 'nobody gets it by itself' : 'picked here'"),
 ("Set the senior insurance PM in Lead settings</span>'", "the Insurance Project Manager position. Nobody holds it yet, so the admins decide</span>'"),
 ("— new claims from claims@ also land in the Lead Inbox, assigned to them.</span>'", "Admins hear of every new claim and can move it.</span>'"),
 ("'aria-label', 'Insurance claims go to'", "'aria-label', 'New claims from claims@ go to'"),
 ("⚙ Insurance claims go to</div>'", "New claims from claims@ go to</div>'"),
 ("A new claim e-mailed to claims@ becomes a lead in the Lead Inbox, assigned to this person. Admins can reassign it there.", "A new claim e-mailed to claims@ is given at once, with an app notice to that person and the admins. If several people hold the position, the Senior Insurance PM gets it and picks. If nobody holds it, the admins decide. A person picked here counts when he holds the position too. All other leads stay as they are."),
 ("""<select class="gc-cl-sel" style="width:100%;padding:6px"><option value="">— the Senior Insurance PM (lead roles) —</option>' + list""",
  """<select class="gc-cl-sel" aria-label="New claims from claims@ go to" style="width:100%;padding:8px;min-height:44px;font-size:16px"><option value="">Insurance Project Manager (the position)</option><option value="admins"' + (mode() === 'admins' ? ' selected' : '') + '>The admins decide</option>' + list"""),
 ("background:#241968;color:#fff;border:0", "background:#1f1d1a;color:#fff;border:0"),
 ("email = sel.value, name = email ? s(o.getAttribute('data-n')) : '';", "adm = sel.value === 'admins', email = adm ? '' : sel.value, name = email ? s(o.getAttribute('data-n')) : '', set = { name: name, email: email, mode: adm ? 'admins' : '' };"),
 ("JSON.stringify({ claimsTo: { name: name, email: email } })", "JSON.stringify({ claimsTo: set })"),
 ("{ claimsTo: { name: name, email: email } }); saveCache(k);", "{ claimsTo: set }); saveCache(k);"),
 ("if (asked || claimsTo()) return;", "if (asked || claimsTo() || mode()) return;"),
 ("if (c && low(c.email)) { var k", "if (c && (low(c.email) || s(c.mode))) { var k"),
 ("{ claimsTo: { name: s(c.name), email: low(c.email) } }", "{ claimsTo: { name: s(c.name), email: low(c.email), mode: s(c.mode) } }"),
]
def run(t, where):
    for a, b in R:
        assert t.count(a) == 1, (where, t.count(a), a[:80]); t = t.replace(a, b)
    return t
src = open(path, encoding='utf-8').read(); OPEN = '<script id="gc-patch-claimlead">\n'
a = src.index(OPEN) + len(OPEN); b = src.index('</script>', a); block = src[a:b]
if MARK in block:
    print('already patched')
else:
    block = run(block, 'block'); open(path, 'w', encoding='utf-8').write(src[:a] + block + src[b:]); print('patched', path)
if open(TAIL, encoding='utf-8').read().rstrip('\n') != block.rstrip('\n'):   # the copy follows the page (other patches had changed only the page)
    open(TAIL, 'w', encoding='utf-8').write(block.rstrip('\n') + '\n'); print('copy refreshed')
