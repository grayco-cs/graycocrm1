#!/usr/bin/env python3
"""TAPAWAY (owner 12/23): nothing opens by itself when the app or the CRM opens, and a pop-up or notice closes with a tap anywhere outside it.
  1. tools/tapaway_block.js: the tap-anywhere rule (a finger too).
  2. These no longer open by themselves; what they said stays where it already is: the approvals count card (the badge), two "New here?" cards
     (❓ Help), the "Connect your Google account" bar (My Profile / Settings), the weekly backup bar (Admin → backup; the cloud backs up nightly).
Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); o = t; M = '/* patch TAPAWAY: never by itself */'
def once(a, b):
    global t
    if b in t: return
    if t.count(a) != 1: sys.exit('TAPAWAY: %d x %s' % (t.count(a), a[:80]))
    t = t.replace(a, b)
once('  function showEntryAlert(){\n', '  function showEntryAlert(){ return; ' + M + '\n')
once('if (!localStorage.getItem("_helpShown")) {', 'if (false && !localStorage.getItem("_helpShown")) { ' + M)
once("      if(localStorage.getItem('gc_help_welcomed')==='1') return;\n", "      return; " + M + "\n      if(localStorage.getItem('gc_help_welcomed')==='1') return;\n")
once("  function showBanner(){\n    if(!onDash()){ var _nd", "  function showBanner(){ return; " + M + "\n    if(!onDash()){ var _nd")
once("  function checkWeekly(){\n", "  function checkWeekly(){ return; " + M + "\n")
once('  D.body.appendChild(t);\n  var lift0 = ', '  D.body.appendChild(t); if (!force) markSeen();   /* patch TAPAWAY (owner 12/23): a new hire sees it once, never again by itself; a tap anywhere closes it */\n  var lift0 = ')   # tools/pmjan_block.js is the same
T, E = '<script id="gc-patch-tapaway">\n', '\n</script><!-- /gc-patch-tapaway -->'
b = open(os.path.join(here, 'tapaway_block.js'), encoding='utf-8').read().strip()
if T in t: i = t.index(T) + len(T); j = t.index(E, i); t = t[:i] + b + t[j:]
else:
    a = '<script id="gc-patch-quickest">'
    if t.count(a) != 1: sys.exit('TAPAWAY: anchor')
    t = t.replace(a, T + b + E + '\n' + a)
if t == o: print('TAPAWAY: already patched')
else: open(p, 'w', encoding='utf-8', newline='').write(t); print('TAPAWAY: patched')
