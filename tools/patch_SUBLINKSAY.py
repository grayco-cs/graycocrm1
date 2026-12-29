#!/usr/bin/env python3
"""patch_SUBLINKSAY.py [index.html] — __GC_PATCH_SUBLINKSAY__
A superintendent who opened a sub's 🔗 Portal link read "No link yet · Make the link" (also when the sub had one), and the button could only fail:
the server keeps the private link with the office and the PM, but lets a superintendent e-mail it to the address on the sub's record.
1. The window says why and offers that e-mail. No internet / server trouble: says that, with Try again.
2. 🔗 Copy link on the sub's profile gives the server's reason (also in tools/subjobs_tail.js).
3. 📨 on a sub with no e-mail opens the same window.
Test: tools/tests/test_SUBLINKSAY_fn.mjs. A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '__GC_PATCH_SUBLINKSAY__'

def swap(src, pairs):
    for old, new, what in pairs:
        n = src.count(old)
        assert n == 1, (what, n)
        src = src.replace(old, new)
    return src

COPY = [("return x.ok ? x.data.url : ''; });\n  }).then(function(u){ if (!u) return toast('Could not make the link.', true); if (h && h.copy)",
         "why = s(x.data && x.data.error); return x.ok ? x.data.url : ''; });\n  }).then(function(u){ if (!u) return toast(why || 'Could not make the link.', true);   /* patch SUBLINKSAY: the reason */ if (h && h.copy)", 'copy link'),
        ("function copyLink(subId){\n  var h = H();", "function copyLink(subId){\n  var h = H(), why = '';", 'copy link var')]

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched')
else:
    src = swap(src, [
        ("  api({ action: 's-link', subId: sb.id }).then(function(r){ paint(r.data.url || '', r.data); });\n",
         "  /* __GC_PATCH_SUBLINKSAY__ — the private link stays with the office and the PM; anybody on the job may still e-mail it to the sub */\n"
         "  function sayNo(r){\n"
         "    var no = r.status === 403;\n"
         "    sh.body.innerHTML = '<div class=\"gcsub-note\">' + esc(no ? 'The office or the PM looks after the link itself. ' + (sb.email ? 'You can e-mail it to the sub from here.' : 'This sub has no e-mail on file. Ask the office to add it, then the link can be e-mailed.') : ((r.data && r.data.error) || 'Could not check the link.')) + '</div>' +\n"
         "      '<div class=\"gcsub-cta\">' + (no ? (sb.email ? '<button type=\"button\" class=\"gcsub-btn g\" data-l=\"email\">✉️ E-mail it to ' + esc(sb.email) + '</button>' : '') : '<button type=\"button\" class=\"gcsub-btn g\" data-l=\"again\">Try again</button>') + '</div>';\n"
         "  }\n"
         "  function look(){ return api({ action: 's-link', subId: sb.id }).then(function(r){ if (r.ok) paint(r.data.url || '', r.data); else sayNo(r); }); }\n"
         "  look();\n", 'link window'),
        ("    b.disabled = true;\n    if (l === 'create') return api({ action: 's-link', subId: sb.id, op: 'create' })",
         "    b.disabled = true;\n    if (l === 'again') return look();\n    if (l === 'create') return api({ action: 's-link', subId: sb.id, op: 'create' })", 'try again'),
        ("        b.disabled = false;\n        if (!r.ok) { toast(r.data.error || 'Not sent', true); return; }\n        if (r.data.sent) toast('Portal link e-mailed to ' + sb.email);",
         "        b.disabled = false;\n        if (r.status === 403 && sb && !sb.email) return linkSheet(sb);   /* patch SUBLINKSAY */\n        if (!r.ok) { toast(r.data.error || 'Not sent', true); return; }\n        if (r.data.sent) toast('Portal link e-mailed to ' + sb.email);", 'card'),
    ] + COPY)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
tail = os.path.join(HERE, 'subjobs_tail.js')
t = open(tail, encoding='utf-8').read()
if 'patch SUBLINKSAY' not in t:
    open(tail, 'w', encoding='utf-8').write(swap(t, COPY))
    print('patched subjobs_tail.js')
