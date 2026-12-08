<script src="bidform-vis.js"></script>   <!-- patch BIDFORM: the bid-form rule (the server requires the same file) -->
<script id="gc-patch-bidform">
/* __GC_PATCH_BIDFORM__ (owner 12/8: "We need the bid forms where subs can't see — only admin and estimators can see, and PMs can see when
   assigned. Subs never see bid forms, only scopes, addendums and plans. Will this update what I have on portal right now?" — yes: the server
   drops a staff-only file from every sub's view when it is read, so the jobs already on the portal are covered with nothing re-posted).
   The rule: /bidform-vis.js (window._gcBidFormVis) — plans · specs · addendum · scope · bidform · other; a bidform (or "unsure") is 🔒 staff only.
   On this page:
     📢 Put on bid portal (patch BIDPOST + PORTFORM, tools/portform_block.js) → its files list: each file says "👁 Subs see" or
        "🔒 Bid form — staff only" / "🔒 Unsure — show to subs?". Owners and estimators get a toggle per file: before the post it goes with
        the post (logged on the job); on a file already shared it changes at once (bid-hub op filevis, logged).
     🏗 Bid portal → 📂 Manage → plans: the same badge (and toggle) on every file.
     🏗 Bid portal: "🔒 Portal check" (Owners / estimators) — a read-only list of the jobs on the portal with a file subs no longer get.
   Never a popup (alert / confirm); inline messages only. */
(function(W, D){
'use strict';
if (W._gcBidFormUI) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC BIDFORM]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function fn(path, body){
  if (W._gcSys && W._gcSys.fn) return W._gcSys.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function V(){ return W._gcBidFormVis || null; }
/* by role, never a name: Owners and estimators may change who sees a file */
function myRole(){ var m = W._gcMeNow, r = ''; try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m && m.role); } catch (e) { r = s(m && m.role); }
  try { var p = W.GC && W.GC.position && W.GC.position(); if (p) r += ' ' + s(p.acts_as) + ' ' + s(p.title); } catch (e) {} return r; }
function canToggle(){
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  try { if (W._gcBidRole && W._gcBidRole.admin && W._gcBidRole.admin()) return true; } catch (e) {}
  return /estimat/i.test(myRole());   /* an Estimator / Senior Estimator seat (the CRM's position), never a name */
}
function stateOf(f, kind){
  var v = V(); if (!v) return { cat: 'other', staff: false, unsure: false, set: '', label: '' };
  var st = v.state(f || {}, kind || 'plan');
  if (f && typeof f.staffOnly === 'boolean') { st.staff = f.staffOnly; st.unsure = !!f.unsure; st.cat = s(f.cat) || st.cat; st.set = s(f.visSet) || st.set;
    st.label = st.staff ? (st.unsure ? '🔒 Unsure — staff only' : st.cat === 'bidform' ? '🔒 Bid form — staff only' : '🔒 Staff only') : '👁 Subs see'; }
  return st;
}
var CSS = '.gcbf-tag{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:6px;font-size:12px;vertical-align:middle}'
  + '.gcbf-pill{display:inline-block;border-radius:999px;padding:1px 8px;font-weight:700;font-size:12px;white-space:nowrap}'
  + '.gcbf-pill.lock{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}.gcbf-pill.see{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}'
  + '.gcbf-tog{font:600 12px inherit;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:2px 8px;cursor:pointer;min-height:28px}'
  + '.gcbf-tog:hover{background:#f8fafc}.gcbf-msg{font-size:12px;color:#475569}'
  + '.gcbf-check{margin:8px 0;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;max-width:100%;overflow-wrap:anywhere}'
  + '.gcbf-check ul{margin:6px 0 0 18px;padding:0}.gcbf-check li{margin:2px 0}';
function css(){ if (D.getElementById('gcbf-css')) return; var st = D.createElement('style'); st.id = 'gcbf-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
/* the files shown on the open form / Manage view: i → { f, job, kind, shared } */
var REG = {}, SEQ = 0;
function tagHtml(key){
  var x = REG[key]; if (!x) return '';
  var st = stateOf(x.f, x.kind), can = canToggle(), out = '<span class="gcbf-tag" data-bf-tag="' + esc(key) + '">';
  out += '<span class="gcbf-pill ' + (st.staff ? 'lock' : 'see') + '" title="' + esc(st.staff ? 'Subs never see this file — Owners, executives, the office, estimators and the job\'s PM do' : 'On the bid site for the subs who may see this job') + '">' + esc(st.label || (st.staff ? '🔒 Staff only' : '👁 Subs see')) + '</span>';
  if (can) {
    if (st.staff) out += '<button type="button" class="gcbf-tog" data-bf-tog="' + esc(key) + '" data-v="subs">' + (st.unsure ? 'Show to subs' : st.cat === 'bidform' ? 'Not a bid form — show to subs' : 'Show to subs') + '</button>';
    else out += '<button type="button" class="gcbf-tog" data-bf-tog="' + esc(key) + '" data-v="staff" title="Keep this file for GrayCo staff only">🔒 Staff only</button>';
    if (st.set) out += '<button type="button" class="gcbf-tog" data-bf-tog="' + esc(key) + '" data-v="" title="Let the bid-form rule decide again">↺ Auto</button>';
  }
  return out + '<span class="gcbf-msg" data-bf-msg></span></span>';
}
/* 📢 Put on bid portal: one file of the files list. f = the form's file ({ ref, name, category, vis }), job = the posted bid job (or null) */
function fileTag(f, i, job){
  if (!f || f.link) return '';
  css();
  var shared = !!(job && job.id && arr(job.crmFileRefs).indexOf(s(f.ref)) > -1);
  var pf = shared && job && arr(job.files).filter(function(x){ return x && s(x.name) === s(f.name); })[0];   /* the posted copy (its server state) */
  var key = 'f' + i;
  REG[key] = { f: pf ? Object.assign({}, f, { staffOnly: pf.staffOnly, unsure: pf.unsure, cat: pf.cat, visSet: pf.visSet }) : f, src: f, job: job, kind: 'plan', shared: shared, name: pf ? s(pf.name) : s(f.name), fileRef: pf ? s(pf.fileRef) : '' };
  return tagHtml(key);
}
/* 📂 Manage → plans: one file row (p from bid-hub ?manage — it carries staffOnly / unsure / cat / visSet) */
function manageTag(p, jobId){
  if (!p) return '';
  css();
  var key = 'm' + (++SEQ);
  REG[key] = { f: p, src: p, job: { id: s(jobId) }, kind: 'plan', shared: true, manage: true, name: s(p.name), fileRef: s(p.fileRef) };
  return tagHtml(key);
}
function redraw(key){ var el = D.querySelector('[data-bf-tag="' + key + '"]'); if (el) el.outerHTML = tagHtml(key); }
function say(key, t){ var el = D.querySelector('[data-bf-tag="' + key + '"] [data-bf-msg]'); if (el) el.textContent = t; }
function toggle(key, v){
  var x = REG[key]; if (!x || !canToggle()) return;
  if (!x.shared) {   /* not on the bid site yet: goes with the post (the server logs it) */
    if (v) x.src.vis = v; else delete x.src.vis;
    x.f = x.src; delete x.f.staffOnly; redraw(key); say(key, v === 'subs' ? 'Subs will see it' : v === 'staff' ? 'Staff only' : 'Auto');
    return Promise.resolve(true);
  }
  say(key, 'Saving…');
  return fn('bid-hub', { op: 'filevis', jobId: s(x.job && x.job.id), fileRef: x.fileRef, name: x.name, vis: v }).then(function(r){
    var g = (r && r.file) || {};
    x.f = Object.assign({}, x.f, { staffOnly: !!g.staffOnly, unsure: !!g.unsure, cat: s(g.cat) || x.f.cat, visSet: s(g.visSet) });
    if (x.manage) Object.assign(x.src, { staffOnly: x.f.staffOnly, unsure: x.f.unsure, cat: x.f.cat, visSet: x.f.visSet });   /* 📂 Manage redraws from its own data */
    else if (x.src && x.src !== x.f) { if (v) x.src.vis = v; else delete x.src.vis; }
    redraw(key); say(key, g.staffOnly ? '🔒 Saved — staff only' : '👁 Saved — subs see it');
    toast((g.staffOnly ? '🔒 ' : '👁 ') + x.name + (g.staffOnly ? ' — staff only' : ' — subs see it'));
  }, function(e){ say(key, s(e && e.message) || 'Not saved — try again.'); });
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-bf-tog]') : null;
  if (b) { ev.preventDefault(); ev.stopPropagation(); toggle(b.getAttribute('data-bf-tog'), b.getAttribute('data-v') || ''); return; }
  var c = ev.target && ev.target.closest ? ev.target.closest('[data-bf-check-go]') : null;
  if (c) { ev.preventDefault(); check(c); }
}, true);
/* 🔒 Portal check (read only, Owners / estimators) */
function checkBar(){
  if (!canToggle()) return '';
  css();
  return '<div class="gcbf-check" data-bf-check><b>🔒 Bid forms are staff only</b> <span class="mut">— subs never get a bid form, on the jobs already on the portal too.</span> '
    + '<button type="button" class="gcbf-tog" data-bf-check-go>🔎 Portal check</button><div data-bf-check-out></div></div>';
}
function check(btn){
  var box = btn.closest('[data-bf-check]'), out = box && box.querySelector('[data-bf-check-out]'); if (!out) return;
  out.innerHTML = '<div class="mut">Checking the jobs on the portal…</div>';
  return fn('bid-hub?portalcheck=1').then(function(r){
    var js = arr(r && r.jobs);
    if (!js.length) { out.innerHTML = '<div class="mut">No job on the portal has a bid form — nothing changed for subs.</div>'; return; }
    out.innerHTML = '<div><b>' + (+r.files || 0) + ' file' + (+r.files === 1 ? '' : 's') + ' on ' + js.length + ' job' + (js.length === 1 ? '' : 's') + ' that subs no longer see:</b></div><ul>'
      + js.map(function(j){ return '<li><b>' + esc(j.title || 'Bid job') + '</b> <span class="mut">(' + esc(j.visibility === 'private' ? '🔒 private' : '🌐 public') + ')</span>: '
        + arr(j.files).map(function(f){ return esc(f.name) + ' <span class="mut">(' + esc(f.where) + (f.unsure ? ' · unsure — open 📂 Manage to show it' : '') + ')</span>'; }).join(', ') + '</li>'; }).join('') + '</ul>';
  }, function(e){ out.innerHTML = '<div class="mut" style="color:#b91c1c">' + esc(s(e && e.message) || 'Could not check — try again.') + '</div>'; });
}
W._gcBidFormUI = { fileTag: fileTag, manageTag: manageTag, checkBar: checkBar, toggle: toggle, canToggle: canToggle, state: stateOf, _reg: REG };
})(window, document);
</script>
