#!/usr/bin/env python3
"""patch ESTLOOP (idempotent): stop the estimate -> Pipeline loop on Projects, Bidding until an estimate is posted,
and Projects columns hidden for room render right the first time (no shifted cells on a tab switch).
Run from the repo root: python3 tools/patch_ESTLOOP.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch ESTLOOP */'
if MARK in src:
    print('already patched'); sys.exit(0)

R = []
def rep(old, new):
    R.append((old, new))

# ---------- A. ESTPIPE: never makes a job by itself; declined estimates never come back ----------
rep("""  return { act: 'make' };
}
/* patch DUPFIX: the live job an estimate group already has""",
"""  if (dead('projects', fixedId(g)) || (!(opt && opt.person) && W._gcEstLoop && W._gcEstLoop.declined(g))) { STATS.declined = (STATS.declined || 0) + 1; return { act: 'dead' }; }   /* patch ESTLOOP: undone / removed / not approved → never again */
  return { act: 'make' };
}
/* patch DUPFIX: the live job an estimate group already has""")

rep("""  STATS.estLinked += n; EMEMO.sig = '';""",
"""  STATS.estLinked += n; EMEMO.sig = ''; OWNW = Date.now();   /* patch ESTLOOP: our own estimate write does not kick another pass */""")

rep("""    id: id, status: 'estimating', contract: 0,""",
"""    id: id, status: _st, contract: 0,""")
rep("""    statusLog: [{ from: '', to: 'estimating', at: at, why: 'a priced estimate (' + (nameOf(e) || s(e.id)) + ')', by: 'auto' }]""",
"""    statusLog: [{ from: '', to: _st, at: at, why: (_st === 'bidding' ? 'made from an estimate (Bidding until an estimate is posted)' : 'a posted estimate') + ' (' + (nameOf(e) || s(e.id)) + ')', by: 'auto' }]""")
rep("""  var po = W._gcClientFix ? W._gcClientFix.leadPO(g) : '';   /* patch CLIENTFIX: the lead's / bid's PO first */""",
"""  var _st = (W._gcEstLoop && W._gcEstLoop.posted(g.ests)) ? 'estimating' : 'bidding';   /* patch ESTLOOP: Bidding until an estimate is posted */
  var po = W._gcClientFix ? W._gcClientFix.leadPO(g) : '';   /* patch CLIENTFIX: the lead's / bid's PO first */""")

rep("""    var why = guard(g); if (why) { STATS.raceSkipped = (STATS.raceSkipped || 0) + 1; STATS.lastRace = why; return; }
    var j = make(g, bf && g.at < SINCE ? 'backfill' : 'auto');
    if (j) { out.made.push(s(j.id)); linkEsts(g, s(j.id)); }""",
"""    var why = guard(g); if (why) { STATS.raceSkipped = (STATS.raceSkipped || 0) + 1; STATS.lastRace = why; return; }
    if (!W._gcEstLoop || W._gcEstLoop.declined(g) || W._gcEstLoop.done(g)) return;   /* patch ESTLOOP: at most once per estimate */
    var j = make(g, opt.approved ? 'approved' : (bf && g.at < SINCE ? 'backfill' : 'auto'));
    if (j) { W._gcEstLoop.markDone(g, s(j.id)); out.made.push(s(j.id)); linkEsts(g, s(j.id)); }""")

rep("""  if (Q.length) out.pending = recheck(Q, opt, bf);   /* patch DUPFIX */""",
"""  if (Q.length) out.pending = W._gcEstLoop ? W._gcEstLoop.gate(Q, function(L){ return recheck(L, Object.assign({}, opt, { approved: true }), bf); }, { suggest: !bf, check: cloudCheck }) : Promise.resolve(null);   /* patch ESTLOOP: a card in ✅ Approvals, the job only once approved */
  if (!bf) { try { bidFix(); } catch (e) { warn(e); } }   /* patch ESTLOOP */""")

rep("""          if (cloud.some(function(p){ return s(p.id) === id && p.deleted !== true; })) return 'another computer made it (' + id + ')';""",
"""          if (cloud.some(function(p){ return s(p.id) === id && p.deleted !== true && p.archived !== true; })) return 'another computer made it (' + id + ')';
          if (goneIn(g, cloud)) return 'declined — its job was removed or archived';   /* patch ESTLOOP: a deleted copy never lets it be made again */""")

rep("""      if (res.made.length) { PIDX.len = -1; try { if (W.GC && W.GC.toast && !opt.silent) W.GC.toast('🧾 ' + res.made.length + ' estimate' + (res.made.length === 1 ? '' : 's') + ' added to Pipeline (Projects)', 'ok'); } catch (e) {} }""",
"""      if (res.made.length) { PIDX.len = -1; try { var _tn = W._gcEstLoop ? W._gcEstLoop.toastOnce(res.made).length : 0; if (_tn && W.GC && W.GC.toast && !opt.silent) W.GC.toast('🧾 ' + _tn + ' estimate' + (_tn === 1 ? '' : 's') + ' added to Pipeline (Projects)', 'ok'); } catch (e) {} }   /* patch ESTLOOP: once per job */""")

rep("""    var pl = plan(g, { force: !!opt.force || !!(W._gcClientFix && W._gcClientFix.started(g)) });""",
"""    var pl = plan(g, { force: !!opt.force || !!(W._gcClientFix && W._gcClientFix.started(g)), person: !!opt.force });""")
rep("""    if (pl.act !== 'make') return null;
    var j = make(g, opt.force ? 'button' : 'auto'); if (!j) return null;""",
"""    if (pl.act !== 'make') return null;
    if (!opt.force) { if (W._gcEstLoop) W._gcEstLoop.gate([g], function(L){ return recheck(L, { approved: true }, false); }, { check: cloudCheck }); return null; }   /* patch ESTLOOP: a save only suggests the job (✅ Approvals) */
    var j = make(g, 'button'); if (!j) return null;""")

rep("""function wants(est){ try { if (!est) return false;""",
"""function wants(est){ return false; }   /* patch ESTLOOP: a save never makes a job by itself */
function wantsOld(est){ try { if (!est) return false;""")

rep("""  var ep = Object.assign({}, epOf(p), { undone: { at: at, by: by } });""",
"""  var ep = Object.assign({}, epOf(p), { undone: { at: at, by: by } });
  try { if (W._gcEstLoop) W._gcEstLoop.decline([].concat(Array.isArray(p.estimateIds) ? p.estimateIds : [], epOf(p).ids || [], epOf(p).made && epOf(p).made.estId ? [epOf(p).made.estId] : []), 'Undo by ' + by); } catch (e) {}   /* patch ESTLOOP: never made again */""")

rep("""    else if ((epOf(jt).made || epOf(jt).ids) && stOf(jt) !== 'estimating') kids.push(""",
"""    else if (false && (epOf(jt).made || epOf(jt).ids) && stOf(jt) !== 'estimating') kids.push(""")   # patch ESTLOOP: no "Estimating" pill next to Bidding

rep("""  var w = function(k){ var r = f.apply(this, arguments); try { if (!QUIET && k === 'estimates') kick(); } catch (e) {} return r; };""",
"""  var w = function(k){ var r = f.apply(this, arguments); try { if (!QUIET && k === 'estimates' && Date.now() - OWNW > 6000) kick(); } catch (e) {} return r; };   /* patch ESTLOOP */""")

rep("""var BUSY = false, QUIET = false;""",
"""var BUSY = false, QUIET = false, OWNW = 0;
/* patch ESTLOOP (owner 12/14): a Pipeline job shows Bidding until an estimate is POSTED for it. A job a robot moved to
   Estimating (the last status entry is an automatic one) with no posted estimate goes back to Bidding; a status a person set
   is never touched. Runs with ESTPIPE (no timer); each job at most once per page load. */
var BIDDONE = {};
function autoEst(p){
  var L = arr(p.statusLog), last = L[L.length - 1];
  if (last) return low(last.to) === 'estimating' && (low(last.by) === 'auto' || /estimate was started|priced estimate|first appointment booked/i.test(s(last.why)));
  return !!(epOf(p).made || low(p.createdFrom) === 'estimate' || s(p.bidEstId));
}
function bidFix(){
  if (!W._gcEstLoop || !who().email || !arr(crm().estimates).length) return 0;   /* patch ESTLOOPALL: every device (phones / Field too) */
  var E = allEsts(), byPid = {}, byId = {}, n = 0, at = nowIso();
  E.forEach(function(e){ byId[s(e.id)] = e; var p = pidOf(e); if (p) (byPid[p] = byPid[p] || []).push(e); });
  projects().forEach(function(p){
    var id = s(p && p.id); if (!id || BIDDONE[id] || stOf(p) !== 'estimating' || isDeadJob(p)) return;
    if (W._gcAutoStage && W._gcAutoStage.history && W._gcAutoStage.history(p)) return;
    if (!autoEst(p) || epOf(p).sent || s(p.proposalSentAt)) return;
    var ests = (byPid[id] || []).concat((Array.isArray(p.estimateIds) ? p.estimateIds : []).map(function(x){ return byId[s(x)]; }).filter(Boolean));
    if (W._gcEstLoop.posted(ests)) return;
    BIDDONE[id] = 1; n++;
    patchJob(id, { status: 'bidding', statusLog: arr(p.statusLog).concat([{ from: 'estimating', to: 'bidding', at: at, why: 'no estimate posted yet (Bidding until an estimate is posted)', by: 'auto' }]).slice(-50) }, 'Bidding (no estimate posted yet)');
  });
  STATS.toBidding = (STATS.toBidding || 0) + n;
  return n;
}
/* patch ESTLOOP: the estimate's job was deleted / archived (the cloud's copy, a tombstone) → declined for good */
function goneIn(g, cloud){
  var id = fixedId(g);
  var gone = arr(cloud).filter(function(p){ return (s(p.id) === id || (Array.isArray(p.estimateIds) && p.estimateIds.some(function(x){ return g.ids.indexOf(s(x)) >= 0; }))) && (p.deleted === true || p._deleted === true || p.archived === true || DEADST.test(low(p.status))); })[0];
  if (!gone && !dead('projects', id)) return false;
  if (W._gcEstLoop) W._gcEstLoop.decline(g.ids, 'its job was removed or archived');
  return true;
}
/* before a card is suggested: one fresh read of the cloud's jobs (only for estimates not suggested yet) */
function cloudCheck(L){ return freshJobs().then(function(F){ if (!F.ok) return null; PIDX.len = -1; return L.filter(function(g){ return !goneIn(g, F.list) && !dupJob(g, F.list); }); }); }
/* patch ESTLOOP: an approved "add to Pipeline?" card → its job (once, with the fresh re-check) */
function groupByKey(key){ EMEMO.sig = ''; var id = s(key).replace(/^card:estpipe:/, ''); return groups().filter(function(g){ return (W._gcEstLoop && W._gcEstLoop.keyOf(g) === key) || g.ids.indexOf(id) >= 0; })[0] || null; }
function approveKey(key){ var g = groupByKey(key); if (!g) return Promise.resolve(null); var pl = plan(g, { force: true, person: true }); if (pl.act !== 'make') return Promise.resolve(null); return recheck([g], { approved: true }, false); }""")

rep("""  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); } };""",
"""  totalOf: totalOf, fixedId: fixedId, since: function(){ return SINCE; }, stats: function(){ return Object.assign({ boot: BOOT.done }, STATS); },
  approve: approveKey, groupByKey: groupByKey, bidFix: bidFix };   /* patch ESTLOOP */""")

# CLIENTFIX: Bidding -> Estimating only once an estimate is posted
rep("""    if (!g || !arr(g.ests).length || (g.at || 0) < START) return null;   /* an estimate started after the release""",
"""    if (!(W._gcEstLoop && W._gcEstLoop.posted(g && g.ests))) return null;   /* patch ESTLOOP: Bidding until an estimate is posted */
    if (!g || !arr(g.ests).length || (g.at || 0) < START) return null;   /* an estimate started after the release""")

# lead appointment: no Estimating without a posted estimate
rep("""  if (/^(bidding|lead|new|)$/i.test(s(p.status))) { put('status', 'estimating'); ch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: 'estimating', at: at, by: by, why: 'first appointment booked from the lead (✅ Before you book)' }]); }""",
"""  if (/^(lead|new|)$/i.test(s(p.status))) { put('status', 'bidding'); ch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: 'bidding', at: at, by: by, why: 'first appointment booked from the lead (✅ Before you book) — Bidding until an estimate is posted' }]); }   /* patch ESTLOOP */""")

# old builder's job from an estimate: Bidding
rep("""        status: 'estimating',
        contract: 0,   /* patch EST: no contract until the job is signed */""",
"""        status: 'bidding',   /* patch ESTLOOP: Bidding until an estimate is posted */
        contract: 0,   /* patch EST: no contract until the job is signed */""")

# ---------- B. Projects: columns hidden for room are hidden by CSS from the first paint (header and cells together) ----------
css_rules = ''.join("+ '#root table.gc-fit[data-gcoff*=\"|%d|\"]>tbody>tr>td:nth-child(%d)," % (i, i) + "#root table.gc-fit[data-gcoff*=\"|%d|\"]>thead>tr>th:nth-child(%d){display:none!important}'\n  " % (i, i) for i in range(1, 17))
rep("""  + '#root table.gc-fit [data-gcopt]{display:none!important}'""",
"""  + '#root table.gc-fit [data-gcopt]{display:none!important}'
  """ + css_rules + """/* patch ESTLOOP: the hidden columns live on the table (data-gcoff) — a row drawn after the last tick is hidden too, no shifted cells */""")
rep("""  hs.forEach(function(th, i){ mark(th, 'data-gcopt', off[i]); });""",
"""  var offs = off.map(function(o, i){ return o ? '|' + (i + 1) + '|' : ''; }).join(''); if ((t.getAttribute('data-gcoff') || '') !== offs) { if (offs) t.setAttribute('data-gcoff', offs); else t.removeAttribute('data-gcoff'); }   /* patch ESTLOOP */
  hs.forEach(function(th, i){ mark(th, 'data-gcopt', off[i]); });""")

# ---------- the new file ----------
rep("""<script src="rowfix.js"></script>""",
"""<script src="estloop.js"></script>   <!-- patch ESTLOOP: estimate → Pipeline only through ✅ Approvals; Bidding until an estimate is posted -->
<script src="rowfix.js"></script>""")

for old, new in R:
    c = src.count(old)
    assert c == 1, ('anchor count != 1', c, old[:90])
for old, new in R:
    src = src.replace(old, new, 1)
# marker
src = src.replace("var BUSY = false, QUIET = false, OWNW = 0;", "var BUSY = false, QUIET = false, OWNW = 0;   " + MARK, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched (%d edits)' % len(R))
