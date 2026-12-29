#!/usr/bin/env python3
"""Idempotent patch SENDLESS (owner 12/24: "27mb at once shouldn't happen fix that"). Two parts:
1. the job combine (tools/job3_block.html, put in by tools/patch_JOB3.py: run that first): what another page just added is never taken out;
2. here: a list over 2,000 rows (documents, schedule) marked EVERY row "changed now" on any click, so old copies won and the whole list went
   up again and again. Now only the rows whose content changed get the new time. Usage: python3 tools/patch_SENDLESS.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8', newline='').read(); src0 = src
if 'patch NOBLIND' in src and '__GC_PATCH_IFSAME__' in src: print('already patched'); sys.exit(0)   # patch NOBLIND came later and changed three of these places
def once(old, new):
    global src
    if new in src: return
    assert src.count(old) == 1, ('anchor', src.count(old), old[:90]); src = src.replace(old, new)
once("""var _wkLast = {};
function writeKV(key, value){""", """var _wkLast = {};
/* patch SENDLESS: what each row said when it was last read or written here (without its save times), so only a changed row is marked changed */
var _wkSig = {};
function _wkOf(r){ var o = {}; Object.keys(r).sort().forEach(function(k){ if(k !== 'updatedAt' && k !== 'savedAt') o[k] = r[k]; }); return JSON.stringify(o); }
function _wkAt(r){ var t = Date.parse((r && (r.updatedAt || r.savedAt)) || ''); return isNaN(t) ? 0 : t; }
function _wkSeed(key, list){ try{ if(!CORE[key] || _wkSig[key] || !Array.isArray(list) || list.length <= 2000) return; var m = new Map(); list.forEach(function(r){ if(r && r.id != null) m.set(String(r.id), { s:_wkOf(r), t:_wkAt(r) }); }); _wkSig[key] = m; }catch(e){} }
/* patch SAVEFAULT: h = what the row said before (the last 4 copies seen here), so an old copy is told from a change made on a copy a little behind */
function _wkKnow(p, sig, t){ return { s:sig, t:t, h: p && p.s !== sig ? (p.h || []).concat([{ s:p.s, t:p.t }]).slice(-4) : p && p.h }; }
function _wkMark(key, value, now, act){
  var had = _wkLast[key], old = _wkSig[key], m = new Map(), back = [], late = [], n0 = Date.now(), near = !act && window.__GC_NOSTAMP__ !== true && n0 - (+window.__GC_LAST_INPUT__ || 0) < 1200000;
  var put = function(r){ r.updatedAt = window.__GC_BACKSAVE__ === true && _wkAt(r) ? new Date(_wkAt(r) + 1).toISOString() : now; if(!r.savedAt) r.savedAt = now; };   /* patch BACKSAVE */
  value.forEach(function(r){
    if(!r || typeof r !== 'object') return;
    var id = r.id != null ? String(r.id) : '', p = old && id ? old.get(id) : null;
    if(p && had && had.has(r)){ m.set(id, p); return; }   /* the very object written last time */
    var sig = _wkOf(r);
    if(act){
      if(!old || !id){ if(!_wkAt(r)) put(r); }            /* nothing to compare with yet: a time only where there is none */
      else if(!p) put(r);                                  /* added */
      else if(p.s !== sig && !(_wkAt(r) > p.t)){ if(_wkAt(r) < p.t){ if(!(p.h || []).some(function(q){ return q.s === sig; })){ if((p.h || []).some(function(q){ return q.t === _wkAt(r); })) put(r); else back.push(r); } } else put(r); }   /* a later time of its own: it came with it */
    } else if(old && p && p.s !== sig && _wkAt(r) === p.t && !(p.h || []).some(function(q){ return q.s === sig; })){ late.push([r, p]); }   /* patch SAVEFAULT: changed with no time of its own and nobody clicking */
    if(id) m.set(id, _wkKnow(p, sig, _wkAt(r)));
  });
  /* patch SAVEFAULT: a person was here a moment ago and one or a few rows finished late (an upload): marked now. Else they stay "not marked yet" for the next click */
  late.forEach(function(x){ var r = x[0], id = String(r.id); if(near && late.length <= 20){ put(r); m.get(id).t = _wkAt(r); } else m.set(id, x[1]); });
  if(back.length <= 20) back.forEach(function(r){ put(r); if(r.id != null) m.get(String(r.id)).t = _wkAt(r); });   /* one or a few: a person's edit on an older copy. Many: an old list, never marked new */
  _wkSig[key] = m;
}
function writeKV(key, value){""")
once("""var big = value.length > 2000 && typeof WeakSet === 'function', had = big ? _wkLast[key] : null;
      if(big){ if(_act) value.forEach(function(r){ if(r && typeof r==='object'){ if(had && had.has(r)) return; r.updatedAt=now; if(!r.savedAt) r.savedAt=now; } }); }""",
"""var big = value.length > 2000 && typeof WeakSet === 'function' && typeof Map === 'function';
      if(big) _wkMark(key, value, now, _act && window.__GC_NOSTAMP__ !== true);   /* patch SENDLESS */""")
once("""        g.onsuccess = function(){ res(unwrap(g.result)); };
        g.onerror   = function(){ res(null); };
      }catch(e){ if(!_again && _oneStale(e)){ _oneDB = null; res(readKV(key, true)); return; } res(null); }""",
"""        g.onsuccess = function(){ var _uv = unwrap(g.result); if(CORE[key]) _wkSeed(key, _uv); res(_uv); };   /* patch SENDLESS */
        g.onerror   = function(){ res(null); };
      }catch(e){ if(!_again && _oneStale(e)){ _oneDB = null; res(readKV(key, true)); return; } res(null); }""")
# 3. two pages that read the job list at the same moment and both write it: the second write covered the first. Now the write says "only when the
#    row is still the one I read" (the same conditional write the server functions use on this table); when it is not, it reads and combines again.
IFSAME = r"""<script id="gc-patch-ifsame">
/* __GC_PATCH_IFSAME__ (SENDLESS): the lowest layer under every upload guard. An upload that carries init.__gcIfAt (the row's updated_at as read a
   moment ago) is written only while the row still has it; otherwise the answer is 409 + x-gc-raced and nothing was written. If the
   conditional write itself is not possible (refused, no answer), the plain upload goes as before. */
(function(){
'use strict';
var W = window, inner = W.fetch; if (typeof inner !== 'function' || W.__gcIfSame) return;
var S = W.__gcIfSame = { sent: 0, raced: 0, plain: 0 };
W.fetch = function(input, init){
  var at = init && init.__gcIfAt; if (!at) return inner.apply(this, arguments);
  var self = this, i2 = Object.assign({}, init), b = null; delete i2.__gcIfAt;
  var plain = function(){ S.plain++; return inner.call(self, input, i2); };
  try { b = JSON.parse(init.body); } catch (e) { return plain(); }
  if (Array.isArray(b)) { if (b.length !== 1) return plain(); b = b[0]; }
  if (!b || !b.key || !('value' in b)) return plain();
  var u = String(typeof input === 'string' ? input : (input && input.url) || '').split('?')[0] + '?key=eq.' + encodeURIComponent(b.key) + '&updated_at=eq.' + encodeURIComponent(at) + '&select=updated_at';
  var h = {}; try { new Headers(init.headers || undefined).forEach(function(v, k){ h[k] = v; }); } catch (e) {} h['prefer'] = 'return=representation'; h['content-type'] = 'application/json';
  var row = Object.assign({}, b); delete row.key;
  return inner.call(self, u, Object.assign({}, i2, { method: 'PATCH', headers: h, body: JSON.stringify(row) })).then(function(r){
    var raced = function(){ S.raced++; return new Response('{}', { status: 409, headers: { 'x-gc-raced': '1', 'Content-Type': 'application/json' } }); };
    if (r && r.status >= 500) return raced();   /* patch SAVEFAULT: it may have landed: read again and join, never the whole list over it */
    if (!r || !r.ok) return plain();
    return r.json().then(function(x){
      if (!Array.isArray(x)) return plain();
      if (x.length) { S.sent++; return new Response(null, { status: 201 }); }
      return raced();
    }, raced);
  });
};
})();
</script>
"""
if IFSAME not in src:
    import re
    src = re.sub(r'<script id="gc-patch-ifsame">.*?</script>\n', '', src, flags=re.S)
    a = src.index('<script id="gc-patch-samekv">'); src = src[:a] + IFSAME + src[a:]
once("""'/rest/v1/gc_kv?key=eq.' + KEY + '&select=value', { headers:{ apikey:k, Authorization:'Bearer ' + k }, cache:'no-store' })
      .then(function(r){ return r && r.ok ? r.json() : null; })
      .then(function(rows){ var v = rows && rows[0] && rows[0].value;""", """'/rest/v1/gc_kv?key=eq.' + KEY + '&select=value,updated_at', { headers:{ apikey:k, Authorization:'Bearer ' + k }, cache:'no-store' })
      .then(function(r){ return r && r.ok ? r.json() : null; })
      .then(function(rows){ var v = rows && rows[0] && rows[0].value; var ra = (rows && rows[0] && rows[0].updated_at) || '';   /* patch SENDLESS */""")
once("""if(typeof v === 'string') v = jparse(v, null); return Array.isArray(v) ? v : null; }),
    new Promise""", """if(typeof v === 'string') v = jparse(v, null); if(Array.isArray(v)) v.gcAt = ra; return Array.isArray(v) ? v : null; }),
    new Promise""")
once("""function keepCloudOnly(body, cloud){""", """/* patch SENDLESS: a page's own automatic steps go up together, at most about every 10 s; a person's change (or leaving the page) at once */
var lastJobs = 0;
function jobsTurn(){
  var n0 = Date.now(), due = lastJobs + 10000 + Math.round(Math.random() * 4000);
  return new Promise(function(res){ (function look(){
    var n = Date.now();
    if(n >= due || n - n0 > 14000 || document.hidden || n - lastInput < 10000 || n - lastManual < 10000){ lastJobs = Date.now(); res(); return; }
    ST.call(window, look, 400);
  })(); });
}
function keepCloudOnly(body, cloud){""")
once("""                return freshCloud(nf, self2, url).then(function(cloud){
""", """                var t0 = Date.now(), ini0 = ini, left = 4, turn = function(){ b = JSON.parse(ini0.body); ini = ini0; return freshCloud(nf, self2, url).then(function(cloud){   /* patch SENDLESS: again when somebody else saved in between */
                  var readAt = Array.isArray(cloud) && (Array.isArray(b) ? b.length === 1 : true) ? cloud.gcAt || '' : '';
""")
once("""if(window._gcJob3) j3 = window._gcJob3.wire(b, cloud, KEY); }""", """if(window._gcJob3) j3 = window._gcJob3.wire(b, cloud, KEY, t0); }""")   # t0 = when this upload began: a tap after that is newer than what it brings back
once("""                    ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}
                  return Promise.resolve(nf.call(self2, inp, ini)).then(function(rsp){ try{""", """                    ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}
                  try{ if(window._gcJob3 && window._gcJob3.settle && window._gcJob3.settle(b, cloud, KEY)) ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}   /* patch SENDLESS */
                  if(readAt && left > 0) ini = Object.assign({}, ini, { __gcIfAt: readAt });
                  return Promise.resolve(nf.call(self2, inp, ini)).then(function(rsp){
                    if(rsp && rsp.status === 409 && rsp.headers && rsp.headers.get && rsp.headers.get('x-gc-raced')){ left--; stats.raced = (stats.raced || 0) + 1; return new Promise(function(res){ ST.call(window, res, 150 + Math.random() * 900); }).then(turn); }
                    try{""")
once("""                }, function(){ try{ if(fixBody(b)) ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){} return nf.call(self2, inp, ini); });
""", """                }, function(){ try{ if(fixBody(b)) ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){} return nf.call(self2, inp, ini); }); };
                return jobsTurn().then(turn);
""")
# 4. a paper with no file behind it was marked "nothing to read" one at a time, by every open page: each mark sent the whole documents list.
#    Now: all of them in one save, a little later, and only the ones no other page marked meanwhile. The two block copies are kept the same.
DOCS = [('portaldocs2_block.html', """function addDoc(rec){ return allDocs().then(function(all){ if (all.some(""", """/* patch SENDLESS: several documents in one save; change() says true where it changed something; nothing changed = nothing written */
function setDocs(ids, change){ var want = {}; ids.forEach(function(i){ want[String(i)] = 1; }); return allDocs().then(function(all){ var hits = {}, n = 0, next = all.map(function(d){ if (!d || !want[String(d.id)]) return d; var c = Object.assign({}, d); if (change(c) !== true) return d; c.updatedAt = nowIso(); c.savedAt = c.updatedAt; hits[String(d.id)] = c; n++; return c; });
  if (!n) return 0; try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
  try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? prev.map(function(d){ return (d && hits[String(d.id)]) || d; }) : next; }); } catch (e) {}
  try { if (W._crm) W._crm.projectDocs = next; } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} return n; }); }
function addDoc(rec){ return allDocs().then(function(all){ if (all.some("""),
 ('portaldocs2_block.html', "_setDoc: setDoc,", "_setDoc: setDoc, _setDocs: setDocs,"),
 ('docunify_block.html', """    if (!ref) return setDoc(d.id, function(q){ if (!q.docRead) q.docRead = { at: nowIso(), by: me(), via: 'intake', kind: 'no-file' }; }).then(function(){ return null; });""",
  """    if (!ref) return noFile(d.id);   /* patch SENDLESS */"""),
 ('docunify_block.html', """var INFLIGHT = {}, QUEUE = Promise.resolve(), WAIT = {};
""", """var INFLIGHT = {}, QUEUE = Promise.resolve(), WAIT = {};
var NOF = {}, NOFT = 0;   /* patch SENDLESS: no file behind it → marked together, 15–45 s later; a paper another page marked meanwhile is left alone */
function noFile(id){
  NOF[String(id)] = 1;
  if (!NOFT) NOFT = setTimeout(function(){ NOFT = 0; var ids = Object.keys(NOF).filter(function(i){ var d = docById(i); return !d || !d.docRead; }); NOF = {}; if (!ids.length || !PD()._setDocs) return;
    PD()._setDocs(ids, function(q){ if (q.docRead) return false; q.docRead = { at: nowIso(), by: me(), via: 'intake', kind: 'no-file' }; return true; }); }, 15000 + Math.round(Math.random() * 30000));
  return Promise.resolve(null);
}
"""),
 # 5. a list over 2,000 rows whose rows only came in another order (or a row's fields did) is the same list
 ('samekv_block.html', "try { return fp(JSON.stringify(v, bareRep)); } catch (e) { return ''; } };", "try { return fp(JSON.stringify(v.length > 2000 ? inOrder(v) : v, bareRep)); } catch (e) { return ''; } };\n  var inOrder = function(v){ for (var i = 0; i < v.length; i++) if (!v[i] || v[i].id == null || Array.isArray(v[i])) return v; return v.map(function(r){ var o = {}; Object.keys(r).sort().forEach(function(k){ o[k] = r[k]; }); return o; }).sort(function(a, b){ var x = String(a.id), y = String(b.id); return x < y ? -1 : x > y ? 1 : 0; }); };   /* patch SENDLESS: big lists, any order */"),
 ('docunify_block.html', "  if (!d || !d.id || INFLIGHT[d.id] || (d.docRead && !o.again)", "  if (!d || !d.id || INFLIGHT[d.id] || (NOF[d.id] && !o.again) || (d.docRead && !o.again)")]
import os
for name, a, b in DOCS:
    once(a, b)
    bp = os.path.join(os.path.dirname(os.path.abspath(__file__)), name); t = open(bp, encoding='utf-8', newline='').read()
    if b not in t: assert t.count(a) == 1, (name, t.count(a)); open(bp, 'w', encoding='utf-8', newline='').write(t.replace(a, b))
if src == src0: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8', newline='').write(src); print('patched')
