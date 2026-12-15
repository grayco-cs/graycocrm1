#!/usr/bin/env python3
"""PORTALCHOICES (owner 12/15): "Make sure customer portals have choices on their portal for their jobs, whether it's roofing,
painting, etc." The CRM side: the block is tools/portalchoices.js (word for word), placed right after patch SEL; it loads
portalchoices-core.js (shared with the portal page and netlify/functions/_lib/portalchoices.js). Also here:
  * patch CH's "Your selections" sheet / text leave out the by-category records (they have their own portal card);
  * the ✅ Approvals labels / icon for kind pchoice_submit ("Customer submitted choices") and the office kinds list.
Idempotent: run it again and nothing changes."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
s = open(p, encoding='utf-8').read()
blk = open(os.path.join(here, 'portalchoices.js'), encoding='utf-8').read().strip()
MARK = '<script id="gc-patch-portalchoices">'
if MARK in s:
    print('PORTALCHOICES already patched'); sys.exit(0)

def once(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: print('PORTALCHOICES: anchor count %d != %d: %s' % (c, n, old[:80])); sys.exit(1)
    s = s.replace(old, new)

i = s.find('<script id="gc-patch-sel">'); e = s.find('</script>', i)
if i < 0 or e < 0: print('PORTALCHOICES: patch SEL not found'); sys.exit(1)
e += len('</script>')
s = s[:e] + '\n' + blk + s[e:]

F = ".filter(function(c){ return !c.pc; })"
once("  var p = proj(pid) || {}, pm = pmOf(p), list = jobChoices(pid);\n",
     "  var p = proj(pid) || {}, pm = pmOf(p), list = jobChoices(pid)" + F + ";   /* PORTALCHOICES: by-category choices have their own portal card */\n")
once("  var p = proj(pid) || {}, pm = pmOf(p), list = jobChoices(pid), today =",
     "  var p = proj(pid) || {}, pm = pmOf(p), list = jobChoices(pid)" + F + ", today =")
once("  var list = jobChoices(pid);\n  if (!list.length) return '<div style=\"color:#55626F;font-size:14px;padding:6px 0\">No choices yet. Add one below.</div>';",
     "  var list = jobChoices(pid)" + F + ";\n  if (!list.length) return '<div style=\"color:#55626F;font-size:14px;padding:6px 0\">No choices yet. Add one below.</div>';")
once("var KIND = { portal_signup:'Portal sign-up: match a job',", "var KIND = { pchoice_submit:'Customer submitted choices' /*PORTALCHOICES*/, portal_signup:'Portal sign-up: match a job',", 2)
once("var ICON = { bid_review:'📨' /*BIDPDF2*/,", "var ICON = { pchoice_submit:'🎨' /*PORTALCHOICES*/, bid_review:'📨' /*BIDPDF2*/,")
once("  selection_sign: 'Selections to sign', co: 'Change order',", "  selection_sign: 'Selections to sign', pchoice_submit: 'Customer submitted choices', co: 'Change order',")
once("  selection_sign: '🎨', co: '📝',", "  selection_sign: '🎨', pchoice_submit: '🎨', co: '📝',")
once('var AP4K_OFFICE = ["portal_publish",', 'var AP4K_OFFICE = ["pchoice_submit","portal_publish",')
open(p, 'w', encoding='utf-8').write(s)
print('PORTALCHOICES patched')
