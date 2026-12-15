#!/usr/bin/env python3
"""Idempotent patch HOMETILES (owner 12/14, admin on an iPhone, GrayCo Field 🏠 Home — after patch ESTANY took 📤 Send estimate off):
  "Already have a leads button don't need that one and move the todo button to where the send estimate button is and then swap that
   spot with the all systems button"
  1. The two big cards on top of the admin Home (patch FIELDSIMPLE / STALEAPP: "☑ To-dos — N due now" · "🧲 Leads — N open") are gone
     for the admin (by role — realAdmin(), never a name), with Drive mode off and on (Drive mode keeps 🧭 / 📞 / 🎤 / ✅ and 🗺 Route).
     The 📥 Leads tile in the grid stays. Drive mode for anyone else is unchanged.
  2. The grid (patch PMFIELD's role tiles): ☑ To-dos goes where 📤 Send estimate was, then swaps with ▦ All systems — so ☑ To-dos sits
     where All systems was and All systems sits where Send estimate was:
       before: Leads · Speak · All systems · Add job · To-dos · (Daily log · Send estimate)
       after:  Leads · Speak · To-dos · Add job · (Daily log) · All systems
     The admin's ☑ To-dos tile carries the card's count as its small words ("N due now", else "Big list") — the same count
     (window._gcFsTodoDue, patch FIELDSIMPLE's tdCounts) — and its tap is the card's (the phone to-do list).
  No schedule block is touched. tools/fieldsimple.js gets the same edits where its words match.
Usage: python3 tools/patch_HOMETILES.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_HOMETILES__'
if MARK in t:
    print('HOMETILES: already patched'); sys.exit(0)
assert '<script id="gc-patch-estany">' in t, 'HOMETILES needs patch ESTANY first'

PAIRS = []
def once(old, new, n=1):
    global t
    c = t.count(old); assert c == n, ('HOMETILES anchor', c, old[:140]); t = t.replace(old, new); PAIRS.append((old, new))

# 1. the grid order (patch PMFIELD extrasOf)
once("if (a === 'admin') L = ['leads', 'speak', 'systems', 'addjob', 'todo']   /* BIDTILE2: 🏗 Bid portal is the big tile */   /* SPEAKTILE: 🎤 Speak where 👁 View as… was (View as… is in 💎) */.concat(alsoPm() ? ['log'] : []);",
     "if (a === 'admin') L = ['leads', 'speak', 'todo', 'addjob']   /* BIDTILE2: 🏗 Bid portal is the big tile */   /* SPEAKTILE: 🎤 Speak where 👁 View as… was (View as… is in 💎) */.concat(alsoPm() ? ['log'] : []).concat(['systems']);   /* patch HOMETILES (__GC_PATCH_HOMETILES__, owner 12/14): ☑ To-dos where ▦ All systems was, All systems where 📤 Send estimate was */")
# 1b. the admin's ☑ To-dos tile: the card's count as its small words
once("h += '<div class=\"gc-ra-q gc-pmf-x\" data-app=\"' + a + '\" data-n=\"' + (extra.length + (papers ? 3 : 0)) + '\">' + extra.map(function(id){ return k.tileHtml(id, 'gc-ra-qb'); }).join('') +",
     "h += '<div class=\"gc-ra-q gc-pmf-x\" data-app=\"' + a + '\" data-n=\"' + (extra.length + (papers ? 3 : 0)) + '\">' + extra.map(function(id){ if (id === 'todo' && a === 'admin' && typeof W._gcFsTodoDue === 'function') { var tdn = 0; try { tdn = +W._gcFsTodoDue() || 0; } catch (e) {} return '<button type=\"button\" class=\"gc-ra-qb\" data-ra-a=\"todo\" data-ht-todo=\"1\"><span class=\"e\">☑</span><span class=\"l\">To-dos</span><small class=\"gc-ra-sub\">' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button>'; }   /* patch HOMETILES: the old top card's count */ return k.tileHtml(id, 'gc-ra-qb'); }).join('') +")

# 2. the top cards (patch FIELDSIMPLE / STALEAPP)
once("function offHtml(){ var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0; return '<div class=\"g g2\">",
     "W._gcFsTodoDue = function(){ var tc = tdCountsM(); return tc ? (tc.over || 0) + (tc.today || 0) : 0; };   /* patch HOMETILES: the ☑ To-dos tile's count */\n"
     "function offHtml(){ if (realAdmin()) return '';   /* patch HOMETILES (owner 12/14): no big ☑ To-dos / 🧲 Leads cards on the admin Home — ☑ To-dos is a tile, 📥 Leads is a tile */\n"
     "  var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0; return '<div class=\"g g2\">")
once("    '<div class=\"g g2\"><button type=\"button\" data-fs-dr=\"todo\">☑ To-dos<small>' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button><button type=\"button\" data-fs-dr=\"leads\">🧲 Leads<small>' + ldn + ' open</small></button>' + (W._gcDriveMode ? W._gcDriveMode.routeTile() : '') + '</div>';",
     "    (realAdmin() ? (W._gcDriveMode && W._gcDriveMode.routeTile() ? '<div class=\"g g2\">' + W._gcDriveMode.routeTile() + '</div>' : '')   /* patch HOMETILES: the admin's ☑ / 🧲 are tiles below */\n"
     "      : '<div class=\"g g2\"><button type=\"button\" data-fs-dr=\"todo\">☑ To-dos<small>' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button><button type=\"button\" data-fs-dr=\"leads\">🧲 Leads<small>' + ldn + ' open</small></button>' + (W._gcDriveMode ? W._gcDriveMode.routeTile() : '') + '</div>');")
open(p, 'w', encoding='utf-8').write(t)

for f in ('fieldsimple.js',):
    fp = os.path.join(ROOT, 'tools', f)
    if not os.path.exists(fp): continue
    c0 = c = open(fp, encoding='utf-8').read()
    for old, new in PAIRS:
        if old in c and new not in c: c = c.replace(old, new)
    if c != c0: open(fp, 'w', encoding='utf-8').write(c); print('HOMETILES: tools/' + f + ' updated')
print('HOMETILES: patched')
