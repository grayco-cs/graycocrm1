#!/usr/bin/env python3
"""patch_QBJOB.py [index.html] — __GC_PATCH_QBJOB__ — imported customer invoices and bills find their job by what they say.
Owner 12/28: imported customer invoices sat on the wrong job. The importer put them on the customer's one job by the customer's name, though
the memo named another address, another town, or a job still in the pipeline; bills came in without memo or job.
 1. What the text itself says decides: the job's number, a claim number, a street address of exactly one job, or the job picked on the
    line. The customer's name alone never does. Another street, place or town than the job's: never that job, by no other way either.
    A pipeline job never gets a customer invoice by itself. (_lib/billmatch.js "place", used by _lib/matchok.js; both inlined here.)
 2. The importers keep memo, lines, line customer / job and class; a report imported again fills them in on bills already there.
 3. Match & approve: customer invoices with no job are asked too, and a tab lists the ones that look like they are on the wrong job.
    Nothing moves until a person presses; every move can be undone.
Also brings the inlined copies of billmatch.js, matchok.js, jobmatch.js and tools/matchok_tail.js up to date. A second run: "already patched".
Tests: tools/tests/test_QBJOB_fn.mjs, tools/tests/test_QBJOB.mjs."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(path, encoding='utf-8').read()
INVLINK_NEW = '''/* QBJOB (owner 12/28): never a job its text contradicts (another street, place, town or claim), never a pipeline job; a claim number, an address of
   exactly one job or the job picked on the line is sure by itself */
function sureJob(inv, projects, opts){
  var m = match(inv, projects, opts), p = m.level === 'sure' ? m.top.p : null, PL = typeof W !== 'undefined' && W && W._gcBillMatch && W._gcBillMatch.place; if (!PL) return p;
  if (p && PL.blocked(inv, p, projects)) p = null;
  if (!p) { var f = PL.find(inv, projects); if (f.certain) p = arr(projects).filter(function(x){ return s(x.id) === f.pid && liveJob(x) && !(opts && opts.isDeleted && opts.isDeleted(x.id)); })[0] || null; }
  return p;
}'''
SURE_OLD = "var SURE_HOW = /^(po|qbnum|jobnum|invnum|invoice|approved|picked|manual)$/;"
SURE_NEW = "var SURE_HOW = /^(po|qbnum|jobnum|invnum|invoice|approved|picked|manual|address|claim|linejob)$/;   /* QBJOB: + an address of exactly one job, a claim number, the job picked on the line */"
if '__GC_PATCH_QBJOB__' in src:
    print('already patched'); sys.exit(0)

def read(*p): return open(os.path.join(ROOT, *p), encoding='utf-8').read()
def rep(old, new, n=1):
    global src
    assert src.count(old) == n, (src.count(old), old[:120])
    src = src.replace(old, new)
def sync(sid, text, first):
    """the script block <script id=sid> carries this file word for word"""
    global src
    i = src.index('<script id="%s"' % sid); a = src.index('>', i) + 1; b = src.index('</script>', a)
    a = src.index(first, a, b); src = src[:a] + text.strip('\n') + '\n' + src[b:]

for sid, f in (('gc-patch-billmatch', 'billmatch'), ('gc-patch-matchok', 'matchok'), ('gc-patch-jobmatch', 'jobmatch')):
    sync(sid, read('netlify', 'functions', '_lib', f + '.js'), '/* netlify/functions/_lib/' + f + '.js')
i = src.index('<script id="gc-patch-matchok-screen">')
src = src[:i] + read('tools', 'matchok_tail.js').strip('\n') + src[src.index('</script>', i) + 9:]

# ── the accounting import (QBCSV): the text first, then the older ways, never against the text ──
rep('''function matchJob(input, ctx){
  input = input || {}; ctx = ctx || {};
  var JMq = W._gcJobMatch,''', '''/* __GC_PATCH_QBJOB__ (owner 12/28): what the row itself says about its place decides (its job number, a claim number, a street address of
   exactly one job, the job picked on the line); a job its text contradicts, a pipeline job for a customer invoice, and the customer's name
   alone are never an answer — then: no job, and the likely ones as suggestions */
function placeRec(input){ return { type: input.side === 'income' ? 'client' : 'sub', qbKind: s(input.kind), memo: s(input.memo), words: s(input.desc), qbCust: s(input.cust), qbClass: s(input.klass), client: input.side === 'income' ? s(input.name) : '', sub: input.side === 'income' ? '' : s(input.name), lines: (input.lines || []).map(function(l){ return { desc: s(l.desc), memo: s(l.memo), customer: s(l.cust), cls: s(l.klass) }; }) }; }
function matchJob(input, ctx){
  input = input || {}; ctx = ctx || {};
  var r = matchJobJM(input, ctx), PL = W._gcBillMatch && W._gcBillMatch.place; if (!PL) return r;
  try {
    var P = ctx.projects || ctx.qjP || (ctx.qjP = (ctx.jobs || []).map(function(j){ return j.p; })), rec = placeRec(input), f = PL.find(rec, P), J = null, by = {};
    P.forEach(function(p){ if (p) by[s(p.id)] = p; }); J = r.pid ? by[s(r.pid)] : null;
    var bad = J ? PL.blocked(rec, J, P) : ''; if (J && !bad && r.how === 'customer') bad = 'only the customer\\'s name points to it';
    if (f.certain && (!r.pid || r.pid === f.pid || !/^(po|qbnum|jobnum|invnum|invoice|approved)$/.test(r.how))) return { pid: f.pid, conf: 98, how: f.how === 'address' && r.how === 'po' && r.pid === f.pid ? 'po' : f.how, why: f.why, place: f.place, work: f.work, cands: r.cands && r.cands.length ? r.cands : [{ pid: f.pid, score: 98, how: f.how, why: f.why, name: s(by[f.pid] && by[f.pid].name) }] };
    if (f.certain && r.pid && r.pid !== f.pid) bad = bad || f.why + ' (' + s(by[f.pid] && by[f.pid].name) + ')';
    if (r.pid && !bad) return r;
    var C = f.cands.slice(), add = function(c){ if (!c || !s(c.pid) || C.some(function(k){ return s(k.pid) === s(c.pid); })) return; var b = by[s(c.pid)] ? PL.blocked(rec, by[s(c.pid)], P) : ''; C.push(b ? Object.assign({}, c, { score: 20, why: s(c.why) + ' — but ' + b }) : c); };
    if (J) add({ pid: r.pid, name: s(J.name), score: 50, how: r.how, why: s(r.why) });
    (r.cands || []).forEach(add); if (input.side === 'income') PL.custJobs(rec, P).forEach(add);
    C.sort(function(a, b){ return b.score - a.score; });
    var why = bad ? s(r.why) + ' — but ' + bad + ': pick the job' : f.noJobAt ? f.why + ' — make the job from it, or pick one' : f.why || r.why;
    return Object.assign({}, r, { pid: '', guess: '', noBasis: !!(bad || r.noBasis), conf: C[0] ? Math.min(num(C[0].score), 95) : 0, how: bad ? 'contra' : r.how, why: why, noJobAt: f.noJobAt, place: f.place, work: f.work, cands: C.slice(0, 5) });
  } catch (e) { return r; }
}
function matchJobJM(input, ctx){
  input = input || {}; ctx = ctx || {};
  var JMq = W._gcJobMatch,''')
rep("function bmOk(inv, p){ var B = W && W._gcBillMatch; return !B || !p || B.ok(inv, p); }", "function bmOk(inv, p, projects){ var B = W && W._gcBillMatch; return !B || !p || B.ok(inv, p, projects); }")
rep("if (m.level === 'sure' && !bmOk(inv, top.p)) {", "if (m.level === 'sure' && !bmOk(inv, top.p, projects)) {")
rep("!client && !bmOk(inv, top.p)) { level = 'likely'", "!client && !bmOk(inv, top.p, projects)) { level = 'likely'")
rep("name: rec.name, side: rec.side, num: rec.num }, { jobs: jobs, memoMap: ctx.memoMap });", "name: rec.name, side: rec.side, num: rec.num, kind: rec.kind }, ctx.qjC || (ctx.qjC = { jobs: jobs, memoMap: ctx.memoMap }));")
rep("side: isClientRec(x) ? 'income' : 'cost', num: q.num,", "side: isClientRec(x) ? 'income' : 'cost', num: q.num, kind: s(x.qbKind),")

# ── the older invoice linker (INVLINK): a sure job is never one the text contradicts, nor a pipeline job ──
rep("function sureJob(inv, projects, opts){ var m = match(inv, projects, opts); return m.level === 'sure' ? m.top.p : null; }", INVLINK_NEW)
# ── the invoice screens' own finder ──
rep('''  if(window._gcBillMatch && !(/^(client|customer|client-review)$/i.test(String(inv.type||'')) ||''', '''  if(window._gcBillMatch && window._gcBillMatch.place && window._gcBillMatch.place.blocked(inv, best[0].p)) return null;   /* QBJOB: its text names another place, or the job is still in the pipeline */
  if(window._gcBillMatch && !(/^(client|customer|client-review)$/i.test(String(inv.type||'')) ||''')
# ── the simple accounting page: an address / claim number / line job is certain now (tools/acctsimple_block.js the same) ──
rep(SURE_OLD, SURE_NEW)

# ── the older importer: memo, line customer / job and class stay on the record; a second import fills them in, then looks for the job again ──
rep("  memo:     ['memo/description','memo','description','product/service description','message'],\n  due:", "  memo:     ['memo/description','memo','description','product/service description','message'],\n  linecust: ['customer','customer:job','customer/job','customer:project','customer/project','customer full name','project','job','billable to'],   /* QBJOB: beside a Vendor / Name column, the line's customer / job */\n  klass:    ['class','class full name','location','location full name'],\n  due:")
rep("function fieldOf(h){ h=low(h).replace(/\\s+/g,' '); for(var f in QB_FIELDS)", "function lineCustCol(row, map){ if(!map || map.name===undefined) return map; row.forEach(function(h, j){ h=low(h).replace(/\\s+/g,' '); if(map.linecust===undefined && j!==map.name && QB_FIELDS.linecust.indexOf(h)>=0) map.linecust=j; if(map.linecust===map.name) delete map.linecust; }); return map; }\nfunction fieldOf(h){ h=low(h).replace(/\\s+/g,' '); for(var f in QB_FIELDS)")
rep("    if(hits>=2 && (!best || hits>best.hits)) best={ row:i, map:map, hits:hits, headers:rows[i] };", "    if(map.name!==undefined && QB_FIELDS.linecust.indexOf(low(rows[i][map.name]).replace(/\\s+/g,' '))>=0) rows[i].some(function(h, j){ if(j!==map.name && /^(name|vendor|vendor name|payee|payee name|display name|vendor display name)$/.test(low(h).replace(/\\s+/g,' '))){ map.linecust=map.name; map.name=j; return true; } return false; });   /* QBJOB: Customer | Vendor */\n    lineCustCol(rows[i], map);\n    if(hits>=2 && (!best || hits>best.hits)) best={ row:i, map:map, hits:hits, headers:rows[i] };")
rep("rec.name=g('name')||curName; rec.memo=g('memo'); rec.due=", "rec.name=g('name')||curName; rec.memo=g('memo'); rec.cust=g('linecust')||(rec.name.indexOf(':')>0?rec.name:''); rec.klass=g('klass'); rec.due=")
rep("window._gcQbCsvApply = async function(plan){\n", '''/* QBJOB: what the row says about its job, kept on the record: fills blanks only, never overwrites; with no job yet the matcher looks again */
function qjKeep(t, r){
  if(!t || !r) return false; var ch=false, put=function(f, v){ v=s(v); if(v && !s(t[f])){ t[f]=v; ch=true; } };
  if(!/^(invoice|salesreceipt|bill|expense|check|vendorcredit)$/.test(s(r.kind))) return false;
  put('qbMemo', r.memo); put('qbCust', r.cust); put('qbClass', r.klass); put('qbKind', r.kind); put('qbNum', r.num);
  if(!(Array.isArray(t.qbLines) && t.qbLines.length) && (s(r.memo)||s(r.cust)||s(r.klass))){ t.qbLines=[{ desc:s(r.memo).slice(0,300), customer:s(r.cust), cls:s(r.klass), account:s(r.account), amount:num(r.amount) }]; ch=true; }
  return ch;
}
function qjFind(t, r){
  if(!t || s(t.pid) || t.noAutoLink || t.pidManual || !window._gcQbMatch) return null;
  var inc=isClientLike(t)&&!isSubInv(t); try { var m=window._gcQbMatch.matchJob({ memo:s(t.qbMemo), cust:s(t.qbCust), klass:s(t.qbClass), name:s(inc?t.client:(t.sub||t.vendor)), side:inc?'income':'cost', kind:s(t.qbKind||r&&r.kind), num:s(t.qbNum||t.invNum), lines:(t.qbLines||[]).map(function(l){ return { memo:l.desc, cust:l.customer, klass:l.cls }; }) }, { projects:projects(), memoMap:{} });
    var ok=m && m.pid && /^(po|qbnum|jobnum|invnum|invoice|approved|address|claim|linejob)$/.test(m.how), p=ok?projects().find(function(x){ return x && s(x.id)===s(m.pid); }):null; if(!p) return null;
    t.pid=p.id; t.po=s(p.autoPO||p.po); t.linkedBy='QuickBooks import — '+m.why; t.matchWhy=m.why; delete t.qbNeedsHome; return p; } catch(e){ return null; }
}
window._gcQbCsvApply = async function(plan){
''')
rep("        if(t0 && t0.qbKey!==r.key){ t0.qbKeys=", "        if(t0 && qjKeep(t0, r)){ qjFind(t0, r); t0.updatedAt=nowISO(); if(findIn(I,row.target)){ ch.invs=true; qjCost(t0); } else ch.expenses=true; }   /* QBJOB */\n        if(t0 && t0.qbKey!==r.key){ t0.qbKeys=")
rep("      if(row.rec.kind!=='customer' && row.rec.kind!=='vendor'){ t.qbKeys=(t.qbKeys||[]);", "      if(lst!==C && lst!==V && qjKeep(t, r)){ qjFind(t, r); if(lst===I) qjCost(t); }   /* QBJOB */\n      if(row.rec.kind!=='customer' && row.rec.kind!=='vendor'){ t.qbKeys=(t.qbKeys||[]);")
rep("  var findIn=function(list, t){ return list.find(function(x){ return x && t && (x.id===t.id); }); };\n", '''  var findIn=function(list, t){ return list.find(function(x){ return x && t && (x.id===t.id); }); };
  /* QBJOB: a bill on a job carries its one job cost row (the same id the newer import uses, so it is never there twice) */
  function qjCost(b){ if(!b || !s(b.pid) || !/^(sub|supplier)$/i.test(s(b.type))) return; var x=E.find(function(e){ return e && s(e.subInvId)===s(b.id); }); if(x){ if(!s(x.pid)){ x.pid=b.pid; x.po=b.po||''; x.updatedAt=nowISO(); ch.expenses=true; } return; } var c0=null; try{ c0=window._gcCostRowFor?window._gcCostRowFor(E,b):null; }catch(e){} if(c0){ c0.subInvId=b.id; c0._fromSub=true; ch.expenses=true; return; }
    var pd=b.paid===true||/^paid$/i.test(s(b.status)); E.push({ id:'EXPQ-'+b.id, pid:b.pid, subInvId:b.id, _fromSub:true, type:'expense', vendor:b.sub, payee:b.sub, desc:'Sub Invoice: '+s(b.desc), po:b.po||'', amt:b.amt, amount:b.amt, category:b.payeeType==='supplier'?'Materials':'Subcontractor', status:pd?'paid':'pending', date:b.date||b.recvDate||'', direction:'out', isIncome:false, source:'quickbooks', qbKey:b.qbKey, qbNum:b.qbNum||b.invNum||'', enteredAt:nowISO() }); ch.expenses=true; }
''')
rep("rec.linkedBy='QuickBooks history import (the customer\\'s only job)'; } else rec.qbNeedsHome=true;", "rec.linkedBy='QuickBooks history import (its text names this job)'; } else rec.qbNeedsHome=true;")
rep("      histMark(rec);\n      if(HIST && rec.type==='client'){", "      histMark(rec); qjKeep(rec, r);   /* QBJOB */\n      if(qjFind(rec, r)){ if(rec.type!=='client') qjCost(rec); }\n      if(HIST && rec.type==='client' && !rec.pid){")
rep("due:r.due, open:r.open, memo:r.memo }, recordId:recId||''", "due:r.due, open:r.open, memo:r.memo, cust:r.cust, klass:r.klass }, recordId:recId||''")
rep("desc:'QuickBooks bill'+(q.num?' #'+q.num:''), recvDate:q.date||today()", "desc:'QuickBooks bill'+(q.num?' #'+q.num:'')+(q.memo?' — '+q.memo:''), qbMemo:s(q.memo), qbCust:s(q.cust), qbClass:s(q.klass), qbKind:'bill', recvDate:q.date||today()")

# ── Accounting → Match: its filter row gets "Wrong job?" (tools/acctui_tail.js the same) ──
rep('var MOKSUB = { q: 1, done: 1, rules: 1, pnl: 1 };', 'var MOKSUB = { q: 1, done: 1, wrong: 1, rules: 1, pnl: 1 };')
rep("['done', 'Filed by the CRM', 'mok'], ['auto',", "['done', 'Filed by the CRM', 'mok'], ['wrong', 'Wrong job?', 'mok'], ['auto',")

open(path, 'w', encoding='utf-8').write(src)
print('patched')
