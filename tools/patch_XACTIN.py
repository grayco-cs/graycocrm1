#!/usr/bin/env python3
"""patch XACTIN (owner 12/24: Xactimate into the CRM by itself): every estimate file (PDF, Excel, ESX) goes through one reader without a key
(xactread-core.js) and one door (xactin-ui.js): drop, picker or claims@. Scans keep the second reader. "Delete claim" becomes an archive with
undo. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what, k=1):
    global t, n
    if b in t or 'patch XACTCMP' in t: return   # XACTCMP comes after this one and changes some of its lines
    if t.count(a) != k: sys.exit('XACTIN: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1

# lines remember the page they are on; estimates waiting for a look travel with the claim
once("""    recoverable: x.recoverable !== false && !/non.?rec/i.test(s(x.depType || x.dep_type)) };
}""", """    recoverable: x.recoverable !== false && !/non.?rec/i.test(s(x.depType || x.dep_type)), page: num(x.page) || undefined /* patch XACTIN */ };
}""", 'normLine')
once("""'contents', 'photosReq'];
/* a claim edited""", """'contents', 'photosReq', 'estIn' /* patch XACTIN: came by e-mail, waits for "Looks right" */];
/* a claim edited""", 'SUBLISTS')

# the claims app's importers: our reader first
once("""function importPdf(claimId, file, onStep, side){
  onStep = onStep || function(){};""", """/* patch XACTIN: the reader without a key first; only a scan goes on to the second reader */
function ownImport(claimId, file, side, onScan){
  var c = claim(claimId); if (!c) return Promise.reject(new Error('claim not found'));
  return window._gcXactIn.read(file).then(function(r){
    if (!r.ok) return onScan && r.kind === 'scan' ? onScan() : Promise.reject(new Error(r.why));
    var est = r.est, pick = side === 'carrier' || side === 'grayco'; est.side = pick ? side : detectSide(est, c); est.sideFrom = pick ? 'picked' : (est.side ? 'detected' : '');
    var keep = typeof window._gcStoreFile === 'function' ? window._gcStoreFile(file, { kind: 'doc', pid: c.projectId, name: file.name }).then(function(m){ est.fileRef = (m && m.ref) || ''; }, function(){}) : Promise.resolve();
    return keep.then(function(){ return addEstimate(claimId, est); }).then(function(){ if (est.fileRef) addDoc(claimId, { kind: 'estimate', name: file.name, ref: est.fileRef, type: file.type || '', size: file.size, estimateId: est.id }); return est; });
  });
}
function importPdf(claimId, file, onStep, side, opt){
  onStep = onStep || function(){};
  if (!IMPORTER && window._gcXactIn && !(opt && opt.scan)) { onStep('Reading ' + file.name + '…'); return ownImport(claimId, file, side, function(){ return importPdf(claimId, file, onStep, side, { scan: true }); }); }""", 'importPdf')
once("onStep('Claude is reading the estimate (about a minute)…');", "onStep('Reading the scan (about a minute)…');", 'the scan step')
once("rej(new Error(s(r.error) || 'Claude could not read this PDF.'))", "rej(new Error(s(r.error) || 'This scan could not be read.'))", 'the scan error')
once("rej(new Error('No answer after 6 minutes — try again, or check ANTHROPIC_API_KEY on Netlify.'))", "rej(new Error('No answer after 6 minutes. Try again.'))", 'the scan wait')
once("""function importEsx(claimId, file, side){
  var c = claim(claimId); if (!c) return Promise.reject(new Error('claim not found'));
  return file.arrayBuffer()""", """function importEsx(claimId, file, side){
  var c = claim(claimId); if (!c) return Promise.reject(new Error('claim not found'));
  if (!IMPORTER && window._gcXactIn && /\\.(xlsx|csv)$/i.test(file.name)) return ownImport(claimId, file, side);   /* patch XACTIN: the Excel export */
  return file.arrayBuffer()""", 'importEsx')

# an estimate that came by e-mail: same reader; a layout nobody has looked at yet, or totals that do not agree, waits for one look
once("""  var read = f.kind === 'esx' ? fileBytesOf(f.ref)""", """  if (!IMPORTER && window._gcXactIn) return ownInbound(claimId, x, f, meta);   /* patch XACTIN */
  var read = f.kind === 'esx' ? fileBytesOf(f.ref)""", 'importInbound')
once("""function readPdfRef(claimId, f){""", """/* patch XACTIN: read here; clear → the next version (and compared); not looked at yet → claim.estIn (nothing on the claim changes) */
function ownInbound(claimId, x, f, meta){
  if (arr((claim(claimId) || {}).estIn).some(function(q){ return q.id === meta.id; })) return Promise.resolve();
  return fileBytesOf(f.ref).then(function(b){ return window._gcXactIn.read(b, f.name); }).then(function(r){
    if (!r.ok && r.kind === 'scan' && f.kind !== 'esx') return readPdfRef(claimId, f).then(function(raw){ return { est: normEstimate(raw, meta), wait: true }; }, function(){ return { why: r.why }; });
    return r.ok ? { est: r.est, wait: !window._gcXactIn.clear(r.R) } : { why: r.why };
  }).then(function(r){
    var fromUs = /@grayco-cs\\.com$/i.test(s(x.from && x.from.email)), side = r.est ? detectSide(r.est, claim(claimId)) : ''; side = side === 'grayco' && !fromUs ? 'carrier' : side || (fromUs ? '' : 'carrier');
    if (!r.est || r.wait || !side) return mutate(claimId, function(cc){ if (arr(cc.estIn).some(function(q){ return q.id === meta.id; })) return; cc.estIn = arr(cc.estIn).concat([{ id: meta.id, at: s(x.at) || nowIso(), name: f.name, ref: f.ref, type: s(f.type), from: s(x.from && (x.from.name || x.from.email)), mailId: x.id, side: side, status: 'wait', why: s(r.why) }]); });
    var est = Object.assign(r.est, { id: meta.id, label: meta.label, fileName: f.name, fileRef: f.ref, inbound: x.id, by: meta.by, side: side, sideFrom: 'e-mail' });
    return addEstimate(claimId, est).then(function(){ return side === 'carrier' ? autoCompare(claimId, est.id, x) : null; });
  });
}
function readPdfRef(claimId, f){""", 'readPdfRef')
once("""_test: { IB: IB, setSender""", """_test: { importer: function(){ return IMPORTER; } /* patch XACTIN */, IB: IB, setSender""", '_test')

# every picker takes the Excel export too and goes through the one door
once("""  function doImport(c, kind, file){""", """  function doImport(c, kind, file){
    if (!IMPORTER && window._gcXactIn && file) return window._gcXactIn.take([file], { A: A, claimId: c.id });   /* patch XACTIN */""", 'doImport')
once("""  X.ins4bulk = function(A, v, t){ var f = t.files; var r = bulk(A, f);""", """  X.ins4bulk = function(A, v, t){ var f = Array.prototype.slice.call(t.files || []); var r = oneDoor() ? W._gcXactIn.take(f, W._gcXactIn.ctxOf(A)) : bulk(A, f); /* patch XACTIN */""", 'ins4bulk')
once("""    if (!files.length || !c) return;
    /* one upload at a time""", """    if (!files.length || !c) return;
    if (oneDoor()) return W._gcXactIn.take(files, { A: A, claimId: c.id });   /* patch XACTIN */
    /* one upload at a time""", 'ins4bxup')
once("""function importRead(claimId, file, r, side){""", """function oneDoor(){ try { return !!W._gcXactIn && !G()._test.importer(); } catch (e) { return false; } }   /* patch XACTIN */
function importRead(claimId, file, r, side){""", 'importRead')
once("""est.side = side === 'carrier' || side === 'grayco' ? side : (G().cmp && G().cmp.detectSide ? G().cmp.detectSide(est, c) || 'carrier' : 'carrier');""", """est.side = side === 'carrier' || side === 'grayco' ? side : (G().cmp && G().cmp.detectSide ? G().cmp.detectSide(est, c) || 'carrier' : 'carrier'); est.sideFrom = est.sideFrom || (side ? 'picked' : 'detected');   /* patch XACTIN */""", 'importRead side')
once("""matchClaim: matchClaim, importRead: importRead,""", """matchClaim: matchClaim, importRead: importRead, markLead: markLead, pdfjs: pdfjs /* patch XACTIN */,""", '_gcIns4b')
once("""tpa: f.tpa, leadId: f.leadId });
  return go.then(""", """tpa: f.tpa, leadId: f.leadId, pm: f.pm /* patch XACTIN */ });
  return go.then(""", 'quickCreate pm')
once("""clientEmail: s(f.email), address: s(f.address), status: 'bidding', type: 'Insurance Restoration',""", """clientEmail: s(f.email), address: s(f.address), pm: s(f.pm) /* patch XACTIN */, status: 'bidding', type: 'Insurance Restoration',""", 'makeProject pm')
once("""<label class="ins4-btn ins4b-big" title="ESX or PDF — many at once">⬆ Upload Xactimate files<input type="file" multiple accept=".esx,.pdf,application/pdf,application/zip" data-a="ins4bulk\"""", """<label class="ins4-btn ins4b-big" title="PDF, Excel or ESX, many at once. You can also drop them anywhere on this page.">⬆ Add estimate files<input type="file" multiple accept=".esx,.pdf,.xlsx,.csv,application/pdf,application/zip" data-a="ins4bulk\"""", 'the list picker')
once("""⬆ Upload ESX or PDF<input type="file" multiple accept=".esx,.pdf,application/pdf,application/zip" data-a="ins4bxup\"""", """⬆ Add an estimate file<input type="file" multiple accept=".esx,.pdf,.xlsx,.csv,application/pdf,application/zip" data-a="ins4bxup\"""", 'the claim picker')
RUN = ("""function runImport(prog, claimId, file, kind){
  var program = PROG[prog].name;
  if (!file) return Promise.resolve(null);""", """function runImport(prog, claimId, file, kind){
  var program = PROG[prog].name;
  if (!file) return Promise.resolve(null);
  if (prog === 'xact' && W._gcXactIn && G() && G()._test.importer && !G()._test.importer()) return W._gcXactIn.take([file], { A: apps().filter(function(a){ return a && !a.dead && a.root && a.root.isConnected; })[0], claimId: claimId });   /* patch XACTIN */""")
once(RUN[0], RUN[1], 'runImport')

# "Delete this claim" → archive, undo on the page, no browser pop-up
once("""case 'delclaim': if (!c || !window.confirm('Delete this claim? The project stays; the claim is removed for everyone.')) return; return deleteClaim(c.id).then(function(){ A.S.screen = 'board'; A.S.claimId = ''; A.render(true); });""",
 """case 'delclaim': if (!c) return; return archiveClaim(c.id, true).then(function(){ A.S.screen = 'board'; A.S.claimId = ''; A.S.undo = { id: c.id, name: claimTitle(c) }; A.render(true); });   /* patch XACTIN: archive, never delete */
      case 'unarchive': return archiveClaim(v, false).then(function(){ A.S.undo = null; A.S.screen = 'claim'; A.S.claimId = v; A.render(true); });""", 'delclaim')
once("""function deleteClaim(id){""", """function archiveClaim(id, on){ return mutate(id, function(c){ c.deleted = !!on; if (on) { c.archivedAt = nowIso(); c.archivedBy = myName(); } else { c.restoredAt = nowIso(); c.restoredBy = myName(); } }); }   /* patch XACTIN */
function deleteClaim(id){""", 'archiveClaim')
once("""data-a="delclaim">Delete claim</button>""", """data-a="delclaim">Archive this claim</button>""", 'the button')

once("""<script id="gc-patch-statelic">""", """<script src="xactread-core.js" defer></script><script src="xactin-ui.js" defer></script>   <!-- patch XACTIN: Xactimate files (PDF, Excel, ESX) read without a key, one door into the claim -->
<script id="gc-patch-statelic">""", 'the script tags')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
# the word-for-word copy of the Xactimate / MICA buttons (tools/xactbtn_tail.js)
T = os.path.join(R, 'tools', 'xactbtn_tail.js'); x = open(T, encoding='utf-8', newline='').read()
if RUN[1] not in x:
    if x.count(RUN[0]) != 1: sys.exit('XACTIN: tools/xactbtn_tail.js')
    open(T, 'w', encoding='utf-8', newline='').write(x.replace(RUN[0], RUN[1]))
print('XACTIN patched (%d)' % n if n else 'XACTIN already patched')
