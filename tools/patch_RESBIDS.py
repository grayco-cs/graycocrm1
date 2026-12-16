#!/usr/bin/env python3
"""patch RESBIDS (owner 12/16: "jobs that aren't commercial leads that I put priority 10 go on private bids if it even goes on there.
I kinda don't want those residential ones' whole jobs going to bid. Maybe trade by trade, but those are mostly done with guys we don't
need bids from.").

The CRM page:
  1. a new <script id="gc-patch-resbids"> before the BIDPOST script: netlify/functions/_lib/resbids.js word for word (the rule,
     window._gcResBidsCore) + tools/resbids_block.js word for word (window._gcResBids: the 📢 sheet's residential choice and the
     🏗 Bid portal tab's 🔔 notice of residential leads on the public bid site, Make private / Take down — archive, never delete).
  2. 📢 Put on bid portal (BIDPOST draw / post): a residential lead not on the portal yet → 🔒 Private, the note, 🔧 Trade by trade by
     default (at least one trade) or 🏠 Whole job (a person's choice); the post says which (wholeJob, resPublic when 🌐 was picked).
  3. 📢 Put selected on bid portal: residential leads are skipped and counted (each is opened to pick its trades).
  4. 🏗 Bid portal tab (drawRows): the 🔔 notice above the filters, for admins / the office.
The server refuses the same (netlify/functions/bid-hub.js op postjob → _lib/resbids.js postCheck).
Idempotent: a second run says "already patched". Every anchor must appear exactly once.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch RESBIDS v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)

CORE = open(os.path.join(ROOT, 'netlify/functions/_lib/resbids.js'), encoding='utf-8').read()
BLOCK = open(os.path.join(HERE, 'resbids_block.js'), encoding='utf-8').read()
assert '</script' not in CORE.lower() and '</script' not in BLOCK.lower()


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:90], n)
    src = src.replace(old, new)


# 1. the rule + the block, their own script before BIDPOST
rep('<script id="gc-patch-bidpost">',
    '<script id="gc-patch-resbids">\n' + MARK + '\n' + CORE + BLOCK + '</script>\n<script id="gc-patch-bidpost">')

# 2a. the sheet: the residential choice (after PRIO10's line)
rep("  try { p10Banner(box, c, on ? J : null); } catch (e) { warn(e); }   /* patch PRIO10 */\n",
    "  try { p10Banner(box, c, on ? J : null); } catch (e) { warn(e); }   /* patch PRIO10 */\n"
    "  try { if (W._gcResBids) W._gcResBids.sheet(box, UI, c, on); } catch (e) { warn(e); }   /* patch RESBIDS: 🔒 private, trade by trade / 🏠 whole job */\n")
# 2b. 📢: trade by trade needs a trade; 🏠 Whole job is the person's choice
rep("  if (!trades.length) { err.textContent = 'Pick at least one trade we need priced.'; return; }\n",
    "  var rbW = !!(UI.res && UI.whole); if (UI.res) { body.wholeJob = rbW; if (UI.vis === 'public') body.resPublic = true; }   /* patch RESBIDS */\n"
    "  if (!trades.length && !rbW) { err.textContent = UI.res && W._gcResBidsCore ? W._gcResBidsCore.MSG_TRADES : 'Pick at least one trade we need priced.'; return; }\n")

# 3. 📢 Put selected: residential leads skipped and counted
rep("    if (p10Blocked({ leadId: id, pid: '', l: c.l, job: null })) { low10++; return; }   /* patch PRIO10 */\n",
    "    if (p10Blocked({ leadId: id, pid: '', l: c.l, job: null })) { low10++; return; }   /* patch PRIO10 */\n"
    "    if (W._gcResBidsCore && W._gcResBidsCore.isResidential(c.l)) { resN++; return; }   /* patch RESBIDS: never the whole job by itself */\n")
rep("var done = 0, fail = [], low10 = 0;   /* patch PRIO10 */",
    "var done = 0, fail = [], low10 = 0, resN = 0;   /* patch PRIO10 */   /* patch RESBIDS: resN */")
rep("(low10 ? ' · ' + low10 + ' not posted: ' + P10.MSG : '')",
    "(low10 ? ' · ' + low10 + ' not posted: ' + P10.MSG : '') + (resN ? ' · ' + resN + ' residential not posted — open each one\\'s 📢 and pick only the trades you need prices on' : '')")
rep("(!!fail.length || !!low10) && !done); jobs(true); });",
    "(!!fail.length || !!low10 || !!resN) && !done); jobs(true); });")

# 4. 🏗 Bid portal tab: the 🔔 notice (admins / the office)
rep("  fbar.setAttribute('data-jobfilt', '1');\n",
    "  fbar.setAttribute('data-jobfilt', '1');\n"
    "  try { if (W._gcResBids) W._gcResBids.paint(fbar, all, { admin: realAdmin() || isAdminish() }); } catch (e) { warn(e); }   /* patch RESBIDS: 🔔 residential leads on the public bid site */\n")

# 5. owner 12/16 (every lead): a person sets priority 10 → one pre-filled ✅ Approvals card for them (server: _lib/p10card.js) — never a post.
#    Asked AFTER the lead's new priority is saved to the cloud (the same one-shot save the click already makes), so nothing reads the old one.
rep("toast(ok ? '⭐ Priority ' + p : 'Could not save — try again'); if (ok) { HUB_SIG = ''; redraw(); try { var pushed = LEADS_NOW; later(function(){ if (typeof W._supaUpsertNow === 'function' && Array.isArray(pushed)) W._supaUpsertNow('leads', pushed); }, 300); } catch (e) {} }",
    "toast(ok ? '⭐ Priority ' + p : 'Could not save — try again'); if (ok) { HUB_SIG = ''; redraw(); try { var pushed = LEADS_NOW; later(function(){ var sv = null; if (typeof W._supaUpsertNow === 'function' && Array.isArray(pushed)) sv = W._supaUpsertNow('leads', pushed); if (p === 10) Promise.resolve(sv).then(null, function(){}).then(function(){ try { if (W._gcResBids && W._gcResBids.p10) W._gcResBids.p10(id); } catch (e) { warn(e); } }); }, 300); } catch (e) {} }   /* patch RESBIDS: the ⭐ P10 card, after the save */")
# 6. the card on ✅ Approvals: ✅ Post it / ✏️ Edit / ✖ Don't post, the pre-filled fields, urgent when due within 48 h
rep("      edit: d.canPost && d.mode !== 'addendum' ? review : null, open: null, doc: { l: '✕ Not for portal', f: function(){ return rdyAct('ready.dismiss', d); } } };\n  });",
    "      edit: d.canPost && d.mode !== 'addendum' ? review : null, open: null, doc: { l: '✕ Not for portal', f: function(){ return rdyAct('ready.dismiss', d); } } };\n  }).map(function(row, i){ try { var d = arr(RDY.v)[i]; return d && d.kind === 'p10' && W._gcResBids && W._gcResBids.cardRow ? W._gcResBids.cardRow(d, row) : row; } catch (e) { return row; } });   /* patch RESBIDS: ⭐ P10 card */")

open(path, 'w', encoding='utf-8').write(src)
print('patched')
