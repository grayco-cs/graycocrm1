#!/usr/bin/env python3
"""patch CLOSEOUT2b — owner 12/17: "drafts automatic, a person sends, no approval".
  · 📨 Send on a draft supplier PO (Proposals → Supplier orders) e-mails the supplier NOW through the server
    (netlify/functions/popaper.js action 'send' → the portal's own approved-send path: po-send.js PDF + checks, data-entry mode,
    🔕, the mail guard; 7 PM–7 AM it waits in the quiet-hours queue for 7 AM). No ✅ Approvals card. The PO records who tapped.
    The row then says "✅ Sent to <supplier>". supplier_po cards already waiting in ✅ Approvals keep working as before.
Needs patch CLOSEOUT2 first. Idempotent: marker __GC_PATCH_CLOSEOUT2b__; prints "already patched" on rerun.
Usage: python3 tools/patch_CLOSEOUT2b.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_CLOSEOUT2b__'
if MARK in src:
    print('CLOSEOUT2b: already patched'); sys.exit(0)
if '__GC_PATCH_CLOSEOUT2__' not in src:
    print('CLOSEOUT2b: run tools/patch_CLOSEOUT2.py first'); sys.exit(1)

def rep(old, new):
    global src
    n = src.count(old)
    if n != 1:
        print('CLOSEOUT2b: anchor found %d times: %r' % (n, old[:90])); sys.exit(1)
    src = src.replace(old, new)

# 1 · sendDraftPo: the server sends it (no Approvals card)
rep("""/* patch CLOSEOUT2: 📨 Send on a draft PO — the person's tap; the supplier e-mail then waits on ✅ Approvals exactly as before */
function sendDraftPo(id){
  var po = S.pos.filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!po) return Promise.resolve({ ok: false, error: 'That order is gone.' });
  if (s(po.status) !== 'draft') return Promise.resolve({ ok: true, already: true });
  var p = proj(po.pid); if (!p) return Promise.resolve({ ok: false, error: 'No job.' });
  if (!po.supplierEmail) return Promise.resolve({ ok: false, error: 'Pick the supplier first — ' + s(po.supplier) + ' has no order e-mail (Vendors).' });
  var up = Object.assign({}, po, { status: 'waiting', sendTappedAt: nowIso(), updatedAt: nowIso() });
  return savePos([up]).then(function(){ return queuePo(up, p); }).then(function(){ return { ok: true }; });
}""",
"""/* patch CLOSEOUT2b (owner 12/17: "drafts automatic, a person sends, no approval"): 📨 Send on a draft PO e-mails the supplier now —
   the server's send (popaper.js 'send': the PO PDF, every send guard, quiet hours → 7 AM), recorded as sent by the person who tapped.
   No ✅ Approvals card. __GC_PATCH_CLOSEOUT2b__ */
var POPAPER_FN = '/.netlify/functions/popaper';
function sendDraftPo(id){
  var po = S.pos.filter(function(x){ return x && s(x.id) === s(id); })[0]; if (!po) return Promise.resolve({ ok: false, error: 'That order is gone.' });
  if (s(po.status) !== 'draft') return Promise.resolve({ ok: true, already: true, msg: 'Already sent.' });
  if (!proj(po.pid)) return Promise.resolve({ ok: false, error: 'No job.' });
  if (!po.supplierEmail) return Promise.resolve({ ok: false, error: 'Pick the supplier first — ' + s(po.supplier) + ' has no order e-mail (Vendors).' });
  return savePos([Object.assign({}, po, { sendTappedAt: nowIso() })]).then(function(){ return call(POPAPER_FN, { action: 'send', poId: po.id }); }).then(function(r){
    r = r || {};
    if (r.ok && r.po) { var sv = r.po, keep = {}; ['status', 'sentAt', 'sentBy', 'sentTo', 'sentVia', 'sentNote', 'sentHeldFor7am', 'paperNo', 'paper', 'history'].forEach(function(k){ if (sv[k] !== undefined) keep[k] = sv[k]; });
      S.pos = S.pos.map(function(x){ return x && s(x.id) === s(po.id) ? Object.assign({}, x, keep, { updatedAt: nowIso() }) : x; }); jset(PO_KEY, S.pos); }
    return r.ok ? { ok: true, msg: s(r.msg) || ('✅ Sent to ' + s(po.supplier)) } : { ok: false, error: s(r.error) || 'Not sent — try again.' };
  });
}""")

# 2 · the toast says what happened
rep("""toast(r.ok ? '📨 Sent to ✅ Approvals — the supplier e-mail goes out once approved' : r.error, !r.ok); paint(); }); }   /* patch CLOSEOUT2 */""",
    """toast(r.ok ? r.msg : r.error, !r.ok); paint(); }); }   /* patch CLOSEOUT2 */   /* patch CLOSEOUT2b: "✅ Sent to <supplier>" */""")

# 3 · the row shows the sent note
rep("""'</span><button class="gces-b" data-popaper="open" data-id="' + esc(po.id) + '">📄 PO paper</button>' + (s(po.status) === 'draft' ?""",
    """'</span>' + (po.sentNote ? '<span class="gces-chip" data-po-sent="1">' + esc(po.sentNote) + '</span>' : '') + '<button class="gces-b" data-popaper="open" data-id="' + esc(po.id) + '">📄 PO paper</button>' + (s(po.status) === 'draft' ?""")

open(path, 'w', encoding='utf-8').write(src)
print('CLOSEOUT2b: patched')
