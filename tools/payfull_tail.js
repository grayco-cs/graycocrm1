/* patch PAYFULL (owner 12/28) — tools/patch_PAYFULL.py · tools/payfull_tail.js (this text, word for word)
   1. THE SUB PAY RULE (patch PAYREL: the 1st and the 15th). In by the Wednesday before the payday and approved by your project manager by Thursday,
      2 PM: paid that payday. Otherwise: the next payday. The rule itself is /subpay-core.js (the server requires the same file); here: which calendar, which day a
      bill came in, which day it was approved. Every pay date of a sub bill on the page is asked here (window._gcSubPay).
      The calendar is the saved payroll calendar. People who may not open the payroll settings get its few date fields with the check run
      settings (payCal: no pay figures). No calendar read yet = no date is given and none is saved.
   Console: _gcSubPay.state() */
(function(){
'use strict';
var W = window, D = document; if (W.__GC_PAYFULL__) return; W.__GC_PAYFULL__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, core = W._gcSubPayCore;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function n2(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(n2(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + n2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function lsj(k, d){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function crm(){ return W._crm || {}; }
function invs(){ return arr(crm().invoices || crm().invs); }
function job(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function canPay(){ try { return !!(W.__GC_PAY && W.__GC_PAY.canSee && W.__GC_PAY.canSee()); } catch (e) { return false; } }
/* a moment (or a day) → its day in Memphis */
function central(v){
  if (v == null || v === '') return ''; var t = s(v); if (/^\d{4}-\d\d-\d\d$/.test(t)) return t;
  var d = new Date(typeof v === 'number' || /^\d{12,}$/.test(t) ? +v : t); if (isNaN(d)) return '';
  try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return d.toISOString().slice(0, 10); }
}
function today(){ return central(Date.now()); }

/* ── the calendar ── */
var CAL = null, SRC = '', ASKED = false, KEYT = '', LISTEN = [];
function crs(){ try { return W._gcCheckRunSettings ? W._gcCheckRunSettings() : lsj('gc_checkrun_settings', {}); } catch (e) { return {}; } }
function take(set, src){
  var c = crs(), k = JSON.stringify([core.calOf(set), c.cutoffDay]); if (k === KEYT) return true;
  CAL = core.cal(set, c); if (!CAL) return false; KEYT = k; SRC = src; later(function(){ try { if (W._gcRefreshCheckRun) W._gcRefreshCheckRun(); } catch (e) {} }, 50); return true;
}
/* one row of the cloud: { v } (v null = never saved), or null when it could not be read */
function kv(key){ var u = s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''), k = s(localStorage.getItem('grayco_sb_key')); if (!u || !k) return Promise.resolve(null);
  return W.fetch(u + '/rest/v1/gc_kv?key=eq.' + key + '&select=key,value', { headers: { apikey: k, Authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(l){ if (!Array.isArray(l)) return null; var v = l[0] && l[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } } return { v: v || null }; }).catch(function(){ return null; }); }
var PUB = false;
function maySend(k){ try { var c = W.__GC_SEC2; return !c || !c.can || c.can('write', k) !== false; } catch (e) { return true; } }   /* patch CALQUIET: nobody is told about a change the CRM made itself */
function publish(set){   /* the few calendar fields for the project managers, once, when they changed. Written onto the cloud's own copy: this computer may not have the rest of these settings yet */
  var want = Object.assign({ v: 1 }, core.calOf(set)), K = 'gc_checkrun_settings', is = function(c){ return !!c && JSON.stringify(c.payCal || null) === JSON.stringify(want); }; if (PUB || is(lsj(K, null)) || !maySend(K)) return Promise.resolve(false); PUB = true;
  return (s(localStorage.getItem('grayco_sb_url')) ? kv(K) : Promise.resolve({ v: lsj(K, null) })).then(function(r){ PUB = false; if (!r || (r.v && (typeof r.v !== 'object' || Array.isArray(r.v)))) return false;
    var mine = lsj(K, null), full = Object.assign({}, r.v, { payCal: want }); try { localStorage.setItem(K, JSON.stringify(mine && Object.keys(mine).some(function(x){ return x !== 'payCal'; }) ? Object.assign({}, mine, { payCal: want }) : full)); } catch (e) {}
    if (!is(r.v)) try { if (W._supaUpsert) W._supaUpsert(K, full); } catch (e) {} return true; }, function(){ PUB = false; return false; });
}
function cloudSet(){   /* an office computer that has no payroll settings here: asked once, so "never saved" and "not here yet" are not mixed up */
  if (ASKED || !s(localStorage.getItem('grayco_sb_url')) || !s(localStorage.getItem('grayco_sb_key'))) return Promise.resolve(null); ASKED = true;
  return kv('payrollSettings').then(function(r){ return r ? r.v || {} : null; });
}
function load(){
  if (!core) core = W._gcSubPayCore; if (!core) return Promise.resolve(false);
  var here = canPay() && W.idbGet ? Promise.resolve(W.idbGet('payrollSettings')).catch(function(){ return null; }) : Promise.resolve(null);
  return here.then(function(v){ if (v && typeof v === 'object' && !Array.isArray(v)) { take(v, 'payroll settings'); publish(v); return true; }
    var pc = crs().payCal; if (pc && pc.v) return take(pc, 'check run settings');
    return canPay() ? cloudSet().then(function(c){ if (!c) return !!CAL; take(c, 'cloud'); publish(c); return true; }) : !!CAL; });
}
[300, 2500, 6000, 15000, 40000].forEach(function(ms){ later(function(){ load().catch(function(){}); }, ms); });

/* ── one bill ── */
var QC = { raw: null, m: {} };
function qRow(id){ var raw = null; try { raw = localStorage.getItem('gc_sub_approvals'); } catch (e) {} if (raw !== QC.raw) { QC = { raw: raw, m: {} }; try { arr(JSON.parse(raw || '[]')).forEach(function(a){ var k = a && s(a.invId || a.id); if (k && !QC.m[k]) QC.m[k] = a; }); } catch (e) {} } return QC.m[s(id)] || null; }
function recvAt(iv){ return core.moment(iv.recvDate || iv.receivedDate || iv.date || iv.billDate || iv.createdAt, iv.recvAt, iv.receivedAt, iv.createdAt); }   /* with its time: 2 PM decides on the last day */
function recvOf(iv){ return central(iv.recvDate || iv.receivedDate || iv.date || iv.billDate || iv.createdAt); }
function approved(iv){ try { return !!((W._gcPartPaid && W._gcPartPaid.approved && W._gcPartPaid.approved(iv)) || (W._gcInvoiceApproved && W._gcInvoiceApproved(iv))); } catch (e) { return low(iv.status) === 'approved'; } }
/* the day it was really approved: the time kept on the bill, or the time of the decision itself when that is earlier (an approval given on a phone or without
   a signal can reach the bill later). Not known = '' (then the day it came in decides) */
function apprDay(iv){ var a = central(iv.approvedAt || iv.approvedDate), q = qRow(iv.id), b = q && /approved/.test(low(q.status)) ? central(q.pmDecidedAt) : ''; return a && b ? (b < a ? b : a) : a || b; }
/* the same with its time */
function apprAt(iv){ var a = iv.approvedAt || iv.approvedDate || '', q = qRow(iv.id), b = q && /approved/.test(low(q.status)) ? q.pmDecidedAt || '' : '', x = central(a), y = central(b); if (!x || !y) return a || b;
  if (x !== y) return y < x ? b : a; var p = Date.parse(a), r = Date.parse(b), hp = /T\d\d:/.test(s(a)), hr = /T\d\d:/.test(s(b)); return hp && hr ? (r < p ? b : a) : hr ? b : a; }
function noApproval(){ return crs().requireApproval === false; }
function info(iv, day){ if (!iv) return core ? core.where(null) : {}; var ok = noApproval() || approved(iv); return core.where(CAL, Object.assign({ recv: recvAt(iv), isApproved: ok, approved: ok && !noApproval() ? apprAt(iv) : '' }, day && day !== today() ? { today: day } : { now: Date.now() })); }
/* the rule for a day alone (a bill that is not on file yet) */
function dateFor(recv, o){ var r = core ? core.where(CAL, Object.assign({ recv: !recv || s(recv) === today() ? Date.now() : recv }, o || {})) : { payDate: '' }; return { payDate: r.payDate || '', cutoff: r.cutoff || '', approveBy: r.approveBy || '', nominal: r.nominal || '', madeCutoff: !!r.inTime, rule: r.payDate ? r.rule : 'The payroll calendar is still loading', ready: !!CAL }; }
function termsOf(iv){ try { return low(W._gcSubTerms ? W._gcSubTerms(iv) : iv.payTerms) || 'friday'; } catch (e) { return 'friday'; } }
function byRule(iv){ var t = termsOf(iv); return !s(iv.payDateOverride) && (t === 'friday' || t === 'nextpayroll') && !(W._gcAlwaysThisFriday && W._gcAlwaysThisFriday(iv.sub)); }
function dead(iv){ return !iv || iv.deleted === true || (low(iv.status) === 'denied' && !sentBack(iv)) || /^(paid|void|voided|rejected|declined|cancell?ed|deleted)$/.test(low(iv.status)); }
/* the pay date of a bill as every list reads it */
function dateOf(iv){ var o = s(iv && iv.payDateOverride).slice(0, 10); if (!iv) return ''; if (o) return o; if (byRule(iv)) return CAL ? info(iv).payDate : s(iv.payDate).slice(0, 10); var d = ''; try { d = W._gcSubPayDate ? s(W._gcSubPayDate(iv)) : ''; } catch (e) {} return d || (termsOf(iv) === 'manual' ? '' : s(iv.payDate).slice(0, 10)); }
/* missed the Wednesday cut-off of the payroll week it came in */
function late(iv){ if (!CAL || !iv || !byRule(iv)) return false; var d = recvOf(iv), w = d && core.paydays(CAL, d, 0, 0)[0]; return !!w && core.where(CAL, { recv: recvAt(iv) }).payDate > w.payDate; }
/* the project manager whose yes it waits for ('' = no project manager on the job, or he typed the bill in himself: an admin or the office) */
function typedBy(iv){ return s(iv.enteredBy || iv.createdBy || iv.addedBy || iv.by); }
function same(a, b){ a = low(a); b = low(b); if (!a || !b) return false; if (a === b) return true; var u = arr(crm().users).filter(function(x){ return x && (low(x.email) === a || low(x.name) === a); })[0]; return !!u && (low(u.email) === b || low(u.name) === b); }
function pmOf(iv){ var p = job(iv.pid || iv.jobId), pm = s(p && p.pm); return pm && !same(typedBy(iv), pm) ? pm : ''; }
function waits(iv){ return !dead(iv) && !noApproval() && !approved(iv); }
function waitText(iv, short){ var i = info(iv), pm = pmOf(iv); if (!i.payDate) return 'not approved yet'; return 'needs ' + (pm ? (short ? 'your' : 'the PM\'s') : 'an admin\'s or the office\'s') + ' approval by ' + core.nice(i.approveBy) + ', 2 PM to be paid ' + core.nice(i.payDate); }
/* the paper that stops his yes, and what is over the sub's bid on the job: said with the bill, before anybody approves it */
var PC = { at: 0, m: {} };
function stops(iv){ var id = s(iv.id), n = Date.now(); if (n - PC.at > 3000) PC = { at: n, m: {} }; if (!(id in PC.m)) { var p = null; try { p = papers(iv); } catch (e) {} PC.m[id] = p && p.kind !== 'loading' ? p.why : ''; } return PC.m[id]; }
function overBid(iv){ var p = job(iv.pid || iv.jobId), b, co = 0; if (!p || !isSub(iv)) return 0; b = bidLeft(p, s(iv.sub || iv.vendor), s(iv.subId)); if (!(b.bid > 0)) return 0; try { var ck = W._gcSubPayCheck ? W._gcSubPayCheck(iv.id, true) : null; co = r2(ck && ck.changeOrders); } catch (e) {} var o = r2(b.billed - b.bid - co); return o > 0.5 ? o : 0; }
function overText(iv){ var o = overBid(iv); return o ? 'All his bills on this job are ' + money(o) + ' over his bid' : ''; }
function waitFull(iv, short){ var x = stops(iv); return [waitText(iv, short), x ? 'Can not be approved yet: ' + x : '', overText(iv)].filter(Boolean).join('. '); }
/* one line for a waiting bill: "needs the PM's approval by Thursday Jan 14, 2 PM to be paid Friday Jan 15" (for the project manager himself: "needs your approval ...") */
function byId(id){ id = s(id); return invs().filter(function(v){ return v && s(v.id) === id; })[0] || null; }
function meName(){ return s(localStorage.getItem('grayco_user')); }
function mine(iv){ return !!iv && same(pmOf(iv), meName()); }
function why(id){ var iv = byId(id), b4 = iv ? beforeText(iv, mine(iv)) : ''; if (b4) return b4 + (waits(iv) && CAL && byRule(iv) ? '. The rest: ' + waitFull(iv, mine(iv)) : ''); return iv && waits(iv) && byRule(iv) && CAL ? waitFull(iv, mine(iv)) : ''; }
function mineFirst(id){ var iv = byId(id); if (!iv || !waits(iv) || !CAL || !mine(iv)) return false; var n = core.paydays(CAL, today(), 0, 0)[0], d = dateOf(iv); return !!n && !!d && d <= n.payDate; }
function todo(rows){ var l = arr(rows).map(function(a){ return byId(a.invId || a.id); }).filter(function(iv){ return iv && waits(iv) && byRule(iv); }).map(function(iv){ return info(iv); }).filter(function(i){ return i.payDate; }).sort(function(a, b){ return a.payDate < b.payDate ? -1 : 1; })[0]; return l ? 'Approve by ' + core.nice(l.approveBy) + ', 2 PM to pay ' + core.nice(l.payDate) + '. No check is cut until you approve.' : ''; }
function stale(iv){ if (!CAL || low(iv.type) !== 'sub' || dead(iv) || !byRule(iv)) return false; var i = info(iv); return !!i.payDate && (s(iv.payDate).slice(0, 10) !== i.payDate || s(iv.payDateRule) !== i.rule); }
W._gcSubPay = { ready: function(){ return !!CAL; }, cal: function(){ return CAL; }, load: load, core: core, info: info, dateFor: dateFor, dateOf: dateOf, byRule: byRule, late: late, pmOf: pmOf, waits: waits, waitText: waitText, waitFull: waitFull, overBid: overBid, stale: stale, apprDay: apprDay, recvOf: recvOf, today: today, dead: dead, qRow: qRow, why: why, mineFirst: mineFirst, todo: todo, byId: byId,
  paydays: function(day, back, fwd){ return CAL ? core.paydays(CAL, s(day).slice(0, 10) || today(), back, fwd) : []; }, SENTENCE: core && core.SENTENCE, state: function(){ return { ready: !!CAL, from: SRC, calendar: CAL && 'semimonthly', next: CAL ? core.paydays(CAL, today(), 0, 2) : [] }; } };
load().catch(function(){});
/* ── 2. may this bill be paid? One answer for every pay list, the bank file, Mark paid and the checks (window._gcSubPay.hold).
   null = yes. Else { kind, why } : amount · sub (not picked / not on the list) · papers (COI, W-9, over the signed agreement) · waiver · davis · sent (in a bank file that
   went out) · join (a check was written before the invoice came: is this its invoice?) ── */
function PP(){ return W._gcPartPaid || null; }
function isSub(iv){ return !!iv && low(iv.type) === 'sub'; }
function sameSub(a, b){ var x = s(a.subId), y = s(b.subId); if (x && y) return x === y; var n = function(v){ return low(v).replace(/\b(llc|inc|co|corp|company|the)\b\.?/g, '').replace(/[^a-z0-9]/g, ''); }; return !!n(a.sub || a.vendor) && n(a.sub || a.vendor) === n(b.sub || b.vendor); }
function gone(iv){ return !iv || iv.deleted === true || /^(void|voided|deleted|rejected|cancell?ed)$/.test(low(iv.status)); }
function sentIn(iv){   /* the bank payment file this bill went out with, as long as nobody said how that ended */
  var id = s(iv.id), f = arr(crs().bankFiles).filter(function(x){ return x && x.paid && x.paid[id] != null && !(x.off && x.off[id]); }).pop(); if (!f) return null;
  return arr(iv.payments).some(function(p){ return p && !/^void/.test(low(p.status)) && s(p.at || p.date) >= s(f.at).slice(0, s(p.at) ? 24 : 10); }) ? null : { date: s(f.date), at: s(f.at), by: s(f.by), amount: r2(f.paid[id]) };
}
function waitsInvoice(iv){ return invs().filter(function(p){ return p && p.needsInvoice === true && !gone(p) && s(p.id) !== s(iv.id) && sameSub(p, iv) && (!s(iv.pid) || s(p.pid) === s(iv.pid)) && arr(iv.notForCheck).indexOf(s(p.id)) < 0; })[0] || null; }
function ownRow(iv){ return arr(iv && iv.payments).filter(function(p){ return p && p.own === true; }).pop() || null; }
function papers(iv){
  var ck = null, p = []; if (crs().requireCompliance === false) return null; try { ck = W._gcSubPayCheck ? W._gcSubPayCheck(iv.id, true) : null; } catch (e) {} if (!ck || ck.supplier || ck.overridden) return null;
  p = arr(ck.problems).map(function(x){ return s(x).replace(/\.$/, ''); });
  try { var g = W._gcSubPayHold && W._gcSubPayHold(iv, { ok: false, note: 'missing general liability' }); if (g && g.ok) p = p.filter(function(x){ return !/COI/.test(x) || /W-9/.test(x); }); } catch (e) {}   /* an admin let this one go without the COI */
  return p.length ? { kind: ck.loading ? 'loading' : ck.noSub || ck.notListed ? 'sub' : 'papers', why: p.join('. ') } : null;
}
function hold(iv, o){
  o = o || {}; if (!isSub(iv)) return null; if (!(r2(iv.amt || iv.amount) > 0)) return { kind: 'amount', why: 'Needs an amount' };
  var j = !iv.needsInvoice && waitsInvoice(iv); if (j) { var c = ownRow(j) || {}; return { kind: 'join', id: s(j.id), why: 'Check ' + (s(c.checkNo) || '(no number)') + ' for ' + money(c.amount || j.amt) + ' went to this sub before an invoice came. Is this its invoice?' }; }
  var b = sentIn(iv); if (b && (o.run ? b.date !== o.run : o.method === 'check')) return { kind: 'sent', date: b.date, amount: b.amount, why: 'It is in the bank payment file of ' + core.nice(b.date) + ', so a second payment is stopped' };
  if (o.anyway) return null;
  var pr = papers(iv); if (pr) return pr;
  try { var v = W._gcDavis && W._gcDavis.payHold ? s(W._gcDavis.payHold(iv)) : ''; if (v) return { kind: 'davis', why: v }; } catch (e) {}
  try { var h = crs().requireCompliance !== false && W._gcSubPayHold ? W._gcSubPayHold(iv, { ok: true, note: '' }) : null; if (h && h.ok === false && s(h.note)) return { kind: h.davis ? 'davis' : 'waiver', why: s(h.note) }; } catch (e) {}
  return null;
}
/* the sub's bid on the job, less what is billed already → what a new bill of ours may still say */
function bidLeft(p, name, subId){
  var l = arr(p && p.subs).filter(function(x){ return x && ((s(subId) && s(x.subId) === s(subId)) || (s(name) && low(x.name || x.sub) === low(name))); }), ids = l.map(function(x){ return s(x.subId); }).filter(Boolean), bid = l.reduce(function(t, x){ return t + (n2(x.agreementAmt) || n2(x.bidAmt || x.amount)); }, 0);
  var who = { subId: s(subId) || ids[0] || '', sub: s(name) || s((l[0] || {}).name) }, billed = invs().filter(function(iv){ return isSub(iv) && !gone(iv) && !/^denied$/.test(low(iv.status)) && s(iv.pid) === s(p && p.id) && sameSub(iv, who); }).reduce(function(t, iv){ return t + n2(iv.amt || iv.amount); }, 0);
  return { bid: r2(bid), billed: r2(billed), left: Math.max(0, r2(bid - billed)), subId: who.subId };
}

/* a line for the office (its to-do list), once */
function task(id, label, note){
  var l = lsj('gc_office_tasks', []); if (!Array.isArray(l) || l.some(function(t){ return t && t.id === id; })) return; l.unshift({ id: id, label: label, note: note || '', addedBy: 'GrayCo CRM', addedAt: new Date().toISOString(), done: false, auto: true });
  try { localStorage.setItem('gc_office_tasks', JSON.stringify(l)); if (W._gcApplyOrQueue) W._gcApplyOrQueue('gc_office_tasks', l); if (W._gcOfficeTasksPush) W._gcOfficeTasksPush(); else if (W._supaUpsert) W._supaUpsert('gc_office_tasks', l); } catch (e) {}
}
function me(){ try { var u = W._gcMeUser && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} return meName() || 'office'; }
function typedByMe(id){ var iv = byId(id), p = iv && job(iv.pid || iv.jobId); return !!iv && same(typedBy(iv), meName()) && same(s(p && p.pm), meName()); }

/* ── 3. a check we write ourselves ──
   It is one more way to press "paid", not another list: the payment sits on the bill (window._gcPartPaid.pay), its check in the check list, its line in the register, and
   everything that adds up payments (job cost, the sub's year total, the sub's portal) reads it there. */
function canOwn(){ return canPay(); }
function owns(){ var o = []; invs().forEach(function(iv){ if (!isSub(iv) || gone(iv)) return; arr(iv.payments).forEach(function(p){ if (p && p.own === true && !/^void/.test(low(p.status))) o.push({ iv: iv, p: p }); }); }); return o.sort(function(a, b){ return s(b.p.date).localeCompare(s(a.p.date)); }); }
function acctNames(){ var l = lsj('gc_stmt_bank_accts', []), o = {}; arr(l).forEach(function(x){ if (s(x)) o[s(x)] = 1; }); owns().forEach(function(x){ if (s(x.p.account)) o[s(x.p.account)] = 1; }); return Object.keys(o); }
/* the same number used before (from the same account, or where the account was not kept) */
function usedNo(no, acct){
  var o = [], seen = {}, k = function(v){ return s(v).replace(/^0+/, ''); }, add = function(who, amt, date, a, key){ if (seen[key] || (s(a) && acct && low(a) !== low(acct))) return; seen[key] = 1; o.push(s(who) + ', ' + money(amt) + (s(date) ? ', ' + core.nice(s(date).slice(0, 10)) : '')); };
  if (!k(no)) return o;
  invs().forEach(function(iv){ if (!iv || gone(iv) || low(iv.type) === 'client') return; arr(iv.payments).forEach(function(p){ if (p && !/^void/.test(low(p.status)) && k(p.checkNo) === k(no)) add(iv.sub || iv.supplier || iv.vendor, p.amount, p.date, p.account, s(p.id)); }); });
  var P = PP(); arr(P && P.queue ? P.queue() : []).forEach(function(c){ if (c && s(c.dir || 'out') !== 'in' && /^(written|signed)$/.test(low(c.status)) && k(c.checkNo) === k(no) && !s(c.billPay)) add(c.emp, c.amount, c.payDate || c.writtenAt, c.account, s(c.id)); }); return o;
}
var INP = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:15px;background:#fff;color:#1f2937', LB = 'display:block;font-size:12.5px;color:#4b5563;margin-top:9px';
function fields(o){
  return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 10px"><label style="' + LB + '">Check number<input data-oc="no" inputmode="numeric" autocomplete="off" style="' + INP + '"></label><label style="' + LB + '">Date on the check<input data-oc="date" type="date" value="' + today() + '" style="' + INP + '"></label>'
    + '<label style="' + LB + '">Amount<input data-oc="amt" inputmode="decimal" value="' + (o.amt ? o.amt.toFixed(2) : '') + '" style="' + INP + '"></label><label style="' + LB + '">From which account<input data-oc="acct" list="gc-oc-accts" autocomplete="off" value="' + esc(acctNames()[0] || '') + '" placeholder="for example Operating" style="' + INP + '"><datalist id="gc-oc-accts">' + acctNames().map(function(a){ return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></label></div>'
    + '<label style="' + LB + '">Why we wrote it ourselves<input data-oc="why" autocomplete="off" placeholder="for example: he needed it before the Friday run" style="' + INP + '"></label>'
    + '<label style="' + LB + '">Photo or PDF of the check (can be added later)<input data-oc="file" type="file" accept="image/*,application/pdf" style="' + INP + ';padding:8px"></label>'
    + (o.warn || '') + '<label data-oc-dup style="display:none;margin-top:10px;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:9px;font-size:13px;color:#78350f"><span data-oc-duptext></span><br><input type="checkbox" data-oc="again"> Yes, this same check also pays this bill</label>';
}
function warnBox(l){ return l.length ? '<div data-oc-warn style="margin-top:10px;background:#fffbeb;border-left:4px solid #d97706;border-radius:6px;padding:8px 10px;font-size:13px;color:#78350f;line-height:1.5">' + l.map(esc).join('<br>') + '<br><b>Your reason is kept with the check. What is missing stays open.</b></div>' : ''; }
function read(ov){ var g = function(k){ var e = ov.querySelector('[data-oc="' + k + '"]'); return e ? s(e.value) : ''; }, fi = ov.querySelector('[data-oc="file"]'), ag = ov.querySelector('[data-oc="again"]'); return { no: g('no').replace(/^#\s*/, ''), date: g('date'), amt: r2(g('amt')), acct: g('acct'), why: g('why'), sub: g('sub'), pid: g('pid'), file: fi && fi.files && fi.files[0] || null, again: !!(ag && ag.checked) }; }
function wrong(v){
  var d = Date.parse(v.date); if (!v.no) return 'What is the check number?'; if (isNaN(d)) return 'What date is on the check?'; if (d > Date.now() + 15 * 864e5 || d < Date.now() - 400 * 864e5) return 'Look at the date on the check again.';
  if (!(v.amt > 0)) return 'What is the amount of the check?'; if (!v.acct) return 'From which account?'; if (v.why.length < 3) return 'Say why we wrote it ourselves.'; return '';
}
function dupAsk(ov, v){ var u = usedNo(v.no, v.acct), b = ov.querySelector('[data-oc-dup]'); if (!u.length || v.again) return ''; b.style.display = 'block'; ov.querySelector('[data-oc-duptext]').textContent = 'Check ' + v.no + (v.acct ? ' from ' + v.acct : '') + ' is written down already: ' + u.slice(0, 3).join('; ') + '.'; return 'Is it the same check? If not, look at the number.'; }
function store(f, no, who, pid){ if (!f || typeof W._gcStoreFile !== 'function') return Promise.resolve([]); return Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: s(pid), name: 'Check ' + no + ' ' + who + (s(f.name).match(/\.[a-z0-9]+$/i) || [''])[0] })).then(function(m){ return m && m.ref ? [{ ref: s(m.ref), name: s(m.name || f.name), type: s(m.type || f.type) }] : []; }, function(){ return []; }); }
/* the bill (or a new one for a check without a bill) and the check, saved in one place. v: no, date, amt, acct, why, files */
function record(iv, v, o){
  o = o || {}; var P = PP(), at = new Date().toISOString(), by = me(), ck = o.fresh ? papersNow(iv) : papers(iv), dv = ''; try { dv = W._gcDavis && W._gcDavis.payHold ? s(W._gcDavis.payHold(iv)) : ''; } catch (e) {}
  var lack = [ck && ck.why, dv].filter(Boolean).join('. '), late = !approved(iv) && !noApproval(), pm = late ? s((job(iv.pid) || {}).pm) : '', note = { at: at, by: by, why: v.why, no: v.no, date: v.date, amount: v.amt, pm: pm };
  var row = { own: true, account: v.acct, why: v.why, files: v.files || [], writtenBy: by, writtenAt: at }; if (late) row.beforePm = true; if (lack) row.noPapers = lack;
  var more = { ownCheck: true }; if (late) more.paidBeforePm = note; if (!(v.amt < P(iv).left - 0.004)) more.paidVia = 'own-check';
  return P.pay(iv.id, { fresh: o.fresh ? iv : null, shown: o.shown, amount: v.amt, checkNo: v.no, method: 'check', date: v.date, by: by, anyway: true, book: true, row: row, chk: { ownCheck: true, account: v.acct, why: v.why, status: 'signed', signedBy: by, signedAt: at }, more: more }).then(function(r){
    if (r.ok) { if (late) pmRow(iv.id); if (lack) task('OWNCHK_' + r.row, 'Paper missing: ' + s(iv.sub) + ' was paid by our own check ' + v.no, lack + '. Reason for paying: ' + v.why); refresh(); }
    return r; });
}
function papersNow(iv){ return papers(iv); }
/* the project manager sees it with his sub bills; it leaves his list when he has looked */
function pmRow(id){ var q = lsj('gc_sub_approvals', []); if (!Array.isArray(q)) return; var iv = byId(id), n = 0; q = q.map(function(a){ if (!a || s(a.invId || a.id) !== s(id)) return a; n++; return a.status === 'pending_pm' ? a : Object.assign({}, a, { status: 'pending_pm', updatedAt: new Date().toISOString() }); }); if (!n && W._gcQueueSubApprovals) { try { W._gcQueueSubApprovals(); } catch (e) {} return; } if (n && iv) { try { localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); if (W._supaUpsert) W._supaUpsert('gc_sub_approvals', q); } catch (e) {} } }
function beforeText(iv, mineNow){ var b = iv && iv.paidBeforePm; return b && !b.seenAt ? 'Paid by our own check ' + s(b.no) + ' (' + money(b.amount) + ', ' + core.nice(s(b.date)) + ') before ' + (mineNow ? 'your' : 'the PM\'s') + ' approval. Reason: ' + s(b.why) : ''; }
function refresh(){ try { if (W._gcRefreshCheckRun) W._gcRefreshCheckRun(); } catch (e) {} try { var b = D.querySelector('[data-sr-run]'); if (b && W._gcSubRunRender) { while (b && !b.hasAttribute('data-sr-body')) b = b.parentNode && b.parentNode.hasAttribute ? b.parentNode : null; if (b) W._gcSubRunRender(b); } } catch (e) {} }
function saving(ov, p, okText){ var b = ov.querySelector('[data-ask-ok]'), m = ov.querySelector('[data-ask-msg]'); b.disabled = true; m.style.color = '#4b5563'; p.then(function(r){ if (r && r.ok) { ov.remove(); if (W._gcToast) W._gcToast(okText(r)); refresh(); } else { b.disabled = false; m.style.color = '#b91c1c'; m.textContent = r && r.error || 'That did not work. Nothing was recorded.'; } }); return 'Saving…'; }
function openOwn(id){
  var P = PP(), iv = byId(id); if (!P || !iv || !canOwn()) return null; var p = P(iv), b = sentIn(iv), j = !iv.needsInvoice && waitsInvoice(iv);
  if (p.done || P.dead(iv)) return P.win('Paid by our own check', '<div style="font-size:14px;line-height:1.5">' + esc(p.done ? P.said(iv) : 'This bill is void') + '. It can not be paid again.</div>', 'OK', function(){ return ''; });
  if (b) return askSent(id); if (j) return askJoin(id);
  var w = [], pr = papers(iv), dv = ''; if (pr) w.push(pr.why + '.'); try { dv = W._gcDavis && W._gcDavis.payHold ? s(W._gcDavis.payHold(iv)) : ''; } catch (e) {} if (dv) w.push(dv + '.');
  if (!approved(iv) && !noApproval()) { var pm = s((job(iv.pid) || {}).pm); w.push(pm ? pm + ' has not approved this bill yet. He sees in the app that it was paid.' : 'This bill is not approved yet.'); }
  return P.win('Paid by our own check', '<div style="font-size:14px;line-height:1.5"><b>' + esc(iv.sub || iv.vendor) + '</b>' + (s(iv.invNum) ? ', invoice ' + esc(iv.invNum) : '') + '<br>' + money(p.left) + (p.part ? ' is still owed' : '') + '. The Friday run and the bank file leave it out from now on.</div>' + fields({ amt: p.left, warn: warnBox(w) }), 'Write it down', function(ov){
    var v = read(ov), e = wrong(v) || (v.amt > p.left + 0.004 ? money(v.amt) + ' is more than the ' + money(p.left) + ' that is owed on this bill.' : '') || dupAsk(ov, v); if (e) return e;
    return saving(ov, store(v.file, v.no, s(iv.sub), iv.pid).then(function(f){ v.files = f; return record(byId(id) || iv, v, { shown: p.left }); }), function(r){ return 'Check ' + v.no + ' is written down.' + (r.left > 0.004 ? ' ' + money(r.left) + ' stays on the pay list.' : '') + (v.files.length ? '' : ' The photo is still missing.'); }); });
}
/* a check without a bill: a bill is made with it, "Invoice still needed" */
function openNew(){
  var P = PP(); if (!P || !canOwn()) return null; var subs = arr(crm().subs).concat(arr(crm().vendors)).filter(function(x, i, a){ return x && s(x.name || x.company) && x.isSub !== false && !/supplier|vendor|material/i.test(s(x.type || x.kind || x.vendorType)) && a.findIndex(function(y){ return y && s(y.id) === s(x.id); }) === i; }), jobs = arr(crm().projects).filter(function(p){ return p && p.deleted !== true && s(p.name); });
  var by = function(k){ return function(a, b){ return s(a[k]).localeCompare(s(b[k])); }; };
  var ov = P.win('A check we wrote, no invoice yet', '<label style="' + LB + ';margin-top:2px">Sub<select data-oc="sub" style="' + INP + '"><option value="">Pick the sub</option>' + subs.slice().sort(by('name')).map(function(x){ return '<option value="' + esc(x.id) + '">' + esc(s(x.company) && s(x.name) && low(x.company) !== low(x.name) ? s(x.company) + ' (' + s(x.name) + ')' : x.name || x.company) + '</option>'; }).join('') + '</select></label><label style="' + LB + '">Job<select data-oc="pid" style="' + INP + '"><option value="">Pick the job</option>' + jobs.slice().sort(by('name')).map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(p.name + (s(p.autoPO) ? ' · ' + p.autoPO : '')) + '</option>'; }).join('') + '</select></label>' + fields({}) + '<div style="font-size:12.5px;color:#4b5563;margin-top:10px;line-height:1.5">When the invoice comes in, it joins this check and is not paid a second time.</div><div data-oc-wbox></div>', 'Write it down', function(ov){
    var v = read(ov), su = subs.filter(function(x){ return s(x.id) === v.sub; })[0], p = job(v.pid), e = !su ? 'Pick the sub.' : !p ? 'Pick the job.' : wrong(v) || dupAsk(ov, v); if (e) return e;
    var open = invs().filter(function(iv){ return isSub(iv) && !dead(iv) && !iv.needsInvoice && s(iv.pid) === v.pid && sameSub(iv, { subId: su.id, sub: su.name || su.company }) && !P(iv).done; }), box = ov.querySelector('[data-oc-wbox]');
    if (open.length && !box.getAttribute('data-seen')) { box.setAttribute('data-seen', '1'); box.innerHTML = '<div style="margin-top:10px;background:#fffbeb;border-left:4px solid #d97706;border-radius:6px;padding:8px 10px;font-size:13px;color:#78350f">This sub has ' + (open.length === 1 ? 'an open bill' : open.length + ' open bills') + ' on this job: ' + esc(open.slice(0, 3).map(function(iv){ return (s(iv.invNum) ? 'invoice ' + iv.invNum : s(iv.desc) || 'bill') + ', ' + money(P(iv).left); }).join('; ')) + '. Is the check for ' + (open.length === 1 ? 'it' : 'one of them') + '? ' + open.slice(0, 3).map(function(iv){ return '<button type="button" data-oc-open="' + esc(iv.id) + '" style="border:1px solid #d97706;background:#fff;color:#78350f;border-radius:7px;padding:5px 9px;font:inherit;font-weight:700;cursor:pointer;margin:4px 4px 0 0">Yes, ' + money(P(iv).left) + '</button>'; }).join('') + '</div>'; return 'If it is for another bill, press Write it down again.'; }
    var at = new Date().toISOString(), id = 'INVOWN' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nm = s(su.company || su.name), b = { id: id, type: 'sub', sub: nm, subId: s(su.id), pid: s(p.id), po: s(p.autoPO), amt: v.amt, date: v.date, recvDate: v.date, desc: 'Our own check ' + v.no + ', invoice still needed', needsInvoice: true, status: 'received', source: 'own-check', by: me(), createdAt: at, savedAt: at, updatedAt: at, files: [] };
    return saving(ov, store(v.file, v.no, nm, p.id).then(function(f){ v.files = f; return record(b, v, { fresh: true }); }), function(){ return 'Check ' + v.no + ' is written down. The invoice is still needed.'; }); });
  return ov;
}
/* its invoice came: the check moves onto the invoice, the bill made for the check is closed */
function join(ownId, id, by){
  var P = PP(), M = W.GCOneSrc && W.GCOneSrc.inv, a = byId(ownId), iv = byId(id); if (!P || !M || !a || !iv || !a.needsInvoice || gone(a) || gone(iv)) return false;
  var at = new Date().toISOString(), rows = arr(a.payments).filter(function(p){ return p && !/^void/.test(low(p.status)); }), late = !approved(iv) && !noApproval(), n = 0;
  P.put(id, function(b){ var x = b; rows.forEach(function(r){ var f = M.withPayment(x, r); if (f) { x = Object.assign({}, x, f); n++; } }); var l = rows[rows.length - 1] || {}; return Object.assign({}, x, { ownCheck: true, joinedCheck: s(ownId), joinedBy: s(by), joinedAt: at, updatedAt: at }, x.paid ? { checkNo: s(l.checkNo), payRef: s(l.checkNo), paidVia: 'own-check', paidBy: s(l.by) } : {}, late ? { paidBeforePm: a.paidBeforePm ? Object.assign({}, a.paidBeforePm, { seenAt: '', seenBy: '' }) : { at: at, by: s(l.by), why: s(l.why), no: s(l.checkNo), date: s(l.date), amount: r2(l.amount) } } : {}); });
  P.put(ownId, function(b){ return Object.assign({}, b, { status: 'void', paid: false, needsInvoice: false, joinedTo: s(id), voidWhy: 'Its invoice came in' + (s(iv.invNum) ? ': ' + s(iv.invNum) : ''), voidedBy: s(by), voidedAt: at, updatedAt: at }); });
  P.keep(P.queue().map(function(c){ return c && s(c.subInvId) === s(ownId) ? Object.assign({}, c, { subInvId: s(id), ref: s(iv.invNum) ? 'Invoice ' + s(iv.invNum) : s(c.ref), updatedAt: at }) : c; }));
  var q = lsj('gc_sub_approvals', []); if (Array.isArray(q)) { q = q.map(function(x){ return x && s(x.invId) === s(ownId) && x.status !== 'pm_approved' ? Object.assign({}, x, { status: 'pm_approved', decidedBy: 'joined to its invoice', updatedAt: at }) : x; }); try { localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); if (W._supaUpsert) W._supaUpsert('gc_sub_approvals', q); } catch (e) {} }
  later(function(){ var z = byId(id) || iv, p = P(z), d = s((rows[rows.length - 1] || {}).date), ck = arr(z.payments).map(function(y){ return { no: s(y.checkNo), date: s(y.date).slice(0, 10), amount: r2(y.amount), account: s(y.account) }; });
    P.reg({ srcInvId: s(ownId), amt: r2(a.amt), _gone: 1, joinedTo: s(id) }); P.reg(Object.assign(P.regRow(Object.assign({}, z, { paidDate: d }), p.done), { paidSoFar: r2(p.paid), checks: ck }, p.done ? {} : { _sofar: 1 }));
    var over = r2(rows.reduce(function(t, r){ return t + r2(r.amount); }, 0) - r2(z.amt || z.amount)); if (over > 0.004) task('OWNOVER_' + s(id), 'Our check was ' + money(over) + ' more than the invoice of ' + s(z.sub), 'The invoice says ' + money(z.amt || z.amount) + '. Ask the sub for the difference or take it off the next bill.');
    if (late) pmRow(id); refresh(); }, 120);
  return true;
}
/* the same sub, job and amount = its invoice. Anything else is asked. Looked at with the approvals list (every minute), nothing is read from the cloud */
function sweep(){ if (!canOwn()) return 0; var n = 0; invs().forEach(function(iv){ if (!isSub(iv) || iv.needsInvoice || gone(iv) || arr(iv.payments).length || !s(iv.pid)) return; var a = waitsInvoice(iv); if (!a || arr(iv.notForCheck).indexOf(s(a.id)) >= 0) return; if (Math.abs(r2(iv.amt || iv.amount) - r2(a.amt)) < 0.005 && s(iv.createdAt || iv.recvDate) >= s(a.createdAt).slice(0, 10)) { if (join(s(a.id), s(iv.id), 'the CRM (same sub, job and amount)')) n++; } }); return n; }
function askJoin(id){
  var P = PP(), iv = byId(id), a = iv && waitsInvoice(iv), c = a && ownRow(a) || {}; if (!a) return null;
  return P.win('Is this the invoice for our check?', '<div style="font-size:14px;line-height:1.55">Check <b>' + esc(c.checkNo) + '</b> for <b>' + money(c.amount || a.amt) + '</b>, ' + esc(core.nice(s(c.date))) + ', went to ' + esc(a.sub) + ' before an invoice came.<br>This invoice says <b>' + money(iv.amt || iv.amount) + '</b>' + (s(iv.invNum) ? ' (number ' + esc(iv.invNum) + ')' : '') + '.</div><select style="' + P.SEL + '"><option value="">Pick</option><option value="yes">Yes, the check paid this invoice</option><option value="no">No, this is another bill</option></select>', 'Save', function(ov){
    var v = ov.querySelector('select').value; if (!v) return 'Pick one.'; if (v === 'yes') join(s(a.id), id, me()); else P.put(id, function(b){ return Object.assign({}, b, { notForCheck: arr(b.notForCheck).concat([s(a.id)]), updatedAt: new Date().toISOString() }); }); later(refresh, 300); return ''; });
}
/* it is in a bank file that was made: did the money go out? */
function askSent(id){
  var P = PP(), iv = byId(id), b = iv && sentIn(iv); if (!b || !canOwn()) return null;
  return P.win('This bill is in a bank payment file', '<div style="font-size:14px;line-height:1.55"><b>' + esc(iv.sub) + '</b>, ' + money(b.amount) + ', bank payment file of ' + esc(core.nice(b.date)) + (b.by ? ' (made by ' + esc(b.by) + ')' : '') + '. It can not get a second payment until this is answered.</div><select style="' + P.SEL + '"><option value="">Did that payment go out?</option><option value="yes">Yes, the bank paid it</option><option value="no">No, it was not sent</option></select><input placeholder="Bank reference, or why it was not sent" style="' + P.SEL + '">', 'Save', function(ov){
    var v = ov.querySelector('select').value, t = s(ov.querySelector('input').value); if (!v) return 'Pick one.';
    if (v === 'yes') return saving(ov, P.pay(id, { method: 'bank', checkNo: t, amount: Math.min(b.amount, P(iv).left), date: b.date <= today() ? b.date : today(), by: me(), anyway: true, more: { paidRun: b.date } }), function(){ return 'Marked paid by the bank.'; });
    if (t.length < 3) return 'Say why it was not sent.'; var c = crs(); c.bankFiles = arr(c.bankFiles).map(function(f){ if (!f || !f.paid || f.paid[s(id)] == null) return f; var o = Object.assign({}, f.off); o[s(id)] = { by: me(), at: new Date().toISOString(), why: t }; return Object.assign({}, f, { off: o }); }); try { localStorage.setItem('gc_checkrun_settings', JSON.stringify(c)); if (W._supaUpsert) W._supaUpsert('gc_checkrun_settings', c); } catch (e) {} later(refresh, 60); return ''; });
}
/* after a check was voided: a bill that only stood for that check goes with it; the project manager is not asked to look at a payment that is gone */
function after(id, why){ var P = PP(), iv = byId(id); if (!iv) return; var live = arr(iv.payments).filter(function(p){ return p && !/^void/.test(low(p.status)); }); if (live.some(function(p){ return p.own; })) return; if (!iv.ownCheck && !iv.paidBeforePm) return; P.put(s(id), function(b){ var x = Object.assign({}, b, { ownCheck: false, paidBeforePm: null, updatedAt: new Date().toISOString() }); if (b.needsInvoice && !live.length) Object.assign(x, { status: 'void', voidWhy: why, voidedBy: me(), voidedAt: x.updatedAt }); return x; }); if (iv.needsInvoice && !live.length) P.reg({ srcInvId: s(id), amt: r2(iv.amt), _gone: 1 }); }
/* the bank line of the check came in with the statement: the payment that is there is marked as cashed, nothing is booked again */
function cashed(rows, acct){
  var P = PP(), n = 0; if (!P) return 0; arr(rows).forEach(function(r){ var no = s(r && r.checkNo).replace(/^0+/, ''), at = new Date().toISOString(); if (!no) return;
    invs().forEach(function(iv){ if (!iv || gone(iv)) return; var hit = arr(iv.payments).filter(function(p){ return p && !/^void/.test(low(p.status)) && !p.cashedAt && s(p.checkNo).replace(/^0+/, '') === no && (!s(p.account) || !s(acct) || low(p.account) === low(acct)); }); if (!hit.length) return;
      var all = invs().reduce(function(t, x){ return t + arr(x && !gone(x) && x.payments).reduce(function(u, p){ return u + (p && !/^void/.test(low(p.status)) && s(p.checkNo).replace(/^0+/, '') === no ? n2(p.amount) : 0); }, 0); }, 0); if (Math.abs(hit[0].amount - n2(r.amount)) > 1 && Math.abs(all - n2(r.amount)) > 1) return;
      hit.forEach(function(p){ n++; P.put(iv.id, function(b){ return Object.assign({}, b, { payments: arr(b.payments).map(function(y){ return y && s(y.id) === s(p.id) ? Object.assign({}, y, { cashedAt: s(r.date), cashedAcct: s(acct), editedAt: at }) : y; }), updatedAt: at }); }); P.keep(P.queue().map(function(c){ return c && s(c.billPay) === s(p.id) ? Object.assign({}, c, { cashedAt: s(r.date), updatedAt: at }) : c; })); }); }); });
  return n;
}
function addPhoto(id, rowId){ var inp = D.createElement('input'), iv = byId(id), P = PP(), p = iv && arr(iv.payments).filter(function(y){ return y && s(y.id) === rowId; })[0]; if (!p) return; inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.onchange = function(){ var f = inp.files && inp.files[0]; if (!f) return; store(f, s(p.checkNo), s(iv.sub), iv.pid).then(function(l){ if (!l.length) { P.say('The photo could not be saved. Try again.'); return; } var at = new Date().toISOString(); P.put(id, function(b){ return Object.assign({}, b, { payments: arr(b.payments).map(function(y){ return y && s(y.id) === rowId ? Object.assign({}, y, { files: arr(y.files).concat(l), editedAt: at }) : y; }), updatedAt: at }); }); later(refresh, 200); }); }; inp.click(); }

/* ── Sub check run: "Not on this list yet (n)" and "Checks we wrote ourselves (n)", both closed until opened ── */
var OPENROW = {};
function btn(a, id, t, x){ return '<button type="button" data-spay="' + a + '" data-id="' + esc(id) + '"' + (x ? ' data-x="' + esc(x) + '"' : '') + ' style="border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:7px;padding:6px 10px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap">' + esc(t) + '</button>'; }
/* every open sub bill that is not on the run of this day, with its reason and the one button that solves it */
function notOn(runDate, termsFn){
  var A = W._gcAdp && W._gcAdp.core, P = PP(), on = {}, o = []; if (!A || !P) return o; var run = A.subRun(runDate, invs(), A.crsOf(crs()), null, today(), termsFn || termsOf); run.lines.forEach(function(l){ on[l.id] = 1; });
  invs().forEach(function(iv){
    if (!isSub(iv) || on[s(iv.id)] || P(iv).done || (dead(iv) && !sentBack(iv))) return; var h = hold(iv, { run: runDate }), i = info(iv), w = waits(iv) || sentBack(iv), p = job(iv.pid || iv.jobId), r = { id: s(iv.id), sub: s(iv.sub || iv.vendor) || '(no sub)', job: s(p && p.name), amt: P(iv).left, why: '', act: '', btn: '' };
    if (h && h.kind === 'amount') { r.why = h.why; r.act = 'edit'; r.btn = 'Put in the amount'; }
    else if (h && h.kind === 'join') { r.why = h.why; r.act = 'join'; r.btn = 'Answer'; }
    else if (h && h.kind === 'sent') { r.why = h.why; r.act = 'sent'; r.btn = 'Answer'; }
    else if (sentBack(iv)) { var q = qRow(iv.id) || {}; r.why = 'Sent back to the PM by ' + (s(q.deniedBy) || 'the office') + (s(q.denyNote) ? ': ' + s(q.denyNote) : ''); r.act = 'appr'; r.btn = 'Look at it'; }
    else if (!s(iv.pid || iv.jobId) || !p) { r.why = s(iv.pid || iv.jobId) ? 'Its job is not in the list any more' : 'No job picked yet'; r.act = 'match'; r.btn = 'Pick the job'; }
    else if (w) { r.why = waitFull(iv); r.act = 'appr'; r.btn = canPay() ? 'Approve or look' : 'Look at it'; if (stops(iv)) { r.act = h && h.kind === 'sub' ? 'edit' : 'sub'; r.btn = h && h.kind === 'sub' ? 'Pick the sub' : 'Open the sub'; } }
    else if (h) { r.why = h.why; r.act = h.kind === 'davis' ? 'davis' : 'sub'; r.btn = h.kind === 'davis' ? 'What is missing' : h.kind === 'sub' ? 'Pick the sub' : 'Open the sub'; if (h.kind === 'sub') r.act = 'edit'; }
    else if (P(iv).retOnly) { r.why = P.RET; r.act = 'own'; r.btn = 'Paid by our own check'; }
    else { var d = dateOf(iv); if (!d && termsFn ? A.schedOfTerms(termsFn(iv)) === 'manual' : !d) { r.why = termsOf(iv) === 'manual' || !d ? 'Waits for you to pick a day (paid per invoice)' : ''; r.act = 'day'; r.btn = 'Pick the day'; } else { r.why = 'Paid on ' + core.nice(d || i.payDate); r.act = 'run'; r.btn = 'Show that run'; r.x = d || i.payDate; r.calm = true; } }
    o.push(r);
  });
  return o.sort(function(a, b){ return (a.calm ? 1 : 0) - (b.calm ? 1 : 0) || a.sub.localeCompare(b.sub); });
}
function sentBack(iv){ var q = low(iv && iv.status) === 'denied' ? qRow(iv.id) : null; return !!(q && q.kickedBackToPm && q.status === 'pending_pm'); }
var CARD = 'background:#fff;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:12px;color:#1f2937;', SUM = 'cursor:pointer;padding:12px 16px;font-size:14px;font-weight:700;list-style:none;display:flex;justify-content:space-between;gap:10px;align-items:center', TD = 'padding:8px 6px;border-top:1px solid #f1f5f9;font-size:13px;vertical-align:top;text-align:left';
function closedRow(key, title, status, inner, tone){ return '<details data-pf-row="' + key + '"' + (OPENROW[key] ? ' open' : '') + ' style="' + CARD + '"><summary style="' + SUM + '"><span>▸ ' + esc(title) + '</span><span style="font-weight:600;font-size:12.5px;color:' + (tone || '#6b7280') + '">' + esc(status) + '</span></summary><div style="padding:0 16px 14px;overflow-x:auto">' + inner + '</div></details>'; }
function runRows(runDate, termsFn){
  if (!PP() || !core) return ''; var l = notOn(runDate, termsFn), ask = l.filter(function(r){ return !r.calm; }).length, own = canOwn() ? owns() : [];
  var h = closedRow('noton', 'Not on this list yet (' + l.length + ')', l.length ? (ask ? ask + ' need' + (ask === 1 ? 's' : '') + ' something' : 'on a later payday') : 'every open bill is on it', l.length ? '<table style="width:100%;border-collapse:collapse">' + l.map(function(r){ return '<tr data-pf-not="' + esc(r.id) + '"><td style="' + TD + '"><b>' + esc(r.sub) + '</b><br><span style="color:#6b7280">' + esc(r.job || 'no job') + '</span></td><td style="' + TD + ';text-align:right;white-space:nowrap">' + money(r.amt) + '</td><td style="' + TD + ';color:' + (r.calm ? '#4b5563' : '#92400e') + '">' + esc(r.why) + '</td><td style="' + TD + ';text-align:right">' + (r.act ? btn(r.act, r.id, r.btn, r.x) : '') + '</td></tr>'; }).join('') + '</table>' : '<div style="font-size:13px;color:#6b7280">Nothing is left out.</div>', ask ? '#92400e' : '');
  if (!canOwn()) return h;
  var miss = own.filter(function(x){ return !arr(x.p.files).length || x.iv.needsInvoice || papers(x.iv); }).length;
  return h + closedRow('own', 'Checks we wrote ourselves (' + own.length + ')', miss ? miss + ' still miss' + (miss === 1 ? 'es' : '') + ' something' : own.length ? 'complete' : '', (own.length ? '<table style="width:100%;border-collapse:collapse">' + own.map(function(x){ var p = x.p, iv = x.iv, pj = job(iv.pid), pr = papers(iv), f = arr(p.files)[0], m = [iv.needsInvoice ? 'Invoice still needed' : '', pr ? pr.why : '', f ? '' : 'Photo of the check is missing'].filter(Boolean);
    return '<tr data-pf-own="' + esc(p.id) + '"><td style="' + TD + '"><b>Check ' + esc(p.checkNo) + '</b><br><span style="color:#6b7280">' + esc(core.nice(s(p.date))) + '<br>' + esc(p.account) + '</span></td><td style="' + TD + '"><b>' + esc(iv.sub) + '</b><br><span style="color:#6b7280">' + esc(s(pj && pj.name) || 'no job') + '</span><br>' + esc(p.why) + (p.beforePm ? '<br><span style="color:#92400e">Paid before the PM\'s approval</span>' : '') + '<br><span style="color:#6b7280">Written down by ' + esc(p.writtenBy || p.by) + ', ' + esc(core.nice(central(p.writtenAt || p.at))) + '</span></td><td style="' + TD + ';text-align:right;white-space:nowrap"><b>' + money(p.amount) + '</b><br><span style="color:' + (p.cashedAt ? '#15803d' : '#6b7280') + '">' + (p.cashedAt ? 'Cashed ' + esc(core.nice(s(p.cashedAt))) : 'Not cashed yet') + '</span></td><td style="' + TD + ';color:#92400e">' + m.map(esc).join('<br>') + '</td><td style="' + TD + ';text-align:right">' + (f ? btn('photo', iv.id, 'See the check', p.id) : btn('addphoto', iv.id, 'Add the photo', p.id)) + ' ' + btn('voidown', iv.id, 'Void', p.id) + '</td></tr>'; }).join('') + '</table>' : '<div style="font-size:13px;color:#6b7280">None yet. On a bill, press "Paid by our own check".</div>') + '<div style="margin-top:10px">' + btn('newown', '', 'Write down a check without an invoice') + '</div>', miss ? '#92400e' : '');
}
function act(a, id, x, el){
  var P = PP(), iv = id ? byId(id) : null, body = el && el.closest ? el.closest('[data-sr-body]') : null;
  if (a === 'own') return openOwn(id); if (a === 'newown') return openNew(); if (a === 'join') return askJoin(id); if (a === 'sent') return askSent(id);
  if (a === 'davis') { if (W._gcDavis && W._gcDavis.stop) W._gcDavis.stop(id); return; }
  if (a === 'day') { if (W._gcSetPayDate) Promise.resolve(W._gcSetPayDate(id)).then(function(){ later(refresh, 200); }); return; }
  if (a === 'run') { if (W._gcSubRunShow) W._gcSubRunShow(x, body); return; }
  if (a === 'appr') { try { W.location.hash = 'apx=sub:' + encodeURIComponent(id); } catch (e) { if (W._gcOpenSubApprovals) W._gcOpenSubApprovals(); } return; }
  if (a === 'match') { if (W._gcOpenSubMatch) W._gcOpenSubMatch(id); return; }
  if (a === 'sub') { var nm = s(iv && (iv.sub || iv.vendor)), r = arr(crm().subs).filter(function(q){ return q && (s(q.id) === s(iv && iv.subId) || low(q.name) === low(nm) || low(q.company) === low(nm)); })[0]; if (W._gcOpenSubCOI) return W._gcOpenSubCOI(r ? r.id : nm); if (W._setView) W._setView('subs'); return; }
  if (a === 'edit') return fix(id);
  if (a === 'photo') { var p = arr(iv && iv.payments).filter(function(y){ return y && s(y.id) === x; })[0], f = p && arr(p.files)[0]; if (f && W._gcOpenRef) W._gcOpenRef(f.ref, f.name); return; }
  if (a === 'addphoto') return addPhoto(id, x);
  if (a === 'voidown') { var c = P.queue().filter(function(k){ return k && s(k.billPay) === x && /^(written|signed)$/.test(low(k.status)); })[0]; if (c) return P.askVoid(c.id, function(){ later(refresh, 200); }); return P.takeOff(id, function(){ later(refresh, 200); }); }
}
/* the two things a bill can miss that nobody else can fill in: whose it is, and how much */
function fix(id){
  var P = PP(), iv = byId(id); if (!iv || !canPay()) return null; var subs = arr(crm().subs).filter(function(x){ return x && s(x.name || x.company); }).sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }), rec = subs.filter(function(x){ return s(x.id) === s(iv.subId) || low(x.name) === low(iv.sub) || low(x.company) === low(iv.sub); })[0];
  return P.win('What is missing on this bill', '<div style="font-size:14px">' + esc(s(iv.desc) || s(iv.sub)) + '</div><label style="' + LB + '">Sub<select data-oc="sub" style="' + INP + '"><option value="">Pick the sub</option>' + subs.map(function(x){ return '<option value="' + esc(x.id) + '"' + (x === rec ? ' selected' : '') + '>' + esc(x.company || x.name) + '</option>'; }).join('') + '</select></label><label style="' + LB + '">Amount<input data-oc="amt" inputmode="decimal" value="' + (r2(iv.amt || iv.amount) || '') + '" style="' + INP + '"></label>', 'Save', function(ov){
    var su = subs.filter(function(x){ return s(x.id) === ov.querySelector('[data-oc="sub"]').value; })[0], a = r2(ov.querySelector('[data-oc="amt"]').value); if (!su) return 'Pick the sub. If the sub is not in the list, add the sub first.'; if (!(a > 0)) return 'Put in the amount.';
    if (P(iv).part && a < P(iv).paid - 0.004) return money(P(iv).paid) + ' is paid already.'; var was = r2(iv.amt || iv.amount), at = new Date().toISOString(), again = approved(iv) && Math.abs(was - a) > 0.004 && was > 0;
    P.put(id, function(b){ return Object.assign({}, b, { sub: s(su.company || su.name), subId: s(su.id), amt: a, amount: b.amount != null ? a : b.amount, needsAmount: false, fixedBy: me(), fixedAt: at, updatedAt: at }, again ? { status: 'received', approved: false, approvedAt: '', approvedDate: '' } : {}); });
    var q = lsj('gc_sub_approvals', []); if (Array.isArray(q)) { q = q.map(function(x){ return x && s(x.invId || x.id) === s(id) ? Object.assign({}, x, { sub: s(su.company || su.name), subId: s(su.id), amt: a, updatedAt: at }, again ? { status: 'pending_pm', pmDecidedAt: null } : {}) : x; }); try { localStorage.setItem('gc_sub_approvals', JSON.stringify(q)); if (W._supaUpsert) W._supaUpsert('gc_sub_approvals', q); } catch (e) {} } later(refresh, 200); return ''; });
}
if (D.addEventListener) { D.addEventListener('click', function(ev){ var t = ev.target, b = t && t.closest ? t.closest('[data-spay]') : null, o = !b && t && t.closest ? t.closest('[data-oc-open]') : null; if (o) { ev.preventDefault(); openOwn(o.getAttribute('data-oc-open')); return; } if (!b) return; ev.preventDefault(); ev.stopPropagation(); act(b.getAttribute('data-spay'), b.getAttribute('data-id'), b.getAttribute('data-x'), b); }, true);
  D.addEventListener('toggle', function(ev){ var d = ev.target; if (d && d.getAttribute && d.getAttribute('data-pf-row')) OPENROW[d.getAttribute('data-pf-row')] = d.open; }, true); }

/* ── what a sub was really paid in a year: payments only, one line per sub (the 1099 report, its warning and the W-9 check read this) ── */
function paidToSubs(year, onlyJobs){
  year = s(year); var by = {}, M = W.GCOneSrc && W.GCOneSrc.inv, recs = arr(crm().subs).concat(arr(crm().vendors)), n = function(v){ return low(v).replace(/\b(llc|inc|co|corp|company|the)\b\.?/g, '').replace(/[^a-z0-9]/g, ''); };
  var rec = function(id, name){ id = s(id); var k = n(name); return (id && recs.filter(function(x){ return x && s(x.id) === id; })[0]) || (k && recs.filter(function(x){ return x && (n(x.name) === k || n(x.company) === k); })[0]) || null; };
  var add = function(id, name, amt, day){ if (s(day).slice(0, 4) !== year || !(Math.abs(r2(amt)) > 0)) return; var r = rec(id, name), k = r ? 'id:' + s(r.id) : 'n:' + n(name); if (k === 'n:') return; var x = by[k] = by[k] || { name: s(r && (r.company || r.name)) || s(name), subId: r ? s(r.id) : '', w9: !!(r && r.w9), amount: 0, count: 0 }; x.amount = r2(x.amount + r2(amt)); x.count++; };
  var ours = function(pid){ return !onlyJobs || !!onlyJobs[s(pid)]; };
  invs().forEach(function(iv){ if (!isSub(iv) || gone(iv) || !ours(iv.pid || iv.jobId)) return; var rows = M ? M.rows(iv) : arr(iv.payments), sum = 0; rows.forEach(function(p){ var a = p.amount != null && p.amount !== '' ? p.amount : p.amt; if (/card/i.test(s(p.method)) || /^void/.test(low(p.status)) || p.voided) { sum += n2(a); return; } sum += n2(a); add(iv.subId, iv.sub || iv.vendor, a, central(p.date || p.at || iv.paidDate || iv.lastPaidDate)); });
    var got = M ? n2(M.got(iv)) : low(iv.status) === 'paid' ? n2(iv.amt || iv.amount) : 0; if (got > sum + 0.004) add(iv.subId, iv.sub || iv.vendor, got - sum, central(iv.paidDate || iv.lastPaidDate || iv.date)); });   /* paid before rows were kept */
  var P = PP(), known = {}; invs().forEach(function(iv){ if (iv) known[s(iv.id)] = 1; });
  arr(P && P.queue ? P.queue() : lsj('gc_check_queue', [])).forEach(function(c){ if (!c || !c.isSub || s(c.dir || 'out') === 'in' || !/^(written|signed)$/.test(low(c.status)) || s(c.billPay) || known[s(c.subInvId || c.billId)] || !ours(c.jobId)) return; add(c.subId, c.payee || c.sub || c.emp, c.amount, central(c.payDate || c.writtenDate || c.writtenAt || c.date)); });
  arr(crm().expenses).forEach(function(e){ if (!e || e.deleted || e.subInvId || e._fromSub || /^(rejected|denied|void|voided|pending)$/.test(low(e.status)) || /card/i.test(s(e.payMethod) + ' ' + s(e.method) + ' ' + s(e.source)) || !ours(e.pid || e.jobId)) return; var nm = s(e.sub || e.subName || e.vendor || e.payee || e.paidTo), r = rec(e.subId, nm); if (!r || r.isSub === false || /supplier|vendor|material/i.test(s(r.type || r.kind || r.vendorType))) return; add(r.id, nm, e.amt != null && e.amt !== '' ? e.amt : e.amount, central(e.paidDate || e.date)); });
  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return b.amount - a.amount; });
}
Object.assign(W._gcSubPay, { hold: hold, papers: papers, sentIn: sentIn, isSub: isSub, bidLeft: bidLeft, typedByMe: typedByMe, notOn: notOn, runRows: runRows, sentBack: sentBack, task: task, beforeText: beforeText });
W._gcOwnCheck = { open: openOwn, openNew: openNew, can: canOwn, join: join, sweep: sweep, askJoin: askJoin, askSent: askSent, after: after, cashed: cashed, list: owns, used: usedNo, record: record, button: function(id){ var iv = byId(id), P = PP(); return P && iv && isSub(iv) && canOwn() && !P(iv).done && !dead(iv) ? btn('own', s(id), 'Paid by our own check') : ''; } };
W._gcPaidToSubs = paidToSubs;
/* ── 4. Payroll > ADP hand-off: "Check ADP against our math" ──
   Our own payroll math (window.__GC_PAY.computeLine, kept on every check) beside the figures ADP shows, per payday and for the year, per person and in total.
   ADP's figures are typed by the office or read from ADP's register (CSV) and looked at before Save. They are kept beside ours (payroll settings > adp > actuals)
   and never go into a check, the books or the ADP file. Nothing typed = "not entered"; nothing is guessed. */
var MEAS = [['gross', 'Wages'], ['fed', 'Federal income tax'], ['ss', 'Social Security'], ['med', 'Medicare'], ['state', 'State income tax'], ['er', 'Employer taxes'], ['net', 'Net pay']], TOT = '_total';
var AC = { open: false, sel: '', edit: false, draft: null, note: '', bad: false, data: null, who: {} };
function PAY(){ return W.__GC_PAY || null; }
function nk(v){ return low(v).replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim(); }
/* pure: our figures → { day: { days: [], people: { key: { name, gross, … } }, none: [names without our taxes] } }, only W-2 checks of approved and paid runs */
function ourFigures(runs, mathFn, days){
  var o = { people: {}, none: [], days: [] }, on = {}; arr(days).forEach(function(d){ on[d] = 1; });
  arr(runs).forEach(function(r){ var d = s(r && r.payDate).slice(0, 10); if (!r || !on[d] || !/^(approved|paid)$/.test(s(r.status))) return; if (o.days.indexOf(d) < 0) o.days.push(d);
    arr(r.lines).forEach(function(L0){ if (!L0 || s(L0.status) === 'denied' || s(L0.taxType) === '1099' || /^(contractor_1099|owner_draw)$/.test(s(L0.payType)) || !(n2(L0.gross) > 0)) return;
      var L = mathFn ? mathFn(L0) : L0, k = nk(L.name || L.empId), p = o.people[k] = o.people[k] || { name: s(L.name || L.empId), gross: 0, fed: 0, ss: 0, med: 0, state: 0, er: 0, net: 0 }, has = n2(L.ss) || n2(L.fed) || n2(L.med) || n2(L.net);
      if (!has && o.none.indexOf(p.name) < 0) o.none.push(p.name);
      p.gross += n2(L.gross); p.fed += n2(L.fed); p.ss += n2(L.ss); p.med += n2(L.med) + n2(L.addlMed); p.state += n2(L.state); p.er += n2(L.employerSS) + n2(L.employerMed) + n2(L.futa) + n2(L.suta); p.net += n2(L.net); }); });
  Object.keys(o.people).forEach(function(k){ MEAS.forEach(function(m){ o.people[k][m[0]] = r2(o.people[k][m[0]]); }); }); return o;
}
/* pure: ADP's figures for a payday, or for the year (typed for the year, else the paydays added up when every one of them has the figure) */
function adpFigures(actuals, sel, days){
  var a = actuals || {}, own = a[sel] && a[sel].people || {}, o = { people: {}, missing: [] };
  Object.keys(own).forEach(function(k){ o.people[k] = Object.assign({ name: own[k].name }, own[k]); });
  if (/^Y/.test(sel)) { o.missing = arr(days).filter(function(d){ return !(a[d] && Object.keys(a[d].people || {}).length); }); var sum = {}, seen = {};
    arr(days).forEach(function(d){ var p = a[d] && a[d].people || {}; Object.keys(p).forEach(function(k){ seen[k] = 1; var t = sum[k] = sum[k] || { name: p[k].name, sumOf: 0 }; t.sumOf++; MEAS.forEach(function(m){ if (p[k][m[0]] === '' || p[k][m[0]] == null) t['x' + m[0]] = 1; else t[m[0]] = r2(n2(t[m[0]]) + n2(p[k][m[0]])); }); }); });
    if (!o.missing.length) Object.keys(sum).forEach(function(k){ var t = sum[k]; MEAS.forEach(function(m){ if (t['x' + m[0]]) t[m[0]] = ''; }); if (!o.people[k]) o.people[k] = t; }); }
  return o;
}
function blank(v){ return v === '' || v == null; }
function diffText(our, adp){ if (blank(adp)) return 'not entered'; var d = r2(n2(adp) - n2(our)); return !d ? 'matches' : Math.abs(d) <= 1 ? 'matches within $1 (ADP ' + money(Math.abs(d)) + (d > 0 ? ' more' : ' less') + ')' : 'ADP is ' + money(Math.abs(d)) + (d > 0 ? ' more' : ' less'); }
function isOff(t){ return /^ADP is/.test(t); }
/* pure: everything the page and the print need */
function compare(our, adp){
  var keys = Object.keys(our.people), rows = []; Object.keys(adp.people).forEach(function(k){ if (k !== TOT && keys.indexOf(k) < 0) keys.push(k); });
  keys.sort().forEach(function(k){ var a = our.people[k], b = adp.people[k], l = MEAS.map(function(m){ var x = a ? a[m[0]] : 0, y = b ? b[m[0]] : ''; return { k: m[0], label: m[1], our: x, adp: y, text: diffText(x, y) }; }), off = l.filter(function(x){ return isOff(x.text); }), miss = l.filter(function(x){ return x.text === 'not entered'; });
    rows.push({ key: k, name: s((a || b).name), m: l, ours: !!a, status: !a ? 'in ADP, not on our payroll' : !b || miss.length === MEAS.length ? 'not entered' : off.length ? off.map(function(x){ return x.label + ': ' + x.text; }).join('. ') : miss.length ? 'matches so far, ' + miss.length + ' not entered' : l.some(function(x){ return /within/.test(x.text); }) ? 'matches within $1' : 'matches' }); });
  var tot = MEAS.map(function(m){ var x = r2(rows.reduce(function(t, r){ return t + n2(r.m.filter(function(y){ return y.k === m[0]; })[0].our); }, 0)), t = adp.people[TOT], v = t && !blank(t[m[0]]) ? n2(t[m[0]]) : rows.length && rows.every(function(r){ return !blank(r.m.filter(function(y){ return y.k === m[0]; })[0].adp); }) ? r2(rows.reduce(function(u, r){ return u + n2(r.m.filter(function(y){ return y.k === m[0]; })[0].adp); }, 0)) : ''; return { k: m[0], label: m[1], our: x, adp: v, text: diffText(x, v) }; });
  var offT = tot.filter(function(x){ return isOff(x.text); }).length, offP = rows.filter(function(r){ return isOff(r.status.replace(/^[^:]*: /, '')) || !r.ours; }).length, none = tot.every(function(x){ return x.text === 'not entered'; }) && rows.every(function(r){ return r.status === 'not entered'; });
  return { rows: rows, tot: tot, none: none, status: none ? 'not entered' : offT || offP ? (offP ? offP + (offP === 1 ? ' person is' : ' people are') + ' off' : 'the total is off') : tot.some(function(x){ return x.text === 'not entered'; }) ? 'matches so far, not all entered' : tot.concat.apply(tot, rows.map(function(r){ return r.m; })).some(function(x){ return /within/.test(x.text); }) ? 'matches within $1' : 'matches' };
}
/* pure: ADP's payroll register as CSV. Only read when the name and the gross column are clear; a column that is not found stays empty and is named */
function readRegister(text, names, fileNos){
  var rows = [], row = [], c = '', q = false, t = s(text).replace(/^\ufeff/, ''), i; for (i = 0; i <= t.length; i++) { var ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (ch === undefined) break; else c += ch; continue; } if (ch === '"') q = true; else if (ch === ',' || ch === '\t') { row.push(c.trim()); c = ''; } else if (ch === '\n' || ch === undefined) { row.push(c.trim()); if (row.some(Boolean)) rows.push(row); row = []; c = ''; } else if (ch !== '\r') c += ch; }
  var RX = { name: /^(payroll name|employee name|employee|name|associate name)$/i, file: /^(file (number|#|no\.?)|associate id|employee id)$/i, gross: /^(total )?gross( pay| wages| earnings)?$|^total earnings$/i, fed: /^(federal|fed|fit|federal (income )?tax( withheld)?|federal withholding|fed withholding)( ee)?( amount)?$/i, ss: /^(social security|soc sec|oasdi|ss|fica ss)( tax| ee| employee| employee tax| withheld)?( amount)?$/i, med: /^(medicare|med|fica med)( tax| ee| employee| employee tax| withheld)?( amount)?$/i, state: /^(state|sit|state (income )?tax( withheld)?|state withholding|worked in state( tax)?)( amount)?$/i, er: /^(total )?(employer (taxes|tax|liability)|er taxes|total employer taxes?)$/i, net: /^net( pay| amount| check)?$/i };
  var h = -1, col = {}; for (i = 0; i < Math.min(rows.length, 15); i++) { var m = {}; rows[i].forEach(function(x, j){ Object.keys(RX).forEach(function(k){ if (m[k] == null && RX[k].test(x.replace(/[_:]/g, ' ').replace(/\s+/g, ' ').trim())) m[k] = j; }); }); if (m.gross != null && (m.name != null || m.file != null)) { h = i; col = m; break; } }
  if (h < 0) return { ok: false, why: 'This file was not read: it needs a column with the employee name and a column with the gross pay. Type the figures instead.' };
  var num = function(v){ v = s(v).replace(/[$,\s]/g, ''); if (!v) return ''; var neg = /^\(.*\)$/.test(v), x = parseFloat(v.replace(/[()]/g, '')); return isFinite(x) ? r2(neg ? -x : x) : ''; }, byName = {}, out = { ok: true, people: {}, unknown: [], lacking: MEAS.filter(function(z){ return col[z[0]] == null; }).map(function(z){ return z[1]; }) };
  arr(names).forEach(function(n){ var w = nk(n).split(' '); byName[nk(n)] = nk(n); if (w.length > 1) { byName[w[w.length - 1] + ' ' + w.slice(0, -1).join(' ')] = nk(n); byName[w[w.length - 1] + ' ' + w[0]] = nk(n); } });
  rows.slice(h + 1).forEach(function(r){ var nm = col.name != null ? s(r[col.name]) : '', f = col.file != null ? s(r[col.file]).replace(/^0+/, '') : '', k = byName[nk(nm)] || byName[nk(nm).split(' ').slice(0, 2).join(' ')] || ''; if (!k && f) Object.keys(fileNos || {}).forEach(function(z){ if (s(fileNos[z]).replace(/^0+/, '') === f) k = nk(z); });
    if (/^(grand |company |report )?totals?\b/i.test(nm) || (!nm && !f) || num(r[col.gross]) === '') return; if (!k) { k = nk(nm || f); out.unknown.push(nm || 'File ' + f); }
    var p = out.people[k] = out.people[k] || { name: nm || f }; MEAS.forEach(function(z){ if (col[z[0]] == null) return; var v = num(r[col[z[0]]]); if (v !== '') p[z[0]] = r2(n2(p[z[0]]) + v); }); });
  return Object.keys(out.people).length ? out : { ok: false, why: 'No employee with a gross amount was found in this file.' };
}
async function acLoad(){
  var p = PAY(), runs = await p.runs(), set = (await p.get(p.K_SET)) || {}, n = 0; try { if (W._gcPayReview && W._gcPayReview.fillOurs) n = await W._gcPayReview.fillOurs(runs); } catch (e) {} if (n) await p.saveRuns(runs);
  var a = set.adp || {}, fn = {}, prof = []; try { prof = await p.profiles(); } catch (e) {} Object.keys(a.fileNos || {}).forEach(function(k){ var q = prof.filter(function(x){ return s(x.userId || x.name) === k; })[0]; fn[s(q && q.name) || k] = a.fileNos[k]; });
  var days = {}; runs.forEach(function(r){ if (r && /^(approved|paid)$/.test(s(r.status)) && s(r.payDate)) days[s(r.payDate).slice(0, 10)] = 1; });
  AC.data = { runs: runs, actuals: a.actuals || {}, fileNos: fn, days: Object.keys(days).sort().reverse() }; if (!AC.sel) AC.sel = AC.data.days[0] || 'Y' + today().slice(0, 4); return AC.data;
}
function daysOf(sel){ return /^Y/.test(sel) ? AC.data.days.filter(function(d){ return d.slice(0, 4) === sel.slice(1); }).sort() : [sel]; }
function acNow(){ var d = daysOf(AC.sel), p = PAY(), our = ourFigures(AC.data.runs, p.math, d), adp = adpFigures(AC.data.actuals, AC.sel, d); return { our: our, adp: adp, c: compare(our, adp), days: d }; }
function selName(sel){ return /^Y/.test(sel) ? 'the year ' + sel.slice(1) : 'payday ' + sel; }
function tone(t){ return isOff(t.replace(/^[^:]*: /, '')) || /not on our/.test(t) ? '#b45309' : /^matches/.test(t) ? '#15803d' : '#6b7280'; }
var TH2 = 'padding:6px 8px;text-align:right;font-size:11.5px;color:#6b7280;font-weight:700;border-bottom:1px solid #e5e7eb', TDN = 'padding:6px 8px;text-align:right;font-size:13px;border-bottom:1px solid #f3f4f6;white-space:nowrap', TDL = 'padding:6px 8px;text-align:left;font-size:13px;border-bottom:1px solid #f3f4f6';
function measTable(l, key, edit){
  return '<table style="border-collapse:collapse;width:100%;max-width:640px"><tr><th style="' + TH2 + ';text-align:left"></th><th style="' + TH2 + '">Our math</th><th style="' + TH2 + '">ADP</th><th style="' + TH2 + ';text-align:left">Difference</th></tr>' + l.map(function(x){ return '<tr><td style="' + TDL + '">' + esc(x.label) + '</td><td style="' + TDN + '">' + (key === TOT && !AC.rowsN ? '' : money(x.our)) + '</td><td style="' + TDN + '">' + (edit ? '<input data-ac-in="' + esc(key + '|' + x.k) + '" inputmode="decimal" aria-label="ADP ' + esc(x.label) + '" value="' + (blank(edit[x.k]) ? '' : esc(edit[x.k])) + '" style="width:110px;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;text-align:right">' : blank(x.adp) ? '<span style="color:#6b7280">not entered</span>' : money(x.adp)) + '</td><td style="' + TDL + ';color:' + tone(x.text) + '">' + (edit ? '' : esc(x.text)) + '</td></tr>'; }).join('') + '</table>';
}
function acHtml(){
  if (!AC.data) return '<div style="font-size:13px;color:#6b7280">Loading…</div>'; var z = acNow(), c = z.c, yrs = {}; AC.data.days.forEach(function(d){ yrs[d.slice(0, 4)] = 1; }); yrs[today().slice(0, 4)] = 1; AC.rowsN = c.rows.length;
  var b = 'padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1f2937;font:inherit;font-size:13px;font-weight:700;cursor:pointer', ed = AC.edit && AC.draft;
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><select data-ac="sel" aria-label="Payday or year" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:14px;background:#fff;color:#1f2937">' + Object.keys(yrs).sort().reverse().map(function(y){ return '<option value="Y' + y + '"' + (AC.sel === 'Y' + y ? ' selected' : '') + '>Whole year ' + y + '</option>'; }).join('') + AC.data.days.slice(0, 60).map(function(d){ return '<option value="' + d + '"' + (AC.sel === d ? ' selected' : '') + '>Payday ' + d + '</option>'; }).join('') + '</select>'
    + (ed ? '<button type="button" data-ac="save" style="' + b + ';background:#0d9488;border-color:#0d9488;color:#fff">Save ADP\'s figures</button><button type="button" data-ac="cancel" style="' + b + '">Cancel</button>' : '<button type="button" data-ac="edit" style="' + b + '">Type in ADP\'s figures</button><button type="button" data-ac="csv" style="' + b + '">Read ADP\'s register (CSV)</button><button type="button" data-ac="print" style="' + b + '">Print or save as PDF</button>')
    + '<span data-ac-status style="font-size:14px;font-weight:700;color:' + tone(/off$/.test(c.status) ? 'ADP is' : c.status) + '">' + esc(c.status) + '</span></div>'
    + (AC.note ? '<div data-ac-note style="font-size:13px;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:' + (AC.bad ? '#fffbeb;color:#78350f' : '#ecfdf5;color:#065f46') + '">' + esc(AC.note) + '</div>' : '')
    + (z.our.none.length ? '<div style="font-size:13px;color:#92400e;margin-bottom:8px">No taxes worked out for: ' + z.our.none.map(esc).join(', ') + ' (no payroll profile, or entered without them).</div>' : '')
    + (/^Y/.test(AC.sel) && z.adp.missing.length && z.adp.missing.length < z.days.length ? '<div style="font-size:13px;color:#6b7280;margin-bottom:8px">Not entered yet for: ' + z.adp.missing.join(', ') + '. Enter them, or type ADP\'s figures for the whole year.</div>' : '')
    + (!c.rows.length ? '<div style="font-size:13px;color:#6b7280">No approved payroll for ' + esc(selName(AC.sel)) + '.</div>' : '<div style="font-size:13px;font-weight:700;margin:4px 0">Company total</div>' + measTable(c.tot, TOT, ed ? AC.draft[TOT] || {} : null)
      + '<div style="font-size:13px;font-weight:700;margin:14px 0 4px">Per person</div>' + c.rows.map(function(r){ return '<details data-ac-p="' + esc(r.key) + '"' + (AC.who[r.key] ? ' open' : '') + ' style="border-top:1px solid #f1f5f9"><summary style="cursor:pointer;padding:8px 2px;font-size:13.5px;display:flex;justify-content:space-between;gap:10px;list-style:none"><span>▸ <b>' + esc(r.name) + '</b></span><span style="color:' + tone(r.status) + ';text-align:right">' + esc(r.status) + '</span></summary>' + measTable(r.m, r.key, ed ? AC.draft[r.key] || {} : null) + '</details>'; }).join(''))
    + '<div style="font-size:12px;color:#6b7280;margin-top:10px">Up to one dollar of difference counts as the same (rounding). ADP\'s figures are only compared; they never change a check, the books or the ADP file. The accountant decides which figure is filed.</div>';
}
function acDraw(){ var e = D.querySelector('[data-ac-body]'); if (e) e.innerHTML = acHtml(); }
function acCollect(){ Array.prototype.forEach.call(D.querySelectorAll('[data-ac-in]'), function(i){ var k = i.getAttribute('data-ac-in').split('|'), v = s(i.value).replace(/[$,\s]/g, ''); AC.draft[k[0]] = AC.draft[k[0]] || {}; AC.draft[k[0]][k[1]] = v === '' ? '' : isFinite(parseFloat(v)) ? r2(v) : ''; }); }
function acDraft(){ var a = AC.data.actuals[AC.sel], o = {}; Object.keys(a && a.people || {}).forEach(function(k){ o[k] = Object.assign({}, a.people[k]); }); return o; }
async function acSave(){
  acCollect(); var p = PAY(), set = await p.get(p.K_SET); if (!set || typeof set !== 'object') { AC.note = 'The payroll settings have not loaded yet. Try again in a moment.'; AC.bad = true; return acDraw(); }
  var z = acNow(), names = {}, people = {}; z.c.rows.forEach(function(r){ names[r.key] = r.name; }); Object.keys(AC.draft).forEach(function(k){ var q = AC.draft[k], o = { name: s(q.name) || names[k] || (k === TOT ? 'Company total' : k) }, any = false; MEAS.forEach(function(m){ if (!blank(q[m[0]])) { o[m[0]] = r2(q[m[0]]); any = true; } }); if (any) people[k] = o; });
  var adp = Object.assign({}, set.adp), act0 = Object.assign({}, adp.actuals), was = act0[AC.sel]; act0[AC.sel] = { people: people, by: me(), at: new Date().toISOString(), from: AC.from || 'typed', history: arr(was && was.history).concat(was ? [{ at: was.at, by: was.by, from: was.from, people: was.people }] : []).slice(-5) }; adp.actuals = act0;
  await p.saveSettings(Object.assign({}, set, { adp: adp })); AC.data.actuals = act0; AC.edit = false; AC.draft = null; AC.from = ''; AC.note = 'Saved. ADP\'s figures are kept beside ours.'; AC.bad = false; acDraw();
}
function acPrint(){
  var z = acNow(), c = z.c, co = 'GrayCo Construction Services', th = function(x){ return '<th>' + esc(x) + '</th>'; }, line = function(n, l, st){ return '<tr><td><b>' + esc(n) + '</b></td>' + l.map(function(x){ return '<td>' + money(x.our) + '<br>' + (blank(x.adp) ? 'not entered' : money(x.adp)) + '<br><i>' + esc(x.text) + '</i></td>'; }).join('') + '<td>' + esc(st) + '</td></tr>'; };
  var h = '<!doctype html><html><head><meta charset="utf-8"><title>Payroll check, ' + esc(selName(AC.sel)) + '</title><style>@page{size:landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border:1px solid #bbb;padding:5px 6px;text-align:right;vertical-align:top}th:first-child,td:first-child,th:last-child,td:last-child{text-align:left}th{background:#f3f4f6}i{color:#555}tr{page-break-inside:avoid}@media print{.np{display:none}}</style></head><body><h1>Check of ADP against our own payroll math</h1><div>' + esc(co) + ', ' + esc(selName(AC.sel)) + (/^Y/.test(AC.sel) ? ' (' + z.days.length + ' paydays)' : '') + '. In each box: our math, ADP, the difference. Printed ' + esc(today()) + '.</div><table><tr>' + th('Employee') + MEAS.map(function(m){ return th(m[1]); }).join('') + th('Result') + '</tr>' + c.rows.map(function(r){ return line(r.name, r.m, r.status); }).join('') + line('Company total', c.tot, c.status) + '</table><p>Up to one dollar of difference counts as the same (rounding). A working paper from the CRM, not a filed form. The 2027 figures wait for the accountant\'s yes.</p><button class="np" onclick="window.print()" style="padding:10px 20px">Print or save as PDF</button></body></html>';
  if (W._gcOpenDocHTML) W._gcOpenDocHTML(h); else { var w = W.open('', '_blank'); if (w) { w.document.write(h); w.document.close(); } } return h;
}
function acCsv(){
  var i = D.createElement('input'); i.type = 'file'; i.accept = '.csv,text/csv,text/plain'; i.onchange = function(){ var f = i.files && i.files[0]; if (f) f.text().then(acTake); }; i.click();
}
function acTake(text){
  var z = acNow(), r = readRegister(text, z.c.rows.filter(function(x){ return x.ours; }).map(function(x){ return x.name; }), AC.data.fileNos); if (!r.ok) { AC.note = r.why; AC.bad = true; return acDraw(); }
  AC.draft = acDraft(); Object.keys(r.people).forEach(function(k){ AC.draft[k] = Object.assign({}, AC.draft[k], r.people[k]); AC.who[k] = false; if (!z.our.people[k]) AC.data.actuals[AC.sel] = AC.data.actuals[AC.sel] || { people: {} }; if (!z.our.people[k]) AC.data.actuals[AC.sel].people[k] = Object.assign({}, r.people[k]); });
  AC.edit = true; AC.from = 'ADP register (CSV)'; var n = Object.keys(r.people).length; AC.bad = !!(r.unknown.length || r.lacking.length); AC.note = 'Read ' + n + (n === 1 ? ' person' : ' people') + ' from the file. Look at the figures, then press Save.' + (r.lacking.length ? ' Not in the file: ' + r.lacking.join(', ') + '.' : '') + (r.unknown.length ? ' Not on our payroll for this day: ' + r.unknown.join(', ') + '.' : ''); acDraw();
}
function acRow(cfg){ var n = Object.keys(cfg && cfg.actuals || {}).filter(function(k){ return !/^Y/.test(k) && k.slice(0, 4) === today().slice(0, 4); }).length;
  return '<details data-ac-row="1"' + (AC.open ? ' open' : '') + ' style="' + CARD + '"><summary style="' + SUM + '"><span>▸ Check ADP against our math</span><span style="font-weight:600;font-size:12.5px;color:#6b7280">' + (n ? n + (n === 1 ? ' payday' : ' paydays') + ' entered this year' : 'ADP\'s figures not entered yet') + '</span></summary><div data-ac-body style="padding:0 16px 16px">' + (AC.open && AC.data ? acHtml() : '') + '</div></details>'; }
if (D.addEventListener) {
  D.addEventListener('toggle', function(ev){ var d = ev.target; if (!d || !d.getAttribute) return; if (d.getAttribute('data-ac-p')) { AC.who[d.getAttribute('data-ac-p')] = d.open; return; } if (d.getAttribute('data-ac-row')) { AC.open = d.open; if (d.open && canPay()) { acDraw(); acLoad().then(acDraw, function(){ var e = D.querySelector('[data-ac-body]'); if (e) e.textContent = 'The payroll could not be read just now. Close this row and open it again.'; }); } } }, true);
  D.addEventListener('change', function(ev){ var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-ac') === 'sel') { AC.sel = t.value; AC.edit = false; AC.draft = null; AC.note = ''; acDraw(); } }, true);
  D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-ac-body] button[data-ac]') : null, a = b && b.getAttribute('data-ac'); if (!a || !AC.data) return; ev.preventDefault();
    if (a === 'edit') { AC.draft = acDraft(); AC.edit = true; AC.note = ''; acDraw(); } else if (a === 'cancel') { AC.edit = false; AC.draft = null; AC.note = ''; acLoad().then(acDraw); } else if (a === 'csv') acCsv(); else if (a === 'print') acPrint(); else if (a === 'save') { b.disabled = true; acSave(); } }, true);
}
W._gcAdpCheck = { row: acRow, ourFigures: ourFigures, adpFigures: adpFigures, compare: compare, readRegister: readRegister, diffText: diffText, load: acLoad, html: acHtml, take: acTake, print: acPrint, state: AC };
})();
