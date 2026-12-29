#!/usr/bin/env python3
"""patch OLDANSWER (12/28, shuffled day 16009): a slow, OLD answer is not "what the office has now".

What happened: the page keeps "the office's list as last heard" (cloudNow) and, right before an upload, takes out of it what that list no longer has (_gcxStaleFilter)
and puts back what that list has differently (_gcxCloudWins), unless THIS computer's person changed it. The list was the one of the answer that came in LAST, not of
the newest: on a slow or busy line an answer asked for earlier came in after the upload had read and joined the newest list. A colleague's new job, new bill, payment
or word was then taken for an old copy and left out of the upload, which the office took (nobody had saved in between): gone everywhere.

Now every question gets a number when it is asked. An answer to a question asked before the last answer was learnt can no longer take anything away: what either answer
has counts as "the office has it", and a record the two have differently is judged by nobody until the next clear answer (every 12 s). In doubt both stay.
Run twice: "already patched"."""
import sys
P = 'index.html'; s = open(P, encoding='utf-8', newline='').read(); MARK = '/* patch OLDANSWER'
if MARK in s: print('already patched'); sys.exit(0)
def one(a, b):
    global s
    n = s.count(a)
    if n != 1: print('OLDANSWER: place found %d times, nothing changed: %s' % (n, a[:90])); sys.exit(1)
    s = s.replace(a, b)
# the three ways a list is learnt: the page's own read, and an answer that passes the hook (at once, or when the page is idle)
one("""  var cr = creds(); if(!cr.u || !cr.k) return undefined;
  var r = await rawFetch.call(window, cr.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(k) + '&select=value',""",
"""  var cr = creds(); if(!cr.u || !cr.k) return undefined; var asked = askNo();
  var r = await rawFetch.call(window, cr.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(k) + '&select=value',""")
one("window._gcxLearnCloud(rows.map(function(x){ return { key:k, value:x.value }; })); }catch(e){}", "window._gcxLearnCloud(rows.map(function(x){ return { key:k, value:x.value }; }), '', asked); }catch(e){}")
one("function learnLater(txt, url){", "function learnLater(txt, url, asked){")
one("try{ var t1 = performance.now(); window._gcxLearnCloud(JSON.parse(txt), url);", "try{ var t1 = performance.now(); window._gcxLearnCloud(JSON.parse(txt), url, asked);")
one("var t0 = performance.now(); try{ window._gcxLearnCloud(JSON.parse(txt), url); }catch(e){}", "var t0 = performance.now(); try{ window._gcxLearnCloud(JSON.parse(txt), url, asked); }catch(e){}")
one("gcxStats.learnGets = (gcxStats.learnGets || 0) + 1;", "gcxStats.learnGets = (gcxStats.learnGets || 0) + 1; var asked = askNo();")
one("resp.clone().text().then(function(txt){ learnLater(txt, url); }, function(){});", "resp.clone().text().then(function(txt){ learnLater(txt, url, asked); }, function(){});")
one("window._gcxLearnCloud = function(rows, url){", MARK + """ (12/28): a slow answer to a question asked before the last answer was learnt takes nothing away */
var qNo = 0, heardNo = {}; function askNo(){ return ++qNo; }
function inDoubt(cn, ids, v){
  v.forEach(function(r){ var id = idOf(r); if(!id) return;
    if(!cn.ids[id]) cn.ids[id] = 1;                                   /* one of the two answers has it: it is at the office */
    else if(cn.rows[id] && csig(cn.rows[id]) !== csig(r)) delete cn.rows[id]; });   /* two versions: neither replaces anybody's until the next clear answer */
  Object.keys(cn.rows).forEach(function(id){ if(!ids[id]) delete cn.rows[id]; });
}
window._gcxLearnCloud = function(rows, url, asked){""")
one("if(base === k){ cloudNow[base] = { at:Date.now(), ids:ids, rows:learnVersions(base, v) }; if(base === 'projects') reconcileJobs(); }",
"""if(base === k){
        var late = asked && cloudNow[base] && asked < (heardNo[base] || 0); heardNo[base] = askNo();
        if(late){ inDoubt(cloudNow[base], ids, v); return; }
        cloudNow[base] = { at:Date.now(), ids:ids, rows:learnVersions(base, v) }; if(base === 'projects') reconcileJobs(); }""")
open(P, 'w', encoding='utf-8', newline='').write(s); print('patched OLDANSWER')
