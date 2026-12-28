/* netlify/functions/_lib/onesource.js — patch ONESOURCE: the daily 🧮 Data check on the server (srvjobs-scheduled.js runs it once a
   Central day, from 4 AM, switch "onesource_check" in ⚡ Automations). The rules are /onesource-core.js (the CRM page uses the
   same file for the job banner and ⚙ Admin → 🧮 Data check).
   WHAT IT WRITES (staff only, nothing is sent to anyone, no record is changed — least of all money):
     gc_kv "gc_onesource_report"  [{ id: 'latest', at, counts, sig, flags (top 600) }] — the CRM shows it (Admin page, job banner).
     gc_office_tasks ONESOURCE_DAILY (kind 'onesource') — ONE Office To-Do "🧮 Data check — N things don't match or add up";
       it comes back only when the flags change (sig); nothing open → marked done by itself.
   The 7 AM data alert (_lib/datacheck.js morning) adds one line: the count + a link (#onesource). */
'use strict';
const ID = 'ONESOURCE_DAILY', REPORT = 'gc_onesource_report';
const KEYS = [/* patch ONECOST: + the bank lines */ 'projects', 'invs', 'invoices', 'cos', 'changeOrders', 'expenses', 'gcAcctRegister', 'projectDocs', 'estimates', 'subs', 'projectPayments', 'invoicePayments', 'gc_sign_requests',
  'payrollRuns', 'timesheets', 'gc_portal_payments', 'customers', 'gc_deleted_projects'];
function s(v){ return v == null ? '' : String(v).trim(); }
function Core(){ return require('../../../onesource-core.js'); }

function todoFor(rep, prev, iso){
  const n = rep.counts.total;
  if (!n) return prev && !prev.done ? Object.assign({}, prev, { done: true, autoDone: true, doneBy: 'Data check', doneAt: iso, updatedAt: iso, items: [] }) : null;
  if (prev && prev.sig === rep.sig) return null;
  return Object.assign({}, prev || {}, {
    id: ID, kind: 'onesource', label: '🧮 Data check — ' + n + ' thing' + (n === 1 ? '' : 's') + ' don’t match or add up',
    note: [rep.counts.high ? rep.counts.high + ' high' : '', rep.counts.med ? rep.counts.med + ' medium' : '', rep.counts.low ? rep.counts.low + ' low' : ''].filter(Boolean).join(' · ') + '. Tap “Open data check” — each one says what is off and how to fix it. Nothing is changed by itself.',
    items: rep.flags.slice(0, 80).map(function(f){ return { id: f.key, label: (f.where.name ? f.where.name + ': ' : '') + f.what.slice(0, 160), done: false }; }),
    sig: rep.sig, checkedAt: rep.at, prio: rep.counts.high ? 'high' : 'med', addedBy: 'Data check', addedAt: (prev && prev.addedAt) || iso, updatedAt: iso,
    done: false, autoDone: false, deleted: false
  });
}
async function run(C, opts){
  opts = opts || {};
  const now = opts.now || Date.now(), iso = new Date(now).toISOString();
  const data = opts.data || await C.kvRead(KEYS);
  const rep = Core().checkAll(data, { now: now });
  const keep = Object.assign({ id: 'latest' }, rep, { flags: rep.flags.slice(0, 600) });
  const w1 = await C.kvListUpdate(REPORT, function(){ return { list: [keep], check: function(l){ return l.some(function(x){ return x && x.at === keep.at; }); } }; });
  let wrote = false;
  const w2 = await C.kvListUpdate('gc_office_tasks', function(l){
    const i = l.findIndex(function(x){ return x && s(x.id) === ID; });
    const next = todoFor(rep, i >= 0 ? l[i] : null, iso);
    if (!next) return null;
    if (i >= 0) l[i] = next; else l.push(next);
    wrote = true;
    return { list: l, check: function(l2){ return l2.some(function(x){ return x && s(x.id) === ID && x.updatedAt === next.updatedAt; }); } };
  });
  return { ok: !!(w1 && w1.ok), counts: rep.counts, todo: wrote, todoOk: !!(w2 && w2.ok) };
}
/* the morning alert's line: { n, high } or null */
async function countOf(C){
  try { const r = await C.kvListRead(REPORT); const x = r && r.list && r.list[0]; return x && x.counts ? { n: x.counts.total, high: x.counts.high, at: x.at } : null; } catch (e) { return null; }
}
module.exports = { run, countOf, todoFor, ID, REPORT, KEYS };
