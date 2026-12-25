#!/usr/bin/env python3
"""patch PAYKEEP (12/25): an older copy of a bill or invoice never takes a payment off again. A payment recorded in Payment details stood on the bill as "paid" (no payment
row), so any program or computer that saved a copy from before it opened the bill again; and when that happened right after the click, the CRM even kept "not paid" as the
person's own decision. Now (1) onesource-core.js: of two copies, the one that does not know the newest entry of the payment history (recorded, changed, undone) takes the
payment from the other; (2) the disk guard does the same before it looks for a person's edits; (3) a decision made on a screen that did not know the payment does not count
against it; (4) Payment details says itself what a person did, also while an automatic job runs. A person who undoes, changes or voids a payment has that entry on their copy:
their change stands. (5) localsafe-core.js: the "older whole-list save" guard no longer mixes the two copies; (6) when the shared copy misses a payment (or an undo) this computer knows, it goes up again at the next normal push. Idempotent (page, localsafe-core.js, localsafe.js, onesource-core.js, tools/acctstick_tail.js, tools/paydetail_tail.js)."""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYKEEP' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PAYKEEP: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYKEEP')

CORE = [("function joinInv(win, other){\n  if (!win || !other || win === other) return win;\n  var y = joinPays(win, other),",
"""/* patch PAYKEEP (12/25): Payment details writes every payment recorded, changed or undone into payHistory. Two copies meet: the one that does not know the newest of these entries is the
   older one as far as the money goes, whatever its stamp says, and takes the payment fields of the other. */
var PAYF = ['status', 'paid', 'paidDate', 'openBalance', 'amountPaid', 'checkNo', 'payMethod', 'payInfo'];
function payEntries(r){ return arr(r && r.payHistory).filter(function(h){ return h && h.id && /^(record|edit|undo)$/.test(s(h.kind)); }); }
function payKnown(r){ return payEntries(r).reduce(function(m, h){ return s(h.at) > m ? s(h.at) : m; }, ''); }
function joinHist(win, other){
  var W = arr(win.payHistory), O = arr(other.payHistory); if (!O.length) return win;
  var by = {}, miss = false, list = W.slice(); W.forEach(function(h, i){ if (h && h.id) by[h.id] = i; });
  O.forEach(function(h){ if (!h || !h.id) return; var i = by[h.id]; if (i === undefined) { list.push(h); miss = true; } else if (h.undone && !list[i].undone) { list[i] = h; miss = true; } });
  if (!miss) return win;
  list.sort(function(a, b){ return s(a && a.at) < s(b && b.at) ? -1 : s(a && a.at) > s(b && b.at) ? 1 : 0; });
  var o = Object.assign({}, win, { payHistory: list.slice(-30) }), last = payEntries(other).filter(function(h){ return s(h.at) === payKnown(other); })[0];
  if (last && by[last.id] === undefined && payKnown(other) > payKnown(win) && !isDeadInv(win)) {
    /* both are paid: another program marked the older copy paid (from the books): only what it does not know (check number, how) is filled in; paid with its own check or payment row = left */
    var both = last.kind === 'record' && invPaid(win) && invPaid(other), own = both && (payRows(win).length || (s(win.checkNo) && s(win.checkNo) !== s(other.checkNo)));
    if (!own) PAYF.forEach(function(k){
    if (other[k] !== undefined) o[k] = other[k]; else if (win[k] !== undefined) o[k] = k === 'payInfo' ? { none: true } : k === 'paid' ? false : k === 'openBalance' || k === 'amountPaid' ? null : ''; });
  }
  var at = stampAfter(stampOf(win), stampOf(other)); if (at) o.updatedAt = at; return o;
}
function joinInv(win, other){
  if (!win || !other || win === other) return win;
  win = joinHist(win, other);   /* patch PAYKEEP */
  var y = joinPays(win, other),"""),
("(/paid|partial/.test(low(r.status)) ? 'sent' : r.status)", "(/paid|partial/.test(low(r.status)) ? (isSubBill(r) && (r.approved === true || r.approvedAt) ? 'approved' : 'sent') : r.status)"),   # a sub bill open again is approved, not "sent"
("  join: joinInv, joinRows: joinRows,", "  payKnown: payKnown, payFields: PAYF,   /* patch PAYKEEP */\n  join: joinInv, joinRows: joinRows,")]

STICK = [("s(M[f].by), M[f].src); if (f === 'payments')", "s(M[f].by), M[f].src); if (paySeen('invs', f)) M[f].h = I.payKnown(y);   /* patch PAYKEEP */ if (f === 'payments')"),
("var v = fields[f]; if (v === null && opt.nullIsClear !== false) v = undefined; if (v !== undefined && canon(v).length > MAXV * 4) return; if (put(L, id, f, entry(v, at, by, opt.src, opt.what))) n++; });",
 "var v = fields[f]; if (v === null && opt.nullIsClear !== false) v = undefined; if (v !== undefined && canon(v).length > MAXV * 4) return; var en = entry(v, at, by, opt.src, opt.what); if (opt.knew !== undefined && paySeen(L, f)) en.h = opt.knew;   /* patch PAYKEEP */\n    if (put(L, id, f, en)) n++; });"),
("(!arr(p.r.payments).length && !arr(p.r.voidedPayments).length)) continue;", "(!arr(p.r.payments).length && !arr(p.r.voidedPayments).length && !arr(p.r.payHistory).length)) continue;   /* patch PAYKEEP: a payment without a row stands in the history */"),
("      if (put(L, id, f, entry(bv === null && a[f] !== undefined && a[f] !== null ? undefined : bv, at, by, 'person'))) { n++; hit[id] = 1; }",
 "      var en = entry(bv === null && a[f] !== undefined && a[f] !== null ? undefined : bv, at, by, 'person'); if (paySeen(L, f)) en.h = IV().payKnown(b);   /* patch PAYKEEP: which payment this screen knew */\n      if (put(L, id, f, en)) { n++; hit[id] = 1; }"),
("function fixRec0(L, r, pay){\n", "/* patch PAYKEEP: the fields a payment writes: a decision made on a screen that did not know the bill's newest payment yet does not count against it */\nfunction paySeen(L, f){ return L === 'invs' && !!IV() && !!IV().payKnown && IV().payFields.indexOf(f) > -1; }\nfunction fixRec0(L, r, pay){\n"),
("    if (f === 'onlinePays' && L === 'invs') return;", "    if (paySeen(L, f) && s(E.h !== undefined ? E.h : E.at) < IV().payKnown(r)) return;   /* patch PAYKEEP */\n    if (f === 'onlinePays' && L === 'invs') return;")]

S = "setInv(function(L){ return L.map(function(x){ return x && String(x.id) === String(r.id) ? y : x; }); });"
a1 = S + "\n    if (r.pid) { if (full) reg("; a2 = "  " + S + "\n  var ep = e.expPrev || {};"
DET = [("function snap(r){ var o = {}; FIELDS.forEach(function(k){ o[k] = r[k] === undefined ? null : clone(r[k]); }); return o; }\n",
"""function snap(r){ var o = {}; FIELDS.forEach(function(k){ o[k] = r[k] === undefined ? null : clone(r[k]); }); return o; }
/* patch PAYKEEP: what a person recorded, changed or undid here is kept as that person's decision, also while an automatic job is running */
function keep(r, y, what){
  try {
    var f = {}; FIELDS.forEach(function(k){ if (k !== 'payments' && JSON.stringify(r[k]) !== JSON.stringify(y[k])) f[k] = y[k]; });
    if (typeof W._gcDecide === 'function') W._gcDecide('invs', r.id, f, { src: 'person', by: myName(), what: what, knew: W.GCOneSrc && W.GCOneSrc.inv.payKnown ? W.GCOneSrc.inv.payKnown(y) : undefined });
  } catch (e) {}
}
"""),
(a1, "keep(r, y, 'Payment details');   /* patch PAYKEEP */\n    " + a1), (a2, "  keep(r, y, 'Payment details, undone');   /* patch PAYKEEP */\n" + a2)]
SAFE = [("function guardList(inc, cur, recent){", "/* join (patch PAYKEEP): bills and invoices — the kept copy first takes the payment only the other copy knows; a mix of the two (its history and check number, but \"approved\") is never made */\nfunction guardList(inc, cur, recent, join){"),
("    if (!(sc > si)) return;\n    var m = Object.assign({}, c);\n", "    if (!(sc > si)) return;\n    if (join) { try { c = join(c, r) || c; } catch (e) {} }\n    var m = Object.assign({}, c);\n")]
SAFEUI = [("C.guardList(v, LAST[k]);", "C.guardList(v, LAST[k], null, /^inv(s|oices)$/.test(k) && W.GCOneSrc && W.GCOneSrc.inv ? W.GCOneSrc.inv.join : null);   /* patch PAYKEEP */")]
PUSH = [("/* SAVES: the same records (by id, any order) — a merged list that only re-orders the cloud's is not a change to send */\n", "/* patch PAYKEEP: a page left open since before this patch can write its old copy of a bill over the shared one, with a newer stamp: this computer still has the payment (or that a\n   person took it off), the cloud has not. The stamp does not tell, so the payment itself is looked at and the list goes up with the next normal push (no timer of its own; ten times at most). */\nvar _gcsvPayTries = {};\nfunction _gcsvPayAhead(mine, cloud){\n  try{\n    var I = window.GCOneSrc && window.GCOneSrc.inv, c = {}, i, r, x, k, kc, hit = false, last; if(!I || !I.payKnown || !Array.isArray(mine) || !Array.isArray(cloud)) return false;\n    for(i = 0; i < cloud.length; i++) if(cloud[i] && cloud[i].id != null) c[String(cloud[i].id)] = cloud[i];\n    for(i = 0; i < mine.length; i++){\n      r = mine[i]; if(!r || !Array.isArray(r.payHistory) || !(x = c[String(r.id)]) || !(k = I.payKnown(r)) || I.isDead(x) || I.isDead(r)) continue;\n      kc = I.payKnown(x); last = r.payHistory.filter(function(h){ return h && h.at === k; })[0];\n      if(!(k > kc || (k === kc && last && last.kind === 'record' && !last.undone && I.paid(r) && !I.paid(x)))) continue;\n      k = r.id + '|' + k; if((_gcsvPayTries[k] = (_gcsvPayTries[k] || 0) + 1) <= 10) hit = true;\n    }\n    return hit;\n  }catch(e){ return false; }\n}\n/* SAVES: the same records (by id, any order) — a merged list that only re-orders the cloud's is not a change to send */\n"), ('        if(Array.isArray(_val) && Array.isArray(_cloudRaw) && _gcsvAhead(_val, _cloudRaw)){', "        if(Array.isArray(_val) && Array.isArray(_cloudRaw) && (_gcsvAhead(_val, _cloudRaw) || (row.key === 'invs' && _gcsvPayAhead(await idbGet('invs'), _cloudRaw)))){"), ('      if(_rem !== null && _idbSnapshot[row.key] === _rem){', "      if(_rem !== null && _idbSnapshot[row.key] === _rem && !(row.key === 'invs' && _gcsvPayAhead(_val, _cloudRaw))){")]   # an outdated page's copy over the shared one: the payment goes up again
go('localsafe-core.js', SAFE); go('localsafe.js', SAFEUI); go('onesource-core.js', CORE); go('tools/acctstick_tail.js', STICK); go('tools/paydetail_tail.js', DET); go('index.html', STICK + DET + PUSH)
