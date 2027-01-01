/* ============================================================================
   GrayCo — BILLING METHODS, server half (patch BILLMETHODS, owner 12/14).   netlify/functions/_lib/billmethods.js
   The rules are /billmethods-core.js (the same file the CRM page and the portal use).

   1. SUGGESTED BILLING SETUP (suggest): when a contract / document is read and it STATES billing requirements (AIA-style pay app,
      schedule of values, retainage %, a draw schedule, a deposit, payment terms, a billing cut-off day), ONE card goes on ✅ Approvals
      (kind record_fix — always a person, never auto-approved): "💳 Suggested billing setup — <job>" with each finding and the words it
      came from. Tagged MANDATORY only when the document itself says required / shall / must. Approved → the CRM page applies it to the
      job (srvapply op set_billing; a setup a person saved after the suggestion wins). Nothing is applied before; no amounts are made up —
      only the numbers in the document. Nothing is sent to anyone.
   2. PAY APP / BILLING CUT-OFF REMINDER (run, auto-wins part "billcut", first run after 7 AM Central): a job with a cut-off day
      ("pay apps due the 25th") gets an INTERNAL To-Do for its PM (personal) and the office (shared) `remindDays` before (default 3)
      and on the day; the PM's phone push goes through _lib/staffpush.js (staff quiet hours hold it). Never the customer.
   ========================================================================== */
'use strict';
const A = require('./auto-common.js');
const BC = require('../../../billmethods-core.js');
const { s, low, arr, clip, esc } = A;

const D = {
  now: function(){ return Date.now(); },
  core: function(){ return A.core(); },
  todo: function(id, label, opts){ return A.todo(id, label, opts); },
  push: async function(emails, p){ try { return await require('./staffpush.js').send(emails, p); } catch (e) { return { sent: 0 }; } }
};
const ROLE_RX = /\b(admin|administrator|owner|office|pm|apm|project manager|assistant project manager)\b/i;
function mayBill(who){
  try { const SR = require('./staff-role.js'); if (SR.isOfficeOrAdmin(who)) return true; } catch (e) {}
  return !!(who && who.ok !== false && who.marketing !== true && ROLE_RX.test(low(who.role) + ' ' + low(who.profile)));
}
/* patch BILLROLE: the same people as mayBill, found by their position (people list); an inactive person, field roles, estimators and marketing stay out */
async function mayBillNow(who){
  if (mayBill(who)) return true;
  if (!who || who.ok === false || who.marketing === true) return false;
  try {
    const OA = require('./office-access.js');
    if (await OA.officeOrAdmin(who)) return true;
    const row = await OA.staffRow(who.email); if (!row || row.active === false || low(row.profile) === 'marketing' || row.mkt_active === true) return false;
    return require('./jobpm.js').pmRole({ email: who.email, role: row.role, prof: row.profile }, await OA.people());
  } catch (e) { return false; }
}
function live(p){ return !!(p && p.id && !p.deleted && p.importedHistory !== true && p.historyOnly !== true && !/lost|dead|cancel|archiv|closed|complete/i.test(s(p.status))); }

/* the card's words (staff only) */
function cardHtml(p, found, setup, file){
  const L = arr(found).slice(0, 20).map(function(f){
    return '<li><b>' + esc(f.label) + ':</b> ' + esc(f.value) + (f.mandatory ? ' <b style="color:#b91c1c">MANDATORY</b>' : '') + '<br><span style="color:#55626F">“' + esc(clip(f.quote, 200)) + '”</span></li>';
  }).join('');
  return '<p><b>' + esc(s(p.name)) + '</b>' + (file ? ' — read from <b>' + esc(file) + '</b>' : '') + '</p><ul>' + L + '</ul>' +
    '<p><b>Suggested setup:</b> ' + esc(BC.describe(BC.merge(p.billing, setup))) + '</p>' +
    '<p style="color:#55626F">Only what the document says — no amounts are made up. Approve → the job\'s billing is set this way the next time the CRM syncs (a setup a person saved after this wins). To change something first, open the job → 🧰 Job tools → 💳 Billing. Nothing is sent to anyone.</p>';
}
function cardId(pid, found){
  const sig = arr(found).map(function(f){ return f.k + ':' + f.value; }).join('|');
  let h = 0; for (let i = 0; i < sig.length; i++) h = (h * 31 + sig.charCodeAt(i)) >>> 0;
  return 'appr_record_fix_bill_' + s(pid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) + '_' + h.toString(36);
}
/* body: { projectId, found, setup, file, docId } — the found items are checked again here (only known keys, short words) */
async function suggest(body, who){
  if (!(await mayBillNow(who))) return { status: 403, out: { ok: false, error: 'Only an admin, the office or a PM sets up billing.' } };
  const pid = s(body.projectId); if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(pid)) return { status: 400, out: { ok: false, error: 'Open a job first.' } };
  let found = arr(body.found).slice(0, 30).map(function(f){ return { k: clip(f.k, 30), label: clip(f.label, 80), value: clip(f.value, 120), quote: clip(f.quote, 240), mandatory: f.mandatory === true }; }).filter(function(f){ return f.k && f.label; });
  /* re-read the words on the server when they came along: the server's own reading wins (never a number the page typed) */
  if (s(body.text)) { const d = BC.detect(String(body.text).slice(0, 60000)); found = d.found; body.setup = d.setup; }
  if (!found.length) return { status: 200, out: { ok: true, none: true } };
  let setup = body.setup && typeof body.setup === 'object' ? body.setup : {};
  const C = D.core(), data = await C.crmData(true), p = C.findProject(data, pid);
  if (!p) return { status: 404, out: { ok: false, retry: true, error: 'The job is not in the cloud yet.' } };
  try { const PO = require('./payappoffer.js'); if (!(await PO.offerFor(p, data)).show) { const nd = BC.noPayApps({ found: found, setup: setup }); found = nd.found; setup = nd.setup; if (!found.length) return { status: 200, out: { ok: true, none: true } }; } } catch (e) {}   /* patch PAYAPPINV: pay applications only on a commercial job */
  const mand = found.some(function(f){ return f.mandatory; }), file = clip(body.file, 140), id = cardId(pid, found);
  const clean = BC.merge(p.billing, setup);
  const ok = await C.queueApproval({ id: id, kind: 'record_fix', pid: pid, jobName: s(p.name), pm: C.pmOf(data, p), channel: 'crm', to: '',
    title: clip('💳 Suggested billing setup' + (mand ? ' — MANDATORY' : '') + ' — ' + s(p.name), 120), subject: clip('Suggested billing setup — ' + s(p.name), 200),
    html: cardHtml(p, found, setup, file), attachments: [], priority: mand ? 'high' : 'normal',
    meta: { by: s(who && who.email), server: true, risk: 'medium', billing: true, mandatory: mand,
      apply: { op: 'set_billing', target: pid, pid: pid, data: { pid: pid, setup: clean, found: found, file: file, docId: clip(body.docId, 80), at: new Date(D.now()).toISOString() } } } });
  return { status: ok ? 200 : 502, out: { ok: !!ok, id: id, mandatory: mand, count: found.length } };
}

/* the cut-off reminders (auto-wins part billcut) */
async function run(opts){
  opts = opts || {};
  const C = D.core(), now = opts.now != null ? +opts.now : D.now(), today = A.central(now).ymd, rep = { ok: true, jobs: 0, cards: 0 };
  const data = await C.crmData(true);
  for (const p of arr(data.projects)) {
    if (!live(p) || !p.billing) continue;
    const b = BC.setupOf(p), r = BC.cutoffRemind(b, today); if (!r) continue;
    rep.jobs++;
    const what = (BC.usesPayApps(b) ? 'Pay application' : 'Bill') + ' for ' + clip(p.name || p.autoPO, 70) + ' is due to the customer ' + (r.stage === 'today' ? 'TODAY (' + r.cutoff + ')' : 'on ' + r.cutoff + ' (' + r.days + ' days)');
    const how = BC.usesPayApps(b) ? 'Job → 🧰 Job tools → 🏗 Pay apps: enter this period\'s % / stored materials, make the PDF — it goes on ✅ Approvals.' : 'Job → 🧰 Job tools → 💳 Billing: make this period\'s bill — it goes on ✅ Approvals.';
    const key = 'billcut_' + s(p.id) + '_' + r.cutoff + '_' + r.stage;
    let pm = null; try { pm = C.pmOf(data, p); } catch (e) { pm = null; }
    let made = false;
    if (pm && A.staffEmail(pm.email)) made = await D.todo(key + '_pm', '🗓 ' + what, { email: pm.email, name: pm.name, pid: s(p.id), prio: r.stage === 'today' ? 'high' : 'normal', due: r.cutoff, by: 'CRM (billing cut-off)', note: 'Internal reminder — the customer is not told. ' + how });
    const off = await D.todo(key, '🗓 ' + what, { pid: s(p.id), prio: r.stage === 'today' ? 'high' : 'normal', due: r.cutoff, by: 'CRM (billing cut-off)', note: 'Internal reminder for the office. ' + how });
    if (made && pm) await D.push([pm.email], { title: '🗓 Billing cut-off ' + r.cutoff, body: clip(what, 140), url: A.crmBase() + '/#job=' + encodeURIComponent(s(p.id)), tag: key });
    if (made || off) rep.cards++;
  }
  return rep;
}

module.exports = { D, mayBill, mayBillNow, suggest, cardId, cardHtml, run };
