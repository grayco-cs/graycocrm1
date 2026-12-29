/* leadjoin.js — patch LEADDUP, step 2 (owner 12/21: "it's either a duplicate or it's not"; the rule is in /dupes-core.js, 3b).

   1. LEADS JOINED BY MISTAKE. Until 12/29 two different bids of one contractor could be joined by itself (the second lead archived into the first).
      find() looks at every such join again with today's rule; the ones that are two different leads show Admins ONE line on the Leads page:
      "3 leads were joined by mistake. Look / Put them all back". Nothing is put back before an Admin presses; Undo takes it back.
        · the archived lead comes back whole (its copy was never changed), and the links that were moved go back to it;
        · the lead that was kept gets its own name, address, due date … back: from the join's own record (joins since 12/29), else from its
          Lead Inbox item. What nobody knows any more stays as it is and the list says so. Its notes, files and history are never thrown away.
      A join a person pressed is shown and has its own button; "Put them all back" leaves it alone.
   2. THE QUIET LINE on an open lead: "Maybe the same as …  [Join] [Not the same]" (Admins and the office). No card, no notice.
   No pop-up, no timer, nothing is sent to anyone, nothing is deleted. */
(function(root, make){
  var core = make(); if (typeof module === 'object' && module.exports) module.exports = core;
  if (root && !root._gcLeadJoin) { root._gcLeadJoin = core; core._page(root); }
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clone(v){ return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function eq(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
function blank(v){ return v == null || v === '' || (Array.isArray(v) && !v.length); }
function isObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
function ms(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
var WHO = { name: 'name', title: 'name', address: 'address', city: 'address', state: 'address', zip: 'address', bidDue: 'due date', bidNumber: 'bid number', gc: 'contractor', contact: 'contact', contactName: 'contact', phone: 'phone', email: 'e-mail', source: 'source', inboxId: '' };

/* the Lead Inbox item a lead was made from: its id is the lead's id (the lead's own inboxId may be the other one's since the join) */
function itemOf(l, items){ var k = s(l.id).replace(/^LEADIN-/, ''); return arr(items).filter(function(i){ return i && (s(i.id) === 'LI-' + k || s(i.id) === k || s(i.id) === s(l.id)); })[0] || null; }
function fromItem(it){
  if (!it) return {}; var c = it.contact || {}, a = [it.address, it.city, [it.state, it.zip].filter(Boolean).join(' ')].map(s).filter(Boolean).join(', ');
  return { name: s(it.title), title: s(it.title), address: a, city: s(it.city), state: s(it.state), zip: s(it.zip), bidDue: s(it.bidDue), bidNumber: s(it.bidNumber), gc: s(it.gc), contact: clone(c), contactName: s(c.name), phone: s(c.phone), email: s(c.email), source: s(it.source), inboxId: s(it.id) };
}
/* what the kept lead said before the join: { rec, set: { field: value }, lost: ['name', …] } */
function before(k, d, e, items){
  var was = e && isObj(e.was) ? e.was : null, own = fromItem(was ? null : itemOf(k, items)), set = {}, lost = {}, F = arr(e && e.fields).slice(); if (was) Object.keys(was).forEach(function(f){ if (F.indexOf(f) < 0) F.push(f); });
  F.forEach(function(f){
    if (/^(log|mergedFrom|updatedAt|savedAt|createdAt|id)$/.test(f)) return;
    var cur = k[f], dv = d[f], text = typeof cur === 'string' && typeof dv === 'string', list = Array.isArray(cur) || Array.isArray(dv);
    if (/^(notes|note)$/.test(f) && text) {   /* the other one's words were put under its own */
      if (was && (was[f] == null || eq(cur, dv))) { set[f] = was[f]; return; }
      var i = cur.lastIndexOf('\n' + s(dv)); if (s(dv) && i >= 0) set[f] = cur.slice(0, i) + cur.slice(i + 1 + s(dv).length); return;
    }
    if (list) { if (!was) return; var mine = arr(was[f]), theirs = arr(dv).map(function(x){ return JSON.stringify(x); }), own2 = mine.map(function(x){ return JSON.stringify(x); }); set[f] = was[f] == null && arr(cur).every(function(x){ return theirs.indexOf(JSON.stringify(x)) >= 0; }) ? null : arr(cur).filter(function(x){ var j = JSON.stringify(x); return own2.indexOf(j) >= 0 || theirs.indexOf(j) < 0; }); return; }
    if (isObj(cur) && isObj(dv)) { var src = was ? was[f] : own[f]; if (src === undefined) { if (WHO[f]) lost[WHO[f]] = 1; return; } var o = clone(cur), ch = false; Object.keys(dv).forEach(function(z){ if (eq(cur[z], dv[z]) && !eq((src || {})[z], dv[z])) { o[z] = src && src[z] !== undefined ? src[z] : ''; ch = true; } }); if (ch) set[f] = was && was[f] == null ? null : o; return; }
    if (!eq(cur, dv)) return;   /* somebody changed it since: theirs stays */
    if (was) { set[f] = was[f] === undefined ? null : was[f]; return; }
    if (own[f] !== undefined) { if (!eq(own[f], cur)) set[f] = own[f]; return; }
    if (WHO[f]) lost[WHO[f]] = 1;
  });
  return { rec: Object.assign({}, k, set), set: set, lost: Object.keys(lost).filter(Boolean) };
}
/* every join the rule now calls two leads, the newest first → [{ keepId, dupId, keep, dup, at, by, person, lost }] */
function find(leads, items, G){
  var by = {}, out = [], L = arr(leads); L.forEach(function(l){ if (l && l.id != null) by[s(l.id)] = l; });
  var J = L.filter(function(d){ return d && d.archived && d.dupMerged === true && s(d.mergedInto) && !d.deleted && !d._deleted; }); if (!J.length) return out;
  var sh = G.sharedOf(L.map(function(l){ return l; }));
  J.forEach(function(d){
    var k = by[s(d.mergedInto)]; if (!k) return;
    var e = arr(k.mergedFrom).filter(function(x){ return x && s(x.id) === s(d.id); }).slice(-1)[0] || null, b = before(k, d, e, items), nameLost = b.lost.indexOf('name') >= 0, v = G.leadPair(b.rec, d, sh);
    /* its own name is gone: another lead that went into it and is a different project shows that they were never one */
    var sure = v.v === 'two' || (nameLost && J.some(function(x){ return x !== d && s(x.mergedInto) === s(k.id) && G.leadPair(x, d, sh).v === 'two'; }));
    if (!sure) return;
    var person = !/duplicate guard/i.test(s(d.mergedBy)); if (e && /^approved:/.test(s(e.why))) person = true;
    out.push({ keepId: s(k.id), dupId: s(d.id), keep: nameLost ? '' : s(b.rec.name || b.rec.title), dup: s(d.name || d.title) || 'Lead', at: s(d.mergedAt), by: person ? s(d.mergedBy) || 'a person' : '', person: person, lost: b.lost });
  });
  out.forEach(function(r){ if (!r.keep) out.forEach(function(x){ if (x.keepId === r.keepId) x.keep = ''; }); });   /* the name it shows now is the other one's */
  return out.sort(function(x, y){ return ms(y.at) - ms(x.at); });
}
/* put back the joins of these rows, pure: lists { leads, projects, estimates } → { lists (only the changed ones), undo, n, lost } */
function putBack(lists, rows, items, o){
  var at = s(o && o.at) || new Date().toISOString(), who = s(o && o.by) || 'Admin', out = {}, undo = { at: at, before: {} }, n = 0, lost = 0;
  var cur = {}; ['leads', 'projects', 'estimates'].forEach(function(k){ cur[k] = arr(lists[k]).slice(); });
  var put = function(k, i, rec){ var id = s(rec.id), b = undo.before[k] = undo.before[k] || {}; if (!b[id]) b[id] = clone(cur[k][i]); cur[k][i] = rec; out[k] = cur[k]; };
  var at0 = function(k, id){ for (var i = 0; i < cur[k].length; i++) if (cur[k][i] && s(cur[k][i].id) === s(id)) return i; return -1; };
  rows.slice().sort(function(x, y){ return ms(y.at) - ms(x.at); }).forEach(function(r){
    var i = at0('leads', r.dupId), j = at0('leads', r.keepId); if (i < 0) return; var d = cur.leads[i]; if (!d.archived || s(d.mergedInto) !== s(r.keepId)) return;   /* put back already */
    var k = j >= 0 ? cur.leads[j] : null, e = k ? arr(k.mergedFrom).filter(function(x){ return x && s(x.id) === s(d.id); }).slice(-1)[0] : null, say = { at: at, by: who, what: '↩ Put back: joined with ' + r.keepId + ' by mistake, two leads again' };
    var no = function(l, id){ return arr(l.notDup).map(s).indexOf(s(id)) >= 0 ? arr(l.notDup) : arr(l.notDup).concat([s(id)]); };
    if (k) { var b = before(k, d, e, items); if (b.lost.length) lost++;
      put('leads', j, Object.assign({}, k, b.set, { mergedFrom: arr(k.mergedFrom).map(function(x){ return x && s(x.id) === s(d.id) ? Object.assign({}, x, { putBackAt: at, putBackBy: who }) : x; }), notDup: no(k, d.id), log: arr(k.log).concat([{ at: at, by: who, what: '↩ ' + s(d.name || d.title || d.id) + ' is its own lead again (it was joined by mistake)' }]).slice(-200), updatedAt: at, savedAt: at })); }
    put('leads', i, Object.assign({}, d, { archived: false, archivedAt: null, archivedBy: null, archivedWhy: null, mergedInto: null, mergedAt: null, mergedBy: null, dupMerged: false, notDup: no(d, r.keepId), log: arr(d.log).concat([say]).slice(-200), updatedAt: at, savedAt: at })); n++;
    ['projects', 'estimates'].forEach(function(lk){ cur[lk].forEach(function(p, z){
      if (!p || s(p.repointedFrom) !== s(d.id)) return; var c = null;
      if (s(p.leadId) === s(r.keepId)) { c = Object.assign({}, p, { leadId: s(d.id) }); }
      if (Array.isArray(p.leadIds) && p.leadIds.map(s).indexOf(s(r.keepId)) >= 0 && p.leadIds.map(s).indexOf(s(d.id)) < 0) { c = c || Object.assign({}, p); c.leadIds = p.leadIds.concat([s(d.id)]); }
      if (c) { c.repointedFrom = null; c.updatedAt = at; put(lk, z, c); }
    }); });
  });
  undo.after = {}; Object.keys(undo.before).forEach(function(k){ var A = undo.after[k] = {}; cur[k].forEach(function(x){ var b = x && undo.before[k][s(x.id)]; if (!b) return; var a = A[s(x.id)] = {}; Object.keys(x).forEach(function(f){ if (!eq(x[f], b[f])) a[f] = clone(x[f]); }); }); });
  return { lists: out, undo: undo, n: n, lost: lost };
}
/* back to what it was, field by field: only what the press changed, and only where nobody has changed it since.
   A field the press added is written empty (a field that is only missing would come back from another copy). */
function takeBack(lists, undo, o){
  var at = s(o && o.at) || new Date().toISOString(), out = {};
  Object.keys(undo.before).forEach(function(k){ out[k] = arr(lists[k]).map(function(r){
    var b = r && undo.before[k][s(r.id)], a = b && ((undo.after || {})[k] || {})[s(r.id)]; if (!b || !a) return r; var x = Object.assign({}, r);
    Object.keys(a).forEach(function(f){ if (/^(updatedAt|savedAt)$/.test(f)) return; if (eq(r[f] === undefined ? null : r[f], a[f])) x[f] = b[f] === undefined ? null : b[f]; });
    x.updatedAt = at; if ('savedAt' in x) x.savedAt = at; return x; }); });
  return out;
}
/* the open leads this one may be the same as (dupes-core: maybe) */
function maybe(l, leads, G){
  if (!l || !G || !G.live(l)) return []; var L = arr(leads), B = {}, sh = G.sharedOf(L); G._t.bucket('lead', l).forEach(function(k){ B[k] = 1; });
  return L.filter(function(x){ return x && x !== l && s(x.id) !== s(l.id) && G.live(x) && G._t.bucket('lead', x).some(function(k){ return B[k]; }) && G.compare('lead', l, x, { shared: sh }).maybe === true; })
    .map(function(x){ return { id: s(x.id), name: s(x.name || x.title) || 'Lead', why: G.leadPair(l, x, sh).why }; }).slice(0, 3);
}

/* ═════════ the page ═════════ */
function page(W){
  if (!W.document) return; var D = W.document, UI = { open: false, busy: false, say: '', items: null, asked: false }, UNDO = null, CACHE = { sig: '', rows: [] }, JOINED = {}, KEY = 'gc_leadjoin_undo';
  try { UNDO = JSON.parse(W.localStorage.getItem(KEY) || 'null'); if (UNDO && Date.now() - ms(UNDO.at) > 7 * 864e5) UNDO = null; } catch (e) {}
  function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function kit(){ return W._gcLeadsHubKit || null; }
  function admin(){ try { return !!(kit() && kit().isAdmin()); } catch (e) { return false; } }
  function office(){ try { return admin() || !!(W._gcBidMerge && W._gcBidMerge.can()); } catch (e) { return admin(); } }
  function me(){ try { return s(kit().me()) || 'Admin'; } catch (e) { return 'Admin'; } }
  function all(){ try { return kit().all(); } catch (e) { return arr((W._crm || {}).leads); } }
  function items(){ if (UI.items) return UI.items; try { return arr(W._gcLeadInbox._test.state().items); } catch (e) { return []; } }
  function rows(){
    var L = all(), J = L.filter(function(l){ return l && l.archived && l.dupMerged === true; }); if (!J.length || !W.GCDupes) return [];
    var ks = {}; J.forEach(function(d){ ks[s(d.mergedInto)] = 1; }); var sig = J.map(function(d){ return s(d.id) + s(d.updatedAt); }).join() + '|' + L.filter(function(l){ return l && ks[s(l.id)]; }).map(function(l){ return s(l.id) + s(l.updatedAt); }).join() + '|' + items().length;
    if (sig !== CACHE.sig) { CACHE.sig = sig; try { CACHE.rows = find(L, items(), W.GCDupes); } catch (e) { CACHE.rows = []; } } return CACHE.rows;
  }
  function day(v){ var t = ms(v); return t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; }
  function count(n){ return n + ' lead' + (n === 1 ? ' was' : 's were') + ' joined by mistake.'; }
  var BTN = 'type="button" style="min-height:40px;padding:8px 14px;border-radius:8px;font:700 14px Arial,sans-serif;cursor:pointer;', GREEN = BTN + 'border:1px solid #15803d;background:#15803d;color:#fff"', WHITE = BTN + 'border:1px solid #cbd5e1;background:#fff;color:#1f2937"';
  function inner(){
    var R = rows(), auto = R.filter(function(r){ return !r.person; }), dis = UI.busy ? ' disabled' : '', h = '';
    if (UI.say) h += '<div style="padding:4px 0">' + esc(UI.say) + (UNDO ? ' <button ' + WHITE + ' data-lj="undo"' + dis + '>Undo</button>' : '') + '</div>';
    if (!R.length) return h;
    h += '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b style="flex:1 1 220px">' + esc(auto.length ? count(auto.length) : R.length + ' joined lead' + (R.length === 1 ? ' looks' : 's look') + ' like two.') + '</b><button ' + WHITE + ' data-lj="look" aria-expanded="' + UI.open + '">' + (UI.open ? 'Close' : 'Look') + '</button>' + (auto.length ? '<button ' + GREEN + ' data-lj="all"' + dis + '>' + (auto.length === 1 ? 'Put it back' : 'Put them all back') + '</button>' : '') + '</div>';
    if (!UI.open) return h;
    h += '<div style="margin-top:8px;color:#4b5563">Each one below is a different project or address from the lead it was joined to. Putting it back opens it again as its own lead. Notes and files stay.</div>';
    h += R.map(function(r){ return '<div data-lj-row="' + esc(r.dupId) + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid #e5e7eb;padding:8px 0;margin-top:8px"><div style="flex:1 1 240px;min-width:0;overflow-wrap:anywhere"><b>' + esc(r.dup) + '</b> was joined to <b>' + esc(r.keep || 'a lead whose own name is gone') + '</b><div style="color:#4b5563;font-size:13px">' + esc([day(r.at), r.person ? 'joined by ' + r.by : 'joined by itself'].filter(Boolean).join(' · ')) + '</div>'
      + (r.lost.length ? '<div style="color:#92400e;font-size:13px">Cannot be restored on the other lead: its own ' + esc(r.lost.join(', ')) + '. Please type it in again.</div>' : '') + '</div><button ' + WHITE + ' data-lj="one" data-id="' + esc(r.dupId) + '"' + dis + '>Put back</button></div>'; }).join('');
    return h;
  }
  function line(){ if (!admin()) return ''; var h = inner(); return h ? '<div id="gc-leadjoin" data-gc-keep="1" style="background:#fff;border:1px solid #fcd34d;border-left:5px solid #f59e0b;border-radius:10px;padding:10px 12px;margin:8px 0;font:14px/1.45 Arial,sans-serif;color:#1f2937">' + h + '</div>' : ''; }
  function draw(){ var b = D.getElementById('gc-leadjoin'); if (b) { var h = inner(); if (h) b.innerHTML = h; else b.remove(); } else { try { W._gcLeadsHub.redraw(); } catch (e) {} } }
  /* every change goes through the page's own list setters */
  function write(k, recs){
    var by = {}; recs.forEach(function(r){ by[s(r.id)] = r; }); var mut = function(l){ return arr(l).map(function(x){ return x && by[s(x.id)] ? by[s(x.id)] : x; }); };
    if (k === 'leads') return Promise.resolve(kit().setLeads(mut));
    if (k === 'projects' && typeof W._setProjects === 'function') W._setProjects(mut); if (k === 'estimates' && typeof W._setEstimates === 'function') W._setEstimates(mut);
    return Promise.resolve(true);
  }
  function lists(){ var c = W._crm || {}; return { leads: all(), projects: arr(c.projects), estimates: arr(c.estimates) }; }
  function save(o, undo){ return Promise.all(Object.keys(o).map(function(k){ return write(k, o[k].filter(function(r){ return r && undo.before[k] && undo.before[k][s(r.id)]; })); })); }
  /* the kept lead's own name is in its Lead Inbox item: read the whole list once, on the press */
  function needItems(){
    var R = rows(); if (UI.asked || !R.some(function(r){ return r.lost.length; })) return Promise.resolve(); UI.asked = true;
    var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
    return Promise.resolve(f.call(W, '/.netlify/functions/bid-inbox?list=1', { method: 'GET', cache: 'no-store' })).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(j){ if (j && Array.isArray(j.items) && j.items.length) UI.items = j.items; }, function(){});
  }
  function keepUndo(u){ UNDO = u; try { if (u) W.localStorage.setItem(KEY, JSON.stringify(u)); else W.localStorage.removeItem(KEY); } catch (e) {} }
  function back(pick){
    if (!admin() || UI.busy) return Promise.resolve(null); UI.busy = true; UI.say = ''; draw();
    return needItems().then(function(){
      var R = rows().filter(pick), p = putBack(lists(), R, items(), { by: me() }); if (!p.n) { UI.busy = false; draw(); return p; }
      return save(p.lists, p.undo).then(function(){ keepUndo(p.undo); UI.busy = false; UI.say = p.n + ' lead' + (p.n === 1 ? ' is' : 's are') + ' back.' + (p.lost ? ' On ' + p.lost + ' other lead' + (p.lost === 1 ? '' : 's') + ' something could not be restored; the list said what.' : ''); if (!rows().length) UI.open = false; draw(); try { W._gcLeadsHub.redraw(); } catch (e) {} return p; });
    }).then(function(x){ return x; }, function(){ UI.busy = false; UI.say = 'It was not saved. Please press it again.'; draw(); return null; });
  }
  function undo(){
    if (!admin() || !UNDO || UI.busy) return Promise.resolve(false); UI.busy = true; draw(); var u = UNDO;
    return save(takeBack(lists(), u), u).then(function(){ keepUndo(null); UI.busy = false; UI.say = 'Undone: joined again as before.'; draw(); try { W._gcLeadsHub.redraw(); } catch (e) {} return true; }, function(){ UI.busy = false; draw(); return false; });
  }
  /* ── the quiet line on the lead ── */
  function quiet(l){
    if (!l || !office() || !W.GCDupes) return ''; var h = '';
    if (JOINED[s(l.id)]) h = '<div>Joined. <button ' + WHITE + ' data-lj="unjoin" data-a="' + esc(l.id) + '">Undo</button></div>';
    else { var M = []; try { M = maybe(l, all(), W.GCDupes); } catch (e) {} h = M.map(function(m){ return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:3px 0"><span style="flex:1 1 200px;min-width:0;overflow-wrap:anywhere">Maybe the same as <b>' + esc(m.name) + '</b> <span style="color:#6b7280">(' + esc(m.why) + ')</span></span><button ' + WHITE + ' data-lj="join" data-a="' + esc(l.id) + '" data-b="' + esc(m.id) + '">Join</button><button ' + WHITE + ' data-lj="not" data-a="' + esc(l.id) + '" data-b="' + esc(m.id) + '">Not the same</button></div>'; }).join(''); }
    return h ? '<div data-lj-quiet="' + esc(l.id) + '" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:6px 10px;margin:10px 16px 0;order:2;font:13.5px/1.4 Arial,sans-serif;color:#374151">' + h + '</div>' : '';
  }
  function reopen(id){ try { W._gcLeadsHub.redraw(); } catch (e) {} try { W._gcLeadsHub.open(id); } catch (e) {} }
  function get(id){ return all().filter(function(l){ return l && s(l.id) === s(id); })[0] || null; }
  function join(aId, bId){
    var G = W.GCDupes, a = get(aId), b = get(bId); if (!office() || !a || !b || !G.live(a) || !G.live(b)) return Promise.resolve(false);
    var k = G.keeperOf(a, b), m = G.merge('lead', k[0], k[1], { by: me(), why: 'joined by a person' }); if (!m.ok) return Promise.resolve(false);
    if (W._gcBidMerge && W._gcBidMerge.gcsOf && /contractor/.test(G.leadPair(a, b).why)) { try { var c = W._gcBidMerge.core, g = W._gcBidMerge.gcsOf(k[0]); W._gcBidMerge.gcsOf(k[1]).forEach(function(x){ g = c.addGc(g, x).gcs; }); if (m.kept.mergedFrom.slice(-1)[0].was && !('gcs' in m.kept.mergedFrom.slice(-1)[0].was)) m.kept.mergedFrom.slice(-1)[0].was.gcs = k[0].gcs === undefined ? null : k[0].gcs; m.kept.gcs = g; } catch (e) {} }   /* two contractors on one project: the lead lists both */
    return write('leads', [m.kept, m.archived]).then(function(){ var P = arr((W._crm || {}).projects), r = G.repoint({ projects: P }, 'lead', s(k[1].id), s(k[0].id)); if (r.lists.projects) return write('projects', r.lists.projects.filter(function(x, i){ return x !== P[i]; })); }).then(function(){ JOINED[s(k[0].id)] = { keepId: s(k[0].id), dupId: s(k[1].id), at: m.archived.mergedAt }; reopen(s(k[0].id)); return true; });
  }
  function unjoin(id){ var r = JOINED[s(id)]; if (!r) return Promise.resolve(false); var p = putBack(lists(), [r], items(), { by: me() }); delete JOINED[s(id)]; return save(p.lists, p.undo).then(function(){ reopen(id); return true; }); }
  function notSame(aId, bId){ if (!office()) return Promise.resolve(false); var at = new Date().toISOString(), f = function(l, id){ return Object.assign({}, l, { notDup: arr(l.notDup).concat([s(id)]), updatedAt: at }); }, a = get(aId), b = get(bId); if (!a || !b) return Promise.resolve(false); return write('leads', [f(a, bId), f(b, aId)]).then(function(){ reopen(aId); return true; }); }
  D.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-lj]') : null; if (!b || b.disabled) return; e.preventDefault(); e.stopPropagation(); var a = b.getAttribute('data-lj'), id = b.getAttribute('data-id');
    if (a === 'look') { UI.open = !UI.open; draw(); if (UI.open) needItems().then(draw); }
    else if (a === 'all') back(function(r){ return !r.person; }); else if (a === 'one') back(function(r){ return r.dupId === id; }); else if (a === 'undo') undo();
    else { b.disabled = true; if (a === 'join') join(b.getAttribute('data-a'), b.getAttribute('data-b')); else if (a === 'not') notSame(b.getAttribute('data-a'), b.getAttribute('data-b')); else if (a === 'unjoin') unjoin(b.getAttribute('data-a')); }
  }, true);
  Object.assign(W._gcLeadJoin, { line: function(){ try { return line(); } catch (e) { return ''; } }, quiet: function(l){ try { return quiet(l); } catch (e) { return ''; } }, rows: rows });
}
return { find: find, before: before, putBack: putBack, takeBack: takeBack, maybe: maybe, _page: page };
});
