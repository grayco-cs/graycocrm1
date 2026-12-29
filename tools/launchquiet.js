<script id="gc-patch-LAUNCHQUIET">
/* __GC_PATCH_LAUNCHQUIET__ (tools/launchquiet.js, put in by tools/patch_LAUNCHQUIET.py — keep both the same)
   Owner 12/21: "no notifications right when I open the app … put them in Approvals, approvals are my notifications on the app".
   Nothing pops over the screen: the 📋 New To-Do / 📌 Follow-up card, 📣 Message from Admin, 👑 Owner 1 / Owner 2 bar and the
   🔔 New lead toasts stay out of sight and are ✅ Approvals cards of type "Notices" (in the Approvals count). Open shows that one.
   The "⚠ Not saved yet — will retry" pill: small, at the top, never takes a tap. Every role; no cloud calls (this device only).
   Console: _gcLaunchQuiet.list() */
(function(){
'use strict';
var W = window, D = document; if (W._gcLaunchQuiet) return;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_REAL_SETINTERVAL__ || W.setInterval;
var s = function(x){ return x == null ? '' : String(x); }, arr = function(x){ return Array.isArray(x) ? x : []; };
var warn = function(e){ try { console.warn('[GC LAUNCHQUIET]', e); } catch (x) {} };
(function css(){
  var st = D.createElement('style'); st.id = 'gc-lq-css';
  st.textContent = '#gcn-card:not(.gc-lq-show),#gc-adm-inbox:not(.gc-lq-show),#gc-nn-owners:not(.gc-lq-show),.gc-la-toast,#gc-away-pushcard{display:none!important}'
    + 'html #gc-nsp-warn,html._fieldmode #gc-nsp-warn{top:calc(3px + env(safe-area-inset-top,0px))!important;bottom:auto!important;font-size:11px!important;padding:2px 8px!important;pointer-events:none!important;box-shadow:none!important;opacity:.92}';
  (D.head || D.documentElement).appendChild(st);
})();
/* the notices: cards on the page (kept hidden) + the lead toasts (kept on this device for 7 days) */
var EL = [
  { sel: '#gcn-card', icon: '📋', sig: function(e){ return s(e.getAttribute('data-id')); }, t: function(e){ var h = e.querySelector('.hd'), tt = e.querySelector('.tt'); return [s(h && h.textContent), s(tt && tt.textContent)]; } },
  { sel: '#gc-adm-inbox', icon: '📣', sig: function(e){ return s(e.getAttribute('data-sig')); }, t: function(e){ var h = e.querySelector('.hd'), b = e.querySelector('b'), bd = e.querySelector('.bd'); return [s(h && h.textContent), s(b && b.textContent) || s(bd && bd.textContent)]; } },
  { sel: '#gc-nn-owners', icon: '👑', sig: function(e){ return 'owners'; }, t: function(e){ return ['Owner 1 / Owner 2', s((e.querySelector('[data-nn-o="text"]') || e).textContent).replace(/\s+/g, ' ').replace(/^👑\s*/, '')]; } }
];
var LK = 'gc_lq_notices', KEEP = 7 * 864e5;
function lsGet(){ try { return arr(JSON.parse(localStorage.getItem(LK) || '[]')); } catch (e) { return []; } }
function lsPut(l){ try { localStorage.setItem(LK, JSON.stringify(l.slice(0, 40))); } catch (e) {} }
var LEADS = lsGet().filter(function(n){ return n && n.id && Date.now() - (+n.at || 0) < KEEP; });
var SEEN = {};   /* id → when this page first saw it */
function hash(t){ var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function leadToast(n){
  var t = s(n.textContent).replace(/[✕×]\s*$/, '').replace(/Open\s*$/, '').replace(/^🔔\s*/, '').replace(/\s+/g, ' ').trim(); if (!t) return;
  var id = 'lead:' + hash(t); if (LEADS.some(function(x){ return x.id === id; })) return;
  LEADS.unshift({ id: id, title: t, at: Date.now() }); lsPut(LEADS); fresh();
}
function list(){
  var out = [];
  EL.forEach(function(d){
    var e = D.querySelector(d.sel); if (!e) return;
    var sig = d.sig(e); if (e.__lqSig !== sig) { e.__lqSig = sig; e.classList.remove('gc-lq-show'); }
    var t = d.t(e), id = d.sel.replace(/[^a-z]/g, '') + ':' + sig; if (!SEEN[id]) SEEN[id] = Date.now();
    var ti = s(t[0]).trim() || 'Notice'; out.push({ id: id, icon: /^[A-Za-z0-9]/.test(ti) ? d.icon : '', title: ti, sub: s(t[1]).trim().slice(0, 200), at: SEEN[id], el: d.sel });
  });
  LEADS.forEach(function(n){ out.push({ id: n.id, icon: '🎯', title: n.title, sub: '', at: n.at, lead: true }); });
  return out;
}
function openN(n){
  if (n.el) { var e = D.querySelector(n.el); if (e) { e.classList.add('gc-lq-show'); try { e.scrollIntoView({ block: 'nearest' }); } catch (x) {} } return; }
  if (n.lead) {
    LEADS = LEADS.filter(function(x){ return x.id !== n.id; }); lsPut(LEADS); fresh();
    try { var h = D.querySelector('#_gcJobPick.gc-fh'); if (W._gcRA && W._gcRA.label && W._gcRA.label('leads') && W._gcRA.run) { W._gcRA.run('leads'); return; } if (h) h.remove(); if (typeof W._setView === 'function') W._setView('leads'); } catch (x) { warn(x); }
  }
}
/* into the ONE approval set (so the ✅ Approvals count has them) … */
var LAST = '';
function setAdd(r){
  try {
    if (!r || !r.groups) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    list().forEach(function(x){ var id = 'nt:' + x.id; if (have[id] || have['td:' + id]) return; have[id] = 1; n++; g.push({ id: id, title: (x.icon ? x.icon + ' ' : '') + x.title, sub: x.sub, act: { l: 'Open', f: function(){ openN(x); } } }); });
    if (n) r.total = (r.total || 0) + n;
  } catch (e) { warn(e); }
  return r;
}
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcLQ) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcLQ = true; W._gcApprovalSet = w; fresh(true);
}
function fresh(force){
  var sig = list().map(function(x){ return x.id; }).join('|'); if (!force && sig === LAST) return; LAST = sig;
  try { if (typeof W._gcApprovalSetFresh === 'function') W._gcApprovalSetFresh(); } catch (e) {}
}
/* … and on the ✅ Approvals tab as type "Notices" (replacing the plain To-Do row of the set) */
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(function(){
  return list().map(function(x){ return { key: 'nt:' + x.id, drop: 'td:nt:' + x.id, id: x.id, src: 'notice', group: 'notice', kind: 'notice', type: 'Notices', kindL: 'Notices', icon: x.icon || '🔔',
    title: x.title + (x.sub ? ' — ' + x.sub : ''), pid: '', job: '', pm: '', step: 'me', waits: 'You', since: x.at || 0, clock: '', amount: 0, mine: true, escalated: false, chain: '',
    approve: { l: 'Open', f: function(){ openN(x); } }, open: null, doc: null, edit: null }; });
});
/* … and at the top of the phone's My Approvals page (under "N to approve"), so they are seen first */
function esc(t){ return s(t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function phoneBlock(){
  var pills = D.querySelectorAll('[data-gc-appr-total]'), pill = null;
  for (var i = 0; i < pills.length; i++) if (pills[i].getClientRects().length) { pill = pills[i]; break; }
  var box = D.getElementById('gc-lq-notices');
  if (!pill) return;
  if (W._gcApprPhoneSec && W._gcApprPhoneSec.own(pill.closest('body > *'))) { if (box) box.remove(); return; }   /* patch APPRPHONESEC: they are the page's "Notices" group */
  var l = list(), sig = l.map(function(x){ return x.id + x.title + x.sub; }).join('|');
  if (!l.length) { if (box) box.remove(); return; }
  if (box && box.previousElementSibling === pill && box.__sig === sig) return;
  if (!box) { box = D.createElement('div'); box.id = 'gc-lq-notices'; box.setAttribute('data-gc-keep', '1');
    box.style.cssText = 'background:#fff;border:1px solid #f59e0b;border-radius:12px;padding:8px 10px;margin:0 0 12px;font:13px Inter,-apple-system,sans-serif;color:#0f172a';
    box.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-lq-open]'); if (!b) return; e.stopPropagation(); var id = b.getAttribute('data-lq-open'), n = list().filter(function(x){ return x.id === id; })[0]; if (n) openN(n); later(phoneBlock); }); }
  box.__sig = sig;
  box.innerHTML = '<div style="font-weight:800;font-size:13px;margin:0 0 6px;color:#92400e">🔔 Notices (' + l.length + ')</div>' + l.map(function(x){
    return '<div data-lq-row="' + esc(x.id) + '" style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid #f1f5f9"><span style="flex:1;min-width:0"><span class="apx-kl" style="font-size:11px;color:#92400e;font-weight:700">Notices</span> · <b>' + esc((x.icon ? x.icon + ' ' : '') + x.title) + '</b>' + (x.sub ? '<br><span style="color:#475569;font-size:12px">' + esc(x.sub.slice(0, 140)) + '</span>' : '') + '</span>'
      + '<button type="button" data-lq-open="' + esc(x.id) + '" style="border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer">Open</button></div>'; }).join('');
  pill.parentNode.insertBefore(box, pill.nextSibling);
}
function later(f){ try { setTimeout(f, 60); } catch (e) {} }
try { new MutationObserver(function(ms){ ms.forEach(function(m){ arr(Array.prototype.slice.call(m.addedNodes)).forEach(function(n){ if (n.nodeType === 1 && n.classList && n.classList.contains('gc-la-toast')) leadToast(n); }); }); }).observe(D.body || D.documentElement, { childList: true }); } catch (e) { warn(e); }
SI.call(W, function(){ try { wrapSet(); fresh(); phoneBlock(); } catch (e) { warn(e); } }, 1500);
wrapSet();
W._gcLaunchQuiet = { list: list, open: function(id){ var n = list().filter(function(x){ return x.id === id; })[0]; if (n) openN(n); return !!n; } };
try { console.log('[GC] 🤫 Nothing pops up on open — notices are ✅ Approvals cards (patch LAUNCHQUIET): _gcLaunchQuiet.list()'); } catch (e) {}
})();
</script><!-- /LAUNCHQUIET -->
