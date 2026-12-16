#!/usr/bin/env python3
"""patch DELCASCADE — a deleted lead or job comes off the bid site and the portals (archived, never purged; nothing sent).
usage: python3 tools/patch_DELCASCADE.py [index.html]      (in place; idempotent: a second run says "already patched")
Owner 12/16 (Leads, 🗑 on a lead that is "On Portal"): "if I delete a job from here that's also on my portal, or from projects and
it's on my portal, make sure it deletes from the whole system including the bid site and portals."
  1. Leads list 🗑: the lead delete asks for the cascade ({ cascade: true }); its in-page box says it also comes off the bid site
  2. the selection's "Delete N leads?" box says the same (the cascade runs from tools/delcascade_tail.js, which wraps _gcLDEL.ask)
  3. Projects 🗑 "Delete this job?" box: it also comes off the bid site and the customer portal; restore with 💎 → Recover jobs
  4. tools/delcascade_tail.js after the last </script> (bid-hub op delcascade; portal.js / portal-access.js hide a deleted / archived job)
The Leads hub's word-for-word copy (tools/leadsui_hub.js) gets the same text changes (1)."""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(path, encoding='utf-8').read()
if '__GC_DELCASCADE__' in t:
    print('already patched (DELCASCADE) — nothing changed'); sys.exit(0)

LEAD_OLD = "'<div class=\"w\">It is removed on every computer. Undo is offered for 5 seconds; after that an admin can bring it back from “Recently deleted” (30 days).</div>'"
LEAD_NEW = "'<div class=\"w\">It also comes off the bid site and the customer portal. Undo is offered for 5 seconds; after that an admin can restore it from “Recently deleted” (30 days) — its bid posting comes back with it.</div>'"
CALL_OLD = "return W._gcLDEL.remove([id], { silent: true });"
CALL_NEW = "return W._gcLDEL.remove([id], { silent: true, cascade: true });   /* patch DELCASCADE: + off the bid site */"
EDITS_HUB = [(LEAD_OLD, LEAD_NEW), (CALL_OLD, CALL_NEW)]
EDITS = EDITS_HUB + [
    ("' for 30 days from “Recently deleted”.</div>'",
     "' for 30 days from “Recently deleted”. ' + (one ? 'It also comes' : 'They also come') + ' off the bid site and the customer portal (and come back on restore).</div>'"),
    ("'<div style=\"font-size:12px;color:#7f1d1d;margin-bottom:14px\">It is removed for good on every computer.</div>'",
     "'<div style=\"font-size:12px;color:#7f1d1d;margin-bottom:14px\">It also comes off the bid site and the customer portal. You can restore it with 💎 → Recover jobs; its bid posting and portal come back with it.</div>'"),
]

def apply(txt, edits, name):
    for a, b in edits:
        c = txt.count(a)
        assert c == 1, (name, c, a[:90])
        txt = txt.replace(a, b)
    return txt

t = apply(t, EDITS, 'index.html')
tail = open(os.path.join(here, 'delcascade_tail.js'), encoding='utf-8').read().rstrip('\n')
assert tail.startswith('<script>') and tail.endswith('</script>') and tail.count('</script>') == 1
i = t.rfind('</script>'); assert i > 0
i += len('</script>')
t = t[:i] + '\n' + tail + t[i:]
open(path, 'w', encoding='utf-8').write(t)

# the Leads hub's copy (tools/leadsui_hub.js), when this is the repo's own index.html
hub = os.path.join(here, 'leadsui_hub.js')
if os.path.abspath(path) == os.path.abspath(os.path.join(here, '..', 'index.html')) and os.path.exists(hub):
    h = open(hub, encoding='utf-8').read()
    if CALL_NEW not in h:
        open(hub, 'w', encoding='utf-8').write(apply(h, EDITS_HUB, 'leadsui_hub.js'))
print('patched (DELCASCADE)')
