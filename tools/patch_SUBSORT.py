#!/usr/bin/env python3
"""patch SUBSORT (owner 12/28: "priority 10 bid can invite matching subs but i have to approve that, i need to make sure my subs are better
grouped for that"): the block tools/subsort_block.js at the end of index.html (Approvals: the invite list of a priority 10 job; Subs page:
"Subs by trade" and "Sort your subs"), one new place on the Subs page above the list, and on the Bid portal tab the matching subs open that
list. The Bid portal part changes "gc-patch-bpready" in index.html and its word-for-word copy tools/bpready_block.js the same way (after
patch_BPREADY2.py). Idempotent: a second run says "already patched"; a changed tools/subsort_block.js is put in again."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'index.html')
BLOCK = open(os.path.join(HERE, 'subsort_block.js'), encoding='utf-8').read().rstrip('\n')
OPEN, SHUT = '<script id="gc-patch-subsort">\n', '\n</script>'
HOST_OLD = '/* patch SUGGESTINV: ⭐ Favorites only */,'
HOST_1 = HOST_OLD + 'window._gcSubSort?e.jsx("div",{"data-gcsort-host":"1",dangerouslySetInnerHTML:{__html:window._gcSubSort.bar()}}):null/* patch SUBSORT: subs by trade */,'   # the first build
GO = 'window._gcSubSort.go=function(id){var r=kn.find(function(z){return String(z.id)===String(id)});r&&_(r.id);return!!r}'   # "Open" = a tap on the name, also when a search hides the row
HOST_NEW = HOST_OLD + 'window._gcSubSort?(' + GO + ',e.jsx("div",{"data-gcsort-host":"1",dangerouslySetInnerHTML:{__html:window._gcSubSort.bar()}})):null/* patch SUBSORT: subs by trade */,'
BP = [
    ('"n matching subs: Invite", the switch for invites (admins).', '"n matching subs" → the invite list (admins, patch SUBSORT).'),
    ("var AUTO = {}, STOPPED = {}, SETV = null;", "var AUTO = {}, STOPPED = {};"),
    (", h = '', set = SETV !== null ? SETV : !!(bp().set && bp().set.inviteOnAuto);", ", h = '', inv = bp().inv || {};"),
    ("""  if (adm) J.filter(function(j){ return j.auto10 && j.auto10.match && !j.noPlans; }).slice(0, 5).forEach(function(j){ h += '<div class="ln" data-br-inv="' + esc(j.id) + '"><span><b>' + esc(j.title) + '</b><br>' + pl(j.auto10.match, 'matching sub') + '</span><button type="button" class="go" data-br-t="inv" data-job="' + esc(j.id) + '">Invite</button></div>'; });\n""",
     """  if (adm) J.filter(function(j){ return inv[j.id] && /^(open|no)$/.test(inv[j.id].s) && !j.noPlans; }).slice(0, 5).forEach(function(j){ h += '<div class="ln" data-br-inv="' + esc(j.id) + '"><span><b>' + esc(j.title) + '</b><br>' + pl(inv[j.id].fit || 0, 'matching sub') + ', nobody invited yet</span><button type="button" class="go" data-br-t="inv" data-job="' + esc(j.id) + '">See the list</button></div>'; });   /* patch SUBSORT */\n"""),
    ("""  if (adm && bp().set) h += '<div class="ln"><span>Invite matching subs when a priority 10 posts itself</span><button type="button" role="switch" aria-checked="' + set + '" class="' + (set ? 'go' : '') + '" data-br-t="set">' + (set ? 'On' : 'Off') + '</button></div>';\n""", ""),
    ("if (c) c.click(); return; } x.disabled = true;\n", "if (c) c.click(); return; } if (a === 'inv') return void (W._gcSubSort && W._gcSubSort.invites(id)); x.disabled = true;\n"),
    ("""return '🔒 Kept private'; }));
    if (a === 'inv') return void api({ op: 'ready.invite10', jobId: id }).then(end(function(j){ return pl(j.invited || 0, 'sub') + ' invited'; }));
    if (a === 'set') return void api({ op: 'ready.set', inviteOnAuto: !set }).then(function(j){ x.disabled = false; if (j.error) return toast(j.error, true); SETV = !!j.inviteOnAuto; tab(fbar, jobs); }); });""",
     """return '🔒 Kept private'; })); });"""),
]


def bpready(t, name):
    if BP[2][1] in t:
        return t
    for old, new in BP:
        assert t.count(old) == 1, ('anchor count != 1', name, old[:80], t.count(old))
        t = t.replace(old, new)
    return t


copy = os.path.join(HERE, 'bpready_block.js')
c0 = open(copy, encoding='utf-8').read()
c1 = bpready(c0, copy)
if c1 != c0:
    open(copy, 'w', encoding='utf-8').write(c1)
t0 = t = open(INDEX, encoding='utf-8').read()
t = bpready(t, INDEX)
if HOST_1 in t:
    t = t.replace(HOST_1, HOST_NEW)
if 'patch SUBSORT: subs by trade' not in t:
    assert t.count(HOST_OLD) == 1, ('anchor count != 1', HOST_OLD, t.count(HOST_OLD))
    t = t.replace(HOST_OLD, HOST_NEW)
assert '</script' not in BLOCK
if OPEN in t:
    i = t.index(OPEN) + len(OPEN)
    t = t[:i] + BLOCK + t[t.index(SHUT, i):]
else:
    t = t.rstrip('\n') + '\n' + OPEN + BLOCK + SHUT + '\n'
if t == t0 and c1 == c0:
    print('already patched')
else:
    open(INDEX, 'w', encoding='utf-8').write(t)
    print('patched')
