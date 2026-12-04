/* ═══ patch PMTRACK (__GC_PATCH_PMTRACK__) ═══ who gets a job and its lead credit, and the job's assignment history.
   Owner 12/4, on a Bidding job whose PM and "who brought it in" were the person who made its GrayCo Photos project:
   "we gave <PM> this job how do we track that better it should've never been made his job".
   Owner's rule: "its pms lead if it goes directly into crm as project appointment or photos without being in crm ever before" ·
   "all leads in crm have to go to a pm directed by admin". The rule itself is window.GCPmTrackCore (netlify/functions/_lib/pmtrack.js,
   the same file the server runs). Here, in the page:
     · ✏️ Edit Project, under the PM: "⚠ Needs a PM" when there is none; "❓ Own lead? Confirm / Not theirs" for an Admin / Owner while a
       PM's own lead waits (the pay reads it as a GrayCo lead until Confirm); "🕘 Assignment history" (who, when, from → to, why).
     · Only Admin / Owner / Office pick the PM (role, never a name). A PM can only put himself on a job he made himself as a new lead, and
       is asked for a short reason, inline. A PM choosing himself in "Who sourced this job" is "own lead — confirm", never credit by itself.
     · Every change of PM / lead owner / brought-in-by / commission source made by these screens and by the rules (GrayCo Photos import,
       a project / lead typed in, the lead-source pass) is added to job.assignLog (never purged).
     · Admin warnings: "Jobs where the PM / lead credit came only from GrayCo Photos (N)" — Keep / Change PM / Company lead, one tap each;
       "Own leads to confirm (N)"; "Lead credit that disagrees with the rule (N)". Past jobs are never changed by themselves.
   No timers, no cloud calls of its own (saves go through the CRM's normal job list).
   Console: window._gcPmTrack.counts() */
(function(){
'use strict';
var W = window, D = document;
if (W._gcPmTrack) return;
var PT = W.GCPmTrackCore; if (!PT) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function users(){ return arr(crm().users); }
function projects(){ return arr(crm().projects); }
function job(id){ return projects().filter(function(p){ return p && s(p.id) === s(id); })[0] || null; }
/* the signed-in person and what their ROLE allows */
function me(){
  var m = W._gcMeNow || crm().currentUser || {}, em = '';
  try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var u = PT.userNamed(users(), m.name) || (em ? PT.userNamed(users(), em) : null) || m;
  var authAdmin = false; try { authAdmin = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  var office = /office|bookkeep|accounting|reception/.test(low(u.role) + ' ' + low(u.title)) || /^office@/.test(em);
  var admin = PT.isAdminOwner(u) || (authAdmin && !office);
  return { u: u, name: s(u.name || m.name), admin: admin, priv: admin || office || PT.isPrivileged(u) };
}
/* everything "never in the CRM before" is checked against, from the lists the page has */
function records(){
  var c = crm();
  return PT.recordsFrom({ projects: c.projects, leads: arr(c.leads).length ? c.leads : W._gcLeadsState, customers: arr(c.customers).length ? c.customers : W._graycoCustomers,
    schedule: c.schedule, bids: [].concat(arr(c.bids), arr(W._gcBidsState)), inbox: arr(W._gcLeadInboxItems || W._gcInboxItems), calls: arr(W._gcCallLog), texts: arr(W._gcTextThreads) });
}
function manual(what){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(what); } catch (e) {} setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
/* change one job through the CRM's own list (history added); fn(copy) → changed copy, or false */
function saveJob(id, fn, meta){
  var set = W._setProjects; if (typeof set !== 'function') return false;
  manual('assignment');
  var ok = false;
  set(function(prev){ return arr(prev).map(function(p){
    if (!p || s(p.id) !== s(id)) return p;
    var q = fn(Object.assign({}, p)); if (!q) return p;
    q = PT.withHistory(p, q, meta); q.updatedAt = q.savedAt = nowIso(); ok = true; return q; }); });
  try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
  return ok;
}
function personEdit(q, f, v, by, was){ q._fe = Object.assign({}, q._fe || {}); q._fe[f] = { v: v, at: nowIso(), by: by, was: [s(was)].filter(Boolean) }; }

/* ── actions (role-gated here as well as in the screens) ── */
function confirmOwn(id){
  var m = me(); if (!m.admin) return { ok: false, error: 'Only an Admin / Owner confirms an own lead.' };
  var j = job(id); if (!j || !j.ownLeadClaim) return { ok: false, error: 'No own lead to confirm.' };
  var pm = s(j.ownLeadClaim.pm || j.pm);
  saveJob(id, function(q){ return Object.assign(q, PT.confirmFields(pm, m.name, nowIso(), q.ownLeadClaim)); }, { by: m.name, why: 'Own lead confirmed' });
  return { ok: true };
}
function notTheirs(id){
  var m = me(); if (!m.admin) return { ok: false, error: 'Only an Admin / Owner decides an own lead.' };
  var j = job(id); if (!j) return { ok: false, error: 'No such job.' };
  saveJob(id, function(q){ return Object.assign(q, PT.rejectFields(m.name, nowIso(), q.ownLeadClaim || { pm: q.pm })); }, { by: m.name, why: 'Not their own lead — a GrayCo lead' });
  return { ok: true };
}
/* review list: Keep (as is, decided by an admin) · Change PM · Company lead */
function keep(id){
  var m = me(); if (!m.admin) return { ok: false, error: 'Admins only.' };
  var j = job(id); if (!j) return { ok: false, error: 'No such job.' };
  var self = PT.storedOf(j) === 'self';
  saveJob(id, function(q){
    q.pmTrackReview = { decision: 'keep', by: m.name, at: nowIso(), what: PT.ccOnly(j) };
    if (self) Object.assign(q, PT.confirmFields(s(q.leadOwner || q.broughtInBy || q.pm), m.name, nowIso(), q.ownLeadClaim || { rule: 'kept from the review list' }));
    if (s(q.pm)) personEdit(q, 'pm', q.pm, m.name, q.pm);
    return q; }, { by: m.name, why: 'Kept from the GrayCo Photos review list' });
  return { ok: true };
}
function setPm(id, pm, why){
  var m = me(); if (!m.priv) return { ok: false, error: 'Only Admin / Owner / Office can change the PM.' };
  var j = job(id); if (!j) return { ok: false, error: 'No such job.' };
  saveJob(id, function(q){
    var was = q.pm; q.pm = s(pm); q.needsPm = !s(pm); q.pmBy = 'admin'; q.pmAssignedBy = m.name; q.pmAssignedAt = nowIso(); personEdit(q, 'pm', q.pm, m.name, was);
    if (PT.storedOf(q) === 'self' && !PT.decided(q)) Object.assign(q, PT.companyFields('GrayCo lead — the PM was assigned by ' + m.name, nowIso()));   /* an assignment never makes it the new PM's lead */
    if (PT.ccOnly(j)) q.pmTrackReview = { decision: 'change-pm', by: m.name, at: nowIso(), what: PT.ccOnly(j) };
    return q; }, { by: m.name, why: s(why) || 'PM assigned' });
  return { ok: true };
}
function companyLead(id){
  var m = me(); if (!m.admin) return { ok: false, error: 'Admins only.' };
  var j = job(id); if (!j) return { ok: false, error: 'No such job.' };
  saveJob(id, function(q){
    Object.assign(q, PT.rejectFields(m.name, nowIso(), q.ownLeadClaim || { pm: q.leadOwner || q.pm }));
    q.pmTrackReview = { decision: 'company', by: m.name, at: nowIso(), what: PT.ccOnly(j) };
    if (s(q.pm)) personEdit(q, 'pm', q.pm, m.name, q.pm);   /* the PM stays; an admin looked at it */
    return q; }, { by: m.name, why: 'A GrayCo lead (review list)' });
  return { ok: true };
}

/* ── counts (read-only) ── */
function counts(){
  var P = projects(), recs = records();
  var cc = PT.reviewItems(P), pend = PT.pendingItems(P), dis = PT.disagreeItems(P, { users: users(), records: recs });
  return { ccOnly: cc.length, ccOpen: cc.filter(function(x){ return !x.closed; }).length, pending: pend.length, disagree: dis.length, items: { ccOnly: cc, pending: pend, disagree: dis } };
}

/* ── ✏️ Edit Project: under the PM field ── */
var S = { De: null, z: null, msg: '' };
function canPick(j, z){ var m = me(); return m.priv || PT.canSetPm(m.u, j || z || {}); }
function under(e, j, z, De){
  try {
    S.De = De; S.z = z;
    if (!e || !z) return null;
    var m = me(), kids = [], base = j || z;
    var box = { marginTop: 4, fontSize: 11.5, lineHeight: 1.45, color: '#334155' };
    var btn = { fontSize: 11, padding: '3px 9px', borderRadius: 6, border: '1px solid #94a3b8', background: '#fff', color: '#0f172a', cursor: 'pointer', fontWeight: 700, marginRight: 6 };
    if (!s(z.pm)) kids.push(e.jsx('div', { 'data-pmt': 'needs', style: { color: '#b45309', fontWeight: 700 }, children: '⚠ Needs a PM' + (m.priv ? '' : ' — Admin / Owner / Office assign it') }));
    else if (!m.priv && !canPick(base, z)) kids.push(e.jsx('div', { 'data-pmt': 'locked', style: { color: '#64748b' }, children: '🔒 Only Admin / Owner / Office change the PM' }));
    if (!m.priv && s(z.pm) !== s(base.pm)) {
      kids.push(e.jsxs('label', { 'data-pmt': 'why', style: { display: 'block', marginTop: 4 }, children: [
        e.jsx('span', { style: { fontWeight: 700 }, children: 'Why are you changing the PM? ' }),
        e.jsx('input', { 'data-pmt-why': '1', value: s(z.pmChangeWhy), placeholder: 'a short reason (required)', style: { width: '100%', boxSizing: 'border-box', padding: '4px 6px', fontSize: 12, border: '1px solid ' + (S.msg ? '#dc2626' : '#cbd5e1'), borderRadius: 6 },
          onChange: function(ev){ var v = ev.target.value; S.msg = ''; De(Object.assign({}, S.z || z, { pmChangeWhy: v })); } })] }));
    }
    if (S.msg && S.msgFor === s(z.id)) kids.push(e.jsx('div', { 'data-pmt': 'msg', style: { color: '#b91c1c', fontWeight: 700, marginTop: 2 }, children: S.msg }));
    var c = base.ownLeadClaim;
    if (c && c.state === 'pending') {
      if (m.admin) kids.push(e.jsxs('div', { 'data-pmt': 'confirm', style: { marginTop: 4, padding: '6px 8px', borderRadius: 8, background: '#fef9c3', border: '1px solid #facc15' }, children: [
        e.jsx('div', { style: { fontWeight: 800 }, children: '❓ Own lead? ' + s(c.pm) }),
        e.jsx('div', { style: { color: '#475569', margin: '2px 0 4px' }, children: s(c.why) + ' — the pay reads it as a GrayCo lead until you confirm.' }),
        e.jsx('button', { type: 'button', 'data-pmt-do': 'confirm', style: btn, onClick: function(){ confirmOwn(base.id); }, children: 'Confirm' }),
        e.jsx('button', { type: 'button', 'data-pmt-do': 'not', style: btn, onClick: function(){ notTheirs(base.id); }, children: 'Not theirs' })] }));
      else kids.push(e.jsx('div', { 'data-pmt': 'pending', style: { color: '#854d0e' }, children: '❓ Own lead — waiting for Admin / Owner to confirm (paid as a GrayCo lead until then)' }));
    }
    if (s(base.ccCreator)) kids.push(e.jsx('div', { style: { color: '#64748b' }, children: '📷 GrayCo Photos project made by ' + s(base.ccCreator) + ' (information only — not the PM, not lead credit)' }));
    var L = arr(base.assignLog).slice().sort(function(a, b){ return s(b.at) > s(a.at) ? 1 : -1; });
    kids.push(e.jsxs('details', { 'data-pmt': 'history', style: { marginTop: 4 }, children: [
      e.jsx('summary', { style: { cursor: 'pointer', fontWeight: 700 }, children: '🕘 Assignment history' + (L.length ? ' (' + L.length + ')' : '') }),
      L.length ? e.jsx('ul', { style: { margin: '4px 0 0', paddingLeft: 16 }, children: L.map(function(x){
        var d = new Date(x.at), when = isNaN(d) ? s(x.at) : d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        return e.jsx('li', { 'data-pmt-entry': x.field, children: when + ' · ' + PT.historyText(x) + ' · ' + s(x.by) + (x.why ? ' — ' + s(x.why) : '') }, x.id || x.at + x.field); }) })
        : e.jsx('div', { style: { color: '#64748b' }, children: 'No changes recorded yet.' })] }));
    return e.jsx('div', { 'data-pmt-under': s(base.id), style: box, children: kids });
  } catch (x) { return null; }
}
/* Save (wraps the Edit Project save of patch EDITMIX): the role gate, the reason, own-lead credit as "confirm", the history */
function gateSave(j, z, out){
  if (!out) return out;
  var m = me(), why = s(z && z.pmChangeWhy);
  delete out.pmChangeWhy;
  if (s(out.pm) !== s(j.pm) && !m.priv) {
    if (!PT.canSetPm(m.u, j, out.pm)) { out.pm = j.pm; S.msg = '🔒 Only Admin / Owner / Office can change the PM — the PM was not changed.'; S.msgFor = s(j.id); }
    else if (!why) { S.msg = 'Type a short reason for the PM change, then Save again.'; S.msgFor = s(j.id); try { if (S.De) S.De(Object.assign({}, z)); } catch (e) {} return null; }
  }
  var credit = s(out.commissionSource) !== s(j.commissionSource) || s(out.broughtInBy) !== s(j.broughtInBy);
  if (credit && low(out.commissionSource) === 'self') {
    var who = s(out.broughtInBy || out.leadSource || out.pm);
    if (m.admin) Object.assign(out, PT.confirmFields(who, m.name, nowIso(), j.ownLeadClaim || { rule: 'chosen in Edit Project' }));
    else if (m.priv) out.ownLeadClaim = { pm: who, state: 'confirmed', rule: 'entered by the office in Edit Project', decidedBy: m.name, decidedAt: nowIso(), at: nowIso() };
    else Object.assign(out, PT.pendingFields(who, who + ' chosen as "brought it in" by ' + m.name + ' in Edit Project', 'chosen in Edit Project'));
  }
  if (m.priv && s(out.pm) !== s(j.pm)) { out.needsPm = !s(out.pm); out.pmBy = 'admin'; out.pmAssignedBy = m.name; out.pmAssignedAt = nowIso(); personEdit(out, 'pm', out.pm, m.name, j.pm); }
  out = PT.withHistory(j, out, { by: m.name, why: why || 'Edit Project' });
  if (!S.msg || S.msgFor !== s(j.id) || /reason/.test(S.msg)) S.msg = '';
  return out;
}
function hookEditMix(){
  var X = W._gcEditMix; if (!X || X.__pmt) return !!X;
  var orig = X.save;
  X.save = function(j, z){ var out = orig.apply(this, arguments); try { return gateSave(j || {}, z || {}, out); } catch (e) { return out; } };
  X.__pmt = true; return true;
}

/* ── the admin's lists (a panel at the side, not a pop-up) ── */
function css(){
  if (D.getElementById('gc-pmt-css')) return;
  var st = D.createElement('style'); st.id = 'gc-pmt-css';
  st.textContent = '#gc-pmt-panel{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);z-index:100250;background:#fff;color:#0f172a;box-shadow:-8px 0 24px rgba(0,0,0,.18);overflow:auto;padding:14px 16px;box-sizing:border-box;font:14px Arial,sans-serif}' +
    '#gc-pmt-panel h2{font-size:17px;margin:0 0 4px}#gc-pmt-panel h3{font-size:14.5px;margin:14px 0 4px}.gcpmt-mut{color:#64748b;font-size:12.5px}.gcpmt-row{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:6px 0}' +
    '.gcpmt-b{padding:7px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;cursor:pointer;min-height:36px;margin:6px 6px 0 0}.gcpmt-b.go{background:#0f766e;border-color:#0f766e;color:#fff}' +
    '.gcpmt-x{float:right;border:none;background:#e2e8f0;border-radius:8px;padding:8px 12px;font-weight:800;cursor:pointer;min-height:36px}#gc-pmt-panel select{min-height:36px;border:1px solid #cbd5e1;border-radius:8px;padding:4px 6px}';
  D.head.appendChild(st);
}
function pmChoices(){ return users().filter(function(u){ return u && u.active !== false && (PT.isPmRole(u) || /^(admin|owner)$/i.test(s(u.role))); }).map(function(u){ return s(u.name); }); }
function rowHtml(x, kind){
  var head = '<b>' + esc(x.name || x.id) + '</b>' + (x.po ? ' <span class="gcpmt-mut">PO ' + esc(x.po) + '</span>' : '') + (x.pm ? ' <span class="gcpmt-mut">· PM ' + esc(x.pm) + '</span>' : ' <span class="gcpmt-mut">· no PM</span>');
  if (kind === 'pending') return '<div class="gcpmt-row" data-id="' + esc(x.id) + '">' + head + '<div class="gcpmt-mut">' + esc(x.why) + '</div><button type="button" class="gcpmt-b go" data-a="confirm">Confirm</button><button type="button" class="gcpmt-b" data-a="not">Not theirs</button></div>';
  if (kind === 'disagree') return '<div class="gcpmt-row" data-id="' + esc(x.id) + '">' + head + '<div class="gcpmt-mut">Paid as the PM’s own lead now · the rule says: ' + esc(x.why) + '</div><button type="button" class="gcpmt-b" data-a="keep">Keep</button><button type="button" class="gcpmt-b go" data-a="company">Company lead</button></div>';
  return '<div class="gcpmt-row" data-id="' + esc(x.id) + '">' + head + '<div class="gcpmt-mut">The ' + esc(x.what) + ' came only from who made the GrayCo Photos project' + (x.closed ? ' (closed job)' : '') + '.</div>' +
    '<button type="button" class="gcpmt-b" data-a="keep">Keep</button><span data-pick><button type="button" class="gcpmt-b" data-a="pick">Change PM</button></span><button type="button" class="gcpmt-b go" data-a="company">Company lead</button></div>';
}
function openPanel(){
  if (!me().admin) return null;
  css(); var old = D.getElementById('gc-pmt-panel'); if (old) old.remove();
  var p = D.createElement('aside'); p.id = 'gc-pmt-panel'; p.setAttribute('aria-label', 'PM and lead credit to review');
  function paint(){
    var C = counts();
    p.innerHTML = '<button type="button" class="gcpmt-x" data-a="close" aria-label="Close">✕</button><h2>PM and lead credit to review</h2>' +
      '<div class="gcpmt-mut">Past jobs are never changed by themselves. Each tap is saved on the job’s 🕘 Assignment history with your name.</div>' +
      '<h3 data-h="cc">Jobs where the PM / lead credit came only from GrayCo Photos (' + C.ccOnly + ')</h3>' + (C.items.ccOnly.map(function(x){ return rowHtml(x, 'cc'); }).join('') || '<div class="gcpmt-mut">None.</div>') +
      '<h3 data-h="pending">Own leads to confirm (' + C.pending + ')</h3>' + (C.items.pending.map(function(x){ return rowHtml(x, 'pending'); }).join('') || '<div class="gcpmt-mut">None.</div>') +
      '<h3 data-h="disagree">Lead credit that disagrees with the rule (' + C.disagree + ')</h3>' + (C.items.disagree.map(function(x){ return rowHtml(x, 'disagree'); }).join('') || '<div class="gcpmt-mut">None.</div>');
  }
  p.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'); if (a === 'close') { p.remove(); return; }
    var row = b.closest('[data-id]'), id = row && row.getAttribute('data-id'); if (!id) return;
    if (a === 'pick') { var sp = row.querySelector('[data-pick]'); sp.innerHTML = '<select data-pm-pick><option value="">Pick a PM…</option>' + pmChoices().map(function(n){ return '<option>' + esc(n) + '</option>'; }).join('') + '</select> <button type="button" class="gcpmt-b go" data-a="setpm">Save PM</button>'; return; }
    var r = a === 'confirm' ? confirmOwn(id) : a === 'not' ? notTheirs(id) : a === 'keep' ? keep(id) : a === 'company' ? companyLead(id)
      : a === 'setpm' ? setPm(id, (row.querySelector('[data-pm-pick]') || {}).value || '', 'Changed from the GrayCo Photos review list') : null;
    if (r && !r.ok) { var e2 = D.createElement('div'); e2.style.cssText = 'color:#b91c1c;font-weight:700;margin-top:4px'; e2.textContent = r.error; row.appendChild(e2); return; }
    setTimeout(paint, 50);
  });
  paint(); D.body.appendChild(p); return p;
}
W._gcAdmExtraWarnings = W._gcAdmExtraWarnings || [];
W._gcAdmExtraWarnings.push(function(){
  if (!me().admin) return [];
  var C = counts(), out = [];
  if (C.ccOnly) out.push({ id: 'pmtrack-cc', level: 'amber', key: 'pmtrack', title: 'Jobs where the PM / lead credit came only from GrayCo Photos (' + C.ccOnly + ')',
    text: 'Making a GrayCo Photos project does not make someone the PM or give them the lead. Keep, Change PM or Company lead — one tap each.', fixes: [{ label: 'Review', run: openPanel }] });
  if (C.pending) out.push({ id: 'pmtrack-own', level: 'amber', key: 'pmtrack', title: 'Own leads to confirm (' + C.pending + ')', text: 'Paid as GrayCo leads until you press Confirm.', fixes: [{ label: 'Review', run: openPanel }] });
  if (C.disagree) out.push({ id: 'pmtrack-rule', level: 'amber', key: 'pmtrack', title: 'Lead credit that disagrees with the rule (' + C.disagree + ')', text: 'Paid as a PM’s own lead, but the customer / place was already in the CRM, or it was not made by a PM.', fixes: [{ label: 'Review', run: openPanel }] });
  return out;
});

W._gcPmTrack = { canPick: canPick, under: under, gateSave: gateSave, confirm: confirmOwn, notTheirs: notTheirs, keep: keep, setPm: setPm, companyLead: companyLead,
  counts: counts, records: records, open: openPanel, me: me };
if (!hookEditMix()) D.addEventListener('DOMContentLoaded', hookEditMix);
W.addEventListener('load', hookEditMix);
try { console.log('[GC] 👷 PM and lead credit tracking (patch PMTRACK) — _gcPmTrack'); } catch (e) {}
})();
