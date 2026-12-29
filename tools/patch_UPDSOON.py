#!/usr/bin/env python3
"""patch UPDSOON (owner 12/28: his computer still showed the version from before his own correction). An open copy waited for 3 quiet minutes on a main
screen, or 10 minutes put away; a computer in use all day has neither. Now a waiting version is also taken
  * at a tap on a tab of the left menu (he lands on that page) or on a company in the switch at the logo,
  * when he comes back to the window after a minute or more,
only when nothing is open, typed, chosen, recording, uploading or waiting to be sent. While something is: one quiet line in the top bar, "New version ready ·
Update" (saves first, or says what is still open); after a day the line says how old the copy is. Never twice in 10 minutes, never twice for one version.
The version check is the one the page already makes: no new timer, no new call.
The code is in tools/bootwatch_late.js; this puts the page's copy of it (notes dropped, as patch BOOTWATCH makes it) in index.html.
Test: tools/tests/test_UPDSOON.mjs. Idempotent."""
import os, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(H), 'index.html')
t = open(P, encoding='utf-8', errors='surrogateescape', newline='').read()
gen = subprocess.check_output([sys.executable, os.path.join(H, 'patch_BOOTWATCH.py'), '--print']).decode('utf-8').split('\n\0\n')[1]
assert 'gc-upd-line' in gen and '</script' not in gen.lower()
HEAD = '<script type="text/plain" id="gc-bw-late">\n'; assert t.count(HEAD) == 1
i = t.index(HEAD) + len(HEAD); j = t.index('</script>', i)
OLD = '  localStorage.setItem("grayco_view", "dashboard");\n'
NEW = """  var to = null; try { to = JSON.parse(sessionStorage.getItem('gc_upd_to') || 'null'); sessionStorage.removeItem('gc_upd_to'); } catch (e) {}   /* patch UPDSOON: after an update he is on the page he tapped */
  localStorage.setItem("grayco_view", to && /^\\w{2,40}$/.test(to.v || '') && Date.now() - to.at < 300000 ? to.v : "dashboard");
"""
done = t[i:j].rstrip('\n') == gen.rstrip('\n') and NEW in t
if done: print('UPDSOON: already patched'); sys.exit(0)
t = t[:i] + gen + '\n' + t[j:]
if NEW not in t:
    assert t.count(OLD) == 1; t = t.replace(OLD, NEW)
open(P + '.tmp', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(P + '.tmp', P); print('UPDSOON: patched')
