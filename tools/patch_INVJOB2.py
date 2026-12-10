#!/usr/bin/env python3
# patch INVJOB2 (owner 12/10, ✅ Approvals: "Sub invoice — Q&A Construction LLC · QuickBooks bill #1530 — 214 Lakeview rd Somerville tn
# 38068" on "PO T724 · ROTC Cordova · Somerville TN", "❓ Job not confirmed — check it", and ✏ Edit had no job:
# "its matching it wrong here be able to edit where and match it to correct job").
#
# WHY IT WAS ON T724: the QuickBooks history import (11/5) made the bills with no job; an older automatic finder then linked them
# (autoLinked, no reason kept) to ROTC Cordova, whose address on file is a city only ("Somerville TN") — found inside the memo
# "...Somerville tn 38068" — and copied that job's PO T724 onto the bills. INVJOB (11/23) stopped finders doing that for bills with NO job,
# but nothing looked again at bills already linked; JOBMATCH's re-check (12/9) called it "not confirmed" because a city-only job has
# "no street to compare". There is no job at 214 Lakeview Rd in the CRM.
#
#  1. the one matcher's re-check (netlify/functions/_lib/jobmatch.js check(), same text inlined in index.html): the invoice names a full
#     street, the saved job has none on file and its PO is not on the invoice → 'conflict', unset: true, "❓ Pick the job" (Approve held;
#     the server's e-mailed / portal invoices follow the same check in _lib/subinv.js).
#  2. MATCHOK decide() (_lib/matchok.js, inlined): a PO a finder / import copied from a job is not "on it"; one PO hit whose job's street
#     is not on the item while ANOTHER job's street is → a question (the address's job first), never filed by itself.
#  3. ✅ Approvals re-check (gc-patch-jobmatch-page): a finder's guess the matcher calls "❓ Pick the job" is taken off (pid '' on the
#     invoice, its approval row and its Sub Invoice expense, noAutoLink, the old job kept in _jobGuessWas + linkLog) — never a person's
#     pick. Every pick logs "job changed from X to Y by <who>" (linkLog / jobLog) and keeps + moves the QuickBooks class it carried.
#  4. ✅ Approvals ✏ Edit sub invoice: a Job field (searchable: PO, job name, address, customer; the matcher's likely jobs first) —
#     admins, office, PMs by role; saving moves it everywhere and marks it picked by a person.
# Every anchor must occur exactly once. usage: python3 tools/patch_INVJOB2.py [index.html]   (idempotent: "already patched")
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_INVJOB2__'
LIBMARK = 'patch INVJOB2'

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()

# ── the shared library edits (the same text goes into the lib files and their inlined copies in index.html) ──
JM_A = "  if (opt.byPerson) return { state: 'picked', why: 'picked by '"
JM_B = ("  /* patch INVJOB2 (owner 12/10: bill #1530 \"214 Lakeview rd Somerville tn 38068\" sat on a job whose address is a city only — \"its matching\n"
        "     it wrong\"): the invoice names a full street, this job has NO street on file and its PO is not on the invoice → nothing ties it\n"
        "     here: not \"not confirmed\" but \"❓ Pick the job\" (unset: a finder's guess is taken off; a pick made after this warning stands) */\n"
        "  if (st.length && !ps && !mine) return { state: 'conflict', unset: true, why: 'the invoice says ' + st[0].label + (st[0].zip ? ' ' + st[0].zip : '') + '; ' + jobName(P) + ' has no street address on file (a city only) and its PO is not on the invoice' + (m.noJobAt ? ' — no job at ' + m.noJobAt : ''), label: '❓ Pick the job', match: m };\n")
MO_A1 = "  ctx = ctx || {}; item = item || {};\n  var X = ctx.idx || index(ctx.jobs || ctx.projects), text = textOf(item), T = tokens(text);"
MO_B1 = ("  ctx = ctx || {}; item = item || {};\n"
         "  /* patch INVJOB2: a PO a finder / an import copied from a job (QuickBooks bills have no PO field) is not \"on it\" */\n"
         "  if ((item.po || item.poRef) && (item.poFromJob || item.autoLinked === true || item.importedHistory === true || /quickbooks/i.test(s(item.source)) || /^QB:/.test(s(item.qbKey)))) item = Object.assign({}, item, { po: '', poRef: '' });\n"
         "  var X = ctx.idx || index(ctx.jobs || ctx.projects), text = textOf(item), T = tokens(text);")
MO_A2 = "  if (hits.length === 1) return { auto: true, pid: hits[0].J.id, how: 'po', why: 'job number / PO ' + hits[0].n + ' is on it', cands: [] };"
MO_B2 = ("  /* patch INVJOB2: one job's number, but the street address on it is ANOTHER job's (not this one's) → a question, the address's job first */\n"
         "  if (hits.length === 1) { var ij2 = poVsAddr(text, hits[0], X); if (ij2) { var ij2c = candidates(item, Object.assign({}, ctx, { idx: X }), []); if (hits[0].J.live && !ij2c.some(function(c){ return c.pid === hits[0].J.id; })) ij2c.push({ pid: hits[0].J.id, name: hits[0].J.name, score: 55, why: 'job number ' + hits[0].n + ' is on it (but the street address is another job\\'s)', how: 'po-addr' }); return { auto: false, pid: '', how: '', why: ij2, cands: ij2c.slice(0, 3) }; } }\n"
         + MO_A2)
MO_A3 = "/* an invoice number written on it → the one client invoice with that number (a payment: not more than it still owes) */\nfunction invoiceFor(item, invs){"
MO_B3 = ("/* patch INVJOB2: the PO's job vs the street address on the item — '' when they agree (or no other job's street is on it) */\n"
         "function poVsAddr(text, hit, X){\n"
         "  var ks = keysIn(text), J = hit.J; if (!ks.length) return '';\n"
         "  if (J.street && ks.some(function(k){ return k.n === J.street.n && k.st === J.street.st; })) return '';\n"
         "  var O = null; ks.some(function(k){ return arr(X.byHouse[k.n]).some(function(o){ if (o !== J && o.live && o.street && o.street.st === k.st) { O = o; return true; } return false; }); });\n"
         "  return O ? 'job number / PO ' + hit.n + ' is ' + J.name + ', but the street address ' + addrTxt(O) + ' on it is ' + O.name + ' — pick the job' : '';\n"
         "}\n" + MO_A3)

def lib(path, pairs):
    p = os.path.join(ROOT, path); t = open(p, encoding='utf-8').read()
    if LIBMARK in t: return t, False
    for a, b in pairs:
        assert t.count(a) == 1, ('lib anchor', path, t.count(a), a[:100]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8').write(t); return t, True

JM_PAIRS = [(JM_A, JM_B + JM_A)]
MO_PAIRS = [(MO_A1, MO_B1), (MO_A3, MO_B3), (MO_A2, MO_B2)]
_, c1 = lib('netlify/functions/_lib/jobmatch.js', JM_PAIRS)
_, c2 = lib('netlify/functions/_lib/matchok.js', MO_PAIRS)
if c1 or c2: print('lib files patched')

src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:140]); src = src.replace(a, b)

TJM = rd('tools/invjob2_jm.js').rstrip('\n')
TAPX = rd('tools/invjob2_apx.js').rstrip('\n')
assert '</script' not in (TJM + TAPX).lower()

# ── 1 / 2. the inlined matcher + MATCHOK ──
for a, b in JM_PAIRS + MO_PAIRS: rep(a, b)

# ── 3. the ✅ Approvals re-check (gc-patch-jobmatch-page) ──
rep("    block: r.state === 'conflict' || r.state === 'none' };\n  C = { k: key, p: P, v: v };",
    "    block: r.state === 'conflict' || r.state === 'none' };\n"
    "  /* " + MARK + ": a finder's guess with nothing behind it → \"❓ Pick the job\", the guess taken off; the guess taken off earlier → the same words */\n"
    "  if (r.unset && v.state === 'conflict') { v.unset = true; v.label = '❓ Pick the job'; v.auto = ij2Auto(iv, a) || ij2Stale(iv, a); if (v.auto) ij2UnsetSoon(id, v); }\n"
    "  var ij2w = iv && iv._jobGuessWas && typeof iv._jobGuessWas === 'object' ? iv._jobGuessWas : a && a.jobGuessWas && typeof a.jobGuessWas === 'object' ? a.jobGuessWas : null;\n"
    "  if (!pid && ij2w) { v.was = ij2w; v.label = '❓ Pick the job'; }\n"
    "  C = { k: key, p: P, v: v };")
rep("  else if (v.state === 'conflict') badge = ",
    "  else if (v.state === 'conflict' && v.unset) badge = '<span class=\"gc-jm-badge\" data-jm-state=\"conflict\" style=\"color:#f59e0b;font-size:11px;font-weight:700;\">❓ Pick the job</span>';   /* patch INVJOB2 */\n"
    "  else if (v.state === 'conflict') badge = ")
rep("  else if (v.state === 'none') badge = ",
    "  else if (v.state === 'none' && v.was) badge = '<span class=\"gc-jm-badge\" data-jm-state=\"none\" style=\"color:#f59e0b;font-size:11px;font-weight:700;\">❓ Pick the job</span>';   /* patch INVJOB2 */\n"
    "  else if (v.state === 'none') badge = ")
rep("  if (v.state === 'conflict') body = '<div class=\"gc-jm-box\" data-jm-box=\"conflict\"",
    "  /* patch INVJOB2: \"❓ Pick the job\" — the job was a guess */\n"
    "  if (v.state === 'conflict' && v.unset || v.state === 'none' && v.was) body = '<div class=\"gc-jm-box\" data-jm-box=\"pick\" style=\"background:#2a2110;border-left:3px solid #f59e0b;color:#fde68a;font-size:12px;padding:8px 10px;border-radius:6px;margin-bottom:8px;\">'\n"
    "    + '<div style=\"font-weight:800;\">❓ Pick the job</div><div style=\"margin-top:2px;\">' + esc(v.state === 'none' ? (v.noJobAt ? 'No job at ' + v.noJobAt + ' — pick a job or create one' : v.why) : v.why) + '</div>'\n"
    "    + (v.was ? '<div style=\"margin-top:2px;\">The CRM had guessed ' + esc(s(v.was.line || v.was.name)) + ' — taken off (no guessing).</div>' : '') + picker(v) + '<div style=\"margin-top:4px;\">Approve waits until the job is picked.</div></div>';\n"
    "  else if (v.state === 'conflict') body = '<div class=\"gc-jm-box\" data-jm-box=\"conflict\"")
rep("pidManual: true, _matchConfirmed: true, _jobCertain: true, _jmPick: mark, linkedBy: 'picked on ✅ Approvals by ' + by, updatedAt: at }) : iv;",
    "pidManual: true, _matchConfirmed: true, _jobCertain: true, _jmPick: mark, linkedBy: 'picked on ✅ Approvals by ' + by, updatedAt: at }, ij2Change(iv, p, by, at, how)) : iv;")
rep("matched: true, certain: true, jmPick: mark, updatedAt: at }) : a;",
    "matched: true, certain: true, jmPick: mark, jobName: jobName(p), jobLog: ij2Logs(a.jobLog).concat([{ at: at, by: by, how: how || 'approvals', from: s(a.pid), to: pid, text: ij2Text(invOf(id) || a, p, by) }]), updatedAt: at }) : a;")
rep("W._gcJobMatchUI = { state: state, card: card, pick: pick, stamp: stamp,",
    TJM + "\nW._gcJobMatchUI = { setJob: function(id, pid, how){ return stamp(id, pid, how || 'edit'); }, unsetGuess: ij2Unset, autoPlaced: ij2Auto, state: state, card: card, pick: pick, stamp: stamp,")

# ── 4. ✅ Approvals (gc-patch-apx): the row's words, ✏ Edit's Job field, saving it ──
rep("v.state === 'conflict' ? '⚠ Job doesn\\'t match the invoice ' + (/PO/.test(v.label) ? 'PO' : 'address') + ' — pick the job (' + v.why + ')' : v.state === 'none' ? '❓ Needs a job'",
    "v.state === 'conflict' && v.unset ? '❓ Pick the job — ' + v.why : v.state === 'none' && v.was ? '❓ Pick the job' + (v.noJobAt ? ' — No job at ' + v.noJobAt + ': pick a job or create one' : '') + ' · the CRM had guessed ' + s(v.was.line || v.was.name) + ' — taken off' : "
    "v.state === 'conflict' ? '⚠ Job doesn\\'t match the invoice ' + (/PO/.test(v.label) ? 'PO' : 'address') + ' — pick the job (' + v.why + ')' : v.state === 'none' ? '❓ Needs a job'")
rep("f('sub', 'Sub', x.sub || x.subName || x.vendor || '')", "f('sub', 'Sub', unEnt(x.sub || x.subName || x.vendor || ''))")   # QuickBooks' "Q&amp;Z" reads "Q&Z" in the form too
rep("  if (!recFor(r)) h += '<div class=\"apx-warn\">This record is not on this computer yet — reload and try again.</div>';",
    "  if (form === 'sub') h += ij2JobField(r, recFor(r) || {});   /* patch INVJOB2: the job */\n"
    "  if (!recFor(r)) h += '<div class=\"apx-warn\">This record is not on this computer yet — reload and try again.</div>';")
rep("  EDIT = { key: '' }; toast('💾 Saved — check it, then approve.'); fresh(); paintSoon();",
    "  var ij2m = ''; try { ij2m = ij2Save(r, v); } catch (e) { warn(e); }   /* patch INVJOB2: the job field */\n"
    "  EDIT = { key: '' }; toast(ij2m ? '💾 Saved — ' + ij2m + '.' : '💾 Saved — check it, then approve.'); fresh(); paintSoon();")
rep("/* ── wiring (one delegated listener) ──────────────────────────────────────── */\nD.addEventListener('click', function(ev){",
    "/* " + MARK + " */\n" + TAPX + "\n\n/* ── wiring (one delegated listener) ──────────────────────────────────────── */\nD.addEventListener('click', function(ev){")
rep(".apx-edit{margin-top:10px;",
    ".apx-ej{margin-top:4px}.apx-ejcur{font-size:14px;font-weight:700;color:#0f172a;padding:2px 0}.apx-ejs{font-size:12px;padding:5px 8px;border-radius:7px;margin:3px 0;line-height:1.35}"
    ".apx-ejs.ok{background:#ecfdf5;color:#166534}.apx-ejs.q{background:#fffbeb;color:#92400e}.apx-ejs.ch{background:#f0fdf4;color:#166534;font-weight:700}"
    ".apx-eji{width:100%;box-sizing:border-box;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;min-height:38px;margin-top:4px}"
    ".apx-ej .apx-jpl{max-height:240px}.apx-jpo.on{border-color:#16a34a;background:#f0fdf4;font-weight:700}.apx-ejw{display:block;font-size:11.5px;color:#64748b;font-weight:400;margin-top:2px}"
    ".apx-edit{margin-top:10px;")

open(INDEX, 'w', encoding='utf-8').write(src)
print('patched INVJOB2')
