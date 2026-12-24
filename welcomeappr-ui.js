/* welcomeappr-ui.js — patch WELCOMEAPPR (owner 12/15: "for the jobs that customers are using portal make sure extra for the pm to use it").
   Loaded by index.html (tools/patch_WELCOMEAPPR.py). Nothing here sends anything to a customer by itself and nothing polls the cloud:
   it only reads what the page already has (the portal card's "last visit" answer, the ✅ Approvals list, the Subs & portal unread counts)
   and opens tools that already exist (📣 Post to the portal, the customer's 💬 Messages thread, ✍️ Signatures, 👤 the portal editor).

   1. 👷 PM PORTAL PANEL — inside the job's 🏠 Portal card (desk job page + the phone job screen), for the job's PM, an admin or the office
      (by role, never by name):
        · the customer has signed in to the portal → the full panel: status (Active — last visit …), unread portal messages, portal requests
          waiting on GrayCo, and the four quick actions, big enough for a thumb (two per row on a 390 px phone);
        · not signed in yet but invited / an invite waiting on ✅ Approvals / approved for 7 AM → one slim status line;
        · nothing about the portal yet → nothing.
   2. 📋 TO-DO NUDGE (window._gcTodoExt, read by the To-Do / Home) — "💬 Portal customer waiting" for the job's PM while a portal customer has
      an unread message or a portal request waiting (no PM on the job → the admins / office see it).
   3. ✅ APPROVALS ROW — an until-Jan-1 welcome / portal-invite card shows the job, the customer's name and the message text.
   window._gcWelcomeAppr = { seen(pid, lastViewedAt, el), status(p, viewed), panelHtml(p, viewed), rowHtml(r), canSee(p), todo(), state() } */
(function (W, D) {
'use strict';
if (W._gcWelcomeAppr) return;
var GOLD = '#D4A017', INK = '#14202E', MUTED = '#55626F', LINE = '#E2DCCD', GREEN = '#166534', GREEN_BG = '#DCFCE7', AMBER = '#92400e', AMBER_BG = '#FEF3C7';
var VIEWED = {};   /* pid → last visit (ISO) or null, as the portal card's own "status" answer said */
function s(v) { return v == null ? '' : String(v).trim(); }
function low(v) { return s(v).toLowerCase(); }
function esc(v) { return s(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v) { return Array.isArray(v) ? v : []; }
function crm() { return W._crm || {}; }
function proj(pid) { return arr(crm().projects).filter(function (p) { return p && String(p.id) === String(pid); })[0] || null; }
function ago(iso) {
  var t = Date.parse(s(iso)); if (!isFinite(t)) return '';
  var m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 2) return 'just now'; if (m < 60) return m + ' min ago';
  var h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  var d = Math.round(h / 24); return d === 1 ? 'yesterday' : d + ' days ago';
}
/* ── who is looking (by role) ── */
function myEmail() { try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function isAdmin() { try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myUser() { var e = myEmail(); return arr(crm().users).filter(function (u) { return u && low(u.email) === e; })[0] || null; }
function isOffice() { if (isAdmin()) return false; var u = myUser(); return myEmail() === 'office@grayco-cs.com' || !!(u && u.active !== false && /office/i.test(s(u.role))); }
function isJobPm(p) {
  if (!p) return false;
  var u = myUser(), e = myEmail(), n = low(u && u.name);
  if (e && (low(p.pmEmail) === e || low(p.projectManagerEmail) === e)) return true;
  return !!(n && (low(p.pm) === n || low(p.projectManager) === n));
}
function canSee(p) { return !!(p && myEmail() && (isAdmin() || isOffice() || isJobPm(p))); }
/* ── what the page already knows ── */
function apprAll() { try { var c = W._gcCustApprovals && W._gcCustApprovals(); return c && Array.isArray(c.all) ? c.all : []; } catch (e) { return []; } }
function inviteCard(pid) {
  var l = apprAll(), id = 'appr_link_' + pid;
  return l.filter(function (x) { return x && x.id === id; })[0] || l.filter(function (x) { return x && String(x.jobId) === String(pid) && x.kind === 'customer_welcome' && x.meta && x.meta.welcomeAppr; })[0] || null;
}
function unreadMsgs(pid) { try { return W._gcSubHub && W._gcSubHub.unreadOf ? (W._gcSubHub.unreadOf(pid).customer || 0) : 0; } catch (e) { return 0; } }
/* a portal request / sign-up from this customer waiting on GrayCo (✅ Approvals, the portal side) */
function waitingReqs(pid) { return apprAll().filter(function (x) { return x && x.status === 'waiting' && String(x.jobId) === String(pid) && /^(preq_|portal_signup)/.test(s(x.kind)); }).length; }
function status(p, viewed) {
  if (!p) return null;
  if (viewed) { var t = Date.parse(viewed), act = isFinite(t) && Date.now() - t <= 30 * 864e5; return { k: 'active', on: true, label: (act ? 'Active' : 'Signed in before') + ' — last visit ' + ago(viewed) }; }
  var c = inviteCard(p.id);
  if (c && c.status === 'waiting') return { k: 'waiting', label: 'Invite waiting on ✅ Approvals (an admin or the office approves until January 4)' };
  if (c && c.status === 'scheduled') return { k: 'approved', label: 'Invite approved — goes out at 7:00 AM' };
  if (c && c.status === 'sending') return { k: 'approved', label: 'Invite approved — sending' };
  if (p.portalSentAt) return { k: 'invited', label: 'Invited ' + ago(p.portalSentAt) + ' — not opened yet' };
  if (c && c.status === 'sent') return { k: 'invited', label: 'Invited ' + ago(c.sentAt) + ' — not opened yet' };
  if (c && c.status === 'rejected') return { k: 'declined', label: 'Invite not sent (declined on ✅ Approvals — kept there)' };
  return null;
}
var BTN = 'flex:1 1 150px;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #C9C2B2;background:#fff;color:' + INK + ';font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;box-sizing:border-box;white-space:normal;line-height:1.2';
function pill(t, c, bg) { return '<span style="font-size:12px;font-weight:700;padding:3px 8px;border-radius:999px;color:' + c + ';background:' + bg + ';white-space:normal">' + esc(t) + '</span>'; }
function panelHtml(p, viewed) {
  var st = status(p, viewed); if (!st) return '';
  if (!st.on) return '<div class="gcwa-pm" data-gcwa="' + st.k + '" style="margin-top:8px;padding:8px 10px;border:1px dashed ' + LINE + ';border-radius:10px;font-size:13px;color:' + MUTED + ';overflow-wrap:anywhere">🏠 Customer portal: <b style="color:' + INK + '">' + esc(st.label) + '</b></div>';
  var um = unreadMsgs(p.id), wr = waitingReqs(p.id), ed = !!(W._gcPortalEd && W._gcPortalEd.can && W._gcPortalEd.can(p.id));
  var chips = [pill(st.label, GREEN, GREEN_BG)];
  if (um) chips.push(pill('💬 ' + um + ' unread message' + (um > 1 ? 's' : '') + ' from the customer', AMBER, AMBER_BG));
  if (wr) chips.push(pill('✅ ' + wr + ' portal request' + (wr > 1 ? 's' : '') + ' waiting on GrayCo', AMBER, AMBER_BG));
  return '<div class="gcwa-pm" data-gcwa="active" style="margin-top:8px;padding:10px;border:1px solid #F0D9A0;background:#FFF8E5;border-radius:12px;box-sizing:border-box;max-width:100%">' +
    '<div style="font-weight:800;font-size:14px;color:' + INK + ';margin-bottom:6px">👷 For the PM — this customer uses the portal</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">' + chips.join('') + '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
      '<button type="button" data-gcwa-a="post" style="' + BTN + ';background:' + GOLD + ';border-color:' + GOLD + '">📣 Post update / photos</button>' +
      '<button type="button" data-gcwa-a="msg" style="' + BTN + (um ? ';border-color:#b45309;background:' + AMBER_BG : '') + '">💬 Message the customer' + (um ? ' (' + um + ')' : '') + '</button>' +
      '<button type="button" data-gcwa-a="sign" style="' + BTN + '">✍️ Ask for a sign-off</button>' +
      (ed ? '<button type="button" data-gcwa-a="see" style="' + BTN + '">👤 See / edit their portal</button>' : '') +
    '</div>' +
    '<div style="font-size:12px;color:' + MUTED + ';margin-top:6px">Everything you post or write shows in their portal. Nothing is texted or e-mailed from here.</div></div>';
}
function toast(t) { try { if (W._gcSubHub && W._gcSubHub.toast) return W._gcSubHub.toast(t); } catch (e) {} }
function act(a, pid, card) {
  var p = proj(pid) || { id: pid };
  if (a === 'post') { if (W._gcPortal && W._gcPortal.post) return W._gcPortal.post(pid); return toast('📣 Post is still loading — try again in a moment.'); }
  if (a === 'msg') { if (W._gcSubHub && W._gcSubHub.thread) return W._gcSubHub.thread(pid, 'c', 'Customer — ' + s(p.client || p.name)); return toast('💬 Messages are still loading — try again in a moment.'); }
  if (a === 'sign') { var b = card && card.querySelector('[data-gcau5="sign"]'); if (b) return b.click(); return toast('✍️ Signatures are still loading — try again in a moment.'); }
  if (a === 'see') { if (W._gcPortalEd && W._gcPortalEd.open) return W._gcPortalEd.open(pid); }
}
/* the portal card's "last visit" answer arrived (or came from its 5-minute cache) → draw / redraw the panel inside that card */
function seen(pid, v, el) {
  pid = String(pid); VIEWED[pid] = v || null;
  try {
    var card = el && el.closest ? el.closest('.gcq-card') : null; if (!card) return;
    var p = proj(pid), old = card.querySelector(':scope > .gcwa-pm');
    var h = canSee(p) ? panelHtml(p, v) : '';
    if (old && old.__h === h) return;
    if (old) old.remove();
    if (!h) return;
    var box = D.createElement('div'); box.innerHTML = h; var n = box.firstChild; n.__h = h;
    n.addEventListener('click', function (ev) { var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcwa-a]') : null; if (!b) return; ev.stopPropagation(); act(b.getAttribute('data-gcwa-a'), pid, card); });
    card.appendChild(n);
  } catch (e) {}
}
/* ── 📋 To-Do: a portal customer waiting on the PM ── */
function ymd() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function todo() {
  var out = []; if (!myEmail()) return out;
  var unread = {}; try { unread = (W._gcSubHub && W._gcSubHub.state && W._gcSubHub.state().unread) || {}; } catch (e) { unread = {}; }
  var pids = {}; Object.keys(unread).forEach(function (k) { if (unread[k] && unread[k].c > 0) pids[k] = 1; });
  apprAll().forEach(function (x) { if (x && x.status === 'waiting' && x.jobId && /^(preq_|portal_signup)/.test(s(x.kind))) pids[String(x.jobId)] = 1; });
  Object.keys(pids).forEach(function (pid) {
    var p = proj(pid); if (!p) return;
    var mine = isJobPm(p), boss = (isAdmin() || isOffice()) && !s(p.pm || p.projectManager);
    if (!mine && !boss) return;
    var um = unreadMsgs(pid), wr = waitingReqs(pid); if (!um && !wr) return;
    out.push({ key: 'wa:' + pid + ':' + um + ':' + wr, thing: 'welcomeappr|' + pid, cat: 'cust', prio: 'high', pid: String(pid), due: ymd(),
      title: '💬 Portal customer waiting — ' + s(p.name || p.client) + (um ? ': ' + um + ' unread message' + (um > 1 ? 's' : '') : '') + (wr ? (um ? ' · ' : ': ') + wr + ' request' + (wr > 1 ? 's' : '') : ''),
      sub: 'They use the customer portal — answer there (💬 Messages) so it shows on their page.', who: s(p.pm) ? [s(p.pm)] : [], vis: s(p.pm) ? 'who' : 'company',
      act: { l: um ? '💬 Answer' : 'Open', f: function () { if (um && W._gcSubHub && W._gcSubHub.thread) W._gcSubHub.thread(pid, 'c', 'Customer — ' + s(p.client || p.name)); else if (W._gcOpenApprovals) W._gcOpenApprovals(); } } });
  });
  return out;
}
/* ── ✅ Approvals row: an until-Jan-1 welcome / portal-invite card shows WHO (the job + customer name, never the raw phone / e-mail) and the
   message itself, so the admin / office reads exactly what goes out before tapping Approve & send ── */
function rowHtml(r) {
  try {
    if (!r || r.src !== 'queue') return '';
    var x = apprAll().filter(function (y) { return y && String(y.id) === String(r.id); })[0];
    if (!x || !x.meta || x.meta.welcomeAppr !== true) return '';
    var p = proj(x.jobId) || {}, who = s(p.client) || 'the customer';
    var txt = s(x.text) || s(x.html).replace(/<[^>]+>/g, ' ');
    txt = txt.split('{{PORTAL_LINK}}').join('[portal link]').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (txt.length > 700) txt = txt.slice(0, 699) + '…';
    var what = x.kind === 'portal_link' ? '🏠 Customer portal invite' : '👋 Welcome to GrayCo';
    return '<div class="gcwa-row" style="margin:6px 0;padding:8px 10px;border:1px solid #F0D9A0;background:#FFF8E5;border-radius:10px;font-size:13px;color:' + INK + ';overflow-wrap:anywhere">' +
      '<div style="font-weight:800">' + what + ' · until January 4 an admin or the office approves</div>' +
      '<div style="color:' + MUTED + ';margin:2px 0 6px">To: ' + esc(who) + ' — job ' + esc(x.jobName || p.name || x.jobId) + ' · by ' + (x.channel === 'sms' || (x.meta.reach && x.meta.reach.route === 'text') ? 'text' : 'e-mail') + '</div>' +
      '<div style="white-space:pre-wrap;background:#fff;border:1px solid ' + LINE + ';border-radius:8px;padding:8px;max-height:180px;overflow:auto">' + esc(txt) + '</div></div>';
  } catch (e) { return ''; }
}
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function () { try { return todo(); } catch (e) { return []; } });
W._gcWelcomeAppr = { seen: seen, status: status, panelHtml: panelHtml, rowHtml: rowHtml, canSee: canSee, todo: todo, state: function () { return { viewed: Object.assign({}, VIEWED) }; } };
})(window, document);
