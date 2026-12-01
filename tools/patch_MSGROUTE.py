#!/usr/bin/env python3
"""Idempotent patch MSGROUTE: 💬 Messages — ➡ Send to… and ↩ Reply on every message card; bid-site messages filed by bid job.

Owner 12/1: "these messages need to be able for admin to send them to the correct PM, estimator, office, whoever" and
"I also need to be able to answer these messages from the messages button".
1. ➡ Send to… (admins and the office, by role): a person (grouped by role, the job's PM / estimator first) + a note →
   netlify/functions/msg-route.js op route (their 🔔 For you, To-Do, push / text / e-mail by their own settings); the card shows
   "📍 With <name>" and every "➡ Sent to … by … at …".
2. ↩ Reply: answers where the message came from (bid Q&A privately / to all bidders, plan request reply / ✅ Mark sent, a sub's
   thread, a CUSTOMER text / e-mail → ✅ Approvals only, a team message → a reply that @tags the writer). op reply.
3. 🏗 Bid: <title> threads under 📥 Unsorted: a message naming a bid job is grouped there at read time (nothing stored changes).
tools/msgroute_block.html becomes a script right after SUBFLOW; one hook in the job thread's message bubble.
Usage: python3 tools/patch_MSGROUTE.py [index.html]
"""
import os, sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_MSGROUTE__' in src:
    print('already patched'); sys.exit(0)

def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:90], s.count(old))
    return s.replace(old, new)

BLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'msgroute_block.html'), encoding='utf-8').read().rstrip('\n')
END_SUBFLOW = "try { console.log('[GC] ↩ Reply to the sub from the job thread (patch SUBFLOW): _gcSubflow'); } catch (e) {}\n})(window, document);\n</script>"
src = once(src, END_SUBFLOW, END_SUBFLOW + '\n' + BLOCK)

# the job thread: each message bubble gets the ➡ Send to… / ↩ Reply bar
src = once(src, "+(window._gcSubflow&&!mine?window._gcSubflow.btn(m,pid):'')+'</div>';   /* SUBFLOW: ↩ Reply to the sub */",
  "+(window._gcSubflow&&!mine?window._gcSubflow.btn(m,pid):'')+(window._gcMsgRoute?window._gcMsgRoute.bar(m,pid,'thread'):'')+'</div>';   /* SUBFLOW: ↩ Reply to the sub · MSGROUTE: ➡ Send to… / ↩ Reply */")

# ✅ Approvals: the name of a reply from 💬 Messages to a customer
src = once(src, "weekly_update: 'Weekly update', receipt: 'Payment receipt', review_request: 'Review request', maintenance: 'Maintenance tips' };",
  "weekly_update: 'Weekly update', receipt: 'Payment receipt', review_request: 'Review request', maintenance: 'Maintenance tips', msg_reply: '↩ Reply from 💬 Messages' };   /* patch MSGROUTE */")

open(path, 'w', encoding='utf-8').write(src)
print('patched', path)
