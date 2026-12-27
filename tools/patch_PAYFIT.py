#!/usr/bin/env python3
"""patch PAYFIT (12/27): 1) a payment recorded on a computer whose clock is fast came back after somebody undid it on another computer: the undo carried an earlier time than the payment. A change
in Payment details is now always written later than everything on the bill the person is looking at. 2) A bill paid in full ($500) and corrected to more ($700), here or on a computer that had
not seen the payment yet, said "paid $700, $0 open". Payment details now writes down what the bill was and what was paid; when the bill turns out to be more, the check stays on it as one payment
row and the rest is open. Only payments recorded from this version on; a bill marked paid afterwards stays paid.
onesource-core.js, localsafe.js, tools/paydetail_tail.js, tools/acctstick_tail.js and the page. Idempotent."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYFIT' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PAYFIT: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYFIT')
go('onesource-core.js', [
 ("function joinHist(win, other){\n", """/* patch PAYFIT: the bill's last payment (Payment details) closed it at h.of with h.got paid in all, and the bill is more than that now: what was paid stays, with its check, and the rest is open.
   Done once per payment (r.payFit = its history id), so a bill somebody marks paid afterwards stays paid; again = old fields of that same payment were laid over it once more (localsafe.js) */
function payFit(r, again){
  if (!r || !invPaid(r) || isDeadInv(r)) return r; var h = payEntries(r).filter(function(x){ return !x.undone && x.kind !== 'undo'; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }).pop();
  var got = money(h && h.got), was = money(h && h.of), A = invAmount(r); if (!(got > 0.004) || !(was > 0.004) || !(A > was + 0.005) || (s(r.payFit) === s(h.id) && !again)) return r;
  var rows = arr(r.payments), k = 'PD_' + s(h.id), i = r.payInfo && !r.payInfo.none ? r.payInfo : {}, d = ymd(r.paidDate) || ymd(h.at);
  if (!payRows(r).length) { if (rows.concat(arr(r.voidedPayments)).some(function(x){ return s(x.id) === k; })) return r;
    rows = rows.concat([{ id: k, source: 'paydetail', amount: got, amt: got, date: d, method: s(i.method || r.payMethod), checkNo: s(r.checkNo), ref: s(i.ref || r.checkNo), paidFrom: s(i.paidFrom), note: s(i.note), by: s(h.by), at: s(h.at) }]); }
  if (sumRows(rows.filter(function(x){ return !payDead(x); })) > got + 0.005) return r;   /* more came in since */
  return Object.assign({}, r, settle(r, rows, d), { payFit: s(h.id), updatedAt: stampAfter(stampOf(r), '') || r.updatedAt });
}
function joinHist(win, other){
"""),
 ("  payKnown: payKnown, payFields: PAYF,", "  payFit: payFit,   /* patch PAYFIT */\n  payKnown: payKnown, payFields: PAYF,")])
go('localsafe.js', [
 ("        if (r.changed) {\n          var ok1 = await idbSet(k, r.list);\n", """        if (r.changed) {
          var fit = /^inv(s|oices)$/.test(k) && W.GCOneSrc && W.GCOneSrc.inv && W.GCOneSrc.inv.payFit, sentPay = {}; if (fit) { C.pending(OB, k).forEach(function(e){ if (e.f && s(e.f.status).toLowerCase() === 'paid' && e.f.payHistory) sentPay[s(e.id)] = 1; }); r.list = r.list.map(function(x){ return x && sentPay[s(x.id)] ? fit(x, true) : x; }); }   /* patch PAYFIT: paid here, corrected to more elsewhere */
          var ok1 = await idbSet(k, r.list);
""")])
DET = [("function save(id, f){\n  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only admins and the office can change payment details.' });\n", """/* patch PAYFIT: a person's change is later than everything on the bill he looks at, also when the computer that saved it last has a fast clock */
function laterThan(r){ var now = nowIso(), top = arr(r.payHistory).reduce(function(m, h){ var x = s(h.at); return x > m ? x : m; }, s(r.updatedAt)), t = Date.parse(top); return t && t >= Date.parse(now) ? new Date(t + 1).toISOString() : now; }
function save(id, f){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only admins and the office can change payment details.' });
"""),
 ("var full = newPaid >= A - 0.004, at = nowIso(), by = myName(), cl = !isBill(r);", "var full = newPaid >= A - 0.004, at = laterThan(r), by = myName(), cl = !isBill(r);"),
 ("expPrev: expPrev };\n    y.payHistory", "expPrev: expPrev };\n    if (full) { entry.of = r2(A); entry.got = r2(newPaid); }   /* patch PAYFIT: what the bill was, and what was paid in all */\n    y.payHistory"),
 ("  var at = nowIso(), by = myName(), y = Object.assign({}, r);\n  unsnap(y, e.prev);", "  var at = laterThan(r), by = myName(), y = Object.assign({}, r);\n  unsnap(y, e.prev);")]
STICK = [
 ("if (!L || !Array.isArray(list) || (!DL[L] && !(L === 'invs' && DL.invpay))) return list;", "if (!L || !Array.isArray(list) || (!DL[L] && L !== 'invs')) return list;   /* patch PAYFIT: bills always */"),
 ("  return b || (a !== r ? a : null);\n}\n", "  var y = b || a, z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n  return b || (a !== r ? a : null);\n}\n"),
 ("  var o = null, top = '';\n  Object.keys(M).forEach(function(f){\n    var E = M[f]; if (!E) return;\n", """  var o = null, top = '';
  var kn = L === 'invs' && r.payFit && IV() && IV().payKnown ? IV().payKnown(r) : '', kt = kn ? new Date((Date.parse(kn) || 0) + 15000).toISOString() : '';   /* patch PAYFIT: that payment closed a smaller bill; what is written on the bill now follows its row */
  Object.keys(M).forEach(function(f){
    var E = M[f]; if (!E) return;
    if (kn && s(E.h) === kn && s(E.at) <= kt && (MONEYF[f] || paySeen(L, f))) return;
""")]
STAMP = [("    r.updatedAt = now; if (!r.savedAt) r.savedAt = now; n++;\n  }\n  LAST[key] = next;", "    var was = Date.parse(r.updatedAt || ''); r.updatedAt = /^inv(s|oices)$/.test(key) && was >= Date.parse(now) ? new Date(was + 1).toISOString() : now;   /* patch PAYFIT: a changed bill is never stamped earlier than the copy it changes (saved by a computer whose clock is fast): the change did not leave this computer */\n    if (!r.savedAt) r.savedAt = now; n++;\n  }\n  LAST[key] = next;")]
go('tools/statusfix_core.js', STAMP); go('tools/acctstick_tail.js', STICK); go('tools/paydetail_tail.js', DET); go('index.html', DET + STICK + STAMP)

# 2: the last stamp before the disk (index.html, "a record that changed is stamped when it is written") lowered it again on a computer with the right clock
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
A = """        now = now || new Date().toISOString();
        try{ r.updatedAt = now; }catch(e){}
"""
B = """        now = now || new Date().toISOString();
        var was = /^inv(s|oices)$/.test(k) ? Date.parse(u) || 0 : 0;   /* patch PAYFIT (2): a changed bill is never stamped earlier than it was */
        try{ r.updatedAt = was >= Date.parse(now) ? new Date(was + 1).toISOString() : now; }catch(e){}
"""
if 'patch PAYFIT (2)' in t: print('index.html (2): already patched')
elif t.count(A) != 1: print('patch_PAYFIT: index.html (2) has the place %d times' % t.count(A)); sys.exit(1)
else:
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print('index.html (2): patched PAYFIT')

# 3: the shared "an invoice as a person left it" step wrote this computer's own time over the later one
t = open(P, encoding='utf-8', newline='').read()
A = "if(M&&M.changedBy) return Object.assign(M.changedBy(was, now), {updatedAt:new Date().toISOString()}); }catch(e){} return now; };"
B = "if(M&&M.changedBy){ var _n=new Date().toISOString(), _w=Date.parse((was&&was.updatedAt)||'')||0; if(_w>=Date.parse(_n)) _n=new Date(_w+1).toISOString(); if(now&&String(now.updatedAt||'')>_n&&Date.parse(now.updatedAt)) _n=String(now.updatedAt); return Object.assign(M.changedBy(was, now), {updatedAt:_n}); /* patch PAYFIT (3): never earlier than the bill as it was */ } }catch(e){} return now; };"
if 'patch PAYFIT (3)' in t: print('index.html (3): already patched')
elif t.count(A) != 1: print('patch_PAYFIT: index.html (3) has the place %d times' % t.count(A)); sys.exit(1)
else:
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t.replace(A, B)); os.replace(P + '.tmp', P); print('index.html (3): patched PAYFIT')
