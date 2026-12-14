#!/usr/bin/env python3
"""patch NOAUTOACTIVE (owner 12/14, a fire job at 0 % with no contract kept turning ACTIVE by itself).

Owner's rule: a job with no schedule entries stays Approved. It moves to Active by itself only when a REAL schedule
entry is made for that job (linked by the job's id, not cancelled / deleted / a suggestion / an automatic row), or
when its progress goes above 0 %. A start date that came is not work. A status a person set by hand is never moved
by the schedule rows that were already there; only a schedule entry made after that, or progress above 0 %.
When every schedule entry of a job that the CRM itself moved to Active is gone and progress is 0, it goes back to
where it was (never undoing a person's status).

What was wrong (patch AUTOSTAGE's isWork / plan, patch STATUSAUTO's next):
  - template SUGGESTIONS (draft rows "nothing is on the schedule until they are added") counted as work
  - the job's own automatic "Start — <job>" milestone counted as work when its _autoBookend marker was lost in a sync
  - a signed job moved to Active when its start date came (no schedule entry at all)
  - STATUSAUTO's fallback moved an Approved job to Active on its start date
Run twice: the second run prints "already patched".
"""
import sys, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'index.html'
MARK = '/* patch NOAUTOACTIVE */'

src = PATH.read_text(encoding='utf-8')
if 'patch NOAUTOACTIVE' in src:
    print('already patched')
    sys.exit(0)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('anchor found %d times (want %d): %r' % (n, count, old[:120]))
    src = src.replace(old, new)

# 1. AUTOSTAGE: non-work titles / types (a bid review, a review) never count
rep("var NOT_WORK_T = /^(meeting|appointment|appt|reminder|inspection|estimate|estimating|walk|site[ _-]?walk|pre[ _-]?bid|prebid|consult|call|follow[ _-]?up|note|todo)$/;",
    "var NOT_WORK_T = /^(meeting|appointment|appt|reminder|inspection|estimate|estimating|walk|site[ _-]?walk|pre[ _-]?bid|prebid|consult|call|follow[ _-]?up|note|todo|bid|bid[ _-]?review|review|task|fyi)$/;   " + MARK)
rep("var NOT_WORK_TITLE = /\\bpre[ -]?bid\\b|",
    "var NOT_WORK_TITLE = /\\bbids?\\b|\\breview\\b|\\bpre[ -]?bid\\b|")

# 2. AUTOSTAGE: only a real schedule entry is work
rep("""function isWork(x){
  if (!x || typeof x !== 'object' || x.deleted === true || x._deleted === true || /cancel|void|deleted/i.test(s(x.status))) return false;
  if (x._autoBookend) return false;   /* the job's own Start / Finish rows (made from its dates) — not a PM scheduling work */
""", """/* patch NOAUTOACTIVE: rows that are NOT a real schedule entry — a template suggestion (draft, not added on the job), a row
   the CRM made by itself (the job's own Start / Finish milestone, even when its _autoBookend marker was lost in a sync,
   automations / system rows), an archived / declined / removed row, a row with no date */
var NA_AUTO_BY = /^(auto|automations?|automatic|system|template|crm|job (start|end) date)$/i;
function notReal(x){
  if (x.archived === true || x._isDraft === true || x.suggested === true || x.draft === true) return true;
  if (/declin|removed|archiv|reject|deleted|cancel|void/i.test(s(x.status))) return true;
  try { if (W._gcSchedDraft && W._gcSchedDraft(x)) return true; } catch (e) {}
  if (x._auto === true || x.auto === true || x.autoMade === true) return true;
  var accepted = x.draft === false || !!s(x.acceptedBy);
  if (!accepted && (NA_AUTO_BY.test(s(x.by)) || NA_AUTO_BY.test(s(x.createdBy)))) return true;
  if (/from the job.s (start|end) date/i.test(s(x.notes))) return true;
  if (/^milestone$/i.test(s(x.type || x.kind)) && /^\\s*(start|finish)\\s*[\\u2014\\u2013-]/i.test(s(x.title || x.name))) return true;
  if (!ymd(x.date || x.start || x.startDate)) return true;
  return false;
}
/* when a schedule row was made (its own stamp, or the time in its SCH… id) */
function rowAt(x){
  var t = Math.max(ts(x.createdAt), ts(x.created), ts(x.addedAt), ts(x.acceptedAt));
  if (!t) { var m = /^SCH([0-9a-z]{8})/i.exec(s(x.id)); if (m) { var n = parseInt(m[1], 36); if (n > 1.5e12 && n < 4e12) t = n; } }
  return t;
}
function autoBy(b){ return /^(auto|gate|hazgate|hazard)$/i.test(s(b)) || /\\bauto|automatic|robot|system|\\bcrm\\b/i.test(s(b)); }
/* the job's current status was set by a person (the status picker's stamp is newer than the CRM's last automatic move) → its time */
function manualAt(p){
  var fe = p && p._fe && p._fe.status; if (!fe || typeof fe !== 'object' || autoBy(fe.by)) return 0;
  var f = ts(fe.at); if (!f) return 0;
  var a = 0; arr(p.statusLog).forEach(function(x){ if (x && autoBy(x.by)) a = Math.max(a, ts(x.at)); });
  return f >= a ? f : 0;
}
/* a person's status: only schedule entries made after it move the job on */
function afterManual(p, rows){ var m = manualAt(p); return m ? arr(rows).filter(function(x){ return rowAt(x) > m; }) : rows; }
/* the CRM's own move to Active from the schedule (never a person's) — the last status change */
function autoActiveMove(p){
  var L = arr(p && p.statusLog), x = L[L.length - 1];
  if (!x || !autoBy(x.by) || low(x.to) !== low(p.status) || !/^work is scheduled/i.test(s(x.why))) return null;
  if (manualAt(p) > ts(x.at)) return null;
  return x;
}
function isWork(x){
  if (!x || typeof x !== 'object' || x.deleted === true || x._deleted === true || /cancel|void|deleted/i.test(s(x.status))) return false;
  if (x._autoBookend) return false;   /* the job's own Start / Finish rows (made from its dates) — not a PM scheduling work */
  if (notReal(x)) return false;   /* patch NOAUTOACTIVE */
""")

# 3. AUTOSTAGE plan: a person's status / no start-date move / back from an automatic Active whose work is gone
rep("""    var _dw = W._gcDupFixCore ? W._gcDupFixCore.stageWork(work, !!sg, r) : work;   /* patch DUPFIX""",
    """    var _dw = W._gcDupFixCore ? W._gcDupFixCore.stageWork(work, !!sg, r) : work; _dw = afterManual(p, _dw);   /* patch NOAUTOACTIVE: a person's status — only work scheduled after it */   /* patch DUPFIX""")
rep("""    else if (sg && start && start <= today()) { to = 'active'; why = 'the start date ' + start + ' came on a signed job'; }
""", """    /* patch NOAUTOACTIVE: a start date that came is not a schedule entry — the job stays Approved */
""")
rep("""  var o = null;
  if (to && TO_RANK[to] > r) o = { pid: s(p.id), from: s(p.status || p.stage), to: to, why: why };
""", """  var o = null;
  if (to && TO_RANK[to] > r) o = { pid: s(p.id), from: s(p.status || p.stage), to: to, why: why };
  /* patch NOAUTOACTIVE: the CRM moved it to Active from the schedule, every entry is gone now, progress 0 → back */
  if (!o && r === 3 && !(pct > 0) && schedAll().length) {
    var _am = autoActiveMove(p);
    if (_am) {
      var _fr = rankOf({ status: _am.from }), _back = _fr >= 0 && _fr < 3 ? s(_am.from) : 'approved';
      var _left = W._gcDupFixCore ? W._gcDupFixCore.stageWork(work, !!sg, _fr) : work;
      if (!_left.length) o = { pid: s(p.id), from: s(p.status || p.stage), to: _back, why: 'no work on the schedule any more (progress 0 %)', back: true };
    }
  }
""")

# 4. STATUSAUTO fallback: progress only
rep("""  if (i < 3 && (pct > 0 || (start && start <= today() && i >= 2))) { to = 'active'; why = pct > 0 ? 'progress is ' + pct + ' %' : 'the start date ' + start + ' came'; }""",
    """  if (i < 3 && pct > 0) { to = 'active'; why = 'progress is ' + pct + ' %'; }   /* patch NOAUTOACTIVE: a start date that came is not work */""")

# 5. the signature paths' fallback (no AUTOSTAGE on the page): Approved, never Active
src, n = re.subn(r"(W\._gcAutoStage \? W\._gcAutoStage\.signedStage\((\w+)\) : )'active'\)", r"\1'approved')", src)
if n < 4:
    sys.exit('signedStage fallbacks found %d' % n)

# 6. header line
rep("""   Console: _gcAutoStage.plan(job) · .price(job) · .why(id) · .run() · .last() ── */""",
    """   patch NOAUTOACTIVE (owner 12/14): Active only from a REAL schedule entry linked by the job's id (never a template
   suggestion, the automatic Start / Finish milestone, an automations row, a cancelled / declined / undated row, a bid
   review) or progress above 0 % — a start date that came is not work. A status a person picked is moved only by work
   scheduled after it. An automatic Active whose schedule entries are all gone (progress 0) goes back where it was.
   Console: _gcAutoStage.plan(job) · .price(job) · .why(id) · .run() · .last() ── */""")

PATH.write_text(src, encoding='utf-8')
print('patched NOAUTOACTIVE (signedStage fallbacks: %d)' % n)
