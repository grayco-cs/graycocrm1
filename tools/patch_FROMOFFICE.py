#!/usr/bin/env python3
"""patch FROMOFFICE (12/29, tools/tests/test_SIGNALBACK_fn.mjs): a tick made with no signal goes up as soon as the signal is back.
The page keeps apart what a person changed here and what came in from the office (tools/typedkeep_block.html). The look-again after a refresh (tools/syncall.js) did not say that what it brings
comes from the office, so the office's copy counted as the person's own newer change. Now it says so.
index.html and tools/syncall.js (word for word in the page). Run twice: "already patched".
usage: python3 tools/patch_FROMOFFICE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))); MARK = 'patch FROMOFFICE'
A = [("      set(function(prev){\n        if (!isIdList(prev)) return prev;\n", "      var TK = W._gcTypedKeep, heal = function(prev){\n        if (!isIdList(prev)) return prev;\n"),
     ("        return m;\n      });\n    } catch (e) {}\n", "        return m;\n      };\n      set(TK && TK.from ? TK.from(heal) : heal);   /* patch FROMOFFICE: this comes from the office, no person did it */\n    } catch (e) {}\n")]
def go(name, pairs):
    p = os.path.join(R, name); t = open(p, encoding='utf-8', newline='').read(); n = 0
    for a, b in pairs:
        if b in t: continue
        if t.count(a) != 1: print('FROMOFFICE: %s: a place was found %d times: %s' % (name, t.count(a), a.strip()[:90])); sys.exit(1)
        t = t.replace(a, b); n += 1
    if n: open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p)
    print(name + ': ' + ('patched ' + MARK if n else 'already patched'))
if os.path.exists(os.path.join(R, 'tools/syncall.js')): go('tools/syncall.js', A)
go('index.html', A)
