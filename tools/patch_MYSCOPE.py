#!/usr/bin/env python3
"""Idempotent patch MYSCOPE: "my work only" (owner 12/8: "Estimator shouldn't get messages for other people's jobs; he should only get
his jobs he's bidding on, that's it. Everyone's pages need to be specific for their business, not everyone's.").

Hide on screen (the server lock is a later project). By position (GC.position, patch POSACCESS), never by a name.
1. ◈ Leads (patch LROLEVIEW's scopeForLabel): an Estimator sees the bids assigned to him — only the Senior Estimator seat (the lead role
   every commercial bid routes to) sees every bid; an insurance PM sees his own leads unless he holds the Senior Insurance PM seat;
   the Mitigation profile keeps the insurance / restoration leads (as _lib/lead-roles.js scopeFor).
2. 💬 Messages (patch RP): an Estimator / field person sees the conversations of their own jobs only (a PM: as before).
3. tools/myscope.js (copied into index.html; run again to refresh it): window._gcMyScope — 📐 Estimates filtered to their own work,
   📅 Schedule (estimators) to their jobs' items.
Usage: python3 tools/patch_MYSCOPE.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
JS = open(os.path.join(here, 'myscope.js'), encoding='utf-8').read().rstrip('\n')
assert '__GC_PATCH_MYSCOPE__' in JS and '</script' not in JS
changed = False

def edit(old, new, name):
    global src, changed
    if new in src:
        return
    assert src.count(old) == 1, 'MYSCOPE anchor: ' + name
    src = src.replace(old, new); changed = True

# 1. leads: the estimator / insurance scopes
OLD1 = """  if (/estimat/.test(x)) return { kind: 'bids', why: 'estimator' };
  if (/insur|mitig/.test(x)) return { kind: 'insurance', why: 'insurance profile' };
  if (/roof/.test(x)) return { kind: 'roofing', why: 'roofing profile' };
  var R = W._gcLeadRoles || {}, is = function(h){ return !!h && ((email && low(h.email) === low(email)) || (name && low(h.name) === low(name))); };
"""
NEW1 = """  var R = W._gcLeadRoles || {}, is = function(h){ return !!h && ((email && low(h.email) === low(email)) || (name && low(h.name) === low(name))); };
  /* patch MYSCOPE (owner 12/8: "he should only get his jobs he's bidding on"): every Estimator — the Senior Estimator seat too — the
     bids assigned to him (a held / unassigned bid is for the owners / office to assign). An insurance PM — his own leads unless he holds the Senior
     Insurance PM seat. The Mitigation profile keeps the insurance / restoration leads. (_lib/lead-roles.js scopeFor: the same.) */
  if (/estimat/.test(x)) return { kind: 'mine', why: 'estimator — assigned to me' };
  if (/mitig/.test(x)) return { kind: 'insurance', why: 'mitigation profile' };
  if (/insur/.test(x)) { try { if (R.holder && is(R.holder('insurance'))) return { kind: 'insurance', why: 'Senior Insurance PM' }; } catch (e) {} return { kind: 'mine', why: 'insurance PM — assigned to me' }; }
  if (/roof/.test(x)) return { kind: 'roofing', why: 'roofing profile' };
"""
if '__GC_PATCH_PMOWNWORK__' not in src: edit(OLD1, NEW1, 'leads scopeForLabel')   # patch PMOWNWORK (12/22) took the Senior seats out of it

# 2. 💬 Messages: an Estimator / field person — their own jobs
OLD2 = "  if (role === 'Project Manager') list = list.filter(samePM);\n"
NEW2 = OLD2 + "  else { try { if (W._gcMyScope && W._gcMyScope.on()) list = W._gcMyScope.jobs(list); } catch (e) {} }   /* patch MYSCOPE: an Estimator / field person — their own jobs' conversations */\n"
edit(OLD2, NEW2, 'RP messages')

# 3. the block
OPEN = '<script id="gc-patch-myscope">\n'
if OPEN in src:
    i = src.index(OPEN) + len(OPEN); j = src.index('</script>', i)
    if src[i:j].rstrip('\n') != JS:
        src = src[:i] + JS + '\n' + src[j:]; changed = True
else:
    src = src.rstrip('\n') + '\n' + OPEN + JS + '\n</script>\n'; changed = True

if changed:
    open(path, 'w', encoding='utf-8').write(src); print('MYSCOPE: patched')
else:
    print('MYSCOPE: already patched')
