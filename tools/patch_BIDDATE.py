#!/usr/bin/env python3
# patch BIDDATE (owner 12/14, a "Job assignments" message in 💬 Messages → "📥 Unsorted — pick a job": "… bid due Sun 11/15/2026 …" —
# "I know that bid date is incorrect.")
#   A. /biddate-core.js + /biddate.js are loaded; a machine-read bid date that looks wrong (already past when read, weekend / holiday,
#      no year, no "bid due" label, a pre-bid / RFI / addendum / plan date's words, documents disagree) shows "⚠ Check bid date
#      (read as …)" on the lead card and pane, with the sentence + document and ✓ It's right / ✏️ Correct it. ✓ It's right is
#      _gcLA.confirmDue (kept on the lead + the Lead Inbox item as a person's date). The inbox import brings bidDueCheck /
#      bidDueConfirmed along. Nothing stored changes until a person taps.
#   B. Messages that belong to a lead are not "Unsorted": they show on the lead pane ("💬 Messages on this lead") and in
#      💬 Messages → "📋 Lead threads". The Unsorted picker offers leads ("Pick a job or lead…"); the Move button is not navy.
# Idempotent: prints "already patched" on a re-run.  Usage: python3 tools/patch_BIDDATE.py [index.html]
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* BIDDATE v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)
def rep(old, new, n=1):
    global src
    c = src.count(old)
    assert c == n, ('anchor count', c, n, old[:100])
    src = src.replace(old, new)

# 1. load the reader + the UI right after the pre-bid scripts
rep('<script src="mandfix.js"></script>   <!-- patch MANDFIX: mandatory only when the words say so; the sentence on hover; staff correction -->',
    '<script src="mandfix.js"></script>   <!-- patch MANDFIX: mandatory only when the words say so; the sentence on hover; staff correction -->\n'
    '<script src="biddate-core.js"></script>   <!-- patch BIDDATE: is this bid date right? (the server\'s messages use the same file) -->\n'
    '<script src="biddate.js"></script>   <!-- patch BIDDATE: ⚠ Check bid date on the lead; lead messages on the lead\'s thread -->')

# 2. the Lead Inbox import: the words + document + doubts, and a person's confirmation, come along
rep("  if (s(it.dueSnippet) && !(prev && prev.bidDueManual)) l.dueSnippet = s(it.dueSnippet).slice(0, 300);   /* patch DUESEEN: the e-mail's words for the due date */",
    "  if (s(it.dueSnippet) && !(prev && prev.bidDueManual)) l.dueSnippet = s(it.dueSnippet).slice(0, 300);   /* patch DUESEEN: the e-mail's words for the due date */\n"
    "  if (it.bidDueCheck && typeof it.bidDueCheck === 'object' && !(prev && prev.bidDueManual)) l.bidDueCheck = it.bidDueCheck;   " + MARK + " /* the bid date's words, document and doubts */\n"
    "  if (it.bidDueConfirmed && s(it.bidDueConfirmed.due) === s(l.bidDue) && !(prev && prev.bidDueConfirmed && s(prev.bidDueConfirmed.at) > s(it.bidDueConfirmed.at))) l.bidDueConfirmed = it.bidDueConfirmed;")

# 3. the card + the pane: a doubtful date is not stated as fact
rep("'<div class=\"due ' + c.cls + '\">⏱ ' + esc(c.txt)",
    "'<div class=\"due ' + c.cls + '\">⏱ ' + esc(window._gcBidDate ? window._gcBidDate.dueTxt(l, c.txt) : c.txt)", 2)
rep("/* patch WEB; /* patch DUESEEN: time not stated / the e-mail's words / ✏️ fix it */\n    + (l.preBid ?",
    "/* patch WEB; /* patch DUESEEN: time not stated / the e-mail's words / ✏️ fix it */\n"
    "    + (window._gcBidDate && !l.websiteLead ? window._gcBidDate.html(l) : '')   /* BIDDATE: ⚠ Check bid date */\n    + (l.preBid ?")
rep("    + due + (l.preBid ? '<div class=\"sub\">Pre-bid: '",
    "    + due + (window._gcBidDate && !rs && !l.websiteLead ? window._gcBidDate.html(l) : '') + (l.preBid ? '<div class=\"sub\">Pre-bid: '")
rep("    + why\n    + (!rs && boardOnly(l)",
    "    + (window._gcBidDate && !rs ? window._gcBidDate.leadMsgsHtml(l) : '')   /* BIDDATE: 💬 Messages on this lead */\n    + why\n    + (!rs && boardOnly(l)")

# 4. ✓ It's right: kept on the lead (a person's date — nothing read later overwrites it) and told to the Lead Inbox item
rep("/* the form / editor rule: a due date AND who it is due to",
    "/* patch BIDDATE: ✓ It's right — the date stays as it is, as a person's date (bidDueManual + bidDueConfirmed) */\n"
    "function confirmDue(id){\n"
    "  var who = myName() || myEmail() || 'GrayCo', at = nowIso(), inboxId = '', due = '';\n"
    "  if (!findLead(id)) peekLeads();\n"
    "  return setLeads(function(list){\n"
    "    var i = -1; list.forEach(function(l, k){ if (l && l.id === id) i = k; }); if (i < 0) return null;\n"
    "    var l = Object.assign({}, list[i]); due = s(l.bidDue); if (!due) return null;\n"
    "    inboxId = s((typeof W._gcOwnInboxId === 'function' ? W._gcOwnInboxId(l) : s(l.inboxId)));\n"
    "    l.bidDueConfirmed = { due: due, by: who, at: at }; l.bidDueManual = true; l.bidDueBy = who; l.bidDueAt = at;\n"
    "    l.activity = (Array.isArray(l.activity) ? l.activity : []).concat([{ at: at, by: who, type: 'note', text: '✓ Bid date confirmed: ' + due.replace('T', ' ') }]).slice(-200);\n"
    "    l.updatedAt = l.savedAt = at; list[i] = l; return list;\n"
    "  }).then(function(ok){ if (ok && inboxId && due) tellInbox(inboxId, due, { confirmed: true }); return ok; });\n"
    "}\n"
    "/* the form / editor rule: a due date AND who it is due to")
rep("saveDue: saveDue, chip: chipOf,", "saveDue: saveDue, confirmDue: confirmDue, chip: chipOf,")

# 5. 💬 Messages: lead threads (between Unsorted and the jobs)
rep("  if (W._gcMsgUnsortedHtml && !q && (",
    "  if (W._gcBidDate && W._gcBidDate.leadThreadsHtml && !q) { try { html = W._gcBidDate.leadThreadsHtml() + html; } catch (e) {} }   /* BIDDATE: 📋 Lead threads */\n"
    "  if (W._gcMsgUnsortedHtml && !q && (")

# 6. Unsorted: a message that belongs to a lead is filed on the lead; the picker offers leads; the Move button is not navy
rep("return msgs().filter(function(m){ return m && m.id && !m.deleted && !s(m.onLead) && (!s(m.pid) || !ids[s(m.pid)]); });   /* patch UNSORTLEAD */",
    "return msgs().filter(function(m){ return m && m.id && !m.deleted && !s(m.onLead) && (!s(m.pid) || !ids[s(m.pid)]) && !(W._gcMsgLeadOf && W._gcMsgLeadOf(m)); });   /* patch UNSORTLEAD; BIDDATE: a lead's message is on the lead's thread */")
rep("  var opts = projects().slice().sort(function(a, b){ return W._gcJobTag(a).localeCompare(W._gcJobTag(b)); })\n    .map(function(p){ return '<option value=\"' + esc(p.id) + '\">' + esc(W._gcJobTag(p) + (p.client ? ' — ' + p.client : '')) + '</option>'; }).join('');",
    "  var opts = '<optgroup label=\"Jobs\">' + projects().slice().sort(function(a, b){ return W._gcJobTag(a).localeCompare(W._gcJobTag(b)); })\n    .map(function(p){ return '<option value=\"' + esc(p.id) + '\">' + esc(W._gcJobTag(p) + (p.client ? ' — ' + p.client : '')) + '</option>'; }).join('') + '</optgroup>'\n"
    "    + (W._gcBidDate && W._gcBidDate.leadOpts ? W._gcBidDate.leadOpts() : '');   /* BIDDATE: leads too */")
rep("📥 Unsorted — pick a job (", "📥 Unsorted — pick a job or lead (")
rep("Pick the right job so they show on its thread.", "Pick the right job (or lead) so they show on its thread.")
rep("<option value=\"\">Pick a job…</option>' + opts + '</select>'", "<option value=\"\">Pick a job or lead…</option>' + opts + '</select>'")
rep("background:#1b1640;color:#fff;font-weight:700;cursor:pointer\">Move</button>",
    "background:#c2410c;color:#fff;font-weight:700;cursor:pointer\">Move</button>")
rep("  b.disabled = true; b.textContent = 'Moving…';\n  W._gcMsgMove(id, pid).then(function(){ if (row) row.remove(); });",
    "  b.disabled = true; b.textContent = 'Moving…';\n"
    "  if (/^lead:/.test(pid)) { patchMsg(id, { onLead: pid.slice(5), onLeadAt: new Date().toISOString() }).then(function(){ if (row) row.remove(); }); return; }   /* BIDDATE: onto a lead's thread */\n"
    "  W._gcMsgMove(id, pid).then(function(){ if (row) row.remove(); });")

# 7. the Leads hub (the lead panel + the list): the same "⚠ Check bid date", the lead's messages, and a staff correction marks the date as a person's
rep("+ (s(l.bidDue) ? esc(s(l.bidDue).replace('T', ' ')) + ' ' + dueChip(l) : '<b style=\"color:#b45309\">NOT FOUND — add it</b>') + '</div>'",
    "+ (s(l.bidDue) ? (W._gcBidDate && W._gcBidDate.check(l).flag ? '<b style=\"color:#b45309\">' + esc(W._gcBidDate.dueTxt(l, '')) + '</b>' : esc(s(l.bidDue).replace('T', ' ')) + ' ' + dueChip(l)) : '<b style=\"color:#b45309\">NOT FOUND — add it</b>') + '</div>'   /* BIDDATE */")
rep("    + (dueKv ? dueKv[0] : '') + (s(l.bidDue) ? '<div class=\"note\">Due date ' + dueFrom(l) + (s(l.bidDue).length <= 10 ? ' · time not stated' : '') + '</div>' : '')\n",
    "    + (dueKv ? dueKv[0] : '') + (s(l.bidDue) ? '<div class=\"note\">Due date ' + dueFrom(l) + (s(l.bidDue).length <= 10 ? ' · time not stated' : '') + '</div>' : '')\n"
    "    + (W._gcBidDate ? W._gcBidDate.html(l) : '')   /* BIDDATE: ⚠ Check bid date — the words, the document, ✓ It's right / ✏️ Correct it */\n")
rep("    + '<section class=\"gclu-s-more\"><details><summary><b>More on this lead</b>",
    "    + (W._gcBidDate ? W._gcBidDate.leadMsgsHtml(l) : '')   /* BIDDATE: 💬 Messages on this lead */\n"
    "    + '<section class=\"gclu-s-more\"><details><summary><b>More on this lead</b>")
rep("    + (timed ? '' : '<div class=\"gclu-nt\">time not stated</div>');\n}\nfunction lcPrio",
    "    + (timed ? '' : '<div class=\"gclu-nt\">time not stated</div>')\n"
    "    + (W._gcBidDate && W._gcBidDate.check(l).flag ? '<div class=\"gclu-nt\" data-gcbd-row=\"1\" style=\"color:#b45309;font-weight:700\">⚠ Check bid date</div>' : '');   /* BIDDATE */\n}\nfunction lcPrio")
rep("    patchLead(l.id, function(x){ x.bidDue = v ? v.slice(0, 16) : ''; x.dueToCompany = comp; if (v && comp) x.dueUnknown = false; })",
    "    patchLead(l.id, function(x){ if (s(x.bidDue) !== (v ? v.slice(0, 16) : '')) { if (s(x.bidDue)) x.bidDueWas = s(x.bidDue); x.bidDueManual = true; x.bidDueBy = (function(){ try { var u = W.meUser && W.meUser(); return s(u && (u.name || u.email)) || 'GrayCo'; } catch (e) { return 'GrayCo'; } })(); x.bidDueAt = new Date().toISOString(); }   /* BIDDATE: a staff correction is a person's date — it wins, nothing read later overwrites it */\n"
    "      x.bidDue = v ? v.slice(0, 16) : ''; x.dueToCompany = comp; if (v && comp) x.dueUnknown = false; })")

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
