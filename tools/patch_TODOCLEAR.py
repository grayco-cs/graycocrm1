#!/usr/bin/env python3
"""TODOCLEAR (owner 12/28: "clear, open and delete", "clear means come back in 24 hours"): every To-Do row has the same three words, computer and phone.
Open = the thing itself (the same as a tap on the row); Clear = back in 24 hours, for the one who pressed; Delete = off for good, kept in the archive.
Needs TODOOPEN and TODOLESS first (their two blocks are written again from tools/). Idempotent: a second run says "already patched"."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent; h = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else R / 'index.html'; x0 = x = h.read_text()
assert '_gcTodoLess' in x, 'run patch_TODOOPEN.py and patch_TODOLESS.py first'
for f, a, e in (('todoopen_block.js', '/* ── __GC_PATCH_TODOOPEN__', '/* ── /TODOOPEN ── */'), ('todotoday_block.js', '/* ── patch TODOLESS (tools/todotoday_block.js)', '/* ── /TODOTODAY ── */')):
    b = (R / 'tools' / f).read_text().strip(); assert b.startswith(a) and b.endswith(e), f
    i = x.index(a); j = x.index(e, i) + len(e); x = x[:i] + b + x[j:]
C = '/* patch TODOCLEAR */'
L = [
 ("""(it.act && (it.act.f || tot) ? '<button type="button" class="td2-act" data-td2="act">' + esc(it.act.l) + '</button>' : '<button type="button" class="td2-act lt" data-td2="open">Open</button>' /* patch TODOOPEN */)""",
  """'<button type="button" class="td2-act" data-td2="open" data-l="' + esc(it.act ? it.act.l : '') + '" title="' + esc(it.act && !tot ? it.act.l : 'Open') + '">' + (tot && open ? 'Close' : 'Open') + '</button>' + rowBtns(it) """ + C),
 ("""    + (depth && it.src === 'roll' ? '' : '<button type="button" class="td2-rm" data-td2="rm" title="' + esc(rmLabel(it)) + '" aria-label="' + esc(rmLabel(it)) + '">✕<span> Remove</span></button>') /* patch TODOOPEN */\n""", ""),
 ("""aria-label="More: snooze, reassign, delete" title="Snooze · Reassign · Delete">""", """aria-label="More: snooze to a date, give it to, note, due date" title="Snooze to a date · Give it to · Note · Due date">"""),
 ("""if (it.children) h += '<div class="td2-kids">' + sortItems(""", """if (it.children) h += '<div class="td2-kids">' + (it.act && it.act.f ? '<div class="td2-si" data-k="' + esc(it.key) + '"><button type="button" class="td2-act" data-td2="act">' + esc(it.act.l) + '</button></div>' : '') """ + C + """ + sortItems("""),
 ("    if (a === 'rm') { e.stopPropagation(); if (it) removeRows([it]); return; }   /* patch TODOOPEN */\n", "    if (a === 'rm') { e.stopPropagation(); if (it) removeRows([it]); return; }   /* patch TODOOPEN */\n    if (a === 'clr') { e.stopPropagation(); if (it) clearRows([it]); return; }   " + C + "\n"),
 ("    if (m2 && m2.snooze && m2.snooze > t0) { g.snoozedTo = m2.snooze; }\n", "    if (m2 && m2.snooze && m2.snooze > t0) { g.snoozedTo = m2.snooze; }\n    var cl = clearedTo(g.key); if (cl) { g.cleared = cl; g.snoozedTo = day10(cl) || t0; }   " + C + "\n"),
 ("until ' + esc(dueLabel(x.snoozedTo)) + '", "' + esc(x.cleared ? 'back ' + backAt(x.cleared) : 'until ' + dueLabel(x.snoozedTo)) + '"),
 ("if (a === 'unsnooze') { if (it) { metaSet(it.key, { snooze: '' }); paint(true); } return; }", "if (a === 'unsnooze') { if (it) { if (it.cleared) metaSet(clrKey(it.key), { until: '' }); metaSet(it.key, { snooze: '' }); paint(true); } return; }"),
 ("  ks.forEach(function(k){ var x = m[k]; if (x && s(x.at) < cut && !x.del) delete m[k]; });", "  ks.forEach(function(k){ var x = m[k]; if (x && s(x.at) < cut && !x.del) delete m[k]; else if (x && /^clr\\|/.test(k) && Date.now() - Date.parse(x.at) > 2 * 864e5) delete m[k]; });   " + C),
 ("""    + '<div class="td2-mr"><button type="button" data-m="na">✕ Remove (archive)</button></div>' + (alike(it).length > 2 ? '<div class="td2-mr"><button type="button" data-m="rmall">✕ Remove all ' + alike(it).length + ' like this</button></div>' : '')   /* PAPERS */
    + '<div class="td2-mr"><button type="button" class="del" data-m="del">🗑 Delete' + (it.store ? ' for everyone' : ' (don’t show again)') + '</button></div>';""", "    ;   /* patch TODOCLEAR: Clear and Delete are on the row */"),
 ("else if (a === 'to') reassign(it, v); else if (a === 'del') remove(it);\n    else if (a === 'na') removeRows([it]); else if (a === 'rmall') removeRows(alike(it));   /* PAPERS */\n", "else if (a === 'to') reassign(it, v);\n"),
 ("(it.store && root.getAttribute('data-td2-host') === 'as' ? '<div class=\"td2-ml\">📝 Note", "(it.store ? '<div class=\"td2-ml\">📝 Note"),
 ("title=\"Remove from my list (the approvals stay on Approvals)\" aria-label=\"Remove from my list\"", "title=\"Clear this line until another approval comes (the approvals stay on Approvals)\" aria-label=\"Clear this line\""),
 ("    if (a === 'clr') { e.stopPropagation(); if (it) clearRows([it]); return; }   " + C + "\n", "    if (a === 'clr') { e.stopPropagation(); if (it) clearRows([it]); return; }   " + C + "\n    if (a === 'rall') { e.stopPropagation(); routineAll(b.getAttribute('data-c'), b.getAttribute('data-a')); return; }\n"),
 ("|| (g.sug && !g.ring)) return;\n    if (leadItem(g))", "|| (routineOf(g) && !g.ring)) return;   /* routine work is not counted */\n    if (leadItem(g))"),
 ("' · ' + st.counts.later + ' more open' : '')", "' · ' + st.counts.later + ' routine' : '')"),
 ("c.later = Math.max(0, c.open - c.todos);", "c.later = things(todayOf(items).routine);"),
 ("    if (g.cat === 'appr') { c.appr++; apprRows++; }\n    if (g.dueCls", "    if (g.cat === 'appr') { c.appr++; apprRows++; }\n    if (routineOf(g)) return;   " + C + "\n    if (g.dueCls"),
 ("c.wait++; return; } c.total++; if (g.dueCls === 'over') c.over++; else if (g.dueCls === 'today') c.today++; else if (g.dueCls === 'week') c.week++; if (g.mine) c.mine++; });", "c.wait++; return; } c.total++; if (g.mine) c.mine++; if (routineOf(g)) return; if (g.dueCls === 'over') c.over++; else if (g.dueCls === 'today') c.today++; else if (g.dueCls === 'week') c.week++; });"),
 ("f === 'appr' ? x.cat === 'appr' : x.dueCls === f; });", "f === 'appr' ? x.cat === 'appr' : x.dueCls === f && !routineOf(x); });"),
]
for a, b in L:
    if (b and b in x) or (not b and a not in x): continue
    assert x.count(a) == (2 if a.startswith('c.wait++') else 1), (x.count(a), a[:150]); x = x.replace(a, b)
if x == x0: print('TODOCLEAR: already patched')
else: h.write_text(x); print('TODOCLEAR: patched')
