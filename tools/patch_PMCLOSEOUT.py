#!/usr/bin/env python3
"""patch PMCLOSEOUT — owner 12/14: "PMs don't get paid until the job is closed out by them manually."
  · the job's Punch & Closeout tab gets the closeout card (<span data-pmco-pid>): the job's stage, the checklist (money, papers, punch),
    ✅ Complete (the job's PM, an admin or the office — only the PM's own press / ✅ Confirm my closeout makes it Complete),
    Admin "PM closeout waived" for a PM who is no longer active (logged), 📨 Ask the PM to close out
  · every jobs-list save goes through the core's guardSave (nothing else sets a job Complete) — in /pmcloseout.js
  · Run Payroll's commission line shows "⏳ Waiting on PM closeout" entries as text (not as pay)
Refreshes /payreview-core.js from netlify/functions/_lib/payreview.js and loads /pmcloseout.js after contractadmin.js.
Idempotent: marker id="gc-patch-pmcloseout"; prints "already patched" on rerun (the core copy is refreshed).
Usage: python3 tools/patch_PMCLOSEOUT.py [index.html]"""
import os, sys, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
out_dir = os.path.dirname(os.path.abspath(path))
shutil.copyfile(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payreview.js'), os.path.join(out_dir, 'payreview-core.js'))
if os.path.abspath(out_dir) != os.path.abspath(ROOT):
    shutil.copyfile(os.path.join(ROOT, 'pmcloseout.js'), os.path.join(out_dir, 'pmcloseout.js'))
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-pmcloseout"'
if MARK in src:
    print('already patched'); sys.exit(0)
def once(a, b):
    global src
    n = src.count(a)
    assert n == 1, 'anchor found %d times: %r' % (n, a[:100])
    src = src.replace(a, b)
# 1 · the closeout card's place on the job's Punch & Closeout tab (filled by pmcloseout.js)
once('children:"\\uD83D\\uDCE6 Generate Closing Docs"})]}),H==="punch"',
     'children:"\\uD83D\\uDCE6 Generate Closing Docs"}),e.jsx("span",{"data-pmco-pid":j.id,style:{width:"100%"}})/* patch PMCLOSEOUT */]}),H==="punch"')
# 2 · Run Payroll: a "waiting on PM closeout" entry is text, not pay
once("detail = c.detail.map(function(d){ return (d.job||'job')+' '+money(d.commission||0); }).join(' · ');",
     "detail = c.detail.map(function(d){ return d.waitingPm ? (d.job||'') : (d.job||'job')+' '+money(d.commission||0); }).join(' · ');   /* patch PMCLOSEOUT */")
once("""        T('Commission', detail || 'From payments collected '+from+' to '+to, comm);
      }""", """        T('Commission', detail || 'From payments collected '+from+' to '+to, comm);
      } else if(detail && detail.indexOf('Waiting on PM closeout')>=0){ T('Commission', detail, 0); }   /* patch PMCLOSEOUT: shown, not paid */""")
# 3 · load the page part
ANCHOR = '<script src="contractadmin.js" id="gc-patch-contractadmin"></script>'
i = src.index(ANCHOR); eol = src.find('\n', i); eol = len(src) if eol < 0 else eol
src = src[:eol] + '\n<script src="pmcloseout.js" ' + MARK + '></script>   <!-- PMCLOSEOUT (owner 12/14): the PM\'s own closeout makes a job Complete and releases the PM\'s job pay -->' + src[eol:]
open(path, 'w', encoding='utf-8').write(src)
print('patched PMCLOSEOUT')
