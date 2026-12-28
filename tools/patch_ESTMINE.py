#!/usr/bin/env python3
"""patch ESTMINE (night join 12/28): owner 12/8 (patch MYSCOPE) "Everyone's pages need to be specific for their business, not everyone's": a PM / estimator sees
the estimates of his own jobs, his own leads and the ones he wrote. The rule was put on the OLD estimates table only; the 📐 Estimates tab people really open
(patch EST3) kept listing every PM's estimates with their totals. Now the tab uses the same rule (_gcMyScope.estMine).
Admins and the office: every estimate, as before. An estimate that is on no job, on no lead and has no name on it stays in everybody's list, so none can get lost.
Only what the list shows: nothing is saved, moved or deleted, and _gcEST3.list() (used by saving and by other screens) is unchanged.
index.html (no word-for-word copy in tools/*.js). Idempotent. usage: python3 tools/patch_ESTMINE.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
E = [("function renderList(force){\n  if (view() !== 'estbuilder' || M.mode !== 'list') return;\n",
      "/* patch ESTMINE: the list a person sees — a PM / estimator: his own (patch MYSCOPE's rule); nobody's estimate stays visible to all */\n"
      "function scopeOn(){ try { return !!(W._gcMyScope && W._gcMyScope.on()); } catch (e) { return false; } }\n"
      "function seenBy(e){ try { if (W._gcMyScope.estMine(e)) return true; } catch (x) { return false; }\n"
      "  return !s(e.pid || e.projectId || e.jobId) && !s(e.leadId || e.lead) && ![e.estimator, e.estimatorEmail, e.estimatorName, e.createdBy, e.by, e.preparedBy, e.author].some(function(v){ return !!s(v); }); }\n"
      "function renderList(force){\n  if (view() !== 'estbuilder' || M.mode !== 'list') return;\n"),
     ("+ '#' + M.sortBy + '#' + JSON.stringify(M.openG);   /* patch VAS2 */", "+ '#' + M.sortBy + '#' + JSON.stringify(M.openG) + (scopeOn() ? '#mine' + Object.keys(W._gcMyScope.jobIds() || {}).join() + '|' + arr(W._crm && W._crm.leads).length : '');   /* patch VAS2, ESTMINE */"),
     ("M.listSig = sig;\n  var all = allEsts();\n", "M.listSig = sig;\n  var all = allEsts(); if (scopeOn()) all = all.filter(seenBy);   /* patch ESTMINE */\n")]
if 'patch ESTMINE' in t: print('index.html: already patched'); sys.exit(0)
for a, b in E:
    if t.count(a) != 1: print('patch_ESTMINE: the place is there %d times: %s' % (t.count(a), a[:60])); sys.exit(1)
    t = t.replace(a, b)
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('index.html: patched ESTMINE')
