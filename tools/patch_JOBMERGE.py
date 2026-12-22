#!/usr/bin/env python3
"""Idempotent patch JOBMERGE: a job changed in the cloud since this device last had it is combined with this device's copy, never replaced
(tools/jobmerge_block.html, called by SYNC-A right before the job list goes up). Usage: python3 tools/patch_JOBMERGE.py [index.html]"""
import os, re, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read(); src0 = src
BLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jobmerge_block.html'), encoding='utf-8').read().rstrip('\n')
if BLOCK not in src:
    src = re.sub(r'<script id="gc-patch-jobmerge">.*?</script>\n', '', src, flags=re.S)
    a = src.index('<script id="gc-patch-fieldguard">'); src = src[:a] + BLOCK + '\n' + src[a:]
def once(old, new):
    global src
    if new in src: return
    assert src.count(old) == 1, ('anchor', src.count(old), old[:90]); src = src.replace(old, new)
once("""                  try{ keepCloudOnly(b, cloud); fixBody(b);""",
     """                  var j3 = null; try{ if(window._gcJob3) j3 = window._gcJob3.wire(b, cloud, KEY); }catch(e){}   /* patch JOBMERGE: combined, never one over the other */
                  try{ keepCloudOnly(b, cloud); fixBody(b);""")
once("""                    ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}
                  return nf.call(self2, inp, ini);
                }, function(){""",
     """                    ini = Object.assign({}, ini, { body: JSON.stringify(b) }); }catch(e){}
                  return Promise.resolve(nf.call(self2, inp, ini)).then(function(rsp){ try{ if(window._gcJob3 && rsp && rsp.ok && !(rsp.headers && rsp.headers.get && rsp.headers.get('x-gc-held'))) window._gcJob3.sent(JSON.parse(ini.body), KEY, j3); }catch(e){} return rsp; });
                }, function(){""")
once("""    if(!txt || txt.indexOf('"_fe"') < 0) return;
    var rows = JSON.parse(txt); if(!Array.isArray(rows)) return;""",
     """    if(!txt || (txt.indexOf('"_fe"') < 0 && !window._gcJob3)) return;   /* patch JOBMERGE: every read of the job list is remembered */
    var rows = JSON.parse(txt); if(!Array.isArray(rows)) return;
    if(window._gcJob3) rows.forEach(function(row){ try{ if(!row || (row.key != null && row.key !== KEY)) return; var v3 = row.value; if(typeof v3 === 'string') v3 = jparse(v3, null); window._gcJob3.seen(v3); }catch(e){} });""")
once("""try{if(_ad)_ad.post(r);}catch(_ae){}try{if(Array.isArray(r)&&typeof window._gcBoardGate""",
     """try{if(_ad)_ad.post(r);}catch(_ae){}try{const _j3=window._gcJob3;if(_j3&&_j3.fresh&&Array.isArray(r))r=_j3.fresh(p,r);}catch(_je){}try{if(Array.isArray(r)&&typeof window._gcBoardGate""")   # a save made here is always later than the copy it changes (a wrong clock elsewhere)
if src == src0: print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src); print('patched')
