#!/usr/bin/env python3
"""patch NUDGETEXT — 📌 Follow up (was 👉 Nudge) sends the person a TEXT with the note (owner 12/16).

Owner: "when I nudge someone do they get the text and whatever message I say with the nudge etc, I want those alerts to be texts";
"no nudge at night, wait till next morning for employees"; "only nudge todo list for admin but text for pms and apms supers estimators
etc … only admin can nudge"; the button's name is now "Follow up".

  python3 tools/patch_NUDGETEXT.py [index.html]

What it does to index.html (patch NUDGE's block, <script id="gc-patch-nudge">, and the window._gcNotify line of patch AWAY):
  1. canNudge(): only the admin role (gc_staff, via __GC_AUTH__.isAdmin — never a name; never in "View as") sends a follow-up.
     Every 👉 Nudge button / menu (Leads list chip, lead drawer, job page header, Projects list PM cell) uses it; "➕ To-Do for
     someone" keeps its own rule (admins and the office).
  2. Visible words: "👉 Nudge Gary" → "📌 Follow up – Gary"; the menu "📌 Follow up with Gary Zedmore"; the row / drawer / job tag
     "📌 followed up 36m ago by Wesley"; the To-Do "📌 Follow-up from Wesley: <why> — <lead / job>"; the toasts and the person's
     card "📌 Follow-up from Wesley". Internal ids stay (NUDGE_…, kind "nudge", data-gcn-*, window._gcNudge), so stored To-Dos keep
     working. Matches the job header button whether or not patch JOBHEAD ran first (it only edits text inside that line).
  3. After the To-Do is saved, send() asks window._gcNotify(person, { kind: 'nudge', title: "Follow-up from Wesley: <why> — <name>
     (×N)", body: <the typed note> }) — the server (appr-away op notify, smsalert.nudgeText) decides: an admin / Owner gets the To-Do
     only; anyone else one staff text (held 6 PM – 7 AM, sent at 7 AM), no daily cap / no de-dupe. One call per follow-up, no timer.
  4. window._gcNotify passes a follow-up's note in full (500 characters) and its key.
Each step is guarded; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

START = '<script id="gc-patch-nudge">'
a = src.find(START); assert a >= 0, 'patch NUDGE block not found'
b = src.find('</script>', a); assert b > a
blk = src[a:b]

def rep(olds, new, done=None):
    """replace the one occurrence of any of olds (a str or a list: old wordings, e.g. "Heads up") in the NUDGE block with new;
       skipped when new (or done) is there already"""
    global blk
    if isinstance(olds, str): olds = [olds]
    if (done or new) in blk: return
    for old in olds:
        n = blk.count(old)
        if n == 1:
            blk = blk.replace(old, new); return
        assert n == 0, ('more than one', old[:80], n)
    raise AssertionError('not found: ' + olds[0][:100])

# 1. who may follow up: the admin role only
rep("function canGive(){ if (vas() || !authEmail()) return false; try { return typeof W._gcFullAccess === 'function' && !!W._gcFullAccess(); } catch (e) { return false; } }",
    "function canGive(){ if (vas() || !authEmail()) return false; try { return typeof W._gcFullAccess === 'function' && !!W._gcFullAccess(); } catch (e) { return false; } }\n"
    "/* NUDGETEXT (owner 12/16: \"only admin can nudge\"): 📌 Follow up is for the admin role only (gc_staff — never a name); never in \"View as\" */\n"
    "function canNudge(){ if (vas() || !authEmail()) return false; try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }",
    'function canNudge(){')
rep("if (!canGive()) { toast('Only admins and the office can nudge.', true); return null; }",
    "if (!canNudge()) { toast('Only an admin can send a follow-up.', true); return null; }")
rep("!leadWho(l) || !canGive()) { PEND = null; return; }", "!leadWho(l) || !canNudge()) { PEND = null; return; }")
rep("  if (!canGive()) return null;\n  var t = target(kind, id);", "  if (!canNudge()) return null;\n  var t = target(kind, id);")
rep("if (pm && canGive()) {", "if (pm && canNudge()) {")
rep("var can = canGive() && !!leadWho(l)", "var can = canNudge() && !!leadWho(l)")
rep(["can = !fm && canGive() && !!s(p.pm)", "can = canGive() && !!s(p.pm)"], "can = !fm && canNudge() && !!s(p.pm)", "canNudge() && !!s(p.pm)")
rep("!R.createElement || !canGive()) return v;", "!R.createElement || !canNudge()) return v;")

# 2. the words people see
rep("return '👉 nudged ' + ago(L.at) + ' by '", "return '📌 followed up ' + ago(L.at) + ' by '")
rep(["label: '👉 ' + lbl + ' — ' + t.name,", "label: '📣 Heads up from ' + first(me) + ': ' + lbl + ' — ' + t.name,"],
    "label: '📌 Follow-up from ' + first(me) + ': ' + lbl + ' — ' + t.name,")
rep(["'<div class=\"gcn-h\">👉 Nudge ' + esc(nm)", "'<div class=\"gcn-h\">📣 Heads up to ' + esc(nm)"],
    "'<div class=\"gcn-h\">📌 Follow up with ' + esc(t.who)")
rep(["data-gcn-go>👉 Nudge ' + esc(nm)", "data-gcn-go>📣 Heads up to ' + esc(nm)"], "data-gcn-go>📌 Follow up – ' + esc(nm)")
rep(["m.setAttribute('aria-label', 'Nudge ' + t.who)", "m.setAttribute('aria-label', 'Heads up to ' + t.who)"], "m.setAttribute('aria-label', 'Follow up with ' + t.who)")
rep(["title=\"Nudge ' + esc(leadWho(l)) + ' about this lead\">👉 Nudge ' + esc(first(leadWho(l)))", "title=\"Heads up to ' + esc(leadWho(l)) + ' about this lead\">📣 Heads up to ' + esc(first(leadWho(l)))"],
    "title=\"Follow up with ' + esc(leadWho(l)) + ' about this lead\">📌 Follow up – ' + esc(first(leadWho(l)))")
rep(["title=\"Nudge ' + esc(p.pm) + ' about this job\">👉 Nudge ' + esc(first(p.pm))", "title=\"Heads up to ' + esc(p.pm) + ' about this job\">📣 Heads up to ' + esc(first(p.pm))"],
    "title=\"Follow up with ' + esc(p.pm) + ' about this job\">📌 Follow up – ' + esc(first(p.pm))")
rep("'Tap to nudge ' + first(v) + ' or reassign' }, v, r ? ' 👉' : null)", "'Tap to follow up with ' + first(v) + ' or reassign' }, v, r ? ' 📌' : null)")
rep("' · nudged ×' + r.repeats", "' · followed up ×' + r.repeats")
rep("'👉 ' + esc(first(L.by)) + ' nudged you'", "'📌 Follow-up from ' + esc(first(L.by))")
rep("'GrayCo — ' + first(L.by) + ' nudged you'", "'GrayCo — Follow-up from ' + first(L.by)")
rep("'PM reassigned (👉 nudge menu)'", "'PM reassigned (📌 follow-up menu)'")

# 3. the text: after the To-Do is saved
OLD_TOAST = "  toast('👉 ' + first(p.name) + ' is nudged' + (again ? ' again (×' + rec.repeats + ')' : '') + ' — it is on ' + first(p.name) + '’s To-Do');\n"
NEW_TOAST = ("  toast('📌 Follow-up sent to ' + first(p.name) + (again ? ' again (×' + rec.repeats + ')' : '') + ' — it is on ' + first(p.name) + '’s To-Do');\n"
             "  textIt(rec, t, p, why, entry, me);   /* NUDGETEXT */\n")
rep(OLD_TOAST, NEW_TOAST, 'textIt(rec, t, p, why, entry, me);')
ANCH = "/* the nudge clears itself once the person acts:"
TEXTIT = r"""/* NUDGETEXT (owner 12/16: "when I nudge someone do they get the text and whatever message I say … I want those alerts to be texts";
   "only nudge todo list for admin but text for pms and apms supers estimators etc"; "no nudge at night, wait till next morning for
   employees"): the follow-up is also ONE staff text — "Follow-up from Wesley: <why> — <lead / job> (×N). <the note>" — through
   window._gcNotify kind 'nudge' (appr-away op notify). The server decides: an admin / Owner gets the To-Do only; a PM / APM /
   superintendent / estimator … gets the text (held 6 PM – 7 AM and sent at 7 AM), never capped or de-duplicated (a person typed it);
   staff only. One call per follow-up — never a timer. The answer only changes the toast. */
function textIt(rec, t, p, why, entry, me){
  if (typeof W._gcNotify !== 'function' || vas()) return;
  var n = Math.max(1, parseInt(rec.repeats, 10) || 1), rep = n > 1 ? ' (×' + n + ')' : '', nm = first(p.name);
  var head = 'Follow-up from ' + first(me) + (why === 'Note' ? '' : ': ' + why) + ' — ';
  var title = head + s(t.name).slice(0, Math.max(20, 118 - head.length - rep.length)) + rep;
  var pr; try { pr = W._gcNotify(p.email || p.name, { kind: 'nudge', link: '#todo', title: title, body: s(entry.note), key: s(rec.id) + ':' + n }); } catch (e) { warn(e); return; }
  if (!pr || typeof pr.then !== 'function') return;
  pr.then(function(r){
    r = r || {};
    if (arr(r.held).length) toast('📌 On ' + nm + '’s To-Do now — the text goes at 7 AM (quiet hours)');
    else if (arr(r.texted).length) toast('📌 Follow-up sent — ' + nm + ' got a text and it is on ' + nm + '’s To-Do');
    else if (arr(r.noCell).length) toast('📌 On ' + nm + '’s To-Do — no text: no cell number on file for ' + nm, true);
    else if (arr(r.notSent).length) toast('📌 On ' + nm + '’s To-Do — the text did not go: ' + s(r.notSent[0] && r.notSent[0].why), true);
    else if (r.ok === false && r.error) toast('📌 On ' + nm + '’s To-Do — no text: ' + s(r.error), true);
  }, function(){});
}
"""
rep(ANCH, TEXTIT + ANCH, 'function textIt(rec, t, p, why, entry, me){')
rep("W._gcNudge = { send: send, give: give,", "W._gcNudge = { canNudge: canNudge, send: send, give: give,", 'W._gcNudge = { canNudge: canNudge,')

src = src[:a] + blk + src[b:]

# 4. window._gcNotify: a follow-up's note in full, and its key
OLDN = "body: s(o.body).slice(0, 240), quiet: o.quiet === true }).catch("
NEWN = "body: s(o.body).slice(0, s(o.kind) === 'nudge' ? 500 : 240), quiet: o.quiet === true, key: s(o.key).slice(0, 120) /* NUDGETEXT */ }).catch("
if NEWN not in src:
    assert src.count(OLDN) == 1, ('_gcNotify', src.count(OLDN))
    src = src.replace(OLDN, NEWN)

if src == orig:
    print('already patched')
else:
    open(path, 'w', encoding='utf-8').write(src)
    print('patched')
