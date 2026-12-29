/* ═══ patch SUBJOBS (owner 12/3) ═══════════════════════════════════════════════════════════════════════════════════════════
   "When I click Subs and click the sub I should be able to click their sub portal on their profile. I want to be able to add jobs
   into their sub portals if they are on the jobs from here. Also add subs from projects, and when I add them there it adds the
   project in their portal."
   1. Sub profile (Subs → a sub): 🔗 Sub portal (link none / made / sent / opened · Send link · Copy link) and 👁 View their portal
      (admins, the office, PMs / APMs — by role: a 15-minute read-only preview made by the server, portal-access s-sub-preview).
   2. Sub profile → 🏗 Jobs: the jobs the sub is on (tap → the job), ➕ Add to a job (search active jobs by name / PO / address,
      trade), Remove from job (the row is ARCHIVED: status 'Removed' + removedAt / removedBy — never deleted; the job leaves their
      portal, the signed papers stay in records).
   3. ONE row for every way a sub goes on a job (👷 Subs & portal ➕, the job page's Subs & Vendors form, the 💎 project hub tab,
      the scope sender, this profile): { id, subId, name, trade, bidAmt, status, w9, insured, addedBy, addedDate, addedVia }, tied to
      the Subs list by subId (a typed name is tied only when it is that sub's exact name — never a near match).
   4. A sub with a portal login hears "You've been added to <job>" once (portal-access s-job-added: weekdays only, subs only).
   5. Job page header: 🏠 Customer portal (login · sent / opened · welcome · 💬 messages · 👁 their portal, read-only).
   6. The job's Subs & Vendors form fills an empty E-mail / Phone / Contact from the sub's profile; a hint when the profile has no
      e-mail; "Save to <sub>'s profile" for one typed here (a tap, never automatic).
   Console: window._gcSubJobs.state()
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var W = window, D = document;
if (W._gcSubJobs) return;
var MARK = '__GC_PATCH_SUBJOBS__';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function norm(v){ return low(v).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim(); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function ago(iso){ var t = Date.parse(iso || ''); if (!t) return ''; var m = Math.round((Date.now() - t) / 60000); if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + ' h ago'; var d = Math.round(h / 24); return d + ' day' + (d === 1 ? '' : 's') + ' ago'; }
function okEmail(e){ return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(e)); }
function crm(){ return W._crm || {}; }
function H(){ return W._gcSubHub || null; }
function projects(){ return arr(crm().projects); }
function proj(pid){ var h = H(); if (h && h.proj) { var r = h.proj(pid); if (r) return r; } return projects().find(function(p){ return String(p.id) === String(pid); }) || null; }
function toast(msg, bad){ var h = H(); if (h && h.toast) return h.toast(msg, bad); try { console.log('[GC SUBJOBS]', msg); } catch (e) {} }
function api(body){ var h = H(); if (h && h.api) return h.api(body); return Promise.resolve({ ok: false, data: { error: 'Not ready yet — try again.' } }); }
function me(){ var h = H(); try { if (h && h.me) return h.me(); } catch (e) {} return 'GrayCo'; }
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 100) LOG.shift(); }

/* ── who (data, never a name in code) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function rpStatus(){ try { return W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) { return null; } }
function officeOrAdmin(){
  if (!myEmail()) return false;
  var st = rpStatus();
  if (st && st.admin && st.viewAs) return /^(office|admin)/i.test(s(st.viewAs));
  if (realAdmin()) return true;
  var u = meU();
  return /^(office|admin)/i.test(role()) || !!(u && (/office|admin/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
var PM_RX = /project manager|^pm$|^apm$|assistant\s*(pm|project)/i;
function isPmRole(){ var u = meU(); return PM_RX.test(role()) || !!(u && (PM_RX.test(s(u.role)) || PM_RX.test(s(u.profile)))); }
function canStaff(){ return officeOrAdmin() || isPmRole(); }   /* admins, the office, PMs / APMs */
function custOk(p){
  if (!p || !myEmail()) return false;
  if (canStaff()) return true;
  var u = meU(); if (!u) return false;
  var est = /estimat/i.test(role()) || /estimat/i.test(s(u.role)) || /estimat/i.test(s(u.profile));
  var mine = [p.estimator, p.estimatorName, p.salesRep, p.createdBy].map(low).filter(Boolean);
  return est && mine.some(function(n){ return n === low(u.name) || n === low(u.email); });
}

/* ── subs and rows ── */
function subs(){
  var h = H(); if (h && h.subsList) { try { return h.subsList(); } catch (e) {} }
  var seen = {}; return arr(crm().subs).concat(arr(crm().vendors)).filter(function(r){ if (!r.id || seen[r.id]) return false; seen[r.id] = 1; return r.isSub === true || (r.isSub === undefined && (r.trade || r.cat === 'Sub')); });
}
function subById(id){ id = s(id); if (!id) return null; return subs().find(function(r){ return s(r.id) === id; }) || arr(crm().subs).concat(arr(crm().vendors)).find(function(r){ return s(r.id) === id; }) || null; }
/* one person, two records (a CRM record + the 'SBP…' record of their bid-site sign-up, tied by portalAliases): the same sub */
function aliasIds(sb){
  if (!sb) return [];
  var all = arr(crm().subs).concat(arr(crm().vendors)), set = {}; [s(sb.id)].concat(arr(sb.portalAliases).map(s)).forEach(function(x){ if (x) set[x] = 1; });
  for (var k = 0; k < 2; k++) all.forEach(function(r){ var a = [s(r && r.id)].concat(arr(r && r.portalAliases).map(s)).filter(Boolean); if (a.some(function(x){ return set[x]; })) a.forEach(function(x){ set[x] = 1; }); });
  return Object.keys(set);
}
function sameSub(a, b){ return !!a && !!b && aliasIds(a).indexOf(s(b.id)) > -1; }
/* duplicates of one person count once — the CRM record (not the 'SBP…' one) stands for them */
function oneEach(list){ var out = []; list.forEach(function(x){ var j = out.findIndex(function(o){ return sameSub(o, x); }); if (j < 0) out.push(x); else if (/^SBP/.test(s(out[j].id)) && !/^SBP/.test(s(x.id))) out[j] = x; }); return out; }
/* exact name only (case / punctuation aside), and only when ONE sub (or one person's alias records) has it */
function exactSub(name){ var n = norm(name); if (!n) return null; var hits = oneEach(subs().filter(function(x){ return norm(x.name) === n || (s(x.company) && norm(x.company) === n); })); return hits.length === 1 ? hits[0] : null; }
function nearSubs(name){
  var n = norm(name); if (!n) return [];
  var first = n.split(' ')[0];
  return oneEach(subs().filter(function(x){ var a = norm(x.name), c = norm(x.company); return (a && (a.indexOf(n) > -1 || n.indexOf(a) > -1 || (first.length >= 3 && a.split(' ')[0] === first))) || (c && (c.indexOf(n) > -1 || n.indexOf(c) > -1)); })).slice(0, 3);
}
function isRemoved(r){ return !!r && (/^removed/i.test(s(r.status)) || !!s(r.removedAt)); }
function isLive(r){ return !!r && !isRemoved(r) && !/reject|declin/i.test(s(r.status)) && r.deleted !== true; }
function rowIs(r, sb){ if (!r || !sb) return false; var rid = s(r.subId || r.vendorId); if (rid) return aliasIds(sb).indexOf(rid) > -1;   /* subId, then an alias id */ var n = norm(r.name || r.sub || r.vendor || r.company); return !!n && (n === norm(sb.name) || (!!s(sb.company) && n === norm(sb.company))); }
function buildRow(sb, trade, o){
  o = o || {};
  return { id: 'PSB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), subId: s(sb.id), name: s(sb.name), trade: s(trade) || s(sb.trade), bidAmt: '', status: o.status || 'Awarded',
    w9: !!sb.w9, insured: !!sb.coi, addedBy: o.by || me(), addedDate: today(), addedVia: o.via || '' };
}
function revive(r, by, status){
  if (!isRemoved(r)) return r;
  var q = Object.assign({}, r);
  q.removedLog = arr(r.removedLog).concat([{ at: s(r.removedAt), by: s(r.removedBy), status: s(r.prevStatus) }]).slice(-20);
  delete q.removedAt; delete q.removedBy;
  q.status = status && !/^removed/i.test(status) ? status : (s(r.prevStatus) && !/^removed/i.test(r.prevStatus) ? r.prevStatus : 'Awarded');
  q.restoredAt = nowIso(); q.restoredBy = by || me();
  return q;
}
function archive(r, by){
  if (!r || isRemoved(r)) return r;
  return Object.assign({}, r, { prevStatus: s(r.status), status: 'Removed', removedAt: nowIso(), removedBy: s(by) || me() });
}
/* the one way a sub goes on a job: q = a copy of the job (changed in place). → 'added' | 'restored' | 'already' */
function applyAdd(q, sb, trade, o){
  o = o || {};
  q.subs = arr(q.subs).slice();
  var live = q.subs.findIndex(function(r){ return rowIs(r, sb) && !isRemoved(r); });
  if (live > -1) { var r = Object.assign({}, q.subs[live]); if (!s(r.subId)) r.subId = s(sb.id); if (s(trade) && !s(r.trade)) r.trade = s(trade); q.subs[live] = r; return 'already'; }
  var old = q.subs.findIndex(function(r){ return rowIs(r, sb); });
  if (old > -1) { var x = revive(q.subs[old], o.by, o.status); x.subId = s(sb.id); if (s(trade)) x.trade = s(trade); q.subs[old] = x; return 'restored'; }
  q.subs.push(buildRow(sb, trade, o)); return 'added';
}
function applyRemove(q, sb, by){
  var n = 0; q.subs = arr(q.subs).map(function(r){ if (rowIs(r, sb) && !isRemoved(r)) { n++; return archive(r, by); } return r; }); return n;
}
function save(pid, fn){
  var h = H(); if (!h || !h.saveProjects) { toast('Not ready yet — try again in a moment.', true); return Promise.resolve(false); }
  var o = {}; o[pid] = fn; return h.saveProjects(o, { person: true }).then(function(){ return true; });
}
function addToJob(pid, subId, trade, o){
  var sb = subById(subId); if (!sb) { toast('That sub is not in the Subs list.', true); return Promise.resolve(null); }
  if (!proj(pid)) { toast('That job is not loaded yet.', true); return Promise.resolve(null); }
  var res = null; o = Object.assign({ via: 'sub profile', by: me() }, o || {});
  return save(pid, function(q){ res = applyAdd(q, sb, trade, o); }).then(function(ok){
    if (!ok) return null;
    log('add', { pid: pid, subId: subId, res: res, via: o.via });
    if (res === 'added' || res === 'restored') added(pid, subId);
    return res;
  });
}
function removeFromJob(pid, subId){
  var sb = subById(subId) || { id: subId, name: '' }; var n = 0;
  return save(pid, function(q){ n = applyRemove(q, sb, me()); }).then(function(){ log('remove', { pid: pid, subId: subId, n: n }); return n; });
}
/* "You've been added to <job>": the server decides (portal login, weekday, once) — subs only */
var TOLD = {};
function added(pid, subId){
  var k = pid + '|' + subId; if (!subId || TOLD[k]) return; TOLD[k] = 1;
  var sb = subById(subId); if (!sb || !okEmail(sb.email)) { log('notify-skip', { pid: pid, subId: subId, why: 'no e-mail' }); return; }
  /* the job's save reaches the cloud a moment later: "not on the job" is asked again (twice, 15 s apart) — no timer otherwise */
  var tries = 0;
  (function ask(){ setTimeout(function(){ tries++; api({ action: 's-job-added', projectId: pid, subId: subId }).then(function(r){ var sk = s(r.data && r.data.skipped); log('notify', { pid: pid, subId: subId, sent: !!(r.data && r.data.sent), skipped: sk, tries: tries }); if (sk === 'not on the job' && tries < 3) ask(); }); }, tries ? 15000 : 4000); })();
}
function closedJob(p){ return !p || p.deleted === true || /lost|dead|cancel|complete|closed|archiv|void/i.test(s(p.status)); }
function jobsOf(subId){
  var sb = subById(subId) || { id: subId }; var on = [], gone = [];
  projects().forEach(function(p){
    var mine = arr(p.subs).filter(function(r){ return rowIs(r, sb); }); if (!mine.length) return;
    var live = mine.filter(isLive)[0];
    var it = { pid: s(p.id), name: s(p.name) || 'Job', po: s(p.autoPO || p.po), address: s(p.address), jobStatus: s(p.status), trade: s((live || mine[0]).trade), status: s((live || mine[0]).status) };
    if (live) on.push(it); else if (mine.some(isRemoved)) gone.push(it);
  });
  return { on: on, gone: gone };
}

/* ── styles (no navy) ── */
function css(){
  if (D.getElementById('gcsj-css')) return;
  var st = D.createElement('style'); st.id = 'gcsj-css';
  st.textContent = '.gcsj-card{border:1px solid #d6dde6;border-left:3px solid #0f766e;border-radius:8px;padding:10px 12px;margin-top:10px;background:#fff;color:#1f2937;font-size:12px}'
    + '.gcsj-h{font-weight:800;font-size:13px;margin:2px 0 6px}.gcsj-cta{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}'
    + '.gcsj-btn{background:#fff;color:#0f766e;border:1px solid #0f766e;border-radius:7px;padding:6px 11px;font:700 12px inherit;font-family:inherit;cursor:pointer}'
    + '.gcsj-btn.g{background:#0f766e;color:#fff}.gcsj-btn.r{color:#b42318;border-color:#e4a3a0}.gcsj-btn[disabled]{opacity:.5}'
    + '.gcsj-job{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #eef1f5}.gcsj-job .gcsj-open{flex:1;text-align:left;background:none;border:none;color:#0f766e;font:700 12px inherit;font-family:inherit;cursor:pointer;padding:0}'
    + '.gcsj-muted{color:#64748b;font-size:11px}.gcsj-note{background:#FFF8E6;border:1px solid #F0D58A;border-radius:7px;padding:6px 8px;color:#5B3B00;font-size:11px;margin:4px 0}'
    + '.gcsj-pick{display:block;width:100%;text-align:left;border:1px solid #d6dde6;border-radius:7px;background:#fff;padding:8px;margin:4px 0;cursor:pointer;font:13px inherit;font-family:inherit;color:#1f2937}.gcsj-pick.on{border-color:#0f766e;background:#ecfdf5}'
    + '.gcsj-inp{width:100%;box-sizing:border-box;padding:8px;border:1px solid #cbd5e1;border-radius:7px;font:14px inherit;font-family:inherit;margin:4px 0}'
    + '#gcCustPortalBtn{background:#fff;color:#0f766e;border:1px solid #0f766e;cursor:pointer;padding:6px 13px;border-radius:7px;font-size:12px;font-weight:800;font-family:inherit}';
  D.head.appendChild(st);
}

/* ── 1 + 2. the sub's profile ── */
var LINKS = {};   /* subId → { state, at, url, checked } */
function linkText(id){
  var L = LINKS[id]; if (!L || (!L.state && !L.err)) return 'Checking…';
  if (L.err) return 'Could not check the link (' + esc(L.err) + ')';
  if (L.state === 'opened') return 'Link opened ' + esc(ago(L.viewed));
  if (L.state === 'sent') return 'Link sent ' + esc(ago(L.sent)) + ' · not opened yet';
  if (L.state === 'made') return 'Link made · not sent yet';
  return 'No portal link yet';
}
function checkLink(id, force){
  var L = LINKS[id]; if (!force && L && Date.now() - L.checked < 60000) return;
  LINKS[id] = Object.assign({}, L || {}, { checked: Date.now() });
  api({ action: 's-link', subId: id }).then(function(r){
    var d = r.data || {};
    LINKS[id] = r.ok ? { checked: Date.now(), state: d.viewed ? 'opened' : d.sent ? 'sent' : d.active ? 'made' : 'none', url: s(d.url), viewed: d.viewed, sent: d.sent } : { checked: Date.now(), err: s(d.error) || 'error' };
    Array.prototype.forEach.call(D.querySelectorAll('[data-gcsj-sub="' + id.replace(/"/g, '') + '"] [data-gcsj-link]'), function(el){ el.innerHTML = linkText(id); el.setAttribute('data-gcsj-link', LINKS[id].state || 'error'); });
  });
}
/* job rows with no subId whose name is not exactly one sub, but is near this one (its alias records count as this sub) */
function untiedFor(sb){
  var out = [];
  projects().forEach(function(p){
    if (closedJob(p)) return;
    arr(p.subs).forEach(function(r){
      if (!r || s(r.subId) || s(r.vendorId) || !isLive(r) || !s(r.name) || exactSub(r.name)) return;
      if (nearSubs(r.name).some(function(c){ return sameSub(c, sb); })) out.push({ pid: s(p.id), job: s(p.name) || 'Job', rid: s(r.id), name: s(r.name) });
    });
  });
  return out.slice(0, 10);
}
function profileHtml(w){
  css();
  var id = s(w && w.id); if (!id) return '';
  checkLink(id);
  var sb = subById(id) || w, J = jobsOf(id), staff = canStaff();
  var h = '<section class="gcsj-card" data-gcsj-sub="' + esc(id) + '">';
  h += '<div class="gcsj-h">🔗 Sub portal</div><div data-gcsj-link="' + esc((LINKS[id] && LINKS[id].state) || 'checking') + '">' + linkText(id) + '</div>';
  h += '<div class="gcsj-cta"><button type="button" class="gcsj-btn g" data-gcsj="send">' + (okEmail(sb.email) ? '✉️ Send link (' + esc(sb.email) + ')' : '💬 Send link (text)') + '</button><button type="button" class="gcsj-btn" data-gcsj="copy">Copy link</button>'
    + (staff ? '<button type="button" class="gcsj-btn" data-gcsj="preview">👁 View their portal</button>' : '') + '</div>';
  if (!okEmail(sb.email)) h += '<div class="gcsj-muted">No e-mail on file — the link goes by text from your phone, or copy it.</div>';
  h += '<div class="gcsj-h" style="margin-top:10px">🏗 Jobs (' + J.on.length + ')</div>';
  if (!J.on.length) h += '<div class="gcsj-muted">Not on any job yet. ➕ Add to a job and it shows in their portal.</div>';
  J.on.forEach(function(j){
    h += '<div class="gcsj-job" data-gcsj-job="' + esc(j.pid) + '"><button type="button" class="gcsj-open" data-gcsj="open" data-pid="' + esc(j.pid) + '">' + esc(j.name) + (j.po ? ' · PO ' + esc(j.po) : '') + (j.address ? '<span class="gcsj-muted"> · ' + esc(j.address) + '</span>' : '') + '</button>'
      + '<span class="gcsj-muted">' + esc([j.trade, j.status].filter(Boolean).join(' · ')) + '</span>'
      + (staff ? '<button type="button" class="gcsj-btn r" data-gcsj="remove" data-pid="' + esc(j.pid) + '">Remove from job</button>' : '') + '</div>';
  });
  if (staff) h += '<div class="gcsj-cta"><button type="button" class="gcsj-btn g" data-gcsj="add">➕ Add to a job</button></div>';
  var U = staff ? untiedFor(sb) : [];
  if (U.length) {
    h += '<div class="gcsj-h" style="margin-top:10px">Not tied yet (' + U.length + ')</div><div class="gcsj-muted">These job rows carry a name like this sub but no link to the Subs list, so the jobs are not in their portal. Tie one only if it is them.</div>';
    U.forEach(function(u){ h += '<div class="gcsj-job" data-gcsj-untied="' + esc(u.pid) + '"><span style="flex:1">' + esc(u.job) + ' — row “' + esc(u.name) + '”</span><button type="button" class="gcsj-btn g" data-gcsj="rowlink" data-pid="' + esc(u.pid) + '" data-row="' + esc(u.rid) + '" data-rname="' + esc(u.name) + '" data-sub="' + esc(sb.id) + '">Link to ' + esc(sb.name) + '</button></div>'; });
  }
  if (J.gone.length) h += '<div class="gcsj-muted" data-gcsj-gone="' + J.gone.length + '">Removed earlier (kept in records): ' + J.gone.map(function(j){ return esc(j.name); }).join(', ') + '</div>';
  return h + '</section>';
}
function sheet(id, title, back){
  var h = H(); if (h && h.sheet) return h.sheet(id, title, back);
  var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = id; ov.className = '_gcSheetOv gcsub-sheet'; ov.setAttribute('data-gc-keep', '');
  ov.innerHTML = '<div class="gcsub-head"><button type="button" class="gcsub-back" data-x="back">‹ Back</button><b class="gcsub-title">' + esc(title) + '</b><button type="button" class="gcsub-x" data-x="close">✕</button></div><div class="gcsub-body"></div>';
  D.body.appendChild(ov);
  function close(){ ov.remove(); if (back) try { back(); } catch (e) {} }
  ov.querySelector('[data-x=back]').onclick = close; ov.querySelector('[data-x=close]').onclick = function(){ ov.remove(); };
  return { el: ov, body: ov.querySelector('.gcsub-body'), close: close };
}
function pickJobSheet(subId){
  var sb = subById(subId); if (!sb) return toast('That sub is not in the Subs list.', true);
  css();
  var sh = sheet('gcsj-pick', '➕ Add ' + (sb.name || 'this sub') + ' to a job');
  sh.el.setAttribute('data-gcsj-sheet', 'pick');
  var chosen = '';
  sh.body.innerHTML = '<input class="gcsj-inp" id="gcsj-q" placeholder="Search jobs — name, PO or address" autocomplete="off"><label class="gcsj-muted">Trade<input class="gcsj-inp" id="gcsj-trade" value="' + esc(sb.trade || '') + '"></label><div id="gcsj-list"></div><div class="gcsj-cta"><button type="button" class="gcsj-btn g" id="gcsj-go" disabled>Add to job</button></div>';
  var q = sh.body.querySelector('#gcsj-q'), list = sh.body.querySelector('#gcsj-list'), go = sh.body.querySelector('#gcsj-go');
  function paint(){
    var t = low(q.value), on = {}; jobsOf(subId).on.forEach(function(j){ on[j.pid] = 1; });
    var L = projects().filter(function(p){ return !closedJob(p) && (!t || [p.name, p.autoPO, p.po, p.address, p.client].some(function(v){ return low(v).indexOf(t) > -1; })); }).slice(0, 40);
    list.innerHTML = L.length ? L.map(function(p){ var id = s(p.id); return '<button type="button" class="gcsj-pick' + (id === chosen ? ' on' : '') + '" data-pid="' + esc(id) + '"' + (on[id] ? ' disabled' : '') + '><b>' + esc(p.name || 'Job') + '</b>' + (p.autoPO ? ' · PO ' + esc(p.autoPO) : '') + '<div class="gcsj-muted">' + esc(p.address || '') + (on[id] ? ' · already on this job' : '') + '</div></button>'; }).join('') : '<div class="gcsj-muted">No active job matches.</div>';
    go.disabled = !chosen;
  }
  q.addEventListener('input', paint);
  list.addEventListener('click', function(e){ var b = e.target.closest('[data-pid]'); if (!b || b.disabled) return; chosen = b.getAttribute('data-pid'); paint(); });
  go.addEventListener('click', function(){
    if (!chosen) return; go.disabled = true;
    var p = proj(chosen);
    addToJob(chosen, subId, sh.body.querySelector('#gcsj-trade').value, { via: 'sub profile' }).then(function(res){
      if (!res) { go.disabled = false; return; }
      toast(res === 'already' ? (sb.name + ' is already on ' + (p && p.name || 'that job')) : (sb.name + ' added to ' + (p && p.name || 'the job') + ' — it shows in their portal'));
      sh.el.remove(); repaintProfiles();
    });
  });
  paint(); try { q.focus(); } catch (e) {}
  return sh;
}
function removeSheet(pid, subId){
  var sb = subById(subId) || { name: 'this sub' }, p = proj(pid) || {};
  var sh = sheet('gcsj-remove', 'Remove from job');
  sh.el.setAttribute('data-gcsj-sheet', 'remove');
  sh.body.innerHTML = '<div class="gcsj-note">Take <b>' + esc(sb.name) + '</b> off <b>' + esc(p.name || 'this job') + '</b>? The job leaves their portal. The row is archived (not deleted); signed papers stay in the records.</div><div class="gcsj-cta"><button type="button" class="gcsj-btn r" id="gcsj-rm">Remove from job</button><button type="button" class="gcsj-btn" id="gcsj-keep">Keep</button></div>';
  sh.body.querySelector('#gcsj-keep').onclick = function(){ sh.el.remove(); };
  sh.body.querySelector('#gcsj-rm').onclick = function(){ this.disabled = true; removeFromJob(pid, subId).then(function(n){ toast(n ? 'Removed — archived; the job left their portal' : 'Nothing to remove'); sh.el.remove(); repaintProfiles(); }); };
  return sh;
}
function repaintProfiles(){
  /* React repaints the host when its html changes (the jobs list); this is for a host React has not re-rendered yet */
  setTimeout(function(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gcsj-host]'), function(el){ var w = subById(el.getAttribute('data-gcsj-host')); if (w) { var html = profileHtml(w); if (el.innerHTML !== html) el.innerHTML = html; } }); }, 600);
}
function sendLink(subId, btn){
  var sb = subById(subId); if (!sb) return;
  if (!okEmail(sb.email)) { var h = H(); if (h && h.link) return h.link(sb, null); return; }
  if (btn) btn.disabled = true;
  api({ action: 's-link-send', subId: subId }).then(function(r){ if (btn) btn.disabled = false; toast(r.ok ? 'Portal link e-mailed to ' + sb.email : (r.data.error || 'Not sent'), !r.ok); checkLink(subId, true); });
}
function copyLink(subId){
  var h = H(), why = '';
  api({ action: 's-link', subId: subId }).then(function(r){
    if (r.ok && r.data.url) return r.data.url;
    return api({ action: 's-link', subId: subId, op: 'create' }).then(function(x){ why = s(x.data && x.data.error); return x.ok ? x.data.url : ''; });
  }).then(function(u){ if (!u) return toast(why || 'Could not make the link.', true);   /* patch SUBLINKSAY: the reason */ if (h && h.copy) h.copy(u); LINKS[subId] = null; checkLink(subId, true); });
}
var LAST_PREVIEW = null;
function openPreview(body, label){
  return api(body).then(function(r){
    if (!r.ok || !r.data.url) { toast(r.data.error || 'Could not open the preview.', true); return null; }
    LAST_PREVIEW = { at: nowIso(), kind: body.action, url: r.data.url };
    try { W.open(r.data.url, '_blank', 'noopener'); } catch (e) {}
    toast('👁 ' + label + ' — read-only preview opened (15 minutes)');
    return r.data.url;
  });
}
function previewSub(subId){ if (!canStaff()) return toast('Only an admin, the office or a PM can view a sub\'s portal.', true); return openPreview({ action: 's-sub-preview', subId: subId }, 'Their portal'); }

/* ── 5. 🏠 Customer portal (job header) ── */
function custBtnHtml(p){ return custOk(p) ? '<button type="button" id="gcCustPortalBtn" data-gcsj="cust" data-pid="' + esc(p.id) + '">🏠 Customer portal</button>' : ''; }
function custSheet(pid){
  var p = proj(pid); if (!p) return toast('That job is not loaded yet.', true);
  if (!custOk(p)) return toast('Only an admin, the office, a PM or the job\'s estimator opens the customer portal card.', true);
  css();
  var h0 = H(), sh = sheet('gcsj-cust', '🏠 Customer portal — ' + (p.client || p.name || ''));
  sh.el.setAttribute('data-gcsj-sheet', 'cust'); sh.el.setAttribute('data-pid', pid);
  var info = null;
  function reopen(){ custSheet(pid); }
  function paint(){
    var u = h0 && h0.unreadOf ? h0.unreadOf(pid) : { customer: 0 };
    var x = '<section class="gcsj-card" style="margin-top:0"><div class="gcsj-h">Login</div>';
    if (!info) x += '<div class="gcsj-muted">Checking…</div>';
    else if (info.err) x += '<div class="gcsj-note">' + esc(info.err) + '</div>';
    else {
      x += info.loginWorks ? '<div data-gcsj-login="yes">Login: <b>' + esc(info.email || info.phone) + '</b>' + (info.email && info.phone ? ' or <b>' + esc(info.phone) + '</b>' : '') + ' · starter password = first name · changed: <b>' + (info.changed ? 'yes' : 'no') + '</b></div>'
        : '<div class="gcsj-note" data-gcsj-login="no">⚠ ' + esc(info.why || 'No portal login yet.') + '</div>';
      var sent = info.sentAt || p.portalSentAt, via = info.sentVia || p.portalSentVia;
      x += '<div data-gcsj-sent="' + (sent ? 'yes' : 'no') + '">' + (sent ? 'Sent ' + esc(ago(sent)) + (via ? ' (' + esc(via) + ')' : '') : 'Not sent yet') + ' · ' + (info.viewedAt ? '<span data-gcsj-opened="yes">opened ' + esc(ago(info.viewedAt)) + '</span>' : '<span data-gcsj-opened="no">not opened yet</span>') + '</div>';
    }
    x += '</section><div class="gcsj-cta">' + (info && info.loginWorks ? '<button type="button" class="gcsj-btn g" data-gcsj="welcome" data-pid="' + esc(pid) + '">📨 Send welcome / login</button>' : '')
      + '<button type="button" class="gcsj-btn" data-gcsj="cmsgs" data-pid="' + esc(pid) + '">💬 Messages' + (u.customer ? ' (' + u.customer + ' new)' : '') + '</button>'
      + '<button type="button" class="gcsj-btn" data-gcsj="cpreview" data-pid="' + esc(pid) + '">👁 View their portal</button></div>'
      + '<div class="gcsj-muted">The preview shows exactly what the customer sees — read only (nothing is signed, paid or sent).</div>'
      + (W._gcPortalJob ? W._gcPortalJob.sheetHtml(pid) : '');   /* patch PORTALJOB: 👤 What the customer sees (Only this job ON here) */
    sh.body.innerHTML = x;
  }
  paint();
  api({ action: 's-login', projectId: pid }).then(function(r){ info = r.ok ? r.data : { err: s(r.data && r.data.error) || 'Could not load the login.' }; paint(); });
  sh.body.addEventListener('click', function(e){
    var b = e.target.closest('[data-gcsj]'); if (!b) return; e.stopPropagation();
    var a = b.getAttribute('data-gcsj');
    if (a === 'welcome' && h0 && h0.welcome) { sh.el.remove(); return h0.welcome(pid, reopen); }
    if (a === 'cmsgs' && h0 && h0.thread) { sh.el.remove(); return h0.thread(pid, 'c', 'Customer — ' + (p.client || ''), reopen); }
    if (a === 'cpreview') return openPreview({ action: 's-cust-preview', projectId: pid }, 'The customer\'s portal');
  });
  return sh;
}

/* ── 3. the 💎 project hub's 👷 Subs tab (its old list lived in this browser only: migrated on read) ── */
function hubKey(pid){ return 'gc_hub_' + pid + '_subs'; }
function hubLocal(pid){ try { var v = JSON.parse(localStorage.getItem(hubKey(pid)) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function hubLocalSet(pid, v){ try { localStorage.setItem(hubKey(pid), JSON.stringify(v)); } catch (e) {} }
var MIGR = {};
function hubTabHtml(pid, hubSubs){
  var p = proj(pid) || {}, rows = arr(p.subs).filter(isLive), local = arr(hubSubs);
  var h = '';
  rows.forEach(function(r){
    var sb = r.subId ? subById(r.subId) : exactSub(r.name);
    h += '<div style="padding:10px;border-bottom:1px solid #2b3a4a;display:flex;align-items:center;gap:10px;" data-gcsj-hubrow="' + esc(s(r.subId)) + '"><div style="flex:1;"><div style="font-weight:700;color:#fff;font-size:13px;">' + esc(r.name || (sb && sb.name) || 'Sub') + '</div><div style="font-size:11px;color:#9fb0c2;margin-top:2px;">' + esc([r.trade, r.status].filter(Boolean).join(' · ')) + (sb ? '' : ' · ⚠ not tied to a sub in the Subs list') + '</div></div>'
      + (sb ? '<button type="button" data-gcsj="remove" data-pid="' + esc(pid) + '" data-sub="' + esc(sb.id) + '" style="background:none;border:1px solid #6b3b3b;color:#f3b0a8;border-radius:6px;cursor:pointer;font-size:11px;padding:4px 8px;">Remove from job</button>'
        : nearSubs(r.name).map(function(c){ return '<button type="button" data-gcsj="rowlink" data-pid="' + esc(pid) + '" data-row="' + esc(s(r.id)) + '" data-rname="' + esc(s(r.name)) + '" data-sub="' + esc(c.id) + '" style="background:#0f766e;color:#fff;border:none;border-radius:6px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;">Link to ' + esc(c.name) + '</button>'; }).join('')) + '</div>';
  });
  local.forEach(function(x, i){
    if (!x || x.removedAt || x.migratedAt) return;
    var sb = x.subId ? subById(x.subId) : exactSub(x.name);
    if (sb) {   /* tied by subId or the exact name: migrate (once) */
      var k = pid + '|' + i; if (!MIGR[k]) { MIGR[k] = 1; setTimeout(function(){ migrate(pid, i, sb.id); }, 0); }
      return;
    }
    var near = nearSubs(x.name);
    h += '<div style="padding:10px;border-bottom:1px solid #2b3a4a;" data-gcsj-unlinked="' + i + '"><div style="font-weight:700;color:#fff;font-size:13px;">' + esc(x.name) + '</div><div style="font-size:11px;color:#9fb0c2;">' + esc(x.trade || '') + '</div>'
      + '<div class="gcsub-note" style="font-size:11px;color:#F0D58A;margin-top:4px;">⚠ This row is not tied to a sub in the Subs list — add the sub there (same name) to give them a portal.</div>'
      + near.map(function(c){ return '<button type="button" data-gcsj="hublink" data-pid="' + esc(pid) + '" data-i="' + i + '" data-sub="' + esc(c.id) + '" style="margin:4px 6px 0 0;background:#0f766e;color:#fff;border:none;border-radius:6px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;">Link to ' + esc(c.name) + '</button>'; }).join('') + '</div>';
  });
  return h || '<div style="color:#9fb0c2;font-size:12px;padding:8px 0;">No subs on this job yet — + Add Sub puts one on the job (and in their portal).</div>';
}
/* a job row with no subId (and no single exact-name sub): one tap ties it — the row itself keeps its name, trade, dates; nothing is guessed */
function rowIndex(p, rid, rname){ var L = arr(p && p.subs); var i = rid ? L.findIndex(function(r){ return r && s(r.id) === rid; }) : -1; return i > -1 ? i : L.findIndex(function(r){ return r && !s(r.subId) && !s(r.vendorId) && s(r.name) === rname; }); }
function linkRow(pid, rid, rname, subId){
  var q0 = proj(pid), sb = subById(subId); if (!q0 || !sb) return Promise.resolve(null);
  if (rowIndex(q0, rid, rname) < 0) return Promise.resolve(null);
  var res = null, live = false;
  return save(pid, function(q){
    q.subs = arr(q.subs).slice(); var i = rowIndex(q, rid, rname); if (i < 0) return;
    if (s(q.subs[i].subId)) { res = 'already'; return; }
    var row = Object.assign({}, q.subs[i], { subId: s(sb.id), linkedAt: nowIso(), linkedBy: me() });
    if (!row.w9 && sb.w9) row.w9 = true; if (!row.insured && sb.coi) row.insured = true;
    q.subs[i] = row; res = 'linked'; live = isLive(row);
  }).then(function(ok){ if (!ok) return null; log('rowlink', { pid: pid, subId: sb.id, name: rname, res: res }); if (res === 'linked' && live) added(pid, s(sb.id)); repaintProfiles(); return res; });
}
function migrate(pid, i, subId){
  var L = hubLocal(pid), x = L[i]; if (!x || x.migratedAt) return Promise.resolve(null);
  return addToJob(pid, subId, x.trade, { via: 'project hub (moved from this browser)' }).then(function(res){
    if (!res) return null;
    L = hubLocal(pid); if (L[i]) { L[i] = Object.assign({}, L[i], { subId: subId, migratedAt: nowIso() }); hubLocalSet(pid, L); }
    try { if (W.gcProjectHub && W.gcProjectHub.setTab) W.gcProjectHub.setTab('subs', pid); } catch (e) {}
    return res;
  });
}

/* ── 6. the job's Subs & Vendors form: E-mail / Phone / Contact from the sub's profile ── */
var FILL = ['email', 'phone', 'contact'];
function fillFrom(f, sb){
  var auto = Object.assign({}, f._sjAuto || {});
  FILL.forEach(function(k){
    var v = k === 'contact' ? s(sb.contact || sb.ownerName) : s(sb[k]);
    if (!v) return;
    if (!s(f[k]) || (auto[k] !== undefined && s(f[k]) === s(auto[k]))) { f[k] = v; auto[k] = v; }   /* only an empty field, or one this filled */
  });
  f._sjAuto = auto; return f;
}
function pick(Bt, name){
  var f = Object.assign({}, Bt, { name: name }), sb = exactSub(name);
  if (sb) { f.subId = s(sb.id); return fillFrom(f, sb); }
  if (f._sjAuto && f.subId) { delete f.subId; FILL.forEach(function(k){ if (f._sjAuto[k] !== undefined && s(f[k]) === s(f._sjAuto[k])) f[k] = ''; }); f._sjAuto = {}; }
  return f;
}
function prefill(V, row){
  var f = Object.assign({}, V), sb = row && s(row.subId) ? subById(row.subId) : exactSub(V.name);
  if (!sb) return f;
  f.subId = s(sb.id); return fillFrom(f, sb);
}
function linkForm(Bt){
  var f = Object.assign({}, Bt); delete f._sjAuto;
  if (!s(f.subId)) { var sb = exactSub(f.name); if (sb) f.subId = s(sb.id); }
  return f;
}
function findRow(list, f){ var sb = s(f.subId) ? (subById(f.subId) || { id: f.subId }) : null; if (!sb) return -1; var i = arr(list).findIndex(function(r){ return rowIs(r, sb) && !isRemoved(r); }); return i > -1 ? i : list.findIndex(function(r){ return r && rowIs(r, sb); }); }
function formSaved(pid, row, isNew){ if (row && s(row.subId) && isNew) { log('form-add', { pid: pid, subId: row.subId }); added(pid, s(row.subId)); } }
function emailHint(e, Bt){
  try {
    var sb = s(Bt && Bt.subId) ? subById(Bt.subId) : exactSub(Bt && Bt.name); if (!sb) return null;
    if (okEmail(sb.email)) return null;
    var typed = s(Bt.email);
    if (okEmail(typed)) return e.jsx('button', { type: 'button', 'data-gcsj-saveemail': s(sb.id), style: { marginTop: 4, background: '#fff', color: '#0f766e', border: '1px solid #0f766e', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' },
      onClick: function(){ var h = H(); if (!h || !h.changeSub) return; h.changeSub(sb.id, function(q){ if (!okEmail(q.email)) q.email = typed; }).then(function(){ toast('Saved to ' + sb.name + '\'s profile'); }); }, children: 'Save to ' + sb.name + '\'s profile' });
    return e.jsx('div', { 'data-gcsj-noemail': s(sb.id), style: { fontSize: 10, color: '#8a5a00', marginTop: 3 }, children: 'No e-mail on ' + sb.name + '\'s profile — add one there to send their portal link.' });
  } catch (x) { return null; }
}

/* ── clicks ── */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('[data-gcsj]'); if (!b) return;
  if (b.closest('#gcsj-cust')) return;   /* the customer sheet has its own */
  var a = b.getAttribute('data-gcsj'), host = b.closest('[data-gcsj-sub]'), subId = b.getAttribute('data-sub') || (host && host.getAttribute('data-gcsj-sub')) || '', pid = b.getAttribute('data-pid') || '';
  if (a === 'send') return sendLink(subId, b);
  if (a === 'copy') return copyLink(subId);
  if (a === 'preview') return previewSub(subId);
  if (a === 'open') { try { if (W._setView) W._setView('projects'); if (W._navToJob) W._navToJob(pid); } catch (x) {} return; }
  if (a === 'add') { if (!canStaff()) return toast('Only an admin, the office or a PM adds a sub to a job here.', true); return pickJobSheet(subId); }
  if (a === 'remove') { if (!canStaff()) return toast('Only an admin, the office or a PM takes a sub off a job.', true); return removeSheet(pid, subId); }
  if (a === 'rowlink') { if (!canStaff()) return toast('Only an admin, the office or a PM ties a job row to a sub.', true); b.disabled = true; return linkRow(pid, b.getAttribute('data-row') || '', b.getAttribute('data-rname') || '', subId).then(function(r){ if (r) toast('Linked — the job is in ' + ((subById(subId) || {}).name || 'their') + ' portal'); try { if (W.gcProjectHub && W.gcProjectHub.setTab && D.getElementById('gc-projhub-root')) W.gcProjectHub.setTab('subs', pid); } catch (x) {} }); }
  if (a === 'hublink') { var i = +b.getAttribute('data-i'); b.disabled = true; return migrate(pid, i, subId).then(function(r){ if (r) toast('Linked — the job is in their portal'); }); }
  if (a === 'cust') return custSheet(pid);
}, true);

W._gcSubJobs = { MARK: MARK, canStaff: canStaff, custOk: custOk, subs: subs, subById: subById, exactSub: exactSub, nearSubs: nearSubs, isRemoved: isRemoved, isLive: isLive, rowIs: rowIs, aliasIds: aliasIds, sameSub: sameSub, linkRow: linkRow,
  buildRow: buildRow, applyAdd: applyAdd, applyRemove: applyRemove, archive: archive, revive: revive, addToJob: addToJob, removeFromJob: removeFromJob, added: added, jobsOf: jobsOf,
  profileHtml: profileHtml, pickJob: pickJobSheet, previewSub: previewSub, custBtnHtml: custBtnHtml, custSheet: custSheet, hubTabHtml: hubTabHtml, migrate: migrate,
  pick: pick, prefill: prefill, linkForm: linkForm, findRow: findRow, formSaved: formSaved, emailHint: emailHint, checkLink: checkLink,
  state: function(){ return { log: LOG.slice(-30), links: LINKS, lastPreview: LAST_PREVIEW, staff: canStaff() }; } };
})();
