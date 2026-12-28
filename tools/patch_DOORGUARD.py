#!/usr/bin/env python3
"""DOORGUARD: words from outside GrayCo are only ever words on a CRM screen. Block: tools/doorguard.js, the second script of the page (it has to be there
before the first answer from the cloud, so it is not at the end). Four older screens read their text the safe way. A changed block is written again. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8', newline='').read(); blk = open(os.path.join(here, 'doorguard.js'), encoding='utf-8', newline='').read().strip(); n = 0
srv = open(os.path.join(here, '..', 'netlify', 'functions', '_lib', 'doorguard.js'), encoding='utf-8').read()
rule = lambda x: x[x.index('function clean(v){'):x.index('/* ══ end of the shared rule')]
if rule(srv) != rule(blk): sys.exit('DOORGUARD: the shared rule is not the same in _lib/doorguard.js and tools/doorguard.js')
HEAD = '<script id="gc-patch-doorguard">'
if HEAD in t:
    i = t.find(HEAD); e = t.find('</script>', i) + 9
    if t[i:e] != blk: t = t[:i] + blk + t[e:]; n += 1
else:
    i = t.find('<script id="gc-patch-dayhere">'); e = t.find('</script>', i) + 9
    if i < 0 or i > 4000: sys.exit('DOORGUARD: start of the page not found')
    t = t[:e] + '\n' + blk + t[e:]; n += 1
E = []
E.append(("{ var x = D.createElement('div'); x.innerHTML = t.replace(/<(script|style)[\\s\\S]*?<\\/\\1>/gi, '').replace(/<br\\s*\\/?>|<\\/(p|div|li)>/gi, '\\n'); t = x.textContent || ''; }",
          "{ t = window._gcPlain(t.replace(/<br\\s*\\/?>|<\\/(p|div|li)>/gi, '\\n')); /* patch DOORGUARD */ }"))
E.append(("try { var d = D.createElement('div'); d.innerHTML = String(rec.html).replace(/<(script|style)[\\s\\S]*?<\\/\\1>/gi, ''); t = s(d.textContent); } catch (e) {}",
          "try { t = s(window._gcPlain(rec.html)); /* patch DOORGUARD */ } catch (e) {}"))
OK = "/^https:\\/\\/([a-z0-9-]+\\.)*(grayco-cs\\.com|graycocrm1\\.netlify\\.app)$/i.test(String(e.origin))"
E.append(("window.addEventListener('message', function(e){\n  if(e.data && e.data.type === 'qb_tokens'){", "window.addEventListener('message', function(e){\n  if(e.data && e.data.type === 'qb_tokens' && (e.origin === location.origin || " + OK + ")){   /* patch DOORGUARD */"))
E.append(("if (e && e.data && e.data.type === 'qb_tokens') received(", "if (e && e.data && e.data.type === 'qb_tokens' && (e.origin === location.origin || " + OK + ")) received("))
E.append(("projects.map(function(p){return '<option value=\"'+p.id+'\"'+(p.id===_selProjId?' selected':'')+'>['+(p.autoPO||'—')+'] '+p.name+", "projects.map(function(p){return '<option value=\"'+_gcEsc(p.id)+'\"'+(p.id===_selProjId?' selected':'')+'>['+_gcEsc(p.autoPO||'—')+'] '+_gcEsc(p.name)+"))
for a, b in E:
    if b in t: continue
    if t.count(a) != 1: sys.exit('DOORGUARD: %d of: %s' % (t.count(a), a[:90]))
    t = t.replace(a, b); n += 1
if not n: print('already patched'); sys.exit(0)
open(p, 'w', encoding='utf-8', newline='').write(t); print('DOORGUARD: %d change(s)' % n)
