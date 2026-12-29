#!/usr/bin/env python3
"""patch TODOLESS (owner 12/28: "important stuff only … way too many todos … never this disclosure rider … just have the option to have the busy work but
its never required or notified unless they want it"): the To-Do holds important things only (tools/todoless_block.js), Today is at most 10 rows
(tools/todotoday_block.js, inside patch TD2), a paper makes one row, suggested papers make none, and each person can turn them on for himself
(tools/todoextras_block.js). The tools/ copies carry the same lines. Run after tools/patch_TODOOPEN.py."""
import pathlib, sys, subprocess
R = pathlib.Path(__file__).resolve().parent.parent; h = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else R / 'index.html'
subprocess.run([sys.executable, '-B', str(R / 'tools/patch_TODOEXTRAS.py'), str(h)], check=True)
x0 = x = h.read_text(); real = h == R / 'index.html'
OPEN, CLOSE = '<script id="gc-patch-todoless">', '</script><!-- /TODOLESS -->'
A = OPEN + '\n' + (R / 'tools/todoless_block.js').read_text() + CLOSE
B = (R / 'tools/todotoday_block.js').read_text().rstrip('\n'); BM, BE = '/* ── patch TODOLESS (tools/todotoday_block.js)', '/* ── /TODOTODAY ── */'
TD2 = '<script id="gc-patch-td2">'
if OPEN in x: i = x.index(OPEN); j = x.index(CLOSE, i) + len(CLOSE); x = x[:i] + A + x[j:]
else: assert x.count(TD2) == 1; x = x.replace(TD2, A + '\n' + TD2)
if BM in x: i = x.index(BM); j = x.index(BE, i) + len(BE); x = x[:i] + B + x[j:]
else: assert x.count('function bodyHtml(st, host){\n') == 1; x = x.replace('function bodyHtml(st, host){\n', B + '\nfunction bodyHtml(st, host){\n')
i, j = x.index('  /* Today: overdue + due today, then yours, then the shared work by category */') if '  /* Today: overdue + due today, then yours' in x else -1, 0
if i > 0: j = x.index('  return h + tailSections(st);\n', i) + len('  return h + tailSections(st);\n'); x = x[:i] + "  return todayHtml(st, tailSections(st));   /* patch TODOLESS */\n" + x[j:]
L = [  # index.html only
 ("""  if (did.length) { autoLog = did.concat(autoLog).slice(0, 50); dirty = true; }
}
""", """  if (did.length) { autoLog = did.concat(autoLog).slice(0, 50); dirty = true; }
  try { if (W._gcTodoLess && W._gcTodoLess.closeOld(raw, proj, { list: storeList, save: storeSave })) dirty = true; } catch (e) { warn(e); }   /* patch TODOLESS */
}
"""),
 ("raw = W._gcTodoExtras.filter(raw); } catch (e) { warn(e); }   /* patch TODOEXTRAS */\n  var me", "raw = W._gcTodoExtras.filter(raw); } catch (e) { warn(e); }   /* patch TODOEXTRAS */\n  try { if (W._gcTodoLess) raw = W._gcTodoLess.filter(raw, proj); } catch (e) { warn(e); }   /* patch TODOLESS */\n  var me"),
 ("(UI.col[id] != null ? UI.col[id] : !!collapsedDefault);   /* PAPERS: desk groups start collapsed */", "(UI.col[id] != null ? UI.col[id] : !!collapsedDefault);   /* PAPERS: desk groups start collapsed */\n  if (id === 't:today' && !UI.open['shut:today']) col = false;   /* patch TODOLESS: Today is open */"),
 ("if (a === 'sec') { var id = b.getAttribute('data-s'), secEl = b.parentNode; ", "if (a === 'sec') { var id = b.getAttribute('data-s'), secEl = b.parentNode; if (id === 't:today') UI.open['shut:today'] = !secEl.classList.contains('col'); /* patch TODOLESS */ "),
 ("    if (!g || g.waiting || g.cat === 'appr') return;\n    if (leadItem(g))", "    if (!g || g.waiting || g.cat === 'appr' || (g.sug && !g.ring)) return;\n    if (leadItem(g))"),
 ("  c.byDue = k;\n", "  c.byDue = k; c.open = c.todos; c.todos = todayOf(items).badge; c.later = Math.max(0, c.open - c.todos);   /* patch TODOLESS: the number is Today's rows */\n"),
 ("  c.tip = c.todos + ' to-do' + (c.todos === 1 ? '' : 's') + (parts.length", "  c.tip = c.todos + ' for today, ' + c.open + ' open' + (parts.length"),
 ("<b>' + st.counts.todos + ' to-do' + (st.counts.todos === 1 ? '' : 's') + '</b>'", "<b>' + st.counts.todos + ' for today</b>' + (st.counts.later ? ' · ' + st.counts.later + ' more open' : '')"),
 ("  ownTab(st.items, c);   /* patch LEADBADGE */", "  ownTab(st.items.filter(function(g){ return !repeatsAppr(g); }), c);   /* patch LEADBADGE; TODOLESS */"),
 ("  count: function(){ return state().counts.now + state().counts.mine; }, greetCount: function(){ var c = state().counts; return c.appr + c.over + c.today + c.mine; },", "  count: function(){ return state().counts.todos; }, greetCount: function(){ var c = state().counts; return c.appr + c.todos; }, today: function(){ return todayOf(noAppr(state(true)).items); },   /* patch TODOLESS: Today's number */"),
 ("var n = state().counts.now; b.textContent", "var n = state().counts.todos; b.textContent"),
 ("v = String(Math.max(0, n0 - hid));", "v = hid ? String(Math.max(0, n0 - hid)) : nEl.getAttribute('data-apx-n');   /* patch TODOLESS: a count such as 10 of 14 stays as written */"),
 ("  return ({ 'confirm': 'Confirm '", "  return ({ 'contract': n + ' jobs need the signed contract' /* patch TODOLESS */, 'confirm': 'Confirm '"),
 ("i.test(s(pj0.status))) g.roll = 'contract-done'; }", "i.test(s(pj0.status))) g.roll = 'contract-done'; else if (g.src !== 'st') g.roll = 'contract'; /* patch TODOLESS */ }"),
 ("    if (k === 'subdocs') { p.act = packet", "    if (k === 'contract') p.act = { l: 'Show them', f: null };   /* patch TODOLESS */\n    if (k === 'subdocs') { p.act = packet"),
]
LESS = "/* patch TODOLESS */"
S = [  # the same line in index.html and in the tools/ copies
 ("tools/papers_block.html", "function itemState(p, x){ return dropped(p, x) ? { done: true, na: true, older: true, txt: 'Not needed (older job)' } : null; }",
  "function itemState(p, x){ if (dropped(p, x)) return { done: true, na: true, older: true, txt: 'Not needed (older job)' }; var L = W._gcTodoLess; return L && !L.fits(p, x) ? { done: true, na: true, older: true, txt: 'Not for this kind of job' } : null; }   " + LESS),
 ("tools/papers_block.html", "    toSend(p).forEach(function(z){\n      var t = tier(p, z);\n", "    toSend(p).forEach(function(z){\n      var t = tier(p, z), TL = W._gcTodoLess;\n      if (TL && !TL.mustPaper(p, z.x) && !(mine && !TL.rider(z.x) && W._gcTodoExtras && W._gcTodoExtras.on('papers'))) return;   /* patch TODOLESS: suggested papers only for the person who wants them */\n"),
 ("tools/papers_block.html", "    toSend(p).forEach(function(z){\n      var d = day(z.d && z.d.date); if (!d) return;\n", "    toSend(p).forEach(function(z){\n      if (W._gcTodoLess && !W._gcTodoLess.mustPaper(p, z.x)) return;   /* patch TODOLESS: a suggested paper is no To-Do, for nobody, and never goes up to the office */\n      var d = day(z.d && z.d.date); if (!d) return;\n"),
 ("tools/papers_block.html", "      var when = (req ? 'required by ' : 'suggested by ') + nice(d)", "      var when = (req ? 'required by ' : 'due ') + nice(d)"),
 ("tools/papers_block.html", "(req ? 'Required — the job waits for it.' : 'Suggested — send it if it fits this job, or mark it N/A.')", "(req ? 'Required — the job waits for it.' : 'The rule asks for it on this job. Mark it N/A if it does not fit.')"),
 ("tools/papers_block.html", "      var tr = tier(p, z);\n      if (tr >= 1) want['EPAHUD_ESC_'", "      var tr = tier(p, z);\n      if (tr >= 1) delete want['EPAHUD_' + p.id + '_' + z.x.k];   /* patch TODOLESS: one row per paper, for the one whose turn it is */\n      if (tr >= 1) want['EPAHUD_ESC_'"),
 ("tools/papers_block.html", "/* why EPAHUD's sweep closes", """/* patch TODOLESS: the papers a person may send on his own jobs (his own screen, when he turned them on) */
function suggested(){
  var L = W._gcTodoLess, out = []; if (!L || superRole()) return out;
  projects().forEach(function(p){ if (!live(p) || p.importedHistory || legacy(p) || L.isOver(p) || !isPM(p)) return; toSend(p).forEach(function(z){ if (!L.mustPaper(p, z.x) && !L.rider(z.x) && s(z.x.doc) !== 'gcb_contract') out.push({ p: p, x: z.x, d: z.d }); }); });
  return out;
}
/* why EPAHUD's sweep closes"""),
 ("tools/papers_block.html", "  if (!live(p)) return 'the job is finished / closed';\n", "  if (!live(p)) return 'the job is finished / closed';\n  if (x && W._gcTodoLess && !W._gcTodoLess.mustPaper(p, x)) return W._gcTodoLess.WHY;   " + LESS + "\n"),
 ("tools/epahud_tail.js", "    Object.keys(want).forEach(function(id){ var w = want[id], cur = l.find(function(y){ return y && y.id === id; });\n      if (!cur) { l.push({ id: id, kind: 'epahud',", "    Object.keys(want).forEach(function(id){ var w = want[id], cur = l.find(function(y){ return y && y.id === id; });\n      if (cur && cur.archived) { if (!cur.notNeeded || cur.notNeeded.by !== 'CRM') return; cur.archived = false; cur.done = true; }   /* patch TODOLESS: a person removed it: it stays away; the CRM did and the job needs it now: back */\n      if (!cur) { l.push({ id: id, kind: 'epahud',"),
 ("tools/epahud_tail.js", "    l.forEach(function(y){ if (y && !y.done && /^EPAHUD_/.test(s(y.id)) && !want[y.id]) {", "    l.forEach(function(y){ if (y && !y.done && !y.archived && !y.restored && /^EPAHUD_/.test(s(y.id)) && !want[y.id]) {"),
 ("tools/epahud_tail.js", "    var l = tasks(), now = nowIso(), ch = 0, want = wanted();\n", "    if (W._gcTodoLess && !(W._gcDavis && W._gcDavis.on)) return 0;   /* patch TODOLESS: the Davis-Bacon file is not loaded yet (slow signal): not known which jobs are public work, so nothing is opened or closed now */\n    var l = tasks(), now = nowIso(), ch = 0, want = wanted();\n"),
 ("tools/docunify_block.html", "function tell(d, kind){\n", "function tell(d, kind){\n  if (W._gcTodoLess) return false;   /* patch TODOLESS: an unsorted paper waits in 📂 Unsorted on its job (one with no job: 📄 Post job files); no To-Do, no push */\n"),
 ("tools/docunify_block.html", "function unsorted(card, it, m){\n", "function unsorted(card, it, m){\n  /* patch TODOLESS: a store receipt sorts itself (the same as Put in → Receipt) */\n  var rq = arguments[3] || {}, rd = docById(s(it.docId)); if (rd && !(it.force && it.force.kind) && /\\breceipt/i.test([it.name, m && m.kind, rq.kind, rq.docType, rq.type, rq.title].map(s).join(' '))) { try { card.remove(); } catch (e) {} return putIn(rd, 'k:receipt', 'the other store receipts'); }\n"),
 ("tools/jobinfo_block.html", "  todoFor(p, 'FINISHPHOTO_' + p.id, 'finish_photos', '📷 Add finish photos to ' + nm, 'The job is at 100 % with no After photos yet — take or upload them in GrayCo Photos and tag them After.');\n", "  /* patch TODOLESS: the note says it; no To-Do */\n"),
]
def put(t, a, b, who):
    if b in t: return t
    n = t.count(a); assert n == 1, (who, n, a[:150]); return t.replace(a, b)
for a, b in ([] if 'patch TODOCLEAR' in x else L): x = put(x, a, b, 'index')   # patch_TODOCLEAR.py changed some of these lines again
for f, a, b in S:
    x = put(x, a, b, f)
    if real:
        p = R / f; t = p.read_text()
        if a in t or b in t: p.write_text(put(t, a, b, f))
        else: print('  note:', f, 'has no word-for-word copy of', repr(a[:60]))
if 'suggested: suggested, meName: myName' not in x:
    i = x.index('W._gcPapers = {'); x = x[:i] + 'W._gcPapers = { suggested: suggested, meName: myName,' + x[i + len('W._gcPapers = {'):]
    if real:
        p = R / 'tools/papers_block.html'; t = p.read_text(); i = t.index('W._gcPapers = {'); p.write_text(t[:i] + 'W._gcPapers = { suggested: suggested, meName: myName,' + t[i + len('W._gcPapers = {'):])
if real:   # the server part: no "Offer a maintenance plan" To-Do any more (the offer is on the job → Maintenance, and in the customer's portal)
    p = R / 'netlify/functions/maint-scheduled.js'; t = p.read_text(); a = "  for (const p of arr(A.data.projects)) {\n    if (!p || !p.id || has[s(p.id)]"; b = "  for (const p of []) {   /* patch TODOLESS: only suggested: no To-Do (job → 🛠 Maintenance, and the customer's portal, have the offer) */\n    if (!p || !p.id || has[s(p.id)]"
    if b not in t: assert t.count(a) == 1; p.write_text(t.replace(a, b))
    p = R / 'netlify/functions/_lib/plan.js'; t = p.read_text(); a = "if (!t || t.done || t.deleted || t.kind === PLAN_KIND"; b = "if (!t || t.done || t.deleted || t.archived || t.kind === PLAN_KIND"
    if b not in t: assert t.count(a) == 1; p.write_text(t.replace(a, b))
if x == x0: print('TODOLESS: already patched')
else: h.write_text(x); print('TODOLESS: patched')
