#!/usr/bin/env python3
"""patch CHKCENTS (code check 12/25, money 9): the screens a check is written from show the cents.
  python3 tools/patch_CHKCENTS.py [index.html]

Checks to write, Record a check, the sub payment chain and "Checks to be made" in Financials rounded to whole dollars: a $1,234.56
check read $1,235 beside "Mark Written (paid)".
Idempotent: a re-run prints "already patched". Every anchor must be there the expected number of times.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* patch CHKCENTS'
EDITS = [   # (what, times, old, new)
 ('record a check', 1,
r"""/* ===== GrayCo Record a Check — customer payment (marks job paid) or employee check ===== */
(function(){
  function money(n){ return '$'+Math.round(parseFloat(n)||0).toLocaleString(); }
""",
r"""/* ===== GrayCo Record a Check — customer payment (marks job paid) or employee check ===== */
(function(){
  function money(n){ return '$'+(parseFloat(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }   /* patch CHKCENTS */
"""),
 ('checks to write', 1,
r"""/* ===== GrayCo Check Approval — checks route to Owner 1/Owner 2 for sign-off ===== */
(function(){
  function money(n){ return '$'+Math.round(parseFloat(n)||0).toLocaleString(); }
""",
r"""/* ===== GrayCo Check Approval — checks route to Owner 1/Owner 2 for sign-off ===== */
(function(){
  function money(n){ return '$'+(parseFloat(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }   /* patch CHKCENTS */
"""),
 ('sub payment chain', 1,
r"""/* ===== GrayCo Sub Payment Chain: PM approves -> office check -> owner signs ===== */
(function(){
  var WEEK_MS = 7*24*60*60*1000;
  function money(n){ return '$'+Math.round(parseFloat(n)||0).toLocaleString(); }
""",
r"""/* ===== GrayCo Sub Payment Chain: PM approves -> office check -> owner signs ===== */
(function(){
  var WEEK_MS = 7*24*60*60*1000;
  function money(n){ return '$'+(parseFloat(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }   /* patch CHKCENTS */
"""),
 ('checks to be made', 1,
r"""      // ── CHECKS TO BE MADE (subs + employees) ──
      (function(){
""",
r"""      // ── CHECKS TO BE MADE (subs + employees) ──
      (function(){
        function money(n){ return '$'+(parseFloat(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }   /* patch CHKCENTS */
"""),
]
src = open(path, encoding='utf-8', newline='').read()
if MARK in src:
    print('already patched'); sys.exit(0)
for name, want, old, new in EDITS:
    n = src.count(old)
    if n != want: sys.exit('CHKCENTS: "%s" found %d times, expected %d — nothing written' % (name, n, want))
for name, want, old, new in EDITS: src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('patched: CHKCENTS')
