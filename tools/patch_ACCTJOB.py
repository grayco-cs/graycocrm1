#!/usr/bin/env python3
"""patch ACCTJOB (owner 12/4): 🏢 Account jobs — a running list of small jobs (work orders) for one property / client account.

  python3 tools/patch_ACCTJOB.py [index.html]

Owner (12/4): "<an apartment complex> is a apartment complex and has small items to be fixed its an account, how do we do that? i dont
want to make a hundred projects for 200$ jobs etc, property manager things like that can we just have a running list of projects for
them, once its a good size project we can separate them, but if they are small repairs for big accounts lets mark them all under 1 roof,
all invoices will be separate but all the info is under 1 project, each one of the tasks can be invoiced separate and can be progressed
separate for the portal invoicing etc but i just dont want a bunch of 300$ jobs for the same place"

What changes in index.html
  · <script id="gc-patch-acctjob-lib">: netlify/functions/_lib/acctjob.js word for word (window._gcAcctJobLib) — the same rules the
    server's portal and e-mailed-invoice reader use.
  · <script id="gc-patch-acctjob">: tools/acctjob_tail.js word for word (window._gcAcctJob) — the 🏢 account switch, 🧰 Work orders on the
    job page (desk) and on GrayCo Field's job page (big buttons), 🧾 Invoice this (a normal client invoice on the account job, tagged with
    the work order), ↗ Split into its own job, "🏢 Add as a work order on <account>" on the lead page / a new job's page, 💵 job costs
    tagged to a work order.
  · ✏️ Edit Project: "🏢 Account — running list of small jobs" tick under the PM (next to patch PMTRACK's spot); the save keeps the work
    orders and only the office, admins or the job's PM can change the tick.
  · patch MONEY (bookClientInvoice / bookExpense — also tools/money_tail.js, the block's source): an e-mailed invoice / bill booked on an
    account job carries the work order the paper names (the server's read, else the page's), else it stays on the account.
  · patch LEADSRC2 (tools/leadsrc2_tail.js, copied in word for word): a new lead / job at an account is never merged into the account
    job by itself; ACCTJOB offers "Add as a work order" instead.
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /*ACCTJOB*/
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/*ACCTJOB*/'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b, name=''):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

def region(t, start, end, new, marker, name):
    """replace the text between `start` (once) and the first `end` after it with `new` (a copy carried word for word)"""
    assert t.count(start) == 1, '%s: start anchor found %d times' % (name, t.count(start))
    i = t.index(start) + len(start); j = t.index(end, i)
    old = t[i:j]
    if old == new: print(name + ': already the same'); return t
    assert marker in old, '%s: the region does not look like the library copy' % name
    print(name + ': copied in')
    return t[:i] + new + t[j:]

# ── patch MONEY's bookers: the work order an e-mailed invoice / bill names (index.html and its source tools/money_tail.js) ──
INV_A = "    files: arr(rec.files).map(function(z){ return { name: z.name, ref: z.ref, type: z.type }; }), by: 'QuickBooks e-mail (automatic)', savedAt: nowIso(), updatedAt: nowIso() };\n"
INV_B = INV_A + "  try { if (W._gcAcctJob) inv = W._gcAcctJob.tagRecord(inv, rec, o.pid); } catch (e) {}   " + MARK + " /* an account job: the work order the paper names */\n"
EXP_A = "matchWhy: s(o.why || (si.job && si.job.why)), enteredAt: nowIso() };\n"
EXP_B = EXP_A + "  try { if (W._gcAcctJob) e = W._gcAcctJob.tagRecord(e, rec, o.pid); } catch (er) {}   " + MARK + " /* a cost on an account job: its work order, when the paper names one */\n"

def money(t, name):
    if 'W._gcAcctJob.tagRecord(' in t: return t   # already there (this file is also patched on its own)
    t = once(t, INV_A, INV_B, name + ' bookClientInvoice')
    t = once(t, EXP_A, EXP_B, name + ' bookExpense')
    return t

mt = os.path.join(HERE, 'money_tail.js')
m0 = open(mt, encoding='utf-8').read()
m1 = money(m0, 'money_tail.js')
if m1 != m0:
    open(mt, 'w', encoding='utf-8').write(m1); print('tools/money_tail.js: patched')

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

# ── LEADSRC2's copy (tools/leadsrc2_tail.js word for word) ──
t = region(t, '<script id="gc-patch-leadsrc2">\n', '</script>', rd('tools/leadsrc2_tail.js'), 'patch LEADSRC2', 'leadsrc2_tail.js')

# ── ✏️ Edit Project: the 🏢 tick under the PM ──
t = once(t, 'window._gcPmTrack?window._gcPmTrack.under(e,j,z,De):null/* patch PMTRACK */',
  'window._gcPmTrack?window._gcPmTrack.under(e,j,z,De):null/* patch PMTRACK */,window._gcAcctJob?window._gcAcctJob.editToggle(e,j,z,De):null' + MARK, 'Edit Project')

# ── patch MONEY ──
t = money(t, 'index.html')

# ── the library and the page code, at the end of the page (after PMTRACK / LEADSRC2 / MONEY) ──
LIB = rd('netlify/functions/_lib/acctjob.js'); TAIL = rd('tools/acctjob_tail.js')
assert '</script' not in LIB and '</script' not in TAIL
t = t.rstrip('\n') + '\n<script id="gc-patch-acctjob-lib">\n' + MARK + ' window._gcAcctJobLib = (function(){ var module = { exports: {} };\n' + LIB + '\nreturn module.exports; })();\n</script>\n' + \
    '<script id="gc-patch-acctjob">\n' + TAIL + '</script>\n'

open(path, 'w', encoding='utf-8').write(t)
print('patched ' + path)
