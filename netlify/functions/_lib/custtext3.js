/* netlify/functions/_lib/custtext3.js — patch CUSTTEXT3. Owner 12/17: "When we turn auto on I just want to text customers when they have
   documents in their portal that are 7 days late from signing and when their bills are invoiced and when they are due 3 and 1 day
   reminders for the net they are if not already paid by then" + "the automatic thank-you text goes out with a Google review ask when
   marked completed … it will not be complete until it's paid" + "we can turn those on" (the main 5: these four + the welcome).

   THE automatic customer TEXTS (every other automatic customer message stays off by default — automations.js says why):
     ctext_sign7     ✍️ a paper waiting for the customer's signature in the portal, still unsigned 7 days after it was sent → ONE text
                     with the portal link (per paper; none once it is signed / declined / archived)
     ctext_invoice   🧾 an invoice sent to the customer (staff sent it, or it was approved) → ONE text: amount, due date, portal link
     ctext_due       📅 3 days and 1 day before the invoice's own due date (dueDate — net 15 / net 30 / pay-on-completion terms all end up
                     there) → one text each, only while it still has a balance (read again right before sending); never paid / void / archived
     thank_you_queue 🙏 the job became Completed (payreview.js: only possible once every customer invoice is paid and the contract is
                     fully billed) → ONE text: thank you + the Google review link. Once per job (a re-open + re-complete sends nothing).
   patch HOLDREMIND (owner 12/24): sign7, due and thank-you start January 8 (startday.js), 9 AM Central; only what happens after that counts.
   Each is an ⚡ Automations switch, default ON (owner 12/17) — no wait for the go-live, no January / approval card, and they pass data-entry
   mode (custquiet meta mainFive → pause.js). Rules for every text: 7 AM–6 PM Central only (outside that this run sends nothing — the
   next hourly run in the window does), a mobile number, STOP / declined texts / the customer's 🔕 (custreach sendText), the customer
   cap (📱 Texts & e-mails), never imported / history records, ONCE (a claim per paper / invoice / reminder day / job in gc_kv
   "gc_ctext3_log", written before the text goes). NO BACKLOG: the first run stamps .since — only things that happen after it
   (a paper's 7th day, an invoice sent, a reminder day, a completion) ever text. Run by portal-reminders.js (hourly, server) — no browser timer. */
'use strict';
const LOG_KEY = 'gc_ctext3_log';
const KINDS = ['ctext_sign7', 'ctext_invoice', 'ctext_due', 'thank_you_queue'];
const DAY = 86400000;
const OFFICE = '901-585-0944';
const WORDS = {
  ctext_sign7: 'GrayCo: a reminder — "{title}" is still waiting for your signature in your GrayCo Portal: {link} Questions? Call {pm}. Reply STOP to opt out.',
  ctext_invoice: 'GrayCo: your invoice {num} for {amount} is ready{due}. See it and pay in your GrayCo Portal: {link} Reply STOP to opt out.',
  ctext_due: 'GrayCo: a friendly reminder — invoice {num} ({balance} left) is due {when}. Your GrayCo Portal: {link} Already paid? Thank you! Reply STOP to opt out.',
  thank_you_queue: 'Hi {first}, thank you for choosing GrayCo for {job}! It was a pleasure working with you. If you have a minute, a Google review helps us a lot: {review} — {pm}. Reply STOP to opt out.'
};
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function usd(n){ n = Number(n) || 0; return '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function core(){ return require('../portal.js')._core; }
function centralParts(ms){
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false });
  const o = {}; f.formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
  return { day: o.year + '-' + o.month + '-' + o.day, hour: Number(o.hour) % 24 };
}
/* 9:00 AM – 4:59 PM Central (patch CUST95, owner 12/23: "9-5 max") */
function inWindow(ms){ return !require('./custquiet.js').textQuiet(ms); }
function ymd(v){ const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); const m = Date.parse(t); return isFinite(m) ? centralParts(m).day : ''; }
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY); }
function fill(t, o){ return t.replace(/\{(\w+)\}/g, function(m, k){ return k === 'link' && o[k] == null ? m : o[k] == null ? '' : String(o[k]); }); }   /* {link} is filled at send time */
function when(day){ try { return new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); } catch (e) { return day; } }
/* the previews ⚙ Admin → ⚡ Automations shows (made-up numbers) */
function preview(kind){
  const L = 'portal.grayco-cs.com/#t=…';
  if (kind === 'ctext_sign7') return fill(WORDS.ctext_sign7, { title: 'Estimate #1042 — Kitchen remodel', link: L, pm: 'Dana at 901-555-0142' });
  if (kind === 'ctext_invoice') return fill(WORDS.ctext_invoice, { num: '#1002', amount: '$19,300.00', due: ', due Mon, Dec 14', link: L });
  if (kind === 'ctext_due') return fill(WORDS.ctext_due, { num: '#1002', balance: '$19,300.00', when: 'in 3 days (Mon, Dec 14)', link: L });
  if (kind === 'thank_you_queue') return fill(WORDS.thank_you_queue, { first: 'Sample', job: 'Roof & Kitchen', review: 'https://share.google/…', pm: 'Dana' });
  return '';
}

/* invoices the customer can see as SENT (staff sent it, or it was approved) — never a draft / in review / void / archived / history */
function invSent(r){
  const st = low(r.status);
  if (r.deleted || r.archived || r._deleted || /draft|review|void|cancel|delet|archiv|reject/.test(st)) return false;
  try { if (core().isHistoryInvoice && core().isHistoryInvoice(r)) return false; } catch (e) {}
  return /sent|emailed|mailed|approv|due|overdue|partial/.test(st) || !!(r.emailedAt || r.firstSentDate || r.sentAt || r._approvedAt || r.approved === true);
}
function sentDay(r){ return ymd(r.emailedAt || r.firstSentDate || r.sentAt || r._approvedAt || r.sentDate || r.date); }

async function claim(k, extra){
  const C = core(); let got = false;
  const r = await C.kvListUpdate(LOG_KEY, function(list){ got = false; if (list.some(function(x){ return x.k === k; })) return null; got = true; return { list: list.concat([Object.assign({ k: k, at: new Date(Date.now()).toISOString() }, extra || {})]).slice(-4000) }; });
  return !!(r && r.ok && got);
}
/* patch SENTPROOF (12/24): an invoice text goes only when a person sent the invoice or approved it (/sentproof-core.js: a status or a sent date alone is no
   proof), and never while its approval still waits (the portal does not show it then). ✅ Approvals cannot be read → no text now, the next run asks again.
   → { ok } | { skip, unread } */
async function sentProof(data, r, cards){
  let l = null; try { l = cards ? { list: cards } : await core().kvListRead(core().AQ_KEY); } catch (e) { l = null; }
  if (!l || !Array.isArray(l.list)) return { skip: 'the approvals could not be read', unread: true };
  const field = function(name){ const u = arr(data && data.users).find(function(x){ return low(x.name) === low(name) || low(x.email) === low(name); }); return !!u && /\bapm\b|assistant p|superintendent|^super\b/i.test(s(u.role)); };   /* they never send invoices */
  if (!require('../../../sentproof-core.js').proof(r, l.list, function(name){ return !field(name); })) return { skip: 'no record that a person sent it' };
  let h = ''; try { h = await require('./invhold.js').held(data, r); } catch (e) { return { skip: 'the approvals could not be read', unread: true }; }
  return h ? { skip: 'waits for its approval' } : { ok: true };
}
/* the first run's stamp: nothing from before it ever texts (no backlog) */
async function sinceMs(){
  const C = core(); let at = '';
  try { await C.kvListUpdate(LOG_KEY, function(list, v){ const m = list.find(function(x){ return x.k === '_since'; }); if (m) { at = m.at; return null; } at = new Date(Date.now()).toISOString(); return { list: [{ k: '_since', at: at }].concat(list) }; }); } catch (e) {}
  const ms = Date.parse(at); return isFinite(ms) ? ms : Date.now();
}
async function unclaim(k){ try { await core().kvListUpdate(LOG_KEY, function(list){ const n = list.filter(function(x){ return x.k !== k; }); return n.length === list.length ? null : { list: n }; }); } catch (e) {} }

/* one text: phone, STOP / consent (custreach sendText), the cap, the January card, the go-live cutoff, the claim */
async function textOne(o){
  const CR = require('./custreach.js'), CQ = require('./custquiet.js');
  /* patch CUSTMSG: this job's switch, else its PM's default, else the company switch */
  try { const d = await require('./custmsg.js').decide(o.kind, o.p, o.data); if (!d.on) return { skipped: 'off for this job (' + d.say + ')' }; } catch (e) { return { skipped: 'the message switches could not be read' }; }
  if (!require('./newcust.js').beforeAsNow(o.kind) && await require('./newcust.js').portalOnly(o.data, o.p)) {   /* patch NEWONLY: a customer from before January 8 → on the portal page, no text */
    if (o.kind === 'thank_you_queue') return { skipped: 'a customer from before ' + require('./startday.js').LABEL };
    if (!(await claim(o.key, { kind: o.kind, pid: s(o.p.id), portal: true }))) return { skipped: 'already sent' };
    const w = await CR.postPortal(s(o.p.id), o.text.split('{link}').join('').replace(/\s*(Reply STOP[^.\n]*\.?)/gi, '').replace(/[ \t]+/g, ' ').trim(), o.kind, o.key);
    if (!w || !w.ok) { await unclaim(o.key); return { skipped: 'not on the portal: ' + s(w && w.error) }; } return { portal: true };
  }
  const phone = CR.contactOf(o.data, o.p).phone;
  if (!phone) return { skipped: 'no mobile number' };
  /* patch NOCOMMTEXT (owner 12/17): never a number that is a contact on a commercial bid / GC / commercial record */
  try { if (await require('./nocommtext.js').blocks(phone, [o.p, o.cust])) return { skipped: 'commercial / bid contact' }; } catch (e) {}
  if (o.p.textOff === true || o.p.smsOff === true || (o.cust && (o.cust.textOff === true || o.cust.smsOff === true))) return { skipped: 'texts off for this customer' };
  try { const l = await core().kvListRead(LOG_KEY); if (l && arr(l.list).some(function(x){ return x.k === o.key; })) return { skipped: 'already sent' }; } catch (e) {}
  /* the customer cap (📱 Texts & e-mails: 1 a day, 3 a week) — over it, this waits for a later run (not claimed) */
  try { const cap = await require('./stafftext.js').claimAud('customer', phone); if (cap && cap.ok === false) return { skipped: 'customer cap: ' + s(cap.why) }; } catch (e) {}
  if (!(await claim(o.key, { kind: o.kind, pid: s(o.p.id) }))) return { skipped: 'already sent' };
  const link = o.text.indexOf('{link}') >= 0 ? await CR.linkFor(o.p.id, 'auto: ' + o.kind) : '';
  const text = o.text.split('{link}').join(link || 'portal.grayco-cs.com');
  let r;
  /* one of the main 5 (owner 12/17): no January / approval card, passes data-entry mode; quiet hours / STOP / caps still apply */
  try { r = await CQ.run('customer', function(){ return CR.sendText(phone, text, o.p.id); }, { mainFive: o.kind + ':' + o.key, pid: s(o.p.id), cust: s(o.p.customerId) }); }
  catch (e) { r = { ok: false, why: s(e && e.message) }; }
  if (r && r.held) return { held: true };
  if (!r || !r.ok) { if (!/STOP|declined/i.test(s(r && r.why))) await unclaim(o.key); return { skipped: 'not sent: ' + s(r && r.why) }; }
  return { sent: true };
}

async function sweep(opts){
  opts = opts || {};
  const AUTO = require('./automations.js'), C = core();
  const out = { ok: true, sent: 0, carded: 0, skipped: {}, kinds: {} };
  /* patch CUSTMSG (owner 12/17): the company switch is only the default — a job's own switch or its PM's default wins (job > PM > company).
     A kind whose company switch is off still runs when some job / PM turned it on; every text asks for its own job (CM.allows). */
  const CM = require('./custmsg.js');
  const on = {}, comp = {}; for (const k of KINDS) { comp[k] = await AUTO.isOn(k); on[k] = comp[k] || await CM.anyOn(k).catch(function(){ return false; }); out.kinds[k] = comp[k] ? 'on' : on[k] ? 'off (on for some jobs / PMs)' : 'off'; }
  /* patch HOLDREMIND: the reminders nobody presses start with everything else (January 8, 9 AM Central); nothing from before it is caught up */
  const PZ = require('./pause.js'); KINDS.forEach(function(k){ if (on[k] && PZ.reminderHeld(k)) { on[k] = false; out.kinds[k] = 'waits until ' + PZ.ENDS_LABEL; } });
  if (!KINDS.some(function(k){ return on[k]; })) return Object.assign(out, { off: true });
  const now = Date.now();
  if (!inWindow(now)) return Object.assign(out, { quiet: true });
  /* data-entry mode does NOT stop these (owner 12/17: "we can turn those on") — pause.js lets exactly these sends through (meta mainFive) */
  const since = await sinceMs(), sinceDay = centralParts(since).day;
  const since2 = Math.max(since, PZ._hold.until), since2Day = centralParts(since2).day;   /* HOLDREMIND */
  const data = opts.data || await C.crmData(true);
  const hist = function(r){ return !!(r && (r.importedHistory || r.historyOnly || r.noSend || r.dataEntry === true || /^QB_/i.test(s(r.id)))); };
  const today = centralParts(now).day;
  const tally = function(r){ if (r.sent) out.sent++; else if (r.held) out.held = (out.held || 0) + 1; else if (r.carded) out.carded++; else if (r.skipped) out.skipped[r.skipped] = (out.skipped[r.skipped] || 0) + 1; };
  const projOf = function(pid){ return C.findProject(data, pid); };
  /* owner 12/17 (absolute): never a text to a number on a commercial bid / GC / commercial job */
  const NC = require('./nocommtext.js');
  const custOf = function(p){ return arr(data.customers).find(function(c){ return s(c.id) && s(c.id) === s(p.customerId); }) || null; };
  const commercial = function(p){ return /commercial|\bgc\b|general contractor|tenant improvement|\bti\b/i.test([p.jobType, p.type, p.customerType, p.clientType, p.source, p.leadSource].map(s).join(' ')) || !!(p.bidId || p.bidJobId || p.itb || p.fromBid) || NC.isCommercialRecord(p) || NC.isCommercialRecord(custOf(p)); };   /* + patch NOCOMMTEXT: the one shared check */
  const live = function(p){ return p && !p.deleted && !p.archived && !hist(p) && !p.noAutomations && !commercial(p) && !/lost|dead|cancel|archiv|void/.test(low(p.status)); };

  if (on.ctext_sign7) {
    let reqs = []; try { const l = await C.kvListRead('gc_sign_requests'); reqs = l ? l.list : []; } catch (e) { reqs = []; }
    for (const q of reqs) {
      if (low(q.status) !== 'pending' || q.archived || q.deleted || q.cancelled) continue;
      const sent = ymd(q.sentAt || q.mailedAt || q.createdAt); if (!sent || daysBetween(sent, today) < 7) continue;
      if (daysBetween(since2Day, sent) + 7 < 0) continue;   /* its 7th day came before this started (no backlog) */
      const p = projOf(q.pid); if (!live(p)) continue;
      let pm = null; try { pm = C.pmOf(data, p); } catch (e) {}
      tally(await textOne({ data, p, kind: 'ctext_sign7', key: 'sign7|' + s(q.id), sourceAt: q.sentAt || q.createdAt, title: '✍️ Unsigned 7 days: ' + s(q.title),
        text: fill(WORDS.ctext_sign7, { title: s(q.title).slice(0, 80) || 'Your paper', pm: pm && pm.name ? pm.name.split(' ')[0] + (pm.phone ? ' at ' + pm.phone : '') : 'GrayCo at ' + OFFICE }) }));
    }
  }
  if (on.ctext_invoice || on.ctext_due) {
    const invs = arr(data.invs).concat(arr(data.invoices));
    const seen = {};
    for (const r of invs) {
      if (!r.id || seen[r.id]) continue; seen[r.id] = 1;
      if (!C.isCustomerInvoice(r) || !invSent(r) || hist(r)) continue;
      if (require('./invhold.js').workWait(data, r)) { tally({ skipped: 'change-order work not done yet' }); continue; }   /* patch COLOCK2 */
      const p = projOf(r.pid || r.projectId || r.jobId); if (!live(p)) continue;
      const num = C.invNumber(r), amt = C.invAmount(r), due = ymd(r.dueDate || r.due);
      if (on.ctext_invoice && C.invBalance(r) > 0) {
        const sd = sentDay(r);
        if (sd && !s(r.shownAt) && !s(r.handedAt) /* a person gave it to them: they have it */ && daysBetween(sd, today) <= 3 && sd >= sinceDay) {   /* patch COSHOW: shown by a person on Data check: no text */   /* a fresh one only (an invoice sent long ago is not "now invoiced") */
          const pf = await sentProof(data, r);   /* patch SENTPROOF */
          if (pf.skip) tally({ skipped: pf.skip }); else tally(await textOne({ data, p, kind: 'ctext_invoice', key: 'inv|' + s(r.id), sourceAt: r.emailedAt || r.firstSentDate || r.sentAt || r._approvedAt || r.date, title: '🧾 Invoice ' + num,
            text: fill(WORDS.ctext_invoice, { num: num, amount: usd(amt), due: due ? ', due ' + when(due) : '' }) }));
        }
      }
      if (on.ctext_due && due) {
        const left = daysBetween(today, due);
        if (left !== 3 && left !== 1) continue;
        if (today < since2Day) continue;
        if (require('./wassent.js').marked(r)) { tally({ skipped: 'put back as sent on Data check: no automatic reminder' }); continue; }   /* patch WASSENT */
        /* paid status checked again right before sending (the newest CRM copy) */
        const fresh = await C.crmData(true).catch(function(){ return data; });
        const r2 = arr(fresh.invs).concat(arr(fresh.invoices)).find(function(x){ return s(x.id) === s(r.id); }) || r;
        const bal = C.invBalance(r2);
        if (!(bal > 0) || !invSent(r2)) { tally({ skipped: 'paid / void before the reminder' }); continue; }
        if (require('./invhold.js').workWait(fresh, r2)) { tally({ skipped: 'change-order work not done yet' }); continue; }   /* patch COLOCK2 */
        { const pw = await require('./invhold.js').payWait(r2); if (pw) { tally({ skipped: pw }); continue; } }   /* patch PAYJOIN */
        { const pf = await sentProof(fresh, r2); if (pf.skip) { tally({ skipped: pf.skip }); continue; } }   /* patch SENTPROOF */
        tally(await textOne({ data, p, kind: 'ctext_due', key: 'due|' + s(r.id) + '|' + left, sourceAt: r.emailedAt || r.firstSentDate || r.sentAt || r._approvedAt || r.date, title: '📅 Due in ' + left + ' day' + (left === 1 ? '' : 's') + ': invoice ' + num,
          text: fill(WORDS.ctext_due, { num: num, balance: usd(bal), when: left === 1 ? 'tomorrow (' + when(due) + ')' : 'in 3 days (' + when(due) + ')' }) }));
      }
    }
  }
  if (on.thank_you_queue) {
    const PR = require('./payreview.js');
    let reqs = []; try { const l = await C.kvListRead('gc_portal_requests'); reqs = l ? arr(l.list) : []; } catch (e) { reqs = []; }
    for (const p of arr(data.projects)) {
      /* patch CLOSEOUT-TY (owner 12/17): the PM's "✅ Close out job" tap (job.closedOutAt / job.pmCloseout) is THE trigger; a job marked
         Completed (no closeout branch yet) still counts. Either way the money must be closed (moneyOpen below): never an unpaid job. */
      const closedAt = s(p.closedOutAt || (p.pmCloseout && typeof p.pmCloseout === 'object' ? (p.pmCloseout.at || p.pmCloseout.closedOutAt) : ''));
      if (!p || !p.id || p.deleted || hist(p) || p.noAutomations || (!closedAt && !PR.isDone(p.status)) || /archiv/.test(low(p.status))) continue;
      const doneMs = Date.parse(closedAt || s(p.completedAt || p.completionDate || p._completedAt || p.statusChangedAt));
      if (!isFinite(doneMs) || doneMs < (since2 > since ? since2 : since - DAY) || Date.now() - doneMs > 3 * DAY) continue;   /* a fresh completion, after this started */
      const mo = PR.moneyOpen(p, arr(data.invs).concat(arr(data.invoices)), arr(data.cos).concat(arr(data.changeOrders)));
      if (!mo.ok) { tally({ skipped: 'not paid in full' }); continue; }
      if (/commercial|\bgc\b|tenant improvement/i.test(s(p.jobType) + ' ' + s(p.type) + ' ' + s(p.customerType) + ' ' + s(p.clientType))) { tally({ skipped: 'commercial / GC job' }); continue; }
      if (p.reviewLeft === true || Number(p.reviewRating) > 0) { tally({ skipped: 'already left a review' }); continue; }
      if (reqs.some(function(q){ return s(q.pid || q.projectId) === s(p.id) && /warrant|issue|complain|problem/.test(low(q.kind) + ' ' + low(q.type)) && !/done|closed|resolved|declined|answered/.test(low(q.status)); })) { tally({ skipped: 'an open warranty issue / complaint' }); continue; }
      const review = C.reviewLinkFor ? C.reviewLinkFor(data, p) : '';
      if (!review) { tally({ skipped: 'no Google review link set (owner setup)' }); continue; }
      let pm = null; try { pm = C.pmOf(data, p); } catch (e) {}
      const c = CRfirst(data, p);
      tally(await textOne({ data, p, cust: custOf(p), kind: 'thank_you_queue', key: 'thanks|' + s(p.id), sourceAt: closedAt || p.completedAt, title: '🙏 Thank-you + review: ' + s(p.name),
        text: fill(WORDS.thank_you_queue, { first: c || 'there', job: s(p.name).replace(/^[^—]*—\s*/, '').slice(0, 60) || 'your project', review: review, pm: pm && pm.name ? s(pm.name).split(' ')[0] : 'GrayCo' }) }));
    }
  }
  return out;
}
function CRfirst(data, p){ const c = arr(data.customers).find(function(x){ return s(x.id) && s(x.id) === s(p.customerId); }) || {}; return s(c.firstName) || s(c.name || p.client || p.clientName).split(/\s+/)[0]; }
module.exports = { sentProof, KINDS, WORDS, LOG_KEY, preview, sweep, inWindow, invSent, sinceMs, _t: { centralParts, daysBetween } };
