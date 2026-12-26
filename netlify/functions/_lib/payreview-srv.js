/* netlify/functions/_lib/payreview-srv.js — patch PAYREVIEW, the server's half (owner decisions 12/14, review 7).

   THE PAYROLL DRAFT (decision 5): srvjobs-scheduled.js (every 15 minutes) calls run(). At 6 AM Central or later on the day after a
   period's cut-off (every 2 weeks — _lib/payreview.js sched / draftDue), with nobody logged in, the server figures the draft:
     · hours from the time clock (gc_kv "timesheets" + each crew member's "gc_timeclock_<e-mail>"), regular vs overtime PER WORK WEEK
       (over 40 in a 7-day work week, 🚨 emergency 1.5× never stacked, class hours apart), at the rate in effect on the period's last day;
     · salary ÷ 26; commission from the ONE calculator (payreview.commissionPlan: the confirmed contract, else the job pay structure —
       payable when the customer pays);
     · GROSS PAY AND HOURS ONLY — no withholding, no net pay (ADP does taxes and deductions, decision 2);
     · anything it cannot figure (a day-rate worker, no rate on file, an open punch) is a FLAG on the line, never a made-up number.
   It is kept in the service-only store (gc_lead_inbox_kv "gc_payreview", never readable by a browser) and ONE card goes on ✅ Approvals
   (kind pay_draft — office or an owner approves; never by itself). The card shows no pay amounts (the approvals list is staff-wide);
   the numbers are opened in 💵 Payroll → 🏦 ADP hand-off (payroll staff only, adp.js op payDrafts).
   Approved → srvapply queues op create_payroll_run → the CRM page (a payroll computer) saves it as the APPROVED run with its frozen ADP
   snapshot (decision 3). Never twice: one card per period (fixed id), a run already saved for that period / pay date → nothing.

   FORGOTTEN CLOCK-OUT REVIEW (decision 6): autoclockout.js clocks out at 5:00 PM (no CRM activity after 5 PM) or only flags (clocked in at
   / after 5 PM, or worked late and still open next morning); each one is a "⏱ Check clock-out" card (kind clockout_review — the office
   approves "5:00 PM is right" or fixes the entry in 🕐 Timesheets). Nothing is texted or e-mailed. */
'use strict';
const PR = require('./payreview.js');
const STORE = 'gc_payreview';
const WHO = { ok: true, email: 'automation@grayco-cs.com', name: 'CRM (server payroll)', role: 'system', server: true };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function n2(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round((n2(v) + 1e-9) * 100) / 100; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function central(ms){
  const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
  return { ymd: o.year + '-' + o.month + '-' + o.day, hour: parseInt(o.hour, 10) % 24 };
}
function sbUrl(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function H(extra){ const k = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }

/* ── dependencies (the test swaps them) ── */
const D = {
  now: function(){ return Date.now(); },
  core: function(){ return require('../portal.js')._core; },
  auto: function(){ return require('./automations.js'); },
  adjust: function(d){ return require('./paydate.js').adjust(d); },
  payplan: function(){ return require('./payplan.js'); },
  kv: async function(keys){ return D.core().kvRead(keys); },
  timeclocks: async function(){   /* every crew member's own punches (gc_timeclock_<e-mail>) */
    const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=like.' + encodeURIComponent('gc_timeclock_*'), { headers: H() });
    if (!r.ok) throw new Error('gc_kv read ' + r.status);
    const j = await r.json(); return Array.isArray(j) ? j : [];
  },
  store: {   /* service-only (gc_lead_inbox_kv): no browser reads it */
    get: async function(key){ const r = await fetch(sbUrl() + '/rest/v1/gc_lead_inbox_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: H() });
      if (!r.ok) throw new Error('store read ' + r.status); const j = await r.json(); return obj(Array.isArray(j) && j[0] ? j[0].value : null); },
    put: async function(key, value){ const r = await fetch(sbUrl() + '/rest/v1/gc_lead_inbox_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key: key, value: value, updated_at: new Date(D.now()).toISOString() }) }); if (!r.ok) throw new Error('store write ' + r.status); return true; }
  },
  card: async function(o){ return D.core().queueApproval(o); }
};

/* the person a time-clock entry belongs to (the clock stores the signed-in name, or the e-mail's first part) */
function sameName(a, b){ return !!low(a) && low(a) === low(b); }
function entriesFor(prof, user, lists){
  const em = low(prof.email || (user && user.email)), nm = s(prof.name), slug = em.replace(/[^a-z0-9]/g, '_'), seen = {}, out = [];
  lists.forEach(function(L){
    L.list.forEach(function(e){
      const mine = L.key === 'timesheets' ? (sameName(e.user, nm) || (em && (low(e.user) === em || low(e.user) === em.split('@')[0]))) : L.key === 'gc_timeclock_' + slug;
      if (!mine || !s(e.id) || seen[e.id]) return; seen[e.id] = 1; out.push(e);
    });
  });
  return out;
}
function userOf(prof, users){ return users.find(function(u){ return (prof.userId && s(u.id) === s(prof.userId)) || (prof.email && low(u.email) === low(prof.email)) || sameName(u.name, prof.name); }) || null; }

/* the jobs as the contract calculator wants them (same shape as the page's PAYCONTRACT jobOf) */
function jobOf(p, pays, u, P, tba){
  const col = pays.filter(function(x){ return (s(x.pid) === s(p.id) || s(x.projectId) === s(p.id)) && n2(x.amount || x.amt) !== 0 && !x.deleted && !x.voided; }).map(function(x){
    const a = n2(x.amount || x.amt), neg = x.refund === true || /refund|chargeback|reversal|returned/i.test(s(x.type) + ' ' + s(x.kind));
    return { date: s(x.paidDate || x.collectedDate || x.date).slice(0, 10), amount: neg ? -Math.abs(a) : a }; }).sort(function(a, b){ return a.date < b.date ? -1 : 1; });
  const contract = n2(p.contract || p.contractAmount); let run = 0, full = ''; col.forEach(function(x){ run += x.amount; if (!full && contract > 0 && run >= contract - 0.005) full = x.date; });
  const d = (tba || {})[p.id], noEst = !P.hasEstimator(p);
  return { id: s(p.id), name: s(p.name), roles: u ? P.jobRoles(p, u, tba || {}) : [], noEstimator: noEst, estimatorAssigned: noEst && d && d.decision === 'assign' ? { by: d.by, at: d.at } : null,
    contract: contract, gp: p.gp != null && p.gp !== '' ? n2(p.gp) : (p.grossProfit != null && p.grossProfit !== '' ? n2(p.grossProfit) : null),
    signedAt: s(p.contractSignedAt || p.signedAt).slice(0, 10), completedAt: s(p.completedAt || p.completedDate).slice(0, 10), paidInFullAt: full, collections: col,
    pmCloseoutAt: PR.pmCloseoutAt(p) };   /* PMCLOSEOUT: the PM's own closeout releases the PM's job pay */
}
/* the job pay structure inputs for a PM's jobs (no contract): billed, costs, every client invoice paid, fully billed */
function structureJobs(prof, u, data, paidLog){
  const invs = arr(data.invs).concat(arr(data.invoices)), exps = arr(data.expenses), em = low(u && u.email), seen = {};
  return arr(data.projects).filter(function(p){ return sameName(p.pm, prof.name) || (em && low(p.pmEmail) === em); }).map(function(p){
    const ci = invs.filter(function(iv){ const id = s(iv.id); if (seen[id]) return false; const ok = s(iv.pid) === s(p.id) && iv.type === 'client' && !iv.archived && iv.deleted !== true && !/void|declined|denied|cancel|rejected|draft|pm_review/.test(low(iv.status)) /* patch PAIDTRUE */; if (ok) seen[id] = 1; return ok; });
    const billed = ci.reduce(function(t, iv){ return t + n2(iv.amt || iv.amount); }, 0), contract = n2(p.contract || p.contractAmount) || billed;
    const costs = exps.filter(function(e){ return s(e.pid) === s(p.id) && s(e.status) !== 'denied' && e.type !== 'mpo'; }).reduce(function(t, e){ return t + n2(e.amt || e.amount); }, 0);
    const paidDates = ci.map(function(iv){ return s(iv.paidDate).slice(0, 10); }).filter(Boolean).sort();
    const log = obj(paidLog)[p.id];
    return { id: s(p.id), name: s(p.name), revenue: billed, costs: costs, overhead: u && u.ownOverhead, split: u && u.ownSplit, own: s(p.commissionSource) === 'self' || p.ownLead === true || p.selfGenerated === true || p.pmSourced === true /* COMMDEF15: a PM's own lead → the own-lead default (15 / 50) when nothing is saved */, allPaid: ci.length > 0 && ci.every(function(iv){ return low(iv.status) === 'paid'; }),
      fullyBilled: contract > 0 && billed >= contract - 1, unlocked: p._commissionUnlocked !== false, paidInFullAt: paidDates[paidDates.length - 1] || '', alreadyPaid: !!(log && n2(log.amount != null ? log.amount : log.amt) > 0),
      pmCloseoutAt: PR.pmCloseoutAt(p) };   /* PMCLOSEOUT */
  });
}

/* one person's draft line — gross + hours only */
function lineFor(prof, ctx){
  const sc = ctx.sc, per = ctx.per, u = userOf(prof, ctx.users), pt = low(prof.payType), flags = [], parts = [], trace = [];
  const L = { empId: s(prof.userId || prof.id), userId: s(prof.userId), name: s(prof.name), payType: pt, hours: 0, otHours: 0, emHours: 0, clsHours: 0, rate: 0, gross: 0,
    grossParts: parts, trace: trace, flags: flags, status: 'pending', source: 'server', grossOnly: true };
  function add(label, amount, extra){ amount = r2(amount); if (!amount) return; parts.push(Object.assign({ label: label, amount: amount }, extra || {})); L.gross = r2(L.gross + amount); }
  if (pt === 'hourly') {
    const h = PR.hours(sc, entriesFor(prof, u, ctx.lists), per.start, per.end, prof.otAfter), rate = PR.rateAsOf(prof, 'hourlyRate', per.end), mult = n2(prof.otMultiplier || prof.otMult) || 1.5;
    L.hours = r2(h.reg + h.cls); L.otHours = h.ot; L.emHours = h.em; L.clsHours = h.cls; L.rate = rate;
    if (h.open) flags.push(h.open + ' punch' + (h.open === 1 ? '' : 'es') + ' still open (no clock-out) — not counted');
    if (!rate) flags.push('No hourly rate on file — enter it on Payroll → Employees');
    else {
      add('Regular hours', h.reg * rate, { hours: h.reg, rate: rate });
      if (h.cls) { const cr = n2(prof.classRate) || rate; add('Class / training hours', h.cls * cr, { hours: h.cls, rate: cr }); if (!n2(prof.classRate)) flags.push('Class hours paid at the regular rate (no class rate on file) — check with ADP / your CPA (blended overtime rate)'); }
      if (h.em) add('Emergency call-out 1.5×', h.em * rate * 1.5, { hours: h.em, rate: r2(rate * 1.5) });
      if (h.otOnly) add('Overtime', h.otOnly * rate * mult, { hours: h.otOnly, rate: r2(rate * mult) });
    }
    trace.push({ label: 'Hours by work week', detail: h.weeks.map(function(w){ return w.week + ': ' + w.total + ' h (' + w.reg + ' reg' + (w.otOnly ? ', ' + w.otOnly + ' OT' : '') + (w.em ? ', ' + w.em + ' 🚨' : '') + (w.cls ? ', ' + w.cls + ' class' : '') + ')'; }).join(' · ') || 'no hours' });
    if (!h.total && !h.open) flags.push('No time-clock hours this period');
  }
  if (pt === 'salary' || pt === 'salary_commission') {
    const a = PR.rateAsOf(prof, 'annualSalary', per.end);
    if (a) add('Salary', a / PR.PER_YEAR, { annual: a }); else flags.push('No salary on file');
  }
  if (pt === 'commission' || pt === 'salary_commission') {
    const vers = arr(obj(ctx.plans)[L.empId] && obj(ctx.plans)[L.empId].versions);
    const P = ctx.payplan, jobs = arr(ctx.data.projects).map(function(p){ return jobOf(p, ctx.pays, u, P, ctx.tba); });
    let c = PR.commissionPlan({ versions: vers, payplan: P, from: per.start, to: per.end, payDate: per.payday, jobs: jobs.filter(function(j){ return j.roles.length; }), allJobs: jobs,
      structureJobs: structureJobs(prof, u, ctx.data, ctx.paidLog), weekOf: function(d){ return PR.workweekOf(sc, d); } });
    if (PR.payOnly) c = PR.payOnly(c, jobs);   /* CONTRACTADMIN (owner 12/14): the run shows the pay, never the contract's terms (office + ADP see runs) */
    if (c.total) add('Commission', c.total, { source: c.source });
    trace.push({ label: 'Commission (' + (c.source === 'contract' ? 'confirmed contract' : 'job pay structure') + ')', detail: c.lines.map(function(l){ return l.why; }).join(' · ') || 'none payable this period (paid when the customer pays)' });
    c.notes.forEach(function(n){ flags.push(n); });
    if (c.waiting && c.waiting.length) { L.waitingPm = c.waiting.map(function(w){ return { job: w.job, name: w.name, amount: w.amount }; }); trace.push({ label: '⏳ ' + PR.WAIT_PM + ' (not on this check, not on the ADP file)', detail: c.waiting.map(function(w){ return (w.name || w.job) + ' ' + PR.money(w.amount); }).join(' · ') }); }   /* PMCLOSEOUT */
  }
  if (pt === 'day_rate') flags.push('Day-rate worker — open 💵 Payroll → Run Payroll to count the days (not figured by the server)');
  if (!pt) flags.push('Pay type not set (Payroll → Employees)');
  return L;
}

async function load(){
  const kv = await D.kv(['payrollSettings', 'payrollProfiles', 'payrollRuns', 'timesheets', 'users', 'gc_commission_paid']);
  const data = await D.core().crmData(true);
  let tc = []; try { tc = await D.timeclocks(); } catch (e) { tc = []; }
  const lists = [{ key: 'timesheets', list: arr(kv.timesheets) }].concat(tc.filter(function(r){ return /^gc_timeclock_[a-z0-9_]+$/.test(s(r.key)); }).map(function(r){ return { key: r.key, list: arr(r.value) }; }));
  let pc = {}; try { pc = await D.store.get('gc_paycontract'); } catch (e) { pc = {}; }
  return { settings: obj(kv.payrollSettings), profiles: arr(kv.payrollProfiles), runs: arr(kv.payrollRuns), users: arr(kv.users).length ? arr(kv.users) : arr(data.users), lists: lists,
    paidLog: obj(kv.gc_commission_paid), data: data, pays: arr(data.projectPayments), plans: obj(pc.people), tba: obj(pc.tba) };
}
function runExists(runs, per){
  return runs.some(function(r){ return !/denied|void|deleted|cancel/i.test(s(r.status)) && !(r.auto === true && s(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0) &&
    ((s(r.from) === per.start && s(r.to) === per.end) || s(r.payDate).slice(0, 10) === per.payday); });
}
/* build the draft for a period (pure over the loaded data) */
function buildDraft(L, per, iso){
  const sc = PR.sched(L.settings), ctx = { sc: sc, per: per, users: L.users, lists: L.lists, data: L.data, pays: L.pays, plans: L.plans, tba: L.tba, paidLog: L.paidLog, payplan: D.payplan() };
  const profs = L.profiles.filter(function(p){ return p && p.active !== false && low(p.payType) !== 'owner_draw' && !PR.is1099(p); });   /* PAYBIWEEKLY: every 1099 (a day-rate 1099 too) is a vendor — never on the W-2 draft / ADP file */
  const lines = profs.map(function(p){ return lineFor(p, ctx); }).filter(function(l){ return l.gross > 0 || l.flags.length; });
  const id = 'PRsrv_' + per.payday;
  return { id: id, from: per.start, to: per.end, payDate: per.payday, frequency: 'biweekly', lines: lines, createdBy: WHO.name, createdAt: iso, auto: true, server: true, grossOnly: true,
    totals: { gross: r2(lines.reduce(function(t, l){ return t + l.gross; }, 0)), hours: r2(lines.reduce(function(t, l){ return t + l.hours + l.otHours; }, 0)) },
    autoNote: 'Made by the server ' + iso.slice(0, 16).replace('T', ' ') + ' UTC, the morning after the ' + per.end + ' cut-off. Gross pay and hours only — ADP figures taxes, deductions and net pay.',
    anchorNote: sc.note };
}
function cardFor(draft, per){
  const flagged = draft.lines.filter(function(l){ return l.flags.length; }).length;
  return { id: 'appr_pay_draft_' + per.start, kind: 'pay_draft', title: ('💵 Payroll draft ' + per.start + ' → ' + per.end + ', pay date ' + per.payday + ' — ' + draft.lines.length + ' people' + (flagged ? ' · ⚠ ' + flagged + ' to check' : '')).slice(0, 120),
    pid: '', channel: 'crm', to: '', subject: 'Payroll draft ' + per.start + ' → ' + per.end, priority: 'high', attachments: [],
    html: '<p>The payroll draft for <b>' + esc(per.start) + ' → ' + esc(per.end) + '</b> (every 2 weeks), pay date <b>' + esc(per.payday) + '</b>: ' + draft.lines.length + ' people, ' + draft.totals.hours + ' hours.' +
      (flagged ? ' <b>' + flagged + '</b> line(s) have something to check.' : '') + '</p><p>Open <b>💵 Payroll → 🏦 ADP hand-off → Server payroll drafts</b> to see every line and how it was figured (payroll staff only — no pay amounts are shown on this card).</p>' +
      '<p style="color:#55626F">Approve → this becomes the approved run; the ADP files are made from exactly these numbers. Gross pay and hours only — ADP does taxes and net pay. Something wrong? Don\'t approve: fix it in 🕐 Timesheets / Run Payroll.</p>',
    meta: { by: WHO.email, server: true, payroll: true, neverAuto: true, risk: 'high', periodId: per.id, payDate: per.payday, apply: { op: 'create_payroll_run', target: draft.id, data: { draftId: draft.id, periodId: per.id } } } };
}
async function run(opts){
  opts = opts || {};
  const now = opts.now != null ? opts.now : D.now(), c = central(now), iso = new Date(now).toISOString();
  const AUTO = D.auto();
  if (AUTO && AUTO.isOn && !(await AUTO.isOn('payroll_server_draft'))) return { off: true };
  const L0 = await D.kv(['payrollSettings']);
  const sc = PR.sched(obj(L0.payrollSettings)), per = opts.period || PR.draftDue(sc, c.ymd, c.hour, D.adjust);
  if (!per) return { skipped: 'not the morning after a cut-off', next: PR.periodContaining(sc, c.ymd, D.adjust).draftDay };
  const st = await D.store.get(STORE); st.drafts = obj(st.drafts);
  if (st.drafts[per.id] && st.drafts[per.id].card) return { skipped: 'draft already made', period: per.id };
  const L = await load();
  if (runExists(L.runs, per)) return { skipped: 'a run for ' + per.payday + ' is already there', period: per.id };
  const draft = buildDraft(L, per, iso);
  if (!draft.lines.length) return { skipped: 'nobody has pay in ' + per.label };
  st.drafts[per.id] = { id: draft.id, period: per, run: draft, at: iso, card: '' };
  const keys = Object.keys(st.drafts).sort(); if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function(k){ st.drafts[k].archived = true; });   /* archived, never purged */
  await D.store.put(STORE, st);
  const card = cardFor(draft, per), ok = await D.card(card);
  if (ok) { st.drafts[per.id].card = card.id; await D.store.put(STORE, st); }
  return { ok: !!ok, period: per.id, lines: draft.lines.length, card: ok ? card.id : '' };
}
/* adp.js op payDrafts (payroll staff): the drafts, newest first */
async function drafts(){ const st = await D.store.get(STORE); return Object.keys(obj(st.drafts)).map(function(k){ return st.drafts[k]; }).filter(function(d){ return d && !d.archived; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 6); }
async function markApplied(draftId, info){
  const st = await D.store.get(STORE); let hit = false;
  Object.keys(obj(st.drafts)).forEach(function(k){ const d = st.drafts[k]; if (d && d.id === draftId) { d.applied = Object.assign({ at: new Date(D.now()).toISOString() }, info || {}); hit = true; } });
  if (hit) await D.store.put(STORE, st); return hit;
}

/* ── ⏱ the clock-out review card (autoclockout.js calls it) ── */
function clockoutCard(rec){
  const auto = !!rec.out, nm = s(rec.name) || s(rec.email);
  return { id: 'appr_clockout_' + s(rec.date) + '_' + s(rec.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40), kind: 'clockout_review', pid: '', channel: 'crm', to: '', priority: 'normal', attachments: [],
    title: (auto ? '⏱ Check clock-out — ' + nm + ' ' + rec.date + ' clocked out at 5:00 PM' : '⏱ Check clock-out — ' + nm + ' ' + rec.date + ' still clocked in (not clocked out)').slice(0, 120),
    subject: 'Clock-out review ' + nm + ' ' + rec.date,
    html: '<p><b>' + esc(nm) + '</b>, ' + esc(rec.date) + ': clocked in ' + esc(rec.clockIn) + '. ' + esc(rec.why) + '.</p>' +
      (auto ? '<p>Approve = 5:00 PM is right. If they worked later, fix the time in 🕐 Timesheets (an office edit is never changed by the CRM again).</p>'
            : '<p>The CRM did <b>not</b> clock them out. Set the right clock-out in 🕐 Timesheets, then approve this card.</p>'),
    meta: { by: WHO.email, server: true, neverAuto: true, risk: 'medium', clockout: { id: s(rec.id), date: s(rec.date), email: low(rec.email), out: s(rec.out), flag: s(rec.flag) } } };
}
async function clockoutReview(rec){ try { return !!(await D.card(clockoutCard(rec))); } catch (e) { return false; } }
/* portal.js aqSend0: a pay_draft / clockout_review card was approved — nothing is sent to anyone */
async function onApproved(item, now){
  const k = s(item && item.kind);
  if (k === 'pay_draft') return require('./srvapply.js').onApproved(item, now);
  if (k === 'clockout_review') return { ok: true, applied: 'reviewed', sent: false, note: 'Clock-out reviewed — fix the time in 🕐 Timesheets if it was wrong.' };
  return { ok: false, error: 'Nothing to do for this card.' };
}
module.exports = { run, drafts, markApplied, buildDraft, lineFor, cardFor, clockoutCard, clockoutReview, onApproved, entriesFor, structureJobs, jobOf, load, STORE, WHO, D };
