#!/usr/bin/env python3
# patch READYEMPTY (app watch, 1/1/2027): a PM who is the assigned estimator of a bid asks for "Ready to post" every two minutes; with none of
# his bids ready the server said 403 ("not allowed"). Now it is an empty list; he still gets only the bids he estimates, never the admins' page.
import sys
P = 'netlify/functions/bid-inbox.js'
t = open(P, encoding='utf-8').read()
OLD = "if (!drafts.length) return J(403, { error: 'Owners, executives, the office and estimators only.' }, C); }"
NEW = "if (!drafts.length) return J(200, { ok: true, drafts: [], bp: null }, C); }   /* patch READYEMPTY: nothing ready is an empty list, not a refusal */"
if NEW in t: print('READYEMPTY: already patched'); sys.exit(0)
if t.count(OLD) != 1: print('READYEMPTY: anchor not found once'); sys.exit(1)
open(P, 'w', encoding='utf-8').write(t.replace(OLD, NEW)); print('READYEMPTY: patched')
