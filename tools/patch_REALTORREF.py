#!/usr/bin/env python3
"""Idempotent patch REALTORREF (owner 12/24: "Realtors get the referral program too"), the CRM page's part:
1. the job's 🏠 Portal card → PORTAL SIGN-UPS FOR THIS JOB: "🏡 Make realtor" / "Not a realtor" beside 🗄 Remove access (office / admin; server: s-su-who).
2. 🔗 Match to jobs… says when the sign-up is a realtor.
3. Marketing → 🎁 Referral program: a closed referral says why (a realtor partner is paid the partner fee, no credit).
1 and 2 also in tools/portalsignup_tail.js (the block's copy). A second run prints "already patched".
Usage: python3 tools/patch_REALTORREF.py [repo dir]"""
import os, sys
root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MARK = '/* patch REALTORREF */'
BLOCK = [
("        + (x.status === 'granted' && j.canRemove ? '<button type=\"button\" data-gcps=\"remove\"",
 "        + (x.status === 'granted' && j.canRemove ? '<button type=\"button\" data-gcps=\"who\" data-who=\"' + (x.who === 'realtor' ? '' : 'realtor') + '\" data-id=\"' + esc(x.id) + '\">' + (x.who === 'realtor' ? 'Not a realtor' : '🏡 Make realtor') + '</button>' : '') " + MARK + "\n        + (x.status === 'granted' && j.canRemove ? '<button type=\"button\" data-gcps=\"remove\""),
("esc(ST_LABEL[x.status] || x.status) + (x.by ?", "esc(ST_LABEL[x.status] || x.status) + (x.who === 'realtor' ? ' · 🏡 realtor' : '') + (x.by ?"),
("    if (a === 'remove') {\n",
 "    if (a === 'who') { NOTE[pid] = 'Saving…'; repaint(pid);\n"
 "      api({ action: 's-su-who', id: b.getAttribute('data-id'), who: b.getAttribute('data-who') }).then(function(j){ NOTE[pid] = j.ok ? (j.who ? '🏡 Marked as a realtor: they see this job as an invited guest and have their own referral program, never the customer’s credit.' : '✓ No longer marked as a realtor.') : '⚠ ' + j.error; api({ action: 's-su-link', projectId: pid }).then(function(x){ if (x.ok) JOB[pid] = x; repaint(pid); }); }); return; }\n"
 "    if (a === 'remove') {\n"),
("esc([u.name, u.email + ' (confirmed)', u.phone ? u.phone + ' (not confirmed)' : '', [u.address, u.zip]", "esc([u.name, st.d.who === 'realtor' ? '🏡 realtor' : '', u.email + ' (confirmed)', u.phone ? u.phone + ' (not confirmed)' : '', [u.address, u.zip]"),
]
PAGE = [("closed: 'Closed' }[r.status]", "closed: 'Closed' + (r.closedWhy ? ' — ' + r.closedWhy : '') }[r.status]")]
for f, pairs in (('index.html', BLOCK + PAGE), ('tools/portalsignup_tail.js', BLOCK)):
    p = os.path.join(root, f); t = open(p, encoding='utf-8').read()
    if MARK in t: print('REALTORREF: ' + f + ' already patched'); continue
    for a, b in pairs:
        assert t.count(a) == 1, ('REALTORREF anchor count != 1', f, t.count(a), a[:80])
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8').write(t); print('REALTORREF: patched ' + f)
