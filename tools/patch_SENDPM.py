# SENDPM (owner 12/1: "can you make a button for office employees to send leads to PMs from the CRM so that lead gets sent to GrayCo text to
# that PM or estimator, we need to track where our leads go, if the employee calls, makes appointments etc, we need links to the PM for the CRM
# for the lead/project, the Google ad good or bad link, and they need to put these appointments and calls in CRM from there"):
#   1. the Leads list rows: a 📤 button (the office / admins) next to the 📝 quick note — opens the lead with the Send-to-PM picker
#   2. the SENDPM block (tools/patch_SENDPM_block.html): 📤 Send to PM / estimator + 🧭 Lead trail on the lead page, the PM's phone page
#      (#sp=<id>), Leads → 🧭 Lead trail report. Server: texts.js ?sendpm (netlify/functions/_lib/sendpm.js)
# Usage: python3 tools/patch_SENDPM.py   (from the repo root; each anchor must occur exactly once)
import os
HERE = os.path.dirname(os.path.abspath(__file__))
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_SENDPM__' not in s, 'SENDPM is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1. the 📤 on each Leads list row
once("    + '<button type=\"button\" class=\"gclu-nb\" data-gclu-note=\"' + id + '\" title=\"Add a quick note\" aria-label=\"Add a quick note\">📝</button>'\n",
     "    + '<button type=\"button\" class=\"gclu-nb\" data-gclu-note=\"' + id + '\" title=\"Add a quick note\" aria-label=\"Add a quick note\">📝</button>'\n"
     "    + (function(){ try { return W._gcSendPm ? W._gcSendPm.rowBtn(l) : ''; } catch (e) { return ''; } })()   /* patch SENDPM: 📤 Send to PM / estimator (the office / admins) */\n")

# 2. the block, before the LEADMAKE block
blk = open(os.path.join(HERE, 'patch_SENDPM_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
once('<script id="gc-patch-leadmake">', blk + '<script id="gc-patch-leadmake">')

open(p, 'w', encoding='utf-8').write(s); print('SENDPM applied')
