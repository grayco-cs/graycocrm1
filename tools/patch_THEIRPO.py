#!/usr/bin/env python3
"""patch THEIRPO (owner 12/9): the GC's / owner's PO on the job, on pay apps, invoices and lien waivers.

  python3 tools/patch_THEIRPO.py [index.html]

Owner, on the "Pay applications — PO H393 · Somerville ceilings" window: "When we do completion to date pay apps, we also have to
put other companies pos on their ways to get paid I need a spot for that we need ours too but their po needs to be on it".

What changes in index.html
  · <script id="gc-patch-theirpo"> (tools/theirpo.js, word for word) at the end of the page: window._gcTheirPo & co, the desk's
    🧰 Job tools → "🧾 Their PO / contract #" sheet. The field is the one the CRM already had: job.customerPO ("Customer's PO" of the
    🧾 data check and the new-job form) + job.customerJobNo (their job / contract #).
  · 🏗 Pay apps (patch A8): "Their PO #" / "Their job / contract #" inputs next to Period to / Retainage %, prefilled from the job; a
    change is saved on the job with the draft. The G702 / G703 page headers say "Our PO: H393 · Their PO: …" and the G702 lists
    Our PO / Their PO / Their job # rows — only what is known (an unknown PO is left off, never made up). The pay app e-mail names it.
  · the customer invoice page (_gcViewInvoicePDF's job chip) and the jsPDF invoice (_gcBuildInvoicePDF): their PO next to ours.
  · the GrayCo lien waivers (gcDocLib lienWaiver): an "Our PO / Their PO" row when their PO is known.
  · ✏️ Job info on the phone (patch JOBINFO): the two fields, saved with the job (also in tools/jobinfo_block.html).
Idempotent: a re-run prints "already patched". Anchors are asserted to occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* __GC_PATCH_THEIRPO__'

JS = open(os.path.join(HERE, 'theirpo.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in JS

EDITS = [
  # 1. pay apps: the inputs
  ('pay app inputs',
   "data-a8=\"ret\" value=\"' + esc(c.rp) + '\"></label></div>';",
   "data-a8=\"ret\" value=\"' + esc(c.rp) + '\"></label>' + (function(){ var tp = TP || (W._gcTheirPo ? W._gcTheirPo(p) : { our: s(p.autoPO || p.po), po: s(p.customerPO), job: s(p.customerJobNo) }); return '<label>Their PO # <input data-a8=\"theirPo\" autocomplete=\"off\" placeholder=\"GC / owner PO\" value=\"' + esc(tp.po) + '\"></label><label>Their job / contract # <input data-a8=\"theirJob\" autocomplete=\"off\" placeholder=\"optional\" value=\"' + esc(tp.job) + '\"></label><span class=\"gc-a8-chip\" data-a8-ourpo=\"1\">Our PO ' + esc(s(p.autoPO || p.po) || '—') + '</span>'; })() + '</div>';   /* THEIRPO */"),
  ('pay app draft var',
   "  var draft = null;   /* the app being made: { n, periodTo, lines } */",
   "  var draft = null;   /* the app being made: { n, periodTo, lines } */\n  var TP = null;   /* THEIRPO: their PO / job # as typed here (saved on the job with the draft) */"),
  ('pay app read',
   "    var rt = O.sh.querySelector('[data-a8=\"ret\"]'); if (rt) draft.retainagePct",
   "    var tpo = O.sh.querySelector('[data-a8=\"theirPo\"]'), tpj = O.sh.querySelector('[data-a8=\"theirJob\"]'); if (tpo || tpj) TP = { our: s(p.autoPO || p.po), po: tpo ? s(tpo.value) : '', job: tpj ? s(tpj.value) : '' };   /* THEIRPO */\n    var rt = O.sh.querySelector('[data-a8=\"ret\"]'); if (rt) draft.retainagePct"),
  ('pay app persist',
   "      q.sov = sov; if (draft.retainagePct != null) q.retainagePct = draft.retainagePct;",
   "      q.sov = sov; if (draft.retainagePct != null) q.retainagePct = draft.retainagePct;\n      if (TP) { var tp0 = W._gcTheirPo ? W._gcTheirPo(q) : { po: s(q.customerPO), job: s(q.customerJobNo) }; if (TP.po !== tp0.po) q.customerPO = TP.po; if (TP.job !== tp0.job) q.customerJobNo = TP.job; }   /* THEIRPO: their PO typed here is the job's */"),
  ('pay app: their PO typed → saved, no repaint',
   "  O.sh.addEventListener('change', function(e){ if (e.target && e.target.getAttribute('data-a8')) { readInputs(); persist().then(paint); } });",
   "  O.sh.addEventListener('change', function(e){ if (e.target && e.target.getAttribute('data-a8')) { readInputs(); if (/^their(Po|Job)$/.test(e.target.getAttribute('data-a8'))) { persist(); return; }   /* THEIRPO: saved without a repaint (the next box may be mid-typing) */\n    persist().then(paint); } });"),
  ('G702 header',
   "    pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo) + ' · ' + poTag(p));",
   "    pdfHead(doc, 'APPLICATION AND CERTIFICATE FOR PAYMENT (G702)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo) + ' · ' + (W._gcPoTag2 ? W._gcPoTag2(p) : poTag(p)));   /* THEIRPO */"),
  ('G702 rows',
   "['Contractor:', 'GrayCo Construction Services, LLC'], ['Application date:', s(app.date)]]",
   "['Contractor:', 'GrayCo Construction Services, LLC'], ['Application date:', s(app.date)]].concat(W._gcPoRows ? W._gcPoRows(p) : [])   /* THEIRPO: Our PO / Their PO / Their job # — the known ones */"),
  ('G703 header',
   "    doc.addPage(); pdfHead(doc, 'CONTINUATION SHEET (G703)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo) + ' · ' + poTag(p));",
   "    doc.addPage(); pdfHead(doc, 'CONTINUATION SHEET (G703)', 'Application #' + app.n + ' · Period to ' + s(app.periodTo) + ' · ' + (W._gcPoTag2 ? W._gcPoTag2(p) : poTag(p)));   /* THEIRPO */"),
  ('pay app e-mail',
   "(AIA G702 / G703) for <b>' + esc(p.name) + '</b>, period to ' + esc(app.periodTo) + '.</p>' +",
   "(AIA G702 / G703) for <b>' + esc(p.name) + '</b>, period to ' + esc(app.periodTo) + '.' + (function(){ var l = W._gcPoLine ? W._gcPoLine(p, true) : ''; return l ? ' ' + esc(l) + '.' : ''; })() + '</p>' +   /* THEIRPO */"),
  # 2. the customer invoice page
  ('invoice chip',
   "(proj.name?('<div class=\"chip\">'+proj.name+(proj.autoPO?(' &middot; PO '+proj.autoPO):'')+'</div>'):'')+'</div>',",
   "(proj.name?('<div class=\"chip\">'+proj.name+(window._gcPoChip?window._gcPoChip(proj):(proj.autoPO?(' &middot; PO '+proj.autoPO):''))/* THEIRPO */+'</div>'):'')+'</div>',"),
  ('jsPDF invoice',
   "      doc.setFont('helvetica','normal'); doc.setTextColor(60,60,60); doc.text((job&&job.name)||'', m+55, y);\n",
   "      doc.setFont('helvetica','normal'); doc.setTextColor(60,60,60); doc.text((job&&job.name)||'', m+55, y);\n"
   "      try{ var _tpl = (job && window._gcPoLine) ? window._gcPoLine(job, true) : ''; if(_tpl){ y+=14; doc.text(_tpl, m+55, y); } }catch(_tpe){}   /* THEIRPO: Our PO · Their PO, when theirs is known */\n"),
  # 3. GrayCo lien waivers
  ('lien waiver row',
   "    '<table>'+row2('Project Name / Job #',jName+' / '+jPO,'Property Address',jAddr)+'</table>',",
   "    '<table>'+row2('Project Name / Job #',jName+' / '+jPO,'Property Address',jAddr)+'</table>',\n"
   "    (function(){ var t = window._gcTheirPo ? window._gcTheirPo(j) : null; return t && (t.po || t.job) ? '<table>'+row2('Our PO',esc(t.our||'—'),'Their PO / job #',esc([t.po, t.job].filter(Boolean).join(' / ')))+'</table>' : ''; })(),   /* THEIRPO */"),
]
# 4. ✏️ Job info on the phone (also in tools/jobinfo_block.html)
JI = [
  ('job info fields',
   "    fld('PO / job #', '<div class=\"gcji-row\">' + inp(pf, p[pf], 'autocomplete=\"off\"', ro) + (s(p[pf]) ? '<button type=\"button\" class=\"gcji-sm\" data-ji-copy=\"' + esc(p[pf]) + '\">Copy</button>' : '') + '</div>') +\n",
   "    fld('PO / job #', '<div class=\"gcji-row\">' + inp(pf, p[pf], 'autocomplete=\"off\"', ro) + (s(p[pf]) ? '<button type=\"button\" class=\"gcji-sm\" data-ji-copy=\"' + esc(p[pf]) + '\">Copy</button>' : '') + '</div>') +\n"
   "    fld('Their PO # (GC / owner)', inp('customerPO', W._gcTheirPo ? W._gcTheirPo(p).po : s(p.customerPO), 'autocomplete=\"off\" placeholder=\"Leave blank if they have none\"', ro)) + fld('Their job / contract #', inp('customerJobNo', W._gcTheirPo ? W._gcTheirPo(p).job : s(p.customerJobNo), 'autocomplete=\"off\" placeholder=\"Optional\"', ro)) +   /* THEIRPO */\n"),
  ('job info save',
   "  var F = { name: 'name', address: 'address', type: 'type', startDate: 'startDate', endDate: 'endDate', notes: 'notes' }; F[pf] = pf;\n",
   "  var F = { name: 'name', address: 'address', type: 'type', startDate: 'startDate', endDate: 'endDate', notes: 'notes' }; F[pf] = pf;\n"
   "  F.customerPO = 'customerPO'; F.customerJobNo = 'customerJobNo';   /* THEIRPO */\n"),
]

def apply(t, edits, where, must=True):
    for name, a, b in edits:
        if b in t: continue
        n = t.count(a)
        if not must and n != 1: print('%s: %s anchor not found (%d) — skipped' % (where, name, n)); continue
        assert n == 1, '%s: %s anchor found %d times' % (where, name, n)
        t = t.replace(a, b); print('%s: %s' % (where, name))
    return t

t0 = open(path, encoding='utf-8').read()
if MARK in t0 and all(b in t0 for _, _, b in EDITS + JI):
    blk = '<script id="gc-patch-theirpo">\n' + JS + '\n</script>'
    if blk in t0: print('already patched'); sys.exit(0)
t = t0
t = apply(t, EDITS, 'index.html')
t = apply(t, JI, 'index.html')
# the block: at the end of the page (once); a changed tools/theirpo.js is copied in again
st = '<script id="gc-patch-theirpo">\n'
if st in t:
    assert t.count(st) == 1
    i = t.index(st) + len(st); j = t.index('</script>', i)
    if t[i:j] != JS + '\n': t = t[:i] + JS + '\n' + t[j:]; print('gc-patch-theirpo: copied in again')
else:
    t = t.rstrip('\n') + '\n' + st + JS + '\n</script>\n'; print('gc-patch-theirpo: added at the end')
if t != t0:
    open(path, 'w', encoding='utf-8').write(t)
# the JOBINFO source keeps the same two lines (patch_JOBINFO.py copies it in)
src = os.path.join(HERE, 'jobinfo_block.html')
if os.path.exists(src) and os.path.abspath(path) == os.path.join(ROOT, 'index.html'):
    s0 = open(src, encoding='utf-8').read(); s1 = apply(s0, JI, 'jobinfo_block.html', must=False)
    if s1 != s0: open(src, 'w', encoding='utf-8').write(s1)
print('done' if t != t0 else 'already patched')
