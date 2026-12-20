#!/usr/bin/env python3
r"""Idempotent patch TEXTRECEIPT (owner 12/20): "We can also text the Grayco number a picture of the receipts or text expensive on
address or po and it will go directly to that job."

Server: netlify/functions/_lib/textin.js + _lib/textexpense.js. A texted receipt goes through the receipts intake (gc_mail_money, via
"📱 text"); a texted expense with no photo is a gc_mail_money receipt record with no file, textExpense: true, lostReceipt: true and
exp { amount, vendor, what, date, paidWith, cardLast4, who, when } — placed on its ONE job (si.route 'book'), so the CRM books it as a
pending expense the usual way.

The page gets:
  · window._gcTextReceipt = { stamp(expense, rec), sync(list) } (<script id="gc-patch-textreceipt">):
      stamp — a texted expense's booked expense carries lostReceipt: true (until its photo comes), source 'text', textedIn, paidWith,
              cardLast4, postedBy / postedByEmail / postedAt (who and when), its words; a texted receipt is marked textedIn.
      sync  — the photo texted after the expense (the record now has a file) → put on the expense already booked: receipt + lostReceipt
              false (only when the expense has no receipt yet). Runs when the money records are read — never on a timer.
  · the four call sites: the money auto-booking (bookExpense), ✅ Confirm in 📧 Receipts e-mailed in, the money records' read
    (process), and a "📱 texted in" / "🧾 no receipt" chip on each row of 📧 Receipts e-mailed in.
No alert / confirm / prompt; nothing is sent.
Usage: python3 tools/patch_TEXTRECEIPT.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_TEXTRECEIPT__'

BLOCK = r"""<script id="gc-patch-textreceipt">
/* """ + MARK + r""" patch TEXTRECEIPT: texted receipts / texted expenses (lost receipts) → the expense on the job */
(function(W){
'use strict';
if (!W || W._gcTextReceipt) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function texted(rec){ return !!rec && (/📱/.test(s(rec.via)) || (Array.isArray(rec.vias) && rec.vias.some(function(v){ return /📱/.test(s(v)); }))); }
function stamp(e, rec){
  if (!e || !rec) return e;
  if (texted(rec)) e.textedIn = true;
  if (!rec.textExpense) return e;
  var x = rec.exp || {}, f = arr(rec.files)[0], who = x.who || {};
  e.source = 'text'; e.lostReceipt = !(f && f.ref);
  e.desc = (f && f.ref ? '📱 Texted expense' : '📱 Texted expense (no receipt)') + ' — ' + (s(x.desc) || s(x.vendor) || s(x.what) || 'expense');
  if (s(x.vendor)) { e.vendor = s(x.vendor); e.payee = s(x.vendor); }
  if (s(x.what)) e.memo = s(x.what);
  if (s(x.paidWith)) e.paidWith = s(x.paidWith);
  if (s(x.cardLast4)) e.cardLast4 = s(x.cardLast4);
  if (s(who.name)) e.postedBy = s(who.name);
  if (s(who.email)) e.postedByEmail = s(who.email);
  if (s(x.when)) e.postedAt = s(x.when);
  if (f && f.ref) { e.receipt = f.ref; e.receiptName = s(f.name); e.files = arr(rec.files).map(function(z){ return { name: z.name, ref: z.ref, type: z.type }; }); }
  return e;
}
function sync(list){
  if (typeof W._setExpenses !== 'function') return 0;
  var ex = arr((W._crm || {}).expenses), n = 0, put = {};
  arr(list).forEach(function(rec){
    if (!rec.textExpense || !arr(rec.files).length) return;
    var id = 'EXPM-' + s(rec.id).replace(/^MM-/, ''), e = ex.filter(function(y){ return s(y.id) === id || s(y.mailId) === s(rec.id); })[0];
    if (e && !s(e.receipt) && e.lostReceipt !== false) { put[s(e.id)] = rec; n++; }
  });
  if (!n) return 0;
  var at = new Date().toISOString();
  W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ var rec = e && put[s(e.id)]; if (!rec) return e; var f = arr(rec.files)[0];
    return Object.assign({}, e, { receipt: f.ref, receiptName: s(f.name), files: arr(rec.files).map(function(z){ return { name: z.name, ref: z.ref, type: z.type }; }), lostReceipt: false, receiptFoundAt: s(rec.receiptFound) || at, desc: s(e.desc).replace(' (no receipt)', ''), updatedAt: at }); }); });
  try { if (W._gcPushAll) (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ W._gcPushAll(); }, 900); } catch (er) {}
  return n;
}
function chips(x, chip){ return (texted(x) ? chip('📱 texted in', '#ecfeff', '#155e75') : '') + (x && x.textExpense && !arr(x.files).length ? chip('🧾 no receipt — texted expense', '#fef9c3', '#854d0e') : ''); }
W._gcTextReceipt = { stamp: stamp, sync: sync, chips: chips, texted: texted };
})(typeof window !== 'undefined' ? window : null);
</script>
"""

EDITS = [
    ('<script id="gc-patch-money">', BLOCK + '<script id="gc-patch-money">'),
    ("try { if (W._gcPayback) W._gcPayback.stampMail(e, rec); } catch (er) {}   /* patch PAYBACK */",
     "try { if (W._gcPayback) W._gcPayback.stampMail(e, rec); } catch (er) {}   /* patch PAYBACK */\n  try { if (W._gcTextReceipt) e = W._gcTextReceipt.stamp(e, rec); } catch (er) {}   /* patch TEXTRECEIPT */"),
    ("      if (x.ret) { e.isReturn = true; e.returnOf = s(x.ret.origExp); }",
     "      if (x.ret) { e.isReturn = true; e.returnOf = s(x.ret.origExp); }\n      try { if (W._gcTextReceipt) e = W._gcTextReceipt.stamp(e, x); } catch (er) {}   /* patch TEXTRECEIPT */"),
    ("function process(list, done){\n",
     "function process(list, done){\n  try { if (W._gcTextReceipt) W._gcTextReceipt.sync(list); } catch (er) {}   /* patch TEXTRECEIPT */\n"),
    ("'<div style=\"margin-top:4px\">' + (x.maybePersonal ? chip('❓ Maybe personal', '#fef3c7', '#92400e') : '')",
     "'<div style=\"margin-top:4px\">' + (W._gcTextReceipt ? W._gcTextReceipt.chips(x, chip) : '') /* patch TEXTRECEIPT */ + (x.maybePersonal ? chip('❓ Maybe personal', '#fef3c7', '#92400e') : '')"),
]

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('TEXTRECEIPT: already patched')
    sys.exit(0)
for a, _ in EDITS:
    n = src.count(a)
    if n != 1:
        print('TEXTRECEIPT: anchor found %d times, nothing changed: %r' % (n, a[:80]))
        sys.exit(1)
for a, b in EDITS:
    src = src.replace(a, b, 1)
open(path, 'w', encoding='utf-8').write(src)
print('TEXTRECEIPT: patched')
