#!/usr/bin/env python3
"""patch JOBCLOCK (12/28, found by the checker's browser rounds): a note typed on a job is kept also when the job was last saved on a computer whose clock is a few minutes ahead.
The office computer (clock 3 minutes ahead) saves a job; somebody on another computer adds a line to its notes. The job writers stamp the job with this computer's time, which is then OLDER than the
time already on the job, so the page took the line for an old copy: no mark for a person's edit and no entry for the line. When the first computer typed a line in the same seconds, the other line was
gone everywhere. Now a job changed within the last three seconds, on top of a copy whose saved time is still in this computer's future, gets a time 1 ms after that copy's. index.html, localsafe.js. Idempotent. usage: python3 tools/patch_JOBCLOCK.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [("function stampEdits(list){\n  if(!Array.isArray(list)) return;", """/* patch JOBCLOCK: a job changed here a moment ago, on top of a copy saved by a computer whose clock is ahead: its time goes 1 ms past that copy's, or the change is taken for an old copy and dropped */
window._gcJobClock = function(list){
  if(!lastRows || !Array.isArray(list)) return; var n = Date.now();
  for(var i = 0; i < list.length; i++){ var r = list[i], p = r && lastRows[r.id], t = p && p.u ? ts(p.u) : 0; if(!(t > n)) continue; var u = ts(r.updatedAt); if(u && u < t && u <= n && n - u < 3000){ try{ r.updatedAt = new Date(t + 1).toISOString(); }catch(e){} } }
};
function stampEdits(list){
  if(!Array.isArray(list)) return;"""),
 ("  return writeKV(a, b);\n};\nwindow.idbSet.__gcCanonical = true;", "  if(a === 'projects' && window._gcJobClock){ try{ window._gcJobClock(b); }catch(e){} }   /* patch JOBCLOCK */\n  return writeKV(a, b);\n};\nwindow.idbSet.__gcCanonical = true;"),
 ("    if(u && p.u && ts(u) && ts(p.u) && ts(u) < ts(p.u)) continue;", "    if(u && p.u && ts(u) && ts(p.u) && ts(u) < ts(p.u) && !(ts(p.u) > n && ts(u) <= n && n - ts(u) < 3000)) continue;   /* patch JOBCLOCK: stamped here a moment ago, on a job saved by a computer whose clock is ahead: that is an edit */"),
 ("    try{ r._fe = fe; r.updatedAt = at; r.updatedBy = by; }catch(e){}\n    stats.stamped++;", "    try{ r._fe = fe; r.updatedAt = ts(c.p.u) > ts(at) ? new Date(ts(c.p.u) + 1).toISOString() : at;   /* patch JOBCLOCK: never older than the job it changes */ r.updatedBy = by; }catch(e){}\n    stats.stamped++;")]
LS = [("      if (TRACK[k] && Array.isArray(v)) {\n        if (LAST[k] && !W.__gcLsGuardOff) {", "      if (TRACK[k] && Array.isArray(v)) {\n        if (k === 'projects' && W._gcJobClock) W._gcJobClock(v);   /* patch JOBCLOCK: before the older copy is put back */\n        if (LAST[k] && !W.__gcLsGuardOff) {")]
for name, pairs in (('index.html', PAIRS), ('localsafe.js', LS)):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch JOBCLOCK' in t: print(name + ': already patched'); continue
    for a, b in pairs:
        if t.count(a) != 1: print('patch_JOBCLOCK: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched JOBCLOCK')
