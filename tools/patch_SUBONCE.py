#!/usr/bin/env python3
"""tools/patch_SUBONCE.py — patch SUBONCE (owner 12/28): Schedule › "✅ Complete & Invoice" books only what is left of the sub's bid, never the whole bid again.
  1. the button asks what is due for this part (tools/subonce.js); its own words and the percent question for the customer's draw stay;
  2. "↩ Undo complete" beside it when the open item is complete: a bill nobody approved yet is void again;
  3. the sub invoice form offers what is left of the bid, not the whole bid;
  4. a sub's own bill (portal, e-mail) that is plainly the one the button made goes on it; else both stay and the new bill's card in ✅ Approvals asks;
  5. two parts of the work with the same amount on one day are two bills;
  6. moving the % twice before the list is drawn again makes one draft for the customer, not two;
  7. the job page's "Pending Invoices" leaves void bills out.
  8. "Open the bills" in the Data check shows that sub on that job only.
The rule itself is in onesource-core.js (GCOneSrc.sub).
usage: python3 tools/patch_SUBONCE.py [index.html]   (idempotent: a second run says "already patched"). Tests: tools/tests/test_SUBONCE_fn.mjs, test_SUBONCE.mjs"""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if '__GC_PATCH_SUBONCE__' in t: print('index.html: already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: print('patch_SUBONCE: %d times: %s' % (t.count(a), a[:140])); sys.exit(1)
    t = t.replace(a, b)
# 1 · the button: first the step, then the item is complete (with the bill the step gave, or none)
rep('''_(Object.assign({},H,{completed:!0}));var _p=Wt.find(function(p){return p.id===H.pid});var _po=_p?_p.autoPO||"":"";var _sub=(H.vendor||"").trim();var _amt="";if(_p&&Array.isArray(_p.subs)&&_sub){var _s=_p.subs.find(function(s){return s.name===_sub});if(_s&&_s.bidAmt)_amt=String(parseFloat(_s.bidAmt))}rn(''',
    '''var _p=Wt.find(function(p){return p.id===H.pid});var _sub=(H.vendor||"").trim();/* patch SUBONCE */var _go=function(_bill,_say){_(Object.assign({},H,{completed:!0}));rn(''')
# (patch PAYFULL had put its own "what is left of the bid" there; the step below asks the one rule and replaces it)
if 'if(_sub&&_p){var _bl=window._gcSubPay' in t:
    x = t.index('if(_sub&&_p){var _bl=window._gcSubPay'); y = t.index('else if(_p){', x)
    if y - x > 2500 or 'sub bill logged for "+_sub);}' not in t[x:y]: print('patch_SUBONCE: the button looks different'); sys.exit(1)
    t = t[:x] + '''if(_sub&&_p){Oa(function(a){return _bill?_bill(a):a});se(_say||"\\u2705 "+H.title+" complete");}''' + t[y:]
else:
    rep('''if(_sub&&_p){Oa(function(a){return[{id:$t("INV"),pid:_p.id,type:"sub",sub:_sub,po:_po,amt:parseFloat(_amt)||0,desc:H.title+" \\u2014 "+(_p.name||"")+" \\u2014 from schedule",recvDate:Lt(),status:"received",by:"system",files:[]}].concat(a)});se("\\u2705 "+H.title+" complete \\u2014 sub bill logged for "+_sub);}else if(_p){''',
    '''if(_sub&&_p){Oa(function(a){return _bill?_bill(a):a});se(_say||"\\u2705 "+H.title+" complete");}else if(_p){''')
# the button's words: with or without patch SCHEDDONE ("✅ Mark complete" for people who see no money)
L = '"✅ Complete & Invoice"'
if 'complete")}},children:' + L not in t: L = 'window._gcSeesMoney&&window._gcSeesMoney.no()?"✅ Mark complete":' + L
rep('''}else{se("\\u2705 "+H.title+" complete")}},children:''' + L + '''}),''',
    '''}else{se("\\u2705 "+H.title+" complete")}};if(_sub&&_p&&window._gcSubOnce)window._gcSubOnce.press({item:H,job:_p,sub:_sub,sched:la,say:se},_go);else if(_sub&&_p)se("Still loading. Press again in a moment.");else _go(null)},children:''' + L + '''}),H&&(la.find(function(x){return x&&x.id===H.id})||{}).completed&&e.jsx("button",{"data-gc-undone":"1",style:{...ot,padding:"6px 14px",fontSize:12,fontWeight:700,borderRadius:6,marginRight:6},onClick:function(){var _it=H,_p=Wt.find(function(p){return p.id===_it.pid}),_open=function(){_(Object.assign({},_it,{completed:!1,completedDate:""}));rn(function(a){return a.map(function(x){return x.id===_it.id?Object.assign({},x,{completed:!1,completedDate:"",updatedAt:new Date().toISOString()}):x})})};if(window._gcSubOnce)window._gcSubOnce.undo({item:_it,job:_p,open:_open,say:se});else _open()},children:"↩ Undo complete"}),''')
# 3 · the sub invoice form
rep('''if(L.pid&&_sn){var _p=Wt.find(function(p){return p.id===L.pid});if(_p&&_p.subs){var _s=_p.subs.find(function(s){return s.name===_sn});if(_s&&_s.bidAmt)_bidAmt=String(parseFloat(_s.bidAmt))}};''',
    '''if(L.pid&&_sn&&window._gcSubOnce)_bidAmt=window._gcSubOnce.prefill(L.pid,_sn);''')
# 4 · the sub's own bill: from the portal, and by e-mail
rep('''    var k = invNo(iv.invNum), t = Date.parse(s(iv.recvDate || iv.date)) || 0;
    var hit = have.filter(function(h){
''', '''    var k = invNo(iv.invNum), t = Date.parse(s(iv.recvDate || iv.date)) || 0;
    var one = W._gcSubOnce && W._gcSubOnce.match(iv);   /* patch SUBONCE: the bill the Schedule made for this work */
    var hit = one || have.filter(function(h){
''')
rep('''  if (si.route !== 'book' || !si.job || !proj(si.job.pid)) { S.held[rec.id]''', '''  if (/^(book|dup)$/.test(s(si.route)) && si.job && proj(si.job.pid) && onOurs(rec, makeInv(rec, { pid: si.job.pid, sub: si.sub && si.sub.name, subId: si.sub && si.sub.id }))) return { skip: 'matched' };   /* patch SUBONCE */
  if (si.route !== 'book' || !si.job || !proj(si.job.pid)) { S.held[rec.id]''')
rep('''/* OWNERTODO's makeInvoices asks for each invoices@ e-mail''', '''/* patch SUBONCE: the bill the Schedule's ✅ Complete & Invoice made for this work takes the sub's paper */
function onOurs(rec, inv){ var b = W._gcSubOnce ? W._gcSubOnce.match(inv) : null; if (b) { delete S.held[rec.id]; markDone(rec.id, { done: true, invId: s(b.id), at: nowIso(), by: myName() }); } return b; }
/* OWNERTODO's makeInvoices asks for each invoices@ e-mail''')
rep('''  inv._jobCertain = true; inv._matchConfirmed = true; inv.matchedBy = myName(); inv.matchedAt = nowIso();
''', '''  if (S.held[rec.id] !== 'dup' && s(rec.si.route) !== 'dup') { var ours = onOurs(rec, inv); if (ours) return ours; }   /* patch SUBONCE ("It is new" on a possible duplicate stays new) */ else if (W._gcSubOnce) W._gcSubOnce.isNew(inv);
  inv._jobCertain = true; inv._matchConfirmed = true; inv.matchedBy = myName(); inv.matchedAt = nowIso();
''')
rep('''      if (s(h.id) === s(iv.id) || /sub-portal/.test(s(h.source)) || !(''', '''      if (s(h.schedId) && !h.ownBill) return false;   /* patch SUBONCE: ours, with no paper of theirs: ✅ Approvals asks */
      if (s(h.id) === s(iv.id) || /sub-portal/.test(s(h.source)) || !(''')
# 5 · the double check of sub invoices
rep('''    return sub+'|'+amt+'|'+po+'|'+date+'|'+place;
  }''', '''    return sub+'|'+amt+'|'+po+'|'+date+'|'+place+(iv.schedId?'|'+iv.schedId:'');   /* patch SUBONCE: two parts of the work are two bills */
  }''')
rep('''    var s=sig(inv);
    if(!s || s.indexOf('||')===0) return false; // too empty to judge''', '''    var s=sig(Object.assign({},inv,{schedId:''}));   /* patch SUBONCE */
    if(!s || s.indexOf('||')===0) return false; // too empty to judge''')
rep('''      if(excludeId && iv.id===excludeId) return false;
      return sig(iv)===s;''', '''      if(excludeId && iv.id===excludeId) return false;
      if((inv.schedId||'')!==(iv.schedId||'') && !iv.ownBill && !inv.ownBill) return false;
      return sig(Object.assign({},iv,{schedId:''}))===s;''')
rep('''    subInvs.forEach(function(iv){
      var s=sig(iv);
''', '''    subInvs.forEach(function(iv){
      if(/^void/i.test(iv.status||'')){ keep.push(iv); return; }   /* patch SUBONCE: a void bill is kept and never stands for a live one */
      var s=sig(iv);
''')
# 4b · the question on the new bill's card: the Approvals tab, the APPROVE panel (and the phone page), the older sub invoice screen
Q = '''(window._gcSubOnce?window._gcSubOnce.card(a.invId):'')/* patch SUBONCE */+'''
rep('''            (_jmc&&_jmc.body?_jmc.body:'')+
''', '''            (_jmc&&_jmc.body?_jmc.body:'')+
            ''' + Q + '''
''')
DL = '''          '<div style="color:#64748b;font-size:11px;margin:6px 0 10px;">'+daysLeft'''
if DL not in t: DL = '''          '<div style="color:#64748b;font-size:11px;margin:6px 0 10px;" data-sa-by>'''   # with patch PAYFULL
rep(DL, '          ' + Q + '\n' + DL)
rep('''    + (r.mine && !DONE[r.key] ? jobPickHtml(r) : '')
''', '''    + (r.mine && !DONE[r.key] ? jobPickHtml(r) : '')
    + (r.src === 'sub' && W._gcSubOnce && !PEND[r.key] && !DONE[r.key] ? W._gcSubOnce.card(r.id) : '')   /* patch SUBONCE */
''')
rep('''    approve: (mine || adminLike()) && !(W._gcJobMatchUI && W._gcJobMatchUI.block(id)) ? { l: '✅ Approve', mode: (typeof W._gcSubPayBlocked''', '''    approve: (mine || adminLike()) && !(W._gcJobMatchUI && W._gcJobMatchUI.block(id)) && !(W._gcSubOnce && W._gcSubOnce.open(id)) /* patch SUBONCE */ ? { l: '✅ Approve', mode: (typeof W._gcSubPayBlocked''')
# 6 · one draft for one milestone
rep('''  if(window._setInvoices){ window._setInvoices(function(list){ return (list||[]).concat([inv]); }); }
  else if(window._gcApplySync){ window._gcApplySync('invoices', ((window._crm&&window._crm.invoices)||[]).concat([inv])); }''', '''  if(window._setInvoices){ window._setInvoices(_gcOneDraft(inv)); }
  else if(window._gcApplySync){ window._gcApplySync('invoices', ((window._crm&&window._crm.invoices)||[]).concat([inv])); }
  _gcShowDraft(inv);''')
rep('''    var fin = window._gcCreateFinalInvoice(proj);
''', '''    var fin = window._gcCreateFinalInvoice(proj); if(fin) _gcShowDraft(fin);   /* patch SUBONCE */
''')
rep('''// Moving the % marker past a draw milestone drafts that draw's invoice.
''', '''/* patch SUBONCE: a draft for the same step of the same job that came in since we looked is this one, not a second one; and this page counts it at once */
function _gcOneDraft(inv){ var had={}; ((window._crm&&window._crm.invoices)||[]).forEach(function(x){ if(x) had[x.id]=1; });
  return function(list){ list=list||[]; return list.some(function(x){ return x && !had[x.id] && x.pid===inv.pid && x.createdBy===inv.createdBy && x.drawType===inv.drawType && !/void|cancel|deleted/i.test(x.status||''); }) ? list : list.concat([inv]); }; }
function _gcShowDraft(inv){ var c=window._crm; if(c && Array.isArray(c.invoices) && !c.invoices.some(function(x){ return x && x.id===inv.id; })) c.invoices=c.invoices.concat([inv]); }
// Moving the % marker past a draw milestone drafts that draw's invoice.
''')
# 7 · the job page: a void bill is not a pending one
rep('''["Pending Invoices",ue(Mt.filter(G=>G.status!=="paid")''', '''["Pending Invoices",ue(Mt.filter(G=>G.status!=="paid"&&!/^void/i.test(G.status||"")/* patch SUBONCE */)''')
# 8 · one sub on one job
O = '(window._gcSubOnce?window._gcSubOnce.only(z):z)/* patch SUBONCE */'
C = 'children:(window._gcIL100?window._gcIL100.cut("sub",z,Q):z).map(W=>{const F=U(W),xe=kn.find('   # with patch INVLIST100
if C in t: rep(C, C.replace(',z,Q):z)', ',' + O + ',Q):z)'))
else: rep('children:z.map(W=>{const F=U(W),xe=kn.find(', 'children:' + O + '.map(W=>{const F=U(W),xe=kn.find(')
rep('''H==="sub"&&e.jsxs("div",{children:[z.length===0?''', '''H==="sub"&&e.jsxs("div",{children:[window._gcSubOnce?window._gcSubOnce.bar(e):null,z.length===0?''')
B = open(os.path.join(R, 'tools', 'subonce.js'), encoding='utf-8', newline='').read()
i = t.rindex('</script>') + 9
t = t[:i] + '\n<script id="gc-patch-subonce">\n' + B + '</script>' + t[i:]
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched SUBONCE')
