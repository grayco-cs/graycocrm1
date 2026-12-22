#!/usr/bin/env python3
"""patch ESTSIGNED (owner 12/22): a saved estimate can be changed (✏ Edit on the saved list, the job's card, the PDF viewers, the phone) until it
is signed; a signed one shows as Signed, opens its signed copy and takes only a 🔁 Change order; its unsigned PDFs and versions are archived.
The block is tools/estsigned.js word for word; the hooks go into EST3, ESTPDF (tools/estpdf_tail.js), JOBEST (tools/jobest.js), SIGNEDREP
(tools/signedrep_block.js), the older PDF viewer and doSave. Run twice = already patched (a changed tools/estsigned.js is put in again)."""
import os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
ES = 'W._gcEstSigned'
IDX = [  # index.html only
 # EST3: the list, the bar, the saves
 ("isMarker(e) && !e.isTemplate && s(e.status) !== 'template' && !dead(e.id); });\n  try { if (typeof W._gcEstFold", "isMarker(e) && !e.isTemplate && s(e.status) !== 'template' && !dead(e.id) && !s(e.signedReplacedBy); });   /* patch ESTSIGNED: an unsigned version whose signed one took its place */\n  try { if (typeof W._gcEstFold"),
 ("function isOpen(e){ return !CLOSED.test(s(e && e.status)); }\nfunction statusOf(e){ var st = s(e && e.status) || 'Draft';", "function esIs(e){ try { return !!(e && W._gcEstSigned && W._gcEstSigned.is(e)); } catch (x) { return false; } }   /* patch ESTSIGNED */\nfunction isOpen(e){ return !CLOSED.test(s(e && e.status)) && !esIs(e); }\nfunction statusOf(e){ var st = esIs(e) ? 'Signed' : s(e && e.status) || 'Draft';"),
 ("function silentSave(why){\n  if (!bReady()) return false;\n", "function silentSave(why){\n  if (!bReady()) return false;\n  if (esIs(curRec())) return false;   /* patch ESTSIGNED: a signed estimate is never saved over */\n"),
 ("  if (!M.sess) newSess((bSlot() || {})._savedEstId);\n  var sg = sigNow();", "  if (!M.sess) newSess((bSlot() || {})._savedEstId);\n  try { if (W._gcEstSigned && W._gcEstSigned.paintBuilder(curRec())) { M.skip = 'signed: to look at only'; return; } } catch (e) { warn(e); }   /* patch ESTSIGNED */\n  var sg = sigNow();"),
 ("    W.loadEst(id);\n  });\n}\nfunction newEst(pid, ctx){", "    W.loadEst(id); try { if (W._gcEstSigned) W._gcEstSigned.paintBuilder(curRec()); } catch (e) { warn(e); }   /* patch ESTSIGNED */\n  });\n}\nfunction newEst(pid, ctx){"),
 ("function pdf(){\n  flush(); var rec = curRec();\n", "function pdf(){\n  flush(); var rec = curRec(); if (rec && esIs(rec) && W._gcEstSigned.open(rec.id)) return;   /* patch ESTSIGNED: the signed copy */\n"),
 ("  var rec = curRec(); if (!rec) { toast('Give it a name and at least one line first.'); return; }\n", "  var rec = curRec(); if (!rec) { toast('Give it a name and at least one line first.'); return; }\n  if (esIs(rec)) { toast('This estimate is signed. To add something, make a 🔁 change order.'); return; }   /* patch ESTSIGNED */\n"),
 ("function paintBar(){\n  var b = D.getElementById('gc-est-bar'); if (!b || view() !== 'estbuilder') return;\n", "function paintBar(){\n  var b = D.getElementById('gc-est-bar'); if (!b || view() !== 'estbuilder') return;\n  try { if (W._gcEstSigned) W._gcEstSigned.paintBuilder(curRec()); } catch (e) { warn(e); }   /* patch ESTSIGNED */\n"),
 ("    var e = x.e, st = low(e.status || 'draft');\n    if (M.fStatus === 'open'", "    var e = x.e, st = esIs(e) ? 'signed' : low(e.status || 'draft');   /* patch ESTSIGNED */\n    if (M.fStatus === 'open'"),
 ("""        else if (k === 'pdf') { try { if (W._gcEstPdfOpenId)""", """        else if (k === 'co') { if (W._gcEstSigned) W._gcEstSigned.changeOrder(id); }   /* patch ESTSIGNED */
        else if (k === 'pdf') { try { if (W._gcEstSigned && W._gcEstSigned.is(id) && W._gcEstSigned.open(id)) return; if (W._gcEstPdfOpenId)"""),
 ("""data-ac="open" data-id="' + esc(e.id) + '">Open</button>' + (canDel(e) ?""", """data-ac="open" data-id="' + esc(e.id) + '">' + (esIs(e) ? '👁 Look' : '✏ Edit') + '</button>' + (esIs(e) ? '<button type="button" data-ac="co" data-id="' + esc(e.id) + '">🔁 Change order</button>' : '') + (canDel(e) && !esIs(e) ?"""),
 ("""data-ac="pdf" data-id="' + esc(e.id) + '">📄 PDF</button>' +\n        (x.fl.length ?""", """data-ac="pdf" data-id="' + esc(e.id) + '">' + (esIs(e) ? '✍️ Signed copy' : '📄 PDF') + '</button>' +\n        (x.fl.length && !esIs(e) ?"""),
 ("'No job linked yet', 'saves by itself'].join", "'No job linked yet', esIs(rec) ? 'to look at only' : 'saves by itself'].join"),
 # the builder's own save
 ("function doSave(update){\n", "function doSave(update){\n  try{ var _esr=window._gcEstSigned&&openSlots[activeSlot]&&estimates.filter(function(x){return x&&x.id===openSlots[activeSlot]._savedEstId;})[0]; if(_esr&&window._gcEstSigned.is(_esr)){ closeModal('save-modal'); return false; } }catch(_ese){}   /* patch ESTSIGNED: a signed estimate is never saved over */\n"),
 # an edit keeps what the estimate already was: its sent PDFs, its version, its uploaded paper, its portal choice
 ("'propTerms','payTerms','drawPlan','clientPhone'].forEach(function(k){ if(_prev[k]", "'propTerms','payTerms','drawPlan','clientPhone',/* patch ESTSIGNED */'sentPdfs','sentPdf','sentDate','sentBy','sentVia','portalPostedAt','portalShare','portalHide','customerSees','customerSeesBy','customerSeesAt','sourceRef','sourceName','sourceType','sourceHash','estin','quick','version','versionOf','versionFrom','versionAt','versionBy','createdBy','autoPO','signedTwinKeep','statusBefore'].forEach(function(k){ if(_prev[k]"),
 # a status the box has no choice for ("Sent", "Viewed") stays what it was when the estimate is opened and saved again
 ("  qs('ej-status').value=f.status||'Draft';qs('ej-notes')", "  (function(b,v){ if(!Array.prototype.some.call(b.options||[],function(o){return o.value===v||o.text===v;})){ var o=document.createElement('option');o.value=v;o.textContent=v;b.appendChild(o); } b.value=v; })(qs('ej-status'),f.status||'Draft');qs('ej-notes')"),
 # the older PDF viewer
 ("""color:#9ab">' + esc(sub || '') + '</div></div>'\n    + '<a id="gc-est-pdf-tab\"""", """color:#9ab">' + esc(sub || '') + '</div></div>'\n    + (window._gcEstSigned ? window._gcEstSigned.viewerBtn('') : '')   /* patch ESTSIGNED: ✏ Edit estimate */\n    + '<a id="gc-est-pdf-tab\""""),
 ("window._gcEstPdfOpen = async function(est){\n  if(!est) return null;\n", "window._gcEstPdfOpen = async function(est){\n  if(!est) return null;\n  if(window._gcEstSigned){ window._gcEstSigned.cur(est.id); if(window._gcEstSigned.is(est) && window._gcEstSigned.open(est.id)) return null; }   /* patch ESTSIGNED */\n"),
 # one entry per job: its status word
 ("function stat(e){\n  var st = low(e && e.status);\n", "function stat(e){\n  var st = low(e && e.status);\n  try { if (e && W._gcEstSigned && W._gcEstSigned.is(e)) return 'signed'; } catch (x) {}   /* patch ESTSIGNED */\n"),
]
BLK = [  # (copy file, old, new): index.html and the block's own file
 ('tools/estpdf_tail.js', "    var e = estById(estId) || { id: estId }, v = versions(e), c = v[v.length - 1], h = '';\n", "    if (W._gcEstSigned && W._gcEstSigned.paintCard(el, estId)) return;   /* patch ESTSIGNED: a signed estimate */\n    var e = estById(estId) || { id: estId }, v = versions(e), c = v[v.length - 1], h = '';\n"),
 ('tools/estpdf_tail.js', """data-ep="edit">✏ Open estimate</button>';""", """data-ep="edit" style="font-weight:700">✏ Edit estimate</button>';"""),
 ('tools/estpdf_tail.js', "function openCard(estId, pid){ var e = estById(estId);", "function openCard(estId, pid){ var e = estById(estId); if (e && W._gcEstSigned && W._gcEstSigned.is(e) && W._gcEstSigned.open(e.id)) return null;"),
 ('tools/estpdf_tail.js', "function view(estId, verId){\n  var e = estById(estId); if (!e) return null;\n", "function view(estId, verId){\n  var e = estById(estId); if (!e) return null;\n  if (!verId && W._gcEstSigned && W._gcEstSigned.is(e) && W._gcEstSigned.open(e.id)) return null;   /* patch ESTSIGNED: the signed copy took its place */\n"),
 ('tools/estpdf_tail.js', "esc(c.sha256.slice(0, 10)) : '') + '</div></div>' +\n", "esc(c.sha256.slice(0, 10)) : '') + '</div></div>' + (W._gcEstSigned ? W._gcEstSigned.viewerBtn(e.id) : '') +\n"),
 ('tools/estpdf_tail.js', "  if (!e) { toast('Estimate not found — open it once, then Send.', true); return; }\n", "  if (!e) { toast('Estimate not found — open it once, then Send.', true); return; }\n  if (W._gcEstSigned && W._gcEstSigned.is(e)) { toast('This estimate is signed. To add something, make a 🔁 change order.', true); return; }   /* patch ESTSIGNED */\n"),
 ('tools/estpdf_tail.js', "uploadSent: uploadSent,", "uploadSent: uploadSent, contentSig: contentSig,"),
 ('tools/jobest.js', "function signedDocFor(e){ var ids", "function lock(e){ try { return W._gcEstSigned ? W._gcEstSigned.info(e) : null; } catch (x) { return null; } }   /* patch ESTSIGNED */\nfunction signedDocFor(e){ var g = lock(e); if (g && g.doc) return g.doc; var ids"),
 ('tools/jobest.js', "function statusOf(e){\n  var st = low(e.status);\n", "function statusOf(e){\n  var st = low(e.status); if (lock(e)) return 'signed';\n"),
 ('tools/jobest.js', "status: st, at: whenOf(e, st)", "status: st, locked: !!lock(e), at: whenOf(e, st)"),
 ('tools/jobest.js', "edit: statusOf(e) === 'draft' ? function(){ edit(e.id); }", "edit: !lock(e) ? function(){ edit(e.id); }"),
 ('tools/jobest.js', "  var e = allEsts()[s(id)]; if (!e) return false; var pid = pidOf(e);\n  close();\n", "  var e = allEsts()[s(id)]; if (!e) return false; var pid = pidOf(e);\n  if (lock(e)) { toast('This estimate is signed. To add something, make a 🔁 change order.'); return false; }   /* patch ESTSIGNED */\n  close();\n"),
 ('tools/jobest.js', """'<div class="ac"><button type="button" class="sm" data-je="ver" data-id="' + esc(x.id) + '">⧉ New version</button>' + (x.status === 'draft' ?""", """'<div class="ac">' + (x.locked ? '<button type="button" class="sm" data-je="co" data-id="' + esc(x.id) + '">🔁 Change order</button>' : '<button type="button" class="sm" data-je="ver" data-id="' + esc(x.id) + '">⧉ New version</button>') + (!x.locked ?"""),
 ('tools/jobest.js', "    vers.map(function(x){ return '<button type=\"button\" class=\"c\" data-je=\"ver\"", "    vers.filter(function(x){ return !x.locked; }).map(function(x){ return '<button type=\"button\" class=\"c\" data-je=\"ver\""),
 ('tools/signedrep_block.js', "    return save(list, ids).then(function(n){ ST.saved += n || 0; });", "    return save(list, ids).then(function(n){ ST.saved += n || 0; if (n && W._gcEstSigned) W._gcEstSigned.sync(); });   /* patch ESTSIGNED: the estimate that copy signs */"),
]
def sub(t, a, b, where):
    if b in t: return t
    assert t.count(a) == 1, (where, t.count(a), a[:90]); return t.replace(a, b)
t = t0 = rd('index.html')
files = {}
for a, b in IDX: t = sub(t, a, b, 'index.html')
for f, a, b in BLK:
    t = sub(t, a, b, 'index.html ' + f); files.setdefault(f, rd(f)); files[f] = sub(files[f], a, b, f)
B = '<script id="gc-patch-estsigned">\n' + rd('tools/estsigned.js') + '</script>\n'
m = re.search(r'<script id="gc-patch-estsigned">\n.*?</script>\n', t, re.S)
t = t[:m.start()] + B + t[m.end():] if m else t + ('' if t.endswith('\n') else '\n') + B
if t == t0: print('ESTSIGNED already patched')
else: open(os.path.join(R, 'index.html'), 'w', encoding='utf-8', newline='').write(t); print('ESTSIGNED patched')
for f, x in files.items():
    if x != rd(f): open(os.path.join(R, f), 'w', encoding='utf-8', newline='').write(x); print(f + ' updated')
