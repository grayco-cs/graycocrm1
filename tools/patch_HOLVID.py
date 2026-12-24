#!/usr/bin/env python3
"""patch HOLVID (owner 12/23: "short videos animating our designs") — the Approvals card of a post with a short video plays it (tap ▶), so
whoever approves sees what will be posted. After patch HOLCARD. Idempotent."""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(path, encoding='utf-8', newline='').read()
if 'patch HOLVID' in t: print('HOLVID: already patched'); sys.exit(0)
A = "function postPic(x){ var u = s((x.meta || {}).image); return "
assert t.count(A) == 1, t.count(A)
B = "function postPic(x){ var u = s((x.meta || {}).image), v = s((x.meta || {}).video);\n  if (isPost(x) && /^https:\\/\\/crm\\.grayco-cs\\.com\\/img\\/[\\w\\/-]+\\.mp4$/.test(v)) return '<video class=\"_ap2Pic\" controls muted loop playsinline preload=\"none\" aria-label=\"The video of this post\" poster=\"' + esc(u) + '\" src=\"' + esc(v) + '\" style=\"display:block;width:100%;max-width:300px;max-height:375px;object-fit:contain;border-radius:10px;margin:8px auto 0;background:#f1f5f9\"></video>';   /* patch HOLVID */\n  return "
open(path, 'w', encoding='utf-8', newline='').write(t.replace(A, B)); print('HOLVID: patched')
