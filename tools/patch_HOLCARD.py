#!/usr/bin/env python3
"""patch HOLCARD (owner 12/23: "if we press approve it'll post for us") — a post for GrayCo's own pages looks like a post on ✅ Approvals: its
picture, its words, the pages it goes to and when it posts, instead of an e-mail that "sends now". Idempotent.
  python3 tools/patch_HOLCARD.py [index.html]      (the phone's compact card: tools/apprsmooth_block.js, tools/patch_APPRSMOOTH.py)"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if 'patch HOLCARD' in src:
    print('HOLCARD: already patched'); sys.exit(0)
def rep(old, new):
    global src
    assert src.count(old) == 1, (old[:80], src.count(old))
    src = src.replace(old, new)
rep("KIND.dup_review = 'Possible duplicate'; ICON.dup_review = '⧉';   /* patch NODUPES */",
    "KIND.dup_review = 'Possible duplicate'; ICON.dup_review = '⧉';   /* patch NODUPES */\n"
    "/* patch HOLCARD (owner 12/23): a post for our pages — its picture, and when it posts */\n"
    "KIND.social_post = 'Post for our pages'; KIND.soc_week = 'A week of posts for our pages'; ICON.social_post = ICON.soc_week = '📣';\n"
    "function isPost(x){ return !!x && /^(social_post|soc_week)$/.test(x.kind); }\n"
    "function postSay(x){ var t = Date.parse((x.meta || {}).postAt || ''); if (x.kind === 'soc_week') return 'Approve: each one posts on its day'; if (!(t > Date.now())) return 'Approve posts it within 15 minutes';\n"
    "  try { return 'Approve posts it ' + new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return 'Approve posts it on its day'; } }\n"
    "function postPic(x){ var u = s((x.meta || {}).image); return isPost(x) && /^https:\\/\\//.test(u) ? '<img class=\"_ap2Pic gc-as-keep\" loading=\"lazy\" alt=\"The picture of this post\" src=\"' + esc(u) + '\" style=\"display:block;width:100%;max-width:300px;max-height:300px;object-fit:contain;border-radius:10px;margin:8px auto 0;background:#f1f5f9\">' : ''; }\n"
    "window._gcPostSay = function(x){ return isPost(x) ? postSay(x) : ''; };")
rep("  if(x.title) return x.title;\n  return (KIND[x.kind]", "  if(x.title) return isPost(x) ? s(x.title).replace(/^\\u{1F4E3}\\s*/u, '') : x.title;\n  return (KIND[x.kind]")
rep("    (window._gcApprSay ? '<div style=\"font-size:13px;color:#0f172a;background:#f1f5f9;", "    postPic(x) +\n    (window._gcApprSay ? '<div style=\"font-size:13px;color:#0f172a;background:#f1f5f9;")
rep("'<span style=\"font-size:11px;color:#64748b\">' + (x.kind === 'dup_review' ?", "'<span style=\"font-size:11px;color:#64748b\">' + (isPost(x) ? postSay(x) : x.kind === 'dup_review' ?")
rep("  if (x.kind === 'dup_review') return 'Merge: the older one stays",
    "  if (/^(social_post|soc_week)$/.test(x.kind)) return (W._gcPostSay ? W._gcPostSay(x) : 'Approve posts it') + ' on ' + (s(x.to) || 'our pages') + '. Don’t approve: it never posts. No customer gets an e-mail or a text.';   /* patch HOLCARD */\n"
    "  if (x.kind === 'dup_review') return 'Merge: the older one stays")
open(path, 'w', encoding='utf-8').write(src)
print('HOLCARD: patched')
