#!/usr/bin/env python3
"""patch LEJOBS (owner 12/9, iPhone screenshot): GrayCo Field's 🧾 Log Expense — the Job drop-down offered one job.
  Root cause: the screen built its Job list ONCE from window._crm.projects as it was the moment it opened (no role, status
  or deleted rule, name-only labels, storage order). A phone that opened it before the company's job list was in got an
  empty / partial list that was never filled in; the only job left was the one patch POGUARD's PO box adds when a PO is
  picked ("PO L705 · <a job named after a person>").
  Now (tools/lejobs.js → <script id="gc-patch-lejobs">, window._gcLeJobs):
    · every active, in-progress, on-hold and pipeline job — never deleted / archived / lost / cancelled / complete.
    · Owners / admins / office: all of them, posted directly. PMs / estimators: "Your jobs" (posted directly), then
      "Other jobs (needs approval)": saved as pending on the existing expense approval list for that job's PM (no PM: the
      office), "Sent to <PM> / office for approval"; approved → on the job; not approved → kept, the poster sees it.
      Everyone else: their jobs by the existing role scope (_gcProjScope) + crew / schedule.
    · active first, then most recently updated; label "PO L705 · <job> — <customer>" (never a person's name alone).
    · drawn again from the current job list whenever the drop-down is touched and the jobs changed.
    · ＋ New project…, the PO box (picking a job fills it) and saving are otherwise unchanged.

  python3 tools/patch_LEJOBS.py [index.html]

Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch LEJOBS */'
if MARK in src:
    print('already patched')
    sys.exit(0)
JS = open(os.path.join(HERE, 'lejobs.js'), encoding='utf-8').read()
assert '</script>' not in JS


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:160])
    src = src.replace(old, new)


# 1. the Job options: the people / status / order / label rules (window._gcLeJobs), the old list only if that is missing
rep("""    var projects=((window._crm&&window._crm.projects)||[]);
    var ov=document.createElement('div');
    ov.id='_gcLogExpOv';
    ov.style.cssText='position:fixed;inset:0;z-index:100085;background:rgba(6,12,20,.94);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:Inter,Arial,sans-serif';
    var jobOpts = ['<option value="">-- pick a job --</option>'].concat(projects.map(function(p){
      return '<option value="'+p.id+'"'+(job&&job.id===p.id?' selected':'')+'>'+String(p.name||'').replace(/</g,'&lt;')+'</option>';
    })).join('');""",
    """    var projects=((window._crm&&window._crm.projects)||[]);
    var ov=document.createElement('div');
    ov.id='_gcLogExpOv';
    ov.style.cssText='position:fixed;inset:0;z-index:100085;background:rgba(6,12,20,.94);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:Inter,Arial,sans-serif';
    var jobOpts = window._gcLeJobs ? '<option value="">-- pick a job --</option>'+window._gcLeJobs.options(job&&job.id) : ['<option value="">-- pick a job --</option>'].concat(projects.map(function(p){   """ + MARK + """
      return '<option value="'+p.id+'"'+(job&&job.id===p.id?' selected':'')+'>'+String(p.name||'').replace(/</g,'&lt;')+'</option>';
    })).join('');""")

# 2. the drop-down is drawn again from the current job list when touched (a list that came in after the screen opened)
rep("""    document.body.appendChild(ov);
    ov.querySelector('#_leX').onclick=function(){ ov.remove(); };
    ov.addEventListener('click',function(e){ if(e.target===ov) ov.remove(); });

    var photoData=null, photoFile=null;
    ov.querySelector('#_lePhoto').onchange=function(){""",
    """    document.body.appendChild(ov);
    try{ if(window._gcLeJobs) window._gcLeJobs.wire(ov.querySelector('#_leJob')); }catch(e){}   /* patch LEJOBS: fresh on every touch */
    ov.querySelector('#_leX').onclick=function(){ ov.remove(); };
    ov.addEventListener('click',function(e){ if(e.target===ov) ov.remove(); });

    var photoData=null, photoFile=null;
    ov.querySelector('#_lePhoto').onchange=function(){""")

# 3. Save: a PM / estimator's receipt on a job that is not theirs waits for that job's PM / the office (the existing expense
#    approval list); everything else is saved exactly as before
rep("""status:'approved', date:date, source:'field', at:new Date().toISOString() };
      try{
""",
    """status:'approved', date:date, source:'field', at:new Date().toISOString() };
      var _lej=null; try{ if(window._gcLeJobs) _lej=window._gcLeJobs.beforeSave(exp); }catch(e){}   /* patch LEJOBS: not their job -> waits for approval */
      try{
""")
rep("""        msg.textContent='\\u2705 Saved $'+price.toFixed(2)+' to this job'+(photoData?' with receipt photo':'')+'.';
        setTimeout(function(){ ov.remove(); }, 1100);
""",
    """        msg.textContent='\\u2705 Saved $'+price.toFixed(2)+' to this job'+(photoData?' with receipt photo':'')+'.';
        if(_lej){ try{ window._gcLeJobs.afterSave(exp, ov); }catch(e){} setTimeout(function(){ ov.remove(); }, 4000); }   /* patch LEJOBS: "Sent to <PM> / office for approval" */
        else setTimeout(function(){ ov.remove(); }, 1100);
""")

# 4. window._gcLeJobs, right after GrayCo Field's Log Expense
rep("""  console.log('[GC] Field Log Expense ready: _gcFieldLogExpense(job)');
})();
</script><script>
/* ===== SEED MONTHLY OVERHEAD BASELINE""",
    """  console.log('[GC] Field Log Expense ready: _gcFieldLogExpense(job)');
})();
</script>
<script id="gc-patch-lejobs">
""" + JS + """</script><script>
/* ===== SEED MONTHLY OVERHEAD BASELINE""")

open(path, 'w', encoding='utf-8').write(src)
print('patched LEJOBS')
