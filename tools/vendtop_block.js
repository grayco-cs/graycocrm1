/* __GC_PATCH_VENDTOP__ — 📌 VENDORS: THE ONES WE USE COME FIRST (owner 12/23: "on vendors … what companies are shown before the More … by most
   clicked or most used"). One order for the Vendors page: the store links before ⋯ More stores, 🏪 Supplier profiles and the table.
   Order: 📌 pinned, then most used (expenses, supplier bills, material orders and POs with that vendor in the last 12 months + the taps on
   it on this device), ties A–Z. 📌 on each: an admin / the office pins it for everyone (gc_kv "gc_vendor_pins", newest change per vendor
   wins); anyone else for himself, on his device. The list never moves under a finger: taps count from the next look (30 s later).
   Reads the pins and POs when the Vendors page is drawn, at most every 10 minutes; no timer. */
(function(W){
'use strict';
if (W._gcVendTop) return;
var D = document, KEY = 'gc_vendor_pins', LP = 'gc_vend_pins_mine', LC = 'gc_vend_clicks', LS = 'gc_vend_pins_all', YEAR = 365 * 864e5;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function get(k){ try { var v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
function put(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
/* "Lowe's #0412", "LOWES" and "Lowe's Inc." are one vendor */
function key(n){ return low(n).replace(/[’'`.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(inc|llc|co|corp|company|the|of|store)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
function sameKey(a, b){ return a === b || a.indexOf(b + ' ') === 0 || b.indexOf(a + ' ') === 0; }
var pins = get(LS), mine = get(LP), clicks = get(LC), seen = Object.assign({}, clicks), lastSort = 0, loadedAt = 0, POS = [], IX = null, memo = {};
var A = { orders: [] };
function crm(){ return W._crm || {}; }
function office(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} try { return /^(admin|office)/i.test(s((W._gcMeUser && W._gcMeUser() || {}).role)); } catch (e) { return false; } }
function toast(t){ try { if (W._gcToast) W._gcToast(t); } catch (e) {} }
/* vendor → how many times it was really used in the last 12 months */
function index(){
  var c = crm(), inv = c.invoices || c.invs;
  if (IX && IX.e === c.expenses && IX.i === inv && IX.o === A.orders && IX.p === POS) return IX.m;
  var m = {}, from = Date.now() - YEAR;
  function add(n, d){ var k = key(n), t = Date.parse(s(d)); if (k.length < 2 || !(t >= from)) return; m[k] = (m[k] || 0) + 1; }
  arr(c.expenses).forEach(function(e){ if (e && !e.deleted && !e.archived && !/void|rejected|denied|cancell?ed/.test(low(e.status))) add(e.vendor || e.payee, e.date || e.createdAt); });
  arr(inv).forEach(function(b){ if (b && !b.deleted && low(b.type) === 'supplier' && !/void|rejected|cancell?ed/.test(low(b.status))) add(b.vendor || b.from || b.name, b.date || b.recvDate || b.createdAt); });
  arr(A.orders).forEach(function(o){ if (o && !o.deleted) add(o.supplier, o.at || o.createdAt); });
  arr(POS).forEach(function(o){ if (o && !o.deleted && !/void|cancell?ed|reject/.test(low(o.status))) add(o.supplier, o.at || o.createdAt || o.sentAt); });
  IX = { e: c.expenses, i: inv, o: A.orders, p: POS, m: m }; memo = {};
  return m;
}
function used(n){ var m = index(), k = key(n), t = 0; if (!k) return 0; if (memo[k] != null) return memo[k]; Object.keys(m).forEach(function(x){ if (sameKey(x, k)) t += m[x]; }); return (memo[k] = t); }
function score(n){ return used(n) + (+seen[key(n)] || 0); }
function pinned(n){ var k = key(n); return pins[k] && pins[k].on ? 'all' : mine[k] ? 'me' : ''; }
function sort(list, nameOf){
  var now = Date.now(); if (now - lastSort > 30000) seen = Object.assign({}, clicks); lastSort = now; load();
  return arr(list).map(function(x){ var n = s(nameOf ? nameOf(x) : x && x.name); return { x: x, n: n, p: pinned(n) ? 1 : 0, u: score(n) }; })
    .sort(function(a, b){ return b.p - a.p || b.u - a.u || a.n.localeCompare(b.n); }).map(function(o){ return o.x; });
}
function changed(){ try { W.dispatchEvent(new CustomEvent('gc-vendtop')); } catch (e) {} try { if (W._gcDP2 && W._gcDP2.mount) W._gcDP2.mount(); } catch (e) {} }
function base(){ try { return s(localStorage.getItem('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); } catch (e) { return ''; } }
function sbk(){ try { return s(localStorage.getItem('grayco_sb_key')); } catch (e) { return ''; } }
function kv(k){ return W.fetch(base() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(k) + '&select=value', { headers: { apikey: sbk() }, cache: 'no-store' }).then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(l){ if (!Array.isArray(l)) return undefined; var v = l[0] ? l[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }).catch(function(){ return undefined; }); }
function merge(a, b){ var o = Object.assign({}, a); Object.keys(b && typeof b === 'object' ? b : {}).forEach(function(k){ var x = b[k]; if (x && typeof x === 'object' && (!o[k] || s(x.at) >= s(o[k].at))) o[k] = x; }); return o; }
function load(){
  if (!sbk() || Date.now() - loadedAt < 600000) return; loadedAt = Date.now();
  /* apart: a PM's phone holds the PO list back while it opens (patch FIELDSIMPLE), the pins must not wait for it */
  kv(KEY).then(function(v){ if (v === undefined) { loadedAt = Date.now() - 540000; return; } var was = JSON.stringify(pins); if (v && typeof v === 'object') { pins = merge(pins, v); put(LS, pins); } if (JSON.stringify(pins) !== was) changed(); });
  kv('gc_supplier_pos').then(function(v){ if (Array.isArray(v) && v.length !== POS.length) { POS = v; changed(); } });
}
function toggle(n){
  var k = key(n), p = pinned(n); if (!k) return;
  if (!office()) {
    if (p === 'all') return toast('📌 The office pinned ' + s(n) + ' for everyone.');
    if (p) delete mine[k]; else mine[k] = 1; put(LP, mine); changed(); return toast(p ? s(n) + ' is no longer pinned.' : '📌 ' + s(n) + ' stays first for you on this device.');
  }
  var old = pins[k]; if (mine[k]) { delete mine[k]; put(LP, mine); }
  pins[k] = { on: p ? 0 : 1, name: s(n), at: new Date().toISOString(), by: s((W._gcMeUser && W._gcMeUser() || {}).name) }; put(LS, pins); changed();
  return kv(KEY).then(function(cur){
    if (cur === undefined) return false; pins = merge(cur || {}, pins);
    return W.fetch(base() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: sbk(), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KEY, value: pins, updated_at: new Date().toISOString() }) }).then(function(r){ return !!(r && r.ok); });
  }).catch(function(){ return false; }).then(function(ok){
    if (!ok) { if (old) pins[k] = old; else delete pins[k]; }
    put(LS, pins); if (!ok) changed(); toast(!ok ? 'The pin was not saved — try again.' : p ? s(n) + ' is no longer pinned.' : '📌 ' + s(n) + ' stays first for everyone.');
  });
}
function label(n){ var p = pinned(n); return p === 'all' ? 'Pinned first for everyone — tap to unpin' : p ? 'Pinned first for you — tap to unpin' : 'Keep ' + s(n) + ' first'; }
function props(n){ return { 'data-vt-pin': s(n), role: 'button', tabIndex: 0, 'aria-pressed': pinned(n) ? 'true' : 'false', 'aria-label': label(n), title: label(n) }; }   /* the glyph is drawn by the style: a vendor's text stays its name */
function pinHtml(n){ var e = function(v){ return s(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }, o = props(n); return '<span data-vt-pin="' + e(n) + '" role="button" tabindex="0" aria-pressed="' + o['aria-pressed'] + '" aria-label="' + e(o.title) + '" title="' + e(o.title) + '"></span>'; }
function hit(n){ var k = key(n); if (!k) return; clicks[k] = (+clicks[k] || 0) + 1; put(LC, clicks); }
function onPin(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('[data-vt-pin]') : null; if (!t || ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== ' ') return false; ev.preventDefault(); ev.stopPropagation(); toggle(t.getAttribute('data-vt-pin')); return true; }
W.addEventListener('click', function(ev){ if (onPin(ev)) return; var t = ev.target && ev.target.closest ? ev.target.closest('[data-vt]') : null; if (t) hit(t.getAttribute('data-vt')); }, true);
W.addEventListener('keydown', onPin, true);
var st = D.createElement('style'); st.id = 'gc-vendtop-css';
st.textContent = '[data-vt-pin]{display:inline-flex;align-items:center;justify-content:center;min-width:22px;min-height:22px;cursor:pointer;vertical-align:middle;flex:none}[data-vt-pin]:before{content:"📌";font-size:11px;line-height:1;opacity:.22;filter:grayscale(1)}[data-vt-pin]:hover:before,[data-vt-pin]:focus-visible:before{opacity:.7}[data-vt-pin][aria-pressed=true]:before{opacity:1;filter:none}'
  + '.dp2-v{position:relative}.dp2-v>[data-vt-pin]{position:absolute;top:2px;right:2px}.dp2-v>b{padding-right:20px}@media (max-width:640px){[data-vt-pin]{min-width:36px;min-height:36px}.dp2-v>b{padding-right:32px}}';
(D.head || D.documentElement).appendChild(st);
Object.assign(A, { sort: sort, used: used, score: score, pinned: pinned, toggle: toggle, props: props, pinHtml: pinHtml, hit: hit, key: key, load: function(){ loadedAt = 0; load(); } });
W._gcVendTop = A;
})(window);
