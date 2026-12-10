<script id="gc-patch-subgroups">
/* __GC_PATCH_SUBGROUPS__ — SUB GROUPS (owner 12/10, the ✉️ Invite subs picker: "I need different groups of subs I can all invite for something,
   like types of jobs. Different groups of invites. I have the stars for favourites, but I need groups, and to be able to create them too").
   - Named groups ("Commercial TI", "Roofing", "Tupelo area" …) in ONE shared company setting: gc_kv gc_sub_groups (class "staff" in
     __GC_SEC2__.cls and public.gc_kv_class — every staff member reads it; no SQL needed).
     { v: 1, groups: { <id>: { id, name, emoji, color, subs: [<sub key>], labels: { <sub key>: name }, createdBy, createdAt, updatedAt,
       updatedBy, rev, archived, archivedAt } } }. A sub key is the CRM sub's id (the record's own id) — a person at a company / a bid-site
     account with no CRM record: "e:<e-mail>". Archive, never purge (↩ Restore in ✏️ Groups).
   - ✉️ Invite subs (patch BIDINVITE2), next to ⭐ Add my Preferred group: "➕ <group> (n)" — one tap ticks every sub in it (already invited:
     never twice); tapping a ticked group again, or its ✕, unticks them. "➕ New group" (inline: a name, an optional emoji / colour, start
     with the ticked subs or empty) and "✏️ Groups" (rename, add / remove subs from the same list, archive / restore) — inline, no popups.
   - The sub's page (🧰 Overview, W._gcSub360): the groups it is in, as chips; an editor adds / removes it.
   - Who: an admin, the office, a PM / APM and an estimator create and edit groups (by ROLE — _gcRP.role() / profile, never a name);
     everyone who can open the picker uses them. Groups send nothing: the invites go only when the person posts / saves, as before.
   - Saving: read the cloud row first, merge per group by updatedAt (a newer copy kept here of a group the cloud lost is put back), apply
     the ONE change to that group, write with a compare-and-swap on the row's updated_at, read it back — two people editing different
     groups never wipe each other; a failed / empty read never writes (a stale or blank copy can never blank the setting).
   - No timers: the cloud is read when a picker / a sub's page opens (at most once a minute) and right before each save.
   Console: _gcSubGroups = { state(), load(force), list(), canEdit(), save(id, fn), keyOf(row), KEY } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_SUBGROUPS__) return; W.__GC_PATCH_SUBGROUPS__ = true;
var KEY = 'gc_sub_groups';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC SUBGROUPS]', e && e.message || e); } catch (x) {} }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function nowIso(){ return new Date().toISOString(); }
var EMOJI = ['', '🏢', '🏠', '🏗', '🔨', '🏚', '📍', '⚡', '🚿', '🎨', '🧱', '🌳'];
var COLORS = ['', '#0d9488', '#d97706', '#16a34a', '#e11d48', '#7c3aed', '#64748b'];

/* ── who ── */
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function myName(){ try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} return myEmail(); }
var EDIT_RX = /^(admin|owner|office.*|project\s*manager|pm|assistant\s*(pm|project\s*manager)|apm|estimator)$/i;
function canEdit(){
  var rs = [];
  try { if (W._gcRP && typeof W._gcRP.role === 'function') rs.push(s(W._gcRP.role())); } catch (e) {}
  try { if (W._gcRP && typeof W._gcRP.profile === 'function') rs.push(s(W._gcRP.profile())); } catch (e) {}
  try { if (typeof W._gcRole2Of === 'function' && W._gcMeNow) rs.push(s(W._gcRole2Of(W._gcMeNow))); } catch (e) {}   /* a 2nd role (patch APMLEADS) */
  if (!rs.filter(Boolean).length) {   /* no role profiles on this build: the sign-in's own role */
    try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
    try { rs.push(s(W._gcMeNow && W._gcMeNow.role)); } catch (e) {}
  }
  try { var va = W._gcRP && W._gcRP.viewAs ? s(W._gcRP.viewAs()) : ''; if (!va && typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  return rs.some(function(r){ return r && EDIT_RX.test(r); });
}

/* ── the cloud row ── */
function creds(){ var u = '', k = ''; try { u = s(localStorage.getItem('grayco_sb_url')); k = s(localStorage.getItem('grayco_sb_key')); } catch (e) {} return { u: (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: k }; }
function hdr(c, extra){ var h = { 'Content-Type': 'application/json' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; } return Object.assign(h, extra || {}); }
/* → { ok, exists, value, at } — ok false = the cloud did not answer (never written over) */
function readRow(){
  var c = creds();
  try {
    /* a signal: never answered from the page's shared-read copy (kept ~2 s) — the read before a save must be the cloud's row NOW */
    var sig = typeof AbortController === 'function' ? new AbortController().signal : undefined;
    return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(KEY) + '&select=value,updated_at', { headers: hdr(c), cache: 'no-store', signal: sig })
      .then(function(r){ if (!r || !r.ok) return { ok: false }; return r.json().then(function(rows){
        if (!Array.isArray(rows)) return { ok: false };
        if (!rows.length) return { ok: true, exists: false, value: null, at: '' };
        var v = rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return { ok: false }; } }
        return { ok: true, exists: true, value: v, at: s(rows[0].updated_at) };
      }); }).catch(function(){ return { ok: false }; });
  } catch (e) { return Promise.resolve({ ok: false }); }
}
/* compare-and-swap: true (written), 'conflict' (someone wrote in between — read again), false (not written) */
function writeRow(doc, base){
  var c = creds(), at = nowIso(), body;
  function rep(r){ if (!r) return false; if (!r.ok) return r.status === 409 ? 'conflict' : false;
    return r.text().then(function(t){ var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } return Array.isArray(j) && !j.length ? 'conflict' : true; }, function(){ return true; }); }
  function upsert(){ return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=merge-duplicates,return=representation' }), body: JSON.stringify({ key: KEY, value: doc, updated_at: at }), cache: 'no-store' }).then(rep, function(){ return false; }); }
  try {
    if (!base.exists) {
      body = JSON.stringify({ key: KEY, value: doc, updated_at: at });
      return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr(c, { Prefer: 'resolution=ignore-duplicates,return=representation' }), body: body, cache: 'no-store' }).then(rep, function(){ return false; });
    }
    var u = c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(KEY) + (base.at ? '&updated_at=eq.' + encodeURIComponent(base.at) : '');
    return W.fetch(u, { method: 'PATCH', headers: hdr(c, { Prefer: 'return=representation' }), body: JSON.stringify({ value: doc, updated_at: at }), cache: 'no-store' })
      .then(function(r){ if (r && !r.ok && r.status === 400) return upsert(); return rep(r); }, function(){ return false; });   /* 400: no updated_at to compare — a plain write, read back below */
  } catch (e) { return Promise.resolve(false); }
}
function normDoc(v){
  var d = { v: 1, groups: {} };
  if (v && typeof v === 'object' && !Array.isArray(v) && v.groups && typeof v.groups === 'object') {
    Object.keys(v.groups).forEach(function(id){ var g = v.groups[id]; if (g && typeof g === 'object' && s(g.id) === id && s(g.name)) d.groups[id] = normG(g); });
  }
  return d;
}
function normG(g){ return { id: s(g.id), name: s(g.name).slice(0, 60), emoji: s(g.emoji).slice(0, 8), color: /^#[0-9a-f]{6}$/i.test(s(g.color)) ? s(g.color) : '', subs: arr(g.subs).map(s).filter(Boolean),
  labels: g.labels && typeof g.labels === 'object' ? g.labels : {}, createdBy: s(g.createdBy), createdAt: s(g.createdAt), updatedAt: s(g.updatedAt), updatedBy: s(g.updatedBy), rev: s(g.rev), archived: !!g.archived, archivedAt: s(g.archivedAt) }; }
/* per group: the newer updatedAt wins; a group either side has is kept (nothing is ever dropped) */
function mergeDocs(a, b){
  var out = { v: 1, groups: {} };
  [a, b].forEach(function(d){ if (!d) return; Object.keys(d.groups).forEach(function(id){ var g = d.groups[id], o = out.groups[id]; if (!o || s(g.updatedAt) > s(o.updatedAt)) out.groups[id] = clone(g); }); });
  return out;
}
var ST = { doc: null, loaded: false, at: 0, err: '', loading: null, saving: 0 };
function load(force){
  if (ST.loading) return ST.loading;
  if (!force && ST.loaded && Date.now() - ST.at < 60000) return Promise.resolve(ST.doc);
  ST.loading = readRow().then(function(r){
    ST.loading = null;
    if (!r.ok) { ST.err = 'Could not load the groups'; repaintAll(); return ST.doc; }
    ST.err = ''; ST.doc = mergeDocs(ST.doc, normDoc(r.value)); ST.loaded = true; ST.at = Date.now(); repaintAll(); return ST.doc;
  }, function(e){ ST.loading = null; ST.err = 'Could not load the groups'; warn(e); repaintAll(); return ST.doc; });
  return ST.loading;
}
function rand(){ return Math.random().toString(36).slice(2, 8); }
/* the ONE change mut(group or null) → group, on the cloud's copy read right now; → { ok, msg, g } */
function save(gid, mut){
  var tries = 0;
  ST.saving++;
  function done(x){ ST.saving--; return x; }
  function once(){
    tries++;
    return readRow().then(function(r){
      if (!r.ok) return done({ ok: false, msg: 'Could not reach the cloud — nothing saved. Try again.' });
      var cloud = normDoc(r.value), had = ST.doc ? Object.keys(ST.doc.groups).length : 0;
      if (had && !Object.keys(cloud.groups).length) return done({ ok: false, msg: 'The cloud copy of the groups did not come back — nothing saved. Try again.' });   /* never write over a blank / stale answer */
      var doc = mergeDocs(cloud, ST.doc), prev = doc.groups[gid] ? clone(doc.groups[gid]) : null;
      var g = mut(prev ? clone(prev) : null);
      if (!g) return done({ ok: false, msg: 'Nothing to save.' });
      g = normG(g);
      var t = nowIso(); if (prev && t <= s(prev.updatedAt)) t = new Date(Date.parse(prev.updatedAt) + 1).toISOString();
      g.updatedAt = t; g.updatedBy = myName(); g.rev = rand() + rand();
      doc.groups[gid] = g;
      if (Object.keys(doc.groups).length < Object.keys(cloud.groups).length) return done({ ok: false, msg: 'Not saved (a group would have been lost).' });
      return writeRow(doc, r).then(function(w){
        if (w === 'conflict') { if (tries < 4) return once(); return done({ ok: false, msg: 'Someone else was saving the groups at the same moment — try again.' }); }
        if (!w) return done({ ok: false, msg: 'Not saved — the cloud did not take it. Try again.' });
        return readRow().then(function(v){
          if (v.ok) { var d2 = normDoc(v.value), mine = d2.groups[gid]; ST.doc = mergeDocs(ST.doc, d2); ST.loaded = true; ST.at = Date.now();
            if (!mine || mine.rev !== g.rev) { if (s(mine && mine.updatedAt) > g.updatedAt) return done({ ok: true, g: mine }); if (tries < 4) return once(); return done({ ok: false, msg: 'Someone else was saving the groups at the same moment — try again.' }); } }
          else ST.doc = mergeDocs(ST.doc, doc);
          return done({ ok: true, g: g });
        });
      });
    }).catch(function(e){ warn(e); return done({ ok: false, msg: 'Not saved — ' + s(e && e.message) }); });
  }
  return once();
}
function groups(all){ var d = ST.doc; if (!d) return []; return Object.keys(d.groups).map(function(k){ return d.groups[k]; }).filter(function(g){ return all || !g.archived; }).sort(function(a, b){ return a.name.localeCompare(b.name); }); }
function byId(id){ return ST.doc && ST.doc.groups[id] || null; }
function nameTaken(name, not){ var n = low(name); return groups().some(function(g){ return g.id !== not && low(g.name) === n; }); }

/* ── a picker row ↔ a group member ── */
function keyOf(x){ return x && x.crmId && !x.contactOf ? s(x.crmId) : 'e:' + low(x && x.email); }
function inG(g, x){ var k = keyOf(x); return g.subs.indexOf(k) >= 0; }
function rowsIn(GX, g){ return GX.list().filter(function(x){ return inG(g, x); }); }

/* ── CSS ── */
function css(){
  if (D.getElementById('gcsg-css')) return;
  var st = D.createElement('style'); st.id = 'gcsg-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gcsg-chips{display:contents}.gcsg-c{display:inline-flex;align-items:stretch;border:1px solid #99f6e4;background:#f0fdfa;border-radius:999px;overflow:hidden;max-width:100%}'
    + '.gcsg-c button{border:0;background:transparent;color:#115e59;padding:6px 12px;font:700 12.5px system-ui;cursor:pointer;min-height:34px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}'
    + '.gcsg-c.on{border-color:#059669;background:#ecfdf5}.gcsg-c.on button{color:#065f46}.gcsg-c button.x{padding:6px 10px 6px 4px;font-weight:800;color:#065f46}.gcsg-c button[disabled]{opacity:.5;cursor:default}'
    + '.gcsg-b{border:1px dashed #0d9488;background:#fff;color:#115e59;border-radius:999px;padding:6px 12px;font:700 12.5px system-ui;cursor:pointer;min-height:34px}.gcsg-b.on{background:#f0fdfa;border-style:solid}'
    + '.gcsg-p{border:1px solid #99f6e4;background:#fff;border-radius:10px;padding:10px;margin-top:8px}.gcsg-p h4{margin:0 0 6px;font:800 13px system-ui;color:#115e59}'
    + '.gcsg-p input[type=text],.gcsg-p input[type=search]{box-sizing:border-box;border:1px solid #d6d1e6;border-radius:8px;padding:7px 10px;font:inherit;min-height:38px;width:100%;max-width:420px}'
    + '.gcsg-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}.gcsg-e{border:1px solid #e2e8f0;background:#fff;border-radius:8px;min-width:34px;min-height:34px;font-size:16px;cursor:pointer;padding:0 6px}'
    + '.gcsg-e.on{border-color:#0d9488;background:#f0fdfa;box-shadow:0 0 0 2px #99f6e4}.gcsg-dot{width:26px;height:26px;border-radius:999px;border:2px solid #fff;box-shadow:0 0 0 1px #cbd5e1;cursor:pointer;padding:0}'
    + '.gcsg-dot.on{box-shadow:0 0 0 2px #0f766e}.gcsg-go{border:1px solid #0f766e;background:#0d9488;color:#fff;border-radius:8px;padding:7px 14px;font:800 13px system-ui;cursor:pointer;min-height:36px}.gcsg-go[disabled]{opacity:.5;cursor:default}'
    + '.gcsg-no{border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:7px 12px;font:700 13px system-ui;cursor:pointer;min-height:36px}.gcsg-warn{border-color:#e11d48;color:#9f1239}'
    + '.gcsg-l{border:1px solid #eef2f7;border-radius:8px;margin-top:6px}.gcsg-li{display:flex;gap:8px;align-items:center;padding:6px 8px;border-bottom:1px solid #f1f5f9;flex-wrap:wrap}.gcsg-li:last-child{border-bottom:0}.gcsg-li b{flex:1;min-width:120px;overflow-wrap:anywhere}'
    + '.gcsg-m{display:inline-flex;align-items:center;gap:4px;border:1px solid #d6d1e6;background:#fff;border-radius:999px;padding:3px 4px 3px 10px;font:600 12.5px system-ui;max-width:100%}.gcsg-m span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.gcsg-m button{border:0;background:#f1f5f9;border-radius:999px;width:24px;height:24px;cursor:pointer;font-weight:800;color:#475569}.gcsg-hits button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f4f2fa;background:#fff;padding:8px 10px;cursor:pointer;font:inherit}'
    + '.gcsg-hits button:hover{background:#f0fdfa}.gcsg-hits{border:1px solid #eeeaf6;border-radius:8px;max-height:220px;overflow:auto;margin-top:4px}.gcsg-mut{color:#6b6787;font-size:12px}.gcsg-msg{margin-top:6px;font:600 12.5px system-ui}'
    + '.gcsg-rec{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 10px}.gcsg-rec .lbl{font:800 11px system-ui;text-transform:uppercase;letter-spacing:.04em;color:#6b6787;margin-right:2px}'
    + '.gcsg-rc{border:1px solid #99f6e4;background:#f0fdfa;color:#115e59;border-radius:999px;padding:4px 10px;font:700 12px system-ui;min-height:30px;cursor:pointer}.gcsg-rc.off{border-style:dashed;background:#fff;color:#475569}.gcsg-rc[disabled]{cursor:default}';
  (D.head || D.documentElement).appendChild(st);
}
function tint(g){ return g.color ? ' style="border-color:' + g.color + ';box-shadow:inset 3px 0 0 ' + g.color + '"' : ''; }
function gName(g){ return (g.emoji ? g.emoji + ' ' : '') + g.name; }

/* ── the picker (patch BIDINVITE2 calls these; GX = { I, list(), add(e), draw(), label(x), tradesOf(x) }) ── */
var LIVE = [];
function sgOf(GX){ if (!GX.sg) GX.sg = { mode: '', name: '', emo: '', col: '', from: true, edit: '', q: '', msg: '', bad: false, arch: '', busy: false }; return GX.sg; }
function wire(el, GX){
  css(); sgOf(GX);
  if (LIVE.indexOf(GX) < 0) LIVE.push(GX);
  if (!el.__gcsg) { el.__gcsg = 1; el.addEventListener('keydown', function(ev){ onKey(ev, GX); }); }
  load();
}
function ticked(GX){ var I = GX.I; return GX.list().filter(function(x){ return !x.invited && I.on[x.email] && I.pick[x.email]; }); }
function chips(GX){
  css(); var sg = sgOf(GX), I = GX.I, h = '<span class="gcsg-chips" data-sg-chips>';
  if (!ST.loaded) h += ST.err ? '<button type="button" class="gcsg-b" data-sg="reload" title="' + esc(ST.err) + '">↻ Groups</button>' : '';
  else {
    groups().forEach(function(g){
      var L = rowsIn(GX, g), can = L.filter(function(x){ return !x.invited; }), on = can.length > 0 && can.every(function(x){ return I.on[x.email] && I.pick[x.email]; });
      h += '<span class="gcsg-c' + (on ? ' on' : '') + '" data-sg-group="' + esc(g.id) + '"' + tint(g) + '><button type="button" data-sg="tog" data-g="' + esc(g.id) + '"' + (can.length ? '' : ' disabled')
        + ' title="' + esc(on ? 'Untick the ' + can.length + ' subs in ' + g.name : can.length ? 'Tick the ' + can.length + ' subs in ' + g.name + (L.length > can.length ? ' (' + (L.length - can.length) + ' already invited)' : '') : 'Nobody in this group can be invited here') + '">'
        + (on ? '✓ ' : '➕ ') + esc(gName(g)) + ' (' + L.length + ')</button>' + (on ? '<button type="button" class="x" data-sg="off" data-g="' + esc(g.id) + '" aria-label="Untick ' + esc(g.name) + '">✕</button>' : '') + '</span>';
    });
    if (canEdit()) h += '<button type="button" class="gcsg-b' + (sg.mode === 'new' ? ' on' : '') + '" data-sg="new">➕ New group</button>'
      + (groups(true).length ? '<button type="button" class="gcsg-b' + (sg.mode === 'edit' ? ' on' : '') + '" data-sg="edit">✏️ Groups</button>' : '');
  }
  return h + '</span>';
}
function emoRow(sel, act){ return '<div class="gcsg-row" role="group" aria-label="Emoji">' + EMOJI.map(function(e){ return '<button type="button" class="gcsg-e' + (sel === e ? ' on' : '') + '" data-sg="' + act + '" data-v="' + esc(e) + '" aria-label="' + (e ? 'Emoji ' + e : 'No emoji') + '">' + (e || '–') + '</button>'; }).join('') + '</div>'; }
function colRow(sel, act){ return '<div class="gcsg-row" role="group" aria-label="Colour">' + COLORS.map(function(c){ return '<button type="button" class="gcsg-dot' + (sel === c ? ' on' : '') + '" data-sg="' + act + '" data-v="' + c + '" aria-label="' + (c ? 'Colour ' + c : 'No colour') + '" style="background:' + (c || '#fff') + '"></button>'; }).join('') + '</div>'; }
function msgHtml(sg){ return sg.msg ? '<div class="gcsg-msg" role="status" data-sg-msg style="color:' + (sg.bad ? '#b91c1c' : '#166534') + '">' + esc(sg.msg) + '</div>' : ''; }
function memberLabel(GX, g, k){ var x = GX.list().filter(function(y){ return keyOf(y) === k; })[0]; if (x) return GX.label(x) + (GX.tradesOf(x).length ? ' · ' + GX.tradesOf(x).slice(0, 2).join(', ') : ''); return s(g.labels[k]) || k.replace(/^e:/, ''); }
function panel(GX){
  var sg = sgOf(GX), h = '<div data-sg-panel>';
  if (sg.mode === 'new' && canEdit()) {
    var n = ticked(GX).length;
    h += '<div class="gcsg-p" data-sg-new><h4>➕ New group</h4><input type="text" data-sg-name maxlength="60" placeholder="Group name — e.g. Commercial TI, Roofing, Tupelo area" aria-label="New group name" value="' + esc(sg.name) + '">'
      + emoRow(sg.emo, 'nemo') + colRow(sg.col, 'ncol')
      + '<label class="gcsg-row" style="font:600 12.5px system-ui"><input type="checkbox" data-sg-from' + (sg.from && n ? ' checked' : '') + (n ? '' : ' disabled') + '> Start with the ' + n + ' ticked sub' + (n === 1 ? '' : 's') + (n ? '' : ' (tick some first, or start it empty)') + '</label>'
      + '<div class="gcsg-row"><button type="button" class="gcsg-go" data-sg="create"' + (sg.busy ? ' disabled' : '') + '>Create group</button><button type="button" class="gcsg-no" data-sg="close">Cancel</button></div>' + msgHtml(sg) + '</div>';
  } else if (sg.mode === 'edit' && canEdit()) {
    var g = sg.edit && byId(sg.edit);
    h += '<div class="gcsg-p" data-sg-editor>';
    if (!g) {
      h += '<h4>✏️ Groups</h4><div class="gcsg-l">' + (groups().length ? groups().map(function(x){ return '<div class="gcsg-li" data-sg-item="' + esc(x.id) + '"><b>' + esc(gName(x)) + '</b><span class="gcsg-mut">' + x.subs.length + ' sub' + (x.subs.length === 1 ? '' : 's') + '</span><button type="button" class="gcsg-no" data-sg="open" data-g="' + esc(x.id) + '">Edit</button></div>'; }).join('') : '<div class="gcsg-li gcsg-mut">No groups yet — ➕ New group.</div>') + '</div>';
      var gone = groups(true).filter(function(x){ return x.archived; });
      if (gone.length) h += '<div class="gcsg-mut" style="margin-top:8px">Archived (' + gone.length + ') — kept, never deleted</div><div class="gcsg-l">' + gone.map(function(x){ return '<div class="gcsg-li" data-sg-archived="' + esc(x.id) + '"><b>' + esc(gName(x)) + '</b><span class="gcsg-mut">' + x.subs.length + ' subs</span><button type="button" class="gcsg-no" data-sg="restore" data-g="' + esc(x.id) + '"' + (sg.busy ? ' disabled' : '') + '>↩ Restore</button></div>'; }).join('') + '</div>';
      h += '<div class="gcsg-row"><button type="button" class="gcsg-no" data-sg="close">Done</button></div>';
    } else {
      if (sg.name == null) sg.name = g.name;
      h += '<h4>✏️ ' + esc(gName(g)) + '</h4><div class="gcsg-row"><input type="text" data-sg-rn maxlength="60" aria-label="Group name" value="' + esc(sg.name) + '"></div>' + emoRow(sg.emo, 'eemo') + colRow(sg.col, 'ecol')
        + '<div class="gcsg-row"><button type="button" class="gcsg-go" data-sg="ren"' + (sg.busy ? ' disabled' : '') + '>Save name</button></div>'
        + '<div class="gcsg-mut" style="margin-top:10px">In this group (' + g.subs.length + ')</div><div class="gcsg-row" data-sg-members>' + (g.subs.length ? g.subs.map(function(k){ return '<span class="gcsg-m" data-sg-member="' + esc(k) + '"><span>' + esc(memberLabel(GX, g, k)) + '</span><button type="button" data-sg="rm" data-k="' + esc(k) + '" aria-label="Take out of the group"' + (sg.busy ? ' disabled' : '') + '>✕</button></span>'; }).join('') : '<span class="gcsg-mut">Nobody yet — search below.</span>') + '</div>'
        + '<div class="gcsg-row"><input type="search" data-sg-q placeholder="Add a sub — company, name, trade, e-mail" aria-label="Search subs to add to the group" value="' + esc(sg.q) + '"></div><div data-sg-hits>' + hitsHtml(GX, g) + '</div>'
        + '<div class="gcsg-row">' + (sg.arch === g.id ? '<span style="font:600 12.5px system-ui">Archive “' + esc(g.name) + '”? It leaves the picker; nothing is deleted (↩ Restore in ✏️ Groups).</span><button type="button" class="gcsg-no gcsg-warn" data-sg="archok" data-g="' + esc(g.id) + '"' + (sg.busy ? ' disabled' : '') + '>Archive</button><button type="button" class="gcsg-no" data-sg="archno">Keep it</button>'
          : '<button type="button" class="gcsg-no" data-sg="back">← All groups</button><button type="button" class="gcsg-no gcsg-warn" data-sg="arch" data-g="' + esc(g.id) + '">🗄 Archive group</button>') + '</div>';
    }
    h += msgHtml(sg) + '</div>';
  } else if (sg.msg) h += msgHtml(sg);
  return h + '</div>';
}
function hitsHtml(GX, g){
  var sg = sgOf(GX), q = low(sg.q); if (q.length < 2) return '';
  var words = q.split(/\s+/).filter(Boolean);
  var l = GX.list().filter(function(x){ if (inG(g, x)) return false; var t = low([x.company, x.name, x.email, GX.tradesOf(x).join(' ')].join(' ')); return words.every(function(w){ return t.indexOf(w) > -1; }); })
    .sort(function(a, b){ return GX.label(a).localeCompare(GX.label(b)); }).slice(0, 8);
  return '<div class="gcsg-hits">' + (l.length ? l.map(function(x){ return '<button type="button" data-sg="addm" data-k="' + esc(keyOf(x)) + '" data-l="' + esc(GX.label(x)) + '"' + (sg.busy ? ' disabled' : '') + '>＋ <b>' + esc(GX.label(x)) + '</b> <span class="gcsg-mut">' + esc([x.name !== x.company ? x.name : '', x.email, GX.tradesOf(x).join(', ')].filter(Boolean).join(' · ')) + '</span></button>'; }).join('')
    : '<div class="gcsg-mut" style="padding:8px 10px">No other sub matches.</div>') + '</div>';
}
function repaint(GX){
  var el = GX.I && GX.I.el; if (!el || !el.isConnected) return false;
  var c = el.querySelector('[data-sg-chips]'), p = el.querySelector('[data-sg-panel]');
  if (!c && GX.I.subs) { GX.draw(); return true; }
  if (c) c.outerHTML = chips(GX);
  if (p) p.outerHTML = panel(GX);
  return true;
}
function repaintAll(){
  LIVE = LIVE.filter(function(GX){ return repaint(GX); });
  try { Array.prototype.forEach.call(D.querySelectorAll('[data-sg-rec]'), recPaint); } catch (e) { warn(e); }
}
function say(GX, m, bad){ var sg = sgOf(GX); sg.msg = m; sg.bad = !!bad; }
function act(GX, p, okMsg, after){
  var sg = sgOf(GX); sg.busy = true; say(GX, '⏳ Saving…'); repaint(GX);
  return p.then(function(r){ sg.busy = false; if (r.ok) { say(GX, okMsg(r.g)); if (after) after(r.g); } else say(GX, r.msg, true); repaintAll(); repaint(GX); return r; });
}
function onKey(ev, GX){
  var t = ev.target; if (!t || !t.hasAttribute) return;
  if (ev.key === 'Enter' && t.hasAttribute('data-sg-name')) { ev.preventDefault(); doCreate(GX); }
  else if (ev.key === 'Enter' && t.hasAttribute('data-sg-rn')) { ev.preventDefault(); doRename(GX); }
  else if (ev.key === 'Escape' && (t.hasAttribute('data-sg-name') || t.hasAttribute('data-sg-rn') || t.hasAttribute('data-sg-q'))) { ev.preventDefault(); var sg = sgOf(GX); sg.mode = ''; sg.msg = ''; repaint(GX); }
}
function input(ev, GX){
  var t = ev.target; if (!t || !t.hasAttribute) return false;
  var sg = sgOf(GX);
  if (t.hasAttribute('data-sg-name')) { sg.name = t.value; return true; }
  if (t.hasAttribute('data-sg-rn')) { sg.name = t.value; return true; }
  if (t.hasAttribute('data-sg-q')) { sg.q = t.value; var g = byId(sg.edit), hb = GX.I.el && GX.I.el.querySelector('[data-sg-hits]'); if (g && hb) hb.innerHTML = hitsHtml(GX, g); return true; }
  if (t.hasAttribute('data-sg-from')) { sg.from = !!t.checked; return true; }
  return false;
}
function doCreate(GX){
  var sg = sgOf(GX), name = s(sg.name).replace(/\s+/g, ' ');
  if (!canEdit()) return;
  if (!name) { say(GX, 'Type a name for the group.', true); return repaint(GX); }
  if (nameTaken(name)) { say(GX, 'There is already a group called “' + name + '”.', true); return repaint(GX); }
  var rows = sg.from ? ticked(GX) : [], labels = {}, subs = [];
  rows.forEach(function(x){ var k = keyOf(x); if (subs.indexOf(k) < 0) { subs.push(k); labels[k] = GX.label(x); } });
  var id = 'sg_' + Date.now().toString(36) + rand(), me = myName(), emo = sg.emo, col = sg.col;
  return act(GX, save(id, function(){ return { id: id, name: name, emoji: emo, color: col, subs: subs, labels: labels, createdBy: me, createdAt: nowIso(), archived: false }; }),
    function(g){ return '✓ Group “' + g.name + '” saved' + (g.subs.length ? ' with ' + g.subs.length + ' sub' + (g.subs.length === 1 ? '' : 's') : ' (empty — ✏️ Groups to add subs)') + '.'; },
    function(){ sg.mode = ''; sg.name = ''; sg.emo = ''; sg.col = ''; });
}
function doRename(GX){
  var sg = sgOf(GX), g = byId(sg.edit), name = s(sg.name).replace(/\s+/g, ' ');
  if (!g || !canEdit()) return;
  if (!name) { say(GX, 'Type a name for the group.', true); return repaint(GX); }
  if (nameTaken(name, g.id)) { say(GX, 'There is already a group called “' + name + '”.', true); return repaint(GX); }
  var emo = sg.emo, col = sg.col;
  return act(GX, save(g.id, function(x){ if (!x) return null; x.name = name; x.emoji = emo; x.color = col; return x; }), function(x){ return '✓ Saved “' + x.name + '”.'; });
}
function member(gid, k, label, on){
  return save(gid, function(x){ if (!x) return null; var i = x.subs.indexOf(k); if (on && i < 0) { x.subs.push(k); if (label) x.labels[k] = label; } if (!on && i >= 0) x.subs.splice(i, 1); return x; });
}
function archive(gid, on){ var me = myName(); return save(gid, function(x){ if (!x) return null; x.archived = !!on; x.archivedAt = on ? nowIso() : ''; if (on) x.archivedBy = me; return x; }); }
function click(ev, GX){
  var t = ev.target, b = t && t.closest && t.closest('[data-sg]'); if (!b) return false;
  var root = GX.I && GX.I.el; if (root && !root.contains(b)) return false;
  ev.preventDefault();
  var a = b.getAttribute('data-sg'), gid = b.getAttribute('data-g') || '', sg = sgOf(GX), I = GX.I, g = gid ? byId(gid) : null;
  if (b.disabled) return true;
  if (a === 'tog' || a === 'off') {
    if (!g) return true;
    var L = rowsIn(GX, g).filter(function(x){ return !x.invited; }), on = L.length && L.every(function(x){ return I.on[x.email] && I.pick[x.email]; });
    if (a === 'off' || on) L.forEach(function(x){ I.pick[x.email] = false; I.touched[x.email] = 1; });
    else L.forEach(function(x){ if (I.on[x.email]) I.pick[x.email] = true; else GX.add(x.email, 'group'); I.pick[x.email] = !!I.on[x.email]; I.touched[x.email] = 1; });
    sg.msg = ''; GX.draw(); return true;
  }
  if (a === 'reload') { load(true); return true; }
  if (!canEdit()) return true;
  if (a === 'new') { sg.mode = sg.mode === 'new' ? '' : 'new'; sg.msg = ''; sg.from = true; sg.name = ''; sg.emo = ''; sg.col = ''; repaint(GX); var inp = root && root.querySelector('[data-sg-name]'); if (inp) try { inp.focus(); } catch (e) {} load(); return true; }
  if (a === 'edit') { sg.mode = sg.mode === 'edit' ? '' : 'edit'; sg.edit = ''; sg.msg = ''; sg.arch = ''; repaint(GX); load(); return true; }
  if (a === 'close') { sg.mode = ''; sg.msg = ''; repaint(GX); return true; }
  if (a === 'nemo' || a === 'eemo') { sg.emo = b.getAttribute('data-v') || ''; repaint(GX); return true; }
  if (a === 'ncol' || a === 'ecol') { sg.col = b.getAttribute('data-v') || ''; repaint(GX); return true; }
  if (a === 'create') { doCreate(GX); return true; }
  if (a === 'open') { if (g) { sg.edit = g.id; sg.name = g.name; sg.emo = g.emoji; sg.col = g.color; sg.q = ''; sg.msg = ''; sg.arch = ''; } repaint(GX); return true; }
  if (a === 'back') { sg.edit = ''; sg.msg = ''; sg.arch = ''; repaint(GX); return true; }
  if (a === 'ren') { doRename(GX); return true; }
  if (a === 'rm' || a === 'addm') {
    var eg = byId(sg.edit); if (!eg) return true;
    var k = b.getAttribute('data-k'), lb = b.getAttribute('data-l') || '';
    act(GX, member(eg.id, k, lb, a === 'addm'), function(x){ return (a === 'addm' ? '✓ Added ' + (lb || 'the sub') + ' to “' : '✓ Taken out of “') + x.name + '”.'; }, function(){ if (a === 'addm') sg.q = ''; });
    return true;
  }
  if (a === 'arch') { sg.arch = gid; sg.msg = ''; repaint(GX); return true; }
  if (a === 'archno') { sg.arch = ''; repaint(GX); return true; }
  if (a === 'archok') { act(GX, archive(gid, true), function(x){ return '🗄 “' + x.name + '” archived — ↩ Restore it any time in ✏️ Groups.'; }, function(){ sg.arch = ''; sg.edit = ''; }); return true; }
  if (a === 'restore') { act(GX, archive(gid, false), function(x){ return '↩ “' + x.name + '” is back in the picker.'; }); return true; }
  return true;
}

/* ── the sub's page (🧰 Overview): the groups it is in ── */
function recHtml(sb){
  css(); if (!sb || sb.id == null) return '';
  load();
  return '<div class="gcsg-rec" data-sg-rec="' + esc(sb.id) + '" data-sg-nm="' + esc(sb.company || sb.name) + '">' + recInner(s(sb.id)) + '</div>';
}
function recInner(id){
  var h = '<span class="lbl">👥 Groups</span>';
  if (!ST.loaded) return h + '<span class="gcsg-mut">' + (ST.err ? esc(ST.err) + ' <button type="button" class="gcsg-rc off" data-sgr="reload">↻</button>' : 'Loading…') + '</span>';
  var ed = canEdit(), all = groups(), inn = all.filter(function(g){ return g.subs.indexOf(id) >= 0; });
  if (!ed) return h + (inn.length ? inn.map(function(g){ return '<span class="gcsg-rc" data-sg-in="' + esc(g.id) + '"' + tint(g) + '>' + esc(gName(g)) + '</span>'; }).join('') : '<span class="gcsg-mut">In no group</span>');
  return h + all.map(function(g){ var on = g.subs.indexOf(id) >= 0; return '<button type="button" class="gcsg-rc' + (on ? '' : ' off') + '" data-sgr="' + (on ? 'out' : 'in') + '" data-g="' + esc(g.id) + '"' + (on ? ' data-sg-in="' + esc(g.id) + '"' + tint(g) : '') + (RB[id] ? ' disabled' : '') + ' title="' + (on ? 'Take it out of ' : 'Put it in ') + esc(g.name) + '">' + (on ? '✓ ' : '＋ ') + esc(gName(g)) + (on ? ' ✕' : '') + '</button>'; }).join('')
    + (all.length ? '' : '<span class="gcsg-mut">No groups yet — make one in ✉️ Invite subs (➕ New group).</span>') + (RM[id] ? '<span class="gcsg-msg" style="color:' + (RM[id].bad ? '#b91c1c' : '#166534') + '" data-sg-recmsg>' + esc(RM[id].m) + '</span>' : '');
}
var RB = {}, RM = {};
function recPaint(el){ try { el.innerHTML = recInner(s(el.getAttribute('data-sg-rec'))); } catch (e) { warn(e); } }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-sgr]'); if (!b) return;
  var box = b.closest('[data-sg-rec]'); if (!box) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-sgr'), id = s(box.getAttribute('data-sg-rec')), nm = s(box.getAttribute('data-sg-nm')), gid = b.getAttribute('data-g');
  if (a === 'reload') { load(true); return; }
  if (!canEdit() || RB[id] || !gid) return;
  RB[id] = 1; RM[id] = { m: '⏳ Saving…' }; repaintAll();
  member(gid, id, nm, a === 'in').then(function(r){ delete RB[id]; RM[id] = r.ok ? { m: '✓ ' + (a === 'in' ? 'Added to “' : 'Taken out of “') + r.g.name + '”' } : { m: r.msg, bad: true }; repaintAll(); });
}, true);

W._gcSubGroups = { KEY: KEY, load: load, save: save, list: function(all){ return clone(groups(all)); }, canEdit: canEdit, keyOf: keyOf, wire: wire, chips: chips, panel: panel, click: click, input: input, recHtml: recHtml,
  state: function(){ return { loaded: ST.loaded, err: ST.err, saving: ST.saving, groups: groups(true).map(function(g){ return { id: g.id, name: g.name, n: g.subs.length, archived: g.archived }; }), canEdit: canEdit(), pickers: LIVE.length }; } };
try { console.log('[GC] 👥 Sub groups in ✉️ Invite subs (patch SUBGROUPS) — _gcSubGroups.state()'); } catch (e) {}
})(window, document);
</script>
