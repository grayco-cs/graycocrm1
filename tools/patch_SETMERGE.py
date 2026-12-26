#!/usr/bin/env python3
# patch SETMERGE (code check 12/26, faults 12 + 14): payroll settings, check cut-off / pay day, license and insurance dates and "who
# brought the job in" have no time stamp per value, so on every sync "this computer's stays" — a change made on one computer never
# reached the others, and their next save put the old values back for everyone. Now these lists are merged value by value against the
# copy this computer last shared with the cloud (kept in IndexedDB as gc_setbase_<key>): a value not changed here takes the cloud's,
# a value changed here goes up, a removed entry stays removed. Used by the pull, both uploads and the payroll settings store, which
# also no longer keeps an old copy for the life of the page. Next check number changed on two computers: the highest stays.
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch SETMERGE' in s: print('SETMERGE: already patched'); sys.exit(0)
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90])
    s = s.replace(a, b)
# 1. the merge
rep("window._gcMergeValue = mergeVal;\n", """window._gcMergeValue = mergeVal;
/* patch SETMERGE: settings with no time stamp — value by value against the copy this computer last shared with the cloud */
var SET3 = { payrollSettings:1, gc_checkrun_settings:1, gc_job_source:1, gc_compliance_dates:1 };
window._gcSetSync = (function(){
  function sorted(v){ if(Array.isArray(v)) return v.map(sorted); if(isObj(v)){ var o = {}; Object.keys(v).sort().forEach(function(k){ if(v[k] !== undefined) o[k] = sorted(v[k]); }); return o; } return v; }
  function same(a, b){ return a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)); }
  function recs(v){ return Array.isArray(v) && v.every(function(x){ return isObj(x) && x.id != null; }); }
  /* undefined = the entry is not there. Changed on both sides: this computer's (not sent yet), or the cloud's when nothing was ever shared (first) */
  function three(base, mine, cloud, first, name){
    if(same(mine, cloud)) return cloud;
    if(base !== undefined){ if(same(mine, base)) return cloud; if(same(cloud, base)) return mine; }
    if(mine === undefined) return cloud; if(cloud === undefined) return mine;
    if(isObj(mine) && isObj(cloud)){
      var b = isObj(base) ? base : {}, o = {};
      Object.keys(Object.assign({}, cloud, mine)).forEach(function(k){ var v = three(b[k], mine[k], cloud[k], first, k); if(v !== undefined) o[k] = v; });
      return o;
    }
    if(recs(mine) && recs(cloud) && (mine.length || cloud.length)){
      var by = function(l){ var m = {}; (recs(l) ? l : []).forEach(function(r){ m[String(r.id)] = r; }); return m; }, B = by(base), M = by(mine), C = by(cloud), out = [];
      Object.keys(Object.assign({}, C, M)).forEach(function(id){ var v = three(B[id], M[id], C[id], first); if(v !== undefined) out.push(v); });
      return out;
    }
    if(name === 'nextCheckNo') return Math.max(parseFloat(mine) || 0, parseFloat(cloud) || 0) || cloud;
    return first ? cloud : mine;
  }
  async function base(k){ try{ var v = await window.idbGet('gc_setbase_' + k); return v === null ? undefined : v; }catch(e){ return undefined; } }
  async function shared(k, v){ try{ await window.idbSet('gc_setbase_' + k, v); }catch(e){} }
  return { has: function(k){ return !!SET3[k]; }, three: three, same: same, shared: shared,
    down: async function(k, mine, cloud){ if(mine == null){ await shared(k, cloud); return cloud; } var b = await base(k), v = three(b, mine, cloud, b === undefined); await shared(k, cloud); return v; },
    up: async function(k, mine, cloud){ return cloud == null ? mine : three(await base(k), mine, cloud, false); } };
})();
""")
rep("""  var local = lsKey ? lsRead(key) : idbLocal;
  var merged = mergeVal(key, local, inc);
""", """  var local = lsKey ? lsRead(key) : idbLocal;
  if(SET3[key] && typeof inc === 'string'){ try{ inc = JSON.parse(inc); }catch(_s3){} }
  var merged = SET3[key] && isObj(inc) && (local == null || isObj(local)) ? await window._gcSetSync.down(key, local, inc) : mergeVal(key, local, inc);   /* patch SETMERGE */
""")
# 2. the upload that joins with the cloud
LOOP = """touched = false;
    for(var i=0;i<rows.length;i++){
      var b = rows[i]; if(!b || !(CCW[b.key] || SHARED[b.key]) || b.value == null) continue;
"""
rep(LOOP, LOOP.replace("touched = false;", "touched = false, mine3 = {};   /* patch SETMERGE */"))
rep("      if(CCW[b.key] && !Array.isArray(b.value)) continue;\n", "      if(CCW[b.key] && !Array.isArray(b.value)) continue;\n      if(SET3[b.key] && isObj(b.value)) mine3[b.key] = b.value;\n")
rep("        else b.value = mergeVal(b.key, b.value, cloud);\n", "        else b.value = mine3[b.key] && isObj(cloud) ? await window._gcSetSync.up(b.key, b.value, cloud) : mergeVal(b.key, b.value, cloud);\n")
TAIL = """    if(touched) opts = Object.assign({}, opts, { body: JSON.stringify(Array.isArray(body) ? rows : rows[0]) });
    return prevFetch.call(window, url, opts);
  }
  window.fetch = function(url, opts){
    try{
      if(opts && /^post$/i.test(String(opts.method||'')) && /\\/rest\\/v1\\/gc_kv/.test(String(url)) && typeof opts.body==='string'){
        var m = opts.body.slice(0, 300).match(/"key"\\s*:\\s*"([^"]+)"/);
        if(m && (CCW[m[1]] || SHARED[m[1]])) return unionPost(url, opts);
"""
rep(TAIL, TAIL.replace("    return prevFetch.call(window, url, opts);\n", """    var k3 = Object.keys(mine3), res3 = await prevFetch.call(window, url, opts);
    if(res3 && res3.ok) for(var j3=0;j3<k3.length;j3++) await window._gcSetSync.shared(k3[j3], mine3[k3[j3]]);   /* sent: what this computer had is the shared copy */
    return res3;
""", 1))
# 3. the live upload
rep("  learnDrain();   /* patch RTFAST */\n  var before = seenRec[k]", """  var S3 = window._gcSetSync, up3 = S3 && S3.has(k) && local && typeof local === 'object' && !Array.isArray(local) && cloud && typeof cloud === 'object' && !Array.isArray(cloud) ? await S3.up(k, local, cloud) : undefined;   /* patch SETMERGE */
  learnDrain();   /* patch RTFAST */
  var before = seenRec[k]""")
rep("  var merged = union(k, cloud, local, stamp, editAtOf(k), prevSeen);\n", "  var merged = up3 !== undefined ? up3 : union(k, cloud, local, stamp, editAtOf(k), prevSeen);\n")
rep("  if(ms === cs){ cloudSig[k] = sigOf(cs); stats.skipped++; return; }\n", "  if(ms === cs || (up3 !== undefined && S3.same(up3, cloud))){ if(up3 !== undefined) await S3.shared(k, local); cloudSig[k] = sigOf(cs); stats.skipped++; return; }\n")
rep("  if(!w.ok) throw new Error('write ' + w.status);\n  try{ if(window._gcScope) window._gcScope.sent(k, merged); }", "  if(!w.ok) throw new Error('write ' + w.status);\n  if(up3 !== undefined) await S3.shared(k, local);\n  try{ if(window._gcScope) window._gcScope.sent(k, merged); }")
# 4. payroll settings: read from the store each time; a save sends only what changed since they were read
a = s.index("var _set=null;\nasync function settings(){"); b = s.index("window._gcPayrollSettings = settings;", a); assert b - a < 700
s = s[:a] + """/* patch SETMERGE: read from the store each time (another computer may have changed them); _seenSet = the last copies handed out, so a
   save changes only what the person changed since the copy their page was drawn from */
var _seenSet=[];
function noteSet(o){ var j=JSON.stringify(o); if(_seenSet[_seenSet.length-1]!==j){ _seenSet.push(j); if(_seenSet.length>12) _seenSet.shift(); } return o; }
function setDiffs(a,b){ if(a&&b&&typeof a==='object'&&typeof b==='object'){ var n=0; Object.keys(Object.assign({},a,b)).forEach(function(k){ n+=setDiffs(a[k],b[k]); }); return n; } return a===b?0:1; }
async function settings(){
  var s=await get(K_SET);
  return noteSet(Object.assign({}, SET_DEFAULT, (s && typeof s==='object' && !Array.isArray(s)) ? s : {}));
}
async function saveSettings(s){
  var next=Object.assign({},SET_DEFAULT,s||{}), S3=window._gcSetSync, cur=await get(K_SET);
  if(S3 && _seenSet.length && cur && typeof cur==='object' && !Array.isArray(cur)){
    var was=null, best=Infinity;
    _seenSet.slice().reverse().forEach(function(j){ var o=JSON.parse(j), d=setDiffs(o,JSON.parse(JSON.stringify(next))); if(d<best){ best=d; was=o; } });
    next=S3.three(was, JSON.parse(JSON.stringify(next)), Object.assign({},SET_DEFAULT,cur), false);
  }
  await put(K_SET,next); return noteSet(next);
}
""" + s[b:]
open(P, 'w', encoding='utf-8').write(s); print('SETMERGE: patched')
