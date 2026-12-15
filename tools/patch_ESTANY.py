#!/usr/bin/env python3
"""Idempotent patch ESTANY (owner 12/14, admin on an iPhone, GrayCo Field 🏠 Home):
  "This send estimate button I don't need we already have make estimate button. That make estimate button should also accept any form
   of estimate and be able to create our own template from that. Whether that's a text a screenshot a basic phone notes. As long as it
   has info in it it should read and make estimate in our template simply from attaching document"
  1. 🏠 Home (patch PMFIELD's role tiles): the small "📤 Send estimate" tile is gone from the admin home (and the PM's). Sending stays
     inside the estimate itself — the quick form's 📤 Send for approval, 📐 Estimates' per-estimate 📤 Send estimate (patch ESTPDF), the
     job page's estimate row (patch PMFIELD2) and ☰ More. The tile's definition (A.sendest) and _gcEstPdf.openSend are kept; the
     Estimator's home keeps it.
  2. 📐 New estimate (patch QUICKEST's form) gets the "📎 From anything" box on top: paste / type (phone notes, a text) or 📎 attach
     (a screenshot, a photo of a handwritten or another company's estimate, a PDF / Word / Excel file) → 🔎 Read it → a DRAFT in
     GrayCo's template (tools/estany.js; the server reader netlify/functions/estimate-read.js). Staff-only price notes under each line
     (price list / their material price / 🔧 Sub needed / ❓ Needs a price / their number), never on the paper; ⭐ Save as a template.
     The form's hooks: lineHtml / secHtml / paint ask window._gcEstAny for its pieces; build / fromEst keep the staff-only notes
     (quick.sections[].lines[].x, quick.review); the API gains cur / repaint / status / canEditTpl / paperFor / saveStarter.
  3. The Home tile's small words say it: "Notes · screenshot · file → our template".
  tools/quickest_tail.js and tools/fielddocs.js (the word-for-word copies) get the same edits.
Usage: python3 tools/patch_ESTANY.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '<script id="gc-patch-estany">'
if MARK in t:
    print('ESTANY: already patched'); sys.exit(0)
for need in ('__GC_PATCH_QUICKEST__', '__GC_PATCH_ESTIN__', '__GC_PATCH_FIELDPASTE__' if '__GC_PATCH_FIELDPASTE__' in t else 'W._gcFieldPaste = {', 'BIDTILE2: 🏗 Bid portal is the big tile'):
    assert need in t, 'ESTANY needs ' + need

PAIRS = []
def once(old, new, n=1):
    global t
    c = t.count(old); assert c == n, ('ESTANY anchor', c, old[:140]); t = t.replace(old, new); PAIRS.append((old, new))

# 1. Home: no 📤 Send estimate tile for the admin (PM jobs) and the PM
once("if (a === 'admin') L = ['leads', 'speak', 'systems', 'addjob', 'todo']   /* BIDTILE2: 🏗 Bid portal is the big tile */   /* SPEAKTILE: 🎤 Speak where 👁 View as… was (View as… is in 💎) */.concat(alsoPm() ? ['log', 'sendest'] : []);",
     "if (a === 'admin') L = ['leads', 'speak', 'systems', 'addjob', 'todo']   /* BIDTILE2: 🏗 Bid portal is the big tile */   /* SPEAKTILE: 🎤 Speak where 👁 View as… was (View as… is in 💎) */.concat(alsoPm() ? ['log'] : []);   /* patch ESTANY (owner 12/14): no 📤 Send estimate tile — 📐 New estimate makes it, the estimate itself sends it */")
once("else if (a === 'pm') L = ['speak', 'log', 'todo', 'sendest', 'bidportal'];",
     "else if (a === 'pm') L = ['speak', 'log', 'todo', 'bidportal'];   /* patch ESTANY: 📤 Send estimate is inside the estimate (and ☰ More) */")

# 2. the quick form's hooks
once("/* ══ the sheet ══ */\nfunction css(){\n  if (D.getElementById('gc-qe-css')) return;",
     "/* patch ESTANY: the \"📎 From anything\" box and the staff-only price notes (window._gcEstAny — tools/estany.js); never on the paper */\n"
     "function qeTop(st){ try { return W._gcEstAny && W._gcEstAny.top ? String(W._gcEstAny.top(st) || '') : ''; } catch (e) { warn(e); return ''; } }\n"
     "function qeTag(si, li, l){ try { return l && l.x && W._gcEstAny && W._gcEstAny.tag ? String(W._gcEstAny.tag(si, li, l) || '') : ''; } catch (e) { return ''; } }\n"
     "function qeSecTag(si, sec){ try { return W._gcEstAny && W._gcEstAny.secTag ? String(W._gcEstAny.secTag(si, sec) || '') : ''; } catch (e) { return ''; } }\n"
     "/* ══ the sheet ══ */\nfunction css(){\n  if (D.getElementById('gc-qe-css')) return;")
once("  return '<li data-qe-line=\"' + si + ':' + li + '\"><div class=\"lt\"><span class=\"no\">' + (li + 1) + '.</span><div style=\"flex:1;min-width:0\">' + body + '</div></div>' +",
     "  return '<li data-qe-line=\"' + si + ':' + li + '\"><div class=\"lt\"><span class=\"no\">' + (li + 1) + '.</span><div style=\"flex:1;min-width:0\">' + body + '</div></div>' + qeTag(si, li, l) +   /* patch ESTANY */")
once("placeholder=\"$ type it\" value=\"' + esc(sec.price) + '\"></div></div>';",
     "placeholder=\"$ type it\" value=\"' + esc(sec.price) + '\"></div>' + qeSecTag(si, sec) + '</div>';   /* patch ESTANY */")
once("    '<div class=\"sec\"><div class=\"h\">Job or lead</div>' + jobSel() +",
     "    qeTop(st) +   /* patch ESTANY: 📎 From anything */\n    '<div class=\"sec\"><div class=\"h\">Job or lead</div>' + jobSel() +")
once("lines: x.lines.filter(function(l){ return s(l.t); }).map(function(l){ return { t: s(l.t), v: (l.v || []).slice(0, blanks(l.t)).map(s) }; }) }; });",
     "lines: x.lines.filter(function(l){ return s(l.t); }).map(function(l){ var o = { t: s(l.t), v: (l.v || []).slice(0, blanks(l.t)).map(s) }; if (l.x) o.x = clone(l.x); return o; }) }; });   /* patch ESTANY: x = the staff-only price note */")
once("nc: st.nc.on ? { on: true, name: s(st.nc.name), address: s(st.nc.address) } : null, at: at, by: meName() }",
     "nc: st.nc.on ? { on: true, name: s(st.nc.name), address: s(st.nc.address) } : null, review: st.review ? clone(st.review) : null /* patch ESTANY */, at: at, by: meName() }")
once("lines: arr(x.lines).map(function(l){ return { t: s(l.t), v: Array.isArray(l.v) ? l.v.map(s) : [] }; }) }; }),",
     "lines: arr(x.lines).map(function(l){ var o = { t: s(l.t), v: Array.isArray(l.v) ? l.v.map(s) : [] }; if (l.x && typeof l.x === 'object') o.x = clone(l.x); return o; }) }; }),   /* patch ESTANY */")
once("    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {},",
     "    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {}, review: q.review && typeof q.review === 'object' ? q.review : null,   /* patch ESTANY */")
once("/* ══ the doors ══ */\n/* patch PHONEEST's simple sheet is asked first",
     "/* patch ESTANY: one template saved from a draft (⭐ Save as a template) — the same list, device copy and office copy as ✏ Edit templates */\n"
     "function saveStarter(rec){\n"
     "  if (!canEditTpl() || !rec || !s(rec.id) || !s(rec.name)) return Promise.resolve(false);\n"
     "  var cur = (S.saved && Array.isArray(S.saved.list) ? S.saved.list : savedList()).filter(function(x){ return s(x.id) !== s(rec.id); }).concat([rec]);\n"
     "  var v = { list: cur, at: nowIso(), by: meName() }; S.saved = v; lsSet(v);\n"
     "  return kvWrite(KEY, v);\n"
     "}\n\n"
     "/* ══ the doors ══ */\n/* patch PHONEEST's simple sheet is asked first")
once("W._gcQuickEst = { want: want, open: open, close: close, build: function(){ return S.cur ? build('draft') : null; },",
     "W._gcQuickEst = { want: want, open: open, close: close, build: function(){ return S.cur ? build('draft') : null; },\n"
     "  cur: function(){ return S.cur; }, repaint: function(){ paint(); }, status: status, canEditTpl: canEditTpl, paperFor: paperFor, saveStarter: saveStarter,   /* patch ESTANY */")

# 3. the Home tile's small words
TILE = "W._gcQuickEst && W._gcQuickEst.want() ? 'Template · type · save' : 'Your template → portal'"
once(TILE, "W._gcQuickEst && W._gcQuickEst.want() ? 'Notes · screenshot · file → our template' /* patch ESTANY */ : 'Your template → portal'")
if "['data-gcne=\"home\"', '📐', 'New estimate', 'Paste their text or pick a template']," in t:
    once("['data-gcne=\"home\"', '📐', 'New estimate', 'Paste their text or pick a template'],",
         "['data-gcne=\"home\"', '📐', 'New estimate', 'Notes · screenshot · file → our template'],   /* patch ESTANY */")

# 4. the script, right after the quick form's
src = open(os.path.join(ROOT, 'tools', 'estany.js'), encoding='utf-8').read().rstrip('\n')
OPEN = '<script id="gc-patch-quickest">'
assert t.count(OPEN) == 1, ('QUICKEST script', t.count(OPEN))
a = t.index(OPEN); b = t.index('\n</script>', a) + len('\n</script>')
t = t[:b] + '\n' + MARK + '\n' + src + '\n</script>' + t[b:]
open(p, 'w', encoding='utf-8').write(t)

# the word-for-word copies
for f in ('quickest_tail.js', 'fielddocs.js', 'fieldsimple.js'):
    fp = os.path.join(ROOT, 'tools', f)
    if not os.path.exists(fp): continue
    c0 = c = open(fp, encoding='utf-8').read()
    for old, new in PAIRS:
        if old in c and new not in c: c = c.replace(old, new)
    if c != c0: open(fp, 'w', encoding='utf-8').write(c); print('ESTANY: tools/' + f + ' updated')
print('ESTANY: patched')
