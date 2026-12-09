/* ═══ patch PORTALDEF (owner 12/9) ═════════════════════════════════════════════════════════════════════════════════════
   "show me the default for what customers, GCs, anyone in portal sees, I want to edit the default".
   ⚙ Admin → 🌐 Portal defaults: who (🏠 homeowner / customer · 🏗 GC (we are the sub) · 🏢 property manager / building owner ·
   🛡 insurance adjuster / TPA · 🔑 realtor / other invited · 👥 the customer's team) × what (status, schedule, photos, daily logs, the
   weekly update, each kind of document, payments, messages, sign / pay buttons, PM contact, sub names, "We need from you") → Sees / Hidden.
   🔒 Never: costs / margins / sub prices and the staff-only bid forms — no one can turn them on.
   Owners change it (the server checks: netlify/functions/portal-cfg.js pd-set, the admin rule — an owner counts); the office can look.
   Every change is kept (gc_kv "gc_portal_defaults".log). The servers take out what a person may not see before anything is sent
   (netlify/functions/_lib/portaldef.js — the same /portaldef-core.js this page loads).
   A job can be different: its 🏠 Customer portal card / ✏️ Edit portal → 🌐 Who sees what shows "Using defaults" or "Custom for this job"
   (project.portalDefaults, saved through the job's person-edit path like the other portal switches; ↺ Use defaults takes it away, kept
   in project.portalDefaultsLog). Inline only — no popups. Nothing here e-mails or texts anyone. Console: window._gcPortalDef.state()
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var W = window, D = document;
if (W._gcPortalDef) return;
var MARK = '__GC_PATCH_PORTALDEF__';
var PD = W.GCPortalDef;
var ST0 = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, RI0 = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST0.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function low(v){ return s(v).toLowerCase(); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(x){ return x && String(x.id) === String(pid); })[0] || null; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var e = myEmail(), u = arr(crm().users).filter(function(x){ return x && e && low(x.email) === e; })[0]; return s(u && u.name) || e || 'GrayCo'; }
function when(iso){ var t = Date.parse(iso || ''); if (!t) return ''; try { return new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso).slice(0, 16); } }
function api(body){
  return W.fetch('/.netlify/functions/portal-cfg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().then(function(d){ return { ok: r.ok && d && d.ok !== false, data: d || {} }; }, function(){ return { ok: false, data: { error: 'The portal server did not answer.' } }; }); },
      function(){ return { ok: false, data: { error: 'No connection — try again.' } }; });
}
var S = { t: null, at: 0, loading: null, err: '', msg: '', canEdit: false, log: [], busy: {} }, J = {}, LOG = [];
function note(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }
function load(force){
  if (S.loading) return S.loading;
  if (!force && S.t && Date.now() - S.at < 60000) return Promise.resolve(S.t);
  S.loading = api({ action: 'pd-get' }).then(function(r){
    S.loading = null;
    if (r.ok) { S.t = PD.norm(r.data.table); S.at = Date.now(); S.canEdit = !!r.data.canEdit; S.log = arr(r.data.log); S.err = ''; }
    else S.err = s(r.data && r.data.error) || 'Could not load the portal defaults.';
    paintAll(); return S.t;
  });
  return S.loading;
}
function itemT(k){ var x = PD.item(k); return x ? x.icon + ' ' + x.t : k; }
function kindT(k){ var x = PD.kind(k); return x ? x.icon + ' ' + x.t : k; }
function word(v){ return v === 'see' ? 'Sees' : v === 'hide' ? 'Hidden' : v === 'never' ? '🔒 Never' : v === 'default' ? 'the default' : v; }

function css(){
  if (D.getElementById('gcpd-css')) return;
  var c = D.createElement('style'); c.id = 'gcpd-css';
  c.textContent = '.pd-box{color:#1f2937;font:13px Inter,-apple-system,Arial,sans-serif;max-width:100%}'
    + '.pd-intro{color:#475569;margin:0 0 8px;line-height:1.45}.pd-who{display:inline-block;font-weight:800;border-radius:999px;padding:2px 9px;font-size:11.5px;margin-right:6px}'
    + '.pd-who.ow{background:#DCFCE7;color:#14532D}.pd-who.ro{background:#F1F5F9;color:#475569}'
    + '.pd-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #e2e8f0;border-radius:10px;max-width:100%}'
    + '.pd-tab{border-collapse:separate;border-spacing:0;width:auto;min-width:720px;font-size:12.5px}'
    + '.pd-tab th,.pd-tab td{padding:6px 6px;border-bottom:1px solid #f1f5f9;text-align:center;vertical-align:middle}'
    + '.pd-tab thead th{background:#f8fafc;font-size:11.5px;color:#334155;font-weight:800;position:sticky;top:0;z-index:1;line-height:1.25}'
    + '.pd-tab thead th:not(.it){white-space:normal;width:92px;max-width:104px}.pd-tab td.it,.pd-tab td.it b,.pd-tab td.it small{white-space:normal!important;overflow-wrap:anywhere}'
    + '.pd-tab thead th .ic{display:block;font-size:17px}.pd-tab th.it,.pd-tab td.it{text-align:left;position:sticky;left:0;background:#fff;z-index:2;min-width:170px;width:230px;max-width:240px}'
    + '.pd-tab thead th.it{background:#f8fafc;z-index:3}.pd-tab td.it b{display:block;font-size:13px}.pd-tab td.it small{display:block;color:#64748b;font-size:11px;font-weight:400;line-height:1.3}'
    + '.pd-tab tr.g td{background:#f8fafc;text-align:left;font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:.03em;padding:5px 8px}'
    + '.pd-c{min-width:66px;min-height:36px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font:800 12px Inter,Arial,sans-serif;cursor:pointer;padding:0 8px;position:relative}'
    + '.pd-c.see{background:#DCFCE7;border-color:#86efac;color:#14532D}.pd-c.hide{background:#F1F5F9;border-color:#cbd5e1;color:#64748b}'
    + '.pd-c.never{background:#FEF3C7;border-color:#fcd34d;color:#92400E;cursor:not-allowed}.pd-c:disabled{cursor:default}.pd-c.never:disabled{opacity:1}'
    + '.pd-c.ed::after{content:"";position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:50%;background:#D4A017}'
    + '.pd-c.jb{outline:2px solid #D4A017;outline-offset:1px}.pd-c.busy{opacity:.5}'
    + '.pd-msg{font-size:12px;color:#334155;margin:8px 0 0;min-height:16px}.pd-msg.bad{color:#991b1b}'
    + '.pd-key{display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;color:#475569;margin:8px 0 0;align-items:center}.pd-key i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#D4A017;margin-right:4px}'
    + '.pd-hist{margin-top:10px;font-size:12px;color:#475569}.pd-hist summary{cursor:pointer;font-weight:700}.pd-hist li{margin:2px 0}'
    + '.pd-job{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:8px 0;background:#fff}.pd-jh{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
    + '.pd-badge{display:inline-block;border-radius:999px;padding:3px 10px;font-weight:800;font-size:12px}.pd-badge.def{background:#DCFCE7;color:#14532D}.pd-badge.cus{background:#FEF3C7;color:#92400E}'
    + '.pd-b{min-height:36px;border-radius:9px;border:1px solid #94a3b8;background:#fff;color:#1f2937;font:700 12.5px Inter,Arial,sans-serif;padding:0 10px;cursor:pointer}.pd-b.rs{border-color:#0f766e;color:#0f766e}'
    + '.pd-pt{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 10px;border:1px solid #cbd5e1;border-radius:10px;font:700 12.5px Inter,Arial,sans-serif;color:#64748b;background:#F1F5F9;cursor:pointer}.pd-pt.on{background:#DCFCE7;border-color:#86efac;color:#14532D}.pd-pt input{width:18px;height:18px;accent-color:#0f766e}.pd-pt i{font-weight:400;font-style:normal;font-size:11px}'
    + '.pd-job details>summary{cursor:pointer;font-weight:700;min-height:30px;line-height:30px;color:#334155}';
  (D.head || D.documentElement).appendChild(c);
}

/* the grid: mode 'admin' (company defaults) or 'job' (pid) */
function gridHtml(mode, pid){
  var t = S.t || PD.norm(null), p = pid ? proj(pid) : null, jc = p ? PD.jobCells(p) : {};
  var can = mode === 'admin' ? S.canEdit : !!pid;
  var h = '<div class="pd-wrap"><table class="pd-tab" data-pd-grid="' + mode + '"><thead><tr><th class="it" scope="col">What</th>'
    + PD.KINDS.map(function(k){ return '<th scope="col" data-pd-kind="' + k.k + '" title="' + esc(k.d) + '"><span class="ic">' + k.icon + '</span>' + esc(k.t) + '</th>'; }).join('') + '</tr></thead><tbody>';
  var g0 = '';
  PD.ITEMS.forEach(function(it){
    if (it.g !== g0) { g0 = it.g; h += '<tr class="g"><td colspan="' + (PD.KINDS.length + 1) + '">' + esc(it.g === 'Never' ? '🔒 Never on any portal' : it.g) + '</td></tr>'; }
    h += '<tr data-pd-item="' + it.k + '"><td class="it"><b>' + it.icon + ' ' + esc(it.t) + '</b><small>' + esc(it.d) + '</small></td>';
    PD.KINDS.forEach(function(k){
      var def = PD.cell(t, k.k, it.k), jv = obj(jc[k.k])[it.k], v = it.locked ? 'never' : (mode === 'job' && jv ? jv : def);
      var ed = mode === 'admin' ? PD.edited(t, k.k, it.k) : !!jv;
      var busy = S.busy[mode + ':' + k.k + ':' + it.k];
      var tip = it.locked ? 'Never shown on any portal — it cannot be turned on' : mode === 'job' ? (jv ? 'This job: ' + word(jv) + ' (the default: ' + word(def) + ')' : 'The default: ' + word(def)) : (ed ? 'Changed from the start (' + word(PD.builtin(k.k, it.k)) + ')' : 'As the portal worked before');
      h += '<td><button type="button" class="pd-c ' + v + (ed ? (mode === 'job' ? ' jb' : ' ed') : '') + (busy ? ' busy' : '') + '" data-pd-cell="' + mode + '" data-k="' + k.k + '" data-i="' + it.k + '" data-v="' + v + '"'
        + (it.locked || !can || busy ? ' disabled' : '') + ' aria-label="' + esc(k.t + ' — ' + it.t + ': ' + word(v)) + '" title="' + esc(tip) + '">' + (it.locked ? '🔒 Never' : v === 'see' ? 'Sees' : 'Hidden') + '</button></td>';
    });
    h += '</tr>';
  });
  return h + '</tbody></table></div>';
}
function adminHtml(){
  css();
  if (!S.t && !S.err) { load(false); return '<div class="pd-box"><p class="pd-intro" data-pd-loading="1">Loading the portal defaults…</p></div>'; }
  var h = '<div class="pd-box" data-pd-admin="1"><p class="pd-intro"><span class="pd-who ' + (S.canEdit ? 'ow' : 'ro') + '" data-pd-role="' + (S.canEdit ? 'owner' : 'view') + '">' + (S.canEdit ? 'Owner — tap a cell to change it' : 'View only — Owners change these') + '</span>'
    + 'What each kind of person sees on <b>portal.grayco-cs.com</b>. The starting point is how the portal worked before (everyone who could open a job saw the same page). '
    + 'A job can be different — its 🏠 Customer portal card → 🌐 Who sees what. The job’s own “👤 What the customer sees” switches still hide a section for everyone.</p>';
  if (S.err) h += '<p class="pd-msg bad" data-pd-err="1">' + esc(S.err) + '</p>';
  h += gridHtml('admin');
  h += '<div class="pd-key"><span><i></i>changed from the start</span><span>🔒 Never = costs, margins, sub prices and staff-only bid forms — no one can turn them on</span></div>';
  h += '<p class="pd-msg" role="status" data-pd-msg="1">' + esc(S.msg || (S.t && S.t.at ? 'Last change ' + when(S.t.at) + (S.t.by ? ' by ' + S.t.by : '') + '. Nothing is sent to anyone when this changes.' : 'Nothing changed yet. Nothing is sent to anyone when this changes.')) + '</p>';
  if (S.log.length) h += '<details class="pd-hist" data-pd-hist="1"><summary>Every change (' + S.log.length + ')</summary><ul>' + S.log.map(function(e){ return '<li>' + esc(when(e.at)) + ' · ' + esc(kindT(e.kind)) + ' · ' + esc(itemT(e.item)) + ': ' + esc(word(e.from)) + ' → <b>' + esc(word(e.to)) + '</b> — ' + esc(e.by) + '</li>'; }).join('') + '</ul></details>';
  return h + '</div>';
}
var ADMIN_EL = null;
function renderAdmin(box){ ADMIN_EL = box; box.innerHTML = adminHtml(); }
function paintAll(){
  if (ADMIN_EL && D.body.contains(ADMIN_EL)) ADMIN_EL.innerHTML = adminHtml();
  var l = D.querySelectorAll('[data-pdj]'); for (var i = 0; i < l.length; i++) l[i].innerHTML = jobInner(l[i].getAttribute('data-pdj'));
  var g = D.querySelectorAll('section.gcef[data-gcef]'); for (var j = 0; j < g.length; j++) refreshCard(g[j].getAttribute('data-gcef'));   /* the 📄 Paperwork switches follow the grid */
}
function setCell(kd, it, v){
  if (!S.canEdit) { S.msg = 'Only an Owner changes the portal defaults.'; paintAll(); return Promise.resolve(false); }
  var key = 'admin:' + kd + ':' + it; S.busy[key] = 1; paintAll();
  note('set', { kind: kd, item: it, v: v });
  return api({ action: 'pd-set', kind: kd, item: it, value: v }).then(function(r){
    delete S.busy[key];
    if (r.ok) { S.t = PD.norm(r.data.table); S.at = Date.now(); S.log = arr(r.data.log); S.msg = '✓ Saved — ' + kindT(kd) + ' · ' + itemT(it) + ': ' + word(v) + '. Kept in the history. Nothing was sent.'; }
    else S.msg = s(r.data && r.data.error) || 'Not saved — try again.';
    paintAll(); return r.ok;
  });
}

/* ── the job: 🌐 Who sees what (Using defaults / Custom for this job) ── */
function jobInner(pid){
  var p = proj(pid); if (!p) return '';
  if (!S.t) { if (!S.err) load(false); return '<span class="pd-badge def" data-pd-badge="loading">🌐 Who sees what: checking…</span>'; }
  var st = PD.jobStatus(S.t, p), x = J[pid] || (J[pid] = { open: false, msg: '' });
  var h = '<div class="pd-jh"><b>🌐 Who sees what</b><span class="pd-badge ' + (st.custom ? 'cus' : 'def') + '" data-pd-badge="' + (st.custom ? 'custom' : 'default') + '">' + esc(st.label) + (st.custom ? ' (' + st.n + ')' : '') + '</span>'
    + (st.custom ? '<button type="button" class="pd-b rs" data-pdj-act="reset" data-pid="' + esc(pid) + '">↺ Use defaults</button>' : '') + '</div>';
  if (st.custom) h += '<div class="pd-intro" style="margin:6px 0 0">' + st.diff.map(function(d){ return esc(kindT(d.kind)) + ' · ' + esc(itemT(d.item)) + ': <b>' + esc(word(d.job)) + '</b> (default ' + esc(word(d.def)) + ')'; }).join('<br>') + '</div>';
  h += '<details data-pdj-fold="' + esc(pid) + '"' + (x.open ? ' open' : '') + '><summary>Change who sees what on this job</summary><p class="pd-intro">Tap a cell to make this job different from ⚙ Admin → 🌐 Portal defaults (a gold ring = this job’s own). Tap it again to go back to the default.</p>' + gridHtml('job', pid) + '</details>';
  if (x.msg) h += '<p class="pd-msg" role="status" data-pdj-msg="1">' + esc(x.msg) + '</p>';
  return h;
}
function jobBlock(pid){ css(); return '<div class="pd-job pd-box" data-pdj="' + esc(pid) + '">' + jobInner(pid) + '</div>'; }
function patchJob(pid, patch, why){
  if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false);
  return Promise.resolve(W._gcxPatchJob(pid, patch, why)).then(function(ok){ return !!ok; }, function(){ return false; });
}
function jobCell(pid, kd, it){
  var p = proj(pid); if (!p || !S.t) return Promise.resolve(false);
  var jv = obj(PD.jobCells(p)[kd])[it], def = PD.cell(S.t, kd, it), v = jv ? 'default' : (def === 'see' ? 'hide' : 'see');
  var patch = PD.jobSet(p, S.t, kd, it, v, me(), nowIso()), x = J[pid] || (J[pid] = {});
  note('job', { pid: pid, kind: kd, item: it, v: v });
  return patchJob(pid, patch, 'customer portal: who sees what (' + kd + ' · ' + it + ')').then(function(ok){
    x.msg = ok ? '✓ Saved on this job — ' + kindT(kd) + ' · ' + itemT(it) + ': ' + (v === 'default' ? 'back to the default (' + word(def) + ')' : word(v)) + '. Nothing was sent.' : 'Not saved — reload the CRM and try again.';
    paintAll(); return ok;
  });
}
function jobReset(pid){
  var p = proj(pid); if (!p) return Promise.resolve(false);
  var x = J[pid] || (J[pid] = {});
  return patchJob(pid, PD.jobReset(p, me(), nowIso()), 'customer portal: who sees what — use the defaults').then(function(ok){
    x.msg = ok ? '↺ This job uses ⚙ Admin → 🌐 Portal defaults again (kept in the history).' : 'Not saved — reload the CRM and try again.'; paintAll(); return ok; });
}

D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-pd-cell],[data-pdj-act]'); if (!b || b.disabled) return;
  e.stopPropagation();
  if (b.getAttribute('data-pdj-act') === 'reset') { jobReset(b.getAttribute('data-pid')); return; }
  var mode = b.getAttribute('data-pd-cell'), kd = b.getAttribute('data-k'), it = b.getAttribute('data-i'), v = b.getAttribute('data-v');
  if (PD.LOCKED[it]) return;
  if (mode === 'admin') setCell(kd, it, v === 'see' ? 'hide' : 'see');
  else { var host = b.closest('[data-pdj]'); if (host) jobCell(host.getAttribute('data-pdj'), kd, it); }
}, true);
D.addEventListener('toggle', function(e){ var d = e.target; if (d && d.getAttribute && d.getAttribute('data-pdj-fold')) { var pid = d.getAttribute('data-pdj-fold'); (J[pid] || (J[pid] = {})).open = !!d.open; } }, true);

/* the job's panels (PORTALJOB): ✏️ Edit portal → 👤 What the customer sees, and the 🏠 Customer portal card */
function wrapJob(){
  var PJ = W._gcPortalJob; if (!PJ || PJ.__pd) return !!(PJ && PJ.__pd);
  var p0 = PJ.panel, s0 = PJ.sheetHtml;
  PJ.panel = function(pid, surface){ var h = p0.apply(this, arguments); return h && surface !== 'job' ? jobBlock(pid) + h : h; };
  PJ.sheetHtml = function(pid){ var h = s0.apply(this, arguments); return h ? jobBlock(pid) + h : h; };
  PJ.__pd = true; return true;
}
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'portaldef', after: 'security', ic: '🌐', t: 'Portal defaults', d: 'What homeowners, GCs, property managers, adjusters, invited people and team members see on the portal',
    render: renderAdmin, count: function(){ if (!S.t) return 'who sees what'; var n = 0; Object.keys(S.t.cells).forEach(function(k){ n += Object.keys(S.t.cells[k]).length; }); return n ? n + ' changed' : 'as before'; } });
  return true;
}
var secDone = addSection(), jobDone = wrapJob(), tries = 0;
if (!secDone || !jobDone) { var iv = RI0.call(W, function(){ if (!secDone) secDone = addSection(); if (!jobDone) jobDone = wrapJob(); if ((secDone && jobDone) || ++tries > 120) clearInterval(iv); }, 500); }

/* ── add-on (owner: "be able to put some in portal and leave some out from here") — the job's 📄 Paperwork card (patch ESTFLOW):
   each paper gets its own "In portal" switch (defaulted from the grid above, the job's own kind's column); the strip under the papers
   says which are in the portal now and "📤 Put selected in portal" posts the switched-on ones that are not there yet — posts only,
   nothing is e-mailed or texted. The choice is saved on the job (project.paperPortal + paperPortalLog, person-edit fields); the portal
   server never sends a paper switched off (netlify/functions/portal.js buildView, portal-sign.js). ── */
var PP = { msg: {}, busy: {} };
function baseKind(p){
  p = p || {};
  if (low(p.portalStyle) === 'gc' || p.gcJob === true || low(p.hiredBy) === 'gc') return 'gc';
  if (!/^res/i.test(s(p.jobType)) && /commercial|tenant|\bti\b|church|school|government|municipal|warehouse|retail|office build|multi.?family/i.test(s(p.type) + ' ' + s(p.jobType))) return 'pm';
  return 'home';
}
function paperOn(pid, id){ var p = proj(pid); return PD.paperIn(S.t || PD.norm(null), p, baseKind(p), id); }
function paperChoice(pid, id){ var ps = PD.paperSel(proj(pid)); return ps.on[id] ? 'job' : ps.off[id] ? 'job' : 'default'; }
function paperToggle(pid, d){
  css(); if (!S.t && !S.err) load(false);
  if (d && d.name === d.id) { try { var kk = W._gcEstFlow && W._gcEstFlow.packet ? W._gcEstFlow.packet(pid) : null, dd = kk && arr(kk.docs).filter(function(x){ return x.id === d.id; })[0]; if (dd) d = dd; } catch (e) {} }
  var on = paperOn(pid, d.id), own = paperChoice(pid, d.id) === 'job';
  return '<label class="pd-pt' + (on ? ' on' : '') + '" data-pd-paper="' + esc(d.id) + '" title="' + esc(own ? 'This job’s choice' : 'From ⚙ Admin → 🌐 Portal defaults') + '"><input type="checkbox" data-pd-paper-in="' + esc(d.id) + '" data-pid="' + esc(pid) + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(d.name) + ' in the customer’s portal"> In portal' + (own ? ' <i>(this job)</i>' : '') + '</label>';
}
function paperSig(pid){ var p = proj(pid); return JSON.stringify([p && p.paperPortal, !!S.t, S.t && S.t.at, PP.msg[pid] || '', docsOf(pid).length]); }
function docsOf(pid){ return arr(crm().projectDocs || W._gcProjectDocs).filter(function(d){ return d && d.deleted !== true && s(d.pid) === s(pid) && s(d.paperId); }); }
function inPortalNow(pid, k, r){
  var out = {}; arr(k && k.docs).forEach(function(d){ out[d.id] = false; });
  out.proposal = !!(r && (r.inPortal || r.status === 'signed'));
  docsOf(pid).forEach(function(d){ if (d.portalShare === true || d.portalLive === true) out[s(d.paperId)] = true; });
  return out;
}
function paperStrip(pid, k, r, why, html0, cls0){
  var now = inPortalNow(pid, k, r), ins = [], outs = [], hidden = [], todo = [];
  arr(k.docs).forEach(function(d){ var on = paperOn(pid, d.id);
    if (now[d.id] && on) ins.push(d.name); else if (now[d.id] && !on) hidden.push(d.name); else if (on) todo.push(d); else outs.push(d.name); });
  var h = '';
  if (/^✅|^✓/.test(s(html0).replace(/<[^>]+>/g, '')) && now.proposal && paperOn(pid, 'proposal')) h += '<div>' + html0 + '</div>';
  h += '<div data-pd-strip-in="' + ins.length + '"><b>In the customer’s portal now:</b> ' + (ins.length ? esc(ins.join(' · ')) : 'none yet') + '</div>';
  if (hidden.length) h += '<div data-pd-strip-hidden="' + hidden.length + '">Left out (switched off — the customer cannot open them): ' + esc(hidden.join(' · ')) + '</div>';
  if (outs.length) h += '<div data-pd-strip-out="' + outs.length + '">Not going in: ' + esc(outs.join(' · ')) + '</div>';
  var blocked = todo.filter(function(d){ return d.id === 'proposal' && why; });
  todo = todo.filter(function(d){ return !(d.id === 'proposal' && why); });
  if (blocked.length) h += '<div>Proposal not ready for the portal — ' + esc(why) + '.</div>';
  if (todo.length) h += '<div style="margin-top:4px"><button type="button" class="gcef-b pri" data-pd-post="' + todo.length + '"' + (PP.busy[pid] ? ' disabled' : '') + '>📤 Put selected in portal (' + todo.length + ')</button> <span class="m">' + esc(todo.map(function(d){ return d.name; }).join(' · ')) + ' — posts to their portal only, nothing is e-mailed or texted.</span></div>';
  if (PP.msg[pid]) h += '<div data-pd-strip-msg="1">' + esc(PP.msg[pid]) + '</div>';
  return { html: h, cls: todo.length || hidden.length ? 'warn' : 'ok' };
}
function refreshCard(pid){ try { var h = D.querySelector('section.gcef[data-gcef="' + String(pid).replace(/"/g, '') + '"]'); if (h) h.__sig = ''; if (W._gcEstFlow && W._gcEstFlow.card) W._gcEstFlow.card(pid); } catch (e) {} }
function paperSave(pid, id, v){
  var p = proj(pid), k = W._gcEstFlow && W._gcEstFlow.packet ? W._gcEstFlow.packet(pid) : null; if (!p) return Promise.resolve(false);
  note('paper', { pid: pid, paper: id, v: v });
  return patchJob(pid, PD.paperSet(p, id, v, me(), nowIso(), k && k.est ? k.est.id : ''), 'customer portal: 📄 ' + id + (v ? ' in' : ' out')).then(function(ok){
    PP.msg[pid] = ok ? '✓ Saved — ' + ((k && arr(k.docs).filter(function(d){ return d.id === id; })[0]) || { name: id }).name + (v ? ': in the portal.' : ': left out — the customer cannot open it.') + ' Nothing was sent.' : 'Not saved — reload the CRM and try again.';
    refreshCard(pid); return ok;
  });
}
function html2pdfReady(){
  if (W.html2pdf) return Promise.resolve(true);
  return new Promise(function(res){ var sc = D.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    sc.onload = function(){ res(!!W.html2pdf); }; sc.onerror = function(){ res(false); }; D.head.appendChild(sc); later(function(){ res(!!W.html2pdf); }, 15000); });
}
function toFile(html, name){
  return html2pdfReady().then(function(ok){
    if (!ok || !W._gcPdfHolderHtml) return new File([html], name + '.html', { type: 'text/html' });
    var holder = D.createElement('div'); holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:816px;background:#fff'; holder.className = 'gc-pdfh'; holder.innerHTML = W._gcPdfHolderHtml(html, '.gc-pdfh'); D.body.appendChild(holder);
    return W.html2pdf().set({ margin: 0, image: { type: 'jpeg', quality: 0.92 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' } }).from(holder).outputPdf('blob')
      .then(function(b){ holder.remove(); return new File([b], name + '.pdf', { type: 'application/pdf' }); }, function(){ holder.remove(); return new File([html], name + '.html', { type: 'text/html' }); });
  });
}
function addJobDoc(rec){
  var all = (crm().projectDocs || W._gcProjectDocs || []).slice();
  if (all.some(function(d){ return d && d.id === rec.id; })) return Promise.resolve();
  var next = all.concat([rec]);
  return Promise.resolve(W.idbSet ? W.idbSet('projectDocs', next) : null).then(null, function(){}).then(function(){
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? (prev.some(function(d){ return d && d.id === rec.id; }) ? prev : prev.concat([rec])) : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
  });
}
function postOne(pid, k, d){
  var EF = W._gcEstFlow;
  if (d.id === 'proposal') return EF.post(pid, k.est.id, { force: true }).then(function(r){ return !!(r && r.ok); });
  if (typeof W._gcStoreFile !== 'function') return Promise.resolve(false);
  return EF.make(pid, d.id).then(function(html){
    if (!html) return false;
    var nm = s(d.name).replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);
    return toFile(html, nm).then(function(f){ return W._gcStoreFile(f, { kind: 'doc', pid: pid, name: f.name }).then(function(meta){
      if (!meta || !meta.ref) return false;
      var at = nowIso();
      return addJobDoc({ id: 'pdoc_pw_' + d.id + '_' + Date.now().toString(36), pid: s(pid), name: f.name, cat: 'Customer portal', type: f.type, size: meta.size || f.size, ref: meta.ref, hash: meta.hash || '',
        uploaded: at.slice(0, 10), uploadedAt: at, by: me(), portalShare: true, portalLive: true, portalLiveAt: at, portalLiveBy: me(), source: 'portal-card', paperId: d.id, paperEst: s(k.est && k.est.id), savedAt: at }).then(function(){ return true; });
    }); });
  });
}
function postSelected(pid){
  var EF = W._gcEstFlow, k = EF && EF.packet ? EF.packet(pid) : null; if (!k || PP.busy[pid]) return Promise.resolve(false);
  var p = proj(pid), why = EF.readyWhy ? EF.readyWhy(k.est, k.job) : '';
  var r0 = null;
  var list = arr(k.docs).filter(function(d){ return paperOn(pid, d.id) && !(d.id === 'proposal' && why); });
  PP.busy[pid] = true; PP.msg[pid] = 'Putting ' + list.length + ' in the portal…'; refreshCard(pid);
  var done = [], bad = [];
  var chain = Promise.resolve();
  list.forEach(function(d){ chain = chain.then(function(){ var now = inPortalNow(pid, k, r0); if (d.id !== 'proposal' && now[d.id]) return; return postOne(pid, k, d).then(function(ok){ (ok ? done : bad).push(d.name); }, function(){ bad.push(d.name); }); }); });
  return chain.then(function(){
    delete PP.busy[pid];
    PP.msg[pid] = (done.length ? '✓ In the portal: ' + done.join(' · ') + '. Nothing was e-mailed or texted.' : '') + (bad.length ? ' Not posted: ' + bad.join(' · ') + ' — try again.' : '');
    note('post', { pid: pid, done: done, bad: bad }); refreshCard(pid); return !bad.length;
  });
}
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-pd-paper-in')) return;
  e.stopPropagation(); t.disabled = true; paperSave(t.getAttribute('data-pid'), t.getAttribute('data-pd-paper-in'), !!t.checked);
}, true);
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-pd-post]'); if (!b || b.disabled) return;
  var h = b.closest('[data-gcef]'); if (!h) return;
  e.preventDefault(); e.stopPropagation(); b.disabled = true; postSelected(h.getAttribute('data-gcef'));
}, true);

/* the shared per-paper switch any row can call (the 📄 Paperwork card today; 🧭 Steps & papers next):
   window._gcPortalDoc.isOn(job, docKey) → true / false (the job's own choice, else ⚙ Admin → 🌐 Portal defaults for the job's kind)
   window._gcPortalDoc.set(job, docKey, on) → Promise<boolean> (saved on the job: project.paperPortal.sel + paperPortalLog — nothing is sent)
   window._gcPortalDoc.renderSwitch(job, docKey, label?) → the "In portal" switch's HTML (it saves itself on change)
   window._gcPortalDoc.post(job) → Promise — puts every switched-on paper that is not in the portal yet in it (posts only)
   job = a project or its id; docKey = proposal · co · warranty · cancel · lien (anything else counts as "Other papers") */
function pidOf(job){ return s(job && typeof job === 'object' ? job.id : job); }
W._gcPortalDoc = { isOn: function(job, key){ return paperOn(pidOf(job), s(key)); }, set: function(job, key, on){ return paperSave(pidOf(job), s(key), !!on); },
  renderSwitch: function(job, key, label){ return paperToggle(pidOf(job), { id: s(key), name: s(label) || s(key) }); }, post: function(job){ return postSelected(pidOf(job)); },
  item: function(key){ return PD.paperItem(key); } };

W._gcPortalDef = { MARK: MARK, load: load, renderAdmin: renderAdmin, jobBlock: jobBlock, setCell: setCell, jobCell: jobCell, jobReset: jobReset, paperToggle: paperToggle, paperSig: paperSig, paperStrip: paperStrip, paperSave: paperSave, postSelected: postSelected, paperOn: paperOn,
  state: function(){ return { loaded: !!S.t, canEdit: S.canEdit, cells: S.t ? S.t.cells : null, err: S.err, msg: S.msg, log: LOG.slice(-30) }; } };
try { console.log('[GC] 🌐 Portal defaults: who sees what on the portal (patch PORTALDEF) — _gcPortalDef.state()'); } catch (e) {}
})();
