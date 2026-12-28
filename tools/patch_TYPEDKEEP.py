#!/usr/bin/env python3
"""patch TYPEDKEEP (12/28): what a person typed on this page is never drawn over by an older copy; what a person took off is never put back by one.
Three computers on a slow machine (tools/tests/test_OFFNOTE_fn.mjs): the company sync reads this computer's saved copy, waits for the cloud and puts the joined list on the disk and
the screen; a list held back while somebody types is drawn later. A note typed in between was in neither: gone from the screen, the disk and, with the next save, the cloud.
The new block (word for word tools/typedkeep_block.html) remembers per item what was typed here, taken off here and what the cloud's newest copy says; five places ask it:
the screen setters' last layer, the pull (disk and screen), the live feed, the held lists, and the job list right before it goes up. A note without a number of its own is also
the same note whatever the order of its words (the database has its own order).
index.html + tools/job3_block.html. Idempotent. usage: python3 tools/patch_TYPEDKEEP.py [index.html | dir]"""
import os, sys, re
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(here)
if os.path.isdir(p): p = os.path.join(p, 'index.html')
t = open(p, encoding='utf-8', newline='').read(); block = open(os.path.join(here, 'typedkeep_block.html'), encoding='utf-8', newline='').read().rstrip('\n') + '\n'
def save(q, s): open(q + '.tmp', 'w', encoding='utf-8', newline='').write(s); os.replace(q + '.tmp', q)
def put(s, pairs, name):
    for a, b in pairs:
        if s.count(a) != 1: print('patch_TYPEDKEEP: %s: a place %d times: %s' % (name, s.count(a), a[:100])); sys.exit(1)
        s = s.replace(a, b)
    return s
JOB3 = [
 ("      if (ch) row.value = tx ? JSON.stringify(out) : out;\n    });\n    api.seen(cloud); return M;", "      if (TK) { var o2 = TK.less(KEY, out, C); if (o2 !== out) { o2.forEach(function(r, i){ if (r !== out[i]) M[idOf(r)] = 1; }); out = o2; ch = true; } }\n      if (ch) row.value = tx ? JSON.stringify(out) : out;\n    });\n    api.seen(cloud); return M;"),
 ("  seen: function(l){ if (Array.isArray(l)) l.forEach(", "  seen: function(l){ if (Array.isArray(l) && W._gcTypedKeep) W._gcTypedKeep.cloud('projects', l, true);   /* patch TYPEDKEEP */\n    if (Array.isArray(l)) l.forEach("),
 ("var same = function(a, b){ return a === b || J(a) === J(b); };\n", "var same = function(a, b){ if (a === b) return true; var x = J(a), y = J(b); return x === y || (x.length === y.length && canon(a) === canon(b)); };   /* patch TYPEDKEEP: the database keeps the words in its own order: that is not a change */\n"),
 ("return 'i:' + id; } return 'j:' + J(x); };", "return 'i:' + id; if (/^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d/.test(String(x.at || x.ts || x.createdAt || ''))) return 'i:~' + canon(x); } return 'j:' + canon(x); };   /* patch TYPEDKEEP: a note's time and words are its number, in whatever order the database gives them */"),
 ("    (Array.isArray(rows) ? rows : [rows]).forEach(function(row){\n      if (!row || row.key !== KEY) return; var v = row.value, tx = false; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return; } tx = true; } if (!Array.isArray(v)) return;\n      var ch = false, out = v.map(function(r){ var id = idOf(r), c = id && (C[id] ||",
  "    var TK = W._gcTypedKeep; if (TK && Array.isArray(cloud)) TK.cloud(KEY, cloud, true);   /* patch TYPEDKEEP */\n    (Array.isArray(rows) ? rows : [rows]).forEach(function(row){\n      if (!row || row.key !== KEY) return; var v = row.value, tx = false; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return; } tx = true; } if (!Array.isArray(v)) return;\n      var v0 = v; if (TK) v = TK.up(KEY, v, C);\n      var ch = v !== v0, out = v.map(function(r){ var id = idOf(r), c = id && (C[id] ||")]
PAGE = [
 # leads, bills, schedule: the join of two copies knew a line without a number by its words IN THEIR ORDER: the database's own order made the same line a second one, again and again
 ("  var J = function(v){ try{ return v === undefined ? '\\u0000' : JSON.stringify(v); }catch(e){ return String(v); } };\n  var xs = ", "  var J = function(v){ try{ return v === undefined ? '\\u0000' : JSON.stringify(v); }catch(e){ return String(v); } };\n  var CJ = function(v){ try{ return v === undefined ? '\\u0000' : JSON.stringify(v, function(q, w){ if(!w || typeof w !== 'object' || Array.isArray(w)) return w; var r = {}; Object.keys(w).sort().forEach(function(z){ r[z] = w[z]; }); return r; }); }catch(e){ return String(v); } }, EQ = function(p, q, u, w){ return p === q || (p.length === q.length && CJ(u) === CJ(w)); };   /* patch TYPEDKEEP: the same words in another order are the same */\n  var xs = "),
 ("    if(a === b) v = x[k];\n    else if(a === c) {", "    if(EQ(a, b, x[k], y[k])) v = x[k];\n    else if(EQ(a, c, x[k], o[k])) {"),
 ("    else if(b === c) { v = _gcsvMineY && _gcsvOwn(", "    else if(EQ(b, c, y[k], o[k])) { v = _gcsvMineY && _gcsvOwn("),
 ("'i:' + it.id : 'j:' + J(it); };\n      var bs = {}, ps = {};", "'i:' + it.id : 'j:' + CJ(it); };\n      var bs = {}, ps = {};"),
 ("<script>\n/* ═══ J: NO OLDER LIST EVER REPLACES A NEWER ONE ON SCREEN ", block + "<script>\n/* ═══ J: NO OLDER LIST EVER REPLACES A NEWER ONE ON SCREEN "),
 ("  var have = made.get(raw); if(have) return have;\n  var w = function(v){\n",
  "  var have = made.get(raw); if(have) return have;\n  var raw0 = raw, TK = window._gcTypedKeep, how = 'page', isFn = false;   /* patch TYPEDKEEP: the last look before the screen changes */\n  if(TK){ raw = function(v){ return raw0.call(this, TK.set(name, v, how, isFn)); }; }\n  var w = function(v){\n    if(TK){ how = TK.how(v); isFn = typeof v === 'function'; }\n"),
 ("  made.set(raw, w);\n  return w;\n", "  made.set(raw0, w);\n  return w;\n"),
 ("      var u = toUpdate(a0, name);\n      if(u){ args[0] = u; a0 = u; }\n", "      var tk = window._gcTypedKeep; if(tk && tk.how(a0) === 'page') tk.held(name, screenList(name), a0); var u = toUpdate(a0, name);\n      if(u){ if(tk) tk.from(u); args[0] = u; a0 = u; }   /* patch TYPEDKEEP: a held list is an old copy when it is drawn */\n"),
 ("      args[0] = function(prev){ return then(first(prev)); };\n", "      args[0] = function(prev){ return then(first(prev)); }; if(window._gcTypedKeep) window._gcTypedKeep.from(args[0]);   /* patch TYPEDKEEP */\n"),
 ("          try{ if(window._gcCloudSeen) window._gcCloudSeen(key, val); }catch(_cs){}   /* patch CUSTSYNC */\n", "          try{ if(window._gcCloudSeen) window._gcCloudSeen(key, val); }catch(_cs){}   /* patch CUSTSYNC */\n          var _tk=window._gcTypedKeep; if(_tk) _tk.cloud(key, val, true);   /* patch TYPEDKEEP */\n"),
 ("            var m=window._gcUnionMerge(key, Array.isArray(local)?local:[], val);\n            var _was={};", "            var m=window._gcUnionMerge(key, Array.isArray(local)?local:[], val);\n            if(_tk) m=_tk.over(key, m);   /* patch TYPEDKEEP: typed or shown since \"local\" was read */\n            var _was={};"),
 ("                } else _s(_live(key, _out)); } }catch(e){}\n", "                } else _s(_tk ? _tk.from(_live(key, _out)) : _live(key, _out)); } }catch(e){}   /* patch TYPEDKEEP */\n"),
 ("      if(!Array.isArray(inc)) continue;\n      try{ if(typeof window._gcApplyTombstoneFilter === 'function') inc = window._gcApplyTombstoneFilter(k, inc) || inc; }catch(e){}\n", "      if(!Array.isArray(inc)) continue;\n      try{ if(typeof window._gcApplyTombstoneFilter === 'function') inc = window._gcApplyTombstoneFilter(k, inc) || inc; }catch(e){}\n      var _tk = window._gcTypedKeep, _tf = _tk ? _tk.from : function(f){ return f; }; if(_tk) _tk.cloud(k, inc);   /* patch TYPEDKEEP */\n"),
 ("      (function(kk, ii){ set(function(prev){ var _o = overlay(kk, prev, ii);", "      (function(kk, ii){ set(_tf(function(prev){ var _o = overlay(kk, prev, ii);"),
 ("window._crm.schedule = _o; }catch(e){} } return _o; }); })(k, inc);", "window._crm.schedule = _o; }catch(e){} } return _o; })); })(k, inc);")]
if '__GC_PATCH_TYPEDKEEP__' in t:
    a = t.index('<script id="gc-patch-typedkeep">'); b = t.index('</script>\n', a) + 10
    if t[a:b] == block: print('index.html: already patched')
    else: save(p, t[:a] + block + t[b:]); print('index.html: block brought up to date')
else: save(p, put(t, PAGE + JOB3, 'index.html')); print('index.html: patched TYPEDKEEP')
q = os.path.join(here, 'job3_block.html')
if os.path.exists(q):
    s = open(q, encoding='utf-8', newline='').read()
    if 'patch TYPEDKEEP' in s: print('job3_block.html: already patched')
    else: save(q, put(s, JOB3, 'job3_block.html')); print('job3_block.html: patched')
