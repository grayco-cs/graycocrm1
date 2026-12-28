#!/usr/bin/env python3
"""patch PAYWORD (12/28): the ledger's word of a payment is the whole word.
A payment (or its undo) reaches another computer first through the ledger (gc_decisions), then with the list. That computer wrote its older bill as "paid" with the ledger's time: a few milliseconds
later than the bill the person saved, and without the line in the payment history. So the poorer copy was the "newest" one, went to the office and stayed there: the line (who, when, what it was
before = what Undo needs) was gone for everybody.
Now the ledger's entries carry the time of the save itself, and the history line goes with them until the office's list has it (DL.invhist; older pages leave it alone). A line is only put on a bill whose money
already says what that line says.
tools/acctstick_tail.js, tools/paydetail_tail.js and the page. Idempotent. usage: python3 tools/patch_PAYWORD.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYWORD' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PAYWORD: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYWORD')
DET = [("knew: W.GCOneSrc && W.GCOneSrc.inv.payKnown ? W.GCOneSrc.inv.payKnown(y) : undefined });\n",
 "at: y.updatedAt, knew: W.GCOneSrc && W.GCOneSrc.inv.payKnown ? W.GCOneSrc.inv.payKnown(y) : undefined });   /* at: patch PAYWORD */\n"
 "    if (typeof W._gcPayLine === 'function') { var ph = {}; arr(r.payHistory).forEach(function(h){ if (h.id) ph[h.id] = h; }); arr(y.payHistory).forEach(function(h){ if (h.id && (!ph[h.id] || (h.undone && !ph[h.id].undone))) W._gcPayLine(r.id, h, y.updatedAt); }); }\n")]
STICK = [("/* the invoice with every payment fact on it; the entry older pages read follows */\n", """/* patch PAYWORD: the line in the payment history goes with the ledger's word of a payment, until the office's own list is seen to have it (two hours at most), so the ledger stays small */
var LINE_MS = 7200000, LSEEN = {};   /* LSEEN: lines the office's list has (with * = also marked undone) */
function lineOld(e){ return !e || !(Date.parse(s(e.at)) > Date.now() - LINE_MS) || !!(e.v && (LSEEN[s(e.v.id) + '*'] || (!e.v.undone && LSEEN[s(e.v.id)]))); }
/* small: the empty values of "what it was before" go as names only; a line the office already has goes as its mark only */
function linePack(h){ if (h.undone && LSEEN[s(h.id)]) return { id: h.id, at: h.at, kind: h.kind, undone: true, undoneBy: h.undoneBy, undoneAt: h.undoneAt, mark: 1 }; var v = clone(h);
  if (isObj(v.prev)) { var n = Object.keys(v.prev).filter(function(k){ return v.prev[k] === null; }); n.forEach(function(k){ delete v.prev[k]; }); if (n.length) v.pn = n.join(' '); } return v; }
function lineOpen(v){ var h = clone(v); if (h.pn) { h.prev = isObj(h.prev) ? h.prev : {}; s(h.pn).split(' ').forEach(function(k){ if (!(k in h.prev)) h.prev[k] = null; }); delete h.pn; } return h; }
/* the office's list as it was read: these lines have arrived */
W._gcPayLineSeen = function(list){ try { var L = DL.invhist; if (!L || !Array.isArray(list)) return; var ids = Object.keys(L).filter(function(i){ return Object.keys(L[i]).length; }); if (!ids.length) return;
  list.forEach(function(r){ var E = r && L[s(r.id)]; if (!E) return; arr(r.payHistory).forEach(function(h){ var e = h && E[s(h.id)]; if (e && Date.parse(s(e.at)) < Date.now() - 20000 && (!e.v.undone || h.undone)) { LSEEN[s(h.id) + (h.undone ? '*' : '')] = 1; delete E[s(h.id)]; } }); }); } catch (e) { warn(e); } };
W._gcPayLine = function(id, h, at){ try { id = s(id); if (!id || !h || !h.id) return; var L = DL.invhist = DL.invhist || {};
  Object.keys(L).forEach(function(i){ Object.keys(L[i]).forEach(function(k){ if (lineOld(L[i][k])) delete L[i][k]; }); if (!Object.keys(L[i]).length) delete L[i]; });
  (L[id] = L[id] || {})[s(h.id)] = { at: s(at) || nowIso(), by: me(), src: 'person', v: linePack(h) }; dirty(); } catch (e) { warn(e); } };
/* the bill with the lines it lacks: only when its money already says what the line says (the fields decided with that line are on it, or the payment row is) */
function lineFix(id, y){
  var H = (DL.invhist || {})[id], I = IV(); if (!H || !I || !I.payKnown) return y; var L = arr(y.payHistory), at = {}, out = null, kn = I.payKnown(y), M = (DL.invs || {})[id] || {}, F = (DL.invpay || {})[id] || {}; L.forEach(function(h, i){ if (h && h.id) at[h.id] = i; });
  Object.keys(H).sort(function(a, b){ return s(H[a].v && H[a].v.at) < s(H[b].v && H[b].v.at) ? -1 : 1; }).forEach(function(k){
    var h = H[k].v; if (!h || lineOld(H[k])) return; var i = at[k];
    if (i !== undefined) { if (h.undone && !L[i].undone) { out = out || L.slice(); out[i] = Object.assign({}, L[i], { undone: true, undoneBy: h.undoneBy, undoneAt: h.undoneAt }); } return; }
    if (h.mark) return;
    if (s(h.at) > kn && /^(record|edit|undo)$/.test(s(h.kind))) {
      var f = Object.keys(M).filter(function(x){ return s(M[x].h) === s(h.at) && I.payFields.indexOf(x) > -1; }), here = arr(y.payments).concat(arr(y.voidedPayments)).map(function(x){ return s(x.id); });
      if (f.length ? !f.every(function(x){ var v = y[x]; return M[x].del ? (v === undefined || v === null || v === '') : canon(v) === canon(M[x].v); }) : !Object.keys(F).some(function(x){ return s(F[x].at) >= s(h.at) && Date.parse(s(F[x].at)) - Date.parse(s(h.at)) < 5000 && here.indexOf(x) > -1; })) return;
    }
    out = out || L.slice(); at[k] = out.length; out.push(lineOpen(h));
  });
  if (!out) return y;
  out.sort(function(a, b){ return s(a && a.at) < s(b && b.at) ? -1 : s(a && a.at) > s(b && b.at) ? 1 : 0; }); return Object.assign({}, y, { payHistory: out.slice(-30) });
}
/* the invoice with every payment fact on it; the entry older pages read follows */
"""),
 ("  var y = b || a, z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n",
  "  var y = b || a, ln = lineFix(id, y); if (ln !== y) { if (y === r) ln.updatedAt = new Date((Date.parse(s(r.updatedAt)) || Date.now()) + 1).toISOString(); y = b = ln; }   /* patch PAYWORD */\n  var z = IV().payFit ? IV().payFit(y) : y; if (z !== y) return z;   /* patch PAYFIT */\n"),
 ("    var SL = src[L]; if (!isObj(SL)) return; var DLL", "    var SL = src[L]; if (!isObj(SL)) return; var old = L === 'invhist' ? lineOld : null; var DLL"),
 ("var e = SR[f]; if (!isObj(e) || !e.at) return; var w = better(", "var e = SR[f]; if (!isObj(e) || !e.at || (old && old(e))) return; var w = better(")]
go('tools/paydetail_tail.js', DET); go('tools/acctstick_tail.js', STICK); go('index.html', DET + STICK + [("      try{ if(window._gcScope) window._gcScope.seen(row.key, _cloudRaw); }catch(_sn){}   /* patch SCOPESTORE */\n",
 "      try{ if(window._gcScope) window._gcScope.seen(row.key, _cloudRaw); }catch(_sn){}   /* patch SCOPESTORE */\n      try{ if(row.key === 'invs' && window._gcPayLineSeen) window._gcPayLineSeen(typeof _cloudRaw === 'string' ? JSON.parse(_cloudRaw) : _cloudRaw); }catch(_pls){}   /* patch PAYWORD */\n")])
