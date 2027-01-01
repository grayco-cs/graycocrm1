/* __GC_PATCH_KEEPDEL__ — owner rule "archive, never delete" (12/22, overnight button test: 🗑 on a document, customer, estimate, invoice, expense … took it off
   for good). What a person deletes is copied whole into the cloud first (gc_kept_YYYY_MM) and an admin puts it back: ⚙ Admin → 💾 Data → "Deleted records".
   patch DELLIST (owner 12/23: "if anything is auto deleted or manually deleted like a job … it stays in CRM for a month as got deleted and we can see what it is,
   why it did"): jobs and leads too, what the CRM's own clean-ups and merges take off (gc_kept_auto_YYYY_MM, once per record for the whole company), each with who and
   why; the office sees it as well; one list with search and Restore. Nothing here is ever removed by a clock. Nothing is sent, no timer calls the cloud by itself.
   Console: window._gcKeepDel.state() */
(function(){
'use strict';
var W = window, D = document; if (W._gcKeepDel) return;
var WAIT = [], SEEN = {}, TAP = 0, LAB = '', N = 0, NA = 0, MORE = 0, T = null, ROWS = [], Q = '', KIND = '', LABAT = 0;
var NAMES = { gc_photos: 'Photo', projects: 'Job', leads: 'Lead', timesheets: 'Time entry', projectPayments: 'Payment', candidates: 'Candidate', scopes: 'Scope', inspections: 'Inspection', warrs: 'Warranty', bidOpps: 'Bid', payrollRuns: 'Payroll run', gc_check_queue: 'Check', ccTrans: 'Card transaction', gc_card_charges: 'Card charge', ccCards: 'Card', gc_custom_docs: 'Document', projectDocs: 'Document', customers: 'Customer', estimates: 'Estimate', invs: 'Invoice', expenses: 'Expense', cos: 'Change order', vendors: 'Sub / vendor', users: 'Team member', schedule: 'Schedule entry', gcAcctRegister: 'Transaction', bidLists: 'Bid', punch: 'Punch item', photos: 'Photo', logs: 'Daily log' };
var ALIAS = { invoices: 'invs', subs: 'vendors', changeOrders: 'cos' };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function warn(e){ try { console.warn('[GC KEEPDEL]', e && e.message || e); } catch (x) {} }
function who(m){ var u = arr((W._crm || {}).users).filter(function(x){ return x && s(x.email).toLowerCase() === s(m).toLowerCase(); })[0]; return s(u && u.name) || m; }
function admin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function me(){ try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function office(){ if (admin()) return true; var m = me().toLowerCase(), u = arr((W._crm || {}).users).filter(function(x){ return x && m && s(x.email).toLowerCase() === m; })[0]; return /^office@/.test(m) || !!(u && u.active !== false && /office|bookkeep|accounting/i.test(s(u.role))); }
function key(d, auto){ return 'gc_kept_' + (auto ? 'auto_' : '') + s(d).slice(0, 7).replace('-', '_'); }
function keyOf(e){ return key(e.at, e.auto); }
/* why: the button the person pressed and the screen; with no such press, what kind of clean-up asked (the names of the calling functions) */
var DELISH = /🗑|delet|remov|discard|clear|void|merge|duplicate|take off|^(✕|×|✖|x|yes|ok)$/i;
function screen(){ var v = ''; try { v = s(W.localStorage.getItem('grayco_view')); } catch (e) {} return v ? ' on ' + v.charAt(0).toUpperCase() + v.slice(1) : ''; }
function stack(){ try { return s(new Error().stack).split('\n').slice(3, 18).map(function(l){ return (/at (?:async )?([\w.$]+) /.exec(l) || [])[1] || ''; }).join(' '); } catch (e) { return ''; } }
var MERGE = /merge|duplicate/i, CLEAN = /dup|dedupe|loser|junk|garbage|sweep|orphan/i;   /* a clean-up that runs just after a person's delete is still a clean-up */
function why(person, st){
  if (person) return DELISH.test(LAB) ? 'Pressed “' + LAB + '”' + screen() : 'Deleted' + screen();
  if (/dup|dedupe|merge|fold|twin|same|loser/i.test(st)) return 'Clean-up by the CRM: it was a double of another record';
  if (/import|restore|backup|applyFile/i.test(st)) return 'Taken off while a backup file was read in';
  if (/junk|garbage|sweep|orphan|stale|clean/i.test(st)) return 'Clean-up by the CRM';
  return 'Taken off by the CRM itself';
}
function live(k){ var C = W._crm || {}; return k === 'projectDocs' ? arr(W._gcProjectDocs) : k === 'estimates' ? (arr(W._gcEstimatesState).length ? W._gcEstimatesState : arr(C.estimates)) : k === 'invs' ? (arr(C.invs).length ? C.invs : arr(C.invoices)) : arr(C[k]); }
function note(list, x, person){
  try {
    var k = ALIAS[s(list)] || s(list), id = s(x && typeof x === 'object' ? x.id : x); if (!k || !id) return; var st = stack(); if (person !== true) person = Date.now() - TAP < 15000 && DELISH.test(LAB) && !(CLEAN.test(st) && !MERGE.test(LAB));
    if (person ? N >= 1000 : NA >= 1000) { MORE++; return; }
    if (k === 'vendors' && W._gcSubMerge && W._gcSubMerge.isMerged && W._gcSubMerge.isMerged(id)) return;   /* merged / archived: kept there already */
    var sk = k + ':' + id; if (SEEN[sk] && Date.now() - SEEN[sk] < 60000) return;
    var y0 = why(person, st), max = person ? 1500000 : 100000, put = function(r){ if (!r || typeof r !== 'object' || (SEEN[sk] && Date.now() - SEEN[sk] < 60000)) return; SEEN[sk] = Date.now(); if (person) N++; else NA++; var c; try { c = JSON.parse(JSON.stringify(r)); } catch (e) { return warn(e); }
      Object.keys(c).forEach(function(f){ if (typeof c[f] === 'string' && c[f].length > max) c[f] = ''; });
      var w = { list: k, id: id, at: new Date().toISOString(), by: me(), why: y0, rec: c }; if (!person) w.auto = 1; WAIT.push(w); clearTimeout(T); T = setTimeout(flush, 1200); };
    var r = (x && typeof x === 'object' && Object.keys(x).length > 2) ? x : live(k).filter(function(y){ return y && s(y.id) === id; })[0];
    if (r) put(r); else if (W.idbGet) [k].concat(k === 'invs' ? ['invoices'] : k === 'vendors' ? ['subs'] : []).forEach(function(q){ Promise.resolve(W.idbGet(q)).then(function(l){ put(arr(l).filter(function(y){ return y && s(y.id) === id; })[0]); }).catch(warn); });
  } catch (e) { warn(e); }
}
function merge(a, b){ var m = {}; arr(a).concat(arr(b)).forEach(function(e){ if (!e || !e.id) return; var k = e.list + ':' + e.id, o = m[k]; if (!o || s(e.back || e.at) >= s(o.back || o.at)) m[k] = e; }); return Object.keys(m).map(function(k){ return m[k]; }); }
function val(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return arr(v); }
function read(k){ return Promise.all([Promise.resolve(W.idbGet ? W.idbGet(k) : null).catch(function(){ return null; }), Promise.resolve(W._gcCloudGet ? W._gcCloudGet(k) : null).catch(function(){ return null; })]).then(function(v){ return merge(val(v[0]), val(v[1])); }); }
function save(k, rows){ return read(k).then(function(cur){
  if (/_auto_/.test(k)) { var had = {}; cur.forEach(function(e){ had[e.list + ':' + e.id] = 1; }); rows = rows.filter(function(e){ return e.back || !had[e.list + ':' + e.id]; }); if (!rows.length) return cur;   /* the same clean-up on every computer = one row, one save */
    return read(k.replace('auto_', '')).then(function(pl){ var P = byPerson(pl); rows = rows.filter(function(e){ return e.back || !P[e.list + ':' + e.id]; }); return rows.length ? put(cur) : cur; }); }
  function put(cur){ var all = merge(cur, rows); if (W.idbSet) W.idbSet(k, all); push(k, all); return all; }
  return put(cur); }); }
/* what a person deleted: another open computer takes the same record off its own screen a moment later — that echo is not a clean-up by the CRM */
function byPerson(l){ var P = {}; l.forEach(function(e){ if (e && !e.auto && !e.back) P[e.list + ':' + e.id] = 1; }); return P; }
var PT = null, AGAIN = 0;
function push(k, v){ try { W.__GC_MANUAL_SAVE__ = true; if (W._supaUpsertNow) W._supaUpsertNow(k, v); else if (W._supaUpsert) W._supaUpsert(k, v); } catch (e) { warn(e); } clearTimeout(PT); PT = setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 2500); }   /* (several one after another: until 2.5 s after the last) */
function flush(){ var q = WAIT; WAIT = []; if (!q.length) return; var by = {}; q.forEach(function(e){ (by[keyOf(e)] = by[keyOf(e)] || []).push(e); }); Object.keys(by).forEach(function(k){ save(k, by[k]).catch(function(e){ warn(e); WAIT = WAIT.concat(by[k]); }); }); }
function wrap(name, f){ var o = W[name]; if (typeof o !== 'function' || o.__gcKeep) return; var w = function(){ try { f.apply(null, arguments); } catch (e) { warn(e); } return o.apply(this, arguments); }; Object.keys(o).forEach(function(k){ w[k] = o[k]; }); w.__gcKeep = true; W[name] = w; }
function hook(){ wrap('_gcxDel', function(k, x){ note(k, x, true); }); wrap('_gcTombstoneMany', function(k, ids){ arr(ids).forEach(function(x){ note(k, x); }); }); wrap('_gcTombstoneProject', function(id){ note('projects', id); }); wrap('_gcDeleteProject', function(){ LAB = '🗑 Delete job'; }); wrap('_gcTombstone', note); wrap('_gcTombstoneInv', function(id){ note('invs', id); }); wrap('_gcDeleteEstimate', function(id){ note('estimates', id); }); }
hook(); [1500, 6000, 15000].forEach(function(ms){ setTimeout(hook, ms); });
['pointerdown', 'click'].forEach(function(t){ D.addEventListener(t, function(e){ TAP = Date.now(); if (t === 'pointerdown') N = 0;
  var l = e.target && e.target.closest && e.target.closest('button,a,[role=button]'), lt = l ? s(l.textContent) || s(l.title) : ''; if (l && lt.length < 60 && !(DELISH.test(LAB) && !DELISH.test(lt) && Date.now() - LABAT < 4000)) { LAB = lt.length > 2 ? lt : s(l.title || l.getAttribute('aria-label')) || lt; LABAT = Date.now(); }
  var b = e.target && e.target.closest && e.target.closest('[data-kd]'); if (!b || t !== 'click') return; var a = b.getAttribute('data-kd'); if (a === 'x') { var o = D.getElementById('gc-kd'); if (o) o.remove(); } else { b.disabled = true; b.textContent = 'Putting back…'; back(a).then(paint, function(x){ warn(x); paint(); }); } }, true); });

/* ── ⚙ Admin → Data → Recently deleted ── */
function months(){ var o = [], d = new Date(); for (var i = 0; i < 6; i++) { var m = new Date(d.getFullYear(), d.getMonth() - i, 15).toISOString(); o.push(key(m)); if (i < 3) o.push(key(m, 1)); } return o; }
/* leads deleted before this list held them (Leads → Recently deleted keeps its own copies) */
function oldLeads(){ return Promise.resolve(W._gcCloudGet ? W._gcCloudGet('gc_leads_deleted') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } var m = (v && v.leads) || {}; return Object.keys(m).filter(function(id){ var e = m[id]; return e && e.rec && !(e.restoredAt && s(e.restoredAt) >= s(e.deletedAt)); }).map(function(id){ var e = m[id]; return { list: 'leads', id: id, at: s(e.deletedAt), by: s(e.by), why: 'Deleted on Leads', rec: e.rec, ld: 1 }; }); }).catch(function(){ return []; }); }
/* patch MKTADDPHOTO: a photo taken off in GrayCo Photos stays in its own list, marked; the last 60 days show here and Restore takes the mark off */
function photosOff(){ var P = W._gcPhotos; if (!P || !P.removed) return []; try { return P.removed(60).map(function(r){ return { list: 'gc_photos', id: r.id, at: r.at, by: r.by, why: 'Deleted in GrayCo Photos', rec: { id: r.id, name: r.name, address: r.address }, ph: 1 }; }); } catch (e) { warn(e); return []; } }
function load(){ return Promise.all(months().map(read).concat([oldLeads(), photosOff()])).then(function(l){ var seen = {}, all = [].concat.apply([], l); all.forEach(function(e){ if (e && !e.ld) seen[e.list + ':' + e.id] = 1; }); var P = byPerson(all);
  ROWS = all.filter(function(e){ return e && e.rec && !e.back && !(e.auto && P[e.list + ':' + e.id]) && !(e.ld && seen[e.list + ':' + e.id]) && !(e.auto && live(e.list).some(function(r){ return r && s(r.id) === e.id; })); }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); return ROWS; }); }
function label(e){ var r = e.rec; return s(r.name || r.title || r.company || r.client || r.desc || r.invNum || r.num || r.po || r.vendor || r.id); }
function back(sig){
  if (!office()) return Promise.resolve(false); var e = ROWS.filter(function(x){ return x.list + ':' + x.id === sig; })[0]; if (!e) return Promise.resolve(false);
  if (e.ph) return Promise.resolve(W._gcPhotos.restore(e.id)).then(function(r){ if (!r) return false; ROWS = ROWS.filter(function(x){ return x !== e; }); try { W._gcToast('↩ ' + label(e) + ' is back.'); } catch (x) {} return true; });   /* MKTADDPHOTO */
  var at = new Date().toISOString(), rec = Object.assign({}, e.rec, { updatedAt: at }), k = e.list;
  var put = function(){
    ['invs', 'invoices', 'vendors', 'subs', 'cos', 'changeOrders', k].filter(function(q){ return (ALIAS[q] || q) === k; }).forEach(function(q){ try { W._gcClearTombstone(q, e.id); } catch (x) { warn(x); } });
    try { if (W._gcxRestored) W._gcxRestored(k, [e.id], true); } catch (x) { warn(x); }   /* a person's edit now: else the old-copy rule ("the cloud lost it, nobody edited it here") kept it from going up */
    var add = function(l){ l = arr(l); return l.some(function(r){ return r && s(r.id) === e.id; }) ? l : l.concat([rec]); };
    return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(l){ var n = add(arr(l).length ? l : live(k)); if (W.idbSet) W.idbSet(k, n); push(k, n); var f = W.__gcListSetterOf && W.__gcListSetterOf(k); if (f) f(add); });
  };
  /* a lead goes back by the Leads screen's own Restore (it also lifts the RoofScout mark) */
  if (k === 'leads' && W._gcLDEL && W._gcLDEL.restore) { var put0 = put; put = function(){ return Promise.resolve(W._gcLDEL.restore([e.id])).then(function(r){ return r && r.restored ? r : put0(); }, put0); }; }
  /* an older copy must not take it off again; and it counts as back only once the cloud has it too (looked at twice) */
  var is = function(l){ return arr(l).some(function(r){ return r && s(r.id) === e.id; }); };
  [3000, 8000, 15000, 40000].forEach(function(ms, i){ setTimeout(function(){ if (k === 'leads') return; if (!is(live(k))) { put(); return; }
    if (i % 2 && W._gcCloudGet) Promise.resolve(W._gcCloudGet(k)).then(function(v){ v = val(v); if (v.length && !is(v)) { AGAIN++; put(); } }).catch(warn); }, ms); });
  return put().then(function(){ return save(keyOf(e), [Object.assign({}, e, { back: at, backBy: me() })]); }).then(function(){ ROWS = ROWS.filter(function(x){ return x !== e; }); try { W._gcToast('↩ ' + label(e) + ' is back.'); } catch (x) {} return true; });
}
function shown(){ var q = Q.toLowerCase(); return ROWS.filter(function(e){ return (!KIND || (KIND === 'auto' ? !!e.auto : KIND === 'person' ? !e.auto : e.list === KIND)) && (!q || (label(e) + ' ' + s(NAMES[e.list]) + ' ' + who(e.by) + ' ' + s(e.why) + ' ' + ['address', 'client', 'autoPO', 'po', 'invNum', 'vendor', 'amt', 'amount'].map(function(f){ return s(e.rec[f]); }).join(' ')).toLowerCase().indexOf(q) >= 0); }); }
function paint(){
  var b = D.querySelector('#gc-kd .kd-b'), n = D.querySelector('#gc-kd .kd-n'), k = D.querySelector('#gc-kd select'); if (!b) return; var l = shown();
  if (k && !k.__f) { k.__f = 1; var ks = {}; ROWS.forEach(function(e){ ks[e.list] = 1; }); k.innerHTML = '<option value="">Everything</option><option value="person">Deleted by a person</option><option value="auto">Taken off by the CRM</option>' + Object.keys(ks).sort().map(function(x){ return '<option value="' + esc(x) + '">' + esc(NAMES[x] || x) + '</option>'; }).join(''); k.value = KIND; }
  if (n) n.textContent = l.length + (l.length === 1 ? ' record' : ' records') + (l.length > 300 ? ' — the newest 300 show, search for the rest' : '');
  b.innerHTML = l.length ? l.slice(0, 300).map(function(e){ var d = e.rec, x = [d.client, d.address, d.autoPO || d.po].map(s).filter(function(v){ return v && v !== label(e); }).slice(0, 2).join(' · ');
    return '<div class="kd-r"><div><b>' + esc(label(e)).slice(0, 160) + '</b>' + (x ? '<small>' + esc(x).slice(0, 160) + '</small>' : '') + '<small>' + esc(NAMES[e.list] || e.list) + ' · deleted ' + esc(new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (e.auto ? ' by the CRM' + (e.by ? ' (on ' + esc(who(e.by)) + '’s computer)' : '') : e.by ? ' by ' + esc(who(e.by)) : '') + '</small>' + (e.why ? '<small>Why: ' + esc(e.why).slice(0, 160) + '</small>' : '') + '</div><button type="button" data-kd="' + esc(e.list + ':' + e.id) + '">↩ Restore</button></div>'; }).join('') : '<p>Nothing here. What is deleted from now on shows here, whole, and can be put back.</p>';
}
W._gcOpenKeptDeletes = function(){
  if (!office()) return; Q = ''; KIND = ''; var o = D.getElementById('gc-kd'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-kd'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Recently deleted');
  o.innerHTML = '<style>#gc-kd{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}#gc-kd .kd{background:#fff;color:#1f2937;border-radius:12px;width:min(640px,100%);max-height:86vh;display:flex;flex-direction:column}#gc-kd .kd-h{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid #e5e7eb;font-weight:700}#gc-kd .kd-b{overflow:auto;padding:4px 16px 16px}#gc-kd .kd-r{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f1f5f9}#gc-kd small{display:block;color:#64748b;margin-top:2px}#gc-kd button{cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#166534;border-radius:8px;padding:8px 12px;font-weight:600;white-space:nowrap}#gc-kd .kd-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 16px;border-bottom:1px solid #f1f5f9}#gc-kd .kd-f input,#gc-kd .kd-f select{border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font-size:16px;background:#fff;color:#1f2937;min-width:0}#gc-kd .kd-f input{flex:1 1 180px}#gc-kd .kd-n{flex:1 1 100%;color:#64748b;font-size:13px}#gc-kd .kd-r>div{min-width:0;overflow-wrap:anywhere}</style><div class="kd"><div class="kd-h"><span>🗑 Recently deleted</span><button type="button" data-kd="x">Close</button></div><div class="kd-f"><input type="search" placeholder="Search name, address, who" aria-label="Search"><select aria-label="Kind"><option value="">Everything</option></select><span class="kd-n"></span></div><div class="kd-b"><p>Loading…</p></div></div>';
  D.body.appendChild(o); o.querySelector('input').addEventListener('input', function(e){ Q = s(e.target.value); paint(); }); o.querySelector('select').addEventListener('change', function(e){ KIND = e.target.value; paint(); });
  load().then(paint, function(e){ warn(e); paint(); });
};
W._gcKeepDel = { note: note, load: load, back: back, state: function(){ return { waiting: WAIT.length, rows: ROWS.length, tooMany: MORE, again: AGAIN }; } };
})();
