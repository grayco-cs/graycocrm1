#!/usr/bin/env python3
"""patch SAMEBUY (owner 12/15): "Bank statements can go in as a statement but we should always watch out for if we paid the receipt if it's
on our account too we can't double pay or double count expenses because of any conflicting tools ... when they send a bill for the month it
auto checks everything and we need to find issues then and mark off the correct invoices we are paying" + "Also marks any returns".

index.html (staff only: the office + admins, by role — the existing moneyPerson() gate):
  0. <script id="gc-patch-suppliers"> = netlify/functions/_lib/suppliers.js again (word for word: + ⚠ already paid, ⚠ charged twice,
     ⚠ credit not applied, the statement credit ↔ the CRM's return); <script id="gc-patch-samebuy"> = netlify/functions/_lib/samebuy.js
     (window._gcSameBuy: THE one same-purchase check).
  1. The same-purchase sweep (every 30 s on an office / admin computer): whatever tool booked it (an e-mailed receipt, a snapped photo,
     a dropped file, QuickBooks, a supplier bill, a card import …), a SURE second copy is archived and linked to the first (_dupOf, kept,
     never deleted — only while ⚡ "e-mailed invoices / receipts" is on; off → it is only flagged); a MAYBE pair is flagged (maybeDupOf).
  2. 📧 Receipts e-mailed in → "⚠ Same purchase?" tab: each flagged / archived pair → "Same purchase — archive this one" /
     "Not the same" / "↩ Not the same — restore" (remembered: e.notSameAs).
  3. A bank / card statement e-mailed in (rec.bank) never becomes a supplier statement draft.
Idempotent: a 2nd run says "already patched".
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
FN = os.path.join(ROOT, 'netlify', 'functions', '_lib')
SUP = open(os.path.join(FN, 'suppliers.js'), encoding='utf-8').read().rstrip()
SB = open(os.path.join(FN, 'samebuy.js'), encoding='utf-8').read().rstrip()
MARK = '/*SAMEBUY*/'

src = open(P, encoding='utf-8').read()
changed = False

# 0a. the suppliers rule file, word for word
OPEN = '<script id="gc-patch-suppliers">\n'
i = src.index(OPEN); j = src.index('\n</script>', i)
if src[i + len(OPEN):j] != SUP:
    src = src[:i + len(OPEN)] + SUP + src[j:]; changed = True
# 0b. the same-purchase check, word for word
SBO = '<script id="gc-patch-samebuy">\n'
if SBO in src:
    i = src.index(SBO); j = src.index('\n</script>', i)
    if src[i + len(SBO):j] != SB:
        src = src[:i + len(SBO)] + SB + src[j:]; changed = True
else:
    i = src.index(OPEN); j = src.index('\n</script>\n', i) + len('\n</script>\n')
    src = src[:j] + SBO + SB + '\n</script>\n' + src[j:]; changed = True

def rep(old, new):
    global src, changed
    n = src.count(old)
    if n != 1:
        sys.exit('patch_SAMEBUY: expected 1 of %r, found %d' % (old[:80], n))
    src = src.replace(old, new); changed = True

if MARK not in src:
    if '/*ALLRECEIPTS*/' not in src:
        sys.exit('patch_SAMEBUY: run tools/patch_ALLRECEIPTS.py first')
    # 3. bank statements are not supplier statements
    rep("x.kind === 'statement' && x.stmt && !have[x.id]", "x.kind === 'statement' && x.stmt && !x.bank " + MARK + " && !have[x.id]")
    # 1 + 2. the sweep and the ⚠ Same purchase? tab (inside the OWNERTODO block, next to 📧 Receipts e-mailed in)
    rep("var AR_TAB = 'wait';", r'''var AR_TAB = 'wait';
/* patch SAMEBUY: the one same-purchase check over every expense, whatever tool booked it */
var SB_AT = 0;
function sbExp(id){ return arr(crm().expenses).filter(function(e){ return e && s(e.id) === s(id); })[0] || null; }
function sbList(){ var B = W._gcSameBuy; if (!B) return [];
  return arr(crm().expenses).filter(function(e){ if (!e || e.deleted) return false;
    if (e._dupOf && e.sameBuy && !e.sameBuy.ok) return true;   /* archived by the check: shown so a person can undo it */
    return !!s(e.maybeDupOf) && B.live(e) && arr(e.notSameAs).map(s).indexOf(s(e.maybeDupOf)) < 0 && !!sbExp(e.maybeDupOf); }); }
function sbSet(id, f){ if (typeof W._setExpenses !== 'function') return false; W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ return e && s(e.id) === s(id) ? f(e) : e; }); }); try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {} return true; }
function sbSweep(){
  var B = W._gcSameBuy; if (!B || typeof W._setExpenses !== 'function' || !moneyPerson() || Date.now() - SB_AT < 30000) return;
  SB_AT = Date.now();
  var r = B.sweep(arr(crm().expenses)), auto = !!(W._gcAutoOn && W._gcAutoOn('mailed_invoice_booking'));
  if (!auto) { r.flag = r.flag.concat(r.archive.map(function(x){ return { id: x.id, other: x.keep, why: x.why + ' (sure)' }; })); r.archive = []; }
  if (!r.archive.length && !r.flag.length) return;
  var A = {}, F = {}, K = {}, at = nowIso();
  r.archive.forEach(function(x){ A[x.id] = x; (K[x.keep] = K[x.keep] || []).push(x); }); r.flag.forEach(function(x){ F[x.id] = x; });
  var ch = false;
  W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ if (!e) return e; var id = s(e.id);
    if (A[id]) { ch = true; return Object.assign({}, e, { archived: true, _dupOf: A[id].keep, statusWas: s(e.status), status: 'duplicate', sameBuy: { keep: A[id].keep, why: A[id].why, at: at, by: 'same-purchase check' }, updatedAt: at }); }
    if (K[id]) { ch = true; return Object.assign({}, e, { sameAs: arr(e.sameAs).concat(K[id].map(function(x){ return { id: x.id, why: x.why, at: at }; })).slice(-20), updatedAt: at }); }
    if (F[id] && s(e.maybeDupOf) !== F[id].other) { ch = true; return Object.assign({}, e, { maybeDupOf: F[id].other, maybeDupWhy: F[id].why, updatedAt: at }); }
    return e; }); });
  try { if (ch && W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {}
}
function sbLine(e){ var p = projects().filter(function(q){ return s(q.id) === s(e && e.pid); })[0]; return e ? esc(s(e.vendor || e.payee) || 'expense') + ' · ' + (num0(e.amt) < 0 ? '−$' : '$') + Math.abs(num0(e.amt)).toFixed(2) + ' · ' + esc(s(e.date).slice(0, 10)) + ' · ' + (p ? esc(s(p.name)) : 'no job') + ' · ' + esc(s(e.source || e.by).slice(0, 40)) : '—'; }
function num0(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function sbRow(e, i){
  var other = sbExp(e._dupOf || e.maybeDupOf), arch = !!e._dupOf;
  return '<div class="gc-mm-row" data-i="' + i + '"><div style="font-weight:600">' + (arch ? '🔗 Linked as the same purchase (archived)' : '⚠ Same purchase?') + '</div>' +
    '<div style="font-size:12.5px;margin-top:4px">This: ' + sbLine(e) + '</div><div style="font-size:12.5px">' + (arch ? 'Kept: ' : 'Already in the CRM: ') + sbLine(other) + '</div>' +
    '<div style="font-size:12px;color:#92400e;margin-top:2px">' + esc(s(arch ? e.sameBuy && e.sameBuy.why : e.maybeDupWhy)) + '</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + (arch ? '<button type="button" class="gcx-b" data-sb-undo>↩ Not the same — restore</button><button type="button" class="gcx-b gcx-p" data-sb-ok>✓ Right</button>' :
      '<button type="button" class="gcx-b gcx-p" data-sb-yes>Same purchase — archive this one</button><button type="button" class="gcx-b" data-sb-no>Not the same</button>') + '</div><div data-mm-msg style="font-size:12.5px;margin-top:4px"></div></div>';
}
function sbClick(ev, e, row){
  var who = myName(), at = nowIso(), msg = row.querySelector('[data-mm-msg]');
  if (ev.target.closest('[data-sb-yes]')) { var k = s(e.maybeDupOf); sbSet(e.id, function(x){ return Object.assign({}, x, { archived: true, _dupOf: k, statusWas: s(x.status), status: 'duplicate', sameBuy: { keep: k, why: s(x.maybeDupWhy), at: at, by: who, ok: true }, updatedAt: at }); }); row.innerHTML = '<div style="color:#15803d;font-weight:700">✓ Linked as the same purchase — archived (kept, not counted twice)</div>'; return true; }
  if (ev.target.closest('[data-sb-no]')) { var o = s(e.maybeDupOf); sbSet(e.id, function(x){ return Object.assign({}, x, { notSameAs: arr(x.notSameAs).concat([o]).slice(-20), maybeDupOf: '', maybeDupWhy: '', updatedAt: at }); }); sbSet(o, function(x){ return Object.assign({}, x, { notSameAs: arr(x.notSameAs).concat([s(e.id)]).slice(-20), updatedAt: at }); }); row.innerHTML = '<div style="color:#15803d;font-weight:700">✓ Not the same — both stay</div>'; return true; }
  if (ev.target.closest('[data-sb-undo]')) { var kp = s(e._dupOf); sbSet(e.id, function(x){ var y = Object.assign({}, x, { archived: false, _dupOf: '', status: s(x.statusWas) || 'pending', notSameAs: arr(x.notSameAs).concat([kp]).slice(-20), sameBuy: Object.assign({}, x.sameBuy || {}, { undone: at, undoneBy: who, ok: true }), updatedAt: at }); return y; }); sbSet(kp, function(x){ return Object.assign({}, x, { notSameAs: arr(x.notSameAs).concat([s(e.id)]).slice(-20), updatedAt: at }); }); row.innerHTML = '<div style="color:#15803d;font-weight:700">↩ Restored — both are counted</div>'; return true; }
  if (ev.target.closest('[data-sb-ok]')) { sbSet(e.id, function(x){ return Object.assign({}, x, { sameBuy: Object.assign({}, x.sameBuy || {}, { ok: true, okBy: who, okAt: at }), updatedAt: at }); }); row.innerHTML = '<div style="color:#15803d;font-weight:700">✓ Kept as one purchase</div>'; return true; }
  return false;
}''')
    rep("  var LS = arLists(), L = AR_TAB === 'arch' ? LS.arch : AR_TAB === 'placed' ? LS.placed : LS.wait;",
        "  var LS = arLists(), SBL = sbList(), L = AR_TAB === 'same' ? SBL : AR_TAB === 'arch' ? LS.arch : AR_TAB === 'placed' ? LS.placed : LS.wait;   " + MARK)
    rep("tab('arch', '🚫 Archived', LS.arch.length) + '</div>' +",
        "tab('arch', '🚫 Archived', LS.arch.length) + (SBL.length || AR_TAB === 'same' ? tab('same', '⚠ Same purchase?', SBL.length) : '') + '</div>' +")
    rep("    L.map(function(x, i){ var si = x.si || {}, f = arr(x.files)[0] || {}, from = arFrom(x), d = MM.done[x.id] || {};",
        "    L.map(function(x, i){ if (AR_TAB === 'same') return sbRow(x, i); var si = x.si || {}, f = arr(x.files)[0] || {}, from = arFrom(x), d = MM.done[x.id] || {};")
    rep("    var x = L[+row.getAttribute('data-i')], f = arr(x.files)[0] || {}, form = row.querySelector('[data-mm-form]'), msg = row.querySelector('[data-mm-msg]');",
        "    if (AR_TAB === 'same') { sbClick(ev, L[+row.getAttribute('data-i')], row); return; }\n    var x = L[+row.getAttribute('data-i')], f = arr(x.files)[0] || {}, form = row.querySelector('[data-mm-form]'), msg = row.querySelector('[data-mm-msg]');")
    rep("    if (on && moneyPerson() && Date.now() - lastPull > 600000)", "    try { sbSweep(); } catch (e) {}   " + MARK + "\n    if (on && moneyPerson() && Date.now() - lastPull > 600000)")
    rep("W._gcMoneyMail = { arFrom: arFrom,", "W._gcMoneyMail = { sbSweep: sbSweep, sbList: sbList, arFrom: arFrom,")

if not changed:
    print('already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8').write(src)
print('patched')
