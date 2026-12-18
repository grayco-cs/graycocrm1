#!/usr/bin/env python3
"""patch LSACALLRATE (owner 12/18: "After our pm clicks a lsa lead and calls them they have to enter appointment in the system and since
it's an lsa lead they need to imediatly be asked to fill in that it was a good lead on lsa … If they click on the lead and then don't add an
appointment then the job is considered a bad lead" + "they need to file these leads we give them" + "we have 48 hours … call back tomorrow").
  1. the LSACALLRATE block (tools/patch_LSACALLRATE_block.html): the "⚠ LSA rating required" bar, the good / bad card, Admin's
     "LSA ratings owed", "📞 Will call back tomorrow" — before the LEADMAKE block (after SENDPM). Server: netlify/functions/_lib/lsacall.js
  2. the SENDPM block (index.html + its copy tools/patch_SENDPM_block.html): the PM's lead page shows the callback button next to
     📅 Set appointment, and tells the block when a call / an appointment was logged (event gc-spm-logged).
Idempotent: a second run says "already patched". Usage: python3 tools/patch_LSACALLRATE.py (from anywhere)."""
import os, sys
H = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(H, '..', 'index.html')
SENDPM_COPY = os.path.join(H, 'patch_SENDPM_block.html')
MARK = '__GC_PATCH_LSACALLRATE__'
R = [
  ("    + lsaRow + made + '</div>'\n",
   "    + lsaRow + (W._gcLsaCall && lsa ? W._gcLsaCall.cbBtn(l) : '') + made + '</div>'   /* patch LSACALLRATE: 📞 Will call back tomorrow */\n"),
  ("function logT(l, body){ return api('POST', 'sendpm=1&log=1', Object.assign({ leadId: l.id, sid: sidFor(l) }, body)).then(function(j){ delete S.trailAt[s(l.id)]; trail(l.id, true); return j; }); }",
   "function logT(l, body){ return api('POST', 'sendpm=1&log=1', Object.assign({ leadId: l.id, sid: sidFor(l) }, body)).then(function(j){ delete S.trailAt[s(l.id)]; trail(l.id, true); try { W.dispatchEvent(new CustomEvent('gc-spm-logged', { detail: { lead: { id: l.id, inboxId: inboxIdOf(l) }, body: body, res: j } })); } catch (e) {} return j; }); }   /* patch LSACALLRATE: gc-spm-logged */"),
]
def apply_sendpm(t, where):
  for a, b in R:
    if b in t: continue
    n = t.count(a)
    if n != 1: print('anchor count', n, 'in', where, 'for', a[:90]); sys.exit(1)
    t = t.replace(a, b)
  return t

done = []
s = open(INDEX, encoding='utf-8').read()
blk = open(os.path.join(H, 'patch_LSACALLRATE_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
if MARK in s:   # an earlier LSACALLRATE block (the fixed top bar; owner 12/18: "not on my Home Screen") is replaced by today's block
  a0 = s.index('<script id="gc-patch-lsacallrate">'); a1 = s.index('</script>\n', a0) + len('</script>\n')
  if s[a0:a1] != blk:
    s = s[:a0] + blk + s[a1:]
    open(INDEX, 'w', encoding='utf-8').write(s); done.append('index.html (block updated)')
else:
  s = apply_sendpm(s, 'index.html')
  a = '<script id="gc-patch-leadmake">'
  if s.count(a) != 1: print('anchor count', s.count(a), 'for', a); sys.exit(1)
  s = s.replace(a, blk + a)
  open(INDEX, 'w', encoding='utf-8').write(s); done.append('index.html')
c = open(SENDPM_COPY, encoding='utf-8').read()
c2 = apply_sendpm(c, 'patch_SENDPM_block.html')
if c2 != c: open(SENDPM_COPY, 'w', encoding='utf-8').write(c2); done.append('patch_SENDPM_block.html')
print('LSACALLRATE patched: ' + ', '.join(done) if done else 'already patched')
