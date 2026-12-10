/* __GC_PATCH_ROLEADMIN__ — ROLES an Admin creates + their ORDER OF IMPORTANCE (owner 12/10, ⚙ Admin → Admin settings → 👥 Team roles:
   "also create roles in this and orders of operation/importance if i need to from here"). tools/patch_ROLEADMIN.py puts this after the
   page's copy of netlify/functions/_lib/roles.js (window.__GC_ROLES__ — the rules, word for word the server's).
   - ➕ Create role: a name + "Works like" one built-in role (required; never Admin / Owner) + optional "Can estimate" / "Can be PM on
     jobs". The person keeps the BASE role on their record (role) and the created one in roleId, so every screen, approval, text and
     server gate treats them exactly as the base — never more. The created name shows in Employees (list, ✏️ EDIT role picker, the
     person's page), 🧩 Team & positions → ➕ Add a person, and this section's People and roles.
   - Rename and archive (never delete); a role someone has can't be archived. What a role works like never changes.
   - ↕ Order of importance: every role, built-in and created, ↑ / ↓ (works on a phone). Read by the role holders ("who's next" for a
     role), the team lists' default sort, and the pickers' tie-breaks. Until an Admin saves an order nothing reads it.
   - Saving: read the cloud row first (never the page's ~2 s shared-read copy), merge per role / the order by updatedAt, apply the ONE
     change, write with a compare-and-swap on the row's updated_at, read it back; retried. gc_kv "gc_roles" is admin-written
     (patch SEC2's list here; docs/roles.sql for the database). Only an Admin changes roles — by the sign-in's role, never a name.
   - No pop-ups, no timers (the cloud is read when the page starts, when the section opens — at most once a minute — and before a save).
   Console: _gcRoleAdm.state() */
(function(W, D){
'use strict';
if (W.__GC_PATCH_ROLEADMIN__) return; W.__GC_PATCH_ROLEADMIN__ = true;
var R = W.__GC_ROLES__; if (!R) { try { console.warn('[GC ROLEADMIN] roles.js missing'); } catch (e) {} return; }
var KEY = R.KEY, LS = 'gc_roles_seen';
var later = (function(){ var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout; return function(f, ms){ return ST.call(W, f, ms || 0); }; })();
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function nowIso(){ return new Date().toISOString(); }
function rand(){ return Math.random().toString(36).slice(2, 8); }
function warn(e){ try { console.warn('[GC ROLEADMIN]', e && e.message || e); } catch (x) {} }

/* ── who ── */
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function myName(){ try { var m = W._gcMeNow; if (m && m.name) return s(m.name); } catch (e) {} return myEmail(); }
/* an Admin by the sign-in (gc_staff role, the server's word) — never the editable people list, never a name */
function isAdmin(){
  try { var a = W.__GC_SEC2 && W.__GC_SEC2.access && W.__GC_SEC2.access(); if (a && a.known) return !!a.admin; } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  return false;
}
function users(){ return arr(W._crm && W._crm.users).filter(function(u){ return u && typeof u === 'object'; }); }

/* ── the cloud row (the SUBGROUPS pattern) ── */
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

var ST = { doc: R.clean(null), loaded: false, at: 0, err: '', loading: null, saving: 0, msg: '', bad: false, ren: '', renVal: '', form: { name: '', base: '', est: false, pm: false }, showArch: false };
try { var seen = JSON.parse(localStorage.getItem(LS) || 'null'); if (seen && typeof seen === 'object') { ST.doc = R.clean(seen); R.remember(ST.doc); } } catch (e) {}   /* this computer's last copy (names on screen before the cloud answers) */
function keep(){ R.remember(ST.doc); try { localStorage.setItem(LS, JSON.stringify(ST.doc)); } catch (e) {} }
function load(force){
  if (ST.loading) return ST.loading;
  if (!force && ST.loaded && Date.now() - ST.at < 60000) return Promise.resolve(ST.doc);
  ST.loading = readRow().then(function(r){
    ST.loading = null;
    if (!r.ok) { ST.err = 'Could not load the roles'; repaint(); return ST.doc; }
    ST.err = ''; ST.doc = R.clean(R.mergeDocs(r.value, ST.loaded ? ST.doc : null)); ST.loaded = true; ST.at = Date.now(); keep(); repaint(); return ST.doc;
  }, function(e){ ST.loading = null; ST.err = 'Could not load the roles'; warn(e); repaint(); return ST.doc; });
  return ST.loading;
}
/* the ONE change: mut(doc) changes one role (returns its id) or the order (returns 'order'); → { ok, msg } */
function save(mut){
  var tries = 0;
  if (!isAdmin()) return Promise.resolve({ ok: false, msg: 'Only an Admin creates, renames, archives or reorders roles.' });
  ST.saving++;
  function done(x){ ST.saving--; return x; }
  function once(){
    tries++;
    return readRow().then(function(r){
      if (!r.ok) return done({ ok: false, msg: 'Could not reach the cloud — nothing saved. Try again.' });
      var cloud = R.normDoc(r.value), had = Object.keys(ST.doc.roles).length;
      if (had && !Object.keys(cloud.roles).length && ST.loaded) return done({ ok: false, msg: 'The cloud copy of the roles did not come back — nothing saved. Try again.' });   /* never write over a blank / stale answer */
      var doc = R.mergeDocs(cloud, ST.doc), before = clone(doc);
      var what = mut(doc);
      if (!what) return done({ ok: false, msg: 'Nothing to save.' });
      var item = what === 'order' ? doc.order : doc.roles[what], prev = what === 'order' ? before.order : before.roles[what];
      var t = nowIso(); if (prev && t <= s(prev.updatedAt)) t = new Date(Date.parse(prev.updatedAt) + 1).toISOString();
      item.updatedAt = t; item.updatedBy = myName(); item.rev = rand() + rand();
      var why = R.guardChange({ admin: isAdmin() }, before, doc, users());
      if (why) return done({ ok: false, msg: why });
      if (Object.keys(doc.roles).length < Object.keys(cloud.roles).length) return done({ ok: false, msg: 'Not saved (a role would have been lost).' });
      return writeRow(doc, r).then(function(w){
        if (w === 'conflict') { if (tries < 4) return once(); return done({ ok: false, msg: 'Someone else was saving the roles at the same moment — try again.' }); }
        if (!w) return done({ ok: false, msg: 'Not saved — the cloud did not take it. Try again.' });
        return readRow().then(function(v){
          if (v.ok) {
            var d2 = R.normDoc(v.value), mine = what === 'order' ? d2.order : d2.roles[what];
            ST.doc = R.clean(R.mergeDocs(ST.doc, d2)); ST.loaded = true; ST.at = Date.now();
            if (!mine || mine.rev !== item.rev) { if (s(mine && mine.updatedAt) > item.updatedAt) { keep(); return done({ ok: true }); } if (tries < 4) return once(); return done({ ok: false, msg: 'Someone else was saving the roles at the same moment — try again.' }); }
          } else ST.doc = R.clean(R.mergeDocs(ST.doc, doc));
          keep(); return done({ ok: true });
        });
      });
    }).catch(function(e){ warn(e); return done({ ok: false, msg: 'Not saved — ' + s(e && e.message) }); });
  }
  return once();
}

/* ── reading the roles anywhere on the page ── */
function doc(){ if (!ST.loaded && !ST.loading && Date.now() - ST.at > 60000) { ST.at = Date.now(); load(); } return ST.doc; }
function labelOf(u){ return R.labelOf(u, doc()); }
function flag(u, f){ return R.flagOf(u, f, doc()); }
function cmp(a, b){
  var d = doc(); if (!R.ordered(d)) return 0;
  /* a picker row ({ name, email, … }) is ranked by the person's own record */
  var U = users(), byEmail = function(x){ if (!x || typeof x !== 'object' || U.indexOf(x) > -1) return x; var e = low(x.email), n = low(x.name); return U.filter(function(u){ return (e && low(u.email) === e) || (!e && n && low(u.name) === n); })[0] || x; };
  return R.cmp(d)(byEmail(a), byEmail(b));
}
function sortPeople(L){ return R.sortPeople(L, doc()); }
function withFlag(list, pool, f){ var out = arr(list).slice(); arr(pool).forEach(function(u){ if (out.indexOf(u) < 0 && flag(u, f)) out.push(u); }); return out; }
function userOfName(n){ var k = low(n); if (!k) return null; try { if (W._gcUserOf) { var x = W._gcUserOf(n); if (x) return x; } } catch (e) {} return users().filter(function(u){ return low(u.name) === k || low(u.email) === k; })[0] || null; }

/* ⚙ Admin → 👤 Employees → ✏️ EDIT → Role: the built-ins (in rank order once one is saved) with the created roles after their base */
function selVal(K){ var r = K && K.roleId ? ST.doc.roles[s(K.roleId)] : null; return r && r.base === s(K.role) ? 'role:' + r.id : s(K && K.role); }
function onSel(K, v){
  v = s(v); var r = /^role:/.test(v) ? ST.doc.roles[v.slice(5)] : null;
  if (r) return Object.assign({}, K, { role: r.base, roleId: r.id });
  return Object.assign({}, K, { role: v, roleId: '' });
}
function opts(K, zx){
  var base = arr(zx).slice(); if (K && K.role && base.indexOf(K.role) < 0) base.push(K.role);
  var d = doc(), mineId = K && K.roleId ? s(K.roleId) : '';
  var cust = R.list(d, true).filter(function(r){ return !r.archived || r.id === mineId; });
  var o = function(r){ return { v: 'role:' + r.id, l: r.name + ' (works like ' + r.base + ')' }; };
  var out = [];
  if (R.ordered(d)) {
    R.order(d).forEach(function(k){ if (base.indexOf(k) > -1) out.push(k); else { var r = cust.filter(function(x){ return x.id === k; })[0]; if (r) out.push(o(r)); } });
    base.forEach(function(b){ if (out.indexOf(b) < 0) out.push(b); });
    cust.forEach(function(r){ if (!out.some(function(x){ return x && x.v === 'role:' + r.id; })) out.push(o(r)); });
  } else {
    base.forEach(function(b){ out.push(b); cust.filter(function(r){ return r.base === b; }).forEach(function(r){ out.push(o(r)); }); });
    cust.forEach(function(r){ if (!out.some(function(x){ return x && x.v === 'role:' + r.id; })) out.push(o(r)); });
  }
  return out;
}
/* the fields the ✏️ EDIT save writes besides role: the created role (cleared when the role is a built-in again) */
function saveFields(K, W0){
  if (!(K && K.roleId) && !(W0 && W0.roleId)) return {};
  var r = K && K.roleId ? ST.doc.roles[s(K.roleId)] : null;
  return { roleId: r && r.base === s(K.role) ? r.id : '' };
}
/* 🧩 Team & positions → ➕ Add a person */
function pickerOpts(cur){
  var L = R.list(doc()).filter(function(r){ return R.BASE_PRESET[r.base]; });
  if (R.ordered(doc())) L = L.slice().sort(function(a, b){ var o = R.order(doc()); return o.indexOf(a.id) - o.indexOf(b.id); });
  return L.length ? '<optgroup label="Roles (⚙ Admin → 👥 Team roles)">' + L.map(function(r){ return '<option value="role:' + esc(r.id) + '"' + (cur === 'role:' + r.id ? ' selected' : '') + '>' + esc(r.name) + ' — works like ' + esc(r.base) + '</option>'; }).join('') + '</optgroup>' : '';
}
function roleOfPick(id){ id = s(id); return /^role:/.test(id) ? ST.doc.roles[id.slice(5)] || null : null; }
function presetFor(id){ var r = roleOfPick(id); return r ? (R.BASE_PRESET[r.base] || 'pm') : id; }
function nameOf(id){ var r = roleOfPick(id); return r ? r.name : ''; }
/* after ➕ Add a person: the record gets the base role (what decides access) and the created role */
function afterAdd(person, pick){
  var r = roleOfPick(pick); if (!r || !person || !person.email) return person;
  person.role = r.base; var em = low(person.email);
  later(function(){
    try {
      var at = nowIso();
      if (W._setUsers) W._setUsers(function(c){ return arr(c).map(function(u){ return u && low(u.email) === em ? Object.assign({}, u, { role: r.base, roleId: r.id, updatedAt: at }) : u; }); });
      later(function(){ try { if (W._gcApplySync) W._gcApplySync('users', (W._crm && W._crm.users) || []); } catch (e) {} }, 300);
    } catch (e) { warn(e); }
  }, 600);
  return person;
}

/* "Can estimate" / "Can be PM on jobs": the pickers that ask the page's helpers also take a person whose role has the flag */
function wrap(obj, name, f){
  if (!obj || typeof obj[name] !== 'function' || obj[name].__gcRoleAdm) return;
  var orig = obj[name], byName = /^(_gcCanPM|_gcCanEstimate)$/.test(name);
  var fn = function(x){ var r = orig.apply(this, arguments); if (r) return r; var u = byName ? userOfName(x) : x; return !!(u && typeof u === 'object' && flag(u, f)); };
  fn.__gcRoleAdm = true; obj[name] = fn;
}
function wrapAll(){
  wrap(W, '_gcCanPMUser', 'canPm'); wrap(W, '_gcCanPM', 'canPm');
  wrap(W, '_gcCanEstimate', 'canEstimate'); wrap(W, '_gcCanEstUser', 'canEstimate');
  if (W._gcPickRoles) { wrap(W._gcPickRoles, 'canPm', 'canPm'); wrap(W._gcPickRoles, 'canEstimate', 'canEstimate'); }
}

/* ── the section (inside 👥 Team roles) ── */
function css(){
  if (D.getElementById('gc-roleadm-css')) return;
  var st = D.createElement('style'); st.id = 'gc-roleadm-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '#gc-roleadm{font:14px Inter,Arial,sans-serif;color:#1f2937;max-width:100%;box-sizing:border-box;margin:4px 0 14px}#gc-roleadm *{box-sizing:border-box}'
    + '#gc-roleadm h4{margin:10px 0 6px;font-size:15px}#gc-roleadm .n{color:#4b5563;font-size:12.5px;line-height:1.45}'
    + '#gc-roleadm .ra-card{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0;background:#fff;max-width:100%}'
    + '#gc-roleadm .ra-grid{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}#gc-roleadm .ra-col{flex:1 1 300px;min-width:0}'
    + '#gc-roleadm label.f{display:block;font-size:12px;font-weight:700;color:#4b5563;margin:8px 0 3px}'
    + '#gc-roleadm input[type=text],#gc-roleadm select{width:100%;min-height:42px;border:1px solid #d1d5db;border-radius:9px;padding:0 10px;font:15px Inter,Arial,sans-serif;background:#fff;color:#1f2937}'
    + '#gc-roleadm .ck{display:flex!important;flex-direction:row!important;gap:8px;align-items:flex-start!important;justify-content:flex-start!important;margin:8px 0;font-size:13.5px;line-height:1.35}#gc-roleadm .ck input{width:20px!important;height:20px!important;min-width:20px;margin:1px 0 0!important;flex:0 0 auto;align-self:flex-start!important;-webkit-appearance:checkbox!important;appearance:auto!important;opacity:1!important;position:static!important;display:inline-block!important;visibility:visible!important;accent-color:#0f766e}'
    + '#gc-roleadm .ra-b{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '#gc-roleadm .ra-b.g{background:#fff;color:#0f766e}#gc-roleadm .ra-b.r{background:#fff;color:#b91c1c;border-color:#fca5a5}#gc-roleadm .ra-b[disabled]{opacity:.45;cursor:default}'
    + '#gc-roleadm .ra-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0;border-top:1px solid #f3f4f6}#gc-roleadm .ra-row:first-child{border-top:0}'
    + '#gc-roleadm .ra-row .nm{flex:1 1 180px;min-width:0;overflow-wrap:anywhere}#gc-roleadm .ra-row .act{display:flex;gap:6px;flex-wrap:wrap}'
    + '#gc-roleadm .ra-ord{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #f3f4f6}#gc-roleadm .ra-ord:first-child{border-top:0}'
    + '#gc-roleadm .ra-ord .k{flex:0 0 28px;text-align:right;font-weight:800;color:#0f766e}#gc-roleadm .ra-ord .nm{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}'
    + '#gc-roleadm .ra-ord button{width:44px;height:40px;border-radius:9px;border:1px solid #d1d5db;background:#fff;color:#0f766e;font:800 17px Inter,Arial,sans-serif;cursor:pointer;flex:0 0 auto}#gc-roleadm .ra-ord button[disabled]{opacity:.3;cursor:default}'
    + '#gc-roleadm .chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:#f3f4f6;color:#374151;margin:2px 4px 2px 0}#gc-roleadm .chip.c{background:#ccfbf1;color:#115e59}#gc-roleadm .chip.a{background:#fef3c7;color:#92400e}'
    + '#gc-roleadm .ok{background:#ecfdf5;border:1px solid #6ee7b7;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13.5px}#gc-roleadm .bad{background:#fef2f2;border:1px solid #fca5a5;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13.5px;color:#991b1b}'
    + '@media (max-width:600px){#gc-roleadm .ra-b{width:100%}#gc-roleadm .ra-row .act{width:100%}#gc-roleadm .ra-row .act .ra-b{flex:1 1 0}}';
  D.head.appendChild(st);
}
function inner(){
  var d = ST.doc, adm = isAdmin(), U = users(), dis = adm ? '' : ' disabled';
  var mine = R.list(d, true), live = mine.filter(function(r){ return !r.archived; }), arch = mine.filter(function(r){ return r.archived; });
  var h = '<h4>🧩 Roles</h4>'
    + '<div class="n">Make a role for a new kind of job. It always <b>works like</b> one built-in role — the same pages, data, approvals, texts and server checks — so nothing new is guessed. It shows in ⚙ Admin → 👤 Employees (✏️ EDIT → Role) and 🧩 Team & positions → ➕ Add a person.</div>'
    + (adm ? '' : '<div class="bad" data-rla-ro>Only an Admin creates, renames, archives or reorders roles.</div>')
    + (ST.err ? '<div class="bad">' + esc(ST.err) + '</div>' : '')
    + (ST.msg ? '<div class="' + (ST.bad ? 'bad' : 'ok') + '" data-rla-msg>' + esc(ST.msg) + '</div>' : '')
    + '<div class="ra-grid"><div class="ra-col">'
    + '<div class="ra-card" data-rla-create><div style="font-weight:800">➕ Create role</div>'
    + '<label class="f" for="gc-rla-name">Name</label><input type="text" id="gc-rla-name" data-rla-f="name" maxlength="40" autocomplete="off" placeholder="e.g. Project Coordinator" value="' + esc(ST.form.name) + '"' + dis + '>'
    + '<label class="f" for="gc-rla-base">Works like (required)</label><select id="gc-rla-base" data-rla-f="base"' + dis + '><option value="">— pick a built-in role —</option>'
    + R.BASES.map(function(b){ return '<option value="' + esc(b) + '"' + (ST.form.base === b ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select>'
    + '<div class="n" style="margin-top:4px">Admin and Owner are never a base — admin powers are never given through a role.</div>'
    + '<label class="ck"><input type="checkbox" data-rla-f="est"' + (ST.form.est ? ' checked' : '') + dis + '> <span><b>Can estimate</b> — also in the estimator pickers</span></label>'
    + '<label class="ck"><input type="checkbox" data-rla-f="pm"' + (ST.form.pm ? ' checked' : '') + dis + '> <span><b>Can be PM on jobs</b> — also in the PM pickers (job team, the job’s PM)</span></label>'
    + '<button type="button" class="ra-b" data-rla-a="create"' + dis + '>Create role</button></div>'
    + '<div class="ra-card" data-rla-list><div style="font-weight:800">Your roles (' + live.length + ')</div>'
    + (live.length ? live.map(function(r){ return rowHtml(r, U, adm); }).join('') : '<div class="n" style="margin-top:4px">None yet — the built-in roles are in the order list.</div>')
    + (arch.length ? '<div style="margin-top:6px"><button type="button" class="ra-b g" data-rla-a="showArch">' + (ST.showArch ? 'Hide' : 'Show') + ' archived (' + arch.length + ')</button></div>' + (ST.showArch ? arch.map(function(r){ return rowHtml(r, U, adm); }).join('') : '') : '')
    + '</div></div>'
    + '<div class="ra-col"><div class="ra-card" data-rla-order><div style="font-weight:800">↕ Order of importance</div>'
    + '<div class="n" style="margin:2px 0 6px">Most important first. When the CRM picks one person for a role, sorts the team lists, or breaks a tie in a picker, the higher role goes first. ' + (R.ordered(d) ? 'Your order is in use.' : 'Until you move a role, the CRM keeps today’s order.') + '</div>'
    + orderHtml(d, adm)
    + (R.ordered(d) && adm ? '<div style="margin-top:8px"><button type="button" class="ra-b g" data-rla-a="ordReset">Back to today’s order</button></div>' : '')
    + '</div></div></div>';
  return h;
}
function rowHtml(r, U, adm){
  var n = R.holders(ST.doc, U, r.id).length, dis = adm ? '' : ' disabled';
  if (ST.ren === r.id) return '<div class="ra-row" data-rla-role="' + esc(r.id) + '"><div class="nm" style="flex:1 1 220px"><input type="text" data-rla-ren maxlength="40" value="' + esc(ST.renVal) + '" aria-label="New name"></div>'
    + '<div class="act"><button type="button" class="ra-b" data-rla-a="renSave" data-id="' + esc(r.id) + '">Save name</button><button type="button" class="ra-b g" data-rla-a="renCancel">Cancel</button></div></div>';
  return '<div class="ra-row" data-rla-role="' + esc(r.id) + '"><div class="nm"><div style="font-weight:700">' + esc(r.name) + (r.archived ? ' <span class="chip a">archived</span>' : '') + '</div>'
    + '<div class="n">Works like <b>' + esc(r.base) + '</b> · ' + n + ' ' + (n === 1 ? 'person' : 'people') + '</div>'
    + '<div>' + (r.canEstimate ? '<span class="chip c">Can estimate</span>' : '') + (r.canPm ? '<span class="chip c">Can be PM on jobs</span>' : '') + '</div>'
    + (r.archived ? '' : '<label class="ck" style="margin:4px 0"><input type="checkbox" data-rla-flag="canEstimate" data-id="' + esc(r.id) + '"' + (r.canEstimate ? ' checked' : '') + dis + '> Can estimate</label>'
      + '<label class="ck" style="margin:4px 0"><input type="checkbox" data-rla-flag="canPm" data-id="' + esc(r.id) + '"' + (r.canPm ? ' checked' : '') + dis + '> Can be PM on jobs</label>')
    + '</div><div class="act">' + (r.archived ? '<button type="button" class="ra-b g" data-rla-a="unarch" data-id="' + esc(r.id) + '"' + dis + '>Restore</button>'
      : '<button type="button" class="ra-b g" data-rla-a="ren" data-id="' + esc(r.id) + '"' + dis + '>Rename</button><button type="button" class="ra-b r" data-rla-a="arch" data-id="' + esc(r.id) + '"' + dis + '>Archive</button>') + '</div></div>';
}
function orderHtml(d, adm){
  var L = R.order(d), dis = adm ? '' : ' disabled';
  return '<div data-rla-ol>' + L.map(function(k, i){
    var r = d.roles[k], lab = r ? r.name : k;
    return '<div class="ra-ord" data-rla-key="' + esc(k) + '"><span class="k">' + (i + 1) + '</span><span class="nm"><b>' + esc(lab) + '</b>' + (r ? ' <span class="chip c">works like ' + esc(r.base) + '</span>' : ' <span class="chip">built-in</span>') + '</span>'
      + '<button type="button" data-rla-a="up" data-k="' + esc(k) + '" aria-label="Move ' + esc(lab) + ' up"' + (i === 0 || !adm ? ' disabled' : dis) + '>↑</button>'
      + '<button type="button" data-rla-a="down" data-k="' + esc(k) + '" aria-label="Move ' + esc(lab) + ' down"' + (i === L.length - 1 || !adm ? ' disabled' : dis) + '>↓</button></div>';
  }).join('') + '</div>';
}
function html(){ css(); if (!ST.loaded && !ST.loading) load(); return '<div id="gc-roleadm" data-gc-roleadm>' + inner() + '</div>'; }
function repaint(){ var el = D.getElementById('gc-roleadm'); if (el) el.innerHTML = inner(); }
function say(m, bad){ ST.msg = m; ST.bad = !!bad; repaint(); }
function slug(t){ return low(t).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'role'; }
function busy(){ if (ST.saving) { say('Saving… one moment.', true); return true; } return false; }

D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.closest || !t.closest('#gc-roleadm')) return;
  var f = t.getAttribute('data-rla-f');
  if (f === 'name') ST.form.name = t.value; else if (f === 'base') ST.form.base = t.value; else if (f === 'est') ST.form.est = !!t.checked; else if (f === 'pm') ST.form.pm = !!t.checked;
  if (t.hasAttribute('data-rla-ren')) ST.renVal = t.value;
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.closest || !t.closest('#gc-roleadm')) return;
  var f = t.getAttribute('data-rla-f'); if (f === 'base') ST.form.base = t.value; else if (f === 'est') ST.form.est = !!t.checked; else if (f === 'pm') ST.form.pm = !!t.checked;
  var fl = t.getAttribute('data-rla-flag');
  if (fl) {
    var id = t.getAttribute('data-id'), on = !!t.checked;
    if (busy()) { t.checked = !on; return; }
    save(function(d){ var r = d.roles[id]; if (!r) return ''; r[fl] = on; return id; }).then(function(x){ say(x.ok ? (ST.doc.roles[id] ? ST.doc.roles[id].name : 'The role') + ': ' + (fl === 'canPm' ? '“Can be PM on jobs”' : '“Can estimate”') + (on ? ' on.' : ' off.') : x.msg, !x.ok); });
  }
}, true);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('#gc-roleadm [data-rla-a]') : null; if (!b || b.disabled) return;
  var a = b.getAttribute('data-rla-a'), id = b.getAttribute('data-id'), k = b.getAttribute('data-k');
  if (a === 'showArch') { ST.showArch = !ST.showArch; repaint(); return; }
  if (a === 'renCancel') { ST.ren = ''; repaint(); return; }
  if (!isAdmin()) { say('Only an Admin creates, renames, archives or reorders roles.', true); return; }
  if (busy()) return;
  if (a === 'create') {
    var F = ST.form, nm = s(F.name).replace(/\s+/g, ' ');
    if (!F.base) { say('Pick what the role works like.', true); return; }
    var p = R.nameProblem(nm, F.base, ST.doc, ''); if (p) { say(p, true); return; }
    var nid = 'r_' + slug(nm) + '_' + rand().slice(0, 4).replace(/[^a-z0-9]/g, 'x');
    var row = { id: nid, name: nm, base: F.base, canEstimate: !!F.est, canPm: !!F.pm, createdBy: myName(), createdAt: nowIso() };
    say('Saving…');
    save(function(d){ d.roles[nid] = R.normRole(row); return nid; }).then(function(x){
      if (x.ok) { ST.form = { name: '', base: '', est: false, pm: false }; say('✓ “' + nm + '” made — works like ' + row.base + '. Give it to someone in ⚙ Admin → 👤 Employees → ✏️ EDIT.'); }
      else say(x.msg, true);
    });
    return;
  }
  if (a === 'ren') { var r0 = ST.doc.roles[id]; if (!r0) return; ST.ren = id; ST.renVal = r0.name; ST.msg = ''; repaint(); var inp = D.querySelector('#gc-roleadm [data-rla-ren]'); if (inp) { try { inp.focus(); } catch (e) {} } return; }
  if (a === 'renSave') {
    var r1 = ST.doc.roles[id], nn = s(ST.renVal).replace(/\s+/g, ' '); if (!r1) return;
    if (nn === r1.name) { ST.ren = ''; repaint(); return; }
    var p1 = R.nameProblem(nn, r1.base, ST.doc, id); if (p1) { say(p1, true); return; }
    save(function(d){ var r = d.roles[id]; if (!r) return ''; r.name = nn; return id; }).then(function(x){ if (x.ok) { ST.ren = ''; say('✓ Renamed to “' + nn + '”. Everyone with it shows the new name.'); } else say(x.msg, true); });
    return;
  }
  if (a === 'arch' || a === 'unarch') {
    var r2 = ST.doc.roles[id]; if (!r2) return;
    if (a === 'arch') { var hh = R.holders(ST.doc, users(), id); if (hh.length) { say('“' + r2.name + '” can’t be archived: ' + hh.length + (hh.length === 1 ? ' person has' : ' people have') + ' it (' + hh.slice(0, 3).map(function(u){ return s(u.name); }).join(', ') + '). Give them another role first in ⚙ Admin → 👤 Employees.', true); return; } }
    save(function(d){ var r = d.roles[id]; if (!r) return ''; r.archived = a === 'arch'; r.archivedAt = a === 'arch' ? nowIso() : ''; return id; })
      .then(function(x){ say(x.ok ? (a === 'arch' ? '✓ “' + r2.name + '” archived (Restore any time).' : '✓ “' + r2.name + '” is back.') : x.msg, !x.ok); });
    return;
  }
  if (a === 'up' || a === 'down') {
    var L0 = R.order(ST.doc), i0 = L0.indexOf(k), j0 = a === 'up' ? i0 - 1 : i0 + 1; if (i0 < 0 || j0 < 0 || j0 >= L0.length) return;
    var lab = ST.doc.roles[k] ? ST.doc.roles[k].name : k, pos = j0;
    /* the move is made on the cloud's order read right now (someone else's move a moment ago is kept) */
    save(function(d){ var L = R.order(d), i = L.indexOf(k), j = a === 'up' ? i - 1 : i + 1; if (i < 0 || j < 0 || j >= L.length) return ''; var t = L[i]; L[i] = L[j]; L[j] = t; pos = j; d.order = { list: L, updatedAt: s(d.order.updatedAt) }; return 'order'; })
      .then(function(x){ say(x.ok ? '✓ ' + lab + ' is now #' + (pos + 1) + '.' : x.msg, !x.ok); });
    return;
  }
  if (a === 'ordReset') {
    save(function(d){ d.order = { list: [], updatedAt: s(d.order.updatedAt) }; return 'order'; }).then(function(x){ say(x.ok ? '✓ Back to today’s order — nothing reads a rank now.' : x.msg, !x.ok); });
  }
}, true);

W._gcRoleAdm = { KEY: KEY, lib: R, load: load, save: save, doc: function(){ return ST.doc; }, html: html, labelOf: labelOf, flag: flag, cmp: cmp, sortPeople: sortPeople, withFlag: withFlag,
  selVal: selVal, onSel: onSel, opts: opts, saveFields: saveFields, pickerOpts: pickerOpts, presetFor: presetFor, nameOf: nameOf, afterAdd: afterAdd, isAdmin: isAdmin,
  state: function(){ return { loaded: ST.loaded, roles: R.list(ST.doc, true).map(function(r){ return { id: r.id, name: r.name, base: r.base, archived: r.archived, canEstimate: r.canEstimate, canPm: r.canPm }; }), ordered: R.ordered(ST.doc), order: R.order(ST.doc), saving: ST.saving, msg: ST.msg, err: ST.err, admin: isAdmin() }; } };
W._gcRoleLabel = labelOf;
W._gcRoleAdmHtml = html;
wrapAll();
later(function(){ wrapAll(); load(); }, 4000);   /* once: the names, flags and order for the rest of the page (and the helpers defined after this) */
try { console.log('[GC] 🧩 Roles: create roles + order of importance (patch ROLEADMIN) — _gcRoleAdm.state()'); } catch (e) {}
})(window, document);
