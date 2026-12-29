#!/usr/bin/env python3
"""patch AIWORK (owner 12/28: "I need to also put Claude or gpt chats etc into the performance reports" · "He does all commercial estimates that are
assigned to him. If they aren't assigned to him we do them so don't include those chat. Cross reference with what's assigned in CRM").

  python3 tools/patch_AIWORK.py [index.html]

The work is in its own files: aiwork-core.js (rules), aiwork.js (page), netlify/functions/aiwork.js + _lib/aiwork.js (server).
In index.html:
  1. the two files are loaded at the very end, after the last </script>;
  2. the lead page (LEADPAGE) keeps the box "➕ Add takeoff / AI work" in view, not behind More (word for word in tools/leadpage_block.js);
  3. the estimator's home and ☰ More (ROLEAPPS), the picks of the phone home, and ⋯ More of the estimate builder get the button;
  4. the bulk "what changed" pull of every computer skips the gc_aiwork_ rows (only this tool reads them).
A second run prints "already patched"."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')

def edit(p, reps):
    t = o = open(p, encoding='utf-8').read()
    for old, new in reps:
        if new in t: continue
        assert t.count(old) == 1, ('AIWORK find-string count != 1', os.path.basename(p), t.count(old), old[:90])
        t = t.replace(old, new)
    if t != o: open(p, 'w', encoding='utf-8').write(t)
    return t != o

LP = ("|| i === 'gcbf-lead' || i === 'gcpb-lead' ||", "|| i === 'gcbf-lead' || i === 'gcpb-lead' || i === 'gc-aiw-lead' /* patch AIWORK */ ||")
# the phone hides building tools by their words; "Takeoff" as a choice in this form is not one of them
PL = ("b.closest('.gc-pl-card,#gc-pl-3d')", "b.closest('.gc-pl-card,#gc-pl-3d,.gcaw-sh' /* patch AIWORK */)")
REPS = [LP, PL,
  ("&key=not.like.gc_skm_*' /* patch XACTSKETCH */;", "&key=not.like.gc_skm_*&key=not.like.gc_aiwork_*' /* patch XACTSKETCH · AIWORK */;"),
  ("  sendest:   { ic: '📤', l: 'Send estimate',", "  aiwork:    { ic: '📎', l: 'Add takeoff / AI work', show: function(){ return !!(W._gcAiWork && W._gcAiWork.can()); }, run: function(){ W._gcAiWork.open(); } },   /* patch AIWORK */\n  sendest:   { ic: '📤', l: 'Send estimate',"),
  ("est: ['appr', 'leads', 'estimates'], ins:", "est: ['aiwork', 'appr', 'leads', 'estimates'], ins:"),
  ("  est:    ['speak', 'sendest', 'newcust', 'bids', 'bidportal',", "  est:    ['speak', 'sendest', 'aiwork' /* patch AIWORK */, 'newcust', 'bids', 'bidportal',"),
  ("  est:    ['estimates', 'leads', 'appr', 'msgs', 'todo', 'search'],", "  est:    ['aiwork', 'estimates', 'leads', 'appr', 'msgs', 'todo', 'search'],"),
  ("est: ['photo', 'addjob', 'est', 'visit', 'bids', 'leads'],", "est: ['photo', 'addjob', 'est', 'aiwork' /* patch AIWORK */, 'visit', 'bids', 'leads'],"),
  ("'punch', 'speak', 'sendest', 'newcust', 'money',", "'punch', 'speak', 'sendest', 'aiwork', 'newcust', 'money',"),
  ("    ['🔗 Link / create the job', function(){ linkJob().then(", "    ['➕ Add takeoff / AI work', function(){ if (W._gcAiWork) W._gcAiWork.open(noteOf()); }],   /* patch AIWORK */\n    ['🔗 Link / create the job', function(){ linkJob().then("),
]
TAGS = '<script src="aiwork-core.js"></script>   <!-- patch AIWORK: the rules, shared with netlify/functions/_lib/aiwork.js -->\n<script src="aiwork.js" id="gc-patch-aiwork"></script>   <!-- patch AIWORK: ➕ Add takeoff / AI work · 📂 Bring in my past chats -->\n'
ch = edit(path, REPS)
t = open(path, encoding='utf-8').read()
if 'id="gc-patch-aiwork"' not in t:
    i = t.rindex('</script>') + len('</script>'); t = t if t[i:i + 1] == '\n' else t[:i] + '\n' + t[i:]
    t = t[:i + 1] + TAGS + t[i + 1:]; open(path, 'w', encoding='utf-8').write(t); ch = True
if os.path.exists(os.path.join(HERE, 'leadpage_block.js')): ch = edit(os.path.join(HERE, 'leadpage_block.js'), [LP]) or ch
if os.path.exists(os.path.join(HERE, 'phonelight.js')): ch = edit(os.path.join(HERE, 'phonelight.js'), [PL]) or ch
print('patched' if ch else 'already patched')
