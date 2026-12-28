#!/usr/bin/env python3
"""TODORACE: the office to-do list is joined with the cloud copy before it goes up, but a to-do the server (portal, texts, mail) or a coworker saved between
that read and the upload was written over. Now it goes up only while nobody else saved it since it was read; else read, join and send again (4 times, then as
before). When the cloud copy can't be read, nothing goes over it: the caller hears it was not sent and tries again. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read()
if 'patch TODORACE' in t: print(p + ' already patched'); sys.exit(0)
R = [
("""async function mergedPost(url, opts){
  var body;""", """/* patch TODORACE: up only while nobody else saved it since it was read; else read, join and send again */
async function mergedPost(url, opts){
  for(var left = 4; left > 0; left--){
    var g = { left: left }, r = await mergedOnce(url, opts, g);
    if(!(g.at && r && r.status === 409 && r.headers && r.headers.get && r.headers.get('x-gc-raced'))) return r;
    await new Promise(function(ok){ (window.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(window, ok, 100 + Math.random() * 500); });
  }
  return mergedOnce(url, opts, {});
}
async function mergedOnce(url, opts, g){
  var body;"""),
("""'/rest/v1/gc_kv?key=eq.' + K + '&select=value', { headers: hdrs(opts.headers), cache: 'no-store' });
      if(!r || !r.ok){ stats.readFail++; continue; }
      var got = await r.json();
""", """'/rest/v1/gc_kv?key=eq.' + K + '&select=value,updated_at', { headers: hdrs(opts.headers), cache: 'no-store' });
      if(r && !r.ok && rows.length === 1){ stats.readFail++; return r; }
      if(!r || !r.ok){ stats.readFail++; continue; }
      var got = await r.json();
      if(g.left && rows.length === 1 && Array.isArray(got) && got[0]) g.at = got[0].updated_at || '';
"""),
("""  if(touched) opts = Object.assign({}, opts, { body: JSON.stringify(Array.isArray(body) ? rows : rows[0]) });
  return prevFetch.call(window, url, opts);
}
window.fetch = function(url, opts){
  try{
    if(opts && /^post$/i.test(String(opts.method || '')) && /\\/rest\\/v1\\/gc_kv/.test(String(url)) && typeof opts.body === 'string'
       && opts.body.indexOf('"' + K + '"') >= 0){""", """  if(touched) opts = Object.assign({}, opts, { body: JSON.stringify(Array.isArray(body) ? rows : rows[0]) });
  if(touched && g.at) opts.__gcIfAt = g.at;
  return prevFetch.call(window, url, opts);
}
window.fetch = function(url, opts){
  try{
    if(opts && /^post$/i.test(String(opts.method || '')) && /\\/rest\\/v1\\/gc_kv/.test(String(url)) && typeof opts.body === 'string'
       && opts.body.indexOf('"' + K + '"') >= 0){"""),
]
for a, b in R:
    assert t.count(a) == 1, (t.count(a), a[:80])
    t = t.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(t); print(p + ' patched')
