<script>
/* patch LEADPAGE (owner 12/23): "all the stuff at the top that grows … could be somewhere else, maybe down under the lead and its introduction"; "make it
   easier to click the buttons … group them together more, make it more uniform and use more button with pull downs"; "don't take stuff off".
   The open lead page, tidied without moving a single box in the page's code (the parts that add themselves keep finding their place):
     1. order (CSS): the lead's name, then the rest as below.
     1b. The lead's profile (contact, address, due date, who the bid goes to, site walk, estimator, PM, priority) is one part on top and always shows (owner 12/23). Every other part stays its own section, closed to one line with a small More ▾ on the right that opens
        it right there (owner 12/23: "the little more button … you click it and it opens all that stuff under it … shrink this long lead page … I do like it
        split like it is"). 🧊 Open the 3D model is always out. A part nobody named here lands under ⋯ More on this lead, so nothing can get lost.
     2. buttons one size, in a grid; the everyday ones stay out, the rest open with "More ▾" in the same section. Nothing is removed.
     3. Priority 1–10 is a pull-down (it presses the same button).
   Kill switch: localStorage gc_leadpage_off = '1'. No cloud call, no timer. */
(function(W, D){
'use strict';
if (W._gcLeadPage) return; try { if (localStorage.getItem('gc_leadpage_off') === '1') return; } catch (e) {}
var OPEN = {}, SEC = {}, MO = null, DR = null, PK = '';   /* patch SPMSHOW: the lead whose Send to PM list is open */
var G = [['status', '📊 Status'], ['notes', '📝 Notes &amp; activity'], ['said', '💬 What they said'], ['bids', '🏗 Bidding &amp; subs'], ['at', '⚡ Auto takeoff'], ['plans', '📐 Plans'], ['who', '🧭 Whose lead'], ['more', '⋯ More on this lead']];
function s(v){ return v == null ? '' : String(v); }
var CSS = '#gcl-drawer[data-lp]{display:flex;flex-direction:column;width:min(640px,100vw)}#gcl-drawer[data-lp]>*{flex:0 0 auto;order:60}#gcl-drawer[data-lp]>.hd{order:0}#gcl-drawer[data-lp]>.gc-pu-bar{order:-1}#gcl-drawer[data-lp]>#gc-lead-said{order:6}'
 + '#gcl-drawer[data-lp]>#gc-lsa-dispute,#gcl-drawer[data-lp]>#gc-call-rec:not([data-lpg]){order:1;flex:0 0 auto;margin:10px 16px 0!important}#gcl-drawer[data-lp]>[data-lps=contact]{order:1}#gcl-drawer[data-lp]>[data-lps=status]{order:6}#gcl-drawer[data-lp]>[data-lps=takeoff]{order:7}#gcl-drawer[data-lp]>[data-lps=bid]{order:3}#gcl-drawer[data-lp]>[data-lps=notes]{order:8}#gcl-drawer[data-lp]>#gc-spm-box{order:9}#gcl-drawer[data-lp]>[data-gcbs]{order:10}'
 + '#gcl-drawer[data-lp]>#gcbf-lead{order:4}#gcl-drawer[data-lp]>#gcpb-lead{order:4}#gcl-drawer[data-lp]>#gcpp-lead{order:12}#gcl-drawer[data-lp]>#gcpr-lead{order:13}#gcl-drawer[data-lp]>.gclu-s-more{order:70}#gcl-drawer[data-lp]>#gc-lo-sec{order:71}#gcl-drawer[data-lp]>#gcbp-lead{order:20}#gcl-drawer[data-lp]>#gcsb-lead{order:80}'
 + '#gcl-drawer[data-lp] section h4{font-size:16px}'
 /* one size, one shape */
 + '#gcl-drawer[data-lp] section .row button.b,#gcl-drawer[data-lp] section .row a.b,#gcl-drawer[data-lp] .gclp-acts button.b,#gcl-drawer[data-lp] .gclp-more{box-sizing:border-box;min-height:44px!important;border-radius:10px!important;font:700 14px Arial!important;padding:6px 10px!important;margin:0!important;display:inline-flex!important;align-items:center;justify-content:center;text-align:center;line-height:1.2!important;white-space:normal;text-decoration:none;cursor:pointer}'
 + '#gcl-drawer[data-lp] .gclp-more{border:1px solid #cfc8ea;background:#f4f2fb;color:#241968}#gcl-drawer[data-lp] .gclp-more[aria-expanded=true]{background:#ede9fe;border-color:#5b21b6}'
 + '#gcl-drawer[data-lp] .gclp-g{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px!important;align-items:stretch;margin:8px 0}#gcl-drawer[data-lp] .gclp-g>:not(button):not(a):not([data-lpx=btn]){grid-column:1/-1;min-width:0}'
 + '#gcl-drawer[data-lp] .gclp-g>button,#gcl-drawer[data-lp] .gclp-g>a{width:100%}#gcl-drawer[data-lp] .gclp-g.gclp-4{grid-template-columns:repeat(4,minmax(0,1fr))}'
 + '#gcl-drawer[data-lp] [data-lps]:not(.gclp-open) [data-lph]{display:none!important}#gcl-drawer[data-lp]>[data-lps=contact]{display:contents}#gcl-drawer[data-lp]>[data-lps=contact]>*{order:1;flex:0 0 auto;margin-left:16px!important;margin-right:16px!important}#gcl-drawer[data-lp]>[data-lps=contact]>h4{margin-top:14px!important}#gcl-drawer[data-lp]>[data-lps=contact]>.gclp-f{order:2;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:16px;margin-top:4px}#gcl-drawer[data-lp]>[data-lps=contact]>.kv{font-size:15px}#gcl-drawer[data-lp]>#gcbf-lead .gcbf{border:0;margin:0;font:14px/1.45 Arial}#gcl-drawer[data-lp]>#gcbf-lead .gcbf-hd{display:none}#gcl-drawer[data-lp]>#gcbf-lead .gcbf-in{padding:0}#gcl-drawer[data-lp]>#gcbf-lead .gcbf-sec{padding:4px 0;border-top:0}#gcl-drawer[data-lp]>#gcbf-lead .gcbf-row .k{font-size:13px}#gcl-drawer[data-lp]>[data-lps=bid]{padding-bottom:4px}#gcl-drawer[data-lp]>[data-lps=bid]>.kv,#gcl-drawer[data-lp] .gclp-f>div{font-size:14px;line-height:1.5;padding:2px 0}#gcl-drawer[data-lp]>#gcpb-lead,#gcl-drawer[data-lp]>#gcbf-lead{margin:0 16px 10px!important}.gclp-f span{color:#5b5675}.gclp-f a{color:#241968;font-weight:700}'
 + '#gcl-drawer[data-lp] .gcl-prio-row .gcl-pp{display:none!important}#gcl-drawer[data-lp] .gclp-pr{min-height:44px;font:700 14px Arial;border-radius:10px;padding:6px 10px;background:#fff}#gcl-drawer[data-lp] [data-lps=status] select[data-d=stage]{min-height:44px;font:700 14px Arial;border-radius:10px;padding:6px 10px;background:#fff}'
 + '#gcl-drawer[data-lp]>[data-lpg]:not([data-lpon]){display:none!important}#gcl-drawer[data-lp]>[data-lps=status]>h4:first-child,#gcl-drawer[data-lp]>[data-lps=notes]>h4:first-child{display:none!important}#gcl-drawer[data-lp]>[data-lpg]{padding-top:4px!important}#gcl-drawer[data-lp]>[data-lps=bid]>h4,#gcl-drawer[data-lp] .gclp-at .gclp-3d{display:none!important}#gcl-drawer[data-lp]>[data-lps=bid]{padding-top:0;border-bottom:0!important}'
 + '#gcl-drawer[data-lp]>[data-lpw]{order:6}' + G.map(function(g, n){ return '#gcl-drawer[data-lp]>[data-lpg=' + g[0] + ']{order:' + (12 + n * 10) + '!important}#gcl-drawer[data-lp]>.gclp-hd[data-k=' + g[0] + ']{order:' + (10 + n * 10) + '}'; }).join('')
 + '#gcl-drawer[data-lp]>.gclp-hd{padding:0 16px;border-top:1px solid #e9e6f5;border-bottom:0}.gclp-hd .gclp-ho{width:100%;min-height:54px;display:flex;align-items:center;gap:10px;border:0;background:none;padding:4px 0;margin:0;cursor:pointer;text-align:left;color:#1b1640;font:700 16px Arial}.gclp-hd .gclp-ho>span{flex:1;min-width:0}.gclp-hd small{font:400 13px Arial;color:#5b5675;margin-left:8px;white-space:nowrap}'
 + '.gclp-hd i{font:700 13px Arial;border:1px solid #cfc8ea;background:#f4f2fb;color:#241968;border-radius:10px;padding:9px 12px;white-space:nowrap}.gclp-hd [aria-expanded=true] i{background:#ede9fe;border-color:#5b21b6}.gclp-hd .gclp-3n{width:100%;min-height:50px;display:flex;align-items:center;justify-content:center;gap:10px;border:0;border-radius:12px;background:#2b2f33;color:#fff;font:700 15px Arial;cursor:pointer;margin:0 0 12px}'
 + '@media (max-width:640px){#gcl-drawer[data-lp]>[data-lps=contact]>.gclp-f{grid-template-columns:1fr!important}#gcl-drawer[data-lp]{width:100vw}#gcl-drawer[data-lp] .gclp-g{gap:7px!important}#gcl-drawer[data-lp] .gclp-g.gclp-4{grid-template-columns:repeat(2,minmax(0,1fr))}#gcl-drawer[data-lp] section .row button.b,#gcl-drawer[data-lp] section .row a.b{padding:6px!important}}';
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
    var ch = con.querySelector('h4'); if (ch && bid && ch.textContent === 'Contact') ch.textContent = 'Contact & bid info';
    facts(con, bid);
    var row = con.querySelector('.row'); if (row) {
      grid(row);
      /* out: Call, Text, E-mail, Set appointment, Log a call. The rest, and the small print, behind More */
      [].forEach.call(row.children, function(x){ if (x.classList.contains('gclp-more')) return; var keep = (x.tagName === 'A' && x.getAttribute('data-d') === 'log') || x.hasAttribute('data-gc-pmappt') || x.getAttribute('data-d') === 'lognote'; hide(x, !keep); });
      [].forEach.call(con.children, function(x){ if (x !== row && x.classList.contains('gcll-cap')) hide(x, true); });
      if (bid) [].forEach.call(bid.children, function(x){ if (x.classList.contains('gclu-plans') || x.classList.contains('note') || (x.classList.contains('row') && x.querySelector('input'))) hide(x, true); });
      more(con, row, 'c'); if (bid) bid.classList.toggle('gclp-open', con.classList.contains('gclp-open'));
      var bf = D.getElementById('gcbf-lead');   /* 📋 Bid info (BIDFACTS): its facts are in the profile; the score, documents and the e-mail open with More */
      if (bf && bf.parentNode === d) { if (bf.getAttribute('data-lps') !== 'facts') bf.setAttribute('data-lps', 'facts'); bf.classList.toggle('gclp-open', con.classList.contains('gclp-open'));
        [].forEach.call(bf.querySelectorAll('.gcbf-sec'), function(x){ var h = x.querySelector('h5'); if (h && /Fit|Documents|Original e-mail/.test(h.textContent)) hide(x, true); }); [].forEach.call(bf.querySelectorAll('.gcbf-row .k'), function(x){ if (/^\s*Bid due/.test(x.textContent)) hide(x.parentNode, true); if (/^\s*Job site/.test(x.textContent)) mapIt(x.nextElementSibling); }); } }
  }
  if (st) {
    var sel = st.querySelector('select[data-d="stage"]'), r1 = sel && sel.parentNode, se = st.querySelector('[data-gcl-se] .row'), gi = st.querySelector('[data-d="segive"]');
    if (r1) { grid(r1); r1.classList.toggle('gclp-4', r1.querySelectorAll('button:not(.gclp-more)').length === 3); if (sel.previousElementSibling) hideLabel(sel.previousElementSibling); sel.setAttribute('data-lpx', 'btn'); sel.style.width = '100%'; }
    if (se) grid(se);
    var pr = st.querySelector('.gcl-prio-row'), pp = pr && pr.querySelector('.gcl-pp');
    if (pp && !pr.querySelector('.gclp-pr')) { var on = pp.querySelector('.on,[aria-pressed="true"]'), v = on ? on.getAttribute('data-gcl-prio') : '', q = D.createElement('select'); q.className = 'gclp-pr'; q.setAttribute('aria-label', 'Priority'); q.innerHTML = '<option value="">Set priority</option>' + [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(function(n){ return '<option value="' + n + '"' + (s(n) === s(v) ? ' selected' : '') + '>' + n + (n === 10 ? ' (first)' : n === 1 ? ' (last)' : '') + '</option>'; }).join('');
      q.onchange = function(ev){ ev.stopPropagation(); var b = pp.querySelector('[data-gcl-prio="' + q.value + '"]'); if (b) b.click(); }; pr.insertBefore(q, pp); }
  }
  if (nt) { var nr = nt.querySelector('.row'); if (nr) { grid(nr); } }
  /* ⚡ Auto takeoff (autotakeoff-ui.js draws it): under Bid */
  var T = W._gcAutoTakeoff, l = T && T.lead && lead(), at = d.querySelector('.gclp-at');
  if (l && st) {
    if (!at) { at = D.createElement('section'); at.className = 'gclp-at'; at.setAttribute('data-lps', 'takeoff'); at.setAttribute('data-gc-keep', '1'); at.style.display = 'none'; d.insertBefore(at, st.nextSibling); }
    at.__lead = l; at.__bid = !!bid; T.lead(at, l, !!bid);
    if (bid) { var tb = bid.querySelector('[data-d="takeoff"]'), rw = tb && tb.closest('.row'); if (rw) { var dup = !!at.innerHTML; if ((rw.style.display === 'none') !== dup) rw.style.display = dup ? 'none' : ''; } }
  }
  nav(d, st);
}
function group(x){
  if (x.hasAttribute('data-lj-quiet') /* patch LEADDUP */ || x.classList.contains('gcl-wonnext') /* patch WONNEXT: always in sight */ || wonJob(x) || x.hasAttribute('data-gcw-box')) return '';
  var i = x.id, k = x.getAttribute('data-lps'), h;
  if (x.classList.contains('gc-pu-bar') /* the phone app's own top bar: ‹ Back and the name */ || x.classList.contains('hd') || x.classList.contains('gclp-hd') || k === 'contact' || k === 'bid' || i === 'gc-lsa-dispute' || (i === 'gc-call-rec' && x.querySelector('[data-rec-play],[data-rec-google],[data-rec-texts],[data-rec-mark]')) /* patch LSATOP */ /* patch CALLTEXTS */ || i === 'gcbf-lead' || i === 'gcpb-lead' || i === 'gc-aiw-lead' /* patch AIWORK */ || /^(STYLE|SCRIPT)$/.test(x.tagName)) return '';
  if (k === 'status') return 'status'; if (k === 'takeoff') return 'at'; if (k === 'notes') return 'notes'; if (i === 'gc-lead-vet') return ''; /* patch LEADVET */ if (i === 'gc-lead-said') return 'said'; if (i === 'gcpp-lead' || i === 'gcpr-lead') return 'plans';
  if (i === 'gcbp-lead' || x.hasAttribute('data-gcbs')) return 'bids'; if (i === 'gc-spm-box' || i === 'gc-lo-sec') return 'who';
  h = x.querySelector('h4'); if (h && /Messages/.test(h.textContent)) return 'said'; if (h && /^\W*Plans/.test(h.textContent)) return 'plans'; if (h && /Sub bid|Bidding to/.test(h.textContent)) return 'bids';
  return 'more';
}
/* patch WONOPEN: won → its next step (Convert to job) is in view */
function wonJob(x){ var b = x.querySelector && x.querySelector('[data-d="convert"]'), l = b && lead(), on = !!(l && /^won/i.test(s(l.stage || l.status))); if (on !== (x.getAttribute('data-lpw') === '1')) { if (on) x.setAttribute('data-lpw', '1'); else x.removeAttribute('data-lpw'); } return on; }
function nav(d, st){
  var has = {}, u = UID(), dt;
  [].forEach.call(d.children, function(x){ var g = group(x); if (!g) { if (x.hasAttribute('data-lpg')) x.removeAttribute('data-lpg'); return; } if (x.getAttribute('data-lpg') !== g) x.setAttribute('data-lpg', g); if (x.textContent.trim() || x.querySelector('button,input,img')) has[g] = 1; var on = !!SEC[u + g] || (!!PK && x.id === 'gc-spm-box' && s((lead() || {}).id) === PK); if (x.hasAttribute('data-lpon') !== on) x.toggleAttribute('data-lpon', on); });
  if (SEC[u + 'more']) { dt = d.querySelector('.gclu-s-more>details:not([open])'); if (dt && !dt.__lpo) { dt.__lpo = 1; dt.open = true; } }
  var sel = st && st.querySelector('select[data-d="stage"]'), at = d.querySelector('.gclp-at'), m = at && /(\d+)\s+lines? to check/.exec(at.textContent), sub = { status: sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '', at: !at ? '' : at.querySelector('.tg.ok') ? '✅ Checked' : m ? '⚠ ' + m[1] + ' lines to check' : /reading the plans/.test(at.textContent) ? '⏳ Reading the plans' : /could not be read/.test(at.textContent) ? '⚠ Not read' : /No plans yet/.test(at.textContent) ? 'No plans yet' : '' };
  G.forEach(function(g){
    var k = g[0], x = d.querySelector('.gclp-hd[data-k="' + k + '"]'), on = !!SEC[u + k]; if (!has[k]) { if (x) x.remove(); return; }
    if (!x) { x = D.createElement('section'); x.className = 'gclp-hd'; x.setAttribute('data-k', k); x.setAttribute('data-gc-keep', '1'); d.appendChild(x);
      x.onclick = function(ev){ var b = ev.target.closest('button'); if (!b) return; ev.stopPropagation(); if (b.hasAttribute('data-lp3')) { var r = d.querySelector('.gclp-at .gclp-3d'); if (r) r.click(); return; }
        var v = UID() + k; SEC[v] = !SEC[v]; tidy(); if (SEC[v] && x.getBoundingClientRect().top > W.innerHeight * 0.6) x.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; }
    var h = '<button type="button" class="gclp-ho" data-lpn="' + k + '" aria-expanded="' + on + '"><span>' + g[1] + (sub[k] ? '<small>' + sub[k].replace(/[<>&]/g, '') + '</small>' : '') + '</span><i>' + (on ? 'Less ▴' : 'More ▾') + '</i></button>' + (k === 'at' && at && at.querySelector('.gclp-3d') ? '<button type="button" class="gclp-3n" data-lp3="1"><span style="font-size:22px">🧊</span>Open the 3D model</button>' : '');
    if (x.__h !== h) { x.__h = h; x.innerHTML = h; }
  });
}
/* the rest of the profile, from the lead itself: a line only when it is known */
function facts(con, bid){
  var l = lead(), f = con.querySelector('.gclp-f'), h = ''; if (!l) return;
  function e(v){ return s(v).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ln(k, v){ if (v) h += '<div><span>' + k + ':</span> ' + v + '</div>'; }
  var ad = s(l.address || l.addr || l.location).trim(); if (ad && l.city && ad.toLowerCase().indexOf(s(l.city).toLowerCase()) < 0) ad += ', ' + s(l.city) + (l.state ? ', ' + s(l.state) : '') + (l.zip ? ' ' + s(l.zip) : '');
  var who = [l.dueToContact, l.dueToPhone, l.dueToEmail].map(s).filter(Boolean).join(' · '), bidder = !!l.bidDue || /commercial|government/i.test(s(l.type || l.leadType));
  var bx = D.querySelector('#gcbf-lead .gcbf-in'), site = bx && /Job site/.test(bx.textContent);
  ln('Address', ad && !site && '<a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + encodeURIComponent(ad) + '">' + e(ad) + '</a>'); ln('Bid contact', e(who)); ln('Bid #', e(l.bidNumber)); ln('Claim #', e(l.claimNumber || l.claimNo)); ln('Insurance', e(l.insuranceCompany || l.carrier));
  ln(bidder ? 'Estimator' : 'Assigned to', e(l.estimator || l.assignedTo || l.assignee || l.pm)); ln('PM', bidder && s(l.pm) !== s(l.estimator || l.pm) && e(l.pm)); ln('Priority', l.priority && e(l.priority));
  /* patch GCINVITE (owner 12/23: the lead's link in the text shows where it is and its plans): the plans and the bid site from ⋯ More, one tap from the top */
  var pf = [].slice.call(con.parentNode.querySelectorAll('.gclu-plans button[data-d="file"]')), bs = bid ? [].slice.call(bid.querySelectorAll('.gclu-plans a[href^="http"]')).filter(function(a, i, L){ return L.findIndex(function(b){ return b.href === a.href; }) === i; }) : [];
  ln('Plans', pf.slice(0, 2).map(function(b){ return '<a href="#" data-lpf="' + e(b.getAttribute('data-i')) + '">' + e(b.textContent.trim()) + '</a>'; }).join(' ') + (pf.length > 2 ? ' +' + (pf.length - 2) : ''));
  ln('Bid site', bs.slice(0, 1).map(function(a){ return '<a target="_blank" rel="noopener" href="' + e(a.href) + '">' + e(a.textContent.trim()) + '</a>'; }).join(''));
  if (!f) { f = D.createElement('div'); f.className = 'gclp-f'; var rw = con.querySelector('.row'); con.insertBefore(f, rw && rw.parentNode === con ? rw : null); }
  if (f.__h !== h) { f.__h = h; f.innerHTML = h; }
  f.onclick = function(ev){ var a = ev.target.closest('[data-lpf]'); if (!a) return; ev.preventDefault(); ev.stopPropagation(); var b = con.parentNode.querySelector('.gclu-plans button[data-d="file"][data-i="' + a.getAttribute('data-lpf') + '"]'); if (b) b.click(); };
}
/* patch GCINVITE: 📋 Bid info's "Job site" is plain words — a tap on the address opens the map, like the Address line it replaces */
function mapIt(v){ var t = v && !v.querySelector('a,button') && v.firstChild; while (t && !s(t.textContent).trim()) t = t.nextSibling; if (!t || (t.nodeType === 1 && t.className === 'gcbf-src')) return; var a = D.createElement('a'); a.target = '_blank'; a.rel = 'noopener'; a.href = 'https://maps.google.com/?q=' + encodeURIComponent(s(t.textContent).trim()); a.style.cssText = 'color:inherit;font-weight:700'; v.insertBefore(a, t); a.appendChild(t); }
function hideLabel(x){ if (x && x.classList.contains('kv') && x.style.display !== 'none') x.style.display = 'none'; }
function watch(){
  var d = D.getElementById('gcl-drawer'); if (d === DR) return; DR = d; if (MO) { MO.disconnect(); MO = null; } if (!d) return;
  var q = 0; MO = new (NMO())(function(){ if (q) return; q = 1; (W.requestAnimationFrame || setTimeout)(function(){ q = 0; if (DR !== d || !MO) return; try { tidy(); } catch (e) { try { console.warn('[GC LEADPAGE]', e && e.message); } catch (x) {} } MO.takeRecords(); }); });
  MO.observe(d, { childList: true, subtree: true }); try { tidy(); } catch (e) {}
  try { W.GCLeadOriginUI.drawDrawer(); } catch (e) {}   /* patch LEADAUTO: whose lead, drawn as the page opens */
}
/* the lead page is one element added to the page's body. The page's shared watcher waits for a quiet moment: this one works before the next frame, so the
   old layout is never seen first */
function NMO(){ var M = W.MutationObserver, g = new M(function(){}), N = g._n && g._n.constructor; return typeof N === 'function' ? N : M; }
function start(){ new (NMO())(watch).observe(D.body, { childList: true }); watch(); }
W._gcLeadPage = { tidy: tidy, show: function(k){ SEC[UID() + k] = true; tidy(); }, pick: function(id){ PK = s(id); tidy(); } };
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
</script>
