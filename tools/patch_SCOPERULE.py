#!/usr/bin/env python3
"""patch SCOPERULE (owner 12/11): "a sub scope with subs' names is for subs, and a scope without sub names is for the portals for
customers".

  python3 tools/patch_SCOPERULE.py [index.html]

The rule itself is in docsuper-core.js (moneyClass → 'subscope', scopeFor, subNamed, subNameList: the CRM's Subs + Vendors — bid-site
sub accounts are merged into Subs — and the job's subs; a "Subcontractor:" / "Sub:" label in the text the reader already has).
  · <script id="gc-patch-zipimp"> (📦 Import files): the sub names go to the money rule; a scope that names a sub → the job's subs
    (shareSubs, hideFromCustomer, that sub only when the name is one CRM sub), never the customer, not internal; a scope that names no
    sub is no longer held back as "a scope" — an ordinary customer paper (👁 by default like the others); a sub scope with prices stays
    sub money. Mirrored in tools/docsuper_part.js and tools/zipimport_tail.js.
  · <script id="gc-patch-docsharepick"> (the 🔒 / 👁 / 📣 choice, the Files & Docs chips): a scope that names a sub is CRM only for the
    customer ("the sub portal only"). Mirrored in tools/docshare_part.js.
netlify/functions/portal.js (the customer portal check) and netlify/functions/_lib/docpost.js (📄 Post job files: a scope of work that
names no sub → the customer) are edited in place.
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'patch SCOPERULE'

ZIP = [
    ("function dsMoney(o){ var C = DSC(); return C ? C.moneyClass(o.name, o.path, '') : ''; }",
     "var DS_SN = null;   /* patch SCOPERULE: the sub / supplier names (Subs + Vendors), read again when the lists change */\n"
     "function dsSubNames(){ var C = DSC(), c = W._crm || {}, k = (c.subs ? c.subs.length : 0) + ':' + (c.vendors ? c.vendors.length : 0);\n"
     "  if (!C || !C.subNameList) return []; if (!DS_SN || DS_SN.k !== k || DS_SN.c !== c.subs) { try { DS_SN = { k: k, c: c.subs, n: C.subNameList(c) }; } catch (e) { DS_SN = { k: k, c: c.subs, n: [] }; } } return DS_SN.n; }\n"
     "function dsMoney(o){ var C = DSC(); return C ? C.moneyClass(o.name, o.path, '', { subs: dsSubNames() }) : ''; }   /* patch SCOPERULE: + the sub names */\n"
     "function dsScope(o){ var C = DSC(); try { return C && C.scopeFor ? C.scopeFor(o.name, o.path, '', { subs: dsSubNames() }) : { k: '', sub: '' }; } catch (e) { return { k: '', sub: '' }; } }\n"
     "function dsUnscope(p){ return s(p).replace(/\\bscopes?\\s+of\\s+(?:the\\s+)?work\\b|\\bscopes?\\b|\\bsow\\b|statement\\s+of\\s+work/gi, ' '); }"),
    ("  else if (k === 'submoney' && r.portalRule === 'subs') {",
     "  else if (k === 'subscope') {   /* patch SCOPERULE: a scope that names a sub (or sits in a Sub Portal folder) → the job's subs, never the customer, not internal */\n"
     "    var sc = dsScope(r); r.scopeSubs = true; r.scopeSub = sc.sub || ''; r.portal = false; r.portalWhy = ''; r.subs = true;\n"
     "    if (r.portalRule !== 'subs') r.portalNote = (sc.sub ? 'Names ' + sc.sub : 'A sub’s scope') + ' — the job’s subs see it, never the customer';\n"
     "  }\n"
     "  else if (k === 'submoney' && r.portalRule === 'subs') {"),
    ("  if (r.subSideMoney && !r.subMoney) {",
     "  if (r.scopeSubs && !r.subMoney) {   /* patch SCOPERULE */\n"
     "    rec.scopeFor = 'subs'; rec.portalShare = false; rec.portalLive = false; rec.shareSubs = true; rec.hideFromCustomer = true; delete rec.internal; delete rec.portalNever; delete rec.portalLiveAt; delete rec.portalLiveBy;\n"
     "    if (r.scopeSub) { rec.scopeSub = r.scopeSub; var sb = (W._crm && Array.isArray(W._crm.subs) ? W._crm.subs : []).filter(function(x){ return x && C && C.subNamed(s(x.company || x.name), [r.scopeSub]); }); if (sb.length === 1 && sb[0].id != null) rec.subOnly = String(sb[0].id); }\n"
     "    rec.portalOffWhy = (r.scopeSub ? 'Names ' + r.scopeSub : 'A sub’s scope') + ' — the sub portal only, never shown to customers';\n"
     "  }\n"
     "  if (r.subSideMoney && !r.subMoney) {"),
]
ZIP_ADDROW = [
    ("  var dsM = dsMoney(o), why = dsM === 'certpay' ? '' : dsM === 'submoney' ? 'sub money paperwork' : internalWhy(o.path);",
     "  var dsM = dsMoney(o), dsSc = dsM ? '' : dsScope(o).k, why = dsM === 'certpay' ? '' : dsM === 'submoney' ? 'sub money paperwork' : dsSc === 'custscope' ? internalWhy(dsUnscope(o.path)) : internalWhy(o.path);   /* patch SCOPERULE: a scope that names no sub is a customer paper */"),
    ("subMoney: !!r.subMoney, share:", "subMoney: !!r.subMoney, scopeSubs: !!r.scopeSubs, scopeSub: r.scopeSub || '', share:"),
]
PICK = [
    ("  var k = ''; try { k = W.GCDocSuper ? W.GCDocSuper.custNever({ name: o.name, zipPath: o.path, cat: o.cat, subMoney: o.subMoney }) : ''; } catch (e) {}",
     "  var k = '', C0 = W.GCDocSuper; try { k = C0 ? C0.custNever({ name: o.name, zipPath: o.path, cat: o.cat, subMoney: o.subMoney, scopeFor: o.scopeFor }, { subs: C0.subNameList ? C0.subNameList(W._crm || {}) : [] }) : ''; } catch (e) {}   /* patch SCOPERULE: + the sub names */\n"
     "  if (k === 'subscope' && !o.subMoney) return 'A sub’s scope (names the sub) — the sub portal only, never the customer';"),
]

def block_of(text, tag):
    a = text.index(tag) + len(tag)
    return a, text.index('</script>', a)

def apply(text, reps, what):
    for old, new in reps:
        if new in text:
            continue
        assert text.count(old) == 1, what + ': anchor not found once: ' + old[:70]
        text = text.replace(old, new)
    return text

changed = False
for tag, reps in (('<script id="gc-patch-zipimp">\n', ZIP + ZIP_ADDROW), ('<script id="gc-patch-docsharepick">\n', PICK)):
    assert src.count(tag) == 1, tag
    a, b = block_of(src, tag)
    blk = apply(src[a:b], reps, tag)
    if blk != src[a:b]:
        src = src[:a] + blk + src[b:]; changed = True
if not changed:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
if os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    for f, reps in (('docsuper_part.js', ZIP), ('docshare_part.js', PICK)):
        p = os.path.join(HERE, f); t = open(p, encoding='utf-8').read(); open(p, 'w', encoding='utf-8').write(apply(t, reps, f))
    a, b = block_of(src, '<script id="gc-patch-zipimp">\n')
    open(os.path.join(HERE, 'zipimport_tail.js'), 'w', encoding='utf-8').write(src[a:b].rstrip('\n') + '\n')
print('SCOPERULE ok')
