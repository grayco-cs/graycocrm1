/* GrayCo portal — patch PORTALCHOICES: "🎨 Choices for your project" on the customer's Home (owner 12/15: "Make sure customer
   portals have choices on their portal for their jobs, whether it's roofing, painting, etc.").
   What staff PUBLISHED for this job, by category (roofing shingle + color, paint colors per room / area, siding, tile, flooring,
   fixtures, cabinets…): swatches / photos / names / codes and a link to the maker's page. Tap one per item, add a note, then
   "Submit my choices" — they can change them until their Project Manager locks them. A locked choice changes through
   "Ask for a change" (a change-order request, the portal's ➕ Request a change path). NO prices, ever: an upgrade option says
   "Upgrade — your PM will confirm the cost". Everything goes through /.netlify/functions/selections (pc-view / pc-submit /
   pc-change) with the page's own link code or signed-in session; the server checks every input. English / Spanish follow the
   portal's EN / ES button (<html lang>). Never on the sub portal. No timers: it loads when Home shows. */
(function(){
'use strict';
if (window.__GC_PCH__) return; window.__GC_PCH__ = true;
var PC = window.GCPortalChoices; if (!PC) return;
var FN = '/.netlify/functions/selections';
var token = '';
try { var m = /(?:^#|&)t=([A-Za-z0-9_-]{20,80})/.exec(location.hash || ''); if (m) token = m[1]; } catch (e) {}
try { if (!token) token = localStorage.getItem('gc_portal_t') || ''; } catch (e) {}
var PREVIEW = /(?:^#|&)p=1(?:&|$)/.test(location.hash || '');
function sess(){ try { return token ? '' : (localStorage.getItem('gc_portal_s') || ''); } catch (e) { return ''; } }
function pid(){ try { return String(window.PID || ''); } catch (e) { return ''; } }
function lang(){ return /^es/i.test(document.documentElement.lang || '') ? 'es' : 'en'; }
function T(k, v){ return PC.t(lang(), k, v); }
var D = null, card = null, draft = {}, notes = {}, chg = {}, msg = '', busy = false, started = false, lastPid = '', nameV = '';

function h(tag, attrs, kids){
  var el = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function(k){
    var v = attrs[k]; if (v == null || v === false) return;
    if (k === 'text') el.textContent = v;
    else if (k === 'on') Object.keys(v).forEach(function(e){ el.addEventListener(e, v[e]); });
    else if ((k === 'href' || k === 'src') && !/^https:\/\//i.test(String(v))) return;
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  (kids || []).forEach(function(c){ if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function css(){
  if (document.getElementById('pch-css')) return;
  var st = document.createElement('style'); st.id = 'pch-css';
  st.textContent = '.pch .pch-it{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--rule,#EFEAE0);padding-top:10px;min-width:0}'
    + '.pch h3{margin:0;font-size:15px;overflow-wrap:anywhere}.pch .pch-hd{display:flex;gap:8px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}'
    + '.pch-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}'
    + '.pch-opt{display:flex;flex-direction:column;gap:4px;border:2px solid var(--edge,#E2DCCD);background:#fff;border-radius:12px;padding:6px;min-width:0}'
    + '.pch-opt.on{border-color:var(--gold,#D4A017);background:var(--goldBg,#FCF0CF)}'
    + '.pch-opt button{all:unset;display:flex;flex-direction:column;gap:4px;cursor:pointer;min-height:44px;color:var(--ink,#14202E)}'
    + '.pch-opt button:focus-visible{outline:3px solid var(--gold,#D4A017);outline-offset:2px;border-radius:8px}'
    + '.pch-sw{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px;background:#E9E4D8;display:flex;align-items:center;justify-content:center;font-size:26px;border:1px solid rgba(0,0,0,.08)}'
    + '.pch-l{font-size:14px;font-weight:700;overflow-wrap:anywhere}.pch-s{font-size:12px;color:var(--mute,#55626F);overflow-wrap:anywhere}'
    + '.pch-up{font-size:12px;font-weight:700;color:var(--goldDk,#8A5A00)}.pch-ck{font-size:12px;font-weight:700;color:var(--green,#1D5E2C)}'
    + '.pch-lk{font-size:12px;color:var(--mute,#55626F);text-decoration:underline;min-height:24px;display:inline-flex;align-items:center}'
    + '.pch input[type=text],.pch textarea{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #C9C2B2;border-radius:10px;padding:8px 10px;font:inherit;font-size:16px}'
    + '.pch textarea{min-height:70px}.pch-msg{font-size:14px;font-weight:600;color:var(--green,#1D5E2C)}.pch-msg.bad{color:#9b1c1c}'
    + '.pch-row{display:flex;gap:10px;align-items:center;min-width:0}.pch-row .pch-sw{width:64px;flex:0 0 64px}'
    + '.pch-chg{border:1px dashed var(--edge,#E2DCCD);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px}';
  document.head.appendChild(st);
}
function api(body){
  var hd = sess() ? { 'Content-Type': 'application/json', 'x-portal-session': sess() } : { 'Content-Type': 'application/json', 'x-portal-token': token };
  return fetch(FN, { method: 'POST', headers: hd, body: JSON.stringify(Object.assign(PREVIEW ? { preview: true } : {}, sess() ? { projectId: pid() || undefined } : {}, body)) })
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { status: r.status, data: j || {} }; }); }, function(){ return { status: 0, data: { error: T('noConn') } }; });
}
function load(){ return api({ action: 'pc-view' }).then(function(r){ if (r.data && r.data.ok) { D = r.data; paint(); } }); }
function dt(v){ var d = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(d) ? '' : d.toLocaleDateString(lang() === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function titleOf(x){ var g = PC.groupLabel(x.group, lang()); return (g || x.title) + (x.area ? ' — ' + x.area : ''); }
function swatch(o){
  if (o.img) return h('img', { class: 'pch-sw', src: o.img, alt: '', loading: 'lazy' });
  if (o.hex) return h('span', { class: 'pch-sw', 'aria-hidden': 'true', style: 'background:' + o.hex });
  return h('span', { class: 'pch-sw', 'aria-hidden': 'true', text: '🎨' });
}
function sub(o){ return [o.brand, o.line, o.code ? (/^\d/.test(o.code) ? T('code') : '') + o.code : ''].filter(Boolean).join(' · '); }
function changed(){ return ((D && D.items) || []).filter(function(x){ if (x.status === 'locked' || !draft[x.id]) return false; var p = x.pick || {}; return draft[x.id] !== p.optionId || (notes[x.id] || '') !== (p.note || ''); }); }
function optGrid(x, sel, onPick){
  var g = h('div', { class: 'pch-opts', role: 'radiogroup', 'aria-label': titleOf(x) });
  (x.options || []).forEach(function(o){
    var on = sel === o.id;
    g.appendChild(h('div', { class: 'pch-opt' + (on ? ' on' : ''), 'data-o': o.id }, [
      h('button', { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'data-c': x.id, 'data-o': o.id, on: { click: function(){ onPick(o.id); } } }, [
        swatch(o), h('span', { class: 'pch-l', text: o.label }), sub(o) ? h('span', { class: 'pch-s', text: sub(o) }) : null,
        o.upgrade ? h('span', { class: 'pch-up', text: T('upgrade') }) : null, on ? h('span', { class: 'pch-ck', text: '✓ ' + T('yours').replace(/:\s*$/, '') }) : null]),
      o.link ? h('a', { class: 'pch-lk', href: o.link, target: '_blank', rel: 'noopener noreferrer', text: T('see') + ' ↗' }) : null]));
  });
  return g;
}
function paint(){
  css();
  var items = (D && D.items) || [];
  if (!items.length) { if (card && card.parentNode) card.parentNode.removeChild(card); card = null; return; }
  var todo = items.filter(function(x){ return x.status === 'open'; }).length;
  var c = card || h('section', { class: 'card pch', id: 'gcpch' }); c.innerHTML = '';
  c.appendChild(h('div', { class: 'row' }, [h('h2', { text: T('title') }), h('span', { class: 'pill ' + (todo ? 'now' : 'ok'), text: todo ? T('todo', { n: todo }) : T('allSet') })]));
  c.appendChild(h('div', { class: 'muted', text: T('intro') }));
  if (PREVIEW) c.appendChild(h('div', { class: 'muted', text: T('preview') }));
  if (D.in3d) c.appendChild(h('a', { class: 'btn', href: D.in3d, target: '_blank', rel: 'noopener noreferrer', text: T('in3d') }));
  items.forEach(function(x){
    var p = x.pick || {}, locked = x.status === 'locked';
    var pill = locked ? h('span', { class: 'pill ok', text: T('locked') }) : x.status === 'submitted' ? h('span', { class: 'pill ok', text: T('submitted') }) : h('span', { class: 'pill now', text: T('open') });
    var it = h('div', { class: 'pch-it', 'data-id': x.id, 'data-status': x.status }, [h('div', { class: 'pch-hd' }, [h('h3', { text: titleOf(x) }), pill])]);
    if (x.note) it.appendChild(h('div', { class: 'muted', text: x.note }));
    if (x.dueBy && !locked) it.appendChild(h('div', { class: 'muted', text: T('due', { d: dt(x.dueBy) }) }));
    if (locked) {
      var o = (x.options || []).filter(function(y){ return y.id === p.optionId; })[0] || { label: p.label };
      it.appendChild(h('div', { class: 'pch-row' }, [swatch(o), h('div', {}, [h('div', { class: 'pch-l', text: T('yours') + (o.label || p.label) }), sub(o) ? h('div', { class: 'pch-s', text: sub(o) }) : null, p.note ? h('div', { class: 'pch-s', text: p.note }) : null])]));
      if (x.change) it.appendChild(h('div', { class: 'pch-msg', text: T('changeOpen') + ' · ' + dt(x.change.at) }));
      else if (!chg[x.id]) it.appendChild(h('button', { type: 'button', class: 'btn', 'data-chg': x.id, text: T('change'), on: { click: function(){ chg[x.id] = { o: '', t: '' }; paint(); } } }));
      else {
        var st = chg[x.id], box = h('div', { class: 'pch-chg', id: 'pch-chg-' + x.id }, [h('div', { class: 'muted', text: T('changeWhy') })]);
        box.appendChild(optGrid({ id: x.id, group: x.group, area: x.area, title: x.title, options: (x.options || []).filter(function(y){ return y.id !== p.optionId; }) }, st.o, function(id){ st.o = st.o === id ? '' : id; paint(); }));
        var ta = h('textarea', { maxlength: '1000', 'aria-label': T('changeT'), placeholder: T('changeT') }); ta.value = st.t; ta.addEventListener('input', function(){ st.t = ta.value; });
        var cm = h('div', { class: 'pch-msg bad', role: 'status' });
        var go = h('button', { type: 'button', class: 'btn gold', text: T('changeSend') }); go.disabled = PREVIEW;
        go.addEventListener('click', function(){
          if (busy) return; busy = true; go.disabled = true; cm.textContent = T('saving');
          api({ action: 'pc-change', choiceId: x.id, optionId: st.o || undefined, text: st.t, name: nameV || undefined }).then(function(r){
            busy = false;
            if (r.data && r.data.ok) { delete chg[x.id]; msg = T('changeSent'); D = r.data; paint(); return; }
            cm.textContent = (r.data && r.data.error) || T('fail'); go.disabled = false;
          });
        });
        box.appendChild(ta); box.appendChild(go); box.appendChild(cm); it.appendChild(box);
      }
    } else {
      var sel = draft[x.id] || p.optionId || '';
      it.appendChild(optGrid(x, sel, function(id){ draft[x.id] = id; if (notes[x.id] == null) notes[x.id] = p.note || ''; paint(); }));
      var ni = h('input', { type: 'text', maxlength: '300', 'aria-label': T('note') + ' — ' + titleOf(x), placeholder: T('note') });
      ni.value = notes[x.id] != null ? notes[x.id] : (p.note || '');
      ni.addEventListener('input', function(){ notes[x.id] = ni.value; if (!draft[x.id] && p.optionId) draft[x.id] = p.optionId; var b = document.getElementById('pch-submit'); if (b) { var n = changed().length; b.disabled = !n || PREVIEW; b.textContent = n ? T('submitN', { n: n }) : T('submit'); } });
      it.appendChild(ni);
    }
    c.appendChild(it);
  });
  if (items.some(function(x){ return x.status !== 'locked'; })) {
    var n = changed().length;
    var nm = h('input', { type: 'text', id: 'pch-name', maxlength: '80', autocomplete: 'name', 'aria-label': T('name'), placeholder: T('name') }); nm.value = nameV; nm.addEventListener('input', function(){ nameV = nm.value; });
    var sb = h('button', { type: 'button', class: 'btn gold', id: 'pch-submit', text: n ? T('submitN', { n: n }) : T('submit') }); sb.disabled = !n || PREVIEW;
    var sm = h('div', { class: 'pch-msg', id: 'pch-msg', role: 'status', text: msg });
    sb.addEventListener('click', function(){
      var list = changed(); if (busy || !list.length) { sm.textContent = T('nothing'); return; }
      busy = true; sb.disabled = true; sm.className = 'pch-msg'; sm.textContent = T('saving');
      api({ action: 'pc-submit', picks: list.map(function(x){ return { choiceId: x.id, optionId: draft[x.id], note: notes[x.id] || '' }; }), name: nameV || undefined }).then(function(r){
        busy = false;
        if (r.data && r.data.ok) { list.forEach(function(x){ delete draft[x.id]; delete notes[x.id]; }); msg = T('saved'); D = r.data; paint(); return; }
        sm.className = 'pch-msg bad'; sm.textContent = (r.data && r.data.error) || T('fail'); sb.disabled = false;
      });
    });
    c.appendChild(nm); c.appendChild(sb); c.appendChild(sm);
  } else if (msg) c.appendChild(h('div', { class: 'pch-msg', role: 'status', text: msg }));
  c.appendChild(h('div', { class: 'muted', text: T('screens') }));
  card = c; place();
}
function homeShown(){ var t = document.getElementById('tabs'); if (!t || t.hidden) return false; var b = document.querySelector('nav.tabs button[data-tab="home"]'); return !b || b.getAttribute('aria-selected') === 'true'; }
function place(){
  var main = document.getElementById('main'); if (!main) return;
  if (!card || !homeShown()) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  var host = main.querySelector('.col-r') || main;
  if (card.parentNode === host) return;
  var after = document.getElementById('gcsel');   /* under "Your selections" when both show */
  if (after && after.parentNode === host) { host.insertBefore(card, after.nextSibling); return; }
  var first = host.firstElementChild; while (first && first.classList && first.classList.contains('jobbar')) first = first.nextElementSibling;
  host.insertBefore(card, first || null);
}
function start(){
  if (window.GCPartner) return;   /* the sub portal has no customer choices */
  if (started && sess() && pid() !== lastPid) { lastPid = pid(); D = null; draft = {}; notes = {}; chg = {}; msg = ''; if (card && card.parentNode) card.parentNode.removeChild(card); card = null; if (pid()) load(); return; }   /* back on the job list: no job, nothing to ask */
  if (started || !(token || sess())) return; var t = document.getElementById('tabs'); if (!t || t.hidden) return;
  started = true; lastPid = pid(); load();
}
try {
  var mainEl = document.getElementById('main'); if (mainEl) new MutationObserver(function(){ start(); place(); }).observe(mainEl, { childList: true, subtree: false });
  var tb = document.getElementById('tabs'); if (tb) new MutationObserver(function(){ start(); place(); }).observe(tb, { attributes: true, subtree: true, attributeFilter: ['hidden', 'aria-selected'] });
  new MutationObserver(function(){ if (D) paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
} catch (e) {}
start();
window._gcPortalChoices = { reload: load, data: function(){ return D; }, paint: paint };
})();
