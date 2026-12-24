#!/usr/bin/env python3
"""patch NOTMINE (owner 12/23, his Messages full of "Job assignments — no job or lead yet: @<estimator> — you are the Estimator on …"):
"why am i getting these messages, they are for who gets assigned the lead" · "if an admin assigns another admin they shouldn't get messages as the
assigner, or if the assigner assigns himself he doesn't get a message for it."

Why: a notice whose lead / job is closed or gone counted as "unfiled", and every unfiled item goes to Owner 1, even when it names somebody else.
Now: an unfiled item that names an active person is that person's only; one that names nobody (or somebody who is gone) is still Owner 1's.
An assignment notice is never shown to the person who made the assignment, and never sits in Unsorted (there is nothing to file).
Changes index.html and tools/msgclear_block.js. The server half is in jobassign.js / bid-alerts.js. Idempotent.
"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(r): return open(os.path.join(ROOT, r), encoding='utf-8', newline='').read()
def wr(r, t): open(os.path.join(ROOT, r), 'w', encoding='utf-8', newline='').write(t)
A = "function mcTagged(m, me){"
B = """/* patch NOTMINE (owner 12/23): it names an active person → it is theirs, not Owner 1's */
function mcTaken(m){
  if (s(m && m.authorId) === 'job-assign') { if (arr(m.notify).length) return arr(m.notify).some(function(x){ return !!mcLive(x); }); }
  var r = null; try { r = recipients(m); } catch (e) {}
  return arr(r).some(function(x){ return x && x.why === 'mention' && mcLive(x); });
}
function mcLive(x){ var u = userBy(low(x.e)) || userBy(x.n); return !!u && u.active !== false && !u.archived && !u.deleted; }
/* an assignment notice about something I assigned (to someone else or to myself) */
function mcMyAssign(m, me){
  if (s(m && m.authorId) !== 'job-assign') return false; if (s(m.by)) return !!me.e && low(m.by) === me.e;
  var w = /· assigned by (.+?)(?:\\s*\\((?:by )?text[^)]*\\))?\\. (?:They said|Open)/.exec(s(m.text)); return !!w && !!me.n && low(w[1]) === low(me.n);
}
"""
FM0 = "    if (same(senderOf(m), me) || m.authorId === me.id) return;\n    if (!m.pid) {   /* patch MSGCLEAR"
FM1 = "    if (same(senderOf(m), me) || m.authorId === me.id) return;\n    if (mcMyAssign(m, me)) return;   /* patch NOTMINE: I assigned it */\n    if (!m.pid) {   /* patch MSGCLEAR"
O0 = "o1 && mcSys(m))"
O1 = "o1 && mcSys(m) && !mcTaken(m))"
U0 = "!/^(portalwatch|localsafe)$/.test(s(m.source)) && !s(m.onLead) && !(m.manual && s(m.dir) === 'out') && (!s(m.pid) || !ids[s(m.pid)])"
U1 = "!/^(portalwatch|localsafe|job-assign)$/.test(s(m.source)) /* NOTMINE: an assignment notice has nothing to file */ && !s(m.onLead) && !(m.manual && s(m.dir) === 'out') && (!s(m.pid) || !ids[s(m.pid)])"
def main():
    idx = rd('index.html'); blk = rd('tools/msgclear_block.js'); n = 0
    if 'function mcTaken(m)' not in idx:
        for a, b, c in ((A, B + A, 1), (FM0, FM1, 1), (O0, O1, 2), (U0, U1, 1)):
            assert idx.count(a) == c, ('anchor', idx.count(a), a[:80]); idx = idx.replace(a, b)
        wr('index.html', idx); n += 1
    if 'function mcTaken(m)' not in blk:
        assert blk.count(A) == 1; wr('tools/msgclear_block.js', blk.replace(A, B + A)); n += 1
    print('NOTMINE:', 'patched %d files' % n if n else 'already patched')
main()
