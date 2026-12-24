#!/usr/bin/env python3
"""Idempotent patch PHOTOTAGJOB: a job's photo search has "Tag these photos" for admins. By itself the server reads only photos of the last 14 days
(_lib/phototag.js); older ones only after this button, 8 at a time, inside the daily limit. Usage: python3 tools/patch_PHOTOTAGJOB.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read(); MARK = 'patch PHOTOTAGJOB'
if MARK in src: print('already patched'); sys.exit(0)
a = "  q.oninput = paint; loadTags().then(paint);\n"
assert src.count(a) == 1, src.count(a)
src = src.replace(a, """  q.oninput = paint; loadTags().then(paint).then(function(){   /* patch PHOTOTAGJOB */
    var adm = false; try { adm = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {} var left = list.filter(function(r){ return !tagOf(r); }).length; if (!adm || !left) return;
    var row = D.createElement('div'); row.className = 'gcx12-row'; row.innerHTML = '<button type="button" class="gcx12-b" data-tagjob style="min-height:44px">Tag these photos (' + left + ')</button> <span class="gcx12-mut" role="status">Older photos are tagged only when you ask, so search finds them.</span>'; O.body.insertBefore(row, g);
    var b = row.querySelector('button'), m = row.querySelector('span'), done = 0;
    function step(){ return W.fetch('/.netlify/functions/ai-assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'tag-now', jobId: s(p.id) }) }).then(function(r){ return r.json(); }).then(function(j){ if (!j || j.ok === false) throw new Error(s(j && j.error)); done += num(j.tagged); m.textContent = done + ' tagged' + (j.left ? ', ' + j.left + ' to go' : ''); if (j.tagged && j.left && O.ov.isConnected) return step(); if (!j.tagged && /limit/.test(s(j.why))) m.textContent = done + ' tagged. That is all for today, the rest tomorrow.'; else if (!j.tagged && !done) m.textContent = 'Nothing to tag right now.'; }); }
    b.onclick = function(){ b.disabled = true; m.textContent = 'Working…'; step().then(function(){ return loadTags(true); }).then(function(){ b.disabled = false; paint(); }, function(e){ b.disabled = false; m.textContent = s(e && e.message) || 'That did not work. Try again in a minute.'; }); };
  });
""")
open(path, 'w', encoding='utf-8').write(src); print('patched', path)
