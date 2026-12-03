#!/usr/bin/env python3
"""Idempotent patch FIELDALL: every button in GrayCo Field works for every role that sees it (owner 12/3: "Make sure all buttons
on field view app work for everyone").

tools/tests/test_FIELDALL.mjs taps every button, chip, tile and link in the Field (iPhone, installed app) for each staff role --
owner, office, PM, superintendent, estimator, crew lead, the Marketing Manager profile, bookkeeper and a day-rate laborer -- with
the REAL Netlify functions answering each call (in-memory database) and the database's role rules on gc_kv. What it found, and
the fix for each (all by role, never by name):

1. Crew / day-rate / laborers saw no job: the Field's "my jobs" rule (mine()) for the field app ('super': superintendent,
   crew, foreman, laborer) only looked at the job's superintendent / PM / APM. A crew member or a day-rate laborer on the
   job's crew list, or on today's schedule item for the job, had an empty Home, and ⏱ Clock in, 📒 Daily log and ☐ Punch said
   "No job for you today." Now the job's crew list and today's schedule people (assignee / who / crew / people / schedFor)
   count too.
2. GrayCo Photos' "＋ New project" (the Field's 📸 Photos tab, every role) opened an INVISIBLE form: while Photos is open its
   stylesheet hides every other layer on the page (visibility:hidden), and the ＋ New project form (#gc-cc2-new) is a layer
   of its own -- the tap did nothing a person could see (and an invisible form sat on the page). The form is now let through,
   like the sign-in gate.
3. The Marketing Manager profile (gc_staff profile marketing -- never active staff; the database refuses his writes by design,
   docs/marketing-role.sql): the start-up "can this computer upload?" probe wrote a test row, was refused three times and put
   the red "THIS COMPUTER IS NOT SHARING DATA" bar over the top of his Field (z-index above everything, over the header's
   buttons) plus a console error. The probe is not run for him (his marketing saves go through soc.js, as designed).
4. 💎 → Merge Projects with fewer than two jobs showed a blocking alert(); it is a toast now (no blocking pop-ups).
5. The 💎 menu (the Field's 💎 opens the same menu) offered buttons whose screen then refuses the role with a blocking alert():
   📊 Financials ("Financials are for Wesley, Nick and the office." -- every role that is not a PM, an admin, payroll or the
   office: superintendent, estimator, crew, day-rate, bookkeeper, the Marketing Manager) and 💰 Pay Structures ("Pay
   structures are for Wesley and Nick." -- the Office Manager / payroll people). The menu now uses the SAME rule the screens
   use (window.__GC_SEC2.access(): admin / payroll / the office's database grant; a PM gets his own financials) and leaves
   those buttons out for the roles they refuse. 📄 Sync my Google Docs opened a screen whose first call (gdocs-sync status)
   the server answers 403 "Only an admin or the office can see the Google Docs import." for everyone else -- it is offered
   to admins and the office only.
6. The Field job page's 📑 Paperwork "✓ Done" (and the same button in Job info's Files and the 📤 Send sheet of a paper) asked
   "How was … handled? 1 = signed …" with window.prompt() -- a blocking pop-up. It is a chooser on the page now (the same
   six answers, the usual one marked; Cancel / a tap outside does nothing). Same result saved.
7. ✉️ E-mail on the Field job page, signed in with an address that is not @grayco-cs.com: a blocking alert(); now a toast
   (the server refuses to send as another address, so nothing else changes).
8. A Superintendent's 👤 Customer portal (his own jobs -- SUPERPORTAL gives him the PM's portal powers) opened the full-screen
   portal, whose "👁 What the customer sees" panel asks portal-cfg first; the server answers 403 "Only an admin, the office or
   the job's PM changes what the customer sees." The portal still opens for him (post updates, photos, milestones ...); only
   that panel is left out for the Superintendent, the same rule as the server (admin / office / the job's PM or APM).
9. The Marketing Manager saw ＋ New project (the Field job lists, GrayCo Photos' ＋ New / New project). He cannot save to the
   CRM (the server takes no CRM writes from him -- PERFMM / SYNCSELF), so the job he made would never reach anyone. The
   buttons are left out for him (window._gcIsMM()), and the form does not open for him if called.
10. ✅ Approvals: "✅ Approve — don't send" asked "Approve WITHOUT sending? …" with window.confirm() -- a blocking pop-up. It is
    a sheet on the page now (the same words; ✅ Approve — don't send / Cancel); nothing else changes.
11. ✅ Approvals' 🏗 Open job (and every other "open the job" jump through window._gcGoToTaskJob) moved the DESK to the job --
    under the Field, so on the phone nothing happened. In the Field it now opens the Field job page (window._gcJobDashboard),
    the same rule the texts' #job= link already uses (LEADWATCH).
12. 📄 Post job files: "⬆ Or drop files here" looks like a button (a pointer, a dashed box) but only took a mouse drag-and-drop;
    a finger on it did nothing. A tap on it now opens the same file picker as 📁 Pick files.
13. 📞 Log a phone call lead (the office, PMs …): the form asked the server who Owner 1 / Owner 2 are (texts ?owners), which
    answers 403 "Only an admin can set Owner 1 / Owner 2." to everyone but an admin -- every time the form opened. Only an
    admin asks now; everyone else uses the form's own rule (the earliest-created admin is Owner 1, the next Owner 2), which
    is what they already got after the 403.
14. The job bar's 🔐 Access codes (Field job page and desk) for someone not on the job's team (an estimator, the office …):
    the server (x10 codes-get) answers 403 "Only the job's PM, APM, superintendent or an admin can see its access codes."
    The button is shown only to admins and the job's PM / APM / superintendent -- the server's own rule (onJobTeam).
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* FIELDALL: '
if MARK in src:
    print('FIELDALL already applied'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor found %d times' % n, old[:140])
    src = src.replace(old, new)

# ── 1. crew / day-rate: their jobs are the ones they are on the crew of, or scheduled on today ──
rep("""function mine(p){
  var n = low(myName()), k = rk(); if (!n) return false;
  if (k === 'super') return [p.superintendent, p.superName, p.super, p.pm, p.apm, p.assistantPm].some(function(x){ return low(x) === n; });   /* patch SUPERPORTAL: + the jobs he runs as PM / APM */""",
"""/* FIELDALL: the people named on a job's crew list / a schedule item (an array of names or { name, email }, or "A, B") */
function faNames(v){ var out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ if (!x) return; if (Array.isArray(x)) { out = out.concat(faNames(x)); return; } if (typeof x === 'object') { if (x.name) out.push(low(x.name)); if (x.email) out.push(low(x.email)); return; } String(x).split(/[,;\\n]/).forEach(function(y){ y = low(y); if (y) out.push(y); }); }); return out; }
function faOnCrew(p, n){
  var e = low((meU() || {}).email), hit = function(l){ return l.indexOf(n) >= 0 || (!!e && l.indexOf(e) >= 0); };
  if (hit(faNames([p.crew, p.crewMembers, p.crewNames, p.laborers]))) return true;
  try { return schedToday(p).some(function(x){ return hit(faNames([x.assignee, x.who, x.crew, x.people, x.schedFor, x.assignees])); }); } catch (e) { return false; }
}
function mine(p){
  var n = low(myName()), k = rk(); if (!n) return false;
  if (k === 'super') return [p.superintendent, p.superName, p.super, p.pm, p.apm, p.assistantPm].some(function(x){ return low(x) === n; }) || faOnCrew(p, n);   /* patch SUPERPORTAL: + the jobs he runs as PM / APM · FIELDALL: + crew / day-rate on the job's crew or today's schedule */""")

# ── 2. GrayCo Photos: its ＋ New project form shows over Photos ──
rep('''\'html.gcu-open body>:not(#gcuOv):not([id^="gc-auth"])''', '''\'html.gcu-open body>:not(#gcuOv):not(#gc-cc2-new)/* FIELDALL: the ＋ New project form opened from Photos */:not([id^="gc-auth"])''')

# ── 3. the Marketing Manager: no upload probe (his writes are refused by design) ──
rep('''window._gcSyncSelfTest = async function(_attempt){
  _attempt = _attempt || 1;''', '''window._gcSyncSelfTest = async function(_attempt){
  _attempt = _attempt || 1;
  /* FIELDALL: the Marketing Manager profile never writes gc_kv (docs/marketing-role.sql) — no probe, no red bar */
  try { if (typeof window._gcIsMM === 'function' && window._gcIsMM()) return true; } catch (e) {}''')

# ── 4. Merge Projects: no blocking alert ──
rep("    if(projs.length < 2){ alert('Need at least 2 projects to merge.'); return; }",
    "    if(projs.length < 2){ /* FIELDALL: a toast, not a blocking alert */ try { if (typeof window._gcToast === 'function') window._gcToast('Need at least 2 projects to merge.'); else if (window.GC && GC.toast) GC.toast('Need at least 2 projects to merge.', 'warn'); } catch (e) {} return; }")

# ── 5. the 💎 menu: no button whose screen refuses this role ──
rep('''          return !it.payroll || _canPay;
        });
      })();
''', '''          return !it.payroll || _canPay;
        });
        /* FIELDALL: the same rule the screens use (fitScreens → wrapAdminOnly): a button that would only say "this is for …" is
           left out. 📊 Financials: a PM (his own), an admin, payroll or the office's database grant. 💰 Pay Structures: admins.
           📄 Sync my Google Docs: admins and the office (netlify/functions/gdocs-sync.js). */
        try {
          var _fa = window.__GC_SEC2 && window.__GC_SEC2.access && window.__GC_SEC2.access(), _faPM = !!(window._gcIsPM && window._gcIsPM());
          if (_fa && _fa.known && !_fa.admin && !_vas) items = items.filter(function(it){
            if (it.label === 'Financials') return _faPM || !!_fa.payroll || !!_fa.officeDb;
            if (it.label === 'Pay Structures') return false;
            if (it.label === 'Sync my Google Docs') return !!_fa.office || !!_fa.officeDb;   /* gdocs-sync answers 403 to anyone but the office / an admin */
            return true;
          });
        } catch (e) {}
      })();
''')

# ── 6. paperwork ✓ Done: a chooser on the page, not window.prompt() (a blocking pop-up) ──
rep("D.addEventListener('click', function(e){\n  var b = e.target && e.target.closest ? e.target.closest('#gc-jd [data-jd], #gc-jd-f [data-jd]') : null; if (!b) return;",
"""/* FIELDALL: "how was it done?" is a chooser on the page (it was window.prompt(), a blocking pop-up, from the Field job page's
   📑 Paperwork ✓ Done). W._gcFaHow(title, [[value, label]…], default, done(value)) — Cancel / a tap outside does nothing. */
W._gcFaHow = function(title, opts, def, cb){
  var old = D.getElementById('gc-fa-how'); if (old) old.remove();
  var o = D.createElement('div'); o.id = 'gc-fa-how'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', s(title));
  o.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
  var h = '<div style="background:#fff;color:#111827;width:100%;max-width:480px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto">'
    + '<div style="font-weight:800;font-size:16px;margin:0 0 12px">' + esc(title) + '</div>';
  (opts || []).forEach(function(x){ var on = x[0] === def; h += '<button type="button" data-fa-how="' + esc(x[0]) + '" style="display:block;width:100%;text-align:left;margin:0 0 8px;padding:13px 14px;border-radius:12px;border:1px solid ' + (on ? '#2563eb' : '#e5e7eb') + ';background:' + (on ? '#eff6ff' : '#fff') + ';color:#111827;font:700 15px Inter,Arial,sans-serif;cursor:pointer">' + esc(x[1]) + '</button>'; });
  h += '<button type="button" data-fa-how="" style="display:block;width:100%;padding:12px;border-radius:12px;border:1px solid #e5e7eb;background:#f9fafb;color:#374151;font:700 15px Inter,Arial,sans-serif;cursor:pointer">Cancel</button></div>';
  o.innerHTML = h;
  o.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-fa-how]'); if (!b && e.target !== o) return; e.preventDefault(); e.stopPropagation(); o.remove(); var v = b ? b.getAttribute('data-fa-how') : ''; if (v) { try { cb(v); } catch (x) { try { console.warn('[GC FIELDALL]', x); } catch (y) {} } } });
  D.body.appendChild(o);
  return o;
};
W._gcFaHandled = function(label, def, cb){ return W._gcFaHow('How was "' + s(label) + '" handled?', [['signed', '✍️ Signed by the customer'], ['mailed', '📮 Mailed (keep the receipt)'], ['e-mailed', '✉️ E-mailed'], ['portal', '🌐 Customer portal'], ['handed over', '🤝 Handed over'], ['in the job file', '📁 Filled in / in the job file']], def, cb); };
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-jd [data-jd], #gc-jd-f [data-jd]') : null; if (!b) return;""")
rep("""    var how = W.prompt('How was "' + (x ? x.label : k) + '" handled?\\n1 = signed by the customer\\n2 = mailed (keep the receipt)\\n3 = e-mailed\\n4 = customer portal\\n5 = handed over\\n6 = filled in / in the job file', file ? '6' : '1'); if (how == null) return;
    markDone(pid, k, { 1: 'signed', 2: 'mailed', 3: 'e-mailed', 4: 'portal', 5: 'handed over', 6: 'in the job file' }[s(how)] || s(how));""",
"""    W._gcFaHandled(x ? x.label : k, file ? 'in the job file' : 'signed', function(how){ markDone(pid, k, how); });   /* FIELDALL: was window.prompt() */""")
rep("""      var how = W.prompt('How was "' + (x ? x.label : k) + '" handled?\\n1 = signed by the customer\\n2 = mailed (keep the receipt)\\n3 = e-mailed\\n4 = customer portal\\n5 = handed over\\n6 = filled in / in the job file', file ? '6' : '1'); if (how == null) return;
      J.markDone(pid, k, { 1: 'signed', 2: 'mailed', 3: 'e-mailed', 4: 'portal', 5: 'handed over', 6: 'in the job file' }[s(how)] || s(how)); rf();""",
"""      var fin = function(how){ J.markDone(pid, k, how); rf(); };   /* FIELDALL: was window.prompt() */
      if (W._gcFaHandled) W._gcFaHandled(x ? x.label : k, file ? 'in the job file' : 'signed', fin); else fin(file ? 'in the job file' : 'signed');""")
rep("""    if (ch === 'done') { var how = W.prompt('How was "' + x.label + '" done? (signed, filled out, in the job file …)', T.internal ? 'filled out' : 'signed'); if (how == null) return; o.remove(); log(pid, k, { act: 'done', via: s(how) || 'done', doneHow: s(how) || 'done' }); toast('✓ Done — logged on the paper.'); return; }""",
"""    if (ch === 'done') { var fin = function(how){ o.remove(); log(pid, k, { act: 'done', via: s(how) || 'done', doneHow: s(how) || 'done' }); toast('✓ Done — logged on the paper.'); };   /* FIELDALL: a chooser, was window.prompt() */
      if (W._gcFaHow) W._gcFaHow('How was "' + x.label + '" done?', [['signed', '✍️ Signed'], ['filled out', '📝 Filled out'], ['in the job file', '📁 In the job file']], T.internal ? 'filled out' : 'signed', fin); else fin(T.internal ? 'filled out' : 'signed'); return; }""")

# ── 7. ✉️ E-mail (the Field job page's customer e-mail) with a sign-in that is not a company address: a toast, not alert() ──
rep("  if(!/@grayco-cs\\.com$/.test(me.email)){ alert('Sign in with your @grayco-cs.com account to send e-mail from your own address.'); return null; }",
    "  if(!/@grayco-cs\\.com$/.test(me.email)){ /* FIELDALL: a toast, not a blocking alert */ try { if (window.GC && GC.toast) GC.toast('Sign in with your @grayco-cs.com account to send e-mail from your own address.', 'warn'); } catch (e) {} return null; }")

# ── 8. the portal editor's "What the customer sees" panel: not for a Superintendent (portal-cfg refuses him) ──
rep("  try { if (W._gcPortalEd && typeof W._gcPortalEd.can === 'function' && W._gcPortalEd.can(pid)) return true; } catch (e) {}",
    "  try { var fa0 = arr(crm().projects).filter(function(x){ return x && String(x.id) === String(pid); })[0]; if (fa0 && W._gcSuperPortal && typeof W._gcSuperPortal.can === 'function' && W._gcSuperPortal.can(fa0)) return false; } catch (e) {}   /* FIELDALL: portal-cfg is admin / office / the job's PM only */\n"
    "  try { if (W._gcPortalEd && typeof W._gcPortalEd.can === 'function' && W._gcPortalEd.can(pid)) return true; } catch (e) {}")

# ── 9. ＋ New project: not for the Marketing Manager (no CRM writes for him) ──
MMQ = "(window._gcIsMM && window._gcIsMM())"
rep("""      h += '<button type="button" data-a="newproj" style="width:100%;height:40px;""",
    """      h += (""" + MMQ + """ ? '' /* FIELDALL: not for the Marketing Manager */ : '<button type="button" data-a="newproj" style="width:100%;height:40px;""")
rep("""＋ New project</button>' + '<input""", """＋ New project</button>') + '<input""")
rep("""'<button class="pv-cta" data-a="newproj">New project</button>'""",
    """(""" + MMQ + """ ? '' : '<button class="pv-cta" data-a="newproj">New project</button>') /* FIELDALL: not for the Marketing Manager */""")
rep("""autocomplete="off"><button type="button" class="pv-new" data-a="newproj">＋ New<span class="pv-nl"> project</span></button>';""",
    """autocomplete="off">' + (""" + MMQ + """ ? '' : '<button type="button" class="pv-new" data-a="newproj">＋ New<span class="pv-nl"> project</span></button>');   /* FIELDALL: not for the Marketing Manager */""")
rep("""  var pick = document.getElementById('_gcJobPick'); if (!pick || document.getElementById('gc-cc2-fieldnew')) return;""",
    """  var pick = document.getElementById('_gcJobPick'); if (!pick || document.getElementById('gc-cc2-fieldnew')) return;
  try { if (""" + MMQ + """) return; } catch (e) {}   /* FIELDALL: not for the Marketing Manager (no CRM writes for him) */""")
rep("""W._gcSelfNewJob = function(opts){""", """W._gcSelfNewJob = function(opts){
  try { if (""" + MMQ + """) { if (W.GC && GC.toast) GC.toast('The Marketing Manager sign-in does not make jobs — ask the office.', 'warn'); return null; } } catch (e) {}   /* FIELDALL */""")

# ── 10. ✅ Approve — don't send: a sheet on the page, not window.confirm() ──
rep("""var BUSY = {};
function go(id, el){""", """var BUSY = {};
/* FIELDALL: a yes / no sheet on the page (window.confirm() is a blocking pop-up) → Promise<boolean> */
function askSheet(msg, yes){
  return new Promise(function(res){
    var o = D.createElement('div'); o.id = 'gc-fa-ask'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
    var bx = D.createElement('div'); bx.style.cssText = 'background:#fff;color:#111827;width:100%;max-width:480px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto';
    var tx = D.createElement('div'); tx.style.cssText = 'white-space:pre-line;font-size:15px;line-height:1.4;margin:0 0 14px'; tx.textContent = msg; bx.appendChild(tx);
    [[true, yes, 'border:0;background:#16a34a;color:#fff'], [false, 'Cancel', 'border:1px solid #e5e7eb;background:#f9fafb;color:#374151']].forEach(function(x){
      var b = D.createElement('button'); b.type = 'button'; b.textContent = x[1]; b.style.cssText = 'display:block;width:100%;margin:0 0 8px;padding:13px;border-radius:12px;font:800 15px Inter,Arial,sans-serif;cursor:pointer;' + x[2];
      b.addEventListener('click', function(e){ e.stopPropagation(); o.remove(); res(x[0]); }); bx.appendChild(b); });
    o.appendChild(bx); o.addEventListener('click', function(e){ if (e.target === o) { o.remove(); res(false); } });
    D.body.appendChild(o);
  });
}
function go(id, el){""")
rep("""  if (!W.confirm(msg)) return Promise.resolve(null);
  BUSY[id] = 1;""", """  return askSheet(msg, '✅ Approve — don’t send').then(function(yes){ return yes ? go2() : null; });   /* FIELDALL: was window.confirm() */
  function go2(){
  BUSY[id] = 1;""")
rep("""toast('⚠ Not saved — check the connection.', true); return null; });
}
/* the button, next to each approve""", """toast('⚠ Not saved — check the connection.', true); return null; });
  }
}
/* the button, next to each approve""")

# ── 11. "open the job" in the Field: the Field job page, not the desk under it ──
rep("""    try{
      if(window._navToJob){ window._navToJob(pid); return; }
      if(window._openJobDetail){ window._openJobDetail(pid); return; }""", """    try{
      if(document.documentElement.classList.contains('_fieldmode') && typeof window._gcJobDashboard === 'function'){ window._gcJobDashboard(pid); return; }   /* FIELDALL: in the Field, the Field job page */
      if(window._navToJob){ window._navToJob(pid); return; }
      if(window._openJobDetail){ window._openJobDetail(pid); return; }""")

# ── 12. 📄 Post job files: a tap on the drop box picks files ──
rep("""  ['dragenter', 'dragover'].forEach(function(n){ dz.addEventListener(n, function(e){ e.preventDefault(); dz.classList.add('on'); }); });""",
    """  dz.addEventListener('click', function(){ try { fi.click(); } catch (e) {} });   /* FIELDALL: a finger on the drop box = 📁 Pick files */
  ['dragenter', 'dragover'].forEach(function(n){ dz.addEventListener(n, function(e){ e.preventDefault(); dz.classList.add('on'); }); });""")

# ── 13. the call-lead form's Owner 1 / Owner 2: only an admin asks the server (texts ?owners is admin-only) ──
rep("""  if (!OWNC.at || Date.now() - OWNC.at > 60000) { OWNC.at = Date.now(); try { if (W._gcLsaPm && W._gcLsaPm.owners)""",
    """  if (!OWNC.at || Date.now() - OWNC.at > 60000) { OWNC.at = Date.now(); try { if (W._gcLsaPm && W._gcLsaPm.owners && W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin())   /* FIELDALL: the server answers admins only */""")

# ── 14. 🔐 Access codes: only for admins and the job's team (x10 codes-get: onJobTeam) ──
rep("""<button type="button" data-x10="codes">🔐 Access codes</button>""",
    """' + (faCodesOk(p) ? '<button type="button" data-x10="codes">🔐 Access codes</button>' : '') + '""")
rep("""function makeBar(p, field){
  css(); var b = D.createElement('div'); b.className = 'gcx10-bar gcx10-jobbar';""", """/* FIELDALL: the server's rule for the codes (x10.js codes-get: an admin, or the job's PM / APM / superintendent — _lib onJobTeam) */
function faCodesOk(p){
  try {
    if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true;
    var L = function(v){ return String(v == null ? '' : v).trim().toLowerCase(); };
    var em = L(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()), u = (typeof W._gcMeUser === 'function' && W._gcMeUser()) || {}, nm = L(u.name);
    var names = [p.pm, p.apm, p.assistantPm, p.superintendent, p.super, p.fieldSuper].map(L).filter(Boolean), ems = [p.pmEmail, p.apmEmail, p.superEmail, p.superintendentEmail].map(L).filter(Boolean);
    return (!!nm && names.indexOf(nm) >= 0) || (!!em && ems.indexOf(em) >= 0);
  } catch (e) { return true; }
}
function makeBar(p, field){
  css(); var b = D.createElement('div'); b.className = 'gcx10-bar gcx10-jobbar';""")

open(path, 'w', encoding='utf-8').write(src)
print('FIELDALL applied')
