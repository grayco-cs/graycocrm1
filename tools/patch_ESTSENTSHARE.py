#!/usr/bin/env python3
"""patch ESTSENTSHARE: an estimate that went to the customer is on her portal, to be signed, also when the page that sent it was closed at once.
The page tells the server which paper it is (title, amount, fingerprint); the server puts it in the portal itself (_lib/estpdf.js toPortal).
fold(): a send this list learned from the server gets what the page's own save sets (shared, sent to, how). The same in tools/estpdf_tail.js
where its text has the anchor. A second run prints "already patched"."""
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
E = [
 ("function portalPublish(e, p, row, docId){\n  var title = 'Estimate' + (s(e.num) ? ' #' + s(e.num) : '') + ' — ' + scrub(s(e.name || p.name), wordsFor(e, p));\n",
  "function paperFor(e, p, ref, via, sig){   /* patch ESTSENTSHARE: title and amount of the paper she signs, for the server and for the page's own request */\n"
  "  return { title: ('Estimate' + (s(e.num) ? ' #' + s(e.num) : '') + ' — ' + scrub(s(e.name || p.name), wordsFor(e, p))).slice(0, 120), amount: (isUploadPdf(e) && s(ref) === s(e.sourceRef)) || /upload/i.test(s(via)) ? null : (num(e.totalCharge) || null), contentSig: s(sig) };\n}\n"
  "function portalPublish(e, p, row, docId){\n  var pp = paperFor(e, p, row.ref, row.via), title = pp.title;\n"),
 ("title: title.slice(0, 120), amount: (isUploadPdf(e) && s(row.ref) === s(e.sourceRef)) || /upload/i.test(s(row.via)) ? null : (num(e.totalCharge) || null), lines: [], docRef: row.ref,",
  "title: title.slice(0, 120), amount: pp.amount, lines: [], docRef: row.ref,"),
 ("estimator: s(e.estimator || e.by),\n      pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }).then(",
  "estimator: s(e.estimator || e.by),\n      paper: p ? paperFor(estById(estId) || e, p, f.ref, 'crm-email', csig) : null, pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }).then("),
 ("auto: o.auto === true, pdf: { ref: file.ref, sha256: file.sha256, name: file.name } }).then(",
  "auto: o.auto === true, paper: p ? paperFor(estById(estId) || e, p, file.ref, 'crm-text', csig) : null, pdf: { ref: file.ref, sha256: file.sha256, name: file.name } }).then("),
 ("    setEst(e.id, function(x){ var l = arr(x.sentPdfs).filter(function(y){ return !(s(y.id) === row.id ||",
  "    var share = v.cust === true && !(have && e.portalShare === false) && row.status === 'sent' && /^crm-(email|text)$/.test(row.via);   /* patch ESTSENTSHARE */\n    if (v.paper && s(v.paper.contentSig)) row.contentSig = s(v.paper.contentSig);\n    setEst(e.id, function(x){ var l = arr(x.sentPdfs).filter(function(y){ return !(s(y.id) === row.id ||"),
 ("      return { sentPdfs: l, sentPdf: summary(cur), status: /^(won|signed|accepted|approved|lost|declined)/i.test(s(x.status)) ? x.status : 'Sent', sentDate: s(cur.sentAt || cur.heldAt).slice(0, 10) || x.sentDate }; });",
  "      return Object.assign({ sentPdfs: l, sentPdf: summary(cur), status: /^(won|signed|accepted|approved|lost|declined)/i.test(s(x.status)) ? x.status : 'Sent', sentDate: s(cur.sentAt || cur.heldAt).slice(0, 10) || x.sentDate }, share ? { portalShare: true, sentTo: row.sentTo || x.sentTo, sentMethod: row.via } : {}); });"),
 ("    if (p) fileDoc(e, p, row, v.via === 'portal');", "    if (p) fileDoc(e, p, row, v.via === 'portal' || share);"),
]
for f, must in (('index.html', True), ('tools/estpdf_tail.js', False)):
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); n = 0; skip = 0
    for a, b in E:
        if b in t: continue
        c = t.count(a)
        if c != 1:
            assert not must and c == 0, (f, c, a[:90]); skip += 1; continue
        t = t.replace(a, b); n += 1
    if n: open(p, 'w', encoding='utf-8', newline='').write(t)
    print(f + (': patched (%d)' % n if n else ': already patched') + (', %d not in this copy' % skip if skip else ''))
