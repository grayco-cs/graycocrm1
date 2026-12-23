#!/usr/bin/env python3
"""patch RATEKEEP — the company price list keeps every price a person enters (see tools/ratekeep.js; test_RATEKEEP.mjs). Idempotent."""
import os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); p = os.path.join(R, 'index.html'); t = open(p, encoding='utf-8', newline='').read()
blk = '<script id="gc-patch-ratekeep">\n' + open(os.path.join(R, 'tools/ratekeep.js'), encoding='utf-8').read().rstrip('\n') + '\n</script>\n'
n = 0
m = re.search(r'<script id="gc-patch-ratekeep">\n.*?</script>\n', t, re.S)
if m:
    if m.group(0) != blk: t = t[:m.start()] + blk + t[m.end():]; n += 1
else:
    i = t.index("const SEED=[\n"); i = t.rindex('<script', 0, i); t = t[:i] + blk + t[i:]; n += 1
DEL = '/* RATEKEEP */ if(window._gcRates)window._gcRates.del('
E = [
 # the builder's start: a list saved as text or as a list; the built-in prices are marked as such
 ("rates=r&&r.value?JSON.parse(r.value):SEED.map(s=>({...s,id:uid()}));if(!r||!r.value)await window.storage.set(RK,JSON.stringify(rates),true);}catch(e){rates=SEED.map(s=>({...s,id:uid()}));}",
  "rates=r&&r.value?(window._gcRates?window._gcRates.list(r.value):JSON.parse(r.value)):SEED.map(s=>({...s,id:uid(),seed:1}));if(!r||!r.value)await window.storage.set(RK,JSON.stringify(rates),true);}catch(e){rates=SEED.map(s=>({...s,id:uid(),seed:1}));}"),
 ("if(_k && !_have[_k]){ rates.push(Object.assign({},s,{id:uid()})); _have[_k]=true; _added++; }", "if(_k && !_have[_k] && !(window._gcRates && window._gcRates.gone(s))){ rates.push(Object.assign({},s,{id:uid(),seed:1})); _have[_k]=true; _added++; }   /* RATEKEEP: not one a person deleted */"),
 ("window._gcEstInitFn = init;", "window._gcEstInitFn = function(){ window.__gcRatesUp=false; return Promise.resolve(init()).then(function(x){ try{ window.__gcRatesUp=true; if(window._gcRates) window._gcRates.snap(rates); }catch(e){} return x; }); };   /* RATEKEEP: from here on a changed row is a person's change */"),
 # every save: what changed is stamped, and rows another computer added meanwhile stay
 ("async function saveRatesDB(){try{await window.storage.set(RK,JSON.stringify(rates),true);}catch(e)",
  "async function saveRatesDB(){try{ var _G=window._gcRates; if(_G){ _G.mark(rates,!window.__gcRatesUp); var _st=await window.storage.get(RK,true); if(_st&&_st.value){ rates=_G.join(rates,_st.value); _G.snap(rates); } } }catch(_rk){} try{await window.storage.set(RK,JSON.stringify(rates),true);}catch(e)"),
 ("try{ var _r = await window.storage.get(RK, true); if(_r && _r.value) rates = JSON.parse(_r.value); }catch(e){}",
  "try{ var _r = await window.storage.get(RK, true); if(_r && _r.value){ rates = window._gcRates ? window._gcRates.snap(window._gcRates.list(_r.value)) : JSON.parse(_r.value); } }catch(e){}"),
 # the built-in price sheet
 ("      if(!ex){\n        const newId=uid();\n        rates.push({id:newId,", "      if(!ex && window._gcRates && window._gcRates.gone({desc:p.desc,unit:pUnit,type:pType})) return;   /* RATEKEEP: a person deleted it */\n      if(ex && window._gcRates && window._gcRates.mine(ex,pDate)){ skipped++; return; }   /* RATEKEEP: a person's own price stays */\n      if(!ex){\n        const newId=uid();\n        rates.push({seed:1,id:newId,"),
 # a deleted price stays deleted
 ("  rates.splice(i, 1);\n  saveRatesDB();", "  " + DEL + "[rates[i]]);\n  rates.splice(i, 1);\n  saveRatesDB();"),
 # the pull
 ("          if(Array.isArray(_l) && Array.isArray(_r)){\n            var _byId = {};",
  "          if(row.key === '__est__gc_rates_v3' && window._gcRates){ _l = []; _r = null; var _rJ = window._gcRates.join(_val, _localRaw || _localLS); _val = window._gcRates.same(_rJ, _cloudRaw) && typeof _cloudRaw === 'string' ? _cloudRaw : JSON.stringify(_rJ); }   /* RATEKEEP */\n          if(Array.isArray(_l) && Array.isArray(_r)){\n            var _byId = {};"),
 # the upload: the saved copy (text) counts too, not only the side copy
 ("          var _idbArr = Array.isArray(val) ? val : [];\n",
  "          var _idbArr = Array.isArray(val) ? val : []; if(typeof val === 'string'){ try{ var _vj = JSON.parse(val); if(Array.isArray(_vj)) _idbArr = _vj; }catch(_ve){} }   /* RATEKEEP: the list is saved as text */\n"),
 ("    if(val === null || val === undefined) continue;\n    // NEVER-LOSE: give every record",
  "    if(key === '__est__gc_rates_v3' && window._gcRates && val) val = JSON.stringify(window._gcRates.join(val, null));   /* RATEKEEP */\n    if(val === null || val === undefined) continue;\n    // NEVER-LOSE: give every record"),
 # the one door every upload goes through ("send everything" put this computer's list over the shared one): joined with the shared list first
 ("  try{\n    var _body = JSON.stringify({\n      key: key,\n      value: value,",
  "  if(key === '__est__gc_rates_v3' && window._gcRates){   /* RATEKEEP */\n    try{\n      var _rG = window._gcRates, _rr = await fetch(SB_URL+'/rest/v1/gc_kv?key=eq.'+encodeURIComponent(key)+'&select=value', {headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}, cache:'no-store'});\n      if(!_rr.ok) return false;   /* not known what the others have: tried again */\n      var _rrows = await _rr.json(), _rc = Array.isArray(_rrows) && _rrows[0] ? _rrows[0].value : null, _rl = await idbGet(key), _rj = _rG.join(_rG.join(_rl, value), _rc);\n      if(!_rG.same(_rl, _rj)){ await idbSet(key, JSON.stringify(_rj)); if(!window.__GC_EST_BUILDER_OPEN__) try{ _applyOrQueue(key, JSON.stringify(_rj)); }catch(_ra){} }\n      if(_rc && _rG.same(_rj, _rc)) return true;   /* the shared list has it all already */\n      value = JSON.stringify(_rj);\n    }catch(_re){ return false; }\n  }\n  try{\n    var _body = JSON.stringify({\n      key: key,\n      value: value,"),
 # another computer's delete may come after the list itself: this copy drops the row then
 ("          localStorage.setItem('gc_tombstones', JSON.stringify(_merged));\n        }catch(e){}\n        continue; // don't feed",
  "          localStorage.setItem('gc_tombstones', JSON.stringify(_merged));\n          if(window._gcRates && Object.keys(_cloudT).some(function(k){ return k.indexOf('rates:') === 0 && !(k in _localT); })){   /* RATEKEEP */\n            var _tR = await idbGet('__est__gc_rates_v3'), _tJ = _tR ? window._gcRates.join(_tR, null) : null;\n            if(_tJ && !window._gcRates.same(_tR, _tJ)){ _tJ = JSON.stringify(_tJ); await idbSet('__est__gc_rates_v3', _tJ); if(!window.__GC_EST_BUILDER_OPEN__) _applyOrQueue('__est__gc_rates_v3', _tJ); }\n          }\n        }catch(e){}\n        continue; // don't feed"),
 # a pull that kept something the shared list lacks (or dropped a deleted price) marks it to be sent — it only did for lists not saved as text
 ("        else _idbSnapshot[row.key] = _rem;\n",
  "        else if(row.key === '__est__gc_rates_v3' && window._gcRates && !window._gcRates.same(_val, _cloudRaw)){ _idbSnapshot[row.key] = '__gc_local_differs__'; try{ if(_spWritten) _spWritten[row.key] = 1; }catch(e){} _gcsvSoon(); }   /* RATEKEEP */\n        else _idbSnapshot[row.key] = _rem;\n"),
]
D2 = ("  rates=rates.filter(r=>!r.desc.toLowerCase().includes(q));", "  " + DEL + "rates.filter(r=>r.desc.toLowerCase().includes(q)));\n  rates=rates.filter(r=>!r.desc.toLowerCase().includes(q));")
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('RATEKEEP %d of %s' % (t.count(a), a[:80]))
    t = t.replace(a, b); n += 1
if D2[1] not in t:
    if t.count(D2[0]) != 2: sys.exit('RATEKEEP deletes %d' % t.count(D2[0]))
    t = t.replace(*D2); n += 1
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('RATEKEEP patched %d' % n if n else 'RATEKEEP already patched')
