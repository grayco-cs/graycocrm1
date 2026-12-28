#!/usr/bin/env python3
"""patch JOBREAD (12/28, found by the checker's shuffled day 16072; live has it too): the job list is only sent after the office's copy was really read (READFIRST, for the job list's own guard).
Right before the job list goes up the guard reads the office's copy and combines the two. When that read was answered with an error, or not at all, the list went up as it was, over a photo or a note another
person had put on a job in between; and because it had been in the office once, the phone that made it took it for removed by somebody. Now it is held and goes up on the next try, as it already was
for a read that is slow. A read that is refused (no right to it) goes as before.
index.html. Idempotent. usage: python3 tools/patch_JOBREAD.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("      .then(function(r){ return r && r.ok ? r.json() : null; })\n      .then(function(rows){ var v = rows && rows[0] && rows[0].value; var ra =",
  "      .then(function(r){ if(!r || r.status >= 500 || r.status === 408 || r.status === 429) return 'slow'; return r.ok ? r.json() : null; })   /* patch JOBREAD: not read = not sent, held like a slow answer */\n      .then(function(rows){ if(rows === 'slow') return 'slow'; var v = rows && rows[0] && rows[0].value; var ra ="),
 ("                }, function(){ try{ if(fixBody(b)) ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){} return nf.call(self2, inp, ini); }); };",
  "                }, function(){ return Promise.reject(new Error('held: the cloud could not be read — the job list goes up on the next try')); }); };   /* patch JOBREAD */"),
]
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch JOBREAD' in t: print('index.html: already patched'); sys.exit(0)
for a, b in PAIRS:
    if t.count(a) != 1: print('patch_JOBREAD: a place %d times: %s' % (t.count(a), a[:110])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched JOBREAD')
