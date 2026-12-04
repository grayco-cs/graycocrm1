/* __GC_PATCH_NONAMES_TAIL__ — when someone leaves, nothing is left pointing at them (tools/patch_NONAMES.py; inlined at the end of
   index.html). Owner 12/4: "I don't want names tied into code, so when they get fired I can get rid of them".
   · window._gcRoleHolders.leftovers() → what still names a person who is no longer active (deactivated / departed in ⚙ Admin → 👤 Employees,
     or on the let-go list): jobs (PM / APM / super / estimator), leads (PM / assignee / estimator), bid opportunities and shared to-dos.
     Each row: { kind, id, title, field, person, to } — "to" is the role holder who has it for now (Owner 1, else the office).
   · ⚠ Reassign — a small bar for admins and the office (bottom left, never a popup): "<person> is no longer active — N jobs / leads still
     name them; Owner 1 has them for now." Show lists them (Open on a job), Later hides it until the next page load.
   · A to-do given only to people who are no longer active is shown to the owners and the office (it never disappears with them).
   · 👑 Owner 1 / Owner 2 not set → admins see "Set Owner 1 / Owner 2 in ⚙ Team roles" (inline, never a popup; nobody is guessed).
   No person is named in this file. */
(function(){
if (window.__GC_NONAMES_TAIL__) return; window.__GC_NONAMES_TAIL__ = true;
var W = window, D = document, R = W._gcRoleHolders; if (!R) return;
var nST = W.__gcNativeSetTimeout || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function fired(){ var f = {}; try { f = JSON.parse(localStorage.getItem('gc_fired_users') || '{}') || {}; } catch (e) { f = {}; } return f; }
/* the people who are gone: inactive records (name + e-mail) and the let-go list */
function gone(){
  var g = {}, f = fired(), act = {};
  arr(crm().users).forEach(function(u){ var n = low(u.name), e = low(u.email); if (R.isActiveUser(u)) { if (n) act[n] = 1; if (e) act[e] = 1; } });
  arr(crm().users).forEach(function(u){ if (R.isActiveUser(u)) return; var n = low(u.name), e = low(u.email); if (n && !act[n]) g[n] = s(u.name); if (e && !act[e]) g[e] = s(u.name) || e; });
  Object.keys(f).forEach(function(k){ k = low(k); if (k && f[k] && !act[k] && !g[k]) g[k] = k; });
  return g;
}
/* bid opportunities live in the browser database only (no window copy): the last read, refreshed on every paint */
var BIDS = [];
function pullBids(){ try { if (typeof W.idbGet === 'function') Promise.resolve(W.idbGet('bidLists')).then(function(v){ if (Array.isArray(v)) BIDS = v; }, function(){}); } catch (e) {} }
function leftovers(){
  var g = gone(), out = []; if (!Object.keys(g).length) return out;
  var toName = R.holder('owner1') ? R.display('owner1') : R.holder('office') ? R.display('office') : R.display('owner1');   /* "Owner 1 (Name)" */
  function chk(kind, rec, fields, title){
    fields.forEach(function(f){ var v = low(rec[f]); if (v && g[v]) out.push({ kind: kind, id: s(rec.id), title: s(title), field: f, person: g[v], to: toName }); });
  }
  arr(crm().projects).forEach(function(p){ if (/^(completed|closed|lost|archived|cancel)/i.test(s(p.status)) || p.archived) return; chk('job', p, ['pm', 'apm', 'superintendent', 'super', 'estimator'], p.name || p.title); });
  arr(crm().leads).forEach(function(l){ if (/^(lost|won|closed|archived)/i.test(s(l.stage || l.status)) || l.archived) return; chk('lead', l, ['pm', 'assignee', 'assignedTo', 'estimator'], l.name || l.title || l.company); });
  arr(Array.isArray(crm().bidLists) ? crm().bidLists : BIDS).forEach(function(b){ chk('bid', b, ['assignedTo', 'pm', 'estimator', 'assignee'], b.title || b.name); });
  var tasks = []; try { tasks = arr(JSON.parse(localStorage.getItem('gc_office_tasks') || '[]')); } catch (e) {}
  tasks.forEach(function(t){ if (t.done || !Array.isArray(t.assignees) || !t.assignees.length) return; var live = t.assignees.filter(function(e){ return !g[low(e)]; });
    if (!live.length) out.push({ kind: 'to-do', id: s(t.id), title: s(t.label), field: 'assignees', person: g[low(t.assignees[0])], to: toName + ' and the office' }); });
  return out;
}
R.leftovers = leftovers;
R.gone = function(){ var g = gone(); return Object.keys(g).map(function(k){ return g[k]; }).filter(function(x, i, a){ return a.indexOf(x) === i; }); };

/* a to-do given only to people who left: the owners and the office see it (marked) */
(function wrapHidden(){
  var f = W._gcTaskHidden; if (typeof f !== 'function' || f.__gcNn) { if (typeof f !== 'function') nST.call(W, wrapHidden, 3000); return; }
  var w = function(t){
    var r = f.apply(this, arguments); if (!r) return r;
    try { var g = gone(); if (!Array.isArray(t.assignees) || !t.assignees.length || t.assignees.some(function(e){ return !g[low(e)]; })) return r;
      var me = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); if (!me) return r;
      var heirs = R.ownerEmails().concat(['office@grayco-cs.com']); var off = R.email('office'); if (off) heirs.push(off);
      if (heirs.indexOf(me) >= 0 || R.isOwnerPerson(me)) { t.reassignNote = '⚠ Reassign — ' + g[low(t.assignees[0])] + ' is no longer active'; return false; }
    } catch (e) {}
    return r;
  };
  w.__gcNn = true; W._gcTaskHidden = w;
})();

/* ⚠ Reassign bar (admins + the office) */
var HIDE = false, SIG = '';
function canSee(){
  try { var A = W.__GC_AUTH__; if (A && typeof A.isAdmin === 'function' && A.isAdmin()) return true; } catch (e) {}
  try { var me = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); if (!me) return false; if (/^office@/.test(me)) return true; var u = R.userOf(me); return !!u && (R.isOwnerPerson(u) || /office/i.test(s(u.role) + ' ' + s(u.title))); } catch (e) { return false; }
}
function paint(){
  var bar = D.getElementById('gc-nn-reassign'); pullBids();
  var L = (!HIDE && canSee()) ? leftovers() : [];
  if (!L.length) { if (bar) bar.remove(); SIG = ''; return; }
  var by = {}; L.forEach(function(x){ (by[x.person] = by[x.person] || []).push(x); });
  var sig = JSON.stringify(L.map(function(x){ return x.kind + x.id + x.field; })); if (bar && sig === SIG) return; SIG = sig;
  if (!bar) { bar = D.createElement('div'); bar.id = 'gc-nn-reassign'; bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9000;max-width:min(380px,calc(100vw - 24px));background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:8px 10px;font:13px/1.35 Inter,Arial,sans-serif;color:#7c2d12;box-shadow:0 4px 14px rgba(0,0,0,.12)';
    (D.body || D.documentElement).appendChild(bar); }
  var head = Object.keys(by).map(function(p){ var n = by[p].length; return '<b>' + esc(p) + '</b> is no longer active — ' + n + ' item' + (n === 1 ? '' : 's') + ' still name them'; }).join('<br>');
  var to = L[0].to; var ob = D.getElementById('gc-nn-owners'); bar.style.bottom = (ob ? ob.offsetHeight + 20 : 12) + 'px';
  bar.innerHTML = '<div data-nn="head">⚠ Reassign: ' + head + '. <span>' + esc(to) + ' has them for now.</span></div>'
    + '<div data-nn="list" style="display:none;margin-top:6px;max-height:40vh;overflow:auto">' + L.map(function(x){ return '<div style="padding:2px 0">' + esc(x.kind) + ' · ' + esc(x.title || x.id) + ' <span style="color:#9a3412">(' + esc(x.field) + ')</span>'
      + (x.kind === 'job' && x.id ? ' <button type="button" data-nn-open="' + esc(x.id) + '" style="font:inherit;font-size:12px;padding:1px 6px">Open</button>' : '') + '</div>'; }).join('') + '</div>'
    + '<div style="margin-top:6px;display:flex;gap:6px"><button type="button" data-nn="show" style="font:inherit;font-size:12px;padding:2px 8px">Show</button><button type="button" data-nn="later" style="font:inherit;font-size:12px;padding:2px 8px">Later</button></div>';
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-nn-reassign button') : null; if (!b) return;
  var v = b.getAttribute('data-nn'), id = b.getAttribute('data-nn-open');
  if (v === 'later') { HIDE = true; paint(); return; }
  if (v === 'show') { var l = D.querySelector('#gc-nn-reassign [data-nn="list"]'); if (l) { var on = l.style.display === 'none'; l.style.display = on ? 'block' : 'none'; b.textContent = on ? 'Hide' : 'Show'; } return; }
  if (id && typeof W._gcOpenProject === 'function') { try { W._gcOpenProject(id); } catch (x) {} }
}, true);
R.paintReassign = function(){ var g = typeof W.idbGet === 'function' ? Promise.resolve(W.idbGet('bidLists')).catch(function(){ return null; }) : Promise.resolve(null);
  return g.then(function(v){ if (Array.isArray(v)) BIDS = v; SIG = ''; paint(); return leftovers().length; }); };
/* the saved Team roles (👑 Owner 1 / Owner 2) from the server, for admins (read only; the same answer texts.js ?owners gives) */
function savedRoles(){ try { var A = W.__GC_AUTH__; if (!(A && A.isAdmin && A.isAdmin()) || !W._gcLsaPm || typeof W._gcLsaPm.owners !== 'function') return;
  Promise.resolve(W._gcLsaPm.owners()).then(function(o){ var sv = o && o.saved; var by = {}; (o && Array.isArray(o.owners) ? o.owners : []).forEach(function(x){ if (x && x.slot) by['owner' + x.slot] = x.id || x.email; });
    void by; R.setSaved(sv && (sv.owner1 || sv.owner2) ? { owner1: sv.owner1 || '', owner2: sv.owner2 || '' } : null); OREADY = true; paintOwners(); }   /* only what an admin SAVED — a title is read live from the people list */, function(){}); } catch (e) {} }
nST.call(W, savedRoles, 6000);

/* 👑 Owner 1 / Owner 2 not set (no saved Team roles, no Employee title "Owner 1" / "Owner 2"): nobody is guessed — admins see a small
   inline strip (bottom left, never a popup) until both are picked: "Set Owner 1 / Owner 2 in ⚙ Team roles". Later hides it for this page. */
var OHIDE = false, OREADY = false, si = W.__gcNativeSetInterval || W.setInterval;
function isAdm(){ try { var A = W.__GC_AUTH__; return !!(A && typeof A.isAdmin === 'function' && A.isAdmin()); } catch (e) { return false; } }
function paintOwners(){
  var bar = D.getElementById('gc-nn-owners'), miss = (OREADY && !OHIDE && isAdm()) ? R.unsetOwners() : [];
  if (!miss.length) { if (bar) bar.remove(); return; }
  var txt = '👑 ' + [1, 2].map(function(n){ return esc(R.display('owner' + n)); }).join(' · ') + '. Set Owner 1 / Owner 2 in ⚙ Team roles — nobody is guessed; until then messages for the owners go to every admin.';
  if (!bar) { bar = D.createElement('div'); bar.id = 'gc-nn-owners'; bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9001;max-width:min(380px,calc(100vw - 24px));background:#eff6ff;border:1px solid #93c5fd;border-radius:10px;padding:8px 10px;font:13px/1.35 Inter,Arial,sans-serif;color:#1e3a8a;box-shadow:0 4px 14px rgba(0,0,0,.12)';
    (D.body || D.documentElement).appendChild(bar); }
  var h = '<div data-nn-o="text">' + txt + '</div><div style="margin-top:6px;display:flex;gap:6px"><button type="button" data-nn-o="open" style="font:inherit;font-size:12px;padding:2px 8px">Open Team roles</button><button type="button" data-nn-o="later" style="font:inherit;font-size:12px;padding:2px 8px">Later</button></div>';
  if (bar.__h !== h) { bar.__h = h; bar.innerHTML = h; }
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-nn-owners button') : null; if (!b) return;
  var v = b.getAttribute('data-nn-o');
  if (v === 'later') { OHIDE = true; paintOwners(); paint(); return; }
  if (v === 'open' && typeof W._gcPayTemplatesOpen === 'function') { try { W._gcPayTemplatesOpen(); } catch (x) {} }
}, true);
R.paintOwners = function(){ OREADY = true; paintOwners(); return R.unsetOwners(); };
nST.call(W, function(){ OREADY = true; paintOwners(); }, 9000);
si.call(W, function(){ if (!D.hidden && isAdm() && R.unsetOwners().length) savedRoles(); }, 60000);   /* picked in ⚙ Team roles → the strip goes within a minute */
nST.call(W, paint, 4000); si.call(W, function(){ if (!D.hidden) { paintOwners(); paint(); } }, 15000);
try { console.log('[GC] ⚠ reassign what a former employee still holds (patch NONAMES)'); } catch (e) {}
})();
