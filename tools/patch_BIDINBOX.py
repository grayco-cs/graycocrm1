#!/usr/bin/env python3
"""patch BIDINBOX (owner 12/28): the project opens with one tap from every place where a bid message is read in the CRM — ❓ Bid questions, the Bid groups
on 💬 Messages, a job's thread, 🔔 For you. index.html gets tools/bidinbox_block.js word for word after its last script; the four lines that name the
project become a button (tools/msgroute_block.html and tools/msgclear_block.js carry the same lines). Idempotent. usage: python3 tools/patch_BIDINBOX.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BQ = ("<b>' + esc(j.title || q.jobId) + (q.num ? ' · Q' + q.num : '') + '</b>",
      "<button type=\"button\" class=\"gcbproj-l\" data-bidproj=\"' + esc(q.jobId) + '\" data-bk=\"question\" data-bid=\"' + esc(q.id) + '\" data-bt=\"' + esc(q.body) + '\">' + esc(j.title || q.jobId) + (q.num ? ' · Q' + q.num : '') + ' ›</button>")
GRP = ("Bid: ' + esc(x.title || 'bid job') + ' <span",
       "Bid: <button type=\"button\" class=\"gcbproj-l\" data-bidproj=\"' + esc(x.jobId) + '\"' + grpRef(items) + '>' + esc(x.title || 'bid job') + ' ›</button> <span")
GFN = ("function groupsHtml(){\n",
       "/* patch BIDINBOX: the project's name opens it with the newest message in view */\nfunction grpRef(l){ var m = l[l.length - 1] || {}, f = m.sf || {}; return ' data-bk=\"' + esc(f.kind) + '\" data-bid=\"' + esc(f.id) + '\" data-bc=\"' + esc(f.company) + '\" data-bt=\"' + esc(s(m.text).slice(0, 600)) + '\"'; }\nfunction groupsHtml(){\n")
BAR = ("  if (!h && !b) return '';\n  return '<div class=\"gcmr-bar\"",
       "  var pj = ''; try { pj = ctx !== 'bid' && W._gcBidProj ? W._gcBidProj.chip(m) : ''; } catch (e) {}   /* patch BIDINBOX: the project it is about, one tap */\n  if (!h && !b && !pj) return '';\n  h = pj + h;\n  return '<div class=\"gcmr-bar\"")
FYI = ("' · tap to open the thread') + '</span></span></button>'\n",
       "' · tap to open the thread') + '</span></span></button>'\n    + (W._gcBidProj && W._gcBidProj.chip(m) ? '<div class=\"gcbproj-fy\" style=\"padding:0 10px 0 41px\">' + W._gcBidProj.chip(m) + '</div>' : '')   /* patch BIDINBOX */\n")
def swap(t, pairs, f):
    n = 0
    for a, b in pairs:
        if b in t: continue
        if t.count(a) != 1: sys.exit('BIDINBOX: %s: expected one place, found %d: %s' % (f, t.count(a), a[:70]))
        t = t.replace(a, b); n += 1
    return t, n
def save(p, t): open(p + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.tmp', p)
P = os.path.join(R, 'index.html'); t = open(P, encoding='utf-8', newline='').read()
t, n = swap(t, [BQ, GRP, GFN, BAR, FYI], 'index.html')
B = open(os.path.join(R, 'tools/bidinbox_block.js'), encoding='utf-8').read().rstrip('\n'); A, Z = '<script id="gc-patch-bidproj">', '</script>'
if B not in t:
    n += 1
    if A in t: i = t.index(A); t = t[:i] + B + t[t.index(Z, i) + len(Z):]
    else: i = t.rindex(Z) + len(Z); t = t[:i] + '\n' + B + t[i:]
if n: save(P, t)
print('index.html: ' + ('patched BIDINBOX (%d places)' % n if n else 'already patched'))
for f, pairs in (('tools/msgroute_block.html', [GRP, GFN, BAR]), ('tools/msgclear_block.js', [FYI])):
    p = os.path.join(R, f)
    if os.path.exists(p):
        x, k = swap(open(p, encoding='utf-8', newline='').read(), pairs, f)
        if k: save(p, x)
        print(f + ': ' + ('patched' if k else 'already patched'))
