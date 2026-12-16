#!/usr/bin/env python3
"""patch APPTSCHED (owner 12/16): "A PM said he made the initial appointment on the CRM. Make sure appointments scheduled for
jobs are marked in the CRM schedule too for me to see. First appointments are on each PM's schedule, but as the admin I need to see those
appointments on the project's schedule — maybe not on the company's active schedule, but if I look at the PM's personal schedule I should
see it, and if I look at the job's record of scheduling (job page → Schedule tab) it should show '<the PM> marked appointment' etc."

  python3 tools/patch_APPTSCHED.py [repo-dir]

What this changes in index.html (and the word-for-word copies in tools/):
  1. one new block (tools/apptsched_block.js) at the end of the page: the job's Schedule tab gets "📅 Appointments (N)" (the job's and
     its lead's appointments, read only) and the job's 🕘 Schedule change history gets "<who> booked the first appointment for …";
  2. patch SCHEDHIST's job-tab paint (tools/voicesched_hist.html) calls it — no new timer;
  3. patch HOMESCHED (tools/homesched_block.js): the admin's Home "👤 Me ▾" → a person = that person's schedule WITH their appointments
     (it was their work only); 🏢 Company stays the work only (no appointments).
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, '..')
MARK = '__GC_PATCH_APPTSCHED__'
P_HTML = os.path.join(ROOT, 'index.html')
BLOCK = open(os.path.join(HERE, 'apptsched_block.js'), encoding='utf-8').read()
assert MARK in BLOCK

# ── 2. SCHEDHIST (patch VOICESCHED part 2): the job tab's paint calls APPTSCHED ──
HIST = [
    ("  if (!head) { if (el) el.remove(); lastPaint = ''; return; }\n",
     "  if (!head) { if (el) el.remove(); lastPaint = ''; try { var _as = D.getElementById('_gcApptSched'); if (_as) _as.remove(); } catch (e) {} return; }   /* patch APPTSCHED */\n"),
    ("  var mine = H.list.filter(function(e){ return String(e.pid) === pid; }).slice().reverse();\n",
     "  try { if (W._gcApptSched && W._gcApptSched.paint) W._gcApptSched.paint(host, pid); } catch (e) {}   /* patch APPTSCHED: 📅 Appointments (N) */\n"
     "  var mine = H.list.filter(function(e){ return String(e.pid) === pid; }); try { if (W._gcApptSched && W._gcApptSched.hist) mine = W._gcApptSched.hist(pid, mine); } catch (e) {} mine = mine.slice().reverse();   /* patch APPTSCHED: + the appointments */\n"
     "  var _asK = mine.map(function(e){ return e.id + (e.kind === 'appt' ? e.text : ''); }).join('|').length;   /* patch APPTSCHED */\n"),
    ("  var key = pid + '|' + mine.length + '|' + (mine[0] && mine[0].id);\n",
     "  var key = pid + '|' + mine.length + '|' + (mine[0] && mine[0].id) + '|' + _asK;\n"),
]
# ── 3. HOMESCHED: a picked person's schedule shows their appointments ──
HOME = [
    ("  var L = TW.mine, nm = /^p:/.test(v) ? v.slice(2) : '', P = hsPeople();\n",
     "  if (/^p:/.test(v)) { try { TW.mine = hsAppts(v.slice(2), TW.mine); } catch (e) { warn(e); } }   /* patch APPTSCHED */\n"
     "  var L = TW.mine, nm = /^p:/.test(v) ? v.slice(2) : '', P = hsPeople();\n"),
    ("  var title = v === 'me' ? '👤 My schedule' : v === 'co' ? '🏢 Company schedule' : '👤 ' + nm + '\\u2019s work schedule';\n",
     "  var title = v === 'me' ? '👤 My schedule' : v === 'co' ? '🏢 Company schedule' : '👤 ' + nm + '\\u2019s schedule';   /* patch APPTSCHED: with their appointments */\n"),
    ("(nm ? esc(nm) + ' has no work on the schedule' : 'Nothing on your schedule')",
     "(nm ? esc(nm) + ' has nothing on the schedule' : 'Nothing on your schedule')"),
    ("'<div class=\"gc-hd-ro\">Viewing ' + esc(nm) + '\\u2019s work schedule (their work and the work on their jobs) — ✏️ where you may change a row.</div>'",
     "'<div class=\"gc-hd-ro\">Viewing ' + esc(nm) + '\\u2019s schedule (their appointments, their work and the work on their jobs) — ✏️ where you may change a row.</div>'"),
    ("function hsCard(){\n",
     "/* patch APPTSCHED (owner 12/16: \"if I look at the PM's personal schedule I should see it\"): a picked person's appointments\n"
     "   (estimates, site visits, first appointments — the rows that name them) join their work; never on 🏢 Company */\n"
     "function hsAppts(name, L){\n"
     "  var H = W._gcHomeDup, t = today(), b = addDays(t, TW_DAYS - 1), em = H && H.emailOf ? H.emailOf(name) : '', have = {}, A = W._gcApptSched;\n"
     "  if (!H || !H.personal) return L;\n"
     "  arr(L).forEach(function(x){ have[s(x && x.id)] = 1; });\n"
     "  var add = arr(H.personal(sched(), name, em, t, b)).filter(function(x){ return x && !x.virtual && !have[s(x.id)] && x.deleted !== true && !isPersonal(x) && (A && A.isAppt ? A.isAppt(x) : /appoint|estimate|site visit/i.test(s(x.type) + ' ' + s(x.apptKind))); });\n"
     "  try { if (typeof W._gcAppSchedOk === 'function') add = add.filter(W._gcAppSchedOk); } catch (e) {}\n"
     "  return add.length ? hdSort(arr(L).concat(add)) : L;\n"
     "}\n"
     "function hsCard(){\n"),
]


def apply(text, pairs, what):
    out = text
    for old, new in pairs:
        if new in out:
            continue
        n = out.count(old)
        assert n == 1, (what, old[:80], n)
        out = out.replace(old, new)
    return out


def edit_file(path, pairs, what):
    src = open(path, encoding='utf-8').read()
    out = apply(src, pairs, what)
    if out != src:
        open(path, 'w', encoding='utf-8').write(out)


html = open(P_HTML, encoding='utf-8').read()
if MARK in html:
    print('already patched')
    sys.exit(0)

# the word-for-word copies first (each edit is skipped when it is already there)
TOOLS = os.path.join(ROOT, 'tools')
if os.path.isfile(os.path.join(TOOLS, 'voicesched_hist.html')):
    edit_file(os.path.join(TOOLS, 'voicesched_hist.html'), HIST, 'tools/voicesched_hist.html')
if os.path.isfile(os.path.join(TOOLS, 'homesched_block.js')):
    edit_file(os.path.join(TOOLS, 'homesched_block.js'), HOME, 'tools/homesched_block.js')

html = apply(html, HIST, 'index.html SCHEDHIST')
html = apply(html, HOME, 'index.html HOMESCHED')
html = html.rstrip('\n') + '\n' + BLOCK.rstrip('\n') + '\n'
open(P_HTML, 'w', encoding='utf-8').write(html)
print('patched: APPTSCHED (job Schedule tab appointments + history; a picked person\'s appointments on the admin Home)')
