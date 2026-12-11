#!/usr/bin/env python3
"""Idempotent patch DUPFIX (owner 12/11): no second job from a priced estimate; no "won" texts from an automatic stage move;
no guessed lead / customer on a job made from an estimate.

BUG 1 -- duplicate jobs (live data, read-only): B196 "Karen swinford" (desk job 12/8, estimate EQKmxibah9n69il linked by its PM
12/11 14:00Z); at 14:45Z ESTPIPE (createdVia 'estimate', statusLog why 'a priced estimate (...)') made a SECOND job G9817 for the
same estimate, customer and address.  Same for G705 -> S7067 and J658 -> U378.  ESTPIPE's jobOf() looked only at estimateId /
estimateIds / estPipe.ids / the same name, on this computer's (possibly stale) job list.
  * ESTPIPE plan(): before "make", the estimate already has a job when ANY live (not deleted / archived) job names it (estimateId,
    estimateIds, estimateFrom / contractFrom / estSigned .estId, estPick, bidEstId, estPipe.ids / made.estId), the estimate's own
    pid / projectId / jobId is a live job, its lead has a live job (job.leadId / fromLeadId, the lead's projectId / pid), or a live
    job has the same customerId and street address and was made in the last 60 days -> the estimate is linked to that job (the
    existing link path; a real-work job: only the estimate's pid), never a new job.
  * run(): a job to be made is re-checked against the freshest list right before it is saved -- this screen's jobs plus the
    cloud's (one read, only when a job is about to be made, 8 s at most; no timer): another computer's job for the same estimate
    -> nothing made (it arrives with the next sync and is linked then).  A failed cloud read -> nothing made this time.
  * Projects list (Owners / admins / office): "⚠ Duplicate of B196" on a job that shares an estimate with an older live job, with
    "🗄 Archive this duplicate" (status archived + archivedAt / By / Why, statusLog, activity; ↩ Undo) -- only on a person's tap.
BUG 2 -- false "won" texts: AUTOSTAGE moved an unsigned Estimating job to Active from a "Project Start" milestone; AWARDSUB then
texted the PM "<job> won -- no sub selected for <trade>" once per trade.
  * AUTOSTAGE: an unsigned bidding / estimating job moves to Active only from crew / sub work days a person placed (a crew / sub /
    vendor on the row, or type work / crew / sub / labor / install); a Start milestone counts only on a signed / approved job.
    The hazard gate re-check stays.
  * AWARDSUB: the notice only after a person's win (statusLog by a person, or signed / contractSignedAt / wonAt) -- never after an
    automatic stage move; ONE notice per job listing every trade without a sub; the per-trade once-memory (awardSubNotes
    'nosel:<trade>') stays.  "won" for won / contract / signed / awarded / approved, "is active" for active.
BUG 3 -- guessed lead / customer: L457 "First Watch" and M966 "Proud Moments ABA" (made from estimates with no leadId /
customerId) got a Lead Inbox RFP lead and its customer; the client then took the RFP title.
  * AUT1 (estimate -> job carries the customer): the lead only when named (the estimate's / job's leadId, the lead's pid /
    projectId, the lead's estimateId) or an exact client name + street address match (one lead); never a lead already on another
    job with a different name.  The customer only when named (job / estimate / named lead customerId) or an exact name + street
    address match (one customer); a customer that looks wrong (below) is never carried.
  * Projects list (Owners / admins / office): "⚠ Customer looks wrong -- fix" when the client is a bid / RFP title ("RFP ", "ITB ",
    "Bid ", "Solicitation" ...) that is not the job's name, or the customer record (source 'Job') carries a Lead Inbox bid's title;
    it opens 🔎 Client check on the job (the existing picker).  Nothing changes by itself.
Pure rules: tools/dupfix_core.js (tested by tools/tests/test_DUPFIX.mjs).  UI: tools/dupfix_tail.js.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_DUPFIX__'
if MARK in src:
    print('already patched'); sys.exit(0)


def rd(n):
    return open(os.path.join(HERE, n), encoding='utf-8').read().rstrip('\n')


def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:100], s.count(old))
    return s.replace(old, new)


CORE = rd('dupfix_core.js')
TAIL = rd('dupfix_tail.js')
for x in (CORE, TAIL):
    assert '</script' not in x.lower()

# 0. the pure rules, before AUT1 (every later script reads window._gcDupFixCore)
A0 = '<script id="gc-patch-aut1">'
src = once(src, A0, '<script id="gc-patch-dupfix-core">\n/* ' + MARK + ' */\n' + CORE + '\n</script>\n' + A0)

# ── BUG 3: AUT1 -- the lead / customer only when named or an exact name + address match ──
src = once(src, "function leadFor(p, est){\n",
           "function leadFor(p, est){\n"
           "  if (W._gcDupFixCore) return W._gcDupFixCore.pickLead(leads(), arr(crm().projects), p, est);   /* patch DUPFIX: named or an exact name + address match; never another job's lead */\n")
src = once(src, "  var est = estFor(p), lead = leadFor(p, est), c = customerFor(p);\n  if (!c && lead) c = customerFor(",
           "  var est = estFor(p), lead = leadFor(p, est), c = W._gcDupFixCore ? W._gcDupFixCore.pickCustomer(customers(), p, est, lead, leads()) : customerFor(p);   /* patch DUPFIX: named or an exact name + address match */\n"
           "  if (!c && lead && !W._gcDupFixCore) c = customerFor(")

# ── BUG 2a: AUTOSTAGE -- an unsigned bidding / estimating job: only a person's crew / sub work days ──
src = once(src, "    if (work.length) { to = 'active'; why = 'work is scheduled: ' + workLine(work[0]); }",
           "    var _dw = W._gcDupFixCore ? W._gcDupFixCore.stageWork(work, !!sg, r) : work;   /* patch DUPFIX: unsigned + bidding / estimating: a person's crew / sub work days only, never a Start milestone */\n"
           "    if (_dw.length) { to = 'active'; why = 'work is scheduled: ' + workLine(_dw[0]); }")
src = once(src, "  if (o && o.to === 'active') { var w0 = work[0], wl = work[work.length - 1];",
           "  if (o && o.to === 'active') { var _ww = _dw || work, w0 = _ww[0], wl = _ww[_ww.length - 1];")

# ── BUG 2b: AWARDSUB -- after a person's win only; one notice per job ──
A_ONCE = ("function onceNote(p, k, title, body){\n"
          "  var notes = (p && p.awardSubNotes) || {}; if (notes[k]) return Promise.resolve(false);\n")
src = once(src, A_ONCE,
           "/* patch DUPFIX: ONE \"no sub picked yet\" notice per job, every missing trade in it; each trade remembered (nosel:<trade>) */\n"
           "function noSubOnce(p, keys, pk){\n"
           "  var notes = (p && p.awardSubNotes) || {}; keys = keys.filter(function(k){ return !notes['nosel:' + k]; }); if (!keys.length) return Promise.resolve(false);\n"
           "  var names = keys.map(function(k){ return pk[k] || k; });\n"
           "  return saveP(s(p.id), function(q){ q.awardSubNotes = Object.assign({}, q.awardSubNotes || {}); keys.forEach(function(k){ q.awardSubNotes['nosel:' + k] = nowIso(); }); }).then(function(ok){\n"
           "    if (ok) { var n = W._gcDupFixCore ? W._gcDupFixCore.noSubNotice(p, names) : { title: s(p.name) + (/^(won|contract|signed|awarded|approved)/i.test(s(p.status)) ? ' won' : ' is active') + ' — no sub picked yet for: ' + names.join(', '), body: 'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.' }; notifyPm(p, n.title, n.body); }\n"
           "    return ok; });\n"
           "}\n" + A_ONCE)
A_WIN = "    if (recentWin(p)) {\n"
src = once(src, A_WIN, "    if (recentWin(p) && (!W._gcDupFixCore || W._gcDupFixCore.personWon(p))) {   /* patch DUPFIX: a person's win only, never an automatic stage move */\n")
A_NOSEL = ("      Object.keys(pk).forEach(function(k){ if (taken[k]) return; steps.push(function(){ return onceNote(proj(pid), 'nosel:' + k, s(p.name) + ' won — no sub selected for ' + pk[k], "
           "'Pick one in the estimate (👷 Subs) or select a bid on the bid hub.'); }); });\n")
src = once(src, A_NOSEL,
           "      var _miss = Object.keys(pk).filter(function(k){ return !taken[k]; });   /* patch DUPFIX: one notice per job */\n"
           "      if (_miss.length) steps.push(function(){ return noSubOnce(proj(pid), _miss, pk); });\n")

# ── BUG 1: ESTPIPE ──
A_PLAN = "  if (why) return { act: 'none', why: why };\n  return { act: 'make' };\n}\n"
src = once(src, A_PLAN,
           "  if (why) return { act: 'none', why: why };\n"
           "  var dx = dupJob(g);   /* patch DUPFIX: the estimate already has a live job (named, its own link, its lead, the same customer + address) */\n"
           "  if (dx) { STATS.dupFound = (STATS.dupFound || 0) + 1; if (isDeadJob(dx.job)) return { act: 'dead', job: dx.job, dup: dx.why }; if (!isPipeJob(dx.job)) return { act: 'real', job: dx.job, dup: dx.why }; return { act: 'link', job: dx.job, dup: dx.why }; }\n"
           "  return { act: 'make' };\n}\n"
           "/* patch DUPFIX: the live job an estimate group already has (window._gcDupFixCore.existingJob) — on this screen's jobs, or on `list` */\n"
           "var DX = { ref: null, len: -1, ix: null };\n"
           "function dupJob(g, list){\n"
           "  var K = W._gcDupFixCore; if (!K || !g) return null;\n"
           "  try {\n"
           "    var ix; if (list) ix = K.index(list); else { var P = crm().projects; if (DX.ref !== P || DX.len !== arr(P).length || !DX.ix) DX = { ref: P, len: arr(P).length, ix: K.index(P) }; ix = DX.ix; }\n"
           "    return K.existingJob(g, { ix: ix, leads: arr(crm().leads), now: Date.now() });\n"
           "  } catch (e) { warn(e); return null; }\n"
           "}\n")

# run(): the per-group step; a job to be made is re-checked against the freshest list (screen + cloud) right before it is saved
a = src.index("var BUSY = false, QUIET = false;\nfunction run(opt){\n")
b = src.index("/* one estimate (the builders' \"📁 Create Project (Bidding)\"", a)
OLD_RUN = src[a:b]
for need in ("      if (pl.act === 'make') {\n        var j = make(g, bf && g.at < SINCE ? 'backfill' : 'auto');",
             "        if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); return; }",
             "  if (out.made.length) { PIDX.len = -1; try { if (W.GC && W.GC.toast && !opt.silent) W.GC.toast("):
    assert OLD_RUN.count(need) == 1, need
assert src.count(OLD_RUN) == 1
NEW_RUN = r'''var BUSY = false, QUIET = false;
/* patch DUPFIX: one group → link / make; `guard` (the fresh re-check) runs right before a job is made — without it the job is queued */
function step(g, opt, bf, out, guard){
  var pl = plan(g, g.priced ? opt : Object.assign({}, opt, { force: true }));
  if (pl.act === 'dead') { STATS.skippedDead++; out.dead++; return; }
  if (pl.act === 'real') { STATS.skippedReal++; out.real++; if (pl.dup) linkEsts(g, s(pl.job.id)); return; }   /* patch DUPFIX: the estimate → its existing job */
  if (pl.act === 'link') {
    if (bf && g.at < SINCE && (g.pids.indexOf(s(pl.job.id)) >= 0 || epOf(pl.job).ids)) return;   /* the backfill skips what is already linked */
    var _te = W._gcClientFix ? W._gcClientFix.toEstimating(pl.job, g) : null;   /* patch CLIENTFIX: Bidding → Estimating, in the same write as the link */
    if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); if (pl.dup) linkEsts(g, s(pl.job.id)); return; }   /* a job a person already linked its estimate to: CONTRACTAMT keeps its Est. $ — nothing written here */
    var pt = linkPatch(pl.job, g); if (_te) pt = Object.assign({}, pt || {}, _te);
    if (pt) { STATS.updated++; out.linked.push(s(pl.job.id)); patchJob(pl.job.id, pt, 'Estimate ' + money(g.total) + ' (estimate → Pipeline)'); }
    linkEsts(g, s(pl.job.id));
    return;
  }
  if (pl.act === 'make') {
    if (!guard) { out.queue.push(g); return; }
    var why = guard(g); if (why) { STATS.raceSkipped = (STATS.raceSkipped || 0) + 1; STATS.lastRace = why; return; }
    var j = make(g, bf && g.at < SINCE ? 'backfill' : 'auto');
    if (j) { out.made.push(s(j.id)); linkEsts(g, s(j.id)); }
  }
}
function run(opt){
  opt = opt || {};
  if (BUSY || !signedIn() || !projects().length || typeof W._gcxPatchJob !== 'function') return null;
  BUSY = true; STATS.runs++; STATS.lastRun = nowIso();
  var out = { made: [], linked: [], dead: 0, real: 0, queue: [] };
  var bf = !!opt.backfill;
  try {
    groups().forEach(function(g){
      if (!g.priced && !(W._gcClientFix && W._gcClientFix.started(g, bf))) return;   /* patch CLIENTFIX: a started estimate has its job (and PO) from the start */
      if (!bf && !opt.all && g.at < SINCE) return;   /* before the release: the backfill's */
      if (!mayRun(g)) return;
      step(g, opt, bf, out, null);
    });
  } catch (e) { STATS.err = s(e && e.message || e); warn(e); }
  BUSY = false;
  var Q = out.queue; delete out.queue;
  if (Q.length) out.pending = recheck(Q, opt, bf);   /* patch DUPFIX */
  return out;
}
/* patch DUPFIX: the freshest jobs right before a job is made — this screen's and the cloud's (one read, only when a job is about to
   be made; 8 s at most). Two computers running at the same moment: the second one finds the first one's job and makes nothing. */
var MAKING = Promise.resolve(), CLOUDFAIL = 0;
function freshJobs(){
  if (typeof W._gcCloudGet !== 'function') return Promise.resolve({ ok: true, list: [] });
  if (Date.now() - CLOUDFAIL < 60000) return Promise.resolve({ ok: false, list: [] });
  var t = new Promise(function(res){ later(function(){ res(null); }, 8000); });
  var g = Promise.resolve().then(function(){ return W._gcCloudGet('projects'); }).then(function(v){ return Array.isArray(v) ? v : null; }, function(){ return null; });
  return Promise.race([g, t]).then(function(l){ if (!l) { CLOUDFAIL = Date.now(); return { ok: false, list: [] }; } return { ok: true, list: l }; });
}
function recheck(Q, opt, bf){
  var go = function(){
    return freshJobs().then(function(F){
      var res = { made: [], linked: [], dead: 0, real: 0, queue: [] };
      if (BUSY) return res;
      BUSY = true;
      try {
        PIDX.len = -1;
        var cloud = arr(F.list);
        var guard = function(g){
          if (!F.ok) return 'the cloud could not be read — tried again on the next save';
          var id = fixedId(g);
          if (cloud.some(function(p){ return s(p.id) === id && p.deleted !== true; })) return 'another computer made it (' + id + ')';
          var dx = dupJob(g, cloud); if (dx) return 'another computer has it: ' + dx.why;
          return '';
        };
        Q.forEach(function(g){ try { if (mayRun(g)) step(g, opt, bf, res, guard); } catch (e) { warn(e); } });
      } catch (e) { STATS.err = s(e && e.message || e); warn(e); }
      BUSY = false;
      if (res.made.length) { PIDX.len = -1; try { if (W.GC && W.GC.toast && !opt.silent) W.GC.toast('🧾 ' + res.made.length + ' estimate' + (res.made.length === 1 ? '' : 's') + ' added to Pipeline (Projects)', 'ok'); } catch (e) {} }
      delete res.queue;
      return res;
    });
  };
  MAKING = MAKING.then(go, go);
  return MAKING;
}
'''
src = src[:a] + NEW_RUN + src[b:]

src = once(src, "    if (pl.act === 'real') return s(pl.job.id);   /* a real-work job: the estimate belongs to it (nothing changed on the job) */",
           "    if (pl.act === 'real') { if (pl.dup) linkEsts(g, s(pl.job.id)); return s(pl.job.id); }   /* a real-work job: the estimate belongs to it (nothing changed on the job); patch DUPFIX: the estimate's link */")
src = once(src, "      if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); return s(pl.job.id); }",
           "      if (!ours(pl.job, g)) { if (_te) patchJob(pl.job.id, _te, 'Estimating (an estimate was started)'); if (pl.dup) linkEsts(g, s(pl.job.id)); return s(pl.job.id); }")
src = once(src, "  if (r.made.length) later(function(){ panel(true); }, 600);\n",
           "  if (r.made.length) later(function(){ panel(true); }, 600);\n"
           "  if (r.pending) r.pending.then(function(x){ if (x && x.made.length) { try { var b = JSON.parse(localStorage.getItem(BF_KEY) || '{}'); b.made = (b.made || 0) + x.made.length; localStorage.setItem(BF_KEY, JSON.stringify(b)); } catch (e) {} later(function(){ panel(true); }, 600); } }, function(){});   /* patch DUPFIX: made after the fresh re-check */\n")

# the Projects row: ⚠ Duplicate of … / ⚠ Customer looks wrong — fix
A_ROW = "(window._gcEstPipe?window._gcEstPipe.chip(jt,e):null)/* patch ESTPIPE */"
src = once(src, A_ROW, A_ROW + ",(window._gcDupFix?window._gcDupFix.chip(jt,e):null)/* patch DUPFIX */")

# 🔎 Client check lists the jobs whose customer looks wrong (the existing picker)
src = once(src, "function rows(){ try { return CF.rows(fresh()); } catch (e) { warn(e); return []; } }",
           "function rows(){ try { var _ix = fresh(), R = CF.rows(_ix); try { if (W._gcDupFix && W._gcDupFix.custRows) W._gcDupFix.custRows(_ix, R, CF); } catch (x) { warn(x); } return R; } catch (e) { warn(e); return []; } }   /* patch DUPFIX: + ⚠ Customer looks wrong */")

# the UI script, after CLIENTFIX's
A_UI = '<script id="gc-patch-portaltpl">'
src = once(src, A_UI, '<script id="gc-patch-dupfix">\n' + TAIL + '\n</script>\n' + A_UI)

open(path, 'w', encoding='utf-8').write(src)
print('patched DUPFIX')
