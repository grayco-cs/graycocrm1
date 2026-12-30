#!/usr/bin/env python3
# patch INVHELD: an invoice sent before customer messages start is held, not sent. The page took the "ok" as sent and marked it Sent; now it stays a draft and says why.
import sys, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / 'netlify/functions/_lib/invsend.js'; t = p.read_text(encoding='utf-8')
if 'patch INVHELD' in t: print('already patched'); sys.exit(0)
def once(old, new):
    global t
    if t.count(old) != 1: sys.exit('not found once: ' + old[:80])
    t = t.replace(old, new)
once("function say(o, name){", """/* patch INVHELD: held before the start = nothing went and nothing will by itself: never "sent" on the page (it goes back to what it was, with the reason) */
function heldNo(o, id, cid, name){ return Object.assign({}, o, { ok: false, failed: true, id: cid, invoiceId: id, why: 'messages to customers start ' + NC().LABEL + '. Press Send again then', error: say(o, name), say: say(o, name) }); }
function say(o, name){""")
once("  if (went) { const o = await settle(D, s(went.id)); if (o.waits)", "  if (went) { const o = await settle(D, s(went.id)); if (o.held && !NC().started()) { await dropCopy(D, id, em); return out(200, heldNo(o, id, s(went.id), name)); } if (o.waits)")
once("  if (o.waits) { await dropCopy(D, id, em); return out(200, Object.assign({}, o, { ok: false, id: cid,", "  if (o.held && !NC().started()) { await dropCopy(D, id, em); return out(200, heldNo(o, id, cid, name)); }\n  if (o.waits) { await dropCopy(D, id, em); return out(200, Object.assign({}, o, { ok: false, id: cid,")
p.write_text(t, encoding='utf-8'); print('patched')
