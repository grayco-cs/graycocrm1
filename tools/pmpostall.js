/* __GC_PATCH_PMPOSTALL__ — patch PMPOSTALL (tools/patch_PMPOSTALL.py; this file is its word-for-word source).
   Owner 12/21: "I want PMs to be able to post on every job; APMs and supers don't see any money things with these jobs."
   + "They can see sub bids and sub signed contracts but not final bids numbers etc."
   + "APMs don't have to be assigned to a job officially to add info or help run the project (our hybrid role, training to be a PM)."
   + "APMs and supers don't see or edit any customer portal info and they only have access to the documents without pricing on them."
   By ROLE, never a name (an admin's 👁 View as follows the role viewed):
     • PM / APM: every job takes posts (notes, photos / files, daily logs, job messages, receipts, tasks, schedule work). Admins / office: as before.
       patch PMOWNWORK (owner 12/22): an APM has every job in his lists; a PM has his OWN jobs only, and opens another one to post on it
       with ＋ Post on another job (it never joins his lists).
     • APM / Superintendent / Field Supervisor (window._gcNoCustMoney()): none of GrayCo's customer-side money on any screen — contract,
       estimate / proposal totals and prices, invoices, payments, customer change-order amounts, P&L, profit, margins, commissions,
       budgets, expense totals — and no customer portal (sections, buttons, the 👤 Customer portals tab). Subs' bids and signed sub
       contracts (with the sub's amounts) stay: the Subs / Vendors and Plans & Bidding tabs are not scrubbed. Documents: only the
       ones without pricing (estimates, proposals, invoices, the customer contract, customer COs, receipts, pay apps, P&L are hidden).
   No timers, no cloud calls: one MutationObserver repaints what the CRM draws. Server side: netlify/functions/_lib/nomoney.js. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_PMPOSTALL__) return; W.__GC_PATCH_PMPOSTALL__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function warn(e){ try { console.warn('[GC PMPOSTALL]', e && e.message || e); } catch (x) {} }

/* ── who (by role) ── */
function seesAll(){ try { if (typeof W._gcProjSeesAll === 'function') return !!W._gcProjSeesAll(); } catch (e) {} return false; }
function meU(){ try { if (typeof W._gcProjViewer === 'function') { var v = W._gcProjViewer(); if (v) return v; } } catch (e) {} try { if (W._gcMeUser) return W._gcMeUser() || {}; } catch (e) {} return {}; }
function roleTxt(){
  var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {}
  return r || s(meU().role);
}
function isApm(r){
  try { if (W._gcApmRole && r && W._gcApmRole(r)) return true; } catch (e) {}
  return /(^|[^a-z])apm([^a-z]|$)|assistant\s*(p\.?\s*m\b|project\s*manager)/i.test(r);
}
function isSuperTxt(r){ return /^(superintendent|field supervisor)$/i.test(r) || (/super|\bsupt\b/i.test(r) && !/office|admin|owner|assistant|\bapm\b|project manager/i.test(r)); }
function adminish(r){ return /admin|owner|office|book|account/i.test(r); }
function apmNow(){ var r = roleTxt(); if (isApm(r)) return true; try { return !!(W._gcIAmApm && W._gcIAmApm() && !(W._gcVAS && W._gcVAS.active())); } catch (e) { return false; } }
/* APM / super: no customer-side money, no customer portal */
function noCust(){
  if (W._gcSeesMoney) return W._gcSeesMoney.no();   /* patch MONEYFLASH: one place decides (field people and marketing too) */
  if (seesAll()) return false;
  var r = roleTxt(); if (adminish(r)) return false;
  return apmNow() || isSuperTxt(r);
}
/* PM / APM: every job opens and takes posts */
function postAll(u){
  var r = u ? s(u.role) : roleTxt();
  if (!r || adminish(r)) return false;
  if (u ? isApm(r) : apmNow()) return true;
  return /project\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(r) && !isSuperTxt(r);
}
W._gcNoCustMoney = noCust;
W._gcPostAllJobs = function(u){ return postAll(u); };

/* ── 1. an APM: every job. A PM: his own, plus one he picked with ＋ Post on another job (asked about one job at a time — never in a list) ── */
/* __GC_PATCH_PMOWNWORK__ */
var PICKED = {};
function pmOnly(u){ return postAll(u) && !(u ? isApm(s(u.role)) : apmNow()); }
function picked(p){ return !!p && PICKED[s(p.id)] === 1; }
function wrapVis(){
  var f = W._gcProjVisible;
  if (typeof f === 'function' && !f.__ppa) {
    var w = function(j, me){ try { if (j && !j.deleted && apmNow() && postAll()) return true; } catch (e) {} return f.apply(this, arguments); };
    w.__ppa = true; W._gcProjVisibleOwn = f; W._gcProjVisible = w;
  }
  var g = W._gcCanSeeProject;
  if (typeof g === 'function' && !g.__ppa) {
    var w2 = function(u, p){ try { var me = u && u.role ? u : null; if (p && postAll(me)) { if (!pmOnly(me) || picked(p)) return true; if (!s(p.pm)) return !!(W._gcProjVisibleOwn && W._gcProjVisibleOwn(p, u)); } } catch (e) {} return g.apply(this, arguments); };
    w2.__ppa = true; W._gcCanSeeProject = w2;
  }
  var h = W._gcProjScope;
  if (typeof h === 'function' && !h.__ppa) {
    var w3 = function(list){ var r = h.apply(this, arguments); try { if (Array.isArray(list) && list.length === 1 && !r.length && picked(list[0]) && pmOnly()) return list; } catch (e) {} return r; };
    w3.__ppa = true; W._gcProjScope = w3;
  }
}
wrapVis();
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function openOther(pid){
  PICKED[s(pid)] = 1; var o = D.getElementById('gc-postother'); if (o) o.remove();
  try { if (D.documentElement.classList.contains('_fieldmode') && typeof W._gcJobDashboard === 'function') W._gcJobDashboard(pid); else W._navToJob(pid); } catch (e) { warn(e); }
}
function postOther(){
  if (!pmOnly()) return; var o = D.getElementById('gc-postother'); if (o) o.remove();
  o = D.createElement('div'); o.id = 'gc-postother'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Post on another job');
  o.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(27,22,64,.45);display:flex;align-items:flex-start;justify-content:center;padding:8vh 14px 14px;font:15px Arial,sans-serif;color:#1b1640';
  o.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:460px;padding:16px;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center"><b>Post on another job</b><button type="button" data-po-x aria-label="Close" style="border:0;background:none;font-size:20px;min-width:44px;min-height:44px;cursor:pointer">✕</button></div>'
    + '<input data-po-q type="search" placeholder="Job name, PO or address" aria-label="Job name, PO or address" style="width:100%;box-sizing:border-box;min-height:44px;padding:8px 12px;border:1px solid #c9c4e6;border-radius:10px;font-size:16px"><div data-po-l style="margin-top:8px;max-height:50vh;overflow:auto;color:#55626F">Type at least 3 letters.</div></div>';
  D.body.appendChild(o); var q = o.querySelector('[data-po-q]'), l = o.querySelector('[data-po-l]');
  q.addEventListener('input', function(){
    var v = low(q.value); if (v.length < 3) { l.textContent = 'Type at least 3 letters.'; return; }
    var hit = ((W._crm && W._crm.projects) || []).filter(function(p){ return p && p.id && !p.deleted && !p.tombstoned && [p.name, p.po, p.autoPO, p.address].some(function(x){ return low(x).indexOf(v) >= 0; }); }).slice(0, 8);
    l.innerHTML = hit.length ? hit.map(function(p){ return '<button type="button" data-po-id="' + esc(p.id) + '" style="display:block;width:100%;text-align:left;min-height:48px;padding:8px 10px;margin:0 0 6px;border:1px solid #d6d3ea;border-radius:10px;background:#fff;color:#1b1640;font:15px Arial;cursor:pointer"><b>' + esc(p.name) + '</b><br><span style="color:#55626F;font-size:13px">' + esc([p.po || p.autoPO, p.address].filter(Boolean).join(' · ')) + '</span></button>'; }).join('') : 'No job matches that.';
  });
  o.addEventListener('click', function(e){ var b = e.target.closest ? e.target.closest('[data-po-id]') : null; if (b) return openOther(b.getAttribute('data-po-id')); if (e.target === o || (e.target.closest && e.target.closest('[data-po-x]'))) o.remove(); });
  try { q.focus(); } catch (e) {}
}
/* the way in: 💎 → Shortcuts, and the phone's 💎 Menu (owner 12/22: not a button on the screens) */
W._gcPostOther = { open: postOther, pick: openOther, on: function(){ return pmOnly(); } };

/* ── 2. no customer money / no customer portal for an APM / super ── */
var MONEY_RE = /\$\s?-?[\d,]+(?:\.\d+)?[kKmM]?/;
var MONEY_G = /-?\$\s?-?[\d,]+(?:\.\d+)?[kKmM]?/g;
var NAV_HIDE = /^(customer portals?|estimates?|invoices?|payments?|accounting|change orders|expenses|quickbooks|templates|products|payroll|budgets?)$/i;
var VIEW_HIDE = { custportals: 1, estimates: 1, estbuilder: 1, invoices: 1, payments: 1, taxcenter: 1, changeorders: 1, expenses: 1, qbimport: 1, templates: 1, products: 1, payroll: 1 };
var TAB_HIDE = /^cos?$|^change orders?$|invoice|payment|estimate|expense|financ|budget|p\s*&\s*l|profit|change order|customer portal|proposal|^\W*contract\b|commission|job cost/i;
var TAB_SUB = /subs?\b|vendor|bidding|bids?\b/i;
var BTN_HIDE = /portal documents|who sees this job.s documents|customer billing portal|generate proposal|proposal|customer portal|make portal|portal invite|post to (the )?customer|invoice|request payment|send estimate|record payment|financials|^(billing|cost codes|costs to confirm|accounting)$/i;
var TILE_HIDE = /^(estimates?|change orders?|contract|contract value|spent|profit|margin|gross profit|net profit|invoiced|paid|collected|balance|balance due|budget|estimate total|estimates? total|revenue|commission|change orders total|retainage|deposit|expected margin|bid \/ estimate|next payment|draw schedule|costs waiting for approval)$/i;
var FIELD_HIDE = /^contract( amount| value)?\s*(\$|$)|^(deductible|retainage|draw schedule|expected margin|commission)/i;
var CARD_HIDE = /^(financial summary|financials?|profit( & loss)?|p\s*&\s*l|budgets?|commissions?|job costing|draw payment tracker|payment tracker|payments? received|invoices?|customer portal|proposals?|estimates? total)$/i;
var DOC_PRICED = /estimate|proposal|invoice|contract|change order|(^|[^a-z])co[-\s#]?\d|receipt|payment|pay app|draw request|p\s*&\s*l|profit|price|pricing|quote to|bid to customer|statement|deposit/i;
var DOC_OK = /\bsub\b|subcontract|sub-contract|sub bid|sub's|lien waiver|\bplans?\b|\bspecs?\b|\bpermits?\b|\bphotos?\b|scope of work|\bdrawings?\b|w-?9|coi\b|insurance cert/i;   /* patch PAPERWORDS: whole words */
var DOC_SUBS = /\bsub(?:'s)?[\s-]*(?:bid|contract|quote|estimate|proposal|invoice|agreement|receipt|payment|pay app|change order)|subcontract(?!or)|\blien waiver|\bcontract (?:drawing|plan|spec)s?\b/i;

function vis(e){ return !!e && !!e.offsetParent; }
function txt(e){ return s(e && (e.innerText || e.textContent)).replace(/\s+/g, ' '); }
function bare(t){ return s(String(t || '').replace(/^[^A-Za-z0-9$]+/, '').replace(/\s*\(\d+(\/\d+)?\)\s*$/, '')); }
function hide(e, why){ if (!e || (e.getAttribute('data-gc-nm') && e.style.display === 'none')) return;   /* MONEYFLASH: shown again by somebody else: hidden again */
  e.setAttribute('data-gc-nm', why || '1'); e.style.setProperty('display', 'none', 'important'); }
function mainEl(){ return D.querySelector('main') || D.body; }
function deskJobPage(m){ var bs = m.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 80; i++) if (/^\s*←\s*All Projects\s*$/.test(bs[i].textContent || '')) return true; return false; }
function activeTab(m){
  var best = '';
  [].forEach.call(m.querySelectorAll('button'), function(b){
    if (best) return; var t = bare(txt(b)); if (!t || t.length > 40) return;
    var cs; try { cs = getComputedStyle(b); } catch (e) { return; }
    if ((parseInt(cs.fontWeight, 10) || 400) >= 700 && /solid/.test(cs.borderBottomStyle) && parseFloat(cs.borderBottomWidth) >= 2 && cs.borderBottomColor !== 'rgba(0, 0, 0, 0)' && !/transparent/.test(cs.borderBottomColor)) best = t;
  });
  return best;
}
function halves(root, hit){
  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, d = null, m;
  while ((n = tw.nextNode())) { var v = n.nodeValue || ''; if (!s(v)) continue;
    if (d && (m = /^\s*-?\d[\d,]*(\.\d+)?[kKmM]?/.exec(v)) && !hit.some(function(h){ return h === d || h === n; }) && near(d, n) && !d.parentElement.closest('[data-gc-nm-keep],textarea,select,script,style')) { d.nodeValue = d.nodeValue.replace(/-?\$\s?-?$/, ''); n.nodeValue = '—' + v.slice(m[0].length); }
    d = /\$\s?-?$/.test(v) ? n : null; }
}
function near(a, b){ var p = a.parentElement; for (var i = 0; p && i < 3; i++, p = p.parentElement) if (p.contains(b)) return (p.textContent || '').length <= 60 || p === a.parentElement; return false; }
/* patch CLAIMAMT: an amount without a dollar sign ("They paid 12437", "RCV: 38112.44", "approved 47k"): the one shared rule of _lib/nomoney.js. The answer for a
   text is kept, so a screen that is painted again costs nothing */
var BARE = /\d{3}|\d\s?k\b|\d (?:million|thousand|grand|bucks|dollars?)\b/i, SAID = {}, SAIDN = 0;
function plain(t){
  if (!BARE.test(t) || !W._gcJobUpdates || !W._gcJobUpdates.words) return t; var o = SAID[t]; if (typeof o === 'string') return o;
  var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); try { o = m[1] + W._gcJobUpdates.words(m[2]) + m[3]; } catch (e) { return t; }
  if (++SAIDN > 4000) { SAID = {}; SAIDN = 0; } if (t.length < 4000) SAID[t] = o; return o;
}
function bareAmt(t){ return BARE.test(t) && plain(t) !== t; }
function scrubText(root, stop){
  var tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, hit = [];
  while ((n = tw.nextNode())) { var nv = n.nodeValue || ''; if ((MONEY_RE.test(nv) || bareAmt(nv)) && !past(stop, n)) hit.push(n); }
  /* patch MONEYFLASH: an amount in two pieces, "$" and "27,311" */
  if (!stop) halves(root, hit);
  hit.forEach(function(t){
    var p = t.parentElement; if (!p || p.closest(p.tagName === 'OPTION' && p.hasAttribute('value') ? '[data-gc-nm-keep]' : '[data-gc-nm-keep],input,textarea,select,script,style') || p.isContentEditable) return;   /* the words of a list to pick from as well (a PM's total next to his name); what it picks stays */
    t.nodeValue = plain(t.nodeValue.replace(MONEY_G, '—'));
  });
}
function hideByLabel(root){
  var els = root.querySelectorAll('div,span,b,strong,label,h1,h2,h3,h4,p,td,th');
  for (var i = 0; i < els.length; i++) {
    var e = els[i]; if (e.children.length > 1) continue;
    var t = bare(txt(e)); if (!t || t.length > 40) continue;
    if (/^(📄\s*)?portal documents$|^👁?\s*who sees this job.s documents|^customer billing portal$|^🔗?\s*portals$/i.test(t.replace(/^[▸▾▶▼\s]+/, ''))) { var pr = e.parentElement; hide(pr && pr !== root && txt(pr).length < 300 ? pr : e, 'portal'); continue; }
    /* patch MONEYFLASH: the field and its label; the box keeps its value, so saving the form changes nothing */
    if (e.tagName === 'LABEL' && FIELD_HIDE.test(t) && e.parentElement !== root && e.parentElement.querySelector('input')) { hide(e.parentElement, 'field'); continue; }
    if (/^change order$/i.test(t) && apmNow() && e.closest('[data-fs-j="co"]')) continue;   /* patch APMCO: his form asks no amount */
    if (TILE_HIDE.test(t)) { var tile = e.parentElement; if (tile && tile !== root && txt(tile).length < 160) hide(tile, 'tile'); continue; }
    if (CARD_HIDE.test(t) && /^(b|strong|h1|h2|h3|h4|div|span)$/i.test(e.tagName)) {
      /* the card: the first ancestor holding more than the heading (never the page, the tab strip or the back button) */
      var c = e, up = 0; while (c.parentElement && c.parentElement !== root && up < 4 && txt(c).length <= t.length + 4) { if (/(^| )gc-fs-job( |$)/.test(c.parentElement.className)) { hide(c, 'card'); c = root; break; } c = c.parentElement; up++; }   /* patch APMJOBPHONE: the row, never the whole job page on the phone */
      if (c !== root && txt(c).length > t.length + 4 && txt(c).length < 3000 && !/←\s*All Projects/.test(txt(c)) && !c.querySelector('[data-gc-pmtabs]')) hide(c, 'card');
    }
  }
}
var FOLDER_HIDE = /^(contracts?|customer contracts?|receipts?|change orders?|estimates?|invoices?|proposals?|payments?|pay apps?|draw requests?)$/i;
var FOLDER_ANY = /^(plans\/drawings|contracts?|permits|sub docs|receipts?|change orders?|insurance certs|bid responses|warranty docs|specs|other|estimates?|invoices?|proposals?)$/i;
function folders(root){
  var els = root.querySelectorAll('div,span,b,strong,button');
  for (var i = 0; i < els.length; i++) {
    var e = els[i], whole = txt(e);
    /* a folder row: "▶ Contracts 1 📎 Upload" */
    if (whole.length < 400 && /missing from the company file storage/i.test(whole) && DOC_PRICED.test(whole) && ![].some.call(e.children, function(k){ return /missing from the company file storage/i.test(txt(k)); })) { hide(e, 'docmiss'); continue; }
    if (whole.length < 60) { var mm = /^[▶▼▸▾\s]*([A-Za-z\/ ]+?)\s*\d*\s*📎\s*Upload$/.exec(whole); if (mm && FOLDER_HIDE.test(s(mm[1]))) { hide(e, 'folder'); continue; } }
    if (e.children.length > 1) continue; var t = bare(whole);
    if (t.length < 400 && /missing from the company file storage/i.test(t) && DOC_PRICED.test(t)) { hide(e.closest('div') || e, 'docmiss'); continue; }
    t = t.replace(/\s*\d+$/, '');
    if (t.length > 40 || !FOLDER_HIDE.test(t) || e.closest('.gc-fs-jm')) continue;   /* patch APMMARGIN: the phone job page's Receipt button is no folder (without Estimate beside it the whole row of buttons went) */
    /* the folder: the smallest ancestor holding its 📎 Upload, never one holding another folder */
    var c = e, up = 0; while (c.parentElement && c.parentElement !== root && up < 4 && !c.querySelector('button,input[type=file]')) { c = c.parentElement; up++; }
    var others = [].filter.call(c.querySelectorAll('div,span,b,strong,button'), function(x){ return x !== e && !e.contains(x) && !x.contains(e) && x.children.length <= 1 && FOLDER_ANY.test(bare(txt(x)).replace(/\s*\d+$/, '')); });
    if (c !== root && !others.length && txt(c).length < 2500 && !c.querySelector('.gcnt')) hide(c, 'folder');   /* patch APMMARGIN: never the box with the job's notes in it (patch JOBNOTESTAB): the word Contract in Project Info took the whole Overview and Notes off his screen */
  }
}
/* patch APMJOBSCREENS: a job called "Sub floor repair" or "Bid package", a customer called "Vendor Row": the name says nothing about what a window or a paper
   is about, it is left out before the words are looked at */
var NAMES = { k: [], re: null };
function nameRe(){
  var c = W._crm || {}, k = [c.projects, c.customers, c.leads, c.estimates, c.changeOrders, W._gcEstimatesState]; if (NAMES.k.length && k.every(function(x, i){ return x === NAMES.k[i]; })) return NAMES.re;
  var seen = {}, L = []; k.forEach(function(l){ (Array.isArray(l) ? l : []).forEach(function(x){ if (x) ['name', 'client', 'customer', 'company', 'address', 'title', 'desc'].forEach(function(f){ var v = typeof x[f] === 'string' ? s(x[f]) : ''; if (v.length > 3 && v.length < 160 && !seen[v] && (WIN_OK.test(v) || DOC_OK.test(v) || /sub/i.test(v))) { seen[v] = 1; L.push(v); } }); }); });
  L.sort(function(a, b){ return b.length - a.length; }); NAMES.k = k;
  NAMES.re = L.length ? new RegExp('(^|[^a-z0-9])(?:' + L.map(function(v){ return v.split(/[\s_\-]+/).map(function(w){ return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('[\\s_\\-]+'); }).join('|') + ')(?![a-z0-9])', 'gi') : null;
  return NAMES.re;
}
function unname(t){ var re = null; try { re = nameRe(); } catch (e) { warn(e); } return re ? String(t || '').replace(re, '$1') : String(t || ''); }
function docRows(root){
  folders(root);
  var rows = root.querySelectorAll('tr,li,[data-doc-id],[data-docid],[data-gc-doc],[data-pdoc]');
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i], t = txt(r); if (!t || r.querySelector('th') || t.length > 600) continue;
    if (DOC_PRICED.test(t) && !DOC_OK.test(unname(t))) hide(r, 'doc');
  }
}
function projectsTable(m){
  [].forEach.call(m.querySelectorAll('table'), function(tb){
    var ths = [].slice.call(tb.querySelectorAll('thead th, tr:first-child th')); if (!ths.length) return;
    var idx = []; ths.forEach(function(th, i){ if (/^(contract|profit|margin|revenue|balance|invoiced|paid|budget|total|amount|value)$/i.test(bare(txt(th)))) idx.push(i); });
    if (!idx.length) return;
    idx.forEach(function(i){ hide(ths[i], 'col'); });
    [].forEach.call(tb.querySelectorAll('tbody tr'), function(tr){ idx.forEach(function(i){ var td = tr.children[i]; if (td) hide(td, 'col'); }); });
  });
}
function navHide(){
  [].forEach.call(D.querySelectorAll('nav button, aside button, nav a, aside a, [data-gc-navid]'), function(b){
    var t = bare(txt(b)).replace(/\s*\d+$/, ''); if (NAV_HIDE.test(t)) hide(b, 'nav');
  });
}
/* patch MONEYFLASH: first, and on its own: neither the screen behind it nor a fault there may leave it out. The phone job screen and its sheets (outside main) */
function phone(){ ['_gcJobDash', '_gcFieldHomeOv'].forEach(function(id){ var o = D.getElementById(id); if (o) { hideByLabel(o); docRows(o); [].forEach.call(o.querySelectorAll('button'), function(b){ var t = bare(txt(b)); if (t && t.length < 50 && (BTN_HIDE.test(t) || /^(customer portal|financials, invoices & cos|💰)/i.test(t)) && !/sub/i.test(unname(t))) hide(b, 'btn'); }); scrubText(o); [].forEach.call(o.querySelectorAll('[data-fs-v="notes"]'), function(e){ var t = e.textContent, x = mask(t); if (x !== t) e.textContent = x; }); noteBoxes(o); } }); }
var BUSY = false;
/* patch MONEYFLASH */
function isMk(){ return /marketing/i.test(W._gcSeesMoney ? W._gcSeesMoney.role() : ''); }
function ownView(v, mk){ return mk ? /^(marketing|mmt_|myprofile|systems)/.test(v) : v === 'myprofile' && !apmNow() && !isSuperTxt(roleTxt()); }
function allow(){ var v = ''; try { v = localStorage.getItem('grayco_view') || ''; } catch (e) {} if (ownView(v, isMk())) return true; var m = mainEl(); return m && deskJobPage(m) ? TAB_SUB.test(activeTab(m)) : /^(subs|vendors|subportal|bidportal)$/.test(v); }
/* the windows over the page (search, notices, approvals, claims …): an amount reads a dash, except in a window about subs, bids from subs, receipts or the
   person's own pay and time, going by the window's first words; text somebody is writing is never touched */
var WIN_OK = /\bsubs?\b|subcontract|vendor|supplier|\bbids?\b|pay ?stub|my pay|time ?clock|timesheet|receipt/i;
var TITLE_CUST = /estimate|proposal|invoice|contract\b|change order|\bdraws?\b|payment|budget|customer portal/i;
function aboutSubs(o){   /* patch APMJOBSCREENS */
  if (o.id === 'gc-pj-sh') return false;   /* the phone's job screens */
  if (o.id === 'gcb-ov') return false;   /* patch BRAINNOMONEY: the Business Brain answers about jobs */
  var x = unname(s(o.innerText || o.textContent).slice(0, 400)), h = s(x).slice(0, 90), t = x.split('\n').filter(function(l){ return /[a-z]{3}/i.test(l) && !/^\W*(back|close|cancel|done)\W*$/i.test(l); })[0] || '';
  return WIN_OK.test(h) && !/^\W*search|proposal|invoice|contract\b/i.test(h) && !/^_?gc.?(univ|search)/i.test(o.id) && !(TITLE_CUST.test(t.slice(0, 90)) && !WIN_OK.test(t.slice(0, 90)));
}
/* an amount in a note: he reads a dash, the note keeps every word. The page's own box is put out of sight with what is in it; under the words he reads is a line to
   add something, and that goes under the note */
/* patch APMCO2: no look-behind in here: an iPhone before iOS 16.4 would drop this whole block, and with it what hides money */
var NOTE_BARE = /\b(change order|contract|price|bid|estimate|budget|total|deposit|profit|balance|draws?|paid|owes?|deductible)\b([^\d\n$%#—]{0,14})(?!20[23]\d\b)\d[\d,]{2,}(?:\.\d+)?[kKmM]?(?![\d,]|\.\d|\s*[-\/]\s*\d|\s*(?:sf|sq|lf|ln|ft|feet|cfm|yds?|yards?|gal|btu|lbs?|pcs?)\b)/gi, NOTE_K = /(^|[^\d.,])(?:\d[\d,]*(?:\.\d+)?\s?(?:dollars?|bucks|usd)\b|\d+(?:\.\d+)?k\b(?!\s*(?:gal|gallons?|btu|lbs?|sf)\b)|\d+\.\d+m\b|usd\s?\d[\d,]*(?:\.\d+)?)/gi, NOTE_PRE = /(^|[^\d.,\/-])(?!20[23]\d\b)\d[\d,]{2,}(?:\.\d+)?(?=\s+(?:(?:is|was|as)\s+)?(?:(?:the|a|our)\s+)?(?:contract|price|bid|estimate|budget|total|deposit|balance)\b)/gi, NOTE_UNIT = /\b(?:unit|apt|suite|lot|code|po|no)\W{0,3}$/i, NOTE_PP = /\d+(?:\.\d+)?\s?%(?=\s+(?:margin|profit|commission|markup|retainage)\b)/gi, NOTE_PCT = /\b(margin|profit|commission|retainage|markup)\b([^\d\n—]{0,14})\d+(?:\.\d+)?\s?%/gi;
function mask(t){ return plain(String(t || '').replace(MONEY_G, '—')).replace(NOTE_K, '$1—').replace(NOTE_PRE, function(m, a, at, all){ return NOTE_UNIT.test(all.slice(0, at + a.length)) ? m : a + '—'; }).replace(NOTE_PP, '—').replace(NOTE_BARE, '$1$2—').replace(NOTE_PCT, '$1$2—'); }
var TYPED = typeof WeakSet === 'function' ? new WeakSet() : { add: function(){}, has: function(){ return false; } };
D.addEventListener('input', function(e){ if (e.isTrusted && e.target && e.target.tagName === 'TEXTAREA') TYPED.add(e.target); }, true);
function noteLike(e){ var l = e.id && D.querySelector('label[for="' + e.id.replace(/["\\]/g, '') + '"]'), p = e.previousElementSibling; return /note|comment|memo|descri|scope/i.test([e.id, e.name, e.placeholder, e.getAttribute('aria-label'), l && l.textContent, p && txt(p).slice(0, 60), e.parentElement && txt(e.parentElement).slice(0, 60)].join(' ')); }
function noteBoxes(root, stop){
  [].forEach.call(root.querySelectorAll('textarea'), function(e){
    var n = e.__gcNote; if (n && n.sent !== e.value) { n.el.remove(); e.removeAttribute('data-gc-nm'); e.style.removeProperty('display'); e.__gcNote = n = null; }
    if (n) { hide(e, 'note'); if (!n.el.isConnected && e.parentNode) e.parentNode.insertBefore(n.el, e.nextSibling); return; }
    if (e === D.activeElement || TYPED.has(e) || past(stop, e) || mask(e.value) === e.value || !noteLike(e)) return;
    var d = D.createElement('div'), t = D.createElement('div'), i = D.createElement('input'), base = e.value; d.setAttribute('data-gc-nm-note', '1'); d.style.cssText = 'margin:0 0 8px;font-size:14px;line-height:1.45;color:#111827';
    t.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;margin:0 0 6px;max-height:240px;overflow:auto'; t.textContent = mask(base);
    i.type = 'text'; i.placeholder = 'Add to this note'; i.setAttribute('aria-label', 'Add to this note'); i.style.cssText = 'width:100%;box-sizing:border-box;min-height:40px;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit;background:#fff;color:#111827';
    d.appendChild(t); d.appendChild(i); e.__gcNote = { el: d, sent: base }; hide(e, 'note'); e.parentNode.insertBefore(d, e.nextSibling);
    var put = function(){ var a = s(i.value), v = a ? base.replace(/\s+$/, '') + '\n' + a : base; if (v === e.value) return; e.__gcNote.sent = v; Object.getOwnPropertyDescriptor(W.HTMLTextAreaElement.prototype, 'value').set.call(e, v); e.__gcNote.sent = e.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    i.addEventListener('input', function(ev){ ev.stopPropagation(); put(); }); i.addEventListener('blur', function(){ e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  });
}
/* is this node past the point where the job page's own sub tab starts? */
function past(stop, e){ return !!stop && !!(stop.compareDocumentPosition(e) & 4) && !stop.contains(e) && !(e.parentElement || e).closest('#gc-job-widgets'); }
function windows(m){ [].forEach.call(D.body.children, function(o){
  if (o === m || o.contains(m) || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|LINK|IFRAME)$/.test(o.tagName) || /^(_gcJobDash|_gcFieldHomeOv)$/.test(o.id)) return;
  var tc = o.textContent || '', mo = MONEY_RE.test(tc) || BARE.test(tc), ta = !!o.querySelector('textarea'); if (!mo && !ta || o.querySelector('main') || aboutSubs(o)) return; if (mo) scrubText(o); if (ta) noteBoxes(o); }); }
function paint(){
  if (BUSY) return; if (!noCust()) return;
  BUSY = true; var bad = false; try { phone(); } catch (e) { bad = true; warn(e); }   /* patch MONEYFLASH */
  try {
    var m = mainEl(), v = ''; try { v = localStorage.getItem('grayco_view') || ''; } catch (e) {}
    /* patch MONEYFLASH: marketing keeps the marketing tabs (what an ad costs is their work); a field person keeps their own pay on My Profile */
    var mk = isMk(); if (ownView(v, mk)) return;
    if (!mk) navHide();
    if (!D.querySelector('main')) { windows(D.body); return; }   /* no screen of the CRM yet (its own sign-in screen): nothing of it is hidden */
    if (VIEW_HIDE[v] && W._setView) { try { scrubText(m); } catch (e) {} try { W._setView('projects'); } catch (e) {} return; }
    if (deskJobPage(m)) {
      var tabs = [].slice.call(m.querySelectorAll('button'));
      tabs.forEach(function(b){ var t = bare(txt(b)); if (!t || t.length > 40) return; var u = unname(t); if (TAB_HIDE.test(t) && !TAB_SUB.test(u)) hide(b, 'tab'); else if (BTN_HIDE.test(t) && !/sub/i.test(u)) hide(b, 'btn'); });
      var at = unname(activeTab(m));
      if (at && TAB_HIDE.test(at) && !TAB_SUB.test(at)) { var ov = tabs.filter(function(b){ return /^overview$/i.test(bare(txt(b))); })[0]; if (ov) { try { ov.click(); } catch (e) {} } }
      hideByLabel(m); docRows(m);
      var st = at && TAB_SUB.test(at) ? (tabs.filter(function(b){ return /^overview$/i.test(bare(txt(b))); })[0] || {}).parentElement : null;   /* patch APMJOBSCREENS: a sub tab: what stands above the tabs */
      if (st || !(at && TAB_SUB.test(at))) { scrubText(m, st); noteBoxes(m, st); }
    } else {
      projectsTable(m);
      /* 💬 Messages: the customer's questions stay (reply right there) — no way into the portal itself */
      [].forEach.call(m.querySelectorAll('a[href*="portal.html"], a[href*="portal.grayco"], button, a'), function(b){
        var t = bare(txt(b)), h = s(b.getAttribute && b.getAttribute('href'));
        if (/portal\.html|portal\.grayco/i.test(h) && !/sub/i.test(t)) { hide(b, 'portal'); return; }
        if (t && t.length < 50 && /customer portal|open (the )?portal|view as (the )?customer|portal preview|see (it )?in the portal|^🏠?\s*portal$/i.test(txt(b)) && !/sub/i.test(t)) hide(b, 'portal');
      });
      if (/^(forms|docs|projects|dashboard|sitebook|schedule|dailylogs|punchlist|messages|todo|allphotos)$/.test(v) || !v) { hideByLabel(m); docRows(m); }
      if (v !== 'subs' && v !== 'vendors' && v !== 'subportal' && v !== 'bidportal') { scrubText(m); noteBoxes(m); }
    }
    windows(m);
  } catch (e) { bad = true; warn(e); } finally { BUSY = false; if (!bad && W._gcSeesMoney) W._gcSeesMoney.looked(); }   /* MONEYFLASH: what is left may be seen */
}
var QUEUED = false;
/* patch MONEYFLASH (first built as NOMONEYNOW): the page's own watchers wait until the mouse or the finger is still; this one is the browser's, and the
   full rule runs at most 0.3 s after a change. Until then _gcSeesMoney keeps a new amount covered */
var NOW = W.__GC_NATIVE_MO__ || W.MutationObserver, LATER = W._gcSeesMoney ? W._gcSeesMoney.soon : function(f){ Promise.resolve().then(f); };
function queue(){ if (QUEUED) return; QUEUED = true; LATER(function(){ QUEUED = false; paint(); }); }
function start(){
  try { new NOW(function(){ if (!BUSY && noCust()) queue(); }).observe(D.body || D.documentElement, { childList: true, subtree: true, characterData: true }); } catch (e) { warn(e); }
  queue();
}
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
/* the screens an APM / super never opens (estimates, invoices, payments, accounting, customer portals …): paint() sends them to Projects */
W._gcPMPostAll = { noCust: noCust, postAll: postAll, paint: paint, allow: allow, isApm: isApm, docPriced: function(t){ t = unname(s(t).replace(/[_\s]+/g, ' ')).replace(/contractors?/gi, ' '); return DOC_PRICED.test(t) && !DOC_SUBS.test(t); }, unname: unname, mask: mask };
try { console.log('[GC] PMPOSTALL: a PM sees his own jobs and can post on any job; an APM sees every job; APMs / supers see no customer money and no customer portal'); } catch (e) {}
})();
