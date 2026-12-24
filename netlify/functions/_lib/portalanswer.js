/* ============================================================================
   GrayCo: HAS ANYBODY ANSWERED THIS CUSTOMER? (patch PORTALREPLY)   netlify/functions/_lib/portalanswer.js
   A customer's portal message is answered when somebody at GrayCo got back to that customer about that job after it, by any way the CRM
   can see. Asked right before a reminder (_lib/portaltext.js), never on a timer of its own.
     · the portal thread (not a post the system made by itself: ids MAU…);
     · a text to the customer on that job (gc_job_messages, dir out);
     · an e-mail to the customer on that job: sent from the CRM (gc_email_log) or from Gmail (the history copies, _lib/comms.js);
     · an approved reply (gc_approval_queue: msg_reply, preq_reply, preq_decline);
     · a logged call / follow-up: on the job (followUps), or on the customer's own log when this is their only open job.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
const KEYS = ['projects', 'customers', 'gc_job_messages', 'gc_email_log', 'gc_approval_queue'];
/* "2026-12-09" + "12:59:00 PM", Memphis time → ms (a follow-up line on a job keeps them apart); a date alone is that evening */
function centralMs(date, time){
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s(date)); if (!m) return NaN;
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?/i.exec(s(time)); let h = t ? +t[1] : 23, n = t ? +t[2] : 59; if (t && t[4]) h = h % 12 + (/p/i.test(t[4]) ? 12 : 0);
  const u = Date.parse(m[1] + 'T' + String(h).padStart(2, '0') + ':' + String(n).padStart(2, '0') + ':00Z'); if (isNaN(u)) return NaN;
  const off = z => { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(z)).forEach(x => { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - z; };
  return u - off(u - off(u));
}
function custOf(d, p){
  const id = s(p.customerId || p.custId || p.clientId), n = low(p.client || p.clientName || p.customer), l = arr(d.customers);
  const c = (id && l.find(x => s(x.id) === id)) || (n ? (h => h.length === 1 ? h[0] : null)(l.filter(x => low(x.name) === n || low(x.company) === n)) : null) || null;
  const from = [p, c].filter(Boolean), pick = f => { const o = {}; from.forEach(r => f.forEach(k => { if (s(r[k])) o[s(r[k])] = 1; })); arr(c && c.contacts).forEach(r => f.forEach(k => { if (s(r[k])) o[s(r[k])] = 1; })); return Object.keys(o); };
  return { rec: c, mails: pick(['clientEmail', 'customerEmail', 'email', 'email2', 'billingEmail', 'contactEmail']).map(low), phones: pick(['clientPhone', 'customerPhone', 'phone', 'phone2', 'mobile', 'cell', 'contactPhone']).map(d10).filter(x => x.length === 10) };
}
const DONE = /complete|closed|lost|dead|archiv|void|cancel|paid/i;
/* pure: d = the CRM lists, mail = the job's e-mail history rows */
function inLists(d, pid, iso, mail){
  const p = arr(d.projects).find(x => s(x.id) === s(pid)); if (!p) return '';
  const t0 = Date.parse(iso), after = v => Date.parse(s(v)) > t0, c = custOf(d, p), toCust = v => { const l = (Array.isArray(v) ? v : [v]).map(x => low(x && typeof x === 'object' ? x.email : x)); return !c.mails.length || l.some(x => c.mails.some(m => x.indexOf(m) >= 0)); };
  if (arr(d.gc_job_messages).some(m => s(m.pid) === s(pid) && s(m.dir) === 'out' && /sms|text/.test(s(m.channel || m.source)) && !m.staffOnly && m.purpose !== 'subs' && /@/.test(s(m.authorId)) && !m.heldUntil && after(m.at) && (!c.phones.length || c.phones.indexOf(d10(m.smsTo)) >= 0))) return 'a text';
  if (arr(d.gc_email_log).some(x => s(x.pid) === s(pid) && s(x.kind || 'personal') === 'personal' && !x.held && after(x.at) && toCust(x.to))) return 'an e-mail';
  if (arr(mail).some(x => x.dir === 'out' && s(x.kind) === 'email' && x.held !== true && /@grayco-cs\.com$/.test(low(x.from && x.from.email)) && !/^(noreply|billing|invoices|news)@/.test(low(x.from && x.from.email)) && after(x.at) && toCust(x.to))) return 'an e-mail';
  if (arr(mail).some(x => x.dir === 'out' && s(x.kind) === 'call' && after(x.at))) return 'a call';
  if (arr(d.gc_approval_queue).some(x => s(x.jobId || x.pid) === s(pid) && /^(msg_reply|preq_reply|preq_decline)$/.test(s(x.kind)) && /^(sent|posted|done)$/.test(s(x.status)) && after(x.sentAt || x.updatedAt))) return 'an approved reply';
  if (arr(p.followUps).some(x => { const m = Date.parse(s(x.at)); return (/^\d{4}-/.test(s(x.at)) && !isNaN(m) ? m : centralMs(x.date, x.at)) > t0; })) return 'a logged call';
  if (c.rec) { const open = arr(d.projects).filter(x => !x.deleted && !DONE.test(s(x.status)) && (s(x.customerId || x.custId || x.clientId) === s(c.rec.id) || low(x.client || x.clientName || x.customer) === low(c.rec.name)));
    if (open.length <= 1 && arr(c.rec.log).some(x => /^(call|text)$/.test(s(x.kind)) && after(x.at))) return 'a logged call'; }
  return '';
}
/* → '' (nobody yet) or how. A property board: a GrayCo post on that board. */
async function since(pid, iso){
  const b = /^pmb:(.+):([^:]+)$/.exec(s(pid));
  if (b) { const r = await require('../portal.js')._core.kvListRead(require('./propmgr.js').BOARD_KEY); return arr(r && r.list).some(m => s(m.cid) === b[1] && s(m.propId) === b[2] && m.side === 'us' && Date.parse(m.at) > Date.parse(iso)) ? 'on the board' : ''; }
  try { if (await require('../portal-access.js')._core.gcSince(pid, iso)) return 'in the portal'; } catch (e) {}
  let d = {}, mail = []; try { d = await require('../portal.js')._core.kvRead(KEYS); } catch (e) { d = {}; }
  try { mail = await require('./comms.js').read(pid); } catch (e) { mail = []; }
  return inLists(d, pid, iso, mail);
}
module.exports = { since, inLists, centralMs, custOf };   /* custOf: patch CLAIMMSGS */
