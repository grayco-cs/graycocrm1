<script id="gc-patch-wallstop2">
/* patch WALLSTOP2 (owner 2026-12-24: "This takeoff software has to be exact"). The estimate page.
   • A line that came from a plan the computer read, before a person had to confirm the walls, shows "From an old takeoff. Measure before you
     use this." Worked out when the estimate is shown (autotakeoff-core.js estOld), nothing is written; gone when a person changes the amount
     or taps "Measured" (l.pbOk: name and date). It is never on the customer's proposal or a sub's sheet: those are made from the lines' own fields.
   • Before a customer copy is sent, printed or opened, the STAFF member sees which lines are not measured, with "Measure now" and "Send
     anyway". The customer reads nothing about it. (tools/patch_WALLSTOP2.py puts the calls into the send, print and e-sign functions.)
   No timers, no cloud calls: this device's copy of the plans (gc_pb_plans), read once per estimate that holds such a line. */
(function(){
'use strict';
var W = window, D = document, C = W.GCAutoTakeoffCore;
if (!C || !C.estOld || W._gcEstWait) return;
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function me(){ try { return s((W._gcMeNow && W._gcMeNow.name) || ((W._crm || {}).currentUser || {}).name || localStorage.getItem('grayco_user')); } catch (e) { return ''; } }
var READ = {}, ASKED = {}, PASS = {}, API = W._gcEstWait = {};   /* READ: plan ids with a floor read from a sheet; ASKED: plans looked up already */
function planOf(l){ return s(l && (l.pb && l.pb.planId || l.calc && l.calc.from === 'planbuilder' && l.calc.planId)); }
/* the plans behind these lines, once each, from this device's copy */
function learn(L){
  var ids = {}; arr(L).forEach(function(l){ var k = planOf(l); if (k && !ASKED[k]) ids[k] = 1; });
  if (!Object.keys(ids).length) return Promise.resolve(false);
  Object.keys(ids).forEach(function(k){ ASKED[k] = 1; });
  return Promise.resolve(W.idbGet ? W.idbGet('gc_pb_plans') : null).then(function(l){ if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } } var hit = false; arr(l).forEach(function(p){ if (p && ids[s(p.id)] && C.planRead(p)) { READ[s(p.id)] = 1; hit = true; } }); return hit; }).catch(function(){ Object.keys(ids).forEach(function(k){ delete ASKED[k]; }); return false; });
}
API.seen = function(plan){ if (!plan || !plan.id) return; ASKED[s(plan.id)] = 1; if (C.planRead(plan)) READ[s(plan.id)] = 1; };
API.old = function(l){ return C.estOld(l, READ); };
function names(L){ var o = []; L.forEach(function(x){ var n = s(x).trim().toLowerCase(); if (n && o.indexOf(n) < 0) o.push(n); }); return o.length > 8 ? o.slice(0, 8).concat(['+' + (o.length - 8) + ' more']) : o; }
/* what is not measured on this estimate: missing (never put in) and old (in it, from before the check) */
API.of = function(e){
  var miss = arr(e && e.pbWait), old = arr(e && e.lines).filter(API.old);
  return { n: miss.length + old.length, miss: miss.length, old: old.length, missNames: names(miss.map(function(x){ return x.name; })), oldNames: names(old.map(function(l){ return l.cat || l.desc; })), planId: s(e && e.fromPlan) || planOf(old[0]), pid: s(e && (e.pid || e.leadId)) };
};
API.text = function(x){
  var t = [];
  if (x.miss) t.push(x.miss + ' line' + (x.miss === 1 ? ' is' : 's are') + ' not measured yet and ' + (x.miss === 1 ? 'is' : 'are') + ' missing here: ' + x.missNames.join(', '));
  if (x.old) t.push(x.old + ' line' + (x.old === 1 ? ' is' : 's are') + ' from an old takeoff and not measured: ' + x.oldNames.join(', '));
  return t;
};
/* gate(estimate, again, words) → true: the staff member is asked first and the caller stops; "Send anyway" runs again() */
API.gate = function(e, again, go){
  try {
    if (!e || !e.id || Date.now() - (PASS[e.id] || 0) < 600000) return false;
    var L = arr(e.lines), known = L.every(function(l){ var k = planOf(l); return !k || ASKED[k]; });
    if (!known) { learn(L).then(function(){ if (!API.gate(e, again, go)) again(); }); return true; }
    var x = API.of(e); if (!x.n) return false;
    var old = D.getElementById('gc-estwait'); if (old) old.remove();
    var ov = D.createElement('div'); ov.id = 'gc-estwait'; ov.setAttribute('data-gc-keep', '1');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(17,17,17,.55);z-index:1000030;display:flex;align-items:center;justify-content:center;padding:16px';
    ov.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Lines that are not measured" style="background:#fff;color:#1f2328;border-radius:12px;max-width:460px;width:100%;padding:18px;box-sizing:border-box;font-size:15px;line-height:1.45">' +
      API.text(x).map(function(t){ return '<p style="margin:0 0 10px;font-weight:700">' + esc(t) + '</p>'; }).join('') + '<p style="margin:0 0 14px;font-size:13px;color:#57606a">Only you see this. The customer reads nothing about it.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-w="measure" style="flex:1 1 150px;min-height:44px;border:0;border-radius:9px;background:#b45309;color:#fff;font-weight:700;font-size:15px;cursor:pointer">Measure now</button>' +
      '<button type="button" data-w="go" style="flex:1 1 150px;min-height:44px;border:1px solid #8c959f;border-radius:9px;background:#fff;color:#1f2328;font-weight:600;font-size:15px;cursor:pointer">' + esc(go || 'Send anyway') + '</button></div></div>';
    D.body.appendChild(ov);
    ov.addEventListener('click', function(ev){
      var b = ev.target.closest && ev.target.closest('[data-w]'); if (!b) { if (ev.target === ov) ov.remove(); return; }
      ov.remove();
      if (b.getAttribute('data-w') === 'go') { PASS[e.id] = Date.now(); again(); return; }
      if (x.planId && W._gcPBEST && W._gcPBEST.openPlan) W._gcPBEST.openPlan(x.planId, x.pid);
    });
    ov.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') { ev.stopPropagation(); ov.remove(); } });
    ov.querySelector('[data-w="measure"]').focus();
    return true;
  } catch (err) { console.warn('[wallstop2]', err); return false; }
};
API.open = function(){ try { var sl = openSlots[activeSlot], id = sl && sl._savedEstId, r = id && estimates.filter(function(x){ return x.id === id; })[0]; return r ? Object.assign({}, r, { lines: Array.isArray(lines) ? lines : r.lines }) : null; } catch (e) { return null; } };
/* the mark under a line of the open estimate */
function marks(){
  try {
    var L = typeof lines !== 'undefined' && Array.isArray(lines) ? lines : [];
    if (!L.some(planOf)) return;
    learn(L).then(function(hit){ if (hit) marks(); });
    D.querySelectorAll('#est-lines .el[data-lineid]').forEach(function(row){
      var id = row.getAttribute('data-lineid'), l = L.filter(function(x){ return x.id === id; })[0], n = row.nextElementSibling, has = n && n.classList.contains('gc-oldtk') ? n : null;
      if (!l || !API.old(l)) { if (has) has.remove(); return; }
      if (has) return;
      var d = D.createElement('div'); d.className = 'gc-oldtk'; d.setAttribute('data-id', id);
      d.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:-2px 0 6px;padding:5px 10px;border-left:4px solid #b45309;background:#fff7ed;color:#7c2d12;font-size:13px;font-weight:600';
      d.innerHTML = '<span style="flex:1 1 200px">' + esc(C.OLD_EST) + '</span><button type="button" data-oldok style="min-height:36px;padding:4px 14px;border:1px solid #b45309;border-radius:8px;background:#fff;color:#7c2d12;font-weight:700;cursor:pointer">Measured</button>';
      d.querySelector('[data-oldok]').onclick = function(){ ul(id, 'pbOk', { by: me(), at: new Date().toISOString() }); d.remove(); };
      row.parentNode.insertBefore(d, row.nextSibling);
    });
  } catch (e) { console.warn('[wallstop2]', e); }
}
API.marks = marks;
try { if (typeof renderLines === 'function' && !renderLines.__wall2) { var _r = renderLines; renderLines = function(){ var r = _r.apply(this, arguments); marks(); return r; }; Object.keys(_r).forEach(function(k){ renderLines[k] = _r[k]; }); renderLines.__wall2 = true; } } catch (e) { console.warn('[wallstop2]', e); }
try { if (typeof ul === 'function' && !ul.__wall2) { var _u = ul; ul = function(id, f){ var r = _u.apply(this, arguments); if (f === 'qty') { var n = D.querySelector('.gc-oldtk[data-id="' + s(id).replace(/["\\]/g, '') + '"]'); if (n) n.remove(); } return r; }; Object.keys(_u).forEach(function(k){ ul[k] = _u[k]; }); ul.__wall2 = true; } } catch (e) { console.warn('[wallstop2]', e); }
})();
</script>
