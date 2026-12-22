#!/usr/bin/env python3
"""Idempotent patch ONECARD (12/22): a lead the office sends in has ONE card on the admin's Approvals. When the list was built a moment before
the lead-origin rules loaded, the "Assign this lead" copy stayed until some lead changed. Usage: python3 tools/patch_ONECARD.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(path, encoding='utf-8').read()
A = """  try { sig += '|' + (typeof W._gcAppLeadKey === 'function' ? W._gcAppLeadKey() : ''); } catch (e) {}   /* APPLEADS */
  if (MEMO && MEMO.sig === sig) return MEMO.items;"""
B = A.replace("  if (MEMO &&", "  sig += '|' + !!(W._gcLeadsToAssign && W._gcLeadsToAssign.__gcLeadOrigin);   /* patch ONECARD */\n  if (MEMO &&")
if B in t: print('already patched'); sys.exit(0)
assert t.count(A) == 1
open(path, 'w', encoding='utf-8').write(t.replace(A, B)); print('patched')
