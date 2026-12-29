#!/usr/bin/env python3
"""patch PAYAPPOURS (owner 12/29, on two "Sub · Invoice" cards with no sub on them: "these are my pay apps to that company so I can get paid, not sub
invoices"). Who bills whom is decided in netlify/functions/_lib/docpost.js; here: a sub bill only for a known sub / supplier, with an amount, once; our pay app
the customer executed sets the amount of the same number; a paper left half read is read again when its job is opened; one button puts right what was booked
wrong. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
F = os.path.join(R, 'index.html'); t = t0 = open(F, encoding='utf-8', newline='').read()
if '/* patch DOCTRUTH' in t and 'function wrongOnes(){' in t: print('already patched'); sys.exit(0)   # patch_DOCTRUTH.py builds on this one and changes a line of it
def once(a, b, what):
    global n, t
    if b in t: return
    if t.count(a) != 1: sys.exit('PAYAPPOURS: %s found %d times' % (what, t.count(a)))
    n += 1; t = t.replace(a, b)

# 1 · a sub bill needs a known biller and an amount, and is made once
once("""      if (vend && !sb && typeof W._gcSaveSupplierBill === 'function') {
""", """      /* patch PAYAPPOURS: never a bill without a known sub / supplier or without an amount, never a second one of the same number */
      if (sb && !subById(sb.id)) { var v0 = arr(crm().vendors).filter(function(v){ return s(v.id) === s(sb.id); })[0]; if (v0) { vend = v0; sb = null; } }
      var iv0 = read && read.fill && read.fill.inv, bn = s(m.invNum) || (iv0 && iv0.payApp ? 'PA-' + iv0.payApp : ''), who0 = sb || vend, flat = function(v){ return low(v).replace(/[^a-z0-9]/g, ''); };
      amt = iv0 && +iv0.amountDue > 0 ? +iv0.amountDue : k === 'pay_app' ? 0 : amt; m.invNum = bn;
      if (!who0) return Promise.resolve({ where: 'the job’s papers', also: 'Not clear whose bill this is: nothing was added.' });
      var tw0 = arr(crm().invoices || crm().invs).filter(function(x){ return /^(sub|supplier)$/.test(s(x.type)) && x.archived !== true && x.deleted !== true && !/^void/.test(low(x.status)) && s(x.pid) === s(p.id) && (s(x.fileRef) === s(it.ref) || (bn && flat(x.invNum || x.billNum || x.invoiceNum) === flat(bn) && (s(x.subId || x.vendorId) === s(who0.id) || flat(x.sub || x.vendor) === flat(who0.company || who0.name)))); })[0];
      if (tw0) return Promise.resolve({ where: vend && !sb ? 'Supplier bills' : 'Sub invoices', id: s(tw0.id), also: 'Bill ' + (bn ? '#' + bn + ' ' : '') + money(+tw0.amt || 0) + ' is already there: nothing was added.' + (amt > 0 && Math.abs(amt - (+tw0.amt || 0)) > 0.009 ? ' This paper says ' + money(amt) + '.' : '') });
      if (!(amt > 0)) return Promise.resolve({ where: 'the job’s papers', also: 'No clear amount on it: no bill was made.' });
      if (vend && !sb && typeof W._gcSaveSupplierBill === 'function') {
""", 'route')

# 2 · a question on a paper of the job is kept with what was read (no second read)
once("""    if (m.certain) return sbPost(card, it, m, r.read);   /* patch SIGNBOTH */
    return ask(card, it, m, force);""", """    if (m.certain) return sbPost(card, it, m, r.read);   /* patch SIGNBOTH */
    if (it.quiet && it.docId && /^(invoice|pay_app)$/.test(s(m.kind))) setDoc(it.docId, function(q){ q.docRead = Object.assign({}, q.docRead || {}, { at: nowIso(), state: 'ask', kind: m.kind, keep: { ok: true, ref: it.ref, match: m, read: r.read } }); });   /* patch PAYAPPOURS */
    return ask(card, it, m, force);""", 'ask')

# 3 · a paper left "reading" by a closed page is read when its job is opened
once("""  place();
}
function seeList(v){""", """  halfRead(); place();
}
/* patch PAYAPPOURS: the job that is open: a paper left half read (the page was closed) is read now; a bill still to be answered is asked again from what was read */
var AGAIN = {};
function halfRead(){
  var pid = openPid(); if (!pid || !canRead()) return;
  docsAll().forEach(function(d){ var r = d.docRead; if (!r || s(d.pid) !== pid || AGAIN[d.id] || INFLIGHT[d.id] || d.deleted === true || d.archived === true || d.unsorted === true || docAt(d) < SINCE) return;
    if (r.state === 'reading' ? Date.now() - (Date.parse(s(r.at)) || 0) > 18e4 && (+r.tries || 0) < 4 : r.state === 'ask' && r.keep) { AGAIN[d.id] = 1; queue(d, { again: true, preRead: r.state === 'ask' ? r.keep : null }); } });
}
/* patch PAYAPPOURS: our own invoices / pay apps this reader booked as a sub's bill with no sub on it. One press reads each again and puts it right */
function books(){ try { var u = (W._gcMeUser && W._gcMeUser()) || {}; return /admin|office|account|bookkeep/.test(low(u.role)); } catch (e) { return false; } }
function wrongOnes(){
  var ap = {}; try { arr(JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]')).forEach(function(a){ ap[s(a.invId || a.id)] = low(a.status); }); } catch (e) {}
  var o = { fix: [], held: [] }, cu = {}; arr(crm().projects).forEach(function(p){ cu[s(p.id)] = low(p.client); });
  arr(crm().invoices || crm().invs).forEach(function(x){ if (x.type !== 'sub' || s(x.source) !== 'post-job-files' || x.archived === true || x.deleted === true || /^void/.test(low(x.status))) return;
    var nm = low(x.sub || x.vendor); if (nm && !x._autoRouted && !/gray\\s?co/.test(nm) && nm !== cu[s(x.pid)]) return;
    (low(x.status) === 'pending_pm' && (!ap[s(x.id)] || ap[s(x.id)] === 'pending_pm') && !arr(x.payments).length ? o.fix : o.held).push(x); });
  return o;
}
var FIXING = false;
async function putRight(){
  if (FIXING || !books() || !W._gcInvVoid) return null; FIXING = true; var n = { ours: 0, sub: 0, asked: 0, left: 0 }, L = wrongOnes().fix;
  try { for (var i = 0; i < L.length; i++) { var x = L[i], d = docsAll().filter(function(q){ return s(q.ref) === s(x.fileRef) && s(q.pid) === s(x.pid) && q.deleted !== true && q.archived !== true; })[0];
    var j = d ? await post({ action: 'read', items: [{ ref: s(d.ref), name: docName(d), mime: s(d.type) }], pid: s(x.pid) }) : null, r = j && j.ok && j.items && j.items[0], m = r && r.ok && r.match;
    if (!m || !/^(invoice|pay_app)$/.test(s(m.kind))) { n.left++; continue; }
    var v = W._gcInvVoid, at = v.after(x), ch = {}, isSub = m.audience !== 'customer' && m.sub && s(m.sub.id);
    if (isSub) { ch[x.id] = { sub: s(m.sub.name), vendor: s(m.sub.name), subId: s(m.sub.id), updatedAt: at }; await v.save(ch, null, 'The sub on this bill'); n.sub++; continue; }
    ch[x.id] = { status: 'void', archived: true, statusBeforeArchive: s(x.status), voidReason: m.audience === 'customer' ? 'Our own ' + (m.kind === 'pay_app' ? 'pay app' : 'invoice') + ' to the customer, not a sub’s bill' : 'No sub on this bill', archivedAt: at, archivedBy: me(), updatedAt: at };
    await v.save(ch, null, ch[x.id].voidReason);
    try { var q = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]'), hit = 0; q = arr(q).map(function(a){ if (s(a.invId || a.id) !== s(x.id)) return a; hit = 1; return Object.assign({}, a, { status: 'void', closedWhy: ch[x.id].voidReason, updatedAt: at }); }); if (hit) { localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); if (W._supaUpsert) W._supaUpsert('gc_sub_approvals', q); } } catch (e) {}
    m.needsSign = false; m.dest = Object.assign({}, m.dest, { customer: false, sub: false, subs: false }); AGAIN[d.id] = 1;
    await queue(d, { again: true, preRead: r }); n[m.audience === 'customer' ? 'ours' : 'asked']++;
  } } catch (e) { try { console.warn('[GC] put right', e && e.message); } catch (e2) {} }
  FIXING = false; n.done = true; FIXED = n; place(); return n;
}
var FIXED = null;
function wrongHtml(){
  if (!books()) return ''; var w = wrongOnes(), h = '', pl = function(k, a, b){ return k + ' ' + (k === 1 ? a : b); };
  if (FIXING) h = '<div role="status">Reading them again…</div>';
  else if (w.fix.length) h = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 220px">' + pl(w.fix.length, 'bill has', 'bills have') + ' no sub on ' + (w.fix.length === 1 ? 'it' : 'them') + ': most likely our own pay apps or invoices to the customer (all jobs).</span><button type="button" class="gcdu-btn g" data-gcdu-right>Put ' + (w.fix.length === 1 ? 'it' : 'them') + ' right</button></div>';
  if (FIXED) h += '<div data-gcdu-fixed>' + esc([FIXED.ours ? pl(FIXED.ours, 'is', 'are') + ' our own now' : '', FIXED.sub ? pl(FIXED.sub, 'bill has', 'bills have') + ' its sub now' : '', FIXED.asked ? pl(FIXED.asked, 'needs', 'need') + ' an answer on its job' : '', FIXED.left ? pl(FIXED.left, 'was', 'were') + ' left as it was (the paper could not be read)' : ''].filter(Boolean).join(' · ')) + '</div>';
  if (h && w.held.length) h += '<div class="gcdu-mut">Already approved or paid, not touched: ' + esc(w.held.map(function(x){ return s(x.fileName) || money(x.amt); }).slice(0, 6).join(', ')) + '</div>';
  return h;
}
function seeList(v){""", 'scan')
once("""state: 'reading' }); }).then(function(){""", """state: 'reading', tries: ((q.docRead && +q.docRead.tries) || 0) + 1 }); }).then(function(){""", 'tries')
once("""  var h = hostFor(pid), hd = h.querySelector('[data-gcdu-head]'), n = canRead() ? unread(pid).length : 0;
  var sig = n + '|' + canRead(); if (hd.__sig === sig) return; hd.__sig = sig;
  hd.innerHTML = n ? '""", """  var h = hostFor(pid), hd = h.querySelector('[data-gcdu-head]'), n = canRead() ? unread(pid).length : 0;
  var wr = wrongHtml(), wb = h.querySelector('[data-gcdu-wrong]'); if (!wb) { wb = D.createElement('div'); wb.setAttribute('data-gcdu-wrong', ''); h.insertBefore(wb, h.firstChild); }   /* patch PAYAPPOURS */
  if (wb.__h !== wr) { wb.__h = wr; wb.innerHTML = wr; var rb = wb.querySelector('[data-gcdu-right]'); if (rb) rb.onclick = function(){ putRight(); paintHead(pid); }; }
  var sig = n + '|' + canRead(); if (hd.__sig === sig) return; hd.__sig = sig;
  hd.innerHTML = n ? '""", 'head')
once("""  var busy = h.querySelector('[data-gcdu-cards]').children.length ||""", """  var busy = h.querySelector('[data-gcdu-wrong]').children.length || h.querySelector('[data-gcdu-cards]').children.length ||""", 'busy')

# 4 · our pay app, executed by the customer, sets the amount of the same number while nothing is paid on it
once("""    if (amt > 0 && Math.abs(hamt - amt) >= 0.01) { var aid = rid('du_');""", """    var open0 = iv.executed && iv.issued && books() && !/paid|partial/.test(low(hit.status)) && !arr(hit.payments).length && !(num(hit.amountPaid) > 0) && !(num(hit.partialPaid) > 0);   /* patch PAYAPPOURS */
    if (open0) { S.was = { status: hit.status, retainage: hit.retainage, date: hit.date, noSend: hit.noSend }; if (Math.abs(hamt - amt) >= 0.01) S.asks.push({ id: 'set', decided: 'used' }); }   /* Undo puts these back */
    if (open0) patchInv(hit.id, function(n){ if (Math.abs(hamt - amt) >= 0.01) { n.amtWas = arr(n.amtWas).concat([{ amt: n.amt, at: at, by: by, file: file }]); n.amt = amt; if (n.amount != null) n.amount = amt; n.amtFrom = src; } if (/^(draft|)$/.test(low(n.status))) { n.status = 'sent'; n.noSend = true; if (!n.date) n.date = iv.date; } if (iv.retainage != null) n.retainage = num(iv.retainage); });
    if (open0 && Math.abs(hamt - amt) >= 0.01) L.push(line('', 'data-gcdu-set', '✅ ' + lab + ' set to ' + money(amt) + ' (was ' + money(hamt) + '): the paper is executed.'));
    else if (amt > 0 && Math.abs(hamt - amt) >= 0.01) { var aid = rid('du_');""", 'executed')
once("""if (w) { n.amt = w.amt; if (n.amount != null) n.amount = w.amt; }""", """if (w) { n.amt = w.amt; if (n.amount != null) n.amount = w.amt; } if (S.was) Object.assign(n, S.was);   /* patch PAYAPPOURS */""", 'undo')
once("""findInv: findInv, cats: cats, hints: hints,""", """findInv: findInv, wrong: wrongOnes, putRight: putRight, cats: cats, hints: hints,""", 'api')
if t != t0: open(F, 'w', encoding='utf-8', newline='').write(t); print('patched (%d changes)' % n)
else: print('already patched')
