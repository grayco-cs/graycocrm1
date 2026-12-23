<script id="gc-patch-contactgate">/* __GC_CONTACTGATE__ — patch CONTACTGATE (tools/patch_CONTACTGATE.py)
   Owner 12/23: "job cannot progress if there is no customer phone or email, needs one or the other". Everybody, admins included.
   A person moving a job forward (bidding → approved → active → completed) with neither: the move waits on a small box, a phone or an e-mail is
   saved on the job, then the move is made. Free: lost, on hold, archived, backward. Never held: what a signed paper, a payment or another
   automatic writer sets (they do not come through these doors), except AUTOSTAGE's "work is scheduled → Active", which asks need() too. The job's own numbers, its linked customer's and its lead's count.
   Doors: _gcAD.block / form / askFor (Projects list, Edit Project, voice, made active for a PO), the phone's Job info chips, 🏁 Mark completed,
   ✅ Close out job, the "at 100 %" approval; progress → Active asks through need() (tools/jobinfo_block.html).
   API: window._gcContactGate = { has(job), need(job | id, to[, from]), ask(job | id, then, cancel) } */
(function(W){
'use strict';
if (W.__GC_CONTACTGATE__) return; W.__GC_CONTACTGATE__ = true;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function okPh(v){ var d = s(v).replace(/\D/g, ''); return d.length === 10 || (d.length === 11 && d[0] === '1'); }
function okEm(v){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(v)); }
function crm(){ return W._crm || {}; }
function job(x){ return x && typeof x === 'object' ? x : arr(crm().projects).filter(function(p){ return p && s(p.id) === s(x); })[0] || null; }
function any(o){ return !!o && ([o.phone, o.clientPhone, o.customerPhone, o.cell, o.mobile].some(okPh) || [o.email, o.clientEmail, o.customerEmail, o.contactEmail].some(okEm)); }
function has(p){
  if (!p || any(p)) return true;
  if (arr(crm().customers).some(function(c){ return c && ((s(p.customerId) && s(c.id) === s(p.customerId)) || (s(p.client) && low(c.name) === low(p.client))) && any(c); })) return true;
  var lid = s(p.leadId || p.fromLeadId), id = s(p.id);
  return arr(crm().leads).some(function(l){ return l && ((lid && s(l.id) === lid) || (id && (s(l.convertedTo) === id || s(l.projectId) === id || s(l.pid) === id))) && (any(l) || any(l.contact)); });
}
/* where a stage sits; on hold, lost and archived start over at 0 (never a way around) and are never "forward" themselves */
function rank(st){ st = low(st).replace(/[\s-]+/g, '_'); return /^(completed?|closed|done|finished)$/.test(st) ? 3 : /^(active|in_?progress)$/.test(st) ? 2 : /^(approved|won|sold|awarded)$/.test(st) ? 1 : 0; }
function need(x, to, from){ var p = job(x); return !!p && rank(to) > rank(from === undefined ? p.status : from) && !has(p); }
function save(p, patch){
  if (p.id == null || typeof W._gcxPatchJob !== 'function') return Promise.resolve(false);
  return Promise.resolve(W._gcxPatchJob(p.id, patch, 'customer phone / e-mail')).then(function(ok){ return !!ok; }, function(){ return false; });
}
/* the box (the same look as "Add the customer's phone or e-mail first" on a lead); hold: the caller saves it (a form that is still open) */
function ask(x, then, cancel, hold){
  var p = job(x); if (!p) return;
  var old = D.getElementById('gc-cg-ov'); if (old) old.remove();
  var g = arr(p.bidGCs).filter(function(y){ return y && any(y); }), ph0 = s(p.gcPhone) || (g.length === 1 ? s(g[0].phone) : ''), em0 = s(p.gcEmail) || (g.length === 1 ? s(g[0].email) : '');
  var I = 'width:100%;box-sizing:border-box;min-height:42px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:9px;font:16px Inter,Arial,sans-serif;margin-top:4px;background:#fff;color:#0f172a';
  var o = D.createElement('div'); o.id = 'gc-cg-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Phone or e-mail first');
  o.style.cssText = 'position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font:14px Inter,Arial,sans-serif';
  o.innerHTML = '<div style="background:#fff;color:#0f172a;border-radius:14px;max-width:420px;width:100%;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.3)">'
    + '<div style="font-weight:800;font-size:17px;margin-bottom:4px">📇 Add the customer\'s phone or e-mail first</div>'
    + '<div style="color:#475569;margin-bottom:8px"><b>' + esc(p.name || p.client || 'This job') + '</b> has no phone or e-mail. A job can\'t move forward without one — one is enough.</div>'
    + '<label style="display:block;font-weight:600">Phone<input data-cg="ph" type="tel" inputmode="tel" autocomplete="off" value="' + esc(ph0) + '" style="' + I + '"></label>'
    + '<label style="display:block;font-weight:600;margin-top:8px">or e-mail<input data-cg="em" type="email" autocomplete="off" value="' + esc(em0) + '" style="' + I + '"></label>'
    + '<div data-cg="err" role="alert" style="color:#b91c1c;font-size:12.5px;min-height:16px;margin-top:6px"></div>'
    + '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" data-cg="ok" style="flex:1;min-height:44px;border:0;border-radius:10px;background:#241968;color:#fff;font:700 15px Inter,Arial,sans-serif;cursor:pointer">Save and go on</button>'
    + '<button type="button" data-cg="x" style="min-height:44px;padding:0 14px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;cursor:pointer">Cancel</button></div></div>';
  D.body.appendChild(o);
  var q = function(k){ return o.querySelector('[data-cg="' + k + '"]'); }, busy = false;
  try { q('ph').focus(); } catch (e) {}
  function shut(){ D.removeEventListener('keydown', key, true); o.remove(); }
  function no(){ if (busy) return; shut(); if (cancel) cancel(); }
  function key(e){ if (!o.isConnected) { D.removeEventListener('keydown', key, true); return; } if (e.key === 'Escape') { e.stopPropagation(); no(); } else if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && o.contains(e.target)) { e.preventDefault(); go(); } }
  function go(){
    if (busy) return;
    var ph = s(q('ph').value), em = s(q('em').value), patch = {};
    if ((ph && !okPh(ph)) || (em && !okEm(em)) || (!ph && !em)) { q('err').textContent = ph && !okPh(ph) ? 'The phone needs 10 digits.' : em ? 'Check the e-mail.' : 'A 10-digit phone or an e-mail, please.'; return; }
    if (ph) patch.clientPhone = ph; if (em) patch.clientEmail = em;
    if (hold) { shut(); then(patch); return; }
    busy = true; q('ok').disabled = true; q('ok').textContent = 'Saving…';
    save(p, patch).then(function(ok){
      busy = false;
      if (!ok) { q('ok').disabled = false; q('ok').textContent = 'Save and go on'; q('err').textContent = 'Not saved. Try again.'; return; }
      shut(); if (then) then(patch);
    });
  }
  D.addEventListener('keydown', key, true);
  o.addEventListener('click', function(e){ e.stopPropagation(); var b = e.target.closest && e.target.closest('button[data-cg]'); if (e.target === o || (b && b.getAttribute('data-cg') === 'x')) no(); else if (b) go(); });
}

/* 1. the three doors every stage picker already goes through (patch ACTIVEDATES): first the contact, then the dates */
var AD = W._gcAD;
if (AD && !AD.__cg) {
  AD.__cg = true; var block = AD.block, form = AD.form, askFor = AD.askFor;
  AD.block = function(p, next, replay, opts){
    if (!need(p, next, opts && opts.prevStatus)) return block.apply(AD, arguments);
    ask(p, function(patch){ if (!block.call(AD, Object.assign({}, p, patch), next, replay, opts)) replay({}); }, opts && opts.onCancel);
    return true;
  };
  AD.form = function(orig, f, setForm, ev){
    if (!orig || !f || !need(Object.assign({}, orig, f), f.status, orig.status)) return form.apply(AD, arguments);
    var btn = ev && (ev.currentTarget || ev.target);
    ask(Object.assign({}, orig, f), function(patch){ setForm(patch); W.setTimeout(function(){ if (btn && btn.isConnected) btn.click(); }, 80); }, function(){ setForm({ status: orig.status }); }, true);
    return true;
  };
  AD.askFor = function(p, next, prev){   /* no id: a job being made — its own form asks (JOBCONTACT) */
    if (!p || p.id == null || !need(p, next, prev)) return askFor.apply(AD, arguments);
    return new Promise(function(res){ ask(p, function(patch){ askFor.call(AD, Object.assign({}, p, patch), next, prev).then(function(r){ res(r && Object.assign({}, r, { patch: Object.assign({}, patch, r.patch) })); }); }, function(){ res(null); }); });
  };
}

/* 2. the buttons that mark a job completed. _cjMarkComplete's silent = the last payment came in: never held */
function wrap(name, pidOf){
  var f = W[name]; if (typeof f !== 'function' || f.__cg) return;
  var w = function(){ var me = this, a = arguments, pid = pidOf.apply(null, a); if (!pid || !need(pid, 'completed')) return f.apply(me, a); ask(pid, function(){ f.apply(me, a); }); };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; }); w.__cg = true; W[name] = w;
}
wrap('_gcMarkJobCompleted', function(pid){ return pid; });
wrap('_cjMarkComplete', function(pid, owed, silent){ return silent ? '' : pid; });
wrap('_gcJobDoneApprove', function(id){ try { return s((JSON.parse(W.localStorage.getItem('gc_office_tasks') || '[]').filter(function(t){ return t && t.id === id; })[0] || {}).pid); } catch (e) { return ''; } });

/* 3. the phone's Job info chips and ✅ Close out job: the press waits, then is made again */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest('[data-ji-st],[data-ji-a="active"]'), f = b && b.closest('[data-pid]'), pid = f ? f.getAttribute('data-pid') : '', to = b ? b.getAttribute('data-ji-st') || 'active' : '';
  if (!b) { b = t.closest('[data-pmco="complete"],[data-pmco="force"],[data-pmco="waiveok"]'); f = b && b.closest('[data-pmco-card]'); pid = f ? f.getAttribute('data-pmco-card') : ''; to = 'completed'; }
  if (!b || !pid || !need(pid, to)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  ask(pid, function(){ if (b.isConnected) b.click(); });
}, true);
W._gcContactGate = { has: has, need: need, ask: ask };
})(window);
</script>
