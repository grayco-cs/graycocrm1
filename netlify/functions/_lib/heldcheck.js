/* netlify/functions/_lib/heldcheck.js — HELDCHECK (12/24): an approved message that waited (after hours → 9 AM, its turn, data-entry mode
   switched on again after January 4) is looked at again right before it goes. The records are read fresh:
     gone    (voided, deleted, back to draft, paid, signed, lead lost, portal off)  → never sent; the card is closed and says why
     changed (amount, due date, e-mail / cell, address, archived job)               → not sent with the old text; back to Approvals
     not readable                                                                    → it keeps waiting, the next run asks again — never sent blind
   snap(item, data) keeps what the approval was about, on the card (x.seen); look(item, data, nowMs) compares. Reads only, sends nothing.
   The text queue has the same look in custstale.js. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function digits(v){ return s(v).replace(/\D/g, '').slice(-10); }
function cents(v){ return Math.round((Number(v) || 0) * 100); }
function usd(v){ return '$' + (cents(v) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const _D = { core: () => require('../portal.js')._core,
  rows: async function(k){ const r = await _D.core().kvListRead(k); if (!r) throw new Error('unreadable: ' + k); return arr(r.list); },
  gc: function(pid){ return require('./gcp.js').jobState(pid); }, cleared: async function(){ return obj((await _D.core().kvRead(['gc_tombstones_cleared'])).gc_tombstones_cleared); } };
/* "December 30" in Memphis; a plain date is that day */
function dayL(v){ const t = /^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? Date.parse(s(v) + 'T18:00:00Z') : typeof v === 'number' ? v : Date.parse(s(v)); return isFinite(t) && t > 0 ? new Date(t).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'long', day: 'numeric' }) : ''; }
function on(v){ const d = dayL(v); return d ? ' on ' + d : ''; }
const INVK = /^(invoice|final_invoice|final_reminder|payment_reminder)$/, REMK = /^(final_reminder|payment_reminder)$/;
const DOORK = /^(portal_link|portal_docs|portal_signup|welcome|next_steps|weekly_update|progress_update|appt_confirm|appt_reminder)$/;   /* only of use while the job and its portal are open */
const DEAD = /void|cancel|delet|reject/, LOST = /^(lost|dead|declined|cancell?ed|not[ _-]?sold)$/;
function invId(x){ return INVK.test(s(x && x.kind)) ? s(obj(x.meta).invoiceId) : ''; }
function invRow(data, id){ return arr(data.invs).concat(arr(data.invoices)).find(function(r){ return s(r.id) === id; }) || null; }
function jobRow(data, id){ return arr(data.projects).find(function(p){ return s(p.id) === id; }) || null; }
function leadRow(data, id){ return arr(data.leads).find(function(p){ return s(p.id) === id; }) || null; }
function estRow(data, id){ return id ? arr(data.estimates).find(function(e){ return s(e.id) === id || s(e.id).replace(/[^A-Za-z0-9_.:-]/g, '') === id; }) || null : null; }
function estAmt(e){ return cents(e.totalCharge != null ? e.totalCharge : e.total != null ? e.total : e.amount); }
/* deleted in the CRM = its delete mark, unless somebody brought it back later; "not in the list" is never a delete */
async function gone(data, keys){
  const T = obj(data.gc_tombstones), t = function(v){ return typeof v === 'number' ? v : Date.parse(s(v)) || 1; }, hit = keys.filter(function(k){ return T[k]; })[0]; if (!hit) return 0;
  const c = await _D.cleared(); return keys.some(function(k){ return c[k] && t(c[k]) >= t(T[hit]); }) ? 0 : t(T[hit]);
}
function jobState(p){ return !p ? '' : (p.portalOff && s(p.portalOff.at)) || p.archived || /archiv/.test(low(p.status)) ? 'archived' : LOST.test(low(p.status)) ? 'lost' : 'open'; }
function isDone(p){ return !!(s(p.closedOutAt || obj(p.pmCloseout).at) || require('./payreview.js').isDone(p.status)); }
function jobFacts(data, p){ let c = null; try { c = require('./apmail.js').custOf(data, p, ''); } catch (e) {} c = c || {};
  return { state: jobState(p), done: isDone(p), email: low(p.clientEmail || p.customerEmail || p.email || c.email), phone: digits(p.clientPhone || p.phone || c.phone || c.cell), address: low(p.address || p.jobAddress).replace(/\s+/g, ' ') }; }
function snap(item, data){
  const o = {}, C = _D.core(), id = invId(item), r = id ? invRow(data, id) : null, p = s(item.jobId) ? jobRow(data, s(item.jobId)) : null, e = s(item.kind) === 'contract' ? estRow(data, s(obj(item.meta).ref)) : null;
  if (r) o.inv = { amount: cents(C.invAmount(r)), balance: cents(C.invBalance(r)), due: s(r.dueDate || r.due).slice(0, 10) };
  if (p) o.job = jobFacts(data, p);
  if (e) o.est = { amount: estAmt(e) };
  return o;
}
async function snapNow(item){ try { return snap(item, await _D.core().crmData(true)); } catch (e) { return undefined; } }
const no = function(why, quiet){ return { drop: why, quiet: !!quiet }; }, wait = function(why){ return { later: why }; };
/* → {} (send it) · { drop, quiet } · { again:[…], words } · { later } */
async function look(item, data, nowMs){
  const m = obj(item.meta), k = s(item.kind), seen = obj(item.seen), pid = s(item.jobId), C = _D.core(), ch = []; let words = false;
  if (/^appt_(confirm|reminder)$/.test(k) && require('./schedvis.js').heldIn(data.schedule)[s(m.ref).replace(/_\d{8,}$/, '')]) return wait('the appointment is on hold with its job');   /* SCHEDHOLD */
  const id = invId(item);
  if (id) {
    const d = await gone(data, ['invs:' + id, 'invoices:' + id]); if (d) return no('the invoice was deleted' + (d > 1 ? on(d) : ''));
    if (require('./invsend.js').notSaved(data, id)) return wait('the invoice as it was sent is not saved in the cloud yet');   /* INVRULE: his press came, his computer's save did not */
    const r = invRow(data, id); if (!r) return wait('the invoice could not be read');
    const st = low(r.status), when = s(r.voidedAt || r.updatedAt || r.savedAt);
    if (r.deleted || r._deleted || r.archived) return no('the invoice was deleted' + on(r.deletedAt || when));
    if (DEAD.test(st)) return no('the invoice was voided' + on(when));
    if (C.invBalance(r) <= 0.004 && C.invAmount(r) > 0) return no('the invoice is paid', true);
    if (!C.isCustomerInvoice(r)) return no('the invoice was put back to draft' + on(when));
    if (REMK.test(k)) { const pw = await require('./invhold.js').payWait(r); if (pw) return no(pw, true); }
    const was = obj(seen.inv), amt = cents(C.invAmount(r)), bal = cents(C.invBalance(r)), due = s(r.dueDate || r.due).slice(0, 10), have = seen.inv;
    const b0 = have && was.balance !== bal ? was.balance : m.balance != null && !item.editedBy && cents(m.balance) !== bal ? cents(m.balance) : have && was.amount !== amt ? was.amount : null;
    if (b0 != null) { const to = have && was.balance === bal && was.amount !== amt ? amt : bal; ch.push('the amount changed from ' + usd(b0 / 100) + ' to ' + usd(to / 100)); words = true; }
    if (have && was.due && was.due !== due)   /* an empty one filled in is no change */ { ch.push('the due date changed' + (due ? ' to ' + dayL(due) : '')); words = true; }
  }
  if (k === 'contract' && s(m.ref)) {
    if (await gone(data, ['estimates:' + s(m.ref)])) return no('the estimate was deleted');
    const e = estRow(data, s(m.ref));
    if (e) { const st = low(e.status); if (DEAD.test(st) || /declin|expired/.test(st)) return no('the estimate is ' + (/declin/.test(st) ? 'declined' : /expired/.test(st) ? 'expired' : 'cancelled')); if (s(e.signedAt) || /sign|accept|approv/.test(st)) return no('it is already signed or approved', true);
      if (seen.est && seen.est.amount !== estAmt(e)) { ch.push('the price changed from ' + usd(seen.est.amount / 100) + ' to ' + usd(estAmt(e) / 100)); words = true; } }
  }
  if (s(m.signRequestId)) { const q = (await _D.rows('gc_sign_requests')).find(function(x){ return s(x.id) === s(m.signRequestId); }); if (q && /sign|accept|approv/.test(low(q.status))) return no('it is already signed', true); if (q && (/cancel|void|declin/.test(low(q.status)) || q.cancelled || q.archived || q.deleted)) return no('it no longer waits for a signature'); }
  if (/^gcp_/.test(k) && (s(m.coId) || s(m.payappId))) { const g = await _D.gc(pid), l = s(m.coId) ? g.cos : g.payapps, z = arr(l).find(function(x){ return s(x.id) === s(m.coId || m.payappId); }), n = s(m.coId) ? 'the change order' : 'the pay application';
    if (z && (z.removed || DEAD.test(low(z.status)))) return no(n + ' was voided'); if (z && /sign|paid/.test(low(z.status))) return no(n + ' is already ' + (s(m.coId) ? 'signed' : 'paid'), true); }
  if (k === 'customer_statement' && m.balanceDue != null && !item.editedBy) { const ST = require('./statement.js'), d2 = await require('./invhold.js').forCustomer(data);
    const b = ST.build({ invs: C.listOf(d2, ['invs', 'invoices']), projects: arr(d2.projects), customers: arr(d2.customers) }, { customer: s(m.customer), pid: pid, from: s(m.from), to: s(m.to), today: s(m.to) });
    if (b && b.balanceDue != null && cents(b.balanceDue) !== cents(m.balanceDue)) { ch.push('the balance changed from ' + usd(m.balanceDue) + ' to ' + usd(b.balanceDue)); words = true; } }
  if (pid) {
    if ((Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).map(String).indexOf(pid) >= 0 || await gone(data, ['projects:' + pid])) return no('the job was deleted');
    const p = jobRow(data, pid), ld = p ? null : leadRow(data, pid);
    if (ld && (LOST.test(low(ld.status || ld.stage)) || ld.spam || ld.archived || ld.deleted)) return no('the lead was marked ' + (ld.spam ? 'spam' : LOST.test(low(ld.status || ld.stage)) ? 'lost' : 'archived'));
    if (!p && !ld && (seen.job || id)) return wait('the job could not be read');
    if (p) {
      const now = jobFacts(data, p), was = obj(seen.job);
      if (now.state !== 'open' && was.state !== now.state) { const why = now.state === 'lost' ? 'the job was marked lost' : 'the job was archived'; if (DOORK.test(k)) return no(why + ' (its portal is off)'); ch.push(why); }
      if (/^(closeout|thank_you)$/.test(k) && was.done && !now.done) return no('the job was opened again');
      if (k === 'pay_app' && m.number != null) { const a = arr(p.payApps).find(function(x){ return s(x.number || x.num) === s(m.number); }); if (a && (a.removed || DEAD.test(low(a.status)))) return no('the pay application was voided'); if (a && low(a.status) === 'paid') return no('the pay application is paid', true); }
      if (seen.job) {
        const route = s(obj(m.reach).route), sms = s(item.channel) === 'sms' || route === 'text' || route === 'both', mail = route !== 'text' && route !== 'portal' && s(item.channel) !== 'sms' && s(item.channel) !== 'portal', o = { move: {} };
        if (mail && was.email !== now.email) { ch.push('the customer’s e-mail changed'); if (now.email && low(item.to) === was.email) o.move.to = now.email; }
        if (sms && was.phone !== now.phone) { ch.push('the customer’s cell number changed'); if (now.phone && digits(item.to) === was.phone) o.move.to = now.phone; }
        if (was.address !== now.address) ch.push('the job’s address changed');
        if (ch.length) return { again: ch, words: words, to: o.move.to || '' };
      }
    }
  }
  return ch.length ? { again: ch, words: words, to: '' } : {};
}
/* the look with the records read now; any trouble reading them = it waits */
async function check(item, nowMs, data){ try { return await look(item, data || await _D.core().crmData(true), nowMs); } catch (e) { return { later: s(e && e.message || e).slice(0, 120) || 'not readable' }; } }
/* the words on the card still have the old amount or date: they are changed first (an edit after the change counts) */
function wordsOld(x, edit){ const c = obj(x && x.changed); if (!c.words) return ''; if (s(x.editedAt) > s(c.at)) return ''; if (edit && (s(edit.text) || s(edit.subject))) return ''; return 'Change the words first: ' + s(c.say) + '. Or tap Don’t send.'; }
const STILL_MS = 7 * 864e5;
/* held by data-entry mode and approved more than 7 days ago: a person is asked once more (never a pile of old messages at once) */
function tooOld(x, nowMs){ const a = Date.parse(s((arr(x.approvals).slice(-1)[0] || {}).at) || s(x.scheduledAt)); return x.pauseHeld === true && isFinite(a) && nowMs - a > STILL_MS ? a : 0; }
module.exports = { snap, snapNow, look, check, wordsOld, tooOld, dayL, STILL_MS, _D };
