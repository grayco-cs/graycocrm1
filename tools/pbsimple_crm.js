/* ============================================================================
   GrayCo — PLANBUILDER'S FRAME, the CRM's side (patch PBSIMPLE, owner 12/24: "too many buttons … put them in more … easy navigation").
   · Back in PlanBuilder, with nothing left to go back to in it, goes where the plan belongs: its job, its lead, or the home screen.
   · The line over PlanBuilder shows its name and one "More" (the 3D model from the plan set, electrical and finishes to the estimate, own window).
     It opens at a tap and shuts at the next one. The buttons in it are the same ones, with the same rules about who sees them; they are looked up
     again each time it opens (the line is written once, and on a slow start the CRM may not know yet who is signed in).
   Nothing here sends anything, reads the cloud or runs by itself.   tools/pbsimple_crm.js = index.html #gc-patch-pbsimple, word for word.
   ========================================================================== */
(function(W, D){
'use strict';
if (W.__GC_PATCH_PBSIMPLE__) return; W.__GC_PATCH_PBSIMPLE__ = 1;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var PB = W._gcPBEST = W._gcPBEST || {};
PB.leave = function(pid){
  pid = s(pid); var C = W._crm || {};
  try {
    if (pid && arr(C.projects).some(function(p){ return p && s(p.id) === pid && p.deleted !== true; }) && typeof W._gcGoToTaskJob === 'function') { W._gcGoToTaskJob(pid, ''); return true; }
    if (pid && arr(C.leads).some(function(l){ return l && s(l.id) === pid && l.deleted !== true; }) && typeof W._gcOpenLead === 'function') { W._gcOpenLead(pid); return true; }
    if (typeof W._setView === 'function') { W._setView('dashboard'); return true; }
  } catch (e) { try { console.warn('[GC PBSIMPLE]', e && e.message || e); } catch (x) {} }
  return false;
};
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return; var open = D.querySelector('details.mws-pbmore[open]'); if (!open) return;
  if (t.closest('details.mws-pbmore') === open && t.closest('summary')) return; setTimeout(function(){ open.removeAttribute('open'); }, 0);
});
D.addEventListener('toggle', function(ev){
  var d = ev.target; if (!d || !d.matches || !d.matches('details.mws-pbmore') || !d.open) return;
  var a = d.querySelector('[data-mws-pbx]'), pid = ''; if (!a) return; try { pid = s(new URL(a.href, location.href).searchParams.get('job')); } catch (e) {} if (!pid) return;
  [['_gcP3D', '[data-p3d-open]'], ['_gcP3DE', '[data-p3de-pull]'], ['_gcP3DS', '[data-p3ds-pull]']].forEach(function(x){
    try { var h = !d.querySelector(x[1]) && W[x[0]] && W[x[0]].btn(pid); if (h) a.insertAdjacentHTML('beforebegin', h); } catch (e) {}
  });
}, true);
})(window, document);
