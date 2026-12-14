#!/usr/bin/env python3
# STAGESYNC (owner 12/14: a commercial job at 90 % showed "Scheduled / mobilizing — now" in the customer portal — "shouldn't this
# update to active when it's active or over 0% in CRM too").
#  · loads /stagesync-core.js (THE stage rule — netlify/functions/portal.js requires the same file) and /stagesync.js (the CRM side:
#    the progress % moves the portal stage at once, saved + logged on the job, nothing sent)
#  · SYNC-A: portalStage / portalStagePct / stageSync / stageLog / billGrace are person-edit fields
#  · owner add-on: 1-day grace before progress-triggered billing (stagesync.js; 📈 Update Progress says so)
#  · a person's stage pick ("Stage the customer sees" on the 🏠 Portal card and in ✏️ Edit portal) is saved with the progress at
#    that moment (it wins until the progress changes); "Automatic" reads "Automatic — now: <stage>"
# Idempotent: every anchor asserted once; prints "already patched" the second time.
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
s = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_STAGESYNC__'
if MARK in s:
    print('already patched'); sys.exit(0)
def sub(a, b):
    global s
    assert s.count(a) == 1, (a[:80], s.count(a)); s = s.replace(a, b)

# 1. SYNC-A: the stage fields are a person's edit (the newest person edit wins over another device's whole-job copy)
sub("""'contractStatus', 'contractSignedBy', 'contractSignedVia', 'paperSigned', 'contractSignUndone', 'contractSignUndoneAt', 'contractSignUndoneLog'];""",
    """'contractStatus', 'contractSignedBy', 'contractSignedVia', 'paperSigned', 'contractSignUndone', 'contractSignUndoneAt', 'contractSignUndoneLog',
          /* patch STAGESYNC: the portal stage — a person's pick (+ the progress then), the stage at the last progress move, its log */
          'portalStage', 'portalStagePct', 'stageSync', 'stageLog', 'billGrace'];""")

# 1b. 📈 Update Progress: its own line says the billing waits a day (owner add-on: 1-day grace before progress billing)
sub("""(newPct>pct?' Next draw invoice drafted for the office.':'')""",
    """(newPct>pct?((window.GCStageSyncCRM&&window.GCStageSyncCRM.graceLine(window.GCStageSyncCRM.graceOf(j.id)))?' Billing waits 1 day: '+window.GCStageSyncCRM.graceLine(window.GCStageSyncCRM.graceOf(j.id))+' (Undo / Send now / Hold on the job).':' Next draw invoice drafted for the office.'):'')""")

# 1c. the legacy progress-billing timer (schedule milestone passed + % reached) waits out a job's 1-day grace too
sub("""return;   /* INVLINK-D1: a past job is billed in QuickBooks only */""",
    """return;   /* INVLINK-D1: a past job is billed in QuickBooks only */
    if (window.GCStageSyncCRM && window.GCStageSyncCRM.graceHeld(p.id)) return;   /* patch STAGESYNC: the 1-day grace after a progress jump */""")

# 2. the 🏠 Portal card: the pick carries the progress now; "Automatic — now: …"
sub("""if (q === 'stage') saveProject(pid, function(x){ x.portalStage = t.value === 'auto' ? '' : Number(t.value); })""",
    """if (q === 'stage') saveProject(pid, function(x){ x.portalStage = t.value === 'auto' ? '' : Number(t.value); try { if (window.GCStageSyncCRM) Object.assign(x, window.GCStageSyncCRM.pick(x, x.portalStage)); } catch (e) {} /* patch STAGESYNC */ })""")
sub("""(stage === 'auto' ? ' selected' : '') + '>Automatic</option>'""",
    """(stage === 'auto' ? ' selected' : '') + '>Automatic' + (window.GCStageSyncCRM ? ' ' + esc(window.GCStageSyncCRM.autoLabel(p)) : '') + '</option>'""")

# 3. ✏️ Edit portal → 📝 Project details: the same
sub("""if (stg !== curSt) { patch.portalStage = stg === 'auto' ? '' : Number(stg); """,
    """if (stg !== curSt) { patch.portalStage = stg === 'auto' ? '' : Number(stg); try { if (window.GCStageSyncCRM) Object.assign(patch, window.GCStageSyncCRM.pick(p, patch.portalStage)); } catch (e) {} /* patch STAGESYNC */ """)
sub("""(st === 'auto' ? ' selected' : '') + '>Automatic (from the job)</option>'""",
    """(st === 'auto' ? ' selected' : '') + '>Automatic (from the job)' + (window.GCStageSyncCRM ? ' ' + esc(window.GCStageSyncCRM.autoLabel(p)) : '') + '</option>'""")

# 4. the rule + the CRM side, after every block (the progress writer and its other wrappers are already there)
s = s.rstrip('\n') + """
<!-- __GC_PATCH_STAGESYNC__: the progress % moves the customer portal's stage — ONE rule with the portal (netlify/functions/portal.js) -->
<script src="stagesync-core.js"></script>
<script src="stagesync.js"></script>
"""
open(path, 'w', encoding='utf-8').write(s)
print('patched')
