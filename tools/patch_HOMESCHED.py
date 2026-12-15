#!/usr/bin/env python3
"""patch HOMESCHED (owner 12/14, the admin on his iPhone, GrayCo Field 🏠 Home): "I as admin should be able to see full companies daily
schedule so all my pms my jobs going on etc. My schedule should be dates I need to watch if I have start and end dates in jobs etc …
when I click over to company I should see everyone and where it says me I should be able to edit that and see all admins and pms same
estimators view of schedule".
  index.html (patch PMFIELD, the admin's Home schedule card of patch HOMEDUP v2)
    🏢 Company   every actual WORK item of today / tomorrow, whoever made it (owner 12/15: no one's appointments), a several-day entry on
                 each day it runs (the cause of other PMs' missing work), each row labelled with the person (+ the job's PM), and
                 🏗 Jobs going on today (open jobs whose start..end covers today: "<PM> · day N of M")
    👤 Mine      my items + 📌 Dates to watch (next 14 days): ▶ Starts / 🏁 Ends of my jobs, ⚠ past end date, bid dates, inspections
    "👤 Me"      the active admins, PMs, APMs and estimators (by role); a pick = that person's work schedule + dates (appointments only
                 for me); remembered on this device
  The code lives in tools/homesched_block.js (inserted after the HOMEDUP-HOME block). Idempotent."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
block = open(os.path.join(HERE, 'homesched_block.js'), encoding='utf-8').read().rstrip('\n')

def edit(rel, pairs):
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark in pairs:
        if mark in out: continue
        assert out.count(a) == 1, 'HOMESCHED anchor %r in %s: %d' % (a[:70], rel, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0

def refresh_block(rel):
    """the block between /*HOMESCHED{*/ and /*}HOMESCHED*/ always equals tools/homesched_block.js"""
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read()
    a = src.find('/*HOMESCHED{*/'); b = src.find('/*}HOMESCHED*/')
    if a < 0 or b < 0: return 0
    b += len('/*}HOMESCHED*/')
    if src[a:b] == block: return 0
    open(p, 'w', encoding='utf-8').write(src[:a] + block + src[b:]); return 1

n = 0
n += edit('index.html', [
  # the block itself, after the HOMEDUP-HOME block
  ("/*}HOMEDUP-HOME*/\nfunction dashHtml(a, h0){\n",
   "/*}HOMEDUP-HOME*/\n" + block + "\nfunction dashHtml(a, h0){\n", '/*HOMESCHED{*/'),
  # 🏢 Company = everything for everyone (the remembered pick first applied before the list is built)
  ("  var H = W._gcHomeDup, v = HDV.v;\n  if (!H) return itemsOn(t, b, false);\n  var L;\n  if (v === 'co') L = H.fold(itemsOn(t, b, all)).filter(H.companyRow);\n",
   "  hsFirst(); var H = W._gcHomeDup, v = HDV.v;   /* patch HOMESCHED: the pick remembered on this device */\n  if (!H) return itemsOn(t, b, false);\n  var L;\n"
   "  if (v === 'co' || v === 'all') L = hsWork(t, b, '');   /* patch HOMESCHED (owner 12/14-15): 🏢 Company = everyone's WORK (no appointments), a several-day entry on each day */\n"
   "  else if (/^p:/.test(v)) L = hsWork(t, b, v.slice(2));   /* patch HOMESCHED: one person's work schedule */\n",
   "patch HOMESCHED (owner 12/14-15): 🏢 Company"),
  # the toggle / the select → the view (Mine = the person picked; a pick is remembered)
  ("function hdSet(v){\n  HDV.v = v || 'me'; TW.ex.mine = false;\n",
   "function hdSet(v){\n  HDV.v = hsView(v); TW.ex.mine = false; HS.ex = { w: false, j: false };   /* patch HOMESCHED */\n", 'HDV.v = hsView(v);'),
  ("  var tmp = D.createElement('div'); tmp.innerHTML = hdCard(); box.replaceWith(tmp.firstChild);\n}\nfunction hdAddBtns(){",
   "  var tmp = D.createElement('div'); tmp.innerHTML = hsCard(); box.replaceWith(tmp.firstChild);   /* patch HOMESCHED */\n}\nfunction hdAddBtns(){", 'tmp.innerHTML = hsCard();'),
  ("  if (adm) { if (W._gcHomeDup) { hdTwo(t, all); h += hdCard(); }",
   "  if (adm) { if (W._gcHomeDup) { hdTwo(t, all); h += hsCard(); /* patch HOMESCHED */ }", 'h += hsCard();'),
  # the row's person label on 🏢 Company
  ("function whoOf(x){ return s(x.vendor || x.sub || x.subName || x.assignee || x.who); }",
   "function whoOf(x){ return s(x._hsWho || x.vendor || x.sub || x.subName || x.assignee || x.who); }   /* patch HOMESCHED: _hsWho = the person (+ PM) on 🏢 Company */",
   'x._hsWho || x.vendor'),
])
n += refresh_block('index.html')
print('patched %d file(s)' % n if n else 'already patched')
