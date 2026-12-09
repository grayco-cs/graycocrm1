#!/usr/bin/env python3
"""patch SUBCO (Owner 12/9): a sub COMPANY holds several PEOPLE. The sub pickers show one company row ("<Company> — 2 people" = all of them)
with each person indented under it (= just that one); a first name finds that person. "Looks like the same company — Combine / Not the same"
for Owners / the office (shared e-mail domain — never free mail —, phone, very similar name); Combine keeps both people, each legal entity's
papers, bids and job links; archived, never purged; ↩ Undo / Split. The rules are in /sub-match.js; the block is tools/subco_block.html.
Idempotent; every anchor must be found exactly once. Usage: python3 tools/patch_SUBCO.py [index.html]"""
import sys, os
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
BLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'subco_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'

EDITS = [
  # 1. the block (after gc-patch-submerge, before the portal sync)
  ('<script id="gc-patch-portalsubs">', BLOCK + '<script id="gc-patch-portalsubs">', '<script id="gc-patch-subco">'),
  # 2. gc-patch-submerge: a Combine is a merge of kind 'company' (its archive note keeps the kind, so a put-back is one too)
  ("    var r = M.mergeSubs(main, dup, e0 ? { at: e0.at, by: e0.by, why: e0.why, auto: e0.auto !== false, stamp: at } : { at: at, by: by, why: s(p.why || why), auto: !manual });",
   "    var r = M.mergeSubs(main, dup, Object.assign(e0 ? { at: e0.at, by: e0.by, why: e0.why, auto: e0.auto !== false, stamp: at } : { at: at, by: by, why: s(p.why || why), auto: !manual }, { kind: s(p.kind || (e0 && e0.kind)) || undefined }));   /* patch SUBCO */",
   "{ kind: s(p.kind || (e0 && e0.kind)) || undefined }"),
  ("    STORE.merges[s(dup.id)] = { dup: r.archived, mainId: s(main.id), mainName: nameOf(main), at: at, by: by, why: s(p.why || why), auto: !manual };",
   "    STORE.merges[s(dup.id)] = { dup: r.archived, mainId: s(main.id), mainName: nameOf(main), at: at, by: by, why: s(p.why || why), auto: !manual, kind: s(p.kind) || undefined };   /* patch SUBCO */",
   "auto: !manual, kind: s(p.kind) || undefined };"),
  ("  if (names.length) toast('🔗 Merged ' + names.length + ' duplicate sub'",
   "  if (names.length && !pairs.some(function(p){ return p.kind === 'company'; })) toast('🔗 Merged ' + names.length + ' duplicate sub'",
   "!pairs.some(function(p){ return p.kind === 'company'; })"),
  # a staff Merge / Combine gets the same re-checks as an automatic one: a save from an older copy of the list in between puts it back
  ("  if (!manual && why !== 'check') [4000, 8000, 15000, 40000].forEach(",
   "  if (why !== 'check') [4000, 8000, 15000, 40000].forEach(",
   "  if (why !== 'check') [4000, 8000, 15000, 40000].forEach("),
  # ↩ Undo / Split stays split: a save from an older copy of the list in between (made while the two were one) is undone again
  ("    pushList(); saveStore(); toast('↩ Merge undone — ' + nameOf(r.dup) + ' is its own sub again (it will not be merged with ' + nameOf(r.rec) + ' again).');",
   "    pushList(); saveStore(); toast('↩ Merge undone — ' + nameOf(r.dup) + ' is its own sub again (it will not be merged with ' + nameOf(r.rec) + ' again).');\n"
   "    [3000, 8000, 15000, 40000].forEach(function(ms){ later(function(){ keepSplit(mainId, dupId, entry, r.dup); }, ms); });   /* patch SUBCO */",
   "keepSplit(mainId, dupId, entry, r.dup); }, ms); });"),
  ("function undo(mainId, dupId){\n",
   "function keepSplit(mainId, dupId, entry, d0){   /* patch SUBCO: an older copy came back over an ↩ Undo → split again (writes only if it did) */\n"
   "  try { var M = SM(), e = STORE.merges[s(dupId)]; if (!M || !M.resplit || !e || !e.undone) return; var cur = crmList(), main = byId(cur, mainId), dup = byId(cur, dupId); if (!main) return;\n"
   "    var fx = M.resplit(main, e.dup || d0, entry); var back = !dup && !tomb(dupId); if (!fx && !back) return;   /* deleted on purpose since (a tombstone): left deleted */\n"
   "    var at = nowIso(); if (fx) { fx.updatedAt = at; fx.savedAt = at; }\n"
   "    setList(function(prev){ prev = arr(prev); var out = prev.map(function(p){ return fx && p && s(p.id) === s(mainId) ? fx : p; }); return !back || out.some(function(p){ return p && s(p.id) === s(dupId); }) ? out : out.concat([Object.assign({}, d0, { updatedAt: at, savedAt: at })]); });\n"
   "    pushList(); later(repaint, 50); } catch (x) { warn(x); }\n"
   "}\n"
   "function undo(mainId, dupId){\n",
   "function keepSplit(mainId, dupId, entry, d0){"),
  ("function mergePair(mainId, dupId, why){", "function mergePair(mainId, dupId, why, kind){   /* patch SUBCO: kind 'company' = 🏢 Combine */", "function mergePair(mainId, dupId, why, kind){"),
  ("  doMerge(cur, [{ main: main, dup: dup, why: why || 'staff: Possible duplicate → Merge', live: true }], why, true);",
   "  doMerge(cur, [{ main: main, dup: dup, why: why || 'staff: Possible duplicate → Merge', live: true, kind: kind === 'company' ? 'company' : '' }], why, true);",
   "live: true, kind: kind === 'company' ? 'company' : '' }"),
  ("data-gcsm-merged=\"' + esc(m.id) + '\"><b>🔗 Merged from ' + esc(m.name || m.id)",
   "data-gcsm-merged=\"' + esc(m.id) + '\"><b>' + (m.kind === 'company' ? '🏢 Combined with ' : '🔗 Merged from ') + esc(m.name || m.id)",
   "(m.kind === 'company' ? '🏢 Combined with ' : '🔗 Merged from ')"),
  ("'\">↩ Undo merge</button></div>'", "'\">' + (m.kind === 'company' ? '↩ Undo / Split' : '↩ Undo merge') + '</button></div>'", "(m.kind === 'company' ? '↩ Undo / Split' : '↩ Undo merge')"),
  # 3. 📢 Put on bid portal → ✉️ Invite subs: company row + people; the chips name the person when a company has several
  ("  function label(x){ return s(x.company || x.name || x.email); }",
   "  function label(x){ var c = s(x.company || x.name || x.email); return x.coId && x.person && low(x.person) !== low(c) && arr(I.subs).some(function(y){ return y !== x && y.coId === x.coId; }) ? c + ' · ' + s(x.person) : c; }   /* patch SUBCO */",
   "c + ' · ' + s(x.person) : c; }   /* patch SUBCO */"),
  ("    var q = low(I.q); if (q.length < 2) { hb.style.display = 'none'; hb.innerHTML = ''; return; }",
   "    var q = low(I.q); if (q.length < 2) { hb.style.display = 'none'; hb.innerHTML = ''; return; }\n"
   "    if (W._gcSubCo && W._gcSubCo.ivHits && W._gcSubCo.ivHits(hb, I.q, list(), I, label, tradesOf)) return;   /* patch SUBCO: \"<Company> — 2 people\" + each person */",
   "W._gcSubCo.ivHits(hb, I.q, list(), I, label, tradesOf)"),
  ("    if (a === 'add') { var em = b.getAttribute('data-e');",
   "    if (a === 'addco') { s(b.getAttribute('data-keys')).split('|').filter(Boolean).forEach(function(e2){ add(e2, 'pick'); I.touched[e2] = 1; }); I.q = ''; return draw(); }   /* patch SUBCO: the company = all its people */\n"
   "    if (a === 'add') { var em = b.getAttribute('data-e');",
   "if (a === 'addco')"),
  # 4. 🏗 Bid portal → ✉️ Invite subs: a company's people under one "☑ All" row
  ("    + '<div class=\"list\">' + (list.length ? list.map(function(x){\n      return '<label class=\"row\">",
   "    + '<div class=\"list\">' + (list.length ? list.map(function(x, xi){\n      return (W._gcSubCo && W._gcSubCo.invHead ? W._gcSubCo.invHead(x, list, xi, INV) : '') + '<label class=\"row\"' + (x.contactOf || (x.coId && xi > 0 && list[xi - 1].coId === x.coId) ? ' style=\"padding-left:22px\"' : '') + '>",
   "W._gcSubCo.invHead(x, list, xi, INV)"),
  ("  if (a === 'pickall') { invShown().forEach(",
   "  if (a === 'pickco') { if (W._gcSubCo) W._gcSubCo.invPickCo(INV, s(t.getAttribute('data-keys')).split('|').filter(Boolean)); return drawInvite(); }   /* patch SUBCO */\n"
   "  if (a === 'pickall') { invShown().forEach(",
   "if (a === 'pickco')"),
  # 5. 📤 Send scope to a sub: people (a company → tick all), each person's own e-mail; one portal post per company
  ("  function ckey(c){ return c.id ? 'i:' + c.id : ",
   "  function ckey(c){ return c.id ? 'i:' + c.id + (c.pemail ? '|' + c.pemail : '') : ",
   "'i:' + c.id + (c.pemail ? '|' + c.pemail : '')"),
  ("  function candRow(c){\n",
   "  function candRow(c){\n    if (c.head) return '<div class=\"gcss-sub\" data-sco-headrow><button type=\"button\" class=\"gcss-b\" data-sco-tick=\"' + esc(c.keys.join('|')) + '\">🏢 ' + esc(c.name) + ' — tick all</button></div>';   /* patch SUBCO */\n",
   "data-sco-headrow"),
  ("  function results(){ var n = norm(q); if (!n) return [];",
   "  function results(){ var n = norm(q); if (!n) return []; if (W._gcSubCo && W._gcSubCo.scopeResults) { try { return W._gcSubCo.scopeResults(q); } catch (e) {} }   /* patch SUBCO */",
   "W._gcSubCo.scopeResults(q)"),
  ("      if (how.portal) chain = chain.then(function(){\n        if (!c.id) {",
   "      if (how.portal && !(c.pemail && who.some(function(o2, i2){ return i2 < who.indexOf(c) && s(o2.id) === s(c.id); }))) chain = chain.then(function(){   /* patch SUBCO: two people at one company = one portal post */\n        if (!c.id) {",
   "two people at one company = one portal post"),
  # 6. ➕ Add a sub to this job: a search (company / person); a person pick = the job row's contact
  ("  sh.body.innerHTML = '<select class=\"gcsub-inp\" id=\"as-sub\">'",
   "  sh.body.innerHTML = '<input type=\"search\" class=\"gcsub-inp\" data-sco-sel=\"as-sub\" placeholder=\"Type a company, a person or a trade…\" aria-label=\"Search subs\" autocomplete=\"off\">' + '<select class=\"gcsub-inp\" id=\"as-sub\">'",
   "data-sco-sel=\"as-sub\""),
  ("res0 = window._gcSubJobs.applyAdd(q, sb, tr0, { via: 'job subs sheet', by: me() }); return; }",
   "res0 = window._gcSubJobs.applyAdd(q, sb, tr0, { via: 'job subs sheet', by: me() }); try { if (window._gcSubCo) window._gcSubCo.rowContact(q, sb, sh.body); } catch (e) {} return; }",
   "window._gcSubCo.rowContact(q, sb, sh.body)"),
  # 7. 👷 Find a sub (Subs & portal messages): the same search
  ('<input type="search" id="gcsub-pick-q" data-sp="q" ', '<input type="search" id="gcsub-pick-q" data-sp="q" data-sco-sel="gcsub-pick" ', 'data-sco-sel="gcsub-pick"'),
]
n = 0
for old, new, mark in EDITS:
    if mark in src:
        continue
    c = src.count(old)
    assert c == 1, ('anchor count != 1', old[:90], c)
    src = src.replace(old, new); n += 1
    assert mark in src, ('marker missing after edit', mark)
if n == 0:
    print('SUBCO: already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('SUBCO: %d edit(s) applied' % n)
