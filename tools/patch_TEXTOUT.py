#!/usr/bin/env python3
r"""Idempotent patch TEXTOUT (owner 12/9): "Hourly employees can also text the Grayco text if they are clocking out in case they
go somewhere at 4 for us etc they can text and it will override what the CRM automatically detected so if they stop at 345 and
go somewhere and clock out at 5 it'll count until 5 if that's the case it marks exact time they say they are clocking out that
won't round up".

Server: netlify/functions/_lib/textclockout.js (called by missed-call.js for texts in) + autoclockout.js (never overrides it).
The page: 🕐 Timesheets — an entry clocked out by text shows a small "📱 clocked out by text" tag by its OUT time (what they
texted, when, and the auto clock-out / earlier time it replaced in its tooltip; "· edited" once the office changed it).
Nothing else in the page changes. Usage: python3 tools/patch_TEXTOUT.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_TEXTOUT__'

def once(s, old, new, what):
    n = s.count(old)
    assert n == 1, ('TEXTOUT anchor count != 1', what, n, old[:160])
    return s.replace(old, new)

PAGE = [
("""(r.manual?' · edited':'')+'</span>':'')+'</td>'   /* patch STAYIN */""",
 """(r.manual?' · edited':'')+'</span>':'')"""
 """+(r.outByText?' <span data-ts-text="1" title="'+('Clocked out by a text to the GrayCo number'+(r.outTextSaid?' (“'+r.outTextSaid+'”)':'')+(r.outTextAt?' at '+new Date(r.outTextAt).toLocaleString('en-US',{timeZone:'America/Chicago',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}):'')+' — the exact time they gave'+(r.autoOutWas?'; replaced the auto clock-out '+r.autoOutWas:(r.outBefore?'; replaced '+r.outBefore:''))+'. Edit to fix.').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')+'" style="background:#dcfce7;color:#166534;border:1px solid #22c55e;border-radius:5px;padding:1px 5px;font-size:10px;font-weight:700;white-space:nowrap;">📱 clocked out by text'+(r.manual?' · edited':'')+'</span>':'')"""
 """+'</td>'   /* patch STAYIN */ /* """ + MARK + """ TEXTOUT: 📱 clocked out by text */""",
 'Timesheets OUT cell'),
]

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('TEXTOUT: already patched'); sys.exit(0)
for o, n, what in PAGE:
    src = once(src, o, n, what)
open(path, 'w', encoding='utf-8').write(src)
print('TEXTOUT: patched (%d edits)' % len(PAGE))
