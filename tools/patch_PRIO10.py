#!/usr/bin/env python3
"""patch PRIO10 (owner 12/10: "only priority 10 jobs go on the portal" … "all 10s don't auto become in portals, we still add in portals
but have to be a 10 to be in the portal").

Only priority-10 leads are put ON the bid portal. The 📢 Put on bid portal sheet (a red line at the top; its 📢 button answers in the
sheet's own error line, no alert), 📢 Put selected on bid portal (the leads below 10 are skipped and counted) and 📢 Ready to post
(✅ Approvals: the row says so and 📢 Post answers in the app's own message) refuse a lead whose priority is below 10 or not set:
    "Only priority 10 leads go on the bid portal — set it to 10 first"
An Owner / admin / executive (by role) may post any lead (ADMINPOST makes it priority 10). A job already on the portal stays and can
still be saved. The server refuses the same (netlify/functions/_lib/prio10.js gate, bid-hub op postjob) — the page only says it first.
Setting a lead to 10 puts nothing on the portal by itself: a person still posts it.
Idempotent; every anchor must appear exactly once.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch PRIO10 v1 */'
if MARK in src:
    print('already patched'); sys.exit(0)


def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', old[:90], n)
    src = src.replace(old, new)


# 1. the shared helper, inside the BIDPOST script (its fn / ctxOf / jobs / toast / roles), before window._gcBidPost
rep("W._gcBidPost = { ctx: ctxOf, upload: upload,",
    MARK + r''' /* ── patch PRIO10: only priority 10 leads go on the bid portal (a person still posts it) ── */
var P10 = { MSG: 'Only priority 10 leads go on the bid portal — set it to 10 first' };
function p10Admin(){   /* by role, as the server (_lib/adminpost.js posterOf): admin / owner / executive */
  if (isAdmin()) return true;
  try { if (W._gcIsExecEmail && W._gcIsExecEmail(myEmail())) return true; } catch (e) {}
  return /owner|exec|admin/i.test(role());
}
function p10Prio(l){   /* the newest of the lead's own stamp and the pages' person-set record (LEADKEEP) */
  if (!l) return 0; var n = function(v){ v = +v; return v >= 1 && v <= 10 && Math.round(v) === v ? v : 0; };
  var own = n(l.priority), at = Date.parse(s(l.prioritySetAt)) || 0;
  try { var r = W._gcLeadKeep && W._gcLeadKeep.find ? W._gcLeadKeep.find(l) : null, x = r && r.f && r.f.prio; if (x && n(x.v) && (Date.parse(s(x.at)) || 0) > at) return n(x.v); } catch (e) {}
  return own;
}
function p10On(j){ return !!(j && !j.archived && !j.deleted && !j.draft && !/^(archived|deleted|draft)$/i.test(s(j.status))); }
/* is this post refused? c = { leadId, pid, l, job (the bid job on the portal, if any) } */
function p10Blocked(c){
  c = c || {}; if (!s(c.leadId) || s(c.pid)) return false;
  if (p10On(c.job)) return false;
  if (p10Admin()) return false;
  return p10Prio(c.l || lead(c.leadId)) < 10;
}
function p10Banner(box, c, job){
  if (!box || !p10Blocked({ leadId: c.leadId, pid: c.pid, l: c.l, job: job })) return;
  var n = D.createElement('div'); n.setAttribute('data-bp-prio10', '1'); n.setAttribute('role', 'status');
  n.style.cssText = 'margin:8px 0 0;padding:8px 10px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-weight:600;font-size:13px';
  var pr = p10Prio(c.l); n.textContent = '⭐ ' + P10.MSG + (pr ? ' (this lead is priority ' + pr + ').' : ' (this lead has no priority yet).');
  var head = box.firstElementChild; box.insertBefore(n, head ? head.nextSibling : box.firstChild);
}
W._gcPrio10 = { MSG: P10.MSG, blocked: p10Blocked, prio: p10Prio, admin: p10Admin, banner: p10Banner };
W._gcBidPost = { ctx: ctxOf, upload: upload,''')

# 2. the sheet: a line at the top when the lead may not go on, and 📢 answers it in the sheet's own error line
rep("  if (UI.pf) UI.pf.bind(box);   /* PORTFORM */\n",
    "  if (UI.pf) UI.pf.bind(box);   /* PORTFORM */\n  try { p10Banner(box, c, on ? J : null); } catch (e) { warn(e); }   /* patch PRIO10 */\n")
rep("var m = D.getElementById('gcbp-modal'); if (!m) return; var c = UI.c, err = m.querySelector('[data-bp-err]'), go = m.querySelector('[data-bp=\"post\"]');",
    "var m = D.getElementById('gcbp-modal'); if (!m) return; var c = UI.c, err = m.querySelector('[data-bp-err]'), go = m.querySelector('[data-bp=\"post\"]');\n"
    "  if (p10Blocked({ leadId: c.leadId, pid: c.pid, l: c.l, job: UI.job && !UI.job.archived ? UI.job : null })) { err.textContent = P10.MSG; return; }   /* patch PRIO10 */")

# 3. 📢 Put selected on bid portal: leads below 10 are skipped and counted
rep("var c = ctxOf({ leadId: id }), l = c.l || {}, j = postedFor(c); if (j && !j.deleted) { skip++; return; }",
    "var c = ctxOf({ leadId: id }), l = c.l || {}, j = postedFor(c); if (j && !j.deleted) { skip++; return; }\n"
    "    if (p10Blocked({ leadId: id, pid: '', l: c.l, job: null })) { low10++; return; }   /* patch PRIO10 */")
rep("var done = 0, fail = [];\n  return ok.reduce(",
    "var done = 0, fail = [], low10 = 0;   /* patch PRIO10 */\n  return ok.reduce(")
rep("(skip ? ' · ' + skip + ' already there' : '') + (fail.length ?",
    "(skip ? ' · ' + skip + ' already there' : '') + (low10 ? ' · ' + low10 + ' not posted: ' + P10.MSG : '') + (fail.length ?")
rep("!!fail.length && !done); jobs(true); });",
    "(!!fail.length || !!low10) && !done); jobs(true); });")

# 4. 📢 Ready to post: the row says it; 📢 Post answers in the app's own message, nothing sent
rep("  if (RDY.busy[d.id]) return RDY.busy[d.id];\n",
    "  if (RDY.busy[d.id]) return RDY.busy[d.id];\n"
    "  if (op === 'ready.post' && d.mode !== 'addendum' && W._gcPrio10 && W._gcPrio10.blocked({ leadId: d.leadId })) { toast(W._gcPrio10.MSG, true); return Promise.resolve({ error: W._gcPrio10.MSG }); }   /* patch PRIO10 */\n")
rep("      chain: (d.mode === 'addendum' ?",
    "      chain: (d.mode !== 'addendum' && W._gcPrio10 && W._gcPrio10.blocked({ leadId: d.leadId }) ? '⭐ ' + W._gcPrio10.MSG + ' · ' : '') + (d.mode === 'addendum' ?")

open(path, 'w', encoding='utf-8').write(src)
print('patched PRIO10')
