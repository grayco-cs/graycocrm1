/* netlify/functions/_lib/estkickoff.js — patch ESTREVIEW (owner decision 3, 12/13): a customer SIGNS an estimate / contract in the
   portal → three DRAFT cards on ✅ Approvals, each for the job's PM. Nothing is sent and nothing is scheduled until a person approves.

     (a) 🧾 Deposit invoice draft — kind draw_draft (the existing server-job card): approve → the CRM page makes the DRAFT invoice
         (srvapply create_invoice, id INV_DEP_<job>) and puts it through the normal invoice approval (gc_invoice_approvals) — the
         customer gets nothing until that approval too. Amount: the job's own deposit (its proposal draw plan's first "at signing"
         row), else its draw schedule's first share × the contract (or the signed amount). None of those → the card says
         "enter value" and the draft is made with no amount — never a made-up number.
     (b) 👋 Welcome note — kind welcome (the existing customer welcome e-mail with the portal link): approve → the usual send path
         (pause.js: data-entry mode, 🔕, go-live guard, quiet hours).
     (c) 🗓 Draft schedule — kind record_fix with op sched_from_template: approve → the CRM page builds the schedule from the job
         type's schedule template (the CRM's own template picker first, else estshape.schedTplFor) and adds the tasks.
   Data-entry mode: the cards are still made (owner: "cards still made; nothing leaves"); an approved welcome is held by pause.js and
   a card made in data-entry mode is never e-mailed after go-live (GOLIVE2) — the deposit and schedule cards change CRM records only.
   Every card has a fixed id per job: signing twice never makes a second set. All three carry meta.neverAuto (the Feb 1 24-hour rule
   never takes them). Switch: ⚡ Automations "sign_kickoff_cards" (default ON). History / record-only jobs never get cards.
   Tests swap _D. */
'use strict';
const ES = require('./estshape.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymd(ms){ return new Date(ms - 6 * 3600e3).toISOString().slice(0, 10); }
function addDays(day, n){ const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const WHO = 'automation@grayco-cs.com';

const _D = {
  now: function(){ return Date.now(); },
  core: function(){ return require('../portal.js')._core; },
  on: async function(){ try { return await require('./automations.js').isOn('sign_kickoff_cards'); } catch (e) { return true; } },
  paused: async function(){ try { return await require('./pause.js').isPaused(); } catch (e) { return false; } },
  queue: async function(item){ return _D.core().queueApproval(item); },
  pmOf: function(data, p){ try { return _D.core().pmOf(data, p); } catch (e) { return null; } }
};

/* the deposit: the job's own numbers only */
function depositOf(p, r){
  const dp = p && p.drawPlan && typeof p.drawPlan === 'object' ? p.drawPlan : null;
  const rows = dp ? arr(dp.rows).length ? arr(dp.rows) : arr(dp.draws) : [];
  let first = rows.find(function(d){ return /^(signing|ncdep|mitstart)$/.test(s(d.ms)); });
  /* patch SIGNPLAN: a schedule kept as rows (the page's _lib/payterms.js) says when / type / value — its amount comes from the signed total */
  if (!first && rows.some(function(d){ return s(d.when); })) {
    const c = require('./payterms.js').calc(rows, num(r && r.amount) || num(p && p.contract) || num(dp.total)), f = c.rows.find(function(d){ return d.when === 'signing'; });
    if (f) first = { id: f.id, ms: 'signing', amount: f.need || !c.ok || !(num(f.amount) > 0) ? null : f.amount, label: (f.lab && s(f.name)) || 'Deposit' };
  }
  if (first && num(first.amount) > 0) return { amount: r2(first.amount), how: s(first.label) || 'Deposit (the proposal’s payment schedule)', drawIds: [s(first.id)].filter(Boolean) };
  if (first && first.amount == null && s(first.ms) === 'signing') return { amount: null, how: s(first.label) || 'Deposit — amount from the claim', drawIds: [s(first.id)].filter(Boolean) };
  const base = num(p && p.contract) || num(p && p.contractAmount) || num(r && r.amount);
  const raw = String((p && p.drawSchedule) || '').split('/').map(function(x){ return parseFloat(String(x).replace('%', '').trim()); }).filter(function(n){ return !isNaN(n) && n > 0; });
  const sum = raw.reduce(function(a, b){ return a + b; }, 0);
  if (base > 0 && raw.length > 1 && Math.abs(sum - 100) < 0.51) return { amount: r2(base * raw[0] / 100), how: 'Draw 1 (' + raw[0] + '%) of ' + money(base), drawIds: [] };
  return { amount: null, how: 'No deposit on the job’s payment schedule — enter value', drawIds: [] };
}
/* patch SIGNPLAN: the payment schedule of the paper just signed — the job's own when a person set one there (the page puts the same one on the job) */
function withSignedPlan(data, p, r){
  const e = s(r && r.refId) ? arr(data && data.estimates).find(function(x){ return s(x.id) === s(r.refId); }) : null, dp = e && e.drawPlan && typeof e.drawPlan === 'object' ? e.drawPlan : null;
  if (!dp || !arr(dp.rows).length) return p;
  const own = p.drawPlan, sch = s(p.drawSchedule);
  if ((own && (own._jobFe || s(own.from) === s(e.id))) || (sch && !/^(50\/50|10\/40\/40\/10)$/.test(sch) /* the CRM's own starting values, as on the page */) || (p.billing && p.billing.setAt)) return p;
  return Object.assign({}, p, { drawPlan: Object.assign({}, dp, { from: s(e.id) }) });
}
function cardHtml(lines){ return '<p>' + lines.map(esc).join('<br>') + '</p>'; }
function welcomeHtml(p, pm){
  const first = s(p.client || p.customer).split(/[\s,&]+/)[0] || 'there';
  return '<p>Hi ' + esc(first) + ',</p><p>Thank you for choosing GrayCo — your signed proposal for <b>' + esc(s(p.name) || 'your project') + '</b> is in, and your project is on our list.</p>' +
    '<p><b>Your project page</b> — your documents, schedule, photos and payments, any time: <a href="{{PORTAL_LINK}}">open my GrayCo Portal</a>.</p>' +
    (pm && pm.name ? '<p>Your project manager is <b>' + esc(pm.name) + '</b>' + (pm.phone ? ' — call or text ' + esc(pm.phone) : '') + ' with anything at all.</p>' : '') +
    '<p style="font-size:13px;color:#55626F">Questions or scheduling: office (901) 585-0944. Payments and billing: billing@grayco-cs.com.</p>';
}
function historyJob(p){ return !!(p && (p.importedHistory === true || p.noSend === true || p.historyOnly === true || p.noAutomations === true || p.deleted === true)); }

/* data: the CRM records (projects, users …); p: the job; r: the signed request; at: ISO time of the signature */
async function onSigned(o){
  o = o || {};
  const data = o.data || {}, p = o.p, r = o.r || {}, at = s(o.at) || new Date(_D.now()).toISOString();
  if (!p || !s(p.id)) return { ok: false, why: 'no job' };
  if (!/^(estimate|contract)$/.test(s(r.kind))) return { ok: true, skipped: 'not an estimate / contract' };
  if (historyJob(p)) return { ok: true, skipped: 'history / record-only job' };
  if (!(await _D.on())) return { ok: true, skipped: 'switch off' };
  const paused = await _D.paused();
  const pid = s(p.id), pm = _D.pmOf(data, p), type = ES.keyOf(p.jobType || p.type) || ES.typeOfRec(p) || 'Residential';
  const day = ymd(Date.parse(at) || _D.now()), job = s(p.name) || 'the job', po = s(p.autoPO || p.po);
  const dem = paused ? ['⏸ Data-entry mode is on: approving records it — nothing leaves the CRM until data-entry mode ends.'] : [];
  const base = { pid: pid, jobName: job, pm: pm, attachments: [], priority: 'normal' };
  const meta0 = { by: WHO, server: true, kickoff: true, neverAuto: true, sourceAt: at, sigRef: s(r.id), jobType: type };
  const out = { ok: true, cards: [] };

  /* (a) the deposit invoice draft */
  const dep = depositOf(withSignedPlan(data, p, r), r), invId = 'INV_DEP_' + pid;
  const inv = { id: invId, pid: pid, type: 'client', drawType: dep.drawIds.length ? 'Draw plan' : 'Deposit', drawIds: dep.drawIds.length ? dep.drawIds : undefined,
    client: s(p.client), customer: s(p.client), po: po, autoPO: po, project: job, desc: 'Deposit — ' + job + (dep.amount == null ? ' (enter amount)' : ''), amt: dep.amount,
    date: day, due: addDays(day, 7), status: 'draft', createdBy: 'signature kickoff (approved card)', created: day, createdAt: at, needsAmount: dep.amount == null || undefined };
  if (await _D.queue(Object.assign({}, base, { id: 'appr_kick_dep_' + pid, kind: 'draw_draft', title: ('🧾 Deposit invoice draft — ' + job).slice(0, 120), channel: 'crm', to: '',
    subject: ('Deposit invoice draft — ' + job).slice(0, 200),
    html: cardHtml(['The customer signed — ' + job + (po ? ' (PO ' + po + ')' : '') + '.', 'Deposit: ' + (dep.amount == null ? 'enter value' : money(dep.amount)) + ' — ' + dep.how + '.'].concat(dem)) +
      '<p style="color:#55626F">' + require('./invsend.js').cardSay(dep.amount) + '</p>',
    meta: Object.assign({}, meta0, { risk: 'medium', amount: dep.amount, apply: { op: 'create_invoice', target: invId, pid: pid, data: { invoice: inv } } }) }))) out.cards.push('deposit');

  /* (b) the welcome note (customer e-mail, waits for the PM) */
  const to = s(p.clientEmail || p.customerEmail || p.email);
  if (await _D.queue(Object.assign({}, base, { id: 'appr_kick_welcome_' + pid, kind: 'welcome', title: ('👋 Welcome note — ' + job + (to ? '' : ' (add the customer’s e-mail)')).slice(0, 120), channel: 'email', to: to,
    subject: ('Welcome to GrayCo — ' + job).slice(0, 200), html: welcomeHtml(p, pm),
    meta: Object.assign({}, meta0, { risk: 'medium', note: ['Drafted when the customer signed. Approve → it is e-mailed to the customer.'].concat(dem).join(' ') }) }))) out.cards.push('welcome');

  /* (c) the draft schedule from the job type's schedule template */
  const tpl = ES.schedTplFor(type, { total: num(p.contract) || num(r.amount), insurance: p.isInsurance === true || type === 'Insurance' });
  if (await _D.queue(Object.assign({}, base, { id: 'appr_kick_sched_' + pid, kind: 'record_fix', title: ('🗓 Draft schedule — ' + job).slice(0, 120), channel: 'crm', to: '',
    subject: ('Draft schedule — ' + job).slice(0, 200),
    html: cardHtml(['The customer signed — ' + job + '.', 'Job type: ' + type + ' → schedule template “' + (tpl || 'the CRM’s pick') + '” (the CRM’s own template picker wins when the job names a better fit, e.g. water damage).', 'Start: the job’s start date, else the day it is approved.'].concat(dem)) +
      '<p style="color:#55626F">Approve → the CRM puts the template’s tasks on the job’s schedule. Nothing is scheduled before that, and nothing is sent.</p>',
    meta: Object.assign({}, meta0, { risk: 'medium', apply: { op: 'sched_from_template', target: pid, pid: pid, data: { pid: pid, tpl: tpl, jobType: type, start: /^\d{4}-\d{2}-\d{2}/.test(s(p.startDate)) ? s(p.startDate).slice(0, 10) : '' } } }) }))) out.cards.push('schedule');
  out.paused = paused;
  return out;
}
module.exports = { _D, onSigned, depositOf, withSignedPlan, welcomeHtml };
