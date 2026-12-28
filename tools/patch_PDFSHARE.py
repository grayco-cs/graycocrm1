#!/usr/bin/env python3
"""patch PDFSHARE (12/28): the PDF hung on a bill ("Attach PDF", also in Payment details) was only ever seen on the computer that hung it, and the next PDF hung on another computer replaced the
whole list at the office (gc_sub_pdfs): the first one was gone there for good.
Now the office's list is read first, both are joined (the newer file of each bill) and written back only if nobody saved in between, else once more. Opening Payment details, View PDF and the
Approvals card read the office's list too. A computer that still has a PDF the office lost puts it back the next time one of these is opened there.
index.html and tools/paydetail_tail.js. Idempotent. usage: python3 tools/patch_PDFSHARE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PDFSHARE' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('patch_PDFSHARE: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PDFSHARE')
DET = [("  var p; try { p = W.idbGet ? W.idbGet('gc_sub_pdfs') : null; } catch (e) { p = null; }\n", "  var p; try { p = W._gcSubPdfs ? W._gcSubPdfs(15000) : W.idbGet ? W.idbGet('gc_sub_pdfs') : null; } catch (e) { p = null; }   /* patch PDFSHARE: also what another computer hung on it */\n")]
PAGE = [
 ("""  function saveStore(store){
    try{ if(window.idbSet) window.idbSet('gc_sub_pdfs', store); }catch(e){}
    try{ localStorage.setItem('gc_sub_pdfs_index', JSON.stringify(Object.keys(store))); }catch(e){}
    try{ if(window._supaUpsertNow) window._supaUpsertNow('gc_sub_pdfs', JSON.stringify(store)); }catch(e){}
  }
""", """  function saveStore(store){
    var p; try{ p=window.idbSet&&window.idbSet('gc_sub_pdfs', store); }catch(e){}
    try{ localStorage.setItem('gc_sub_pdfs_index', JSON.stringify(Object.keys(store))); }catch(e){}
    pend(true); try{ if(window.__gcFG&&window.__gcFG.person) window.__gcFG.person(KEY); }catch(e){}
    Promise.resolve(p).then(function(){ sync(); }, function(){ sync(); });
  }
  /* patch PDFSHARE: the office's list and this computer's, joined (the newer file of each bill), and written only if nobody saved in between */
  var KEY='gc_sub_pdfs', PEND='gc_sub_pdfs_wait', busy=null, again=false, readAt=0;
  function asMap(v){ if(typeof v==='string'){ try{ v=JSON.parse(v); }catch(e){ v=null; } } return v&&typeof v==='object'&&!Array.isArray(v)?v:{}; }
  function when(x){ return String((x&&x.at)||''); }
  function local(){ return new Promise(function(res){ loadStore(res); }); }
  function pend(on){ try{ if(on) localStorage.setItem(PEND,'1'); else localStorage.removeItem(PEND); }catch(e){} }
  function sync(){   /* true = the office has everything this computer has */
    if(busy){ again=true; return busy; }
    var u='', k=''; try{ u=(localStorage.getItem('grayco_sb_url')||'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\\/$/,''); k=localStorage.getItem('grayco_sb_key')||''; }catch(e){}
    if(!k) return Promise.resolve(false);
    var H={'apikey':k,'Authorization':'Bearer '+k,'Content-Type':'application/json'}, n=0;
    function round(){
      return window.fetch(u+'/rest/v1/gc_kv?key=eq.'+KEY+'&select=value,updated_at',{headers:H,cache:'no-store'}).then(function(r){ if(!r.ok) throw new Error('read '+r.status); return r.json(); }).then(function(rows){
        if(!Array.isArray(rows)) throw new Error('no list');
        var row=rows[0], cloud=row?asMap(row.value):{};
        return local().then(function(mine){
          var out=Object.assign({},cloud), up=false, down=false;
          Object.keys(mine).forEach(function(id){ var m=mine[id], c=cloud[id]; if(!m||!m.data) return; if(!c||!c.data||when(m)>when(c)){ out[id]=m; up=true; } });
          Object.keys(out).forEach(function(id){ var m=mine[id]; if(!m||when(m)!==when(out[id])||m.data!==out[id].data) down=true; });
          var w=down&&window.idbSet?Promise.resolve(window.idbSet(KEY,out)).catch(function(){}):Promise.resolve();
          return w.then(function(){
            readAt=Date.now(); if(!up){ pend(false); return true; }
            pend(true);
            var o={method:'POST',headers:Object.assign({},H,{Prefer:row?'resolution=merge-duplicates,return=minimal':'resolution=ignore-duplicates,return=representation'}),body:JSON.stringify({key:KEY,value:out,updated_at:new Date().toISOString()})}; if(row&&row.updated_at) o.__gcIfAt=row.updated_at;
            return window.fetch(u+'/rest/v1/gc_kv?on_conflict=key',o).then(function(r){
              if(r.status===409&&++n<8) return new Promise(function(res){ setTimeout(res,60+Math.random()*400*n); }).then(round);   /* somebody saved in between: read, join and send again */
              if(!r.ok) throw new Error('save '+r.status);
              if(!row&&++n<8) return r.text().catch(function(){ return ''; }).then(round);   /* the very first PDF: written only where there is no list yet; read once more */
              pend(false); return true; });
          });
        });
      });
    }
    busy=round().catch(function(){ readAt=Date.now(); return false; }).then(function(ok){ busy=null; if(again){ again=false; return sync(); } return ok; });
    return busy;
  }
  /* this computer's list with what the office has (read again when older than maxAge; never waits longer than 5 s for it) */
  window._gcSubPdfs=function(maxAge){
    if(Date.now()-readAt<(+maxAge||0)||navigator.onLine===false) return local();
    return Promise.race([sync(), new Promise(function(res){ setTimeout(res,5000); })]).then(local, local);
  };
  function waiting(){ try{ if(localStorage.getItem(PEND)==='1') sync(); }catch(e){} }
  window.addEventListener('online', waiting);
  window.addEventListener('pointerdown', function first(){ window.removeEventListener('pointerdown', first, true); waiting(); }, true);   /* the first tap after opening, and only when a PDF could not be sent before; no timer */
"""),
 ("""  window._gcViewSubPDF = function(invId, pid){
    loadStore(function(store){
      var rec=store[invId];
      if(rec && rec.data){
""", """  window._gcViewSubPDF = function(invId, pid){
    local().then(function(store){ return store[invId]&&store[invId].data?store:window._gcSubPdfs(0); }).then(function(store){   /* patch PDFSHARE */
      var rec=store[invId];
      if(rec && rec.data && window._gcIsRef && window._gcIsRef(rec.data) && window._gcOpenRef){ window._gcOpenRef(rec.data, rec.name||'Invoice'); return; }
      if(rec && rec.data){
"""),
 ("window._gcHasSubPDF = function(invId, cb){ loadStore(function(store){ cb(!!(store[invId]&&store[invId].data)); }); };", "window._gcHasSubPDF = function(invId, cb){ window._gcSubPdfs(15000).then(function(store){ cb(!!(store[invId]&&store[invId].data)); }); };   /* patch PDFSHARE */"),
 ("Promise.resolve(W.idbGet('gc_sub_pdfs')).then(function(v){ if (v && typeof v === 'object' && JSON.stringify(Object.keys(v))", "Promise.resolve(W._gcSubPdfs ? W._gcSubPdfs(600000) : W.idbGet('gc_sub_pdfs')).then(function(v){ if (v && typeof v === 'object' && JSON.stringify(Object.keys(v))")]
go('tools/paydetail_tail.js', DET); go('index.html', PAGE + DET)
