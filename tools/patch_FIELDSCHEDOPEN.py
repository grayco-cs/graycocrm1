# FIELDSCHEDOPEN (owner 12/1, GrayCo Field home, "TODAY ON THE SCHEDULE"): "If I click that up there the schedule what we're
# doing it should open up to that project not editing the schedule. The project will have editing schedule in it. It can have
# a button on there to open edit schedule but the entire large button should click on the project."
#   1. A schedule row on the Field home (PMFIELD's itemRow: 📅 Today on the schedule, and the same rows in 📅 My Schedule) is a
#      card: a tap anywhere on it opens that entry's job page (the same _gcJobDashboard page as Jobs). The job comes from the
#      row's own id (pid / projectId / jobId); only a row with no id at all is matched by job / customer name (one match only).
#      No job found → the schedule editor, as before.
#   2. A small "✏️ Edit schedule" button on the card (≥40 px) opens the existing editor (a row the person may not change: "📅 Details",
#      the existing read-only sheet). The card keeps its layout (time · what / job · who · ›) and fits a 390 px phone.
#   3. The job page already has 📅 Schedule & Inspections (patch JOBINFO: the job's own schedule, ＋ Add, tap to edit).
#   Bid dates (SCHEDFREEZE's virtual rows) are unchanged (they already open their job / lead).
# Usage: python3 tools/patch_FIELDSCHEDOPEN.py   (from the repo root; each anchor must occur exactly once)
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_FIELDSCHEDOPEN__' not in s, 'FIELDSCHEDOPEN is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1+2. the row: a card that opens the job, with its own ✏️ Edit schedule button
once("""function itemRow(x, showDay){
  var p = proj(x.pid), who = x.virtual ? s(x.address) : whoOf(x), ed = x.virtual || canEdit(x);   /* patch SCHEDFREEZE: a bid date opens its lead / job */
  return '<button type="button" class="gc-pmf-it" ' + (x.virtual ? 'data-pmf-a="bidev" data-lead="' + esc(x.leadId) + '" data-pid="' + esc(x.pid) + '"' : 'data-pmf-a="item"') + ' data-id="' + esc(x.id) + '"><span class="tm">' + esc(showDay ? dayLbl(dayOf(x)).replace(/^(Today|Tomorrow) · .*/, '$1') + (x.time ? ' ' + t12(x.time) : '') : (x.time ? t12(x.time) : 'All day')) + '</span>' +
    '<span class="tx"><b>' + kindIc(x) + ' ' + esc(s(x.title) || 'Work') + '</b><small>' + esc([p ? s(p.name) : s(x.customer || x.address), who].filter(Boolean).join(' · ')) + '</small></span>' + (ed ? '<span class="go">›</span>' : '') + '</button>';
}""",
"""/* __GC_PATCH_FIELDSCHEDOPEN__ (owner 12/1): "the entire large button should click on the project" — the row's job: its own id
   (pid / projectId / jobId); only a row with no id at all is matched by its job / customer name, and only when one job matches */
function itemJob(x){
  if (!x || x.virtual) return null;
  var id = s(x.pid || x.projectId || x.jobId);
  if (id) { var q = proj(id); return q && !q.deleted ? q : null; }
  var nm = [x.jobName, x.projectName, x.project, x.job, x.customer, x.client].map(function(v){ return low(typeof v === 'string' ? v : ''); }).filter(Boolean);
  if (!nm.length) return null;
  var J = arr(C().projects).filter(function(q){ return q && !q.deleted && (nm.indexOf(low(q.name)) >= 0 || nm.indexOf(low(q.client)) >= 0); });
  if (J.length > 1) J = J.filter(openJob);
  return J.length === 1 ? J[0] : null;
}
function itemRow(x, showDay){
  var p = proj(x.pid), who = x.virtual ? s(x.address) : whoOf(x), ed = x.virtual || canEdit(x);   /* patch SCHEDFREEZE: a bid date opens its lead / job */
  var tm = '<span class="tm">' + esc(showDay ? dayLbl(dayOf(x)).replace(/^(Today|Tomorrow) · .*/, '$1') + (x.time ? ' ' + t12(x.time) : '') : (x.time ? t12(x.time) : 'All day')) + '</span>';
  if (!x.virtual) { var jp = itemJob(x); if (!p && jp) p = jp;   /* patch FIELDSCHEDOPEN: the card opens the job; ✏️ opens the editor */
    return '<div class="gc-pmf-it gc-pmf-itj" role="button" tabindex="0" data-pmf-a="itemjob" data-id="' + esc(x.id) + '" data-pid="' + esc(jp ? jp.id : '') + '">' + tm +
      '<span class="tx"><b>' + kindIc(x) + ' ' + esc(s(x.title) || 'Work') + '</b><small>' + esc([p ? s(p.name) : s(x.customer || x.address), who].filter(Boolean).join(' · ')) + '</small></span>' +
      '<button type="button" class="gc-pmf-ied" data-pmf-a="item" data-id="' + esc(x.id) + '">' + (ed ? '✏️ Edit schedule' : '📅 Details') + '</button>' + (jp ? '<span class="go">›</span>' : '<span class="go" aria-hidden="true" style="visibility:hidden">›</span>') + '</div>'; }
  return '<button type="button" class="gc-pmf-it" ' + (x.virtual ? 'data-pmf-a="bidev" data-lead="' + esc(x.leadId) + '" data-pid="' + esc(x.pid) + '"' : 'data-pmf-a="item"') + ' data-id="' + esc(x.id) + '">' + tm +
    '<span class="tx"><b>' + kindIc(x) + ' ' + esc(s(x.title) || 'Work') + '</b><small>' + esc([p ? s(p.name) : s(x.customer || x.address), who].filter(Boolean).join(' · ')) + '</small></span>' + (ed ? '<span class="go">›</span>' : '') + '</button>';
}
/* the card's tap: the job page (the same one Jobs opens); no job → the schedule editor, as before */
function openItemJob(id, pid){
  var x = sched().filter(function(y){ return s(y.id) === s(id); })[0];
  var p = (pid && proj(pid)) || (x ? itemJob(x) : null);
  if (!p || p.deleted || !K() || !K().openJob) return openItem(id);
  closeSheets(); leaveHome(); return K().openJob(p);
}""")

# the tap
once("""    if (a === 'item') return openItem(b.getAttribute('data-id'));
""", """    if (a === 'item') return openItem(b.getAttribute('data-id'));
    if (a === 'itemjob') return openItemJob(b.getAttribute('data-id'), b.getAttribute('data-pid'));   /* patch FIELDSCHEDOPEN */
""")

# the look: the ✏️ button inside the card (no overlap; ≥40 px tap; the text column gives way)
once(""".gc-pmf-it .go{color:#9ca3af;font-size:20px}',""",
     """.gc-pmf-it .go{color:#9ca3af;font-size:20px}',
    '.gc-pmf-itj{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}.gc-pmf-itj:active{background:#f3f4f6}.gc-pmf-itj .go{flex:0 0 auto}.gc-pmf-itj{gap:8px;padding:8px 10px}.gc-pmf-itj .tm{flex-basis:60px;font-size:12px;white-space:nowrap}.gc-pmf-itj .tx b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}',   /* patch FIELDSCHEDOPEN */
    '.gc-pmf-ied{flex:0 0 auto;min-height:40px;padding:0 8px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#1d4ed8;font:700 12.5px Inter,-apple-system,sans-serif;white-space:nowrap;cursor:pointer}.gc-pmf-ied:active{background:#eff6ff}',
    '@media (max-width:360px){.gc-pmf-it .tm{flex-basis:54px}.gc-pmf-ied{padding:0 8px;font-size:12px}}',""")

# 4. admin: 👤 My schedule (only when there is one) above 🏢 Company schedule (always; an empty
#    line + the schedule link). Today and tomorrow only (the full schedule is 📅 My Schedule ›), under Today · Tomorrow; the first 6 rows drawn, the rest on "Show all n".
#    Other roles keep their own 📅 Today list as it was.
once("""  var T = itemsOn(t, t, all), h = '<div class="gc-pmf" data-pmf-app="' + a + '">';
  /* 1. Today */
  h += '<div class="fh-sec"><span>📅 Today' + (all ? ' on the schedule' : '') + ' (' + T.length + ')</span><button type="button" data-pmf-a="sched">My Schedule ›</button></div>';
  h += T.length ?""",
"""  var adm = a === 'admin', T = adm ? [] : itemsOn(t, t, all), h = '<div class="gc-pmf" data-pmf-app="' + a + '">';
  /* 1. Today (patch FIELDSCHEDOPEN: the admin — my schedule above the company's, today and tomorrow) */
  if (adm) { two(t, all); h += secHtml('mine') + secHtml('co'); }
  else h += '<div class="fh-sec"><span>📅 Today' + (all ? ' on the schedule' : '') + ' (' + T.length + ')</span><button type="button" data-pmf-a="sched">My Schedule ›</button></div>';
  if (!adm) h += T.length ?""")
once("""  var key = [a, t, C().schedule, C().projects, C().leads, C().users, k.apprCount(), vasOn(), myName(), SAVES, pausedOn(), rest, coF(), jmCount(), Math.floor(Date.now() / 30000), (W._gcApprPhone ? W._gcApprPhone.sig() : '')];""",
"""  var key = [a, t, C().schedule, C().projects, C().leads, C().users, k.apprCount(), vasOn(), myName(), SAVES, pausedOn(), rest, coF(), jmCount(), Math.floor(Date.now() / 30000), (W._gcApprPhone ? W._gcApprPhone.sig() : ''), TW.ex.mine, TW.ex.co];   /* patch FIELDSCHEDOPEN: + Show all */""")
once("""function dashHtml(a, h0){""",
"""/* patch FIELDSCHEDOPEN: the admin's two lists, built once per Home build (dashHtml is cached — HC) from the in-memory schedule */
var TW = { mine: [], co: [], ex: { mine: false, co: false } }, TW_N = 6, TW_DAYS = 2;
function two(t, all){
  var b = addDays(t, TW_DAYS - 1), M = itemsOn(t, b, false), seen = {};
  M.forEach(function(x){ seen[s(x.id)] = 1; });
  TW.mine = M; TW.co = itemsOn(t, b, all).filter(function(x){ return !seen[s(x.id)]; });
}
function twDay(d){ var t = today(); if (d === t) return 'Today'; if (d === addDays(t, 1)) return 'Tomorrow'; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(/,/g, ''); } catch (e) { return d; } }
function twRows(L){ var h = '', last = ''; L.forEach(function(x){ var d = dayOf(x); if (d !== last) { last = d; h += '<div class="gc-pmf-dh" data-day="' + esc(d) + '">' + esc(twDay(d)) + '</div>'; } h += itemRow(x, false); }); return h; }
function secBody(k){
  var L = TW[k], ex = TW.ex[k], V = ex ? L : L.slice(0, TW_N);
  if (!L.length) return '<div class="fh-empty gc-pmf-none">Nothing on the company schedule today or tomorrow. <button type="button" class="gc-pmf-lnk" data-pmf-a="schedw" data-v="all">Open the schedule ›</button></div>';
  return '<div class="gc-pmf-today">' + twRows(V) + (!ex && L.length > TW_N ? '<button type="button" class="gc-pmf-more" data-pmf-a="twall" data-sec="' + k + '">Show all ' + L.length + ' ›</button>' : '') + '</div>';
}
function secHtml(k){
  var L = TW[k]; if (k === 'mine' && !L.length) return '';   /* my own: only when there is one */
  return '<div class="gc-pmf-tw" data-tw="' + k + '"><div class="fh-sec"><span>' + (k === 'mine' ? '👤 My schedule' : '🏢 Company schedule') + ' (' + L.length + ')</span><button type="button" data-pmf-a="schedw" data-v="' + (k === 'mine' ? 'mine' : 'all') + '">My Schedule ›</button></div>' + secBody(k) + '</div>';
}
/* Show all: the rest drawn now, in place (no Home redraw) */
function twAll(k){ if (!TW[k]) return; TW.ex[k] = true; var box = D.querySelector('.gc-pmf-tw[data-tw="' + k + '"]'); if (!box) return; var old = box.querySelector('.gc-pmf-today'); if (!old) return; var tmp = D.createElement('div'); tmp.innerHTML = secBody(k); old.replaceWith(tmp.firstChild); }
function dashHtml(a, h0){""")
once("""    if (a === 'itemjob') return""",
"""    if (a === 'twall') return twAll(b.getAttribute('data-sec'));   /* patch FIELDSCHEDOPEN */
    if (a === 'schedw') { SV.who = seesAll() && b.getAttribute('data-v') === 'all' ? 'all' : 'mine'; SV.view = 'week'; return openSched({ reset: true }); }
    if (a === 'itemjob') return""")
once("""    '@media (max-width:360px){.gc-pmf-it .tm""",
"""    '.gc-pmf-dh{margin:6px 2px 0;font:800 11.5px Inter,sans-serif;color:#6b7280;text-transform:uppercase;letter-spacing:.04em}.gc-pmf-today>.gc-pmf-dh:first-child{margin-top:0}.gc-pmf-tw{margin-bottom:4px}',
    '.gc-pmf-lnk{border:0;background:none;color:#1d4ed8;font:700 13px Inter,sans-serif;padding:8px 4px;min-height:40px;cursor:pointer}',
    '@media (max-width:360px){.gc-pmf-it .tm""")

open(p, 'w', encoding='utf-8').write(s)
print('FIELDSCHEDOPEN applied')
