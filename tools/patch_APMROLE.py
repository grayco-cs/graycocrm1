#!/usr/bin/env python3
"""Idempotent patch APMROLE (owner 12/10): "Assistant project manager isn't a role yet, make it. I'm putting him as super right now."
The Assistant Project Manager (APM) becomes a role in every role picker and works as the union of the Project Manager and the
Superintendent for access, the pick-lists and the alerts — never owner / admin / payroll / accounting. Gated by role, never by name.
  1. ⚙ Admin → 👤 Employees → Role: + "Assistant Project Manager" (the page's role list zx); a record whose role is not in the list
     (an older "Assistant PM" / "APM") keeps showing its own role, so Save never changes it.
  2. The role → tabs table (Ux): "Assistant Project Manager" = the Project Manager's tabs + the Superintendent's (used when an admin
     opens a person); the signed-in APM's menu gets the missing Superintendent tabs (tools/apmrole_tail.js, after patch RP's menu).
  3. Labels: the staff profile picker / 👁 View as say "Assistant Project Manager (APM)".
  4. Job team (PMG): the PM pick-list has the APMs too (they own jobs); the Super list already has them. Admin roles list: the new name.
  5. _gcIsPM (the diamond-button scope helper): an APM counts as a PM.
  6. SUPERVIS / SUPERPORTAL: an APM is also a super — the jobs where they are the superintendent, the super's portal powers there.
  7. Role holders: "the Superintendent" with nobody in that role → the APM (letters, the call list).
  8. positions-team.js (➕ Add a person): the block copied into the page is refreshed from netlify/functions/_lib/positions-team.js.
Runtime: tools/apmrole_tail.js (appended). Console: window._gcApm.state()
Usage: python3 tools/patch_APMROLE.py [index.html]"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_APMROLE__'
if MARK in t:
    print('APMROLE: already patched'); sys.exit(0)
for need in ('__GC_PATCH_PMG__', '__GC_PATCH_APMLEADS__', '__GC_PATCH_SAFETYTRAIN__', '__GC_PATCH_SUPERPORTAL__', '__GC_PATCH_POSTEAM__'):
    assert need in t, 'APMROLE needs ' + need

def once(old, new, n=1):
    global t
    c = t.count(old); assert c == n, ('APMROLE anchor', c, old[:110]); t = t.replace(old, new)

# 1. the Employees role list (+ the new role, after Project Manager) and the role select keeps an unlisted role
once('zx=["Admin","Project Manager","Estimator","Insurance","Mitigation","Superintendent","Office Manager","Field Supervisor","Crew Lead","Marketing Manager"],Ux={',
     'zx=["Admin","Project Manager","Assistant Project Manager"/* patch APMROLE */,"Estimator","Insurance","Mitigation","Superintendent","Office Manager","Field Supervisor","Crew Lead","Marketing Manager"],Ux={')
once('children:zx.map(Te=>e.jsx("option",{children:Te},Te))',
     'children:(K.role&&zx.indexOf(K.role)<0?zx.concat([K.role]):zx)/* patch APMROLE: an unlisted role (an older "Assistant PM") stays as it is */.map(Te=>e.jsx("option",{children:Te},Te))')

# 2. the role → tabs table: the APM = the PM's tabs + the Superintendent's
m_pm = re.search(r'"Project Manager":\[([^\]]*)\],Estimator:\["dashboard","leads"', t)
m_su = re.search(r'Superintendent:\[([^\]]*)\],"Office Manager":\[', t)
assert m_pm and m_su, 'APMROLE: the Ux tab lists'
pm = re.findall(r'"([a-z0-9_]+)"', m_pm.group(1)); su = re.findall(r'"([a-z0-9_]+)"', m_su.group(1))
assert 'dailylogs' in pm and 'sitebook' in su and 'payroll' not in pm + su and 'admin' not in pm + su
un = [x for x in pm if x != 'myprofile'] + [x for x in su if x not in pm and x != 'myprofile'] + ['myprofile']
once('"todo","approvals"],Estimator:["dashboard","leads"',
     '"todo","approvals"],"Assistant Project Manager":[' + ','.join('"' + x + '"' for x in un) + ']/* patch APMROLE: PM + Superintendent */,Estimator:["dashboard","leads"')

# 3. labels
once("['apm', 'Assistant PM (APM)']", "['apm', 'Assistant Project Manager (APM)']")
once("['Assistant PM', 'Assistant PM (APM)']", "['Assistant PM', 'Assistant Project Manager (APM)']", 2)

# 4. Job team (PMG)
once('/*JOBTEAM*/ function jobPms(){ return active(allUsers()).filter(function(u){ return isPm(u) || isAdminUser(u); }); }',
     '/*JOBTEAM*/ function jobPms(){ return active(allUsers()).filter(function(u){ return isPm(u) || isApm(u) || isAdminUser(u); }); }   /* patch APMROLE: an APM can own jobs */')
once("base.concat(['Project Manager', 'Assistant PM', 'Superintendent'])", "base.concat(['Project Manager', 'Assistant Project Manager', 'Superintendent'])   /* patch APMROLE */")

# 5. the diamond-button PM scope
once("      return !!(mu && mu.role==='Project Manager');\n    }catch(e){ return false; }\n  };\n  window._gcMyNameForScope",
     "      return !!(mu && (mu.role==='Project Manager' || (window._gcApmRole && window._gcApmRole(mu.role))));   /* patch APMROLE */\n    }catch(e){ return false; }\n  };\n  window._gcMyNameForScope")

# 6. an APM is also a super (SUPERVIS, SUPERPORTAL)
once("/^(superintendent|field supervisor)$/i.test(String(W._gcRP.role() || '').trim())); } catch (e) { return false; } }",
     "(/^(superintendent|field supervisor)$/i.test(String(W._gcRP.role() || '').trim()) || !!(W._gcIAmApm && W._gcIAmApm()))); } catch (e) { return false; } }   /* patch APMROLE: an APM is also a super */")
once("function isSuper(){ var r = role(); return /^(superintendent|field supervisor)$/i.test(r)",
     "function isSuper(){ var r = role(); if (W._gcIAmApm && W._gcIAmApm()) return true;   /* patch APMROLE: an APM is also a super */\n  return /^(superintendent|field supervisor)$/i.test(r)")

# 7. role holders: no Superintendent → the APM
once("  var t = TESTS[role]; if (!t) return null;\n  return users().filter(function(u){ return isActive(u) && t(u); })[0] || null;\n",
     "  var t = TESTS[role]; if (!t) return null;\n  var hit = users().filter(function(u){ return isActive(u) && t(u); })[0] || null;\n"
     "  if (!hit && role === 'super') hit = users().filter(function(u){ return isActive(u) && TESTS.apm(u); })[0] || null;   /* patch APMROLE: APMs are also supers */\n"
     "  return hit;\n")

# 8. positions-team.js (the block patch POSTEAM copies in verbatim)
CB, CE = '/* ── positions-team.js (begin) ── */', '/* ── positions-team.js (end) ── */'
team = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'positions-team.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in team.lower()
a, b = t.find(CB), t.find(CE)
assert a > 0 and b > a and t.count(CB) == 1 and t.count(CE) == 1, 'APMROLE: the positions-team block'
t = t[:a + len(CB)] + '\n' + team + '\n' + t[b:]

# 9. the runtime
tail = open(os.path.join(ROOT, 'tools', 'apmrole_tail.js'), encoding='utf-8').read()
assert '</script>' not in tail and MARK in tail
t = t.rstrip('\n') + '\n<script id="gc-patch-apmrole">\n' + tail + '</script>\n'
assert t.count('<script id="gc-patch-apmrole">') == 1 and t.count('if (W.__GC_PATCH_APMROLE__) return;') == 1
open(p, 'w', encoding='utf-8').write(t)
print('APMROLE: patched')
