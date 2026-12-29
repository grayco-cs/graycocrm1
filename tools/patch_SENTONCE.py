#!/usr/bin/env python3
"""patch SENTONCE (12/28): a list is not sent again and again while nobody works (tools/tests/test_OFFCHECK2_fn.mjs KIND=five QUIET=4).
The second uploader joins this computer's list with the office's, writes the joined list to the disk, sends it and remembers how long it was. A disk write that differs only in save times is left out on
purpose (IFSAME), so the disk can stay shorter than what was sent: every pass thought the list had changed and sent the whole list again, about every 3 minutes, from every such computer, for ever.
Now it also remembers which list on the disk it sent. Run twice: "already patched"."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else root
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch SENTONCE' in t: print('SENTONCE: already patched'); sys.exit(0)
R = [("  var _busy=false, _lastPush={}, _sinceMem='', _doneAt={};", "  var _busy=false, _lastPush={}, _lastFrom={}, _sinceMem='', _doneAt={};"),
 ("        if(_lastPush[key]===sig) continue;   // unchanged since last push\n", "        if(_lastPush[key]===sig || _lastFrom[key]===sig) continue;   // unchanged since last push   /* patch SENTONCE: or this very list was sent, joined with the office's */\n"),
 ("        _lastPush[key]=JSON.stringify(val).length+':'+(Array.isArray(val)?val.length:0);\n      }catch(e){}\n", "        _lastPush[key]=JSON.stringify(val).length+':'+(Array.isArray(val)?val.length:0); _lastFrom[key]=sig;\n      }catch(e){}\n")]
for a, b in R:
    if t.count(a) != 1: print('SENTONCE: place found %d times, nothing changed: %s' % (t.count(a), a[:80])); sys.exit(1)
    t = t.replace(a, b)
open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p); print('SENTONCE: patched')
