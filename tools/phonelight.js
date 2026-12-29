/* __GC_PATCH_PHONELIGHT__ — a phone shows the finished 3D, it does not build.   (tools/patch_PHONELIGHT.py)
   Owner 12/23: "I don't know if we should even have plan builder and those crazy apps on our app. Desktop yes … too much for a small phone. We can
   show the 3D rendering, just that … We can give it instructions scopes etc in job notes that will help build on desktop … Don't break the app
   taking this off, just don't show that in app."
   On a phone (phone / Field mode; a tablet with the desktop view and a computer are as before), for every role:
   • the ways into PlanBuilder, RoofScout, the 3D editor and the takeoff / measuring tools are not shown; nothing is removed.
   • 🧊 View the 3D on a job / lead that has a finished model (⚡ auto takeoff's model, or a plan drawn in PlanBuilder): look only (js/look.js).
   • an old link or saved view that still leads to a builder shows a small card: "This is built on the computer" + a notes box + Back.
   • 📐 Notes for the plan: saved with the job's updates / the lead's notes, marked "📐 For the plan". On the computer they are in the same notes
     list, and in one line at the top of PlanBuilder for that job.
   window._gcPhoneLight = { on(), card(el, what), note(id), view3d(id), model(id), notes(pid), headHtml(pid), blocked(url) } */
(function(W){
'use strict';
var D = W.document; if (!D || W._gcPhoneLight) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PHONELIGHT]', e && e.message || e); } catch (x) {} }
function toast(t, ms){ try { if (W._gcToast) W._gcToast(t, ms || 4000); } catch (e) {} }
var MARK = '📐 For the plan: ', HTML = D.documentElement;
function on(){ try { if (W._gcDevice && W._gcDevice.phone && W._gcDevice.phone()) return true; } catch (e) {} return HTML.classList.contains('_fieldmode'); }
function me(){ try { return s(W.localStorage.getItem('grayco_user')) || s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function rec(id){ var c = W._crm || {}, f = function(l){ return arr(l).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }, p = f(c.projects); return p ? { kind: 'job', r: p } : (p = f(c.leads)) ? { kind: 'lead', r: p } : null; }
function nm(x){ return x ? s(x.r.name || x.r.client || x.r.contactName || x.r.address) : ''; }

/* ═════ what a phone does not show ═════ */
var WORDS = /PlanBuilder|RoofScout|Pascal|Takeoff Manager|Import Takeoff|Open in takeoff|^\W*Takeoff$|Measure \/ Plans|[Mm]easure (the )?roof|Roof from address|3D (design )?studio|Design Studio|⚡ Electrical → estimate/;
var SEL = 'button,a,[role="button"],[role="menuitem"],[role="option"],option';
var CSS = '#gcl-drawer #gc-pl-dn{display:flex;gap:8px}#gcl-drawer #gc-pl-dn>*{flex:1 1 0;min-width:0;margin-top:0!important}#gcl-drawer #gc-pl-dn>:empty{display:none}#gcl-drawer #gc-pl-dn button{width:100%;font-size:15px!important;padding:6px 8px!important}html._gcpl [data-gc-pl-hide],html._gcpl #gcl-rs-wrap,html._gcpl [data-rm="measure"],html._gcpl #gc-jp2-measure,html._gcpl [data-jp2-pb],html._gcpl [data-pj^="pbopen:"],html._gcpl [data-bp-pb],html._gcpl [data-at="pb"],html._gcpl [data-p="pb"],html._gcpl [data-fa="roofscout"],html._gcpl [data-ra-a="roofscout"],html._gcpl [data-p3d-open],html._gcpl [data-p3de-pull],html._gcpl [data-p3ds-pull]{display:none!important}' +
  '.gc-pl-card{max-width:520px;margin:16px auto;padding:18px 16px;background:#fff;border:1px solid #e5e7eb;border-radius:16px;color:#111827;font:400 16px/1.45 Inter,-apple-system,Arial,sans-serif;box-sizing:border-box}.gc-pl-card h3{margin:0 0 6px;font:800 19px Inter,-apple-system,Arial,sans-serif}' +
  '.gc-pl-card textarea,.gc-pl-sh textarea{width:100%;box-sizing:border-box;min-height:120px;margin:10px 0;padding:12px;border:1px solid #9ca3af;border-radius:12px;background:#fff;color:#111827;font:400 16px/1.4 Inter,-apple-system,Arial,sans-serif}' +
  '.gc-pl-b{display:block;width:100%;min-height:52px;margin:0 0 8px;padding:8px 14px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 17px Inter,-apple-system,Arial,sans-serif;text-align:center;cursor:pointer;box-sizing:border-box}.gc-pl-b.go{background:#b91c1c;border-color:#b91c1c;color:#fff}.gc-pl-b.d3{background:#111827;border-color:#111827;color:#fff}' +
  '.gc-pl-sh{position:fixed;inset:0;z-index:2147483210;display:flex;align-items:flex-end;background:rgba(17,24,39,.45)}.gc-pl-sh .gc-pl-card{width:100%;margin:0 auto;border-radius:18px 18px 0 0;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))}' +
  '.gc-pl-old{margin:4px 0 8px;padding:8px 10px;border-radius:10px;background:#f3f4f6;font-size:14px;max-height:130px;overflow:auto;white-space:pre-wrap}.gc-pl-row{margin:10px 0}' +
  '#gc-pl-3d{position:fixed;inset:0;z-index:2147483647;background:#e9eef2}#gc-pl-3d iframe{position:absolute;inset:0;width:100%;height:100%;border:0}#gc-pl-3d .x{position:absolute;right:10px;top:calc(10px + env(safe-area-inset-top,0px));z-index:2;min-height:46px;padding:0 16px;border:0;border-radius:23px;background:rgba(17,17,19,.86);color:#fff;font:700 16px Inter,-apple-system,Arial,sans-serif}' +
  '.gc-pl-head{font-size:13px;margin:6px 0 0}.gc-pl-head summary{cursor:pointer;font-weight:700}.gc-pl-head div{margin:4px 0;white-space:pre-wrap}';
function css(){ if (D.getElementById('gc-pl-css')) return; var e = D.createElement('style'); e.id = 'gc-pl-css'; e.textContent = CSS; (D.head || HTML).appendChild(e); }
function look1(b){
  var own = b.closest('.gc-pl-card,#gc-pl-3d,.gcaw-sh' /* patch AIWORK */), t = own ? '' : s(b.textContent), h = t.length > 0 && t.length < 170 && WORDS.test(t);
  if (!h && !own && b.tagName === 'A') h = blocked(b.getAttribute('href'));
  if (h) { if (!b.hasAttribute('data-gc-pl-hide')) b.setAttribute('data-gc-pl-hide', ''); } else if (b.hasAttribute('data-gc-pl-hide')) b.removeAttribute('data-gc-pl-hide');
}
function sweep(root){ if (!root || root.nodeType !== 1) return; if (root.matches(SEL)) look1(root); else { var p = root.closest(SEL); if (p) look1(p); } var L = root.querySelectorAll(SEL); for (var i = 0; i < L.length; i++) look1(L[i]); }
var Q = [], qT = 0, OB = null;
function flush(){ qT = 0; var L = Q; Q = []; if (!on()) { sync(); return; } if (L.length > 400) L = [D.body]; L.forEach(function(n){ if (n.isConnected) sweep(n); }); places(); }
function queue(n){ Q.push(n); if (!qT) qT = later(flush, 120); }
function sync(){
  var y = on(); if (y !== HTML.classList.contains('_gcpl')) HTML.classList.toggle('_gcpl', y);
  if (y && !OB && D.body) { css(); OB = new W.MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m.type === 'characterData') { if (m.target.parentElement) queue(m.target.parentElement); } else for (var j = 0; j < m.addedNodes.length; j++) { var n = m.addedNodes[j]; if (n.nodeType === 1) queue(n); else if (n.nodeType === 3 && n.parentElement) queue(n.parentElement); } } }); OB.observe(D.body, { childList: true, subtree: true, characterData: true }); sweep(D.body); places(); }
  else if (!y && OB) { OB.disconnect(); OB = null; }
}

/* ═════ the notes ═════ */
function lines(t){ return s(t).split('\n').filter(function(x){ return x.indexOf(MARK.trim()) >= 0; }).map(function(x){ return s(x.slice(x.indexOf(MARK.trim()) + MARK.trim().length)); }); }
function notes(id){   /* newest first: the job's own, then the lead's it came from */
  var x = rec(id), out = []; if (!x) return out;
  var take = function(r, job){ arr(r && r.updates).forEach(function(u){ if (u && s(u.text).indexOf(MARK.trim()) === 0) out.push({ t: s(u.text).slice(MARK.trim().length).trim(), by: s(u.by), at: s(u.at) }); }); lines(r && r.notes).reverse().forEach(function(t){ out.push({ t: t, by: '', at: '' }); }); };
  take(x.r); if (x.kind === 'job') { var l = rec(x.r.leadId || x.r.fromLeadId); if (l && l.kind === 'lead') take(l.r); }
  return out;
}
function save(id, t){
  t = s(t); var x = rec(id), at = new Date().toISOString(), by = me(); if (!t || !x) return Promise.resolve(false);
  if (x.kind === 'job') {
    var F = (W._gcField && W._gcField.saveProject) || (W._gcAut && W._gcAut.saveProject); if (!F) return Promise.resolve(false);
    return Promise.resolve(F(s(x.r.id), function(q){ q.updates = [{ text: MARK + t.replace(/\s*\n\s*/g, ' · '), by: by, at: at, plan: true }].concat(arr(q.updates)); return q; })).then(function(){ return true; });
  }
  var H = W._gcLeadsHub; if (!H || !H.patchLead) return Promise.resolve(false);
  return Promise.resolve(H.patchLead(s(x.r.id), function(q){ q.notes = (s(q.notes) ? s(q.notes) + '\n' : '') + MARK + t.replace(/\s*\n\s*/g, ' · '); q.activity = arr(q.activity).concat([{ type: 'note', text: MARK + t, at: at, by: by }]); return q; })).then(function(){ return true; });
}
function formHtml(x, back){
  var L = x ? notes(x.r.id) : [];
  return (x ? '<div style="font-weight:700">' + esc(nm(x)) + '</div>' : '') + (L.length ? '<div class="gc-pl-old">' + L.slice(0, 8).map(function(n){ return esc('• ' + n.t); }).join('\n') + '</div>' : '') +
    (x ? '<textarea data-pl-t aria-label="Notes for the plan" placeholder="Sizes, rooms, what to change, what the customer wants…"></textarea><div data-pl-say role="status" style="font-weight:700;color:#92400e"></div><button type="button" class="gc-pl-b go" data-pl-save="' + esc(x.r.id) + '">Save the note</button>' : '') +
    '<button type="button" class="gc-pl-b" data-pl-back>' + back + '</button>';
}
function note(id){
  css(); var x = rec(id); if (!x) return null; var o = D.getElementById('gc-pl-sh'); if (o) o.remove();
  o = D.createElement('div'); o.id = 'gc-pl-sh'; o.className = 'gc-pl-sh'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(k){ o.setAttribute(k, '1'); }); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Notes for the plan');
  o.innerHTML = '<div class="gc-pl-card"><h3>📐 Notes for the plan</h3>' + formHtml(x, '‹ Back') + '</div>'; o.addEventListener('click', function(e){ if (e.target === o) o.remove(); });
  D.body.appendChild(o); return o;
}
function curId(){ var a = [], j = W._gcCurrentJob; try { a.push(W.sessionStorage.getItem('grayco_openpid')); } catch (e) {} if (j) a.push(j.id); for (var i = 0; i < a.length; i++) if (rec(a[i])) return s(a[i]); return ''; }
/* the small plain card in place of a builder: inside el (a page that would have shown it), or over the page */
function card(el, id){
  css(); var x = rec(id || curId()), h = '<h3>📐 This is built on the computer.</h3><div>' + (x ? 'Leave notes here and they go to the plan.' : 'Open the job and leave 📐 Notes for the plan there.') + '</div>';
  if (el) { var c = D.createElement('div'); c.className = 'gc-pl-card'; c.setAttribute('data-gc-keep', '1'); c.setAttribute('data-pl-page', '1'); c.innerHTML = h + '<div data-pl-3dslot></div>' + formHtml(x, '‹ Back'); el.innerHTML = ''; el.appendChild(c); if (x) slot(c.querySelector('[data-pl-3dslot]'), x.r.id); return c; }
  var o = D.getElementById('gc-pl-sh'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-pl-sh'; o.className = 'gc-pl-sh'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(k){ o.setAttribute(k, '1'); });
  o.innerHTML = '<div class="gc-pl-card">' + h + '<div data-pl-3dslot></div>' + formHtml(x, '‹ Back') + '</div>'; o.addEventListener('click', function(e){ if (e.target === o) o.remove(); }); D.body.appendChild(o); if (x) slot(o.querySelector('[data-pl-3dslot]'), x.r.id); return o;
}

/* ═════ 🧊 View the 3D ═════ */
var MD = {};
/* is there a finished model? → 'auto' (⚡ auto takeoff), a plan id drawn in PlanBuilder, or ''. Looked up once per job a minute */
function model(id){
  id = s(id); var m = MD[id]; if (m && Date.now() - m.at < 60000) return m.p;
  var drawn = function(l){ var x = rec(id), ids = [id]; if (x && x.kind === 'job' && s(x.r.leadId || x.r.fromLeadId)) ids.push(s(x.r.leadId || x.r.fromLeadId)); var h = arr(l).filter(function(r){ return r && !r.archived && ids.indexOf(s(r.pid)) >= 0 && r.data && arr(r.data.levels).some(function(L){ return arr(L.walls).length || arr(L.rooms).length; }); }).sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); })[0]; return h ? s(h.id) : ''; };
  var p = Promise.resolve().then(function(){
    return W.idbGet ? W.idbGet('gc_pb_plans') : null;
  }).then(function(l){ l = arr(l); return l.length || !(W._gcPBEST && W._gcPBEST.plans) ? l : W._gcPBEST.plans(); }).catch(function(){ return []; }).then(function(l){
    var h = drawn(l); if (h) return h;
    var A = W._gcAutoTakeoff; if (!A || !A.load) return '';
    return Promise.resolve(A.load(id)).then(function(){ var r = A.state && A.state.rec && A.state.rec[id]; return r && r.model3d && r.model3d.ref ? 'auto' : ''; });
  }).catch(function(e){ warn(e); return ''; });
  MD[id] = { at: Date.now(), p: p }; return p;
}
function view3d(id, plan){
  id = s(id); return Promise.resolve(plan || model(id)).then(function(k){
    if (!k) { toast('No 3D is built for this one yet.'); return null; }
    css(); var o = D.getElementById('gc-pl-3d'); if (o) o.remove();
    o = D.createElement('div'); o.id = 'gc-pl-3d'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(a){ o.setAttribute(a, '1'); }); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'The 3D');
    o.innerHTML = '<iframe title="The 3D" src="' + esc(k === 'auto' ? '/planbuilder/?autotakeoff=' + encodeURIComponent(id) + '&look=1' : '/planbuilder/?plan=' + encodeURIComponent(k) + '&look=1') + '"></iframe><button type="button" class="x" data-pl-x3>✕ Close</button>';
    D.body.appendChild(o); return o;
  });
}
function slot(el, id){ if (!el || el.__pl === id) return; el.__pl = id; el.innerHTML = ''; model(id).then(function(k){ if (k && el.__pl === id) el.innerHTML = '<button type="button" class="gc-pl-b d3" data-pl-3d="' + esc(id) + '">🧊 View the 3D</button>'; }); }

/* ═════ where they stand: the phone's job page (3D on view, the note under ➕ More) and lead page ═════ */
function mk(id, cls, h){ var e = D.createElement('div'); e.id = id; e.className = 'gc-pl-row ' + cls; e.setAttribute('data-gc-keep', '1'); e.innerHTML = h; return e; }
function noteBtn(id){ return '<button type="button" class="gc-pl-b" data-pl-note="' + esc(id) + '">📐 Notes for the plan</button>'; }
function places(){
  try {
    var d = D.getElementById('_gcJobDash'), b = d && d.querySelector('.gcfp-body');
    if (b) {
      var pid = s(d.getAttribute('data-gcfp')) || s((b.querySelector('.gc-fs-job') || d).getAttribute('data-fs-pid')) || s(W._gcCurrentJob && W._gcCurrentJob.id), J = b.querySelector(':scope > .gc-fs-job');
      if (pid && rec(pid)) {
        var a = b.querySelector(':scope > #gc-pl-j3'), c = b.querySelector(':scope > #gc-pl-jn');
        if (!a) { a = mk('gc-pl-j3', 'gc-fs-show', ''); if (J) J.insertAdjacentElement('afterend', a); else b.insertBefore(a, b.children[1] || null); }
        slot(a, pid);
        if (!c || c.getAttribute('data-p') !== pid) { if (c) c.remove(); c = mk('gc-pl-jn', '', noteBtn(pid)); c.setAttribute('data-p', pid); if (J) a.insertAdjacentElement('afterend', c); else b.appendChild(c); }
      }
    }
    var f = D.querySelector('#gc-ps-page[data-ps="lead"] [data-ps-fulllead]');
    if (f && !f.parentNode.querySelector('#gc-pl-ln')) { var l = s(f.getAttribute('data-ps-fulllead')), w = mk('gc-pl-ln', '', '<div data-pl-3dslot></div>' + noteBtn(l)); f.insertAdjacentElement('beforebegin', w); slot(w.querySelector('[data-pl-3dslot]'), l); }
    var g = D.querySelector('#gcl-drawer [data-d="lognote"]');
    if (g && !D.querySelector('#gcl-drawer #gc-pl-dn')) { var H = W._gcLeadsHub, lid = s(H && H.ui && H.ui().open); if (lid && rec(lid)) { var z = mk('gc-pl-dn', '', '<div data-pl-3dslot></div>' + noteBtn(lid)); (g.closest('.row') || g.parentNode).insertAdjacentElement('afterend', z); slot(z.querySelector('[data-pl-3dslot]'), lid); } }
  } catch (e2) { warn(e2); }
}

/* ═════ an old way in: the card instead ═════ */
function blocked(u){
  u = s(u); if (!/(^|\/\/[^\/]+)\/(planbuilder|roofscout|pascal3d)\//.test(u) || !/^\/|^https?:/.test(u)) return false;
  if (/^https?:/.test(u) && u.indexOf(W.location.origin + '/') !== 0) return false;
  return !/[?&]look=1(&|$)/.test(u) && !/\/planbuilder\/[^#]*[?&]plan=(bp|https?|%2F|\/)/i.test(u);   /* reading a plan set is not building */
}
function stop(ev){ ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); }
W.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var a = t.closest('a[href]'); if (a && on() && blocked(a.getAttribute('href'))) { stop(ev); var q = /[?&](?:job|autotakeoff)=([^&#]+)/.exec(a.getAttribute('href')); card(null, q && decodeURIComponent(q[1])); return; }
  var b = t.closest('[data-pl-note],[data-pl-3d],[data-pl-x3],[data-pl-save],[data-pl-back]'); if (!b) return; stop(ev);
  if (b.hasAttribute('data-pl-note')) { note(b.getAttribute('data-pl-note')); return; }
  if (b.hasAttribute('data-pl-3d')) { view3d(b.getAttribute('data-pl-3d')); return; }
  if (b.hasAttribute('data-pl-x3')) { var o3 = D.getElementById('gc-pl-3d'); if (o3) o3.remove(); return; }
  var box = b.closest('.gc-pl-card'), sh = b.closest('.gc-pl-sh'), T = box.querySelector('[data-pl-t]'), say = box.querySelector('[data-pl-say]');
  if (b.hasAttribute('data-pl-back')) { if (sh) sh.remove(); else home(); return; }
  if (!s(T.value)) { say.textContent = 'Type the note first.'; T.focus(); return; }
  b.disabled = true; save(b.getAttribute('data-pl-save'), T.value).then(function(ok){
    b.disabled = false; if (!ok) { say.textContent = 'The note was not kept. Try again.'; return; }
    var id = b.getAttribute('data-pl-save'); if (sh) { sh.remove(); return; }
    var old = box.querySelector('.gc-pl-old'), L = notes(id); T.value = ''; try { W._gcClearDrafts && W._gcClearDrafts(); } catch (e) {}   /* the typed-text guard does not put it back */
    if (!old) { old = D.createElement('div'); old.className = 'gc-pl-old'; T.insertAdjacentElement('beforebegin', old); } old.textContent = L.slice(0, 8).map(function(n){ return '• ' + n.t; }).join('\n');   /* the note shows in the list: no "saved" line */
  }, function(e){ warn(e); b.disabled = false; say.textContent = 'The note was not kept. Try again.'; });
}, true);
function home(){ try { if (W._gcField && W._gcField.open && HTML.classList.contains('_fieldmode')) { W._gcField.open(); return; } } catch (e) {} try { if (W._setView) W._setView('dashboard'); } catch (e2) { warn(e2); } }
/* window.open and the CRM's own openers */
function wrap(o, k, f){ var old = o && o[k]; if (typeof old !== 'function' || old.__gcPL) return; var n = function(){ var r = on() ? f.apply(this, arguments) : undefined; return r === undefined ? old.apply(this, arguments) : r; }; n.__gcPL = true; try { for (var p in old) n[p] = old[p]; } catch (e) {} o[k] = n; }
function wrapAll(){
  wrap(W, 'open', function(u){ if (!blocked(u)) return; var q = /[?&](?:job|autotakeoff)=([^&#]+)/.exec(s(u)), id = q ? decodeURIComponent(q[1]) : ''; if (/autotakeoff=/.test(s(u)) && !/view=edit/.test(s(u))) view3d(id, 'auto'); else card(null, id); return null; });
  wrap(W._gcMitWS, 'planbuilder', function(el){ if (!el) return; if (!el.__pl) { el.__pl = 1; card(el); } return null; });
  wrap(W._gcP3D, 'open', function(pid){ card(null, pid); return null; });
  ['open3d', 'view3d'].forEach(function(k){ wrap(W._gcAutoTakeoff, k, function(id){ view3d(id, 'auto'); return null; }); });
  wrap(W, '_gcOpen3D', function(id){ view3d(id, 'auto'); return null; });
  ['_gcJobDashboard', '_gcOpenLead'].forEach(function(k){ wrap(W, k, function(){ soon(); later(soon, 2500); return undefined; }); });
}
/* the computer: the notes in one line at the top of PlanBuilder */
function headHtml(pid){ var L = notes(pid); if (!L.length) return ''; css(); return '<details class="gc-pl-head" data-pl-head><summary>📐 For the plan: ' + L.length + ' note' + (L.length === 1 ? '' : 's') + '</summary>' + L.slice(0, 30).map(function(n){ return '<div>• ' + esc(n.t) + (n.by ? ' <span style="color:#6b7280">' + esc(n.by.split('@')[0] + (n.at ? ' ' + n.at.slice(5, 10).replace('-', '/') : '')) + '</span>' : '') + '</div>'; }).join('') + '</details>'; }

/* the CRM holds page watchers back while somebody works: also look right after a tap and when a job / lead opens */
var LT = 0; function soon(){ if (LT || !on()) return; LT = later(function(){ LT = 0; places(); later(function(){ if (on() && D.body) { sweep(D.body); places(); } }, 900); }, 350); }
W.addEventListener('pointerup', soon, { capture: true, passive: true });
W._gcPhoneLight = { on: on, card: card, note: note, view3d: view3d, model: model, notes: notes, headHtml: headHtml, blocked: blocked, _sync: sync };
function start(){ wrapAll(); sync(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
[1500, 6000].forEach(function(ms){ later(start, ms); });
W.addEventListener('resize', function(){ later(sync, 200); });
})(window);
