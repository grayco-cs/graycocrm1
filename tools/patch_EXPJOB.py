#!/usr/bin/env python3
"""patch EXPJOB (12/22): Approvals from a job page opens only that job's cards; moving an expense to another job is stamped (an older copy cannot
put it back) and goes to that job's PM. index.html + tools/pmfield2_tail.js. A second run says "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OPEN = ("W._gcInbox.open(); return; } } catch (e) { warn(e); }   /* patch APPRINBOX's one inbox (#inbox) when it is on this build */",
        "var jp = proj(pid); W._gcInbox.open('', jp ? { job: { pid: s(jp.id), name: s(jp.name), keys: [], ids: [] } } : null); return; } } catch (e) { warn(e); }   /* patch APPRINBOX's one inbox (#inbox); patch EXPJOB: only this job's */")
SET = [("(e&&e.id===expId) ? Object.assign({},e,{pid:(pid||''), _jobSetBy:'approval'}) : e; });",
        "(e&&e.id===expId) ? Object.assign({},e,{pid:(pid||''), _jobSetBy:'approval', updatedAt:new Date().toISOString()}) : e; });   /* patch EXPJOB: stamped */\n      var _nj=(crm.projects||[]).find(function(p){ return p && pid && p.id===pid; });"),
       ("Object.assign({},a,{jobId:(pid||''), matched:!!pid}) : a; });", "Object.assign({},a,{jobId:(pid||''), matched:!!pid, pm:((_nj&&_nj.pm)||a.pm||null), updatedAt:new Date().toISOString()}) : a; });")]
def patch(name, pairs):
    f = os.path.join(R, name); t = open(f, encoding='utf-8').read()
    if 'patch EXPJOB' in t: print(name + ': already patched'); return
    for a, b in pairs:
        assert t.count(a) == 1, (name, t.count(a), a[:70]); t = t.replace(a, b)
    open(f, 'w', encoding='utf-8').write(t); print(name + ': patched')
patch('index.html', [OPEN] + SET); patch('tools/pmfield2_tail.js', [OPEN])
