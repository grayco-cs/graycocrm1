#!/usr/bin/env python3
"""patch ALLRECEIPTS (owner 12/15): "I need all receipts we get emailed to go directly into the CRM from all Grayco emails" +
"All receipts goes into CRM as the correct address po Job if no for sure match go to office notifications in CRM so they can move
to correct job" + "Also marks any returns".

index.html (staff only — office + admins, the existing moneyPerson() gate of 📧 Receipts e-mailed in):
  · 📧 Receipts e-mailed in: each row says which GrayCo mailbox it came from ("from Pat's e-mail", the CRM user list by e-mail, else the
    address; receipts@), why it waits (❓ Maybe personal, ↩ Return, the matcher's reason) or where it was placed ("Placed by PO …");
    the job picker starts on the matcher's suggestion(s); 🚫 Not a GrayCo purchase ARCHIVES it (gc_mail_money_done skip, never deleted)
    with ↩ Undo; tabs Waiting / Placed / Archived; a placed receipt → ↪ Move to another job (the old placement is kept in e.moves).
  · the automatic booking (patch MONEY process()) notes why ("Placed by PO A101") and books a RETURN as a negative expense on the
    original purchase's job (e.isReturn, e.returnOf) — never a new purchase.
Idempotent: a 2nd run says "already patched".
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
MARK = '/*ALLRECEIPTS*/'

src = open(P, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('patch_ALLRECEIPTS: expected %d of %r, found %d' % (count, old[:80], n))
    src = src.replace(old, new)

# 1. the automatic booking: why it was placed; a return = a negative expense on the original's job
rep("if (bookExpense(rec, { pid: si.job.pid, why: si.job.why })) n++;",
    "if (bookExpense(rec, { pid: si.job.pid, why: si.placedBy || si.job.why })) n++; " + MARK)
rep("  if (!(e.amt > 0)) return null;\n",
    "  if (rec.ret && e.amt > 0) { e.amt = -e.amt; e.isReturn = true; e.returnOf = s(rec.ret.origExp); e.desc = '↩ Return / refund — ' + e.desc; }   " + MARK + " /* a return lowers the job's cost */\n"
    "  if (!(e.amt > 0) && !e.isReturn) return null;\n")

# 2. 📧 Receipts e-mailed in
start = src.index('function openReceipts(){')
end = src.index('\n/* ── one light tick: only paints when the To-Do is on screen', start)
NEW = r'''/* patch ALLRECEIPTS: which GrayCo mailbox(es) a receipt came from — the person's name from the CRM user list, else the address */
function arFrom(x){
  var us = arr(crm().users), out = [];
  var add = function(e){ e = s(e).toLowerCase().replace(/^.*<|>.*$/g, ''); if (!e) return; var lab;
    if (/^(receipts|invoices)@/.test(e)) lab = e.split('@')[0] + '@';
    else { var u = us.filter(function(y){ return y && s(y.email).toLowerCase() === e; })[0]; lab = u && s(u.name) ? s(u.name).split(/\s+/)[0] + '\'s e-mail' : e; }
    if (out.indexOf(lab) < 0) out.push(lab); };
  arr(x.cameTo).forEach(add);
  arr(x.vias && x.vias.length ? x.vias : [x.via]).forEach(function(v){ v = s(v); var m = /^([a-z0-9._+-]+@grayco-cs\.com)/i.exec(v); if (m) add(m[1]); else if (/^(receipts|invoices)@$/.test(v)) add(v + 'grayco-cs.com'); });
  return out;
}
function arExp(x){ var d = MM.done[x.id] || {}; var id = s(d.expId) || 'EXPM-' + s(x.id).replace(/^MM-/, ''); return arr(crm().expenses).filter(function(e){ return e && !e.deleted && (s(e.id) === id || s(e.mailId) === s(x.id)); })[0] || null; }
function arJobOptions(sel, top){
  var tops = arr(top).filter(function(j){ return j && projects().some(function(p){ return s(p.id) === s(j.pid); }); });
  var o = jobOptions(tops.some(function(j){ return s(j.pid) === s(sel); }) ? '' : sel);
  if (!tops.length) return o;
  var g = '<optgroup label="Suggested">' + tops.map(function(j){ return '<option value="' + esc(j.pid) + '"' + (s(sel) === s(j.pid) ? ' selected' : '') + '>' + esc((j.po ? 'PO ' + j.po + ' · ' : '') + s(j.name) + (j.conf ? ' (' + j.conf + '%)' : '')) + '</option>'; }).join('') + '</optgroup>';
  return o.replace('</option>', '</option>' + g);
}
/* ↪ Move to another job: the expense moves; the old placement is kept (e.moves), nothing is deleted */
function arMove(expId, pid){
  if (typeof W._setExpenses !== 'function' || !pid) return false;
  var p = projects().filter(function(q){ return s(q.id) === s(pid); })[0], who = myName(), at = nowIso();
  W._setExpenses(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(e){ if (!e || s(e.id) !== s(expId)) return e;
    var mv = arr(e.moves).concat([{ from: s(e.pid), fromPo: s(e.po), to: pid === '__office' ? '' : s(pid), by: who, at: at }]).slice(-20);
    return Object.assign({}, e, { pid: pid === '__office' ? '' : s(pid), po: p ? s(p.autoPO || p.po) : '', overhead: pid === '__office', moves: mv, movedBy: who, movedAt: at, matchWhy: 'Moved by ' + who + (s(e.matchWhy) ? ' (was: ' + s(e.matchWhy).slice(0, 80) + ')' : ''), updatedAt: at }); }); });
  try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return true;
}
var AR_TAB = 'wait';
function arLists(){
  var all = MM.list.filter(function(x){ return x && x.kind === 'receipt'; });
  var wait = all.filter(function(x){ var d = MM.done[x.id]; return !(d && d.done) && !arExp(x); });
  var arch = all.filter(function(x){ var d = MM.done[x.id]; return d && d.done && d.skip; });
  var placed = all.filter(function(x){ var d = MM.done[x.id]; return !(d && d.skip) && !!arExp(x); });
  return { wait: wait, arch: arch, placed: placed };
}
function openReceipts(){
  var old = D.querySelector('.gc-mm-ov'); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gc-mm-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-linked', '1');
  var LS = arLists(), L = AR_TAB === 'arch' ? LS.arch : AR_TAB === 'placed' ? LS.placed : LS.wait;
  var tab = function(k, label, n){ return '<button type="button" data-ar-tab="' + k + '" style="padding:5px 10px;border-radius:999px;border:1px solid ' + (AR_TAB === k ? '#0f766e;background:#0f766e;color:#fff' : '#cbd5e1;background:#fff;color:#0f172a') + ';font-weight:700;cursor:pointer;font-size:12.5px">' + label + ' (' + n + ')</button>'; };
  var chip = function(t, bg, fg){ return '<span style="display:inline-block;font-size:11.5px;font-weight:700;padding:1px 7px;border-radius:999px;background:' + bg + ';color:' + fg + ';margin-right:4px">' + t + '</span>'; };
  ov.innerHTML = '<div class="gc-mm-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:16px">📧 Receipts e-mailed in (' + LS.wait.length + ')</b><button type="button" data-mm-x style="border:none;background:none;font-size:18px;cursor:pointer" aria-label="Close">✕</button></div>' +
    '<div style="font-size:12.5px;color:#475569;margin-top:4px">Sent to receipts@ or caught in a GrayCo mailbox. A sure PO / address / job name is placed on its job by itself (pending approval); the rest wait here — read it, pick its job, then ✅ Confirm. Nothing is sent to anyone.</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px" data-ar-tabs>' + tab('wait', 'Waiting', LS.wait.length) + tab('placed', 'Placed', LS.placed.length) + tab('arch', '🚫 Archived', LS.arch.length) + '</div>' +
    L.map(function(x, i){ var si = x.si || {}, f = arr(x.files)[0] || {}, from = arFrom(x), d = MM.done[x.id] || {};
      var sel = si.job && (si.route === 'book' || si.certain) ? s(si.job.pid) : (arr(si.top)[0] && arr(si.top)[0].conf >= 60 ? s(arr(si.top)[0].pid) : (si.suggested ? s(si.suggested.pid) : ''));
      if (!sel) { var p0 = poMatch(x.subject + ' ' + x.text); if (p0) sel = s(p0.id); }
      var amt = si.read && si.read.total > 0 ? ' · ' + (x.ret ? '−' : '') + '$' + (+si.read.total).toFixed(2) : '';
      var head = '<div style="font-weight:600">' + esc(x.subject || f.name || 'Receipt') + '</div><div style="font-size:12px;color:#64748b">From ' + esc(x.fromName || x.from) + ' · ' + esc(s(x.at).slice(0, 10)) + amt + ' · ' + arr(x.files).length + ' file(s)</div>' +
        (from.length ? '<div data-ar-from style="font-size:12px;color:#0f766e;margin-top:2px">📬 from ' + esc(from.join(', ')) + '</div>' : '') +
        '<div style="margin-top:4px">' + (x.maybePersonal ? chip('❓ Maybe personal', '#fef3c7', '#92400e') : '') + (x.ret ? chip('↩ Return', '#e0f2fe', '#075985') : '') + '</div>';
      if (AR_TAB === 'arch') return '<div class="gc-mm-row" data-i="' + i + '">' + head + '<div style="font-size:12.5px;color:#64748b;margin-top:4px">🚫 Archived — ' + esc(s(d.why) || 'not an expense') + (d.by ? ' · ' + esc(d.by) : '') + '</div><button type="button" class="gcx-b" data-ar-undo style="margin-top:6px">↩ Undo</button><div data-mm-msg style="font-size:12.5px;margin-top:4px"></div></div>';
      if (AR_TAB === 'placed') { var e = arExp(x) || {}, pj = projects().filter(function(q){ return s(q.id) === s(e.pid); })[0];
        return '<div class="gc-mm-row" data-i="' + i + '">' + head + '<div style="font-size:12.5px;color:#15803d;margin-top:4px">✓ ' + (pj ? 'On ' + esc(s(pj.name)) : e.overhead ? 'Office / overhead' : 'Saved') + (e.matchWhy ? ' — ' + esc(s(e.matchWhy)) : (si.placedBy ? ' — ' + esc(si.placedBy) : '')) + (arr(e.moves).length ? ' · moved ' + arr(e.moves).length + '×' : '') + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center"><select data-ar-to style="flex:1;min-width:200px;padding:6px">' + arJobOptions('', si.top) + '</select><button type="button" class="gcx-b gcx-p" data-ar-move>↪ Move to another job</button><button type="button" class="gcx-b" data-mm-file>📄 Open the file</button></div><div data-mm-msg style="font-size:12.5px;margin-top:4px"></div></div>'; }
      return '<div class="gc-mm-row" data-i="' + i + '">' + head +
        (si.why ? '<div style="font-size:12.5px;color:#92400e;margin-top:4px">' + esc(s(si.why)) + '</div>' : (si.placedBy ? '<div style="font-size:12.5px;color:#15803d;margin-top:4px">' + esc(si.placedBy) + '</div>' : '')) +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button type="button" class="gcx-b gcx-p" data-mm-read>🔍 Read the receipt</button><button type="button" class="gcx-b" data-mm-file>📄 Open the file</button><button type="button" class="gcx-b" data-ar-notours>🚫 Not a GrayCo purchase</button><button type="button" class="gcx-b" data-mm-skip>Not an expense</button></div>' +
        '<div data-mm-form hidden><label>Vendor<input data-f="vendor" value="' + esc(s(si.read && si.read.vendor)) + '"></label><label>Amount' + (x.ret ? ' (a return — saved as a credit)' : '') + '<input data-f="amt" inputmode="decimal" value="' + (si.read && si.read.total > 0 ? (+si.read.total).toFixed(2) : '') + '"></label><label>Date<input data-f="date" type="date" value="' + esc(s(si.read && si.read.invoiceDate) || s(x.at).slice(0, 10)) + '"></label>' +
        '<label>Job<select data-f="pid">' + arJobOptions(sel, si.top) + '</select></label><label>Category<select data-f="category">' + ['Materials', 'Fuel/Gas', 'Equipment Rental', 'Subcontractor', 'Permits/Fees', 'Office Supplies', 'Misc'].map(function(c){ return '<option>' + c + '</option>'; }).join('') + '</select></label>' +
        '<button type="button" class="gcx-b gcx-p" data-mm-ok style="margin-top:8px;width:100%;padding:10px;background:#16a34a;border:none;color:#fff;border-radius:8px;font-weight:700">✅ Confirm — save the expense</button><div data-mm-msg style="font-size:12.5px;margin-top:4px"></div></div></div>'; }).join('') +
    (L.length ? '' : '<div style="padding:16px;text-align:center;color:#16a34a">' + (AR_TAB === 'wait' ? 'Nothing waiting. ✅' : 'None.') + '</div>') + '</div>';
  D.body.appendChild(ov);
  ov.addEventListener('click', function(ev){
    if (ev.target === ov || (ev.target.closest && ev.target.closest('[data-mm-x]'))) { ov.remove(); return; }
    var tb = ev.target.closest && ev.target.closest('[data-ar-tab]'); if (tb) { AR_TAB = tb.getAttribute('data-ar-tab'); openReceipts(); return; }
    var row = ev.target.closest && ev.target.closest('.gc-mm-row'); if (!row) return;
    var x = L[+row.getAttribute('data-i')], f = arr(x.files)[0] || {}, form = row.querySelector('[data-mm-form]'), msg = row.querySelector('[data-mm-msg]');
    var q = function(k){ return row.querySelector('[data-f="' + k + '"]'); };
    if (ev.target.closest('[data-mm-file]')) { try { if (W._gcOpenRef) W._gcOpenRef(f.ref, f.name); } catch (e) {} return; }
    if (ev.target.closest('[data-ar-notours]')) { var v0 = { done: true, skip: true, archived: true, why: 'not a GrayCo purchase', at: nowIso(), by: myName() }; MM.done[x.id] = v0; mapWrite('gc_mail_money_done', x.id, v0).then(function(m){ if (m) MM.done = m; paintMM(); });
      row.innerHTML = '<div style="color:#64748b">🚫 Archived — not a GrayCo purchase. <button type="button" class="gcx-b" data-ar-undo>↩ Undo</button></div><div data-mm-msg></div>'; return; }
    if (ev.target.closest('[data-ar-undo]')) { var v1 = { done: false, undone: true, at: nowIso(), by: myName() }; MM.done[x.id] = v1; mapWrite('gc_mail_money_done', x.id, v1).then(function(m){ if (m) MM.done = m; paintMM(); }); row.innerHTML = '<div style="color:#15803d;font-weight:700">↩ Back in Waiting</div>'; return; }
    if (ev.target.closest('[data-ar-move]')) { var to = s(row.querySelector('[data-ar-to]').value), ex = arExp(x); if (!to) { msg.textContent = 'Pick the job to move it to.'; return; } if (!ex) { msg.textContent = 'The expense is not loaded yet — try again in a moment.'; return; }
      if (arMove(ex.id, to)) row.querySelector('[data-mm-msg]').textContent = '✓ Moved' + (to === '__office' ? ' to office / overhead' : ' to ' + s((projects().filter(function(p){ return s(p.id) === to; })[0] || {}).name)) + ' — the old job is kept in its history.'; return; }
    if (ev.target.closest('[data-mm-skip]')) { mapWrite('gc_mail_money_done', x.id, { done: true, skip: true, at: nowIso(), by: myName() }).then(function(m){ if (m) MM.done = m; row.remove(); paintMM(); }); return; }
    if (ev.target.closest('[data-mm-read]')) {
      form.hidden = false; msg.textContent = '🔍 Reading…';
      var A = W._gcAUTAI;
      if (!A || !A.readReceipt || !W._gcFileBlob || !f.ref || !/^(application\/pdf|image\/)/.test(s(f.type))) { msg.textContent = si0(x) ? 'Read by the CRM — check it, pick the job, then ✅ Confirm.' : 'Type the vendor and amount (the reader is not available here).'; return; }
      W._gcFileBlob(f.ref).then(function(b){ var file; try { file = new File([b], f.name || 'receipt', { type: f.type || b.type }); } catch (e) { file = b; file.name = f.name; } return A.readReceipt(file); }).then(function(o){
        if (o.vendor) q('vendor').value = s(o.vendor);
        if (o.total != null && isFinite(+o.total)) q('amt').value = (+o.total).toFixed(2);
        if (/^\d{4}-\d{2}-\d{2}$/.test(s(o.date))) q('date').value = s(o.date);
        try { var cat = A.catFor && A.catFor(s(o.vendor)); if (cat) Array.prototype.forEach.call(q('category').options, function(op){ if (op.textContent.indexOf(cat.split('/')[0]) === 0) q('category').value = op.value; }); } catch (e) {}
        msg.textContent = 'Read. Check it, pick the job, then ✅ Confirm.';
      }, function(e){ msg.textContent = 'Could not read it (' + s(e && e.message) + ') — type the vendor and amount.'; });
      return;
    }
    if (ev.target.closest('[data-mm-ok]')) {
      var amt = parseFloat(s(q('amt').value).replace(/[^0-9.\-]/g, '')), pid = q('pid').value;
      if (!(amt > 0)) { msg.textContent = 'Type the amount first.'; return; }
      if (!pid) { msg.textContent = 'Pick the job (or Office / overhead) first.'; return; }
      if (x.ret) amt = -amt;   /* a return: a credit on the job */
      var expId = 'EXPM-' + x.id.replace(/^MM-/, '');
      if (arr(crm().expenses).some(function(e){ return e.id === expId; })) { msg.textContent = 'Already saved.'; return; }
      if (typeof W._setExpenses !== 'function') { msg.textContent = 'The CRM is still loading — try again in a moment.'; return; }
      var e = { id: expId, pid: pid === '__office' ? '' : pid, type: 'expense', vendor: s(q('vendor').value), desc: (x.ret ? '↩ Return / refund e-mailed in: ' : 'Receipt e-mailed in: ') + (x.subject || f.name || 'receipt'), amt: amt, category: q('category').value,
        date: q('date').value || today(), status: 'approved', by: myName(), payType: 'Office', source: 'E-mailed receipt (' + (arFrom(x).join(', ') || 'receipts@') + ')', reviewed: true, receipt: f.ref || null, receiptName: f.name || '', mailId: x.id, enteredAt: nowIso() };
      if (x.ret) { e.isReturn = true; e.returnOf = s(x.ret.origExp); }
      W._setExpenses(function(prev){ var l = Array.isArray(prev) ? prev : []; return l.some(function(y){ return y.id === expId; }) ? l : [e].concat(l); });
      try { if (W._gcPushAll) later(function(){ W._gcPushAll(); }, 900); } catch (er) {}
      mapWrite('gc_mail_money_done', x.id, { done: true, expId: expId, at: nowIso(), by: myName() }).then(function(m){ if (m) MM.done = m; paintMM(); });
      row.innerHTML = '<div style="color:#15803d;font-weight:700">✓ Saved: ' + esc(e.vendor || 'expense') + ' ' + (amt < 0 ? '−$' : '$') + Math.abs(amt).toFixed(2) + '</div>';
    }
  });
}
function si0(x){ return !!(x && x.si && x.si.read && x.si.read.total > 0); }
'''
NEW = NEW.replace('function arFrom(x){', 'function arFrom(x){ ' + MARK, 1)
src = src[:start] + NEW + src[end:]

# 3. the receipts list counts only what still waits (an auto-booked receipt leaves it)
rep("function receipts(){ return MM.list.filter(function(x){ return x.kind === 'receipt' && !(MM.done[x.id] && MM.done[x.id].done); }); }",
    "function receipts(){ return MM.list.filter(function(x){ return x.kind === 'receipt' && !(MM.done[x.id] && MM.done[x.id].done) && !arr(crm().expenses).some(function(e){ return e && s(e.mailId) === s(x.id); }); }); }   " + MARK)
rep("W._gcMoneyMail = { pull: pull, receipts: receipts, invoicesMade",
    "W._gcMoneyMail = { arFrom: arFrom, arMove: arMove, arLists: arLists, pull: pull, receipts: receipts, invoicesMade")

open(P, 'w', encoding='utf-8').write(src)
print('patched')
