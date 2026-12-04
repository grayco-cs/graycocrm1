#!/usr/bin/env python3
"""patch ACCTMATCH (owner 12/4: "needs a match doesn't work on accounting; when we enter a bunch of files into the CRM they should be
uploaded into the CRM, matched if possible; we are sending in receipts etc for Home Depot right now").
  · ⬆ Upload on Accounting takes many files (PDFs, photos, CSV / Excel); a drop anywhere on Accounting is taken there (never opened by
    the browser). Receipts / bills go through patch BULKDROP's queue (kept, read, placed; progress on the panel, no pop-up);
    QuickBooks reports through the QuickBooks upload, one after the other.
  · Needs a match lists the dropped / e-mailed receipts and bills that need a job (patch MONEY's 📥 Needs a job) inline, with the
    best job as one tap and a pick list; opening it reads the money mailbox (it was only read on the To-Do).
  · each row's job list is its own (a pick never lands on another row); a pick that comes twice changes nothing.
  · patch BULKDROP: a file that already came by e-mail is a duplicate; the reader is told where a store receipt prints PO/JOB NAME.
The new code: tools/acctmatch_tail.js → <script id="gc-patch-acctmatch">. Idempotent (prints "already patched").
Usage: python3 tools/patch_ACCTMATCH.py [repo-root]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(here)
P = os.path.join(R, 'index.html')
src = open(P, encoding='utf-8').read(); src0 = src

EDITS = [
    # ── ACCTSIMPLE: the upload takes many files, photos too ──
    ("  b.innerHTML = '<button type=\"button\" class=\"gas-b main\" data-gas=\"upload\">⬆ Upload from QuickBooks</button>' +",
     "  b.innerHTML = '<button type=\"button\" class=\"gas-b main\" data-gas=\"upload\">⬆ Upload from QuickBooks · receipts</button>' /*ACCTMATCH*/ +"),
    ("    '<input type=\"file\" id=\"gas-file\" accept=\".pdf,.csv,.tsv,.xlsx,.xls,application/pdf,text/csv\" style=\"display:none\">';",
     "    '<input type=\"file\" id=\"gas-file\" multiple accept=\".pdf,.csv,.tsv,.xlsx,.xls,application/pdf,text/csv,image/*,.heic,.heif\" style=\"display:none\">';   /*ACCTMATCH: many files, photos too */"),
    ("  if (t.id === 'gas-file') { var f = t.files && t.files[0]; t.value = ''; if (f) upload(f); return; }",
     "  if (t.id === 'gas-file') { var fl = Array.prototype.slice.call(t.files || []), f = fl[0]; t.value = ''; if (W._gcAcctMatch && (fl.length > 1 || (f && W._gcAcctMatch.isPic(f)))) W._gcAcctMatch.many(fl); /*ACCTMATCH*/ else if (f) upload(f); return; }"),
    ("  var pk = t.getAttribute && t.getAttribute('data-gas-pick'); if (!pk || !t.value) return;",
     "  var pk = t.getAttribute && t.getAttribute('data-gas-pick'); if (!pk || !t.value || t.value.charAt(0) === '~') return;   /*ACCTMATCH: the row's own \"Pick…\" */"),
    ("      if (W._gcBulkDrop && W._gcBulkDrop.add) { try { W._gcBulkDrop.open(); W._gcBulkDrop.add([file]); } catch (e) {} return done(",
     "      if (W._gcAcctMatch) { W._gcAcctMatch.drop([file]); return done({ kind: 'other', note: 'This PDF is a bill or a receipt, not a QuickBooks report — it is kept, read and put on its job (progress above); if the CRM is not sure, it waits in Needs a match.' }); }   /*ACCTMATCH: no window over the screen */\n"
     "      if (W._gcBulkDrop && W._gcBulkDrop.add) { try { W._gcBulkDrop.open(); W._gcBulkDrop.add([file]); } catch (e) {} return done("),
    # ── each row's job list is its own (patch PICKLIGHT re-applies a pick on a look-alike list after a redraw) ──
    ("  var pick = it.kind === 'pay' ? '<select class=\"gas-pick\" data-gas-pick=\"inv\">' + invOptions(it) + '</select>' : '<select class=\"gas-pick\" data-gas-pick=\"pid\">' + jobOptions('') + '</select>';",
     "  var own = function(h){ return h.replace('<option value=\"\">', '<option value=\"~' + esc(it.id) + '\">'); };   /*ACCTMATCH: each row's list is its own — a pick never lands on another row */\n"
     "  var pick = it.kind === 'pay' ? '<select class=\"gas-pick\" data-gas-pick=\"inv\">' + own(invOptions(it)) + '</select>' : '<select class=\"gas-pick\" data-gas-pick=\"pid\">' + own(jobOptions('')) + '</select>';"),
    ("<select class=\"gas-pick\" data-gas-pick=\"fix\">' + jobOptions('') + '</select>",
     "<select class=\"gas-pick\" data-gas-pick=\"fix\">' + jobOptions('').replace('<option value=\"\">', '<option value=\"~' + esc(e.id) + '\">') /*ACCTMATCH*/ + '</select>"),
    ("  pick = pick || (it.sug ? { pid: it.sug.pid, inv: it.sug.inv } : {});",
     "  if (it.state && it.state !== 'open') return Promise.resolve({ ok: true, note: 'Already done.' });   /*ACCTMATCH: a pick that comes twice changes nothing */\n"
     "  pick = pick || (it.sug ? { pid: it.sug.pid, inv: it.sug.inv } : {});"),
    # ── Needs a match: the dropped / e-mailed receipts and bills inline (patch MONEY's 📥 Needs a job) ──
    ("      h += N.length ? N.slice(0, 300).map(needHtml).join('') : '<div class=\"gas-msg good\">Nothing here needs a match.</div>';",
     "      var MN = W._gcAcctMatch ? W._gcAcctMatch.rows() : '';   /*ACCTMATCH: the dropped / e-mailed receipts and bills, inline */\n"
     "      h += N.length || MN ? MN + N.slice(0, 300).map(needHtml).join('') : '<div class=\"gas-msg good\">Nothing here needs a match.</div>';"),
    ("Needs a match (' + (N.length + E.reduce(function(a, x){ return a + x.n; }, 0))",
     "Needs a match (' + (N.length + E.reduce(function(a, x){ return a + x.n; }, 0) + (W._gcAcctMatch ? W._gcAcctMatch.n() : 0) /*ACCTMATCH*/)"),
    ("  pn.innerHTML = h; count();\n}",
     "  if (W._gcAcctMatch && (UI.view === 'needs' || UI.view === 'upload')) h = W._gcAcctMatch.top() + h;   /*ACCTMATCH: the drop zone + the progress */\n"
     "  pn.innerHTML = h; count();\n}"),
    ("  try { var n3 = W._gcMoney && W._gcMoney.needs ? arr(W._gcMoney.needs()).length : 0; if (n3) o.push({ k: 'job'",
     "  try { var n3 = W._gcMoney && W._gcMoney.needs && !W._gcAcctMatch /*ACCTMATCH: inline now*/ ? arr(W._gcMoney.needs()).length : 0; if (n3) o.push({ k: 'job'"),
    ("function needCount(){ return needs().length + elsewhere().reduce(function(a, x){ return a + x.n; }, 0); }",
     "function needCount(){ return needs().length + elsewhere().reduce(function(a, x){ return a + x.n; }, 0) + (W._gcAcctMatch ? W._gcAcctMatch.n() : 0); }   /*ACCTMATCH*/"),
    ("  var sig = invoices().length + '|' + Object.keys(S.needs).length",
     "  var sig = (W._gcAcctMatch ? W._gcAcctMatch.sig() : '') /*ACCTMATCH*/ + '|' + invoices().length + '|' + Object.keys(S.needs).length"),
    ("function pull(force){\n  if (S.loading) return S.loading;",
     "function pull(force){\n  try { if (W._gcAcctMatch) W._gcAcctMatch.pull(force); } catch (e) {}   /*ACCTMATCH: the money mailbox (dropped / e-mailed receipts) is read with it */\n  if (S.loading) return S.loading;"),
    ("SI(function(){ if (!D.hidden && root()) paint(); }, 1500);   /* the page only — nothing here reaches the cloud */",
     "SI(function(){ if (!D.hidden && root()) { paint(); try { if (W._gcAcctMatch) W._gcAcctMatch.tick(); } catch (e) {} } }, 1500);   /* the page only — nothing here reaches the cloud (ACCTMATCH: its progress too) */"),
    # ── MONEY: the one-tap place, for Accounting ──
    ("W._gcMoney = { poRule: poRulePid,",
     "W._gcMoney = { place: place, /*ACCTMATCH*/ poRule: poRulePid,"),
    # ── BULKDROP: the same file by e-mail is a duplicate; where a store receipt prints the job ──
    ("    if (res.already && rec.dropId && rec.dropId !== it.id) return finish(it, { k: 'dup', why: 'the same file was dropped on ' + s(rec.at).slice(0, 10), link: linkFor('mm', rec) });",
     "    if (res.already && s(rec.dropId) !== s(it.id)) return finish(it, { k: 'dup', why: 'the same file ' + (rec.via === 'bulk drop' ? 'was dropped' : 'came in by e-mail') + ' on ' + s(rec.at).slice(0, 10), link: linkFor('mm', rec) });   /*ACCTMATCH*/"),
    ("    return 'nosubtle-' + blob.size + '-' + s(blob.lastModified);",
     "    return 'nosubtle-' + blob.size + '-' + s(blob.lastModified) + '-' + low(blob.name);   /*ACCTMATCH: two different files of one size are not \"the same file\" (the server still compares the stored copies) */"),
    ("'\"jobName\":\"the customer / homeowner / job name if printed\",",
     "'\"jobName\":\"the customer / homeowner / job name if printed (a store receipt such as Home Depot prints PO/JOB NAME: a number like T601 goes in po, a name goes in jobName)\",'   /*ACCTMATCH*/ + '"),
]

applied = 0
for o, n in EDITS:
    if n in src: continue
    assert src.count(o) == 1, ('anchor not found exactly once', src.count(o), o[:100])
    src = src.replace(o, n); applied += 1

TAG = '<script id="gc-patch-acctmatch">'
js = open(os.path.join(here, 'acctmatch_tail.js'), encoding='utf-8').read(); assert '</script' not in js.lower() and '/*ACCTMATCH*/' in js
if TAG in src:
    i = src.index(TAG) + len(TAG); j = src.index('</script>', i)
    if src[i:j] != '\n' + js: src = src[:i] + '\n' + js + src[j:]; applied += 1
else:
    a = '<script id="gc-patch-acctsimple">'; assert src.count(a) == 1
    k = src.index('</script>', src.index(a)) + len('</script>')
    src = src[:k] + '\n' + TAG + '\n' + js + '</script>' + src[k:]; applied += 1

if src == src0: print('ACCTMATCH already patched')
else: open(P, 'w', encoding='utf-8').write(src); print('ACCTMATCH applied (' + str(applied) + ' changes)')
