#!/usr/bin/env python3
"""Idempotent patch SPAM2 (index.html) — owner 12/8 ("We shouldn't see these leads ever, you should be screening these leads so we
don't see them"; a website "Free estimate" that was a $49.99-a-month website offer):
  1. the CRM page's sales-pitch rules (RULES-BEGIN … RULES-END) are refreshed VERBATIM from netlify/functions/_lib/salesguard.js
     (the SPAM2 solicitation rules: monthly price offers, "reply YES", website companies, "we'll build it", loans / card rates,
     guest posts, domain / listing renewals, leads for sale, a job seeker …) — the lead drawer's "🧹 Looks like a sales pitch" chip
     and the page's own checks use the same words as the server;
  2. Leads → 🧹 Sales & spam shows a COUNT of what was screened out (sales pitches, job seekers — kept, never deleted) and, folded
     away, the newest 60 with the reason and "✅ Actually a lead" (the normal new-lead flow and alerts then). Nobody is told about
     a screened item; the Leads chip is unchanged.
  3. the CRM page's own copy of a screened lead: after each Lead Inbox load (once, admin / office desks, never on a stale copy), a CRM
     lead whose Lead Inbox item the Sales & spam filter took (incl. the 12/8 backfill) is archived the way "✕ Not a lead" does it
     (tools/spam2_ld2.js — reason kept, _fe-stamped, never deleted, saved through the Leads hub's patchLead); "Actually a lead" puts
     it back. No new timers.
Every anchor must occur exactly once; a re-run prints "already patched".
Usage: python3 tools/patch_SPAM2.py [index.html]
"""
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
HERE = os.path.dirname(os.path.abspath(__file__))
lib = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'salesguard.js'), encoding='utf-8').read()
src = open(P, encoding='utf-8').read()
MARK = '/* patch SPAM2 */'

def blk(t):
    a, b = t.find('/* RULES-BEGIN'), t.find('/* RULES-END */')
    assert a >= 0 and b > a and t.count('/* RULES-BEGIN') == 1 and t.count('/* RULES-END */') == 1, 'rules block markers'
    return a, b + len('/* RULES-END */')

la, lb = blk(lib)
assert 'patch SPAM2' in lib[la:lb], 'salesguard.js has the SPAM2 rules'
assert '</script' not in lib[la:lb].lower()
changed = []
ia, ib = blk(src)
if src[ia:ib] != lib[la:lb]:
    src = src[:ia] + lib[la:lb] + src[ib:]; changed.append('rules')

EDITS = [
    ("  j('?list=1').then(function(o){\n    if (!o || !o.ok) { body.innerHTML",
     "  j('?list=1&screened=1').then(function(o){   " + MARK + "\n    if (!o || !o.ok) { body.innerHTML"),
    ("x = LIST && arr(LIST.held).concat(arr(LIST.subs)).filter(function(y){ return y.id === id; })[0];",
     "x = LIST && arr(LIST.held).concat(arr(LIST.subs), arr(LIST.screened)).filter(function(y){ return y.id === id; })[0];   " + MARK),
    ("+ (arr(o.done).length ? '<details style=\"margin-top:10px\"><summary style=\"cursor:pointer;color:#475569\">Recently handled (' + arr(o.done).length + ')</summary>' + arr(o.done).map(function(x){ return itemHtml(x, true); }).join('') + '</details>' : '');",
     "+ (arr(o.done).length ? '<details style=\"margin-top:10px\"><summary style=\"cursor:pointer;color:#475569\">Recently handled (' + arr(o.done).length + ')</summary>' + arr(o.done).map(function(x){ return itemHtml(x, true); }).join('') + '</details>' : '')\n"
     "      + ((+o.screenedN || 0) ? '<details style=\"margin-top:10px\" data-gcsb-scr=\"1\"><summary style=\"cursor:pointer;color:#475569\">🔒 Screened out: <b>' + (+o.screenedN) + '</b> (sales pitches / job seekers — kept with the reason, nobody was told)</summary>'   " + MARK + "\n"
     "        + arr(o.screened).map(function(x){ return itemHtml(x, false).replace('>✅ Not spam → make lead<', '>✅ Actually a lead<').replace('data-a=\"dismiss\">Dismiss (keep as spam)', 'data-a=\"dismiss\">Dismiss'); }).join('') + '</details>' : '');"),
]
# 3. the CRM page's own copy of a screened lead (owner: "We shouldn't see these leads ever"): after each Lead Inbox load, once, on an
#    admin / office desk — tools/spam2_ld2.js, placed in the Lead Inbox script (gc-patch-ld2) right before importItems
LD2 = open(os.path.join(HERE, 'spam2_ld2.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in LD2.lower() and LD2.count('window._gcSpam2 = ') == 1
EDITS += [
    ("function importItems(healing){\n", LD2 + "\nfunction importItems(healing){\n"),
    ("/* patch INBOXCHEAP */ var sig = S.items.map(function(x){ return x ? (x.id + ':' + x.status + ':' + (x.updatedAt || x.receivedAt || '')) : ''; }).join('|');",
     "/* patch INBOXCHEAP */ var sig = S.items.map(function(x){ return x ? (x.id + ':' + x.status + ':' + (x.updatedAt || x.receivedAt || '')) : ''; }).join('|');\n"
     "    S.screened = arr(j.screened); sig += '#' + S.screened.map(function(x){ return x.id; }).join('|');   " + MARK),
    ("    return hydrated().then(importItems).then(function(){ return readList('_setLeads'); });",
     "    return hydrated().then(importItems).then(spam2Sync).then(function(){ return readList('_setLeads'); });   " + MARK),
]
for old, new in EDITS:
    if src.count(new) == 1: continue
    assert src.count(old) == 1, ('anchor count', old[:70], src.count(old))
    src = src.replace(old, new); changed.append('ui')
if not changed:
    print('already patched'); sys.exit(0)
assert src.count(MARK) - lib[la:lb].count(MARK) - LD2.count(MARK) == 5, ('marker count', src.count(MARK))
open(P, 'w', encoding='utf-8').write(src)
print('patched', P, '(' + ', '.join(sorted(set(changed))) + ')')
