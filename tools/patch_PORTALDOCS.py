#!/usr/bin/env python3
"""patch PORTALDOCS (owner 12/2): new documents posted to a job's portals replace UNSIGNED earlier versions (archived, never deleted)
and are added beside SIGNED (or partly signed) ones. The rule: /docver-core.js (shared with the functions).
index.html: loads docver-core.js + the staff helper block (tools/portaldocs_block.html), and
  · 📄 What the customer sees: the post note after ⬆ Upload / switching a file on, the 🔁 versions block, "Keep as a separate paper";
  · Documents already on this job: the 🔁 versions block + a chain line under each file;
  · a new sub agreement: the note.
Idempotent; every anchor must occur exactly once.   python3 tools/patch_PORTALDOCS.py [index.html]"""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'id="gc-patch-portaldocs"'
MARK2 = 'id="gc-patch-portaldocs2"'
if MARK in src and MARK2 in src and '/* patch PORTALDOCS3: Post job files tile */' in src:
    print('already patched'); sys.exit(0)
block = open(os.path.join(root, 'tools', 'portaldocs_block.html'), encoding='utf-8').read().rstrip('\n')
block2 = open(os.path.join(root, 'tools', 'portaldocs2_block.html'), encoding='utf-8').read().rstrip('\n')

def rep(a, b):
    global src
    n = src.count(a)
    assert n == 1, ('anchor count != 1', a[:70], n)
    src = src.replace(a, b)

def stage1():
  # 1. the shared rule + the staff helper, next to the other shared core file
  A = '<script src="bigplans-core.js"></script>'
  rep(A, block + '\n' + A)

  # 2. ⬆ Upload for the customer: the note for what was just posted
  rep("""async function uploadDocs(pid, files, msg){
  var done = 0;""", """async function uploadDocs(pid, files, msg){
  var done = 0;
  var dvBefore = {}; try { (await jobDocs(pid)).forEach(function(d){ dvBefore[d.id] = 1; }); if (window._gcDocVer) await window._gcDocVer.reqs(); } catch (e) {}   /* patch PORTALDOCS */""")
  rep("""  if (done) { msg(done + ' file' + (done > 1 ? 's' : '') + ' added — the customer sees ' + (done > 1 ? 'them' : 'it') + ' now.'); notifySoon(pid); }""",
      """  if (done) { var dvN = ''; try { dvN = window._gcDocVer ? window._gcDocVer.notesFor(await jobDocs(pid), dvBefore, autoShown) : ''; } catch (e) {}   /* patch PORTALDOCS: "Replaces the unsigned Contract v1" */
    msg(done + ' file' + (done > 1 ? 's' : '') + ' added — the customer sees ' + (done > 1 ? 'them' : 'it') + ' now.' + (dvN ? ' 🔁 ' + dvN + '.' : '')); notifySoon(pid); }""")

  # 3. 📄 What the customer sees: the versions block + "Keep as a separate paper"
  rep("""  sh.body.innerHTML = h;
  Array.prototype.forEach.call(sh.body.querySelectorAll('.gcq-share'), function(cb){""", """  try { if (window._gcDocVer) { await window._gcDocVer.reqs(); h += window._gcDocVer.block(docs, { filter: autoShown, keep: true, agreements: p.subAgreements }); } } catch (e) {}   /* patch PORTALDOCS */
  sh.body.innerHTML = h;
  Array.prototype.forEach.call(sh.body.querySelectorAll('.gcq-dv-keep'), function(b){   /* patch PORTALDOCS: this paper is not a new version — it matches nothing */
    b.onclick = async function(){ b.disabled = true; await saveDoc(b.getAttribute('data-id'), function(q){ q.docSlot = ''; q.docSlotBy = me(); q.docSlotAt = new Date().toISOString(); }); toast('Kept as a separate paper — the earlier version is back on the portal.'); openDocs(pid); };
  });
  Array.prototype.forEach.call(sh.body.querySelectorAll('.gcq-share'), function(cb){""")
  rep("""      toast(on ? 'The customer can see “' + (d && d.name || 'the file') + '”.' : 'Hidden from the customer.');""",
      """      toast(on ? 'The customer can see “' + (d && d.name || 'the file') + '”.' : 'Hidden from the customer.');
      if (on && d && window._gcDocVer) { try { window._gcDocVer.flash(window._gcDocVer.noteOne(docs, Object.assign({}, d, { portalShare: true, portalLive: true, portalLiveAt: new Date().toISOString() }), autoShown)); } catch (e) {} }   /* patch PORTALDOCS */""")

  # 4. Documents already on this job: the versions block + a line under each file
  rep("""    html+='<div style="color:#f0c451;font-weight:700;font-size:12px;margin:14px 0 8px;">FILES ('+docs.length+')</div>';""",
      """    try { if (window._gcDocVer) { html+=window._gcDocVer.block(docs,{ agreements: agreements, dark: true }); setTimeout(function(){ window._gcDocVer.decorate(body, docs); }, 0); } } catch (e) {}   /* patch PORTALDOCS: the version chains */
    html+='<div style="color:#f0c451;font-weight:700;font-size:12px;margin:14px 0 8px;">FILES ('+docs.length+')</div>';""")

  # 5. a new sub agreement: the note
  rep("""          console.log('[GC] Sub agreement stored on job '+job.id);""",
      """          console.log('[GC] Sub agreement stored on job '+job.id);
          try { if (window._gcDocVer) window._gcDocVer.flash(window._gcDocVer.agrNote(job, rec)); } catch (e) {}   /* patch PORTALDOCS: "Sub agreement v1 is signed — this is added as v2" */""")


def stage2():
  # PORTALDOCS2: 📄 Post a document / ➕ Make a document (+ the signed copies back on the job)
  A = '<script src="bigplans-core.js"></script>'
  rep(A, block2 + '\n' + A)
  # 👷 Subs & portal: the 📄 Post document button (above the sheet's body, so a repaint keeps it)
  rep("""  sh.el.setAttribute('data-pid', pid);
  var loginInfo = null, scopes = null;""", """  sh.el.setAttribute('data-pid', pid);
  try { if (window._gcPostDoc) window._gcPostDoc.attach(sh.el, { pid: pid, before: sh.body }); } catch (e) {}   /* patch PORTALDOCS2 */
  var loginInfo = null, scopes = null;""")
  # Field 🔧 Sub portal: the job and the sub filled in
  rep("""  var sh = sheet('🔧 Sub portal — ' + x.name, h); sh.o.setAttribute('data-fpsub', s(p.id) + '|' + x.key);""",
      """  var sh = sheet('🔧 Sub portal — ' + x.name, h); sh.o.setAttribute('data-fpsub', s(p.id) + '|' + x.key);
  try { if (W._gcPostDoc) W._gcPostDoc.attach(sh.body, { pid: s(p.id), subId: sid }); } catch (e) {}   /* patch PORTALDOCS2 */""")
  # the pay list: 📄 Make waiver on a sub check without its waiver (prefilled from the check)
  rep("""    td.appendChild(span);
  });
}
(function hook(){""", """    if (!done(w) && W._gcPostDoc && W._gcPostDoc.canPost()) { var mk = D.createElement('button'); mk.type = 'button'; mk.setAttribute('data-gcpd-mkwaiver', s(r.id || b.getAttribute('data-paid')));   /* patch PORTALDOCS2 */
      mk.style.cssText = 'background:#fff;border:1px solid #0F1D2F;color:#0F1D2F;border-radius:6px;padding:5px 9px;font-size:11px;font-weight:700;margin-left:6px;cursor:pointer'; mk.textContent = '📄 Make waiver';
      mk.onclick = (function(rr){ return function(){ W._gcPostDoc.make({ pid: s(rr.pid), subId: s(rr.subId), invId: s(rr.id) }); }; })(r); span.appendChild(mk); }
    td.appendChild(span);
  });
}
(function hook(){""")
  assert src.count(MARK2) == 1

MARK3 = '/* patch PORTALDOCS3: Post job files tile */'
def stage3():
  # GrayCo Field: the home tile "📄 Post job files — Scan or pick files" (first, for the roles that may post)
  rep("""  photos: ['📸', 'GrayCo Photos', 'ph'], addjob: ['＋', 'Add job', 'add'],""",
      """  postfiles: ['📄', 'Post job files — Scan or pick files', 'pf'], """ + MARK3 + """
  photos: ['📸', 'GrayCo Photos', 'ph'], addjob: ['＋', 'Add job', 'add'],""")
  rep("""function runTile(k){
  if (k === 'photos') return openPhotos();""", """function runTile(k){
  if (k === 'postfiles') { if (W._gcPostDoc) W._gcPostDoc.open({ field: true }); return; }   /* patch PORTALDOCS3 */
  if (k === 'photos') return openPhotos();""")
  rep("""m.L.tiles.map(function(t){ var x = TILES[t];""", """((W._gcPostDoc && W._gcPostDoc.canPost()) ? ['postfiles'] : []).concat(m.L.tiles).map(function(t){ var x = TILES[t];""")
  # an open Field job: the same tile, the job filled in
  rep("""  var order = [by.progress, by.info,""", """  var order = [(W._gcPostDoc && W._gcPostDoc.canPost()) && (pm.cust || pm.sub) && mk('postfiles', '📄', 'Post job files'), by.progress, by.info,""")
  # the desk: the job's Documents list
  rep("""    document.getElementById('_jdlCreate').onclick=function(){ ov.remove(); window._gcJobCreateDoc(job); };""",
      """    document.getElementById('_jdlCreate').onclick=function(){ ov.remove(); window._gcJobCreateDoc(job); };
    try { if (window._gcPostDoc) window._gcPostDoc.attach(body, { pid: job.id }); } catch (e) {}   /* patch PORTALDOCS3: 📄 Post job files on the job's documents */""")

if MARK not in src:
  stage1()
  assert src.count(MARK) == 1
if MARK2 not in src:
  stage2()
if MARK3 not in src:
  stage3()
open(path, 'w', encoding='utf-8').write(src)
print('patched')
