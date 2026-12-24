#!/usr/bin/env python3
"""patch XACTSKETCH (owner 12/24: "If there is a sketch itself download from Xactimate when it's in our CRM it should transfer too"): the CRM page's part.
Sketch files (.dxf .esx .skx .sfz, a ZIP, a PDF with only the floor plan) may be picked wherever an estimate may, keep their ending in the file store, travel with
the claim (claim.sketches) and go on the claim of the e-mail they came with. The work is in xactread-core.js, xactin-ui.js, _lib/sketchin.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what, k=1):
    global t, n
    if b in t: return
    if t.count(a) != k: sys.exit('XACTSKETCH: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
# the file store: these endings stay as they are (bytes as before: octet-stream)
once("msg: 'application/vnd.ms-outlook', bin: 'application/octet-stream' };", "msg: 'application/vnd.ms-outlook', bin: 'application/octet-stream', dxf: 'application/octet-stream', esx: 'application/octet-stream', skx: 'application/octet-stream', sfz: 'application/octet-stream' /* patch XACTSKETCH */ };", 'MIME')
once("""'estIn' /* patch XACTIN: came by e-mail, waits for "Looks right" */];""", """'estIn' /* patch XACTIN: came by e-mail, waits for "Looks right" */, 'sketches' /* patch XACTSKETCH */];""", 'SUBLISTS')
# the pickers. A phone knows none of these endings and would grey them out: so any file may be picked, and one that is not right is told so
once("""⬆ ESX file<input type="file" accept=".esx,application/zip" """, """⬆ ESX or sketch file<input type="file" accept=".esx,.dxf,.skx,.sfz,.zip,application/zip,*/*" """, 'ESX picker', 2)
once("""accept=".esx,.pdf,.xlsx,.csv,application/pdf,application/zip" """, """accept=".esx,.pdf,.xlsx,.csv,.dxf,.skx,.sfz,.zip,application/pdf,application/zip,*/*" """, 'estimate picker', 2)
once("""name: 'Xactimate', accept: '.pdf,.esx,application/pdf' }""", """name: 'Xactimate', accept: '.pdf,.esx,.dxf,.skx,.sfz,.zip,application/pdf,*/*' }""", 'Xactimate button')
for a in ('data-bp-upfile', 'data-nb-file'):
    once(a + ' multiple accept=".pdf,.png,.jpg,.jpeg,.heic,.heif,.webp,.tif,.tiff,.dwg,.dxf,.zip,', a + ' multiple accept=".pdf,.png,.jpg,.jpeg,.heic,.heif,.webp,.tif,.tiff,.dwg,.dxf,.esx,.skx,.sfz,.zip,', a)
once("var UP_RE = /\\.(pdf|png|jpe?g|heic|heif|webp|tiff?|dwg|dxf|zip|docx?|xlsx?)$/i;", "var UP_RE = /\\.(pdf|png|jpe?g|heic|heif|webp|tiff?|dwg|dxf|esx|skx|sfz|zip|docx?|xlsx?)$/i;", 'UP_RE', 2)
# a mail a person puts on a claim: its sketch goes on claim.sketches, with the same id as the server gives it
once("return f.ref && (f.kind === 'xactimate' || f.kind === 'esx') ? importInbound(", "return f.ref && (f.kind === 'xactimate' || f.kind === 'esx' || f.kind === 'sketch' /* patch XACTSKETCH */) ? importInbound(", 'applyInbound')
once("""  if (arr((claim(claimId) || {}).estIn).some(function(q){ return q.id === meta.id; })) return Promise.resolve();
  return fileBytesOf(f.ref).then(function(b){ return window._gcXactIn.read(b, f.name); }).then(function(r){
""", """  if (arr((claim(claimId) || {}).estIn).some(function(q){ return q.id === meta.id; })) return Promise.resolve();
  if (arr((claim(claimId) || {}).sketches).some(function(q){ return q.id === 'SK-' + s(meta.id).slice(4); })) return Promise.resolve();   /* patch XACTSKETCH */
  var skDone = null; return fileBytesOf(f.ref).then(function(b){ return window._gcXactIn.read(b, f.name); }).then(function(r){
    if (r.sk) { var c0 = claim(claimId) || {}, no = function(v){ return low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }; if (no(r.sk.claimNumber) && no(c0.claimNumber) && no(r.sk.claimNumber) !== no(c0.claimNumber)) return { why: 'It carries claim number ' + r.sk.claimNumber + ', this claim is ' + s(c0.claimNumber) + '.', sketch: true };
      skDone = window._gcXactIn.addSketch(claimId, { id: 'SK-' + s(meta.id).slice(4), type: r.sk.type, open: !!r.sk.open, ref: f.ref, name: s(f.name), size: num(f.size), at: nowIso(), updatedAt: nowIso(), by: meta.by, via: f.zip ? 'zip' : 'mail', proof: window._gcXactIn.proofOf(r.sk, c0, 'mail'), claimNumber: s(r.sk.claimNumber), lossAddress: s(r.sk.lossAddress), estId: '', say: s(r.sk.say) }, r.sk.type === 'esx'); return skDone.then(function(){ return null; }); }   /* patch XACTSKETCH */
""", 'ownInbound')
once("""    return r.ok ? { est: r.est, wait: !window._gcXactIn.clear(r.R) } : { why: r.why };
  }).then(function(r){
""", """    return r.ok ? { est: r.est, wait: !window._gcXactIn.clear(r.R) } : { why: r.why };
  }).then(function(r){
    if (!r) return null;   /* patch XACTSKETCH: it was a sketch, done */
""", 'ownInbound end')
once("""side: side, status: 'wait', why: s(r.why) }]); });""", """side: side, status: 'wait', why: s(r.why), sketch: r.sketch /* patch XACTSKETCH */ }]); });""", 'estIn')
# the page's own part for an estimate the server took out of the Files (as for an e-mail), and which text it carries
once("del: deleteClaim, update: mutate,\n", "del: deleteClaim, update: mutate, settle: settleInbound /* patch XACTSKETCH */,\n", 'settle')
once("text: 'The adjuster’s estimate came by e-mail.' + (r ? '' : ' Add our estimate to compare them.') }; }", "text: 'The adjuster’s estimate ' + (x.via === 'files' /* patch XACTSKETCH */ ? 'came in from the Files.' : 'came by e-mail.') + (r ? '' : ' Add our estimate to compare them.') }; }", 'settle text')
# the marks: the page looks at its own lists right after one was saved or came in (no timer, nothing read); the bulk pulls leave the mark rows out
once("""function learn(key, value){
""", """function skChanged(key){ try { if (W._gcXactIn && W._gcXactIn.changed) W._gcXactIn.changed(key); } catch (e) {} }   /* patch XACTSKETCH: a file in the Files that may be an estimate or a sketch */
function learn(key, value){ skChanged(key);
""", 'learn')
once("if (hs[i] && r && r.key) KNOWN[s(r.key)] = hs[i]; }); else send.forEach(", "if (r && r.key) skChanged(r.key); if (hs[i] && r && r.key) KNOWN[s(r.key)] = hs[i]; }); else send.forEach(", 'saved')
once("add += '&key=not.like.gc_activity_*&key=not.like.gc_problem_*';", "add += '&key=not.like.gc_activity_*&key=not.like.gc_problem_*&key=not.like.gc_skm_*' /* patch XACTSKETCH */;", 'bulk')
if n: open(P, 'w', encoding='utf-8', newline='').write(t); print('XACTSKETCH: %d places' % n)
else: print('XACTSKETCH: already patched')
