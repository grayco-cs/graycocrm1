#!/usr/bin/env python3
"""Idempotent patch QUIETTEXT (owner 12/11): "We don't need to be texted job is won, we know. Don't over text us."

LIVE: a PM got "GrayCo: <job> won — no sub picked yet for: Scope of work …" again and again (live text log: 13:30, 14:01, 15:40,
21:10 for one job). Root cause: the once-memory (p.awardSubNotes 'nosel:<trade>') lives on the job record. AWARDSUB's sweep runs
on EVERY staff device that sees the job won; each device decides from its own copy of the job, and a job is saved whole (last
writer wins): a device with an older copy (no awardSubNotes yet, or a save that wiped them) did not see the memory and sent the
notice again; the server had no de-duplication (only 1 per minute per thread -> "(+2 more)"). "Scope of work" / "Other work"
(generic estimate sections) counted as trades.

  * AWARDSUB (this page): the "won / is active — no sub picked yet" notice goes as kind 'jobstatus' (server default: 🔔 Bell
    only — one in-CRM item per person + job, however many devices ask); generic scopes ("Scope of work", "Other work",
    "General", "Labor", "Materials" …) are never a missing trade (tools/quiettext_core.js isGenericScope).
  * ⚙ Admin settings → 📱 Texts & e-mails (tools/quiettext_tail.js; step B — was 📱 Staff texts): every automated text and
    e-mail by audience (employees / subs & suppliers / customers), Text / E-mail / Bell only / Off / As today per kind, required
    kinds locked with the reason, per-audience limits, the staff daily digest; office view leaves it out (OFFICE_CUT_SECS); the
    server checks admin (appr-away op stafftexts). Rerunning this script on a patched page refreshes that block.
  * My 🔔 items (from the 🏖 Away state call the page already makes) show as To-Do lines.
Server (not this script): netlify/functions/_lib/stafftext.js (kinds, modes, bell, guard), _lib/smsalert.js (mode + guard in
notify() / staffDirect()), appr-away.js (notify mode, op stafftexts, state.bell). Tests: tools/tests/test_QUIETTEXT.mjs.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_QUIETTEXT__'


def rd(n):
    return open(os.path.join(HERE, n), encoding='utf-8').read().rstrip('\n')


if MARK in src:
    # step B (owner 12/11 "texts and e-mails"): already patched -> bring the core + panel block up to date (idempotent)
    OPEN = '<script id="gc-patch-quiettext">\n'
    a = src.index(OPEN); b = src.index('</script>', a)
    want = OPEN + '/* ' + MARK + ' */\n' + rd('quiettext_core.js') + '\n' + rd('quiettext_tail.js') + '\n'
    if src[a:b] == want:
        print('already patched'); sys.exit(0)
    assert '</script' not in want[len(OPEN):].lower()
    src = src[:a] + want + src[b:]
    open(path, 'w', encoding='utf-8').write(src)
    print('updated QUIETTEXT block'); sys.exit(0)


def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:100], s.count(old))
    return s.replace(old, new)


CORE = rd('quiettext_core.js')
TAIL = rd('quiettext_tail.js')
for x in (CORE, TAIL):
    assert '</script' not in x.lower()

# 0. the pure rules + the 📱 Staff texts panel, before the DUPFIX core (AWARDSUB reads window._gcQuietTextCore at run time)
A0 = '<script id="gc-patch-dupfix-core">'
src = once(src, A0, '<script id="gc-patch-quiettext">\n/* ' + MARK + ' */\n' + CORE + '\n' + TAIL + '\n</script>\n' + A0)

# 1. AWARDSUB: generic scopes are never a trade
src = once(src, "var NOT_TRADE = /^(general|sub|subs|travel|misc|other)$/i;\n",
           "var NOT_TRADE = /^(general|sub|subs|travel|misc|other)$/i;\n"
           "/* patch QUIETTEXT: \"Scope of work\", \"Other work\", \"General\" … are generic scopes, never a missing trade */\n"
           "function QTGEN(t){ try { return W._gcQuietTextCore ? W._gcQuietTextCore.isGenericScope(t) : NOT_TRADE.test(s(t)); } catch (e) { return false; } }\n")
src = once(src, "s(j.trades).split(/\\s*[,;]\\s*/).forEach(function(t){ if (s(t)) out[tkey(t)] = s(t); });",
           "s(j.trades).split(/\\s*[,;]\\s*/).forEach(function(t){ if (s(t) && !QTGEN(t)) out[tkey(t)] = s(t); });   /* patch QUIETTEXT */")
src = once(src, "var t = lineTrade(l), k = tkey(t); if (!k || seen[k]) return;",
           "var t = lineTrade(l), k = tkey(t); if (!k || seen[k] || QTGEN(t)) return;   /* patch QUIETTEXT */")
src = once(src, "  var notes = (p && p.awardSubNotes) || {}; keys = keys.filter(function(k){ return !notes['nosel:' + k]; }); if (!keys.length) return Promise.resolve(false);",
           "  var notes = (p && p.awardSubNotes) || {}; keys = keys.filter(function(k){ return !notes['nosel:' + k] && !QTGEN(k); }); if (!keys.length) return Promise.resolve(false);   /* patch QUIETTEXT: never a generic scope */")

# 2. AWARDSUB: the "won / is active — no sub picked yet" notice is a job-status notice (server: 🔔 Bell only by default, one per job)
src = once(src, "function notifyPm(p, title, body){\n", "function notifyPm(p, title, body, kind){   /* patch QUIETTEXT: kind ('jobstatus' → the server's 📱 Staff texts mode) */\n")
src = once(src, "W._gcNotify(pm, { kind: 'job', link: '#projects', title: title, body: body || '' })",
           "W._gcNotify(pm, { kind: kind || 'job', link: '#projects', title: title, body: body || '' })")
src = once(src, "body: 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.' }; notifyPm(p, n.title, n.body); }",
           "body: 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.' }; notifyPm(p, n.title, n.body, 'jobstatus'); }")

# 3. the office's view of ⚙ Admin leaves 📱 Staff texts out (Owners / admins only)
src = once(src, "var OFFICE_CUT_SECS = { security: 1, notifyroute: 1, payopts: 1 };",
           "var OFFICE_CUT_SECS = { security: 1, notifyroute: 1, payopts: 1, stafftexts: 1 };   /* patch QUIETTEXT */")

open(path, 'w', encoding='utf-8').write(src)
print('patched QUIETTEXT')
