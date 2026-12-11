#!/usr/bin/env python3
"""patch COIREQ (owner 12/11):
  1. "have an auto request for COI to our insurance email … the COI request needs the company we are sending it for, to send to our
     insurance lady" · "the request creates an auto e-mail for the project … all info in there" · "be able to edit the e-mail and
     approve it before it sends" · "when they send it back in our e-mail make sure it gets put into that job's documents".
     🛡 Request a COI on a lead (+ each GC it is bid to), a customer / GC company (👤 Customer window), a job (top button row) and a
     bid-site job (✅ Requirements); ⚙ Admin settings → 🛡 Insurance (the agent's e-mail — a setting, admins — and the 🛡 COI requests
     list, Open / Received / Archived, plus "COI from our agent — pick the job"). The server side is
     netlify/functions/coi-request.js + _lib/coireq.js; the agent's reply is read in bid-inbox.js processEvent.
  2. "In the CRM when I request W-9 make sure it comes back with that day's date": the CRM's filled W-9 (patch W9AUTO) is already
     dated by the server the day it goes out; the old Company Documents panel's own stored upload ("View stored copy") now opens as
     a dated COPY (America/Chicago, page 1's Date line; never the stored original).
The page block is tools/coireq_block.html. Idempotent: a re-run prints "already patched".
  python3 tools/patch_COIREQ.py [index.html]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_COIREQ__'
if MARK in src:
    print('already patched'); sys.exit(0)
block = open(os.path.join(HERE, 'coireq_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
assert block.count(MARK) == 3, ('block marker', block.count(MARK))

EDITS = [
  # the page block, right before patch OWNERDEC's (after W9AUTO and the old Company Documents panel)
  ('<script id="gc-patch-ownerdec">', block + '<script id="gc-patch-ownerdec">'),
  # the lead window: next to "📄 Send GrayCo W-9"
  ("    + (c.email && W._gcW9 ? W._gcW9.leadButton(l, c) : '')   /* patch W9AUTO */\n",
   "    + (c.email && W._gcW9 ? W._gcW9.leadButton(l, c) : '')   /* patch W9AUTO */\n"
   "    + (W._gcCoiReq ? W._gcCoiReq.leadButton(l, c) : '')   /* patch COIREQ: 🛡 Request a COI (+ the \"asked for a COI\" card) */\n"),
  # each GC the lead is bid to (patch BIDGCS)
  ("(g.boards.length ? ' <span class=\"bgc-src\">' + esc(g.boards.join(' · ')) + '</span>' : '') + '</div>'",
   "(g.boards.length ? ' <span class=\"bgc-src\">' + esc(g.boards.join(' · ')) + '</span>' : '') + (W._gcCoiReq ? W._gcCoiReq.gcBtn(l, g.name) : '') + '</div>'"),
  # the 👤 Customer window (customers and GC companies)
  ("'<button class=\"gcd1-btn o\" data-a=\"newjob\">🚀 New job</button><button class=\"gcd1-btn\" data-a=\"newlead\">➕ New lead</button>' +",
   "'<button class=\"gcd1-btn o\" data-a=\"newjob\">🚀 New job</button><button class=\"gcd1-btn\" data-a=\"newlead\">➕ New lead</button>' +\n"
   "    (W._gcCoiReq ? W._gcCoiReq.custButton(c, x) : '') +   /* patch COIREQ */"),
  # the job page's top button row (patch BPBTNS topRow — the existing paint, no new loop)
  ("  if (ar && (ar.parentNode !== row || up.nextSibling !== ar)) row.insertBefore(ar, up.nextSibling); }\n}\nfunction fileById(pid, id){",
   "  if (ar && (ar.parentNode !== row || up.nextSibling !== ar)) row.insertBefore(ar, up.nextSibling); }\n"
   "  if (W._gcCoiReq) W._gcCoiReq.jobTop(row, pid);   /* patch COIREQ: 🛡 Request a COI at the end of the row */\n}\nfunction fileById(pid, id){"),
  # the bid-site job's ✅ Requirements (COI limits row)
  ("inp('rq_coiAuto', rq.coiAuto, 'Auto $1M', 'text', '110px') + '</div>'",
   "inp('rq_coiAuto', rq.coiAuto, 'Auto $1M', 'text', '110px') + '</div>' + (W._gcCoiReq ? W._gcCoiReq.bidBtn(j) : '')   /* patch COIREQ */"),
  # ⚙ Admin settings → 🛡 Insurance
  ("  { id: 'jobs', ic: '🏗', t: 'Jobs, estimating & documents'",
   "  { id: 'insurance', ic: '🛡', t: 'Insurance', d: 'Our insurance agent’s e-mail and the COI requests sent to them', rows: [], count: function(){ return 'COI requests'; },   /* patch COIREQ */\n"
   "    render: function(box){ if (W._gcCoiReq) W._gcCoiReq.adminRender(box); else box.textContent = 'Reload the CRM to see the COI requests.'; } },\n"
   "  { id: 'jobs', ic: '🏗', t: 'Jobs, estimating & documents'"),
]
for a, b in EDITS:
    assert src.count(a) == 1, ('anchor count != 1', a[:70], src.count(a))
for a, b in EDITS:
    src = src.replace(a, b, 1)
assert src.count(MARK) == 3 and src.count('patch COIREQ') >= 6, ('result', src.count(MARK))
open(path, 'w', encoding='utf-8').write(src)
print('patched: 🛡 Request a COI (lead, GC, customer, job, bid job), ⚙ Admin → 🛡 Insurance, dated W-9 stored copy')
