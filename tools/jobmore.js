<script id="gc-patch-jobmore">
/* __GC_PATCH_JOBMORE__ — the job page's buttons and tabs (owner 12/22: "on that project page I want edit project, Grayco photos,
   generate proposal, customer portal, give to a sub, the rest of those buttons I want in a more button" + "change orders and
   expenses can stay out as tabs"). Nothing is removed: ⋯ More lists every other button / tab that person has, by its own name, and
   pressing one presses the real button. A button a later patch adds to the row goes into ⋯ More by itself.
   API: window._gcJobMore = { headBtn(e), tabBtn(e, tabs, open, go), open(anchor, items), close() } */
(function(W){
'use strict';
if (W._gcJobMore) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
var TABS = ['overview', 'custnotes', 'schedule', 'projfiles', 'expenses', 'projectinvoices', 'projestimates', 'photos', 'projsubs', 'cos'];
var HEAD = '.gc-jobhead .gc-toprow', KEEP = ':not([data-jmk]):not(#_gcCCLinkRow):not(#gcgs-head)';
var LOOK = [HEAD + '>button[data-jmk]', HEAD + '>#_gcCCLinkRow>#_gcGPOpenBtn', HEAD + '>#_gcCCLinkRow>#gcCustPortalBtn', HEAD + '>#gcgs-head'];
function css(){
  if (D.getElementById('gc-jobmore-css')) return;
  var st = D.createElement('style'); st.id = 'gc-jobmore-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = HEAD + '>*' + KEEP + '{display:none!important}'
    + LOOK.join(',') + '{background:#fff!important;color:#1e293b!important;border:1px solid #d5dbe5!important;border-radius:8px!important;box-shadow:none!important;cursor:pointer!important;align-self:auto!important}'
    + LOOK.map(function(x){ return x + ':hover'; }).join(',') + '{background:#f8fafc!important;border-color:#94a3b8!important}'
    + HEAD + '>[data-jmk=edit]{order:1}' + HEAD + '>#_gcCCLinkRow>#_gcGPOpenBtn{order:2}' + HEAD + '>[data-jmk=prop]{order:3}' + HEAD + '>#_gcCCLinkRow>#gcCustPortalBtn{order:4}' + HEAD + '>#gcgs-head{order:5}' + HEAD + '>[data-jmk=more]{order:9}'
    + 'button[data-jt]' + TABS.map(function(t){ return ':not([data-jt="' + t + '"])'; }).join('') + ':not([data-jt-on]):not([data-jt=":more"]){display:none!important}'
    + '@media (min-width:1200px){.gc-jobhead>.gc-toprow-col{max-width:72%!important}.gc-jobhead>div:first-child{flex:1 1 26%!important}}'
    + '#gc-jobmore{position:fixed;z-index:2147482000;background:#fff;border:1px solid #d5dbe5;border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.18);padding:6px;min-width:200px;max-width:calc(100vw - 16px);max-height:70vh;overflow:auto;box-sizing:border-box}'
    + '#gc-jobmore button{display:block;width:100%;min-height:40px;padding:8px 12px;border:0;border-radius:8px;background:none;color:#1e293b;font:600 14px/1.2 Inter,-apple-system,system-ui,Arial,sans-serif;text-align:left;cursor:pointer}'
    + '#gc-jobmore button:hover,#gc-jobmore button:focus-visible{background:#f1f5f9;outline:none}#gc-jobmore button:disabled{opacity:.5;cursor:default}';
  (D.head || D.documentElement).appendChild(st);
}
var FROM = null;
function close(){ var m = D.getElementById('gc-jobmore'); if (m) m.remove(); if (FROM) { try { FROM.setAttribute('aria-expanded', 'false'); } catch (e) {} } FROM = null; D.removeEventListener('pointerdown', away, true); D.removeEventListener('keydown', key, true); W.removeEventListener('resize', sized); W.removeEventListener('scroll', scrolled, true); }
function away(e){ var m = D.getElementById('gc-jobmore'); if (m && !m.contains(e.target) && !(FROM && FROM.contains(e.target))) close(); }
var AT = null;   /* where the button was when the menu opened: a redraw or a small scroll must not close it, a real scroll does */
function scrolled(){ if (!D.getElementById('gc-jobmore') || !AT) return; var r = FROM && FROM.isConnected ? FROM.getBoundingClientRect() : null; if (r && r.width && (Math.abs(r.top - AT.top) > 60 || Math.abs(r.left - AT.left) > 60)) close(); }
function sized(){ if (AT && Math.abs(W.innerWidth - AT.w) > 40) close(); }
function key(e){ if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); var f = FROM; close(); try { if (f) f.focus(); } catch (x) {} }
function open(anchor, list){
  var same = FROM === anchor && D.getElementById('gc-jobmore'); close(); if (same || !anchor || !list.length) return null;
  css(); var m = D.createElement('div'); m.id = 'gc-jobmore'; m.setAttribute('role', 'menu'); m.setAttribute('data-gc-keep', '1');
  list.forEach(function(x){ var b = D.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = x.name; if (x.title) b.title = x.title; if (x.off) b.disabled = true;
    b.addEventListener('click', function(ev){ ev.stopPropagation(); close(); x.run(); }); m.appendChild(b); });
  D.body.appendChild(m); FROM = anchor; anchor.setAttribute('aria-expanded', 'true');
  var r = anchor.getBoundingClientRect(); AT = { top: r.top, left: r.left, w: W.innerWidth };
  var w = m.offsetWidth, h = m.offsetHeight, vw = D.documentElement.clientWidth, vh = W.innerHeight;
  m.style.left = Math.max(8, Math.min(r.right - w, vw - w - 8)) + 'px';
  m.style.top = Math.max(8, r.bottom + 6 + h > vh - 8 && r.top - 6 - h >= 8 ? r.top - 6 - h : Math.min(r.bottom + 6, vh - h - 8)) + 'px';
  D.addEventListener('pointerdown', away, true); D.addEventListener('keydown', key, true); W.addEventListener('resize', sized); W.addEventListener('scroll', scrolled, true);
  return m;
}
/* every other button in the header row, by its own name */
function headItems(row){
  var out = [], L = [].slice.call(row.children), g = D.getElementById('gctp-head'); if (g && L.indexOf(g) > 0) { L.splice(L.indexOf(g), 1); L.unshift(g); }   /* the GC's portal on top (patch THEIRPORTAL) */
  L.forEach(function(el){
    if (el.hasAttribute('data-jmk') || el.id === '_gcCCLinkRow' || el.id === 'gcgs-head' || el.hasAttribute('hidden') || el.style.display === 'none') return;
    var bs = /^(BUTTON|A|LABEL)$/.test(el.tagName) ? [el] : [].slice.call(el.querySelectorAll('button,a,label'));
    bs.forEach(function(b){ var t = s(b.textContent) || s(b.getAttribute('aria-label')) || s(b.title); if (t) out.push({ name: t, title: s(b.title), off: !!b.disabled, run: function(){ b.click(); } }); });
  });
  return out;
}
function headBtn(e){
  css();
  return e.jsx('button', { type: 'button', 'data-jmk': 'more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'More for this job', style: { fontSize: 10, padding: '3px 10px' },
    onClick: function(ev){ ev.stopPropagation(); var b = ev.currentTarget; open(b, headItems(b.parentElement)); }, children: '⋯ More' });
}
function tabBtn(e, tabs, on, go, u){
  css();
  var rest = (tabs || []).filter(function(t){ return t && TABS.indexOf(t.id) < 0 && t.id !== on; }); if (!rest.length) return null;
  return e.jsx('button', { type: 'button', 'data-jt': ':more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'The other tabs of this job',
    style: { padding: '6px 12px', border: 'none', background: 'none', borderBottom: '2px solid transparent', color: (u && u.tx2) || '#475569', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', marginBottom: -2, whiteSpace: 'nowrap' },
    onClick: function(ev){ ev.stopPropagation(); open(ev.currentTarget, rest.map(function(t){ return { name: s(t.l), run: function(){ go(t.id); } }; })); }, children: '⋯ More' }, 'gc-jt-more');
}
W._gcJobMore = { headBtn: headBtn, tabBtn: tabBtn, open: open, close: close, headItems: headItems, TABS: TABS };
css();
})(window);
</script>
