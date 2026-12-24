/* __GC_PATCH_ROLEDAY2__ — GETTING STARTED in the 👋 Welcome card, the PM's day-one left menu, and the draw payment sheet (owner 12/18:
   "When we hire 2 new PMs I need to make sure this CRM works for them day one"; "getting started for new pms to learn the basic of the
   system turn their automations on or off and basic knowledge for everything in CRM, yes they don't need those in their sidebar day 1").
   (tools/patch_ROLEDAY2.py; word for word in tools/roleday2_block.js; tools/tests/test_ROLEDAY.mjs, tools/tests/test_PMDAYONE.mjs)
   • There is ONE welcome: patch PMJAN's 👋 Welcome card (#_gcHelpWelcome, tools/pmjan_block.js). This block gives it, for the PM tour
     (PM / APM / estimator / superintendent — by ROLE):
       – "Your first days" (only while the person's start date — people list: startDate, else hireDate, else the day the person was
         added — is in the last 14 days, or not set yet; never an admin): 📱 mobile number (✅ when set), 🪪 ID photo, ⏱ clock in,
         🙋 Unclaimed leads.
       – "⚙ Your automations": where the person's own automation and notification settings are (👤 My Profile → ⚙ My automations)
         and one button that opens them over the card (patch MYAUTO's own panel: each customer message, notifications, quiet hours —
         nothing new is invented here).
       – "How do I…": a short answer for each main area (My day, Leads, LSA rating on the Leads tab, Estimates, sending, Jobs,
         Schedule, To-Do, clock in, photos + daily logs, change orders, invoices, messages + approvals), each with a button to its
         screen. Each part is folded (one tap opens it), so the card stays a short sheet on a phone.
     W._gcRdStart.auto(u) is the card's "show it by itself" rule: staff (never an admin / owner) in their first 14 days (or no start date
     yet). Any time: 💎 → ❓ Help Center → 👋 Getting started, or on a phone ☰ More → ❓ Help → 👋 Getting started.
   • DAY-ONE LEFT MENU (by ROLE): the Project Manager role (and an APM, which works the PM screens; an admin's 👁 View as PM too) does not
     get 📣 Marketing, 🏠 RoofScout, 🏢 Cordova Club, 📧 Gmail, 🧠 Business Brain, ▦ Products or 🏗 Large Job CRMs in the left menu.
     Admins and every other role keep them. Only the menu: the screens themselves are not refused (search still finds them). There is no
     per-role tab setting in the CRM today, so none is added (the role table is in patch RP / patch_RP.py).
   • JOB PAGE TABS on a phone: a tab strip that scrolls sideways keeps each tab's width (one CSS rule), so the labels no longer overlap.
   • Page only: no timers, no network, no browser dialogs.
   • 💵 + Pay on a job's draw (💰 Invoices & Payments → the draws table) asked with two browser prompt boxes. W._gcRdPay is a small
     sheet instead: the amount (filled with what is left on the draw) and a note → 💾 Save payment. The payment is saved exactly as before
     (the job's drawPayments: draw, amount, date, note). */
(function(){
'use strict';
if (window.__GC_PATCH_ROLEDAY2__) return; window.__GC_PATCH_ROLEDAY2__ = true;
var W = window, D = document, DAYS = 14;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var e = myEmail(); if (!e) return null; var u = ((W._crm || {}).users || []).filter(function(x){ return x && low(x.email) === e; })[0]; return u || null; }
function isAdmin(u){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /admin|owner/i.test(s(u && u.role)) || /owner/i.test(s(u && u.payType)); }
function started(u){ var d = s(u.startDate || u.hireDate || u.start_date || u.createdAt || u.addedAt || u.created); var t = Date.parse(d.length === 10 ? d + 'T12:00:00' : d); return isNaN(t) ? null : t; }
/* staff (never an admin / owner), active, start date in the last 14 days or not set yet */
function due(u){ if (!u || u.active === false || isAdmin(u)) return false; var t = started(u); if (t == null) return true; var age = (Date.now() - t) / 864e5; return age >= -30 && age <= DAYS; }
function go(v){ try { if (W._setView) W._setView(v); } catch (e) {} }
var B = 'display:inline-block;padding:6px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f5132;font:600 13px/1.3 inherit;cursor:pointer;white-space:nowrap';
var BR = B + ';flex:none;max-width:40%;white-space:normal;text-align:center';   /* a row's button: never wider than the row */
var SEC = 'margin:0 0 12px;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px';
var HEAD = 'font:700 13px Inter,Arial,sans-serif;margin:0;cursor:pointer;list-style-position:inside';   /* each part is folded: the card stays a short sheet on a phone */
function rows(u){
  var hasPhone = s(u.phone || u.mobile || u.cell).replace(/\D/g, '').length >= 10;
  return [
    { k: 'phone', t: '📱 Your mobile number', d: hasPhone ? 'Set — new leads and jobs are texted to it.' : 'Add it so new leads and jobs reach you.', b: 'My profile', done: hasPhone },
    { k: 'id', t: '🪪 A photo of your ID', d: 'Driver\'s license, in My profile.', b: 'My profile' },
    { k: 'clock', t: '⏱ Clock in', d: 'Hourly: clock in when you start, out when you leave.', b: 'Clock in' },
    { k: 'leads', t: '◈ Your leads', d: 'In ◈ Leads: the leads the office or an admin gave you.', b: 'Open Leads' }
  ].filter(function(x){ return !(x.k === 'leads' && noMon()); });   /* ROLEGUIDE */
}
/* "How do I…" — [key, icon, question, answer, screen, button] */
var HOW = [
  ['myday', '☀️', 'Start my day', 'Your home (▣ Dashboard): 📅 My schedule, your To-Do and the leads waiting on you. 📋 My day has today\'s log for each of your jobs.', 'dashboard', 'Home'],
  ['leads', '◈', 'Work a lead', 'Tap the lead → 📞 Call or 💬 Text (logged with your name) → 📅 Set appointment. The office or an admin gives you leads and you get a text.', 'leads', 'Leads'],
  ['lsa', '⭐', 'Rate a Google LSA lead', 'On the ◈ Leads tab: after you call an LSA lead it asks good or bad — answer it there.', 'leads', 'Leads'],
  ['est', '📐', 'Price an estimate', 'Open the lead → 📐 Start estimate. Name, customer, address and phone come from the lead. 💾 Save never sends anything.', 'estimates', 'Estimates'],
  ['send', '📤', 'Send an estimate', 'In the estimate: 📤 Send → 📲 Text customer. They get the PDF and their portal link to sign.', 'estimates', 'Estimates'],
  ['jobs', '◫', 'Find my jobs', 'A signed estimate becomes your job. ◫ Projects lists your jobs: schedule, papers, photos and money on each one.', 'projects', 'Projects'],
  ['sched', '📅', 'Book a visit', '📅 Set appointment on the lead, or add it on the job. 📅 Schedule shows everything booked.', 'schedule', 'Schedule'],
  ['todo', '✅', 'See what is asked of me', '✅ To-Do: what the office or an admin asked you, and your own reminders. The number in the menu is what is open.', 'todo', 'To-Do'],
  ['clock', '⏱', 'Clock in and out', 'Hourly: clock in when you start, out when you leave. Your hours go to the office for payroll.', 'clock', 'Clock in'],
  ['photos', '📸', 'Add photos and the daily log', 'On the job: 📷 photos go on the job. 📋 My day → the job → today\'s log (what was done, who was there).', 'allphotos', 'Photos'],
  ['co', '📝', 'Write a change order', 'Open the job → Change orders → ＋ New. It goes to the customer to sign.', 'changeorders', 'Change orders'],
  ['inv', '💰', 'Get an invoice out', 'Open the job → 💰 Invoices & Payments: request the invoice. The office sends it; you see when it is paid.', 'projects', 'Projects'],
  ['msg', '💬', 'Messages and approvals', '💬 Messages for the team and customers; 📋 Approvals for what waits on someone.', 'messages', 'Messages']
];
function htmlFirst(u){
  if (!due(u)) return '';
  var r = rows(u), n = r.filter(function(x){ return x.done; }).length;
  return '<details data-rd-first="1" style="' + SEC + '"><summary style="' + HEAD + '">📋 Your first days <span style="font-weight:600;color:#4b5563">· ' + n + ' of ' + r.length + ' done</span></summary>'
    + r.map(function(x){ return '<div data-rd-row="' + x.k + '" style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #f1f5f9">'
      + '<div style="flex:1 1 auto;min-width:0"><div style="font-weight:600;font-size:13px">' + (x.done ? '✅ ' : '') + esc(x.t) + '</div><div style="color:#4b5563;font-size:12px;line-height:1.35">' + esc(x.d) + '</div></div>'
      + (x.b ? '<button type="button" data-rd-go="' + x.k + '" style="' + BR + '">' + esc(x.b) + '</button>' : '') + '</div>'; }).join('')
    + '</details>';
}
function htmlAuto(){
  if (!(W._gcMyAuto && typeof W._gcMyAuto.open === 'function')) return '';
  return '<details data-rd-auto="1" style="' + SEC + '"><summary style="' + HEAD + '">⚙ Your automations <span style="font-weight:600;color:#4b5563">· turn them on / off</span></summary>'
    + '<div style="display:flex;align-items:center;gap:8px;padding:4px 0 2px"><div style="flex:1 1 auto;min-width:0;color:#4b5563;font-size:12px;line-height:1.35">Turn each customer text / e-mail, your notifications and quiet hours on or off. Always in 👤 My Profile → ⚙ My automations.</div>'
    + '<button type="button" data-rd-go="auto" style="' + BR + '">On / off</button></div></details>';
}
/* patch ROLEGUIDE: a superintendent / APM (no customer money, by role) is not shown leads, estimates, change orders and invoices */
function noMon(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
var NOT_FIELD = { leads: 1, lsa: 1, est: 1, send: 1, co: 1, inv: 1 };
var FIELD_TXT = { myday: 'Your home: 📅 My schedule, your jobs and your To-Do. 📋 My day has today\'s log for each of your jobs.', jobs: '◫ Projects lists your jobs: schedule, papers and photos on each one.', sched: 'Add it on the job. 📅 Schedule shows everything booked.' };
function howList(){ if (!noMon()) return HOW; return HOW.filter(function(h){ return !NOT_FIELD[h[0]]; }).map(function(h){ return FIELD_TXT[h[0]] ? [h[0], h[1], h[2], FIELD_TXT[h[0]], h[4], h[5]] : h; }); }
function htmlHow(){
  var HOW = howList();
  return '<details data-rd-how="1" style="' + SEC + '"><summary style="' + HEAD + '">❓ How do I… <span style="font-weight:600;color:#4b5563">· ' + HOW.length + ' short answers</span></summary>'
    + HOW.map(function(h){ return '<details data-rd-q="' + h[0] + '" style="border-top:1px solid #f1f5f9;padding:5px 0"><summary style="cursor:pointer;font-weight:600;font-size:13px;list-style-position:inside">' + h[1] + ' ' + esc(h[2]) + '</summary>'
      + '<div style="display:flex;align-items:center;gap:8px;padding:4px 0 2px"><div style="flex:1 1 auto;min-width:0;color:#4b5563;font-size:12px;line-height:1.35">' + esc(h[3]) + '</div>'
      + '<button type="button" data-rd-go="' + (h[4] === 'clock' ? 'clock' : 'v:' + h[4]) + '" style="' + BR + '">' + esc(h[5]) + '</button></div></details>'; }).join('')
    + '</details>';
}
function html(u){ u = u || me(); if (!u) return ''; return htmlFirst(u) + htmlAuto() + htmlHow(); }
function act(k, card){
  var shut = function(){ try { if (card && card.__close) card.__close(); } catch (e) {} };
  if (k === 'auto') { try { W._gcMyAuto.open(); } catch (e) {} return; }   /* the panel opens over the card; the card stays */
  if (k === 'clock') { try { if (typeof W._gcClockInNow === 'function') W._gcClockInNow(); } catch (e) {} return; }
  if (k === 'phone' || k === 'id') { shut(); return go('myprofile'); }
  if (k === 'leads') { shut(); return go('leads'); }
  if (k.indexOf('v:') === 0) { shut(); return go(k.slice(2)); }
}
function wire(card){
  if (!card || card.__gcRd) return; card.__gcRd = true;
  try { card.setAttribute('data-gcnav-ignore', '1'); card.setAttribute('data-gc-pu-own', '1'); } catch (e) {}   /* a sheet, not a "screen" or a page: patch NAV / PHONEUI would turn a tall card into a full page with ‹ Back */
  card.addEventListener('click', function(e){ var g = e.target && e.target.closest && e.target.closest('[data-rd-go]'); if (g) act(g.getAttribute('data-rd-go'), card); });
}
/* the card shows by itself for staff in their first 14 days (by ROLE + start date); otherwise only when opened from ❓ Help */
function auto(u){ return due(u || me()); }
function reopen(){ try { if (typeof W._gcPmWelcome === 'function') return W._gcPmWelcome(); } catch (e) {} return false; }
W._gcRdStart = { due: function(u){ return due(u || me()); }, auto: auto, rows: function(u){ u = u || me(); return u ? rows(u) : []; }, how: function(){ return howList().map(function(h){ return h[2]; }); }, html: html, wire: wire, open: reopen };
/* ❓ Help: 👋 Getting started at the top of the Help Center (💎 → ❓ Help Center); the phone's ☰ More → ❓ Help has the button in its own
   section (patch ROLEDAY2 in the field page) — both open the card with data-rd-welcome */
D.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-rd-welcome]'); if (!b) return;
  e.preventDefault(); var ov = b.closest('[data-rd-helpov]'); if (ov) ov.remove(); reopen(); }, true);
function wrapHelp(){
  var o = W._gcOpenHelp; if (typeof o !== 'function' || o.__rd) return;
  var w = function(){ var r = o.apply(this, arguments);
    try { var q = D.getElementById('_hpSearch'); if (q && !D.querySelector('[data-rd-welcome="help"]')) {
      var ov = q; while (ov && ov.parentElement && ov.parentElement !== D.body) ov = ov.parentElement; if (ov) ov.setAttribute('data-rd-helpov', '1');
      var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-rd-welcome', 'help'); b.textContent = '👋 Getting started';
      b.style.cssText = B + ';display:block;margin:0 0 10px';
      q.parentNode.insertBefore(b, q); } } catch (e) {}
    return r; };
  w.__rd = true; W._gcOpenHelp = w;
}
/* the PM role's day-one left menu (patch RP's W._gcRP.menu is wrapped once more, outermost) */
var PM_HIDE = { marketing: 1, roofscout: 1, cordova: 1, gmail: 1, claude: 1, products: 1, mastercrm: 1 };
function pmRole(){ try { return !!(W._gcRP && typeof W._gcRP.role === 'function' && /^(Project Manager|Insurance)$/.test(W._gcRP.role()) /* patch CLAIMWAY */); } catch (e) { return false; } }
function wrapMenu(){
  var R = W._gcRP; if (!R || typeof R.menu !== 'function' || R.menu.__rd) return;
  var o = R.menu;
  var w = function(){ var r = o.apply(this, arguments); try { if (Array.isArray(r) && pmRole()) r = r.filter(function(g){ return !(g && PM_HIDE[g.id]); }); } catch (e) {} return r; };
  w.__rd = true; R.menu = w;
}
W._gcRdMenu = { hidden: function(){ return Object.keys(PM_HIDE); }, applies: pmRole };
/* a strip of tabs that scrolls sideways (the job page's Overview · Schedule · Scope · Files & Docs …): its buttons keep their width.
   They used to shrink to the 44 px tap minimum on a phone and every label was drawn over the next one. */
function tabCss(){
  if (D.getElementById('gc-rd-tabs-css') || !D.head) return;
  var st = D.createElement('style'); st.id = 'gc-rd-tabs-css';
  st.textContent = '[style*="overflow-x: auto"] > button,[style*="overflow-x:auto"] > button{flex-shrink:0!important}';
  D.head.appendChild(st);
}
function arm(){ tabCss(); wrapHelp(); wrapMenu(); }
arm(); if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', arm); W.addEventListener('load', arm);
/* 💵 the draw payment sheet (replaces the two browser prompt boxes) */
function money(n){ n = Math.round((+n || 0) * 100) / 100; return n > 0 ? n.toFixed(2) : ''; }
function paySheet(o, done){
  o = o || {}; var old = D.getElementById('gc-rd-pay'); if (old) old.remove();
  var w = D.createElement('div'); w.id = 'gc-rd-pay'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', s(o.title) || 'Record a payment'); w.setAttribute('data-gc-keep', '1');
  w.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
  var I = 'width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:15px inherit';
  w.innerHTML = '<form style="background:#fff;border-radius:12px;padding:16px;width:100%;max-width:360px;box-sizing:border-box;color:#111827;box-shadow:0 10px 30px rgba(0,0,0,.18)">'
    + '<div style="font-weight:700;font-size:15px;margin-bottom:2px">💵 ' + esc(s(o.title) || 'Record a payment') + '</div>' + (o.job ? '<div style="color:#64748b;font-size:12px;margin-bottom:10px">' + esc(o.job) + '</div>' : '')
    + '<label style="display:block;font-size:12px;font-weight:600;margin:8px 0 4px">Amount received ($)</label><input data-rd-amt inputmode="decimal" autocomplete="off" value="' + esc(money(o.amt)) + '" style="' + I + '">'
    + '<label style="display:block;font-size:12px;font-weight:600;margin:10px 0 4px">Note (optional)</label><input data-rd-note autocomplete="off" placeholder="Check #, card, ACH…" style="' + I + '">'
    + '<div data-rd-msg style="color:#b91c1c;font-size:12px;min-height:16px;margin-top:6px"></div>'
    + '<div style="display:flex;gap:8px;margin-top:6px"><button type="submit" style="' + B + ';flex:1;background:#15803d;color:#fff;border-color:#15803d">💾 Save payment</button><button type="button" data-rd-cancel style="' + B + ';flex:1;color:#334155">Cancel</button></div></form>';
  var f = w.querySelector('form'), a = w.querySelector('[data-rd-amt]'), m = w.querySelector('[data-rd-msg]');
  w.addEventListener('click', function(e){ if (e.target === w || (e.target.closest && e.target.closest('[data-rd-cancel]'))) w.remove(); });
  w.addEventListener('keydown', function(e){ if (e.key === 'Escape') w.remove(); });
  f.addEventListener('submit', function(e){ e.preventDefault(); var v = parseFloat(s(a.value).replace(/[$,\s]/g, '')); if (!(v > 0)) { m.textContent = 'Type the amount received.'; a.focus(); return; }
    w.remove(); try { done(v, s(w.querySelector('[data-rd-note]').value)); } catch (er) {} });
  D.body.appendChild(w); try { a.focus(); a.select(); } catch (e) {}
  return w;
}
W._gcRdPay = paySheet;
})();
