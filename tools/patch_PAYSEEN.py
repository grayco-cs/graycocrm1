#!/usr/bin/env python3
"""patch PAYSEEN (12/24): "Saved for everyone" only after the shared list was read back and really has it. Two computers sending at the same moment, or a send that
   hung, was given up and landed after all, left the shared list without a payment while the page called it saved. What is missing goes up again; a send
   that is given up is also stopped. Changes index.html and tools/acctstick_tail.js (the block's source). A second run says "already patched"."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); MARK = 'patch PAYSEEN'
def swap(t, a, b):
    if t.count(a) != 1: sys.exit('PAYSEEN: %d places instead of 1: %s' % (t.count(a), a[:90]))
    return t.replace(a, b)
STICK = [
 ("function cloudPut(value){\n", "/* patch PAYSEEN: does the shared copy lack something this page has decided? (it is not changed here) */\nfunction lacks(d){ try { return mergeInto(clone(isObj(d) ? d : {}), DL); } catch (e) { warn(e); return false; } }\nfunction cloudPut(value, stop){\n"),
 ("  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers:", "  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', signal: stop ? stop.signal : undefined, headers:"),
 ("var ok = false; try { ok = await Promise.race([cloudPut({ v: 1, at: nowIso(), d: DL }), new Promise(function(res){ later(function(){ res(false); }, 30000); })]); } catch (e) { warn(e); } SENDING = false;\n",
  "var ok = false, stop = typeof W.AbortController === 'function' ? new W.AbortController() : null, done = false;\n    try { ok = await Promise.race([cloudPut({ v: 1, at: nowIso(), d: DL }, stop), new Promise(function(res){ later(function(){ if (!done && stop) stop.abort(); res(false); }, 30000); })]); } catch (e) { warn(e); } done = true;\n    if (ok) { var seen = await cloudGet(); if (seen === undefined) ok = false; else if (lacks(seen.v && seen.v.d)) DIRTY = true; }   /* patch PAYSEEN: read back before it counts as saved */\n    SENDING = false;\n"),
 ("    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { LEDGER_OK = true;", "    if (!DIRTY && !SENDING && lacks(c.v && c.v.d)) { DIRTY = true; schedulePush(); }   /* patch PAYSEEN */\n    if (c.v && isObj(c.v.d) && mergeInto(DL, c.v.d)) { LEDGER_OK = true;"),
]
def main():
    p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8', newline='').read(); q = os.path.join(here, 'acctstick_tail.js')
    if MARK in t: print('already patched'); return
    i = t.index('>', t.index('<script id="gc-patch-acctstick">')) + 1; e = t.index('</script>', i); b = t[i:e]
    for x, y in STICK: b = swap(b, x, y)
    open(p, 'w', encoding='utf-8', newline='').write(t[:i] + b + t[e:]); open(q, 'w', encoding='utf-8', newline='').write(b.strip('\n') + '\n'); print('patched')
main()
