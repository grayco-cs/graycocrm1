#!/usr/bin/env python3
"""patch JOBITEMS (12/28, found by the checker's browser rounds): two people each add a question (RFI) to the same job and both stay.
The PM adds an RFI on his phone with no signal; the office adds another one on the same job; the signal comes back. The job with the newer time won whole: one of the two questions was gone, on every
screen (9 of 18 orders; 6 of 18 when the phone's save was answered with an error; the same with clocks 3 minutes apart). The lists inside a job that people add to are already put together item by
item (SAVES: material requests, visit notes, equipment, ...). RFIs and an account's work orders were not on that list. Both are never taken off by leaving them out (a work order is archived or
moved, an RFI is answered or reopened), so nothing comes back that somebody removed.
A job put together like this also gets a time 1 ms later than both copies. Before, it kept the newer copy's time, so it looked like something the office already had: a photo line added on the phone
just before the page was closed stayed on the phone, and a computer's screen did not draw the other person's question. index.html. Idempotent. usage: python3 tools/patch_JOBITEMS.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("function itemTs(x){ var t = ''; if(x) ['updatedAt','decidedAt',", "SUBL.push('rfis', 'workOrders');   /* patch JOBITEMS: questions (RFIs) and an account's work orders too */\nfunction itemTs(x){ var t = ''; if(x) ['updatedAt','decidedAt',"),
 ("    if(o){ out = out || list.slice(); out[i] = o; stats.subUnion", "    if(o){ var tMax = Math.max.apply(null, [r].concat(others).map(function(x){ return Date.parse(x.updatedAt || '') || 0; })); if(tMax) o.updatedAt = new Date(tMax + 1).toISOString();   /* patch JOBITEMS: put together = newer than both */\n      out = out || list.slice(); out[i] = o; stats.subUnion")]
for name in ('index.html',):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch JOBITEMS' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_JOBITEMS: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched JOBITEMS')
