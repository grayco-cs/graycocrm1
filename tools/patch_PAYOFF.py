#!/usr/bin/env python3
"""patch PAYOFF (12/24, "yes, exactly that wording, nothing changes by itself"): a payment taken off an invoice says who took it off, and one that was taken off by
   mistake can be put back (gcPaymentLedger.putBack; the line is on Data check, /onesource-core.js card_off). Changes index.html. A second run says "already patched"."""
import os, sys
p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(p, encoding='utf-8', newline='').read()
if 'patch PAYOFF' in t: print('already patched'); sys.exit()
def swap(a, b):
    global t
    if t.count(a) != 1: sys.exit('PAYOFF: %d places instead of 1: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b)
swap("function _gcPLFields(inv, list, removedId, added){\n", """/* patch PAYOFF: who took a payment off */
function _gcPLWho(){ try{ var e=String((window.__GC_AUTH__&&window.__GC_AUTH__.email&&window.__GC_AUTH__.email())||localStorage.getItem('grayco_user')||'').toLowerCase(), u=(((window._crm||{}).users)||[]).filter(function(x){ return x&&String(x.email||'').toLowerCase()===e; })[0]; return (u&&u.name)||e||'staff'; }catch(x){ return 'staff'; } }
function _gcPLFields(inv, list, removedId, added){
""")
swap("    if(f) y = Object.assign({}, y, f);\n  }\n  y = M.withLedger(y, list||[]);", "    if(f && Array.isArray(f.voidedPayments)) f.voidedPayments = f.voidedPayments.map(function(p){ return p && String(p.id)===String(removedId) && !p.voidedBy ? Object.assign({}, p, {voidedBy:_gcPLWho()}) : p; });   /* patch PAYOFF */\n    if(f) y = Object.assign({}, y, f);\n  }\n  y = M.withLedger(y, list||[]);")
swap("_pj.offRow(p, _pjAt, '')", "_pj.offRow(p, _pjAt, _gcPLWho())")
swap("  deletePayment: async function(payId){\n", """  /* patch PAYOFF: a person puts a payment back that was taken off: the same payment, recorded again now */
  putBack: async function(invId, payId){
    await loadPayments(); var invs = await _gcPLInvs(), inv = invs.find(function(i){ return i && i.id===invId; }), off = inv && (inv.voidedPayments||[]).filter(function(p){ return p && String(p.id)===String(payId); }).pop(); if(!off) return {ok:false, why:'That payment is not on this computer yet. Try again in a moment.'};
    if((inv.payments||[]).some(function(p){ return p && String(p.id)===String(payId); })) return {ok:true, already:true};
    var _late = (inv.voidedPayments||[]).concat(_allPayments[invId]||[]).reduce(function(m,p){ return p && String(p.id)===String(payId) && Date.parse(p.voidedAt)>=m ? Date.parse(p.voidedAt)+1 : m; }, Date.now());   /* the computer that took it off may have a clock that is ahead */
    var row = Object.assign({}, off, {at:new Date(_late).toISOString(), putBackBy:_gcPLWho()}), amt = parseFloat(off.amount)||parseFloat(off.amountWas)||0; ['status','voided','voidedAt','voidedBy','voidWhy','amt','amountWas','updatedAt'].forEach(function(k){ delete row[k]; }); row.amount = amt; if(!(amt>0)) return {ok:false, why:'The amount of that payment is not known. Record it again.'};
    _allPayments[invId] = (_allPayments[invId]||[]).filter(function(p){ return p && String(p.id)!==String(payId); }).concat([row]); if(window._gcPayNote) window._gcPayNote(invId, row); await savePayments();
    await _gcPLPut((await _gcPLInvs()).map(function(i){ return i && i.id===invId ? _gcPLFields(i, _allPayments[invId], null, row) || i : i; }), invId);
    var _now = (await _gcPLInvs()).find(function(i){ return i && i.id===invId; }); return ((_now||{}).payments||[]).some(function(p){ return p && String(p.id)===String(payId) && !p.voided; }) ? {ok:true} : {ok:false, why:'It is not on the invoice yet. Try again in a moment.'};
  },
  deletePayment: async function(payId){
""")
open(p, 'w', encoding='utf-8', newline='').write(t); print('patched')
