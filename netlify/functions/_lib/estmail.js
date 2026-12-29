/* ============================================================================
   GrayCo — THE ESTIMATOR'S FEW E-MAILS, BATCHED (patch OWNWEEK).   netlify/functions/_lib/estmail.js

   Owner 12/9: "Estimators get far fewer e-mails." No new-lead / new-bid-invite / Google LSA e-mail, no "new bid" notice for a bid that is
   not theirs (bid-alerts deliver). "Lead assigned to you" stays (its own path: the 🔔 in the CRM + at most one e-mail). An Estimator (by
   role, never a name) keeps e-mail ONLY for these, on bids assigned to them:
     (a) noreply   ANY customer on the estimator's work (owner 12/9: homeowners, insurance customers, property managers, GCs —
                   whoever is the customer / contact on his bids, estimates and leads) e-mailed (the 🌐 All GrayCo e-mail index,
                   _lib/mailidx.js — metadata only: matched by the row's lead / job, or the sender being that work's contact) and
                   nobody from GrayCo answered in 24 business hours (Mon–Fri 7 AM–6 PM Central): "<customer> e-mailed you — no reply
                   yet". One reminder per thread.
     (b) addendum  an addendum / plan revision (plan rooms: ppalert addendum; or an e-mail on the thread that says so) — dropped at
                   send time when he has opened its 💬 post in the CRM (readBy).
     (c) subbid    a sub's bid came in on his bid (subportal new-bid) — the PM / poster keep their e-mail as before.
     (d) due       the bid-due reminders (tomorrow / today / 1 h) — unchanged, sent by bid-alerts at their time (never batched: a
                   1-hour reminder cannot wait 2 hours).
     (b) and (e) are read on commercial bids only (a GC's thread), never a homeowner's e-mail.
     (e) gc        a GC question / RFI answer / clarification on the thread, or the bid's due date changed (bid-alerts notifySooner).
   Batching: what is queued for one estimator goes in ONE e-mail, at most one every 2 hours, inside work hours (Mon–Fri 7 AM–6 PM
   Central); never on Saturday / Sunday unless one of the bids is due Monday (then in the same hours). Nothing goes to a customer; no
   prices; the lines are titles + who (a company), never a person's name from the staff list.
   State: gc_lead_inbox_kv "gc_est_mail" = { q: { email: [item] }, sent: { email: iso }, done: { itemId: iso } } (60 days).
   Run: tick() from bid-alerts' 10-minute remind run (scan the mail index, then flush). Off: Netlify ESTMAIL_OFF=1.
   ========================================================================== */
'use strict';
const KEY = 'gc_est_mail', TZ = 'America/Chicago';
const GAP_MS = 2 * 3600e3, KEEP_MS = 60 * 864e5, NOREPLY_BH = 24, WORK_FROM = 7, WORK_TO = 18;
const KIND_LABEL = { noreply: '✉️ No reply yet', addendum: '📐 Addendum / revision', subbid: '🧾 Sub bid in', gc: '❓ From the GC', due: '⏰ Bid due' };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function central(ms){
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)), o = {};
  p.forEach(x => { o[x.type] = x.value; });
  return { wd: o.weekday, hour: parseInt(o.hour, 10) % 24, ymd: o.year + '-' + o.month + '-' + o.day };
}
function addDays(day, n){ const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function SA(){ return require('./smsalert.js'); }
function core(){ return require('../portal.js')._core; }

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  kvCas: (k, f) => SA()._D.kvCas(k, f),
  people: () => SA()._D.people(),
  crm: async () => core().kvRead(['leads', 'estimates', 'projects', 'gc_job_messages']),
  mailRows: async () => { const X = require('./mailidx.js'); const st = obj(await X.get(X.STATE_KEY)); return X.allRows(Object.keys(st), false); },
  mail: (to, subject, html, now) => require('./auto-common.js').staffMail(to, subject, html, { now })
};

/* ── who is an Estimator (by role / title / position — notifyprefs.roleOf) ── */
function estimators(pp){
  const out = {}, sr = {}; arr(pp && pp.staff).forEach(r => { if (r && r.email) sr[low(r.email)] = s(r.role) + ' ' + s(r.profile); });
  arr(pp && pp.users).forEach(u => { const e = low(u && u.email); if (!staffEmail(e) || u.active === false || u.departed) return;
    let role = ''; try { role = require('./notifyprefs.js').roleOf(u, sr[e], false); } catch (er) { role = /estimat/i.test([u.role, u.title, u.profile, sr[e]].map(s).join(' ')) ? 'estimator' : ''; }
    if (role === 'estimator') out[e] = true; });
  return out;
}
/* business hours between two moments (Mon–Fri, 7 AM–6 PM Central), in hours */
function bizHours(from, to){
  if (!(to > from)) return 0; let h = 0, t = from - (from % 3600e3);
  for (let i = 0; t < to && i < 24 * 60; i++, t += 3600e3) { const c = central(t + 1800e3); if (!/^(Sat|Sun)$/.test(c.wd) && c.hour >= WORK_FROM && c.hour < WORK_TO) h += (Math.min(to, t + 3600e3) - Math.max(from, t)) / 3600e3; }
  return h;
}
/* the bid this lead is for → { id, est (email), title, due (ymd) } ; estimator only (the bid's own) */
function isBid(l){ return !!(s(l.bidDue || l.dueDate || l.bidDate) || s(l.dueToCompany || l.gc) || /commercial|bid/i.test(s(l.leadKind) + ' ' + s(l.stage))); }
function bidsOf(leads, est){
  const out = {};
  arr(leads).forEach(l => { if (l.deleted) return; const e = [l.estimatorEmail, l.assigneeEmail].map(low).find(x => est[x]); if (!e) return;
    out[s(l.id)] = { id: s(l.id), est: e, title: clip(l.title || l.name || l.project, 80), due: s(l.bidDue || l.dueDate || l.bidDate).slice(0, 10), gc: clip(l.dueToCompany || l.gc || l.owner, 50),
      bid: isBid(l), cust: clip(obj(l.contact).name || l.contactName || l.customer || l.dueToCompany || l.gc, 50) }; });
  return out;
}
/* every customer / contact e-mail on a record (contact.email, contacts[].email, any *Email / email field) — never a GrayCo address */
function contactEmails(x){
  const out = [], put = v => { const e = low(v); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) && !staffEmail(e) && out.indexOf(e) < 0) out.push(e); };
  Object.keys(obj(x)).forEach(k => { if (/email$/i.test(k) && typeof x[k] === 'string') put(x[k]); });
  [obj(x.contact), obj(x.customer), obj(x.client)].forEach(c => { put(c.email); });
  arr(x.contacts).forEach(c => put(c.email));
  return out;
}
/* owner 12/9: ALL the estimator's work — his leads / bids (estimatorEmail / assigneeEmail) and his estimates (estimator, by e-mail or
   name) — keyed by lead id, job id and each customer / contact e-mail on it */
function workOf(data, est, users){
  data = obj(data); const byLead = bidsOf(data.leads, est), byPid = {}, byEmail = {};
  const nameTo = {}; arr(users).forEach(u => { if (u && u.name && est[low(u.email)]) nameTo[low(u.name)] = low(u.email); });
  const projects = {}; arr(data.projects).forEach(p => { if (p && p.id) projects[s(p.id)] = p; });
  const leads = {}; arr(data.leads).forEach(l => { if (l && l.id) leads[s(l.id)] = l; });
  Object.keys(byLead).forEach(id => { const w = byLead[id], l = leads[id]; contactEmails(l).forEach(e => { if (!byEmail[e]) byEmail[e] = w; });
    const pid = s(l.projectId || l.pid || l.jobId); if (pid) byPid[pid] = w; });
  arr(data.estimates).forEach(x => { if (x.deleted || x.archived) return;
    const e = [x.estimatorEmail, x.preparedByEmail].map(low).find(y => est[y]) || nameTo[low(x.estimator)] || ''; if (!e) return;
    const pid = s(x.pid || x.projectId || x.jobId), lid = s(x.leadId), p = projects[pid] || {};
    const w = (lid && byLead[lid]) || { id: lid || pid || s(x.id), est: e, title: clip(x.name || x.title || p.name || x.client || 'Estimate', 80), due: '', bid: false,
      cust: clip(x.client || x.customerName || obj(x.customer).name || p.customer || p.client, 50), pid };
    if (lid && !byLead[lid]) byLead[lid] = w; if (pid && !byPid[pid]) byPid[pid] = w;
    contactEmails(x).concat(contactEmails(p)).forEach(m => { if (!byEmail[m]) byEmail[m] = w; }); });
  return { byLead, byPid, byEmail };
}
const GC_RE = /\b(rfi|question|questions|clarif\w*|answer\w*|due date|bid date|postpon\w*|extend\w*|extension|moved|reschedul\w*)\b/i;
const ADD_RE = /\b(addend\w*|revis\w*|reissu\w*|bulletin)\b/i;

/* pure: the mail-index rows + the bids → the items to queue now (one per thread and kind, ever — `done` keeps them single) */
function scanRows(rows, work, now, done){
  const byT = {}, out = []; done = done || {};
  const W = work && work.byLead ? work : { byLead: obj(work), byPid: {}, byEmail: {} };   /* a plain bids map (bidsOf) still works */
  const match = r => W.byLead[s(r.lead)] || W.byPid[s(r.pid)] || (r.dir === 'in' ? W.byEmail[low(s(r.from).replace(/^.*<|>.*$/g, ''))] : null);
  /* a thread belongs to the work any of its rows matches (his reply may carry no lead tag) */
  const tw = {}; arr(rows).forEach(r => { const th = s(r.thread); if (th && !tw[th]) { const b = match(r); if (b) tw[th] = b; } });
  arr(rows).forEach(r => { const th = s(r.thread), b = tw[th]; if (!b || !th) return; (byT[th] = byT[th] || { b, rows: [] }).rows.push(r); });
  Object.keys(byT).forEach(th => {
    const g = byT[th], rs = g.rows.slice().sort((a, b) => s(a.at).localeCompare(s(b.at)));
    const ins = rs.filter(r => r.dir === 'in' && !staffEmail(s(r.from).replace(/^.*<|>.*$/g, '')));
    if (g.b.bid !== false) ins.forEach(r => { const subj = s(r.subject) + ' ' + s(r.snippet), line = clip(s(r.subject) || '(no subject)', 90), who = clip(s(r.from).replace(/<.*$/, '').replace(/"/g, ''), 40);
      if (ADD_RE.test(subj)) { const id = 'add:' + th + ':' + s(r.id); if (!done[id]) out.push({ id, kind: 'addendum', est: g.b.est, bid: g.b.id, title: g.b.title, line, who, due: g.b.due, pid: s(g.b.pid), at: r.at }); }
      else if (GC_RE.test(subj)) { const id = 'gc:' + th + ':' + s(r.id); if (!done[id]) out.push({ id, kind: 'gc', est: g.b.est, bid: g.b.id, title: g.b.title, line, who, due: g.b.due, pid: s(g.b.pid), at: r.at }); }
    });
    /* (a) the last word is theirs and nobody answered in 24 business hours — one reminder per thread */
    const last = rs[rs.length - 1];
    if (last && last.dir === 'in' && ins.indexOf(last) >= 0 && bizHours(Date.parse(last.at) || now, now) >= NOREPLY_BH) {
      const who = clip(s(last.fromName) || s(last.from).replace(/<.*$/, '').replace(/"/g, '').trim() || g.b.cust || 'A customer', 40);
      const id = 'noreply:' + th; if (!done[id]) out.push({ id, kind: 'noreply', est: g.b.est, bid: g.b.id, title: g.b.title, line: clip(s(last.subject) || '(no subject)', 90), who, due: g.b.due, pid: s(g.b.pid), at: last.at });
    }
  });
  return out;
}

/* ── the queue ── */
async function queue(items){
  items = arr(items).filter(x => staffEmail(x.est) && s(x.id)); if (!items.length) return { queued: 0 };
  let n = 0; const now = _D.now();
  await _D.kvCas(KEY, v => { const st = obj(v); st.q = obj(st.q); st.done = obj(st.done); n = 0;
    items.forEach(x => { const e = low(x.est), l = arr(st.q[e]); if (st.done[x.id] || l.some(y => y.id === x.id)) return; l.push({ id: s(x.id), kind: s(x.kind), bid: s(x.bid), title: clip(x.title, 80), line: clip(x.line, 120), who: clip(x.who, 50), due: s(x.due).slice(0, 10), msgId: s(x.msgId), pid: s(x.pid), job: s(x.job) || undefined, ref: s(x.ref) || undefined, at: s(x.at) || new Date(now).toISOString(), q: new Date(now).toISOString() }); st.q[e] = l.slice(-40); n++; });
    return n ? st : undefined; }).catch(() => { n = 0; });
  return { queued: n };
}
/* one estimator's item, from a hook (ppalert addendum, subportal sub bid, bid-alerts due-date change); only an Estimator by role */
async function add(item){
  try { const pp = await _D.people(), est = estimators(pp); if (!est[low(item && item.est)]) return { queued: 0, why: 'not an estimator' }; } catch (e) { return { queued: 0, why: 'people unreadable' }; }
  return Object.assign({ est: true }, await queue([item]));
}
/* may this estimator get the batch now? (work hours; weekends only for a bid due Monday) */
function mayNow(now, items){
  const c = central(now); if (c.hour < WORK_FROM || c.hour >= WORK_TO) return { ok: false, why: 'outside work hours' };
  if (/^(Sat|Sun)$/.test(c.wd)) { const mon = addDays(c.ymd, c.wd === 'Sat' ? 2 : 1); const l = arr(items).filter(x => s(x.due) === mon); return l.length ? { ok: true, only: l } : { ok: false, why: 'weekend (no bid due Monday)' }; }
  return { ok: true };
}
/* patch MAILOPEN: a sub's bid opens that very bid (this estimator's own link, _lib/mailopen.js; else that job's bids in the CRM) */
function bidLink(x, to){ let u = ''; try { const M = require('./mailopen.js'); u = (to && x.ref && M.url('b', x.ref, to, x.job)) || M.crmJob(x.job, 'bids'); } catch (e) {} return u; }
function compose(items, to){
  const n = items.length, by = {};
  items.forEach(x => { (by[x.bid || x.title] = by[x.bid || x.title] || { title: x.title, due: x.due, l: [] }).l.push(x); });
  const subject = n === 1 ? (items[0].kind === 'noreply' ? (items[0].who || 'A customer') + ' e-mailed you — no reply yet' : KIND_LABEL[items[0].kind]) + ': ' + items[0].title : n + ' things on your bids and estimates';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:620px;color:#1f2937"><div style="background:#0f766e;color:#fff;padding:12px 16px;border-radius:10px 10px 0 0;font-weight:700">📐 Your bids and estimates — ' + n + ' to look at</div>' +
    '<div style="border:1px solid #e5e0d4;border-top:none;border-radius:0 0 10px 10px;padding:10px 16px">' +
    Object.keys(by).map(k => { const g = by[k], w = g.l.filter(x => x.bid && !(x.kind === 'subbid' && x.job))[0]; return '<div style="margin:10px 0"><div style="font-weight:700">' + esc(g.title) + (g.due ? ' <span style="color:#6b7280;font-weight:400">· due ' + esc(g.due) + '</span>' : '') + '</div><ul style="margin:4px 0 0;padding-left:18px">' +
      g.l.map(x => '<li style="margin:3px 0">' + (x.kind === 'noreply' ? '✉️ ' + esc(x.who || 'A customer') + ' e-mailed you — no reply yet' + (x.line ? ' (' + esc(x.line) + ')' : '')
        : esc(KIND_LABEL[x.kind] || x.kind) + (x.who ? ' — ' + esc(x.who) : '') + (x.line ? ': ' + esc(x.line) : '')) + (x.kind === 'subbid' && x.job ? ' <a href="' + esc(bidLink(x, to)) + '" style="color:#0f766e;font-weight:700">Open the bid</a>' : '') + '</li>').join('') + '</ul>' +
      (w ? '<a href="' + esc(site() + (w.pid && w.bid === w.pid ? '/#job=' + encodeURIComponent(w.pid) : '/#leads&lead=' + encodeURIComponent(w.bid))) + '" style="color:#0f766e;font-weight:700">Open it</a>' : '') + '</div>'; }).join('') +
    '<p style="font-size:11.5px;color:#6b7280">One e-mail at most every 2 hours, in work hours. New leads and bid invites are in the CRM (🔔), not e-mailed.</p></div></div>';
  return { subject: subject + ' — GrayCo CRM', html };
}
/* send what is due: ≤ 1 per estimator per 2 h, work hours, weekends only for a bid due Monday */
async function flush(o){
  o = o || {}; const now = o.now != null ? o.now : _D.now(), out = { sent: [], waiting: [] };
  if (s(process.env.ESTMAIL_OFF) === '1') return Object.assign(out, { off: true });
  let st0 = {}; await _D.kvCas(KEY, v => { st0 = obj(v); return undefined; }).catch(() => {});
  const q = obj(st0.q), sent = obj(st0.sent); if (!Object.keys(q).length) return out;
  let msgs = []; if (Object.keys(q).some(e => arr(q[e]).some(x => x.msgId))) { try { msgs = arr(obj(await _D.crm()).gc_job_messages); } catch (e) { msgs = []; } }
  const seenBy = (x, e) => { if (!x.msgId) return false; const m = msgs.find(y => y && s(y.id) === x.msgId); const rb = obj(m && m.readBy); return !!m && Object.keys(rb).some(k => low(k) === e || low(obj(rb[k]).e) === e); };
  for (const e of Object.keys(q)) {
    let items = arr(q[e]).filter(x => !seenBy(x, e)); const dropped = arr(q[e]).filter(x => seenBy(x, e)).map(x => x.id);
    if (!items.length) { await _D.kvCas(KEY, v => { const st = obj(v); st.q = obj(st.q); st.done = obj(st.done); dropped.forEach(id => { st.done[id] = new Date(now).toISOString(); }); st.q[e] = arr(st.q[e]).filter(x => dropped.indexOf(x.id) < 0); if (!st.q[e].length) delete st.q[e]; return st; }).catch(() => {}); continue; }
    const may = mayNow(now, items); if (!may.ok) { out.waiting.push({ email: e, n: items.length, why: may.why }); continue; }
    if (may.only) items = may.only;
    if (now - (Date.parse(sent[e]) || 0) < GAP_MS) { out.waiting.push({ email: e, n: items.length, why: 'one e-mail per 2 hours' }); continue; }
    let mine = false; const ids = items.map(x => x.id);
    await _D.kvCas(KEY, v => { const st = obj(v); st.sent = obj(st.sent); if (now - (Date.parse(st.sent[e]) || 0) < GAP_MS) return undefined; st.sent[e] = new Date(now).toISOString(); mine = true; return st; }).catch(() => { mine = false; });
    if (!mine) continue;
    let own = e; try { if (items.some(x => x.ref)) own = await require('./mailopen.js').readerOf(e); } catch (x) {}
    const m = compose(items, own); let r = null; try { r = await _D.mail(e, m.subject, m.html, now); } catch (er) { r = { ok: false }; }
    if (!(r && r.ok)) { await _D.kvCas(KEY, v => { const st = obj(v); st.sent = obj(st.sent); delete st.sent[e]; return st; }).catch(() => {}); out.waiting.push({ email: e, n: items.length, why: 'mail failed' }); continue; }
    await _D.kvCas(KEY, v => { const st = obj(v); st.q = obj(st.q); st.done = obj(st.done); const at = new Date(now).toISOString();
      ids.concat(dropped).forEach(id => { st.done[id] = at; }); st.q[e] = arr(st.q[e]).filter(x => ids.indexOf(x.id) < 0 && dropped.indexOf(x.id) < 0); if (!st.q[e].length) delete st.q[e];
      Object.keys(st.done).forEach(k => { if (now - (Date.parse(st.done[k]) || 0) > KEEP_MS) delete st.done[k]; }); return st; }).catch(() => {});
    out.sent.push({ email: e, n: items.length, subject: m.subject });
  }
  return out;
}
/* the 10-minute run: look at the mail index (a, b, e), then send what is due */
async function tick(o){
  o = o || {}; const now = o.now != null ? o.now : _D.now(), out = {};
  if (s(process.env.ESTMAIL_OFF) === '1') return { off: true };
  try { const pp = await _D.people(), est = estimators(pp);
    if (Object.keys(est).length) { const W = workOf(await _D.crm(), est, pp && pp.users); if (Object.keys(W.byLead).length || Object.keys(W.byPid).length || Object.keys(W.byEmail).length) {
      let done = {}; await _D.kvCas(KEY, v => { done = obj(obj(v).done); return undefined; }).catch(() => {});
      const items = scanRows(await _D.mailRows(), W, now, done); out.scan = items.length; if (items.length) out.queued = (await queue(items)).queued; } } } catch (e) { out.scanError = s(e && e.message); }
  try { out.flush = await flush({ now }); } catch (e) { out.flushError = s(e && e.message); }
  return out;
}
module.exports = { KEY, GAP_MS, NOREPLY_BH, _D, estimators, bizHours, bidsOf, workOf, contactEmails, scanRows, queue, add, mayNow, compose, flush, tick, central };
