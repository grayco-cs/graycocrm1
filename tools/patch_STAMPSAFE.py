#!/usr/bin/env python3
"""patch STAMPSAFE (12/24): the pay date that is written on sub bills by itself took this computer's saved copy (it can be older than a payment recorded a
moment ago), called every bill it touched the newest, and saved that whole older list for everybody: a payment recorded in Payment details could vanish.
Now only the terms and the pay date are put on the bill as it stands, one thousandth of a second newer than that version, so any real change made
later, here or on another computer, wins. Nothing is written while the bills are not loaded. Idempotent."""
import os, sys
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(P, encoding='utf-8', newline='').read()
if 'patch STAMPSAFE' in t: print('already patched'); sys.exit(0)
a = 'window._gcStampSubTerms = async function(quiet){'; i = t.find(a); j = t.find('\n};', i) + 3
if t.count(a) != 1 or j < i or j - i > 4000: print('patch_STAMPSAFE: the place is not as expected'); sys.exit(1)
new = """window._gcStampSubTerms = async function(quiet){   /* patch STAMPSAFE */
  var changed=0;
  function row(iv){
    if(!iv || String(iv.type||'').toLowerCase()!=='sub') return iv;
    if(String(iv.status||'').toLowerCase()==='paid' && iv.payDate) return iv;
    if(window._gcPayeeKnown && !window._gcPayeeKnown(iv)) return iv;   /* only when it is known who the bill is from */
    var t=window._gcSubTerms(iv), pd=window._gcSubPayDate(iv);
    if(iv.payTerms===t && iv.payTermsLabel===TERMS[t] && (iv.payDateOverride || iv.payDate===pd)) return iv;
    var o=Object.assign({}, iv, {payTerms:t, payTermsLabel:TERMS[t]}); if(!iv.payDateOverride) o.payDate=pd;
    var b=Date.parse(iv.updatedAt||iv.savedAt||iv.createdAt||iv.recvDate||iv.date||''); o.updatedAt=new Date((b||0)+1).toISOString();   /* newer than the version it was read from, older than any real change after it */
    changed++; return o;
  }
  function all(l){ changed=0; var n=l.map(row); return changed?n:l; }
  function keep(l){ try{ if(window.idbSet) window.idbSet('invs', l); }catch(e){} try{ if(window._supaUpsert) window._supaUpsert('invs', l); }catch(e){} }
  if(window._setInvoices){
    window._setInvoices(function(prev){ if(!Array.isArray(prev) || !prev.length) return prev; var n=all(prev); if(n!==prev) keep(n); return n; });
  } else {
    var list=null; try{ list=await window.idbGet('invs'); }catch(e){}
    if(!Array.isArray(list)) return 0;
    var n=all(list); if(n!==list) keep(n);
  }
  if(!quiet) try{ console.log('[GC] pay terms written onto '+changed+' sub invoice(s).'); }catch(e){}
  return changed;
};"""
t = t[:i] + new + t[j:]
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('patched STAMPSAFE')
