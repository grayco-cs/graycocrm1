/* netlify/functions/_lib/payreview-srv.js — patch PAYREVIEW, the server's half (owner decisions 12/14, review 7).

   THE PAYROLL DRAFT (decision 5): srvjobs-scheduled.js (every 15 minutes) calls run(). From 6 AM Central on the approval Wednesday
   until the payday (the 1st and the 15th: _lib/paydays.js, patch PAYREL), with nobody logged in, the server figures the draft:
     · hours from the time clock (gc_kv "timesheets" + each crew member's "gc_timeclock_<e-mail>"), regular vs overtime PER WORK WEEK
       (over 40 in a 7-day work week, 🚨 emergency 1.5× never stacked, class hours apart), at the rate of each day worked (_lib/payexact.js);
     · salary ÷ 24; commission of a confirmed contract (payreview.commissionPlan, paid when the customer pays). A commission without a contract
       has its own commission check (worked out when the job is closed out, on Checks); it is never on this draft, so it is never paid twice;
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
const PD = require('./paydays.js');   /* patch PAYREL: the payday rule */
const PW = require('./payweek.js');   /* patch PAYWEEKLY: each week approved on its Wednesday */
const X = require('./payexact.js');   /* patch PAYEXACT: the one payroll rule */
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
  card: async function(o){ return D.core().queueApproval(o); },
  cards: async function(){ const q = await D.core().kvListRead('gc_approval_queue'); return arr(q && q.list); },
  recard: async function(id, fn){ return D.core().kvListUpdate('gc_approval_queue', function(l){ const x = l.find(function(y){ return s(y.id) === id; }); if (!x || !fn(x)) return null; return { list: l, check: function(){ return true; } }; }); },
  /* patch PAYEXACT: an office person confirmed the clock-out the CRM filled in (an entry the office changed since then is left alone) */
  clockOk: async function(id, out, by, at){ return D.clockOks([{ id: id, out: out, by: by }], at); },
  clockOks: async function(list, at){
    const A = require('./autoclockout.js').make({ now: D.now, sb: function(p, o){ o = o || {}; return fetch(sbUrl() + '/rest/v1/' + p, Object.assign({}, o, { headers: H(o.headers) })); } });
    const L = await A.load(); let n = 0;
    for (const c of list) { const w = await A.apply(L, c.id, function(e){ if (e.manual || e.outOk || s(e.clockOut) !== c.out) return false; e.outOk = true; e.outOkBy = c.by; e.outOkAt = at; e.updatedAt = at; e.savedAt = at; return true; }); if (w && w.length) n++; }
    return n;
  }
};

/* the person a time-clock entry belongs to (the clock stores the signed-in name, or the e-mail's first part); patch PAYEXACT: every punch
   once, the newest copy wins (_lib/payexact.js), entries an office person deleted stay out */
function sameName(a, b){ return !!low(a) && low(a) === low(b); }
function entriesFor(prof, user, lists, tomb, names){
  const slug = low(prof.email || (user && user.email)).replace(/[^a-z0-9]/g, '_'), own = {};
  lists.forEach(function(L){ if (L.key !== 'timesheets' && slug && L.key === 'gc_timeclock_' + slug) L.list.forEach(function(e){ own[s(e.id)] = 1; }); });
  const t = obj(tomb);
  return X.punches(lists.map(function(L){ return L.key === 'timesheets' || L.key === 'gc_timeclock_' + slug ? L.list : []; }), function(id){ return !!t['timesheets:' + id]; })
    .filter(function(e){ return own[s(e.id)] || X.isMine(e, prof, user, names); });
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
    pmCloseoutAt: PR.payTurnInAt(p) };   /* PMCLOSEOUT: the PM's own closeout releases the PM's job pay */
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
      pmCloseoutAt: PR.payTurnInAt(p) };   /* PMCLOSEOUT */
  });
}

/* one person's draft line — gross + hours only */
function lineFor(prof, ctx){
  const sc = ctx.sc, per = ctx.per, u = userOf(prof, ctx.users), pt = low(prof.payType), flags = [], parts = [], trace = [];
  const L = { empId: s(prof.userId || prof.name),   /* patch PAYFULL: the same key as the payroll page */
     userId: s(prof.userId), name: s(prof.name), payType: pt, hours: 0, otHours: 0, emHours: 0, clsHours: 0, rate: 0, gross: 0,
    grossParts: parts, trace: trace, flags: flags, status: 'pending', source: 'server', grossOnly: true };
  function add(label, amount, extra){ amount = r2(amount); if (!amount) return; parts.push(Object.assign({}, extra || {}, { label: label, amount: amount })); L.gross = r2(L.gross + amount); }
  if (pt === 'hourly') {
    /* patch PAYEXACT: the one payroll rule (hours from the clock only, the rate of each day worked, paid weeks corrected here) */
    const names = {}; ctx.users.forEach(function(x){ names[low(x.name)] = 1; });
    const p = X.person({ prof: prof, rows: entriesFor(prof, u, ctx.lists, ctx.tomb, names), from: per.start, to: per.end, clockFrom: ctx.win.clockFrom, weekStartDay: ctx.win.weekStartDay, classRate: ctx.classRate, runs: ctx.runs, today: ctx.today, nowMin: ctx.nowMin }), h = p.hours;
    L.hours = h.reg; L.otHours = h.ot; L.emHours = h.em; L.clsHours = h.cls; L.rate = p.rate;
    L.clock = p.clock; L.corrections = p.corrections; L.rates = p.rates; L.needsOut = h.needs; L.openNow = h.open;
    p.parts.forEach(function(x){ add(x.label, x.amount, x); }); L.gross = r2(p.gross);
    if (h.needs.length) flags.push('Needs a clock-out: ' + h.needs.map(function(x){ return x.date; }).join(', ') + ' — no pay for ' + (h.needs.length === 1 ? 'it' : 'them') + ' until the office enters the time');
    if (h.open.length) flags.push('On the clock now (' + h.open.map(function(x){ return x.date + ' since ' + x.clockIn; }).join(', ') + ') — not in these hours');
    if (!n2(prof.hourlyRate) && !n2(p.rate)) flags.push('No hourly rate on file — enter it on Payroll → Employees');
    p.corrections.forEach(function(c){ trace.push({ label: 'Correction for ' + c.from + ' → ' + c.to, detail: c.why, amt: c.amount }); });
    if (p.rates.length > 1) trace.push({ label: 'Rate of each day worked', detail: p.rates.map(function(x){ return x.hours + ' h at ' + PR.money(x.rate); }).join(' · ') });
    trace.push({ label: 'Hours by work week', detail: h.weeks.map(function(w){ return w.week + ': ' + w.total + ' h (' + r2(w.total - w.ot - w.cls) + ' reg' + (w.otOnly ? ', ' + w.otOnly + ' OT' : '') + (w.em ? ', ' + w.em + ' 🚨' : '') + (w.cls ? ', ' + w.cls + ' class' : '') + ')'; }).join(' · ') || 'no clock-ins' });
    if (!h.total && !h.open.length && !h.needs.length) flags.push('No time-clock hours this period');
  }
  if (pt === 'salary' || pt === 'salary_commission') {
    const a = PR.rateAsOf(prof, 'annualSalary', per.end);
    if (a) add('Salary', a / (per.perYear || PR.PER_YEAR), { annual: a }); else flags.push('No salary on file');
  }
  if (pt === 'commission' || pt === 'salary_commission') {
    const plan = obj(ctx.plans)[L.empId] || obj(ctx.plans)[s(prof.id)], vers = arr(plan && plan.versions);
    const P = ctx.payplan, jobs = arr(ctx.data.projects).map(function(p){ return jobOf(p, ctx.pays, u, P, ctx.tba); });
    /* patch PAYREL: turned in by the approval Wednesday (commissionWindow); a job whose commission has a check, or is on another payroll, is not here again */
    const W = PR.commissionWindow(sc, per), has = function(id){ return PR.commissionCheck(id, prof.name, ctx.paidLog, ctx.queue); };
    let c = PR.commissionPlan({ versions: vers, payplan: P, from: W.from, to: W.to, payDate: per.payday, jobs: jobs.filter(function(j){ return j.roles.length; }), allJobs: jobs,
      structureJobs: structureJobs(prof, u, ctx.data, ctx.paidLog), weekOf: function(d){ return PR.workweekOf(sc, d); } });
    if (c.source === 'contract') {
      const nm = {}; jobs.forEach(function(j){ nm[j.id] = j.name || j.id; });
      const twice = c.lines.filter(function(l){ return l.job && l.amount > 0 && has(l.job); });
      if (twice.length) { c.lines = c.lines.filter(function(l){ return twice.indexOf(l) < 0; }); c.total = r2(c.lines.reduce(function(x, l){ return x + n2(l.amount); }, 0));
        twice.forEach(function(l){ flags.push('Commission of ' + (nm[l.job] || l.job) + ' (' + PR.money(l.amount) + ') is not on this payroll: it already has a commission check (Checks)'); }); }
      /* a payment entered after the last payroll was approved, dated inside it: said, never dropped */
      ctx.runs.forEach(function(r){ if (!/^(approved|paid)$/.test(s(r.status)) || s(r.payDate) >= per.payday) return; arr(r.lines).forEach(function(M){ if (low(M.name) !== low(prof.name) || !M.comm || M.comm.source !== 'contract' || low(M.status) === 'denied') return;
        const n = PR.commissionPlan({ versions: vers, payplan: P, from: M.comm.from, to: M.comm.to, payDate: s(r.payDate), jobs: jobs.filter(function(j){ return j.roles.length; }), allJobs: jobs, structureJobs: [], weekOf: function(d){ return PR.workweekOf(sc, d); } });
        const was = arr(M.comm.jobs).reduce(function(x, j){ return x + n2(j.amount); }, 0), now = n.lines.filter(function(l){ return !(l.job && has(l.job)); }).reduce(function(x, l){ return x + n2(l.amount); }, 0), d = r2(now - was);
        if (Math.abs(d) > 0.005) flags.push('Commission of the payroll of ' + s(r.payDate) + ' is now ' + PR.money(Math.abs(d)) + (d > 0 ? ' more' : ' less') + ' (a payment or a job was changed after it was approved). It is not on this payroll: add it by hand if it is right'); }); });
      L.comm = { from: W.from, to: W.to, source: 'contract', jobs: c.lines.map(function(l){ return { job: l.job, amount: l.amount }; }) };
    } else {
      const open = c.lines.filter(function(l){ return !has(l.job); }); c.lines = []; c.total = 0;
      if (open.length) { const nm = {}; jobs.forEach(function(j){ nm[j.id] = j.name || j.id; }); flags.push('Commission without a check: ' + open.map(function(l){ return nm[l.job] || l.job; }).join(', ') + '. Close out the job or work it out on Checks; it is not on this payroll'); }
      trace.push({ label: 'Commission', detail: 'has its own commission check (Checks); never on this draft' });
    }
    if (PR.payOnly) c = PR.payOnly(c, jobs);   /* CONTRACTADMIN (owner 12/14): the run shows the pay, never the contract's terms (office + ADP see runs) */
    if (c.total) add('Commission', c.total, { source: c.source });
    if (c.source === 'contract') trace.push({ label: 'Commission (' + (c.source === 'contract' ? 'confirmed contract' : 'job pay structure') + ')', detail: c.lines.map(function(l){ return l.why; }).join(' · ') || 'none payable this period (paid when the customer pays)' });
    c.notes.forEach(function(n){ flags.push(n); });
    if (c.waiting && c.waiting.length) { L.waitingPm = c.waiting.map(function(w){ return { job: w.job, name: w.name, amount: w.amount }; }); trace.push({ label: '⏳ ' + PR.WAIT_PM + ' (not on this check, not on the ADP file)', detail: c.waiting.map(function(w){ return (w.name || w.job) + ' ' + PR.money(w.amount); }).join(' · ') }); }   /* PMCLOSEOUT */
  }
  if (pt === 'day_rate') {   /* patch PAYFULL: with days on the clock the card can not be approved until Run Payroll counted them */
    const nm = {}; ctx.users.forEach(function(x){ nm[low(x.name)] = 1; });
    if (entriesFor(prof, u, ctx.lists, ctx.tomb, nm).some(function(e){ const d = s(e.date).slice(0, 10); return d >= per.start && d <= per.end; })) L.notFigured = true;
    flags.push('Day-rate worker — open 💵 Payroll → Run Payroll to count the days (not figured by the server)');
  }
  if (ctx.left) { L.lastHours = true; flags.push('Left the company: last hours'); }   /* patch PAYFULL */
  if (!pt) flags.push('Pay type not set (Payroll → Employees)');
  return L;
}

async function load(){
  const kv = await D.kv(['payrollSettings', 'payrollProfiles', 'payrollRuns', 'timesheets', 'users', 'gc_commission_paid', 'gc_tombstones', 'gc_cert_plan', 'gc_check_queue']);
  if (kv.payrollProfiles === undefined && kv.payrollSettings === undefined && kv.users === undefined) throw new Error('payroll not read');
  const data = await D.core().crmData(true);
  const tc = await D.timeclocks();   /* patch PAYEXACT: not read = no draft now (tried again in 15 minutes), never a draft with hours missing */
  const lists = [{ key: 'timesheets', list: arr(kv.timesheets) }].concat(tc.filter(function(r){ return /^gc_timeclock_[a-z0-9_]+$/.test(s(r.key)); }).map(function(r){ return { key: r.key, list: arr(r.value) }; }));
  let pc = {}; try { pc = await D.store.get('gc_paycontract'); } catch (e) { throw new Error('contracts not read'); }   /* patch PAYREL: not read = no draft now, never a draft without a commission */
  return { settings: obj(kv.payrollSettings), profiles: arr(kv.payrollProfiles), runs: arr(kv.payrollRuns), users: arr(kv.users).length ? arr(kv.users) : arr(data.users), lists: lists,
    paidLog: Array.isArray(kv.gc_commission_paid) ? kv.gc_commission_paid : obj(kv.gc_commission_paid), queue: arr(kv.gc_check_queue), data: data, pays: arr(data.projectPayments), plans: obj(pc.people), tba: obj(pc.tba), tomb: obj(kv.gc_tombstones), classRate: n2(obj(kv.gc_cert_plan).classRate) };
}
function runExists(runs, per){
  return runs.some(function(r){ return !/denied|void|deleted|cancel/i.test(s(r.status)) && !(r.auto === true && s(r.status) === 'draft' && s(r.id).indexOf('PRauto_') !== 0) &&
    ((s(r.from) === per.start && s(r.to) === per.end) || s(r.payDate).slice(0, 10) === per.payday); });
}
/* the Central day and minute of a moment */
function PR_DAY(iso){ const w = require('./autoclockout.js').wall(Date.parse(iso)); return { day: w.day, min: w.min }; }
/* patch PAYREL: from which day the clock is read (the whole first work week, for its overtime) and the work week of this period */
function clockWin(sc, per){ return per.old ? { from: per.start, clockFrom: '', to: per.end, weekStartDay: PR.dow(per.start), paid: [] } : PD.clockWindow(sc, per); }
/* patch PAYFULL: clock entries of somebody who is not on the payroll list → [{ name, days }] */
function notOnPayroll(L, from, to){
  const t0 = obj(L.tomb), slugUser = function(k){ return L.users.filter(function(u){ return u && s(u.email) && 'gc_timeclock_' + low(u.email).replace(/[^a-z0-9]/g, '_') === k; })[0]; };
  const all = X.punches(L.lists.map(function(q){ const u = q.key === 'timesheets' ? null : slugUser(q.key); return u && u.name ? q.list.map(function(e){ return Object.assign({}, e, { user: u.name }); }) : q.list; }), function(id){ return !!t0['timesheets:' + id]; });
  return X.strangers({ rows: all, profs: L.profiles, users: L.users, from: from, to: to, skip: function(u){ return PR.is1099(u); } });
}
/* build the draft for a period (pure over the loaded data) */
function buildDraft(L, per, iso){
  if (!per || !per.id || !per.start || !per.end) throw new Error('no pay period: ' + s(per && (per.needs || per.say)));   /* patch PAYREL */
  if (!per.old && s(per.payday) < PR.FIRST_PAY) per = Object.assign({}, per, { old: true, perYear: 26 });   /* a payday of the time before: every two weeks, its own work week */
  const sc = PR.sched(L.settings), ctx = { sc: sc, per: per, win: clockWin(sc, per), queue: arr(L.queue), users: L.users, lists: L.lists, data: L.data, pays: L.pays, plans: L.plans, tba: L.tba, paidLog: L.paidLog, payplan: D.payplan(),
    runs: L.runs, tomb: L.tomb, classRate: L.classRate, today: PR_DAY(iso).day, nowMin: PR_DAY(iso).min };
  const profs = L.profiles.filter(function(p){ return p && p.active !== false && low(p.payType) !== 'owner_draw' && !PR.is1099(p); });   /* PAYBIWEEKLY: every 1099 (a day-rate 1099 too) is a vendor — never on the W-2 draft / ADP file */
  const lines = profs.map(function(p){ return lineFor(p, ctx); }).filter(function(l){ return l.gross > 0 || l.flags.length; });
  /* patch PAYFULL: nobody's hours are left out without a word: people who left, and clock entries of somebody who is not on the payroll list */
  X.leavers(L.profiles, PR.is1099).forEach(function(p){ const l = lineFor(p, Object.assign({ left: true }, ctx)); if (l.gross > 0 || arr(l.needsOut).length || arr(l.openNow).length || l.hours + l.otHours > 0) lines.push(l); });
  const notOn = notOnPayroll(L, per.start, per.end);
  const id = 'PRsrv_' + per.payday;
  return { id: id, from: per.start, to: per.end, payDate: per.payday, frequency: per.old ? 'biweekly' : PR.FREQ, periodId: per.id, clockFrom: ctx.win.clockFrom || '', weekStartDay: ctx.win.weekStartDay, lines: lines, notOn: notOn, createdBy: WHO.name, createdAt: iso, auto: true, server: true, grossOnly: true, clockRule: 1,
    totals: { gross: r2(lines.reduce(function(t, l){ return t + l.gross; }, 0)), hours: r2(lines.reduce(function(t, l){ return t + l.hours + l.otHours; }, 0)) },
    autoNote: 'Made by the server ' + iso.slice(0, 16).replace('T', ' ') + ' UTC for the work weeks through ' + per.end + '. Gross pay and hours only — ADP figures taxes, deductions and net pay.',
    anchorNote: arr(per.flags).map(function(f){ return s(f.text || f); }).filter(Boolean).join(' ') };
}
function cardFor(draft, per){
  const flagged = draft.lines.filter(function(l){ return l.flags.length; }).length, notOn = arr(draft.notOn);
  return { id: 'appr_pay_draft_' + (per.old ? per.start : per.id), kind: 'pay_draft', title: ('💵 Payroll for ' + (PD.nice(per.payday)) + ' (' + per.start + ' → ' + per.end + ') — ' + draft.lines.length + ' people' + (flagged ? ' · ⚠ ' + flagged + ' to check' : '') + (notOn.length ? ' · ' + notOn.length + ' not on it' : '')).slice(0, 120),
    pid: '', channel: 'crm', to: '', subject: 'Payroll for ' + PD.nice(per.payday), priority: 'high', attachments: [],
    html: '<p>The payroll draft for <b>' + esc(per.start) + ' → ' + esc(per.end) + '</b>, pay date <b>' + esc(PD.nice(per.payday)) + '</b>: ' + draft.lines.length + ' people, ' + draft.totals.hours + ' hours.' +
      (flagged ? ' <b>' + flagged + '</b> line(s) have something to check.' : '') + '</p>' + (per.adpDay ? '<p>Approve it today. It goes to ADP by <b>' + esc(PD.nice(per.adpDay)) + ', 4 PM</b>.</p>' : '') + (s(draft.anchorNote) ? '<p>' + esc(draft.anchorNote) + '</p>' : '') + PW.weeksHtml(draft.weeks) + (per.adpDay ? '<p>The sub checks for this payday are on Payroll > Sub check run.</p>' : '') + (notOn.length ? '<p><b>Clocked hours, not on this payroll:</b> ' + notOn.map(function(x){ return esc(x.name) + ' (' + x.days + (x.days === 1 ? ' day)' : ' days)'); }).join(', ') + '. Set up the pay on Payroll > Employees; the hours then come with the next run.</p>' : '') + '<p>Open <b>💵 Payroll → 🏦 ADP hand-off → Server payroll drafts</b> to see every line and how it was figured (payroll staff only — no pay amounts are shown on this card).</p>' +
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
  if (!per) { const nx = PR.periodFor(sc, c.ymd); if (!opts.period) { let wk = null; try { wk = await PW.run(sc, c, iso); } catch (e) { wk = { skipped: 'the time clock could not be read, again in 15 minutes', why: s(e && e.message) }; } if (wk && wk.week) return wk; }   /* patch PAYWEEKLY */
    return { skipped: nx.needs || nx.say || 'not the approval day yet', next: nx.draftDay || nx.approveDay || '' }; }   /* patch PAYREL */
  const st = await D.store.get(STORE); st.drafts = obj(st.drafts);
  if (!st.oldClockOks && (!st.drafts[per.id] || !st.drafts[per.id].card)) { try { const k = await oldOks(iso); st.oldClockOks = { at: iso, n: k }; await D.store.put(STORE, st); } catch (e) { st.oldClockTries = (Number(st.oldClockTries) || 0) + 1; if (st.oldClockTries < 8) { await D.store.put(STORE, st); return { skipped: 'the time clock could not be read, again in 15 minutes', period: per.id }; } } }   /* after 2 hours the draft is made all the same; those days ask for a clock-out */
  if (st.drafts[per.id] && st.drafts[per.id].card) return { skipped: 'draft already made', period: per.id };
  let L; try { L = await load(); } catch (e) { return { skipped: 'the time clock could not be read, again in 15 minutes', period: per.id, why: s(e && e.message) }; }
  if (runExists(L.runs, per)) return { skipped: 'a run for ' + per.payday + ' is already there', period: per.id };
  const draft = buildDraft(L, per, iso); try { draft.weeks = await PW.ofPayroll(L, per, iso); } catch (e) { draft.weeks = []; }   /* patch PAYWEEKLY: a note, never in the way of the pay */
  if (!draft.lines.length) return { skipped: 'nobody has pay in ' + per.label };
  st.drafts[per.id] = { id: draft.id, period: per, run: draft, at: iso, card: '' };
  const keys = Object.keys(st.drafts).sort(); if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function(k){ st.drafts[k].archived = true; });   /* archived, never purged */
  await D.store.put(STORE, st);
  const card = cardFor(draft, per), ok = await D.card(card);
  if (ok) { st.drafts[per.id].card = card.id; await D.store.put(STORE, st); await PW.replaced(draft.weeks, iso); }
  return { ok: !!ok, period: per.id, lines: draft.lines.length, card: ok ? card.id : '' };
}
/* patch PAYEXACT: "5:00 PM is right" cards the office approved before that answer was kept on the time clock: put on the entries once */
async function oldOks(iso){
  const from = X.addDays(central(Date.parse(iso)).ymd, -45), list = (await D.cards()).filter(function(c){ const k = obj(obj(c.meta).clockout); return s(c.kind) === 'clockout_review' && s(c.status) === 'sent' && s(k.id) && s(k.out) && s(k.date) >= from; })
    .map(function(c){ const k = c.meta.clockout; return { id: s(k.id), out: s(k.out), by: s((arr(c.approvals).slice(-1)[0] || {}).by) || 'office' }; });
  return list.length ? D.clockOks(list, iso) : 0;
}
/* patch PAYEXACT: the draft card is approved hours after the draft was made. The clock is read again: the same → approved as it is; changed →
   the draft is made new, nothing is recorded, and the card says who changed (hours only, never an amount). */
async function recheck(item, now){
  const a = obj(obj(item.meta).apply), id = s(obj(a.data).draftId) || s(a.target), st = await D.store.get(STORE), key = Object.keys(obj(st.drafts)).filter(function(k){ return st.drafts[k] && st.drafts[k].id === id; })[0], d = key && st.drafts[key];
  if (!d || !d.run || d.applied) return null;
  const per = d.period, iso = new Date(now || D.now()).toISOString(), L = await load(); L.runs = L.runs.filter(function(r){ return s(r.id) !== id; });
  /* patch PAYREL: made for a payday that is over, or with another "Paid through": never approved by mistake */
  const P2 = per.old ? null : PR.periodFor(PR.sched(L.settings), per.payday); if (!P2 || P2.id !== per.id) return 'Not approved: this draft was made for other days. ' + (P2 && (P2.needs || P2.say) || 'The days already paid were changed since.') + ' Deny this card and make the payroll on Payroll > Run Payroll.';
  if (per.payday < central(Date.parse(iso)).ymd) return 'Not approved: the payday of this draft (' + PD.nice(per.payday) + ') is over. Deny this card and make the payroll on Payroll > Run Payroll.';
  const N = buildDraft(L, per, iso), was = {}, ch = []; try { N.weeks = await PW.ofPayroll(L, per, iso); } catch (e) { N.weeks = arr(d.run.weeks); } arr(d.run.lines).forEach(function(l){ was[s(l.empId)] = l; });
  const hrs = function(l){ return r2(n2(l && l.hours) + n2(l && l.otHours)); };
  N.lines.forEach(function(l){ const o = was[s(l.empId)]; delete was[s(l.empId)]; if (Math.abs(n2(l.gross) - n2(o && o.gross)) > 0.005 || Math.abs(hrs(l) - hrs(o)) > 0.005) ch.push(l.name + (hrs(l) !== hrs(o) ? ' ' + hrs(o).toFixed(2) + ' → ' + hrs(l).toFixed(2) + ' hours' : ' (pay changed)')); });
  Object.keys(was).forEach(function(k){ if (n2(was[k].gross) > 0 || hrs(was[k])) ch.push(was[k].name + ' ' + hrs(was[k]).toFixed(2) + ' → 0.00 hours'); });
  const two = PR.twice(N, L.runs); if (two.length) return PR.twiceText(two);   /* patch PAYREL: already approved by hand */
  const wait = L.runs.filter(function(r){ return low(r.status) === 'pending' && s(r.payDate).slice(0, 10) === per.payday && arr(r.lines).some(function(x){ return low(x.status) !== 'denied' && n2(x.gross) > 0 && N.lines.some(function(y){ return n2(y.gross) > 0 && low(y.name) === low(x.name); }); }); })[0];
  if (wait) return 'Not approved: a payroll made by hand for ' + PD.nice(per.payday) + ' is waiting too (Payroll > Approvals). Keep one: deny that one, then approve this card; or approve that one and deny this card.';
  if (!ch.length) return null;
  N.history = arr(d.run.history).concat([{ at: iso, by: WHO.name, action: 'made new before approval', note: ch.join(', ').slice(0, 600) }]);
  st.drafts[key] = Object.assign({}, d, { run: N, at: iso, remade: (n2(d.remade) || 0) + 1 }); await D.store.put(STORE, st);
  const c = cardFor(N, per); try { await D.recard(s(item.id), function(x){ x.title = c.title; x.html = c.html; x.text = c.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); return true; }); } catch (e) {}
  return 'Not approved yet: the time clock changed after this draft was made. ' + ch.slice(0, 6).join(', ') + (ch.length > 6 ? ' and ' + (ch.length - 6) + ' more' : '') + '. The draft has the new hours now. Look at it, then approve.';
}
/* patch PAYFULL: a day-rate worker with days on the clock would get nothing on this run: Run Payroll counts the days */
async function notReady(item){
  const a = obj(obj(item.meta).apply), id = s(obj(a.data).draftId) || s(a.target), st = await D.store.get(STORE), d = Object.keys(obj(st.drafts)).map(function(k){ return st.drafts[k]; }).filter(function(x){ return x && x.id === id; })[0];
  const l = arr(d && d.run && d.run.lines).filter(function(x){ return x.notFigured && !(n2(x.gross) > 0); }); if (!l.length || d.applied) return '';
  return 'Not approved: ' + l.map(function(x){ return x.name; }).join(', ') + (l.length === 1 ? ' is' : ' are') + ' paid by the day, and this draft has no days. Make this payroll on Payroll > Run Payroll, it counts the days for everyone. This card can then be denied.';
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
  if (k === 'pay_draft') {
    let why = ''; try { why = await recheck(item, now); } catch (e) { return { ok: false, error: 'The time clock could not be read just now, so nothing was approved. Approve it again in a minute.' }; }
    if (why) return { ok: false, error: why };
    try { why = await notReady(item); } catch (e) { why = ''; } if (why) return { ok: false, error: why };   /* patch PAYFULL */
    return require('./srvapply.js').onApproved(item, now);
  }
  if (k === 'pay_week') return PW.onApproved(item, now);   /* patch PAYWEEKLY */
  if (k === 'clockout_review') {
    /* patch PAYEXACT: "5:00 PM is right" is written on the time-clock entry, so its hours count */
    const c = obj(obj(item.meta).clockout);
    if (s(c.id) && s(c.out)) { try { await D.clockOk(s(c.id), s(c.out), s((arr(item.approvals).slice(-1)[0] || {}).by) || 'office', new Date(now || D.now()).toISOString()); } catch (e) { return { ok: false, error: 'The time clock could not be saved just now. Approve it again in a minute.' }; } }
    return { ok: true, applied: 'reviewed', sent: false, note: s(c.out) ? 'The clock-out is confirmed and counts for payroll.' : 'Clock-out reviewed — set the time in 🕐 Timesheets if it was not entered yet.' };
  }
  return { ok: false, error: 'Nothing to do for this card.' };
}
module.exports = { notOnPayroll, notReady, recheck, oldOks, run, drafts, markApplied, buildDraft, lineFor, cardFor, clockoutCard, clockoutReview, onApproved, entriesFor, structureJobs, jobOf, load, STORE, WHO, D };
