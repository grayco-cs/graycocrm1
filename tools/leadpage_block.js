<script>
/* patch LEADPAGE (owner 12/23): "all the stuff at the top that grows … could be somewhere else, maybe down under the lead and its introduction"; "make it
   easier to click the buttons … group them together more, make it more uniform and use more button with pull downs"; "don't take stuff off".
   The open lead page, tidied without moving a single box in the page's code (the parts that add themselves keep finding their place):
     1. order (CSS): the lead's name → what they said → Contact → ⚡ Auto takeoff → Status → Bid → Notes → everything else below.
     2. buttons one size, in a grid; the everyday ones stay out, the rest open with "More ▾" in the same section. Nothing is removed.
     3. Priority 1–10 is a pull-down (it presses the same button).
   Kill switch: localStorage gc_leadpage_off = '1'. No cloud call, no timer. */
(function(W, D){
'use strict';
if (W._gcLeadPage) return; try { if (localStorage.getItem('gc_leadpage_off') === '1') return; } catch (e) {}
var OPEN = {}, MO = null, DR = null;
function s(v){ return v == null ? '' : String(v); }
var CSS = '#gcl-drawer[data-lp]{display:flex;flex-direction:column;width:min(640px,100vw)}#gcl-drawer[data-lp]>*{flex:0 0 auto;order:60}#gcl-drawer[data-lp]>.hd{order:0}#gcl-drawer[data-lp]>#gc-lead-said{order:1}'
 + '#gcl-drawer[data-lp]>[data-lps=contact]{order:2}#gcl-drawer[data-lp]>[data-lps=status]{order:4}#gcl-drawer[data-lp]>[data-lps=takeoff]{order:3}#gcl-drawer[data-lp]>[data-lps=bid]{order:5}#gcl-drawer[data-lp]>[data-lps=notes]{order:6}#gcl-drawer[data-lp]>#gc-spm-box{order:7}#gcl-drawer[data-lp]>[data-gcbs]{order:8}'
 + '#gcl-drawer[data-lp]>#gcbf-lead{order:10}#gcl-drawer[data-lp]>#gcpb-lead{order:11}#gcl-drawer[data-lp]>#gcpp-lead{order:12}#gcl-drawer[data-lp]>#gcpr-lead{order:13}#gcl-drawer[data-lp]>.gclu-s-more{order:70}#gcl-drawer[data-lp]>#gc-lo-sec{order:71}#gcl-drawer[data-lp]>#gcbp-lead{order:20}#gcl-drawer[data-lp]>#gcsb-lead{order:80}'
 + '#gcl-drawer[data-lp] section h4{font-size:16px}'
 /* one size, one shape */
 + '#gcl-drawer[data-lp] section .row button.b,#gcl-drawer[data-lp] section .row a.b,#gcl-drawer[data-lp] .gclp-acts button.b,#gcl-drawer[data-lp] .gclp-more{box-sizing:border-box;min-height:44px!important;border-radius:10px!important;font:700 14px Arial!important;padding:6px 10px!important;margin:0!important;display:inline-flex;align-items:center;justify-content:center;text-align:center;line-height:1.2!important;white-space:normal;text-decoration:none;cursor:pointer}'
 + '#gcl-drawer[data-lp] .gclp-more{border:1px solid #cfc8ea;background:#f4f2fb;color:#241968}#gcl-drawer[data-lp] .gclp-more[aria-expanded=true]{background:#ede9fe;border-color:#5b21b6}'
 + '#gcl-drawer[data-lp] .gclp-g{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px!important;align-items:stretch;margin:8px 0}#gcl-drawer[data-lp] .gclp-g>:not(button):not(a):not([data-lpx=btn]){grid-column:1/-1;min-width:0}'
 + '#gcl-drawer[data-lp] .gclp-g>button,#gcl-drawer[data-lp] .gclp-g>a{width:100%}#gcl-drawer[data-lp] .gclp-g.gclp-4{grid-template-columns:repeat(4,minmax(0,1fr))}'
 + '#gcl-drawer[data-lp] [data-lps]:not(.gclp-open) [data-lph]{display:none!important}'
 + '#gcl-drawer[data-lp] .gcl-prio-row .gcl-pp{display:none!important}#gcl-drawer[data-lp] .gclp-pr{min-height:44px;font:700 14px Arial;border-radius:10px;padding:6px 10px;background:#fff}#gcl-drawer[data-lp] [data-lps=status] select[data-d=stage]{min-height:44px;font:700 14px Arial;border-radius:10px;padding:6px 10px;background:#fff}'
 + '@media (max-width:640px){#gcl-drawer[data-lp]{width:100vw}#gcl-drawer[data-lp] .gclp-g{gap:7px!important}#gcl-drawer[data-lp] .gclp-g.gclp-4{grid-template-columns:repeat(2,minmax(0,1fr))}#gcl-drawer[data-lp] section .row button.b,#gcl-drawer[data-lp] section .row a.b{padding:6px!important}}';
function hide(x, on){ if (!x) return; if (on) { if (!x.hasAttribute('data-lph')) x.setAttribute('data-lph', ''); } else if (x.hasAttribute('data-lph')) x.removeAttribute('data-lph'); }
function grid(x){ if (x && !x.classList.contains('gclp-g')) x.classList.add('gclp-g'); }
function more(sec, host, key){   /* the section's own More ▾: always the last button of its grid */
  if (!host) return; var b = sec.querySelector('.gclp-more'), any = !!sec.querySelector('[data-lph]'), k = UID() + key, on = !!OPEN[k];
  if (!any) { if (b) b.remove(); return; }
  if (!b) { b = D.createElement('button'); b.type = 'button'; b.className = 'gclp-more'; b.setAttribute('data-gc-keep', '1'); b.onclick = function(ev){ ev.stopPropagation(); OPEN[k] = !OPEN[k]; tidy(); }; }
  if (b.parentNode !== host) host.appendChild(b);
  if (sec.classList.contains('gclp-open') !== on) sec.classList.toggle('gclp-open', on);
  var t = on ? 'Less ▴' : 'More ▾'; if (b.textContent !== t) b.textContent = t; if (b.getAttribute('aria-expanded') !== s(on)) b.setAttribute('aria-expanded', s(on));
}
function UID(){ try { return s(W._gcLeadsHub.ui().open) + '|'; } catch (e) { return '|'; } }
function lead(){ try { var id = W._gcLeadsHub.ui().open, L = (W._crm && W._crm.leads) || []; for (var i = 0; i < L.length; i++) if (L[i] && L[i].id === id) return L[i]; } catch (e) {} return null; }
function sec(d, k, re){ var x = d.querySelector('[data-lps="' + k + '"]'); if (x && x.parentNode === d) return x; var L = d.children; for (var i = 0; i < L.length; i++) { var h = L[i].tagName === 'SECTION' && L[i].querySelector('h4'); if (h && re.test(h.textContent) && !L[i].id && !L[i].classList.contains('gclu-s-more')) { L[i].setAttribute('data-lps', k); return L[i]; } } return null; }
function tidy(){
  var d = D.getElementById('gcl-drawer'); if (!d || !d.querySelector('.hd')) return;
  if (!D.getElementById('gclp-css')) { var c = D.createElement('style'); c.id = 'gclp-css'; c.textContent = CSS; D.head.appendChild(c); }
  if (!d.hasAttribute('data-lp')) d.setAttribute('data-lp', '1');
  var con = sec(d, 'contact', /^Contact/), st = sec(d, 'status', /^Status/), bid = sec(d, 'bid', /Bid$/), nt = sec(d, 'notes', /Notes & activity/);
  if (con) {
    var row = con.querySelector('.row'); if (row) {
      grid(row);
      /* out: Call, Text, E-mail, Set appointment, Log a call. The rest, and the small print, behind More */
      [].forEach.call(row.children, function(x){ if (x.classList.contains('gclp-more')) return; var keep = (x.tagName === 'A' && x.getAttribute('data-d') === 'log') || x.hasAttribute('data-gc-pmappt') || x.getAttribute('data-d') === 'lognote'; hide(x, !keep); });
      [].forEach.call(con.children, function(x){ if (x !== row && x.classList.contains('gcll-cap')) hide(x, true); });
      more(con, row, 'c'); }
  }
  if (st) {
    var sel = st.querySelector('select[data-d="stage"]'), r1 = sel && sel.parentNode, se = st.querySelector('[data-gcl-se] .row'), gi = st.querySelector('[data-d="segive"]');
    if (r1) { grid(r1); r1.classList.toggle('gclp-4', r1.querySelectorAll('button:not(.gclp-more)').length === 3); if (sel.previousElementSibling) hideLabel(sel.previousElementSibling); sel.setAttribute('data-lpx', 'btn'); sel.style.width = '100%'; }
    if (se) grid(se);
    hide(st.querySelector('[data-d="seinv"]'), true);
    [].forEach.call(st.querySelectorAll('.gclu-asg .gcn-dr,[data-gcls2],.mko-heard'), function(x){ hide(x, true); });
    [].forEach.call(st.children, function(x){ if (x.classList.contains('kv') && /Environmental:|Came in:/.test(x.textContent)) hide(x, true); });
    more(st, se || r1, 's');
    var pr = st.querySelector('.gcl-prio-row'), pp = pr && pr.querySelector('.gcl-pp');
    if (pp && !pr.querySelector('.gclp-pr')) { var on = pp.querySelector('.on,[aria-pressed="true"]'), v = on ? on.getAttribute('data-gcl-prio') : '', q = D.createElement('select'); q.className = 'gclp-pr'; q.setAttribute('aria-label', 'Priority'); q.innerHTML = '<option value="">Set priority</option>' + [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(function(n){ return '<option value="' + n + '"' + (s(n) === s(v) ? ' selected' : '') + '>' + n + (n === 10 ? ' (first)' : n === 1 ? ' (last)' : '') + '</option>'; }).join('');
      q.onchange = function(ev){ ev.stopPropagation(); var b = pp.querySelector('[data-gcl-prio="' + q.value + '"]'); if (b) b.click(); }; pr.insertBefore(q, pp); }
  }
  if (nt) { var nr = nt.querySelector('.row'); if (nr) { grid(nr); hide(nr.querySelector('[data-d="wlmove"]'), true); more(nt, nr, 'n'); } }
  /* ⚡ Auto takeoff (autotakeoff-ui.js draws it): right under Contact */
  var T = W._gcAutoTakeoff, l = T && T.lead && lead(), at = d.querySelector('.gclp-at');
  if (l && st) {
    if (!at) { at = D.createElement('section'); at.className = 'gclp-at'; at.setAttribute('data-lps', 'takeoff'); at.setAttribute('data-gc-keep', '1'); at.style.display = 'none'; d.insertBefore(at, st.nextSibling); }
    at.__lead = l; at.__bid = !!bid; T.lead(at, l, !!bid);
    if (bid) { var tb = bid.querySelector('[data-d="takeoff"]'), rw = tb && tb.closest('.row'); if (rw) { var dup = !!at.innerHTML; if ((rw.style.display === 'none') !== dup) rw.style.display = dup ? 'none' : ''; } }
  }
}
function hideLabel(x){ if (x && x.classList.contains('kv') && x.style.display !== 'none') x.style.display = 'none'; }
function watch(){
  var d = D.getElementById('gcl-drawer'); if (d === DR) return; DR = d; if (MO) { MO.disconnect(); MO = null; } if (!d) return;
  var busy = false; MO = new MutationObserver(function(){ if (busy) return; busy = true; try { tidy(); } catch (e) { try { console.warn('[GC LEADPAGE]', e && e.message); } catch (x) {} } MO.takeRecords(); busy = false; });
  MO.observe(d, { childList: true, subtree: true }); try { tidy(); } catch (e) {}
}
/* the lead page is one element added to the page's body */
function start(){ new MutationObserver(watch).observe(D.body, { childList: true }); watch(); }
W._gcLeadPage = { tidy: tidy };
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
</script>
