#!/usr/bin/env python3
"""patch APPRCLEAR (owner 12/9, a photo of Owner 2's ✅ My Approvals: "I already cleared these this is in nicks").

One decision closes an approval for everyone, on every screen, after a reload and on another device:
  * a decision (✅ Approve, 🔕 Approve — don't send, ✕ Don't approve, record-only) is kept on this device (localStorage
    gc_appr_outbox) from the tap until the portal function answers, sent with keepalive (it survives the app closing), and
    sent again on the next approvals read if the answer never came (only while the item is still waiting and nobody touched
    it since; the server refuses anything not waiting, so nothing is sent twice). While it is pending this device leaves
    the card out.
  * a card someone else already decided disappears quietly: "✓ Already handled by <who> (<role>) at <time> — …" in the
    card (no pop-up), never a second send.
  * the green cards ("Approvals waiting on you (N)") leave out exactly what the approval set leaves out (a deny in its undo
    window or with its "↩ Fix and resend" To-Do open, a card decided on another device), so N = the "N to approve" line.
  * the escalation notices of decided items are not shown; the phone page's "escalated" badge uses the same clock as the
    server (adminSince: when it reached the admins), not the day the item was made.
Server side (netlify/functions/portal.js, approval-escalate.js): the decided item's escalation To-Do / notices close, the
409 answer says who handled it, a lost admin deny is recorded by the 15-minute run.

Usage: python3 tools/patch_APPRCLEAR.py [index.html]   (idempotent: a second run says "already patched")
"""
import io
import os
import sys

MARK = '__GC_APPRCLEAR__'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')

OUTBOX = r"""/* patch APPRCLEAR (owner 12/9: "I already cleared these this is in nicks") — a decision is never lost on the way: it is kept
   on this device (gc_appr_outbox) from the tap until the portal function answers, sent with keepalive (it survives the app
   closing), and sent again on the next read of the list when no answer came (only while the item still waits and nobody
   touched it since — the server refuses anything not waiting, so nothing goes twice). Pending here = not on this device's
   list. A decision on an item someone else already decided: "✓ Already handled by …", the card leaves (no pop-up). */
window.__GC_APPRCLEAR__ = true;
var OBK = 'gc_appr_outbox', OB_DEC = { approve:1, reject:1, record:1, sendnow:1 }, OB_MS = 48 * 3600e3, OB_WAIT = 30000, obRaw = null, obL = [], obBusy = {};
function obGet(){
  var r = null; try{ r = localStorage.getItem(OBK); }catch(e){}
  if(r !== obRaw){ obRaw = r; var v = []; try{ v = JSON.parse(r || '[]'); }catch(e){ v = []; } obL = Array.isArray(v) ? v.filter(function(e){ return e && e.id; }) : []; }
  var now = Date.now();
  return obL.filter(function(e){ return now - (Date.parse(e.at) || 0) < OB_MS; });
}
function obSet(l){ try{ localStorage.setItem(OBK, JSON.stringify(l.slice(-100))); }catch(e){} }
function obPut(id, op, extra){
  var x = { id: s(id), op: op, at: new Date().toISOString(), by: myEmail(), tries: 0 };
  if(extra){ try{ var t = JSON.stringify(extra); if(t.length > 60000) return false; x.extra = JSON.parse(t); }catch(e){ return false; } }
  obSet(obGet().filter(function(e){ return e.id !== x.id; }).concat([x])); return true;
}
function obDrop(id){ var l = obGet(), n = l.filter(function(e){ return e.id !== s(id); }); if(n.length !== obL.length) obSet(n); }
function obHas(id){ var e = myEmail(); if(!e) return false; id = s(id); return obGet().some(function(x){ return x.id === id && x.by === e; }); }
function obTouched(x){ var m = x.meta || {}, l = [x.editedAt, x.resubmittedAt, x.sentToPm && x.sentToPm.at, x.onHold && x.onHold.at, m.pm && m.pm.at].concat((x.approvals || []).map(function(a){ return a && a.at; })); return l.map(s).filter(Boolean).sort().pop() || ''; }
function decidedInfo(x){
  if(!x || x.status === 'waiting') return null;
  var ap = (x.approvals || []).slice(-1)[0] || {}, st = s(x.status);
  var by = st === 'sent' ? s(x.sentBy) || s(ap.by) : st === 'rejected' ? s(x.rejectedBy) : st === 'recorded' ? s(x.noSendBy) || s(x.recordedBy) || s(ap.by) : st === 'scheduled' ? s(x.scheduledBy) || s(ap.by) : s(ap.by);
  var at = st === 'sent' ? s(x.sentAt) : st === 'rejected' ? s(x.rejectedAt) : st === 'recorded' ? s(x.noSendAt) || s(x.recordedAt) : st === 'scheduled' ? s(x.scheduledAt) : '';
  return { status: st, by: by, role: s(ap.role), at: at || s(ap.at) || s(x.updatedAt) };
}
function whenSay(iso){ var t = Date.parse(iso); if(!t) return ''; try{ var d = new Date(t), today = new Date().toDateString() === d.toDateString(); return (today ? '' : d.toLocaleDateString('en-US', { month:'short', day:'numeric' }) + ', ') + d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' }); }catch(e){ return ''; } }
function alreadySay(d){
  if(!d) return '';
  var what = d.status === 'rejected' ? 'not approved' : d.status === 'recorded' ? 'approved without sending' : d.status === 'scheduled' ? 'approved (goes out at 7:00 AM)' : d.status === 'sending' ? 'being sent' : d.status === 'sent' ? 'approved' : d.status;
  var w = whenSay(d.at);
  return '✓ Already handled' + (d.by ? ' by ' + d.by + (d.role && d.role !== 'auto' ? ' (' + d.role + ')' : '') : '') + (w ? ' at ' + w : '') + ' — ' + what + '.';
}
function itemNow(id){ id = s(id); return list.filter(function(x){ return s(x.id) === id; })[0] || null; }
/* the answer: a real answer from the function ends the pending decision (done, refused or failed: a person sees why); no answer keeps it */
function obSettle(id, j){
  j = j || {};
  var st = j.__status || 0, real = st > 0 && (typeof j.ok === 'boolean' || st < 500);
  if(real) obDrop(id);
  if(!j.ok){
    var d = j.already || decidedInfo(j.item || itemNow(id));
    if(d){ j.already = d; j.alreadySay = alreadySay(d); notes[id] = j.alreadySay; obDrop(id); }
    else if(!real){ j.queued = true; j.queuedSay = '⏳ Kept on this device — it goes through by itself when the connection is back.'; notes[id] = j.queuedSay; }
  }
  return j;
}
function act(id, op, extra){
  if(!OB_DEC[op] || busy[id]) return act0(id, op, extra);
  obPut(id, op, extra); paint();
  return Promise.resolve(act0(id, op, extra)).then(function(j){ if(j === null) return j; j = obSettle(id, j); paint(); return j; });
}
/* on every read of the list: a pending decision that never got its answer goes again (30 s after the tap at the earliest) */
function obReplay(){
  var me = myEmail(); if(!me || !loadedAt) return;
  obGet().forEach(function(e){
    if(e.by !== me || obBusy[e.id] || busy[e.id]) return;
    var x = itemNow(e.id);
    if(!x || x.status !== 'waiting' || obTouched(x) > s(e.at) || (e.tries || 0) >= 10){ obDrop(e.id); return; }
    if(Date.now() - (Date.parse(e.at) || 0) < OB_WAIT) return;
    e.tries = (e.tries || 0) + 1; obSet(obGet().map(function(y){ return y.id === e.id ? e : y; }));
    obBusy[e.id] = 1;
    Promise.resolve(act0(e.id, e.op, e.extra)).then(function(j){ delete obBusy[e.id]; if(j) obSettle(e.id, j); paint(); }, function(){ delete obBusy[e.id]; });
  });
}
window._gcApprPending = { has: obHas, list: function(){ return obGet().slice(); }, replay: obReplay, say: alreadySay, decided: decidedInfo };
"""

EDITS = [
    # APPR: the original act is the raw door (act0); the new act keeps the decision until it is answered
    ("function act(id, op, extra){\n  if(busy[id]) return Promise.resolve(null);\n  busy[id] = op;",
     "function act0(id, op, extra){   /* patch APPRCLEAR: the raw door — act() below keeps the decision until it is answered */\n  if(busy[id]) return Promise.resolve(null);\n  busy[id] = op;"),
    ("  return window.fetch(FN, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(Object.assign({ action:'approval', op: op, id: id }, extra || {})) })",
     "  var _acBody = JSON.stringify(Object.assign({ action:'approval', op: op, id: id }, extra || {}));   /* patch APPRCLEAR: keepalive — the decision still goes when the app closes */\n"
     "  return window.fetch(FN, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: _acBody, keepalive: !!(OB_DEC[op] && _acBody.length < 60000) })"),
    ("window._gcApprovalAct = act;\n", OUTBOX + "window._gcApprovalAct = act;\n"),
    ("function mine(){ var m = list.filter(waitingOnMe);",
     "function mine(){ var m = list.filter(waitingOnMe).filter(function(x){ return !obHas(x.id); });   /* patch APPRCLEAR: decided here, on its way */\n "),
    ("      var v = norm(r0 ? r0.value : null); if(v){ list = merge(list, v); loadedAt = Date.now(); } } paint(); return list; })",
     "      var v = norm(r0 ? r0.value : null); if(v){ list = merge(list, v); loadedAt = Date.now(); } } paint(); try{ obReplay(); }catch(e){} return list; })   /* patch APPRCLEAR */"),
    # AP2: the green cards leave out what the approval set leaves out (one N); a stale card's note
    ("function items(){ var c = C(); return c ? (c.mine || []) : []; }",
     "function items(){ var c = C(); return c ? (c.mine || []).filter(function(x){ try{ return !(window._gcApprCount && window._gcApprCount.hidden && window._gcApprCount.hidden('ap2:' + x.id)); }catch(e){ return true; } }) : []; }   /* patch APPRCLEAR: the same N as the approval set */"),
    ("var done = !b && kept[x.id] && /^(\\u2705|\\u2716)/.test(notes[x.id] || '');",
     "var done = !b && kept[x.id] && /^(\\u2705|\\u2716|\\u2713)/.test(notes[x.id] || '');   /* patch APPRCLEAR: ✓ Already handled */"),
    ("    else notes[id] = '⚠ ' + (j.error || 'Try again.');\n    paintAll(true);",
     "    else notes[id] = j.alreadySay ? j.alreadySay : j.queuedSay ? j.queuedSay : '⚠ ' + (j.error || 'Try again.');   /* patch APPRCLEAR */\n    paintAll(true);"),
    # APX (desk ✅ Approvals, the To-Do pin, the badge): a decision on its way here is gone; "already handled" is not a failure
    ("  if (DPEND[k]) return true;\n  try { if (W._gcApprShared",
     "  if (DPEND[k]) return true;\n  try { if (/^ap2:/.test(k) && W._gcApprPending && W._gcApprPending.has(k.slice(4))) return true; } catch (e) {}   /* patch APPRCLEAR */\n  try { if (W._gcApprShared"),
    ("W._gcApprCount = { state: function(){ return { gone: Object.keys(GONE), denying: Object.keys(DPEND) }; }, isGone: isGone,",
     "W._gcApprCount = { state: function(){ return { gone: Object.keys(GONE), denying: Object.keys(DPEND) }; }, isGone: isGone, hidden: function(k){ k = bareKey(k); return !!k && (isGone(k) || !!denyTodos().open[k]); },   /* patch APPRCLEAR */"),
    ("function finish(r, res){\n  var ok = res !== false && !(res && res.ok === false);\n  DONE[r.key] = { r: r, ok: ok, at: Date.now() };\n  if (ok) goneNow(r.key);",
     "function finish(r, res){\n  var ok = res !== false && !(res && res.ok === false);\n  var al = !ok && res && res.alreadySay ? s(res.alreadySay) : '';   /* patch APPRCLEAR: someone else decided it — it leaves, quietly */\n  DONE[r.key] = { r: r, ok: ok || !!al, al: al, at: Date.now() };\n  if (ok || al) goneNow(r.key);"),
    ("(DONE[r.key].ok ? '✓ Approved' :",
     "(DONE[r.key].al ? esc(DONE[r.key].al) : DONE[r.key].ok ? '✓ Approved' :"),
    ("delete busy[id]; j = j || {}; if (j.ok) goneNow('ap2:' + id);",
     "delete busy[id]; j = j || {}; if (j.ok || j.alreadySay) goneNow('ap2:' + id);   /* patch APPRCLEAR */"),
    ("    toast(j.ok ? (j.scheduled ? (window._gcCQSay",
     "    if (!j.alreadySay) toast(j.ok ? (j.scheduled ? (window._gcCQSay"),
    # AP4: no "for you to approve" notice for an item that is already decided (or closed by the server)
    ("var mine = (Array.isArray(v) ? v : []).filter(function(n){ return n && n.to === who && !seen[n.id] && now - Date.parse(n.at || 0) < 3 * 86400e3; });",
     "var mine = (Array.isArray(v) ? v : []).filter(function(n){ return n && n.to === who && !seen[n.id] && now - Date.parse(n.at || 0) < 3 * 86400e3 && !n.closed && !(itemOf(n.itemId) && itemOf(n.itemId).status !== 'waiting'); });   /* patch APPRCLEAR */"),
]
# the phone page's "escalated" badge: the server's clock (adminSince), not the day the item was made — also in tools/apprsmooth_block.js
SMOOTH_OLD = "  var t = Date.parse(s(x.adminAt || x.stepAt || x.createdAt)); return !!t && Date.now() - t >= 24 * 3600e3;"
SMOOTH_NEW = ("  var pa = (x.approvals || []).filter(function(a){ return a && a.step === 'pm'; }).slice(-1)[0];   /* patch APPRCLEAR: when it reached the admins (the server's clock) */\n"
              "  var t = Date.parse(s(x.adminSince || (pa && pa.at) || x.createdAt)); return !!t && Date.now() - t >= 24 * 3600e3;")
EDITS.append((SMOOTH_OLD, SMOOTH_NEW))


def main():
    with io.open(PATH, encoding='utf-8') as f:
        t = f.read()
    if MARK in t:
        print('already patched (' + MARK + ')')
        return 0
    for old, new in EDITS:
        n = t.count(old)
        assert n == 1, 'anchor found %d times: %r' % (n, old[:90])
    for old, new in EDITS:
        t = t.replace(old, new, 1)
    assert t.count(MARK) == 1
    with io.open(PATH, 'w', encoding='utf-8') as f:
        f.write(t)
    blk = os.path.join(ROOT, 'tools', 'apprsmooth_block.js')
    if os.path.abspath(PATH) == os.path.join(ROOT, 'index.html') and os.path.exists(blk):
        with io.open(blk, encoding='utf-8') as f:
            b = f.read()
        if SMOOTH_OLD in b:
            with io.open(blk, 'w', encoding='utf-8') as f:
                f.write(b.replace(SMOOTH_OLD, SMOOTH_NEW, 1))
    print('patched: APPRCLEAR (%d edits)' % len(EDITS))
    return 0


if __name__ == '__main__':
    sys.exit(main())
