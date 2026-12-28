#!/usr/bin/env python3
"""patch ESTNOJOB: an open JOB is never saved as an estimate.

The estimate builder's old autosave takes "the open item" on every click and every typed letter and adds it to the estimates list, on this computer and
in the cloud. The CRM uses the same "open item" for an open job (after a reload only its id), so each job somebody opened became one more row in the
company's estimates: with the job's name and status, no lines and no price — and every click with a job open wrote the whole estimates list again.
Now a job is left out, and the few empty rows already there are not shown in the Estimates list (nothing is deleted).

Usage: python3 tools/patch_ESTNOJOB.py [index.html]   (a second run says "already patched")"""
import os, sys
F = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
P = [("""  function tick(){
    try{
      var list = (window._crm && window._crm.estimates) || [];
      // Merge the CURRENTLY OPEN estimate""", """  /* patch ESTNOJOB: the page's "open item" is a job as often as an estimate; a job is never written into the estimates */
  window._gcEstIsJob = function(o){ try{ var id = String(o && o.id || ''); if(!id) return false; if(/^PRJ/.test(id)) return true; return ((window._crm && window._crm.projects) || []).some(function(p){ return p && String(p.id) === id; }); }catch(e){ return false; } };
  function tick(){
    try{
      var list = (window._crm && window._crm.estimates) || [];
      // Merge the CURRENTLY OPEN estimate"""),
     ("""      if(open && open.id){
        var _tomb=[]; try{ _tomb=JSON.parse""", """      if(open && open.id && !window._gcEstIsJob(open)){
        var _tomb=[]; try{ _tomb=JSON.parse"""),
     ("""      if(open&&open.id){
        var _tomb=[]; try{_tomb=JSON.parse""", """      if(open&&open.id&&!window._gcEstIsJob(open)){
        var _tomb=[]; try{_tomb=JSON.parse"""),
     ("""!dead(e.id) && !s(e.signedReplacedBy); });   /* patch ESTSIGNED: an unsigned version whose signed one took its place */""",
      """!dead(e.id) && !s(e.signedReplacedBy) && !(W._gcEstIsJob && W._gcEstIsJob(e) && !realWork(e) /* patch ESTNOJOB: the empty copy of a job */); });   /* patch ESTSIGNED: an unsigned version whose signed one took its place */"""),
     ('    if(e._foldedInto && byId[e._foldedInto] && e._foldedInto!==e.id){',
      "    if(window._gcEstIsJob && !(parseFloat(e.totalCharge)>0) && !(e.lines&&e.lines.length) && !(e.mats&&e.mats.length) && !(e.labor&&e.labor.length) && window._gcEstIsJob(e)){ hide[e.id]=1; reasons[e.id]='a copy of a job, not an estimate (patch ESTNOJOB)'; return; }\n    if(e._foldedInto && byId[e._foldedInto] && e._foldedInto!==e.id){")]
s = open(F, encoding='utf-8').read()
if 'patch ESTNOJOB' in s: print('already patched'); sys.exit(0)
for a, b in P:
    n = s.count(a)
    if n != 1: print('stop: expected 1 place, found', n, 'for', a[:70]); sys.exit(1)
    s = s.replace(a, b)
open(F, 'w', encoding='utf-8').write(s); print('patched')
