#!/usr/bin/env python3
"""patch DENYNOTE (owner 12/3: "if i deny a coi on approvals because i cant read it make sure when sub gets on their portal they get
notified that i denied please enter manually or send a more clean picture or document").
  - ✕ Deny sheet (patch SUBDOCDENY): one-tap "Can't read it" first — the sub is told "We couldn't read it — please enter the details by
    hand, or upload a clearer picture or the original PDF." Then Expired · GrayCo not listed as certificate holder / additional insured ·
    Wrong document · Other (typed). A reason is still required.
  - A COI / W-9 the sub TYPED IN (their portal's "✍ Enter it by hand" — netlify/functions/_lib/denynote.js) is one more
    "COI / W-9 to confirm" item: "✍ typed in by the sub", no "📄 The file" button, 📄 Read & confirm shows the typed values
    (agent, policy numbers, limits, the masked tax ID) and ✅ Fill the sub record runs applySubRead as for a read document (no file is
    added to the sub — there is none). ✕ Deny works on it the same way.
Edits patch SUBDOCDENY / COIAPPR / AUTAI in place. Each anchor exactly once; idempotent. Usage: python3 tools/patch_DENYNOTE.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
src = open(P, encoding='utf-8').read()

def rep(o, n, tag):
    global src
    if n in src: return
    assert src.count(o) == 1, ('DENYNOTE anchor', tag, src.count(o))
    src = src.replace(o, n)

# 1. the deny sheet's picks + what the sub is told
rep("var DENY_WHY = [['expired', 'Expired'], ['name', 'Wrong company name'], ['addl', 'GrayCo is not listed as additional insured'], ['limits', 'Limits too low'], ['wrong', 'Not a COI / wrong file'], ['other', 'Other']];",
    "var DENY_WHY = [['unread', 'Can\\'t read it'], ['expired', 'Expired'], ['addl', 'GrayCo not listed as certificate holder / additional insured'], ['wrong', 'Wrong document'], ['other', 'Other']];   /* patch DENYNOTE */\n"
    "var DENY_TXT = { unread: 'We couldn\\'t read it — please enter the details by hand, or upload a clearer picture or the original PDF.' };   /* patch DENYNOTE: the words the sub sees */",
    'picks')
rep("  var w9 = it.kind === 'w9', why = DENY_WHY.filter(function(r){ return !(w9 && (r[0] === 'addl' || r[0] === 'limits')); }).map(function(r){ return r[0] === 'wrong' && w9 ? ['wrong', 'Not a W-9 / wrong file'] : r; });",
    "  var w9 = it.kind === 'w9', why = DENY_WHY.filter(function(r){ return !(w9 && (r[0] === 'addl' || r[0] === 'expired')); });   /* patch DENYNOTE: a W-9 does not expire */",
    'w9 picks')
rep("The sub sees “Rejected: <i>reason</i> — please upload a new one” in their portal, by e-mail and text.",
    "The sub sees the reason at the top of their portal (sub portal and bid site) with 📷 Upload a clearer copy and ✍ Enter it by hand, and by e-mail and text.",
    'sheet hint')
rep("    var reason = pick === 'other' ? more : lab ? lab + (more ? ' — ' + more : '') : more;",
    "    var reason = pick === 'other' ? more : lab ? (DENY_TXT[pick] || lab) + (more ? ' — ' + more : '') : more;   /* patch DENYNOTE: DENY_TXT */",
    'reason')

# 2. the approval item: typed in by the sub
rep("      readId: /^sd_/.test(s(x.id)) ? s(x.id) : '', fileId: s(file.id),   /* patch SUBDOCDENY */",
    "      readId: /^sd_/.test(s(x.id)) ? s(x.id) : '', fileId: s(file.id),   /* patch SUBDOCDENY */\n"
    "      typed: /^typed:/.test(s(x.ref)) || x.source === 'typed',   /* patch DENYNOTE: ✍ typed in by the sub (no file) */",
    'item typed')
rep("function note(it){ return (it.again ? ",
    "function note(it){ return (it.typed ? '✍ typed in by the sub · ' : '') + (it.again ? ",
    'note typed')
rep("doc: { l: '📄 The file', f: function(){ viewFile(it.ref); } }, edit: null, drop: 'td:' + it.id",
    "doc: it.typed ? null : { l: '📄 The file', f: function(){ viewFile(it.ref); } }, edit: null, drop: 'td:' + it.id",
    'no file button')

# 3. AUTAI: the typed values on Read & confirm; confirming adds no file
rep("  legalName: 'Legal name', businessName: 'Business name', taxClass: 'Tax classification', address: 'Address', tinType: 'Tax ID type' ",
    "  legalName: 'Legal name', businessName: 'Business name', taxClass: 'Tax classification', address: 'Address', tinType: 'Tax ID type', "
    "producer: 'Agent', autoInsPolicy: 'Auto policy #', autoCsl: 'Auto combined limit', signedName: 'Signed (typed)', signed: 'Signed on' ",   # patch DENYNOTE
    'labels')
rep("  ov.body.innerHTML = '<div class=\"gcautai-card\"><div style=\"font-weight:800;margin-bottom:6px\">' + (rd.kind === 'coi' ? '🛡 Certificate of insurance'",
    "  ov.body.innerHTML = (rd.source === 'typed' ? '<div class=\"gcautai-msg\" data-typed-read=\"1\" style=\"font-weight:700\">✍ Typed in by the sub (no document) — check it before you confirm; it counts only once you do.</div>' : '') + '<div class=\"gcautai-card\"><div style=\"font-weight:800;margin-bottom:6px\">' + (rd.kind === 'coi' ? '🛡 Certificate of insurance'",   # patch DENYNOTE
    'confirm head')
rep("  var file = { id: uid('F'), cat: rd.kind === 'coi' ? 'COI' : 'W-9', ref: s(rd.ref || (meta && meta.ref)), data: s(rd.ref || (meta && meta.ref)),",
    "  if (rd.source === 'typed') { try { SEENDOC[s(rd.ref)] = 1; SDQ = SDQ.filter(function(z){ return z.ref !== s(rd.ref); }); } catch (e) {} rd = Object.assign({}, rd, { ref: '' }); meta = null; }   /* patch DENYNOTE: typed in by the sub — no file goes on the record */\n"
    "  var file = { id: uid('F'), cat: rd.kind === 'coi' ? 'COI' : 'W-9', ref: s(rd.ref || (meta && meta.ref)), data: s(rd.ref || (meta && meta.ref)),",
    'apply typed')
rep("key: 'coi:subdoc_' + (_hm ? _hm[1].slice(0, 20) : s(file.ref).replace(/[^A-Za-z0-9]/g, '').slice(-24))",
    "key: 'coi:subdoc_' + (_hm ? _hm[1].slice(0, 20) : s(file.ref || rd.id).replace(/[^A-Za-z0-9]/g, '').slice(-24))",   # patch DENYNOTE: a typed one has no file
    'hist key')
open(P, 'w', encoding='utf-8').write(src); print('DENYNOTE applied')
