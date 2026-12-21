#!/usr/bin/env python3
"""Idempotent patch PMPOSTALL: PMs and APMs post on every job; APMs and supers see no customer money, no customer portal,
only documents without pricing (portal questions still reach them in 💬 Messages, where they reply).

  Owner 12/21: "I want PMs to be able to post on every job; APMs and supers don't see any money things with these jobs."
  + "they can see sub bids and sub signed contracts but not final bids numbers etc."
  + "APMs don't have to be assigned to a job officially to add info or help run the project."
  + "APMs and supers don't see or edit any customer portal info and they only have access to the documents without pricing on them."
  + "APMs and supers can see questions, comments etc from the portal in their messages and they can reply from messages, but they
     can't click the portal or anything to see the message."
  By ROLE, never a name. The page block is tools/pmpostall.js word for word (appended once, <script id="gc-patch-pmpostall">).
  In-place edits (each anchor exactly once, else nothing is written), also in the tools/*.js copies:
    - FIELDPORTAL perms(): the customer portal button and the 💰 money tile / summary need !window._gcNoCustMoney() (APM / super);
    - FIELDPORTAL canProfit(): a PM-type role keeps the profit only when not an APM / super;
    - SUPERPORTAL canTab(): no 👤 Customer portals tab for an APM / super (can() stays: it also gives the super his 🔧 Sub portal;
      the customer button goes by FIELDPORTAL perms().cust).
Usage: python3 tools/patch_PMPOSTALL.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TAG = '/*PMPOSTALL*/'
NC = "!(W._gcNoCustMoney && W._gcNoCustMoney())"

PERMS_A = "  return { cust: all || pm || sp, sub: all || pm || sp, photos: mine, msg: mine, money: mine && (all || !superRole()) };   /*SUPERNOMONEY*/"
PERMS_B = "  return { cust: all || ((pm || sp) && " + NC + "), sub: all || pm || sp, photos: mine, msg: mine, money: mine && (all || (!superRole() && " + NC + ")) };   /*SUPERNOMONEY*/ " + TAG
PERMS_FA = "  return { cust: all || pm, sub: all || pm, photos: mine, msg: mine, money: mine && (all || !superRole()) };   /*SUPERNOMONEY*/"
PERMS_FB = "  return { cust: all || (pm && " + NC + "), sub: all || pm, photos: mine, msg: mine, money: mine && (all || (!superRole() && " + NC + ")) };   /*SUPERNOMONEY*/ " + TAG
PROF_A = "try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {} return own(p) && pmRole(); }"
PROF_B = "try { if (typeof W._gcCanSeeMoney === 'function' && W._gcCanSeeMoney()) return true; } catch (e) {} return own(p) && pmRole() && " + NC + "; } " + TAG
TAB_A = "function canTab(){ return seesAll() || isPm() || isSuper(); }"
TAB_B = "function canTab(){ return seesAll() || ((isPm() || isSuper()) && " + NC + "); }   " + TAG

def edit(src, pairs, label):
    if TAG in src:
        return src, False
    for a, b in pairs:
        n = src.count(a)
        assert n == 1, ('anchor count != 1', label, a[:60], n)
    for a, b in pairs:
        src = src.replace(a, b)
    return src, True

def main():
    blk = open(os.path.join(HERE, 'pmpostall.js'), encoding='utf-8').read()
    src = open(path, encoding='utf-8').read()
    if '<script id="gc-patch-pmpostall">' in src and TAG in src:
        print('already patched (PMPOSTALL)')
        return
    src, _ = edit(src, [(PERMS_A, PERMS_B), (PROF_A, PROF_B), (TAB_A, TAB_B)], 'index.html')
    if '<script id="gc-patch-pmpostall">' not in src:
        src = src.rstrip('\n') + '\n<script id="gc-patch-pmpostall">\n' + blk.rstrip('\n') + '\n</script><!-- /PMPOSTALL -->\n'
    open(path, 'w', encoding='utf-8').write(src)
    if os.path.abspath(path) == os.path.abspath(os.path.join(ROOT, 'index.html')):
        for f, pairs in (('fieldportal.js', [(PERMS_FA, PERMS_FB), (PROF_A, PROF_B)]), ('superportal.js', [(TAB_A, TAB_B)])):
            fp = os.path.join(HERE, f); t = open(fp, encoding='utf-8').read()
            t2, ch = edit(t, pairs, f)
            if ch: open(fp, 'w', encoding='utf-8').write(t2)
    print('patched (PMPOSTALL)')

main()
