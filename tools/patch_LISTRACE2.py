#!/usr/bin/env python3
"""LISTRACE2: the second set of shared lists (payroll approvals, logs, commission paid, the ccw_* lists, settings ...) goes up like the first one
(LISTRACE): only while nobody else saved it since it was read; else read, join and send again (4 times, then as before). Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch LISTRACE2' in t: print(p + ' already patched'); sys.exit(0)
R = [
("""  async function unionPost(url, opts){
    var body; try{ body = JSON.parse(opts.body); }catch(e){ return prevFetch.call(window, url, opts); }
    var rows = Array.isArray(body) ? body : [body], touched = false, mine3 = {};   /* patch SETMERGE */
""", """  /* patch LISTRACE2: one list on its own goes up only while nobody else saved it since it was read; else read, join and send again (4 times, then as before) */
  async function unionPost(url, opts){
    for(var left=4; left>0; left--){
      var g = { left:left }, r = await unionOnce(url, opts, g);
      if(!(g.at && r && r.status === 409 && r.headers && r.headers.get && r.headers.get('x-gc-raced'))) return r;
      await new Promise(function(ok){ (window.__GC_NATIVE_SETTIMEOUT__||setTimeout).call(window, ok, 100 + Math.random() * 500); });
    }
    return unionOnce(url, opts, {});
  }
  async function unionOnce(url, opts, g){
    var body; try{ body = JSON.parse(opts.body); }catch(e){ return prevFetch.call(window, url, opts); }
    var rows = Array.isArray(body) ? body : [body], touched = false, mine3 = {};   /* patch SETMERGE */
"""),
("""'/rest/v1/gc_kv?key=eq.'+encodeURIComponent(b.key)+'&select=value', { headers: hdrs(opts.headers) });
        if(mine3[b.key] && r && !r.ok) return r;""", """'/rest/v1/gc_kv?key=eq.'+encodeURIComponent(b.key)+'&select=value,updated_at', { headers: hdrs(opts.headers) });
        if(mine3[b.key] && r && !r.ok) return r;"""),
("""        var got = await r.json(); var cloud = Array.isArray(got) && got[0] ? got[0].value : null;
        if(typeof cloud === 'string'){ try{ cloud = JSON.parse(cloud); }catch(e){} }
        if(cloud == null) continue;
""", """        var got = await r.json(); var cloud = Array.isArray(got) && got[0] ? got[0].value : null;
        if(g.left && rows.length === 1 && Array.isArray(got) && got[0]) g.at = got[0].updated_at || '';
        if(typeof cloud === 'string'){ try{ cloud = JSON.parse(cloud); }catch(e){} }
        if(cloud == null) continue;
"""),
("""    var k3 = Object.keys(mine3), res3 = await prevFetch.call(window, url, opts);""", """    if(g.at) opts = Object.assign({}, opts, { __gcIfAt: g.at });
    var k3 = Object.keys(mine3), res3 = await prevFetch.call(window, url, opts);"""),
]
for a, b in R:
    assert t.count(a) == 1, (t.count(a), a[:80])
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
