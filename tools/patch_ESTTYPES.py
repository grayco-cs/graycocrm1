#!/usr/bin/env python3
"""patch ESTTYPES — estimate JOB TYPES in the 📐 Estimate Builder (owner 12/9).

  python3 tools/patch_ESTTYPES.py [index.html]

The page code is tools/esttypes_tail.js, added once at the end of index.html as <script id="gc-patch-esttypes">.
A few small hooks go into the builder's own code (each anchor must occur exactly once):
  • the Job type select gets Roofing and New construction (the old values Residential / Commercial / Insurance stay the same),
  • _gcJobTypeOf maps roof / new-construction jobs, a new estimate's type also comes from the lead, and the job's category,
  • a new estimate of a non-commercial type prices to its type's target margin (window._gcEstTypes.multFor / autoMargin),
  • the commercial "$500k or less" default follows the owner's commercial target (25 % unless changed),
  • the AI estimate's system prompt gets the type's own guidance (commercial unchanged).
A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
tail = open(os.path.join(HERE, 'esttypes_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
MARK = '__GC_PATCH_ESTTYPES__'
assert MARK in tail
OPEN = '<script id="gc-patch-esttypes">\n'
if MARK in src:
    assert src.count(OPEN) == 1, 'the ESTTYPES script'
    a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
    if src[a:b] == tail:
        print('already patched')
        sys.exit(0)
    src = src[:a] + tail + src[b:]   # a newer tools/esttypes_tail.js (the hooks below are already in)
    open(path, 'w', encoding='utf-8').write(src)
    print('ESTTYPES updated')
    sys.exit(0)

EDITS = [
    # 1. the Job type select: two more types (stored values unchanged)
    ('<select id="ej-type" onchange="window._gcSetJobType&&window._gcSetJobType(this.value,true)"><option>Residential</option><option>Commercial</option><option>Insurance</option></select>',
     '<select id="ej-type" onchange="window._gcSetJobType&&window._gcSetJobType(this.value,true)"><option value="Residential">Residential (remodel / repair)</option><option value="Commercial">Commercial</option><option value="Insurance">Insurance restoration</option><option value="Roofing">Roofing</option><option value="New construction">New construction</option></select>'),
    # 2. job / lead words -> type (commercial first, exactly as before)
    ("function _gcJobTypeOf(t){t=String(t||'');return /commercial|industrial/i.test(t)?'Commercial':/insur|water|fire|claim|restor/i.test(t)?'Insurance':t?'Residential':'';}",
     "function _gcJobTypeOf(t){t=String(t||'');return /commercial|industrial/i.test(t)?'Commercial':/insur|water|fire|claim|restor/i.test(t)?'Insurance':/\\broof|re-?roof|shingle/i.test(t)?'Roofing':/new construction|new build|new home/i.test(t)?'New construction':t?'Residential':'';}   /* patch ESTTYPES */"),
    # 3. a new estimate prices to its type's target
    ("var want=v==='Commercial'?_gcComMult():'mat';",
     "var want=v==='Commercial'?_gcComMult():(window._gcEstTypes?window._gcEstTypes.multFor(v):'mat');   /* patch ESTTYPES */"),
    # 4. the rule line names the type
    ("label:t==='Insurance'?'Insurance':'Residential'}",
     "label:(window._gcEstTypes?window._gcEstTypes.short(t):(t==='Insurance'?'Insurance':'Residential'))}"),
    # 5. the type from the job (type, else its category) or, with no job, the lead
    ("_gcJobTypeOf(p.type)):'';if(t){",
     "_gcJobTypeOf(p.type||p.jobType||p.category)):'';if(!t&&window._gcEstTypes){try{t=window._gcEstTypes.fromLead();}catch(_le){}}if(t){"),
    # 6. the badge shows the type's target
    ("try{_gcLargeHint(b);}catch(_e){}}",
     "try{_gcLargeHint(b);}catch(_e){}try{window._gcEstTypes&&window._gcEstTypes.badge(b);}catch(_e){}}"),
    # 7. new non-commercial estimates move to their target (commercial keeps patch MARGIN500's own rule)
    ("function renderSummary(){try{try{_gcAutoComMargin();}catch(_e){}",
     "function renderSummary(){try{try{_gcAutoComMargin();}catch(_e){}try{window._gcEstTypes&&window._gcEstTypes.autoMargin();}catch(_e){}"),
    # 8. the commercial "untouched default" follows the commercial target (25 % unless the owner changes it)
    ("var small=_gcMultOfPct(25),",
     "var small=_gcMultOfPct(Math.round(window._gcDefaultMargin('Commercial',0)*1000)/10),"),
    # 9. AI estimate: the type's guidance (commercial unchanged)
    ("        system:systemPrompt,",
     "        system:(window._gcEstTypes?window._gcEstTypes.aiSystem(systemPrompt):systemPrompt),"),
]
for a, b in EDITS:
    assert src.count(a) == 1, ('anchor', src.count(a), a[:90])
    src = src.replace(a, b)
src = src.rstrip('\n') + '\n' + OPEN + tail + '\n</script>\n'
open(path, 'w', encoding='utf-8').write(src)
print('ESTTYPES ok')
