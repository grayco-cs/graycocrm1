#!/usr/bin/env python3
"""patch NOLAUNCH (owner 12/23: "launch job is not when it's won just delete launch job the entire feature. We will add project and add
lead how we have been doing life never used launch job").

  1. 🚀 Launch Job is off every menu, tab list, role list, tab search, More sheet, help / tour / playbook text and button.
  2. Anything that still asks for the view 'launchjob' (an old saved view, an old link, old code) opens the ➕ New project form over
     Projects (window._gcNoLaunch in the page head; the app's first view, its view effect and _setView go through it). A role that never
     adds projects goes to Projects / Dashboard with a short note. Never a blank page.
  3. The ➕ New project form (patch NEWPROJ) has a second way in, window._gcNewJobForm(fill, done, opts): name, client, phone, e-mail, address,
     type, PM, amount; scope, source, sold by, property, dates, billing address and notes under "＋ More details". With a lead it links the two
     as before (_gcLaunchLink: the lead → Won, convertedTo; the job: leadId). Used by the lead's "＋ Make it a project", ✨ Fill from a
     lead (now on the form), the customer page / list, a partner's approved job and the schedule's "+ Create project".
     Who: admins and the office, and the roles that work leads (PM / APM, Estimator, Insurance, Mitigation PM); a PM sees only his own leads,
     jobs and customers in it. The invoice / receipt pickers' form is unchanged.
  Nothing stored is deleted; the old screen's code stays in the bundle, out of reach.

  python3 tools/patch_NOLAUNCH.py [index.html]        (a second run prints "already patched")
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_NOLAUNCH__' in src:
    print('already patched'); sys.exit(0)

def rep(old, new, n=1):
    global src
    c = src.count(old)
    assert c == n, (c, n, old[:160])
    src = src.replace(old, new)

def rex(pat, new, n):
    global src
    src, c = re.subn(pat, new, src)
    assert c == n, (c, n, pat[:120])

# ── 0. the old view's way out (page head: before the app draws anything) ─────────────────────────────────────────────────────────
HEAD = r'''<script id="gc-patch-nolaunch">
/* __GC_PATCH_NOLAUNCH__ — the 🚀 Launch Job screen is gone (owner 12/23). window._gcNoLaunch(view): 'launchjob' → 'projects', and the
   ➕ New project form opens over it once the person is signed in and the job list is here. Any other view: as it is. */
window._gcNoLaunch = (function(W){
  var busy = false;
  return function(v){
    if (v !== 'launchjob') return v;
    if (!busy) {
      busy = true; var n = 0, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
      (function go(){
        var ready = false;
        try { var A = W.__GC_AUTH__; ready = typeof W._gcOpenNewProject === 'function' && !!(A && A.email && A.email()) && !W.document.getElementById('gc-auth-gate') && !!(W._crm && Array.isArray(W._crm.users) && W._crm.users.length && Array.isArray(W._crm.projects)); } catch (e) {}
        if (!ready && ++n < 400) { ST.call(W, go, 300); return; }   /* a sign-in can take a while */
        ST.call(W, function(){ busy = false; }, 600);
        if (ready) { try { W._gcOpenNewProject(); } catch (e) {} }
      })();
    }
    return 'projects';
  };
})(window);
</script>
</head>
  <body>
'''
rep('</head>\n  <body>\n', HEAD)

# ── 1. the app: first view, view effect, _setView, tab lists, buttons ────────────────────────────────────────────────────────────
rep('try{return localStorage.getItem("grayco_view")||"dashboard"}catch(e){return"dashboard"}}),[ie,Se]',
    'try{var _v0=localStorage.getItem("grayco_view")||"dashboard";return window._gcNoLaunch?window._gcNoLaunch(_v0):_v0/* patch NOLAUNCH */}catch(e){return"dashboard"}}),[ie,Se]')
rep('ce.useEffect(function(){try{window._gcUx=window._gcUx||Ux}catch(_u){}try{if(P!=="dashboard"&&window.gcFeatureViewOk',
    'ce.useEffect(function(){try{window._gcUx=window._gcUx||Ux}catch(_u){}if(P==="launchjob"){D(window._gcNoLaunch(P));return}/* patch NOLAUNCH */try{if(P!=="dashboard"&&window.gcFeatureViewOk')
rep("window._setView=function(_v){ try{ localStorage.setItem('grayco_view', _v); }catch(e){}",
    "window._setView=function(_v){ if(window._gcNoLaunch)_v=window._gcNoLaunch(_v);/* patch NOLAUNCH */ try{ localStorage.setItem('grayco_view', _v); }catch(e){}")
rep('case"launchjob":return rc();', 'case"launchjob":return null/* patch NOLAUNCH: rc() is out of reach */;')
rep('{id:"launchjob",l:"Launch Job",ic:"🚀"},', '', 2)
rep("{id:'launchjob',l:'Launch Job',ic:'🚀'},", '')
rex(r'(?<!source:)"launchjob",', '', 10)
rep('onClick:()=>{Xi("launchjob"),setTimeout(()=>{dn(q=>({...q,client:E.name,clientPhone:E.phone||"",clientEmail:E.email||"",address:E.address||""}))},100)},children:"🚀"',
    'title:"New project for this customer","aria-label":"New project for this customer",onClick:()=>{window._gcNewJobForm&&window._gcNewJobForm({client:E.name,clientPhone:E.phone||"",clientEmail:E.email||"",billingAddress:E.address||"",customerId:E.source==="project"?"":E.id||""})}/* patch NOLAUNCH */,children:"＋ Project"')
rep('if(M.ext){if(typeof window._setView==="function")window._setView("launchjob");}else te(M.id)', 'te(M.id)')

# ── 2. the other lists ──────────────────────────────────────────────────────────────────────────────────────────────────────────
rep('      "launchjob":"Launch",\n', '')
rep('          if (/launch/i.test(txt)) return "launchjob";\n', '')
rep('        if (/launch/i.test(ht)) return "launchjob";\n', '')
rep("  if(VALID.indexOf(dest) < 0) dest = 'admin';", "  if(dest === 'launchjob') dest = 'projects';   /* patch NOLAUNCH: an old alert's link */\n  if(VALID.indexOf(dest) < 0) dest = 'admin';")
rex(r"  \{id:'launchjob', +label:'Launch Job', +aliases:\['launch','new job','start job','create job'\]\},\n", '', 1)
rep("aliases:['jobs','active jobs','project list']", "aliases:['jobs','active jobs','project list','new project','add project','new job']")
rex(r"  \{id:'launchjob', +icon:'🚀', label:'Launch Job'\},\n", '', 1)
rex(r"'launchjob',", '', 5)
rep('payments: 1, launchjob: 1, changeorders: 1', 'payments: 1, changeorders: 1')
rep("function lsGet(){ try { var x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && Array.isArray(x.order) && x.lab && typeof x.lab === 'object') return x; } catch (e) {} return { order: [], lab: {} }; }",
    "function gone(id){ return id === 'launchjob'; }   /* patch NOLAUNCH: a tab this computer remembers that is no longer in the CRM */\n"
    "function lsGet(){ try { var x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && Array.isArray(x.order) && x.lab && typeof x.lab === 'object') { x.order = x.order.filter(function(id){ return !gone(id); }); return x; } } catch (e) {} return { order: [], lab: {} }; }")
rep("  if (uid && Array.isArray(H[uid])) return H[uid].slice();\n  var ks = Object.keys(H); return ks.length === 1 && Array.isArray(H[ks[0]]) ? H[ks[0]].slice() : [];",
    "  var live = function(l){ return l.filter(function(id){ return !gone(id); }); };\n  if (uid && Array.isArray(H[uid])) return live(H[uid]);\n  var ks = Object.keys(H); return ks.length === 1 && Array.isArray(H[ks[0]]) ? live(H[ks[0]]) : [];")

# ── 3. words ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
rep('<td>Leads → Launch Job → fill in all fields → Save</td>', '<td>Projects → + New Project → fill it in → Create (or on a lead: ＋ Make it a project)</td>')
rep('an estimate started on a lead stays on that lead (🚀 Launch Job makes the job when it is won)', 'an estimate started on a lead stays on that lead (＋ Make it a project makes the job when it is won)')
rep("\\uD83D\\uDCD0 Estimate saved on the lead \\u2014 \\uD83D\\uDE80 Launch Job makes the job when it is won.", "\\uD83D\\uDCD0 Estimate saved on the lead \\u2014 when it is won, press \\uFF0B Make it a project on the lead.")
rep("To-Do and opens Launch Job filled in. Turn a code off", "To-Do and opens the New project form filled in. Turn a code off")
rep('Dashboard, To-Do, Approvals, Messages, Launch Job, Leads,', 'Dashboard, To-Do, Approvals, Messages, Leads,')
rep('✏️ to edit, or 🚀 to launch a job for that customer.', '✏️ to edit, or **＋ Project** to add a project for that customer.')
rep('- **🚀 Launch Job** makes a new job: fill it in once (or use **✨ Fill from a lead**), choose what is created (project, GrayCo Photos project, Google Doc and proposal, calendar events, checklists), and save. Every job gets one PO number.',
    '- **+ New Project** adds a project: the name, the customer, the address and a phone or e-mail, then save. A won lead is quicker: open it and press **＋ Make it a project** — the form comes filled in. Every job gets one PO number.')
rep('- **🚀 Convert to job** on a won lead makes the job.', '- **＋ Make it a project** on a won lead makes the job.')
rep('Open the lead → **🚀 Convert to job**. Or 🚀 Launch Job → **✨ Fill from a lead** → pick the lead → check the details → save.', 'Open the lead → **＋ Make it a project** → check the details → save. The lead moves to Won and the two stay linked.')
rep('**How do I start a new job?** 🚀 Launch Job → fill in the job, or ✨ Fill from a lead → choose what to create → save.', '**How do I start a new job?** ◫ Projects → **+ New Project** → fill it in → Create. From a lead: open the lead → **＋ Make it a project**.')
rep('Make a demo job with 🚀 Launch Job. Name it', 'Make a demo job with ◫ Projects → + New Project. Name it')
rep('✅ Contacted, 🚀 Convert to job → Launch Job.', '✅ Contacted, ＋ Make it a project.')
rep('5. **🚀 Convert to job** once the visit is booked', '5. **＋ Make it a project** once the visit is booked')
rep("title: 'Launch the job', body: 'Won it? On the lead, 🚀 Convert to job opens Launch Job filled in from the lead. Check it, then 🚀 Launch Job — Create Everything. The job and the lead stay linked, and the lead moves to Won.'",
    "title: 'Make it a project', body: 'Won it? On the lead, press ＋ Make it a project: the New project form opens filled in from the lead. Check it and save. The project and the lead stay linked, and the lead moves to Won.'")
rep("['🚀', 'Launch Job', 'when it is won']", "['◫', 'Projects', 'a won lead → ＋ Make it a project']")
rep("{ skipLabel: 'Pick later (on Convert to job)' }", "{ skipLabel: 'Pick later (when it becomes a project)' }")
rep('data-d="convert">🚀 Convert to job</button>', 'data-d="convert">＋ Make it a project</button>')
rep("label: '🚀 Convert to job' }", "label: '＋ Make it a project' }")
rep('data-a="newjob">🚀 New job</button>', 'data-a="newjob">＋ New project</button>')
rep('>Save and convert</button>', '>Save and go on</button>')

# ── 4. the ways in ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
# the schedule's "+ Create project"
rep("    if(!matched && val.length > 2){\n      var btn = document.createElement('button');\n      btn.id = 'gc-sched-create-btn';",
    "    if(!matched && val.length > 2 && window._gcNewJobCan && window._gcNewJobCan()){   /* patch NOLAUNCH: only who adds projects */\n      var btn = document.createElement('button');\n      btn.id = 'gc-sched-create-btn';")
i = src.index("        // Use the CRM's launchJob if available, otherwise create project directly")
j = src.index("        btn.remove();\n      };\n      input.parentElement.appendChild(btn);", i)
src = src[:i] + "        window._gcCreateProjectFromSchedule(val, input);   /* patch NOLAUNCH: the ➕ New project form, filled in */\n" + src[j:]
i = src.index("window._gcCreateProjectFromSchedule = async function(projName, schedInput){")
j = src.index("// ── 5. Also add logout to the 💎 hub footer", i)
src = src[:i] + r'''window._gcCreateProjectFromSchedule = function(projName, schedInput){   /* patch NOLAUNCH: the normal ➕ New project form; the schedule's box then holds that project */
  if(typeof window._gcNewJobForm !== 'function') return null;
  return window._gcNewJobForm({ name: projName }, function(p){
    var n = 0, put = function(){
      try{
        var el = (schedInput && schedInput.isConnected ? schedInput : null) || document.querySelector('input[list="_schPL"]'); if(!el) return;
        var set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        set.call(el, p.name + (p.autoPO ? ' [' + p.autoPO + ']' : ''));
        el.dispatchEvent(new Event('input', { bubbles: true }));   /* the form picks it once the job is in its list */
      }catch(e){}
      if(++n < 3) setTimeout(put, 700);
    };
    setTimeout(put, 250);
  }, { stay: true });
};

''' + src[j:]
# the approvals row and a partner's job
rep("if (!call('_gcPartnerJobOpen', t)) go('launchjob');", "if (!call('_gcPartnerJobOpen', t)) go('projects');")
rep("/* ── a job a partner sent: ✅ Approve → Launch Job filled in; the approval clears itself ── */", "/* ── a job a partner sent: ✅ Approve → the ➕ New project form filled in (patch NOLAUNCH); the approval clears itself ── */")
rep("  try { if (typeof W._setView === 'function') W._setView('launchjob'); } catch (e) {}\n  var fill = { name: s(j.name)", "  var fill = { name: s(j.name)")
i = src.index("  var n = 0;\n  (function tryFill(){\n    if (typeof W._gcLaunchPrefill === 'function') { try { W._gcLaunchPrefill(fill); toast('Launch Job is filled in from ' + s(t.partner)")
j = src.index("  return true;\n}\nW._gcPartnerJobOpen = openJob;", i)
src = src[:i] + r'''  if (typeof W._gcNewJobForm !== 'function') return false;
  fill.tag = tagOf(t.id); fill.from = 'Sent by ' + s(t.partner) + ' — check it, pick the PM, then save.';
  W._gcNewJobForm(fill, function(){ later(sweep, 1200); }, { open: true });
''' + src[j:]
rep("t.doneBy = 'Launch Job';", "t.doneBy = 'New project form';")
# ✨ Fill from a lead: on the form now
i = src.index('/* Launch Job: "✨ Fill from a lead" */')
rep('/* Launch Job: "✨ Fill from a lead" */', '/* "✨ Fill from a lead" on the ➕ New project form (patch NOLAUNCH: was a bar on Launch Job) */')
rep("function fillFromLead(l){\n  if (typeof W._gcLaunchPrefill !== 'function') { toast('Open Launch Job first.', true); return; }\n", "function leadFill(l){\n")
i = src.index("  W._gcLaunchPrefill(o); W.__gcX12LaunchLead = l.id;\n")
j = src.index('/* Estimates: "＋ From a similar job" */', i)
src = src[:i] + "  o.leadId = l.id; return o;\n}\nW._gcLeadFill = { list: leads, fill: leadFill };\n" + src[j:]
rep(" try { launchBar(); } catch (e) {}", "")
rep("fillFromLead: fillFromLead", "fillFromLead: leadFill")
# the customer page
i = src.index("    else if (a === 'newjob') { sh.ov.remove();")
j = src.index("\n", i)
src = src[:i] + "    else if (a === 'newjob') { sh.ov.remove(); if (W._gcNewJobForm) W._gcNewJobForm({ client: name, clientPhone: s(c.phone), clientEmail: s(c.email), address: '', billingAddress: s(c.address) /* patch JOBLOC: type the new job's site */, customerId: s(c.id) }); }   /* patch NOLAUNCH */" + src[j:]
# the lead's button
rep("{ skipLabel: 'Skip — pick on Launch Job' }", "{ skipLabel: 'Skip — pick it on the form' }")
rep("    closeDrawer(); goView('launchjob');\n    var it = inboxOf(l) || {}, fill = {", "    var it = inboxOf(l) || {}, fill = {")
rep("fill = Object.assign(fill, W._gcLeadLaunchExtra(l, estimateFor(l))); W.__gcX12LaunchLead = l.id; } catch (e) {}", "fill = Object.assign(fill, W._gcLeadLaunchExtra(l, estimateFor(l))); } catch (e) {}")
i = src.index("    var n = 0; (function tryFill(){ if (typeof W._gcLaunchPrefill === 'function')")
j = src.index("\n", i)
src = src[:i] + ("    fill.leadId = l.id;\n"
  "    if (typeof W._gcNewJobForm === 'function') W._gcNewJobForm(fill, function(){ closeDrawer(); }, { open: true }); else toast('Still loading — try again in a moment.', true);   /* patch NOLAUNCH: the ➕ New project form, filled in; the lead stays open until it is saved */") + src[j:]
# the link: also from the form, which knows its lead
rep("W._gcLaunchLink = function(job){\n", "W._gcLaunchLink = function(job, sure){   /* patch NOLAUNCH: sure = the New project form was opened from this very lead */\n")
rep("used once: the next Launch Job is not tied to this lead", "used once: the next project is not tied to this lead")
rep("    var L = arr(W._crm && W._crm.leads).concat(arr(W._gcLeadsList)), l = null;\n    for (var i = 0; i < L.length; i++) if (L[i] && s(L[i].id) === lid)",
    "    var L = arr(W._crm && W._crm.leads).concat(arr(W._gcLeadsList)), l = null;\n    try { if (sure && W._gcLeadsHubKit && W._gcLeadsHubKit.all) L = arr(W._gcLeadsHubKit.all()).concat(L); } catch (e) {}\n    for (var i = 0; i < L.length; i++) if (L[i] && s(L[i].id) === lid)")
rep("    if (s(l.convertedTo || l.projectId) && s(l.convertedTo || l.projectId) !== s(job.id)) return false;   /* already a job */",
    "    if (!sure && s(l.convertedTo || l.projectId) && s(l.convertedTo || l.projectId) !== s(job.id)) return false;   /* already a job */")
rep("    if (!(same(job.name, l.name || l.title)", "    if (!sure && !(same(job.name, l.name || l.title)")
rep("text: '🚀 Job launched — ' + s(job.name)", "text: '＋ Made a project — ' + s(job.name)")

# ── 5. the form ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
rep("W._gcNewProjectCan = can;\n", r'''W._gcNewProjectCan = can;
/* patch NOLAUNCH — who adds a project outside the money screens: the same people, and the roles that work leads (a PM turns his own won lead
   into a project). By role; never the Marketing Manager, a Superintendent or a crew. */
function roleNow(){ try { if (W._gcRP && W._gcRP.role) return s(W._gcRP.role()); } catch (e) {} try { return s(W._gcRoleOf ? W._gcRoleOf(meUser()) : meUser().role); } catch (e) { return s(meUser().role); } }
function canJob(){
  if (can()) return true;
  try { if (W._gcIsMM && W._gcIsMM()) return false; } catch (e) {}
  return /project manager|^assistant p|^apm$|estimator|^insurance|^mitigation( pm| manager)?$/i.test(roleNow());
}
W._gcNewJobCan = canJob;
function scoped(){ try { return !!(W._gcMyScope && W._gcMyScope.on()); } catch (e) { return false; } }   /* a PM / estimator: his own jobs, leads and customers only */
function myIds(){ try { return W._gcMyScope.jobIds() || {}; } catch (e) { return {}; } }
''')
rep("function form(o){\n  return new Promise(function(res){\n    var old = D.getElementById('gc-np-ov'); if (old) old.remove();\n",
    r'''var MORE_NP = [['start', 'Start date', 'date'], ['end', 'End date', 'date'], ['source', 'Where it came from', 'text'], ['sold', 'Sold by', 'text']];
function form(o){
  return new Promise(function(res){
    var old = D.getElementById('gc-np-ov'); if (old) old.remove();
    var J = o.job || null, OKT = J ? (J.leadId ? '＋ Make it a project' : 'Create project') : 'Create project & use it';   /* patch NOLAUNCH: J = the project form (no invoice behind it) */
''')
rep("    var type0 = typeFor(co, cust, o);\n", r'''    var type0 = typeFor(co, cust, o), PMS = pms(), pm0 = '';
    if (J) {
      status = /^(active|completed)$/.test(s(J.status)) ? s(J.status) : 'bidding'; type0 = s(J.type); if (o.amount) contract = String(o.amount);
      try { if (W._pmList) PMS = arr(W._pmList(users())).map(function(u){ return s(u.name); }).filter(Boolean); } catch (e) {}
      pm0 = s(J.pm); if (!can()) { if (!pm0 && /project manager|^assistant p|^apm$/i.test(roleNow())) pm0 = s(meUser().name); PMS = [s(meUser().name)]; }   /* a PM makes his own project; the office picks for anybody */
      if (pm0 && PMS.indexOf(pm0) < 0) PMS = [pm0].concat(PMS);
    }
    var TYPES0 = J && type0 && !JOB_TYPES.some(function(t){ return t[0] === type0; }) ? [[type0, type0]].concat(JOB_TYPES) : JOB_TYPES;
    var CUSTS = customers(); if (J && scoped()) { var _ids = myIds(), _cn = {}; projects().forEach(function(p){ if (_ids[s(p.id)]) _cn[low(p.client || p.customer)] = 1; }); CUSTS = CUSTS.filter(function(c){ return _cn[low(c.name || c.company)]; }); }
    var LEADS = []; if (J && !J.leadId && !J.tag && W._gcLeadFill) { try { LEADS = arr(W._gcLeadFill.list()).filter(function(l){ return s(l.id) && (!W._gcLeadScope || W._gcLeadScope.has(l)); }).sort(function(a, b){ return (/^won$/i.test(s(b.stage)) ? 1 : 0) - (/^won$/i.test(s(a.stage)) ? 1 : 0); }).slice(0, 300); } catch (e) { warn(e); } }
''')
rep("""'<div style="font-size:12.5px;color:#475569;margin-top:2px">For: ' + esc(ctxLine) + '</div>' +\n""",
    """'<div style="font-size:12.5px;color:#475569;margin-top:2px">' + (J ? esc(s(J.from) || (J.leadId ? 'Filled in from the lead — check it, then save.' : 'A name, a type and a phone or e-mail are enough to start.')) : 'For: ' + esc(ctxLine)) + '</div>' +
      (LEADS.length ? '<label style="' + L + '">✨ Fill from a lead <span style="font-weight:400;color:#64748b">(optional)</span><select data-np="fromlead" style="' + I + '"><option value="">— pick a lead —</option>' + LEADS.map(function(l){ return '<option value="' + esc(l.id) + '">' + esc((/^won$/i.test(s(l.stage)) ? '🏆 ' : '') + (s(l.name || l.title) || 'Lead') + (l.address ? ' — ' + s(l.address).split(',')[0] : '')) + '</option>'; }).join('') + '</select></label>' : '') +\n""")
rep("        customers().slice(0, 3000).map(function(c){ return '<option value=\"' + esc(c.name || c.company) + '\">'; })", "        CUSTS.slice(0, 3000).map(function(c){ return '<option value=\"' + esc(c.name || c.company) + '\">'; })")
rep("""<input data-np="ph" type="tel" inputmode="tel" style="' + I + '" autocomplete="off">""", """<input data-np="ph" type="tel" inputmode="tel" style="' + I + '" value="' + esc(J && J.clientPhone) + '" autocomplete="off">""")
rep("""<input data-np="em" type="email" style="' + I + '" autocomplete="off">""", """<input data-np="em" type="email" style="' + I + '" value="' + esc(J && J.clientEmail) + '" autocomplete="off">""")
rep("""<select data-np="status" style="' + I + '"><option value="completed\"""", """<select data-np="status" style="' + I + '">' + (J ? '<option value="bidding"' + (status === 'bidding' ? ' selected' : '') + '>Bidding (not signed yet)</option>' : '') + '<option value="completed\"""")
rep("""<select data-np="type" style="' + I + '">' + JOB_TYPES.map(""", """<select data-np="type" style="' + I + '">' + (J ? '<option value="">— pick the type —</option>' : '') + TYPES0.map(""")
rep("""<select data-np="pm" style="' + I + '"><option value="">— none —</option>' + pms().map(function(n){ return '<option>' + esc(n) + '</option>'; })""",
    """<select data-np="pm" style="' + I + '"><option value="">' + (J ? '— no PM yet —' : '— none —') + '</option>' + PMS.map(function(n){ return '<option' + (n === pm0 ? ' selected' : '') + '>' + esc(n) + '</option>'; })""")
rep("""      '<div data-np="dups" style="margin-top:12px"></div>' +\n""",
    """      (J ? '<button type="button" data-np="more" aria-expanded="false" style="display:block;width:100%;margin-top:12px;padding:10px;border:1px dashed #cbd5e1;border-radius:10px;background:transparent;color:#1d4ed8;font:700 14px Inter,Arial,sans-serif;cursor:pointer">＋ More details (optional)</button>' +
        '<div data-np="morebox" hidden><div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px">' + MORE_NP.map(function(m){ return '<label style="' + L + '">' + m[1] + '<input data-np="' + m[0] + '" type="' + m[2] + '" style="' + I + '" value="' + esc({ start: J.startDate, end: J.endDate, source: J.source, sold: J.soldBy }[m[0]]) + '" autocomplete="off"></label>'; }).join('') + '</div>' +
        '<label style="' + L + '">Property<select data-np="sector" style="' + I + '">' + ['', 'Residential', 'Multi-Family', 'Commercial', 'Industrial'].map(function(x){ return '<option value="' + x + '"' + (x === s(J.sector) ? ' selected' : '') + '>' + (x || '— pick —') + '</option>'; }).join('') + '</select></label>' +
        '<label style="' + L + '">Billing address <span style="font-weight:400;color:#64748b">(if not the job address)</span><input data-np="bill" style="' + I + '" value="' + esc(J.billingAddress) + '" autocomplete="off"></label>' +
        '<label style="' + L + '">Scope of work<textarea data-np="scope" rows="3" style="' + I + '">' + esc(J.scope) + '</textarea></label>' +
        '<label style="' + L + '">Notes (staff only)<textarea data-np="notes" rows="2" style="' + I + '">' + esc(J.notes) + '</textarea></label></div>' : '') +
      '<div data-np="dups" style="margin-top:12px"></div>' +\n""")
rep("cursor:pointer\">Create project &amp; use it</button>' +", "cursor:pointer\">' + esc(OKT) + '</button>' +")
rep("""      '<div style="font-size:11.5px;color:#64748b;margin-top:8px">📝 Marked "made during invoice entry" so it can be reviewed later (Projects → 📝 Invoice entry).</div></div>';""",
    """      (J ? '' : '<div style="font-size:11.5px;color:#64748b;margin-top:8px">📝 Marked "made during invoice entry" so it can be reviewed later (Projects → 📝 Invoice entry).</div>') + '</div>';""")
rep("    function paintDups(){\n      M = matches(Object.assign({ po: o.po }, fields()), o);   /* INVMATCH: the invoice's memo too */ armed = false; q('ok').textContent = 'Create project & use it';",
    r'''    var HID = 0;   /* patch NOLAUNCH: look-alikes that are another PM's — said, never shown */
    if (J) {
      var f0 = fields; fields = function(){ var f = f0(); ['start', 'end', 'source', 'sold', 'sector', 'bill', 'scope', 'notes'].forEach(function(k){ f[k] = s(q(k).value); }); return f; };
      q('more').addEventListener('click', function(){ var b = q('morebox'); b.hidden = !b.hidden; this.setAttribute('aria-expanded', String(!b.hidden)); this.textContent = b.hidden ? '＋ More details (optional)' : '－ Fewer details'; });
      if (q('fromlead')) q('fromlead').addEventListener('change', function(){ var id = this.value, l = LEADS.filter(function(x){ return s(x.id) === id; })[0]; if (l) res(form(jobCtx(W._gcLeadFill.fill(l)))); });   /* the form again, filled in from it */
    }
    function paintDups(){
      M = matches(Object.assign({ po: o.po }, fields()), o);   /* INVMATCH: the invoice's memo too */ armed = false; q('ok').textContent = OKT;
      HID = 0; if (J && scoped()) { var ids = myIds(), all = M; M = all.filter(function(m){ return ids[s(m.p.id)]; }); HID = all.filter(function(m){ return !ids[s(m.p.id)] && m.sc >= 40; }).length; }''')
rep("color:#1d4ed8;font-weight:700;cursor:pointer\">Use this job</button></div>'; }).join('') + '</div>' : '';\n",
    "color:#1d4ed8;font-weight:700;cursor:pointer\">Use this job</button></div>'; }).join('') + '</div>' : '';\n"
    "      if (HID) q('dups').insertAdjacentHTML('beforeend', '<div data-np-hid style=\"border:1px solid #f59e0b;background:#fffbeb;border-radius:10px;padding:9px 11px;margin-top:6px;font-size:13.5px;color:#92400e\">There is already a job at this address that is not yours. Ask the office before you make a second one.</div>');\n")
rep("    var typeTouched = false; q('type')", "    var typeTouched = !!J; q('type')")
rep("    later(function(){ try { (q('name').value ? q('cust') : q('name')).focus(); } catch (e) {} }, 30);\n    var done = function(v){ ov.remove(); res(v); };",
    "    if (!(J && q('name').value)) later(function(){ try { (q('name').value ? q('cust') : q('name')).focus(); } catch (e) {} }, 30);\n    var done = function(v){ ov.remove(); if (v && J) v.fill = J; res(v); };")
rep("      var cc0 = customers().filter(function(x){ return low(x.name || x.company) === low(f.customer); })[0];   /* patch CCCONTACT2 */\n",
    "      if (J && !f.type) { q('err').textContent = 'Pick the job type.'; q('type').focus(); return; }\n"
    "      var cc0 = customers().filter(function(x){ return low(x.name || x.company) === low(f.customer); })[0];   /* patch CCCONTACT2 */\n"
    "      if (J && W._gcHasContact && !W._gcHasContact({ clientPhone: f.ph || (cc0 && cc0.phone), clientEmail: f.em || (cc0 && cc0.email) })) { q('err').textContent = 'Add the customer\\u2019s phone or e-mail \\u2014 every job needs one.'; return; }   /* JOBCONTACT, as + New Project asks */\n")
rep("      if (M.length && !armed) {", "      var L1 = J && J.leadId && leadRec(J.leadId), ex1 = L1 && leadJob(L1); if (ex1) { done({ project: ex1, existing: true, typed: f }); return; }   /* its job was made meanwhile (another computer, the lead's own bid job): that one, never a second */\n      if ((M.length || HID) && !armed) {")
rep("'These look like the same job. Pick \"Use this job\" — or click again to make a new one.'", "M.length ? 'These look like the same job. Pick \"Use this job\" — or click again to make a new one.' : 'Ask the office first — or click again to make a new one.'")
rep("      make(f, o).then(function(p){ if (!p) { b.disabled = false; b.textContent = 'Create project & use it';", "      make(f, o).then(function(p){ if (!p) { b.disabled = false; b.textContent = OKT;")
rep("        function(e){ b.disabled = false; b.textContent = 'Create project & use it';", "        function(e){ b.disabled = false; b.textContent = OKT;")
rep("    Object.assign(extra, adPatch);\n    var j = null, base = {", r'''    Object.assign(extra, adPatch);
    var J = o.job || null;
    if (J) {   /* patch NOLAUNCH: a project, not an invoice's — its own notes, scope, source, dates and lead */
      note = s(f.notes); if (s(J.tag) && note.indexOf(s(J.tag)) < 0) note = (note ? note + '\n' : '') + s(J.tag);
      delete extra.dataEntry; extra.createdVia = 'new-project'; extra.companyIdBy = me;
      if (!(can() && !J.leadId)) { delete extra.graycoOrigin; delete extra.source; }
      if (f.source) extra.source = f.source;
      if (f.scope) extra.scope = f.scope; if (f.sector) extra.sector = f.sector; if (f.sold) extra.soldBy = f.sold; if (f.bill) extra.billingAddress = f.bill;
      if (f.start && !extra.startDate) extra.startDate = f.start; if (f.end && !extra.endDate) extra.endDate = f.end;
      if (J.smsConsent) extra.smsConsent = J.smsConsent; if (J.smsMarketing) extra.smsMarketing = J.smsMarketing;
      if (!extra.customerId && s(J.customerId) && low(J.client) === low(f.customer)) extra.customerId = s(J.customerId);
      if (J.leadId) { extra.leadId = s(J.leadId); extra.fromLeadId = s(J.leadId); }
    }
    var j = null, base = {''')
rep("(c && !custHasJobs(c) ? s(c.address) : '')", "(!J && c && !custHasJobs(c) ? s(c.address) : '')")   # JOBLOC: a billing address is never the site by itself
rep("j = W._gcSelfAddJob(base, 'invoice-entry');", "j = W._gcSelfAddJob(base, J ? extra.createdVia : 'invoice-entry');")
rep("try { if (W._gcSetJobSource) W._gcSetJobSource(j.id, 'company'); } catch (e) {}\n    try { if (adSkip",
    "try { if (W._gcSetJobSource && !(J && !extra.graycoOrigin)) W._gcSetJobSource(j.id, 'company'); } catch (e) {}\n"
    "    if (J) { tieLead(j, J); jobDates(j, f); }\n    try { if (adSkip")
rep("'Made Active during invoice entry without its dates (Skip for now).'", "'Made Active ' + (J ? 'when it was added' : 'during invoice entry') + ' without its dates (Skip for now).'")
rep("W._gcNewProjectLog = function(){ return LOG.slice(); };\n", r'''W._gcNewProjectLog = function(){ return LOG.slice(); };

/* ── patch NOLAUNCH: the same form with no invoice behind it (a lead, a customer, a partner's job, the schedule, or nothing) ── */
function jobCtx(f){ f = f || {}; return { job: f, id: '', kind: 'job', customer: s(f.client), vendor: '', memo: '', jobName: s(f.name), address: s(f.address), po: '', amount: num(f.contract), date: '', invNum: '', companyId: coOf(f), status: '', source: '', from: '' }; }
function leadRec(id){
  id = s(id); if (!id) return null; var L = [];
  try { if (W._gcLeadsHubKit && W._gcLeadsHubKit.all) L = arr(W._gcLeadsHubKit.all()); } catch (e) {}
  return L.concat(arr(crm().leads), arr(W._gcLeadsList)).filter(function(l){ return s(l.id) === id; })[0] || null;
}
function coOf(f){   /* the lead's company; else the job's own rule (its type) */
  if (s(f.companyId)) return s(f.companyId);
  try { var C = W._gcCo, l = f.leadId && leadRec(f.leadId); if (C && l && C.ofLead) return s(C.ofLead(l)); if (C && C.ofJob && s(f.type) && (!C.filter || C.filter() === 'all')) return s(C.ofJob({ name: f.name, type: f.type, client: f.client })); } catch (e) { warn(e); }
  return '';
}
function leadJob(l){   /* the project this lead already is */
  var ids = {}; [l.convertedTo, l.projectId, l.pid, l.jobId].forEach(function(x){ if (s(x)) ids[s(x)] = 1; });
  return projects().filter(function(p){ return !/archiv|deleted/i.test(s(p.status)) && (ids[s(p.id)] || s(p.leadId) === s(l.id) || s(p.fromLeadId) === s(l.id)); })[0] || null;
}
function tieLead(j, F){ if (!s(F.leadId)) return; try { W.__gcX12LaunchLead = s(F.leadId); if (W._gcLaunchLink) W._gcLaunchLink(j, true); } catch (e) { warn(e); } W.__gcX12LaunchLead = ''; }   /* the lead → Won, converted to this project */
function jobDates(j, f){   /* its start / end on the schedule, as + New Project puts them */
  if (typeof W._setSchedule !== 'function') return; var add = [], row = function(d, t, ty, n){ return { id: 'SCH' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), title: s(j.name) + t, pid: j.id, date: d, time: '08:00', endTime: '17:00', assignee: s(j.pm), vendor: '', type: ty, address: s(j.address), notes: n, by: meName() }; };
  if (f.start) add.push(row(f.start, ' — Project Start', 'work', 'Auto-created from project start date')); if (f.end) add.push(row(f.end, ' — End Date', 'meeting', 'Project end date'));
  if (add.length) try { W._setSchedule(function(prev){ return (Array.isArray(prev) ? prev : []).concat(add); }); } catch (e) { warn(e); }
}
function openPid(pid){
  try { if (D.documentElement.classList.contains('_fieldmode') && typeof W._gcJobDashboard === 'function') W._gcJobDashboard(pid);
    else if (typeof W._gcGoToTaskJob === 'function') W._gcGoToTaskJob(pid, ''); else if (typeof W._navToJob === 'function') W._navToJob(pid); else if (W._setView) W._setView('projects'); } catch (e) { warn(e); }
}
/* fill: { name, client, clientPhone, clientEmail, address, billingAddress, type, sector, pm, contract, scope, source, soldBy, startDate, endDate, notes,
   leadId, companyId, customerId, tag (a partner's approval), from (the line under the title) } · done(project, result) · opts { stay: true } keeps the screen */
W._gcNewJobForm = function(fill, done, opts){
  var F = Object.assign({}, fill || {}), O = opts || {};
  if (!canJob()) { toast('The office adds new projects — ask them to make this one.'); return Promise.resolve(null); }
  var L = F.leadId ? leadRec(F.leadId) : null, ex = L && leadJob(L);
  if (ex) { toast('This lead is a project already — opening it.'); if (!O.stay) openPid(ex.id); return Promise.resolve({ project: ex, existing: true }); }
  if (L) { if (L.smsConsent && !F.smsConsent) F.smsConsent = L.smsConsent; if (L.smsMarketing && !F.smsMarketing) F.smsMarketing = L.smsMarketing; }
  return form(jobCtx(F)).then(function(r){
    if (!r || !r.project) return null;
    var p = r.project, G = r.fill || F;
    if (r.existing) {   /* "Use this job": the lead / the partner's approval belongs to that one */
      var patch = {}; if (s(G.leadId) && !s(p.leadId)) { patch.leadId = s(G.leadId); patch.fromLeadId = s(G.leadId); }
      if (s(G.tag) && s(p.notes).indexOf(s(G.tag)) < 0) patch.notes = (s(p.notes) ? s(p.notes) + '\n' : '') + s(G.tag);
      var T = r.typed || {}; [['scope', 'scope'], ['contract', 'contract'], ['pm', 'pm'], ['address', 'address'], ['ph', 'clientPhone'], ['em', 'clientEmail'], ['sector', 'sector'], ['sold', 'soldBy'], ['bill', 'billingAddress'], ['start', 'startDate'], ['end', 'endDate']].forEach(function(k){ if (T[k[0]] && !(+p[k[1]] > 0) && !s(p[k[1]]).replace(/^0$/, '')) patch[k[1]] = T[k[0]]; });   /* what was typed fills its blanks */
      if (Object.keys(patch).length && W._gcxPatchJob) { try { W._gcxPatchJob(s(p.id), patch, G.leadId ? 'made from a lead' : 'sent by a partner'); } catch (e) { warn(e); } }
      tieLead(Object.assign({}, p), G);
    }
    toast('✓ ' + (r.existing ? 'Using' : 'Project made:') + ' ' + s(p.name) + (p.autoPO ? ' · PO ' + s(p.autoPO) : '') + (G.leadId ? ' — the lead is Won.' : ''));
    if (typeof done === 'function') { try { done(p, r); } catch (e) { warn(e); } }
    if (!O.stay) later(function(){ openPid(p.id); }, 400);
    return r;
  });
};
/* the old Launch Job view (window._gcNoLaunch): the form, over Projects; a role that does not add projects goes to a screen it has */
W._gcOpenNewProject = function(){
  if (D.getElementById('gc-np-ov')) return;
  if (canJob()) { W._gcNewJobForm({}); return; }
  try { var l = W._gcUx && W._gcUx[roleNow()]; if (Array.isArray(l) && l.indexOf('projects') < 0 && W._setView) W._setView('dashboard'); } catch (e) { warn(e); }
};
''')
rep("t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#0f2440;color:#fff;padding:10px 18px;border-radius:10px;z-index:2147483601;",
    "t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:10px 18px;border-radius:10px;z-index:2147483601;")

open(path, 'w', encoding='utf-8').write(src)
print('patched NOLAUNCH')
