<script id="gc-patch-acctui">
/*__GC_PATCH_ACCTUI__ (owner 12/9 on the desktop Accounting page: "This needs a reworking. Nothing makes sense, hard to navigate, and ugly.")
  Before: a navy overhead card, a tool row of 8 buttons, 6 big tiles, 7 tabs, a row of unstyled buttons, an "Also:" row, a "More tools:" row —
  four layers of navigation, the same tool up to three times (Supplier statement), and the same idea with different numbers (✅ Match &
  approve 51 · ✅ To Match 135 · Needs a match (old list) · Auto-matched 0).
  NOW (desktop only — a phone keeps the simple version; by role exactly as before: a button shows only when its own patch drew it):
    1. ONE HEADER ROW: search · year · ➕ Add (inline menu, no pop-up): ⬆ Upload from QuickBooks · 📥 Drop invoices & receipts ·
       💳 Import card statement · 🏦 Import bank statement · 🧾 Supplier statement — the real buttons, in place in the tool row.
    2. ONE TAB BAR: Home · Money in · Money out · Match (N) · Job profit · Profit & loss · Next 8 weeks · Tools.
         Money in  → the money-in list + 💰 Record one payment for several invoices · 🗂 Lump-sum payments · 📄 Invoices page
         Money out → the bills + 💵 Pay several invoices at once · 🧾 This week's supplier checks · 📒 Vendor accounts · 🗂 Lump-sum payments
         Match     → ONE queue, ONE count (✅ Match & approve's questions); filters inside it: Questions · Filed by the CRM · Upload
                     review (auto-matched) · Upload rows (old list) · Duplicates & approvals (the classic To Match list) · Rules · P&L check
         Tools     → everything rare: QuickBooks import with preview · QuickBooks ↔ CRM · Supplier statements · Statement e-mails ·
                     Classic overview · Classic P&L · Transactions · Reports · Est vs Actual · Tax Center · Expense Center · CSV · Print
    3. HOME: Cash today (admins) · Money coming in · Collections · Bills due · Match queue · Monthly overhead (light, not navy).
  Nothing is rewritten: the old bar / tabs / rows stay in the page (hidden on desktop) and keep their ids; every tab and filter here calls
  the same functions (the tab buttons, _gcAcctSimple.open, _gcMatchOkUI.open, the lump-sum / statement / import buttons themselves).
  Page only: nothing here reaches the cloud. No pop-ups.
  API: window._gcAcctUI = { go(tab), sub(filter), state(), count(), reveal(selector), paint() } */
(function(W, D){
'use strict';
if (!D || W.__GC_PATCH_ACCTUI__) return; W.__GC_PATCH_ACCTUI__ = true;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_RAW_SETINTERVAL__ || W.__gcNativeSetInterval || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd0(n){ n = +n || 0; return (n < 0 ? '−$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US'); }
function root(){ return D.getElementById('gck-root'); }
function desktop(){ return (W.innerWidth || 0) > 760; }
function AS(){ var a = W._gcAcctSimple; return a && a.canUse && a.canUse() && D.getElementById('gas-bar') ? a : null; }
function MOK(){ return W._gcMatchOkUI && D.getElementById('mok-btn') ? W._gcMatchOkUI : null; }

/* the tab bar: [key, label, the Accounting tab it shows] */
var NAV = [['home', '🏠 Home', 'k_home'], ['in', '⬇ Money in', 'k_in'], ['out', '⬆ Money out', 'k_out'], ['match', '✅ Match', ''], ['jobs', '🏗 Job profit', 'k_jobs'],
  ['pnl', '💰 Profit & loss', 'k_pnl'], ['w8', '📅 Next 8 weeks', 'k_w8'], ['tools', '🧰 Tools', '']];
var K2NAV = { k_home: 'home', k_in: 'in', k_out: 'out', k_match: 'match', k_jobs: 'jobs', k_pnl: 'pnl', k_w8: 'w8' };
var NAV2K = {}; NAV.forEach(function(n){ if (n[2]) NAV2K[n[0]] = n[2]; });
var MOKSUB = { q: 1, done: 1, wrong: 1, rules: 1, pnl: 1 };
/* the filters inside Match: [key, label, needs] */
var SUBS = [['q', 'Questions', 'mok'], ['done', 'Filed by the CRM', 'mok'], ['wrong', 'Wrong job?', 'mok'], ['auto', 'Upload review (auto-matched)', 'as'], ['old', 'Upload rows (old list)', 'as'],
  ['classic', 'Duplicates & approvals', ''], ['rules', 'Rules', 'mok'], ['pnl', 'P&L check', 'mok']];
/* Tools: [section, [[label, data-acu-do, title]…]] — each shows only when what it opens is there for this person */
var TOOLS = [
  ['QuickBooks', [['📊 QuickBooks import with preview', 'gas:qbpreview', 'Upload a QuickBooks CSV and check every row before it is saved'], ['🔗 QuickBooks ↔ CRM', 'gas:qbcheck', 'Compare QuickBooks with the CRM']]],
  ['Supplier statements', [['🧾 Supplier statements', 'gas:stmts', 'The statements entered so far — match their lines and pay them'], ['📧 Statement e-mails', 'gas:senders', 'The e-mail addresses that send statements']]],
  ['Reports and classic screens', [['Classic overview', 'more:overview'], ['Classic P&L', 'more:pnl'], ['Transactions', 'more:cctrans'], ['Reports', 'more:reports'], ['Est vs Actual', 'more:estvactual'], ['Tax Center', 'more:tax'], ['🧾 Expense Center', 'more:gcexpenses']]],
  ['This page', [['⬇ CSV', 'act:csv', 'Download the last tab you looked at as a spreadsheet (CSV)'], ['🖨 Print', 'act:print', 'Print the last tab you looked at']]]
];
var RAF = { on: false, sig: '' };
var U = { cur: 'home', sub: 'q', lastT: '', add: false, lastK: 'k_home', want: '', wantAt: 0 };

var CSS = [
/* my own parts show only on the desktop layout */
'#acu-nav,#acu-msub,#acu-tools,#acu-addbtn,#acu-addbr,#acu-add-up,#acu-acts,#acu-mcard,#acu-ohcard{display:none}',
'#gck-root.acu-on .gck-top{background:#fff!important;color:#0f172a;border-bottom:1px solid #e2e8f0;padding:14px 20px 0}',
'#gck-root.acu-on .gck-title{gap:12px;align-items:center}#gck-root.acu-on .gck-title h1{color:#0f172a!important;font-size:20px}',
/* the old navigation layers: kept in the page (ids, functions), not shown */
'#gck-root.acu-on #gas-bar,#gck-root.acu-on #gck-tabs,#gck-root.acu-on #gas-more,#gck-root.acu-on #gck-more,#gck-root.acu-on #_gcOhCard,',
'#gck-root.acu-on .gck-tools>[data-act="csv"],#gck-root.acu-on .gck-tools>[data-act="print"],#gck-root.acu-on #mok .mok-hd,#gck-root.acu-on #mok .mok-tabs,#gck-root.acu-on #gas-needs>.gas-tabs{display:none!important}',
/* ONE header row: search · year · ➕ Add (its menu opens in the row below — the real import buttons) */
'#gck-root.acu-on .gck-title{flex-wrap:nowrap;align-items:flex-start}#gck-root.acu-on .gck-title h1{padding-top:5px;white-space:nowrap}',
'#gck-root.acu-on .gck-tools{flex:1 1 0;min-width:0;justify-content:flex-end}',
'#gck-root.acu-on .gck-tools>#gck-q{order:1;min-width:280px}#gck-root.acu-on .gck-tools>#gck-range{order:2}#gck-root.acu-on .gck-tools>#gck-custom{order:3}',
'#gck-root.acu-on .gck-tools>#acu-addbtn{order:4;display:inline-flex;align-items:center;gap:6px;background:#15803d;border-color:#15803d;color:#fff}',
'#gck-root.acu-on .gck-tools>#acu-addbr{order:5}#gck-root.acu-on .gck-tools>#acu-add-up{order:6}#gck-root.acu-on .gck-tools>#gc-bulkdrop-acct{order:7}',
'#gck-root.acu-on .gck-tools>#gc-money-acct{order:8}#gck-root.acu-on .gck-tools>#gc-ss-acct{order:9}#gck-root.acu-on .gck-tools>*{order:10}',
'#gck-root.acu-on:not(.acu-add) .gck-tools>#gc-bulkdrop-acct,#gck-root.acu-on:not(.acu-add) .gck-tools>#gc-money-acct,#gck-root.acu-on:not(.acu-add) .gck-tools>#gc-ss-acct{display:none!important}',
'#gck-root.acu-on.acu-add .gck-tools>#acu-addbr{display:block;flex:0 0 100%;font-size:12px;font-weight:700;color:#475569;border-top:1px solid #e2e8f0;padding-top:8px;margin-top:2px;text-align:right}',
'#gck-root.acu-on.acu-add .gck-tools>#acu-add-up{display:inline-flex}',
'#gck-root.acu-on .gck-tools #gc-bulkdrop-acct{background:#fff!important;color:#0f2440!important;border-color:#cbd5e1!important}',
/* ONE tab bar */
'#gck-root.acu-on #acu-nav{display:flex;gap:2px;margin-top:12px;overflow-x:auto;scrollbar-width:thin}',
'#acu-nav .acu-t{background:none;border:none;border-bottom:3px solid transparent;color:#475569;padding:10px 14px;font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:6px}',
'#acu-nav .acu-t:hover{color:#0f172a}#acu-nav .acu-t.on{color:#0f172a;border-bottom-color:#15803d;font-weight:800}',
'.acu-n{display:inline-block;min-width:22px;padding:1px 7px;border-radius:999px;background:#e2e8f0;color:#0f172a;font-size:12px;font-weight:700;text-align:center}.acu-n.hot{background:#b45309;color:#fff}',
/* the tab\'s own buttons (lump-sum bar + mine), standard style, only on Money in / Money out */
'#gck-root.acu-on .gck-top>.gc-lumpbar{display:none;gap:8px;flex-wrap:wrap;padding:10px 0 12px;margin:0}',
'#gck-root.acu-on[data-acu="in"] .gck-top>.gc-lumpbar,#gck-root.acu-on[data-acu="out"] .gck-top>.gc-lumpbar{display:inline-flex}',
'#gck-root.acu-on .gck-top>.gc-lumpbar>button{display:none}',
'#gck-root.acu-on[data-acu="in"] .gck-top>.gc-lumpbar>[data-lump="receive"],#gck-root.acu-on[data-acu="in"] .gck-top>.gc-lumpbar>[data-lump="list"],',
'#gck-root.acu-on[data-acu="out"] .gck-top>.gc-lumpbar>[data-lump="pay"],#gck-root.acu-on[data-acu="out"] .gck-top>.gc-lumpbar>[data-lump="week"],#gck-root.acu-on[data-acu="out"] .gck-top>.gc-lumpbar>[data-lump="accts"],#gck-root.acu-on[data-acu="out"] .gck-top>.gc-lumpbar>[data-lump="list"]{display:inline-flex}',
'#gck-root.acu-on .gck-top>.gc-lumpbar>button,.acu-b{align-items:center;gap:6px;background:#fff;color:#0f2440;border:1px solid #cbd5e1;border-radius:8px;padding:7px 12px;font:700 13px/1.2 inherit;font-family:inherit;cursor:pointer;min-height:34px;white-space:nowrap;margin:0}',
'#gck-root.acu-on .gck-top>.gc-lumpbar>button:hover,.acu-b:hover{border-color:#64748b}.acu-b{display:inline-flex}',
'#gck-root.acu-on[data-acu="in"] #acu-acts,#gck-root.acu-on[data-acu="out"] #acu-acts{display:inline-flex;gap:8px;flex-wrap:wrap;padding:10px 0 12px;margin-left:8px}',
'#acu-acts [data-acu-for]{display:none!important}#gck-root[data-acu="in"] #acu-acts [data-acu-for~="in"],#gck-root[data-acu="out"] #acu-acts [data-acu-for~="out"]{display:inline-flex!important}',
/* Match: one row of filters over the one queue */
'#gck-root.acu-on[data-acu="match"] #acu-msub{display:flex;gap:6px;flex-wrap:wrap;padding:12px 20px 0;align-items:center}',
'#acu-msub .acu-f{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:6px 13px;font:700 13px/1.2 inherit;font-family:inherit;cursor:pointer;color:#334155;display:inline-flex;gap:6px;align-items:center}',
'#acu-msub .acu-f.on{background:#334155;border-color:#334155;color:#fff}#acu-msub .acu-f.on .acu-n{background:#fff;color:#334155}',
'#acu-msub .acu-hint{font-size:12px;color:#5b6b82;margin-left:6px}',
/* Tools */
'#gck-root.acu-on[data-acu="tools"] #acu-tools{display:block;padding:16px 20px 4px}',
'#acu-tools .acu-sec{margin-bottom:14px}#acu-tools h3{margin:0 0 8px;font-size:12px;color:#5b6b82;text-transform:uppercase;letter-spacing:.04em}',
'#acu-tools .acu-row{display:flex;gap:8px;flex-wrap:wrap}#acu-tools .acu-b.on{border-color:#0f172a;box-shadow:inset 0 0 0 1px #0f172a}',
'#acu-tools .acu-note{font-size:12.5px;color:#5b6b82;margin:2px 0 10px}',
/* what shows below, per tab */
'#gck-root#gck-root.acu-on:not([data-acu="match"]):not([data-acu="tools"]) #gas-panel{display:none!important}',
'#gck-root#gck-root.acu-on[data-acu="match"]:not([data-acu-filter="classic"]) #gck-body{display:none!important}',
'#gck-root#gck-root.acu-on[data-acu="match"][data-acu-filter="classic"] #gas-panel{display:none!important}',
'#gck-root#gck-root.acu-on[data-acu="tools"] #gck-body{display:none!important}',
/* Home: 6 clean cards (the rest are tabs) */
'#gck-root.acu-on[data-acu="home"] .gck-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}',
'#gck-root.acu-on[data-acu="home"] .gck-grid>[data-tab="k_w8"],#gck-root.acu-on[data-acu="home"] .gck-grid>[data-tab="k_jobs"],#gck-root.acu-on[data-acu="home"] .gck-grid>[data-tab="k_pnl"],#gck-root.acu-on[data-acu="home"] .gck-grid>[data-tab="k_match"]{display:none!important}',
'#gck-root.acu-on .gck-grid>#acu-mcard,#gck-root.acu-on .gck-grid>#acu-ohcard{display:block}',
'#gck-root.acu-on .gck-card{border-radius:12px;padding:16px}',
/* the invoice-status legend another patch drops next to any "invoice" heading: light here */
'#gck-root.acu-on #gc-inv-legend{background:#f8fafc!important;border-color:#e2e8f0!important}#gck-root.acu-on #gc-inv-legend>span:nth-child(1),#gck-root.acu-on #gc-inv-legend>span:nth-child(4){color:#475569!important}',
/* buttons another screen draws into Accounting without its own style sheet (📬 Send payment reminder on Money in) */
'#gck-root.acu-on button.gcoff-btn{padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;font:700 12px/1.2 inherit;font-family:inherit;cursor:pointer;min-height:32px}',
'#gck-root.acu-on button.gcoff-btn.p{background:#2563eb;border-color:#2563eb;color:#fff}#gck-root.acu-on button.gcoff-btn[disabled]{opacity:.55;cursor:default}',
'@media print{#acu-nav,#acu-msub,#acu-tools,#acu-acts,#acu-addbtn,#acu-addbr,#acu-add-up{display:none!important}}'
].join('\n');
function css(){ if (D.getElementById('acu-css')) return; var st = D.createElement('style'); st.id = 'acu-css'; st.textContent = CSS; D.head.appendChild(st); }

/* the one count: the questions in ✅ Match & approve (the same number its own screen shows); without it, the classic list's */
function count(){
  var n = D.querySelector('#mok-btn [data-mok-n]'); if (n) return parseInt(n.textContent, 10) || 0;
  var c = D.getElementById('gck-matchcnt'); return c ? (parseInt(c.textContent, 10) || 0) : 0;
}
function badge(n){ return '<span class="acu-n' + (n ? ' hot' : '') + '" data-acu-n>' + n + '</span>'; }
function curTab(r){ var on = r.querySelector('#gck-tabs .gck-tab.on'); if (on) return on.getAttribute('data-tab'); var mt = r.querySelector('.gck-mt.on'); return mt ? mt.getAttribute('data-more') : 'k_home'; }
function tabLabel(t){ for (var i = 0; i < NAV.length; i++) if (NAV[i][2] === t) return NAV[i][1].replace(/^\S+\s/, ''); return t === 'k_match' ? 'Duplicates & approvals' : ''; }
function mokTab(){ try { var u = W._gcMatchOkUI.state().UI; return MOKSUB[u.tab] ? u.tab : 'q'; } catch (e) { return 'q'; } }
function mokOn(r){ return r.classList.contains('mok-on'); }
function panelOn(){ var p = D.getElementById('gas-panel'); return !!(p && p.innerHTML.trim()); }

/* where the page is now (a home card, a "← Back" or another patch can move it too) */
function detect(r){
  var t = curTab(r);
  if (/^k_/.test(t)) U.lastK = t;
  /* a tab this screen just asked for: wait for Accounting to draw it (never read the old tab as a new choice) */
  if (U.want) { if (t === U.want || t !== U.wantFrom || Date.now() - U.wantAt > 2500) U.want = ''; else return; }
  if (mokOn(r)) { U.cur = 'match'; U.sub = mokTab(); }
  else if (panelOn()) {
    var gt = r.querySelector('#gas-needs [data-gas-tab].on'), g = gt ? gt.getAttribute('data-gas-tab') : 'needs';
    if (g === 'senders') U.cur = 'tools';
    else if (U.cur !== 'tools') { U.cur = 'match'; U.sub = g === 'auto' ? 'auto' : 'old'; }
  }
  else if (t !== U.lastT) { U.cur = /^k_/.test(t) ? K2NAV[t] || 'home' : 'tools'; if (t === 'k_match') U.sub = 'classic'; }
  else if (U.cur === 'match' && U.sub !== 'classic') { U.cur = /^k_/.test(t) ? K2NAV[t] || 'home' : 'tools'; if (U.cur === 'match') U.sub = 'classic'; }
  U.lastT = t;
}

/* the same buttons the old screen had, clicked */
function kTab(t, force){ var r = root(); if (!r) return; U.want = t; U.wantAt = Date.now(); U.wantFrom = curTab(r); var b = r.querySelector('#gck-tabs .gck-tab[data-tab="' + t + '"]') || r.querySelector('.gck-mt[data-more="' + t + '"]'); if (b && (force || !b.classList.contains('on'))) b.click(); }
function closeMok(){ var m = W._gcMatchOkUI, r = root(); if (m && r && mokOn(r)) try { m.close(); } catch (e) {} }
function clearGas(t){ var a = AS(); if (a && panelOn()) { try { a.open('money'); } catch (e) {} kTab(t || U.lastK || 'k_home', true); } }
function go(key){
  var r = root(); if (!r) return false; U.add = false;
  if (key === 'tools') { closeMok(); clearGas(curTab(r)); U.cur = 'tools'; }
  else if (key === 'match') { U.cur = 'match'; sub(MOK() ? 'q' : 'classic'); return true; }
  else if (NAV2K[key]) { closeMok(); clearGas(NAV2K[key]); U.cur = key; kTab(NAV2K[key]); }
  else return false;
  paint(); return true;
}
function sub(k){
  var r = root(); if (!r) return false; U.cur = 'match'; U.add = false;
  if (MOKSUB[k] && MOK()) { clearGas(curTab(r)); U.sub = k; MOK().open(k); }
  else if ((k === 'auto' || k === 'old') && AS()) { closeMok(); U.sub = k; AS().open(k === 'auto' ? 'auto' : 'needs'); }
  else { closeMok(); clearGas('k_match'); U.sub = 'classic'; kTab('k_match'); }
  paint(); return true;
}
function doAct(v){
  var p = v.split(':'), k = p[0], x = p.slice(1).join(':'), a = AS();
  if (k === 'gas') { if (x === 'invoices' && !a) { try { W._setView('invoices'); } catch (e) {} return; } if (!a) return; if (x === 'senders') U.cur = 'tools'; a.open(x); return; }
  if (k === 'oh') { try { if (W._gcOpenOverhead) W._gcOpenOverhead(); } catch (e) {} return; }
}

/* ── drawing (each part only when it changed) ── */
function setHtml(el, h){ if (el.__acu !== h) { el.__acu = h; el.innerHTML = h; } }
function navHtml(n){
  return NAV.map(function(x){ return '<button type="button" class="acu-t' + (U.cur === x[0] ? ' on' : '') + '" role="tab" aria-selected="' + (U.cur === x[0]) + '" data-acu-go="' + x[0] + '">' + esc(x[1]) + (x[0] === 'match' ? ' ' + badge(n) : '') + '</button>'; }).join('');
}
function msubHtml(n){
  var has = { mok: !!MOK(), as: !!AS(), '': true };
  return SUBS.filter(function(x){ return has[x[2]]; }).map(function(x){ return '<button type="button" class="acu-f' + (U.sub === x[0] ? ' on' : '') + '" data-acu-sub="' + x[0] + '">' + esc(x[1]) + (x[0] === 'q' || (x[0] === 'classic' && !has.mok) ? ' ' + badge(n) : '') + '</button>'; }).join('') +
    '<span class="acu-hint">' + (has.mok ? 'One queue: every item that needs a person\'s answer. The other filters are the lists it is made from.' : '') + '</span>';
}
function avail(v){
  var p = v.split(':'), k = p[0], x = p[1], r = root();
  if (k === 'gas') return !!AS();
  if (k === 'more') return !!(r && r.querySelector('.gck-mt[data-more="' + x + '"]'));
  if (k === 'act') return !!(r && r.querySelector('.gck-tools [data-act="' + x + '"]'));
  return true;
}
function toolsHtml(){
  var t = U.lastT, lbl = tabLabel(U.lastK);
  return '<div class="acu-note">Everything used now and then. Imports (QuickBooks files, invoices &amp; receipts, bank / card / supplier statements) are under <b>➕ Add</b> at the top.</div>' +
    TOOLS.map(function(sec){
      var L = sec[1].filter(function(b){ return avail(b[1]); }); if (!L.length) return '';
      return '<div class="acu-sec"><h3>' + esc(sec[0]) + '</h3><div class="acu-row">' + L.map(function(b){
        var p = b[1].split(':'), attr = p[0] === 'more' ? 'data-more="' + p[1] + '"' : p[0] === 'act' ? 'data-act="' + p[1] + '"' : 'data-acu-do="' + b[1] + '"';
        var label = p[0] === 'act' && lbl ? b[0] + ' · ' + lbl : b[0];
        return '<button type="button" class="acu-b' + (p[0] === 'more' && t === p[1] ? ' on' : '') + '" ' + attr + (b[2] ? ' title="' + esc(b[2]) + '"' : '') + '>' + esc(label) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
}
/* ensure(parent, id, tag, place, init): place = undefined (anywhere in parent, appended once), {before: el} or {after: el} */
function ensure(parent, id, tag, place, init){
  var el = D.getElementById(id);
  if (!el) { el = D.createElement(tag); el.id = id; el.setAttribute('data-gc-keep', '1'); if (init) init(el); }
  if (place && place.before && place.before.parentNode === parent) { if (el.parentNode !== parent || el.nextSibling !== place.before) parent.insertBefore(el, place.before); }
  else if (place && place.after && place.after.parentNode === parent) { if (el.parentNode !== parent || el.previousSibling !== place.after) parent.insertBefore(el, place.after.nextSibling); }
  else if (el.parentNode !== parent) parent.appendChild(el);
  return el;
}
function homeCards(r, n){
  var g = r.querySelector('#gck-body .gck-grid'); if (!g) return;
  var out = g.querySelector('.gck-card[data-tab="k_out"] h3'); if (out && out.textContent !== '⬆ Bills due') out.textContent = '⬆ Bills due';
  var mc = ensure(g, 'acu-mcard', 'button', undefined, function(el){ el.type = 'button'; el.className = 'gck-card'; el.setAttribute('data-acu-go', 'match'); });
  setHtml(mc, '<h3>✅ Match queue</h3><div class="gck-big ' + (n ? 'gck-neg' : 'gck-pos') + '" data-acu-n>' + n + '</div><div class="gck-sub">' + (n ? 'item' + (n === 1 ? '' : 's') + ' waiting for a person\'s answer — tap to answer' : 'all clear — nothing waiting') + '</div>');
  if (typeof W._gcOverheadMonthly === 'function') {
    var d = null; try { d = W._gcOverheadMonthly(); } catch (e) {}
    if (d) {
      var oc = ensure(g, 'acu-ohcard', 'button', undefined, function(el){ el.type = 'button'; el.className = 'gck-card'; el.setAttribute('data-acu-do', 'oh'); el.title = 'Open the monthly overhead'; });
      setHtml(oc, '<h3>💡 Monthly overhead</h3><div class="gck-big">' + usd0(d.total) + '</div><div class="gck-sub">what it costs to keep the lights on each month · fixed ' + usd0(d.fixed) + ' · est. ~' + usd0(d.est) + ' · real this month ' + usd0(d.real) + '</div>');
    }
  }
}
function off(r){
  if (r && r.classList.contains('acu-on')) { r.classList.remove('acu-on', 'acu-add'); r.removeAttribute('data-acu'); r.removeAttribute('data-acu-filter'); }
}
var busy = false;
function paint(){
  if (busy) return; busy = true; U.paints = (U.paints || 0) + 1;
  try {
    var r = root(); if (!r) return;
    if (!desktop()) { off(r); return; }
    css();
    var top = r.querySelector('.gck-top'), tools = r.querySelector('.gck-tools'), tabs = r.querySelector('#gck-tabs'); if (!top || !tools) return;
    if (!r.classList.contains('acu-on')) r.classList.add('acu-on');
    if (r.classList.contains('gas-on') && !r.classList.contains('gas-open')) r.classList.add('gas-open');   /* "More tools ▾" is gone: everything has its place */
    detect(r);
    if (r.getAttribute('data-acu') !== U.cur) r.setAttribute('data-acu', U.cur);
    var sb = U.cur === 'match' ? U.sub : ''; if (r.getAttribute('data-acu-filter') !== sb) r.setAttribute('data-acu-filter', sb);
    if (r.classList.contains('acu-add') !== U.add) r.classList.toggle('acu-add', U.add);
    var n = count();
    /* header: ➕ Add + its menu (in the tool row itself, so the real buttons stay where their own patches keep them) */
    var ab = ensure(tools, 'acu-addbtn', 'button', undefined, function(el){ el.type = 'button'; el.className = 'gck-btn'; el.setAttribute('aria-expanded', 'false'); el.setAttribute('data-acu-add', 'toggle'); });
    setHtml(ab, '➕ Add ' + (U.add ? '▴' : '▾')); if (ab.getAttribute('aria-expanded') !== String(U.add)) ab.setAttribute('aria-expanded', String(U.add));
    var br = ensure(tools, 'acu-addbr', 'div'); setHtml(br, 'Add to Accounting:');
    if (AS()) { var up = ensure(tools, 'acu-add-up', 'button', undefined, function(el){ el.type = 'button'; el.className = 'gck-btn'; el.setAttribute('data-acu-do', 'gas:upload'); el.title = 'QuickBooks reports (CSV / Excel / PDF), receipts and bills — many at once; each one is matched or waits in Match'; }); setHtml(up, '⬆ Upload from QuickBooks'); }
    else { var u0 = D.getElementById('acu-add-up'); if (u0) u0.remove(); }
    /* the tab bar, right where the old tabs were */
    var nav = ensure(top, 'acu-nav', 'div', tabs ? { before: tabs } : undefined, function(el){ el.setAttribute('role', 'tablist'); });
    setHtml(nav, navHtml(n));
    /* the tab's own buttons (next to the lump-sum bar) */
    var lb = top.querySelector(':scope > .gc-lumpbar');
    var acts = ensure(top, 'acu-acts', 'div', lb ? { after: lb } : undefined);
    setHtml(acts, '<button type="button" class="acu-b" data-acu-for="in" data-acu-do="gas:invoices" title="Open the Invoices page">📄 Invoices page</button>');
    /* Match filters + Tools, under the header */
    var ms = ensure(r, 'acu-msub', 'div', { after: top }); setHtml(ms, msubHtml(n));
    var tl = ensure(r, 'acu-tools', 'div', { after: ms }); if (tl.className !== 'gck-noprint') tl.className = 'gck-noprint'; setHtml(tl, toolsHtml());
    if (U.cur === 'home') homeCards(r, n);
    RAF.sig = sig(r); if (!RAF.on && W.requestAnimationFrame) { RAF.on = true; W.requestAnimationFrame(frame); }
  } catch (e) {} finally { busy = false; }
}

/* clicks (capture: before the page's own handlers; my buttons only) */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('button[data-acu-go],button[data-acu-sub],button[data-acu-do],button[data-acu-add]') : null;
  var r = root();
  if (!t) {
    /* a pick from the ➕ Add menu closes it (after the button's own handler has run) */
    var it = e.target && e.target.closest ? e.target.closest('#gc-bulkdrop-acct,#gc-money-acct [data-mn],#gc-ss-acct') : null;
    if (it && U.add) ST(function(){ U.add = false; paint(); }, 0);
    return;
  }
  if (!r || !r.contains(t)) return;
  e.preventDefault(); e.stopPropagation();
  var g = t.getAttribute('data-acu-go'), sb = t.getAttribute('data-acu-sub'), d = t.getAttribute('data-acu-do'), a = t.getAttribute('data-acu-add');
  if (a) { U.add = !U.add; paint(); return; }
  if (g) { go(g); return; }
  if (sb) { sub(sb); return; }
  if (d) { if (/^gas:upload/.test(d)) U.add = false; doAct(d); paint(); }
}, true);

/* keep up with the page: a page-only watcher on the page's own changes (at once — a timer can be paced by the page's governors;
   paint() changes nothing when nothing changed, so it settles) + a light tick */
var due = false, RO = null;
function soon(){ if (due) return; due = true; ST(function(){ due = false; paint(); }, 30); }
function watch(){
  var r = root(); if (!r || !W.MutationObserver) return;
  if (RO && RO.__r === r) return;
  if (RO) RO.disconnect();
  RO = new W.MutationObserver(function(){ if (!busy) paint(); }); RO.__r = r;   /* ✅ Match & approve opening / closing (a class on the page) */
  RO.observe(r, { attributes: true, attributeFilter: ['class'] });
}
if (W.MutationObserver && D.body) new W.MutationObserver(function(){ if (busy || !root()) return; watch(); paint(); }).observe(D.body, { childList: true, subtree: true });
D.addEventListener('click', function(e){ var r = root(); if (r && e.target && r.contains(e.target)) ST(function(){ watch(); paint(); }, 0); });   /* a click on the page (a Home card, a link): follow it */
SI(function(){ if (!D.hidden && root()) { watch(); paint(); } }, 700);
/* the page's own watchers and timers wait while a person is clicking (the CRM's governors); a look once a frame — only while Accounting
   is on screen, a few cheap reads — keeps the tab bar in step with the page right away (a Home card, ← Back, a new list drawn) */
function sig(r){
  var g = r.querySelector('#gck-body .gck-grid'), pn = D.getElementById('gas-panel'), gt = r.querySelector('#gas-needs [data-gas-tab].on'), n = D.querySelector('#mok-btn [data-mok-n]');
  return [curTab(r), mokOn(r) ? 1 : 0, pn ? pn.childElementCount : -1, gt ? gt.getAttribute('data-gas-tab') : '', g ? (g.querySelector('#acu-mcard') ? 1 : 0) : 2, D.getElementById('acu-nav') ? 1 : 0,
    D.getElementById('acu-addbtn') ? 1 : 0, n ? n.textContent : '', r.querySelector('.gck-top > .gc-lumpbar') ? 1 : 0, desktop() ? 1 : 0].join('|');
}
function frame(){
  RAF.on = false; var r = root(); if (!r || D.hidden || !W.requestAnimationFrame) return;
  var x = sig(r); if (x !== RAF.sig) paint();
  RAF.on = true; W.requestAnimationFrame(frame);
}
W.addEventListener('resize', soon);

/* reveal(selector): show the place a real button lives (➕ Add menu, Money in / Money out) — for a person's link and for the tests */
function reveal(sel){
  var el = D.querySelector(sel); if (!el) return false;
  var r = root(); if (!r || !desktop()) return !!el;
  if (el.closest('#gc-bulkdrop-acct,#gc-money-acct,#gc-ss-acct')) { U.add = true; paint(); return true; }
  var lump = el.closest('.gc-lumpbar [data-lump]') || (el.matches && el.matches('.gc-lumpbar') ? el.querySelector('[data-lump="pay"]') : null);
  if (lump && r.contains(lump)) { var k = lump.getAttribute('data-lump'); go(k === 'receive' ? 'in' : 'out'); return true; }
  return true;
}
W._gcAcctUI = { go: go, sub: sub, count: count, reveal: reveal, paint: paint, state: function(){ return { cur: U.cur, sub: U.sub, add: U.add, tab: U.lastT, paints: U.paints || 0, on: !!(root() && root().classList.contains('acu-on')) }; } };
try { console.log('[GC] Accounting: one tab bar · ➕ Add · one Match count · Tools — _gcAcctUI (patch ACCTUI)'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
</script>
