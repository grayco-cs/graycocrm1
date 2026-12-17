/* ── patch LEADNAME (owner 12/17) — the CRM side of netlify/functions/_lib/leadname.js (copied above word for word) ──────────────
   1. W._gcLeadNameSync(l, it, prev): the 📥 Lead Inbox import (LD2 fromItem) — a new lead remembers the robot's name (nameAuto); when
      the server renames its robot name (the LSA caller's name arrived) the CRM lead follows, only while it still has the robot's name
      and no person renamed it (a different name, or a person's _fe.name stamp). Never a phone number.
   2. ⚙ Settings → 🧹 Tidy lead names (admins only, by role): old "Free estimate — …" / "Commercial bid inquiry — …" leads and jobs →
      preview old → new, tick, Apply (one record and one field at a time, stamped _fe.name by the admin so the sync keeps it;
      commercial inquiries get the 🏢 Commercial flag), Undo. Live data is changed only by the admin's Apply.
   ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
(function(){
var W = window; if (W.__GC_LEADNAME_UI__) return; W.__GC_LEADNAME_UI__ = 1;
var LN = W.GCLeadName; if (!LN) return;
var UNDO_KEY = 'gc_leadname_undo_v1';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function nowIso(){ return new Date().toISOString(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function me(){
  var u = null;
  try { if (typeof W._gcMeUser === 'function') u = W._gcMeUser(); } catch (e) {}
  try { if (!(u && u.name) && typeof W._gcCurrentUser === 'function') u = W._gcCurrentUser(); } catch (e) {}
  if (!(u && u.name)) { var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {} if (em) u = arr(W._crm && W._crm.users).filter(function(x){ return x && low(x.email) === em; })[0] || { name: em }; }
  return s(u && (u.name || u.email)) || 'Admin';
}

/* 1. the Lead Inbox import */
W._gcLeadNameSync = function(l, it, prev){
  if (!l || !it) return l;
  var t = s(it.title), auto = it.titleAuto === true ? t : s(it.titleAuto);
  if (!prev) { if (t && auto === t && s(l.name) === t) l.nameAuto = t; return l; }
  if (!t || auto !== t || s(l.name) === t || LN.isFallback(t)) return l;   /* only the server's own robot rename, to a real name / address */
  if (!LN.mayRename(prev, 'name', 'nameAuto')) return l;
  l.name = t; l.nameAuto = t;
  return l;
};

/* 2. 🧹 Tidy lead names */
function leads(){ return arr(W._crm && W._crm.leads); }
function jobs(){ return arr(W._crm && W._crm.projects); }
function live(x){ return x && !x.deleted && !x._deleted; }
function rows(){
  var out = [];
  leads().forEach(function(l){ if (!live(l)) return; var t = LN.tidy(l.name, l.inboxAt || l.receivedAt || l.createdAt); if (t && t.name !== s(l.name)) out.push({ key: 'lead:' + s(l.id), kind: 'lead', id: s(l.id), was: s(l.name), name: t.name, commercial: !!t.commercial && l.isCommercial !== true }); });
  jobs().forEach(function(p){ if (!live(p)) return; var t = LN.tidy(p.name, p.createdAt || p.startDate); if (t && t.name !== s(p.name)) out.push({ key: 'job:' + s(p.id), kind: 'job', id: s(p.id), was: s(p.name), name: t.name, commercial: !!t.commercial && p.isCommercial !== true }); });
  return out;
}
/* one record, one save: the app's map-style setter (never a whole-list overwrite) */
function saveOne(kind, id, fn){
  var set = kind === 'lead' ? W._setLeads : W._setProjects;
  if (typeof set !== 'function') return false;
  set(function(list){ return arr(list).map(function(x){ return x && s(x.id) === s(id) ? fn(Object.assign({}, x)) : x; }); });
  return true;
}
function stamp(x, f, v, by){ x._fe = Object.assign({}, x._fe || {}); x._fe[f] = { v: v, at: nowIso(), by: by }; }
function readUndo(){ try { var v = JSON.parse(W.localStorage.getItem(UNDO_KEY) || 'null'); return v && Array.isArray(v.items) ? v : null; } catch (e) { return null; } }
var LAST = null;
function apply(keys){
  if (!isAdmin()) return Promise.resolve({ ok: false, error: 'Admins only.' });
  var want = {}; arr(keys).forEach(function(k){ want[s(k)] = 1; });
  var by = me(), at = nowIso(), undo = [], done = 0;
  rows().forEach(function(r){
    if (!want[r.key]) return;
    var ok = saveOne(r.kind, r.id, function(x){
      undo.push({ kind: r.kind, id: r.id, name: s(x.name), isCommercial: x.isCommercial, leadKind: x.leadKind, leadKindManual: x.leadKindManual, fe: x._fe && x._fe.name ? x._fe.name : null, nameAuto: x.nameAuto, to: r.name });
      x.name = r.name; stamp(x, 'name', r.name, by); delete x.nameAuto;
      if (r.commercial) { x.isCommercial = true; stamp(x, 'isCommercial', true, by); if (r.kind === 'lead') { x.leadKind = 'Commercial'; x.leadKindManual = true; } }
      x.updatedAt = at; return x;
    });
    if (ok) done++;
  });
  LAST = { at: at, by: by, items: undo };
  try { W.localStorage.setItem(UNDO_KEY, JSON.stringify(LAST)); } catch (e) {}
  return Promise.resolve({ ok: true, done: done });
}
function undo(){
  if (!isAdmin()) return Promise.resolve({ ok: false, error: 'Admins only.' });
  var u = LAST || readUndo(); if (!u || !u.items.length) return Promise.resolve({ ok: false, error: 'Nothing to undo.' });
  var by = me(), n = 0;
  u.items.forEach(function(it){
    if (saveOne(it.kind, it.id, function(x){
      if (s(x.name) !== s(it.to)) return x;   /* renamed again since — a later edit wins */
      x.name = it.name; stamp(x, 'name', it.name, by);
      if (it.nameAuto) x.nameAuto = it.nameAuto;
      ['isCommercial', 'leadKind', 'leadKindManual'].forEach(function(f){ if (it[f] === undefined) delete x[f]; else x[f] = it[f]; });
      if (x._fe && x._fe.isCommercial) { x._fe = Object.assign({}, x._fe); x._fe.isCommercial = { v: x.isCommercial === true, at: nowIso(), by: by }; }
      x.updatedAt = nowIso(); return x;
    })) n++;
  });
  LAST = null; try { W.localStorage.removeItem(UNDO_KEY); } catch (e) {}
  return Promise.resolve({ ok: true, undone: n });
}
W._gcTidyNames = { rows: rows, apply: apply, undo: undo, last: function(){ return LAST || readUndo(); } };

function render(box){
  if (!box) return;
  if (!isAdmin()) { box.innerHTML = '<div style="color:#64748b">Admins only.</div>'; return; }
  var r = rows(), u = LAST || readUndo();
  box.innerHTML = '<div style="display:flex;flex-direction:column;gap:8px;font-size:13.5px">'
    + '<div>New leads are named by the customer or company, else the job address, else "New caller · date time" — never a phone number or "Free estimate —". These older ones still carry the old label. Tick the ones to rename and click Apply; commercial inquiries also get 🏢 Commercial.</div>'
    + (r.length ? '<label><input type="checkbox" class="gc-ln-all" checked> All (' + r.length + ')</label><div style="max-height:360px;overflow:auto;border:1px solid #e2e8f0;border-radius:8px">'
      + r.map(function(x){ return '<label style="display:flex;gap:8px;padding:6px 8px;border-top:1px solid #f1f5f9"><input type="checkbox" class="gc-ln-row" data-k="' + esc(x.key) + '" checked><span>' + (x.kind === 'job' ? '🏗 Job' : '📋 Lead') + ' <span style="color:#94a3b8;text-decoration:line-through">' + esc(x.was) + '</span> → <b>' + esc(x.name) + '</b>' + (x.commercial ? ' · 🏢 Commercial' : '') + '</span></label>'; }).join('') + '</div>'
      : '<div style="color:#16a34a">✓ Nothing to tidy.</div>')
    + '<div>' + (r.length ? '<button type="button" class="gc-ln-apply">Apply</button> ' : '') + (u && u.items && u.items.length ? '<button type="button" class="gc-ln-undo">Undo the last tidy (' + u.items.length + ')</button> ' : '') + '<span class="gc-ln-msg" style="color:#64748b"></span></div></div>';
  var q = function(c){ return box.querySelector(c); }, qa = function(c){ return Array.prototype.slice.call(box.querySelectorAll(c)); };
  var all = q('.gc-ln-all'); if (all) all.onchange = function(){ qa('.gc-ln-row').forEach(function(c){ c.checked = all.checked; }); };
  var ap = q('.gc-ln-apply'); if (ap) ap.onclick = function(){ var ks = qa('.gc-ln-row').filter(function(c){ return c.checked; }).map(function(c){ return c.getAttribute('data-k'); }); if (!ks.length) return; q('.gc-ln-msg').textContent = 'Saving…'; apply(ks).then(function(o){ render(box); var m = q('.gc-ln-msg'); if (m) m.textContent = o.ok ? '✓ Renamed ' + o.done + '.' : o.error; }); };
  var un = q('.gc-ln-undo'); if (un) un.onclick = function(){ undo().then(function(o){ render(box); var m = q('.gc-ln-msg'); if (m) m.textContent = o.ok ? '↩ Put back ' + o.undone + '.' : o.error; }); };
}
var SEC = { id: 'leadname', after: 'est4', ic: '🧹', t: 'Tidy lead names', d: 'Old "Free estimate — …" / "Commercial bid inquiry — …" leads and jobs → the customer\'s name (admins only)', render: render,
  count: function(){ try { var n = isAdmin() ? rows().length : 0; return n ? n + ' to tidy' : ''; } catch (e) { return ''; } } };
W._gcLeadNameSection = SEC;
(function(){ var tries = 0; function add(){ if (typeof W._gcAdmAddSection !== 'function') return false; W._gcAdmAddSection(SEC); return true; } if (!add()) { var iv = setInterval(function(){ if (add() || ++tries > 120) clearInterval(iv); }, 500); } })();
})();
