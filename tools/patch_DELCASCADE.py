#!/usr/bin/env python3
"""patch DELCASCADE — a deleted lead or job comes off the bid site and the portals (archived, never purged; nothing sent).
usage: python3 tools/patch_DELCASCADE.py [index.html]      (in place; idempotent: a second run says "already patched")
Owner 12/16 (Leads, 🗑 on a lead that is "On Portal"): "if I delete a job from here that's also on my portal, or from projects and
it's on my portal, make sure it deletes from the whole system including the bid site and portals."
  1. Leads list 🗑: the lead delete asks for the cascade ({ cascade: true }); its in-page box says it also comes off the bid site
  2. the selection's "Delete N leads?" box says the same (the cascade runs from tools/delcascade_tail.js, which wraps _gcLDEL.ask)
  3. Projects 🗑 "Delete this job?" box: it also comes off the bid site and the customer portal; restore with 💎 → Recover jobs
  4. tools/delcascade_tail.js right after the lead-delete block (_gcLDEL), so a lead deleted while the rest of the page is still
     loading (it takes many seconds) still comes off the bid site; it was after the last </script>, which runs last of all, and a
     page that has it there is moved (bid-hub op delcascade; portal.js / portal-access.js hide a deleted / archived job)
The Leads hub's word-for-word copy (tools/leadsui_hub.js) gets the same text changes (1)."""
import sys, os, re
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(path, encoding='utf-8').read()
tail = open(os.path.join(here, 'delcascade_tail.js'), encoding='utf-8').read().rstrip('\n')
assert tail.startswith('<script>') and tail.endswith('</script>') and tail.count('</script>') == 1
# the anchor: the end of the lead-delete block (window._gcLDEL)
m = list(re.finditer(r"Recently deleted\): _gcLDEL\.'\); \} catch \(e\) \{\}\n\}\)\(\);\n\s*</script>\n", t))
assert len(m) == 1, ('DELCASCADE anchor (end of the _gcLDEL block)', len(m))
AT = m[0].end()

def place(txt):
    mm = list(re.finditer(r"Recently deleted\): _gcLDEL\.'\); \} catch \(e\) \{\}\n\}\)\(\);\n\s*</script>\n", txt))
    assert len(mm) == 1
    k = mm[0].end()
    return txt[:k] + tail + '\n' + txt[k:]

if '__GC_DELCASCADE__' in t:
    if t[AT:AT + len(tail)] == tail and t.count('__GC_DELCASCADE__') == tail.count('__GC_DELCASCADE__'):
        print('already patched (DELCASCADE) — nothing changed'); sys.exit(0)
    # an older placement (after the last </script>) or an older copy of the block: take it out, put the current one after _gcLDEL
    j = t.index('if (W.__GC_DELCASCADE__) return;')
    a = t.rfind('<script>', 0, j); b = t.index('</script>', j) + len('</script>')
    assert a > 0 and 'patch DELCASCADE' in t[a:j]
    if t[a - 1] == '\n': a -= 1
    t = place(t[:a] + t[b:])
    assert t.count('if (W.__GC_DELCASCADE__) return;') == 1
    open(path, 'w', encoding='utf-8').write(t)
    print('patched (DELCASCADE) — the block moved to right after the lead delete (_gcLDEL)'); sys.exit(0)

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
t = place(t)
open(path, 'w', encoding='utf-8').write(t)

# the Leads hub's copy (tools/leadsui_hub.js), when this is the repo's own index.html
hub = os.path.join(here, 'leadsui_hub.js')
if os.path.abspath(path) == os.path.abspath(os.path.join(here, '..', 'index.html')) and os.path.exists(hub):
    h = open(hub, encoding='utf-8').read()
    if CALL_NEW not in h:
        open(hub, 'w', encoding='utf-8').write(apply(h, EDITS_HUB, 'leadsui_hub.js'))
print('patched (DELCASCADE)')
