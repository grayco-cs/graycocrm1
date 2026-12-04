#!/usr/bin/env python3
"""Idempotent patch FIELDPASTE (owner 12/4) — see the header of tools/fieldpaste_tail.js.

  python3 tools/patch_FIELDPASTE.py [index.html]

  · tools/fieldpaste_tail.js → <script id="gc-patch-fieldpaste"> right after the CONTRACTAMT script.
  · GrayCo Field home: 📋 Paste a text → new job — PMFIELD's quick tiles (PM / admin / insurance / mitigation / environmental homes) and
    ROLEAPPS' estimator / office homes.
  · ESTIN (the estimate upload door): the read text goes back with the file; the picture reader also says whether the paper is
    signed ([SIGNED] / [NOT SIGNED]); an upload that reads as SIGNED (or 📐 Estimate → ✍️ Signed contract) is stored as a contract
    (estimate status signed + a "Signed contract" paper in Files & Docs — never a proposal to sign), its start date offered; every
    uploaded paper on a job is on its Files & Docs at once (it was only added once a proposal was made — a photo that needed a look
    never showed); window._gcEstin.signBackfill() for papers uploaded since the contract-amount release (run by CONTRACTAMT's admin
    backfill).
  · GrayCo Field 📐 Estimate: + ✍️ Signed contract (photo / PDF).
  · CONTRACTAMT (tools/contractamt_tail.js, the same edits): the "Signed contract" paper ESTIN files with a signed estimate is not
    counted a second time; its admin backfill also asks ESTIN to re-read today's uploads for a signature.
  · ESTFLOW (tools/estflow.js, the same edits): 📄 Paperwork's Change Order form was made without its job (always empty → "That paper
    could not be made on this computer."); the lien notice is caught where the document library now opens it; a paper that still
    cannot be made says why and what to do; a signed upload shows as the contract.
  · The "Job setup incomplete" alert: a start date written on the signed contract is named.
Every anchor must occur exactly once; a change already in the file is left as it is. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
before = src
MARK = '<script id="gc-patch-fieldpaste">'
tail = open(os.path.join(HERE, 'fieldpaste_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'


def rep(old, new):
    global src
    if new in src:
        return
    n = src.count(old)
    assert n == 1, (n, old[:140])
    src = src.replace(old, new)


# ── the script (a copy already there is replaced by the current one) ──
assert src.count(MARK) <= 1, 'FIELDPASTE script twice'
if MARK in src:
    a = src.index(MARK) + len(MARK) + 1; b = src.index('\n</script>', a)
    src = src[:a] + tail + src[b:]
else:
    open_tag = '<script id="gc-patch-contractamt">\n'
    assert src.count(open_tag) == 1, ('CONTRACTAMT script', src.count(open_tag))
    a = src.index(open_tag); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + MARK + '\n' + tail + '\n</script>' + src[b:]

# ── the Field homes: 📋 Paste a text → new job ──
rep("  ['appt', '📅', 'New appointment', 'Estimate · inspection · walkthrough'],\n",
    "  ['paste', '📋', 'Paste a text → new job', 'Customer · phone · address · scope read from a text'],   /* patch FIELDPASTE */\n"
    "  ['appt', '📅', 'New appointment', 'Estimate · inspection · walkthrough'],\n")
rep("  if (a === 'lead') return newLead();\n}",
    "  if (a === 'lead') return newLead();\n"
    "  if (a === 'paste') { closeSheets(); if (W._gcFieldPaste && W._gcFieldPaste.open()) return; toast(W._gcFieldPaste ? 'Your role does not make jobs or leads — ask the office.' : 'Paste a text is not on this phone yet — reload.'); return; }   /* patch FIELDPASTE */\n}")
rep("  myleads:   { ic: '📥', l: 'My leads',",
    "  pastejob:  { ic: '📋', l: 'Paste a text → new job', sub: 'Customer · phone · address · scope', show: function(){ return mode() === 'field' && !!(W._gcFieldPaste && W._gcFieldPaste.canMake()); }, run: function(){ W._gcFieldPaste.open(); } },   /* patch FIELDPASTE */\n"
    "  myleads:   { ic: '📥', l: 'My leads',")
rep("  est:    ['speak', 'sendest', 'newcust', 'bids', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],",
    "  est:    ['pastejob', 'speak', 'sendest', 'newcust', 'bids', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],   /* patch FIELDPASTE: + 📋 */")
rep("  office: ['speak', 'appr', 'msgs', 'match', 'todo'],   /* SPEAKTILE: 🎤 Speak (GrayCo Field only) */",
    "  office: ['pastejob', 'speak', 'appr', 'msgs', 'match', 'todo'],   /* SPEAKTILE: 🎤 Speak (GrayCo Field only) · FIELDPASTE: 📋 */")

# ── ESTIN: a signed upload is a contract; every uploaded paper is on the job ──
rep("return store.then(function(ref){ return { ok: true, rd: rd, ref: ref, name: file.name, type: file.type, hash: hash, have: have || same, similar: !!same }; });",
    "return store.then(function(ref){ return { ok: true, rd: rd, ref: ref, name: file.name, type: file.type, hash: hash, have: have || same, similar: !!same, text: s(t.text).slice(0, 60000) }; });   /* patch FIELDPASTE: + the text (is it signed?) */")
rep("Include the customer, address, e-mail, phone and the total. Text only, no commentary.';",
    "Include the customer, address, e-mail, phone and the total. Text only, no commentary.' +\n"
    "    ' At the very end add one line: [SIGNED] when the paper carries a customer\\'s handwritten or electronic signature (or a signed date), [NOT SIGNED] when its signature lines are blank, and the start / commencement date if one is written.';   /* patch FIELDPASTE */")
SIGNED_JS = r"""/* ── patch FIELDPASTE: an uploaded paper that reads as SIGNED (or the uploader picked ✍️ Signed contract) is the job's CONTRACT ──
   the estimate is marked signed (CONTRACTAMT makes its total the contract and moves a bidding / estimating job to active, logged, admin ↩ Undo);
   the paper goes in Files & Docs as "Signed contract"; never a proposal to sign. Every uploaded paper on a job is in Files & Docs at once. */
function srcDocOf(e, at){ return { id: 'DESRC_' + e.id, pid: e.pid, projectId: e.pid, estimateId: e.id, cat: 'Estimates', name: 'Estimate source — ' + (s(e.sourceName) || 'file'), ref: e.sourceRef, type: s(e.sourceType), uploadedAt: at || nowIso(), uploaded: today(), by: s(e.by) || 'Upload', source: 'estin-source', portalShare: false, noNotice: true, confirmed: true }; }
function srcDoc(e){ if (!e || !s(e.sourceRef) || !s(e.pid) || docs().some(function(d){ return d.id === 'DESRC_' + e.id || d.id === 'DSIGN_' + e.id; })) return false; upsertDoc(srcDocOf(e)); return true; }
function markSignedEst(est, g, isNew){
  var at = nowIso(), ch = { status: 'signed', contractStatus: 'signed', customerSigned: true, signedAt: at, contractSignedAt: at, signedVia: 'upload', signedWhy: s(g.why), noSend: true, estinNow: false, signCheckedAt: at };
  if (g.start) ch.startDateOffer = g.start;
  Object.assign(est, ch);
  if (isNew) addEst(est); else setEst(est.id, ch);
  var p = est.pid ? proj(est.pid) : null;
  if (p) {
    upsertDoc({ id: 'DSIGN_' + est.id, pid: p.id, projectId: p.id, estimateId: est.id, cat: 'Contracts', name: 'Signed contract — ' + (s(est.sourceName) || s(est.name) || 'file'), ref: s(est.sourceRef), type: s(est.sourceType),
      uploadedAt: at, uploaded: today(), by: s(est.by) || meName(), source: 'estin-signed', signed: true, signedAt: at, customerSigned: true, contractAmount: totalOf(est), portalShare: false, noNotice: true, confirmed: true });
    if (g.start && !s(p.startDate) && typeof W._gcxPatchJob === 'function') { try { W._gcxPatchJob(String(p.id), { startDateOffer: { date: g.start, file: s(est.sourceName), estId: est.id, at: at } }, 'start date on the signed contract'); } catch (x) {} }
  }
  if (est.estinReview || !(totalOf(est) > 0)) officeTodo('estin_sig_' + est.id, '✍️ Check a signed contract — ' + est.name, (totalOf(est) > 0 ? 'Its amount (' + money(totalOf(est)) + ') was read from ' + (/^image\//.test(s(est.sourceType)) ? 'a photo' : 'the file') + ' — check it on the job (Files & Docs).' : 'No total could be read — type the contract amount on the job.'), est.pid);
  note('Signed contract "' + est.name + '" (' + s(g.why) + ')');
  later(function(){ try { if (W._gcCAmt && W._gcCAmt.run) W._gcCAmt.run(); } catch (x) {} }, 1500);
  return { ok: true, estimate: brief(est), signed: true, review: !!est.estinReview, why: s(g.why), start: s(g.start), total: totalOf(est) };
}
function signedUp(est, res, o){
  var C = W._gcSignedPaper; if (!C || !C.check) return null;
  var g = C.check(res && res.text, { signed: !!(o && o.signed) }); if (!g.signed) return null;
  return markSignedEst(est, g, true);
}
/* the papers uploaded since the contract-amount release that nobody checked for a signature (CONTRACTAMT's admin backfill calls it) */
function signBackfill(o){
  o = o || {};
  var since = Date.parse(o.since || '2026-12-04T04:30:00Z'), out = { checked: 0, signed: [], docs: 0 };
  var UP = /^(upload|upload-photo|email)$/;
  var addMissing = function(){   /* every uploaded paper on a job is in its Files & Docs (a photo that needed a look never was) */
    estList().filter(function(e){ return e && e.deleted !== true && UP.test(s(e.source)) && s(e.pid) && s(e.sourceRef) && proj(e.pid) && !/signed/i.test(s(e.status)) && !docs().some(function(d){ return d.id === 'DESRC_' + e.id || d.id === 'DSIGN_' + e.id; }); })
      .forEach(function(e){ upsertDoc(srcDocOf(e)); out.docs++; });
    return out;
  };
  var L = estList().filter(function(e){ return e && e.deleted !== true && UP.test(s(e.source)) && s(e.pid) && s(e.sourceRef) && !/signed|accept/i.test(s(e.status)) && !e.signCheckedAt && Date.parse(s(e.createdAt || e.savedAt)) >= since; }).slice(0, o.max || 6);
  if (!L.length || typeof W._gcFileBlob !== 'function') return Promise.resolve(addMissing());
  return L.reduce(function(pr, e){
    return pr.then(function(){
      return Promise.resolve(W._gcFileBlob(e.sourceRef)).then(function(b){
        if (!b) return null;
        var f = new File([b], s(e.sourceName) || 'paper', { type: s(e.sourceType) || b.type });
        return fileText(f).then(function(t){
          out.checked++;
          var g = W._gcSignedPaper ? W._gcSignedPaper.check(t && t.text) : { signed: false, why: '' };
          if (g.signed) { var cur = estById(e.id) || e; var cp = Object.assign({}, cur); markSignedEst(cp, g, false); out.signed.push(s(e.id)); return null; }
          setEst(e.id, { signCheckedAt: nowIso(), signCheck: s(g.why).slice(0, 80) }); return null;
        });
      }).catch(function(){ return null; });
    });
  }, Promise.resolve()).then(addMissing);
}
function intakeUpload(file, o){"""
rep("function intakeUpload(file, o){", SIGNED_JS)
rep("    est.estinNow = !est.estinReview;\n    addEst(est); note('Uploaded estimate",
    "    est.estinNow = !est.estinReview;\n"
    "    var _sg = signedUp(est, res, o); if (_sg) return _sg;   /* patch FIELDPASTE: a signed paper is the contract */\n"
    "    est.signCheckedAt = nowIso();\n"
    "    addEst(est); if (est.pid) srcDoc(est);   /* patch FIELDPASTE: the uploaded paper is in the job's Files & Docs at once */ note('Uploaded estimate")
rep("  est.estinReview = !(est.pid || est.leadId); est.estinNow = !toBuilder && !est.estinReview;",
    "  est.estinReview = !(est.pid || est.leadId); est.estinNow = !toBuilder && !est.estinReview;\n"
    "  if (!toBuilder) { var _sg2 = signedUp(est, PENDING.res, o); if (_sg2) { PENDING = null; toast('✍️ Signed contract saved — it is the job\\'s contract now'); open('all'); return est; } }   /* patch FIELDPASTE */")
rep("  makePOs: makePOs, pullInbox: pullInbox, state:",
    "  signed: function(est, g){ return markSignedEst(est, g || { signed: true, why: 'marked signed' }, false); }, signBackfill: signBackfill, srcDoc: srcDoc,   /* patch FIELDPASTE */\n"
    "  makePOs: makePOs, pullInbox: pullInbox, state:")

# ── GrayCo Field 📐 Estimate: ✍️ Signed contract ──
rep("    '<button type=\"button\" data-e=\"upload\"><span class=\"e\">📎</span><span>Upload Word / PDF / photo<small>An estimate made somewhere else</small></span></button>' +",
    "    '<button type=\"button\" data-e=\"upload\"><span class=\"e\">📎</span><span>Upload Word / PDF / photo<small>An estimate made somewhere else</small></span></button>' +\n"
    "    '<button type=\"button\" data-e=\"signed\"><span class=\"e\">✍️</span><span>Signed contract (photo / PDF)<small>The customer signed it — it becomes the contract price and the job goes active</small></span></button>' +   /* patch FIELDPASTE */")
rep("  if (k === 'upload') {\n    if (I && typeof I.upload === 'function') {",
    "  if (k === 'upload' || k === 'signed') {   /* patch FIELDPASTE: ✍️ Signed contract = the same upload, marked signed */\n    var _sgn = k === 'signed';\n    if (I && typeof I.upload === 'function') {")
rep("        toast('📎 Reading the estimate…', 8000);\n        Promise.resolve(I.upload(f, { pid: ctx.pid, jobId: ctx.pid, leadId: ctx.leadId })).then(function(r){\n          if (!r || !r.ok) { toast('Could not read it: ' + s(r && r.error || 'no answer') + '.', 7000); return; }",
    "        toast(_sgn ? '✍️ Reading the signed contract…' : '📎 Reading the estimate…', 8000);\n        Promise.resolve(I.upload(f, { pid: ctx.pid, jobId: ctx.pid, leadId: ctx.leadId, signed: _sgn })).then(function(r){\n          if (!r || !r.ok) { toast('Could not read it: ' + s(r && r.error || 'no answer') + '.', 7000); return; }\n"
    "          if (r.signed) { toast('✍️ Signed contract saved' + (r.total > 0 ? ' — ' + '$' + Number(r.total).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' is the contract and the job goes active' : ' — type the contract amount on the job') + (r.start ? '. Start date on it: ' + r.start + ' (offered on the job)' : '') + '.', 8000); return; }   /* patch FIELDPASTE */")

# ── CONTRACTAMT (the same edits in tools/contractamt_tail.js) ──
rep("    if (s(d.source) === 'portal-signature' || s(d.signRequestId)) return;   /* the portal's own signed copy: the signature above already counts it */",
    "    if (s(d.source) === 'portal-signature' || s(d.signRequestId) || s(d.source) === 'estin-signed') return;   /* the portal's own signed copy: the signature above already counts it · FIELDPASTE: a signed upload counts as its estimate */")
rep("      var docs = liveDocs(await docsList()), L = bfPending(docs);\n      BF.left = L.length;",
    "      if (b === 0 && W._gcEstin && typeof W._gcEstin.signBackfill === 'function') { try { await W._gcEstin.signBackfill(); } catch (e) { warn(e); } }   /* patch FIELDPASTE: today's uploads read again for a signature */\n"
    "      var docs = liveDocs(await docsList()), L = bfPending(docs);\n      BF.left = L.length;")

# ── ESTFLOW (the same edits in tools/estflow.js) ──
rep("    { id: 'co', name: 'Change Order form', make: libDoc('gcb_change_order') },",
    "    { id: 'co', name: 'Change Order form', make: function(){ return libDoc('gcb_change_order')(e, p); } },   /* patch FIELDPASTE: with its job (it was made without one → always empty) */")
rep("  var id = stateOf(p) === 'AR' ? 'ar_prenotice' : 'notice_to_owner', got = null, o0 = W.open, ovl = W._gcDocOverlay;\n"
    "  W.open = function(u){ got = { url: u }; return { document: { write: function(x){ got.html = (got.html || '') + x; }, close: function(){} }, focus: function(){}, print: function(){} }; };\n"
    "  W._gcDocOverlay = function(html){ got = { html: html }; };\n"
    "  var done = function(){ W.open = o0; W._gcDocOverlay = ovl; };",
    "  var id = stateOf(p) === 'AR' ? 'ar_prenotice' : 'notice_to_owner', got = null, o0 = W.open, ovl = W._gcDocOverlay, odh = W._gcOpenDocHTML;\n"
    "  W.open = function(u){ got = { url: u }; return { document: { write: function(x){ got.html = (got.html || '') + x; }, close: function(){} }, focus: function(){}, print: function(){} }; };\n"
    "  W._gcDocOverlay = function(html){ got = { html: html }; };\n"
    "  W._gcOpenDocHTML = function(h){ got = { html: (got && got.html || '') + (Array.isArray(h) ? h.join('') : String(h || '')) }; return true; };   /* patch FIELDPASTE: the library opens its papers here now */\n"
    "  var done = function(){ W.open = o0; W._gcDocOverlay = ovl; W._gcOpenDocHTML = odh; };")
rep("if (!html) { flash(h, 'That paper could not be made on this computer.'); return; }",
    "if (!html) { flash(h, (d ? d.name : 'That paper') + ' could not be made here (its template did not load on this screen) — open it from 📄 Forms & Documents, or reload and try again.'); return; }   /* patch FIELDPASTE: say what to do */")
rep("    if (r && r.status === 'signed') { html = '✅ Signed by the customer in their portal.'; cls = 'ok'; }",
    "    if (r && r.status === 'signed') { html = '✅ Signed by the customer in their portal.'; cls = 'ok'; }\n"
    "    else if (/signed/i.test(s(k.est.status)) && s(k.est.signedVia) === 'upload') { html = '✅ Signed contract uploaded (' + esc(s(k.est.sourceName) || 'Files & Docs') + ') — it is the job\\'s contract.'; cls = 'ok'; }   /* patch FIELDPASTE */")

# ── the "Job setup incomplete" alert names the start date written on the signed contract ──
rep("      if(!p.startDate) missingSetup.push('no start date');",
    "      if(!p.startDate) missingSetup.push('no start date' + (p.startDateOffer && p.startDateOffer.date ? ' (the signed contract says ' + p.startDateOffer.date + ' — open the job to use it)' : ''));   /* patch FIELDPASTE */")

if src == before:
    print('FIELDPASTE: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('FIELDPASTE: patched')
