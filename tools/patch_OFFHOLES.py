#!/usr/bin/env python3
"""patch OFFHOLES (12/28): the last three holes when several people and devices write at once (tools/tests/test_OFFCHECK_fn.mjs KIND=shut, back, bill).
A. A note (any entry a person put into a record) typed and the page closed before it was sent, while a coworker worked on the same job: the join with the office's copy skips entries without a
   number, and "this computer has more than the office" does not look at them either, so it was neither shown nor sent. Now what a person put in is written down on this computer at once and
   crossed off when the office has it; until then every copy of that record gets it back. Only what was typed HERE, so a note a coworker took off does not return from an old list.
B. What a person took off was remembered three days, also after the office had it, so something a coworker put back was taken off again. Crossed off as soon as the upload is answered; and the
   record itself says "taken off" / "put back" (itemsOff), for a page that closed before the answer.
C. A bill's lines have no number of their own, so lines and amount were joined word by word: the lines of one person with the amount of the other. Now lines and amount are ONE thing: the newest
   change wins whole, the other version goes into the bill's history (payHistory, kind "bill"), all payments of both stay.
index.html (the block is word for word tools/typedkeep_block.html) and tools/acctstick_tail.js. Run twice: "already patched"."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); MARK = 'patch OFFHOLES'
def rd(p): return open(p, encoding='utf-8', newline='').read()
def wr(p, s): open(p + '.tmp', 'w', encoding='utf-8', newline='').write(s); os.replace(p + '.tmp', p)
A1 = ("    if (paySeen(L, f) && s(E.h !== undefined ? E.h : E.at) < IV().payKnown(r)) return;   /* patch PAYKEEP */\n",
      "    if (L === 'invs' && (f === 'amt' || f === 'amount' || f === 'total') && arr(r.lines).length && W._gcTypedKeep && W._gcTypedKeep.bills) return;   /* patch OFFHOLES: the amount goes with its lines, never alone */\n")
A2 = ("var META = /^(id|_id|updatedAt|updated_at|savedAt|modified|modifiedAt|lastModified|updatedBy|createdAt|created|_fe|__.*)$/;",
      "var META = /^(id|_id|updatedAt|updated_at|savedAt|modified|modifiedAt|lastModified|updatedBy|createdAt|created|billAt|billBy|_fe|__.*)$/;   /* patch OFFHOLES: + when a bill's lines and amount were made */")
A3 = ("    if (typeof fn === 'function') fn(function(prev){ var g = Array.isArray(prev) ? guard(L, payKeep(L, prev)) : prev; return g; });\n",
      "    var TKP = L === 'invs' && W._gcTypedKeep && W._gcTypedKeep.prog; if (TKP) TKP(true);   /* patch OFFHOLES: this program, not a person */\n    try { if (typeof fn === 'function') fn(function(prev){ var g = Array.isArray(prev) ? guard(L, payKeep(L, prev)) : prev; return g; }); } finally { if (TKP) TKP(false); }\n")
P = [
 ("    _gcsvLastAuto = Date.now();\n    try{ if(window._gcPushAll) window._gcPushAll(); }catch(e){}\n",
  "    _gcsvLastAuto = Date.now();\n    try{ var _tk = window._gcTypedKeep; if(_tk && _tk.unsent) _tk.unsent().forEach(function(k){ if(SYNC_KEYS.indexOf(k) >= 0) _idbSnapshot[k] = '__gc_local_differs__'; }); }catch(e){}   /* patch OFFHOLES */\n    try{ if(window._gcPushAll) window._gcPushAll(); }catch(e){}\n", 1),
 ("  var nf = window.fetch; if(!nf || nf.__gcxBase) return;\n",
  "  var nf0 = window.fetch; if(!nf0 || nf0.__gcxBase) return;\n  var nf = function(input, init){ var TK = window._gcTypedKeep, z = TK && TK.wire && init && typeof init.body === 'string' ? TK.wire(input, init) : null; if(!z) return nf0.apply(this, arguments); return nf0.call(this, input, z.init).then(function(r){ z.done(r); return r; }); };   /* patch OFFHOLES: the last look at what goes up, and the office's answer */\n", 1),
 ("        l.forEach(function(x){ if(!x || typeof x !== 'object' || x.id == null || o[String(x.id)]) return;",
  "        if(window._gcTypedKeep && window._gcTypedKeep.owes && window._gcTypedKeep.owes('projects', r.id, f, k[f])){ var tq = r.id + '|' + f + '|owed'; if((_gcsvItemTries[tq] = (_gcsvItemTries[tq] || 0) + 1) <= 10) hit = true; }   /* patch OFFHOLES: an entry without a number, typed here and not in the office yet */\n        l.forEach(function(x){ if(!x || typeof x !== 'object' || x.id == null || o[String(x.id)]) return;", 1),
 ("    try{ if(window._gcsvSent) window._gcsvSent(b.key, b.value); }catch(_sb){}   /* SWAPBACK: this device's own rows, before the cloud's are joined in */\n",
  "    try{ if(b.key === 'invs' && window._gcTypedKeep && window._gcTypedKeep.bills) window._gcTypedKeep.bills(cloud); }catch(_bl){}   /* patch OFFHOLES */\n", 2),
]
def add(s, name, a, b, how):
    if not how: return s
    n = s.count(a)
    if n != 1: print('OFFHOLES: %s: place found %d times, nothing changed: %s' % (name, n, a[:90])); sys.exit(1)
    return s.replace(a, b if how == 1 else a + b)
p = sys.argv[1] if len(sys.argv) > 1 else root
if os.path.isdir(p): p = os.path.join(p, 'index.html')
block = rd(os.path.join(here, 'typedkeep_block.html')).rstrip('\n') + '\n'; t = t0 = rd(p)
if MARK not in block: print('OFFHOLES: tools/typedkeep_block.html is an older one'); sys.exit(1)
i = t.index('<script id="gc-patch-typedkeep">'); j = t.index('</script>\n', i) + 10
if t[i:j] != block: t = t[:i] + block + t[j:]
if MARK + ': the last look' not in t:
    for x in P: t = add(t, 'index.html', *x)
    t = add(t, 'index.html', A1[0], A1[1], 2); t = add(t, 'index.html', A2[0], A2[1], 1); t = add(t, 'index.html', A3[0], A3[1], 1)
if t != t0: wr(p, t)
print('index.html: ' + ('patched' if t != t0 else 'already patched'))
q = os.path.join(here, 'acctstick_tail.js'); s = rd(q)
if MARK in s: print('tools/acctstick_tail.js: already patched')
else: wr(q, add(add(add(s, 'acctstick_tail.js', A1[0], A1[1], 2), 'acctstick_tail.js', A2[0], A2[1], 1), 'acctstick_tail.js', A3[0], A3[1], 1)); print('tools/acctstick_tail.js: patched')
