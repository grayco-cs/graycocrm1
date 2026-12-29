<script id="gc-patch-jobmatch-page">
/* __GC_PATCH_JOBMATCH__ — the ✅ Approvals re-check of a waiting sub invoice / bill against the one job matcher (window._gcJobMatch =
   netlify/functions/_lib/jobmatch.js). Owner 12/9: two Q&A Construction bills whose memo says "214 Lakeview rd Somerville tn 38068" showed
   "✓ matched" on another job — "✓ matched" only meant "it has a job". Now each waiting card says WHY (✓ matched by address / PO / date,
   ✓ job picked by a person), or "❓ Needs a job" (the address / PO found, "No job at …", a job picker with the best candidates), or
   "⚠ Job doesn't match the invoice address — pick the job" with Approve held until a person picks. A pick saves the job on the invoice,
   its approval row and its Sub Invoice expense, stamped with who / when (jmPick). Nothing is rewritten by itself; no timers. */
(function(W, D){
'use strict';
if (!W || !D || W._gcJobMatchUI) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function invOf(id){ id = s(id); return arr(crm().invoices).filter(function(iv){ return s(iv.id) === id; })[0] || null; }
function queue(){ try { return arr(JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]')); } catch (e) { return []; } }
function rowOf(id){ id = s(id); return queue().filter(function(a){ return s(a.invId) === id || s(a.id) === id; })[0] || null; }
function me(){ try { var u = W._gcMeNow; if (u && u.name) return s(u.name); } catch (e) {} try { return s(localStorage.getItem('grayco_user')) || 'office'; } catch (e) { return 'office'; } }
function toast(t){ try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {} try { var d = D.createElement('div'); d.textContent = t; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#7f1d1d;color:#fff;padding:10px 16px;border-radius:10px;z-index:100300;font:14px system-ui;max-width:90vw'; D.body.appendChild(d); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ d.remove(); }, 4200); } catch (e) {} }
function closed(p){ return !p || p.deleted === true || /^(lost|dead|cancell?ed|declined|rejected|deleted|void|merged)$/i.test(s(p.status)); }
function jobName(p){ return s(p && (p.name || p.client || p.address)) || 'job'; }
function jobLine(p){ var po = s(p.autoPO || p.po); return (po ? po + ' · ' : '') + jobName(p) + (s(p.address) ? ' — ' + s(p.address).split(',')[0] : ''); }

/* the bill as the document says it: the invoice record (its memo, QuickBooks lines, address) with the approval row's words */
function docFor(a, iv){
  var r = Object.assign({}, a || {}, iv || {});
  if (a && s(a.desc) && iv && s(iv.desc) !== s(a.desc)) r.notes = [s(r.notes), s(a.desc)].filter(Boolean).join(' \n ');
  return r;
}
/* a person's pick on ✅ Approvals (or the office's Assign Sub to Job) for THIS job */
function pickedBy(a, iv){
  var pid = s((a && a.pid) || (iv && iv.pid));
  var j = (a && a.jmPick) || (iv && iv._jmPick);
  if (j && s(j.pid) === pid) return s(j.by) || 'a person';
  if (a && s(a._officeMatchedBy) && a.certain === true) return s(a._officeMatchedBy);
  return '';
}
var C = { k: '', v: null };
/* → { state: ok | picked | conflict | unsure | none, label, why, found, noJobAt, cands, block } */
function state(aOrId){
  var a = typeof aOrId === 'object' && aOrId ? aOrId : rowOf(aOrId);
  var id = s(a && (a.invId || a.id)), iv = invOf(id);
  var JM = W._gcJobMatch; if (!JM || !a) return null;
  var P = projects(), pid = s(a.pid || (iv && iv.pid));
  if (!pid && a.overhead === true) return { id: id, pid: '', state: 'picked', label: '✓ Overhead — no job', why: 'picked by ' + s(a._officeMatchedBy), found: '', noJobAt: '', cands: [], best: '', block: false };   /* patch TODOOPEN */
  var key = id + '|' + pid + '|' + s(a.desc) + '|' + s(iv && iv.desc) + '|' + s(iv && iv.address) + '|' + P.length + '|' + JSON.stringify(a.jmPick || (iv && iv._jmPick) || '');
  if (C.k === key && C.p === P) return C.v;
  var by = pickedBy(a, iv), doc = docFor(a, iv), r = JM.check(doc, pid, P, { byPerson: by || false, deleted: arr(crm().deletedProjects) });
  /* a person who picked this job knowingly (after the warning) decides — never re-flagged */
  if (r.state === 'conflict' && by && a.jmPick && s(a.jmPick.pid) === pid) r = Object.assign({}, r, { state: 'picked', label: '✓ job picked by ' + by, why: 'picked by ' + by + ' (' + r.why + ')' });
  var v = { id: id, pid: pid, state: r.state, label: r.label, why: r.why, found: JM.foundText(r.match), noJobAt: s(r.match && r.match.noJobAt), cands: arr(r.match && r.match.cands), best: r.match && r.match.certain ? s(r.match.pid) : '',
    block: r.state === 'conflict' || r.state === 'none' };
  C = { k: key, p: P, v: v };
  return v;
}
function picker(v){
  var seen = {}, opts = '<option value="">— pick the job —</option>';
  v.cands.forEach(function(c){ var p = projects().filter(function(x){ return s(x.id) === c.pid; })[0]; if (!p || seen[c.pid]) return; seen[c.pid] = 1;
    opts += '<option value="' + esc(c.pid) + '"' + (c.pid === v.best ? ' selected' : '') + '>' + esc(jobLine(p).slice(0, 80) + ' — ' + c.why.slice(0, 70)) + '</option>'; });
  var rest = projects().filter(function(p){ return !seen[s(p.id)] && !closed(p) && !/^(complete|completed|closed|archived)$/i.test(s(p.status)); })
    .sort(function(a, b){ return jobName(a).localeCompare(jobName(b)); }).slice(0, 400);
  if (rest.length) opts += '<optgroup label="Other open jobs">' + rest.map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(jobLine(p).slice(0, 90)) + '</option>'; }).join('') + '</optgroup>';
  return '<div style="display:flex;gap:6px;margin-top:6px;"><select data-jm-sel="' + esc(v.id) + '" aria-label="Job for this invoice" style="flex:1;min-width:0;padding:8px;border-radius:8px;border:1px solid #525252;background:#1c1c1c;color:#f3f4f6;font-size:12.5px;">' + opts + '</select>'
    + '<button type="button" data-jm-use="' + esc(v.id) + '" style="padding:8px 12px;border-radius:8px;border:none;background:#16a34a;color:#fff;font-weight:800;font-size:12.5px;cursor:pointer;">Use this job</button></div>';
}
/* the card parts for the "🔧 Sub Invoices to Approve" list: { badge, body, block } */
function card(a){
  var v = null; try { v = state(a); } catch (e) { v = null; }
  if (!v) return { badge: a && a.matched ? '<span style="color:#22c55e;font-size:11px;">✓ matched</span>' : '<span style="color:#f59e0b;font-size:11px;">⚠ check</span>', body: '', block: false };
  var badge, body = '';
  if (v.state === 'ok' || v.state === 'picked') badge = '<span class="gc-jm-badge" data-jm-state="' + v.state + '" style="color:#22c55e;font-size:11px;text-align:right;">' + esc(v.label) + '</span>';
  else if (v.state === 'conflict') badge = '<span class="gc-jm-badge" data-jm-state="conflict" style="color:#fca5a5;font-size:11px;font-weight:700;">⚠ wrong job?</span>';
  else if (v.state === 'none') badge = '<span class="gc-jm-badge" data-jm-state="none" style="color:#f59e0b;font-size:11px;font-weight:700;">❓ Needs a job</span>';
  else badge = '<span class="gc-jm-badge" data-jm-state="unsure" style="color:#f59e0b;font-size:11px;">❓ not confirmed</span>';
  if (v.state === 'conflict') body = '<div class="gc-jm-box" data-jm-box="conflict" style="background:#3a1a1a;border-left:3px solid #dc2626;color:#fecaca;font-size:12px;padding:8px 10px;border-radius:6px;margin-bottom:8px;">'
    + '<div style="font-weight:800;">⚠ Job doesn\'t match the invoice ' + (/PO/.test(v.label) ? 'PO' : 'address') + ' — pick the job</div><div style="margin-top:2px;">' + esc(v.why) + '</div>'
    + (v.noJobAt ? '<div style="margin-top:2px;">No job at ' + esc(v.noJobAt) + ' — pick a job or create one</div>' : '') + picker(v) + '<div style="margin-top:4px;color:#fca5a5;">Approve waits until the job is right.</div></div>';
  else if (v.state === 'none') body = '<div class="gc-jm-box" data-jm-box="none" style="background:#2a2110;border-left:3px solid #f59e0b;color:#fde68a;font-size:12px;padding:8px 10px;border-radius:6px;margin-bottom:8px;">'
    + '<div style="font-weight:800;">❓ Needs a job</div>' + (v.found ? '<div style="margin-top:2px;">On the invoice: ' + esc(v.found) + '</div>' : '')
    + '<div style="margin-top:2px;">' + esc(v.noJobAt ? 'No job at ' + v.noJobAt + ' — pick a job or create one' : v.why) + '</div>' + picker(v) + '</div>';
  else if (v.state === 'unsure') body = '<div class="gc-jm-box" data-jm-box="unsure" style="background:#2a2110;border-left:3px solid #f59e0b;color:#fde68a;font-size:12px;padding:8px 10px;border-radius:6px;margin-bottom:8px;">'
    + '<div>❓ Job not confirmed: ' + esc(v.why) + '</div>' + picker(v) + '</div>';
  return { badge: badge, body: body, block: v.block };
}

/* ── a person picks the job: the approval row, the invoice and its Sub Invoice expense (one write each) ── */
function stamp(id, pid, how){
  id = s(id); pid = s(pid); if (!id || !pid) return false;
  var p = projects().filter(function(x){ return s(x.id) === pid; })[0]; if (!p) return false;
  var at = new Date().toISOString(), by = me(), mark = { pid: pid, by: by, at: at, how: how || 'approvals' };
  try { var q = queue().map(function(a){ return s(a.invId) === id || s(a.id) === id ? Object.assign({}, a, { pid: pid, pmName: s(p.pm) || s(a.pmName), matched: true, certain: true, jmPick: mark, updatedAt: at }) : a; }); localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); } catch (e) {}
  try { if (W._setInvoices) W._setInvoices(function(list){ return (list || []).map(function(iv){ return iv && s(iv.id) === id ? Object.assign({}, iv, { pid: pid, po: s(p.autoPO || p.po) || iv.po, poFromJob: true, pidManual: true, _matchConfirmed: true, _jobCertain: true, _jmPick: mark, linkedBy: 'picked on ✅ Approvals by ' + by, updatedAt: at }) : iv; }); }); } catch (e) {}
  try { if (W._setExpenses) W._setExpenses(function(list){ return (list || []).map(function(e){ return e && s(e.subInvId) === id && s(e.pid) !== pid ? Object.assign({}, e, { pid: pid, po: s(p.autoPO || p.po) || e.po, _jobSetBy: 'approvals', updatedAt: at }) : e; }); }); } catch (e) {}
  try { if (W._gcSyncQueues) W._gcSyncQueues(); } catch (e) {}
  C = { k: '', v: null };
  return true;
}
function pick(id, pid){ var ok = stamp(id, pid, 'approvals'); if (ok) { var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0]; toast('📍 On ' + jobName(p) + ' — the job is saved on the invoice.'); } return ok; }

/* Approve waits while the saved job conflicts with the invoice (or it has none) — every screen that approves goes through here */
function guard(){
  var f = W._gcPmDecideSub; if (typeof f !== 'function' || f.__gcJM) return;
  var g = function(invId, approve){ if (approve) { var v = null; try { v = state(invId); } catch (e) { v = null; } if (v && v.block) { toast(v.state === 'none' ? '❓ Pick the job first — this invoice has no job.' : '⚠ Job doesn\'t match the invoice — pick the job before approving.'); return false; } } return f.apply(this, arguments); };
  g.__gcJM = true; W._gcPmDecideSub = g;
}
guard();
/* FINDJOB (_gcJobForInvoice — the PO / text finder that links bills with no job): never a job the bill's own address / PO contradicts;
   a money-out bill with no answer there goes on the ONE job of its PO / exact street address */
(function(){
  var f = W._gcJobForInvoice; if (typeof f !== 'function' || f.__gcJM) return;
  var g = function(inv, list){
    var p = f.apply(this, arguments), JM = W._gcJobMatch;
    if (!JM || !inv || /^(client|customer|client-review)$/i.test(s(inv.type)) || (!inv.type && inv.client)) return p;
    try {
      var P = Array.isArray(list) ? list : projects();
      if (p && JM.check(inv, p.id, P, {}).state === 'conflict') return null;
      if (!p) { var m = JM.match(inv, P, {}); if (m.certain && (m.by === 'po' || m.by === 'address')) return P.filter(function(x){ return x && s(x.id) === m.pid; })[0] || null; }
    } catch (e) {}
    return p;
  };
  g.__gcJM = true; W._gcJobForInvoice = g;
})();
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-jm-use]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation();
  var id = b.getAttribute('data-jm-use'), sel = null;
  Array.prototype.forEach.call(D.querySelectorAll('[data-jm-sel]'), function(x){ if (x.getAttribute('data-jm-sel') === id) sel = x; });
  var pid = sel ? sel.value : ''; if (!pid) { toast('Pick the job in the list first.'); return; }
  if (!pick(id, pid)) return;
  /* the card shows it right away: badge, box, Approve */
  var row = b.closest('[data-sub]'); if (row) {
    var c = card(rowOf(id) || {}), box = row.querySelector('.gc-jm-box'), bd = row.querySelector('.gc-jm-badge');
    if (box) box.outerHTML = c.body || '';
    if (bd) bd.outerHTML = c.badge;
    var y = row.querySelector('._pcSubY'); if (y) { y.disabled = !!c.block; y.style.opacity = c.block ? '0.45' : ''; y.title = c.block ? 'Pick the job first' : ''; }
    row.setAttribute('data-jm-block', c.block ? '1' : '0');
    var jn = row.querySelector('.gc-jm-job'), a1 = rowOf(id) || {}, pj = projects().filter(function(x){ return s(x.id) === s(pid); })[0];
    if (jn && pj) jn.textContent = (s(a1.sub) || 'Sub') + ' — ' + jobName(pj);
  }
  try { if (W._gcAPX && typeof W._gcAPX.refresh === 'function') W._gcAPX.refresh(); } catch (er) {}
}, true);
W._gcJobMatchUI = { state: state, card: card, pick: pick, stamp: stamp, block: function(id){ try { var v = state(id); return !!(v && v.block); } catch (e) { return false; } }, guard: guard };
try { console.log('[GC] 🧭 Sub invoices: job by PO / address / date, re-checked on ✅ Approvals (patch JOBMATCH)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>
