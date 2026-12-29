/* __GC_OWEONCE__ — patch OWEONCE (owner 12/28): "Everyone we owe" and "Checks to write" say the same, once, with the right day.
   · A commission has ONE check for one job, one person and one part (1 = who ran the job, 2 = who brought it in). Its id is made of those three, so
     two computers that work the same job out make the same check. Extra waiting copies from before are archived (voided with the reason, never deleted).
     A written or signed check is never changed.
   · The pay date is the payday after the day the job was turned in: a day typed by an admin or the office, else the PM's closeout, else the day it was
     worked out (and the row says so). The typed day is on the job (commTurnedIn), so every computer and the payroll draft read the same one.
   · A bill due more than 60 days ago is in "Old, check these first". Nothing is marked paid and no amount is changed by itself.
   No timers here: the lists call it when they are opened or counted. The page copy is this file word for word (tools/patch_OWEONCE.py). */
(function(W){
'use strict';
if (W.__GC_OWEONCE__) return; W.__GC_OWEONCE__ = true;
var D = W.document, QK = 'gc_check_queue', LK = 'gc_commission_paid', DAY = 864e5, OLD_DAYS = 60, CRM_FROM = '2026-11-03', RULE_FROM = '2026-12-17', FIRST = '2026-12-31';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function money(v){ var x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function read(k, d){ try { var v = JSON.parse(W.localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function write(k, v){ try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function queue(){ var q = read(QK, []); return Array.isArray(q) ? q : []; }
function ledger(){ return W._gcCommLog ? W._gcCommLog() : (function(l){ return l && typeof l === 'object' && !Array.isArray(l) ? l : {}; })(read(LK, {})); }
function crm(){ return W._crm || {}; }
function projects(){ return Array.isArray(crm().projects) ? crm().projects : []; }
function job(pid){ return projects().filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function today(){ return ymd(new Date()); }
function localDay(v){ var x = s(v); if (!x) return ''; if (x.length <= 10) return x; var d = new Date(x); return isNaN(d) ? x.slice(0, 10) : ymd(d); }
function days(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY); }
/* "Thu Dec 31" (with the year when it is not this one) */
function nice(d){ d = s(d).slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(d)) return s(d); var x = new Date(d + 'T12:00:00Z');
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getUTCDay()] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getUTCMonth()] + ' ' + x.getUTCDate() + (d.slice(0, 4) === today().slice(0, 4) ? '' : ', ' + d.slice(0, 4)); }
function words(t){ return s(t).replace(/^Paid Friday/, 'Pay on Friday'); }   /* the terms, not a payment. The stored words stay as they are: old pages compare them */
/* admins and the office, by role */
function canUse(){ try { return !!(W._gcLumpSum && W._gcLumpSum.canUse()); } catch (e) { return false; } }
function me(){ var em = ''; try { em = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {} var raw = ''; try { raw = s(W.localStorage.getItem('grayco_user')); } catch (e) {}
  var u = (Array.isArray(crm().users) ? crm().users : []).filter(function(x){ return x && low(x.email) === (em || low(raw)); })[0]; return s(u && u.name) || (/^[^{@]+$/.test(raw) ? raw : '') || em || 'the office'; }

/* ── one commission, one check ── */
function waiting(c){ return !!c && low(c.status) === 'entered'; }
function done(c){ return !!c && /^(written|signed)$/.test(low(c.status)); }
/* made by the commission rules; a check a person typed and a lead-source adjustment are something else */
function engine(c){ return !!c && low(c.dir || 'out') === 'out' && low(c.type) === 'commission' && !!s(c.jobId) && !!s(c.emp) && (!!c.commPart || /— collected in full|— handoff, brought in/.test(s(c.ref))); }
function partOf(c){ return c.commPart || (/— handoff, brought in/.test(s(c.ref)) ? 2 : 1); }
function rest(c){ return /\(the rest:/.test(s(c && c.ref)); }
function keyOf(c){ return s(c.jobId) + '|' + partOf(c) + '|' + low(c.emp); }
function idFor(pid, who, part){ return 'CHKC_' + s(pid).replace(/[^\w-]/g, '-') + '_' + part + '_' + low(who).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
/* the stamp of a check just worked out: the same on every computer and older than anything a person does, so a check written anywhere wins.
   Two computers with different numbers keep the same one: the earlier day, then the larger amount */
function lowStamp(amount){ var d = Math.max(0, days('2026-01-01', today())); return new Date(Date.parse('2020-01-01T00:00:00Z') + (4000 - Math.min(d, 3999)) * 1e7 + Math.min(Math.round(r2(amount) * 100), 1e7 - 1)).toISOString(); }
function after(c){ var t = Math.max(Date.parse(c.createdAt) || 0, Date.parse(c.updatedAt) || 0); return new Date(t + 1).toISOString(); }   /* newer than the copy it was read from, older than a real change after it */
function put(c, why, keep){ return Object.assign({}, c, { status: 'voided', archived: true, voidNote: why, dupOf: s(keep), updatedAt: after(c) }); }
/* the waiting commission checks of a job leave the list (before a new one is worked out): archived, not deleted */
function archive(q, list, why){ return q.map(function(c){ return list.indexOf(c) < 0 ? c : put(c, why, c.id); }); }
function clear(pid, why){ var q = queue(), l = q.filter(function(c){ return c && s(c.jobId) === s(pid) && /commission/i.test(s(c.type)) && waiting(c); }); if (l.length) write(QK, archive(q, l, why || 'Worked out again: the new check takes its place.')); return l; }
/* a job that already has a commission check, seen on a computer that has not got the ledger yet */
function has(pid){ return queue().some(function(c){ return engine(c) && s(c.jobId) === s(pid) && (waiting(c) || done(c)); }); }
function draft(f, part, o){
  o = o || {}; var q = queue(), base = idFor(f.jobId, f.emp, part), id = base, n = 1; while (q.some(function(c){ return c && c.id === id; })) id = base + '_' + (++n);
  var T = turnIn(f.jobId, o), was = (o.was || []).filter(function(c){ return c.awaitingCollection; })[0];
  var rec = Object.assign({}, f, { id: id, commPart: part, turnedIn: T.day, turnSrc: T.src, updatedAt: n > 1 ? new Date().toISOString() : lowStamp(f.amount) }, was && !o.collected ? { awaitingCollection: true, holdWhy: was.holdWhy, owing: was.owing } : {});
  return W._gcDraftCheck ? W._gcDraftCheck(rec) : null;
}

/* ── the day it was turned in → the payday ── */
function PD(){ return W._gcPayDaysCore || null; }
function PR(){ return W._gcPayReviewCore || null; }
function typed(p){ var t = p && p.commTurnedIn; return t && /^\d{4}-\d\d-\d\d$/.test(s(t.date)) ? t : null; }
function closeDay(p){ var C = PR(); if (!p || !C || !C.pmCloseoutAt || !C.pmCloseoutAt(p)) return ''; var a = s(p.pmCloseout && p.pmCloseout.at), k = PD(); return a.length > 10 && k && k.central ? k.central(Date.parse(a)).ymd : a.slice(0, 10); }
/* { day, src: typed | closeout | given | worked, by, at } */
function turnIn(pid, o){
  o = o || {}; var p = job(pid), t = typed(p), e, d; if (t) return { day: t.date, src: 'typed', by: s(t.by), at: s(t.at) };
  d = closeDay(p); if (d) return { day: d, src: 'closeout' };
  if (s(o.turnedIn)) return { day: s(o.turnedIn).slice(0, 10), src: s(o.turnSrc) || 'given' };
  e = ledger()[pid]; if (e && e.turnedIn && (e.checkId || e.checkId2)) return { day: s(e.turnedIn).slice(0, 10), src: e.turnSrc === 'given' ? 'given' : 'worked' };
  return { day: today(), src: 'worked' };
}
function is1099(who){ var C = PR(), u = (Array.isArray(crm().users) ? crm().users : []).filter(function(x){ return x && low(x.name) === low(who); })[0]; try { return !!(u && C && C.is1099 && C.is1099(u)); } catch (e) { return false; } }
/* a W-2 commission turned in from Dec 17, 2026 on is paid on the payday of the 1st / 15th rule. Earlier days, 1099s and subs: as before */
function rule(r, who){
  var C = PD(), d = r && s(r.turnedIn).slice(0, 10); if (!r || !C || !d || d < RULE_FROM || (who && is1099(who))) return r;
  var x = C.commissionPayday(d); return x.payday ? Object.assign({}, r, { payDate: x.payday, cutoff: x.approveDay, biweekly: true, rule: 'Turned in ' + nice(d) + ', so it is paid ' + nice(x.payday) + ', the next payday.' }) : r;
}
function payOn(day, who){ var f = W._gcStaffCommissionPayDate || W._gcCommissionPayDate; try { return f ? s(f(day, who).payDate) : ''; } catch (e) { return ''; } }

/* ── put the data right: called when a list is opened or counted, saves only when something changed ── */
function tidy(){
  var q = queue(), led = ledger(), G = {}, ch = {}, qn = 0, ln = 0;
  q.forEach(function(c){ if (engine(c)) (G[keyOf(c)] = G[keyOf(c)] || []).push(c); });
  function set(c, n){ ch[c.id] = n; qn++; return n; }
  Object.keys(G).forEach(function(k){
    var g = G[k], pid = s(g[0].jobId), who = low(g[0].emp), part = partOf(g[0]), paid = g.filter(done).sort(function(a, b){ return s(a.writtenAt) < s(b.writtenAt) ? 1 : -1; })[0], live = g.filter(waiting);
    if (!live.length && !paid) return;
    if (paid) live = live.filter(function(c){
      if (rest(c) || (s(c.createdAt) > s(paid.writtenAt) && Math.abs(n2(c.amount) - n2(paid.amount)) > 0.004)) return true;
      set(c, put(c, 'The same commission was already paid: check ' + (s(paid.checkNo) || '(no number)') + ', ' + nice(localDay(paid.writtenAt)) + '.', paid.id)); return false; });
    /* one stays: the last one worked out. Not "the one of the ledger": each computer has its own ledger, and two computers would archive each other's */
    live.sort(function(a, b){ return s(a.createdAt) === s(b.createdAt) ? (s(a.id) < s(b.id) ? -1 : 1) : s(a.createdAt) < s(b.createdAt) ? 1 : -1; });
    var keep = live[0], first = '';
    if (keep) {
      g.forEach(function(c){ if ((waiting(c) || c.dupOf) && !(paid && s(c.createdAt) <= s(paid.writtenAt))) { var d = s(c.turnedIn).slice(0, 10) || localDay(c.createdAt); if (d && (!first || d < first)) first = d; } });
      var other = keep.otherAmount;
      live.slice(1).forEach(function(c){ if (Math.abs(n2(c.amount) - n2(keep.amount)) > 0.004) other = r2(c.amount); set(c, put(c, 'The same commission twice (worked out on two computers). The other check stays.', keep.id)); });
      var T = turnIn(pid, { turnedIn: keep.turnSrc === 'given' ? keep.turnedIn : '' }); if (T.src === 'worked') T.day = first || T.day;
      var pd = payOn(T.day, keep.emp), up = {};
      if (!pd || keep.payDateOverride || (T.src !== 'typed' && s(keep.payDate) && s(keep.payDate) < FIRST)) pd = s(keep.payDate);
      if (pd !== s(keep.payDate)) up.payDate = pd; if (T.day !== s(keep.turnedIn)) up.turnedIn = T.day; if (T.src !== s(keep.turnSrc)) up.turnSrc = T.src; if (other !== keep.otherAmount) up.otherAmount = other;
      if (Object.keys(up).length) keep = set(keep, Object.assign({}, keep, up));
    }
    /* this computer's ledger points to the check that stays */
    var e = led[pid], t = keep || paid, idF = part === 2 ? 'checkId2' : 'checkId', amF = part === 2 ? 'bringerAmount' : 'amount', whF = part === 2 ? 'bringer' : 'pm', n; if (!e || low(e[whF]) !== who || !s(e[idF])) return;
    n = Object.assign({}, e);
    if (s(e[idF]) !== t.id) { n[idF] = t.id; if (Math.abs(n2(e[amF]) - n2(t.amount)) > 0.004 && !e.hand) { n[part === 2 ? 'saidAmount2' : 'saidAmount'] = r2(e[amF]); n[amF] = r2(t.amount); } }
    if (t === paid) {
      if (!(n.paidChecks || {})[t.id]) n.paidChecks = Object.assign({}, n.paidChecks); if (!n.paidChecks) n.paidChecks = {}; if (!n.paidChecks[t.id]) n.paidChecks[t.id] = s(paid.writtenAt);
      /* written on another computer, noted here as "by hand": it is this check, not money on top of it */
      var h = n2((n.hand || {})[who]) - n2((n.handDone || {})[who]); if (h >= n2(t.amount) - 0.004 && !(n.handFixed || {})[t.id]) { n.hand = Object.assign({}, n.hand); n.hand[who] = r2(n2(n.hand[who]) - n2(t.amount)); n.handFixed = Object.assign({}, n.handFixed); n.handFixed[t.id] = 1; }
      if ([n.checkId, n.checkId2].filter(Boolean).every(function(i){ return n.paidChecks[i]; }) && n.paid !== true) { n.paid = true; n.paidAt = s(paid.writtenAt); }
    } else if (part === 1) { if (keep.payDate) n.payDate = keep.payDate; n.turnedIn = keep.turnedIn; n.turnSrc = keep.turnSrc; if (n.payDate !== e.payDate || n.turnedIn !== e.turnedIn) n.payRule = 'Turned in ' + nice(n.turnedIn) + ', paid ' + nice(n.payDate) + '.'; }
    if (JSON.stringify(n) !== JSON.stringify(e)) { led[pid] = n; ln++; }
  });
  if (qn) write(QK, q.map(function(c){ return c && ch[c.id] && engine(c) ? ch[c.id] : c; }));
  if (ln) write(LK, led);
  return qn + ln;
}
function safeTidy(){ try { return tidy(); } catch (e) { try { console.warn('[GC OWEONCE]', e && e.message); } catch (x) {} return 0; } }

/* why a waiting check may not be written yet ('' = it may) */
function hold(c){
  if (c && c.awaitingCollection) return s(c.holdWhy) || 'the job is not collected in full yet';
  if (!engine(c) || !waiting(c) || rest(c)) return '';
  var C = PR(), runs = crm().payrollRuns || W.__GC_RUNS_CACHE__, u = C && C.commissionRun ? C.commissionRun(c.jobId, c.emp, runs) : null; if (u) return 'This commission is on the payroll of ' + nice(u.payDate) + ' already. Void this check, so it is not paid twice';   /* patch PAYREL */
  var p = queue().filter(function(x){ return engine(x) && done(x) && keyOf(x) === keyOf(c); })[0];
  return p ? 'A check for this commission was already written ' + nice(localDay(p.writtenAt)) + ' (' + money(p.amount) + '). Is this one really still owed? Void it, or write it, in Checks' : '';
}
function heldChecks(day){ return queue().filter(function(c){ return waiting(c) && low(c.dir || 'out') === 'out' && !c.isSub && !(W._gcPartPaid && W._gcPartPaid.forBill(c)) && s(c.payDate || c.date).slice(0, 10) <= day && !!hold(c); })
  .map(function(c){ return { id: c.id, checkId: c.id, sub: s(c.emp || c.payee), kind: /commission/i.test(s(c.type)) ? 'commission' : 'other', what: s(c.ref), job: s((job(c.jobId) || {}).name), jobId: s(c.jobId), amt: r2(c.amount || c.amt), payDate: s(c.payDate || c.date).slice(0, 10), why: hold(c), drafted: true }; }); }
/* what to say when a check on an open list is not waiting any more ('' = it can be written) */
function gone(id){
  var c = queue().filter(function(x){ return x && x.id === id; })[0]; if (!c) return 'This check is not on the list any more. Nothing was recorded. Open the list again.';
  if (done(c)) return 'Already written ' + nice(localDay(c.writtenAt)) + (s(c.checkNo) ? ', check ' + s(c.checkNo) : '') + '. Nothing was recorded.';
  if (!waiting(c)) return (c.dupOf ? s(c.voidNote) : 'This check was voided.') + ' Nothing was recorded. Open the list again.';
  return '';
}

/* ── one rule for both lists ── */
function isOld(d){ d = s(d).slice(0, 10); return !!d && days(d, today()) > OLD_DAYS; }
function supplierOf(iv){ try { if (/^supplier$/i.test(s(iv.type))) return true; var L = W._gcInvLink; return !!(W._gcIsSupplierInv && W._gcIsSupplierInv(iv) && (!L || !L.payableKind || L.payableKind(iv, { subs: crm().subs || [], vendors: crm().vendors || [] }).kind !== 'unclear')); } catch (e) { return false; } }
/* where a bill goes: ready, held back (why) or old. Retainage that waits for its release is not old */
function place(out, row, why){
  if (why) row.why = why; var ret = W._gcPartPaid && why === W._gcPartPaid.RET;
  if (isOld(row.payDate) && !ret) { out.old.push(row); out.oldTotal = r2(out.oldTotal + n2(row.amt)); return; }
  if (why) { out.blocked.push(row); return; }
  if (row.kind === 'supplier' && row.bill) { out.suppliers.push(row); out.supplierTotal = r2(out.supplierTotal + n2(row.amt)); } else { out.subs.push(row); out.total += row.amt; }
}
/* the suppliers' bills (type "supplier"): no approval and no papers, the due date of the bill */
function suppliers(out, day){
  var P = W._gcPartPaid; (Array.isArray(crm().invoices) ? crm().invoices : []).forEach(function(iv){
    if (!iv || low(iv.type) !== 'supplier' || /^(paid|void|voided|cancelled|canceled)$/.test(low(iv.status)) || (P.dead && P.dead(iv))) return; var left = P(iv).left; if (!(left > 0)) return;
    var dd = s(iv.dueDate || iv.due).slice(0, 10), who = s(iv.supplier || iv.vendor); if (dd && dd > day) return;
    place(out, { id: iv.id, kind: 'supplier', bill: true, sub: who || '(supplier not set)', amt: left, part: P.line(iv), po: '', invNum: s(iv.invNum), job: s((job(iv.pid) || {}).name), payDate: dd, overdue: !!dd && dd < today(), approved: true, rule: '' },
      !who ? 'we do not know who to pay' : !dd ? 'no due date on the bill' : iv.payHold ? '⏸ on hold' : ''); });
}
/* all checks of a "Checks to write" answer: { n, total } */
function sum(d){ d = d || {}; return { n: (d.subs || []).length + (d.suppliers || []).length + (d.payroll || []).length, total: r2(n2(d.total) + n2(d.supplierTotal)) }; }
/* the "Checks to write" answer → the rows of "Everyone we owe" (wages come from the payroll runs, as before) */
function rowsOf(cd){
  var P = W._gcPartPaid; function bill(r){ var iv = P.find(r.id) || {}, sup = low(iv.type) === 'supplier', t = ''; try { t = !sup && W._gcSubTermsLabel ? words(W._gcSubTermsLabel(iv)) : ''; } catch (e) {}
    return { kind: sup ? 'supplier' : 'sub', label: r.kind === 'supplier' ? 'supplier' : 'sub', id: r.id, ref: r.id, who: r.sub, what: (s(iv.invNum) ? (sup ? 'Bill ' : 'Invoice ') + s(iv.invNum) : s(iv.desc) || (sup ? 'Supplier bill' : 'Sub invoice')) + (t ? ' · ' + t : '') + (sup && s(iv.account) ? ' · acct ' + s(iv.account) : ''),
      job: r.job, po: r.po, amt: r2(r.amt), part: r.part, payDate: r.payDate, why: r.why, davis: r.davis, recv: s(iv.recvDate || iv.date || iv.billDate).slice(0, 10) }; }
  function chk(r, q){ var c = r.kind === 'commission'; return { kind: c ? 'commission' : 'other', id: r.checkId || r.id, ref: r.checkId || r.id, who: r.who || r.sub, queued: q, what: r.ask || !r.checkId ? s(r.what) || s(r.kind) : (c ? 'Commission' : s(r.type) || 'Payment') + (s(r.what) ? ' — ' + s(r.what) : ''), job: r.job, jobId: s(r.jobId), po: '', amt: r2(r.amt), payDate: r.payDate || '', why: r.why, ask: r.ask, check: true }; }
  return { ready: (cd.subs || []).concat(cd.suppliers || []).map(bill).concat((cd.queued || []).map(function(c){ var k = /commission/i.test(s(c.kind)); return chk({ checkId: c.checkId, who: c.who, kind: k ? 'commission' : 'other', type: c.kind, what: c.ref, job: s((job(c.jobId) || {}).name), jobId: c.jobId, amt: c.amt, payDate: c.payDate }, true); })),
    held: (cd.blocked || []).map(function(r){ return r.drafted ? chk(r, false) : bill(r); }), old: (cd.old || []).map(bill) };
}
/* a payroll run of that payday that already has commission for this person (only what is on file; nothing is guessed) */
function inRuns(rows, runs){
  rows.forEach(function(r){ if (r.kind !== 'commission' || !r.payDate) return; var t = 0; (Array.isArray(runs) ? runs : []).forEach(function(u){ if (!u || /void|denied|cancel/.test(low(u.status)) || s(u.payDate || u.payday).slice(0, 10) !== r.payDate) return;
    (u.lines || []).forEach(function(L){ if (!L || low(L.name) !== low(r.who) || low(L.status) === 'denied') return; var a = n2(L.commission); if (!a) (L.grossParts || []).forEach(function(g){ if (/^commission/i.test(s(g && g.label))) a += n2(g.amount); }); t += a; }); }); if (t > 0) r.inPayroll = r2(t); });
}

/* ── the screens ── */
var B = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:7px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;';
function css(){ if (!D || D.getElementById('gc-oo-css')) return; var e = D.createElement('style'); e.id = 'gc-oo-css';
  e.textContent = '.oo-more{margin-top:6px;font-size:12px;color:#475569;line-height:1.45;white-space:normal}.oo-more button{margin:4px 6px 0 0}.oo-work{margin-top:8px;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;max-width:420px;background:#f8fafc}.oo-work div.l{display:flex;justify-content:space-between;gap:12px;padding:2px 0}.oo-work .b{font-weight:800;border-top:1px solid #cbd5e1}.oo-work div.i{padding-left:14px;color:#64748b}'
    + '@media (max-width:640px){.oo-t,.oo-t tbody,.oo-t tr,.oo-t td{display:block;width:auto!important}.oo-t thead{display:none}.oo-t tr{padding:10px 14px}.oo-t td{padding:2px 0!important;text-align:left!important;border:0!important;white-space:normal!important}.oo-t tr{border-bottom:1px solid #e2e8f0}.oo-t input{font-size:16px!important}.oo-t button,.oo-old{min-height:40px}#_peOv [data-oo-list]{max-height:none!important}#_peOv{padding-bottom:120px!important}}'; D.head.appendChild(e); }
/* under a commission: the day it was turned in, a warning, how it was worked out */
function more(r){
  if (r.kind !== 'commission' || !r.check) return ''; var c = queue().filter(function(x){ return x && x.id === r.id; })[0]; if (!engine(c)) return '';
  var T = turnIn(c.jobId, { turnedIn: c.turnSrc === 'given' ? c.turnedIn : '' }), p = job(c.jobId), e = ledger()[c.jobId] || {}, L = ((p && p.commTurnedIn && p.commTurnedIn.log) || []), said = partOf(c) === 2 ? e.saidAmount2 : e.saidAmount, o = c.otherAmount != null ? c.otherAmount : said, use = canUse(), h = '';
  h += T.src === 'worked' ? '<div>No turn-in day on file. Counted from the day it was worked out, ' + esc(nice(c.turnedIn || T.day)) + '.</div>' : '<div>Turned in ' + esc(nice(T.day)) + (T.src === 'typed' ? ' (set by ' + esc(T.by) + ', ' + esc(nice(localDay(T.at))) + ')' : '') + '</div>';
  if (r.inPayroll) h += '<div style="color:#b45309;font-weight:700">The payroll run for ' + esc(nice(r.payDate)) + ' already has ' + money(r.inPayroll) + ' of commission for this person. Look before you write this check.</div>';
  if (o != null && Math.abs(n2(o) - n2(c.amount)) > 0.004) h += '<div style="color:#b45309;font-weight:700">Another copy of this commission said ' + money(o) + '. Look at how it was worked out.</div>';
  if (use) h += (p ? '<button type="button" data-oo="turn" style="' + B + '">Turned in on…</button>' : '') + (canUndo(L) ? '<button type="button" data-oo="undo" style="' + B + '">Undo the turn-in day</button>' : '') + '<button type="button" data-oo="work" aria-expanded="false" style="' + B + '">How this was worked out</button>'
    + '<div data-oo-form hidden style="margin-top:8px"><label>Turned in on <input type="date" max="' + today() + '" value="' + esc(T.src === 'worked' ? '' : T.day) + '" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px"></label> <button type="button" data-oo="save" style="' + B + 'background:#166534;color:#fff;border-color:#166534">Save</button></div><div data-oo-work class="oo-work" hidden></div><div data-oo-msg role="status" style="color:#b91c1c;font-weight:700"></div>';
  return '<div class="oo-more" data-oo-check="' + esc(c.id) + '" data-oo-pid="' + esc(c.jobId) + '">' + h + '</div>';
}
/* "Old, check these first (3) $4,200.00", closed */
function oldBox(list, table){
  if (!list.length) return ''; var t = list.reduce(function(a, r){ return a + n2(r.amt); }, 0), n = list.filter(function(r){ return before(r); }).length;
  return '<div style="padding:12px 20px"><button type="button" class="oo-old" data-oo="old" aria-expanded="false" style="' + B + 'font-size:14px;padding:10px 14px;border-color:#f59e0b;background:#fffbeb;color:#92400e">Old, check these first (' + list.length + ') ' + money(t) + '</button><div data-oo-old hidden style="margin-top:8px"><div style="font-size:12.5px;color:#475569;line-height:1.5;margin-bottom:8px">Due more than 60 days ago and not marked paid. They are not in the totals above. Pay one only when you know it is still owed.</div>'
    + (n && canUse() ? '<button type="button" data-oo="before" style="' + B + 'margin-bottom:8px">Paid before the CRM (' + n + ')</button>' : '') + table + '</div></div>';
}
function before(r){ var d = s(r.recv || (function(iv){ return iv && (iv.recvDate || iv.date || iv.billDate); })(W._gcPartPaid && W._gcPartPaid.find(r.id))).slice(0, 10); return !!d && d <= CRM_FROM; }
function oldNote(r){ return before(r) ? 'If it was paid before we used the CRM: Paid before the CRM' : 'If it is paid already, open the bill and record the payment'; }

/* save on the job, as the other job fields are saved */
function saveJob(pid, patch){
  var at = new Date().toISOString(), did = false, apply = function(l){ return (Array.isArray(l) ? l : []).map(function(x){ return x && s(x.id) === s(pid) ? Object.assign({}, x, patch, { updatedAt: at }) : x; }); };
  if (W._setProjects) try { W._setProjects(function(l){ var u = apply(l); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} did = true; return u; }); did = true; } catch (e) {}
  if (!did) { var u = apply(projects()); try { if (W._gcApplySync) W._gcApplySync('projects', u); else if (W.idbSet) W.idbSet('projects', u); } catch (e) {} if (W._crm) W._crm.projects = u; }
  var p = job(pid); if (p) Object.assign(p, patch, { updatedAt: at });
}
/* '' = saved, else what is wrong */
function setTurnedIn(pid, date){
  if (!canUse()) return 'Only an admin or the office can set this day.'; var p = job(pid); if (!p) return 'The job is not on this computer yet. Try again in a moment.'; date = s(date);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(Date.parse(date))) return 'Pick the day it was turned in.'; if (date > today()) return 'That day has not come yet. Pick today or an earlier day.'; if (date < '2020-01-01') return 'Look at the year of that day.';
  var was = p.commTurnedIn || {}, at = new Date().toISOString(), by = me(); if (s(was.date) === date) return '';
  saveJob(pid, { commTurnedIn: { date: date, by: by, at: at, log: (was.log || []).concat([{ date: date, was: s(was.date), wasBy: s(was.by), wasAt: s(was.at), by: by, at: at }]).slice(-40) } }); safeTidy(); return '';
}
function canUndo(L){ var i, back = 0; for (i = (L || []).length - 1; i >= 0; i--) { if (L[i].undo) back++; else if (back) back--; else return L[i]; } return null; }
function undoTurnedIn(pid){
  if (!canUse()) return 'Only an admin or the office can change this day.'; var p = job(pid), t = p && p.commTurnedIn, L = (t && t.log) || [], x = canUndo(L); if (!x) return 'There is nothing to undo.';
  var at = new Date().toISOString(), by = me(); saveJob(pid, { commTurnedIn: { date: s(x.was), by: s(x.wasBy), at: s(x.wasAt), log: L.concat([{ undo: true, date: s(x.was), was: s(t.date), by: by, at: at }]).slice(-40) } }); safeTidy(); return '';
}

/* how it was worked out: the numbers kept in the ledger; today's only next to them */
async function working(id){
  var c = queue().filter(function(x){ return x && x.id === id; })[0]; if (!c) return ''; var pid = c.jobId, e = ledger()[pid] || {}, part = partOf(c), out = '', live = null, bill = null;
  function L(t, a, k){ return '<div class="l ' + (k || '') + '"><span>' + esc(t) + '</span><span>' + (a == null ? '' : esc(a)) + '</span></div>'; }
  if (e.revenue == null && e.expenses == null) return '<div>The working of this one was not kept. Work it out again to see it.</div>' + again(pid);
  try { live = await W._gcJobExpenses(pid); } catch (x) {} try { bill = W._gcJobBilled ? r2(W._gcJobBilled(pid)) : null; } catch (x) {}
  var P = e.costParts || (live && Math.abs(n2(live.total) - n2(e.expenses)) < 0.005 ? live : null), rev = n2(e.billed != null ? e.billed : e.revenue), had = r2(Object.keys(e.hand || {}).reduce(function(t, k){ return t + n2(e.hand[k]); }, 0));
  out += L('Billed', money(rev)); if (n2(e.msTax)) out += L('Mississippi tax', money(-n2(e.msTax))); out += L('Overhead', money(-n2(e.overhead))) + L('Job costs', money(-n2(e.expenses)));
  if (P) out += L('Materials', money(n2(P.materials) + n2(P.supplies)), 'i') + L('Labor', money(P.labor), 'i') + L('Subs', money(P.subs), 'i') + L('Other', money(P.other), 'i');
  out += L('Profit', money(e.profit), 'b'); if (!e.method || e.method === 'split') out += L('Share ' + r2(e.pmPct) + '%', money(Math.max(0, n2(e.profit) * n2(e.pmPct) / 100))); else if (e.note) out += L(s(e.note));
  if (s(e.bringer)) out += L(part === 2 ? 'Half, for bringing the job in' : 'Half, for running the job'); if (had) out += L('Already paid', money(had)); out += L('This check', money(c.amount), 'b') + (e.at ? '<div style="color:#64748b">Worked out ' + esc(nice(localDay(e.at))) + '</div>' : '');
  var w = []; if (live && Math.abs(n2(live.total) - n2(e.expenses)) > 0.004) w.push('Costs changed since: was ' + money(e.expenses) + ', now ' + money(live.total) + '.'); if (bill != null && Math.abs(bill - rev) > 0.004) w.push('Billed changed since: was ' + money(rev) + ', now ' + money(bill) + '.');
  return out + (w.length ? '<div style="color:#b45309;font-weight:700;margin-top:6px">' + esc(w.join(' ')) + '</div>' + again(pid) : '');
}
function again(pid){ return written(pid) ? '<div>A check of this commission was already written, so it is not worked out again.</div>' : '<button type="button" data-oo="again" style="' + B + '">Work it out again</button>'; }
function written(pid){ var e = ledger()[pid] || {}; return queue().some(function(c){ return engine(c) && done(c) && s(c.jobId) === s(pid); }) || e.paid === true || Object.keys(e.paidChecks || {}).length > 0; }
async function rework(pid, id){
  if (!canUse()) return { error: 'Only an admin or the office can do this.' }; if (written(pid)) return { error: 'A check of this commission was already written. Nothing was changed.' };
  var c = queue().filter(function(x){ return x && x.id === id; })[0] || {}, was = r2(c.amount), x = null; try { x = await W._gcJobExpenses(pid); } catch (e) {}
  if (!x || !(n2(x.total) > 0)) return { error: 'No job costs are on file, so it cannot be worked out. Nothing was changed.' };
  var r = null; try { r = await W._gcQueueCommissionForJob(pid, { force: true, rework: true, by: me() }); } catch (e) {}
  if (!r || !r.ok) return { error: 'Not changed: ' + s(r && r.why || 'it could not be worked out') + '.' }; safeTidy(); return { ok: true, say: 'Worked out again: ' + money(partOf(c) === 2 ? r.bringerAmount : r.amount) + ' (was ' + money(was) + ').' };
}
function reopen(say, bad){ var o = D.getElementById('_peOv'), b = D.querySelector('#_peOv [data-oo-list]'), top = b ? b.scrollTop : 0, all = o ? o.scrollTop : 0; Promise.resolve(W._gcOpenPayEveryone()).then(function(){ var n = D.querySelector('#_peOv [data-oo-list]'), m = D.getElementById('_peMsg'); if (n) n.scrollTop = top; if (all) D.getElementById('_peOv').scrollTop = all; if (m && say) { m.textContent = say; m.style.color = bad ? '#b91c1c' : '#166534'; } }); }
if (D && D.addEventListener) D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-oo]'); if (!b) return; var a = b.getAttribute('data-oo'), x = b.closest('[data-oo-check]'), q = function(k){ return x.querySelector('[data-oo-' + k + ']'); }, say = function(t){ q('msg').textContent = t; }, pid = x && x.getAttribute('data-oo-pid'), id = x && x.getAttribute('data-oo-check');
  if (a === 'old') { var o = b.parentNode.querySelector('[data-oo-old]'); o.hidden = !o.hidden; b.setAttribute('aria-expanded', String(!o.hidden)); return; }
  if (a === 'before') { var pe = D.getElementById('_peOv'), cr = D.getElementById('_crClose'); if (pe) pe.remove(); if (cr) cr.click(); if (W._gcPaidBeforeSheet) W._gcPaidBeforeSheet(); return; }
  if (!x) return;
  if (a === 'turn') { q('form').hidden = !q('form').hidden; say(''); return; }
  if (a === 'save' || a === 'undo') { var e = a === 'save' ? setTurnedIn(pid, q('form').querySelector('input').value) : undoTurnedIn(pid); if (e) { say(e); return; } reopen(a === 'save' ? 'Saved. The pay date follows the day it was turned in.' : 'The turn-in day is back as it was.'); return; }
  if (a === 'work') { var w = q('work'); w.hidden = !w.hidden; b.setAttribute('aria-expanded', String(!w.hidden)); if (!w.hidden) { w.textContent = 'Reading the job…'; working(id).then(function(h){ w.innerHTML = h; }, function(){ w.textContent = 'That could not be read. Try again.'; }); } return; }
  if (a === 'again') { b.disabled = true; b.textContent = 'Working it out…'; rework(pid, id).then(function(r){ if (r.error) { say(r.error); b.disabled = false; b.textContent = 'Work it out again'; } else reopen(r.say); }); }
});
W._gcOweOnce = { tidy: safeTidy, draft: draft, clear: clear, archive: archive, has: has, idFor: idFor, engine: engine, turnIn: turnIn, rule: rule, hold: hold, heldChecks: heldChecks, gone: gone, isOld: isOld, supplierOf: supplierOf, place: place, suppliers: suppliers, sum: sum, rowsOf: rowsOf, inRuns: inRuns,
  nice: nice, words: words, css: css, more: more, oldBox: oldBox, oldNote: oldNote, setTurnedIn: setTurnedIn, undoTurnedIn: undoTurnedIn, working: working, rework: rework, canUse: canUse, far: function(){ return '2099-12-31'; } };
})(window);
