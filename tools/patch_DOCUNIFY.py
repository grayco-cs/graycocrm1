#!/usr/bin/env python3
"""patch DOCUNIFY (owner 12/3: "I entered a payment application and invoice into the documents; it should be creating the invoice in Invoices
too. It should be doing the document reading when I enter into CRM directly, always … Everything should be working together.")
ONE intake path: every paper that lands on a job is read once through 📄 Post job files' reader (tools/docunify_block.html); GrayCo's own
invoices / pay applications become 💰 Invoices; 📂 Unsorted + Put in → + learned placements; ↻ Read job documents; the Post job files
job chooser (Auto / chips / search; Field: the job first).
index.html:
  · loads the helper after the DOCFILL helper;
  · the Post job files code (gc-patch-portaldocs2): a card can live in another host (the job page), a paper read from the job's documents
    is quiet (no offline sheet, never turns a portal flag off, the 📂 Unsorted path), a read result can be handed in (↻ preview → Apply, no
    second read), each posted paper is marked read (docRead), GrayCo's own invoice is not a sub invoice, pay_app files under Invoices, the
    job chooser at the top of the sheet, the per-file job chip, the "this file names another job" question, CTX for the chooser;
  · DOCFILL's run: an invoice / pay application → window._gcDocUnify.invoice; its Undo message.
The same changes go into tools/portaldocs2_block.html and tools/docfill_block.html (their sources).
Idempotent; every anchor must occur exactly once.   python3 tools/patch_DOCUNIFY.py [index.html]"""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = 'id="gc-patch-docunify"'
block = open(os.path.join(root, 'tools', 'docunify_block.html'), encoding='utf-8').read().rstrip('\n')

def rep(src, a, b, where):
    n = src.count(a)
    assert n == 1, ('anchor count != 1', where, a[:90], n)
    return src.replace(a, b)

PD2 = [
  ("function newCard(name){", "function newCard(name, host){   /* patch DOCUNIFY: host — the job page's strip */"),
  ("(CARDS || D.body).appendChild(c); return c; }", "(host || CARDS || D.body).appendChild(c); return c; }"),
  ("  var card = newCard(it.name);\n", "  var card = newCard(it.name, it.host); it.card = card;   /* patch DOCUNIFY */\n"),
  ("""  return post({ action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }], pid: force.pid || CTX.pid, subId: force.subId || CTX.subId, audience: force.audience, kind: force.kind }).then(function(j){""",
   """  return (it.preRead ? Promise.resolve({ ok: true, items: [it.preRead] }) : post({ action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }], pid: force.pid || CTX.pid, subId: force.subId || CTX.subId, audience: force.audience, kind: force.kind })).then(function(j){ it.preRead = null;   /* patch DOCUNIFY: ↻ preview → Apply reads once */"""),
  ("""    var m = r.match; if (force.needsSign != null) m.needsSign = force.needsSign;""",
   """    var m = r.match; if (force.needsSign != null) m.needsSign = force.needsSign;
    var DU = W._gcDocUnify;   /* patch DOCUNIFY: a paper from the job's documents whose kind is not clear → 📂 Unsorted; a picked job vs. a file naming another */
    if (m.kind === 'schedule' && typeof W._gcSchedFromDoc === 'function' && m.job && m.job.pid) { try { W._gcSchedFromDoc(s(m.job.pid), { id: s(it.docId), ref: it.ref, name: it.name, type: it.type }, r.read); } catch (e) {} }   /* the schedule reader's one hook (SCHEDSYNC) */
    if (it.quiet && DU && DU.unsorted && m.job && m.job.certain && (m.kind === 'other' || (m.question && m.question.kind === 'kind'))) return DU.unsorted(card, it, m, r.read);
    if (DU && DU.mismatch && m.certain) { var mm = DU.mismatch(card, it, m, r.read, force, function(f2){ it.force = f2; return readAndGo(card, it, f2); }, function(){ return postIt(card, it, m, r.read); }); if (mm) return mm; }"""),
  ("function waitOffline(card, it){\n", "function waitOffline(card, it){\n  if (it.quiet) { try { card.remove(); } catch (e) {} return Promise.resolve(null); }   /* patch DOCUNIFY: read again when the job page sees it online */\n"),
  ("""source: 'post-job-files', docKind: m.kind, savedAt: now, updatedAt: now, portalShare: false } : null;""",
   """source: 'post-job-files', docKind: m.kind, savedAt: now, updatedAt: now, portalShare: false, docRead: { at: now, by: me(), via: it.quiet ? 'intake' : 'post-job-files', kind: m.kind } } : null;   /* patch DOCUNIFY: read once */"""),
  ("""['portalShare', 'shareSubs', 'subOnly', 'hideFromCustomer', 'docKind'].forEach(function(k){ if (rec[k] != null) q[k] = rec[k]; });""",
   """['portalShare', 'shareSubs', 'subOnly', 'hideFromCustomer', 'docKind', 'docRead'].forEach(function(k){ if (rec[k] != null && (rec[k] || !it.quiet)) q[k] = rec[k]; });   /* patch DOCUNIFY: a quiet read never turns a portal flag off */"""),
  ("""    if (k === 'invoice' && p) {""", """    if ((k === 'invoice' || k === 'pay_app') && p && m.audience !== 'customer') {   /* patch DOCUNIFY: GrayCo's own invoice → 💰 Invoices (DOCFILL → _gcDocUnify.invoice) */"""),
  ("invoice: 'Invoices', permit", "invoice: 'Invoices', pay_app: 'Invoices', permit"),
  ("""      var fillP = null; try { if (W._gcDocFill && p) fillP""", """      try { if (W._gcDocUnify && W._gcDocUnify.chip) W._gcDocUnify.chip(card, it, p); } catch (e) {}   /* patch DOCUNIFY: the per-file job chip */
      var fillP = null; try { if (W._gcDocFill && p) fillP"""),
  ("""(r5 && +r5[4] > 0 ? '<div class="gcpd-mut" data-gcdf-undone>""", """(r5 && typeof r5[4] === 'string' ? '<div class="gcpd-mut" data-gcdu-undone>' + esc(r5[4]) + '</div>' : r5 && +r5[4] > 0 ? '<div class="gcpd-mut" data-gcdf-undone>"""),
  ("  paintToday(); pull(); waitingNow();\n", "  paintToday(); pull(); waitingNow();\n  try { if (W._gcDocUnify) { W._gcDocUnify.chooser(sh, o); W._gcDocUnify.needsJobInto(sh.body); } } catch (e) {}   /* patch DOCUNIFY: the job chooser */\n"),
  ("""_one: one, _setDoc: setDoc };""", """_one: one, _setDoc: setDoc, _ctx: function(o){ if (o) { if (o.pid != null) CTX.pid = s(o.pid); if (o.picked != null) CTX.picked = !!o.picked; } return CTX; } };   /* patch DOCUNIFY: _ctx (the job chooser) */"""),
]
DF = [
  ("""  if (m.audience === 'sub') return Promise.resolve(null);   /* a sub""",
   """  if ((m.kind === 'invoice' || m.kind === 'pay_app') && fill.inv) return W._gcDocUnify && W._gcDocUnify.invoice ? W._gcDocUnify.invoice(o) : Promise.resolve(null);   /* patch DOCUNIFY: an invoice / pay application → 💰 Invoices */
  if (m.audience === 'sub') return Promise.resolve(null);   /* a sub"""),
]

def patch_index(src):
    A = '<script src="bigplans-core.js"></script>'
    src = rep(src, A, block + '\n' + A, 'index')
    for a, b in PD2 + DF:
        src = rep(src, a, b, 'index')
    assert src.count(MARK) == 1
    return src

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched')
else:
    src = patch_index(src)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')

for name, edits in (('portaldocs2_block.html', PD2), ('docfill_block.html', DF)):
    bp = os.path.join(root, 'tools', name)
    bsrc = open(bp, encoding='utf-8').read()
    if 'patch DOCUNIFY' not in bsrc:
        for a, b in edits:
            bsrc = rep(bsrc, a, b, name)
        open(bp, 'w', encoding='utf-8').write(bsrc)
        print(name, 'patched')
