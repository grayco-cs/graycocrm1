#!/usr/bin/env python3
"""patch_SEARCHEXACT.py [index.html] — __GC_PATCH_SEARCHEXACT__ — what was typed word for word stands first in both search lists.
SEARCHWORDS lets every typed word stand anywhere on a record. In a company with many jobs "12 Oak St" then fits dozens of others ("0 Oak Hill St", phone ...12), and both
lists show only the first few, so the job at 12 Oak St was cut off. Now a record that holds the typed text as it is (or that phone number / claim number) comes before
the loose ones, in the order it always had. Runs after SEARCHWORDS, SEARCHCLAIM and INVFIND. Test: tools/tests/test_SEARCHEXACT_fn.mjs. A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_SEARCHEXACT__' in src:
    print('already patched'); sys.exit(0)

def rep(t, old, new, n=1):
    assert t.count(old) == n, (old[:90], t.count(old))
    return t.replace(old, new)

def block(mark):
    a = src.index(mark); return a, src.index('</script>', a)

a, b = block('// Master Search Bar v2')
t = src[a:b]
t = rep(t, 'window._gcHit=function(txt,q){\n', '''/* __GC_PATCH_SEARCHEXACT__ — _gcHit.loose: the last yes was only "all the words are there somewhere"; _gcRank: the word-for-word ones first */
window._gcRank=function(list,test,cmp){ var a=[],b=[]; (list||[]).forEach(function(x){ window._gcHit.loose=0; if(test(x)) (window._gcHit.loose?b:a).push(x); }); if(cmp){ a.sort(cmp); b.sort(cmp); } return a.concat(b); };
window._gcHit=function(txt,q){
  window._gcHit.loose=0;
''')
t = rep(t, '  return k.every(function(x){return txt.indexOf(x)>-1});\n', '  if(!k.every(function(x){return txt.indexOf(x)>-1})) return false;\n  window._gcHit.loose=txt.indexOf(k.join(" "))>-1?0:1; return true;\n')
t = rep(t, 'hits.push({type:', 'hits.push({loose:window._gcHit.loose,type:', 8)
t = rep(t, 'subJobs[key]={name:s.name,', 'subJobs[key]={loose:1,name:s.name,')
t = rep(t, '        subJobs[key].jobs.push(', '        if(!window._gcHit.loose) subJobs[key].loose=0;\n        subJobs[key].jobs.push(')
t = rep(t, 'hits.push({loose:window._gcHit.loose,type:"sub",icon:"🔨"', 'hits.push({loose:sv.loose,type:"sub",icon:"🔨"')
t = rep(t, '((window._crm||{}).projectDocs||[]).filter(function(d){', 'window._gcRank((window._crm||{}).projectDocs,function(d){')
t = rep(t, 'window._gcHit([d.name,d.fileName].join(" "),q); }).slice(0,6).forEach(function(d){\n', 'window._gcHit([d.name,d.fileName].join(" "),q); }).slice(0,6).forEach(function(d){ window._gcHit([d.name,d.fileName].join(" "),q);\n')
t = rep(t, '  hits=hits.slice(0,30);\n', '  hits=hits.filter(function(h){return !h.loose}).concat(hits.filter(function(h){return h.loose})).slice(0,30);\n')
src = src[:a] + t + src[b:]

a, b = block('GrayCo Universal Search + Customer Profiles (field)')
t = src[a:b]
t = rep(t, 'var jobs=_ptJ.filter(function(p){', 'var jobs=window._gcRank(_ptJ,function(p){')
t = rep(t, 'var custs=(crm.customers||[]).filter(function(c){ var n=', 'var custs=window._gcRank(crm.customers,function(c){ var n=')
t = rep(t, 'var subs=(crm.subs||[]).filter(subMatch).sort(function(a,b){ return subUse(b)-subUse(a); })', 'var subs=window._gcRank(crm.subs,subMatch,function(a,b){ return subUse(b)-subUse(a); })')
t = rep(t, 'var docs=(crm.projectDocs||[]).filter(function(d){ return d&&', 'var docs=window._gcRank(crm.projectDocs,function(d){ return d&&')
t = rep(t, 'invs=(crm.invoices||crm.invs||[]).filter(function(v){', 'invs=window._gcRank(crm.invoices||crm.invs,function(v){')
src = src[:a] + t + src[b:]
open(path, 'w', encoding='utf-8').write(src); print('patched')
