#!/usr/bin/env python3
# patch JOBMATCH (owner 12/9, ✅ Approvals screenshot: two Q&A Construction bills, "QuickBooks bill #1530 — 214 Lakeview rd Somerville tn
# 38068 …" and "#1531 — 214 Lakeview rd …", each "✓ matched" to another job — "These matches jobs wrong from invoices this can't happen it
# should be matching from address pos and dates on invoices").
#
#  0. <script id="gc-patch-jobmatch"> = netlify/functions/_lib/jobmatch.js (window._gcJobMatch): THE ONE job matcher — the job's PO /
#     number on the document → the job's exact street address (Rd = Road …, ZIP agreeing) → the ONE job active on the date with that sub
#     on it. Only one certain job is placed by itself; a document naming another job's address / PO is never put on the guessed job.
#  1. the sub-invoice router (_gcMatchSubInvoice): the matcher has the last word (address / PO / date → certain; a conflict → a guess).
#  2. QuickBooks CSV import (_gcQbMatch.matchJob, money out): the matcher's certain job first; a remembered rule / PO / any answer whose
#     job the bill's address or PO contradicts → no job (a question, the matcher's candidates).
#  3. MONEY's card / receipt suggestions: the same (a store's own street in its memo never counts).
#  4. "🔧 Sub Invoices to Approve" cards: the reason ("✓ matched by address 214 Lakeview Rd" / "by PO …" / "✓ job picked by …"),
#     "❓ Needs a job" (what was found, "No job at …", a picker with the best candidates), "⚠ Job doesn't match the invoice address —
#     pick the job" (Approve held). The ✅ Approvals list row (rowSub) shows the same and holds Approve; its job pick is stamped.
#  5. tools/jobmatch_tail.js: the card parts, the pick (invoice + approval row + its Sub Invoice expense, who / when), the Approve guard.
# Every anchor must occur exactly once. usage: python3 tools/patch_JOBMATCH.py [index.html]  (idempotent: "already patched" on a rerun)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_JOBMATCH__'
src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
JMJS = rd('netlify/functions/_lib/jobmatch.js').rstrip('\n')
TAIL = rd('tools/jobmatch_tail.js').rstrip('\n')
assert '</script' not in JMJS.lower()

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:140]); src = src.replace(a, b)

# ── 0. the matcher, before MATCHOK / BILLMATCH ──
rep('<script id="gc-patch-matchok">\n', '<script id="gc-patch-jobmatch">\n' + JMJS + '\n</script>\n<script id="gc-patch-matchok">\n')

# ── 1. the sub-invoice router ──
rep("""    result.confidence=Math.max(bestSubScore, bestJobConf);
    result.certain = !!(result.subCertain && result.jobCertain);""",
"""    /* JOBMATCH (owner 12/9): the one matcher has the last word — the bill's PO / exact street address / (neither on it) the one job active
       on its date with this sub on it → that job; a job its address or PO contradicts is never placed by itself */
    try{ var _JMr=window._gcJobMatch; if(_JMr){
      var _jr=_JMr.match(Object.assign({}, inv, { subId: result.subId||inv.subId||'', sub: result.subName||inv.sub||'' }), projects, {});
      result.jobMatch={ by:_jr.by, why:_jr.why, label:_jr.label, noJobAt:_jr.noJobAt };
      if(_jr.certain){ result.pid=_jr.pid; result.jobCertain=true; result.jobConf=Math.max(jobConfPct, 96); delete result.jobGuess; delete result.jobGuessName; delete result.jobNoBasis; }
      else {
        if(result.jobCertain && _JMr.check(inv, result.pid, projects, {}).state==='conflict'){ result.jobGuess=result.pid; result.jobGuessName=(bestJob&&bestJob.name)||''; result.pid=''; result.jobCertain=false; result.jobConflict=true; }
        if(!result.jobCertain && _jr.cands[0] && (!result.jobGuess || result.jobConflict)){ result.jobGuess=_jr.cands[0].pid; result.jobGuessName=_jr.cands[0].name; result.jobConf=Math.min(80, _jr.cands[0].score); }
      }
    } }catch(_jme){}
    result.confidence=Math.max(bestSubScore, bestJobConf);
    result.certain = !!(result.subCertain && result.jobCertain);""")

# ── 2. QuickBooks CSV import: the matcher first; nothing its address / PO contradicts ──
rep("""function matchJob(input, ctx){
  var MO = W._gcMatchOk, r = matchJob0(input, ctx);""",
"""/* patch JOBMATCH (owner 12/9: "it should be matching from address pos and dates on invoices"): money out — the one matcher
   (window._gcJobMatch) first: the bill's PO / exact street address → its job; any other answer (a remembered rule, a near PO) whose job the
   bill's own address or PO contradicts → no job, the matcher's candidates first (a person picks) */
function matchJob(input, ctx){
  input = input || {}; ctx = ctx || {};
  var JMq = W._gcJobMatch, r = matchJobMO(input, ctx);
  if (!JMq || input.side === 'income') return r;
  try {
    var P = ctx.projects || (ctx.jobs || []).map(function(j){ return j.p; });
    var jdoc = { text: [input.memo, input.desc, input.cust, input.klass, input.text].concat((input.lines || []).map(function(l){ return [l.memo, l.desc, l.cust, l.klass].join(' '); })).join(' \\n '), address: '', po: '', date: s(input.date), subName: s(input.name), vendor: s(input.name) };
    var jq = JMq.match(jdoc, P, {});
    var jc = (jq.cands || []).map(function(c){ return { pid: c.pid, score: c.score, how: 'jobmatch', why: c.why, name: c.name }; });
    if (jq.certain && (jq.by === 'po' || jq.by === 'address')) return { pid: jq.pid, conf: 98, how: jq.by === 'po' ? 'po' : 'address', why: jq.why, cands: jc.length ? jc : r.cands || [] };
    if (r.pid && JMq.check(jdoc, r.pid, P, {}).state === 'conflict') return { pid: '', conf: r.conf, how: r.how, noBasis: true, guess: '', why: 'the bill names another job\\'s ' + (jq.found && jq.found.streets && jq.found.streets.length ? 'address (' + jq.found.streets[0] + ')' : 'PO') + ' — ' + jq.why, cands: jc };
    if (!r.pid && jq.noJobAt) return Object.assign({}, r, { why: jq.why, cands: jc.concat((r.cands || []).filter(function(c){ return !jc.some(function(x){ return x.pid === c.pid; }); })).slice(0, 5) });
  } catch (e) {}
  return r;
}
function matchJobMO(input, ctx){
  var MO = W._gcMatchOk, r = matchJob0(input, ctx);""")

# ── 3. MONEY's card / receipt suggestions ──
rep("""function suggest(o){
  o = o || {}; var r = suggest0(o) || {}, MO = W._gcMatchOk;""",
"""/* patch JOBMATCH: the one matcher over the card / receipt suggestion — its PO / exact job street (never a store's own street) places it;
   a suggestion whose job the memo's address / PO contradicts is only a "maybe" for the matcher's job */
function suggest(o){
  o = o || {}; var r = suggestMO(o), JMs = W._gcJobMatch; if (!JMs) return r;
  try {
    var jdoc = { text: [o.memo, o.desc].join(' \\n '), address: '', po: '', date: s(o.date), subName: s(o.vendor), vendor: s(o.vendor || o.desc) }, P = projects(), jq = JMs.match(jdoc, P, {});
    if (jq.certain && (jq.by === 'po' || jq.by === 'address') && openJob(proj(jq.pid))) return { pid: jq.pid, conf: 97, how: jq.by, why: jq.why };
    if (r && r.pid && JMs.check(jdoc, r.pid, P, {}).state === 'conflict') return Object.assign({}, r, { pid: '', cand: jq.cands[0] ? jq.cands[0].pid : '', why: 'maybe: ' + s(jq.why) + ' (not certain — check it)' });
  } catch (e) {}
  return r;
}
function suggestMO(o){
  o = o || {}; var r = suggest0(o) || {}, MO = W._gcMatchOk;""")

# ── 4a. "🔧 Sub Invoices to Approve" cards ──
rep("""        subs.forEach(function(a){
          var job=projects.find(function(p){return p.id===a.pid;});
          html+='<div style="background:#0a1628;border:1px solid #1e3a5f;border-radius:12px;padding:13px;margin-bottom:10px;" data-sub="'+a.invId+'">'+
            '<div style="display:flex;justify-content:space-between;"><span style="color:#fff;font-weight:800;font-size:16px;">'+money(a.amt)+'</span>'+(a.matched?'<span style="color:#22c55e;font-size:11px;">\\u2713 matched</span>':'<span style="color:#f59e0b;font-size:11px;">\\u26A0 check</span>')+'</div>'+
            '<div style="color:#cbd5e1;font-size:13px;margin:3px 0;">'+(a.sub||'Sub')+' \\u2014 '+(job?job.name:'')+'</div>'+
            (a.desc?('<div style="color:#94a3b8;font-size:12px;margin-bottom:8px;">'+a.desc+'</div>'):'')+""",
"""        subs.forEach(function(a){
          var job=projects.find(function(p){return p.id===a.pid;});
          var _jmc=null; try{ _jmc=window._gcJobMatchUI?window._gcJobMatchUI.card(a):null; }catch(_jme){ _jmc=null; }   /* patch JOBMATCH: why it is on this job / needs a job / wrong job */
          html+='<div style="background:#0a1628;border:1px solid #1e3a5f;border-radius:12px;padding:13px;margin-bottom:10px;" data-sub="'+a.invId+'" data-jm-block="'+(_jmc&&_jmc.block?'1':'0')+'">'+
            '<div style="display:flex;justify-content:space-between;gap:8px;"><span style="color:#fff;font-weight:800;font-size:16px;">'+money(a.amt)+'</span>'+(_jmc?_jmc.badge:(a.matched?'<span style="color:#22c55e;font-size:11px;">\\u2713 matched</span>':'<span style="color:#f59e0b;font-size:11px;">\\u26A0 check</span>'))+'</div>'+
            '<div class="gc-jm-job" style="color:#cbd5e1;font-size:13px;margin:3px 0;">'+(a.sub||'Sub')+' \\u2014 '+(job?job.name:'')+'</div>'+
            (a.desc?('<div style="color:#94a3b8;font-size:12px;margin-bottom:8px;">'+a.desc+'</div>'):'')+
            (_jmc&&_jmc.body?_jmc.body:'')+""")
rep("""        row.querySelector('._pcSubY').onclick=function(){ var _an=prompt(""",
"""        var _jmY=row.querySelector('._pcSubY'); if(_jmY && row.getAttribute('data-jm-block')==='1'){ _jmY.disabled=true; _jmY.style.opacity='0.45'; _jmY.title='Pick the job first'; }   /* patch JOBMATCH */
        row.querySelector('._pcSubY').onclick=function(){ var _an=prompt(""")

# ── 4b. the ✅ Approvals list row of a sub invoice ──
rep("""    escalated: false, chain: a.kickedBackToPm ? '↩ sent back by ' + s(a.deniedBy) : '',
    approve: mine || adminLike() ? { l: '✅ Approve',""",
"""    escalated: false, chain: (function(){ var v = null; try { v = W._gcJobMatchUI ? W._gcJobMatchUI.state(a) : null; } catch (e) {} var j = !v ? '' : v.state === 'conflict' ? '⚠ Job doesn\\'t match the invoice ' + (/PO/.test(v.label) ? 'PO' : 'address') + ' — pick the job (' + v.why + ')' : v.state === 'none' ? '❓ Needs a job' + (v.noJobAt ? ' — No job at ' + v.noJobAt + ': pick a job or create one' : v.found ? ' (' + v.found + ')' : '') : v.label;   /* patch JOBMATCH */
      return [j, a.kickedBackToPm ? '↩ sent back by ' + s(a.deniedBy) : ''].filter(Boolean).join(' · '); })(),
    approve: (mine || adminLike()) && !(W._gcJobMatchUI && W._gcJobMatchUI.block(id)) ? { l: '✅ Approve',""")
rep("""f: function(){ return call('_gcPmDecideSub', id, true, ''); } } : null, jobPick: s(a.pid) ? '' : 'sub',""",
"""f: function(){ return call('_gcPmDecideSub', id, true, ''); } } : null, jobPick: s(a.pid) && !(W._gcJobMatchUI && W._gcJobMatchUI.block(id)) ? '' : 'sub',""")
rep("""    try { if (W._setInvoices) W._setInvoices(function(list){ return (list || []).map(function(iv){ return iv && s(iv.id) === r.id ? Object.assign({}, iv, { pid: pid }) : iv; }); }); } catch (e) { warn(e); }
  }""",
"""    try { if (W._setInvoices) W._setInvoices(function(list){ return (list || []).map(function(iv){ return iv && s(iv.id) === r.id ? Object.assign({}, iv, { pid: pid }) : iv; }); }); } catch (e) { warn(e); }
    try { if (pid && W._gcJobMatchUI) W._gcJobMatchUI.stamp(r.id, pid, 'approvals list'); } catch (e) { warn(e); }   /* patch JOBMATCH: a person's pick, who / when */
  }""")

# ── 5. the page part (after the last script) ──
i = src.rfind('</script>'); assert i > 0; i += len('</script>')
src = src[:i] + '\n' + TAIL + src[i:]
assert MARK in src
open(INDEX, 'w', encoding='utf-8').write(src)
print('patched JOBMATCH')
