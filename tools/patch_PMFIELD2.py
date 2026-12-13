#!/usr/bin/env python3
# patch PMFIELD2 (owner 12/13): "Make sure the field view is still very easy to use and it's all the PMs need to get jobs done the
# traditional way. If PMs never need to be on desktop, I want that."
#   A PM / APM on a phone (patch FIELDSIMPLE's rule, by role) gets, on top of what the phone already does:
#   · Home: "🧰 My jobs — what's next" (each open job with the one thing it needs next);
#   · the job page: "▶ Next up" (the next 3 things this job needs) and "🗂 This job" — 💲 Budget · 🔁 Change orders · 🔨 Subs & materials ·
#     💵 Invoices & draws · ❓ RFIs & submittals · ☐ Punch & closeout · 📐 Estimate & plans, each one phone screen over the CRM's own
#     screens and saves. tools/pmfield2_tail.js (a script of its own at the end of the page) — window._gcPmJob.
#   Small exports so the phone re-uses the desk's logic instead of copying it:
#   1. patch FIELDSIMPLE's paint() calls window._gcPmJob.paint() right after its own job-page paint (no new timer / observer);
#   2. patch FIELD's window._gcField gets matSheet(id) — its own "📦 Materials: Approve order / Don't approve" screen;
#   3. patch PUNCH2's window._gcPunch2 gets done(id, on) — marks a punch item done / reopens it through its own savePunch();
#   4. patch X12's "✨ Next invoice" draft maker becomes one function, window._gcX12.draftInvoice(pid, {amt, desc, due, source}) —
#      the desk's ✨ Next invoice and the phone's 💵 Ask for a draw make the same draft (✅ Approvals before a customer sees it).
# Idempotent: prints "already patched" on a re-run.
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TAIL = open(os.path.join(ROOT, 'tools', 'pmfield2_tail.js'), encoding='utf-8').read().rstrip('\n') + '\n'

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
def sub(t, a, b, where):
    n = t.count(a)
    assert n == 1, (where, a[:90], n)
    return t.replace(a, b)

t = rd(IDX)
if '__GC_PATCH_PMFIELD2__' in t:
    print('already patched'); sys.exit(0)

# 1. the paint hook (patch FIELDSIMPLE)
t = sub(t, "    try { jobPaint(); } catch (e) { warn(e); }\n",
        "    try { jobPaint(); } catch (e) { warn(e); }\n    try { if (W._gcPmJob && W._gcPmJob.paint) W._gcPmJob.paint(); } catch (e) { warn(e); }   /* patch PMFIELD2: Next up · This job · My jobs what's next */\n", 'fieldsimple paint')

# 2. patch FIELD: the materials approval screen
t = sub(t, "approvals: apprItems, sync: syncState",
        "approvals: apprItems, matSheet: function(id){ return matSheet(id); } /* patch PMFIELD2 */, sync: syncState", 'field export')

# 3. patch PUNCH2: done / reopen
t = sub(t, "W._gcPunch2 = { suggest: suggest, add: add,",
        "W._gcPunch2 = { done: function(id, on){ var hit = false, L = punch().map(function(x){ if (x && x.id === id) { hit = true; return Object.assign({}, x, on ? { status: 'done', doneAt: nowIso(), doneBy: s(me().name) } : { status: 'open', reopenedAt: nowIso(), reopenedBy: s(me().name) }); } return x; }); if (hit) savePunch(L); return hit; }, list: function(){ return punch(); }   /* patch PMFIELD2 */,\n  suggest: suggest, add: add,", 'punch2 export')

# 4. patch X12: one draft-invoice maker
OLD = """    var inv = { id: uid('INV'), pid: p.id, type: 'client', po: s(p.autoPO), amt: amt, desc: s(O.body.querySelector('[data-d]').value), date: today(), due: s(O.body.querySelector('[data-due]').value), status: 'draft', by: myName(), createdAt: nowIso(), source: 'smart-default' };
    if (typeof W._setInvoices !== 'function') { toast('Open the CRM page first.', true); return; }
    W._setInvoices(function(list){ return arr(list).concat([inv]); }); toast('🧾 Draft invoice created — finish it on the job’s invoices.'); O.close();"""
NEW = """    var inv = mkDraftInv(p, { amt: amt, desc: s(O.body.querySelector('[data-d]').value), due: s(O.body.querySelector('[data-due]').value), source: 'smart-default' });   /* patch PMFIELD2: one maker (the phone's 💵 Ask for a draw too) */
    if (!inv) { toast('Open the CRM page first.', true); return; }
    toast('🧾 Draft invoice created — finish it on the job’s invoices.'); O.close();"""
t = sub(t, OLD, NEW, 'x12 draft body')
t = sub(t, "function draftInvoice(p){\n  var n = nextInvoice(p); if (!n) { toast('Nothing left to bill on this job.'); return; }",
        "/* patch PMFIELD2: the draft invoice — a draft only; ✅ Approvals before the customer sees it */\n"
        "function mkDraftInv(p, o){ o = o || {}; if (!p || typeof W._setInvoices !== 'function' || !(num(o.amt) > 0)) return null;\n"
        "  var inv = { id: uid('INV'), pid: p.id, type: 'client', po: s(p.autoPO), amt: num(o.amt), desc: s(o.desc), date: today(), due: s(o.due), status: 'draft', by: myName(), createdAt: nowIso(), source: s(o.source) || 'smart-default' };\n"
        "  W._setInvoices(function(list){ return arr(list).concat([inv]); }); return inv; }\n"
        "function draftInvoice(p){\n  var n = nextInvoice(p); if (!n) { toast('Nothing left to bill on this job.'); return; }", 'x12 maker')
t = sub(t, "W._gcX12 = { health: W._gcJobHealth,",
        "W._gcX12 = { draftInvoice: function(pid, o){ return mkDraftInv(proj(pid), o); } /* patch PMFIELD2 */, health: W._gcJobHealth,", 'x12 export')

t = t.rstrip('\n') + '\n<script id="gc-patch-pmfield2">\n' + TAIL + '</script>\n'
wr(IDX, t)
print('patched')
