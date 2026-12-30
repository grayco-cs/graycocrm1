#!/usr/bin/env python3
"""patch TEAMPERF (owner 12/28: "I need to be able to show a report on how well they are doing in CRM ... what they are lacking in putting in system
what they can get better at full performance report"). Admins only: Team activity -> Performance, per person and for the team.

  python3 tools/patch_TEAMPERF.py [index.html]

The report is in its own files, loaded only when an admin opens it: teamperf-core.js (the arithmetic, tested by tools/tests/test_TEAMPERF_fn.mjs) and
teamperf.js (the screen). Nothing new is loaded when the CRM opens. In index.html the
block gc-patch-teamact gets the Performance button and its loader (word for word from tools/teamact.js, by tools/patch_TEAMACTIVITY.py).
A second run prints "already patched"."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
out = subprocess.run([sys.executable, os.path.join(HERE, 'patch_TEAMACTIVITY.py'), path], check=True, capture_output=True, text=True).stdout
ch = 'already patched' not in out
print('TEAMPERF: patched' if ch else 'TEAMPERF: already patched')
