#!/usr/bin/env python3
"""patch OPENPDF (owner 12/17): "be able to click open those signed copies and anytime it says pdf so I can read and check things.
In approving, if I'm approving something I should be able to see everything about it."

  python3 tools/patch_OPENPDF.py [index.html]

  · <script id="gc-patch-openpdf"> (tools/openpdf_block.js) right before the ✅ Approvals script (gc-patch-apx):
      window.GCOpen — one "open this file" for the staff CRM (the existing _gcFileDl / _gcViewer path; phone: full screen, ✕ Close,
      ⬇️ Download) — and window._gcApprDetails, the "🔍 Details" on every approval card;
  · ✅ Approvals (gc-patch-apx): each card draws its 🔍 Details (apdtRecs: the records behind the card — the approval, the invoice /
    sub invoice / expense / e-mail / change order / to-do / payroll run / material request, the job, the files from the card);
  · ✍ Signed copies (tools/signedrep_block.js): every file name — the signed copy, the unsigned twin it replaced, the copies to
    pick from, a file just picked — opens;
  · 📅 Schedule papers (tools/schedread_tail.js) and the 📦 import's contract / schedule results + 🗄 archived versions
    (tools/zipimport_tail.js, tools/docsuper_part.js): the paper's name opens;
  · 🏗 Bid portal: 📊 All bids "Files", a bid line's "From the bid portal · 📄 …", ⏳ Needs estimator OK; the portal requests'
    files and the automation ideas' files with no link: open.
  · ✅ Approvals cards other modules add (bid portal, sub COI / W-9, crm@, "Where does this go?", ZIP import, trade reviews, PM picks,
    lead assignments): each row hands its source record to 🔍 Details (apdtSrc);
  · the main app (React): a file name drawn as <a download> (change orders, sub bids, a sub's files …) opens (the gc-patch-openpdf
    click handler); the lead form's plain 📄 plan names and a lead's "📐 Plans & files" (lead drawer) open.
A tools/*.js copy gets the same edits as its index.html block (and must then equal it). Every anchor must occur exactly once; a
re-run changes nothing and prints "already patched".
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
is_repo = os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html'))
src = open(path, encoding='utf-8').read()
orig = src
MARK = '__GC_PATCH_OPENPDF__'
changed = []


def edit(text, old, new, what):
    """old → new exactly once; already done (new there, old gone) → unchanged"""
    if new in text:
        return text, False
    assert text.count(old) == 1, (what, 'anchor count', text.count(old))
    return text.replace(old, new), True


def block(text, tag):
    o = '<script id="' + tag + '">\n'
    assert text.count(o) == 1, (tag, text.count(o))
    a = text.index(o) + len(o)
    b = text.index('\n</script>', a)
    return a, b


def edits_on(text, L, what):
    any_ = False
    for i, (old, new) in enumerate(L):
        text, c = edit(text, old, new, what + ' #' + str(i + 1))
        any_ = any_ or c
    return text, any_


def tools_file(name, L, tag=None, fn=None):
    """the same edits on tools/<name> and (when tag) on its index.html block; then the two must be the same"""
    global src
    fp = os.path.join(HERE, name)
    t = open(fp, encoding='utf-8').read()
    t2, c = edits_on(t, L, name)
    if fn: t2 = fn(t2)
    if t2 != t and is_repo:
        open(fp, 'w', encoding='utf-8').write(t2); changed.append(name)
    if tag:
        a, b = block(src, tag)
        body, cb = edits_on(src[a:b], L, tag)
        if fn: body = fn(body)
        if body != src[a:b]:
            src = src[:a] + body + src[b:]; changed.append(tag)
        if is_repo:
            assert t2.rstrip('\n') in body, (name, 'is not the same as its index.html block ' + tag)


# ── 1. the shared helper + 🔍 Details, before the Approvals script ──
part = open(os.path.join(HERE, 'openpdf_block.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in part.lower() and part.count(MARK) == 3
TAG = '<script id="gc-patch-openpdf">\n'
if TAG in src:
    a, b = block(src, 'gc-patch-openpdf')
    if src[a:b] != part:
        src = src[:a] + part + src[b:]; changed.append('gc-patch-openpdf')
else:
    APX = '<script id="gc-patch-apx">\n'
    assert src.count(APX) == 1
    src = src.replace(APX, TAG + part + '\n</script>\n' + APX); changed.append('gc-patch-openpdf')

# ── 2. ✅ Approvals: every card draws its 🔍 Details ──
APDT = r"""/* patch OPENPDF (owner 12/17: "if I'm approving something I should be able to see everything about it"): the records behind a card,
   for its 🔍 Details (window._gcApprDetails, the gc-patch-openpdf script) — read on this computer only, nothing fetched */
function apdtRecs(r){
  var out = [];
  function add(label, rec){ if (rec && typeof rec === 'object' && !out.some(function(x){ return x.rec === rec; })) out.push({ label: label, rec: rec }); }
  try {
    if (r.src === 'queue') {
      var x = adQueueItem(r.id), m = (x && x.meta) || {};
      add('The approval', x);
      var iid = s(m.invoiceId) || s((arr(x && x.attachments).filter(function(a){ return a && a.invoiceId; })[0] || {}).invoiceId);
      if (iid) add('Invoice', adInvoice(iid));
      if (s(m.coId)) add('Change order', adCo(m.coId));
      else if (x && W._gcOpenCoAppr && W._gcOpenCoAppr.queueIsCo && W._gcOpenCoAppr.queueIsCo(x)) { try { var cq = W._gcOpenCoAppr.findCo({ coId: '', pid: s(x.jobId || x.pid), desc: s(m.desc || m.description || x.title || x.subject), file: null }); add('Change order', cq); } catch (e) {} }
      if (s(m.refId) && W.GCOpen) add('Document', W.GCOpen.doc(m.refId));
    } else if (r.src === 'sub') {
      add('Sub invoice', adInvoice(r.id));
      add('Approval step', subs().filter(function(a){ return a && (s(a.invId) === s(r.id) || s(a.id) === s(r.id)); })[0]);
    } else if (r.src === 'inv') add('Invoice', adInvoice(r.id));
    else if (r.src === 'eq') add('E-mail', emailQ().filter(function(e){ return e && s(e.id) === s(r.id); })[0]);
    else if (r.src === 'exp') {
      var eid = s(r.eid || r.id).replace(/^expId:/, '');
      add('Expense', adExpense(eid));
      add('Approval step', expenses().concat(lsList('gc_expense_approvals')).filter(function(a){ return a && (s(a.expId) === eid || s(a.id) === s(r.eid || r.id)); })[0]);
    } else if (r.src === 'other') {
      var it = td2Items().filter(function(y){ return y && y.key === s(r.id); })[0];
      add('To-Do item', it);
      if (it && W._gcOpenCoAppr && W._gcOpenCoAppr.todoQ) { try { var q = W._gcOpenCoAppr.todoQ(null, it); if (q) add('Change order', W._gcOpenCoAppr.findCo(q)); } catch (e) {} }
    } else if (r.src === 'pay') add('Payroll run', PAYRUNS.filter(function(y){ return y && s(y.id) === s(r.id); })[0]);
    else if (r.src === 'mat') { var pm = proj(r.pid); add('Material request', arr(pm && pm.materialRequests).filter(function(y){ return y && s(y.id) === s(r.id); })[0]); }
  } catch (e) { warn(e); }
  var files = []; try { files = adDocs(r); } catch (e) {}
  var row = r; try { row = adRow(r); } catch (e) {}
  return { recs: out, files: files, job: r.pid ? proj(r.pid) : null, row: row };
}
W._gcApprDetailsInfo = function(k){ var r = rowByKey(s(k)); return r ? { row: r, info: apdtRecs(r) } : null; };
W._gcApprDetailsPaint = function(){ paintBox(); };
"""
a, b = block(src, 'gc-patch-apx')
body = src[a:b]
body, c1 = edit(body, "W._gcApprDoc = { docs: function(key){ return adDocs(adRowFor(key)); },",
                APDT + "W._gcApprDoc = { docs: function(key){ return adDocs(adRowFor(key)); },", 'apx recs')
body, c2 = edit(body, "    + btns(r, where) + (EDIT.key === r.key",
                "    + (W._gcApprDetails ? W._gcApprDetails.rowHtml(r, where, function(){ return apdtRecs(r); }) : '')   /* patch OPENPDF: 🔍 Details — everything about it */\n    + btns(r, where) + (EDIT.key === r.key", 'apx hook')
if c1 or c2:
    src = src[:a] + body + src[b:]; changed.append('gc-patch-apx')

# ── 3. ✍ Signed copies ──
tools_file('signedrep_block.js', [
    ("map(function(f){ return { name: s(f.name), size: +f.size || 0, tick: C().looksSigned(f.name), docId: '' }; });",
     "map(function(f){ return { name: s(f.name), size: +f.size || 0, tick: C().looksSigned(f.name), docId: '', blob: f }; });   /* patch OPENPDF: the picked file opens before it is saved */"),
    ("function byIdMap(){",
     "/* patch OPENPDF (owner 12/17: \"be able to click open those signed copies\"): every file name here opens (window.GCOpen — the job file path) */\n"
     "function nl(rec, name, cls){ var G = W.GCOpen; return G && rec ? G.link(rec, name, cls) : esc(name); }\nfunction byIdMap(){"),
    ("<span class=\"mut\">“' + esc(sg.name) + '” — more than one", "<span class=\"mut\">“' + nl(sg, sg.name) + '” — more than one"),
    ("(dt ? ' · ' + esc(dt) : '') + '</button>'; });", "(dt ? ' · ' + esc(dt) : '') + '</button>' + nl(d, '📄 Open', 'gcsr-o'); });"),
    ("✅ Replaced the unsigned “' + esc(d.name) + '”", "✅ Replaced the unsigned “' + nl(d, d.name) + '”"),
    ("h += '<div class=\"f\" data-sr-file=\"' + k + '\"><div class=\"n\">' + esc(f.name) + '</div>",
     "h += '<div class=\"f\" data-sr-file=\"' + k + '\"><div class=\"n\">' + nl(d || (f.blob ? { name: f.name, blob: f.blob } : null), f.name) + '</div>"),
    ("h += '<div class=\"f\" data-sr-jrep=\"' + esc(d.id) + '\"><div class=\"n\">' + esc(d.name) + '</div><span class=\"gcsr-st ok\">' + esc(C().line(d)) + (sg ? ' — “' + esc(sg.name) + '”' : '')",
     "h += '<div class=\"f\" data-sr-jrep=\"' + esc(d.id) + '\"><div class=\"n\">' + nl(d, d.name) + '</div><span class=\"gcsr-st ok\">' + esc(C().line(d)) + (sg ? ' — “' + nl(sg, sg.name) + '”' : '')"),
    ("    '.gcsr-q{background:#fffbeb;", "    '.gcsr-o{display:inline-block;margin:4px 8px 0 0;font:700 13px Inter,Arial,sans-serif;vertical-align:middle}' +\n    '.gcsr-q{background:#fffbeb;"),
], 'gc-patch-signedrep')

# ── 4. 📅 Schedule papers ──
tools_file('schedread_tail.js', [
    ("res.files.push({ file: docName(x.d), label: label(docName(x.d)), state: 'older',", "res.files.push({ file: docName(x.d), label: label(docName(x.d)), docId: s(x.d && x.d.id), state: 'older',"),
    ("ob[pid] = { file: file, at: res.at, items: SK.other.slice(0, 200) };", "ob[pid] = { file: file, docId: s(d.id), at: res.at, items: SK.other.slice(0, 200) };"),
    ("function fileLine(f){\n",
     "/* patch OPENPDF (owner 12/17: \"anytime it says pdf … I can read and check things\"): the paper's name opens it (window.GCOpen) */\n"
     "function fl(f, text){ var G = W.GCOpen; if (!G || !f) return esc(text); var d = s(f.docId) ? G.doc(f.docId) : null; return d ? G.link(d, text) : s(f.docId) ? '<a href=\"#\" role=\"button\" class=\"gcop-a\" data-gcop-doc=\"' + esc(f.docId) + '\">' + esc(text) + '</a>' : esc(text); }\n"
     "function fileLine(f){\n"),
    ("'<div class=\"fl\" data-sr-file=\"older\"><span class=\"mut\">🗂 ' + esc(f.file) + ' — '", "'<div class=\"fl\" data-sr-file=\"older\"><span class=\"mut\">🗂 ' + fl(f, f.file) + ' — '"),
    ("<div class=\"hd\">📄 ' + esc(f.label) + '</div><div class=\"mut\">' + (f.why ? esc(f.why) : 'No dated schedule lines found in ' + esc(f.file) + ' — nothing added.')",
     "<div class=\"hd\">📄 ' + fl(f, f.label) + '</div><div class=\"mut\">' + (f.why ? esc(f.why) : 'No dated schedule lines found in ' + fl(f, f.file) + ' — nothing added.')"),
    ("' key date' + (f.n === 1 ? '' : 's') + ' in ' + esc(f.label) + (f.firm", "' key date' + (f.n === 1 ? '' : 's') + ' in ' + fl(f, f.label) + (f.firm"),
    ("'<div class=\"mut\">📄 From ' + esc(f.file) + ' · start", "'<div class=\"mut\">📄 From ' + fl(f, f.file) + ' · start"),
    ("other activit' + (SB.pre === 1 ? 'y' : 'ies') + ' from 📄 ' + esc(oth.file) + ' (new rows)", "other activit' + (SB.pre === 1 ? 'y' : 'ies') + ' from 📄 ' + fl(oth, oth.file) + ' (new rows)"),
], 'gc-patch-schedread')

# ── 5. the 📦 import: contract / schedule results name their paper (a link that survives a reload) + 🗄 archived versions ──
ARCH = [("L.forEach(function(d){ h += '<div class=\"dsar\" data-dsa-id=\"' + esc(d.id) + '\"><div class=\"dsat\"><b>' + esc(d.name) + '</b>",
         "L.forEach(function(d){ h += '<div class=\"dsar\" data-dsa-id=\"' + esc(d.id) + '\"><div class=\"dsat\"><b>' + (W.GCOpen ? W.GCOpen.link(d, s(d.name)) : esc(d.name)) /* patch OPENPDF */ + '</b>")]


def zip_fn(t):
    i = t.index('async function drContract(')
    j = t.index('async function drRun(', i)
    reg = t[i:j]
    if 'zdl(' not in reg:
        assert reg.count('esc(nm)') == 6 and reg.count('esc(gn)') == 3, ('zip results', reg.count('esc(nm)'), reg.count('esc(gn)'))
        reg = reg.replace('esc(nm)', 'zdl(d, nm)').replace('esc(gn)', 'zdl(gd, gn)')
        reg = ("/* patch OPENPDF: the paper's name in a result line opens it (a job-document link that still works after a reload) */\n"
               "function zdl(d, nm){ return W.GCOpen && d && s(d.id) ? '<a href=\"#\" role=\"button\" class=\"gcop-a\" data-gcop-doc=\"' + esc(d.id) + '\">' + esc(nm) + '</a>' : esc(nm); }\n") + reg
        t = t[:i] + reg + t[j:]
    return t


tools_file('zipimport_tail.js', ARCH, 'gc-patch-zipimp', zip_fn)
tools_file('docsuper_part.js', ARCH)

# ── 6. 🏗 Bid portal, portal requests, automation ideas ──
BL = [
    ("+ '<td>' + (b.files.length ? b.files.map(function(f){ return '📄 ' + esc(f.name); }).join('<br>') : '<span class=\"mut\">—</span>') + '</td>'",
     "+ '<td>' + (b.files.length ? b.files.map(function(f){ return W.GCOpen ? W.GCOpen.link(f, '📄 ' + s(f.name)) : '📄 ' + esc(f.name); }).join('<br>') : '<span class=\"mut\">—</span>') + '</td>'   /* patch OPENPDF: a bid's file opens */"),
    ("(arr(r.files).length ? ' · 📄 ' + esc(arr(r.files).map(function(f){ return f.name; }).join(', ')) : '')",
     "(arr(r.files).length ? ' · ' + arr(r.files).map(function(f){ return W.GCOpen ? W.GCOpen.link(f, '📄 ' + s(f.name)) : '📄 ' + esc(f.name); }).join(', ') : '')   /* patch OPENPDF */"),
    ("function files(b){ return arr(b.files).length ? arr(b.files).map(function(f){ return '📄 ' + esc(f.name); }).join(' · ') : 'No PDF'; }",
     "function files(b){ return arr(b.files).length ? arr(b.files).map(function(f){ return W.GCOpen ? W.GCOpen.link(f, '📄 ' + s(f.name)) : '📄 ' + esc(f.name); }).join(' · ') : 'No PDF'; }   /* patch OPENPDF */"),
    ("'<span class=\"gca11-mut\">📄 ' + esc(f.name || 'File') + '</span>'",
     "(window.GCOpen ? window.GCOpen.link(f, '📄 ' + (f.name || 'File'), 'gca11-btn o') : '<span class=\"gca11-mut\">📄 ' + esc(f.name || 'File') + '</span>') /* patch OPENPDF */"),
]
for i, (old, new) in enumerate(BL):
    src, c = edit(src, old, new, 'bid/ideas #' + str(i + 1))
    if c: changed.append('bid/ideas #' + str(i + 1))
tools_file('portalreq_tail.js', [
    ("'<span class=\"pdf\">📄 ' + esc(f.name) + '</span>') + '</a>' : '<span>' + esc(f.name) + '</span>'; }).join('')",
     "'<span class=\"pdf\">📄 ' + esc(f.name) + '</span>') + '</a>' : (window.GCOpen ? window.GCOpen.link(f, '📄 ' + s(f.name)) : '<span>' + esc(f.name) + '</span>'); }).join('')   /* patch OPENPDF */"),
], 'gc-patch-portalreq')

# ── 7. ✅ Approvals cards other modules add: each hands its source record to 🔍 Details (apdtSrc: a function, so nothing is copied
#       or saved; Details shows the record's fields and every file in it) — one small edit per module ──
def src_edit(prefix, var):
    return (prefix, prefix.replace('{ key:', '{ apdtSrc: function(){ return ' + var + '; } /* patch OPENPDF: 🔍 Details */, key:', 1))


REC = [   # (row literal start, the record's variable, the tools copy or None)
    ("{ key: 'estgive:'", 'l', None),                              # 👤 lead assignment (gc-patch-leads)
    ("{ key: 'crm:' + x.id, drop", 'x', 'crminbox_tail.js'),        # 📥 crm@ e-mail (gc-patch-crminbox)
    ("{ key: 'updocs:' + s(d.id), id", 'd', 'updocs_tail.js'),      # 📄 Where does this go?
    ("{ key: 'st:' + s(it.id)", 'it', None),                        # trade reviews (gc-patch-subtrades)
    ("{ key: 'pmpick:'", 'it', 'portform_block.js'),                # 👷 PM pick
    ("{ key: 'bp:su:' + s(b.id), id", 'b', None),                   # 🔨 bid portal sign-up (gc-patch-bpappr)
    ("{ key: 'bp:same:' + it.key", 'it', None),                     # 🔗 Same sub?
    ("{ key: 'bp:pr:' + s(j.id), id", 'j', None),                   # 📩 plan / info request
    ("{ key: 'bp:mr:' + s(x.id), id", 'x', 'bidsite3_block.html'),  # 🧱 material request
    ("{ key: 'bp:ra:' + s(x.id), id", 'x', None),                   # 🔁 new account request (gc-patch-subreacct)
    ("{ key: 'coi:' + it.id, id", 'it', 'coiappr_block.html'),      # 🛡 sub COI / W-9
    ("{ key: 'bp:ready:'", 'd', 'pplogin_block.html'),              # 📢 ready to post
    ("{ key: 'zipimp:'", 'it', 'zipimport_tail.js'),                # 📦 ZIP files to place
]
for prefix, var, tf in REC:
    old, new = src_edit(prefix, var)
    src, c = edit(src, old, new, 'apdtSrc ' + prefix)
    if c: changed.append('apdtSrc ' + prefix.split("'")[1])
    if tf:   # the tools copy gets the very same edit (several of these copies were already behind their blocks before this patch)
        fp = os.path.join(HERE, tf)
        t0 = open(fp, encoding='utf-8').read()
        t1, c = edit(t0, old, new, tf)
        if c and is_repo:
            open(fp, 'w', encoding='utf-8').write(t1); changed.append(tf)
        assert new in t1, tf
# crm@ cards are drawn by crmappr-ui.js (a file next to index.html) when it is loaded
if is_repo:
    fp = os.path.join(HERE, '..', 'crmappr-ui.js')
    t0 = open(fp, encoding='utf-8').read()
    t1, c = edit(t0, *src_edit("{ key: 'crm:' + x.id, drop", 'x'), what='crmappr-ui.js')
    if c:
        open(fp, 'w', encoding='utf-8').write(t1); changed.append('crmappr-ui.js')

# ── 8. the main app: a lead's 📄 plan names (plain text in the lead form) open; the <a download> file names are handled by the
#       gc-patch-openpdf script's click handler ──
src, c = edit(src, 'e.jsxs("span",{children:["📄 ",M.name]})',
              'e.jsxs("span",window.GCOpen&&window.GCOpen.has(M)?{"data-gcop":window.GCOpen.reg(M),role:"button",className:"gcop-a",title:"Open "+M.name,style:{cursor:"pointer",textDecoration:"underline"},children:["📄 ",M.name]}:{children:["📄 ",M.name]})/* patch OPENPDF */',
              'lead plan name')
if c: changed.append('lead plan names')

# ── 9. 👤 a lead's "📐 Plans & files" (the lead drawer, gc-patch-leads): a tap opens the file (was a straight download) ──
src, c = edit(src, "if (k === 'file') { var f = plansOf(l).files[+t.getAttribute('data-i')]; if (f && typeof W._gcDownloadRef === 'function') {",
              "if (k === 'file') { var f = plansOf(l).files[+t.getAttribute('data-i')]; if (f && W.GCOpen && W.GCOpen.has(f)) { W.GCOpen.open(f); return; }   /* patch OPENPDF: the lead's plan opens */\n    if (f && typeof W._gcDownloadRef === 'function') {",
              'lead drawer plans')
if c: changed.append('lead drawer plans')

assert src.count(MARK) == 3, src.count(MARK)
if src == orig and not changed:
    print('already patched')
    sys.exit(0)
if src != orig:
    open(path, 'w', encoding='utf-8').write(src)
print('OPENPDF ok —', ', '.join(changed))
