#!/usr/bin/env python3
"""patch LEADSRCPR (12/8: a Lead Inbox lead from Memphis Reprographics' plan room came in as source "Other"): the server
(netlify/functions/bid-inbox.js planRoomSource) now names the plan room the prime / sub rule recognizes — 'MR Plan Room',
'A2H Plan Room'. Here: those two are options in the Lead Inbox's Source filter (SRC_LIST), the same way the others are.
Idempotent: asserts its anchor once; prints "already patched" on a rerun."""
import sys
P = 'index.html'
MARK = '/* patch LEADSRCPR */'
a = """var SRC_LIST = ['BuildingConnected', 'PlanHub', 'A&B Planroom', 'RKA Planroom', 'GC direct', 'Government', 'RoofScout', 'Website (grayco-cs.com)', 'Business Brain', 'Other'];   /* patch WEB */"""
b = """var SRC_LIST = ['BuildingConnected', 'PlanHub', 'A&B Planroom', 'RKA Planroom', 'MR Plan Room', 'A2H Plan Room', 'GC direct', 'Government', 'RoofScout', 'Website (grayco-cs.com)', 'Business Brain', 'Other'];   /* patch WEB */ """ + MARK
src = open(P, encoding='utf-8').read()
if MARK in src:
    print(P, 'already patched'); sys.exit(0)
assert src.count(a) == 1, src.count(a)
open(P, 'w', encoding='utf-8').write(src.replace(a, b))
print(P, 'patched')
