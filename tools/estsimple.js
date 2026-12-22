/* __GC_PATCH_ESTSIMPLE__ patch ESTSIMPLE (owner 12/22, on a picture of the manual estimate builder: "way too much going on here. Simplify" ·
   "a bunch of buttons when only a couple are needed" · "don't have that autosave is on thing, we know it is").
   The page shows what an estimate needs: the name, Send, PDF and ⋯ More; the job's name, customer, phone, address and due date; the
   lines; the total. Everything else is one closed line (tap to open) or inside ⋯ More. Nothing is removed and no field moves: a folded
   field keeps its value, and its closed line says the value in words. window._gcEstSimple = { paint, more, lines } */
(function(){
'use strict';
var W = window, D = document; if (W._gcEstSimple) return;
function warn(e){ try { console.warn('[GC EstSimple]', e); } catch (x) {} }
function $(id){ return D.getElementById(id); }
function s(v){ return v === undefined || v === null ? '' : String(v); }
function val(id){ var e = $(id); if (!e) return ''; return s(e.tagName === 'SELECT' ? (e.options[e.selectedIndex] || {}).text : e.value).trim(); }
var OPEN = {}, SHOW = {};   /* what this person opened, until the page is closed */
function commercial(){ var e = $('ej-type'); return /commercial/i.test(s(e && e.value)); }
function css(){
  if ($('gc-ep-css')) return;
  var o = 'html #gc-est-overlay ',   /* (html: the page's own rules come later and would win) */
     st = D.createElement('style'); st.id = 'gc-ep-css';
  st.textContent =
    /* hidden until they are the ones to show: a button another part adds later never squeezes in */
    o + '#gc-est3-acts>*:not([data-a="pdf"]):not([data-a="more"]):not(.ep-keep),' + o + '#gcbs-est-strip:not(.ep-keep){display:none!important}' + o + '#gc-lb-panel:has(.p-thin):not([data-ep-show]){display:none!important}' +
    o + '.ep-h{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0;border:0;background:none;color:#111827;font:700 14px Inter,Arial,sans-serif;text-align:left;cursor:pointer}' +
    o + '.ep-h small{flex:1;min-width:0;font:500 13px Inter,Arial,sans-serif;color:#4b5563;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' + o + '.ep-h i{font-style:normal;color:#241968;flex:0 0 auto}' +
    o + '.ep-card[data-ep="0"]{padding:2px 16px}' + o + '.ep-card[data-ep="0"]>*:not(.ep-h){display:none!important}' + o + '.ep-card[data-ep="1"]>.sect{display:none}' + o + '.ep-card[data-ep="1"]{padding-top:2px}' +
    o + '#et-strip.ep-card{border:1px solid #DFE4EC;border-radius:14px;margin:0 0 .875rem}' + o + '#et-strip .etc-sl{display:none}' +
    o + '.ep-job[data-ep="0"] .ep-x{display:none!important}' + o + '.ep-job[data-ep="0"] .g2>.f{grid-column:1/-1}' + o + '.ep-job>.ep-h{margin-top:8px;border-top:1px solid #e2e8f0}' +
    o + '.ep-add[data-ep="0"] .ep-x{display:none!important}' +
    o + '[data-ep-off]{display:none!important}' +
    /* a line: what it is, how many, cost, charge; ⋯ opens the rest */
    o + '.elm{display:flex;flex-wrap:wrap;gap:6px 12px;padding:10px 12px}' + o + '.elm>div:nth-child(2),' + o + '.el[data-ep-on] .elm .sm-hide{display:block!important}' + o + '.elm>div:first-child{flex:1 1 240px;min-width:0}' +
    o + '.elm>button{flex:0 0 auto}' + o + '.elm>.ep-ln{border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;min-width:36px;min-height:34px;padding:4px 8px;font:800 14px Inter,Arial,sans-serif;cursor:pointer}' +
    o + '.el:not([data-ep-on]) .elm>div:nth-child(4),' + o + '.el:not([data-ep-on]) .elm>div:nth-child(6),' + o + '.el:not([data-ep-on]) .elm>div:nth-child(7),' + o + '.el:not([data-ep-on]) .elm>div:nth-child(8),' + o + '.el:not([data-ep-on])>.elb,' + o + '.el:not([data-ep-on])>.bi-row:not(:has([aria-pressed="true"])){display:none}' +
    o + '.bi-row{padding:6px 12px 10px;margin:0}' +
    /* the total first; how it adds up on a tap */
    o + '#est-summary[data-ep="0"] .sr:not(.tot),' + o + '#est-summary[data-ep="0"] .sect,' + o + '#est-summary[data-ep="0"] #ej-margin-rule,' + o + '#est-summary[data-ep="0"] #ej-type-margin[data-under="0"],' + o + '#est-summary[data-ep="0"] .met:nth-child(n+3),' + o + '#est-summary[data-ep="0"]>div>div:empty{display:none!important}' +
    '#gc-est3-more{max-height:calc(100vh - 24px);overflow-y:auto;box-sizing:border-box}' +
    '@media (max-width:700px){' + o + '.tabs{flex-wrap:nowrap!important;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}' + o + '.tabs::-webkit-scrollbar{display:none}' + o + '.tab{flex:0 0 auto}' + o + '.elm>div:first-child{flex-basis:100%!important}' + o + '.elm>.ep-ln{margin-left:auto}' + o + '.el:not([data-ep-on]) .elm>button.del{display:none}}';
  D.head.appendChild(st);
}
function set(e, k, v){ if (e && e.getAttribute(k) !== v) e.setAttribute(k, v); }
function off(e, hide){ if (!e) return; if (hide) { if (!e.hasAttribute('data-ep-off')) e.setAttribute('data-ep-off', '1'); } else if (e.hasAttribute('data-ep-off')) e.removeAttribute('data-ep-off'); }
/* the one line of a folded part: its name, what is in it now, ▾ */
function head(host, key, title, sum, before){
  var h = null; for (var c = host.firstElementChild; c; c = c.nextElementSibling) if (c.classList.contains('ep-h')) { h = c; break; }
  if (!h) { h = D.createElement('button'); h.type = 'button'; h.className = 'ep-h'; h.setAttribute('data-ep-key', key); h.setAttribute('data-gc-keep', '1'); host.insertBefore(h, before === undefined ? host.firstChild : before); }
  var on = !!OPEN[key]; set(host, 'data-ep', on ? '1' : '0'); set(h, 'aria-expanded', on ? 'true' : 'false');
  var t = [title, sum, on].join('|'); if (h.__t === t) return;
  h.__t = t; h.textContent = ''; var a = D.createElement('span'), b = D.createElement('small'), i = D.createElement('i'); a.textContent = title; b.textContent = on ? '' : sum; i.textContent = on ? 'Close ▴' : '▾'; h.appendChild(a); h.appendChild(b); h.appendChild(i);
}
function wrap(id){ var e = $(id); return e && e.closest ? e.closest('.f,.gc-ptpl-f') : null; }
function jobCard(){
  var nm = $('ej-name'), card = nm && nm.closest('.card'); if (!card) return;
  card.classList.add('ep-job');
  ['ej-num', 'ej-est', 'ej-ptpl', 'ej-date', 'ej-state', 'ej-status', 'ej-type', 'ej-notes', 'ej-po'].forEach(function(id){ var f = wrap(id); if (f) f.classList.add('ep-x'); });
  var to = $('ej-subto-company'), box = to && to.closest('.g3') && to.closest('.g3').parentNode; if (box && box !== card) box.classList.toggle('ep-x', !commercial());
  var lk = $('crm-lookup-num'); if (lk && lk.parentNode !== card) lk.parentNode.classList.toggle('ep-x', !!val('ej-name'));
  var st = $('ej-state-display'), sw = s((st && st.textContent || '').trim().match(/^[A-Z]{2}\b/) || '');
  head(card, 'job', 'More job details', [val('ej-status'), val('ej-date'), sw, val('ej-po') ? 'PO ' + val('ej-po') : '', val('ej-est').split(' — ')[0], val('ej-notes') ? 'has notes' : '', !commercial() && val('ej-subto-company') ? 'to ' + val('ej-subto-company') : ''].filter(Boolean).join(' · '), null);
}
function priceCard(){
  var mb = $('job-mb'), card = mb && mb.closest('.card'); if (!card) return;
  card.classList.add('ep-card'); var a = mb.querySelector('.mb.active'), ov = $('ovr-chk'), oa = $('ovr-mb') && $('ovr-mb').querySelector('.mb.active');
  head(card, 'price', 'Pricing', (ov && ov.checked ? 'Override on all lines' + (oa ? ': ' + s(oa.textContent).trim() : '') : s(a && a.textContent).trim() || 'margins and overrides'));
}
function addCard(){
  var f = $('add-line-form'), card = f && f.closest('.card'); if (!card) return;
  card.classList.add('ep-add');
  ['nl-supplier', 'nl-mult'].forEach(function(id){ var x = wrap(id); if (x) x.classList.add('ep-x'); });
  var rb = f.querySelector('.rb'); if (!rb) return;
  Array.prototype.forEach.call(rb.querySelectorAll('button'), function(b){ if (/^\s*(📥 Import|Clear)\s*$/.test(b.textContent)) b.classList.add('ep-x'); });
  var m = rb.querySelector('[data-ep-key]'); if (!m) { m = D.createElement('button'); m.type = 'button'; m.className = 'btn'; m.setAttribute('data-ep-key', 'add'); m.setAttribute('data-gc-keep', '1'); rb.appendChild(m); }
  set(card, 'data-ep', OPEN.add ? '1' : '0'); var t = OPEN.add ? 'Less ▴' : 'Supplier, margin ▾'; if (m.textContent !== t) m.textContent = t;
}
function hasLines(){ var w = $('est-lines'); return !!(w && w.querySelector('.el[data-lineid]')); }
function rest(){
  var st = $('et-strip'); if (st) { st.classList.add('ep-card'); var on = st.querySelector('.etc-chip.on'); head(st, 'type', 'Estimate type', s(on && on.textContent).trim() || 'pick one'); }
  var bi = $('bi-panel'); off(bi, !!bi && !SHOW.bi && !bi.querySelector('table'));
  var pa = $('gc-own-paste'); off(pa, !!pa && !SHOW.paste && !pa.open && hasLines());
  var lb = $('gc-lb-panel'); if (lb && SHOW.lb) set(lb, 'data-ep-show', '1');
  var sm = $('est-summary'); if (sm && sm.parentNode) {
    var b = $('gc-ep-sum'); if (!b || b.nextElementSibling !== sm) { if (b) b.remove(); b = D.createElement('button'); b.id = 'gc-ep-sum'; b.type = 'button'; b.className = 'ep-h'; b.setAttribute('data-ep-key', 'sum'); b.setAttribute('data-gc-keep', '1'); sm.parentNode.insertBefore(b, sm); }
    off(b, !hasLines()); set(sm, 'data-ep', OPEN.sum ? '1' : '0'); set(b, 'aria-expanded', OPEN.sum ? 'true' : 'false');
    var t = OPEN.sum ? 'Close ▴' : '▾'; if (b.__t !== t) { b.__t = t; b.innerHTML = '<span>Cost, tax and breakdown</span><small></small><i>' + t + '</i>'; }
  }
}
/* the bar: Send (Send bid on a commercial one), PDF, ⋯ More */
function bar(){
  var a = $('gc-est3-acts'); if (!a) return;
  var bid = a.querySelector('[data-gcbs]'), send = a.querySelector('[data-a="send"]'), useBid = !!(bid && commercial());
  if (bid) bid.classList.toggle('ep-keep', useBid); if (send) send.classList.toggle('ep-keep', !useBid);
  var st = $('gcbs-est-strip'); if (st) st.classList.toggle('ep-keep', !!(commercial() || st.querySelector('.gcbs-chg')));
}
function press(sel, label, hint){ var b = D.querySelector(sel); if (!b || b.style.display === 'none' || b.classList.contains('ep-keep') || b.parentNode.classList.contains('ep-keep')) return null; return [label || s(b.textContent).trim(), function(){ b.click(); }, hint]; }
function reveal(k, id){ return function(){ SHOW[k] = true; paint(); var e = $(id); if (e) { if (e.tagName === 'DETAILS') e.open = true; if (e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } }; }
function more(){
  var L = [press('#gc-est3-acts>[data-a="new"]', '＋ New estimate'), press('#gc-est3-acts>[data-a="dup"]', '⧉ Duplicate this estimate'), press('#gc-est3-acts>[data-a="send"]', '📤 Send to the customer'), press('#gc-est3-acts>[data-gcbs]', '📤 Send as a bid to GCs'), press('#gcbs-est-strip>[data-gcbs-l]', '🏢 Who we are bidding to'),
    press('#gc-est3-acts>[data-mo]', '🧱 Materials'), press('#gcbp-est>[data-bidpost]')];
  if ($('bi-panel') && $('bi-panel').hasAttribute('data-ep-off')) L.push(['📢 Bid items', reveal('bi', 'bi-panel')]);
  if ($('gc-lb-panel') && $('gc-lb-panel').querySelector('.p-thin') && !SHOW.lb) L.push(['📉 Low-bid check', reveal('lb', 'gc-lb-panel')]);
  if ($('gc-own-paste') && $('gc-own-paste').hasAttribute('data-ep-off')) L.push(['📋 Paste a customer’s text', reveal('paste', 'gc-own-paste')]);
  L = L.filter(Boolean); if (L.length) L.push('-'); return L;
}
function last(){ var d = press('#gc-est3-acts>[data-a="del"]', '🗑 Delete this estimate'); return d ? ['-', d] : []; }
function paint(){ if (!$('gc-est-overlay')) return; [css, bar, jobCard, priceCard, addCard, rest].forEach(function(f){ try { f(); } catch (e) { warn(e); } }); }
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#gc-est-overlay [data-ep-key],#gc-est-overlay [data-ep-line]') : null;
  if (!t) { if (ev.target && ev.target.closest && ev.target.closest('#et-strip .etc-chip')) { OPEN.type = false; setTimeout(paint, 60); } return; }
  ev.preventDefault(); ev.stopPropagation();
  if (t.hasAttribute('data-ep-line')) { var id = t.getAttribute('data-ep-line'), el = t.closest('.el'), on = !W.__epLines[id]; W.__epLines[id] = on; if (on) el.setAttribute('data-ep-on', '1'); else el.removeAttribute('data-ep-on'); t.setAttribute('aria-expanded', on ? 'true' : 'false'); return; }
  var k = t.getAttribute('data-ep-key'); OPEN[k] = !OPEN[k]; paint();
}, true);
W.__epLines = W.__epLines || {};
W._gcEstSimple = { paint: paint, more: more, last: last, open: function(k, v){ OPEN[k] = v !== false; paint(); } };
})();
