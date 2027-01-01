#!/usr/bin/env python3
"""patch BESTTIME (owner 12/28: "we want auto posting our ads still but we do have to approve all auto ads ... when we post marketing posts we need
the correct data when it's best to post for most impressions etc Google and Facebook data").
The page half: the closed row "Best times to post" on the Marketing front page (tools/besttime_block.js, word for word at the end of index.html),
where the time of a post comes from on its card and in the list, the time a new post starts with, and the words of the "Post by itself" switch.
Server half: netlify/functions/_lib/besttime.js. Run it again: "already patched"."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what):
    if b in t: return t
    if t.count(a) != 1: sys.exit('BESTTIME: anchor "%s" found %d times' % (what, t.count(a)))
    return t.replace(a, b)
CARD = ("whenL(t)) + '</b>' : 'Posts as soon as it is approved') + '</p>' +",
        "whenL(t)) + '</b>' + (s(p.time) ? '<span class=\"gcpc-h\">' + esc(p.time) + '</span>' : '') /* patch BESTTIME */ : 'Posts as soon as it is approved') + '</p>' +")
CSS = (".gcpc .gcpc-n b{color:#111827;font-weight:600}' +", ".gcpc .gcpc-n b{color:#111827;font-weight:600}.gcpc .gcpc-h{display:block;white-space:pre-line}' +")
HOME = ("return X.full() ? autoCard() + h : h; };", "return X.full() ? autoCard() + (W._gcBestTimes ? W._gcBestTimes.row() : '') /* patch BESTTIME */ + h : h; };")
FIND = [("  if (W._gcEstBring && W._gcEstBring.can && W._gcEstBring.can()) out.push(", "  if (W._gcBestTimes && W._gcBestTimes.can && W._gcBestTimes.can()) out.push({ kind: 'act', act: 'besttime', ic: '📣', t: 'Best times to post', d: 'When to post on Facebook, Instagram and Google, from our own numbers', where: '📣 Marketing' });   /* patch BESTTIME */\n  if (W._gcEstBring && W._gcEstBring.can && W._gcEstBring.can()) out.push("),
        ("mail: function(){ W._gcMyEmail.open(); } };", "mail: function(){ W._gcMyEmail.open(); }, besttime: function(){ W._gcBestTimes.open(); } };")]
n = 0
for f in ['index.html', 'tools/mkteither_block.js', 'tools/mktconn_block.js', 'tools/featsearch_block.js']:
    t = t0 = rd(f)
    if f == 'index.html' or 'featsearch' in f:
        for a, b in FIND: t = ed(t, a, b, f + ' search')
    if 'featsearch' in f:
        if t != t0: wr(f, t); n += 1; print('patched', f)
        continue
    if 'conn' not in f: t = ed(ed(t, CARD[0], CARD[1], f + ' card'), CSS[0], CSS[1], f + ' css')
    if 'either' not in f: t = ed(t, HOME[0], HOME[1], f + ' home')
    if f == 'index.html':
        t = ed(t, "var A = autoCfg(), slot = C.nextSlots(Date.now(), 1, A.times)[0];", "var A = autoCfg(), slot = C.nextSlots(Date.now(), 1, W._gcBestTimes ? W._gcBestTimes.slots(A.times, arr((cfg().autopilot || {}).times).length, MK.get('cfg', 'best')) /* patch BESTTIME */ : A.times)[0];", 'new post')
        t = ed(t, "esc(p.scheduleAt ? C.ctLabel(p.scheduleAt) : 'right after approval') + (links ?", "esc(p.scheduleAt ? C.ctLabel(p.scheduleAt) : 'right after approval') + (p.timeWhy && p.timeWhy.t && p.timeWhy.at === p.scheduleAt ? ' (' + esc(p.timeWhy.t) + ')' : '') /* patch BESTTIME */ + (links ?", 'list')
        t = ed(t, "On: ordinary posts and week plans go out by themselves a day after they are made. A post with a price, a customer\\'s words or a holiday still waits.", "On: an ordinary post a person made goes out by itself a day later. Posts the CRM makes by itself (daily, week plan, holidays), ads, and a post with a price or a customer\\'s words still wait.", 'switch words')
        block = '<script id="gc-patch-besttime">\n' + rd('tools/besttime_block.js').rstrip('\n') + '\n</script><!-- /BESTTIME -->'
        if '<script id="gc-patch-besttime">' in t:
            i = t.index('<script id="gc-patch-besttime">'); e = '</script><!-- /BESTTIME -->'; j = t.index(e, i) + len(e); t = t[:i] + block + t[j:]
        else:
            k = t.rindex('</script>'); k = t.index('\n', k); t = t[:k] + '\n' + block + t[k:]
    if t != t0: wr(f, t); n += 1; print('patched', f)
print('already patched' if not n else 'BESTTIME: %d files' % n)
