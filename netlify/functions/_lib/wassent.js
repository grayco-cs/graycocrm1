/* ============================================================================
   GrayCo — "Draft, but it looks like it was sent before" (patch WASSENT, 12/24)   _lib/wassent.js
   Before r328 an overdue (or sent) customer invoice that was opened and saved became a draft without its sent date and due date, so its money was
   missing from the past-due list. This looks for traces that such a draft had been out. It changes nothing: Data check lists them, the office or an
   admin decides.  Traces only; the age of an invoice or a sent date alone is never one (the old clean-up gave dates to invoices nobody had sent).
     on the invoice:  who marked it sent, approved it or sent its e-mail · a payment
     in the CRM:      its card on ✅ Approvals (sent) · its e-mail record · an automatic text · the customer's visit to the portal ·
                      a message on the job that names its number
     in the backups:  the newest nightly copy in which it was marked sent, overdue or part paid (read one night per call, kept in gc_inv_was)
     list(core)  → { rows: [{ id, traces: [{ say, at }], sentDate, due, was }], left: nights not read yet }
     look(core)  → reads the next night
   ========================================================================== */
'use strict';
const OS = require('../../../onesource-core.js'), SP = require('../../../sentproof-core.js');
const WAS = 'gc_inv_was', NIGHTS = 30, OUT = /^(sent|overdue|partial|emailed|mailed|due)$/;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function day(v){ v = s(v); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v; const t = Date.parse(v); return isFinite(t) ? new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }) : /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ''; }
function nice(v){ const d = day(v); return d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
function on(v){ const d = nice(v); return d ? ' on ' + d : ''; }
function parse(v){ if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId)); }

/* a customer invoice that is a draft now */
function isDraft(r){ return !!r && !!s(r.id) && low(r.status) === 'draft' && r.deleted !== true && r.archived !== true && OS.inv.isCustomer(Object.assign({}, r, { status: 'sent', visibleAt: '' })); }
/* a person said "it is a draft": only something newer counts */
function saidDraft(r){ return Math.max(Date.parse(s(r.draftOk && r.draftOk.at)) || 0, Date.parse(s(r.draftAt)) || 0); }

/* x: { cards, mail, log, seen, msgs, was, pays } → the traces of one draft */
function traces(r, x){
  x = x || {}; const id = s(r.id), num = OS.inv.number(r), out = [], cut = saidDraft(r);
  const add = function(say, at, o){ const t = Date.parse(s(at)); if (cut && !(t > cut)) return; out.push(Object.assign({ say: say, at: s(at) }, o || {})); };
  const p = SP.ofRecord(r); if (p) add((/^approved/.test(p.how) ? p.how.charAt(0).toUpperCase() + p.how.slice(1) : /e-mail/.test(p.how) ? 'Its e-mail went out' : /^gmail$/i.test(p.how) ? 'Sent with Gmail' : p.how.charAt(0).toUpperCase() + p.how.slice(1)) + (p.by ? ' by ' + p.by : '') + on(p.at), p.at, { sentDate: day(p.at) });
  if (s(r.emailedAt) && !(p && /e-mail/.test(p.how))) add('Its e-mail went out' + on(r.emailedAt), r.emailedAt, { sentDate: day(r.emailedAt) });
  if (s(r.firstSentDate)) add('First sent' + on(r.firstSentDate), r.firstSentDate, { sentDate: day(r.firstSentDate) });
  const rows = OS.inv.rows(r), got = OS.inv.got(Object.assign({}, r, { status: 'sent' }));
  if (got > 0) add('A payment of ' + OS._u.usd(got) + ' is on it' + on(rows.length && (rows[0].date || rows[0].at)), rows.length && (rows[0].at || rows[0].date), {});
  else arr(x.pays).filter(function(y){ return s(y.invoiceId || y.invId) === id && !/fail|void|cancel|bounce|revers/.test(low(y.status)); }).slice(0, 1).forEach(function(y){ add('A payment was made for it' + on(y.date || y.at || y.createdAt), y.at || y.createdAt || y.date, {}); });
  arr(x.cards).forEach(function(c){ if (!(s((c.meta || {}).invoiceId) === id || s(c.id) === 'appr_inv_' + id) || !/^(sent|recorded)$/.test(low(c.status))) return; const at = c.sentAt || c.recordedAt || c.decidedAt || c.updatedAt, rem = /remind|arrem|due31/.test(low(c.kind) + ' ' + low(c.id));
    if (low(c.status) === 'recorded') return add('Approved without sending' + on(at), at, {});
    add((rem ? 'A payment reminder for it went out' : 'It went out from Approvals') + on(at), at, rem ? {} : { sentDate: day(at) }); });
  arr(x.mail).forEach(function(m){ if (s(m.invoice_id) !== id || !s(m.first_sent_at) || /without sending|reject/.test(low(m.last_result))) return; add('Its e-mail went out' + on(m.first_sent_at), m.first_sent_at, { sentDate: day(m.first_sent_at) }); });
  arr(x.log).forEach(function(l){ const k = s(l.k); if (k === 'inv|' + id) add('The “invoice is ready” text went to the customer' + on(l.at), l.at, { sentDate: day(l.at) }); else if (k.indexOf('due|' + id + '|') === 0) add('A “due soon” text went to the customer' + on(l.at), l.at, {}); });
  arr(x.seen).forEach(function(v){ if (s(v.id) !== id) return; add(s(v.how) === 'visit' ? 'The customer saw it in the portal' + on(v.at) : 'It was in the portal when the customer opened it', v.at, {}); });
  if (/\d{2}/.test(num)) { const re = new RegExp('(invoice|\\binv)[\\s#:.\\-]*(number|no\\.?)?[\\s#:]*' + num.replace(/[^a-z0-9]/gi, '\\$&') + '(?![\\w-])', 'i');
    arr(x.msgs).filter(function(m){ return s(m.dir) === 'out' && (re.test(s(m.subject)) || re.test(s(m.text)) || arr(m.files).some(function(f){ return re.test(s(f.name)); })); }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }).slice(0, 2).forEach(function(m){ add((s(m.kind) === 'email' ? 'An e-mail' : 'A message') + ' to the customer names this invoice' + on(m.at), m.at, {}); }); }
  const w = x.was && x.was[id]; if (w) add('In the backup of ' + nice(w.at) + ' it was marked ' + (w.status === 'partial' ? 'part paid' : w.status) + (w.sentDate ? ', sent ' + nice(w.sentDate) : '') + (w.due ? ', due ' + nice(w.due) : ''), w.at, { sentDate: day(w.sentDate), due: day(w.due), backup: true });
  const seen = {}; return out.filter(function(t){ if (seen[t.say]) return false; seen[t.say] = 1; return true; });
}
/* the old dates, only from a trace: the backup's own dates first, else the oldest trace that is a sending */
function rowOf(r, x){
  const t = traces(r, x); if (!t.length) return null; const b = t.find(function(y){ return y.backup && y.sentDate; }), f = t.filter(function(y){ return y.sentDate; }).map(function(y){ return y.sentDate; }).sort();
  return { id: s(r.id), seenAt: new Date().toISOString(), traces: t.map(function(y){ return { say: y.say, at: y.at }; }), sentDate: b ? b.sentDate : f[0] || '', due: (t.find(function(y){ return y.due; }) || {}).due || day(r.dueDate || r.due) || '' };
}
/* put back as sent on Data check: no automatic reminder (text or e-mail) goes for it until a person sent one after that ("Send payment reminder") */
/* the mark counts until a person puts it back to draft or sends it again: then it is an invoice like any other */
function marked(r){
  const w = r && r.wasSent; if (!w || isDraft(r)) return false; const t = Date.parse(s(w.at)) || 0, later = function(v){ return Date.parse(s(v)) > t; };
  return !(later((r.sendPress || {}).at) || later(r.draftAt) || later(r._approvedAt) || arr(r.sendLog).some(function(x){ return later(x.at); }));
}
function noRemind(r, cards){
  if (!marked(r)) return false; const t = Date.parse(s(r.wasSent.at)) || 0;
  return !arr(cards).some(function(c){ return /^(payment|final)_reminder$/.test(s(c.kind)) && s((c.meta || {}).invoiceId) === s(r.id) && low(c.status) === 'sent' && Date.parse(s(c.sentAt)) > t; });
}
async function nights(C){
  const r = await fetch(C.sbUrl() + '/rest/v1/gc_backups?select=id,taken_at&source=eq.gc_kv&order=taken_at.desc&limit=' + NIGHTS, { headers: C.H() });
  const l = r.ok ? await r.json() : null; return Array.isArray(l) ? l : null;
}
function split(list){ const st = arr(list).find(function(x){ return s(x.id) === '_nights'; }) || { id: '_nights', read: [] }, by = {}; arr(list).forEach(function(x){ if (s(x.id) !== '_nights') by[s(x.id)] = x; }); return { st: st, by: by }; }
async function list(C){
  const data = await C.crmData(true), drafts = C.listOf(data, ['invs', 'invoices']).filter(isDraft); if (!drafts.length) return { ok: true, rows: [], left: 0 };
  const safe = async function(f, d){ try { const v = await f(); return v == null ? d : v; } catch (e) { return d; } }, kv = function(k){ return safe(async function(){ const l = await C.kvListRead(k); return l ? l.list : null; }, []); };
  const ids = drafts.map(function(r){ return s(r.id); }), x = {};
  x.cards = await kv(C.AQ_KEY); x.log = await kv(require('./custtext3.js').LOG_KEY); x.seen = await kv('gc_inv_seen'); x.pays = await kv('gc_portal_payments'); x.mail = [];
  for (let i = 0; i < ids.length; i += 80) x.mail = x.mail.concat(await safe(async function(){ const r = await fetch(C.sbUrl() + '/rest/v1/gc_portal_mail?select=invoice_id,first_sent_at,last_result&invoice_id=in.(' + ids.slice(i, i + 80).map(function(k){ return encodeURIComponent('"' + k.replace(/["\\]/g, '') + '"'); }).join(',') + ')', { headers: C.H() }); return r.ok ? await r.json() : []; }, []));
  const S = split(await kv(WAS)), all = await safe(function(){ return nights(C); }, []); x.was = S.by;
  const pids = Array.from(new Set(drafts.map(pidOf).filter(Boolean))).slice(0, 150), msgs = {}; const COM = require('./comms.js');
  for (let i = 0; i < pids.length; i += 10) await Promise.all(pids.slice(i, i + 10).map(async function(p){ msgs[p] = await safe(function(){ return COM.read(p); }, []); }));
  const rows = drafts.map(function(r){ return rowOf(r, Object.assign({}, x, { msgs: msgs[pidOf(r)] })); }).filter(Boolean);
  return { ok: true, rows: rows, left: ids.every(function(k){ return !!S.by[k]; }) ? 0 : all.filter(function(b){ return arr1(S.st.read).indexOf(s(b.id)) < 0; }).length };   /* every draft has its answer: no more nights */
}
function arr1(v){ return Array.isArray(v) ? v.map(s) : []; }
/* one nightly copy: every customer invoice that was out in it (id, status and dates only; no amounts) */
async function look(C){
  const cur = await C.kvListRead(WAS), all = await nights(C); if (!cur || !all) return { ok: false, error: 'The backups could not be read.' };
  const read = arr1(split(cur.list).st.read), b = all.find(function(x){ return read.indexOf(s(x.id)) < 0; }); if (!b) return { ok: true, left: 0, found: 0 };
  const r = await fetch(C.sbUrl() + '/rest/v1/gc_backups?select=snapshot&id=eq.' + Number(b.id), { headers: C.H() }), rows = r.ok ? await r.json() : null, snap = parse(rows && rows[0] && rows[0].snapshot);
  if (!Array.isArray(snap)) {   /* one bad night never stops the older ones: a broken copy is passed over at once, one that did not come after the third try */
    const w = await C.kvListUpdate(WAS, function(l){
      const S = split(l), rd = arr1(S.st.read), bad = Object.assign({}, S.st.bad), id = s(b.id), n = (Number(bad[id]) || 0) + 1; if (r.ok || n >= 3) { if (rd.indexOf(id) < 0) rd.push(id); delete bad[id]; } else bad[id] = n;
      return { list: [{ id: '_nights', read: rd.slice(-90), bad: bad }].concat(Object.keys(S.by).map(function(k){ return S.by[k]; })), check: function(l2){ const z = split(l2).st; return arr1(z.read).indexOf(id) >= 0 || Number((z.bad || {})[id]) >= n; }, result: rd.indexOf(id) >= 0 };
    });
    if (!w || !w.ok || !w.result) return { ok: false, error: 'That backup could not be read.' };
    return { ok: true, night: s(b.taken_at), found: 0, skipped: true, left: all.filter(function(x){ return read.concat([s(b.id)]).indexOf(s(x.id)) < 0; }).length };
  }
  const by = {}; snap.forEach(function(x){ if (x && /^(invs|invoices)(__|$)/.test(s(x.key))) by[s(x.key)] = x; });
  const hits = {}; ['invs', 'invoices'].forEach(function(k){
    let l = arr(parse(by[k] && by[k].value)); const m = parse(by[k + '__manifest'] && by[k + '__manifest'].value);
    if (m && m.chunked && m.count > 0) { let c = []; for (let i = 0; i < m.count; i++) c = c.concat(arr(parse(by[k + '__chunk' + i] && by[k + '__chunk' + i].value))); if (c.length) l = c; }
    l.forEach(function(v){ if (!s(v.id) || !OUT.test(low(v.status)) || !OS.inv.isCustomer(v)) return; hits[s(v.id)] = { id: s(v.id), at: s(b.taken_at), status: low(v.status), sentDate: day(v.sentDate || v.sentAt || v.emailedAt), due: day(v.dueDate || v.due) }; });
  });
  const w = await C.kvListUpdate(WAS, function(l){
    const S = split(l), rd = arr1(S.st.read); if (rd.indexOf(s(b.id)) < 0) rd.push(s(b.id));
    Object.keys(hits).forEach(function(k){ if (!S.by[k] || !(Date.parse(S.by[k].at) >= Date.parse(hits[k].at))) S.by[k] = hits[k]; });
    return { list: [{ id: '_nights', read: rd.slice(-90), bad: S.st.bad || {} }].concat(Object.keys(S.by).map(function(k){ return S.by[k]; })), check: function(l2){ return arr1(split(l2).st.read).indexOf(s(b.id)) >= 0; } };
  });
  if (!w || !w.ok) return { ok: false, error: 'Not saved, try again.' };
  return { ok: true, night: s(b.taken_at), found: Object.keys(hits).length, left: all.filter(function(x){ return read.concat([s(b.id)]).indexOf(s(x.id)) < 0; }).length };
}
async function staff(C, body, who){
  if (!(await require('./office-access.js').officeOrAdmin(who))) return { status: 403, out: { ok: false, error: 'The office or an admin only.' } };
  if (s(body.op) === 'look') return { status: 200, out: await look(C) };
  return { status: 200, out: await list(C) };
}
module.exports = { marked: marked, noRemind: noRemind, staff: staff, list: list, look: look, traces: traces, rowOf: rowOf, isDraft: isDraft, WAS: WAS };
