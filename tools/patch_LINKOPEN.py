#!/usr/bin/env python3
"""patch LINKOPEN (12/28): a tap on a staff notification, text, e-mail link or a To-Do's Open button opens the screen it names.
The server and the page send /#todo, /#approvals, /#schedule, /#projects, /#subs, /#vendors, /#maint, /#insurance(&claim=<id>), /#marketing,
/#payroll, /#estbuilder, /#myprofile, /#admin, /#gc-adm-hub, ?tab=marketing, ?view=admin, ?approvals=1 and ?lead=<id>; nothing in the page read
them, so the CRM just opened on its first screen. Only a screen the person may open (the CRM's own tab list) is opened; the other links
(#leads, #job, #apx, #appr, #inbox ...) keep their own code. No cloud call, no new timer that asks the cloud.
A second run says "already patched". Usage: python3 tools/patch_LINKOPEN.py [folder or index.html]"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
if os.path.isdir(path): path = os.path.join(path, 'index.html')
src = open(path, encoding='utf-8').read()
OLDREADY = "|| !!W.__gcLinkLate;   /* the phone's own Home comes up first */"
NEWREADY = "|| !!W.__gcLinkLate || W.performance.now() > 45000;   /* the phone's own Home comes up first; open for a while = Home was there, the person is on another page */"
if '__GC_PATCH_LINKOPEN__' in src:
    if src.count(OLDREADY) == 1:   # the first form waited 15 seconds when a full page was open on the phone
        open(path, 'w', encoding='utf-8').write(src.replace(OLDREADY, NEWREADY)); print('patched LINKOPEN (full page on the phone)'); sys.exit(0)
    print('already patched'); sys.exit(0)
BLOCK = r'''<script id="gc-patch-linkopen">
/* __GC_PATCH_LINKOPEN__ — a tap on a notification / text / e-mail link opens the screen it names (tools/patch_LINKOPEN.py) */
(function(W, D){
'use strict';
if (W.__GC_PATCH_LINKOPEN__) return; W.__GC_PATCH_LINKOPEN__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SEQ = 0, LAST = '';
var V = { todo: 'todo', approvals: 'approvals', schedule: 'schedule', projects: 'projects', subs: 'subs', vendors: 'vendors', maint: 'maint', insurance: 'insurance', marketing: 'marketing',
  payroll: 'payroll', estbuilder: 'estbuilder', myprofile: 'myprofile', admin: 'admin', 'gc-adm-hub': 'admin', 'gc-adm-localsafe': 'admin' };
function later(f, ms){ return ST.call(W, f, ms); }
function fn(f){ return typeof f === 'function'; }
/* what the address asks for: { v: screen, id: lead / claim }, and the address without it */
function want(){
  var h = String(W.location.hash || ''), q = String(W.location.search || ''), m = /^#([a-z-]+)(?:&claim=([^&]+))?$/.exec(h);
  if (m && V[m[1]] && Object.prototype.hasOwnProperty.call(V, m[1])) return { v: V[m[1]], id: m[2] ? decodeURIComponent(m[2]) : '', h: '', q: q };
  m = /([?&])(?:tab|view)=([a-z-]+)(&|$)/.exec(q);
  if (m && Object.prototype.hasOwnProperty.call(V, m[2])) return { v: V[m[2]], id: '', h: h, q: cut(q, m) };
  m = /([?&])approvals=(1)(&|$)/.exec(q); if (m) return { v: 'approvals', id: '', h: h, q: cut(q, m) };
  m = /([?&])lead=([^&]+)(&|$)/.exec(q); if (m) return { v: 'lead', id: decodeURIComponent(m[2]), h: h, q: cut(q, m) };
  return null;
}
function cut(q, m){ return q.replace(m[0], m[3] ? m[1] : '').replace(/[?&]$/, ''); }
function field(){ return D.documentElement.classList.contains('_fieldmode'); }
function ready(){
  try { if (!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email())) return false; var g = D.getElementById('gc-auth-email'); if (g && g.getClientRects().length) return false; } catch (e) { return false; }
  if (!fn(W._setView) || !W._crm || !Array.isArray(W._crm.users) || !W._crm.users.length) return false;
  if (!W._gcMeNow) { var ad = false; try { ad = !!(W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {} if (!ad) return false; }
  if (field()) return !!D.querySelector('#_gcJobPick, #_gcJobDash') || !!W.__gcLinkLate || W.performance.now() > 45000;   /* the phone's own Home comes up first; open for a while = Home was there, the person is on another page */
  return true;
}
function open(w){
  if (w.v === 'lead') { W.location.hash = '#leads&lead=' + encodeURIComponent(w.id); return; }   /* the Leads page's own link */
  if (w.v === 'insurance' && w.id && W._gcClaims && fn(W._gcClaims.open)) { W._gcClaims.open({ claimId: w.id }); return; }
  if (field()) {
    if (w.v === 'todo' && W._gcFieldSimple && fn(W._gcFieldSimple.todos)) { W._gcFieldSimple.todos(); return; }
    if (w.v === 'approvals' && fn(W._gcOpenPmApprovals)) { W._gcOpenPmApprovals(); return; }
    if (w.v === 'schedule' && W._gcPmField && fn(W._gcPmField.open)) { W._gcPmField.open({}); return; }
    if (w.v === 'projects') return;   /* the phone's Home is the job list */
  }
  if (fn(W._gcViewAllowed) && !W._gcViewAllowed(w.v)) { if (w.v === 'approvals' && fn(W._gcOpenPmApprovals)) { W._gcOpenPmApprovals(); return; } if (fn(W._gcViewRefused)) W._gcViewRefused(w.v); return; }
  if (field()) { var hm = D.querySelector('#_gcJobPick.gc-fh'); if (hm) hm.remove(); }
  W._setView(w.v);
}
function go(){
  var w = want(); if (!w) return;
  var me = ++SEQ, t0 = Date.now();
  try { W.history.replaceState(W.history.state, '', W.location.pathname + w.q + w.h); } catch (e) {}   /* taken off the address: Back and a refresh do not open it again */
  try { sessionStorage.setItem('gc_linkopen', JSON.stringify({ w: w, at: t0 })); } catch (e) {}   /* the sign-in or an update may start the page again first */
  wait(w, me, t0);
}
function wait(w, me, t0){
  if (me !== SEQ) return;
  var n = Date.now() - t0; W.__gcLinkLate = n > 15000;
  if (!ready()) { if (n < 180000) later(function(){ wait(w, me, t0); }, 250); return; }
  later(function(){ if (me !== SEQ) return; try { sessionStorage.removeItem('gc_linkopen'); } catch (e) {} LAST = w.v; try { open(w); } catch (e) { try { console.warn('[GC LINKOPEN]', e && e.message || e); } catch (x) {} } }, 300);
}
W.addEventListener('popstate', function(ev){ if (!ev.state && want()) ev.stopImmediatePropagation(); }, true);   /* __GC_PATCH_LINKBACK__: a new link in the address is not the phone's Back */
W.addEventListener('hashchange', go);
if (want()) go();
else { try { var k = JSON.parse(sessionStorage.getItem('gc_linkopen') || 'null'); if (k && k.w && Date.now() - k.at < 180000) wait(k.w, ++SEQ, k.at); } catch (e) {} }
W._gcLinkOpen = { want: want, last: function(){ return LAST; } };
})(window, document);
</script>
'''
assert src.rstrip().endswith('</script>'), 'the page ends another way than expected'
open(path, 'w', encoding='utf-8').write(src.rstrip('\n') + '\n' + BLOCK)
print('patched LINKOPEN')
