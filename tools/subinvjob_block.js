/* patch SUBINVJOB (owner 2026-12-15: "make sure subs can upload an invoice directly without being in the project … when I get it in my approvals
   and invoices and say approve it puts them on the job in the portal. That's when I forget to add them on the job").
   A sub invoice whose sub has no live row on the job: the card says so, and ✅ Approve (after the job is picked — the job matcher still
   blocks until it is) adds the sub to that job, so it shows in their portal. Any sub invoice — from the portal or e-mailed in. */
(function(){
var W = window; if (W._gcSubInvJob) return;
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function crm(){ return W._crm || {}; }
var IXI = { l: null, n: -1, m: null }, QC = { r: 0, v: null };   /* patch APPRPHONESEC: where each invoice is, once per list; the bills read again only when they changed (both were read once per card) */
function invOf(id){
  id = s(id); var l = crm().invoices; if (!id || !Array.isArray(l)) return null;
  for (var k = 0; k < 2; k++) {
    if (k || IXI.l !== l || IXI.n !== l.length) { IXI = { l: l, n: l.length, m: new Map() }; l.forEach(function(iv, i){ var j = iv ? s(iv.id) : ''; if (j && !IXI.m.has(j)) IXI.m.set(j, i); }); }
    var p = IXI.m.get(id), x = p == null ? null : l[p]; if (x && s(x.id) === id) return x;
    if (p == null && !k && IXI.miss === l.length) return null; if (k) IXI.miss = l.length;
  }
  return null;
}
function subQ(){ var r = null; try { r = localStorage.getItem('gc_sub_approvals'); } catch (e) {} if (QC.r !== r || !QC.v) { var v = []; try { v = arr(JSON.parse(r || '[]')); } catch (e) {} QC = { r: r, v: v }; } return QC.v; }
function rowOf(id){ id = s(id); return subQ().filter(function(a){ return a && (s(a.invId) === id || s(a.id) === id); })[0] || null; }
function projOf(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function SJ(){ return W._gcSubJobs || null; }
/* → { subId, pid, sub, on: true|false|null, typed } — on = null when it can't be told */
function look(aOrId){
  var a = aOrId && typeof aOrId === 'object' ? aOrId : rowOf(aOrId), id = s(a ? (a.invId || a.id) : aOrId), iv = invOf(id);
  var subId = s((iv && iv.subId) || (a && a.subId)), pid = s((a && a.pid) || (iv && iv.pid)), J = SJ();
  var typed = iv && iv.notOnJob ? s(iv.address) : '';
  if (!subId || !J) return { id: id, subId: subId, pid: pid, on: null, typed: typed };
  var sb = J.subById(subId); if (!sb) return { id: id, subId: subId, pid: pid, on: null, typed: typed };
  var p = projOf(pid);
  var on = p ? arr(p.subs).some(function(r){ return J.rowIs(r, sb) && J.isLive(r); }) : (pid ? null : false);
  return { id: id, subId: subId, pid: pid, sub: sb, on: on, typed: typed };
}
function note(a){
  var L = null; try { L = look(a); } catch (e) { L = null; }
  if (!L || L.on !== false) return '';
  return L.pid ? '➕ ' + s(L.sub && (L.sub.name || L.sub.company) || 'This sub') + ' is not on this job yet — approving adds them to it in the portal'
    : '➕ Not on a job yet' + (L.typed ? ' (they typed ' + L.typed.slice(0, 80) + ')' : '') + ' — pick the job; approving adds them to it in the portal';
}
function approved(id){ var r = rowOf(id); if (r && /approved|paid|check/i.test(s(r.status))) return true; var iv = invOf(id); return !!(iv && /approved|paid/i.test(s(iv.status))); }
function afterApprove(id){
  var L = null; try { L = look(id); } catch (e) { L = null; }
  if (!L || L.on !== false || !L.pid || !approved(id)) return Promise.resolve(null);
  return SJ().addToJob(L.pid, L.subId, s(L.sub.trade), { via: '🧾 invoice approval', status: 'Awarded' }).then(function(res){
    if (res === 'added' || res === 'restored') { try { if (W.showToast) W.showToast('➕ ' + s(L.sub.name || 'The sub') + ' is now on the job in the portal.'); } catch (e) {} }
    try { (W._gcSubInvJobLog = arr(W._gcSubInvJobLog)).push({ id: id, pid: L.pid, subId: L.subId, res: res, at: new Date().toISOString() }); } catch (e) {}
    return res;
  });
}
function wrap(){
  var f = W._gcPmDecideSub; if (typeof f !== 'function' || f.__gcSIJ) return;
  var g = function(invId, approve){
    var r = f.apply(this, arguments);
    if (approve) Promise.resolve(r).then(function(){ return afterApprove(invId); }).catch(function(){});
    return r;
  };
  g.__gcSIJ = true; Object.keys(f).forEach(function(k){ if (k !== '__gcSIJ') try { g[k] = f[k]; } catch (e) {} });
  W._gcPmDecideSub = g;
}
W._gcSubInvJob = { look: look, note: note, afterApprove: afterApprove, wrap: wrap };
wrap();
/* a later wrapper (installed after this block) wraps this one — fine; one installed by replacing it is caught on the next ✅ tap */
document.addEventListener('click', function(e){ var t = e.target; if (t && t.closest && t.closest('button')) wrap(); }, true);
})();
