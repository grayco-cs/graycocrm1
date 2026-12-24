#!/usr/bin/env python3
"""patch PAYJOIN (12/24): a customer payment could disappear from its invoice when two people (or a person and a card payment) put money on the
same invoice: the newer copy of the invoice, or the remembered "decision", replaced the whole payment list. Now payments are joined one by one
(/onesource-core.js join / joinMap / changedBy):
  - _gcUnionMerge (every pull, push, restore), the screen's list setter, this computer's disk write
  - the decisions layer (tools/acctstick_tail.js): it keeps "payment X added" / "payment Y taken off" (its own list "invpay"), never the whole list
  - the separate payment list (invoicePayments): a push is joined with the cloud's; a removed row stays there as void with 0
  - every place that takes a payment off or changes one leaves its mark (payment screen, the old invoice screen, payment details undo, lump sums)
  - the sent / overdue sweep no longer gives an invoice a newer stamp than a person's edit (its own stamp + 1 ms)
  - each payment save keeps its own invoice, also when the next one is opened while it saves
  - the payment screen says when the payment reached everyone, or shows "Not sent yet" with Try again
Changes index.html, tools/acctstick_tail.js and tools/paydetail_tail.js (the blocks' sources). A second run says "already patched"."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
MARK = '__GC_PATCH_PAYJOIN__'
STICK = [
 ("  isPersonNow: function(list){ return personWindow(lk(list) || list); }\n", "  isPersonNow: function(list){ return personWindow(lk(list) || list); },\n  merge: function(d){ return mergeInto(DL, d); }   /* patch PAYJOIN: another computer's decisions, as they come from the cloud */\n"),
 ("var w = better(DR[f], e); if (w !== DR[f]) { DR[f] = e; ch = true; }", "var w = better(DR[f], e); if (f === 'payments' && L === 'invs' && DR[f] && payLost(id, w, w === e ? DR[f] : e)) ch = true; if (w !== DR[f]) { DR[f] = e; ch = true; }"),
 ("function put(L, id, f, e){ if (!L || !id || !f) return false;", """/* patch PAYJOIN: two whole lists meet and the newer one is written by this version (it never drops a payment without a mark): a payment only the other
   one has was typed on a page that still runs the old version, so it is kept as a fact of its own */
function payLost(id, win, lose){
  var I = IV(); if (!I || !win.j || win.del || !Array.isArray(win.v) || lose.del || !Array.isArray(lose.v)) return false; var has = {}, n = 0; I.keyed(id, win.v).forEach(function(e){ has[e.k] = 1; });
  I.keyed(id, lose.v).forEach(function(e){ if (!has[e.k] && e.own && !((DL.invpay || {})[id] || {})[e.k] && I.rows({ payments: [e.x] }).length && payPut(id, e.k, e.x, false, s(lose.at), s(lose.by))) n++; });
  return n > 0;
}
function put(L, id, f, e){ if (!L || !id || !f) return false; if (L === 'invs' && f === 'payments') e.j = 1;"""),
 ("""/* ── a list corrected to the decisions (the same array when nothing to do) ── */
function fixRec(L, r){
  var id = rid(L, r); if (!id) return null; var M = DL[L] && DL[L][id]; if (!M) return null;
  var o = null, top = '';
  Object.keys(M).forEach(function(f){
    var E = M[f]; if (!E) return; if (s(E.at) > top) top = s(E.at);
""", """/* __GC_PATCH_PAYJOIN__ patch PAYJOIN: an invoice's payments are kept as single facts — "payment X added", "payment Y taken off" — in their own list
   (DL.invpay = { invoice id: { payment id: { v: row } | { del: 1, v: mark } } }), never as the whole list: the whole list one person's computer
   remembered was put back over the payment someone else had added meanwhile. The old whole-list entry (invs … payments) still comes from pages that
   run the old version and is still written for them (it always holds the joined list, so they show the same); here it only ever ADDS its rows. */
var MONEYF = { status: 1, paid: 1, paidDate: 1, lastPaidDate: 1, amountPaid: 1, partialPaid: 1, openBalance: 1 };   /* worked out from the payments */
function IV(){ var M = W.GCOneSrc && W.GCOneSrc.inv; return M && M.join ? M : null; }
function payFacts(id, r){
  var P = (DL.invpay || {})[id], M = DL.invs && DL.invs[id], whole = M && M.payments && !M.payments.del && Array.isArray(M.payments.v) ? M.payments : null;
  if (!P && !whole) return null; var o = { id: id, payments: [], voidedPayments: [], __at: {} }, I = IV();
  Object.keys(P || {}).forEach(function(k){ var E = P[k]; if (!E || !isObj(E.v)) return; if (E.del) o.voidedPayments.push(Object.assign({ id: k }, E.v, { voidedAt: s(E.v.voidedAt) || s(E.at) })); else { o.payments.push(s(E.v.id) ? E.v : Object.assign({}, E.v, { id: k })); o.__at[k] = s(E.at); } });
  if (whole) o.payments = I.joinRows(id, o.payments, whole.v, {}); return o;
}
function payPut(id, k, v, del, at, by){ var L = DL.invpay = DL.invpay || {}, R = L[id] = L[id] || {}, e = { at: at, by: by, src: 'person', v: clone(v) }; if (del) e.del = 1; if (R[k] && !!R[k].del === !!del && canon(R[k].v) === canon(e.v)) return false; var w = better(R[k], e); if (w === R[k]) return false; R[k] = e; return true; }
/* what a person's save changed in the payments of one invoice */
function payDiff(id, a, b, at, by){
  var I = IV(); if (!I) return 0; var n = 0, A = {}, was = {}; I.keyed(id, a.payments).forEach(function(e){ A[e.k] = e.x; }); I.keyed(id, a.voidedPayments).forEach(function(e){ was[e.k] = 1; });
  I.keyed(id, b.payments).forEach(function(e){ if ((!A[e.k] || canon(A[e.k]) !== canon(e.x)) && payPut(id, e.k, e.x, false, at, by)) n++; });
  I.keyed(id, b.voidedPayments).forEach(function(e){ if (!was[e.k] && payPut(id, e.k, e.x, true, at, by)) n++; });
  return n;
}
/* window._gcPayNote(invoice id, row, taken off?): the payment screen says it itself */
W._gcPayNote = function(id, row, off){ try { id = s(id); var k = s(row && row.id); if (!id || !k) return; if (payPut(id, k, row, !!off, nowIso(), me())) { STATS.recorded++; dirty(); } } catch (e) { warn(e); } };
/* the invoice with every payment fact on it; the entry older pages read follows */
function payFix(id, r){
  var I = IV(); if (!I) return r; var F = payFacts(id, r); if (!F && !arr(r.voidedPayments).length) return r;
  var n = 0; I.keyed(id, r.voidedPayments).forEach(function(e){ var P = (DL.invpay || {})[id]; if (P && P[e.k] && !P[e.k].del && payPut(id, e.k, e.x, true, s(e.x.voidedAt) || s(r.updatedAt) || nowIso(), 'someone')) n++; });
  if (n) F = payFacts(id, r);
  var y = F ? I.join(r, F) : r, M = DL.invs && DL.invs[id], E = M && M.payments;
  if (E && canon(E.v) !== canon(arr(y.payments))) { var at0 = s(E.at0) || s(E.at), now = nowIso(); if (now <= s(E.at)) now = new Date((Date.parse(s(E.at)) || 0) + 1).toISOString();
    Object.keys(M).forEach(function(f){ if (f !== 'payments' && !(MONEYF[f] && (M[f].pf || s(M[f].at) <= at0))) return; M[f] = entry(f === 'payments' ? arr(y.payments) : y[f], now, s(M[f].by), M[f].src); if (f === 'payments') { M[f].at0 = at0; M[f].j = 1; } else M[f].pf = 1; }); n++; }   /* at0 = when a person saved it; pf = follows the payments */
  if (n) { DIRTY = true; if (!payFix.t) payFix.t = later(function(){ payFix.t = 0; saveLocal(); schedulePush(); }, 50); }
  return y;
}
/* a write that lost a payment this computer already had gets it back (a screen that had not caught up) */
function payKeep(L, list){
  var I = L === 'invs' ? IV() : null, S = SNAP[L]; if (!I || !S || !Array.isArray(list)) return list; var out = null;
  for (var i = 0; i < list.length; i++) { var r = list[i]; if (!isObj(r)) continue; var p = S[rid(L, r)]; if (!p || !p.r || p.r === r || (!arr(p.r.payments).length && !arr(p.r.voidedPayments).length)) continue; var y = I.join(r, p.r); if (y !== r) { out = out || list.slice(); out[i] = y; STATS.payKept = (STATS.payKept || 0) + 1; } }
  return out || list;
}
/* ── a list corrected to the decisions (the same array when nothing to do) ── */
function fixRec(L, r){
  if (L !== 'invs' || !IV()) return fixRec0(L, r, null);
  var id = rid(L, r); if (!id) return null; var a = payFix(id, r), M = DL.invs && DL.invs[id], b = M ? fixRec0(L, a, { payments: 1, at: M.payments ? s(M.payments.at0) || s(M.payments.at) : '', live: IV().rows(a).length }) : null;
  return b || (a !== r ? a : null);
}
function fixRec0(L, r, pay){
  var id = rid(L, r); if (!id) return null; var M = DL[L] && DL[L][id]; if (!M) return null;
  var o = null, top = '';
  Object.keys(M).forEach(function(f){
    var E = M[f]; if (!E) return;
    if (pay && (f === 'payments' || (MONEYF[f] && ((pay.at && (E.pf || s(E.at) <= pay.at)) || (pay.live && f === 'status' && /^(sent|overdue|outstanding|partial|draft|)$/.test(low(E.v))))))) return;   /* follows the payments */
    if (s(E.at) > top) top = s(E.at);
"""),
 ("  if (!L || !Array.isArray(list) || !DL[L]) return list;\n", "  if (!L || !Array.isArray(list) || (!DL[L] && !(L === 'invs' && DL.invpay))) return list;\n"),
 ("    var a = jparse(prev[id].b, {}), b = next[id].r, ks = {};\n", "    var a = jparse(prev[id].b, {}), b = next[id].r, ks = {};\n    if (L === 'invs') { var np = payDiff(id, a, b, at, by); if (np) { n += np; hit[id] = 1; } }   /* patch PAYJOIN */\n"),
 ("          var rr = record(L, list), g0 = stampIds(L, list, rr), g = guard(kn, g0);\n", "          var lk0 = payKeep(L, list), rr = record(L, lk0), g0 = stampIds(L, lk0, rr), g = guard(kn, g0);   /* patch PAYJOIN: payKeep */\n"),
 ("    (L === 'invs' ? ['invs', 'invoices'] : [L]).forEach(function(k){ if (Array.isArray(c[k])) { var g = guard(L, c[k]);", "    (L === 'invs' ? ['invs', 'invoices'] : [L]).forEach(function(k){ if (Array.isArray(c[k])) { var g = guard(L, payKeep(L, c[k]));"),
 ("fn(function(prev){ var g = Array.isArray(prev) ? guard(L, prev) : prev; return g; });", "fn(function(prev){ var g = Array.isArray(prev) ? guard(L, payKeep(L, prev)) : prev; return g; });"),
]
def swap(t, a, b, where, n=1):
    if t.count(a) != n: sys.exit('PAYJOIN: %s: expected %d, found %d: %r' % (where, n, t.count(a), a[:110]))
    return t.replace(a, b)
def stick(t, where):
    a = t.index("function guard(key, list){"); g = "  var L = lk(key); if (!L || !Array.isArray(list) || !DL[L]) return list;\n"
    for x, y in STICK:
        if x.startswith("  if (!L || !Array.isArray(list)"): x, y = g, "  var L = lk(key);" + y[1:]
        t = swap(t, x, y, where)
    return t
INDEX = [
 # 1 where two copies meet
 ("""if(newer(rec, byId[id])){ byId[id]=Object.assign({}, byId[id], rec); } }
""", """{ var _pjO = byId[id], _pjN = newer(rec, _pjO); _pjI = key==='invs' || key==='invoices';
                 if(_pjN) byId[id]=Object.assign({}, _pjO, _pjI ? _pjJoin(rec, _pjO) : rec); else if(_pjI) byId[id] = _pjJoin(_pjO, rec); } }   /* patch PAYJOIN: every payment of both copies */
"""),
 ("""  // THE universal merge: union of a+b by id, minus tombstones. Never drops
""", """  /* __GC_PATCH_PAYJOIN__ patch PAYJOIN: an invoice keeps the payments of both copies (/onesource-core.js); before that file is there: at least the rows by their id */
  function _pjJoin(win, other){
    try{ var M = window.GCOneSrc && window.GCOneSrc.inv; if(M && M.join) return M.join(win, other); }catch(e){}
    var a = Array.isArray(win.payments)?win.payments:[], b = Array.isArray(other.payments)?other.payments:[], h = {}; a.concat(Array.isArray(win.voidedPayments)?win.voidedPayments:[], Array.isArray(other.voidedPayments)?other.voidedPayments:[]).forEach(function(p){ if(p && p.id) h[p.id]=1; });
    var add = b.filter(function(p){ return p && p.id && !h[p.id]; }); return add.length ? Object.assign({}, win, {payments:a.concat(add)}) : win;
  }
  // THE universal merge: union of a+b by id, minus tombstones. Never drops
"""),
 ("""        var w = list[j], p = by.get(idOf(w));
""", """        var w = list[j], p = by.get(idOf(w));
        if(p && p !== w && name === '_setInvoices'){ var _pj = window.GCOneSrc && window.GCOneSrc.inv, jw = _pj && _pj.join ? _pj.join(w, p) : w; if(jw !== w){ if(!out) out = list.slice(); out[j] = jw; kept.push(jw); w = jw; } }   /* patch PAYJOIN: a payment only the screen has stays */
"""),
 ("""  var u = function(prev){ var m; try{ m = merge(pl, v, prev); }catch(e){ return v; } return newestJobs(name, m, prev, v); };   /* CTRFIX2 */
""", """  var u = function(prev){ var m; try{ m = merge(pl, v, prev); }catch(e){ return v; } if(name === '_setInvoices' && Array.isArray(m)){ try{ var _pj = window.GCOneSrc && window.GCOneSrc.inv, _by = {}; if(_pj && _pj.join){ (prev||[]).forEach(function(r){ var i = idOf(r); if(i) _by[i] = r; }); m = m.map(function(r){ var p = _by[idOf(r)]; return p && p !== r ? _pj.join(r, p) : r; }); } }catch(e){} }   /* patch PAYJOIN */ return newestJobs(name, m, prev, v); };   /* CTRFIX2 */
"""),
 # 2 the separate payment list
 ("function mergeVal(key, local, inc){\n", "function mergeVal(key, local, inc){\n  if(key === 'invoicePayments'){ var _pj = window.GCOneSrc && window.GCOneSrc.inv; if(_pj && _pj.joinMap) return _pj.joinMap(local, inc); }   /* patch PAYJOIN */\n"),
 ("'priceEdits','gc_deleted_projects'].forEach(function(k){ if(!ALREADY[k]) SHARED[k] = 1; });", "'priceEdits','gc_deleted_projects','invoicePayments' /* patch PAYJOIN: joined with the cloud's, never replaced */].forEach(function(k){ if(!ALREADY[k]) SHARED[k] = 1; });"),
 ("async function savePayments(){ await _gcPLSet(PAYMENTS_KEY, _allPayments);", "async function savePayments(){ try{ var _pj = window.GCOneSrc && window.GCOneSrc.inv; if(_pj && _pj.joinMap) _allPayments = _pj.joinMap(_allPayments, await _gcPLIDB(PAYMENTS_KEY) || {}); }catch(e){}   /* patch PAYJOIN */ await _gcPLSet(PAYMENTS_KEY, _allPayments);"),
 ("  var L = (_allPayments[inv.id] || []).slice(), M = window.GCOneSrc", "  var L = (_allPayments[inv.id] || []).filter(function(p){ return p && p.voided!==true; }), M = window.GCOneSrc"),
 ("      _allPayments[_currentInv.id] = _allPayments[_currentInv.id].filter(function(p){return p.id!==payId;});\n", "      var _pj = window.GCOneSrc && window.GCOneSrc.inv, _pjAt = new Date().toISOString();\n      _allPayments[_currentInv.id] = _pj && _pj.offRow ? _allPayments[_currentInv.id].map(function(p){ return p.id===payId ? _pj.offRow(p, _pjAt, '') : p; }) : _allPayments[_currentInv.id].filter(function(p){return p.id!==payId;});   /* patch PAYJOIN: stays as void, or another computer's list brings it back */\n"),
 ("    await _gcPLPut(invs);\n    _currentInv = invs.find(function(i){return i.id===_currentInv.id;}) || _currentInv;\n    renderPL();\n", "    var _pjOff = ((invs.find(function(i){return i.id===_currentInv.id;})||{}).voidedPayments||[]).filter(function(p){ return p && String(p.id)===String(payId); })[0]; if(_pjOff && window._gcPayNote) window._gcPayNote(_currentInv.id, _pjOff, true);   /* patch PAYJOIN */\n    await _gcPLPut(invs);\n    _currentInv = invs.find(function(i){return i.id===_currentInv.id;}) || _currentInv;\n    renderPL();\n"),
 ("    _allPayments[_currentInv.id].push(payment);\n    await savePayments();\n", "    _allPayments[_currentInv.id].push(payment);\n    if(window._gcPayNote) window._gcPayNote(_currentInv.id, payment);   /* patch PAYJOIN */\n    _pjSent(_currentInv.id);\n    await savePayments();\n"),
 ("function renderPL(){\n", """/* patch PAYJOIN: did the payment reach everyone? The shared list of payment facts is the proof (no reads of its own); not yet after 40 s = a plain line with Try again */
var _pjS = { id:'', t:0, state:'' };
function _pjSent(invId, again){
  if(!window._gcDecisions || !window._gcDecisions.stats) return; _pjS.id = invId; _pjS.state = 'wait'; _pjS.n = 0; if(_pjS.t) clearInterval(_pjS.t);
  if(again){ try{ window._gcDecisions.push(); if(window._gcTabChangeSync) window._gcTabChangeSync('try again'); }catch(e){} }
  _pjS.t = setInterval(function(){ var d = true; try{ d = window._gcDecisions.stats().dirty; }catch(e){}
    if(!d) _pjS.state = 'ok'; else if(++_pjS.n > 40) _pjS.state = 'late'; _pjLine(); if(_pjS.state === 'ok' || _pjS.n > 600){ clearInterval(_pjS.t); _pjS.t = 0; } }, 1000);
}
function _pjLine(){
  var el = document.getElementById('gc-pl-sent'); if(!el) return; var st = _currentInv && _pjS.id === _currentInv.id ? _pjS.state : ''; if(el.getAttribute('data-st') === st) return; el.setAttribute('data-st', st);
  el.style.cssText = 'font-size:12.5px;margin-top:10px;text-align:center;color:' + (st === 'late' ? '#b91c1c' : '#475569');
  el.textContent = st === 'ok' ? '✅ Saved for everyone.' : st === 'wait' ? 'Saving for everyone…' : st === 'late' ? 'This payment is only on this computer so far. Keep this page open. ' : '';
  if(st === 'late'){ var b = document.createElement('button'); b.type = 'button'; b.className = 'gc-pl-btn gc-pl-btn-p'; b.textContent = 'Try again'; b.onclick = function(){ _pjSent(_currentInv.id, true); _pjLine(); }; el.appendChild(b); }
}
function renderPL(){ renderPL0(); _pjLine(); }
function renderPL0(){
"""),
 ("""    // Close button
    '<div style="display:flex;justify-content:flex-end;margin-top:16px;">',
      '<button onclick="window.gcPaymentLedger.close()\"""", """    '<div id="gc-pl-sent" role="status"></div>',   /* patch PAYJOIN */
    // Close button
    '<div style="display:flex;justify-content:flex-end;margin-top:16px;">',
      '<button onclick="window.gcPaymentLedger.close()\""""),
 # 3 a payment taken off or changed by a person leaves its mark
 ("Object.assign({},x,{payments:_up,status:_fp?\"paid\":\"outstanding\",paidDate:_fp?Lt():\"\"})", "window._gcPayChanged(x,Object.assign({},x,{payments:_up,status:_fp?\"paid\":\"outstanding\",paidDate:_fp?Lt():\"\"}))"),
 ("Object.assign({},x,{payments:_up2,status:_fp2?\"paid\":\"outstanding\",paidDate:_fp2?Lt():\"\"})", "window._gcPayChanged(x,Object.assign({},x,{payments:_up2,status:_fp2?\"paid\":\"outstanding\",paidDate:_fp2?Lt():\"\"}))"),
 ("{...x,payments:_newPmts,status:_fullPaid?\"paid\":x.status,paidDate:_fullPaid?Lt():x.paidDate}", "window._gcPayChanged(x,{...x,payments:_newPmts,status:_fullPaid?\"paid\":x.status,paidDate:_fullPaid?Lt():x.paidDate})"),
 ("window.__GC_NE=function(v){", "window._gcPayChanged=function(was, now){ try{ var M=window.GCOneSrc&&window.GCOneSrc.inv; if(M&&M.changedBy) return Object.assign(M.changedBy(was, now), {updatedAt:new Date().toISOString()}); }catch(e){} return now; };   /* patch PAYJOIN: an invoice as a person left it — a payment taken off keeps its mark */\nwindow.__GC_NE=function(v){"),
 ("    y.updatedAt = at; NEW[r.id] = y;\n", "    y.updatedAt = at; y = window._gcPayChanged(r, y);   /* patch PAYJOIN */ NEW[r.id] = y;\n"),
 ("    var entry = { id: uid('PH'), at: at, by: by, kind: add ? 'record' : 'edit', changes: changes,", "    y = window._gcPayChanged(r, y);   /* patch PAYJOIN */\n    var entry = { id: uid('PH'), at: at, by: by, kind: add ? 'record' : 'edit', changes: changes,"),
 ("    .concat([{ id: uid('PH'), at: at, by: by, kind: 'undo', undid: e.id, changes: diff(get(r), back) }]).slice(-30);\n  y.updatedAt = at;\n", "    .concat([{ id: uid('PH'), at: at, by: by, kind: 'undo', undid: e.id, changes: diff(get(r), back) }]).slice(-30);\n  y.updatedAt = at; y = window._gcPayChanged(r, y);   /* patch PAYJOIN */\n"),
 # 4 the sent / overdue sweep is no person: its own stamp + 1 ms
 ("      list.forEach(function(inv){ if(window._gcNormalizeInvoice(inv)) changed++; });\n", "      list.forEach(function(inv){ if(window._gcNormalizeInvoice(inv)){ changed++; _pjBump(inv); } });\n"),
 ("        try{ window.__GC_MANUAL_SAVE__=true; await window.idbSet(key, list); }\n        finally{ setTimeout(function(){ window.__GC_MANUAL_SAVE__=false; }, 1500); }\n", "        window.__GC_NOSTAMP__=true; var _pjW; try{ _pjW = window.idbSet(key, list); } finally{ window.__GC_NOSTAMP__=false; } await _pjW;   /* patch PAYJOIN: nobody edited these — never newer than a person's edit */\n"),
 ("live.forEach(function(inv){ if(window._gcNormalizeInvoice(inv)) c2++; });", "live.forEach(function(inv){ if(window._gcNormalizeInvoice(inv)){ c2++; _pjBump(inv); } });"),
 ("var sweeping=false;\nwindow._gcFixInvoiceDates = async function(quiet){\n", "var sweeping=false;\nfunction _pjBump(inv){ var t=Date.parse(inv.updatedAt||''); if(isFinite(t)) inv.updatedAt=new Date(t+1).toISOString(); }   /* patch PAYJOIN */\nwindow._gcFixInvoiceDates = async function(quiet){\n"),
 ("stampAll(value, key, !(window.__GC_IS_ACTIVE__ || window.__GC_IS_TYPING__ || window.__GC_MANUAL_SAVE__));", "stampAll(value, key, window.__GC_NOSTAMP__ === true || !(window.__GC_IS_ACTIVE__ || window.__GC_IS_TYPING__ || window.__GC_MANUAL_SAVE__));   /* patch PAYJOIN: NOSTAMP */"),
]
def pin(t):
    """The payment screen kept using "the invoice that is open now" after each wait: opening the next invoice while the first payment was still
    being saved left that payment off its own invoice (one person alone, two payments right after each other). Now each save keeps its own invoice."""
    t = swap(t, "async function _gcPLPut(list){\n  var id = _currentInv.id, one", "async function _gcPLPut(list, id){   /* patch PAYJOIN: the invoice this save is about, not the one that is open now */\n  var one", 'pin')
    t = swap(t, "    var was = _currentInv; _currentInv = inv; var put = _gcPLPut(invs); _currentInv = was; await put;\n", "    await _gcPLPut(invs, invId);\n", 'pin')
    t = swap(t, "async function loadPayments(){ _allPayments = await _gcPLIDB(PAYMENTS_KEY) || {}; }", "async function loadPayments(){ var d = await _gcPLIDB(PAYMENTS_KEY) || {}, _pj = window.GCOneSrc && window.GCOneSrc.inv; _allPayments = _pj && _pj.joinMap ? _pj.joinMap(_allPayments, d) : d; }   /* patch PAYJOIN: a payment still being saved stays in the list when another invoice is opened */", 'pin')
    a = t.index("  addPayment: async function(){\n"); b = t.index("  /* patch ACCTANS (owner 12/24, \"Refund due\")", a); c = t.index("  deletePayment: async function(payId){\n", b); d = t.index("\n};\n", c)
    def body(x, head, more):
        x = x.replace('_currentInv', '_ci').replace('await _gcPLPut(invs);', 'await _gcPLPut(invs, _ci.id);')
        return swap(x, head, head + more, 'pin body')
    add = body(t[a:b], "  addPayment: async function(){\n", "    var _ci = _currentInv; if(!_ci) return; if(Date.now() - (_pjBusy[_ci.id]||0) < 20000) return;   /* patch PAYJOIN: this payment's own invoice, whatever is opened meanwhile; a second click while it saves is the same payment */\n")
    add = swap(add, "    if(!_allPayments[_ci.id]) _allPayments[_ci.id] = [];\n", "    _pjBusy[_ci.id] = Date.now(); try {\n    if(!_allPayments[_ci.id]) _allPayments[_ci.id] = [];\n", 'pin')
    add = swap(add, "    _ci = freshInvs.find(function(i){return i.id===_ci.id;}) || _ci;\n    setTimeout(function(){ renderPL(); }, 300);\n", """    var _on = freshInvs.find(function(i){return i.id===_ci.id;}), _miss = !_on || (window.GCOneSrc && window.GCOneSrc.inv.missing && window.GCOneSrc.inv.missing(_on, [payment]).length);
    if(_currentInv && _currentInv.id===_ci.id){ _currentInv = _on || _currentInv; if(_miss && statusEl){ statusEl.style.color='#b91c1c'; statusEl.textContent='The payment is kept in the payment list, but it is not on the invoice yet. Data check shows it with “Put it back”.'; } else setTimeout(function(){ renderPL(); }, 300); }
    } finally { delete _pjBusy[_ci.id]; }
""", 'pin')
    add = swap(add, "    var payments = _allPayments[_ci.id];\n", "    var payments = _allPayments[_ci.id] || [payment];\n", 'pin')
    dl = body(t[c:d], "    if(!(window._gcOk||window.confirm)('Remove this payment record?')) return;\n", "    var _ci = _currentInv;   /* patch PAYJOIN */\n")
    dl = swap(dl, "    _ci = invs.find(function(i){return i.id===_ci.id;}) || _ci;\n    renderPL();\n", "    if(_currentInv && _currentInv.id===_ci.id){ _currentInv = invs.find(function(i){return i.id===_ci.id;}) || _currentInv; renderPL(); }\n", 'pin')
    t = t[:a] + add + t[b:c] + dl + t[d:]
    return swap(t, "var _pjS = { id:'', t:0, state:'' };\n", "var _pjS = { id:'', t:0, state:'' }, _pjBusy = {};\n", 'pin')
def paydetail(t):
    """tools/paydetail_tail.js is the payment-details block word for word: written only when it differs"""
    q = os.path.join(here, 'paydetail_tail.js'); i = t.index('>', t.index('<script id="gc-patch-paydetail">')) + 1; b = t[i:t.index('</script>', i)].strip('\n') + '\n'
    if os.path.exists(q) and open(q, encoding='utf-8', newline='').read() != b: open(q, 'w', encoding='utf-8', newline='').write(b)

def main():
    p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8', newline='').read(); q = os.path.join(here, 'acctstick_tail.js'); j = open(q, encoding='utf-8', newline='').read()
    if MARK in t and MARK in j: paydetail(t); print('already patched'); return
    if MARK in t or MARK in j: sys.exit('PAYJOIN: only one of index.html / tools/acctstick_tail.js is patched')
    i = t.index('>', t.index('<script id="gc-patch-acctstick">')) + 1; e = t.index('</script>', i); block = t[i:e]; b2 = stick(block, 'decisions block')
    t = t[:i] + b2 + t[e:]; j2 = b2.strip('\n') + '\n'   # the copy had missed two later patches: it is the block again, word for word
    for a, b in INDEX: t = swap(t, a, b, 'index')
    t = pin(t)
    open(p, 'w', encoding='utf-8', newline='').write(t); open(q, 'w', encoding='utf-8', newline='').write(j2); paydetail(t); print('patched')
main()
