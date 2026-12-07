#!/usr/bin/env python3
# patch PHONETABS (owner 12/7, iPhone, the phone app):
#   1. "Pick a Job" (the Jobs tab) was cut off after the first card: PHONEUI's room for the bottom bar (a padding-bottom AND an ::after
#      spacer, both tabs + ~20 px) was meant for the Field home, which scrolls itself — on Pick a Job (a flex column whose list
#      scrolls) both sat under the list and squeezed it to ~200 px, the rest grey. They are for the home only now; the list keeps
#      the room inside itself, so it scrolls the whole height and the last card clears the bar.
#   2. My Schedule: opened from the bar it stayed ON TOP of every other tab (Jobs, Approvals, More opened under it) and carried a
#      second, floating ‹ Back; tabs now leave what was open (PHONETABS block).
#   3. The bottom bar's tabs are tab pages (no ‹ Back, no band, the tab lit) — PHONETABS block (tools/phonetabs_tail.js, appended
#      inside the PHONEUI script; tools/phoneui_block.html carries it too).
#   4. A PM sees only his own jobs in the phone app: Pick a Job (was "admin, or no user record found, or p.pm === my name" — a
#      sign-in whose saved name did not match a user record saw every job), 🔍 Search Everything (all jobs), My Schedule (items on
#      other PMs' jobs). By role, through PROJLEAK's window._gcProjScope. The desk is unchanged.
#   5. "GrayCo Field" → "GrayCo" in the phone app's visible text (Pick a Job label, Field home header, the opening splash, the
#      "Opening …" screen, "Back to GrayCo").
# Idempotent: prints "already patched" on a re-run.
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
MARK = 'patch PHONETABS'
TAIL = open(os.path.join(ROOT, 'tools', 'phonetabs_tail.js'), encoding='utf-8').read().rstrip('\n') + '\n'

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
def sub(t, a, b, where):
    n = t.count(a)
    assert n == 1, (where, a[:90], n)
    return t.replace(a, b)

t = rd(IDX)
if '__GC_PATCH_PHONETABS__' in t:
    print('already patched'); sys.exit(0)

# ── PHONEUI: the bottom-bar room is the Field home's (#_gcJobPick.gc-fh), not Pick a Job's ──
A1 = "'html.gc-pu-app main::after,html.gc-pu-app #_gcJobPick::after,html.gc-pu-app #_gcJobDash > :last-child::after{"
B1 = "'html.gc-pu-app main::after,html.gc-pu-app #_gcJobPick.gc-fh::after,html.gc-pu-app #_gcJobDash > :last-child::after{"
A2 = "'html.gc-pu-app #_gcJobPick,html.gc-pu-app #_gcJobDash{padding-bottom:calc(var(--gc-pu-tabs,0px) + 24px)!important}' +"
B2 = "'html.gc-pu-app #_gcJobPick.gc-fh,html.gc-pu-app #_gcJobDash{padding-bottom:calc(var(--gc-pu-tabs,0px) + 24px)!important}' +   /* patch PHONETABS: Pick a Job's list keeps it inside */"
END = "__gcPhoneUI.state()'); } catch (e) {}\n} catch (e) { try { console.warn('[GC] PHONEUI', e); } catch (x) {} }\n})();\n</script>"
END2 = END[:-len('</script>')] + '/* patch PHONETABS */\n' + TAIL + '</script>'

t = sub(t, A1, B1, 'index PHONEUI ::after')
t = sub(t, A2, B2, 'index PHONEUI padding')
t = sub(t, END, END2, 'index PHONEUI end')

# ── Pick a Job: a PM's jobs by role (PROJLEAK's scope) ──
t = sub(t, "list: all.filter(function(p){ return a || !mu || p.pm===nm; }) }; } var jobs=_fvhJobs().list;",
        "list: (!a && window._gcPtPMPhone && window._gcPtPMPhone()) ? window._gcPtScope(all) /* patch PHONETABS: a PM — his own jobs, by role */ : all.filter(function(p){ return a || !mu || p.pm===nm; }) }; } var jobs=_fvhJobs().list;",
        'index picker')

# ── 🔍 Search Everything: a PM's jobs / documents / a customer's jobs are his own ──
t = sub(t, "      var jobs=(crm.projects||[]).filter(function(p){ return p&&p.name&&( norm(p.name).indexOf(q)>-1",
        "      var _ptJ=(window._gcPtScope?window._gcPtScope(crm.projects||[]):(crm.projects||[]));   /* patch PHONETABS: a PM on the phone — his own jobs */\n      var jobs=_ptJ.filter(function(p){ return p&&p.name&&( norm(p.name).indexOf(q)>-1",
        'index usearch jobs')
t = sub(t, "      var docs=(crm.projectDocs||[]).filter(function(d){ return d&&(norm(d.fileName).indexOf(q)>-1 || norm(d.name).indexOf(q)>-1); }).slice(0,6);",
        "      var docs=(crm.projectDocs||[]).filter(function(d){ return d&&(norm(d.fileName).indexOf(q)>-1 || norm(d.name).indexOf(q)>-1) && (_ptJ===crm.projects || !d.pid || _ptJ.some(function(p){ return p&&p.id===d.pid; })); }).slice(0,6);   /* patch PHONETABS */",
        'index usearch docs')
t = sub(t, "    var jobs=(crm.projects||[]).filter(function(p){ return p && (norm(p.client)===norm(cname) || (cust.id && String(p.customerId||'')===String(cust.id))); });   /* patch CUSTALL: + linked jobs */",
        "    var jobs=(window._gcPtScope?window._gcPtScope(crm.projects||[]):(crm.projects||[])).filter(function(p){ return p && (norm(p.client)===norm(cname) || (cust.id && String(p.customerId||'')===String(cust.id))); });   /* patch CUSTALL: + linked jobs; patch PHONETABS: a PM's own */",
        'index usearch customer jobs')

# ── My Schedule (PMFIELD): a PM — nothing on another PM's job ──
t = sub(t, "  if (all) return true;\n  return forMe(x) || byMe(x) || (!!s(x.pid) && !!ids[s(x.pid)] && !seesAll());",
        "  if (all) return true;\n  try { if (W._gcPtPMPhone && W._gcPtPMPhone() && s(x.pid) && proj(x.pid) && !ids[s(x.pid)]) return false; } catch (e) {}   /* patch PHONETABS: a PM sees his own jobs only */\n  return forMe(x) || byMe(x) || (!!s(x.pid) && !!ids[s(x.pid)] && !seesAll());",
        'index PMFIELD mineItem')

# ── "GrayCo Field" → "GrayCo" (visible text in the phone app) ──
GF = [
    ("(fld ? 'Opening GrayCo Field…' : 'Opening the CRM…')", "(fld ? 'Opening GrayCo…' : 'Opening the CRM…')"),
    ("sp.setAttribute('aria-label', 'Opening GrayCo Field');", "sp.setAttribute('aria-label', 'Opening GrayCo');"),
    ("onerror=\"this.style.display=\\'none\\'\"><div>GrayCo Field</div><i></i>';", "onerror=\"this.style.display=\\'none\\'\"><div>GrayCo</div><i></i>';"),
    ('<div><div style="color:#8fa8c4;font-size:15px;">GrayCo Field</div>', '<div><div style="color:#8fa8c4;font-size:15px;">GrayCo</div>'),
    ('<div class="fh-h">GrayCo Field</div>', '<div class="fh-h">GrayCo</div>'),
    ("Come back any time with \"Back to GrayCo Field\".", "Come back any time with \"Back to GrayCo\"."),
    ("b.textContent = '📱 Back to GrayCo Field';", "b.textContent = '📱 Back to GrayCo';"),
]
for a, b in GF: t = sub(t, a, b, 'index text ' + a[:40])
wr(IDX, t)

# ── the source copies ──
P = os.path.join(ROOT, 'tools', 'phoneui_block.html')
u = rd(P)
u = sub(u, A1, B1, 'phoneui_block ::after')
u = sub(u, A2, B2, 'phoneui_block padding')
u = sub(u, END, END2, 'phoneui_block end')
wr(P, u)
for f, a, b in [('bootwatch_late.js', GF[0][0], GF[0][1]), ('fieldboot_early.js', GF[1][0], GF[1][1]), ('fieldboot_early.js', GF[2][0], GF[2][1])]:
    p = os.path.join(ROOT, 'tools', f); wr(p, sub(rd(p), a, b, f))

# ── ☰ More's 🆘 rows (REPORTPROB): when the list is already grouped (FIELDSIMPLE2), into its 🧰 Tools group ──
RA = "  pk.insertBefore(mk('gcrp', '🆘', 'Report a problem / Ask a question'), before);\n  if (canList()) { var n = openCount(); var b2 = mk('gcrp-list', '🆘', 'Problem reports' + (n ? ' (' + n + ' open)' : '')); pk.insertBefore(b2, before); }"
RB = "  var grp = pk.querySelector('[data-fs-grp=\"tools\"]'), host = grp || pk; if (grp) before = null;   /* patch PHONETABS: ☰ More already grouped (FIELDSIMPLE2) — into its 🧰 Tools */\n  host.insertBefore(mk('gcrp', '🆘', 'Report a problem / Ask a question'), before);\n  if (canList()) { var n = openCount(); var b2 = mk('gcrp-list', '🆘', 'Problem reports' + (n ? ' (' + n + ' open)' : '')); host.insertBefore(b2, before); }"
t = rd(IDX); t = sub(t, RA, RB, 'index REPORTPROB more rows'); wr(IDX, t)
p = os.path.join(ROOT, 'tools', 'reportprob.js'); wr(p, sub(rd(p), RA, RB, 'reportprob.js'))
print('PHONETABS applied')
