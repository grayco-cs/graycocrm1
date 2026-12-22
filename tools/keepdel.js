/* __GC_PATCH_KEEPDEL__ — owner rule "archive, never delete" (12/22, overnight button test: 🗑 on a document, customer, estimate, invoice, expense … took it off
   for good). What a person deletes is copied whole into the cloud first (gc_kept_YYYY_MM) and an admin puts it back: ⚙ Admin → 💾 Data → "Deleted records".
   Leads and jobs have their own (Recently deleted / Recover jobs). Nothing is sent, no timer calls the cloud by itself. Console: window._gcKeepDel.state() */
(function(){
'use strict';
var W = window, D = document; if (W._gcKeepDel) return;
var WAIT = [], SEEN = {}, TAP = 0, N = 0, T = null, ROWS = [];
var NAMES = { projectDocs: 'Document', customers: 'Customer', estimates: 'Estimate', invs: 'Invoice', expenses: 'Expense', cos: 'Change order', vendors: 'Sub / vendor', users: 'Team member', schedule: 'Schedule entry', gcAcctRegister: 'Transaction', bidLists: 'Bid', punch: 'Punch item', photos: 'Photo', logs: 'Daily log' };
var ALIAS = { invoices: 'invs', subs: 'vendors', changeOrders: 'cos' }, SKIP = { leads: 1, projects: 1 };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC KEEPDEL]', e && e.message || e); } catch (x) {} }
function who(m){ var u = arr((W._crm || {}).users).filter(function(x){ return x && s(x.email).toLowerCase() === s(m).toLowerCase(); })[0]; return s(u && u.name) || m; }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function me(){ try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function key(d){ return 'gc_kept_' + s(d).slice(0, 7).replace('-', '_'); }
function live(k){ var C = W._crm || {}; return k === 'projectDocs' ? arr(W._gcProjectDocs) : k === 'estimates' ? (arr(W._gcEstimatesState).length ? W._gcEstimatesState : arr(C.estimates)) : k === 'invs' ? (arr(C.invs).length ? C.invs : arr(C.invoices)) : arr(C[k]); }
function note(list, x){
  try {
    var k = ALIAS[s(list)] || s(list), id = s(x && typeof x === 'object' ? x.id : x); if (!k || !id || SKIP[k] || Date.now() - TAP > 15000 || N >= 200) return;
    if (k === 'vendors' && W._gcSubMerge && W._gcSubMerge.isMerged && W._gcSubMerge.isMerged(id)) return;   /* merged / archived: kept there already */
    var sk = k + ':' + id; if (SEEN[sk] && Date.now() - SEEN[sk] < 60000) return;
    var put = function(r){ if (!r || typeof r !== 'object' || (SEEN[sk] && Date.now() - SEEN[sk] < 60000)) return; SEEN[sk] = Date.now(); N++; var c; try { c = JSON.parse(JSON.stringify(r)); } catch (e) { return warn(e); }
      Object.keys(c).forEach(function(f){ if (typeof c[f] === 'string' && c[f].length > 1500000) c[f] = ''; });
      WAIT.push({ list: k, id: id, at: new Date().toISOString(), by: me(), rec: c }); clearTimeout(T); T = setTimeout(flush, 1200); };
    var r = (x && typeof x === 'object' && Object.keys(x).length > 2) ? x : live(k).filter(function(y){ return y && s(y.id) === id; })[0];
    if (r) put(r); else if (W.idbGet) [k].concat(k === 'invs' ? ['invoices'] : k === 'vendors' ? ['subs'] : []).forEach(function(q){ Promise.resolve(W.idbGet(q)).then(function(l){ put(arr(l).filter(function(y){ return y && s(y.id) === id; })[0]); }).catch(warn); });
  } catch (e) { warn(e); }
}
function merge(a, b){ var m = {}; arr(a).concat(arr(b)).forEach(function(e){ if (!e || !e.id) return; var k = e.list + ':' + e.id, o = m[k]; if (!o || s(e.back || e.at) >= s(o.back || o.at)) m[k] = e; }); return Object.keys(m).map(function(k){ return m[k]; }); }
function val(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return arr(v); }
function read(k){ return Promise.all([Promise.resolve(W.idbGet ? W.idbGet(k) : null).catch(function(){ return null; }), Promise.resolve(W._gcCloudGet ? W._gcCloudGet(k) : null).catch(function(){ return null; })]).then(function(v){ return merge(val(v[0]), val(v[1])); }); }
function save(k, rows){ return read(k).then(function(cur){ var all = merge(cur, rows); if (W.idbSet) W.idbSet(k, all); push(k, all); return all; }); }
function push(k, v){ try { W.__GC_MANUAL_SAVE__ = true; if (W._supaUpsertNow) W._supaUpsertNow(k, v); else if (W._supaUpsert) W._supaUpsert(k, v); } catch (e) { warn(e); } setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 2500); }
function flush(){ var q = WAIT; WAIT = []; if (!q.length) return; var by = {}; q.forEach(function(e){ (by[key(e.at)] = by[key(e.at)] || []).push(e); }); Object.keys(by).forEach(function(k){ save(k, by[k]).catch(function(e){ warn(e); WAIT = WAIT.concat(by[k]); }); }); }
function wrap(name, f){ var o = W[name]; if (typeof o !== 'function' || o.__gcKeep) return; var w = function(){ try { f.apply(null, arguments); } catch (e) { warn(e); } return o.apply(this, arguments); }; Object.keys(o).forEach(function(k){ w[k] = o[k]; }); w.__gcKeep = true; W[name] = w; }
function hook(){ wrap('_gcxDel', note); wrap('_gcTombstone', note); wrap('_gcTombstoneInv', function(id){ note('invs', id); }); wrap('_gcDeleteEstimate', function(id){ note('estimates', id); }); }
hook(); [1500, 6000, 15000].forEach(function(ms){ setTimeout(hook, ms); });
['pointerdown', 'click'].forEach(function(t){ D.addEventListener(t, function(e){ TAP = Date.now(); if (t === 'pointerdown') N = 0; var b = e.target && e.target.closest && e.target.closest('[data-kd]'); if (!b || t !== 'click') return; var a = b.getAttribute('data-kd'); if (a === 'x') { var o = D.getElementById('gc-kd'); if (o) o.remove(); } else { b.disabled = true; b.textContent = 'Putting back…'; back(a).then(paint, function(x){ warn(x); paint(); }); } }, true); });

/* ── ⚙ Admin → Data → Deleted records ── */
function months(){ var o = [], d = new Date(); for (var i = 0; i < 6; i++) { o.push(key(new Date(d.getFullYear(), d.getMonth() - i, 15).toISOString())); } return o; }
function load(){ return Promise.all(months().map(read)).then(function(l){ ROWS = [].concat.apply([], l).filter(function(e){ return e && e.rec && !e.back; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); return ROWS; }); }
function label(e){ var r = e.rec; return s(r.name || r.title || r.company || r.client || r.desc || r.invNum || r.num || r.po || r.vendor || r.id); }
function back(sig){
  if (!admin()) return Promise.resolve(false); var e = ROWS.filter(function(x){ return x.list + ':' + x.id === sig; })[0]; if (!e) return Promise.resolve(false);
  var at = new Date().toISOString(), rec = Object.assign({}, e.rec, { updatedAt: at }), k = e.list;
  var put = function(){
    ['invs', 'invoices', 'vendors', 'subs', 'cos', 'changeOrders', k].filter(function(q){ return (ALIAS[q] || q) === k; }).forEach(function(q){ try { W._gcClearTombstone(q, e.id); } catch (x) { warn(x); } });
    var add = function(l){ l = arr(l); return l.some(function(r){ return r && s(r.id) === e.id; }) ? l : l.concat([rec]); };
    return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(l){ var n = add(arr(l).length ? l : live(k)); if (W.idbSet) W.idbSet(k, n); push(k, n); var f = W.__gcListSetterOf && W.__gcListSetterOf(k); if (f) f(add); });
  };
  [3000, 8000, 15000, 40000].forEach(function(ms){ setTimeout(function(){ if (!live(k).some(function(r){ return r && s(r.id) === e.id; })) put(); }, ms); });   /* an older copy must not take it off again */
  return put().then(function(){ return save(key(e.at), [Object.assign({}, e, { back: at, backBy: me() })]); }).then(function(){ ROWS = ROWS.filter(function(x){ return x !== e; }); try { W._gcToast('↩ ' + label(e) + ' is back.'); } catch (x) {} return true; });
}
function paint(){ var b = D.querySelector('#gc-kd .kd-b'); if (!b) return; b.innerHTML = ROWS.length ? ROWS.slice(0, 300).map(function(e){ return '<div class="kd-r"><div><b>' + esc(label(e)).slice(0, 160) + '</b><small>' + esc(NAMES[e.list] || e.list) + ' · deleted ' + esc(new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (e.by ? ' by ' + esc(who(e.by)) : '') + '</small></div><button type="button" data-kd="' + esc(e.list + ':' + e.id) + '">↩ Put back</button></div>'; }).join('') : '<p>Nothing here. What someone deletes from now on shows here, whole, and can be put back.</p>'; }
W._gcOpenKeptDeletes = function(){
  if (!admin()) return; var o = D.getElementById('gc-kd'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-kd'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Deleted records');
  o.innerHTML = '<style>#gc-kd{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}#gc-kd .kd{background:#fff;color:#1f2937;border-radius:12px;width:min(640px,100%);max-height:86vh;display:flex;flex-direction:column}#gc-kd .kd-h{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid #e5e7eb;font-weight:700}#gc-kd .kd-b{overflow:auto;padding:4px 16px 16px}#gc-kd .kd-r{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f1f5f9}#gc-kd small{display:block;color:#64748b;margin-top:2px}#gc-kd button{cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#166534;border-radius:8px;padding:8px 12px;font-weight:600;white-space:nowrap}</style><div class="kd"><div class="kd-h"><span>Deleted records — last 6 months</span><button type="button" data-kd="x">Close</button></div><div class="kd-b"><p>Loading…</p></div></div>';
  D.body.appendChild(o); load().then(paint, function(e){ warn(e); paint(); });
};
W._gcKeepDel = { note: note, load: load, back: back, state: function(){ return { waiting: WAIT.length, rows: ROWS.length }; } };
})();
