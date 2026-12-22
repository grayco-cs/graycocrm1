#!/usr/bin/env python3
"""patch SENDTRUE (12/22, save tests): the "run it later" wrapper (DEFERWORK) answered a send at once with nothing, and the save queue read that as
"sent": a job message the cloud refused once stayed on the phone until the app was reopened. The wrapper now hands back the real send's answer
(offline / refused = kept and tried again). Also the estimate builder's leftover "not sent to the office yet" is the quiet "saving to the CRM…"
like everywhere else (QUIETCRM). Run twice = already patched."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
E = [("      try{ job.fn.apply(window, job.args); }catch(e){}\n    }\n  };",
"""      (function(job){ var out, end = function(r){ job.done.forEach(function(f){ try{ f(r); }catch(e){} }); };   /* patch SENDTRUE */
        try{ out = job.fn.apply(window, job.args); }catch(e){ out = {offline:true}; }
        Promise.resolve(out).then(end, function(){ end({offline:true}); }); })(job);
    }
  };"""),
("  pending[key] = {fn:fn, args:args};      // the newest call for this list wins\n  schedule();\n}",
"  var p = pending[key] || {done:[]}; p.fn = fn; p.args = args; pending[key] = p;      // the newest call for this list wins\n  schedule();\n  return new Promise(function(r){ p.done.push(r); });\n}"),
("      queue(key, f, args);\n", "      var sent = queue(key, f, args); if(name === '_supaUpsert') return sent;   /* SENDTRUE: the save queue must know whether it landed */\n"),
("{ h = 'Saved on this computer<small>not sent to the office yet — it keeps trying</small>'; cls = 'wait'; }", "{ h = 'Saved ✓<small>saving to the CRM…</small>'; cls = ''; }")]
t = open(P, encoding='utf-8').read(); n = 0
for a, b in E:
    if b in t: continue
    assert t.count(a) == 1, a[:60]; t = t.replace(a, b); n += 1
if n: open(P, 'w', encoding='utf-8').write(t); print('SENDTRUE patched', n)
else: print('SENDTRUE already patched')
