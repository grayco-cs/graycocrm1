#!/usr/bin/env python3
"""patch PRIO10 (owner 12/10: "only priority 10 jobs go on the portal" — asked, he chose BOTH meanings).

A. Only priority-10 leads are put ON the bid portal. The 📢 Put on bid portal sheet (its 📢 button: a line in the sheet, no alert),
   📢 Put selected on bid portal (the leads below 10 are skipped and counted) and 📢 Ready to post (✅ Approvals: the row says so and
   📢 Post answers in the app's own message) refuse a lead whose priority is below 10 or not set:
       "Only priority 10 leads go on the bid portal — set it to 10 first"
   An Owner / admin / executive (by role) may post any lead (ADMINPOST makes it priority 10). A job already on the portal stays and can
   still be saved. The server refuses the same (netlify/functions/_lib/prio10.js gate, bid-hub op postjob) — the page only says it first.
B. A person sets a lead to priority 10 (the Leads page's 1–10 — setPriority, its one setter) → bid-hub op "prio10" once: the lead goes
   on the bid portal through the same postjob (🔒 private, its plans copied; never an invite, never a customer, never a job a person
   took off). The lead's history: "Auto: priority 10 → posted on bid portal" (+ "No estimator — open to all" when nobody is its
   estimator — then nobody is told). No timer: one call per click.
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
    MARK + r''' /* ── patch PRIO10: only priority 10 leads go on the bid portal (A) · a person's priority 10 puts it there (B) ── */
var P10 = { MSG: 'Only priority 10 leads go on the bid portal — set it to 10 first', busy: {} };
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
/* the lead's history (the pages own the lead list): one line each, never twice for the same bid job */
function p10Log(leadId, lines, jobId){
  lines = arr(lines).filter(Boolean); if (!leadId || !lines.length || typeof W._setLeads !== 'function') return;
  var at = new Date().toISOString(), by = myName() || myEmail();
  try { W._setLeads(function(list){ return arr(list).map(function(l){ if (!l || s(l.id) !== s(leadId)) return l;
    var a = arr(l.activity).slice(); lines.forEach(function(t){ if (a.some(function(x){ return x && x.type === 'portal' && x.text === t && s(x.jobId) === s(jobId); })) return; a.push({ type: 'portal', text: t, at: at, by: by, jobId: s(jobId) }); });
    return Object.assign({}, l, { activity: a.slice(-200), subPortal: jobId ? Object.assign({}, l.subPortal || {}, { jobId: jobId, visibility: 'private', state: 'private', at: at, by: myEmail(), auto: 'prio10' }) : l.subPortal, updatedAt: at }); }); });
    later(function(){ try { if (W._supaUpsertNow && Array.isArray(crm().leads)) W._supaUpsertNow('leads', crm().leads); } catch (e) {} }, 700); } catch (e) { warn(e); }
}
/* B: a person just set the lead to 10 (one call per click — never a timer) */
function p10Auto(leadId, at){
  leadId = s(leadId); if (!leadId || P10.busy[leadId]) return Promise.resolve(null);
  var l = lead(leadId); if (l && p10On(postedFor({ leadId: leadId }))) return Promise.resolve(null);
  P10.busy[leadId] = 1;
  return fn('bid-hub', { op: 'prio10', leadId: leadId, at: s(at) }).then(function(r){ delete P10.busy[leadId];
    if (r && r.posted) {
      p10Log(leadId, r.log, r.jobId);
      toast('📢 Priority 10 — on the bid portal (🔒 private · invite subs from 📂 Manage)' + (r.files ? ' · ' + r.files + ' file(s) shared' : '') + (r.noEstimator ? ' · No estimator — open to all' : ''));
      JOBS.at = 0; jobs(true).then(paint);
      try { if (W._gcSys && W._gcSys.bp) W._gcSys.bp.load(true); } catch (e) {}
    }
    return r;
  }, function(e){ delete P10.busy[leadId]; warn(e); toast('Priority 10 saved — it could not go on the bid portal by itself (' + s(e && e.message) + '). Use 📢 Put on bid portal.', true); return null; });
}
W._gcPrio10 = { MSG: P10.MSG, blocked: p10Blocked, prio: p10Prio, admin: p10Admin, auto: p10Auto, log: p10Log, banner: p10Banner };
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

# 4. B: the Leads page's one priority setter → the automatic post once it is saved
rep("    .then(function(ok){ toast(ok ? '⭐ Priority ' + p : 'Could not save — try again'); if (ok) { HUB_SIG = '';",
    "    .then(function(ok){ toast(ok ? '⭐ Priority ' + p : 'Could not save — try again'); if (ok && p === 10 && W._gcPrio10) { try { W._gcPrio10.auto(id, at); } catch (e) {} }   /* patch PRIO10 B */ if (ok) { HUB_SIG = '';")

# 5. 📢 Ready to post: the row says it; 📢 Post answers in the app's own message, nothing sent
rep("  if (RDY.busy[d.id]) return RDY.busy[d.id];\n",
    "  if (RDY.busy[d.id]) return RDY.busy[d.id];\n"
    "  if (op === 'ready.post' && d.mode !== 'addendum' && W._gcPrio10 && W._gcPrio10.blocked({ leadId: d.leadId })) { toast(W._gcPrio10.MSG, true); return Promise.resolve({ error: W._gcPrio10.MSG }); }   /* patch PRIO10 */\n")
rep("      chain: (d.mode === 'addendum' ?",
    "      chain: (d.mode !== 'addendum' && W._gcPrio10 && W._gcPrio10.blocked({ leadId: d.leadId }) ? '⭐ ' + W._gcPrio10.MSG + ' · ' : '') + (d.mode === 'addendum' ?")

open(path, 'w', encoding='utf-8').write(src)
print('patched PRIO10')
