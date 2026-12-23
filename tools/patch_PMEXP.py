#!/usr/bin/env python3
"""patch PMEXP (owner 12/23): "be able to add manuel expenses into the project in expenses on pms pages so if the system doesnt auto their expense
it will correct and match it ... he can type it directly in or he can add the pdf in that expense, we want system to auto match but he can manuel
enter it too".
  1. ＋ Add expense on the job's Expenses tab (computer) for the project manager, the same form as the phone's 🧾 Receipt → ✏️ Type it in
     (tools/phonefile.js `typed`): store, date, total, tax, category, note, 📎 PDF or photo that fills the empty boxes, "pay me back".
  2. One purchase, counted once: netlify/functions/_lib/samebuy.js `handMatch` / `join` (the person's entry stays on its job and takes the automatic
     copy's exact amount, receipt and numbers; the automatic copy is archived and linked). Runs in the same-purchase sweep, for an e-mailed
     receipt the server already marked "same purchase", and when the entry is typed after the automatic one.
  3. The Expenses tab and the cost check leave out archived extra copies.
Idempotent: a 2nd run says "already patched"."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(os.path.dirname(HERE), 'index.html')
before = open(P, encoding='utf-8').read()
for n in ('SAMEBUY', 'PHONEFILE'):   # the two blocks, word for word from their files
    r = subprocess.run([sys.executable, os.path.join(HERE, 'patch_%s.py' % n)], capture_output=True, text=True)
    if r.returncode: sys.exit('PMEXP: patch_%s.py failed: %s' % (n, (r.stdout + r.stderr)[-400:]))
t = open(P, encoding='utf-8').read()
EDITS = [
 # 3. archived extra copies are not on the job's list or in its total
 ('jt=Ea.filter(G=>G.pid===j.id&&G.type!=="mpo"&&G.status!=="denied")', 'jt=Ea.filter(G=>G.pid===j.id&&G.type!=="mpo"&&G.status!=="denied"&&!G._dupOf&&G.archived!==!0/*PMEXP*/)'),
 ("var jobExpenses=expenses.filter(function(e){return e&&e.pid===jobId&&e.status!=='denied';});", "var jobExpenses=expenses.filter(function(e){return e&&e.pid===jobId&&e.status!=='denied'&&!e._dupOf&&e.archived!==true;});   /*PMEXP*/"),
 # 1. ＋ Add expense for the project manager
 ("function paintJob(){\n  var st = strip(), host = D.getElementById('gc-exp2-job'), j = openJob();\n  if (!st || !j || subtab() !== 'expenses' || !canEnter() || isMM() || view() !== 'projects') { if (host) host.remove(); SIG = ''; return; }\n  var waiting = inbox().filter(function(x){ return x.status === 'new'; }).length;\n  var html = '<div style",
  "function pmAdd(){ try { return !!(W._gcRP && /^project manager$/i.test(s(W._gcRP.role())) && W._gcPhoneFile && W._gcPhoneFile.typed); } catch (e) { return false; } }   /*PMEXP*/\nfunction paintJob(){\n  var st = strip(), host = D.getElementById('gc-exp2-job'), j = openJob(), pm = !canEnter() && pmAdd();\n  if (!st || !j || subtab() !== 'expenses' || !(canEnter() || pm) || isMM() || view() !== 'projects') { if (host) host.remove(); SIG = ''; return; }\n  var waiting = pm ? 0 : inbox().filter(function(x){ return x.status === 'new'; }).length;\n  var html = pm ? '<button type=\"button\" class=\"gcx-b gcx-p\" data-gcx-add>＋ Add expense</button>' : '<div style"),
 ("var t = ev.target; var jj = openJob(); if (t.hasAttribute('data-gcx-enter')) openEntry(jj && jj.id);", "var t = ev.target; var jj = openJob(); if (t.hasAttribute('data-gcx-add')) { if (jj) W._gcPhoneFile.typed(jj); } else if (t.hasAttribute('data-gcx-enter')) openEntry(jj && jj.id);"),
 ("text: (c.expenses ? '' : 'No expenses yet. ') + 'The office puts expenses", "text: (c.expenses ? '' : 'No expenses yet. ') + (W._gcRP && /^project manager$/i.test(String(W._gcRP.role() || '')) ? 'Receipts and card charges come in by themselves. Missing one? Press ＋ Add expense.' : 'The office puts expenses"),
 ("+ '. Card charges wait in 🔗 Match to Jobs.', fix: sug.length ? { k: 'expenses'", "+ '. Card charges wait in 🔗 Match to Jobs.') /*PMEXP*/, fix: sug.length ? { k: 'expenses'"),
 ("  if (e.rejected === true || DEN.test(st)) return 'denied';\n  if (id && g.deny['exp:' + id]) return 'denied';", "  if (e.rejected === true || DEN.test(st)) return 'denied';\n  if (s(e._dupOf) || st === 'duplicate') return 'denied';   /*PMEXP: the archived extra copy of a purchase is never a second cost */\n  if (id && g.deny['exp:' + id]) return 'denied';"),
 # 2. the sweep, the e-mailed copy, and "not the same" after all
 ("if (!auto) { r.flag = r.flag.concat(r.archive.map(function(x){", "var hand = r.archive.filter(function(x){ return x.hand; }); r.archive = r.archive.filter(function(x){ return !x.hand; });   /*PMEXP: a person's own entry + its automatic copy: always one */\n  if (!auto) { r.flag = r.flag.concat(r.archive.map(function(x){"),
 ("r.archive = []; }\n  var by = {}; list.forEach(function(e){ by[s(e.id)] = e; });", "r.archive = []; }\n  r.archive = r.archive.concat(hand);\n  var by = {}; list.forEach(function(e){ by[s(e.id)] = e; });"),
 ("    if (K[id]) return Object.assign({}, e, { sameAs: arr(e.sameAs).concat(K[id].map(", "    if (K[id] && K[id].some(function(x){ return x.hand; })) { var o = e; K[id].forEach(function(x){ if (by[x.id]) o = B.join(o, by[x.id], x, at); }); return o; }   /*PMEXP*/\n    if (K[id]) return Object.assign({}, e, { sameAs: arr(e.sameAs).concat(K[id].map("),
 ("sbSet(kp, function(x){ return Object.assign({}, x, { notSameAs: strs(x.notSameAs).concat([s(e.id)]).slice(-20), updatedAt: at }); }); row.innerHTML = '<div style=\"color:#15803d;font-weight:700\">↩ R", "sbSet(kp, function(x){ return Object.assign({}, W._gcSameBuy.unjoin ? W._gcSameBuy.unjoin(x, e.id, at) : x /*PMEXP*/, { notSameAs: strs(x.notSameAs).concat([s(e.id)]).slice(-20), updatedAt: at }); }); row.innerHTML = '<div style=\"color:#15803d;font-weight:700\">↩ R"),
 ("  if (!moneyPerson() || typeof W._setExpenses !== 'function') return 0;\n  if (!(window._gcAutoGate ?", "  if (!moneyPerson() || typeof W._setExpenses !== 'function') return 0;\n  try { joinTyped(); } catch (er) {}   /*PMEXP*/\n  if (!(window._gcAutoGate ?"),
 ("/* every record the server read: book the certain ones (supplier / receipt", """/* patch PMEXP: an e-mailed receipt of a purchase a person already put on the job: its file, number and exact amount go onto that entry */
function joinTyped(){
  var B = W._gcSameBuy; if (!B || !B.handMatch) return 0;
  var n = 0, taken = {};
  P.list.forEach(function(rec){
    var si = rec && rec.si, id = si && si.route === 'dup' && si.dup ? s(si.dup.expId) : ''; if (!id || taken[id] || isDone(rec, P.done) || ownOf(rec) || rec.ret || !(rec.kind === 'receipt' || si.payee === 'supplier')) return;
    var r = si.read || {}, f = arr(rec.files)[0] || {}, h = arr(W._crm && W._crm.expenses).filter(function(e){ return e && s(e.id) === id; })[0]; if (!h || !B.live(h)) return;
    var a = { id: expIdOf(rec), mailId: rec.id, vendor: s(r.vendor) || s(rec.fromName), amt: r.total, tax: r.tax, date: s(r.invoiceDate) || s(rec.at).slice(0, 10), invNum: s(r.invoiceNumber), receipt: f.ref || '', receiptName: f.name || '',
      files: arr(rec.files).map(function(z){ return { name: z.name, ref: z.ref, type: z.type }; }) };
    var m = B.handMatch(h, a); if (!m) return;
    taken[id] = 1; var at = nowIso();
    W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ return e && s(e.id) === id ? B.join(e, a, m, at) : e; }); });
    markDone(rec.id, { done: true, expId: id, at: at, by: 'automatic' }); n++;
  });
  if (n) { try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {} }
  return n;
}
/* every record the server read: book the certain ones (supplier / receipt"""),
]
for a, b in EDITS:
    if b in t: continue
    if t.count(a) != 1: sys.exit('PMEXP: anchor found %d times: %r' % (t.count(a), a[:110]))
    t = t.replace(a, b)
if t != before:
    open(P, 'w', encoding='utf-8').write(t); print('PMEXP: patched')
else: print('PMEXP: already patched')
