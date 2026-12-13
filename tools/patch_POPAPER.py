#!/usr/bin/env python3
"""patch POPAPER — the supplier PURCHASE ORDER paper + QuickBooks sync retired (owner 12/13).

  python3 tools/patch_POPAPER.py [index.html]

  · netlify/functions/_lib/popaper.js → <script id="gc-patch-popaper-core"> (window.GCPoPaper: the same rules as the server)
  · tools/popaper_tail.js             → <script id="gc-patch-popaper">      (window._gcPoPaper: 🚚 POs on the job bar, the PO paper
    dialog — supplier / internal copy, ⬇ PDF, 🖨 Print, ✎ Edit, status, 📦 Mark received —, new PO from estimate / takeoff, the sent PDF
    filed in the job's documents, sent POs counted as Committed at internal cost in 💲 Cost codes)
    both right after the COSTCODES labor script (re-run: replaced with the files' current text);
  · 📨 Proposals → 🚚 Supplier orders rows and the phone's Subs & materials PO cards get "📄 PO paper" / "📦 Received" and the real status;
  · QBRETIRE: window.__GC_QB_RETIRED__ — the 💎 menu's QuickBooks items, ⚙ Integrations → QuickBooks (Open / Connect), the Cash-flow
    "QuickBooks CSV" import, the expenses "Import QuickBooks export" button, the "Connect QuickBooks (read-only)" prompts, the QuickBooks
    To-Dos (invoices to confirm, import "needs a home", the owner's Paid / Still owed card and junk card) and the 2025-QuickBooks setup
    steps are hidden; old QuickBooks numbers on records stay visible. The automations registry copy gets the retired "QuickBooks sync" row
    (always OFF, never in "turn on everything") — the same text as netlify/functions/_lib/automations.js.
Every step is guarded; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

def part(rel, must):
    t = open(os.path.join(ROOT, rel), encoding='utf-8').read().rstrip('\n')
    assert '</script' not in t.lower(), 'no </script> inside ' + rel
    assert must in t, rel
    return t
core = part('netlify/functions/_lib/popaper.js', 'patch POPAPER')
tail = part('tools/popaper_tail.js', 'patch POPAPER')

def rep(old, new, mark=None):
    global src
    if (mark or new) in src:
        return
    assert src.count(old) == 1, (old[:90], src.count(old))
    src = src.replace(old, new)

# 1. the two scripts, after the COSTCODES labor script
def put(tag, body, after):
    global src
    if tag in src:
        a = src.index(tag) + len(tag); b = src.index('\n</script>', a)
        if src[a:b] != body:
            src = src[:a] + body + src[b:]
        return
    assert src.count(after) == 1, (after, src.count(after))
    a = src.index(after); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + tag + body + '\n</script>' + src[b:]
T1 = '<script id="gc-patch-popaper-core">\n'
T2 = '<script id="gc-patch-popaper">\n'
put(T1, core, '<script id="gc-patch-costcodes-labor">\n')
put(T2, tail, T1)

# 2. 📨 Proposals → 🚚 Supplier orders: the real status + 📄 PO paper
rep("(po.status === 'needs-supplier' ? 'Pick the supplier (Vendors e-mail)' : 'Draft — e-mail waits on ✅ Approvals') + '</span></div>'; }).join('')",
    "(po.status === 'needs-supplier' ? 'Pick the supplier (Vendors e-mail)' : (W.GCPoPaper && W.GCPoPaper.status(po) !== 'draft') ? W.GCPoPaper.label(po) : 'Draft — e-mail waits on ✅ Approvals') + '</span><button class=\"gces-b\" data-popaper=\"open\" data-id=\"' + esc(po.id) + '\">📄 PO paper</button></div>'; }).join('')   /* patch POPAPER */")

# 3. the phone's PO cards (🔨 Subs & materials): the status words + 📄 PO / 📦 Received
rep("  return '<div class=\"gc-pj-sec\">Supplier orders (' + L.length + ')</div>' + L.map(function(po){ var st = s(po.status) === 'waiting' ? 'Waiting in Approvals' : s(po.status) === 'needs-supplier' ? 'Needs a supplier e-mail' : s(po.status) || 'draft';",
    "  return '<div class=\"gc-pj-sec\">Supplier orders (' + L.length + ')</div>' + L.map(function(po){ var st = s(po.status) === 'waiting' ? 'Waiting in Approvals' : s(po.status) === 'needs-supplier' ? 'Needs a supplier e-mail' : W.GCPoPaper ? W.GCPoPaper.label(po) : s(po.status) || 'draft';   /* patch POPAPER */")
rep("(arr(po.items).length > 4 ? '<br>+ ' + (arr(po.items).length - 4) + ' more' : '') + '</div></div>' + chip(st, /approv|sent/i.test(st) ? 'g' : 'o') + '</div></div>'; }).join('');",
    "(arr(po.items).length > 4 ? '<br>+ ' + (arr(po.items).length - 4) + ' more' : '') + '</div></div>' + chip(st, /approv|sent|confirm|deliver|closed/i.test(st) ? 'g' : 'o') + '</div>' + (W._gcPoPaper && s(po.id) ? '<button type=\"button\" class=\"gc-pj-sm\" data-popaper=\"open\" data-id=\"' + esc(po.id) + '\">📄 PO</button>' + (/^(sent|confirmed|partial)$/.test(s(po.status)) ? '<button type=\"button\" class=\"gc-pj-sm pri\" data-popaper=\"recv\" data-id=\"' + esc(po.id) + '\">📦 Mark received</button>' : '') : '') + '</div>'; }).join('');   /* patch POPAPER */")

# 4. QBRETIRE — the flag, next to NOQB
rep("window.__GC_NOQB__ = true;\n",
    "window.__GC_NOQB__ = true;\nwindow.__GC_QB_RETIRED__ = true;   /* patch POPAPER (QBRETIRE, owner 12/13: \"QuickBooks sync we won't need from now on, it's just old\"): QuickBooks prompts, imports, checks and To-Dos are hidden; old QuickBooks numbers on records stay visible */\n")
# 4a. the 💎 menu: no QuickBooks items
rep("        if (_u && String(_u.role||'') === 'Project Manager') items = items.filter(function(it){ return !it.notPM; });\n",
    "        if (_u && String(_u.role||'') === 'Project Manager') items = items.filter(function(it){ return !it.notPM; });\n        if (window.__GC_QB_RETIRED__) items = items.filter(function(it){ return !/QuickBooks/i.test(String(it && it.label || '')); });   /* patch POPAPER: QuickBooks retired */\n")
# 4b. ⚙ → Integrations → QuickBooks: says retired, no Open / Connect; the old screen's entry points answer "retired"
rep("    '<div class=\"gc-set-sub\">Off — imported once at the fresh start; the CRM is the money record</div></div>',\n    '<button class=\"gc-set-btn gc-set-btn-s\" onclick=\"window.gcQB.open()\">Open ↗</button>',",
    "    '<div class=\"gc-set-sub\">' + (window.__GC_QB_RETIRED__ ? 'Retired — owner 12/13. Old QuickBooks numbers stay on the records; nothing connects or syncs.' : 'Off — imported once at the fresh start; the CRM is the money record') + '</div></div>',   /* patch POPAPER */\n    (window.__GC_QB_RETIRED__ ? '' : '<button class=\"gc-set-btn gc-set-btn-s\" onclick=\"window.gcQB.open()\">Open ↗</button>'),")
# 4c. Cash flow: the QuickBooks CSV import button
rep("+'<button id=\"_cfImpQB\" style=\"flex:1;", "+'<button id=\"_cfImpQB\" style=\"'+(window.__GC_QB_RETIRED__?'display:none;':'')+'flex:1;")
# 4d. Expenses: "Import QuickBooks export" hidden; the inbox of rows already imported stays (history)
rep("'<button type=\"button\" class=\"gcx-b\" data-inbox>📥 Expense inbox (QuickBooks import)</button>", "'<button type=\"button\" class=\"gcx-b\" data-inbox>📥 Expense inbox' + (window.__GC_QB_RETIRED__ ? '' : ' (QuickBooks import)') + '</button>")
rep("<label class=\"gcx-b gcx-p\" style=\"cursor:pointer\">📂 Import QuickBooks export<input type=\"file\" data-imp", "<label class=\"gcx-b gcx-p\" style=\"cursor:pointer' + (window.__GC_QB_RETIRED__ ? ';display:none' : '') + '\">📂 Import QuickBooks export<input type=\"file\" data-imp")
# 4e. "Connect QuickBooks (read-only)" prompts
rep("    : '<span data-qblink-off>📎 QuickBooks is not connected on this computer, so ", "    : window.__GC_QB_RETIRED__ ? '' : '<span data-qblink-off>📎 QuickBooks is not connected on this computer, so ")
rep("        pdfBar.innerHTML = tok() ? '<label style=\"font-weight:700;color:#0f172a\"><input type=\"checkbox\" data-pdfon checked>", "        pdfBar.innerHTML = window.__GC_QB_RETIRED__ ? '' : tok() ? '<label style=\"font-weight:700;color:#0f172a\"><input type=\"checkbox\" data-pdfon checked>")
# 4f. To-Dos / badges
rep("    I.filter(function(r){ return r && (r.needsReview===true || low(r.type)==='client-review'); }).forEach(function(r){\n      out.push({ id:'qbconfirm_'+r.id,",
    "    if(!window.__GC_QB_RETIRED__) I.filter(function(r){ return r && (r.needsReview===true || low(r.type)==='client-review'); }).forEach(function(r){   /* patch POPAPER: QuickBooks retired */\n      out.push({ id:'qbconfirm_'+r.id,")
rep("    if(!t || t.done || t.kind!=='qb_home') return;", "    if(!t || t.done || t.kind!=='qb_home' || window.__GC_QB_RETIRED__) return;   /* patch POPAPER */")
rep("    if(!iv || !RULES.needsReview(iv)) return;", "    if(!iv || !RULES.needsReview(iv) || window.__GC_QB_RETIRED__) return;   /* patch POPAPER: no QuickBooks confirm badge */")
rep("  if (!isOwner()) return [];\n  var out = [], n = review().length, j = junk().length;", "  if (!isOwner() || W.__GC_QB_RETIRED__) return [];   /* patch POPAPER: QuickBooks retired — no QuickBooks To-Do cards */\n  var out = [], n = review().length, j = junk().length;")
# 4g. the setup lists: the 2025-QuickBooks steps
rep("function left(){ return ITEMS.filter(function(it){ return !stateOf(it).done; }).length; }",
    "if (W.__GC_QB_RETIRED__ || window.__GC_QB_RETIRED__) ITEMS = ITEMS.filter(function(it){ return it.id !== 'dataentry'; });   /* patch POPAPER: the \"before importing 2025 QuickBooks\" step */\nfunction left(){ return ITEMS.filter(function(it){ return !stateOf(it).done; }).length; }")
rep("  SETUP.forEach(function(x){ if (!O.items.some(function(y){ return y.id === x.id; })) O.items.push(",
    "  if (W.__GC_QB_RETIRED__) O.items = O.items.filter(function(y){ return y.id !== 'acct_qb25'; });   /* patch POPAPER: QuickBooks retired */\n  SETUP.forEach(function(x){ if (W.__GC_QB_RETIRED__ && x.id === 'acct_qb25') return; if (!O.items.some(function(y){ return y.id === x.id; })) O.items.push(")
# 4h. the money-intake settings line
rep("+(window.__GC_NOQB__?'⚪ QuickBooks sync is off (fresh start 20 Oct 2026)", "+(window.__GC_QB_RETIRED__?'⚪ QuickBooks sync is retired (owner 12/13): QuickBooks events sent here are answered and ignored; e-mailed bills, invoices and receipts still come in. In Intuit\\'s developer site you can remove this webhook.':window.__GC_NOQB__?'⚪ QuickBooks sync is off (fresh start 20 Oct 2026)")

# 5. the automations registry copy (word for word as _lib/automations.js) + the panel: a retired row is locked
sys.path.insert(0, HERE)
AUTO_EDITS = [
("  ['money_intake', 'sync', 'C', 1, 1, 'server', 'Money intake (bills@, invoices@, receipts@, QuickBooks)', 'Money e-mails and QuickBooks events go into the review list (nothing is booked by this).'],",
 "  ['money_intake', 'sync', 'C', 1, 1, 'server', 'Money intake (bills@, invoices@, receipts@)', 'Money e-mails go into the review list (nothing is booked by this). QuickBooks events are no longer taken (QuickBooks sync retired — owner 12/13).'],\n  /* patch POPAPER (QBRETIRE): retired — owner 12/13. Always OFF; never part of “turn on everything”; the switch cannot be turned on. */\n  ['quickbooks_sync', 'sync', 'D', 0, 0, 'server', 'QuickBooks sync', 'Retired — owner 12/13 (\"QuickBooks sync we won\\'t need from now on, it\\'s just old\"). QuickBooks connect, sync, webhook events, checks and to-dos are off for good. Old QuickBooks numbers already on records stay visible. Never part of “turn on everything”.', 0, 1, 1],"),
("fixed: !!r[8], optIn: !!r[9] };", "fixed: !!r[8], optIn: !!r[9], retired: !!r[10] };"),
("  var a = BY[key]; if (!a) return false;\n  if (a.fixed) return true;", "  var a = BY[key]; if (!a) return false;\n  if (a.retired) return false;   /* patch POPAPER: retired — always OFF */\n  if (a.fixed) return true;"),
("function before(){ var o = {}; LIST.forEach(function(a){ o[a.key] = !a.optIn; }); return o; }", "function before(){ var o = {}; LIST.forEach(function(a){ o[a.key] = !a.optIn && !a.retired; }); return o; }"),
]
for a, b in AUTO_EDITS:
    rep(a, b)
rep("  var a = R.BY[key]; if (!a) return false; if (a.fixed) return true;", "  var a = R.BY[key]; if (!a) return false; if (a.retired) return false; if (a.fixed) return true;   /* patch POPAPER */")
rep("  var lock = a.group === 'safety', ro = !adm || a.fixed;", "  var lock = a.group === 'safety', ro = !adm || a.fixed || a.retired;   /* patch POPAPER: retired rows are locked OFF */")
rep("+ (ro ? ' disabled' : '') + '> ' + (a.fixed ? 'Always ON' : on ? 'ON' : 'OFF')", "+ (ro ? ' disabled' : '') + '> ' + (a.retired ? 'Retired — owner 12/13' : a.fixed ? 'Always ON' : on ? 'ON' : 'OFF')")

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('POPAPER ok')
