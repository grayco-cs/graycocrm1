#!/usr/bin/env python3
"""patch EXPNOJOB: Accounting → Manual Entry with no job / an unknown payee. Four browser pop-ups in a row are gone; the "new project" they made
was written to this one computer only (never the cloud, never on the expense) and so was the "new sub". Now it saves, says where the expense
is, and one button adds the payee to the shared list (_setVendors). Idempotent."""
import os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf-8', newline='').read()
MARK = '/* patch EXPNOJOB */'
if MARK in t: print('EXPNOJOB already patched'); sys.exit(0)
A = "    // If no job was selected, offer to create one\n"
B = "    // Clear the form for the next entry\n    document.getElementById('gc-man-amt').value = '';"
if t.count(A) != 1 or t.count(B) != 1: sys.exit('EXPNOJOB anchors %d %d' % (t.count(A), t.count(B)))
i = t.index(A); j = t.index(B, i)
if j - i > 9000 or 'function ' in t[i:j].split('var idbQ')[0].split('idbC.onsuccess')[0]: sys.exit('EXPNOJOB: block changed')
N = "    " + MARK + r"""
    var _exNote = [], _exPay = '';
    var _explicitOverhead = document.getElementById('gc-man-job') && document.getElementById('gc-man-job').value==='__overhead__';
    if(!pid && !_explicitOverhead) _exNote.push('No job picked: it is under the 📦 Overhead tab. Pick its job there.');
    if(payee && !payeeFromList){
      try{
        var _nrm = function(v){ return String(v||'').toLowerCase().replace(/\s+/g,' ').trim(); }, _pl = _nrm(payee);
        var _known = ((window._crm&&window._crm.vendors)||[]).concat((window._crm&&window._crm.subs)||[]).some(function(s){ var nm=_nrm(s&&s.name), co=_nrm(s&&s.company);
          return nm===_pl || co===_pl || (nm&&_pl.indexOf(nm)>=0) || (co&&_pl.indexOf(co)>=0) || (nm&&nm.indexOf(_pl)>=0) || (co&&co.indexOf(_pl)>=0); });
        if(!_known) _exPay = payee;
      }catch(e){}
    }

"""
t = t[:i] + N + t[j:]
C = "statusEl.textContent='✅ Saved — '+_gcAcFmt$(amt)+' ('+methodLabels[method]+'). Form cleared for next entry.'; setTimeout(function(){ if(statusEl) statusEl.textContent=''; }, 4000); }"
if t.count(C) != 1: sys.exit('EXPNOJOB status %d' % t.count(C))
D = r"""statusEl.textContent='✅ Saved — '+_gcAcFmt$(amt)+' ('+methodLabels[method]+'). '+(_exNote.length?_exNote.join(' '):'Form cleared for next entry.');
      if(_exPay && typeof window._setVendors==='function'){
        var _ab = document.createElement('button'); _ab.type='button'; _ab.setAttribute('data-exp-addpayee','1'); _ab.className='gc-exc-btn'; _ab.style.cssText='display:block;margin-top:8px;cursor:pointer;'; _ab.textContent='➕ Add '+_exPay+' to Subs / Vendors';
        _ab.onclick = function(){ if(_ab.disabled) return; _ab.disabled = true; var _at = new Date().toISOString();
          try{ if(window._gcHerOwnNow) window._gcHerOwnNow(); }catch(e){}
          window._setVendors(function(prev){ return (prev||[]).concat([{id:_gcAcUid('sub'),name:_exPay,company:_exPay,trade:'',phone:'',email:'',createdAt:_at,updatedAt:_at,source:'accounting'}]); });
          _ab.textContent='✓ '+_exPay+' added'; };
        statusEl.appendChild(_ab);
      }
      if(!_exNote.length && !_exPay){ var _sn = statusEl.textContent; setTimeout(function(){ if(statusEl && statusEl.textContent===_sn) statusEl.textContent=''; }, 4000); } }"""
t = t.replace(C, D); open(p, 'w', encoding='utf-8', newline='').write(t); print('EXPNOJOB patched')
