<script id="gc-patch-pagemore">
/* __GC_PATCH_PAGEMORE__ — the buttons we use every day stay out, the rest of a page's buttons are one tap away in ⋯ More beside them
   (owner 12/22: "buttons different sizes … too many shiny buttons … only the ones we will use everyday, the rest in a more button next to
   the main ones … I don't want a drastic change … I want the options still"). Same pattern as the job page (JOBMORE).
   Nothing is removed: ⋯ More lists the page's other buttons by their own names and presses the real one. No timers, no watchers.
   LIST[page] = the buttons that live in ⋯ More. A new button for a page: give it data-pgh="<page>" (or add its selector here).
   API: window._gcPageMore = { items(page, btn), press(page, name), rowItems(btn), LIST } */
(function(W){
'use strict';
if (W._gcPageMore) return;
var D = W.document, JM = function(){ return W._gcJobMore; };
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
var INS = '.gcbb-hd:not(.in):has(>[data-pgm=ins])', NEWC = '.gcbb-hd:not(:has(~ .gcbb-main .ins4b-top))>[data-a=new]', HUB = '#gc-leads-hub';
var LIST = {
  est: '[data-pgh=est]', sch: '[data-pgh=sch],#gc-sched-subbtns>button', inv: '[data-pgh=inv],div:has(>div>h1)+.gc-lumpbar>button:not(.flag),#gc-il-btn,#_invMergeBtn', cus: '[data-gc-custall]', ven: '[data-pgh=ven]', venl: '[data-pgh=venl]', exp: '[data-pgh=exp]',
  subs: '[data-gcps-host] [data-gcps-run],[data-pgh=subs]',
  ins: INS + '>:is(button,a):not([data-pgm]):not([data-a=close]):not(' + NEWC + '),' + INS + '>.gcxb :is(button,a)',
  todo: '[data-te-open],.gcn-add[data-gcn-sheet],[data-pp-b=arch]:not([data-on]),[data-pp-b=sel]:not([data-on])',
  leads: '#gc-lp-btn,' + HUB + ' .gclu-views>:not([data-gcl-v=board]):not([data-gcl-v=list]):not(.on):not(#gc-cl-btn):not(:is([data-gcl-v=outreach],[data-gcl-v=roofscout],[data-gcl-v=permits],[data-gcl-v=planning])),#gc-lo-bar:not(:has(>#gc-lo-panel))>[data-lo-a=toggle],#gclq-bar>[data-pgh=leads]:last-child,' + HUB + ' .gclu-top>[data-gclb-sel]:not(.on),' + HUB + ' .gclu-top>[data-pgh=leads]',
  find: HUB + ' .gclu-views>:is([data-gcl-v=outreach],[data-gcl-v=roofscout],[data-gcl-v=permits],[data-gcl-v=planning]):not(.on),' + HUB + ' [data-gcppl-leads]:not([aria-expanded=true])'
};
var ROW = '.gcl-lr td.c-name>.gclu-nb:not(.gclu-rm),.gcl-lr>.gcl-tc>.gcl-del';
var BTN = 'height:34px!important;min-height:34px!important;padding:0 14px!important;border-radius:8px!important;font-size:13px!important;font-weight:700!important;line-height:1!important;box-shadow:none!important;cursor:pointer!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px;white-space:nowrap;margin:0!important;box-sizing:border-box;';
var PLAIN = BTN + 'background:#fff!important;color:#1e293b!important;border:1px solid #d5dbe5!important;', MAIN = BTN + 'background:#2563eb!important;color:#fff!important;border:1px solid #2563eb!important;';
function css(){
  if (D.getElementById('gc-pagemore-css')) return;
  var st = D.createElement('style'); st.id = 'gc-pagemore-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = Object.keys(LIST).map(function(k){ return LIST[k]; }).join(',') + ',' + ROW + ',#gc-lo-bar>[data-lo-a=newlead]{display:none!important}'
    + '[data-pgk],[data-pgm]:not([data-pgm=row]),[data-gcps-host] .gcsp-btn,[data-gcps-host] .gcst-btn{' + PLAIN + '}[data-pgk=main]{' + MAIN + '}'
    + '[data-pgk]:hover,[data-pgm]:not([data-pgm=row]):hover{border-color:#94a3b8!important}[data-pgk=main]:hover{background:#1d4ed8!important}'
    + '[data-pgrow]{flex-wrap:wrap;gap:8px!important}[data-pgrow=subs]{justify-content:flex-start!important}[data-pgrow=subs]>:first-child{margin-right:auto}'
    + '#gc-lo-bar:not(:has(>#gc-lo-panel)),#gclq-bar:not(:has(>:not([data-pgh]))),.pp-bar:not(:has([data-on])),.gclu-chips:not([data-open])>:not(.on):not(.gclu-clear),.gclu-chips:not([data-open])>[data-gclu-chip=all]{display:none!important}'
    + '#gc-inv-paybtn{' + PLAIN + '}#gc-inv-merge-bar{display:none!important}#gc-inv-legend{background:#f8fafc!important;border-color:#e2e8f0!important}#gc-inv-legend>span:nth-child(1),#gc-inv-legend>span:nth-child(4){color:#475569!important}'
    /* 🛡 Insurance: a white header (no navy), the same plain buttons */
    + '.gcbb-hd{background:#fff!important;color:#1e293b!important;border-bottom:1px solid #d5dbe5}.gcbb-hd .gcbb-brand img{filter:invert(1) brightness(.35)}.gcbb-hd .gcbb-brand b{border-left-color:#d5dbe5}.gcbb-hd .gcbb-ttl span{color:#64748b}'
    + '.gcbb-hd .gcbb-back,.gcbb-hd .gcbb-btn{background:#fff!important;color:#1e293b!important;border:1px solid #d5dbe5!important}.gcbb-hd .gcbb-btn.pri,.ins4b-top .ins4-btn.pri{background:#2563eb!important;color:#fff!important;border-color:#2563eb!important}'
    + '.gcbb-hd .ins4b-seg{border-color:#d5dbe5}.gcbb-hd .ins4b-seg button{color:#1e293b}.gcbb-hd .ins4b-seg button.on{background:#e2e8f0;color:#0f172a}.ins4b-view.on{background:#e2e8f0;color:#0f172a;border-color:#94a3b8}.ins4b-view.on span{color:#475569}'
    + '.gclu-top>.gclu-co{order:9;flex:1 0 100%;margin:-4px 0 0 2px!important}.gclu-top>.gclu-sp{flex:1 1 0}.gclu-top>[data-gcl-new]{' + MAIN + '}[data-pgm=inv]{order:9}.gca-add{' + PLAIN + 'margin:6px 0!important}'
    + '.gclu-rm{opacity:.75!important;font-weight:800!important;font-size:16px!important}'
    /* 📣 Marketing: the account links plain */
    + '.gql-a,.gql-a.x{background:#fff!important;color:#1e293b!important;border:1px solid #d5dbe5!important;font-weight:700!important;font-size:13px!important}.gql-a:hover{background:#f8fafc!important;border-color:#94a3b8!important}'
    + '@media (max-width:640px){[data-pgk],[data-pgm]:not(.gclu-rm),[data-gcps-host] .gcsp-btn,[data-gcps-host] .gcst-btn,.gclu-top>.gclu-btn,.gclu-top>[data-gcl-new],.gclu-mw>.gclu-btn,.gclu-top .gclu-views>button,#gc-inv-paybtn{height:44px!important;min-height:44px!important}:has(>[data-pgm=inv]){flex-wrap:wrap!important;overflow:visible!important}.gclu-top>[data-gcl-new]{order:-1}.gclu-top>h2{order:-2;flex:1 1 auto}.gclu-top>.gclu-sp{display:none}.gclu-top .gclu-views>button{white-space:nowrap}'
    + 'html body [data-pgk],html body [data-pgm]:not(.gclu-rm),html body .gclu-top>.gclu-btn,html body .gclu-mw>.gclu-btn,html body #gc-inv-paybtn,html body #gc-est3-list .hd>button{font-size:14px!important;height:44px!important;min-height:44px!important;padding:0 12px!important}'
    + '#gc-est3-list .hd>:not(button){flex:1 0 100%}html body #gc-est3-list .hd>.sp{display:none}#gc-est3-list .hd>button{flex:1 1 0!important;min-width:0;padding:0 6px!important;white-space:nowrap}#gc-est3-rows .ac{justify-content:flex-end}#gc-est3-rows .ac button{height:44px!important;min-height:44px!important}}';
  (D.head || D.documentElement).appendChild(st);
}
function nameOf(b){ return s(b.textContent) || s(b.getAttribute('aria-label')) || s(b.title); }
function make(els, long){
  var out = [], had = {};
  [].forEach.call(els, function(el){
    if (el.hidden || el.style.display === 'none') return;
    var n = long && s(el.title) && s(el.textContent).length < 4 ? (s(el.title).indexOf(s(el.textContent)) >= 0 ? s(el.title) : s(el.textContent) + ' ' + s(el.title)) : nameOf(el); if (!n || had[n]) return; had[n] = 1;
    out.push({ name: n, title: s(el.title), off: !!el.disabled, run: function(){ el.click(); } });
  });
  return out;
}
/* lines that are always there, whatever is on the page (patch SENTTRUTH) */
var FIXED = { inv: [{ name: '📄 Create & Send Invoice', title: '', off: false, run: function(){ if (W.gcCreateInvoice) W.gcCreateInvoice(); } }] };
function items(k){ return (FIXED[k] || []).concat(make(D.querySelectorAll(LIST[k] || '#none'))); }
function rowItems(b){ var tr = b.closest('.gcl-lr'); return tr ? make(tr.querySelectorAll('td.c-name>.gclu-nb:not(.gclu-rm),.gcl-tc>.gcl-del'), true) : []; }
/* an estimate's row: its job and 🗑 Delete */
function estItems(b){ return make(b.parentNode.querySelectorAll('[data-ac=job],[data-ac=del]')).map(function(x){ x.name = x.name === 'Job' ? '🏗 Open the job' : /🗑/.test(x.name) ? '🗑 Delete' : x.name; return x; }); }
/* Leads keeps its own ⋯ More: these go at the top of it */
function menuHtml(k){ return items(k).map(function(x){ return '<button type="button" role="menuitem" class="gclu-mi-it" data-pgx="' + k + '">' + x.name.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</button>'; }).join(''); }
W.addEventListener('click', function(ev){
  var p = ev.target && ev.target.closest ? ev.target.closest('[data-pgx]') : null;
  if (p) { ev.preventDefault(); ev.stopPropagation(); var n = s(p.textContent), x = items(p.getAttribute('data-pgx')).filter(function(i){ return i.name === n; })[0], m = D.querySelector(HUB + ' [data-gclu-more][aria-expanded=true]'); if (m) m.click(); if (x) x.run(); return; }
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pgm]') : null; if (!b || !JM()) return;
  ev.preventDefault(); ev.stopPropagation();
  var k = b.getAttribute('data-pgm'); JM().open(b, k === 'row' ? rowItems(b) : k === 'erow' ? estItems(b) : items(k));
}, true);
W._gcPageMore = { items: items, menuHtml: menuHtml, rowItems: rowItems, LIST: LIST, press: function(k, n){ var x = items(k).filter(function(i){ return i.name.indexOf(n) >= 0; })[0]; if (x) x.run(); return !!x; } };
css();
})(window);
</script>
