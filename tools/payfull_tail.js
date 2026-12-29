/* patch PAYFULL (owner 12/28) — tools/patch_PAYFULL.py · tools/payfull_tail.js (this text, word for word)
   1. THE SUB PAY RULE. In by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday. Otherwise:
      the next payroll Friday. The rule itself is /subpay-core.js (the server requires the same file); here: which calendar, which day a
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
function publish(set){   /* the few calendar fields for the project managers, once, when they changed */
  var c = crs(), want = Object.assign({ v: 1 }, core.calOf(set)); if (JSON.stringify(c.payCal || null) === JSON.stringify(want)) return;
  c.payCal = want; try { localStorage.setItem('gc_checkrun_settings', JSON.stringify(c)); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('gc_checkrun_settings', c); } catch (e) {}
}
function cloudSet(){   /* an office computer that has no payroll settings here: asked once, so "never saved" and "not here yet" are not mixed up */
  var u = s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''), k = s(localStorage.getItem('grayco_sb_key')); if (ASKED || !u || !k) return Promise.resolve(null); ASKED = true;
  return W.fetch(u + '/rest/v1/gc_kv?key=eq.payrollSettings&select=key,value', { headers: { apikey: k, Authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function(r){ return r && r.ok ? r.json() : null; }).then(function(l){ if (!Array.isArray(l)) return null; var v = l[0] && l[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v || (l.length ? null : {}); }).catch(function(){ return null; });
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
function recvOf(iv){ return central(iv.recvDate || iv.receivedDate || iv.date || iv.billDate || iv.createdAt); }
function approved(iv){ try { return !!((W._gcPartPaid && W._gcPartPaid.approved && W._gcPartPaid.approved(iv)) || (W._gcInvoiceApproved && W._gcInvoiceApproved(iv))); } catch (e) { return low(iv.status) === 'approved'; } }
/* the day it was really approved: the time kept on the bill, or the time of the decision itself when that is earlier (an approval given on a phone or without
   a signal can reach the bill later). Not known = '' (then the day it came in decides) */
function apprDay(iv){ var a = central(iv.approvedAt || iv.approvedDate), q = qRow(iv.id), b = q && /approved/.test(low(q.status)) ? central(q.pmDecidedAt) : ''; return a && b ? (b < a ? b : a) : a || b; }
function noApproval(){ return crs().requireApproval === false; }
function info(iv, day){ if (!iv) return core ? core.where(null) : {}; var ok = noApproval() || approved(iv); return core.where(CAL, { recv: recvOf(iv), isApproved: ok, approved: ok && !noApproval() ? apprDay(iv) : '', today: day || today() }); }
/* the rule for a day alone (a bill that is not on file yet) */
function dateFor(recv, o){ var r = core ? core.where(CAL, Object.assign({ recv: central(recv) || today() }, o || {})) : { payDate: '' }; return { payDate: r.payDate || '', cutoff: r.cutoff || '', approveBy: r.approveBy || '', nominal: r.nominal || '', madeCutoff: !!r.inTime, rule: r.payDate ? r.rule : 'The payroll calendar is still loading', ready: !!CAL }; }
function termsOf(iv){ try { return low(W._gcSubTerms ? W._gcSubTerms(iv) : iv.payTerms) || 'friday'; } catch (e) { return 'friday'; } }
function byRule(iv){ var t = termsOf(iv); return !s(iv.payDateOverride) && (t === 'friday' || t === 'nextpayroll') && !(W._gcAlwaysThisFriday && W._gcAlwaysThisFriday(iv.sub)); }
function dead(iv){ return !iv || iv.deleted === true || /^(paid|void|voided|rejected|denied|declined|cancell?ed|deleted)$/.test(low(iv.status)); }
/* the pay date of a bill as every list reads it */
function dateOf(iv){ var o = s(iv && iv.payDateOverride).slice(0, 10); if (!iv) return ''; if (o) return o; if (byRule(iv)) return CAL ? info(iv).payDate : s(iv.payDate).slice(0, 10); var d = ''; try { d = W._gcSubPayDate ? s(W._gcSubPayDate(iv)) : ''; } catch (e) {} return d || (termsOf(iv) === 'manual' ? '' : s(iv.payDate).slice(0, 10)); }
/* missed the Wednesday cut-off of the payroll week it came in */
function late(iv){ if (!CAL || !iv || !byRule(iv)) return false; var d = recvOf(iv), w = d && core.paydays(CAL, d, 0, 0)[0]; return !!w && d > w.cutoff; }
/* the project manager whose yes it waits for ('' = no project manager on the job, or he typed the bill in himself: an admin or the office) */
function typedBy(iv){ return s(iv.enteredBy || iv.createdBy || iv.addedBy || iv.by); }
function same(a, b){ a = low(a); b = low(b); if (!a || !b) return false; if (a === b) return true; var u = arr(crm().users).filter(function(x){ return x && (low(x.email) === a || low(x.name) === a); })[0]; return !!u && (low(u.email) === b || low(u.name) === b); }
function pmOf(iv){ var p = job(iv.pid || iv.jobId), pm = s(p && p.pm); return pm && !same(typedBy(iv), pm) ? pm : ''; }
function waits(iv){ return !dead(iv) && !noApproval() && !approved(iv); }
function waitText(iv, short){ var i = info(iv), pm = pmOf(iv); if (!i.payDate) return 'not approved yet'; return 'needs ' + (pm ? (short ? 'your' : 'the PM\'s') : 'an admin\'s or the office\'s') + ' approval by ' + core.nice(i.approveBy) + ' to be paid ' + core.nice(i.payDate); }
/* one line for a waiting bill: "needs the PM's approval by Thursday Jan 7 to be paid Friday Jan 8" (for the project manager himself: "needs your approval ...") */
function byId(id){ id = s(id); return invs().filter(function(v){ return v && s(v.id) === id; })[0] || null; }
function meName(){ return s(localStorage.getItem('grayco_user')); }
function mine(iv){ return !!iv && same(pmOf(iv), meName()); }
function why(id){ var iv = byId(id); return iv && waits(iv) && byRule(iv) && CAL ? waitText(iv, mine(iv)) : ''; }
function mineFirst(id){ var iv = byId(id); if (!iv || !waits(iv) || !CAL || !mine(iv)) return false; var n = core.paydays(CAL, today(), 0, 0)[0], d = dateOf(iv); return !!n && !!d && d <= n.payDate; }
function todo(rows){ var l = arr(rows).map(function(a){ return byId(a.invId || a.id); }).filter(function(iv){ return iv && waits(iv) && byRule(iv); }).map(function(iv){ return info(iv); }).filter(function(i){ return i.payDate; }).sort(function(a, b){ return a.payDate < b.payDate ? -1 : 1; })[0]; return l ? 'Approve by ' + core.nice(l.approveBy) + ' to pay ' + core.nice(l.payDate) + '. No check is cut until you approve.' : ''; }
function stale(iv){ if (!CAL || low(iv.type) !== 'sub' || dead(iv) || !byRule(iv)) return false; var i = info(iv); return !!i.payDate && (s(iv.payDate).slice(0, 10) !== i.payDate || s(iv.payDateRule) !== i.rule); }
W._gcSubPay = { ready: function(){ return !!CAL; }, cal: function(){ return CAL; }, load: load, core: core, info: info, dateFor: dateFor, dateOf: dateOf, byRule: byRule, late: late, pmOf: pmOf, waits: waits, waitText: waitText, stale: stale, apprDay: apprDay, recvOf: recvOf, today: today, dead: dead, qRow: qRow, why: why, mineFirst: mineFirst, todo: todo, byId: byId,
  paydays: function(day, back, fwd){ return CAL ? core.paydays(CAL, s(day).slice(0, 10) || today(), back, fwd) : []; }, SENTENCE: core && core.SENTENCE, state: function(){ return { ready: !!CAL, from: SRC, calendar: CAL && CAL.sc.anchor, next: CAL ? core.paydays(CAL, today(), 0, 2) : [] }; } };
load().catch(function(){});
/*@@STAGE2@@*/
})();
