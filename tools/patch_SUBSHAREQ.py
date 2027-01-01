#!/usr/bin/env python3
"""patch SUBSHAREQ (field phones, 12/30): the "Trade contacts for the customer" strip asked the server on every job page, also for people
whose role gets a plain no (crew, field): a strip that never filled and a refused call every two minutes. After the first no the strip is gone
and nothing is asked again for that person on THAT JOB today (a PM's no on another PM's job never hides it on his own).
Same words in tools/subcontact_tail.js. A second run changes nothing."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = [
 ("function load(pid){ return api({ op: 'get', projectId: s(pid) }).then(function(j){ if (j && j.ok)",
  """/* patch SUBSHAREQ: a person the server says no to is not asked again for that job (today), and has no strip there */
function whoDay(pid){ var u = {}; try { u = JSON.parse(W.localStorage.getItem('grayco_user') || '{}') || {}; } catch (e) {} u = u.user || u; return s(u.email || u.id) + '|' + new Date().toDateString() + '|' + s(pid); }
var NO = {}; try { NO = JSON.parse(W.sessionStorage.getItem('gc_subc_no') || '{}') || {}; } catch (e) {}
function load(pid){ return api({ op: 'get', projectId: s(pid) }).then(function(j){ if (j && j.__status === 403) { NO[whoDay(pid)] = 1; try { W.sessionStorage.setItem('gc_subc_no', JSON.stringify(NO)); } catch (e) {} W.setTimeout(tick, 0); } if (j && j.ok)"""),
 ("    var A = anchors(), ok = [];", "    var A = anchors().filter(function(a){ return !NO[whoDay(a.pid)]; }), ok = [];   /* patch SUBSHAREQ */"),
]
for f in ('index.html', 'tools/subcontact_tail.js'):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read()
    if 'patch SUBSHAREQ' in t: print('SUBSHAREQ: already patched', f); continue
    for a, b in P: assert t.count(a) == 1, (f, a[:50]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('SUBSHAREQ: patched', f)
