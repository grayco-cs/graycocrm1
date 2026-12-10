#!/usr/bin/env python3
"""patch NPFIX (owner 12/10: "i clicked Steven and Glenn popped up").
The 🔔 Notifications & approvals box on an employee profile kept the last person's box when:
  1. the next profile has no e-mail on it (scan skipped it and left the old box), or
  2. an older load answered after the newer one (the slower answer drew over the box).
Fix: a profile with no e-mail clears the box and says so; a load draws only if the box still belongs to that e-mail.
Idempotent: asserts each anchor once, adds a marker, prints "already patched" on rerun."""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(p, encoding='utf-8').read()
MARK = '/* patch NPFIX */'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:80])
    src = src.replace(old, new)

# 1. stale answers never draw over a newer person's box
once("""  return j(FN + '&email=' + encodeURIComponent(s(email).toLowerCase())).then(function(o){
    if (!o || !o.ok) {""",
"""  return j(FN + '&email=' + encodeURIComponent(s(email).toLowerCase())).then(function(o){
    if (box.hasAttribute('data-email') && box.getAttribute('data-email') !== s(email).toLowerCase()) return o;   """ + MARK + """ /* an older load — another person is open now */
    if (!o || !o.ok) {""")

# 2. a profile with no e-mail: clear the last person's box instead of leaving it
once("""    var email = emailIn(info); if (!email) continue;
    var sec = grid.nextElementSibling && grid.nextElementSibling.hasAttribute('data-gc-notifprof') ? grid.nextElementSibling : null;""",
"""    var email = emailIn(info);
    var sec = grid.nextElementSibling && grid.nextElementSibling.hasAttribute('data-gc-notifprof') ? grid.nextElementSibling : null;
    if (!email) {   /* NPFIX: no e-mail on this profile — never show the last person's switches */
      if (sec && sec.getAttribute('data-email') !== '') { sec.setAttribute('data-email', ''); sec.innerHTML = '<div class="gcnp-mut" style="font-size:12px;padding:8px 0">🔔 Notifications: add a @grayco-cs.com e-mail to this person (✏️ EDIT) to set their texts and e-mails.</div>'; }
      continue;
    }""")

open(p, 'w', encoding='utf-8').write(src)
print('patched NPFIX')
