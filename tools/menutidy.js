/* patch MENUTIDY (owner 12/27, pick 7: hide the duplicate and old pages, all still found by search). tools/menutidy.js is a word-for-word copy.
   Hidden from menus, nothing removed: every page still opens from 🔍 Search tabs, from links and from buttons on other pages.
     Left menu  Payments (Accounting → Money in has it) · Forms & Docs (the Docs page has the 📄 Forms & Documents button) — only for a person whose
                menu has the page that stays; Large Job CRMs; for a PM also Scopes, Site Book, Quick Add (they are on the job page / the phone).
     Inside     Accounting: Next 8 weeks (when Cash forecast is there), Classic overview, Classic P&L, Transactions. Leads: Calendar, Map.
                Marketing: the second calendar, the second idea board, Social report, Neighborhood flyers (Print pack has flyers).
   Kept for a person who has one as his start page (the page the CRM opens with) or pinned it (📌 Add to my tabs, on the page itself); a hidden page
   that is open stands in the menu while it is open. The Gmail tab stays: it is each person's own mailbox now. Page only: no timers, no cloud.
   API: window._gcTidy = { off(id), had(id), pages() } */
(function(W, D){
'use strict';
if (!D || W.__GC_PATCH_MENUTIDY__) return; W.__GC_PATCH_MENUTIDY__ = true;
var OFF = { payments: 'taxcenter', forms: 'docs', mastercrm: '', scopes: 'pm', sitebook: 'pm', quickadd: 'pm' };   /* id → the page that must be in his menu ('' = always, 'pm' = PMs only) */
var IDS = {}, START = here();
function here(){ try { return String(W.localStorage.getItem('grayco_view') || '').replace(/"/g, ''); } catch (e) { return ''; } }
function pm(){
  try { var R = W._gcRP; if (!R || typeof R.role !== 'function' || !/^(Project Manager|Insurance)$/.test(R.role())) return false;
    var u = typeof W._gcMeUser === 'function' ? W._gcMeUser() : null, v = W._gcVAS && W._gcVAS.label ? W._gcVAS.label() : '';
    return !/^(assistant|apm)\b/i.test(v || String((u && u.role) || '')); } catch (e) { return false; }   /* an Assistant PM works with the Site Book like a superintendent: his menu stays */
}
function off(id){ var k = OFF[id]; if (k === undefined || !IDS[id]) return false; return k === '' || (k === 'pm' ? pm() : !!IDS[k]); }
function kept(id){ try { if (id === START || id === here()) return true; return !!(W._gcNavPins && W._gcNavPins.list().indexOf(id) >= 0); } catch (e) { return false; } }
function menu(){
  var R = W._gcRP; if (!R || typeof R.menu !== 'function' || R.menu.__tidy) return; var f = R.menu;
  var m = function(){ var l = f.apply(this, arguments); try { if (Array.isArray(l)) { IDS = {}; l.forEach(function(g){ if (g) IDS[g.id] = 1; }); l = l.filter(function(g){ return !g || !off(g.id) || kept(g.id); }); } } catch (e) {} return l; };
  for (var k in f) m[k] = f[k]; m.__tidy = true; R.menu = m;
}
menu();

/* inside the pages: the buttons stay in the page (other patches press them), only not shown; the one that is open shows */
var st = D.createElement('style'); st.id = 'gc-tidy-css';
st.textContent = ['#gck-tabs:has([data-tab="k_cf"]) [data-tab="k_w8"]:not(.on)', '#acu-nav:has([data-acu-go="cf"]) [data-acu-go="w8"]:not(.on)', '#gck-root:has([data-tab="k_cf"]) .gck-card[data-tab="k_w8"]',
  '#gck-root .gck-mt[data-more="overview"]:not(.on)', '#gck-root .gck-mt[data-more="pnl"]:not(.on)', '#gck-root .gck-mt[data-more="cctrans"]:not(.on)',
  '#acu-tools [data-more="overview"]:not(.on)', '#acu-tools [data-more="pnl"]:not(.on)', '#acu-tools [data-more="cctrans"]:not(.on)',
  '#gc-leads-hub [data-gcl-v="cal"]:not(.on)', '#gc-leads-hub [data-gcl-v="map"]:not(.on)',
  '.gmt-grid:has([data-gmt-tile="calendar"]) [data-gmt-tile="yearcal"]', '.gmt-grid:has([data-gmt-tile="experiments"]) [data-gmt-tile="ideas"]', '.gmt-grid:has([data-gmt-tile="dashboard"]) [data-gmt-tile="socreport"]',
  '.gmt-grid:has([data-gmt-tile="printpack"]) [data-gmt-tile="flyers"]'].map(function(x){ return x + '{display:none!important}'; }).join('\n');   /* one rule each: an old browser without :has() only skips those */
(D.head || D.documentElement).appendChild(st);

/* 🔍 Search tabs finds them */
var IN = [['acct:k_w8', 'Next 8 weeks', 'cash forecast weeks accounting'], ['acct:overview', 'Classic overview', 'accounting old overview'], ['acct:pnl', 'Classic P&L', 'profit loss accounting old'], ['acct:cctrans', 'Transactions', 'card transactions accounting'],
  ['leads:cal', 'Leads calendar', 'lead calendar bid dates'], ['leads:map', 'Leads map', 'lead map'],
  ['mkt:yearcal', 'Yearly marketing calendar', 'marketing calendar'], ['mkt:ideas', 'Marketing ideas board', 'marketing ideas'], ['mkt:socreport', 'Social report', 'marketing social report'], ['mkt:flyers', 'Neighborhood flyers', 'marketing flyer door hanger']];
function can(k){
  try { if (k === 'mkt') return !!(W._gcMktCanSee && W._gcMktCanSee()); var v = k === 'acct' ? 'taxcenter' : 'leads'; return !!IDS[v] && (typeof W._gcViewAllowed !== 'function' || !!W._gcViewAllowed(v)); } catch (e) { return false; }
}
function press(sel, n){ var b = D.querySelector(sel); if (b) { b.click(); return; } if (n > 0) setTimeout(function(){ press(sel, n - 1); }, 200); }
function open(x){
  var p = String(x).split(':'), k = p[0], v = p[1]; if (!can(k)) return false;
  if (k === 'mkt') { W._gcMkt.open(v); return true; }
  W._setView(k === 'acct' ? 'taxcenter' : 'leads'); setTimeout(function(){ press(k === 'acct' ? '#gck-tabs [data-tab="' + v + '"],#gck-root .gck-mt[data-more="' + v + '"]' : '#gc-leads-hub [data-gcl-v="' + v + '"]', 40); }, 150);
  return true;
}
var i0 = W._gcTabVisIndex, o0 = W._gcTabVisOpen;
W._gcTabVisIndex = function(TI){
  var l = i0 ? i0.apply(this, arguments) : TI; if (!Array.isArray(l)) return l;
  return l.concat(IN.filter(function(x){ return can(x[0].split(':')[0]); }).map(function(x){ return { id: 'dom:tidy:' + x[0], label: x[1], aliases: [x[2]] }; }));
};
W._gcTabVisOpen = function(id){
  if (!/^dom:tidy:/.test(id)) return o0 ? o0.apply(this, arguments) : false;
  var q = D.getElementById('gc-navsearch'), r = D.getElementById('gc-navsearch-results'); if (q) q.value = ''; if (r) r.style.display = 'none'; return open(id.slice(9));
};
W._gcTidy = { off: off, had: function(id){ return !!IDS[id]; }, pages: function(){ return Object.keys(OFF); }, open: open };
})(window, document);
