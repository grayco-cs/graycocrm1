/* ============================================================================
   GrayCo — 🏬 SUPPLIER PRICES + 🎨 CHOICES on the CRM page (patch STOREPRICES).   /storeprices-ui.js   __GC_PATCH_STOREPRICES__

   Owner (2026-12-15): "Yes use Home Depot and Lowe's prices monthly" (+ every supplier with online prices, Sherwin-Williams colors,
   roofing / siding / tile / cabinets / lighting / plumbing choices, Delta / Kohler / Moen MSRP, supplier accounts on the To-Do).
   Rules: /storeprices-core.js (window.GCStorePrices). Catalog: /choices-catalog.js (window.GCChoices). Server:
   netlify/functions/store-prices.js (+ store-prices-scheduled.js, the monthly check).

   STAFF ONLY, by ROLE (admin, estimator, office — never a name; this file is loaded by the staff CRM only, never by the customer
   portal or the sub portal):
     • Products → "🏬 Supplier prices": per item a Home Depot link / SKU, a Lowe's link / item #, and every other supplier (Floor &
       Decor, Sherwin-Williams, Ferguson, ABC, GMS, L&W, Lily Ann, lighting stores, Delta / Kohler / Moen MSRP, any other link), the
       store price per supplier with its date + source, "couldn't refresh <date>" / "account needed", "Find at …" (opens the store's
       search in a new tab — nothing is scraped from a search), ↻ Refresh now, a shop quote (custom cabinets).
       Approvals tab (admins): the month's changes over 10%, old → new, tick / untick, Approve all / Approve ticked / Keep old prices.
       Choices tab: every category → line → option (staff shape, with price tags or "price needed"), Add from a link, the
       Sherwin-Williams color library + SW number lookup; admins add / archive lines. Accounts tab: supplier accounts to set up.
     • Tags: the Estimate Builder's rate-book search (#sbox), the Rate Book table and the Products table show a small "HD 12/1" tag
       next to an item that has a store price (a newer receipt shows "Receipt 12/3" — receipts win when newer).
     • To-Do: for office / admin people, one "🏪 Supplier accounts to set up: <supplier>" per account still needed (gc_office_tasks,
       id SUPACCT_<key>); ticked by itself when the account is marked connected; never duplicated; nothing deleted.
   No browser timer talks to the cloud: the state is read once when the page has its people list (office / admin) or when Products /
   the builder / the panel is opened, and again only after an action. No alert / confirm / prompt.
   ========================================================================== */
(function(W, D){
'use strict';
if (!W || !D || W._gcStorePrices) return;
var SP = W.GCStorePrices, CH = W.GCChoices;
if (!SP || !CH) return;
var FN = '/.netlify/functions/store-prices';
var ST = { doc: null, catalog: {}, env: {}, loading: false, loaded: false, msg: '', err: '', tab: 'items', q: '', sel: '', cat: 'paint', sw: null, swq: '', todosDone: false, pick: {} };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function norm(v){ return low(v).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

/* ── who (by role) ── */
function me(){ try { return W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null) || {}; } catch (e) { return {}; } }
function isAdmin(){ try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function roleOf(){ var u = me(), r = s(u.role); try { if (W.GCRoles && typeof W.GCRoles.roleOf === 'function') r = s(W.GCRoles.roleOf(u)) || r; } catch (e) {} return r; }
function who(){ var mk = false; try { mk = !!(W.__GC_AUTH__ && W.__GC_AUTH__.marketing && W.__GC_AUTH__.marketing()); } catch (e) {} var r = roleOf(); return { admin: isAdmin(), role: r, peopleRole: r, marketing: mk }; }
function canSee(){ return SP.canEdit(who()); }
function canApprove(){ return isAdmin(); }
function officeOrAdmin(){ return isAdmin() || /^office/i.test(roleOf()); }

/* ── the server ── */
function call(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer (' + r.status + ')' }; }); }, function(){ return { ok: false, error: 'Could not reach the server.' }; });
}
function load(){
  if (ST.loading || !canSee()) return Promise.resolve(null);
  ST.loading = true;
  return call({ op: 'state' }).then(function(j){
    ST.loading = false;
    if (j && j.ok) { ST.doc = j.doc || {}; ST.catalog = j.catalog || {}; ST.env = j.env || {}; ST.loaded = true; ST.err = ''; ix = null; decorate(); syncTodos(); }
    else ST.err = s(j && j.error) || 'Could not load supplier prices.';
    paint(); return j;
  });
}
function items(){ return (ST.doc && ST.doc.items) || {}; }
function prods(){ try { return arr(Array.isArray(W._gcAllProducts) ? W._gcAllProducts : (typeof W._gcGetProducts === 'function' ? W._gcGetProducts() : [])); } catch (e) { return []; } }

/* ── tags ── */
var ix = null;
function index(){
  if (ix) return ix; ix = {};
  var it = items();
  prods().forEach(function(p){ if (p && p.id && it[p.id]) { var t = tagFor(it[p.id], p); if (t) ix[norm(p.name)] = t; } });
  Object.keys(it).forEach(function(k){ var x = it[k]; if (x && x.name && !ix[norm(x.name)]) { var t = tagFor(x, null); if (t) ix[norm(x.name)] = t; } });
  return ix;
}
function dayOf(ms){ var d = new Date(Number(ms)); if (!isFinite(d)) return ''; return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function tagFor(item, p){
  var rc = p && p._priceDate && s(p._src) !== 'store' ? { price: parseFloat(p.cost) || 0, date: dayOf(p._priceDate) } : null;
  var e = SP.effective(item, rc && rc.price > 0 ? rc : null); if (!e) return null;
  return { text: e.tag, price: e.price, from: e.from, title: (e.from === 'receipt' ? 'Receipt price (newer than the store price)' : 'Store price ' + money(e.price) + ' — ' + e.tag) };
}
function tagHtml(t){ return '<span class="gc-sp-tag" data-sp-tag="' + esc(t.text) + '" title="' + esc(t.title) + '" style="display:inline-block;margin-left:6px;padding:0 5px;border-radius:4px;font-size:10px;font-weight:700;line-height:15px;white-space:nowrap;background:' + (t.from === 'receipt' ? '#ecfdf5;color:#047857;border:1px solid #a7f3d0' : '#fff7ed;color:#9a3412;border:1px solid #fed7aa') + '">' + esc(t.text) + '</span>'; }
function addTag(el, t){ if (!el || !t || el.querySelector('.gc-sp-tag')) return; el.insertAdjacentHTML('beforeend', tagHtml(t)); }
function cellText(el){ var c = el.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('.gc-sp-tag'), function(x){ x.remove(); }); return norm(c.textContent); }
function decorate(){
  if (!ST.loaded || !canSee()) return;
  var I = index(); if (!Object.keys(I).length) return;
  /* the builder's rate-book search */
  Array.prototype.forEach.call(D.querySelectorAll('#sbox .si'), function(si){
    var sp = si.querySelector('span'); if (!sp) return; var c = sp.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('span'), function(x){ x.remove(); });
    var t = I[norm(c.textContent)]; if (t) addTag(si.lastElementChild || si, t);
  });
  /* the Rate Book table + the Products table */
  Array.prototype.forEach.call(D.querySelectorAll('#rb-tbody tr, main table tbody tr'), function(tr){
    if (tr.querySelector('.gc-sp-tag')) return;
    var tds = tr.children; for (var i = 0; i < tds.length && i < 4; i++) { var t = I[cellText(tds[i])]; if (t) { addTag(tds[i], t); return; } }
  });
}

/* ── To-Do: supplier accounts (office / admin, by role) ── */
var OT = 'gc_office_tasks';
function syncTodos(){
  if (!officeOrAdmin() || !ST.doc) return 0;
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return 0; } catch (e) {}
  var users = arr(W._crm && W._crm.users); if (!users.length) return 0;
  var list = []; try { list = JSON.parse(localStorage.getItem(OT) || '[]'); } catch (e) { list = []; }
  var r = CH.accountTodos(list, ST.doc.accounts || {}, users, new Date().toISOString());
  ST.todosDone = true;
  if (!r.changed) return 0;
  try { localStorage.setItem(OT, JSON.stringify(r.list)); } catch (e) { return 0; }
  try { if (W._gcApplySync) W._gcApplySync(OT, r.list); } catch (e) {}
  try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); else if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow(OT, JSON.stringify(r.list)); } catch (e) {}
  try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {}
  return r.changed;
}

/* ── the panel ── */
var BTN = 'padding:6px 11px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1f2937;font-size:12px;font-weight:700;cursor:pointer';
var BTNG = 'padding:6px 12px;border-radius:8px;border:none;background:#1f7a3d;color:#fff;font-size:12px;font-weight:800;cursor:pointer';
var INP = 'border:1px solid #cbd5e1;border-radius:6px;padding:5px 8px;font-size:12px;min-width:0;box-sizing:border-box;max-width:100%';
function open(tab){ if (!canSee()) return; if (tab) ST.tab = tab; ST.msg = ''; build(); load(); }
function close(){ var o = D.getElementById('gc-sp-ov'); if (o) o.remove(); try { if (/^#storeprices/.test(W.location.hash)) history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} }
function build(){
  var ov = D.getElementById('gc-sp-ov');
  if (!ov) {
    ov = D.createElement('div'); ov.id = 'gc-sp-ov';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:1000001;display:flex;align-items:flex-start;justify-content:center;padding:12px;box-sizing:border-box;overflow:auto;font-family:system-ui,Arial,sans-serif';
    ov.innerHTML = '<div id="gc-sp-box" style="background:#fff;color:#1f2937;border-radius:12px;width:100%;max-width:980px;box-sizing:border-box;padding:16px;box-shadow:0 18px 60px rgba(0,0,0,.4);overflow-wrap:anywhere"></div>';
    ov.addEventListener('mousedown', function(e){ if (e.target === ov) close(); });
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onInput);
    D.body.appendChild(ov);
  }
  paint();
}
function tabsHtml(){
  var p = ST.doc && ST.doc.pending, n = p && p.status === 'waiting' ? arr(p.items).length : 0;
  var T = [['items', '🏬 Items'], ['choices', '🎨 Choices'], ['accounts', '🔑 Accounts']]; if (canApprove()) T.splice(1, 0, ['approvals', '✅ Approvals' + (n ? ' (' + n + ')' : '')]);
  return '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">' + T.map(function(t){ return '<button type="button" data-sp="tab" data-v="' + t[0] + '" style="' + BTN + (ST.tab === t[0] ? ';background:#fef3c7;border-color:#f59e0b' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
}
function paint(){
  var box = D.getElementById('gc-sp-box'); if (!box) return;
  var c = SP.CONFIG, act = D.activeElement, keep = act && act.id && box.contains(act) ? { id: act.id, a: act.selectionStart, b: act.selectionEnd } : null;
  var h = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><div style="font-size:17px;font-weight:800">🏬 Supplier prices</div>'
    + '<div style="font-size:11.5px;color:#475569;margin-top:3px">Public supplier pages, read on the 1st of each month (store context ' + esc(c.storeContext.label) + '). Every price shows its source + date. Changes over ' + Math.round(c.threshold * 100) + '% wait for an admin; a blocked page keeps the last price. Staff only.</div></div>'
    + '<button type="button" data-sp="close" style="' + BTN + ';white-space:nowrap;flex:0 0 auto;overflow-wrap:normal">Close</button></div>' + tabsHtml();
  if (ST.err) h += '<div style="color:#b91c1c;font-size:12px;margin:6px 0">' + esc(ST.err) + '</div>';
  if (ST.msg) h += '<div data-sp-msg style="color:#047857;font-size:12px;font-weight:700;margin:6px 0">' + esc(ST.msg) + '</div>';
  if (!ST.loaded) h += '<div style="font-size:12px;color:#64748b">Loading…</div>';
  else if (ST.tab === 'approvals' && canApprove()) h += approvalsHtml();
  else if (ST.tab === 'choices') h += choicesHtml();
  else if (ST.tab === 'accounts') h += accountsHtml();
  else h += itemsHtml();
  box.innerHTML = h;
  if (keep) { var el = D.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (e) {} } }
}
/* items tab */
function candidates(){
  var q = norm(ST.q), out = [], seen = {}, it = items();
  prods().forEach(function(p){ if (!p || !p.id || seen[p.id]) return; if (q && norm(p.name + ' ' + (p.sku || '')).indexOf(q) < 0) return; if (!q && !it[p.id]) return; seen[p.id] = 1; out.push({ id: s(p.id), name: s(p.name), cost: p.cost, unit: p.unit }); });
  Object.keys(it).forEach(function(k){ if (seen[k]) return; var x = it[k]; if (q && norm((x && x.name) + ' ' + k).indexOf(q) < 0) return; seen[k] = 1; out.push({ id: k, name: s(x && x.name) || k }); });
  return out.slice(0, 40);
}
function itemsHtml(){
  var h = '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="gc-sp-q" data-sp-in="q" placeholder="Search products (name or SKU)…" value="' + esc(ST.q) + '" style="' + INP + ';flex:1 1 220px"></div>';
  var L = candidates();
  h += '<div style="font-size:11px;color:#64748b;margin:6px 0">' + (ST.q ? L.length + ' match' + (L.length === 1 ? '' : 'es') : 'Items with a supplier link:') + '</div>';
  h += '<div style="display:flex;flex-direction:column;gap:4px;max-height:30vh;overflow:auto">' + (L.length ? L.map(function(p){
    var t = items()[p.id] ? tagFor(items()[p.id], prods().filter(function(x){ return x && s(x.id) === p.id; })[0]) : null;
    return '<button type="button" data-sp="sel" data-id="' + esc(p.id) + '" style="' + BTN + ';text-align:left;font-weight:600' + (ST.sel === p.id ? ';border-color:#1f7a3d;background:#f0fdf4' : '') + '">' + esc(p.name) + (p.cost != null ? ' <span style="color:#64748b;font-weight:400">' + money(p.cost) + (p.unit ? ' / ' + esc(p.unit) : '') + '</span>' : '') + (t ? tagHtml(t) : '') + '</button>';
  }).join('') : '<div style="font-size:12px;color:#64748b">' + (ST.q ? 'No product matches.' : 'No item has a supplier link yet — search a product and paste its Home Depot / Lowe’s link.') + '</div>') + '</div>';
  if (ST.sel) h += detailHtml(ST.sel);
  return h;
}
function srcRow(pid, src, it, name){
  var l = (it.links || {})[src.key] || {}, e = (it.prices || {})[src.key] || null, find = src.search ? src.search(name) : '';
  var price = e && e.price > 0 ? '<b>' + money(e.price) + '</b> ' + tagHtml({ text: SP.tag(src.key, e.date, e.url), from: 'store', title: src.kind === 'msrp' ? 'Manufacturer list price — not a buy price' : 'Store price' }) : '<span style="color:#64748b">no price yet</span>';
  var stx = SP.statusText(e), pend = e && e.pendingPrice ? ' <span style="color:#b45309">→ ' + money(e.pendingPrice) + ' waiting for approval</span>' : '';
  return '<div data-sp-src="' + src.key + '" style="display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;padding:6px 0;border-top:1px solid #eef2f7">'
    + '<div style="font-size:12px;font-weight:700;flex:1 1 120px;min-width:0">' + esc(src.label) + (src.kind === 'msrp' ? ' <span style="font-weight:400;color:#64748b">(MSRP)</span>' : src.kind === 'pro' ? ' <span style="font-weight:400;color:#64748b">(pro account)</span>' : '') + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0;flex:999 1 260px"><input data-sp-link="' + src.key + '" value="' + esc(l.url || '') + '" placeholder="' + esc(src.key === 'other' ? 'Any supplier product link (https://…)' : src.label + ' product link') + '" style="' + INP + ';flex:1 1 200px">'
    + (src.idLabel && src.key !== 'other' ? '<input data-sp-id="' + src.key + '" value="' + esc(l.id || '') + '" placeholder="' + esc(src.idLabel) + '" style="' + INP + ';flex:0 1 130px">' : '')
    + (find ? '<a href="' + esc(find) + '" target="_blank" rel="noopener noreferrer" data-sp-find="' + src.key + '" style="font-size:11.5px;color:#1f7a3d;font-weight:700;white-space:nowrap">Find at ' + esc(src.label) + ' ↗</a>' : '')
    + '<span style="font-size:12px">' + price + pend + (stx ? ' <span data-sp-status style="color:#b91c1c;font-size:11px">' + esc(stx) + '</span>' : '') + '</span></div></div>';
}
function detailHtml(pid){
  var it = items()[pid] || { links: {}, prices: {} }, p = prods().filter(function(x){ return x && s(x.id) === pid; })[0];
  var name = s(p && p.name) || s(it.name) || pid;
  var main = SP.SOURCES.filter(function(x){ return x.key === 'homedepot' || x.key === 'lowes'; });
  var more = SP.SOURCES.filter(function(x){ return x.kind !== 'catalog' && x.kind !== 'quote' && x.key !== 'homedepot' && x.key !== 'lowes'; });
  var q = (it.prices || {}).quote;
  return '<div id="gc-sp-detail" style="margin-top:10px;border:1px solid #e2e8f0;border-radius:10px;padding:10px">'
    + '<div style="font-weight:800;font-size:14px">' + esc(name) + '</div>'
    + '<div style="font-size:11px;color:#64748b;margin:2px 0 4px">Paste a product page link (or SKU / item #). Model # (matches the same fixture across suppliers): <input data-sp-model value="' + esc(it.model || '') + '" style="' + INP + ';width:130px"></div>'
    + main.map(function(src){ return srcRow(pid, src, it, name); }).join('')
    + '<details style="margin-top:4px"' + (more.some(function(x){ return (it.links || {})[x.key]; }) ? ' open' : '') + '><summary style="cursor:pointer;font-size:12px;font-weight:700;padding:6px 0">More suppliers (Floor &amp; Decor, Sherwin-Williams, Ferguson, ABC, GMS, L&amp;W, Lily Ann, lighting stores, Delta / Kohler / Moen MSRP, any link)</summary>'
    + more.map(function(src){ return srcRow(pid, src, it, name); }).join('') + '</details>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px"><button type="button" data-sp="save" style="' + BTNG + '">Save links</button><button type="button" data-sp="refresh" style="' + BTN + '">↻ Refresh now</button></div>'
    + '<div style="margin-top:10px;font-size:12px;font-weight:700">Shop quote (custom cabinets or any written quote — never estimated)</div>'
    + (q && q.price > 0 ? '<div style="font-size:12px">' + money(q.price) + ' ' + tagHtml({ text: SP.tag('quote', q.date, q.url), from: 'store', title: 'Quote from ' + s(q.url) }) + '</div>' : '')
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"><input data-sp-qshop placeholder="Shop name" style="' + INP + ';flex:1 1 140px"><input data-sp-qprice placeholder="Price" inputmode="decimal" style="' + INP + ';width:100px"><input data-sp-qdate type="date" style="' + INP + '"><button type="button" data-sp="quote" style="' + BTN + '">Save quote</button></div></div>';
}
/* approvals tab */
function approvalsHtml(){
  var p = ST.doc && ST.doc.pending;
  if (!p || p.status !== 'waiting' || !arr(p.items).length) return '<div style="font-size:12px;color:#64748b">Nothing is waiting. Changes of ' + Math.round(SP.CONFIG.threshold * 100) + '% or less were applied by themselves (see the log below).</div>' + logHtml();
  return '<div style="font-size:12px;color:#334155;margin-bottom:6px">These moved more than ' + Math.round(SP.CONFIG.threshold * 100) + '% (' + esc(p.month) + '). Untick any you do not want; the same card is in ✅ Approvals.</div>'
    + '<div style="display:flex;flex-direction:column;gap:4px">' + p.items.map(function(x){ var k = x.pid + '|' + x.src, on = ST.pick[k] != null ? ST.pick[k] : !x.skip;
      return '<label data-sp-pend="' + esc(k) + '" style="display:flex;gap:8px;align-items:center;font-size:12px;border-top:1px solid #eef2f7;padding:5px 0"><input type="checkbox" data-sp-pick="' + esc(k) + '"' + (on ? ' checked' : '') + '><span style="flex:1;min-width:0">' + esc(x.name || x.pid) + ' <span style="color:#64748b">' + esc((SP.source(x.src) || {}).label || x.src) + '</span></span><span style="white-space:nowrap">' + money(x.old) + ' → <b>' + money(x.nw) + '</b> <span style="color:' + (x.nw > x.old ? '#b45309' : '#047857') + '">' + esc(SP.pct(x.old, x.nw)) + '</span></span></label>'; }).join('') + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px"><button type="button" data-sp="approve-all" style="' + BTNG + '">Approve all</button><button type="button" data-sp="approve-picked" style="' + BTN + '">Approve ticked</button><button type="button" data-sp="keep" style="' + BTN + '">Keep old prices</button></div>' + logHtml();
}
function logHtml(){
  var L = arr(ST.doc && ST.doc.log).slice(0, 15); if (!L.length) return '';
  return '<div style="margin-top:12px;font-size:12px;font-weight:700">Price log</div><div style="font-size:11px;color:#475569">' + L.map(function(e){ return esc(e.day) + ' · ' + esc((items()[e.pid] || {}).name || e.pid) + ' · ' + esc(e.src) + ' · ' + esc(e.what) + (e.nw ? ' ' + (e.old ? money(e.old) + ' → ' : '') + money(e.nw) : '') + (e.why ? ' (' + esc(e.why) + ')' : ''); }).join('<br>') + '</div>';
}
/* choices tab */
function catalogNow(){ return CH.catalog(ST.catalog || {}); }
function choicesHtml(){
  var C = catalogNow(), V = CH.staff(C, ST.doc, ST.cat)[0] || { lines: [], kinds: [] };
  var h = '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><select data-sp-in="cat" style="' + INP + '">' + CH.CATEGORIES.map(function(c){ return '<option value="' + c.key + '"' + (c.key === ST.cat ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('') + '</select></div>';
  h += '<div style="margin-top:8px;padding:8px;border:1px dashed #cbd5e1;border-radius:8px"><div style="font-size:12px;font-weight:700">➕ Add from a link</div><div style="font-size:11px;color:#64748b">Paste any product page (Home Depot, Lowe’s, Floor &amp; Decor, Ferguson, Lamps Plus, Lumens, Delta, Kohler, Moen …). The CRM reads its name, picture, specs and price once, with the source + date.</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"><input data-sp-add-url placeholder="https://…" style="' + INP + ';flex:1 1 220px"><select data-sp-add-kind style="' + INP + '">' + V.kinds.map(function(k){ return '<option>' + esc(k) + '</option>'; }).join('') + '</select><select data-sp-add-tier style="' + INP + '"><option value="">Tier</option>' + CH.TIERS.map(function(t){ return '<option>' + t + '</option>'; }).join('') + '</select><button type="button" data-sp="addlink" style="' + BTNG + '">Add</button></div></div>';
  if (ST.cat === 'paint') h += '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><input data-sp-swnum placeholder="SW number, e.g. SW 7005" style="' + INP + ';width:170px"><button type="button" data-sp="sw" style="' + BTN + '">Look up</button><button type="button" data-sp="swlib" style="' + BTN + '">Sherwin-Williams color library</button></div>' + swHtml();
  if (!V.lines.length) h += '<div style="font-size:12px;color:#64748b;margin-top:8px">Nothing in ' + esc(V.label) + ' yet — add products from a link (every item is a real page; nothing is made up).</div>';
  V.lines.forEach(function(l){
    h += '<div data-sp-line="' + esc(l.id) + '" style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:6px"><div style="font-size:13px;font-weight:800">' + esc(l.maker) + ' — ' + esc(l.name) + ' <span style="font-weight:400;color:#64748b;font-size:11px">' + esc(l.kind) + (l.tier ? ' · ' + esc(l.tier) : '') + '</span>'
      + (l.url ? ' <a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1f7a3d">source ↗</a>' : '') + (canApprove() ? ' <button type="button" data-sp="archive" data-id="' + esc(l.id) + '" style="' + BTN + ';padding:2px 7px;font-size:10.5px">Archive</button>' : '') + '</div>';
    if (!l.options.length) h += '<div style="font-size:11px;color:#64748b">' + (l.custom ? 'Custom cabinets: enter the shop’s quote on the Items tab (never estimated).' : l.colorFile ? 'Open the color library above.' : 'Options: see the source link, or add from a link.') + '</div>';
    h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' + l.options.slice(0, 60).map(function(o){
      return '<span data-sp-opt="' + esc(o.id) + '" style="display:inline-flex;gap:5px;align-items:center;border:1px solid #e2e8f0;border-radius:6px;padding:3px 6px;font-size:11.5px;max-width:100%">' + (o.hex ? '<span style="width:12px;height:12px;border-radius:3px;border:1px solid #cbd5e1;background:' + esc(o.hex) + '"></span>' : '') + (o.image ? '<img src="' + esc(o.image) + '" alt="" loading="lazy" style="width:22px;height:22px;object-fit:cover;border-radius:3px">' : '') + esc(o.name)
        + (o.price ? tagHtml({ text: money(o.price.price) + ' ' + o.price.tag, from: 'store', title: 'Price ' + o.price.tag }) : ' <span style="color:#94a3b8;font-size:10.5px">' + esc(o.priceNeeded || 'price needed') + '</span>') + (o.msrp ? ' <span style="color:#64748b;font-size:10.5px">' + money(o.msrp.price) + ' ' + esc(o.msrp.tag) + '</span>' : '') + '</span>';
    }).join('') + '</div></div>';
  });
  if (canApprove()) h += '<div style="margin-top:12px;padding:8px;border:1px solid #e2e8f0;border-radius:8px"><div style="font-size:12px;font-weight:700">Admins: add a product line</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"><input data-sp-nl-maker placeholder="Maker" style="' + INP + ';width:120px"><input data-sp-nl-name placeholder="Line name" style="' + INP + ';flex:1 1 160px"><input data-sp-nl-url placeholder="Source link (https://…)" style="' + INP + ';flex:1 1 160px"><input data-sp-nl-opts placeholder="Colors / options, comma separated" style="' + INP + ';flex:1 1 200px"><button type="button" data-sp="newline" style="' + BTN + '">Add line</button></div></div>';
  return h;
}
function swHtml(){
  if (!ST.sw) return '';
  var q = norm(ST.swq), col = ST.catalog && ST.catalog.colors || {}, L = ST.sw.filter(function(c){ return !q || norm(c.name + ' ' + c.number).indexOf(q) >= 0; }).slice(0, 80);
  Object.keys(col).forEach(function(k){ var c = col[k]; if (c && (!q || norm(c.name + ' ' + c.number).indexOf(q) >= 0) && !L.some(function(x){ return low(x.name) === low(c.name); })) L.unshift(c); });
  return '<div style="margin-top:6px"><input id="gc-sp-swq" data-sp-in="swq" placeholder="Search ' + ST.sw.length + ' colors…" value="' + esc(ST.swq) + '" style="' + INP + ';width:220px"><div style="font-size:10.5px;color:#64748b;margin:3px 0">Names + hex: npm "sherwin-williams" (MIT). Look a number up to fill SW number + family from sherwin-williams.com.</div><div style="display:flex;flex-wrap:wrap;gap:5px">'
    + L.map(function(c){ var m = col[s(c.number)] || Object.keys(col).map(function(k){ return col[k]; }).filter(function(x){ return x && low(x.name) === low(c.name); })[0] || c; return '<span data-sp-sw="' + esc(m.name) + '" style="display:inline-flex;gap:4px;align-items:center;border:1px solid #e2e8f0;border-radius:6px;padding:2px 6px;font-size:11px"><span style="width:14px;height:14px;border-radius:3px;border:1px solid #cbd5e1;background:#' + esc(s(m.hex).replace('#', '')) + '"></span>' + esc(m.name) + (m.number ? ' <span style="color:#64748b">' + esc(m.number) + '</span>' : '') + (m.family ? ' <span style="color:#94a3b8">' + esc(m.family) + '</span>' : '') + '</span>'; }).join('') + '</div></div>';
}
/* accounts tab */
function accountsHtml(){
  var acc = (ST.doc && ST.doc.accounts) || {}, can = officeOrAdmin();
  return '<div style="font-size:12px;color:#334155;margin-bottom:6px">Accounts that unlock pro / trade prices. Sign up with a GrayCo company e-mail; no password is ever stored in the CRM. Office and admins see one To-Do per account still needed.</div>'
    + CH.SUPPLIER_ACCOUNTS.map(function(a){ var on = !!(acc[a.key] && acc[a.key].connected);
      return '<div data-sp-acct="' + a.key + '" style="border-top:1px solid #eef2f7;padding:7px 0;font-size:12px"><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between"><b>' + esc(a.supplier) + '</b>'
        + (a.needed ? '<span>' + (on ? '<span style="color:#047857;font-weight:700">✓ connected</span>' : '<span style="color:#b45309;font-weight:700">account needed</span>') + (can ? ' <button type="button" data-sp="acct" data-id="' + a.key + '" data-on="' + (on ? '0' : '1') + '" style="' + BTN + ';padding:3px 8px;font-size:11px">' + (on ? 'Mark not connected' : 'Mark connected') + '</button>' : '') + '</span>' : '<span style="color:#64748b">' + esc(a.note) + '</span>') + '</div>'
        + '<div style="color:#475569">' + esc(a.unlocks) + ' · <a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" style="color:#1f7a3d">sign-up page ↗</a>' + (a.env ? ' · server setting ' + esc(a.env) + (ST.env[a.key] ? ' (set)' : ' (not set)') : '') + '</div></div>'; }).join('');
}

/* ── actions ── */
function after(j, okMsg){ if (j && j.ok) { ST.msg = okMsg; ST.err = ''; return load(); } ST.err = s(j && j.error) || 'That did not work.'; ST.msg = ''; paint(); return null; }
function val(sel){ var el = D.querySelector('#gc-sp-box ' + sel); return el ? s(el.value) : ''; }
function onClick(ev){
  var b = ev.target.closest && ev.target.closest('[data-sp]'); if (!b) return;
  var a = b.getAttribute('data-sp'), id = b.getAttribute('data-id');
  if (a === 'close') return close();
  if (a === 'tab') { ST.tab = b.getAttribute('data-v'); ST.msg = ''; return paint(); }
  if (a === 'sel') { ST.sel = id; ST.msg = ''; return paint(); }
  if (a === 'save') {
    var links = {}; Array.prototype.forEach.call(D.querySelectorAll('#gc-sp-detail [data-sp-src]'), function(r){ var k = r.getAttribute('data-sp-src'), u = r.querySelector('[data-sp-link]'), i = r.querySelector('[data-sp-id]'); var it = items()[ST.sel] || {}; var had = it.links && it.links[k] && (it.links[k].url || it.links[k].id); var nu = u ? s(u.value) : '', ni = i ? s(i.value) : ''; if (nu || ni || had) links[k] = { url: nu, id: ni }; });
    var p = prods().filter(function(x){ return x && s(x.id) === ST.sel; })[0];
    b.disabled = true; return call({ op: 'links', pid: ST.sel, name: s(p && p.name) || s((items()[ST.sel] || {}).name), model: val('[data-sp-model]'), links: links }).then(function(j){ after(j, 'Links saved.'); });
  }
  if (a === 'refresh') { b.disabled = true; b.textContent = 'Reading…'; return call({ op: 'refresh', pid: ST.sel }).then(function(j){ after(j, j && j.ok ? 'Checked ' + j.checked + ' page' + (j.checked === 1 ? '' : 's') + ': ' + j.auto + ' updated, ' + j.review + ' waiting for approval, ' + j.failed + ' couldn’t refresh.' : ''); }); }
  if (a === 'quote') return call({ op: 'quote', pid: ST.sel, shop: val('[data-sp-qshop]'), price: val('[data-sp-qprice]'), date: val('[data-sp-qdate]') }).then(function(j){ after(j, 'Quote saved to the price log.'); });
  if (a === 'approve-all' || a === 'approve-picked' || a === 'keep') {
    var skip = []; if (a === 'approve-picked') Array.prototype.forEach.call(D.querySelectorAll('#gc-sp-box [data-sp-pick]'), function(c){ if (!c.checked) skip.push(c.getAttribute('data-sp-pick')); });
    b.disabled = true; return call({ op: 'decide', approve: a !== 'keep', skip: skip }).then(function(j){ ST.pick = {}; after(j, a === 'keep' ? 'Old prices kept.' : 'New prices used: ' + (j && j.used) + '.'); });
  }
  if (a === 'addlink') { b.disabled = true; b.textContent = 'Reading…'; return call({ op: 'addlink', url: val('[data-sp-add-url]'), cat: ST.cat, kind: val('[data-sp-add-kind]'), tier: val('[data-sp-add-tier]') }).then(function(j){ after(j, j && j.ok ? 'Added: ' + s(j.option && j.option.name) + (j.price ? ' — ' + money(j.price.price) + ' ' + j.price.tag : ' — price needed (' + s(j.status) + ')') : ''); }); }
  if (a === 'sw') return call({ op: 'sw', number: val('[data-sp-swnum]') }).then(function(j){ after(j, j && j.ok ? j.color.name + ' ' + j.color.number + ' #' + j.color.hex + (j.color.family ? ' · ' + j.color.family : '') : ''); });
  if (a === 'swlib') { if (ST.sw) { ST.sw = null; return paint(); } return W.fetch('choices-sw-colors.json', { cache: 'force-cache' }).then(function(r){ return r.json(); }).then(function(j){ ST.sw = arr(j && j.colors); paint(); }, function(){ ST.err = 'Could not open the color library.'; paint(); }); }
  if (a === 'archive') return call({ op: 'catalog', archive: id }).then(function(j){ after(j, 'Archived (it can be brought back).'); });
  if (a === 'newline') { var opts = val('[data-sp-nl-opts]').split(',').map(s).filter(Boolean).map(function(n){ return { name: n }; });
    return call({ op: 'catalog', line: { cat: ST.cat, kind: (CH.CATEGORIES.filter(function(c){ return c.key === ST.cat; })[0] || { kinds: [''] }).kinds[0], maker: val('[data-sp-nl-maker]'), name: val('[data-sp-nl-name]'), url: val('[data-sp-nl-url]'), options: opts } }).then(function(j){ after(j, 'Line added.'); }); }
  if (a === 'acct') return call({ op: 'account', key: id, connected: b.getAttribute('data-on') === '1' }).then(function(j){ after(j, 'Saved.'); });
}
function onChange(ev){ var t = ev.target; if (t.getAttribute('data-sp-in') === 'cat') { ST.cat = t.value; paint(); } if (t.hasAttribute('data-sp-pick')) ST.pick[t.getAttribute('data-sp-pick')] = t.checked; }
function onInput(ev){ var t = ev.target, k = t.getAttribute('data-sp-in'); if (k === 'q') { ST.q = t.value; paint(); } else if (k === 'swq') { ST.swq = t.value; paint(); } }

/* ── the Products button + the page hooks (DOM only) ── */
function productsBtn(){
  if (D.getElementById('gc-sp-btn')) return;
  var h1 = Array.prototype.filter.call(D.querySelectorAll('main h1'), function(h){ return /^Products\s*\(/.test(h.textContent); })[0]; if (!h1) return;
  var b = D.createElement('button'); b.id = 'gc-sp-btn'; b.type = 'button'; b.textContent = '🏬 Supplier prices'; b.style.cssText = BTN + ';margin-left:8px;vertical-align:middle';
  b.addEventListener('click', function(){ open('items'); });
  h1.insertAdjacentElement('afterend', b);
}
var pend = 0;
function onDom(){
  if (pend) return; pend = 1;
  (W.requestAnimationFrame || function(f){ return setTimeout(f, 50); })(function(){
    pend = 0;
    if (!canSee()) return;
    var want = !!(D.getElementById('sbox') || D.getElementById('rb-tbody') || D.getElementById('gc-sp-ov'));
    var onProducts = Array.prototype.some.call(D.querySelectorAll('main h1'), function(h){ return /^Products\s*\(/.test(h.textContent); });
    if (onProducts) productsBtn();
    var crmReady = !!(W._crm && arr(W._crm.users).length);
    if (!ST.loaded && !ST.loading && !ST.err && (want || onProducts || (officeOrAdmin() && crmReady))) load();
    else if (ST.loaded) { if (!ST.todosDone && crmReady) syncTodos(); decorate(); }
  });
}
function start(){
  try { new MutationObserver(onDom).observe(D.body, { childList: true, subtree: true }); } catch (e) {}
  W.addEventListener('hashchange', function(){ if (/^#storeprices/.test(W.location.hash)) open(canApprove() ? 'approvals' : 'items'); });
  if (/^#storeprices/.test(W.location.hash)) open(canApprove() ? 'approvals' : 'items');
  onDom();
}
W._gcStorePrices = { mark: '__GC_PATCH_STOREPRICES__', open: open, close: close, load: load, decorate: decorate, syncTodos: syncTodos, canSee: canSee, tagFor: tagFor, state: function(){ return ST; } };
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
