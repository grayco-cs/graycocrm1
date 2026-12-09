#!/usr/bin/env python3
"""Idempotent patch ADDR5792 (owner 12/9: "didn't I say our address is actually 5792"): GrayCo is at
5792 Ferguson Rd, Bartlett, TN 38134. The code defaults were already 5792 (r121); this patch makes the leftovers show it:
  - GC_BRAND brandHtml(): a saved paper (estimate / proposal HTML rendered before 12/4) that still says the old number
    is shown with 5792.
  - window._gcCo.letterhead(): an empty company address (any company — Mitigation / Environmental share the office) falls
    back to the company address setting; a saved company address with the old number reads 5792.
  - the welcome-packet "Office" block: an empty companyAddress shows the full address, not just "Bartlett, TN".
  - the owners' to-dos (gc_office_tasks): a to-do that still tells someone to use the old number (Google Business
    profile, W-9, USPS, bank …) is corrected the next time an admin opens the CRM (the same save path as the seeds).
The old number is written as 5796\\s+Ferguson in the regexes so a plain search for the old address finds only the
bill-matching alias in netlify/functions/_lib/shipto.js.
Usage: python3 tools/patch_ADDR5792.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch ADDR5792 */'
if MARK in t:
    print('ADDR5792: already patched'); sys.exit(0)


def once(old, new):
    global t
    c = t.count(old)
    assert c == 1, ('ADDR5792 anchor', c, old[:90])
    t = t.replace(old, new)


# 1. a saved paper shows 5792
once(".replace(/\\b40(?:07|14) Broadway Rd,? Bartlett,? TN 38135/g, B.address);   /* patch ADDR2: a saved paper shows today's address */",
     ".replace(/\\b40(?:07|14) Broadway Rd,? Bartlett,? TN 38135/g, B.address)   /* patch ADDR2: a saved paper shows today's address */\n"
     "    .replace(/\\b5796(\\s+)Ferguson\\b/g, '5792$1Ferguson');   " + MARK + " /* the owner 12/9: the address is 5792, never 5796 */")

# 2. a company's letterhead: empty → the company address setting; the old number → 5792
once("function letterhead(id){ var c = get(id), a = c.address; if (!a && c.id === 'construction') {",
     "function letterhead(id){ var c = get(id), a = String(c.address || '').replace(/\\b5796(\\s+)Ferguson\\b/g, '5792$1Ferguson'); /* patch ADDR5792: every company falls back to the office address */ if (!a) {")

# 3. the welcome packet's Office block
once('${g.companyAddress||"Bartlett, TN"}',
     '${g.companyAddress||(window._gcCompanyAddress?window._gcCompanyAddress():"5792 Ferguson Rd, Bartlett, TN 38134")}')

# 4. the owners' to-dos that still name the old number
once("function seed(){\n  if (!isAdmin() || !users().length) return 0;",
     "/* patch ADDR5792: a to-do (label, note, checklist step) that still names the old number reads 5792 (owner 12/9) */\n"
     "function addrFixTasks(l){\n"
     "  var RX = /\\b5796(\\s+)Ferguson\\b/g, n = 0;\n"
     "  function fx(v){ return typeof v === 'string' && RX.test(v) ? (RX.lastIndex = 0, v.replace(RX, '5792$1Ferguson')) : (RX.lastIndex = 0, v); }\n"
     "  arr(l).forEach(function(t){\n"
     "    if (!t || typeof t !== 'object') return; var ch = false;\n"
     "    ['label', 'note', 'notes', 'title'].forEach(function(k){ var v = fx(t[k]); if (v !== t[k]) { t[k] = v; ch = true; } });\n"
     "    arr(t.items).forEach(function(i){ if (i && typeof i === 'object') { var v = fx(i.label); if (v !== i.label) { i.label = v; ch = true; } } });\n"
     "    if (ch) { t.updatedAt = nowIso(); n++; }\n"
     "  });\n"
     "  return n;\n"
     "}\n"
     "function seed(){\n  if (!isAdmin() || !users().length) return 0;")
once("  if (dueAddressTodo(l, true)) n++;\n  if (n) saveTasks(l);\n  return n;\n}",
     "  if (dueAddressTodo(l, true)) n++;\n  n += addrFixTasks(l);\n  if (n) saveTasks(l);\n  return n;\n}")

open(p, 'w', encoding='utf-8').write(t)
print('ADDR5792: patched')
