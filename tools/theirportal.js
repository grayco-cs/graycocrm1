<script id="gc-patch-theirportal">
/* __GC_PATCH_THEIRPORTAL__ — 🌐 THE GC'S / COMMERCIAL CUSTOMER'S / TPA'S OWN PORTAL ON THE JOB (owner 12/23: a GC "sent us a portal link for
   their job that we won under them, we need a spot where we can add that portal link … only for GCs"; "some commercial customers have
   portal links for their pay apps too … no residential has that, TPAs have their own links too sometimes and their own requirements").
   One button at the top of ⋯ More (owner 12/23: "that gc portal button only should show up on gc jobs in more up top … click that button to see
   the portal link and click it"); commercial and insurance / TPA jobs have theirs there too. Never on a residential job, never beside the main buttons. It keeps their link and what they require (job.theirPortal = { url, req, by, at }).
   Staff only: admins, office, PMs and estimators — not supers, APMs, crews, customers or subs. Nothing is sent to anyone.
   API: window._gcTheirPortal = { kind(p), can(), open(pid), paint(p, before), url(text), same(p) } */
(function(W){
'use strict';
if (W._gcTheirPortal) return;
var D = W.document;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function jobs(){ return arr(W._crm && W._crm.projects); }
function proj(id){ return jobs().filter(function(p){ return p && s(p.id) === s(id); })[0] || null; }
function role(){ var r = ''; try { r = W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) {} if (!r) { try { r = s(W._gcRoleOf ? W._gcRoleOf(W._gcMeNow) : (W._gcMeNow || {}).role); } catch (e) {} } return r; }
function can(){ try { if (W._gcIAmApm && W._gcIAmApm()) return false; } catch (e) {} var r = low(role()); return !/assistant project|\bapm\b/.test(r) && /admin|owner|office|project manager|\bpm\b|estimator|account/.test(r); }
/* '' = residential */
function kind(p){
  if (!p) return ''; var R = W._gcInsRule, T = W._gcEstTpl;
  if (p.gcJob === true || p.hiredByGc === true || low(p.hiredBy) === 'gc' || arr(p.gcContacts).length) return 'gc';
  try { if (R && (R.tpaOf(p) || R.verdict(p) === true)) return 'tpa'; } catch (e) {}
  var gcName = [p.gc, p.gcName, p.generalContractor, p.gcCompany].map(s).filter(function(x){ return x && !/^gray\s*co\b/i.test(x); })[0]; if (p.gcJob !== false && gcName) return 'gc';
  var com = p.isCommercial === true || p.commercial === true || /commercial|industrial|tenant|government|municipal|new construction \(com/i.test(s(p.type) + ' ' + s(p.jobType)); try { if (!com && T && T.kindOf && T.kindOf(p, {}) === 'commercial') com = true; } catch (e) {}
  if (!com) return ''; if (p.gcJob !== false) { try { var c = T && T.comRole && T.comRole(p, {}); if (c && c.sure && c.role === 'sub') return 'gc'; } catch (e) {} }
  return 'com';
}
var NAME = { gc: 'GC portal', tpa: 'TPA portal', com: 'Pay app portal' };
function data(p){ var o = p && p.theirPortal; return o && typeof o === 'object' ? o : {}; }
function name(p){ return NAME[kind(p)] || 'Their portal'; }
function label(p){ return '🌐 ' + (s(data(p).url) ? name(p) : 'Add ' + name(p)); }
function show(p){ return !!p && can() && !!(kind(p) || s(data(p).url) || s(data(p).req)); }
/* what was pasted → a web link, or '' (only http / https; "portal.gc.com/x" gets https) */
function url(t){
  t = s(t); var m = /https?:\/\/[^\s<>"']+/i.exec(t); t = m ? m[0].replace(/[).,;]+$/, '') : t; if (!t || /\s/.test(t)) return '';
  if (!/^[a-z][a-z0-9+.\-]*:/i.test(t)) t = 'https://' + t;
  try { var u = new URL(t); return /^https?:$/.test(u.protocol) && /\.[a-z]{2,}$/i.test(u.hostname) && !u.username ? u.href : ''; } catch (e) { return ''; }
}
/* the same GC / customer / TPA already has a link on another job */
function party(p){ var k = kind(p), t = ''; if (k === 'tpa') { try { t = W._gcInsRule.tpaOf(p); } catch (e) {} return t ? 'tpa|' + low(t) : ''; } t = [p.gc, p.gcName, p.generalContractor, p.gcCompany, p.client, p.customer].map(s).filter(Boolean)[0]; return t ? low(t).replace(/\b(llc|inc|co|corp|company)\b|[^a-z0-9]/g, '') : ''; }
function same(p){ var k = party(p); if (!k) return null; return jobs().filter(function(x){ return x && s(x.id) !== s(p.id) && s(data(x).url) && party(x) === k; }).sort(function(a, b){ return s(data(b).at) < s(data(a).at) ? -1 : 1; })[0] || null; }

function css(){
  if (D.getElementById('gctp-css')) return; var st = D.createElement('style'); st.id = 'gctp-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gctp-m{display:none}.gc-fs-open .gctp-m{display:block;margin:0 0 10px}.gctp-m button{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#1f2937;font:800 16px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gctp-ov{position:fixed;inset:0;z-index:2147483300;background:rgba(17,24,39,.45);display:flex;align-items:flex-start;justify-content:center;padding:6vh 12px;overflow:auto}'
    + '.gctp{background:#fff;color:#111827;border-radius:16px;width:min(520px,100%);box-sizing:border-box;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);font:15px/1.4 Inter,-apple-system,system-ui,Arial,sans-serif}'
    + '.gctp h2{margin:0 0 2px;font-size:18px}.gctp .sub{color:#4b5563;font-size:13.5px}.gctp label{display:block;font-weight:700;font-size:13.5px;margin:14px 0 6px}'
    + '.gctp input,.gctp textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font:16px Inter,-apple-system,system-ui,Arial,sans-serif;color:#111827;background:#fff}.gctp textarea{min-height:110px;resize:vertical}'
    + '.gctp .req{white-space:pre-wrap;overflow-wrap:anywhere;background:#f8fafc;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-top:12px}'
    + '.gctp .ft{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.gctp .b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #d1d5db;background:#fff;color:#1f2937;font:700 15px Inter,-apple-system,system-ui,Arial,sans-serif;cursor:pointer;text-decoration:none}'
    + '.gctp .b.pri{background:#15803d;border-color:#15803d;color:#fff;flex:1 1 200px}.gctp .use{width:100%;margin-top:10px}.gctp .msg{color:#b91c1c;font-weight:700;min-height:1.2em;margin-top:8px}';
  (D.head || D.documentElement).appendChild(st);
}
var O = null;
function close(){ if (O) O.ov.remove(); O = null; D.removeEventListener('keydown', key, true); }
function dirty(){ if (!O || !O.edit) return false; var d = data(proj(O.pid)), u = O.ov.querySelector('[data-gctp=url]'), r = O.ov.querySelector('[data-gctp=req]'); return s(u && u.value) !== s(d.url) || s(r && r.value) !== s(d.req); }
function key(e){ if (e.key === 'Escape' && O && !dirty()) { e.preventDefault(); e.stopPropagation(); close(); } }
function open(pid, edit){
  var p = proj(pid); if (!p || !can()) return; close(); css(); var d = data(p), has = !!(s(d.url) || s(d.req)); edit = !!edit || !has;
  var ov = D.createElement('div'); ov.className = 'gctp-ov'; ov.setAttribute('data-gc-keep', '1'); var x = edit ? same(p) : null;
  ov.innerHTML = '<div class="gctp" role="dialog" aria-modal="true" aria-label="' + esc(name(p)) + '"><h2>🌐 ' + esc(name(p)) + '</h2><div class="sub">' + esc(p.name) + '</div>'
    + (edit
      ? (x ? '<button type="button" class="b use" data-gctp="use">Use the link from ' + esc(x.name) + '</button>' : '')
        + '<label for="gctp-u">Their link</label><input id="gctp-u" data-gctp="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste the link they sent" value="' + esc(d.url) + '">'
        + '<label for="gctp-r">What they require</label><textarea id="gctp-r" data-gctp="req" maxlength="4000" placeholder="Pay app due dates, forms, photos, who to send to (no passwords)">' + esc(d.req) + '</textarea>'
        + '<div class="msg" role="alert" data-gctp="msg"></div><div class="ft"><button type="button" class="b pri" data-gctp="save">Save</button><button type="button" class="b" data-gctp="x">Cancel</button></div>'
      : (s(d.req) ? '<div class="req">' + esc(d.req) + '</div>' : '')
        + '<div class="ft">' + (url(d.url) ? '<a class="b pri" data-gctp="go" target="_blank" rel="noopener noreferrer" href="' + esc(url(d.url)) + '">Open their portal ↗</a>' : '') + '<button type="button" class="b" data-gctp="edit">Edit</button><button type="button" class="b" data-gctp="x">Close</button></div>')
    + '</div>';
  D.body.appendChild(ov); O = { ov: ov, pid: s(p.id), edit: edit }; D.addEventListener('keydown', key, true);
  ov.addEventListener('click', function(e){
    if (e.target === ov) { if (!dirty()) close(); return; }
    var b = e.target.closest ? e.target.closest('[data-gctp]') : null, k = b && b.getAttribute('data-gctp'); if (!k) return;
    if (k === 'x') close(); else if (k === 'edit') open(pid, true); else if (k === 'save') save(b);
    else if (k === 'use' && x) { ov.querySelector('[data-gctp=url]').value = s(data(x).url); var r = ov.querySelector('[data-gctp=req]'); if (!s(r.value)) r.value = s(data(x).req); b.remove(); }
  });
  if (edit && !W.matchMedia('(pointer:coarse)').matches) { try { ov.querySelector('[data-gctp=url]').focus(); } catch (e) {} }
}
async function save(btn){
  var o = O; if (!o) return; var msg = o.ov.querySelector('[data-gctp=msg]'), t = s(o.ov.querySelector('[data-gctp=url]').value), u = url(t), r = s(o.ov.querySelector('[data-gctp=req]').value).slice(0, 4000);
  if (t && !u) { msg.textContent = 'That does not look like a web link. Paste the whole link from their e-mail.'; return; }
  if (!t && !r && !s(data(proj(o.pid)).url) && !s(data(proj(o.pid)).req)) { msg.textContent = 'Paste their link first.'; return; }
  btn.disabled = true; btn.textContent = 'Saving…'; msg.textContent = ''; var me = W._gcMeNow || {}, ok = false;
  try { ok = await W._gcxPatchJob(o.pid, { theirPortal: { url: u, req: r, by: s(me.name) || s(me.email), at: new Date().toISOString() } }, name(proj(o.pid))); } catch (e) { ok = false; }
  if (ok === false) { if (O === o) { btn.disabled = false; btn.textContent = 'Save'; msg.textContent = 'It did not save. Your text is still here; press Save again.'; } return; }
  if (O === o) { close(); if (u || r) open(o.pid); }
  try { if (W._gcBpHeadPaint) W._gcBpHeadPaint(); tile(); var np = proj(o.pid), old = D.querySelector('[data-gctp-open]'); if (old && np) { var h = D.createElement('div'); h.innerHTML = btn(np); if (h.firstChild) old.parentNode.replaceWith(h.firstChild); } } catch (e) {}
}
/* the job header (called with the 📢 / 🤝 buttons' own paint) */
function paint(p, before){
  var b = D.getElementById('gctp-head'); if (!before || !show(p)) { if (b) b.remove(); return; } css();
  if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gctp-head'; b.setAttribute('data-gc-keep', '1'); b.style.cssText = 'font-size:10px;padding:3px 10px'; b.addEventListener('click', function(e){ e.stopPropagation(); open(b.__pid); }); }
  b.__pid = p.id; var t = label(p); if (b.textContent !== t) b.textContent = t;
  if (b.hasAttribute('data-jmk')) b.removeAttribute('data-jmk');   /* no mark = it is listed under ⋯ More (tools/jobmore.js puts it first) */
  if (b.parentNode !== before.parentNode) before.parentNode.insertBefore(b, before);
}
/* the phone's job page: a tile; behind its More until there is a link */
function tile(){
  var g = D.querySelector('#_gcJobDash .gcfp-grid'), ov = D.getElementById('_gcJobDash'); if (!g || !ov) return; var p = proj(ov.getAttribute('data-gcfp') || (W._gcCurrentJob && W._gcCurrentJob.id)), b = g.querySelector('[data-fp="their"]');
  if (!show(p) || D.querySelector('#_gcJobDash .gc-fs-job')) { if (b) b.remove(); return; }   /* the newer job page has its own (btn) */
  if (!b) { var m = g.querySelector('button[data-fp]'); if (!m) return; b = m.cloneNode(true); b.removeAttribute('id'); b.removeAttribute('data-ji'); b.setAttribute('data-fp', 'their'); b.onclick = null; b.style.display = '';
    b.addEventListener('click', function(e){ e.stopPropagation(); e.preventDefault(); open(b.getAttribute('data-pid')); }, true); }
  b.setAttribute('data-pid', p.id); var k = b.children; if (k.length >= 2) { k[0].textContent = '🌐'; k[1].textContent = label(p).replace(/^🌐 /, ''); while (k.length > 2) k[2].remove(); } else b.textContent = label(p);
  b.classList.add('gcfm-ov'); if (!b.parentNode) g.insertBefore(b, g.querySelector('.gcfm-ov'));
}
function wrap(){ var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcTP) return; var w = function(){ var r = f.apply(this, arguments); try { tile(); } catch (e) {} return r; }; try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {} w.__gcTP = true; W._gcJobDashboard = w; }
/* the phone's job page: the first thing under ➕ More for this job */
function btn(p){ if (!show(p)) return ''; css(); return '<div class="gctp-m"><button type="button" data-gctp-open="' + esc(p.id) + '"><span class="e">🌐</span><span>' + esc(label(p).replace(/^🌐 /, '')) + '</span></button></div>'; }
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-gctp-open]') : null; if (!b) return; e.preventDefault(); e.stopPropagation(); open(b.getAttribute('data-gctp-open')); }, true);
W._gcTheirPortal = { btn: btn, kind: kind, can: can, open: open, paint: paint, tile: tile, url: url, same: same, label: label };
wrap(); W.addEventListener('load', function(){ W.setTimeout(wrap, 1500); });
})(window);
</script>
