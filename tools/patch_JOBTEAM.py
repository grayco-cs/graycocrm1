#!/usr/bin/env python3
"""JOBTEAM (owner 12/4): Job team pickers - admins are PMs too; the APM can be any employee;
the Super can be an APM or a super. Reassign open work can move chosen jobs, not only all."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
if '/*JOBTEAM*/' in src:
    print('already patched'); sys.exit(0)
def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:80])
    src = src.replace(old, new)

rep("function supers(){ return active(allUsers()).filter(isSuper); }\n",
    "function supers(){ return active(allUsers()).filter(isSuper); }\n"
    "/*JOBTEAM*/ function jobPms(){ return active(allUsers()).filter(function(u){ return isPm(u) || isAdminUser(u); }); }\n"
    "function jobApms(){ return active(allUsers()).filter(function(u){ return u && s(u.name); }); }\n"
    "function jobSupers(){ return active(allUsers()).filter(function(u){ return isSuper(u) || isApm(u); }); }\n")
rep("'PM <select data-pmg=\"jpm\" style=\"padding:6px\">' + peopleOpts(pms(), '', '—')",
    "'PM <select data-pmg=\"jpm\" style=\"padding:6px\">' + peopleOpts(jobPms(), '', '—')")
rep("'APM <select data-pmg=\"japm\" style=\"padding:6px\">' + peopleOpts(apms(), '', '—')",
    "'APM <select data-pmg=\"japm\" style=\"padding:6px\">' + peopleOpts(jobApms(), '', '—')")
rep("'Super <select data-pmg=\"jsup\" style=\"padding:6px\">' + peopleOpts(supers(), '', '—')",
    "'Super <select data-pmg=\"jsup\" style=\"padding:6px\">' + peopleOpts(jobSupers(), '', '—')")

# reassign: optional list of job ids
rep("        if (!p || p.deleted || CLOSED.test(s(p.status))) return p;\n        var ch = {};\n        if (hitP(p.pm || p.projectManager))",
    "        if (!p || p.deleted || CLOSED.test(s(p.status))) return p;\n        if (o.only && o.only.indexOf(s(p.id)) < 0) return p;   /* JOBTEAM: only the jobs picked */\n        var ch = {};\n        if (hitP(p.pm || p.projectManager))")

rep("""    + '<div style="color:#475569;margin-bottom:6px">Moves every open job (PM, APM, super) and open lead from one person to another — for someone leaving or changing roles. Closed jobs keep their name.</div>'""",
    """    + '<div style="color:#475569;margin-bottom:6px">Moves open jobs (PM, APM, super) and open leads from one person to another — for someone leaving or changing roles. Pick the person, then untick any job that should stay. Closed jobs keep their name.</div>'""")
rep("""    + '<button type="button" class="gc-adm-btn" data-pmg-act="reassign">Reassign…</button>'\n""",
    """    + '<button type="button" class="gc-adm-btn" data-pmg-act="reassign">Reassign…</button>'\n    + '<div data-pmg-rjobs style="margin-top:6px"></div>'\n""")

# list the person's open jobs when "From" changes
rep("  if (t.getAttribute('data-pmg') === 'job') {\n",
    """  if (t.getAttribute('data-pmg') === 'rfrom') {   /* JOBTEAM */
    var rb = UI.box.querySelector('[data-pmg-rjobs]'), fu = findUser(t.value);
    if (rb) {
      if (!fu) rb.innerHTML = '';
      else {
        var mine = liveJobs().filter(function(p){ return samePerson(p.pm || p.projectManager, fu) || namesOf(p.apm).some(function(n){ return samePerson(n, fu); }) || samePerson(p.superintendent, fu); });
        rb.innerHTML = mine.length ? '<div style="font-weight:600;margin:4px 0">' + esc(fu.name) + '\\'s open jobs (' + mine.length + ') — untick any that stay</div>'
          + '<label style="margin-right:12px"><input type="checkbox" data-pmg-rall checked> All</label>'
          + mine.map(function(p){ return '<label style="display:block;padding:2px 0"><input type="checkbox" data-pmg-rjob="' + esc(s(p.id)) + '" checked> ' + esc((p.autoPO ? p.autoPO + ' · ' : '') + s(p.name)) + '</label>'; }).join('')
          + '<label style="display:block;margin-top:4px"><input type="checkbox" data-pmg-rleads checked> Their open leads too</label>'
          : '<div style="color:#475569">' + esc(fu.name) + ' has no open jobs. Leads still move.</div><label style="display:block"><input type="checkbox" data-pmg-rleads checked> Their open leads too</label>';
      }
    }
  }
  if (t.hasAttribute && t.hasAttribute('data-pmg-rall')) Array.prototype.forEach.call(UI.box.querySelectorAll('[data-pmg-rjob]'), function(x){ x.checked = t.checked; });
  if (t.getAttribute('data-pmg') === 'job') {
""")

rep("""    var nJ = liveJobs().filter(function(p){ return samePerson(p.pm || p.projectManager, f) || namesOf(p.apm).some(function(n){ return samePerson(n, f); }) || samePerson(p.superintendent, f); }).length;
    if (!W.confirm('Move ' + nJ + ' open job' + (nJ === 1 ? '' : 's') + ' and every open lead from ' + f.name + ' to ' + to.name + '? Closed jobs keep ' + f.name + '. This is logged.')) return;
    reassign(f.email || f.id, to.email || to.id).then(""",
    """    var nJ = liveJobs().filter(function(p){ return samePerson(p.pm || p.projectManager, f) || namesOf(p.apm).some(function(n){ return samePerson(n, f); }) || samePerson(p.superintendent, f); }).length;
    var boxes = UI.box.querySelectorAll('[data-pmg-rjob]'), ro = {};   /* JOBTEAM: only the ticked jobs */
    if (boxes.length) { ro.only = Array.prototype.filter.call(boxes, function(x){ return x.checked; }).map(function(x){ return x.getAttribute('data-pmg-rjob'); }); nJ = ro.only.length; }
    var lb = UI.box.querySelector('[data-pmg-rleads]'); if (lb && !lb.checked) ro.leads = false;
    if (!nJ && ro.leads === false) { toast('Tick at least one job, or their leads.', true); return; }
    if (!W.confirm('Move ' + nJ + ' open job' + (nJ === 1 ? '' : 's') + (ro.leads === false ? '' : ' and every open lead') + ' from ' + f.name + ' to ' + to.name + '? Closed jobs keep ' + f.name + '. This is logged.')) return;
    reassign(f.email || f.id, to.email || to.id, ro).then(""")
rep("function render(box){ UI.box = box; UI.log = arr(lsJ(K_LOG, [])); paint();",
    "W._gcPmgRender = function(b){ return render(b); };   /* JOBTEAM: tests open this card directly */\nfunction render(box){ UI.box = box; UI.log = arr(lsJ(K_LOG, [])); paint();")
open(P, 'w', encoding='utf-8').write(src)
print('patched')
