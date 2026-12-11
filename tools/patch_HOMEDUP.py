#!/usr/bin/env python3
"""patch HOMEDUP — one row per pre-bid meeting on the company schedule, and no more back-and-forth (owner 12/11, phone, Home →
🏢 Company schedule: "Lagging back and forth and duplicates").

  python3 tools/patch_HOMEDUP.py [index.html]

Root causes (both in main):
  1. the server writes the pre-bid meeting once PER PERSON (netlify/functions/_lib/prebid.js, SCH_prebid_<bid|person>: the PM, the
     estimator, the Owner 2 seat) and every company view listed every copy;
  2. the once-a-minute duplicate sweep (window._gcSweepEverything, "dated things: same wording, same day, same job") saw those copies
     as duplicates: it took them out of the screen's list and IndexedDB, the sync's union put them straight back from the cloud — the
     list flipped between the two sizes ("lagging back and forth").
The fix:
  · the sweep's rule (sameDated): two rows for two different people, or two of the server's pre-bid rows, are not copies;
  · tools/homedup_tail.js (<script id="gc-patch-homedup"> after the PREBIDGO script): window._gcHomeDup — fold() = one row per meeting
    (people merged into the line, "✓ going: …" from PREBIDGO), a real entry for the same lead + day wins; hooked into the Home
    🏢 Company schedule (FIELDSCHEDOPEN), the field Home's company "Today", the Schedule page tabs (PREBIDSCHED mix / extra) and the
    Desk 📅 Company Schedule week;
  · the bid hub's toast (.gcsys-toast) was navy (#241968) at bottom:22px UNDER the phone's bottom bar (z-index 100001 < 100050): the
    dark bar peeking above the nav — now the house neutral white toast, above the bar.
Every step is guarded by its own marker; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src
tail = open(os.path.join(HERE, 'homedup_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
assert 'patch HOMEDUP' in tail
M = '/*HOMEDUP*/'
G = 'window._gcHomeDup'

def rep(old, new, mark):
    global src
    if mark in src:
        return
    assert src.count(old) == 1, (mark, src.count(old))
    src = src.replace(old, new)

# 1. the duplicate sweep: per-person rows / the server's pre-bid rows are not copies (the back-and-forth)
rep("function sameDated(a, b){\n  if(descKey(a) !== descKey(b)) return false;",
    "function sameDated(a, b){\n"
    "  if(a && b && a.id != null && b.id != null && String(a.id) !== String(b.id) && (String(a.source||'') === 'prebid' || String(b.source||'') === 'prebid')) return false;   /* HOMEDUP: the server writes one pre-bid row per person: not copies */\n"
    "  var _hpa = String((a && (a.assigneeEmail || a.assignee || a.schedFor)) || '').trim().toLowerCase(), _hpb = String((b && (b.assigneeEmail || b.assignee || b.schedFor)) || '').trim().toLowerCase();\n"
    "  if(_hpa && _hpb && _hpa !== _hpb) return false;   /* HOMEDUP: two people, two rows (folding them made the list flip back and forth with the sync) */\n"
    "  if(descKey(a) !== descKey(b)) return false;",
    "HOMEDUP: the server writes one pre-bid row per person")

# 2. Home (admin): 🏢 Company schedule — one row per meeting, not the ones already on my list
rep("TW.mine = M; TW.co = itemsOn(t, b, all).filter(function(x){ return !seen[s(x.id)]; });",
    "TW.mine = M; TW.co = itemsOn(t, b, all).filter(function(x){ return !seen[s(x.id)]; });\n"
    "  try { if (" + G + ") TW.co = " + G + ".co(TW.mine, TW.co); } catch (e) { warn(e); }   /* HOMEDUP: one row per pre-bid meeting */",
    G + ".co(TW.mine, TW.co)")
#    (the Home's cached build: redrawn once the fold is there — the first draw can come before this script)
rep("(W._gcApprPhone ? W._gcApprPhone.sig() : ''), TW.ex.mine, TW.ex.co];",
    "(W._gcApprPhone ? W._gcApprPhone.sig() : ''), TW.ex.mine, TW.ex.co, !!W._gcHomeDup" + M + "];",
    "TW.ex.co, !!W._gcHomeDup")
# 3. the field Home (office / everyone's schedule): the same
rep("var adm = a === 'admin', T = adm ? [] : itemsOn(t, t, all), h =",
    "var adm = a === 'admin', T = adm ? [] : itemsOn(t, t, all);\n"
    "  try { if (all && T.length && " + G + ") T = " + G + ".fold(T); } catch (e) { warn(e); }   " + M + "\n"
    "  var h =",
    "T = " + G + ".fold(T)")
# 4. the Desk 📅 Company Schedule (two weeks)
rep("var _bd={};_days.forEach(function(d){_bd[d]=_sc.filter",
    "try{if(" + G + ")_sc=" + G + ".fold(_sc);}catch(_hd){}" + M + "var _bd={};_days.forEach(function(d){_bd[d]=_sc.filter",
    "_sc=" + G + ".fold(_sc)")
# 5. the bid hub's toast: house neutral, above the phone's bottom bar (was navy, under it)
rep(".gcsys-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#241968;color:#fff;padding:10px 16px;border-radius:10px;z-index:100001;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.25)}.gcsys-toast.bad{background:#b91c1c}",
    ".gcsys-toast{position:fixed;bottom:calc(96px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}.gcsys-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}" + "/" + "*HOMEDUP toast*" + "/",
    "/*HOMEDUP toast*/")

# ════ v2 (owner 12/11): personal first for admins, the company schedule = the jobs' work only, anyone's schedule, PM key dates,
#      the APM / super run the day-to-day of their jobs ════
M2 = '/*HOMEDUP2*/'
home = open(os.path.join(HERE, 'homedup_home.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in home.lower()
A, B = '/*HOMEDUP-HOME{*/', '/*}HOMEDUP-HOME*/'
if A in src:
    a = src.index(A); b = src.index(B, a) + len(B)
    if src[a:b] != home:
        src = src[:a] + home + src[b:]
else:
    rep("function dashHtml(a, h0){", home + "\nfunction dashHtml(a, h0){", A)
# Home (admin): one card — 👤 My schedule first, 🏢 Company / 👤 Me ▾ / 👥 Everyone
rep("  if (adm) { two(t, all); h += secHtml('mine') + secHtml('co'); }",
    "  if (adm) { if (W._gcHomeDup) { hdTwo(t, all); h += hdCard(); } else { two(t, all); h += secHtml('mine') + secHtml('co'); } }   " + M2,
    "if (W._gcHomeDup) { hdTwo(t, all); h += hdCard(); }")
rep("TW.ex.co, !!W._gcHomeDup" + M + "];", "TW.ex.co, !!W._gcHomeDup" + M + ", HDV.v" + M2 + "];", "HDV.v" + M2)
# the field Home of an APM / super: today's work on their jobs leads, + ＋ Add to schedule
rep("  try { if (all && T.length && " + G + ") T = " + G + ".fold(T); } catch (e) { warn(e); }   " + M + "\n",
    "  try { if (all && T.length && " + G + ") T = " + G + ".fold(T); } catch (e) { warn(e); }   " + M + "\n"
    "  try { if (!adm && " + G + ") T = " + G + ".crewToday(T, t); } catch (e) { warn(e); }   /* HOMEDUP v2: an APM / super leads with today's work on their jobs */\n",
    ".crewToday(T, t)")
rep("  else h += '<div class=\"fh-sec\"><span>📅 Today' + (all ? ' on the schedule' : '') + ' (' + T.length + ')</span><button type=\"button\" data-pmf-a=\"sched\">My Schedule ›</button></div>';",
    "  else h += '<div class=\"fh-sec\"><span>📅 Today' + (all ? ' on the schedule' : '') + ' (' + T.length + ')</span><button type=\"button\" data-pmf-a=\"sched\">My Schedule ›</button></div>' + hdAddBtns();   " + M2,
    "</div>' + hdAddBtns();")
# edit rights: the job's APM / super on that job's schedule (Home rows, the job's 📅 Schedule page, the desk Schedule page)
rep("  if (byMe(x) || forMe(x)) return !s(x.pid) || !!myJobIds()[s(x.pid)] || !proj(x.pid);\n  return !!s(x.pid) && !!myJobIds()[s(x.pid)];\n}",
    "  if (byMe(x) || forMe(x)) return !s(x.pid) || !!myJobIds()[s(x.pid)] || !proj(x.pid);\n"
    "  try { if (s(x.pid) && W._gcHomeDup && W._gcHomeDup.crewOnJob(x.pid)) return true; } catch (e) {}   /* HOMEDUP v2: the job's APM / super run its day-to-day */\n"
    "  return !!s(x.pid) && !!myJobIds()[s(x.pid)];\n}",
    "W._gcHomeDup.crewOnJob(x.pid)) return true;")
rep("function canSched(p){ return canEdit(p); }",
    "function canSched(p){ return canEdit(p) || (function(){ try { return !!(p && W._gcHomeDup && W._gcHomeDup.crewOnJob(p)); } catch (e) { return false; } })(); }   /* HOMEDUP v2: the APM / super of this job runs its schedule (not the job info) */",
    "W._gcHomeDup.crewOnJob(p)); } catch (e) { return false; } })(); }")
rep("  var P = PMF(); if (P && typeof P.canEditRec === 'function') { try { return !!P.canEditRec(x); } catch (e) {} }\n  return canEdit(p);\n}",
    "  var P = PMF(); if (P && typeof P.canEditRec === 'function') { try { return !!P.canEditRec(x); } catch (e) {} }\n  return canSched(p);   /* HOMEDUP v2 */\n}",
    "  return canSched(p);   /* HOMEDUP v2 */")
# the job 📅 Schedule tab: who can change it (the office, an admin, the job's PM, APM or super)
WHO = "Only the office, an admin or the job\\'s PM, APM or super can change"
rep("bad('Only the office, an admin or the job\\'s own PM can change this job\\'s schedule.')", "bad('" + WHO + " this job\\'s schedule.')", "bad('" + WHO + " this job\\'s schedule.')")
rep("if (!canEditItem(x, p)) { toast('Only the office, an admin or the job\\'s own PM can change this one.'); return; }", "if (!canEditItem(x, p)) { toast('" + WHO + " this one.'); return; }", "if (!canEditItem(x, p)) { toast('" + WHO + " this one.'); return; }")
rep("'Only the office or the job\\'s PM can change this one.'", "'" + WHO + " this one.'", "schedForm(sh, q, x); else toast(x.subEntryId || x.fromSubPortal ? 'The sub put this on from their portal — they change it there.' : '" + WHO)
# no browser confirm(): the archive steps ask in the page (the job page's own toast with an action button)
rep("  if (!W.confirm('Archive “' + s(x.title) + '”' + (grp.length > 1 ? ' (all ' + grp.length + ' days)' : '') + '? It comes off the schedule for everyone; a copy is kept on the job.')) return;\n  btn.disabled = true;",
    "  if (!btn.__gcOk) { toast('Archive “' + s(x.title) + '”' + (grp.length > 1 ? ' (all ' + grp.length + ' days)' : '') + '? It comes off the schedule for everyone; a copy is kept on the job.', '🗄 Archive', function(){ btn.__gcOk = true; schedArchive(sh, p, btn); }); return; }   /* HOMEDUP v2: asked in the page */\n  btn.__gcOk = false; btn.disabled = true;",
    "btn.__gcOk = true; schedArchive(sh, p, btn);")
rep("    if (arch && !W.confirm('Archive \"' + (d ? archLabel(d) : 'this file') + '\"? It leaves the list and the customer portal; it is kept (♻ Restore brings it back).')) return;",
    "    if (arch && !b.__gcOk) { toast('Archive \"' + (d ? archLabel(d) : 'this file') + '\"? It leaves the list and the customer portal; it is kept (♻ Restore brings it back).', '🗄 Archive', function(){ b.__gcOk = true; b.click(); }); return; }   /* HOMEDUP v2: asked in the page */\n    b.__gcOk = false;",
    "b.__gcOk = true; b.click();")
rep('Ee=F=>!(F&&F._gcDerived)&&(ke||F.by===n.name||F.assignee===n.name||F.scope==="personal"&&F.by===n.name)/*PREBIDSCHED*/;',
    'Ee=F=>!(F&&F._gcDerived)&&(ke||F.by===n.name||F.assignee===n.name||F.scope==="personal"&&F.by===n.name||!!(F&&F.pid&&window._gcHomeDup&&window._gcHomeDup.crewOnJob(F.pid)))/*PREBIDSCHED*/' + M2 + ';',
    'window._gcHomeDup.crewOnJob(F.pid)))')
# the crew Home (GrayCo Field: superintendent / crew): "🛠 Today on my jobs" leads the strip for the job's APM / super
rep("  return '<button type=\"button\" class=\"hd\" data-to-a=\"mine\"><b>📅 My schedule</b><small>' + esc(line) + '</small><span aria-hidden=\"true\">›</span></button>' + btnsHtml() + (st ? '<div class=\"st\">' + esc(st) + '</div>' : '');",
    "  return (function(){ try { return W._gcHomeDup ? W._gcHomeDup.crewHtml() : ''; } catch (e) { return ''; } })() + '<button type=\"button\" class=\"hd\" data-to-a=\"mine\"><b>📅 My schedule</b><small>' + esc(line) + '</small><span aria-hidden=\"true\">›</span></button>' + btnsHtml() + (st ? '<div class=\"st\">' + esc(st) + '</div>' : '');   " + M2,
    "W._gcHomeDup.crewHtml()")
# the desk Schedule page: 👁 View As gets 👥 Everyone (→ 👁 Everything)
rep('value:w,onChange:F=>E(F.target.value),children:[e.jsxs("option",{value:"",children:["Myself (",n.name,")"]}),',
    'value:w,onChange:F=>{if(F.target.value==="__all"){E("");Z("all");return}E(F.target.value)}' + M2 + ',children:[e.jsxs("option",{value:"",children:["Myself (",n.name,")"]}),e.jsx("option",{value:"__all",children:"👥 Everyone"}),',
    'F.target.value==="__all"')
# the Desk 📅 card: an admin opens on their own schedule; 🏢 Company schedule › opens the Schedule page on 🏢 Active Company
rep("try{if(" + G + ")_sc=" + G + ".fold(_sc);}catch(_hd){}" + M,
    "try{if(_isAdm&&" + G + ")_sc=" + G + ".deskList(la,vo,_days);}catch(_hd2){}" + M2 + "try{if(" + G + ")_sc=" + G + ".fold(_sc);}catch(_hd){}" + M,
    ".deskList(la,vo,_days)")
rep('e.jsx("b",{style:{fontSize:14},children:_isAdm?"📅 Company Schedule":"📅 My Schedule"})',
    'e.jsx("b",{style:{fontSize:14},children:"📅 My Schedule"}),_isAdm&&window._gcHomeDup&&e.jsx("button",{"data-gc-hd-desk":"co",onClick:function(){window._gcHomeDup.deskCompany(D)},style:{marginLeft:8,background:"#fff",border:"1px solid #d1d5db",color:"#111827",borderRadius:999,padding:"3px 10px",cursor:"pointer",fontSize:11,fontWeight:700},children:"🏢 Company schedule ›"})' + M2,
    '"data-gc-hd-desk":"co"')

# the 🏠 Dashboard 📅 card (DASHSCHED) on the Company Dashboard: an admin opens on 👤 My schedule; 🏢 Company = the jobs' work only
rep("function items(sc, from, to){\n  var P = projMap(), me = low(sc.name), out = [], seen = {};",
    "function items(sc, from, to){ var HD = W._gcHomeDup; if (HD && HD.dashItems && sc.all) { try { var r = HD.dashItems(items0, sc, from, to); if (r) return r; } catch (e) { warn(e); } } return items0(sc, from, to); }   " + M2 + "\nfunction items0(sc, from, to){\n  var P = projMap(), me = low(sc.name), out = [], seen = {};",
    "HD.dashItems(items0, sc, from, to)")
rep("var head = '<div class=\"gc-ds-hd\"><b>📅 ' + (sc.all ? 'Schedule' :",
    "var head = '<div class=\"gc-ds-hd\"><b>📅 ' + (sc.all ? (W._gcHomeDup ? W._gcHomeDup.dashTitle() : 'Schedule') :",
    "W._gcHomeDup.dashTitle()")
rep("'My schedule')) + '</b>'\n    + '<span class=\"gc-ds-sub\">",
    "'My schedule')) + '</b>' + (sc.all && W._gcHomeDup ? W._gcHomeDup.dashTg() : '')" + " /* HOMEDUP2 */" + "\n    + '<span class=\"gc-ds-sub\">",
    "W._gcHomeDup.dashTg()")

# v3: the 📅 card shows nobody's items until it knows who the viewer is (the HOMEDUP script here + the real people list); then it draws
M3 = '/*HOMEDUP3*/'
rep("function items(sc, from, to){ var HD = W._gcHomeDup; if (HD && HD.dashItems && sc.all) {",
    "var HDW = { w: 0 };   " + M3 + "\nfunction items(sc, from, to){ var HD = W._gcHomeDup; HDW.w = 0; if (sc.all && (!HD || (HD.ready && !HD.ready()))) { HDW.w = 1; return []; }   " + M3 + "\n  if (HD && HD.dashItems && sc.all) {",
    "var HDW = { w: 0 };   " + M3)
rep("  var body = wk.length ? groupHtml(wk, M.t) : '<div class=\"gc-ds-empty\">Nothing on the schedule today or in the next 6 days.</div>';",
    "  var body = wk.length ? groupHtml(wk, M.t) : '<div class=\"gc-ds-empty\">' + (HDW.w ? '⏳ Loading your schedule…' : 'Nothing on the schedule today or in the next 6 days.') + '</div>';   " + M3,
    "'⏳ Loading your schedule…' : 'Nothing on the schedule today or in the next 6 days.') + '</div>';   " + M3)
rep("  if (!L.length) return '<div class=\"gc-ra-empty\">Nothing on the schedule today or in the next 6 days.</div>';",
    "  if (!L.length) return '<div class=\"gc-ra-empty\">' + (HDW.w ? '⏳ Loading your schedule…' : 'Nothing on the schedule today or in the next 6 days.') + '</div>';   " + M3,
    "<div class=\"gc-ra-empty\">' + (HDW.w ? '⏳ Loading")
rep("    if (ref !== lastRef || day !== lastDay || ins !== lastIns) {",
    "    if (ref !== lastRef || day !== lastDay || ins !== lastIns || (HDW.w && W._gcHomeDup && (!W._gcHomeDup.ready || W._gcHomeDup.ready()))) {   " + M3,
    "(HDW.w && W._gcHomeDup && (!W._gcHomeDup.ready")
rep("HDV.v" + M2 + "];", "HDV.v" + M2 + ", !!(W._gcHomeDup && W._gcHomeDup.ready && W._gcHomeDup.ready())" + M3 + "];", "W._gcHomeDup.ready())" + M3 + "];")
# no browser confirm() on a job status change: asked in the page (the job page's toast with a Yes button)
rep("      if (DONE.test(s(p.status)) && !W.confirm('This job is ' + stLabel(p.status) + '. Set it to ' + stLabel(to) + '?')) return;\n      if ((to === 'completed' || to === 'lost') && !W.confirm('Mark \"' + s(p.name) + '\" ' + stLabel(to) + '?')) return;",
    "      if (!b.__gcOk && (DONE.test(s(p.status)) || to === 'completed' || to === 'lost')) { toast(DONE.test(s(p.status)) ? 'This job is ' + stLabel(p.status) + '. Set it to ' + stLabel(to) + '?' : 'Mark \"' + s(p.name) + '\" ' + stLabel(to) + '?', 'Yes — ' + stLabel(to), function(){ b.__gcOk = true; b.click(); }); return; }   /* HOMEDUP3: asked in the page */\n      b.__gcOk = false;",
    "'Yes — ' + stLabel(to), function(){ b.__gcOk = true; b.click(); }")

# 6. the page code, after the PREBIDGO script
TAG = '<script id="gc-patch-homedup">\n'
if TAG in src:
    a = src.index(TAG) + len(TAG); b = src.index('\n</script>', a)
    if src[a:b] != tail:
        src = src[:a] + tail + src[b:]
else:
    pre = '<script id="gc-patch-prebidgo">\n'
    assert src.count(pre) == 1, ('PREBIDGO script', src.count(pre))
    a = src.index(pre); b = src.index('\n</script>', a) + len('\n</script>')
    src = src[:b] + '\n' + TAG + tail + '\n</script>' + src[b:]

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('HOMEDUP ok')
