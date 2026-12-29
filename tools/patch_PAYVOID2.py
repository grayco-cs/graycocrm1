#!/usr/bin/env python3
"""tools/patch_PAYVOID2.py [dir] — patch PAYVOID2: after a payroll run is voided (run after tools/patch_PAYVOID.py and tools/patch_CLOCKMERGE.py). In index.html:
  - the payroll account: each run draws its take-home once (an edited run only the difference); ⊘ Void asks whether the checks were cashed and puts the money
    back when they were not; an approved run that is deleted gives it back too;
  - ⊘ Void says when the run already went to ADP; a run that went to ADP is voided, not deleted;
  - the ADP sheet of a voided or changed run makes no file and is not marked Ready or Sent (the rule: payreview-ui.js adpCheck);
  - Timesheets: a clock-out the office takes away is marked as taken away.
The corrections of a week that is paid again are in payexact-core.js. tools/paymanual_tail.js and tools/adppay_block.js hold the same words. Idempotent: a second run says "already patched"."""
import os, sys
D = sys.argv[1] if len(sys.argv) > 1 else '.'
F = lambda *a: os.path.join(D, *a)
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, t): open(p, 'w', encoding='utf-8', newline='').write(t)
t = rd(F('index.html'))
if 'patch PAYVOID2' in t: print('already patched'); sys.exit(0)
C = {k: rd(F('tools', k)) for k in ('paymanual_tail.js', 'adppay_block.js')}
def rep(a, b, copy=None):
    global t
    assert t.count(a) == 1, (t.count(a), a[:140]); t = t.replace(a, b)
    if copy: assert C[copy].count(a) == 1, (copy, C[copy].count(a), a[:140]); C[copy] = C[copy].replace(a, b)

# ── the payroll account ──
rep("""  // Generic money out of the cash account (owner draw, operating expense).
""", """  /* patch PAYVOID2: what one payroll run has taken from the payroll account; was = its take-home when it was drawn (older movements carry no run) */
  function drawOf(l, run, was){
    var id=String(run.id), c2=function(v){ return Math.round((parseFloat(v)||0)*100); }, mine=l.filter(function(m){ return m && m.runId===id; });
    if(!mine.length && was!=null){ var head='Payroll '+run.from+' \\u2192 '+run.to+' (', o=l.filter(function(m){ return m && !m.runId && m.kind==='payroll' && m.date===run.payDate && String(m.note||'').indexOf(head)===0 && c2(m.amount)===-c2(was); })[0]; if(o) mine=[o]; }
    return { rows:mine, amount:-mine.reduce(function(t,m){ return t+c2(m.amount); },0)/100 };
  }
  window._gcPayrollDrawn = function(run, was){ return drawOf(ledger(), run, was).amount; };
  /* the run takes `net` in all: only the difference is written; 0 = everything back */
  window._gcPayrollDraw = function(run, net, was, opts){
    opts=opts||{}; var l=ledger(), d=drawOf(l, run, was), diff=Math.round(((parseFloat(net)||0)-d.amount)*100)/100; if(!diff) return 0;
    d.rows.forEach(function(m){ if(!m.runId) m.runId=String(run.id); });
    l.unshift({ id:'mv'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), at:new Date().toISOString(), account:'payroll', amount:-diff, kind:'payroll', runId:String(run.id), date:opts.date||run.payDate, who:opts.who||'',
      note:opts.note||('Payroll '+run.from+' \\u2192 '+run.to) }); saveLedger(l); return diff;
  };
  // Generic money out of the cash account (owner draw, operating expense).
""")
rep("""  try{ if(window._gcRecordPayroll) window._gcRecordPayroll(t.net, {""", """  try{ if(window._gcPayrollDraw && run.id) window._gcPayrollDraw(run, t.net, run.reopenNet, { date:run.payDate, who:P.me(), note:'Payroll '+run.from+' → '+run.to+' ('+lines.length+' checks'+(run.reopenNet!=null?', after an edit':'')+')' });   /* patch PAYVOID2: once per run */
    else if(window._gcRecordPayroll) window._gcRecordPayroll(t.net, {""")
P = 'paymanual_tail.js'
rep("r.reopenedFrom = st; r.reopenedForEdit = now;", "r.reopenedFrom = st; r.reopenNet = t.net; r.reopenedForEdit = now;", P)

# ── void and delete ──
rep("""W._gcPayRunDelete = async function(runId, opts){
""", """/* patch PAYVOID2: did this run go to ADP: { how, from, to, at, by } or null */
async function adpOf(id){
  var a = {}; try { a = (await P().settings()).adp || {}; } catch(e){}
  var per = a.periods || {}, out = null;
  Object.keys(per).forEach(function(k){
    var x = per[k]; if(!x || String(x.fromRun || '').split(/,\\s*/).indexOf(String(id)) < 0) return; var st = low(x.status);
    var file = (Array.isArray(a.sendLog) ? a.sendLog : []).filter(function(f){ return f && f.period === x.id && (!f.run || String(f.run).split(/,\\s*/).indexOf(String(id)) >= 0); }).slice(-1)[0], h = (x.history || []).filter(function(q){ return q && q.to === 'sent'; }).slice(-1)[0];
    if(st === 'sent' || st === 'paid') out = { how:st, from:x.start, to:x.end, at:(h && h.at) || x.sentAt || '', by:(h && h.by) || '' };
    else if(file && !out) out = { how:'file', from:x.start, to:x.end, at:file.at || '', by:file.by || '' };
  });
  if(!out) (Array.isArray(a.sendLog) ? a.sendLog : []).forEach(function(f){ if(f && f.run && String(f.run).split(/,\\s*/).indexOf(String(id)) >= 0) out = { how:'file', from:'', to:'', at:f.at || '', by:f.by || '' }; });
  return out;
}
function adpWords(x){ return !x ? '' : (x.how === 'file' ? 'The ADP file of this run was already downloaded' : 'This run was already sent to ADP') + (x.at ? ' on '+String(x.at).slice(0,10) : '') + (x.by ? ' by '+x.by : '') + '. Voiding it here does not stop it at ADP: call ADP as well.'; }
W._gcPayRunDelete = async function(runId, opts){
""", P)
rep("""  var t = runTotals(r), st = low(r.status), n = (r.lines||[]).length;
  var q = 'Delete the payroll""", """  if(wasBooked(r) && (await adpOf(r.id))){   /* patch PAYVOID2: what went to ADP stays on record */
    if(opts.quiet) return { ok:false, why:'This run already went to ADP. It is voided, not deleted.' };
    return W._gcPayRunVoid(runId, opts.typed != null ? { typed:opts.typed } : {}); }
  var t = runTotals(r), st = low(r.status), n = (r.lines||[]).length;
  var q = 'Delete the payroll""", P)
rep("""  var booked = (st === 'approved') ? await unbook(r) : null;
""", """  var booked = (st === 'approved') ? await unbook(r) : null;
  if(wasBooked(r)) putBack(r, t, 'deleted');
""", P)
rep("""  var c = W._gcPayRunCan(r);
  if(!c.voidIt){ var why =""", """  var sent = await adpOf(r.id), may = function(x){ return W._gcPayRunCan(x).voidIt || (!!sent && wasBooked(x)); };   /* patch PAYVOID2 */
  if(!may(r)){ var why =""", P)
rep("""title:'Type VOID to void the PAID payroll run for the week '+runWeekLabel(r)+'.',
    text:n+'""", """title:'Type VOID to void the '+(isPaid(r) ? 'PAID' : 'APPROVED')+' payroll run for the week '+runWeekLabel(r)+'.',
    text:(sent ? adpWords(sent)+'\\n\\n' : '')+n+'""", P)
rep("""  all = await allRuns(); r = all.filter(function(x){ return x && String(x.id) === String(runId); })[0];   /* read again after the answer */
  if(!r || !W._gcPayRunCan(r).voidIt ||""", """  var drawn = W._gcPayrollDrawn ? W._gcPayrollDrawn(r, drewOf(r, t)) : 0, back = opts.back;
  if(drawn > 0 && back == null && opts.typed == null){
    back = await W._gcSheet({ title:'Were these checks cashed or deposited?', text:money(drawn)+' was taken from the payroll account for this run.',
      choices:[{ label:'No, put '+money(drawn)+' back in the payroll account', value:'back', primary:true }, { label:'Yes, the money was paid out', value:'keep' }] });
    if(back == null) return { ok:false, why:'cancelled' };
    back = back === 'back'; }
  all = await allRuns(); r = all.filter(function(x){ return x && String(x.id) === String(runId); })[0];   /* read again after the answer */
  if(!r || !may(r) ||""", P)
rep("""action:'voided', from:r.voidedFrom, note:'net '+money(t.net)+' · '+n+' checks' }]);
""", """action:'voided', from:r.voidedFrom, note:'net '+money(t.net)+' · '+n+' checks'+(drawn > 0 && back != null ? (back ? ' · not cashed, put back in the payroll account' : ' · the money was paid out') : '')+(sent ? ' · already at ADP' : '') }]);
""", P)
rep("""  await p.saveRuns(all);
  var booked = await unbook(r);
  try{ console.log('[GC] Payroll run voided: '""", """  await p.saveRuns(all);
  var booked = await unbook(r); if(back) putBack(r, t, 'voided');
  try{ console.log('[GC] Payroll run voided: '""", P)
rep("""function logDelete(r, t, booked){
""", """/* patch PAYVOID2: approved, or approved before and open for a change */
function wasBooked(r){ return low(r.status) === 'approved' || !!r.reopenedForEdit; }
function drewOf(r, t){ return r.reopenNet != null ? r.reopenNet : t.net; }
/* the take-home of a run that is not paid out goes back to the payroll account */
function putBack(r, t, word){ try{ if(W._gcPayrollDraw) W._gcPayrollDraw(r, 0, drewOf(r, t), { date:W._gcDay ? W._gcDay() : nowISO().slice(0,10), who:me(), note:'Payroll '+r.from+' \\u2192 '+r.to+' '+word+': put back' }); }catch(e){} }
function logDelete(r, t, booked){
""", P)

# ── the ADP sheet ──
A = 'adppay_block.js'
rep("""  if (!per.rows) { body.innerHTML = '<div style="' + C.card + '">Pulling hours and pay from the CRM…</div>'; per.rows = await build(per, cfg); }
""", """  if (!per.rows) { body.innerHTML = '<div style="' + C.card + '">Pulling hours and pay from the CRM…</div>'; per.rows = await build(per, cfg); }
  var old = W._gcPayReview && W._gcPayReview.adpCheck ? await W._gcPayReview.adpCheck(per) : '';   /* patch PAYVOID2: the run of this sheet was voided or changed */
""", A)
rep("+ (W._gcPayReview ? W._gcPayReview.periodNote(per) : '')", "+ (W._gcPayReview ? W._gcPayReview.periodNote(per, old) : '')")
rep("""    if (a === 'save' || a === 'pull' || a === 'to') { if""", """    if ((a === 'download' || a === 'api' || (a === 'to' && /^(ready|sent)$/.test(b.getAttribute('data-to')) && STATUS.indexOf(b.getAttribute('data-to')) > STATUS.indexOf(per.status))) && W._gcPayReview && W._gcPayReview.adpCheck) {   /* patch PAYVOID2 */
      var gone = await W._gcPayReview.adpCheck(per); if (gone) { say(gone, true); return render(body); } }
    if (a === 'save' || a === 'pull' || a === 'to') { if""", A)
rep("by: me(), period: per.id, file: t.fileName,", "by: me(), period: per.id, run: s(per.fromRun), file: t.fileName,", A)

# ── Timesheets: a clock-out taken away ──
rep("if(no===null)return; r.clockIn=ni; r.clockOut=no; r.manual=true;", "if(no===null)return; no=String(no).trim(); if(no) delete r.outCleared; else if(r.clockOut) r.outCleared=new Date().toISOString();   /* patch PAYVOID2: an older copy does not bring it back (payexact-core.js) */\n        r.clockIn=ni; r.clockOut=no; r.manual=true;")

rep("""      try{ var fn = newer._fe && newer._fe[k],""", """      if(k==='clockOut' && filled(newer.outCleared)){ out[k]=nv; return; }   /* patch PAYVOID2: the office took it away */
      try{ var fn = newer._fe && newer._fe[k],""")

for k in C: wr(F('tools', k), C[k])
wr(F('index.html'), t); print('patched')
