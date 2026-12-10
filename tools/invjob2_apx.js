/* patch INVJOB2 (owner 12/10, ✅ Approvals "Sub invoice — Q&A Construction LLC · QuickBooks bill #1530 — 214 Lakeview rd Somerville tn 38068"
   on "PO T724 · ROTC Cordova": "its matching it wrong here be able to edit where and match it to correct job"). ✏ Edit sub invoice has a
   Job field: the job now and what the matcher says, a search (PO, job name, address, customer) with the matcher's likely jobs first.
   Save moves the invoice there everywhere (the invoice + its PO, its approval row, its Sub Invoice expense = job costs / the sub pay list,
   the QuickBooks class it carried), logs "job changed from X to Y by <who>" and marks the job picked by a person (no "Job not confirmed").
   Admins, the office and PMs (by role) change it; anyone else sees it read-only. */
var EJ = { key: '', q: '', pid: null };
function ij2Can(){ var u = meUser(); return realAdmin() || adminLike() || isOfficePerson() || !!(u && /^(pm|project ?manager)$/i.test(s(u.role))); }
function ij2Lbl(p){ var c = s(p && (p.client || p.customer || p.clientName)); return jobLabel(p) + (c && low(jobLabel(p)).indexOf(low(c)) < 0 ? ' — ' + c : ''); }
function ij2State(r, x){ try { var J = W._gcJobMatchUI; if (!J) return null; var a = null; try { a = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').filter(function(z){ return z && (s(z.invId) === s(r.id) || s(z.id) === s(r.id)); })[0] || null; } catch (e) {} return J.state(a || Object.assign({}, x, { invId: s(r.id), id: s(r.id) })); } catch (e) { return null; } }
function ij2List(r, v){
  var sel = s(EJ.pid), q = s(EJ.q), seen = {}, out = [];
  function item(p, why){ if (!p || seen[s(p.id)]) return; seen[s(p.id)] = 1; out.push('<button type="button" class="apx-jpo' + (s(p.id) === sel ? ' on' : '') + '" data-apx-ejp="' + esc(p.id) + '">' + (s(p.id) === sel ? '✓ ' : '') + esc(ij2Lbl(p).slice(0, 110)) + (why ? '<span class="apx-ejw">' + esc(why.slice(0, 110)) + '</span>' : '') + '</button>'); }
  if (!q) { if (v) arr(v.cands).forEach(function(c){ item(proj(c.pid), '★ ' + s(c.why)); }); if (!out.length) return '<div class="apx-jpn">Type to search every job — PO, job name, address or customer.</div>'; return out.join('') + '<div class="apx-jpn">Not here? Type to search every job.</div>'; }
  pickMatches(q).forEach(function(p){ item(p, ''); });
  return out.length ? out.join('') : '<div class="apx-jpn">No job matches “' + esc(q) + '”.</div>';
}
function ij2JobField(r, x){
  if (EJ.key !== r.key) EJ = { key: r.key, q: '', pid: null };
  var cur = s(x.pid || r.pid), sel = EJ.pid != null ? s(EJ.pid) : cur, p = proj(sel), v = ij2State(r, x), gw = x._jobGuessWas && typeof x._jobGuessWas === 'object' ? x._jobGuessWas : null;
  var st = '';
  if (sel !== cur) st = '<div class="apx-ejs ch">Will move from ' + esc(cur ? (proj(cur) ? jobLabel(proj(cur)) : cur) : 'no job') + ' — 💾 Save to move it (logged).</div>';
  else if (v) st = '<div class="apx-ejs ' + (v.state === 'ok' || v.state === 'picked' ? 'ok' : 'q') + '">' + esc(v.label) + (v.state === 'ok' || v.state === 'picked' ? '' : ' — ' + esc(v.why)) + (gw && !cur ? ' · the CRM had guessed ' + esc(s(gw.line || gw.name)) + ' — taken off' : '') + '</div>';
  var h = '<div class="apx-ef apx-ej" data-apx-ej="' + esc(r.key) + '"><span>Job</span><input type="hidden" data-apx-ef="pid" value="' + esc(sel) + '">'
    + '<div class="apx-ejcur" data-apx-ejcur="1">' + (p ? '📍 ' + esc(ij2Lbl(p).slice(0, 120)) : '❓ No job yet — pick one') + '</div>' + st;
  if (!ij2Can()) return h + '<div class="apx-jpn">Only an admin, the office or a PM changes the job.</div></div>';
  return h + '<input type="search" class="apx-eji" data-apx-ejq="' + esc(r.key) + '" placeholder="Search PO, job name, address, customer…" value="' + esc(EJ.q) + '" autocomplete="off" aria-label="Search for the job">'
    + '<div class="apx-jpl" data-apx-ejl="1">' + ij2List(r, v) + '</div></div>';
}
/* 💾 Save: the job moves (or is confirmed) when a job was picked in the field */
function ij2Save(r, v){
  var picked = EJ.key === r.key && EJ.pid != null ? s(EJ.pid) : ''; EJ = { key: '', q: '', pid: null };
  if (r.src !== 'sub' || !picked || !ij2Can() || !W._gcJobMatchUI || typeof W._gcJobMatchUI.stamp !== 'function') return '';
  var iid = s((r.edit && r.edit.invId) || r.id), x = recFor(r) || {}, from = s(x.pid || r.pid), p = proj(picked); if (!p) return '';
  if (!W._gcJobMatchUI.stamp(iid, picked, 'edit')) return '';
  return from === picked ? 'the job is confirmed: ' + jobLabel(p).slice(0, 60) : 'moved to ' + jobLabel(p).slice(0, 60) + ' (logged)';
}
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-apx-ejq')) return;
  if (EJ.key !== t.getAttribute('data-apx-ejq')) return;
  EJ.q = t.value; var box = t.closest('.apx-ej'), l = box && box.querySelector('[data-apx-ejl]'), r = rowByKey(EJ.key);
  if (l && r) l.innerHTML = ij2List(r, ij2State(r, recFor(r) || {}));
}, true);
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return; var b = t.closest('[data-apx-ejp]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var box = b.closest('.apx-ej'), r = rowByKey(EJ.key); if (!box || !r) return;
  EJ.pid = b.getAttribute('data-apx-ejp');
  var x = recFor(r) || {}, h = D.createElement('div'); h.innerHTML = ij2JobField(r, x);
  var nb = h.firstChild; if (nb) { box.parentNode.replaceChild(nb, box); }
}, true);
