// netlify/functions/x10-scheduled.js — patch X10, every 2 minutes (netlify.toml):
//   · 📟 on-call pages nobody accepted in time → the next person on the rotation → every admin
//   · 💬 customer portal messages → the PM's coded text (patch PORTALTEXT, _lib/portaltext.js): bundled ~2 min, held for quiet hours
//   · once a day (7 AM Central): 🚚 vehicle reminders (oil / service, registration, insurance) → the driver + the
//     office To-Do; 🔐 access codes of jobs that closed are wiped
//   · the 1st of the month (8 AM Central): 💵 a statement for every customer with an open balance → ✅ Approvals
//     (PM, then an admin; it goes from billing@ once approved), balances over 60 days → an Office To-Do to call;
//     📊 each person's own "My data" statement by e-mail
//   · ⏱ after 5 PM Central: hourly staff still clocked in with no CRM activity for 30 min → clocked out at their last
//     activity, marked "auto clock-out (left after 5 PM)" (patch STAYIN, _lib/autoclockout.js); a To-Do of their own next morning
// X10_OFF=1 stops all of it.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const X = require('./_lib/x10.js');
const OC = require('./_lib/oncall.js');
function L(){ return require('./bid-inbox.js')._lib; }
function C(){ return require('./portal.js')._core; }
const MARKS = 'gc_x10_marks';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : (v && Array.isArray(v.list) ? v.list : []); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return '$' + X.r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function now(){ return typeof exports._now === 'function' ? exports._now() : Date.now(); }
function nowIso(){ return new Date(now()).toISOString(); }

/* run a task at most once per key (a day, a month) — claimed first, so two runs never both do it */
async function once(key, fn){
  let mine = false;
  await L().kvCas(MARKS, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; if (v[key]) return undefined; v[key] = nowIso();
    Object.keys(v).forEach(function(k){ if (Date.parse(v[k]) < now() - 400 * 864e5) delete v[k]; }); mine = true; return v; });
  if (!mine) return { skipped: true };
  return fn();
}
async function marked(key){ const v = await L().kvGet(MARKS); return !!(v && typeof v === 'object' && v[key]); }
/* the daily / monthly job: marked only once the people and the jobs really came back (a busy database = the next run does it). When it stops half
   way it is tried again after 10 minutes, at most 5 times; every mail and card inside has its own mark or id, so nothing goes twice. */
async function onceWith(key, getData, fn){
  if (await marked(key)) return { skipped: true };
  const d = await getData(); if (!d || !arr(d.users).length || !arr(d.projects).length) return { waiting: 'the people / jobs list did not load' };
  const v = (await L().kvGet(MARKS)) || {}; let n = 0; while (v[key + ':try' + (n + 1)]) n++;
  if (n && now() - Date.parse(v[key + ':try' + n]) < 10 * 60e3) return { waiting: 'tried again soon' };
  let bad = '', out = null;
  const r = await once(key, async function(){ try { out = await fn(d); } catch (e) { bad = s(e && e.message) || 'stopped'; } if (out && out.failed) bad = out.failed + ' mail(s) did not go'; return true; });
  if (r && r.skipped) return r;
  if (bad && n < 4) await L().kvCas(MARKS, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; delete v[key]; v[key + ':try' + (n + 1)] = nowIso(); return v; });
  if (bad && !out) throw new Error(bad);
  return out;
}
async function unmark(keys){ try { await L().kvCas(MARKS, function(v){ v = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; let n = 0; keys.forEach(function(k){ if (v[k]) { delete v[k]; n++; } }); return n ? v : undefined; }); } catch (e) {} }
async function mail(to, subject, html, hint){
  const key = s(process.env.RESEND_API_KEY); if (!key || !to.length) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'GrayCo CRM <noreply@grayco-cs.com>', to: to, subject: require('./_lib/mailtag.js').tag(subject, to, hint), html: html, headers: { 'X-GrayCo-CRM': 'x10' } }) });
    return r.ok;
  } catch (e) { return false; }
}
function box(title, body){ return '<div style="font:14px Arial;color:#1b1640;max-width:620px"><div style="background:#241968;color:#fff;padding:14px 18px;font-weight:700">' + esc(title) + '</div><div style="padding:8px 18px">' + body + '</div></div>'; }

/* ── 🚚 vehicles ── */
function step(left){ return left == null ? 'wk' + Math.floor(now() / 6048e5) : left <= -7 ? 'w' + Math.floor(-left / 7) : left < 1 ? '0' : left <= 1 ? '1' : left <= 7 ? '7' : left <= 14 ? '14' : '30'; }
async function fleetDaily(data){
  const v = arr(await L().kvGet('gc_x10_fleet')), today = X.wall(now()).day;
  let n = 0;
  for (const x of v) {
    const due = X.vehicleDue(x, today); if (!due.length) continue;
    const label = due.map(function(d){ return d.label; }).join(' · ');
    try { await C().officeTodo('x10_fleet_' + x.id + '_' + due.map(function(d){ return d.k; }).join('') + '_' + today.slice(0, 7), '🚚 ' + (x.name || 'Vehicle') + ': ' + label, 'Driver: ' + (x.driverName || x.driver || 'not assigned') + '. Mark it done in Admin → 🚚 Vehicles & gas.'); } catch (e) {}
    if (!X.okEmail(x.driver)) { n++; continue; }
    /* the driver's e-mail: at 30, 14, 7 and 1 days, on the day, then once a week while it is overdue — not every morning. A new date starts again. */
    const say = [], keys = [];
    for (const d of due.filter(function(d){ return d.over || d.k !== 'oil'; })) { const k = 'fleet:' + low(x.driver) + ':' + s(x.id) + ':' + d.k + ':' + s(d.at) + ':' + step(d.left);
      if (!(await once(k, function(){ return true; })).skipped) { say.push(d.label); keys.push(k); } }
    if (say.length && !(await mail([low(x.driver)], '🚚 ' + (x.name || 'Your vehicle') + ': ' + say.join(' · '), box('Your company vehicle', '<p><b>' + esc(x.name) + '</b>' + (x.plate ? ' · ' + esc(x.plate) : '') + '</p><p>' + esc(say.join(' · ')) + '</p><p>Log it in the CRM (My Profile → 📊 My data → 🚚) once it is done.</p>'), 'area:Fleet'))) await unmark(keys);   /* it did not go: tomorrow again */
    n++;
  }
  return n;
}
/* ── 🔐 codes of closed jobs are wiped ── */
/* patch AUTOPANEL: how many jobs' codes the wipe would clear (for "held: would have done N"), read only */
async function codesWipeCount(data){
  if (!data || !Array.isArray(data.projects) || !data.projects.length) return 0;
  try { const v = await L().kvGet('gc_x10_codes'); const l = Array.isArray(v) ? v : [];
    const gone = l.filter(function(r){ const p = C().findProject(data, r.pid); return !p || X.jobClosed(p); });
    return { n: gone.length, sample: gone.slice(0, 3).map(function(r){ return s(r.pid); }) }; } catch (e) { return null; }
}
async function codesWipe(data){
  let wiped = 0;
  /* patch AUTOFIX-CODES: fail safe — when the job list did not load (a chunk read failed, Supabase hiccup) every job looks
     "gone", and every customer's door / gate / lockbox code would be wiped. Wipe nothing unless the job list is there. */
  if (!data || !Array.isArray(data.projects) || !data.projects.length) return 0;
  await L().kvCas('gc_x10_codes', function(v){ const l = Array.isArray(v) ? v : []; const keep = l.filter(function(r){ const p = C().findProject(data, r.pid); const gone = !p || X.jobClosed(p); if (gone) wiped++; return !gone; }); return wiped ? keep : undefined; });
  return wiped;
}
/* ── 💵 monthly statements ── */
function statementHtml(g, today){
  const rows = g.lines.map(function(l){ return '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">' + esc(l.date) + '</td><td style="padding:6px 8px;border-bottom:1px solid #eee">' + esc(l.number) + (l.job ? '<br><span style="color:#666;font-size:12px">' + esc(l.job) + '</span>' : '') + '</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">' + usd(l.amount) + '</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">' + usd(l.paid) + '</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:700">' + usd(l.balance) + '</td></tr>'; }).join('');
  return '<p>Hi ' + esc(require('./_lib/greetname.js').hi(s(g.name))) + ',</p><p>Here is your GrayCo statement as of ' + esc(today) + '. Thank you for choosing GrayCo!</p>' +
    '<table style="width:100%;border-collapse:collapse;font:14px Arial"><tr style="background:#f4f1e8"><th style="text-align:left;padding:6px 8px">Date</th><th style="text-align:left;padding:6px 8px">Invoice</th><th style="text-align:right;padding:6px 8px">Amount</th><th style="text-align:right;padding:6px 8px">Paid</th><th style="text-align:right;padding:6px 8px">Balance</th></tr>' + rows +
    '<tr><td colspan="4" style="padding:8px;text-align:right;font-weight:700">Balance due</td><td style="padding:8px;text-align:right;font-weight:800">' + usd(g.balance) + '</td></tr></table>' +
    '<p style="text-align:center;margin:22px 0"><a href="' + C().LINK_PH + '" style="background:#D4A017;color:#0F1D2F;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:10px;display:inline-block">See my invoices &amp; pay</a></p>' +
    '<p style="font-size:13px;color:#55626F">Already paid? Thank you — payments can take a few days to show. Questions? Call GrayCo at 901-585-0944.</p>';
}
async function statementsMonthly(data){
  try { data = await require('./_lib/invhold.js').forCustomer(data); } catch (e) {}   /* patch ACCTANS */
  const today = X.wall(now()).day, invs = arr(data.invs).concat(arr(data.invoices)).filter(C().isCustomerInvoice).filter(function(r){ return !(r && (r.importedHistory === true || r.noSend === true || r.historyOnly === true)); });   /* patch LCLEAN: history is never on a statement */
  const seen = {}, rows = [];
  invs.forEach(function(r){ const id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1;
    const pid = s(r.pid || r.projectId || r.jobId || r.project_id), p = C().findProject(data, pid); if (!p || p.deleted === true) return;
    try { if (require('./_lib/invlink.js').notCounted(r, p)) return; } catch (e) {}   /* INVLINK: a past job's customer invoices are the QuickBooks ones only (no statement from a CRM draw) */
    const bal = C().invBalance(r); if (!(bal > 0.01)) return;
    /* patch GOLIVE2: a balance on an invoice made before the go-live cutoff is never on an e-mailed statement (monthly_statements is OFF from go-live too) */
    { const GL = require('./_lib/golive.js'); if (GL.isOld(GL.earliest(r.createdAt, r.created, r.savedAt, r.date || r.invoiceDate), now())) return; }
    let jn = s(p.name); try { jn = C().scrub({ n: jn }, C().insWords(data, p)).n.replace(/your insurance company\s*claim/i, '').trim().replace(/\s*[\u2014\-\u2013]\s*(claim)?\s*$/i, '').trim(); } catch (e) {}   /* patch BIDSITE3 G: the customer's own carrier stays; another carrier / a TPA / an adjusting company does not */
    rows.push({ pid: pid, job: jn, email: s(p.clientEmail || p.customerEmail || p.email) || require('./_lib/apmail.js').firstTo(data, p, '') /* patch APEMAILS */, name: s(p.client || p.clientName || p.customer), number: C().invNumber(r), date: s(r.date || r.sentDate || r.created).slice(0, 10) || today, amount: C().invAmount(r), paid: C().invAmount(r) - bal, balance: bal }); });
  const groups = X.statements(rows, today);
  let queued = 0, calls = 0;
  for (const g of groups) {
    const p = C().findProject(data, g.lastPid), pm = C().pmOf(data, p);
    if (g.email) {
      const ok = await C().queueApproval({ id: 'appr_stmt_' + today.slice(0, 7) + '_' + g.key.replace(/[^a-z0-9@._-]/gi, '').slice(0, 60), kind: 'invoice_statement', title: 'Monthly statement ' + usd(g.balance) + ' to ' + (g.name || g.email), pid: g.lastPid, jobName: s(p && p.name), pm: pm, to: g.email,
        subject: 'Your GrayCo statement — ' + today.slice(0, 7), html: statementHtml(g, today), meta: { statement: true, balance: g.balance, over60: g.over60, lines: g.lines.length } });
      if (ok) queued++;
    }
    if (g.over60 > 0.01 || !g.email) {
      try { await C().officeTodo('x10_call_' + today.slice(0, 7) + '_' + g.key.slice(0, 60), '📞 Call ' + (g.name || 'the customer') + ' — ' + usd(g.over60 || g.balance) + (g.over60 ? ' over 60 days' : ' open (no e-mail on file)'),
        g.lines.map(function(l){ return l.number + ' ' + l.date + ' ' + usd(l.balance) + ' (' + l.age + ' days)'; }).join(' · ') + (pm ? ' · PM ' + pm.name : '')); calls++; } catch (e) {}
    }
  }
  return { customers: groups.length, queued: queued, calls: calls };
}
/* ── 📊 each person's own monthly statement ── */
async function myDataMonthly(data, rep){
  const last = new Date(now() - 5 * 864e5).toISOString().slice(0, 7);   /* the month that just ended */
  const snaps = (await L().kvGet('gc_x10_mydata')) || {};
  const people = arr(data.users).filter(function(u){ return u && u.active !== false && X.okEmail(u.email) && /pm|project|apm|assistant|super|estimat|field/i.test(s(u.role) + ' ' + s(u.profile) + ' ' + s(u.title)); });
  let sent = 0;
  for (const u of people) {
    const n = X.personNumbers(u.email, u.name, data, last, { invoices: function(d){ return arr(d.invs).concat(arr(d.invoices)).filter(C().isCustomerInvoice); }, invAmount: C().invAmount, invBalance: C().invBalance });
    const sn = snaps[low(u.email)];
    const html = box('Your GrayCo numbers — ' + last, '<p>Hi ' + esc(s(u.name).split(/\s+/)[0]) + ', here are your own numbers (only you and the admins see these).</p><table style="font:14px Arial">' +
      [['Open jobs', n.openJobs], ['Billed in ' + last, usd(n.billedMonth)], ['Collected in ' + last, usd(n.collectedMonth)], ['Billed, all your jobs', usd(n.billed)], ['Collected, all your jobs', usd(n.collected)], ['Leads', n.leads], ['Close rate', n.closeRate == null ? '—' : n.closeRate + '%']]
        .map(function(r){ return '<tr><td style="padding:3px 12px 3px 0;color:#555">' + esc(r[0]) + '</td><td style="font-weight:700">' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>' +
      (sn ? '<p><b>Commission</b> (as of ' + esc(s(sn.at).slice(0, 10)) + '): earned ' + usd(sn.expected) + ' · paid ' + usd(sn.paid) + ' · pending ' + usd(sn.pending) + '</p>' : '') +
      '<p><a href="' + esc((process.env.CRM_URL || 'https://crm.grayco-cs.com').replace(/\/$/, '')) + '/#myprofile">Open 📊 My data in the CRM</a> for every job.</p>');
    const mk = 'mydata:' + last + ':' + low(u.email); if ((await once(mk, function(){ return true; })).skipped) continue;   /* one each, also when the job runs again */
    if (await mail([low(u.email)], '📊 Your GrayCo numbers — ' + last, html, 'area:Reports')) sent++; else { if (rep) rep.failed++; await unmark([mk]); }
  }
  return sent;
}

/* ── ⏱ auto clock-out (patch STAYIN, _lib/autoclockout.js) ── */
function autoClockOut(){
  const AUTO = require('./_lib/automations.js');
  return require('./_lib/autoclockout.js').make({ now: now, sb: L().sb, logGet: L().kvGet, logCas: L().kvCas,
    card: function(rec){ return require('./_lib/payreview-srv.js').clockoutReview(rec); },   /* patch PAYREVIEW: the office's ⏱ Check clock-out card */
    isOn: function(){ return AUTO.isOn('auto_clockout'); }, held: function(n, sample){ return AUTO.held('auto_clockout', n, sample); },
    todo: function(task){ const has = function(l){ return l.some(function(x){ return x && s(x.id) === task.id; }); };
      return C().kvListUpdate('gc_office_tasks', function(l){ return has(l) ? null : { list: l.concat([task]), check: has }; }); } }).run();
}

async function run(){
  if (s(process.env.X10_OFF) === '1') return { off: true };
  const out = {};
  const AUTO = require('./_lib/automations.js');   /* patch AUTOPANEL: each part has its ⚡ Automations switch */
  let data = null; const getData = async function(){ if (!data) data = await C().crmData(true); return data; };
  try {
    const pages = await OC.make({ env: function(k){ return s(process.env[k]); }, kvGet: L().kvGet, kvCas: L().kvCas, now: exports._now }).pages();
    const open = pages.filter(function(p){ return !p.acceptedAt && !p.adminsAt; });
    if (open.length && !(await AUTO.isOn('oncall_paging'))) out.oncall = await AUTO.held('oncall_paging', open.length, []);   /* patch AUTOPANEL: safety switch (default ON) */
    else if (open.length) {
      const d = await getData();
      out.oncall = await OC.make({ env: function(k){ return s(process.env[k]); }, kvGet: L().kvGet, kvCas: L().kvCas, now: exports._now, push: function(to, p){ return C().pushTo(to, p); } }).escalate(C().adminEmails(d), C().officeEmails(d));   /* OWNWEEK: the office first, the Owners last */
    }
  } catch (e) { out.oncallError = s(e && e.message); }
  /* patch EMERGCALL: an emergency nobody acknowledged in 15 min → the CRM phones on call, then the 📞 Call order */
  try { out.emergcall = (await AUTO.gate('emergency_line')) || await require('./missed-call.js')._test.EC().tick(); } catch (e) { out.emergcallError = s(e && e.message); }
  /* PMTEXTONLY (owner 12/18): the emergency chain of command — text, 2 min, 2 calls a person (VETTED emergencies only; bid-inbox emergTick2 is idle otherwise) */
  try { out.emergChain = (await AUTO.gate('emergency_line')) || await require('./bid-inbox.js')._lib.emergTick2(); } catch (e) { out.emergChainError = s(e && e.message); }
  /* patch PORTALTEXT: customer portal messages → the PM's coded text (~2-minute bundle; held for the quiet hours, out after 7 AM) */
  try { out.portalText = await require('./_lib/portaltext.js').flush(); } catch (e) { out.portalTextError = s(e && e.message); }
  /* patch STAYIN (owner 12/9): an hourly person still clocked in after 5 PM Central with no CRM activity for N minutes
     (Payroll → Settings, default 30) is clocked out at their last activity, marked "auto clock-out (left after 5 PM)";
     a To-Do of their own the next morning. Nothing is texted or e-mailed. ⚡ switch: auto_clockout. */
  try { out.autoClockOut = await autoClockOut(); } catch (e) { out.autoClockOutError = s(e && e.message); }
  const w = X.wall(now());
  if (w.hm >= '07:00') {
    try { out.daily = await onceWith('daily:' + w.day, getData, async function(d){ return { fleet: (await AUTO.gate('x10_vehicle')) || await fleetDaily(d), codesWiped: (await AUTO.gate('x10_code_wipe', function(){ return codesWipeCount(d); })) || await codesWipe(d) }; }); } catch (e) { out.dailyError = s(e && e.message); }
  }
  if (w.day.slice(8) === '01' && w.hm >= '08:00') {
    try { out.monthly = await onceWith('monthly:' + w.day.slice(0, 7), getData, async function(d){ const st = (await AUTO.gate('monthly_statements')) || await statementsMonthly(d), my = { failed: 0 }; const n = (await AUTO.gate('x10_mydata')) || await myDataMonthly(d, my); return { statements: st, mydata: n, failed: my.failed || undefined }; }); } catch (e) { out.monthlyError = s(e && e.message); }
  }
  return out;
}
exports.handler = async function(){ const r = await run(); return { statusCode: 200, body: JSON.stringify(r) }; };
exports._test = { run: run, autoClockOut: autoClockOut, statementsMonthly: statementsMonthly, fleetDaily: fleetDaily, codesWipe: codesWipe, myDataMonthly: myDataMonthly, statementHtml: statementHtml };
/* patch LOGOALL (owner 10/23: "should have our logo on it"): every customer / sub / GC e-mail this file sends
   straight to Resend gets the GrayCo shell (centered logo, office line, licenses). Internal @grayco-cs.com mail is untouched. */
try { require('./_lib/brand.js').installResend(); } catch (e) {}
