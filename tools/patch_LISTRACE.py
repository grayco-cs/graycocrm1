#!/usr/bin/env python3
"""LISTRACE: two people save the same list (estimates, invoices, expenses, schedule, leads ...) in the same second: both stay.
Before: read the cloud's list, join, upload. What somebody else saved between the read and the upload was replaced: gone from the cloud, and later from every
screen (test_ESTSTART.mjs, a coworker's new estimate). The job list has had the guard since SENDLESS; now every list in LISTS uses the same one:
the upload carries the time of the copy it was joined with (init.__gcIfAt, block gc-patch-ifsame); if somebody saved in between, read and join again
(up to 4 times, then as before). No extra traffic: the same one read, the same one upload. Idempotent."""
import sys, os
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(p): p = os.path.join(p, 'index.html')
s = open(p, encoding='utf-8', newline='').read()
if '/* patch LISTRACE' in s: print('already patched'); sys.exit(0)
R = [
("""+'/rest/v1/gc_kv?key=eq.'+encodeURIComponent(key)+'&select=value', { headers:{ 'apikey':c.k, 'Authorization':'Bearer '+c.k } });
    if(!r || !r.ok) return null;
    var rows = await r.json();
    if(!Array.isArray(rows) || !rows.length) return [];
    var v = rows[0].value; if(typeof v==='string'){ try{ v=JSON.parse(v); }catch(e){} }
    return Array.isArray(v) ? v : null;""",
"""+'/rest/v1/gc_kv?key=eq.'+encodeURIComponent(key)+'&select=value,updated_at', { headers:{ 'apikey':c.k, 'Authorization':'Bearer '+c.k } });
    if(!r || !r.ok) return null;
    var rows = await r.json();
    if(!Array.isArray(rows) || !rows.length) return [];
    if(out) out.at = rows[0].updated_at || '';   /* patch LISTRACE */
    var v = rows[0].value; if(typeof v==='string'){ try{ v=JSON.parse(v); }catch(e){} }
    return Array.isArray(v) ? v : null;"""),
("""async function cloudList(key){
  var c=creds(); if(!c.u||!c.k) return null;""", """async function cloudList(key, out){
  var c=creds(); if(!c.u||!c.k) return null;"""),
("""async function unionPost(url, opts){
  var body; try{ body = JSON.parse(opts.body); }catch(e){ return rawFetch.call(window, url, opts); }
  var rows = Array.isArray(body) ? body : [body];
  var touched = false;""", """/* patch LISTRACE: one list on its own goes up only while nobody else saved it since it was read; else read, join and send again (4 times, then as before).
   The job list has its own guard further out (SENDLESS) */
var raced = 0;
async function unionPost(url, opts){
  for(var left=4; left>0; left--){
    var g = { left:left }, r = await unionOnce(url, opts, g);
    if(!(g.at && r && r.status === 409 && r.headers && r.headers.get && r.headers.get('x-gc-raced'))) return r;
    raced++; await new Promise(function(ok){ (window.__GC_NATIVE_SETTIMEOUT__||setTimeout).call(window, ok, 100 + Math.random() * 500); });
  }
  return unionOnce(url, opts, {});
}
async function unionOnce(url, opts, g){
  var body; try{ body = JSON.parse(opts.body); }catch(e){ return rawFetch.call(window, url, opts); }
  var rows = Array.isArray(body) ? body : [body];
  var touched = false;"""),
("""    var cloud = await cloudList(b.key);
    if(!Array.isArray(cloud) || !cloud.length) continue;          /* nothing""", """    var out = {}, cloud = await cloudList(b.key, out);
    if(g.left && rows.length === 1 && b.key !== 'projects' && Array.isArray(cloud)) g.at = out.at || '';
    if(!Array.isArray(cloud) || !cloud.length) continue;          /* nothing"""),
("""  if(touched) opts = Object.assign({}, opts, { body: JSON.stringify(Array.isArray(body)?rows:rows[0]) });
  return rawFetch.call(window, url, opts);
}
window.fetch = function(url, opts){
  try{
    if(opts && /^post$/i.test(String(opts.method||'')) && /\\/rest\\/v1\\/gc_kv/.test(String(url)) && typeof opts.body==='string' && opts.body.length>2){
      var k = opts.body.match(/"key"\\s*:\\s*"([^"]+)"/);
      if(k && LISTS[k[1]]) return""", """  if(touched) opts = Object.assign({}, opts, { body: JSON.stringify(Array.isArray(body)?rows:rows[0]) });
  if(g.at) opts = Object.assign({}, opts, { __gcIfAt: g.at });
  return rawFetch.call(window, url, opts);
}
window.fetch = function(url, opts){
  try{
    if(opts && /^post$/i.test(String(opts.method||'')) && /\\/rest\\/v1\\/gc_kv/.test(String(url)) && typeof opts.body==='string' && opts.body.length>2){
      var k = opts.body.match(/"key"\\s*:\\s*"([^"]+)"/);
      if(k && LISTS[k[1]]) return"""),
("""      try{
        if(!res.ok){
          res.clone().text().then(function(body){""", """      try{
        if(!res.ok && !(res.status === 409 && res.headers.get('x-gc-raced'))){   /* LISTRACE: somebody saved first: joined and sent again, no error */
          res.clone().text().then(function(body){"""),
("""recordsKeptForOthers: kept }; };""", """recordsKeptForOthers: kept, savedAgain: raced }; };"""),
]
for a, b in R:
    if s.count(a) != 1: print('anchor not found', s.count(a), a[:70]); sys.exit(1)
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8', newline='').write(s); print('patched')
