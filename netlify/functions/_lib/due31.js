/* netlify/functions/_lib/due31.js — patch DUE31 (owner 12/22: "if someone hasn't paid after 30 days have office approve a email and text for
   payment to be sent as soon as day 31 and later that day call for payment if no reply").
   For each customer invoice, once:
     day 31 after the invoice date (and past its due date), still a balance → ONE ✅ Approvals card for the office: an e-mail (the invoice
       PDF attached) + a text with the portal link. Nothing goes until a person approves it.
     3 hours or more after it went, 9 AM–5 PM Central on a weekday, still unpaid and no answer → ONE office To-Do: call them.
   No other reminder follows. Never for: a paid / draft / in-review / history / copied invoice, one dated before the go-live, a paused or
   history job, a job whose payment reminders are off, or while data-entry mode is on (nothing before January 4). ⚡ Automations "past_due_31".
   Run hourly by auto-wins.js. */
'use strict';
const A = require('./auto-common.js'), AR = require('./auto-ar.js');
const { s, low, usd, ymd, arr, esc, pidOf, okEmail, daysBetween } = A;
const DAY1 = 31, LAST = 90, WAIT_MS = 3 * 3600e3, KIND = 'payment_reminder', PRE = 'appr_due31_';
function CR(){ return require('./custreach.js'); }
function GL(){ return require('./golive.js'); }
function phone(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
/* the invoices this rule is about: { r, p, bal, inv, due, age } */
function open(C, data, r, today){
  if (!s(r.id) || !C.isCustomerInvoice(r) || (C.isHistoryInvoice(r) && !AR.docMade(r) && !AR.payAppMade(r)) || r.recordOnly === true || /quickbooks|^qb/i.test(s(r.source)) || r.qbId || r.qbKey) return null;
  if (r.apprNoSend && typeof r.apprNoSend === 'object') return null;
  if (/draft|pending|ready_for_review|void|cancel|archiv/.test(low(r.status))) return null;
  const bal = C.invBalance(r); if (!(bal > 0)) return null;
  const inv = ymd(r.date || r.invoiceDate || r.invDate || r.sentDate || r.createdAt || r.created); if (!inv) return null;
  const age = daysBetween(inv, today), due = ymd(r.dueDate || r.due) || A.addDays(inv, 30);
  if (age < DAY1 || age > LAST || daysBetween(due, today) < 1) return null;
  const p = pidOf(r) ? C.findProject(data, pidOf(r)) : null;
  if (!p || /lost|dead|cancel/.test(low(p.status)) || p.portalRemindersPaused === true || p.importedHistory === true || p.noSend === true || p.historyOnly === true) return null;
  try { if (require('./invlink.js').notCounted(r, p)) return null; } catch (e) {}
  if (!C.jaAllows(data, p, 'paymentReminders')) return null;
  return { r: r, p: p, bal: bal, inv: inv, due: due, age: age };
}
/* did the customer answer (a text, an e-mail or a portal message on the job) since then? null = could not tell */
async function answered(pid, since){
  try { const l = await _D.messages(pid); return arr(l).some(function(x){ return x && x.dir === 'in' && x.kind !== 'note' && Date.parse(x.at) > since; }); } catch (e) { return null; }
}
const _D = { messages: function(pid){ return require('./comms.js').read(pid); } };
async function run(opts){
  opts = opts || {};
  const C = A.core(), now = opts.now != null ? opts.now : Date.now(), c = A.central(now), today = c.ymd;
  const rep = { ok: true, day: today, queued: 0, calls: 0, closed: 0, noContact: 0 };
  if (await A.paused()) return Object.assign(rep, { dataEntryMode: true });
  try { await GL().loadCutoff(); } catch (e) {}
  const data = await C.crmData(true), cur = await C.kvListRead(C.AQ_KEY);
  if (!cur) return { ok: false, error: 'approvals list unreadable' };
  const invs = C.listOf(data, ['invs', 'invoices']), byId = {}, cards = {};
  invs.forEach(function(r){ byId[s(r.id)] = r; }); cur.list.forEach(function(x){ if (x) cards[s(x.id)] = x; });
  /* a card still waiting for an invoice that got paid: nothing to approve any more */
  const done = cur.list.filter(function(x){ return x && s(x.id).indexOf(PRE) === 0 && x.status === 'waiting' && byId[s((x.meta || {}).invoiceId)] && !(C.invBalance(byId[s(x.meta.invoiceId)]) > 0); }).map(function(x){ return s(x.id); });
  if (done.length) { const at = new Date(now).toISOString();
    const w = await C.kvListUpdate(C.AQ_KEY, function(l){ let hit = false; const n = l.map(function(x){ if (!x || done.indexOf(s(x.id)) < 0 || x.status !== 'waiting') return x; hit = true; return Object.assign({}, x, { status: 'closed', closedAt: at, updatedAt: at, note: 'The invoice was paid — no reminder needed' }); }); return hit ? { list: n, check: function(l2){ return l2.some(function(x){ return s(x.id) === done[0] && x.status !== 'waiting'; }); } } : null; });
    if (w && w.ok) rep.closed = done.length; }
  for (const r of invs) {
    const o = open(C, data, r, today); if (!o) continue;
    if (require('./wassent.js').noRemind(r, cur.list)) { rep.byHand = (rep.byHand || 0) + 1; continue; }   /* patch WASSENT */
    if (await require('./invhold.js').held(data, r, now)) { rep.notApproved = (rep.notApproved || 0) + 1; continue; }   /* patch ACCTANS */
    if (await require('./invhold.js').payWait(r)) { rep.payWaiting = (rep.payWaiting || 0) + 1; continue; }   /* patch PAYJOIN */
    const id = PRE + s(r.id), card = cards[id], number = C.invNumber(r), client = s(o.p.client || o.p.customer || o.p.clientName);
    if (card) {   /* it went: later that day, no answer → call */
      const at = Date.parse(s(card.sentAt));
      if (card.status !== 'sent' || !(now - at >= WAIT_MS) || c.hour < 9 || c.hour >= 17 || /^(Sat|Sun)$/.test(c.wd)) continue;
      if (await answered(s(o.p.id), at)) continue;
      const made = await A.todo('due31call_' + s(r.id), '📞 Call ' + (client || 'the customer') + ' for payment — invoice #' + number + ', ' + usd(o.bal) + ' open', { pid: o.p.id, due: today, by: 'CRM (31 days unpaid)', prio: 'high',
        note: (o.p.name ? s(o.p.name) + ' · ' : '') + 'The e-mail and text went and there is no answer yet.' });
      if (made) rep.calls++;
      continue;
    }
    const src = GL().earliest(r.createdAt, r.created, r.savedAt, r.date || r.invoiceDate || r.invDate); if (GL().isOld(src, now)) { rep.beforeGoLive = (rep.beforeGoLive || 0) + 1; continue; }
    const ct = await CR().routeFor(data, o.p, 'past_due_final');   /* their e-mail / cell */
    let email = okEmail(ct.email) ? low(ct.email) : ''; const ph = phone(ct.phone);
    if (!email) { try { email = low(require('./apmail.js').firstTo(data, o.p, '')); } catch (e) {} }
    if (!email && !ph) {
      if (await A.todo('due31call_' + s(r.id), '📞 Call ' + (client || 'the customer') + ' for payment — invoice #' + number + ', ' + usd(o.bal) + ' open', { pid: o.p.id, due: today, by: 'CRM (31 days unpaid)', note: (o.p.name || '') + ' · no e-mail or cell on file, so nothing could be sent.' })) rep.noContact++;
      continue;
    }
    const LINK = CR().LINK, job = s(o.p.name) || 'your project', pm = C.pmOf(data, o.p);
    const text = 'GrayCo: invoice #' + number + ' for ' + job + ' (' + usd(o.bal) + ' open) was due ' + o.due + '. Please pay here or call 901-585-0944: ' + LINK + ' Already paid? Thank you! Reply STOP to opt out.';
    const html = email ? AR.letter(7, { terms: '', number: number, job: job, due: o.due, days: o.age - 30, balance: o.bal, paid: Math.max(0, C.invAmount(r) - o.bal), client: client, pm: pm ? pm.name : '' }) : '<div style="white-space:pre-wrap">' + esc(text) + '</div>';
    const reach = { route: email && ph ? 'both' : email ? 'email' : 'text', label: email && ph ? '✉️ E-mail + 📱 text' : email ? '✉️ E-mail (no cell on file)' : '📱 Text (no e-mail on file)', why: '31 days unpaid', at: new Date(now).toISOString() };
    if (email && ph) reach.alsoText = { to: ph, text: text };
    const ok = await C.queueApproval({ id: id, kind: KIND, pid: s(o.p.id), jobName: o.p.name, pm: null, channel: email ? 'email' : 'sms', to: email || ph,
      title: '💰 ' + o.age + ' days unpaid — ask ' + (client || 'the customer') + ' to pay invoice #' + number + ' (' + usd(o.bal) + ')', subject: 'GrayCo invoice #' + number + ' — ' + usd(o.bal) + ' due', html: html,
      attachments: email ? [{ name: 'GrayCo Invoice ' + number + '.pdf', kind: 'pdf', invoiceId: s(r.id) }] : [],
      meta: { invoiceId: s(r.id), invoiceNumber: number, balance: o.bal, daysOld: o.age, by: 'due31', officeOwn: true /* the office's card even on a PM's job */, neverAuto: true /* not even by the Feb 1 24-hour rule: the owner wants the office to approve it */, reach: reach, sourceAt: isFinite(src) ? new Date(src).toISOString() : '', note: 'If they do not answer, the CRM asks the office to call later today.' } });
    if (ok) rep.queued++;
  }
  return rep;
}
module.exports = { run, open, answered, _D, DAY1, WAIT_MS, PRE };
