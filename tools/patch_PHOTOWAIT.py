#!/usr/bin/env python3
"""patch PHOTOWAIT — GrayCo Photos: a picture taken with 📷 Phone camera (or picked from the library) BEFORE the job is picked was thrown
away ("Pick the job first."). Now it waits on the screen and goes on the job the moment the job is picked. Run: python3 tools/patch_PHOTOWAIT.py index.html"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(P, encoding='utf-8').read()
if 'patch PHOTOWAIT' in s: print('already patched'); sys.exit(0)
def rep(a, b):
    global s
    if s.count(a) != 1: sys.exit('PHOTOWAIT: expected once, found %d: %s' % (s.count(a), a[:80]))
    s = s.replace(a, b)
rep("""function camFiles(files){
  var it = itemById(S.jobId); if (!it) { toast('Pick the job first.', '#92400e'); return; }
""", """/* patch PHOTOWAIT: pictures taken before the job is picked wait here (never thrown away) */
function camWaitN(){ return (S.camWait || []).length; }
function camWaitText(){ var n = camWaitN(); return n ? (n > 1 ? n + ' photos are' : 'Your photo is') + ' waiting — pick the job below' : 'Pick the job below'; }
function camWaitShow(){ var ov = root.querySelector('.gcu-view .gcu-ov'), sel = el('gcu-camjob'); if (ov && !itemById(S.jobId)) ov.textContent = camWaitText(); if (sel) { sel.style.borderColor = '#f59e0b'; sel.style.borderWidth = '3px'; } }
function camWaitGo(){ if (!camWaitN() || !itemById(S.jobId)) return; var f = S.camWait; S.camWait = []; camFiles(f); }
function camFiles(files){
  var it = itemById(S.jobId); if (!it) { S.camWait = (S.camWait || []).concat(Array.prototype.slice.call(files)); camWaitShow(); toast(camWaitText() + '.', '#92400e'); return; }
""")
rep("""function camDone(){
  var ids""", """function camDone(){
  if (camWaitN()) { if (itemById(S.jobId)) { camWaitGo(); return; } camWaitShow(); toast(camWaitText() + '.', '#92400e'); return; }   /* patch PHOTOWAIT */
  var ids""")
rep("esc(it ? it.name : 'Pick the job below') + '</span><span class=\"gcu-ov\" id=\"gcu-stamp\"", "esc(it ? it.name : camWaitText()) + '</span><span class=\"gcu-ov\" id=\"gcu-stamp\"")
rep("ov.textContent = it ? it.name : 'Pick the job below'; } camRefresh(); return; }", "ov.textContent = it ? it.name : camWaitText(); } camRefresh(); camWaitGo(); return; }")
rep("S.camPick = !S.jobId || !itemById(S.jobId); return go('camera');", "S.camPick = !S.jobId || !itemById(S.jobId); if (camWaitN()) { S.jobId = ''; S.camPick = true; } return go('camera');   /* patch PHOTOWAIT: waiting pictures get their own job picked, never the job that happens to be open */")
rep("if (S.camPick && S.screen !== 'job') S.jobId = ''; return go('camera');", "if ((S.camPick && S.screen !== 'job') || camWaitN()) { S.jobId = ''; S.camPick = true; } return go('camera');")
open(P, 'w', encoding='utf-8').write(s); print('patched')
